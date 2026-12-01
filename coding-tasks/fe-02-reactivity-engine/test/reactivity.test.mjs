import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reactive,
  effect,
  computed,
  diffKeyed,
  applyPatches,
} from '../src/reactivity.mjs';

test('reactive：可读写，同值赋值不触发依赖', () => {
  const state = reactive({ count: 1 });
  assert.equal(state.count, 1);

  let runs = 0;
  effect(() => {
    runs += 1;
    state.count;
  });
  assert.equal(runs, 1);

  state.count = 1;
  assert.equal(runs, 1, 'Object.is 相等时不应重跑');

  state.count = 2;
  assert.equal(state.count, 2);
  assert.equal(runs, 2);
  assert.throws(() => reactive(null), TypeError);
  assert.throws(() => reactive([]), TypeError);
});

test('effect：只对真正读过的 key 重跑', () => {
  const state = reactive({ a: 1, b: 1 });
  let runs = 0;

  effect(() => {
    runs += 1;
    state.a;
  });

  state.b = 2;
  assert.equal(runs, 1, '没读过 b，不应重跑');

  state.a = 2;
  assert.equal(runs, 2);
});

test('effect：分支切换会清理旧依赖，不留幽灵依赖', () => {
  const state = reactive({ useA: true, a: 1, b: 1 });
  let runs = 0;

  effect(() => {
    runs += 1;
    if (state.useA) state.a;
    else state.b;
  });
  assert.equal(runs, 1);

  state.a = 2;
  assert.equal(runs, 2);

  state.useA = false;
  assert.equal(runs, 3);

  state.a = 3;
  assert.equal(runs, 3, '切到 b 分支后，a 不应再触发');

  state.b = 3;
  assert.equal(runs, 4);
});

test('effect：stop 后彻底停止响应', () => {
  const state = reactive({ n: 0 });
  let runs = 0;
  const stop = effect(() => {
    runs += 1;
    state.n;
  });

  state.n = 1;
  assert.equal(runs, 2);

  stop();
  state.n = 2;
  assert.equal(runs, 2);

  stop();
  assert.throws(() => effect('not-a-function'), TypeError);
});

test('effect：多个 effect 相互独立', () => {
  const state = reactive({ x: 0 });
  let left = 0;
  let right = 0;

  const stopLeft = effect(() => {
    left += 1;
    state.x;
  });
  effect(() => {
    right += 1;
    state.x;
  });

  state.x = 1;
  assert.equal(left, 2);
  assert.equal(right, 2);

  stopLeft();
  state.x = 2;
  assert.equal(left, 2);
  assert.equal(right, 3);
});

test('computed：惰性求值，依赖不变时只用缓存', () => {
  const state = reactive({ price: 100 });
  let calls = 0;
  const total = computed(() => {
    calls += 1;
    return state.price * 2;
  });

  assert.equal(calls, 0, '创建 computed 时不应执行');

  assert.equal(total.value, 200);
  assert.equal(calls, 1);

  assert.equal(total.value, 200);
  assert.equal(calls, 1, '重复读取应命中缓存');

  state.price = 150;
  assert.equal(calls, 1, '依赖变化后也不应立即重算');

  assert.equal(total.value, 300);
  assert.equal(calls, 2);
});

test('computed：在 effect 中读取会建立订阅', () => {
  const state = reactive({ price: 100 });
  const total = computed(() => state.price * 2);
  let runs = 0;
  let observed = null;

  effect(() => {
    runs += 1;
    observed = total.value;
  });

  assert.equal(runs, 1);
  assert.equal(observed, 200);

  state.price = 150;
  assert.equal(runs, 2);
  assert.equal(observed, 300);
});

test('computed：可以链式组合', () => {
  const state = reactive({ price: 100 });
  const subtotal = computed(() => state.price * 2);
  const total = computed(() => subtotal.value + 10);

  assert.equal(total.value, 210);

  state.price = 200;
  assert.equal(total.value, 410);

  assert.throws(() => computed(123), TypeError);
});

const a = { key: 'a', title: 'A' };
const b = { key: 'b', title: 'B' };
const c = { key: 'c', title: 'C' };
const d = { key: 'd', title: 'D' };
const e = { key: 'e', title: 'E' };

test('diffKeyed：顺序完全相同不产出补丁', () => {
  assert.deepEqual(diffKeyed([a, b], [a, b]), []);

  const input = [a, b];
  const result = applyPatches(input, []);
  assert.deepEqual(result, [a, b]);
  assert.notEqual(result, input, 'applyPatches 必须返回新数组');
});

test('diffKeyed：先删除、再移动、最后插入，补丁字段精确', () => {
  const patches = diffKeyed([a, b, c], [b, a, d]);

  assert.deepEqual(patches, [
    { type: 'remove', key: 'c' },
    { type: 'move', key: 'b', from: 1, to: 0 },
    { type: 'insert', key: 'd', index: 2, node: d },
  ]);
});

test('diffKeyed + applyPatches：中间插入可还原目标列表且不修改入参', () => {
  const oldChildren = [a, c];
  const newChildren = [a, b, c];
  const patches = diffKeyed(oldChildren, newChildren);

  assert.deepEqual(patches, [{ type: 'insert', key: 'b', index: 1, node: b }]);
  assert.deepEqual(applyPatches(oldChildren, patches), newChildren);
  assert.deepEqual(oldChildren, [a, c], '原数组不能被修改');

  const reordered = [c, e, a, b];
  const expected = [a, b, c, e];
  assert.deepEqual(
    applyPatches(reordered, diffKeyed(reordered, expected)),
    expected,
  );
});

test('diffKeyed / applyPatches：非法输入与补丁抛错', () => {
  assert.throws(() => diffKeyed(null, []), TypeError);
  assert.throws(() => diffKeyed([], 'nope'), TypeError);
  assert.throws(() => diffKeyed([{ key: 'a' }, { key: 'a' }], []), TypeError);
  assert.throws(() => diffKeyed([{ key: 1 }], []), TypeError);
  assert.throws(() => diffKeyed([{ key: '' }], []), TypeError);

  assert.throws(
    () => applyPatches([a], [{ type: 'remove', key: 'missing' }]),
    /key not found/,
  );
  assert.throws(
    () => applyPatches([a], [{ type: 'insert', key: 'x', index: 0, node: { key: 'y' } }]),
    TypeError,
  );
  assert.throws(
    () => applyPatches([a], [{ type: 'insert', key: 'x', index: 9, node: { key: 'x' } }]),
    RangeError,
  );
  assert.throws(
    () => applyPatches([a], [{ type: 'move', key: 'a', from: 0, to: 9 }]),
    RangeError,
  );
  assert.throws(() => applyPatches([a], [{ type: 'replace' }]), TypeError);
});
