import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRenderJobs,
  planFrames,
  detectForcedLayout,
  stagesForStyleChange,
  simulateEventLoop,
  FRAME_BUDGET_MS,
} from '../src/render-pipeline.mjs';

const job = (id, phase, costMs) => ({ id, phase, costMs });

test('normalizeRenderJobs：校验字段、trim id、保留顺序并按 id 去重', () => {
  const jobs = normalizeRenderJobs([
    { id: 'hero', phase: 'layout', costMs: 4.126, source: 'rum' },
    { id: ' ads ', phase: 'paint', costMs: 2 },
    { id: 'hero', phase: 'paint', costMs: 9 },
    null,
    'bad',
  ]);

  assert.deepEqual(jobs, [
    { id: 'hero', phase: 'layout', costMs: 4.13 },
    { id: 'ads', phase: 'paint', costMs: 2 },
  ]);
  assert.deepEqual(normalizeRenderJobs([]), []);
  assert.deepEqual(normalizeRenderJobs('not-an-array'), []);
});

test('normalizeRenderJobs：拒绝非法 phase 与 costMs', () => {
  assert.deepEqual(
    normalizeRenderJobs([
      job('bad-phase', 'network', 1),
      job('zero', 'js', 0),
      job('negative', 'js', -1),
      job('nan', 'js', Number.NaN),
      job('string-cost', 'js', '3'),
      job('', 'js', 1),
      { phase: 'js', costMs: 1 },
    ]),
    [],
  );
});

test('planFrames：按 16.7ms 预算贪心装帧，刚好用满是同一帧', () => {
  const jobs = normalizeRenderJobs([
    job('a', 'js', 8),
    job('b', 'style', 8.7),
    job('c', 'layout', 5),
    job('d', 'paint', 2),
  ]);
  const { frames, deferred } = planFrames(jobs);

  assert.equal(FRAME_BUDGET_MS, 16.7);
  assert.deepEqual(frames, [
    { index: 0, jobIds: ['a', 'b'], loadMs: 16.7, overspent: false },
    { index: 1, jobIds: ['c', 'd'], loadMs: 7, overspent: false },
  ]);
  assert.deepEqual(deferred, []);
});

test('planFrames：超预算的长任务独占一帧并标记 overspent', () => {
  const { frames } = planFrames([
    job('long', 'js', 50),
    job('short', 'paint', 3),
  ]);

  assert.deepEqual(frames, [
    { index: 0, jobIds: ['long'], loadMs: 50, overspent: true },
    { index: 1, jobIds: ['short'], loadMs: 3, overspent: false },
  ]);
});

test('planFrames：maxFrames 用完后剩余任务进入 deferred', () => {
  const jobs = [job('a', 'js', 8), job('b', 'style', 8.7), job('c', 'layout', 5)];
  const { frames, deferred } = planFrames(jobs, { maxFrames: 1 });

  assert.deepEqual(frames, [{ index: 0, jobIds: ['a', 'b'], loadMs: 16.7, overspent: false }]);
  assert.deepEqual(deferred, ['c']);

  const none = planFrames(jobs, { maxFrames: 0 });
  assert.deepEqual(none.frames, []);
  assert.deepEqual(none.deferred, ['a', 'b', 'c']);
});

test('planFrames：非法预算 / 帧数抛 RangeError', () => {
  assert.throws(() => planFrames([], { budgetMs: 0 }), RangeError);
  assert.throws(() => planFrames([], { budgetMs: Number.NaN }), RangeError);
  assert.throws(() => planFrames([], { maxFrames: -1 }), RangeError);
  assert.throws(() => planFrames([], { maxFrames: 1.5 }), RangeError);
  assert.throws(() => planFrames('nope'), TypeError);
});

test('detectForcedLayout：write 后第一次 read 才算强制布局', () => {
  const forced = detectForcedLayout([
    { type: 'write', target: 'width' },
    { type: 'read', target: 'offsetHeight' },
    { type: 'read', target: 'offsetWidth' },
    { type: 'write', target: 'transform' },
    { type: 'frame' },
    { type: 'read', target: 'scrollTop' },
    { type: 'write', target: 'height' },
    { type: 'read', target: 'clientWidth' },
  ]);

  assert.deepEqual(forced, [
    { index: 1, target: 'offsetHeight', causedBy: 'width' },
    { index: 7, target: 'clientWidth', causedBy: 'height' },
  ]);
});

test('detectForcedLayout：读后写安全，frame 会清空脏标记', () => {
  assert.deepEqual(
    detectForcedLayout([
      { type: 'read', target: 'offsetHeight' },
      { type: 'write', target: 'width' },
      { type: 'frame' },
      { type: 'read', target: 'offsetWidth' },
    ]),
    [],
  );
  assert.throws(() => detectForcedLayout(null), TypeError);
});

test('stagesForStyleChange：按属性归类渲染阶段', () => {
  assert.deepEqual(stagesForStyleChange('transform'), ['composite']);
  assert.deepEqual(stagesForStyleChange(' opacity '), ['composite']);
  assert.deepEqual(stagesForStyleChange('background-color'), ['paint', 'composite']);
  assert.deepEqual(stagesForStyleChange('border-radius'), ['paint', 'composite']);
  assert.deepEqual(stagesForStyleChange('width'), ['layout', 'paint', 'composite']);
  assert.deepEqual(stagesForStyleChange('top'), ['layout', 'paint', 'composite']);
  assert.deepEqual(stagesForStyleChange('cursor'), ['layout', 'paint', 'composite']);

  const first = stagesForStyleChange('color');
  first.push('mutated');
  assert.deepEqual(stagesForStyleChange('color'), ['paint', 'composite']);
});

test('stagesForStyleChange：非法属性抛 TypeError', () => {
  assert.throws(() => stagesForStyleChange(''), TypeError);
  assert.throws(() => stagesForStyleChange(null), TypeError);
  assert.throws(() => stagesForStyleChange(42), TypeError);
});

test('simulateEventLoop：sync -> microtask -> rAF -> timer', () => {
  const order = simulateEventLoop([
    { kind: 'timeout', label: 't1' },
    { kind: 'microtask', label: 'm1' },
    { kind: 'raf', label: 'r1' },
    { kind: 'sync', label: 's1' },
    { kind: 'microtask', label: 'm2' },
    { kind: 'sync', label: 's2' },
    { kind: 'raf', label: 'r2' },
    { kind: 'unknown', label: 'x' },
    { kind: 'timeout', label: '' },
  ]);

  assert.deepEqual(order, ['s1', 's2', 'm1', 'm2', 'r1', 'r2', 't1']);
  assert.deepEqual(simulateEventLoop([]), []);
  assert.throws(() => simulateEventLoop({}), TypeError);
});
