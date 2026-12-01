import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  diffState,
  collectReaders,
  recomposeTree,
  validateTree,
  simulateStateChange,
} from '../src/recomposition.mjs';

const shopTree = () => ({
  id: 'app',
  reads: [],
  children: [
    {
      id: 'catalog',
      reads: [],
      children: [
        { id: 'product-card', reads: ['qty'] },
        { id: 'price-tag', reads: [] },
      ],
    },
    { id: 'cart-badge', reads: ['cartCount'] },
  ],
});

test('diffState：新增、修改、未变化与键顺序', () => {
  assert.deepEqual(
    diffState({ cartCount: 1, qty: 1, coupon: null }, { cartCount: 2, qty: 1, coupon: null }),
    ['cartCount'],
  );
  assert.deepEqual(
    diffState({ cartCount: 1 }, { cartCount: 1, qty: 2 }),
    ['qty'],
  );
  assert.deepEqual(diffState({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }), ['b', 'c']);
  assert.deepEqual(diffState({}, {}), []);
});

test('diffState：空值、NaN 与非法入参', () => {
  assert.deepEqual(diffState(undefined, { cartCount: 1 }), ['cartCount']);
  assert.deepEqual(diffState(null, null), []);
  assert.deepEqual(diffState({ n: Number.NaN }, { n: Number.NaN }), []);
  assert.throws(() => diffState([], {}), TypeError);
  assert.throws(() => diffState({}, 'state'), TypeError);
});

test('collectReaders：先序索引、同键多读者与去重', () => {
  const tree = {
    id: 'app',
    reads: ['theme'],
    children: [
      { id: 'cart-badge', reads: ['cartCount', 'cartCount'] },
      { id: 'cart-screen', reads: ['cartCount'], children: [{ id: 'total', reads: ['cartCount'] }] },
    ],
  };
  assert.deepEqual(collectReaders(tree), {
    theme: ['app'],
    cartCount: ['cart-badge', 'cart-screen', 'total'],
  });
  assert.deepEqual(collectReaders(null), {});
});

test('validateTree：合法树通过，重复 id 与非法 reads 抛错', () => {
  assert.equal(validateTree(shopTree()), true);

  const duplicated = {
    id: 'app',
    children: [{ id: 'badge' }, { id: 'badge' }],
  };
  assert.throws(() => validateTree(duplicated), TypeError);

  assert.throws(() => validateTree({ id: 'app', reads: ['ok', 42] }), TypeError);
  assert.throws(() => validateTree({ id: 'app', children: {} }), TypeError);
});

test('recomposeTree：只重组读取了变化键的节点', () => {
  const result = recomposeTree(shopTree(), ['cartCount']);
  assert.deepEqual(result.recomposed, ['cart-badge']);
  assert.deepEqual(result.reasons, { 'cart-badge': 'state' });
  assert.equal(result.skipped, 4);
  assert.equal(result.total, 5);

  assert.deepEqual(recomposeTree(shopTree(), ['qty']).recomposed, ['product-card']);
  assert.deepEqual(recomposeTree(shopTree(), ['nobody-reads-this']).recomposed, []);
});

test('recomposeTree：父级自身重组时，稳定子节点被跳过', () => {
  const tree = {
    id: 'app',
    reads: ['theme'],
    children: [
      { id: 'header' },
      { id: 'list', children: [{ id: 'row', reads: ['cartCount'] }] },
    ],
  };
  const result = recomposeTree(tree, ['theme']);
  assert.deepEqual(result.recomposed, ['app']);
  assert.equal(result.reasons.app, 'state');
  assert.equal(result.skipped, 3);
});

test('recomposeTree：skippable=false 随父级重组并向下传播', () => {
  const tree = {
    id: 'app',
    reads: ['theme'],
    children: [
      {
        id: 'theme-panel',
        skippable: false,
        children: [{ id: 'deep', skippable: false, children: [{ id: 'leaf' }] }],
      },
    ],
  };
  const result = recomposeTree(tree, ['theme']);
  assert.deepEqual(result.recomposed, ['app', 'theme-panel', 'deep']);
  assert.deepEqual(result.reasons, {
    app: 'state',
    'theme-panel': 'parent',
    deep: 'parent',
  });
  assert.equal(result.skipped, 1);
});

test('recomposeTree：父级被跳过时，子节点仍可因自身依赖独立重组', () => {
  const tree = {
    id: 'app',
    children: [
      { id: 'wrapper', children: [{ id: 'badge', reads: ['cartCount'] }] },
    ],
  };
  const result = recomposeTree(tree, ['cartCount']);
  assert.deepEqual(result.recomposed, ['badge']);
  assert.deepEqual(result.reasons, { badge: 'state' });
  assert.equal(result.skipped, 2);
});

test('recomposeTree：多键合并、空变化与空树', () => {
  const tree = shopTree();
  assert.deepEqual(
    recomposeTree(tree, ['cartCount', 'qty', 'cartCount']).recomposed,
    ['product-card', 'cart-badge'],
  );
  assert.deepEqual(recomposeTree(tree, []).recomposed, []);
  assert.deepEqual(recomposeTree(null, ['cartCount']), {
    recomposed: [],
    reasons: {},
    skipped: 0,
    total: 0,
  });
});

test('simulateStateChange：加购后角标刷新，商品卡不重组', () => {
  const prev = { cartCount: 0, qty: 1, coupon: null };
  const next = { cartCount: 1, qty: 1, coupon: null };
  const result = simulateStateChange(shopTree(), prev, next);

  assert.deepEqual(result.changedKeys, ['cartCount']);
  assert.deepEqual(result.recomposed, ['cart-badge']);
  assert.deepEqual(result.reasons, { 'cart-badge': 'state' });
  assert.equal(result.total, 5);

  const noChange = simulateStateChange(shopTree(), prev, { ...prev });
  assert.deepEqual(noChange.changedKeys, []);
  assert.deepEqual(noChange.recomposed, []);
  assert.equal(noChange.skipped, 5);
});
