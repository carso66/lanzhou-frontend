# StarMall coding-tasks｜22 篇配套动手任务（20 个）

> 三套 StarMall 电商培训课（前端框架 8 篇 / Nodejs 8 篇 / 跨端与大前端 6 篇）的配套「动手编码任务」。
> 20 个任务覆盖 20 篇；**fe-08 / nd-08 两篇大作业由项目本身承担**，不另配任务（`manifest.json` 里标为 `project`）。
> **全部零第三方依赖、断网可跑**：只用 Node 内置 `node --test` + `node:assert`，不需要 `npm install`。
> 合计 20 个任务、220 条测试、约 16.5 小时练习量。

## 快速开始

```bash
cd coding-tasks/<任务目录>
npm test                 # 第一遍应当是红的：这就是你的起点
# 读 README.md 的步骤，补全 src/ 里的 TODO(n)
npm test                 # 全绿后对照 solution/ 参考答案
```

> 本仓库没有任何 `node_modules`，`npm test` 不会访问网络，也不会安装任何包。
> 验证参考答案：按每个 README 底部的 `cp solution/... src/...` 覆盖后重跑（`nd-07` 还要把 `solution/compose.yaml` 盖到任务根）；验证完请在临时目录里做，别改项目里的 `src/`。

## 任务总表

### 前端框架课程（7 个）

| 任务目录 | 对应篇章 | 时长 | 测试 |
| --- | --- | --- | --- |
| [fe-01-render-pipeline](fe-01-render-pipeline/README.md) | 第一篇《Web 运行机制与前端开发基础》 | 45 min | 11 |
| [fe-02-reactivity-engine](fe-02-reactivity-engine/README.md) | 第二篇《框架核心思想与工程化》 | 60 min | 12 |
| [fe-03-react-cart](fe-03-react-cart/README.md) | 第三篇《React 核心原理与电商实战》 | 45 min | 8 |
| [fe-04-vue-cart](fe-04-vue-cart/README.md) | 第四篇《Vue 3 响应式核心与同题实战》 | 50 min | 7 |
| [fe-05-ts-utils](fe-05-ts-utils/README.md) | 第五篇《中大型工程生态与 TypeScript》 | 55 min | 10 |
| [fe-06-next-data-cache](fe-06-next-data-cache/README.md) | 第六篇《Next.js 全栈与混合渲染》 | 55 min | 12 |
| [fe-07-web-vitals](fe-07-web-vitals/README.md) | 第七篇《上线部署、性能优化与选型》 | 50 min | 14 |

### Nodejs 后端与中间件课程（7 个）

| 任务目录 | 对应篇章 | 时长 | 测试 |
| --- | --- | --- | --- |
| [nd-01-event-loop](nd-01-event-loop/README.md) | 第一篇《运行时基础与原生 HTTP》 | 45 min | 10 |
| [nd-02-middleware-chain](nd-02-middleware-chain/README.md) | 第二篇《Express 与 Koa 中间件演进》 | 45 min | 13 |
| [nd-03-mysql-tx](nd-03-mysql-tx/README.md) | 第三篇《MySQL 关系建模与 ORM 事务》 | 55 min | 10 |
| [nd-04-cache-invalidation](nd-04-cache-invalidation/README.md) | 第四篇《Redis 高性能缓存与 MongoDB》 | 50 min | 11 |
| [nd-05-nest-di](nd-05-nest-di/README.md) | 第五篇《NestJS 企业级架构与五层切面》 | 55 min | 12 |
| [nd-06-jwt-rotation](nd-06-jwt-rotation/README.md) | 第六篇《JWT 双令牌安全与消息队列》 | 55 min | 13 |
| [nd-07-compose](nd-07-compose/README.md) | 第七篇《可观测运维、Docker 编排与架构选型》 | 50 min | 8 |

### 跨端与大前端课程（6 个）

| 任务目录 | 对应篇章 | 时长 | 测试 |
| --- | --- | --- | --- |
| [xd-01-safe-area](xd-01-safe-area/README.md) | 第一篇《大前端全景与混合容器》 | 45 min | 9 |
| [xd-02-recomposition](xd-02-recomposition/README.md) | 第二篇《Android 原生与 Jetpack Compose》 | 40 min | 10 |
| [xd-03-swiftui-binding](xd-03-swiftui-binding/README.md) | 第三篇《iOS 原生与 SwiftUI》 | 45 min | 13 |
| [xd-04-rn-cart](xd-04-rn-cart/README.md) | 第四篇《React Native 新架构与跨端实战》 | 45 min | 10 |
| [xd-05-flutter-layout](xd-05-flutter-layout/README.md) | 第五篇《Flutter 自绘引擎与 Dart》 | 50 min | 14 |
| [xd-06-desktop-ipc](xd-06-desktop-ipc/README.md) | 第六篇《桌面跨端与多端架构》 | 50 min | 13 |

> 跨端的四个任务（xd-02 / 03 / 05 / 06）都是「框架运行时模型」的纯 JS 模拟（重组判定、绑定传播、约束布局、IPC 路由），**不需要装 Android Studio / Xcode / Flutter SDK**——考核机房只要 Node 18+。

## 按学习路径怎么布置

| 路径 | 要求数 | 必做（已覆盖） | 可换 / 加分 |
| --- | --- | --- | --- |
| 纯前端 `frontend` | 4 | `fe-03` `fe-04` `fe-05` + 自选 1 | fe-01 / fe-02 / fe-06 / fe-07 |
| 全栈 `fullstack` | 6 | `fe-03` `fe-05` `nd-01` `nd-03` `nd-07` + 自选 1 | fe-07 / nd-02 / nd-04 / nd-05 / nd-06 |
| 架构 `architect` | 2 + 1 | `nd-03` `nd-07` + 1 份代码评审报告 | fe-03 / nd-05 |
| 跨端 `crossend` | 4 | `fe-03` `fe-05` `xd-01` `xd-04` | xd-02 / xd-03 / xd-05 / xd-06 |

评分口径见 `../考核方案.md` §5，路径与 Gate 见 `../考核倒排期.md` §2.2。

## 每个任务的目录约定

```
<任务>/
├── README.md        # 任务背景、学习目标、时间盒、操作步骤、验收标准、思考题
├── package.json     # 只有 npm test / typecheck，无 dependencies
├── src/             # 题目：3–5 个 TODO(n) + 可运行的空实现（测试应为红）
├── test/            # node:test 测试，零第三方依赖
└── solution/        # 参考答案（覆盖到 src 后测试全绿）
```

`nd-07-compose` 是个例外：它的成品是任务根目录的 `compose.yaml`，`solution/` 里也是这份 yaml + 校验器。

## 覆盖的知识点

- **前端**：渲染流水线与强制同步布局、事件循环优先级；Proxy 依赖收集 + computed 惰性缓存 + 虚拟 DOM diff；reducer 纯函数与不可变更新、selector 派生；TypeScript 类型守卫与可辨识联合；Next.js 的 fetch 缓存 / revalidate / 动态段；Core Web Vitals 计算与性能预算、缓存头策略。
- **Node**：事件循环（nextTick / Promise / timers / immediate）；Express 5 与 Koa 的中间件顺序、错误冒泡、next 语义；MySQL 快照事务与回滚、乐观锁重试；Redis 缓存三兄弟、TTL 与击穿保护、分布式锁续期；NestJS 模块依赖图与 DI 解析顺序、五层切面；JWT 双令牌轮换、吊销黑名单、MQ 幂等消费；Compose 服务编排与静态校验。
- **跨端**：安全区归一化与断点容器适配；Compose 重组范围与状态提升；SwiftUI `@State`/`@Binding` 单向数据流；Flutter 约束下行 / 尺寸上行的布局计算；Electron / Tauri 的 IPC 路由与权限白名单；三端字段归一化与 RN 结算底栏契约。

## 说明

- 题目初始状态**故意有失败用例**，这是教学设计的一部分；`solution/` 是唯一正确答案参考。
- 不要修改三套课程原有的 HTML / assets 文件；本目录是独立的练习工程集合。
- 反馈问题请带上任务目录名与 `npm test` 输出。

## 验证记录

| 日期 | starter | solution | 备注 |
| --- | --- | --- | --- |
| 2026-11-29 | 20 个全部有失败用例（0–7 条通过） | **20/20 全绿，共 220 条测试** | Node 26 + `node --test`，无 `node_modules`；`nd-07` 的 starter 已补 3 组 TODO（原先 starter 就是答案） |
| 2026-11-30 | 8 个全部为红（预期） | 8/7/10/10/10/8/9/10 全绿 | 首轮 8 个试点任务的验收 |

独立验收（复制到临时目录跑，不污染 `src/`）：

```bash
python3 scripts/verify-tasks.py            # 全部 20 个
python3 scripts/verify-tasks.py --only fe  # 只看前端组
```
