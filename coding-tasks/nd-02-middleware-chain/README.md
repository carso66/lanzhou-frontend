# nd-02-middleware-chain｜中间件顺序、错误冒泡与 next 语义模拟

> 对应课程：Nodejs 后端与中间件课程 · 第二篇《Express 5 与 Koa 中间件体系》
> 预计用时：45 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 大促前夜，运营同学在后台把秒杀价从 99 改成 9.9，事后发现这条 `PATCH /admin/price` 请求**没有经过鉴权**：

```js
// 出事时的注册顺序
app.patch('/admin/price', updatePrice);   // 先注册了路由
app.use('/admin', authMiddleware);        // 鉴权却写在后面
```

Express 的中间件是**线性**的：请求从注册顺序的第一个开始走，谁先结束响应，后面的就不执行了。路由写在鉴权前面，等于给后台开了一扇没锁的门。

同一个迭代里还有第二个事故：错误处理中间件写在了路由前面，数据库超时的错误一路冒到框架默认处理器，前端只拿到一坨 HTML 500。

本任务不安装 Express / Koa、不启动端口，而是用纯函数把两套模型模拟出来：

- **Koa 洋葱模型**：`await next()` 前正序进入、后逆序返回；同一层重复 `next()` 必须报错；
- **Express 线性模型**：`next(err)` 跳过普通中间件、命中错误中间件，错误中间件 `next()` 后还能恢复；
- **注册顺序审计**：静态找出「路由先于鉴权注册」的绕过风险。

能把这三件事写对，Code Review 时你就能一眼看出中间件注册顺序里的坑。

## 学习目标

- 说清 Koa 洋葱「进入正序、返回逆序」的执行轨迹，以及它为什么能做统一的耗时统计；
- 理解 `next()` 的三层语义：继续、短路（不调用）、错误通道（`next(err)`）；
- 掌握 Express 错误中间件「只能接住它之后发生的错误」这一顺序约束；
- 区分「同步抛错」与「Promise reject」在中间件里的统一处理方式；
- 能用静态审计而不是靠记忆去发现鉴权绕过。

## 操作步骤

1. 先读 `src/chain.mjs` 顶部的约定，再跑 `npm test`，确认全红。
2. **TODO(1)** `composeOnion`：用递归的 `run(i)` 串起洋葱；维护 `lastIndex`，`i <= lastIndex` 时 reject `next() called multiple times`；同步抛错用 `try/catch` 转成 rejection。
3. 手动推演：A、B、C 三层都 `await next()`，打印顺序是什么？把 `trace` 写在纸上再跑测试。
4. **TODO(2)** `createExpressApp`：准备一个 `stack`，`use` 推入 `normal`、`useError` 推入 `error`；`handle` 里用 `step(i, err)` 处理两条通道。注意：
   - 有 `err` 时跳过 `normal`；没有 `err` 时跳过 `error`；
   - 错误中间件 `next()`（无参数）恢复普通链路，`next(err2)` 继续冒泡；
   - 中间件没有调用 `next` 且返回的 Promise 已结束，就 resolve（短路）。
5. **TODO(3)** `auditAuthOrder`：按注册顺序扫一遍，记录已出现的 guard；遇到 route 时检查 `needs` 里的每个名字，是否有「注册更早 + 路径前缀覆盖」的 guard。
6. 跑三个审计用例，重点看 `/administrator` 为什么不算被 `/admin` 覆盖。
7. 全绿后对照 `solution/chain.mjs`，重点看 `step` 如何用一个函数同时处理正常与错误两条通道。

## 验收标准

```bash
cd coding-tasks/nd-02-middleware-chain
npm test   # 13 个 test 全部通过
```

- [ ] 洋葱模型进入正序、返回逆序；不调用 `next` 后续不执行；
- [ ] 同一层第二次 `next()` 被拒绝，错误消息包含 `next() called multiple times`；
- [ ] 下游同步抛错与异步 reject 都能被上游 `catch`；
- [ ] Express 按注册顺序执行，默认 404；
- [ ] `next(err)` 跳过普通中间件并命中错误中间件；错误中间件 `next()` 后恢复普通链路；
- [ ] 注册在出错点之前的错误中间件接不到该错误，最终 `status=500`；
- [ ] 审计能识别「路由先于守卫」与「前缀不覆盖」两类绕过，未知 kind 抛 `TypeError`。

## 提示

- `composeOnion` 用递归 `run(i)`，不要用 `for` 循环 —— `next()` 返回的 Promise 必须能被 `await`。
- Express 部分把「正常通道」和「错误通道」收进同一个 `step(i, err)`：先按 `err` 决定跳过哪类中间件，再调用。
- 审计函数只需要一次线性扫描：遇到 guard 就记录，遇到 route 就回看已记录的 guard。

## 思考题

1. 为什么 Koa 要禁止同一层重复调用 `next()`，而 Express 不禁止？重复调用在真实服务里分别会造成什么后果（提示：响应被写两次、下游副作用重复执行）？
2. 错误中间件必须注册在所有路由**之后**。如果项目有多个 Router，应该把错误处理挂在哪里？挂错位置时，哪些错误会漏到框架默认处理器？
3. 如果把 `auditAuthOrder` 扩展成运行时检查，你会在哪个环节记录「守卫已执行」？为什么静态审计仍然值得保留？

## 参考答案

参考答案在 `solution/chain.mjs`：

```bash
cp solution/chain.mjs src/chain.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
