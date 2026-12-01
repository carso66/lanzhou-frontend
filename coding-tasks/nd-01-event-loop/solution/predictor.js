// 参考答案：StarMall 事件循环执行顺序预测器
export const TASK_TYPES = ['sync', 'nextTick', 'promise', 'timeout', 'immediate'];

export function enqueue(task, ctx) {
  if (!TASK_TYPES.includes(task?.type)) {
    throw new TypeError(`未知任务类型：${task?.label} (${task?.type})`);
  }
  if (task.type === 'sync') {
    throw new TypeError(`sync 任务不能入队：${task.label}`);
  }
  const queued = { ...task, seq: ctx.seq++ };
  switch (task.type) {
    case 'nextTick':
      ctx.nextTickQueue.push(queued);
      break;
    case 'promise':
      ctx.promiseQueue.push(queued);
      break;
    case 'timeout':
      ctx.timerQueue.push(queued);
      break;
    case 'immediate':
      ctx.immediateQueue.push(queued);
      break;
  }
  return queued;
}

function execute(task, ctx) {
  ctx.order.push(task.label);
  for (const child of task.schedules ?? []) {
    if (child.type === 'sync') execute(child, ctx);
    else enqueue(child, ctx);
  }
}

export function flushSync(script, ctx) {
  for (const task of script) {
    if (task?.type === 'sync') execute(task, ctx);
    else enqueue(task, ctx);
  }
  return ctx.order;
}

export function drainMicrotasks(ctx) {
  while (ctx.nextTickQueue.length > 0 || ctx.promiseQueue.length > 0) {
    while (ctx.nextTickQueue.length > 0) execute(ctx.nextTickQueue.shift(), ctx);
    while (ctx.promiseQueue.length > 0) execute(ctx.promiseQueue.shift(), ctx);
  }
}

export function runTimers(ctx) {
  const batch = ctx.timerQueue
    .splice(0)
    .sort((a, b) => (a.delay ?? 0) - (b.delay ?? 0) || a.seq - b.seq);
  for (const task of batch) {
    execute(task, ctx);
    drainMicrotasks(ctx);
  }
}

export function runImmediates(ctx) {
  const batch = ctx.immediateQueue.splice(0).sort((a, b) => a.seq - b.seq);
  for (const task of batch) {
    execute(task, ctx);
    drainMicrotasks(ctx);
  }
}

export function predictExecution(script) {
  const ctx = {
    nextTickQueue: [],
    promiseQueue: [],
    timerQueue: [],
    immediateQueue: [],
    order: [],
    seq: 0,
  };

  flushSync(script, ctx);

  while (
    ctx.nextTickQueue.length > 0 ||
    ctx.promiseQueue.length > 0 ||
    ctx.timerQueue.length > 0 ||
    ctx.immediateQueue.length > 0
  ) {
    drainMicrotasks(ctx);
    if (ctx.timerQueue.length > 0) runTimers(ctx);
    if (ctx.immediateQueue.length > 0) runImmediates(ctx);
  }

  return ctx.order;
}
