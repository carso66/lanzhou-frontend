import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueue,
  flushSync,
  drainMicrotasks,
  runTimers,
  runImmediates,
  predictExecution,
} from '../src/predictor.js';

const ctx = () => ({
  nextTickQueue: [],
  promiseQueue: [],
  timerQueue: [],
  immediateQueue: [],
  order: [],
  seq: 0,
});

test('enqueue：按类型入队并补 seq，不修改入参', () => {
  const c = ctx();
  const task = { label: 'T', type: 'timeout', delay: 10 };
  const queued = enqueue(task, c);
  assert.equal(c.timerQueue.length, 1);
  assert.equal(queued.seq, 0);
  assert.equal(task.seq, undefined, '不应修改传入对象');
  assert.equal(c.seq, 1);

  enqueue({ label: 'N', type: 'nextTick' }, c);
  enqueue({ label: 'P', type: 'promise' }, c);
  enqueue({ label: 'I', type: 'immediate' }, c);
  assert.equal(c.nextTickQueue[0].label, 'N');
  assert.equal(c.promiseQueue[0].label, 'P');
  assert.equal(c.immediateQueue[0].label, 'I');
});

test('enqueue：非法类型抛 TypeError', () => {
  assert.throws(() => enqueue({ label: 'X', type: 'raf' }, ctx()), /X/);
  assert.throws(() => enqueue({ label: 'Y', type: 'sync' }, ctx()), /Y/);
});

test('模型一：同步 -> nextTick -> Promise -> timers -> immediate', () => {
  const order = predictExecution([
    { label: 'A', type: 'sync' },
    { label: 'B', type: 'nextTick' },
    { label: 'C', type: 'promise' },
    { label: 'T5', type: 'timeout', delay: 5 },
    { label: 'T0', type: 'timeout', delay: 0 },
    { label: 'I1', type: 'immediate' },
  ]);
  assert.deepEqual(order, ['A', 'B', 'C', 'T0', 'T5', 'I1']);
});

test('模型二：nextTick 优先于同批 Promise，且 Promise 中排的 nextTick 最后执行', () => {
  const order = predictExecution([
    { label: 'P1', type: 'promise', schedules: [{ label: 'N2', type: 'nextTick' }] },
    { label: 'N1', type: 'nextTick' },
    { label: 'P2', type: 'promise' },
  ]);
  assert.deepEqual(order, ['N1', 'P1', 'P2', 'N2']);
});

test('模型三：timer 回调执行后先清微任务，再跑下一个 timer', () => {
  const order = predictExecution([
    {
      label: 'T0',
      type: 'timeout',
      delay: 0,
      schedules: [
        { label: 'P', type: 'promise' },
        { label: 'N', type: 'nextTick' },
        { label: 'T9', type: 'timeout', delay: 9 },
      ],
    },
  ]);
  assert.deepEqual(order, ['T0', 'N', 'P', 'T9']);
});

test('模型四：同 delay 的 timer 按登记顺序，timer 里新排的 timer 下一轮执行', () => {
  const order = predictExecution([
    { label: 'A', type: 'timeout', delay: 0, schedules: [{ label: 'A2', type: 'timeout', delay: 0 }] },
    { label: 'B', type: 'timeout', delay: 0 },
    { label: 'I', type: 'immediate' },
  ]);
  assert.deepEqual(order, ['A', 'B', 'I', 'A2'], 'A2 要在本轮 immediate 之后');
});

test('模型五：立即任务与同步代码里的 schedules', () => {
  const order = predictExecution([
    {
      label: 'S1',
      type: 'sync',
      schedules: [
        { label: 'I1', type: 'immediate' },
        { label: 'S2', type: 'sync' },
      ],
    },
    { label: 'S3', type: 'sync' },
    { label: 'I2', type: 'immediate' },
  ]);
  assert.deepEqual(order, ['S1', 'S2', 'S3', 'I1', 'I2']);
});

test('模型六：嵌套 timer 与 immediate 的交替', () => {
  const order = predictExecution([
    {
      label: 'T1',
      type: 'timeout',
      delay: 1,
      schedules: [
        { label: 'T2', type: 'timeout', delay: 0 },
        { label: 'I1', type: 'immediate' },
      ],
    },
    { label: 'I0', type: 'immediate' },
  ]);
  assert.deepEqual(order, ['T1', 'I0', 'I1', 'T2']);
});

test('predictExecution 不修改输入脚本', () => {
  const script = [
    { label: 'A', type: 'sync' },
    { label: 'T', type: 'timeout', delay: 0, schedules: [{ label: 'N', type: 'nextTick' }] },
  ];
  const snapshot = structuredClone(script);
  predictExecution(script);
  assert.deepEqual(script, snapshot);
});

test('导出的分步函数可单独使用', () => {
  const c = ctx();
  flushSync([{ label: 'A', type: 'sync' }, { label: 'N', type: 'nextTick' }], c);
  drainMicrotasks(c);
  assert.deepEqual(c.order, ['A', 'N']);

  enqueue({ label: 'T', type: 'timeout', delay: 0 }, c);
  runTimers(c);
  assert.deepEqual(c.order, ['A', 'N', 'T']);

  enqueue({ label: 'I', type: 'immediate' }, c);
  runImmediates(c);
  assert.deepEqual(c.order, ['A', 'N', 'T', 'I']);
});
