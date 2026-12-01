# fe-02-reactivity-engine｜响应式依赖收集 + 虚拟 DOM keyed diff

> 对应课程：前端框架课程 · 第二篇《框架核心思想与工程化》
> 预计用时：60 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 购物车改成「自研轻量状态层」后，线上出现三类问题：

- 修改购物车里某个商品的 `qty`，商品列表、优惠提示、底部合计全都重算，页面卡到 12 FPS——状态层根本没有依赖收集，只会全量通知；
- 合计金额每渲染一次就重算一次，即使商品没变；运营改了一个不相关的 `couponCode`，合计也被标脏；
- 购物车列表按「序号」diff，用户把第 3 件商品拖到第 1 位后，输入框内容串到了别的商品上，商品图也闪了一下。

这一篇讲框架的两个核心机制：**响应式依赖收集**与**虚拟 DOM diff**。本任务要求你实现一个教学版迷你引擎：`reactive`（Proxy 拦截）、`effect`（自动追踪 + 清理旧依赖）、`computed`（惰性 + 缓存），以及按 `key` 比较列表、产出 `remove / insert / move` 补丁的 `diffKeyed`。全部纯 JS、零依赖，不涉及真实 DOM。

## 学习目标

- 用 `Proxy` 的 `get/set` 实现依赖收集与触发；
- 理解为什么 effect 重跑前必须清理旧依赖（条件分支的幽灵依赖）；
- 理解 computed 的脏标记：惰性求值、缓存、变更后通知下游 effect；
- 用 keyed diff 区分「移动节点」与「销毁重建」，知道为什么列表不能用 index 当 key；
- 会用「先产出补丁、再应用补丁」的方式验证 diff 的正确性。

## 操作步骤

1. 打开 `src/reactivity.mjs`，先读顶部注释，跑 `npm test` 看红。
2. **TODO(1)** `reactive`：校验入参；`get` 里调用自己的 `track`，`set` 里同值不触发、变值才 `trigger`。
3. **TODO(2)** `effect`：立即执行一次；用 `activeEffect` 记录当前副作用；重跑前清理旧依赖；返回 `stop()`。
4. **TODO(3)** `computed`：用 `dirty` 标记 + 内部 effect；读 `.value` 时才求值；把自己登记为下游 effect 的依赖。
5. **TODO(4)** `diffKeyed`：先 remove，再用 working 数组从左到右做 move/insert，注意 `from/index` 是「删除后」的下标。
6. **TODO(5)** `applyPatches`：返回新数组，逐条校验并应用补丁；非法补丁要抛错。
7. 跑 `npm test` 全绿；再对照 `solution/reactivity.mjs`，重点看 `cleanupEffect` 与 computed 的 `scheduler`。
8. 思考题 2 的「列表用 index 当 key」可以在纸上模拟一遍：`[A,B,C]` 变成 `[C,A,B]`，哪些输入框会串？

## 验收标准

```bash
cd coding-tasks/fe-02-reactivity-engine
npm test          # 12 个 test 全部通过
```

- [ ] 修改未读过的 key 不会让 effect 重跑；同值赋值不触发；
- [ ] 条件分支切换后，旧分支的依赖被清理，不再触发；
- [ ] `stop()` 后 effect 不再执行；
- [ ] computed 创建时不执行、重复读不重算、依赖变化后下一次读才重算；
- [ ] effect 读取 computed 时，computed 的变化能唤醒 effect；
- [ ] keyed diff 对 `[a,b,c] → [b,a,d]` 产出 `remove c / move b 1→0 / insert d@2`；
- [ ] 补丁按顺序应用后等于新列表，且原列表不被修改；非法 key / 补丁抛对应错误。

## 提示

- 依赖表用 `WeakMap<target, Map<key, Set<effect>>>`；effect 被登记进 dep 的同时，也要把 dep 记进自己的 `deps` 数组，方便清理；
- effect 每次重跑前先清理旧依赖，否则条件分支切换后旧 key 仍会触发它；
- computed 的 scheduler 只做两件事：`dirty = true` 和通知下游，不要在数据变化时立刻求值；
- diff 的 `from` / `index` 都是「删除完成后」的工作数组下标，边遍历边维护 `working`。

## 思考题

1. `trigger` 里为什么要先 `[...dep]` 复制一份再遍历？如果直接遍历原 Set，effect 在重跑时清理依赖会发生什么？
2. 为什么虚拟列表要用业务 `key` 而不是数组下标？用下标时，`[A,B,C] → [C,A,B]` 会产出什么补丁？对组件内部状态（输入框、滚动位置）有什么影响？
3. 当前 `reactive` 只代理第一层。要让 `state.user.name = 'x'` 也响应式，你会怎么改 `get`？这样做有什么性能与循环引用风险？

## 参考答案

参考答案在 `solution/reactivity.mjs`：

```bash
cp solution/reactivity.mjs src/reactivity.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
