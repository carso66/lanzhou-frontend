import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reactive,
  computed,
  ReactiveEffect,
  createCartStore,
} from '../src/cart-store.js';

test('reactive：读取收集依赖，写入触发调度', () => {
  const state = reactive({ count: 1 });
  let runs = 0;
  const effect = new ReactiveEffect(() => {
    runs++;
    return state.count;
  }, () => effect.run());

  assert.equal(effect.run(), 1);
  assert.equal(runs, 1);

  state.count = 2;
  assert.equal(runs, 2);
  assert.equal(state.count, 2);

  state.count = 2; // 相同值不触发
  assert.equal(runs, 2);
});

test('reactive：嵌套对象与数组也是响应式的', () => {
  const state = reactive({ list: [{ price: 10 }] });
  let seen = -1;
  const effect = new ReactiveEffect(() => {
    seen = state.list.reduce((sum, it) => sum + it.price, 0);
  });
  effect.run();
  assert.equal(seen, 10);

  state.list.push({ price: 5 });
  assert.equal(seen, 15, 'push 后应重新执行');

  state.list[0].price = 20;
  assert.equal(seen, 25, '嵌套对象属性修改也应触发');
});

test('computed：惰性求值 + 缓存 + 依赖失效', () => {
  const state = reactive({ price: 100, qty: 2 });
  let evaluations = 0;
  const total = computed(() => {
    evaluations++;
    return state.price * state.qty;
  });

  assert.equal(evaluations, 0, 'computed 定义时不应求值');
  assert.equal(total.value, 200);
  assert.equal(evaluations, 1);
  assert.equal(total.value, 200);
  assert.equal(evaluations, 1, '依赖未变时应命中缓存');

  state.qty = 3;
  assert.equal(evaluations, 1, '失效是惰性的，读取前不重算');
  assert.equal(total.value, 300);
  assert.equal(evaluations, 2);
});

test('computed：可以链式依赖另一个 computed', () => {
  const state = reactive({ price: 100 });
  const subtotal = computed(() => state.price * 3);
  const withShip = computed(() => subtotal.value + 500);
  let runs = 0;
  const total = computed(() => {
    runs++;
    return withShip.value;
  });

  assert.equal(total.value, 800);
  state.price = 200;
  assert.equal(total.value, 1100);
  assert.equal(runs, 2);
});

test('store：增删改合并与非法入参', () => {
  const store = createCartStore();
  store.addItem({ id: 'p1', name: '牛奶', priceCents: 1299 });
  store.addItem({ id: 'p1', name: '牛奶', priceCents: 9999 });
  store.addItem({ id: 'p2', name: '咖啡', priceCents: 1990 });
  store.addItem({ id: '', name: '坏数据', priceCents: 100 });

  assert.equal(store.state.items.length, 2, '同 id 应合并，非法条目被忽略');
  assert.equal(store.state.items[0].qty, 2);
  assert.equal(store.state.items[0].priceCents, 1299);

  store.updateQty('p1', 500);
  assert.equal(store.state.items[0].qty, 99);
  store.updateQty('p2', 0);
  assert.deepEqual(store.state.items.map((it) => it.id), ['p1']);
  store.updateQty('ghost', 3);

  store.removeItem('p1');
  assert.equal(store.state.items.length, 0);
});

test('store：computed 派生金额与件数自动更新', () => {
  const store = createCartStore();
  store.addItem({ id: 'p1', name: '牛奶', priceCents: 1299 });
  store.addItem({ id: 'p2', name: '咖啡', priceCents: 1990 });
  store.updateQty('p1', 2);

  assert.equal(store.subtotal, 1299 * 2 + 1990);
  assert.equal(store.count, 3);
  assert.equal(store.total, 4588);

  store.applyCoupon('SAVE10');
  assert.equal(store.discount, Math.round(4588 * 0.1));
  assert.equal(store.total, 4588 - Math.round(4588 * 0.1));

  store.applyCoupon('FREESHIP');
  assert.equal(store.discount, 500);
  assert.equal(store.total, 4088);

  store.applyCoupon('NOT_A_COUPON'); // 非法券应被忽略
  assert.equal(store.state.coupon, 'FREESHIP');

  store.updateQty('p2', 0);
  assert.equal(store.subtotal, 2598);

  store.applyCoupon(null);
  assert.equal(store.discount, 0);
  assert.equal(store.total, 2598);
});

test('store：优惠不会把合计减成负数', () => {
  const store = createCartStore();
  store.addItem({ id: 'cheap', name: '试用装', priceCents: 300 });
  store.applyCoupon('FREESHIP');
  assert.equal(store.discount, 300);
  assert.equal(store.total, 0);
});
