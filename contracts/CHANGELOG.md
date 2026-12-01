# 契约变更记录

## v1.0.0（2026-11-30）

首次统一前端第八篇与 Node 第八篇的两套接口。

### 新增
- `openapi.yaml`：认证（登录 / 刷新 / 登出）、商品、购物车、订单、支付回调、管理端共 14 个操作，每个操作带 `x-acceptance` 对应 `考核方案.md` 附录 B 的验收编号。
- `erd.md`：13 张表、订单状态机、库存扣减 SQL、索引清单。
- `Idempotency-Key` 下单幂等、`trade_no` 支付回调幂等。

### 作废字段（旧课件里出现过的写法）

| 作废写法 | 替代 | 说明 |
| --- | --- | --- |
| `price` 用元、浮点 | `price` 整数分 | 旧前端第八篇示例 `price: 19.9` |
| `order.status = 'pending' / 'done'` | `CREATED` / `COMPLETED` | 旧 Node 第八篇状态机 |
| `stock` 单字段 | `available` + `locked` | 需要拆成两列才能防超卖 |
| `total` | `payable` | 语义更明确：应付 |
| `POST /order/create` | `POST /orders` | REST 风格统一 |
| `GET /product/list` | `GET /products` | 同上 |
| `token` | `accessToken` + `refreshToken` | 双令牌 |

### 迁移建议
1. 后端先按 `erd.md` 建表，再按 `openapi.yaml` 起 Mock，前端用 Mock 并行开发。
2. 前端把金额格式化集中到一个 `formatMoney(cents)`，不要在组件里散落 `/100`。
3. 状态文案映射单独一个文件（`CREATED → 待支付` 等），不要在模板里写 if-else。

---

后续变更模板：

## v1.x.0（YYYY-MM-DD）
### 新增 / 变更 / 废弃
- 接口：…
- 字段：…（是否破坏性：是/否）
- 影响页面：…
