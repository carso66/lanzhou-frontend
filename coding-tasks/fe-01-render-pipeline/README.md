# fe-01-render-pipeline｜渲染流水线 / 强制同步布局 / 事件循环

> 对应课程：前端框架课程 · 第一篇《Web 运行机制与前端开发基础》
> 预计用时：45 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 大促首屏上线后，商品列表页在千元安卓机上明显卡顿：

- 首屏 JS 一口气跑了 90ms，后面的样式、布局、绘制全被挤到下一帧，用户看到 300ms 白屏；
- 商品卡片轮播里每帧都先改 `style.width`、再读 `offsetHeight`，一次滚动触发 40 多次强制同步布局；
- 运营给商品图加了 `box-shadow`，滚动时整块区域重绘，FPS 从 60 掉到 28；
- 埋点回调、`Promise.then`、`requestAnimationFrame`、`setTimeout` 混在一起，没人说得清谁先执行。

这一篇讲浏览器如何把 HTML/CSS/JS 变成屏幕上的像素，以及事件循环如何调度这些工作。本任务把「一帧的预算」「读写交错」「CSS 属性触发哪个阶段」「宏任务/微任务/rAF 的顺序」抽象成纯函数，用 `node --test` 直接验证。零依赖、断网可跑。

## 学习目标

- 说清关键渲染路径：`js → style → layout → paint → composite`，知道哪些阶段可以跳过；
- 用 `16.7ms` 帧预算给渲染任务装帧，识别超过一帧的长任务；
- 识别 layout thrashing：同一帧内 `write` 后立刻 `read` 会强制同步布局；
- 按 CSS 属性判断失效阶段（composite-only / 重绘 / 重排）；
- 区分同步代码、微任务、`requestAnimationFrame`、定时器的执行优先级。

## 操作步骤

1. 打开 `src/render-pipeline.mjs`，先读顶部注释和每个 TODO 的输入输出约定，跑 `npm test` 看红。
2. **TODO(1)** `normalizeRenderJobs`：逐项校验 `id / phase / costMs`，trim id，同 id 去重，cost 保留两位小数。
3. **TODO(2)** `planFrames`：按预算贪心装帧；单任务超预算要独占一帧并标记 `overspent`；`maxFrames` 用完后剩余任务进入 `deferred`。
4. **TODO(3)** `detectForcedLayout`：维护「布局脏」标记，写后第一次读记一条记录；`frame` 清空标记。
5. **TODO(4)** `stagesForStyleChange`：把属性分成 composite-only、paint、layout 三类，未知属性保守按 layout 处理。
6. **TODO(5)** `simulateEventLoop`：按 `sync → microtask → raf → timeout` 的固定优先级输出 label 顺序。
7. 跑 `npm test` 全绿，对照 `solution/render-pipeline.mjs`。
8. 打开浏览器 DevTools 的 Performance 面板，录一次商品列表滚动，找一条 Layout 记录，看看它前后是否有 `read` 调用。

## 验收标准

```bash
cd coding-tasks/fe-01-render-pipeline
npm test          # 11 个 test 全部通过
```

- [ ] 非法任务被过滤，同 id 只保留第一次出现，costMs 四舍五入到两位小数；
- [ ] 帧预算边界正确（刚好等于预算仍可放入），单帧超预算标记 `overspent`；
- [ ] `maxFrames` 为 0 / 1 时 `deferred` 完整保留剩余任务顺序；
- [ ] 一次 write 后的连续多次 read 只记录第一次；`frame` 后的 read 不记录；
- [ ] `transform/opacity/filter` 只触发合成，`color` 触发重绘，`width` 触发重排；
- [ ] 事件循环顺序为 sync → microtask → rAF → timer，非法步骤被忽略。

## 提示

- 归一化时先校验再 `trim` / 去重，`Number.isFinite` 比只判断 `> 0` 更安全；
- 装帧用一个 `current` 帧对象，放不下就关帧；达到 `maxFrames` 后记得把剩余任务逐个推进 `deferred`；
- 强制布局检测只需要一个 `dirty` 布尔值 + `lastWrite`；遇到 `frame` 时两者一起清空；
- 事件循环可以先用四个数组分组，最后按顺序拼接。

## 思考题

1. 真实浏览器里，`setTimeout(fn, 0)` 和 `requestAnimationFrame(fn)` 谁先执行？为什么本任务的固定顺序只是一个教学简化？请举一个两者顺序相反的切实例。
2. 为什么 `transform` 和 `opacity` 通常只触发合成，而 `width` 会触发完整的 layout？如果给元素加 `will-change: transform`，流水线会发生什么变化？
3. `planFrames` 采用「保持输入顺序的贪心装帧」。如果允许调整任务顺序（比如先跑所有 `composite` 任务），首帧体验会更好还是更差？有什么风险？

## 参考答案

参考答案在 `solution/render-pipeline.mjs`：

```bash
cp solution/render-pipeline.mjs src/render-pipeline.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
