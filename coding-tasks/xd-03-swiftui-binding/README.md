# xd-03-swiftui-binding｜SwiftUI @State / @Binding 单向数据流

> 对应课程：跨端与大前端课程 · 第三篇《iOS 原生与 SwiftUI 实战》
> 预计用时：45 分钟（时间盒 30–60 分钟）
>
> 零第三方依赖：无需 `npm install`，断网可跑，只用 Node.js 内置的 `node --test`。

## 任务背景

StarMall iOS 端商品详情页的「数量步进器」上线后，客服收到一类固定投诉：

- 在详情页把数量从 1 加到 3，步进器数字变了，但底部「合计 ¥xx」一直不动；
- 切到购物车再切回详情页，数量又变回 1；
- 把优惠券从 `SAVE10` 改成 `MINUS5`，券标签更新了，订单摘要里的优惠金额却没变。

排查发现是数据流建模错了：子视图把 `qty` 声明成了自己的 `@State`，拿到的是父级传进来的**初始值副本**；改动只写进了副本，真正的来源 `cart.qty` 从未变化。这一篇讲 SwiftUI 的单一事实来源与单向数据流：`@State` 由视图自己持有，`@Binding` 则是对父级状态的读写引用，写入必须回到源。

> 本任务**不依赖 Xcode、不依赖 iOS 模拟器**，练的是 SwiftUI 的数据流模型。真实 SwiftUI 还有 `ObservableObject`、`@EnvironmentObject`、属性包装器的存储位置等细节；本题聚焦最核心的一条：**值从源读出，经 `@Binding` 写回源，读该值的视图重新渲染**。

## 学习目标

- 区分 `@State`（视图私有）与 `@Binding`（指向源的可读写引用）；
- 用不可变路径写入实现「改一个字段，路径外引用不变」；
- 能算出一次写入后哪些视图需要重新渲染（dirty）；
- 理解同名 `@State` 与 `@Binding` 是建模错误，而不是「后者覆盖前者」；
- 用快照对比代替手工维护依赖表，验证视图更新范围。

## 操作步骤

1. 打开 `src/binding.mjs`，先读顶部视图 / store 结构，跑 `npm test` 看红。
2. **TODO(1)** `readPath`：按点路径读取，支持数组下标；缺失层返回 `undefined`，非法路径抛 `TypeError`。
3. **TODO(2)** `writePath`：只复制路径上的容器，兄弟节点复用引用；中间层不存在时创建对象 / 数组，不修改入参。
4. **TODO(3)** `resolveViewState`：按 `reads` 合并 `local` 与 `bindings`；同名视为建模错误，直接抛错。
5. **TODO(4)** `renderTree`：先序输出 `{ id, values }` 快照，重复 id 抛错。
6. **TODO(5)** `applyBindingEdit`：先拒绝 `@State` 写入，再写回 store，比较前后快照得到 `dirtyViewIds`；值未变化时返回原 store。
7. 全绿后对照 `solution/binding.mjs`，重点看 dirty 对比为什么用「读到的值」而不是「整个 store」。
8. 在测试里补一个「两个视图绑定同一路径，只改其中一个」的用例，确认 dirty 里两个视图都出现。

## 验收标准

```bash
cd coding-tasks/xd-03-swiftui-binding
npm test   # 13 个 test 全部通过
```

- [ ] 点路径读写正确，数组下标可用，非法路径抛 `TypeError`；
- [ ] `writePath` 不修改原 store，路径外兄弟节点保持原引用；
- [ ] `resolveViewState` 正确合并 `@State` 与 `@Binding`，缺省键为 `undefined`；
- [ ] 同名 `local` / `bindings` 键抛 `TypeError`；
- [ ] 快照按先序输出，重复视图 id 抛 `TypeError`；
- [ ] 改 `qty` 后，所有读取 `qty` 的视图进入 dirty，优惠券视图不受影响；
- [ ] 值未变化时返回原 store 引用，dirty 为空；
- [ ] 把 `@State` 当 `@Binding` 写、未知视图、未知绑定名都会抛 `TypeError`。

## 提示

- `writePath` 只复制路径经过的容器；没经过的兄弟节点直接复用原引用，测试会用 `===` 检查这一点。
- 判断视图是否需要重绘，比较的是「本次读到的值」，不是 store 对象本身；store 换了新引用但值没变，不应该产生 dirty。
- `applyBindingEdit` 先查 `local` 再查 `bindings`：同名时 `@State` 优先报错，而不是让绑定悄悄覆盖。

## 思考题

1. `@State` 的生命周期跟随视图身份（identity）。如果列表行没有稳定 id，SwiftUI 重建视图时 `@State` 会发生什么？本题的 `viewId` 在真实 SwiftUI 里对应什么？
2. 为什么 `@Binding` 不是「把值复制过来再同步回去」，而是一个引用？如果子视图持有的是 `@State` 副本，父级后续更新还能传进去吗？
3. `ObservableObject` + `@Published` 与 `@State` 的更新粒度有什么不同？本题的「读取值变化才 dirty」模型，能否直接套到 `ObservableObject` 上？

## 参考答案

参考答案在 `solution/binding.mjs`：

```bash
cp solution/binding.mjs src/binding.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
