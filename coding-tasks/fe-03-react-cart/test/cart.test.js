import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cartReducer,
  initialState,
  selectDiscount,
  selectItemCount,
  selectSubtotal,
  selectTotal,
  MAX_QTY,
} from '../src/cart.js';

const milk = { id: 'p1', name: '星选纯牛奶', priceCents: 1299 };
const coffee = { id: 'p2', name: '冷萃咖啡', priceCents: 1990 };

function stateWith(items, coupon = null) {
  return { ...initialState, items, coupon };
}

test('ADD_ITEM 追加条目且不修改原 state', () => {
  const base = stateWith([{ ...milk, qty: 1 }]);
  const snapshot = structuredClone(base);
  const next = cartReducer(base, { type: 'ADD_ITEM', item: coffee });

  assert.equal(next.items.length, 2);
  assert.equal(next.items[1].qty, 1);
  assert.equal(next.items[1].priceCents, 1990);
  assert.deepEqual(base, snapshot, '原 state 被修改了');
  assert.notEqual(next.items, base.items);
});

test('ADD_ITEM 合并同 id 并封顶 MAX_QTY', () => {
  const base = stateWith([{ ...milk, qty: 2 }]);
  const merged = cartReducer(base, { type: 'ADD_ITEM', item: { ...milk, priceCents: 9999 } });
  assert.equal(merged.items.length, 1);
  assert.equal(merged.items[0].qty, 3);
  assert.equal(merged.items[0].priceCents, 1299, '合并时应沿用原价格');

  const full = stateWith([{ ...milk, qty: MAX_QTY }]);
  assert.equal(cartReducer(full, { type: 'ADD_ITEM', item: milk }).items[0].qty, MAX_QTY);
});

test('ADD_ITEM 遇到非法 item 返回原 state', () => {
  const base = stateWith([]);
  assert.equal(cartReducer(base, { type: 'ADD_ITEM', item: { id: '', priceCents: 100 } }), base);
  assert.equal(cartReducer(base, { type: 'ADD_ITEM', item: { id: 'x', priceCents: -1 } }), base);
  assert.equal(cartReducer(base, { type: 'ADD_ITEM' }), base);
});

test('REMOVE_ITEM 删除条目，未知 id 返回原引用', () => {
  const base = stateWith([{ ...milk, qty: 1 }, { ...coffee, qty: 1 }]);
  const next = cartReducer(base, { type: 'REMOVE_ITEM', id: 'p1' });
  assert.deepEqual(next.items.map((i) => i.id), ['p2']);
  assert.equal(base.items.length, 2);
  assert.equal(cartReducer(base, { type: 'REMOVE_ITEM', id: 'nope' }), base);
});

test('UPDATE_QTY 夹取、删除与无变化短路', () => {
  const base = stateWith([{ ...milk, qty: 2 }, { ...coffee, qty: 1 }]);

  const more = cartReducer(base, { type: 'UPDATE_QTY', id: 'p1', qty: 5 });
  assert.equal(more.items[0].qty, 5);
  assert.equal(more.items[1], base.items[1], '未修改的条目应复用原对象');
  assert.equal(base.items[0].qty, 2);

  const clamped = cartReducer(base, { type: 'UPDATE_QTY', id: 'p1', qty: 500 });
  assert.equal(clamped.items[0].qty, MAX_QTY);

  const removed = cartReducer(base, { type: 'UPDATE_QTY', id: 'p1', qty: 0 });
  assert.deepEqual(removed.items.map((i) => i.id), ['p2']);

  assert.equal(cartReducer(base, { type: 'UPDATE_QTY', id: 'p1', qty: 2 }), base);
  assert.equal(cartReducer(base, { type: 'UPDATE_QTY', id: 'ghost', qty: 3 }), base);
});

test('APPLY_COUPON / CLEAR_COUPON 的合法性判断', () => {
  const base = stateWith([{ ...milk, qty: 1 }]);
  const withCoupon = cartReducer(base, { type: 'APPLY_COUPON', code: 'SAVE10' });
  assert.equal(withCoupon.coupon, 'SAVE10');
  assert.equal(base.coupon, null);
  assert.equal(cartReducer(withCoupon, { type: 'APPLY_COUPON', code: 'SAVE10' }), withCoupon);
  assert.equal(cartReducer(base, { type: 'APPLY_COUPON', code: 'HACK' }), base);
  assert.equal(cartReducer(withCoupon, { type: 'CLEAR_COUPON' }).coupon, null);
  assert.equal(cartReducer(base, { type: 'CLEAR_COUPON' }), base);
});

test('selectors 计算小计、优惠、合计与件数', () => {
  const state = stateWith([{ ...milk, qty: 2 }, { ...coffee, qty: 1 }]);
  assert.equal(selectSubtotal(state), 1299 * 2 + 1990);
  assert.equal(selectItemCount(state), 3);
  assert.equal(selectDiscount(state), 0);
  assert.equal(selectTotal(state), 4588);

  const ten = { ...state, coupon: 'SAVE10' };
  assert.equal(selectDiscount(ten), Math.round(4588 * 0.1));
  assert.equal(selectTotal(ten), 4588 - Math.round(4588 * 0.1));

  const ship = { ...state, coupon: 'FREESHIP' };
  assert.equal(selectDiscount(ship), 500);
  assert.equal(selectTotal(ship), 4088);

  const tiny = stateWith([{ ...milk, priceCents: 300, qty: 1 }], 'FREESHIP');
  assert.equal(selectDiscount(tiny), 300);
  assert.equal(selectTotal(tiny), 0, '合计不应为负');
});

test('未知 action 返回原状态', () => {
  const base = stateWith([{ ...milk, qty: 1 }]);
  assert.equal(cartReducer(base, { type: 'NOT_EXIST' }), base);
  assert.equal(cartReducer(undefined, { type: '@@INIT' }), initialState);
});
