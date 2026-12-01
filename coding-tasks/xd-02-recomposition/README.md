# xd-02-recomposition｜Compose 重组范围与状态依赖图

> 对应课程：跨端与大前端课程 · 第二篇《Android 原生与 Compose 实战》
> 预计用时：40 分钟（时间盒 30–60 分钟）
>
> 零第三方依赖：无需 `npm install`，断网可跑，只用 Node.js 内置的 `node --test`。

## 任务背景

StarMall Android 端用 Compose 重写商品详情页后，连续出了三起「界面不刷新」事故：

- 点击「加入购物车」，底部角标一直停在 0，退出重进才更新；
- 修改商品数量后，整个商品列表闪一下，价格区和推荐位全部重绘；
- 购物车角标在部分机型上刷新了，部分机型没刷新，排查发现两处读的不是同一个状态键。

这一篇讲 Compose 的组合与重组。Compose 的核心不是「数据一变就重绘整棵树」，而是**每个 Composable 在组合时登记自己读了哪些状态；状态变化后，只有登记过的 scope 会被标记为失效并重组，参数稳定的子节点会被跳过**。本任务把这条规则抽象成「状态键 → 读取者」的依赖图，用纯函数推演一次 `setState` 之后哪些节点需要重组。

> 本任务**不依赖 Android Studio、不依赖模拟器**，练的是 Compose 运行时模型。真实 Compose 的 slot table、快照系统更复杂，但「谁读了什么、谁需要重组、哪些子节点可以跳过」的判定逻辑与本题一致。

## 学习目标

- 理解重组（recomposition）的触发条件：读取了发生变化的状态，而不是「父组件更新了」；
- 理解 `skippable`（参数稳定）对子节点跳过的意义；
- 能用依赖索引回答「改这个状态会影响哪些组件」；
- 区分「父级重组带动」与「子节点因自身依赖独立重组」；
- 学会在建模阶段校验组件树（重复 id、非法 reads），避免线上出现「两处读的不是同一个键」。

## 操作步骤

1. 打开 `src/recomposition.mjs`，先读顶部的组件树与重组规则注释，跑 `npm test` 看红。
2. **TODO(1)** `diffState`：用 `Object.is` 做浅比较；注意键顺序与 `null` / `undefined` 入参。
3. **TODO(2)** `collectReaders`：先序遍历，建立「状态键 → 组件 id 列表」索引，同键去重。
4. **TODO(3)** `recomposeTree`：先看自身 reads 是否命中，再看父级是否因 `skippable === false` 带动；父级被跳过时，子节点仍可独立重组。
5. **TODO(4)** `validateTree`：校验 id 唯一、reads 是字符串数组、skippable 是布尔、children 是数组。
6. **TODO(5)** `simulateStateChange`：串起 diff 与 recompose，返回完整推演结果。
7. 全绿后对照 `solution/recomposition.mjs`，重点看 `reasons` 为什么优先记 `'state'` 而不是 `'parent'`。
8. 在测试里补一个「同一个组件读取两个键，只改其中一个」的用例，确认它只重组一次。

## 验收标准

```bash
cd coding-tasks/xd-02-recomposition
npm test   # 10 个 test 全部通过
```

- [ ] 状态新增 / 删除 / 修改都能被 `diffState` 识别，`NaN -> NaN` 不算变化；
- [ ] 依赖索引按先序记录所有读者，同一个键的重复声明只记一次；
- [ ] 只改了 `cartCount` 时，只有 `cart-badge` 重组，商品卡不重组；
- [ ] 父级因自身 reads 重组时，参数稳定的子节点被跳过；
- [ ] `skippable: false` 会随父级重组，并继续向下传播；
- [ ] 父级被跳过时，读取了变化键的子节点仍能独立重组；
- [ ] 重复 id、非法 reads / children 能被 `validateTree` 拦住；
- [ ] `simulateStateChange` 端到端返回 changedKeys、recomposed、reasons、skipped、total。

## 提示

- `diffState` 的键集合 = 旧对象的键 + 新对象新增的键，用 `Object.hasOwn` 判断，避免把原型链上的键算进来。
- `recomposeTree` 里的 `parentRecomposed` 只表示「父级这次重组了」，不要和「节点自己是否重组」混成一个变量，否则 `skippable` 会失效。
- 先 `validateTree` 再遍历；否则重复 id 会让 `reasons` 悄悄覆盖，测试很难定位。

## 思考题

1. Compose 的 `derivedStateOf` 与普通 `remember { state.value * 2 }` 在依赖登记上有什么区别？如果把本题的 `reads` 换成「只登记真正参与 UI 的键」，哪些节点可以从依赖图里删掉？
2. 为什么「参数稳定」能让子节点跳过重组？一个 `List<CartLine>` 从 Kotlin 侧传进 Composable 时，什么样的写法会让它变成不稳定参数？
3. 本题把父级重组建模为「稳定子节点全部跳过」。真实 Compose 里，父级重组时子节点的 lambda 参数每次都会新建，为什么仍然可能被跳过？这和 `remember` / lambda 捕获有什么关系？

## 参考答案

参考答案在 `solution/recomposition.mjs`：

```bash
cp solution/recomposition.mjs src/recomposition.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
