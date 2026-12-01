import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCacheState,
  normalizeFetchOptions,
  isFresh,
  planCacheRead,
  commitCacheWrite,
  revalidateCache,
} from '../src/data-cache.mjs';

const req = (key, now, options = {}) => ({ key, now, options });
const entry = (overrides = {}) => ({
  key: 'k',
  data: 'x',
  storedAt: 0,
  mode: 'revalidate',
  revalidate: 60,
  tags: [],
  path: null,
  ...overrides,
});

test('normalizeFetchOptions：默认永久缓存，tags 去重，path 保留', () => {
  assert.deepEqual(normalizeFetchOptions(), {
    mode: 'forever',
    revalidate: null,
    tags: [],
    path: null,
  });
  assert.deepEqual(
    normalizeFetchOptions({
      cache: 'force-cache',
      tags: ['products', 'products', 'home'],
      path: '/products',
    }),
    { mode: 'forever', revalidate: null, tags: ['products', 'home'], path: '/products' },
  );
});

test('normalizeFetchOptions：revalidate 的四种分流', () => {
  assert.deepEqual(normalizeFetchOptions({ revalidate: 60 }), {
    mode: 'revalidate',
    revalidate: 60,
    tags: [],
    path: null,
  });
  assert.deepEqual(normalizeFetchOptions({ revalidate: false, cache: 'force-cache' }), {
    mode: 'forever',
    revalidate: null,
    tags: [],
    path: null,
  });
  assert.deepEqual(normalizeFetchOptions({ revalidate: 0 }), {
    mode: 'no-store',
    revalidate: null,
    tags: [],
    path: null,
  });
  assert.deepEqual(
    normalizeFetchOptions({ cache: 'no-store', revalidate: 60, tags: ['cart'], path: '/cart' }),
    { mode: 'no-store', revalidate: null, tags: [], path: '/cart' },
  );
});

test('normalizeFetchOptions：非法选项抛 TypeError', () => {
  assert.throws(() => normalizeFetchOptions({ cache: 'reload' }), TypeError);
  assert.throws(() => normalizeFetchOptions({ revalidate: -1 }), TypeError);
  assert.throws(() => normalizeFetchOptions({ revalidate: 1.5 }), TypeError);
  assert.throws(() => normalizeFetchOptions({ revalidate: Number.NaN }), TypeError);
  assert.throws(() => normalizeFetchOptions({ revalidate: '60' }), TypeError);
  assert.throws(() => normalizeFetchOptions({ revalidate: null }), TypeError);
  assert.throws(() => normalizeFetchOptions({ tags: 'products' }), TypeError);
  assert.throws(() => normalizeFetchOptions({ tags: ['products', ''] }), TypeError);
  assert.throws(() => normalizeFetchOptions({ path: '   ' }), TypeError);
  assert.throws(() => normalizeFetchOptions(null), TypeError);
});

test('isFresh：到期边界与非法条目', () => {
  const timed = entry({ storedAt: 1000, revalidate: 60 });
  assert.equal(isFresh(timed, 1000), true);
  assert.equal(isFresh(timed, 60_999), true);
  assert.equal(isFresh(timed, 61_000), false, '恰好到期算 stale');

  assert.equal(isFresh(entry({ mode: 'forever' }), 9_999_999), true);
  assert.equal(isFresh(entry({ mode: 'no-store' }), 1), false);
  assert.equal(isFresh(null, 1), false);
  assert.equal(isFresh({ mode: 'revalidate' }, 1), false);
  assert.throws(() => isFresh(timed, Number.NaN), TypeError);
  assert.throws(() => isFresh(timed, -1), TypeError);
});

test('planCacheRead：miss -> 写入 -> hit', () => {
  const state = createCacheState();
  const request = req('products', 1000, { revalidate: 60, tags: ['products'] });

  assert.equal(planCacheRead(state, request).action, 'miss');

  const next = commitCacheWrite(state, request, [{ id: 1 }]);
  assert.deepEqual(state.entries, {}, '原状态不能被修改');
  assert.equal(next.entries.products.data.length, 1);

  const hit = planCacheRead(next, req('products', 2000, { revalidate: 60 }));
  assert.equal(hit.action, 'hit');
  assert.equal(hit.entry.key, 'products');
  assert.deepEqual(hit.entry.data, [{ id: 1 }]);
});

test('planCacheRead：超过 TTL 变成 stale，no-store 直接 bypass', () => {
  const state = commitCacheWrite(
    createCacheState(),
    req('products', 0, { revalidate: 60 }),
    ['sku-1'],
  );

  const stale = planCacheRead(state, req('products', 61_000, { revalidate: 60 }));
  assert.equal(stale.action, 'stale');
  assert.equal(stale.reason, 'expired');
  assert.equal(stale.entry.key, 'products');

  const bypass = planCacheRead(state, req('products', 61_000, { cache: 'no-store' }));
  assert.deepEqual(bypass, { action: 'bypass', key: 'products', reason: 'no-store' });
});

test('commitCacheWrite：no-store 会删除旧条目且不写入新数据', () => {
  let state = commitCacheWrite(
    createCacheState(),
    req('cart', 0, { revalidate: 60, tags: ['cart'] }),
    { items: [] },
  );
  assert.ok(state.entries.cart);

  state = commitCacheWrite(state, req('cart', 1, { cache: 'no-store' }), { items: [1] });
  assert.deepEqual(state.entries, {});

  assert.equal(
    planCacheRead(state, req('cart', 2, { revalidate: 60 })).action,
    'miss',
    'no-store 之后旧缓存不能复活',
  );
});

test('commitCacheWrite：entry 元数据完整，且不可变更新', () => {
  const state = createCacheState();
  const next = commitCacheWrite(
    state,
    req('product:1', 1000, { revalidate: 30, tags: ['products', 'home'], path: '/products' }),
    { id: 1 },
  );

  assert.deepEqual(next.entries['product:1'], {
    key: 'product:1',
    data: { id: 1 },
    storedAt: 1000,
    mode: 'revalidate',
    revalidate: 30,
    tags: ['products', 'home'],
    path: '/products',
  });
  assert.notEqual(next, state);
  assert.notEqual(next.entries, state.entries);
  assert.deepEqual(state.entries, {});
});

test('revalidateCache：按 tag 失效，保留未命中的条目', () => {
  let state = createCacheState();
  state = commitCacheWrite(
    state,
    req('product:a', 0, { revalidate: 60, tags: ['products'], path: '/products' }),
    'A',
  );
  state = commitCacheWrite(
    state,
    req('product:b', 0, { revalidate: 60, tags: ['products', 'home'], path: '/products' }),
    'B',
  );
  state = commitCacheWrite(
    state,
    req('cart', 0, { revalidate: 60, tags: ['cart'], path: '/cart' }),
    'CART',
  );

  const { state: next, invalidatedKeys } = revalidateCache(state, { tags: ['products'] });
  assert.deepEqual(invalidatedKeys, ['product:a', 'product:b']);
  assert.deepEqual(Object.keys(next.entries), ['cart']);
  assert.deepEqual(Object.keys(state.entries), ['product:a', 'product:b', 'cart']);
});

test('revalidateCache：tag 与 path 取并集', () => {
  let state = createCacheState();
  state = commitCacheWrite(
    state,
    req('product:a', 0, { revalidate: 60, tags: ['products'], path: '/products' }),
    'A',
  );
  state = commitCacheWrite(
    state,
    req('banner', 0, { revalidate: 60, tags: ['home'], path: '/home' }),
    'B',
  );
  state = commitCacheWrite(
    state,
    req('cart', 0, { revalidate: 60, tags: ['cart'], path: '/cart' }),
    'C',
  );

  const { state: next, invalidatedKeys } = revalidateCache(state, {
    tags: ['home'],
    paths: ['/cart'],
  });
  assert.deepEqual(invalidatedKeys, ['banner', 'cart']);
  assert.deepEqual(Object.keys(next.entries), ['product:a']);

  const noop = revalidateCache(state, {});
  assert.deepEqual(noop.invalidatedKeys, []);
  assert.deepEqual(Object.keys(noop.state.entries), ['product:a', 'banner', 'cart']);
});

test('端到端：60 秒 ISR + revalidateTag 的完整生命周期', () => {
  let state = createCacheState();
  const options = { revalidate: 60, tags: ['products'], path: '/products' };
  const readAt = (now) => planCacheRead(state, req('home', now, options));

  assert.equal(readAt(0).action, 'miss');

  state = commitCacheWrite(state, req('home', 0, options), ['old-price']);
  assert.equal(readAt(30_000).action, 'hit');

  const invalidated = revalidateCache(state, { tags: ['products'] });
  assert.deepEqual(invalidated.invalidatedKeys, ['home']);
  state = invalidated.state;
  assert.equal(readAt(30_000).action, 'miss', 'tag 失效后必须重新取数');

  state = commitCacheWrite(state, req('home', 30_000, options), ['new-price']);
  assert.equal(readAt(89_999).action, 'hit');
  assert.equal(readAt(90_000).action, 'stale');
});

test('非法 state / request / criteria 抛 TypeError', () => {
  assert.throws(() => planCacheRead(null, req('x', 0)), TypeError);
  assert.throws(() => planCacheRead(createCacheState(), null), TypeError);
  assert.throws(() => planCacheRead(createCacheState(), { key: '', now: 0 }), TypeError);
  assert.throws(() => commitCacheWrite(createCacheState(), { key: 'x', now: -1 }), TypeError);
  assert.throws(() => commitCacheWrite({ entries: [] }, req('x', 0), 1), TypeError);
  assert.throws(() => revalidateCache(createCacheState(), { tags: 'products' }), TypeError);
  assert.throws(() => revalidateCache(createCacheState(), { paths: [1] }), TypeError);
});
