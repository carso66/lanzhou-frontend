# fe-04-vue-cart｜Vue 响应式购物车：reactive + computed 单测

> 对应课程：前端框架课程 · 第四篇《Vue3 响应式实战》
> 预计用时：50 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 的购物车抽屉在 Vue 版本里出现一个经典问题：运营在后台把某个商品的价格改了，用户打开购物车，小计没变，必须刷新页面才更新；而另一些页面又「更新得太多」，随便改个备注就整页重算。

Vue 的答案是 **响应式依赖追踪 + computed 缓存**：谁读了什么，系统自己记；依赖不变，computed 就不重算。本任务不安装 Vue，而是用 `Proxy` + `WeakMap` 亲手搭一个迷你响应式系统（约 80 行），再基于它实现购物车 store。做完你会真正理解 `reactive` / `computed` / `effect` 三者是怎么咬合的——这些知识可以 1:1 迁移到 Vue 3 和 React 的 `useSyncExternalStore`。

金额仍用「分」整数。

## 学习目标

- 用 `Proxy` 的 `get/set` 实现依赖收集（track）与触发（trigger）；
- 理解 effect 执行前为什么要 `cleanup` 旧依赖；
- 实现带 `dirty` 标记的惰性 computed：定义不求值、读时求值、依赖变才失效；
- 让 computed 能链式依赖另一个 computed；
- 用「可变 state + 派生 computed」写出购物车 store，区分状态与派生数据。

## 操作步骤

1. 打开 `src/cart-store.js`，先跑 `npm test` 看有哪些红。
2. **TODO(1)**：补全 `track` / `trigger`，数据结构 `WeakMap → Map → Set`。
3. **TODO(2)**：实现 `ReactiveEffect.run()` 与 `stop()`；注意 `try/finally` 恢复 `activeEffect`，以及每次 run 前 cleanup。
4. **TODO(3)**：实现 `reactive` 的 get/set（嵌套对象要递归代理，同值写入不触发）。
5. **TODO(4)**：实现 `computed`：用 `dirty` + scheduler 实现「惰性重算」，并在读取时对外 track 自己的 `value`。
6. **TODO(5)**：实现 store 的 4 个方法与 4 个 computed getter；先让 `subtotal` 通，再做 `discount → total` 链。
7. 跑 `npm test` 全绿后，故意删掉 `cleanup` 一行，观察是否有测试变红，理解它防的是什么。
8. 对照 `solution/cart-store.js`。

## 验收标准

```bash
cd coding-tasks/fe-04-vue-cart
npm test   # 7 个 test 全部通过
```

- [ ] 修改 reactive 对象会触发读取过该属性的 effect；写入相同值不触发；
- [ ] 数组 `push` 和嵌套对象属性修改同样能触发；
- [ ] computed 定义时不求值，连续读取只算一次，依赖变化后读取才重算；
- [ ] computed 可以依赖 computed，且只重算一次；
- [ ] store 的增删改、券规则、合计不为负全部正确。

## 思考题

1. 为什么 `ReactiveEffect.run()` 每次执行前要 cleanup？请举一个 `if (flag) a.x else b.x` 的场景，说明不清理会发生什么。
2. `computed` 的 scheduler 里有一句 `if (!dirty)`。如果去掉这个判断，链式 computed 会出现什么现象？和 Vue 源码里的实现对照一下。
3. 如果购物车商品数量改成 500 件，`subtotal` 只依赖 price/qty，为什么改 `coupon` 不会让它重算？这套机制在大型列表页有什么性能风险，又该如何规避？

## 参考答案

参考答案在 `solution/cart-store.js`。建议先独立完成再对照：

```bash
cp solution/cart-store.js src/cart-store.js && npm test
# 验证后请恢复 TODO 版本再交给学员
```
