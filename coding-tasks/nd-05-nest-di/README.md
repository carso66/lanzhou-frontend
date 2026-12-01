# nd-05-nest-di｜模块依赖图、DI 解析顺序与五层切面链

> 对应课程：Nodejs 后端与中间件课程 · 第五篇《NestJS 工程化与依赖注入》
> 预计用时：55 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 后端从 Express 迁到 NestJS 的第一周，服务起不来：

```
Nest can't resolve dependencies of the OrderService (?).
Please make sure that the argument InventoryService at index [0]
is available in the OrderModule context.
```

排查结果很典型：

- `OrderModule` 注入了 `InventoryService`，但 `InventoryModule` 只在 `providers` 里注册、**忘了写 `exports`**；
- `CouponModule` 与 `OrderModule` 互相 `imports`，形成模块环，启动时依赖图直接炸掉；
- 还有一处 `PaymentModule` 和 `RefundModule` 的 provider 互相注入，报错信息只写了一层，排查花了两小时。

同一迭代还发生了一次越权：权限校验被写进了**拦截器的 after 阶段**，请求早就进了 `handler`，拦截器才把结果改成 403 —— 钱已经扣了。

本任务不安装 `@nestjs/*`，用纯对象模拟 Nest 的两块核心机制：

- **模块依赖图 + DI 容器**：imports 拓扑排序、exports 可见性、provider 递归实例化、循环依赖检测；
- **五层切面执行链**：中间件 → 守卫 → 拦截器（before）→ 管道 → 处理器 → 拦截器（after）→ 异常过滤器。

## 学习目标

- 说清 Nest 模块「imports 决定可见性、exports 决定对外暴露」的边界；
- 会用 DFS 三色标记做拓扑排序，并在报错里还原完整环路；
- 理解 DI 容器为什么必须「先解析依赖、再实例化自己」，以及模块内单例的含义；
- 记住五层切面的固定顺序，知道守卫为什么必须在拦截器之前、过滤器为什么在最后；
- 能用 trace 数组把「解析顺序 / 执行顺序」变成可断言的测试。

## 操作步骤

1. 打开 `src/nest.mjs`，先跑 `npm test`，确认全红。
2. **TODO(1)** `resolveModuleOrder`：先建 `byName`，校验重名与未知 import；再用 DFS（0 未访问 / 1 访问中 / 2 完成）产出顺序。遇到状态 1 的节点，从 `stack` 里截出环路拼进错误消息。
3. **TODO(2)** `collectProviders`：对每个模块，`own` 来自 `providers`，`visible` = `own` + 每个直接 import 模块的 `exports`。注意**不要递归**：A import B import C，A 看不到 C 的导出。顺手校验 exports 只能导出自己的 provider。
4. **TODO(3)** `createContainer`：`findProvider` 先找本模块、再找直接 import 的 exported provider；`resolve` 用 `instances` 做单例、用 `resolving` 栈检测 provider 环；依赖在**声明该 provider 的模块**上下文里解析。
5. 手动推演 `OrderModule` 的实例化 trace：`ConfigModule:CONFIG → DbModule:DB → OrderModule:ORDER_REPO → OrderModule:ORDER_SERVICE`。
6. **TODO(4)** `runNestPipeline`：中间件用递归 `dispatch`；守卫返回 false 抛 `ForbiddenError`；拦截器 after 必须**逆序**；管道依次转换 `ctx.params`；最外层 `try/catch` 交给 `filter`，返回 `undefined` 表示继续抛出。
7. 注意结果不能靠中间件的返回值向上传 —— 用闭包变量记住处理器结果，否则 `await next()` 的中间件会把结果吃掉。
8. 全绿后对照 `solution/nest.mjs`。

## 验收标准

```bash
cd coding-tasks/nd-05-nest-di
npm test   # 12 个 test 全部通过
```

- [ ] 拓扑排序把 imports 排在被依赖模块之后，且不改输入；
- [ ] 循环依赖报错包含 `A -> B -> C -> A` 完整环路；未知 import、重名模块都被拒绝；
- [ ] 可见性只包含「自己的 + 直接 import 的 exports」，不向上透传；
- [ ] 容器按 `CONFIG → DB → ORDER_REPO → ORDER_SERVICE` 顺序实例化，重复 `get` 返回同一实例；
- [ ] 注入未导出的 provider 报错；provider 循环依赖报错并带出路径；
- [ ] 切面 trace 严格为：中间件 → 守卫 → 拦截器 before（正序）→ 管道 → 处理器 → 拦截器 after（逆序）；
- [ ] 守卫拒绝时处理器不执行；过滤器能接住守卫错误与中间件错误，返回 `undefined` 时继续抛。

## 提示

- 拓扑排序用三色标记（0/1/2），`stack` 同时用来还原环路；不要只报「A 有环」。
- `visible` 只合并直接 import 的 `exports`，不要再往下递归，否则会破坏模块边界。
- 切面结果用闭包变量 `finalResult` 记住，不要依赖中间件的返回值向上传递。

## 思考题

1. 为什么 Nest 默认要求 provider「显式 exports」而不是把 imports 的 provider 全部透传？这对大型项目的依赖边界有什么好处？
2. 模块单例在「同一 provider 被两个模块分别注册」时会怎样？真实 Nest 里 `@Global()` 与 `forwardRef` 分别解决什么问题？
3. 权限校验为什么必须放在守卫而不是拦截器 after？如果确实需要在拦截器里做，应该用 before 还是 after？请结合「handler 已经产生副作用」说明。

## 参考答案

参考答案在 `solution/nest.mjs`：

```bash
cp solution/nest.mjs src/nest.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
