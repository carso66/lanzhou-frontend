# xd-01-safe-area｜刘海屏 / 安全区 / 多端容器适配

> 对应课程：跨端与大前端课程 · 第一篇《大前端全景与混合容器》
> 预计用时：45 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 的活动页同时跑在 H5、小程序 WebView、App 内嵌容器和桌面浏览器里。上线后收到三类投诉：

- iPhone 15 Pro 上顶部标题被灵动岛遮住，底部「立即购买」被 Home Indicator 压住；
- 横屏时左右刘海把商品图切掉一半；
- 桌面端内容从 375 直接拉满 1440，卡片宽得像横幅。

这一篇讲大前端全景与混合容器。跨端布局的第一原则是：**不要直接拿视口坐标画界面**，而是先算出「安全区」，再在安全区内做容器适配。本任务把这套逻辑实现为纯函数，并附一个可双击打开的预览页。不同容器（WebView / RN / 小程序）只需把各自的 `safe-area-inset-*` 归一化后丢进来，算法完全复用。

## 学习目标

- 理解 `safe-area-inset-*` 的含义，以及刘海、圆角、Home Indicator 对布局的影响；
- 能把脏数据（负数、超大头寸、字符串）归一化成可靠的 insets；
- 用断点（mobile / tablet / desktop）实现内容最大宽度与居中；
- 用设计稿宽度计算缩放比并做上下夹取，判断是否需要滚动；
- 输出 CSS 变量，让同一套逻辑同时服务 Web 与容器内页面。

## 操作步骤

1. 打开 `src/safe-area.js`，读顶部注释的输入输出约定，跑 `npm test` 看红。
2. **TODO(1)** `normalizeInsets`：`Number()` 转换、非有限值归零、单边不超过视口一半。
3. **TODO(2)** `resolveBreakpoint`：注意 `767/768` 与 `1199/1200` 两个边界。
4. **TODO(3)** `resolveScale`：先夹取再保留两位小数，`designWidth <= 0` 抛 `RangeError`。
5. **TODO(4)** `computeSafeLayout`：按注释一步步算 safeArea → 断点 → contentWidth → gutter → scale → needsScroll。
6. **TODO(5)** `toStyleString`：把 `cssVars` 拼成可直接放进 `style` 的字符串。
7. 全绿后双击打开 `preview/index.html`，切换 5 个设备预设，观察安全区虚线与右侧指标是否与手算一致。
8. 对照 `solution/safe-area.js`；思考如果新增「折叠屏展开态」预设，需要改算法的哪一层。

## 验收标准

```bash
cd coding-tasks/xd-01-safe-area
npm test   # 9 个 test 全部通过
```

- [ ] 负数 / NaN / 字符串 / 超大 insets 都被安全归一化；
- [ ] 断点边界 767/768、1199/1200 判断正确；
- [ ] iPhone 刘海屏的 safeArea、content、gutter、needsScroll 与手算一致；
- [ ] 平板内容最大宽 720、桌面最大宽 1200 且居中；
- [ ] 横屏左右刘海时 safeArea.x/width 正确；
- [ ] `toStyleString` 输出顺序与格式正确；
- [ ] `preview/index.html` 可直接双击打开，无需服务器与网络。

## 思考题

1. `env(safe-area-inset-top)` 在普通浏览器里通常是 0，只有 `viewport-fit=cover` 时才生效。如果页面漏写这个 meta，会出现什么现象？算法能补救吗？
2. 为什么内容最大宽度要做「断点 + 居中」，而不是简单地 `width: 100%` + `max-width`？两种方案在 WebView 与桌面浏览器里的表现差异是什么？
3. 当前 `needsScroll` 只用「设计稿高度 × scale」估算。真实场景里页面有动态内容（如优惠券列表），这个判断会失真。你会如何改造接口，让调用方传入真实内容高度？

## 参考答案

参考答案在 `solution/safe-area.js`：

```bash
cp solution/safe-area.js src/safe-area.js && npm test
# 验证后请恢复 TODO 版本再交给学员
```

预览页：`preview/index.html`（内联了一份等价的演示算法，仅用于可视化）。
