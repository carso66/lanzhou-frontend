# nd-01-event-loop｜事件循环执行顺序预测器

> 对应课程：Nodejs 后端与中间件课程 · 第一篇《运行时基础与原生 HTTP》
> 预计用时：45 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 大促当晚，订单超时关闭任务出现诡异日志：

```
[15s] 订单 1001 已取消
[15s] 库存回滚 1001
[15s] 订单 1001 已支付，开始发货   ← 订单先被取消又被支付
```

排查发现：支付回调里用了 `setTimeout(..., 0)` 做「稍后处理」，而取消任务里用了 `Promise.resolve().then(...)` 和 `process.nextTick(...)`。作者以为「写在前面的先执行」，其实 Node 根本不按书写位置排队。

本任务不启动真实的定时器，而是写一个**执行顺序预测器**：把一段脚本抽象成任务表，按 Node 的调度规则推导出打印顺序。能把这个模型写对，你就能在 Code Review 时一眼看出「哪个回调会插队」。

本模型为教学做了确定性简化（例如不模拟 I/O 轮询的具体耗时），规则写在 `src/predictor.js` 顶部，请以源码注释为准。

## 学习目标

- 说清同步代码、`process.nextTick`、Promise 微任务、timers、`setImmediate` 的优先级；
- 理解「每个回调执行完都要清一次微任务」，以及 nextTick 与 Promise 队列的交替规则；
- 用队列（FIFO）+ 稳定排序（delay, seq）实现一个可测试的调度器；
- 理解 timer 回调里新排的 timer 要等下一轮，因而会被本轮 `setImmediate` 抢先；
- 能区分「模型简化」与「真实 Node 行为」。

## 操作步骤

1. 先读 `src/predictor.js` 顶部的 6 条规则，再跑 `npm test`，确认全红。
2. **TODO(1)** `enqueue`：校验类型、拒绝 sync、补 `seq`、按类型入队，不修改入参。
3. **TODO(2)** `flushSync`：按顺序执行同步任务；遇到 schedules 里的 sync 立即执行，其余入队。
4. **TODO(3)** `drainMicrotasks`：先清 nextTick，再清 Promise，外层循环直到两个队列都空；注意 Promise 中新排的 nextTick 要等 Promise 队列清空。
5. **TODO(4)** `runTimers` / `runImmediates`：用 `splice(0)` 取本轮快照，按 `(delay, seq)` 或 `seq` 排序，每个回调后清微任务。
6. **TODO(5)** `predictExecution`：同步 → 循环（清微任务 → 跑 timers → 跑 immediates），直到所有队列为空。
7. 全部绿后，自己写 2 个脚本先手推顺序，再用 `predictExecution` 验证，对比差异。
8. 对照 `solution/predictor.js`，重点看 `execute` 如何统一处理「执行 + 登记 schedules」。

## 验收标准

```bash
cd coding-tasks/nd-01-event-loop
npm test   # 10 个 test 全部通过
```

- [ ] 同步 → nextTick → Promise → timers（按 delay）→ immediate 的基本顺序正确；
- [ ] 同 delay 的 timer 保持登记顺序；
- [ ] timer / immediate 回调执行后，微任务立即被清空；
- [ ] timer 内新排的 timer 在下一轮执行，不插队到本轮 immediate 前；
- [ ] 非法任务类型抛 `TypeError`；输入脚本不被修改。

## 思考题

1. 为什么 `process.nextTick` 比 `Promise.then` 更「急」？在什么情况下滥用 nextTick 会导致 I/O 饥饿？
2. 真实 Node 中 `setTimeout(fn, 0)` 和 `setImmediate(fn)` 的先后顺序并不总是确定的（取决于首次循环进入 timers 相位时时间是否已过 1ms）。这对我们写的「确定性模型」意味着什么？测试应该断言什么、不该断言什么？
3. 如果要把这个模型扩展成支持异步 I/O（fs / 网络），你会增加哪个阶段？为什么 I/O 回调里排的 `setImmediate` 会在同一轮 check 阶段执行，而 `setTimeout(0)` 要到下一轮 timers？

## 参考答案

参考答案在 `solution/predictor.js`：

```bash
cp solution/predictor.js src/predictor.js && npm test
# 验证后请恢复 TODO 版本再交给学员
```
