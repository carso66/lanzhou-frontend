# xd-05-flutter-layout｜Flutter Widget 树与约束布局

> 对应课程：跨端与大前端课程 · 第五篇《Flutter 跨端布局与渲染》
> 预计用时：50 分钟（时间盒 30–60 分钟）
>
> 零第三方依赖：无需 `npm install`，断网可跑，只用 Node.js 内置的 `node --test`。

## 任务背景

StarMall Flutter 版商品详情页在横竖屏切换时出现两类事故：

- 竖屏正常的「顶部 banner + 商品列表 + 底部下单栏」，转到横屏后列表被压成一条缝，底部栏盖住商品信息；
- 部分 Android 机型上，商品卡右侧出现黄黑斜纹，日志提示 `A RenderFlex overflowed by 84 pixels`；
- 设计师要求「详情内容占满剩余高度」，开发却给内容写死了 `height: 700`，导致小屏溢出、大屏留白。

这一篇讲 Flutter 的布局协议。它和 Web 最大的不同是：**父节点只向下传约束（BoxConstraints），子节点自己决定尺寸再向上返回；父节点拿到尺寸后才决定摆放位置**。`Expanded` 的本质是「把剩余主轴空间按 flex 比例变成紧约束」，不是「设置高度百分比」。

> 本任务**不依赖 Flutter SDK、不依赖模拟器**，练的是 RenderObject 布局模型。真实 Flutter 还有 `RenderBox`、`performLayout`、`markNeedsLayout`、RelayoutBoundary 等机制；本题只实现「约束下行 / 尺寸上行」这一层纯计算，足以解释横竖屏错位与 overflow 的根因。

## 学习目标

- 理解 `BoxConstraints` 的 min / max 语义，以及紧约束与松约束的区别；
- 掌握「约束向下传、尺寸向上返」的两趟布局过程；
- 实现 Padding / SizedBox 对子约束的收缩与显式尺寸的紧约束；
- 实现 Row / Column 的主轴排列、flex 分配、交叉轴对齐与 overflow 判定；
- 能解释同一棵 Widget 树在竖屏与横屏下为什么得到不同尺寸。

## 操作步骤

1. 打开 `src/layout.mjs`，先读顶部节点类型与简化约定，跑 `npm test` 看红。
2. **TODO(1)** `normalizeConstraints`：补默认值（min=0、max=Infinity），拒绝负数、NaN、`min > max`。
3. **TODO(2)** `constrainSize`：把尺寸夹到 `[min, max]`，`Infinity` 夹到 max，NaN 抛 `RangeError`。
4. **TODO(3)** `layoutBox`：叶子按固有尺寸夹取；box 先用 `父约束 - 2×padding` 得到子约束，显式宽高变紧约束，最后自身尺寸 = 子尺寸 + padding。
5. **TODO(4)** `layoutFlex`：先布局非 flex 子节点并累加主轴，再把剩余空间按 flex 比例分给 flex 子节点；处理 `mainAxisSize`、`crossAxisAlignment` 与 overflow。
6. **TODO(5)** `layout`：归一化约束并分发到 box / flex，未知类型抛 `TypeError`。
7. 全绿后对照 `solution/layout.mjs`，重点看 flex 子节点为什么拿到的是「紧的主轴约束」。
8. 把竖屏用例的 `maxHeight` 改成 300，观察哪些节点开始 `overflow: true`，并思考应该由哪一层吸收溢出。

## 验收标准

```bash
cd coding-tasks/xd-05-flutter-layout
npm test   # 14 个 test 全部通过
```

- [ ] 约束缺省值、负数、NaN、`min > max` 校验正确；
- [ ] `constrainSize` 上下夹取正确，Infinity / -Infinity 处理正确；
- [ ] 叶子节点按固有尺寸与约束取交集；
- [ ] Padding 正确收缩子约束，子节点偏移 `(padding, padding)`；
- [ ] 显式 width / height 变成紧约束，子节点不会超过它；
- [ ] 父级紧约束优先于显式尺寸（父级要求 390 时，`width: 100` 也会被拉到 390）；
- [ ] Column 固定子节点超高时 `overflow: true`，偏移按主轴累加；
- [ ] Expanded / flex 子节点按比例吃掉剩余空间；
- [ ] `center` / `stretch` 交叉轴对齐偏移正确；
- [ ] `mainAxisSize: 'min'` 时主轴收缩为子节点总和；
- [ ] 同一棵树在 844×844 与 844×390 下得到不同内容高度且不误报 overflow；
- [ ] 无界主轴上使用 flex 抛 `RangeError`。

## 提示

- 每个入口函数都先 `normalizeConstraints`，不要让「已归一化」成为隐含前提。
- flex 布局要两趟：先把非 flex 子节点布局完、算出剩余主轴，再给 flex 子节点发紧约束；顺序反过来会拿到错误的剩余值。
- 处理 `Infinity` 要显式判断：`mainAxisSize: 'max'` 或无界主轴上的 flex，在真实 Flutter 里同样是非法约束。

## 思考题

1. 为什么 Flutter 不让父节点直接设置子节点尺寸，而是传约束？如果父节点强行给紧约束（min = max），子节点的固有尺寸还有意义吗？
2. `Expanded` 与 `Flexible` 的区别是什么？本题的 flex 子节点拿的是紧约束（`share..share`），如果改成松约束（`0..share`），布局结果会怎样变化？
3. `overflow` 为什么只是画黄黑条纹警告，而不是自动把子节点压小？如果让你在「详情内容」外层加一层滚动容器，约束会怎样变化，overflow 还会出现吗？

## 参考答案

参考答案在 `solution/layout.mjs`：

```bash
cp solution/layout.mjs src/layout.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
