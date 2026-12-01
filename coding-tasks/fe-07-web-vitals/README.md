# fe-07-web-vitals｜Core Web Vitals 计算 / 预算判定 / 缓存头策略

> 对应课程：前端框架课程 · 第七篇《上线部署、性能优化与选型指南》
> 预计用时：50 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 上线后，搜索广告的落地页质量分一直上不去，老板让前端团队交一份「首屏体检报告」：

- LCP 4.2s，运营说「图已经压缩过了」，但没人能说清到底该拿哪一条候选条目的时间；
- CLS 0.31，商品图没有写死宽高，图片加载后把「加入购物车」按钮顶下去；上报里还混着用户点击后的位移；
- INP 680ms，加购按钮的点击回调里同步算了 200 个 SKU 的价格；
- 缓存策略更乱：`index.html` 被 CDN 缓存了一年，改价后用户看到的还是旧页面；带 hash 的 JS 反而只缓存 10 分钟；购物车接口被公共缓存。

这一篇讲上线后的性能度量与缓存策略。本任务把 PerformanceObserver 的原始条目变成可入库的 LCP / CLS / INP，按预算判定是否达标，再按资源类型生成 `Cache-Control`。所有函数都是纯函数，`now` / 条目全部由参数传入，零依赖、断网可跑。

## 学习目标

- 从 LCP 候选条目里按「最大内容」选值，理解 size 与 startTime 的关系；
- 用会话窗口（1s 间隔 / 5s 上限）计算 CLS，排除 `hadRecentInput` 的位移；
- 用 p98 近似 INP，理解为什么不能用平均值；
- 掌握三项指标的 good / needs-improvement / poor 阈值与预算判定；
- 能按资源类型写出正确的 `Cache-Control`，理解 `immutable`、`s-maxage`、`stale-while-revalidate` 的适用边界。

## 操作步骤

1. 打开 `src/web-vitals.mjs`，先看 `THRESHOLDS` 与每个 TODO 的约定，跑 `npm test` 看红。
2. **TODO(1)** `computeLCP`：过滤非法候选，按 size 取最大，size 相同取更晚的 startTime。
3. **TODO(2)** `computeCLS`：先过滤 + 排序（不要改入参），再按 1s / 5s 规则切会话窗口，取最大窗口。
4. **TODO(3)** `computeINP`：过滤 duration，升序，nearest-rank 取 p98。
5. **TODO(4)** `rateMetric` + `evaluateBudget`：先写阈值评级，再按 budgets 里出现的指标逐项判定，注意错误输入。
6. **TODO(5)** `buildCacheControl`：先实现四种预设，再实现覆盖项和固定指令顺序；`api` 是私有响应，不允许缓存覆盖。
7. 跑 `npm test` 全绿，对照 `solution/web-vitals.mjs`。
8. 打开第七篇课程目录下的 `examples/02_前端性能体检实验室_分包懒加载与防CLS布局抖动.html`，把实验室里的指标与手算结果对一遍。

## 验收标准

```bash
cd coding-tasks/fe-07-web-vitals
npm test          # 14 个 test 全部通过
```

- [ ] LCP 选 size 最大项，同 size 取更晚 startTime，无候选返回 0；
- [ ] CLS 忽略 `hadRecentInput`、非法条目；间隔恰好 1000ms / 跨度恰好 5000ms 不切窗口；
- [ ] CLS 取最大会话窗口而非全量求和，结果保留 4 位小数；
- [ ] INP 对 100 条数据取到第 98 个（升序后 index 97）；
- [ ] 三项指标的 good/poor 边界都落在更轻的一档（如 LCP 2500 是 good、4000 是 needs-improvement）；
- [ ] `evaluateBudget` 只评估 budgets 中出现的指标，失败项按 lcp/cls/inp 排序；
- [ ] 四种资源的缓存头与预设一致；覆盖项顺序固定；`api` 传缓存覆盖项抛 TypeError。

## 缓存头预设

| 资源类型 | 默认 Cache-Control | 说明 |
| --- | --- | --- |
| `hashed-asset` | `public, max-age=31536000, immutable` | 文件名带内容 hash，内容变则 URL 变 |
| `html` | `public, max-age=0, must-revalidate` | 每次回源校验，避免一年不更新 |
| `image` | `public, max-age=86400, stale-while-revalidate=604800` | 图床内容相对稳定，允许后台再生 |
| `api` | `private, no-store` | 个性化数据，禁止浏览器与 CDN 缓存 |

覆盖项：`maxAge`、`sMaxAge`、`staleWhileRevalidate`、`immutable`。指令顺序固定为
`可见性, max-age, s-maxage, stale-while-revalidate, immutable, must-revalidate`。
注意 `must-revalidate` 与 `stale-while-revalidate` 语义冲突：一旦显式设置 SWR，`html` 预设不再输出 `must-revalidate`。

## 提示

- LCP 只比较合法候选；`size` 相同时用更晚的 `startTime` 打破平局；
- CLS 先过滤、复制、排序，再维护 `sessionStart` / `lastTime`；切窗口前先把旧窗口的累计值计入最大值；
- p98 用 nearest-rank（`ceil(n * 0.98) - 1`），不做线性插值；样本很少时会退化成取最大值；
- 缓存头先落预设、再应用覆盖项；设置了 `staleWhileRevalidate` 就不要同时输出 `must-revalidate`。

## 思考题

1. 实验室（Lighthouse）的 LCP 和真实用户 RUM 的 LCP 经常差很多。除了网络与设备，还有哪些原因？为什么 Core Web Vitals 用 p75 而不是平均值？
2. CLS 为什么要用「会话窗口最大值」而不是把整页所有位移加起来？如果用户停留 10 分钟、期间多次滚动，全量求和会得出什么荒谬结果？
3. `index.html` 为什么不能像 hash 资源一样缓存一年？如果确实想用 CDN 缓存 HTML，应该配 `s-maxage` 还是 `max-age`，如何配合 `stale-while-revalidate` 与「发布即刷新」？

## 参考答案

参考答案在 `solution/web-vitals.mjs`：

```bash
cp solution/web-vitals.mjs src/web-vitals.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
