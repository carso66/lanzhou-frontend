# fe-05-ts-utils｜TypeScript 订单金额 / 优惠券叠加 / 类型守卫

> 对应课程：前端框架课程 · 第五篇《工程生态与 TypeScript》
> 预计用时：55 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 大促配置页允许运营自由组合优惠券：满减、折扣、满额立减。上线第一天就出了事故：

- 后端传回 `amountCents: "500"`（字符串），前端 `payable - amount` 变成了字符串拼接，实付金额显示成 `9000500`；
- 同一张券被配置了两次，用户被扣了两次；
- 折扣券和满减券叠加后，某笔订单实付算成了负数，支付网关直接拒单。

这一篇讲 TypeScript 的工程价值。本任务把事故现场还原成一组纯函数：所有外部输入都是 `unknown`，必须用**类型守卫**逐字段收窄；优惠券按顺序叠加，金额永远不能为负；最后汇总小计、优惠、运费、实付。Node 26 可直接运行 `.ts`（原生类型剥离），不装任何依赖。

金额统一为「分」整数。

## 学习目标

- 区分「类型断言」和「类型守卫」，能写出带 `value is T` 的运行时校验；
- 用可辨识联合（`kind`）建模三种优惠券，并在 `switch` 中穷尽处理；
- 用 `readonly` 参数表达「函数不修改入参」；
- 理解业务规则中的边界：负数、非整数、重复券、门槛判断、封底；
- 会用 `unknown` 承载外部数据，而不是 `any`。

## 操作步骤

1. 打开 `src/order.ts`，跑 `npm test` 看红；先只修 `isCartLine`。
2. **TODO(1)**：实现 `isCartLine` / `isCoupon`。注意 `Number.isInteger`、正数、`category` 白名单，以及对 `null` 的保护。
3. **TODO(2)**：实现 `parseCouponList`：过滤 + 按 `code` 去重。
4. **TODO(3)**：实现 `calcSubtotal`（过滤非法行）与 `applyCoupons`（顺序叠加、门槛判断、封底 0）。
5. **TODO(4)**：实现 `calculateOrder`，处理包邮门槛与空购物车。
6. 跑 `npm test` 全绿；如果本机有全局 `tsc`，再跑 `npm run typecheck` 看严格模式是否通过（没有 tsc 可跳过，不要 `npm install`）。
7. 打开 `tsconfig.json`，尝试把 `strict` 改成 `false` 再改回来，观察哪些地方会失去保护。
8. 对照 `solution/order.ts`。

## 验收标准

```bash
cd coding-tasks/fe-05-ts-utils
npm test          # 10 个 test 全部通过
npm run typecheck # 可选：本机有 tsc 时，strict 模式零报错
```

- [ ] 所有外部输入先校验后使用，`unknown` 不经过断言直接参与运算算不合格；
- [ ] `parseCouponList` 能过滤脏数据并对同 code 去重；
- [ ] 三种券按顺序叠加，门槛券不满足时跳过且不出现在 `appliedCoupons`；
- [ ] 任何情况下 `payable` / `totalCents` 不为负；
- [ ] 运费规则与 `freeShipping` 一致；空购物车总价为 0。

## 思考题

1. `as CartLine` 和 `isCartLine` 在运行时有什么区别？为什么说「类型断言是写给编译器看的谎言」？
2. 当前优惠券按传入顺序生效，`percent` 在前还是在后会导致最终金额不同。业务上应该由谁决定顺序？如果要求「系统自动选最优顺序」，你会怎么设计（提示：券少时可否枚举）？
3. `isCoupon` 里用了 `switch (coupon.kind)` 且 `default` 返回 false。如果以后新增 `kind: 'gift'`，TypeScript 会在哪些地方提醒你补逻辑？这和 `never` 检查有什么关系？

## 参考答案

参考答案在 `solution/order.ts`：

```bash
cp solution/order.ts src/order.ts && npm test
# 验证后请恢复 TODO 版本再交给学员
```
