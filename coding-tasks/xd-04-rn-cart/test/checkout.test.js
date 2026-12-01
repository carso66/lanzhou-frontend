import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLines,
  normalizeCartPayload,
  summarize,
  buildCheckoutBarModel,
  toggleLine,
  setAllSelected,
} from '../src/checkout.js';

const line = (sku, unitPriceCents, qty, selected = true) => ({
  sku,
  unitPriceCents,
  qty,
  selected,
});

test('normalizeLines：iOS 字段映射与默认选中', () => {
  const lines = normalizeLines([
    { sku: 'A', priceCents: 1299, qty: 2 },
    { sku: 'B', priceCents: 500, qty: 1, selected: false },
  ]);
  assert.deepEqual(lines, [
    { sku: 'A', unitPriceCents: 1299, qty: 2, selected: true },
    { sku: 'B', unitPriceCents: 500, qty: 1, selected: false },
  ]);
});

test('normalizeLines：Android / Web 字段别名与非法行过滤', () => {
  const android = normalizeLines([
    { productId: 'B', unit_price_cents: 500, quantity: 3, checked: 0 },
    { productId: '', unit_price_cents: 500, quantity: 1 },
    { productId: 'BAD', unit_price_cents: 0, quantity: 1 },
    null,
  ]);
  assert.deepEqual(android, [{ sku: 'B', unitPriceCents: 500, qty: 3, selected: false }]);

  const web = normalizeLines([
    { id: 'C', unitPriceCents: 700, count: 200 },
    { id: 'D', unitPriceCents: 800, count: -1 },
  ]);
  assert.deepEqual(web, [{ sku: 'C', unitPriceCents: 700, qty: 99, selected: true }]);
});

test('normalizeCartPayload：三端结构抽取与券字段别名', () => {
  const ios = normalizeCartPayload('ios', {
    items: [{ sku: 'A', priceCents: 100, qty: 1 }],
    couponCode: 'SAVE10',
  });
  assert.equal(ios.lines.length, 1);
  assert.equal(ios.couponCode, 'SAVE10');

  const android = normalizeCartPayload('android', {
    lines: [{ productId: 'B', unit_price_cents: 200, quantity: 2 }],
    coupon_code: 'MINUS5',
  });
  assert.equal(android.lines[0].sku, 'B');
  assert.equal(android.couponCode, 'MINUS5');

  const web = normalizeCartPayload('web', {
    cart: [{ id: 'C', unitPriceCents: 300, count: 1 }],
    voucherCode: 'NONE',
  });
  assert.equal(web.lines[0].sku, 'C');
  assert.equal(web.couponCode, 'NONE', '未知券保留原值，由 summarize 忽略');

  assert.deepEqual(normalizeCartPayload('web', undefined), { lines: [], couponCode: null });
  assert.throws(() => normalizeCartPayload('harmony', {}), TypeError);
});

test('summarize：只统计选中行，打折券四舍五入', () => {
  const state = {
    lines: [line('A', 1299, 2), line('B', 1990, 1, false)],
    couponCode: null,
  };
  assert.deepEqual(summarize(state), {
    subtotalCents: 2598,
    discountCents: 0,
    totalCents: 2598,
    count: 2,
  });

  assert.equal(summarize({ ...state, couponCode: 'SAVE10' }).discountCents, 260);
  assert.equal(summarize({ ...state, couponCode: 'SAVE10' }).totalCents, 2338);
  assert.equal(summarize({ ...state, couponCode: 'MINUS5' }).totalCents, 2098);
  assert.equal(summarize({ ...state, couponCode: 'HACK' }).discountCents, 0);
});

test('summarize：固定券不超过小计，合计不为负', () => {
  const state = { lines: [line('A', 300, 1)], couponCode: 'MINUS5' };
  assert.deepEqual(summarize(state), {
    subtotalCents: 300,
    discountCents: 300,
    totalCents: 0,
    count: 1,
  });
});

test('buildCheckoutBarModel：空购物车', () => {
  const model = buildCheckoutBarModel({ lines: [], couponCode: null });
  assert.equal(model.visible, false);
  assert.equal(model.canCheckout, false);
  assert.equal(model.disabledReason, 'empty');
  assert.equal(model.label, '结算');
  assert.equal(model.accessibilityLabel, '结算，暂无可结算商品');
});

test('buildCheckoutBarModel：有商品但全未选中', () => {
  const model = buildCheckoutBarModel({
    lines: [line('A', 1000, 1, false), line('B', 2000, 2, false)],
    couponCode: 'SAVE10',
  });
  assert.equal(model.visible, true);
  assert.equal(model.count, 0);
  assert.equal(model.canCheckout, false);
  assert.equal(model.disabledReason, 'no_selection');
  assert.equal(model.allSelected, false);
});

test('buildCheckoutBarModel：部分选中仍可结算，文案与无障碍标签正确', () => {
  const model = buildCheckoutBarModel({
    lines: [line('A', 1299, 2), line('B', 1990, 1, false)],
    couponCode: 'SAVE10',
  });
  assert.equal(model.visible, true);
  assert.equal(model.count, 2);
  assert.equal(model.totalCents, 2338);
  assert.equal(model.discountCents, 260);
  assert.equal(model.canCheckout, true);
  assert.equal(model.allSelected, false);
  assert.equal(model.disabledReason, null);
  assert.equal(model.label, '结算(2)');
  assert.equal(model.subLabel, '已优惠 ¥2.60');
  assert.equal(model.accessibilityLabel, '结算，共 2 件，应付 ¥23.38');
});

test('buildCheckoutBarModel：全选与无优惠文案', () => {
  const model = buildCheckoutBarModel({
    lines: [line('A', 1299, 1), line('B', 1990, 1)],
    couponCode: null,
  });
  assert.equal(model.allSelected, true);
  assert.equal(model.label, '结算(2)');
  assert.equal(model.subLabel, '');
  assert.equal(model.accessibilityLabel, '结算，共 2 件，应付 ¥32.89');
});

test('toggleLine / setAllSelected：不可变更新与无变化短路', () => {
  const base = {
    lines: [line('A', 1000, 1), line('B', 2000, 1)],
    couponCode: 'SAVE10',
  };
  const snapshot = structuredClone(base);

  const toggled = toggleLine(base, 'A');
  assert.equal(toggled.lines[0].selected, false);
  assert.equal(toggled.lines[1], base.lines[1], '未修改的行应复用原对象');
  assert.deepEqual(base, snapshot);
  assert.equal(toggleLine(base, 'GHOST'), base);

  const allOff = setAllSelected(base, false);
  assert.deepEqual(allOff.lines.map((l) => l.selected), [false, false]);
  assert.notEqual(allOff.lines, base.lines);
  assert.equal(setAllSelected(base, true), base, '本来全选时应返回原引用');
});
