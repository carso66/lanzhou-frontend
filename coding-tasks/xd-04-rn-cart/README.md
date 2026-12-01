# xd-04-rn-cart｜RN 结算底栏契约 + 跨端状态归一化

> 对应课程：跨端与大前端课程 · 第四篇《ReactNative 跨端实战》
> 预计用时：45 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 的购物车同时存在于 iOS App、Android App 和 H5。三端字段命名各自为政：

| 概念 | iOS | Android | Web |
| --- | --- | --- | --- |
| 商品 ID | `sku` | `productId` | `id` |
| 单价（分） | `priceCents` | `unit_price_cents` | `unitPriceCents` |
| 数量 | `qty` | `quantity` | `count` |
| 勾选 | `selected` | `checked` | `selected` |
| 优惠券 | `couponCode` | `coupon_code` | `voucherCode` |

结果 RN 结算底栏组件里写满了 `item.productId || item.sku || item.id`，一次新增字段就三端各改一遍，Android 的 `checked: 0` 还曾把「未勾选」当成真值。这一篇讲 RN 跨端实战，核心工程手段就是**在数据进入组件前做归一化**，让组件只依赖一份稳定契约。

本任务实现两层：`normalizeCartPayload`（跨端 → 标准 CartState）与 `buildCheckoutBarModel`（标准状态 → 底栏 props），全部是纯函数，可用 Node 直接测试，不需要安装 React Native。

## 学习目标

- 用一张映射表消除跨端字段差异，新增端只改一处；
- 区分「数据归一化」与「组件展示」，组件不感知平台；
- 设计稳定的组件 props 契约（visible / canCheckout / label / accessibilityLabel）；
- 处理部分选中、全选、优惠券、空态等边界；
- 用不可变更新实现选择态切换，理解 RN `FlatList` 的引用比较需求。

## 操作步骤

1. 打开 `src/checkout.js`，先跑 `npm test`，看清 6 组失败分别对应哪个 TODO。
2. **TODO(1)** `normalizeLines`：先支持 iOS 字段，再补 Android / Web 别名；最后加非法行过滤与数量上限 99。
3. **TODO(2)** `normalizeCartPayload`：为三个平台建映射表，未知平台抛 `TypeError`；空结构返回空数组。
4. **TODO(3)** `summarize`：只统计 `selected` 的行；`SAVE10` 四舍五入、`MINUS5` 封顶小计。
5. **TODO(4)** `buildCheckoutBarModel`：按注释构造 props，注意空态 / 全不选两种 `disabledReason`，以及金额两位小数。
6. **TODO(5)** `toggleLine` / `setAllSelected`：不可变更新；无变化时返回原引用。
7. 全绿后，在测试里加一个「iOS 传 selected: 0」的用例，确认归一化后是 `false`。
8. 对照 `solution/checkout.js`，重点看映射表如何避免 `if (platform === ...)` 的分支扩散。

## 验收标准

```bash
cd coding-tasks/xd-04-rn-cart
npm test   # 10 个 test 全部通过
```

- [ ] 三端字段都能归一化成同一份 `CartState`；
- [ ] 非法行被过滤，数量超过 99 被夹取，`checked: 0` 归一化为 `false`；
- [ ] 未知平台抛 `TypeError`，结构缺失按空处理；
- [ ] 金额只统计选中行，优惠券规则正确且合计不为负；
- [ ] 底栏 props 的空态 / 全不选 / 部分选中 / 全选四种状态文案与无障碍标签正确；
- [ ] 选择态更新不修改原 state，无变化时返回原引用。

## 思考题

1. 归一化应该放在网络层、状态管理层，还是组件内部？三者的取舍是什么？如果后端某天把字段改成嵌套结构，哪种位置改动最小？
2. `accessibilityLabel` 为什么要单独构造，而不是直接让读屏软件读 `label + subLabel`？在 RN 里 `accessibilityRole="button"` 和 `disabled` 又分别影响什么？
3. 当前 `toggleLine` 每次只复制被改的行，未改的行复用引用。这对 `FlatList` 的 `extraData` / `React.memo` 有什么影响？如果三端合计 500 个 SKU，点击全选会带来什么性能问题，如何优化？

## 参考答案

参考答案在 `solution/checkout.js`：

```bash
cp solution/checkout.js src/checkout.js && npm test
# 验证后请恢复 TODO 版本再交给学员
```
