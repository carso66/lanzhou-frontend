# StarMall 数据模型（ERD）

> 与 `openapi.yaml` v1.0.0 配套。建表脚本放各自仓库的 `db/migrations/`，**字段名以本文件为准**。

## 1. 实体关系

```mermaid
erDiagram
    USERS ||--o{ ADDRESSES : has
    USERS ||--o{ CARTS : owns
    USERS ||--o{ ORDERS : places
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : grants
    CARTS ||--o{ CART_ITEMS : contains
    PRODUCTS ||--o{ SKUS : has
    SKUS ||--o{ STOCKS : holds
    SKUS ||--o{ CART_ITEMS : referenced_by
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ ORDER_STATUS_LOGS : logs
    ORDERS ||--o| PAYMENTS : paid_by
    ORDERS ||--o{ REFUNDS : may_have
    COUPONS ||--o{ COUPON_REDEMPTIONS : redeemed
    ORDERS ||--o{ COUPON_REDEMPTIONS : applies
    SKUS ||--o{ INVENTORY_LOGS : changes
```

## 2. 表设计

### 2.1 用户与权限

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `users` | `id` PK, `username` UNIQUE, `password_hash`, `nickname`, `status`, `created_at` | 密码用 bcrypt/argon2，禁止明文 |
| `roles` | `id`, `code` UNIQUE (`buyer`/`merchant`/`operator`) | 角色字典 |
| `user_roles` | `user_id` + `role_id` 复合 PK | 一人可多角色 |
| `addresses` | `id`, `user_id`, `receiver`, `phone`, `province/city/district`, `detail`, `is_default` | 软删除用 `deleted_at` |

### 2.2 商品与库存

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `products` | `id`, `title`, `subtitle`, `description`, `category_id`, `cover`, `status` | 上下架用 `status`，不删行 |
| `skus` | `id`, `product_id`, `spec`, `price` INT, `image` | `price` 单位分 |
| `stocks` | `sku_id` PK, `available` INT, `locked` INT, `version` INT | 行级库存，`available - locked` 才是可售 |
| `inventory_logs` | `id`, `sku_id`, `delta`, `reason`, `ref_order_no`, `created_at` | 每次变动留痕，便于对账 |

**约束**：`CHECK (available >= 0)`、`CHECK (locked >= 0)`、`CHECK (locked <= available)`。

### 2.3 购物车

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `carts` | `id`, `user_id` UNIQUE, `updated_at` | 一人一车 |
| `cart_items` | `id`, `cart_id`, `sku_id`, `quantity`, `selected`, `added_at` | `UNIQUE(cart_id, sku_id)`，同 SKU 累加 |

### 2.4 订单与支付

| 表 | 关键字段 | 说明 |
| --- | --- | --- |
| `orders` | `id`, `order_no` UNIQUE, `user_id`, `status`, `amount`, `shipping_fee`, `discount`, `payable`, `address_snapshot` JSON, `idempotency_key` UNIQUE, `created_at`, `paid_at` | 地址存快照，用户改地址不影响历史订单 |
| `order_items` | `id`, `order_id`, `sku_id`, `title_snapshot`, `spec_snapshot`, `price`, `quantity` | 商品信息快照，防商品改名后订单显示错乱 |
| `order_status_logs` | `id`, `order_id`, `from_status`, `to_status`, `operator`, `note`, `created_at` | 状态机唯一入口，禁止直接 UPDATE status |
| `payments` | `id`, `order_id`, `trade_no` UNIQUE, `amount`, `status`, `channel`, `paid_at` | 回调幂等靠 `trade_no` 唯一 |
| `refunds` | `id`, `order_id`, `amount`, `status`, `reason`, `created_at` | 退款单独一张表，不覆盖支付记录 |
| `coupons` | `id`, `code` UNIQUE, `type`, `value`, `min_amount`, `starts_at`, `ends_at`, `total`, `used` | 类型：满减 / 折扣 |
| `coupon_redemptions` | `id`, `coupon_id`, `user_id`, `order_id`, `created_at` | `UNIQUE(coupon_id, user_id)` 限领一次 |

## 3. 订单状态机

```
                 ┌──────────┐
   create ──────▶│ CREATED  │
                 └────┬─────┘
          pay ok      │      cancel / timeout
        ┌─────────────┴──────────────┐
        ▼                            ▼
   ┌─────────┐                 ┌───────────┐
   │  PAID   │                 │ CANCELLED │  ← 释放 locked 库存
   └────┬────┘                 └───────────┘
        │ ship                     ▲
        ▼                          │ 退款完成
   ┌─────────┐    refund     ┌────────────┐
   │ SHIPPED │──────────────▶│ REFUNDING  │
   └────┬────┘                └─────┬──────┘
        │ confirm                   ▼
        ▼                     ┌────────────┐
   ┌───────────┐              │  REFUNDED  │
   │ COMPLETED │              └────────────┘
   └───────────┘
```

**实现要求**
- 所有状态变更走 `orderStatusService.transition(orderId, to, operator)`，内部：校验合法性 → `UPDATE orders SET status=? WHERE id=? AND status=?`（条件更新）→ 写 `order_status_logs`。
- 条件更新影响行数为 0 说明并发冲突，返回 409，不要重试覆盖。
- `CANCELLED` 与支付回调的竞态：以「订单状态条件更新」为唯一裁判，支付成功但订单已取消 → 进退款队列。

## 4. 库存扣减（超卖防线）

下单事务内按 `sku_id` 升序加锁，避免死锁：

```sql
START TRANSACTION;

-- 1) 锁定库存（乐观锁，version 防 ABA）
UPDATE stocks
   SET locked = locked + :qty,
       version = version + 1
 WHERE sku_id = :skuId
   AND available - locked >= :qty;

-- 影响行数为 0 → 库存不足，ROLLBACK，返回 409 STOCK_NOT_ENOUGH

-- 2) 写订单 + 明细 + 状态日志 + 幂等键
INSERT INTO orders (...) VALUES (...);
INSERT INTO order_items (...) VALUES (...);
INSERT INTO order_status_logs (...) VALUES (...);

COMMIT;

-- 3) 支付成功后扣减可用库存
UPDATE stocks SET available = available - :qty, locked = locked - :qty
 WHERE sku_id = :skuId AND locked >= :qty;
```

**幂等**：`orders.idempotency_key` 唯一索引；重复提交捕获唯一键冲突后查出原订单返回（HTTP 200/201 均可，需在 CHANGELOG 里约定，本契约为 201 + 同一 `orderNo`）。

## 5. 索引清单

| 表 | 索引 | 用途 |
| --- | --- | --- |
| `products` | `(status, category_id, created_at)` | 列表筛选 |
| `products` | `title` 前缀索引或全文索引 | 搜索 |
| `skus` | `(product_id)` | 详情聚合 |
| `cart_items` | `UNIQUE(cart_id, sku_id)` | 加购去重 |
| `orders` | `UNIQUE(order_no)`, `UNIQUE(idempotency_key)` | 查询 / 幂等 |
| `orders` | `(user_id, status, created_at DESC)` | 我的订单 |
| `orders` | `(status, created_at)` | 运营端待发货列表 |
| `order_items` | `(order_id)` | 详情 |
| `payments` | `UNIQUE(trade_no)` | 回调幂等 |
| `inventory_logs` | `(sku_id, created_at)` | 对账 |

## 6. 金额与并发约定

- 所有金额 `INT`（分），禁止 `FLOAT/DOUBLE`；前端展示 `(amount / 100).toFixed(2)`。
- 优惠计算顺序固定：**商品小计 → 满减 → 折扣 → 运费**，后端唯一计算，前端只展示。
- 订单号：`SM + yyyyMMdd + 6 位序列`，不要用自增 ID 暴露给前端。

## 7. 与课件旧版的差异（重要）

| 项 | 旧课件写法 | 本契约 | 影响 |
| --- | --- | --- | --- |
| 金额 | 元（浮点） | 分（整数） | 前端所有金额展示需 `/100` |
| 订单状态 | `pending/paid/done` | `CREATED/PAID/SHIPPED/COMPLETED/...` | 枚举映射表见 `CHANGELOG.md` |
| 库存字段 | `stock` 单字段 | `available` + `locked` | 判断可售用 `available - locked` |
| 下单幂等 | 无 | `Idempotency-Key` 必传 | 前端需生成 UUID |
| 地址 | 内联在订单 | `address_snapshot` JSON | 后端不要 join 当前地址表 |
