import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readPath,
  writePath,
  resolveViewState,
  renderTree,
  applyBindingEdit,
} from '../src/binding.mjs';

const makeStore = () => ({
  cart: { qty: 1, unitPriceCents: 1299 },
  coupon: { code: 'SAVE10' },
});

const makeTree = () => ({
  id: 'cart-screen',
  local: { step: 1 },
  bindings: { qty: 'cart.qty', unitPriceCents: 'cart.unitPriceCents' },
  reads: ['step', 'qty', 'unitPriceCents'],
  children: [
    { id: 'quantity-stepper', bindings: { qty: 'cart.qty' }, reads: ['qty'] },
    {
      id: 'order-summary',
      bindings: { qty: 'cart.qty', unitPriceCents: 'cart.unitPriceCents' },
      reads: ['qty', 'unitPriceCents'],
    },
    { id: 'coupon-chip', bindings: { code: 'coupon.code' }, reads: ['code'] },
  ],
});

test('readPath：嵌套对象、数组下标与缺失路径', () => {
  const store = { cart: { qty: 2 }, list: [{ sku: 'A' }], profile: null };
  assert.equal(readPath(store, 'cart.qty'), 2);
  assert.equal(readPath(store, 'list.0.sku'), 'A');
  assert.equal(readPath(store, 'cart.missing'), undefined);
  assert.equal(readPath(store, 'profile.name'), undefined);
});

test('readPath：非法路径抛 TypeError', () => {
  assert.throws(() => readPath({}, ''), TypeError);
  assert.throws(() => readPath({}, 'cart..qty'), TypeError);
  assert.throws(() => readPath({}, 42), TypeError);
});

test('writePath：不可变写入，路径外引用保持不变', () => {
  const store = makeStore();
  const next = writePath(store, 'cart.qty', 3);

  assert.notEqual(next, store);
  assert.notEqual(next.cart, store.cart);
  assert.equal(next.cart.qty, 3);
  assert.equal(next.cart.unitPriceCents, 1299);
  assert.equal(next.coupon, store.coupon, '路径外的兄弟节点复用原引用');
  assert.equal(store.cart.qty, 1, '不修改入参');
});

test('writePath：自动创建中间对象与数组', () => {
  const store = { cart: { qty: 1 }, list: [{ sku: 'A' }, { sku: 'B' }] };
  const created = writePath(store, 'checkout.coupon.code', 'SAVE10');
  assert.deepEqual(created.checkout, { coupon: { code: 'SAVE10' } });
  assert.equal(store.checkout, undefined);

  const withArray = writePath(store, 'list.1.sku', 'C');
  assert.equal(withArray.list[1].sku, 'C');
  assert.equal(withArray.list[0], store.list[0], '未变化的数组元素复用引用');
  assert.equal(store.list[1].sku, 'B');

  const newList = writePath(store, 'list.2.sku', 'D');
  assert.deepEqual(newList.list[2], { sku: 'D' });
});

test('resolveViewState：local 优先、binding 读 store、缺省 undefined', () => {
  const view = {
    id: 'cart-screen',
    local: { step: 1 },
    bindings: { qty: 'cart.qty' },
    reads: ['step', 'qty', 'notThere'],
  };
  assert.deepEqual(resolveViewState(view, makeStore()), {
    step: 1,
    qty: 1,
    notThere: undefined,
  });
  assert.deepEqual(resolveViewState({ id: 'empty', reads: [] }, makeStore()), {});
});

test('resolveViewState：local 与 binding 同名视为建模错误', () => {
  const view = {
    id: 'broken',
    local: { qty: 1 },
    bindings: { qty: 'cart.qty' },
    reads: ['qty'],
  };
  assert.throws(() => resolveViewState(view, makeStore()), TypeError);
});

test('renderTree：先序快照', () => {
  const snapshot = renderTree(makeTree(), makeStore());
  assert.deepEqual(snapshot, [
    {
      id: 'cart-screen',
      values: { step: 1, qty: 1, unitPriceCents: 1299 },
    },
    { id: 'quantity-stepper', values: { qty: 1 } },
    { id: 'order-summary', values: { qty: 1, unitPriceCents: 1299 } },
    { id: 'coupon-chip', values: { code: 'SAVE10' } },
  ]);
  assert.deepEqual(renderTree(null, makeStore()), []);
});

test('renderTree：重复 id 抛 TypeError', () => {
  const tree = {
    id: 'root',
    children: [{ id: 'same' }, { id: 'same' }],
  };
  assert.throws(() => renderTree(tree, makeStore()), TypeError);
});

test('applyBindingEdit：写 qty 后，所有读取 qty 的视图变脏', () => {
  const store = makeStore();
  const tree = makeTree();
  const result = applyBindingEdit(tree, store, 'quantity-stepper', 'qty', 3);

  assert.equal(result.changed, true);
  assert.equal(result.path, 'cart.qty');
  assert.equal(result.store.cart.qty, 3);
  assert.equal(result.store.cart.unitPriceCents, 1299);
  assert.equal(store.cart.qty, 1, '原 store 不变');
  assert.deepEqual(result.dirtyViewIds, ['cart-screen', 'quantity-stepper', 'order-summary']);
  assert.equal(result.before[0].values.qty, 1);
  assert.equal(result.after[0].values.qty, 3);
});

test('applyBindingEdit：值未变化时返回原 store 与空脏列表', () => {
  const store = makeStore();
  const result = applyBindingEdit(makeTree(), store, 'quantity-stepper', 'qty', 1);

  assert.equal(result.changed, false);
  assert.equal(result.store, store);
  assert.deepEqual(result.dirtyViewIds, []);
  assert.equal(result.before, result.after);
});

test('applyBindingEdit：把 @State 当 @Binding 写会抛错', () => {
  const tree = { id: 'stepper', local: { qty: 1 }, bindings: {}, reads: ['qty'] };
  assert.throws(
    () => applyBindingEdit(tree, makeStore(), 'stepper', 'qty', 2),
    TypeError,
  );
});

test('applyBindingEdit：未知视图或未知 @Binding 抛 TypeError', () => {
  const tree = makeTree();
  assert.throws(
    () => applyBindingEdit(tree, makeStore(), 'ghost', 'qty', 2),
    TypeError,
  );
  assert.throws(
    () => applyBindingEdit(tree, makeStore(), 'coupon-chip', 'qty', 2),
    TypeError,
  );
});

test('applyBindingEdit：改券只影响读取 code 的视图', () => {
  const result = applyBindingEdit(
    makeTree(),
    makeStore(),
    'coupon-chip',
    'code',
    'MINUS5',
  );
  assert.equal(result.store.coupon.code, 'MINUS5');
  assert.deepEqual(result.dirtyViewIds, ['coupon-chip']);
});
