// StarMall 事件循环执行顺序预测器（Node 第一篇练习）
//
// 不运行真实定时器，而是把一段脚本抽象成任务表，按 Node 事件循环的调度规则
// 推导出打印顺序。规则（本任务采用的确定性模型）：
//   1. 同步代码按书写顺序立即执行；
//   2. 同步代码结束后，先清空 nextTick 队列，再清空 Promise 微任务队列；
//      两个队列都空之前反复交替（Promise 里新排的 nextTick 要等当前微任务队列清空）；
//   3. 然后进入 timers 阶段：按 delay 升序执行 setTimeout（delay 相同按登记顺序）；
//   4. 再进入 check 阶段：执行 setImmediate；
//   5. 每执行完一个回调，都要把 nextTick / Promise 清空，再继续；
//   6. 有新任务产生就进入下一轮，直到所有队列为空。
//
// 任务形如：
//   { label: 'A', type: 'sync' }
//   { label: 'T1', type: 'timeout', delay: 0, schedules: [...] }
// schedules 表示「这个回调执行时再去登记的新任务」。

export const TASK_TYPES = ['sync', 'nextTick', 'promise', 'timeout', 'immediate'];

/**
 * TODO(1)：把任务放进正确的队列。
 * - 校验 type 属于 TASK_TYPES，非法任务抛 TypeError（消息含 label）
 * - 每个入队的任务补上递增的 seq（用于同 delay 的稳定排序）
 * - timeout -> timerQueue；immediate -> immediateQueue；
 *   nextTick -> nextTickQueue；promise -> promiseQueue
 * - sync 不允许通过此函数入队（由 flushSync 直接执行）
 * - 返回补好 seq 的任务对象（不要修改入参）
 */
export function enqueue(task, ctx) {
  // TODO(1)
  return task;
}

/**
 * TODO(2)：执行脚本里的同步任务，返回打印顺序数组（此时只含同步 label）。
 * - 按数组顺序执行 type === 'sync' 的任务：push label 到 ctx.order，再处理 schedules
 * - 非 sync 任务交给 enqueue
 * - 非法 type 抛 TypeError
 */
export function flushSync(script, ctx) {
  // TODO(2)
  return ctx.order;
}

/**
 * TODO(3)：清空微任务。
 * - 先处理 nextTick 队列：逐个取出执行（push label、enqueue schedules）
 * - nextTick 空后处理 promise 队列，同样执行
 * - promise 里新排入的 nextTick 要在当前 promise 队列清空后再处理
 * - 两个队列都为空才返回
 * 注意用 shift() 维持先进先出。
 */
export function drainMicrotasks(ctx) {
  // TODO(3)
}

/**
 * TODO(4)：执行 timers 与 immediates。
 * - runTimers：对当前 timerQueue 快照按 (delay, seq) 升序执行；
 *   queue 中本轮之后新加入的 timer 留给下一轮
 * - runImmediates：对当前 immediateQueue 快照按 seq 顺序执行
 * - 每个回调执行后都要 drainMicrotasks(ctx)
 */
export function runTimers(ctx) {
  // TODO(4)
}

export function runImmediates(ctx) {
  // TODO(4)
}

/**
 * TODO(5)：串起完整流程，返回最终执行顺序的 label 数组。
 * - 创建 ctx：{ nextTickQueue, promiseQueue, timerQueue, immediateQueue, order: [], seq: 0 }
 * - flushSync -> 循环 { drainMicrotasks；有 timer 跑 timers，否则有 immediate 跑 immediates }
 * - 所有队列为空时退出
 */
export function predictExecution(script) {
  const ctx = {
    nextTickQueue: [],
    promiseQueue: [],
    timerQueue: [],
    immediateQueue: [],
    order: [],
    seq: 0,
  };
  // TODO(5)
  return ctx.order;
}
