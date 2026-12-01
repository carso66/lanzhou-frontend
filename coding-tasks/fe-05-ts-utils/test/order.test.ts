import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isCartLine,
  isCoupon,
  parseCouponList,
  calcSubtotal,
  applyCoupons,
  calculateOrder,
  FREE_SHIPPING_THRESHOLD_CENTS,
  SHIPPING_FEE_CENTS,
} from '../src/order.ts';
import type { CartLine, Coupon } from '../src/order.ts';

const food: CartLine = { sku: 'SKU-1', unitPriceCents: 1299, qty: 2, category: 'food' };
const digital: CartLine = { sku: 'SKU-2', unitPriceCents: 4999, qty: 1, category: 'digital' };

test('isCartLine：逐字段校验 unknown', () => {
  assert.equal(isCartLine(food), true);
  assert.equal(isCartLine({ ...food, sku: '' }), false);
  assert.equal(isCartLine({ ...food, unitPriceCents: 0 }), false);
  assert.equal(isCartLine({ ...food, unitPriceCents: 12.5 }), false);
  assert.equal(isCartLine({ ...food, qty: -1 }), false);
  assert.equal(isCartLine({ ...food, category: 'luxury' }), false);
  assert.equal(isCartLine(null), false);
  assert.equal(isCartLine('sku'), false);
});

test('isCoupon：三种券各自校验，拒绝脏数据', () => {
  assert.equal(isCoupon({ kind: 'percent', code: 'SAVE10', percent: 10 }), true);
  assert.equal(isCoupon({ kind: 'percent', code: 'SAVE10', percent: 0 }), false);
  assert.equal(isCoupon({ kind: 'percent', code: 'SAVE10', percent: 101 }), false);
  assert.equal(isCoupon({ kind: 'fixed', code: 'MINUS5', amountCents: 500 }), true);
  assert.equal(isCoupon({ kind: 'fixed', code: 'MINUS5', amountCents: -1 }), false);
  assert.equal(
    isCoupon({ kind: 'threshold', code: 'FULL100', minCents: 10000, amountCents: 1000 }),
    true,
  );
  assert.equal(isCoupon({ kind: 'threshold', code: 'FULL100', minCents: 10000 }), false);
  assert.equal(isCoupon({ kind: 'unknown', code: 'X' }), false);
  assert.equal(isCoupon({ kind: 'fixed', code: '', amountCents: 500 }), false);
});

test('parseCouponList：过滤非法项并按 code 去重', () => {
  const raw = [
    { kind: 'percent', code: 'SAVE10', percent: 10 },
    { kind: 'fixed', code: 'MINUS5', amountCents: 500 },
    { kind: 'percent', code: 'SAVE10', percent: 20 },
    { kind: 'fixed', code: 'BAD', amountCents: '500' },
    null,
  ];
  const coupons = parseCouponList(raw);
  assert.deepEqual(coupons.map((c) => c.code), ['SAVE10', 'MINUS5']);
  assert.equal((coupons[0] as { percent: number }).percent, 10);
  assert.deepEqual(parseCouponList('not-an-array'), []);
  assert.deepEqual(parseCouponList(undefined), []);
});

test('calcSubtotal：过滤非法行并求和', () => {
  assert.equal(calcSubtotal([food, digital]), 1299 * 2 + 4999);
  assert.equal(calcSubtotal([]), 0);
  assert.equal(calcSubtotal([food, { sku: 'bad', unitPriceCents: 0, qty: 1 } as CartLine]), 2598);
});

test('applyCoupons：按顺序叠加，门槛券不满足则跳过', () => {
  const coupons: Coupon[] = [
    { kind: 'percent', code: 'SAVE10', percent: 10 },
    { kind: 'fixed', code: 'MINUS5', amountCents: 500 },
    { kind: 'threshold', code: 'FULL50', minCents: 5000, amountCents: 300 },
  ];
  const result = applyCoupons(10000, coupons);
  assert.equal(result.payable, 8200);
  assert.equal(result.discount, 1800);
  assert.deepEqual(result.applied, ['SAVE10', 'MINUS5', 'FULL50']);

  const skipped = applyCoupons(4000, coupons);
  assert.equal(skipped.payable, 4000 - 400 - 500, '门槛券 4000 < 5000 应跳过');
  assert.deepEqual(skipped.applied, ['SAVE10', 'MINUS5']);
});

test('applyCoupons：不会把应付金额减成负数', () => {
  const result = applyCoupons(300, [
    { kind: 'fixed', code: 'BIG', amountCents: 5000 },
    { kind: 'percent', code: 'P50', percent: 50 },
  ]);
  assert.equal(result.payable, 0);
  assert.equal(result.discount, 300);
  assert.deepEqual(result.applied, ['BIG', 'P50']);
});

test('applyCoupons：未知券类型在类型层面不可传入（运行时也安全）', () => {
  const sneaky = { kind: 'percent', code: 'HALF', percent: 50 } as Coupon;
  assert.equal(applyCoupons(1000, [sneaky]).payable, 500);
});

test('calculateOrder：未达包邮门槛收取运费', () => {
  const summary = calculateOrder([food]);
  assert.equal(summary.subtotalCents, 2598);
  assert.equal(summary.discountCents, 0);
  assert.equal(summary.shippingCents, SHIPPING_FEE_CENTS);
  assert.equal(summary.totalCents, 2598 + SHIPPING_FEE_CENTS);
  assert.equal(summary.freeShipping, false);
});

test('calculateOrder：达到包邮门槛且叠加优惠券', () => {
  const line: CartLine = { sku: 'TV', unitPriceCents: 9900, qty: 1, category: 'digital' };
  const summary = calculateOrder([line], [{ kind: 'percent', code: 'SAVE10', percent: 10 }]);
  assert.equal(summary.subtotalCents, FREE_SHIPPING_THRESHOLD_CENTS);
  assert.equal(summary.discountCents, 990);
  assert.equal(summary.shippingCents, 0);
  assert.equal(summary.totalCents, 8910);
  assert.equal(summary.freeShipping, true);
  assert.deepEqual(summary.appliedCoupons, ['SAVE10']);
});

test('calculateOrder：空购物车与非法行', () => {
  const empty = calculateOrder([]);
  assert.equal(empty.totalCents, 0);
  assert.equal(empty.shippingCents, 0);
  assert.equal(empty.freeShipping, true);

  const dirty = calculateOrder([
    food,
    { sku: 'X', unitPriceCents: Number.NaN, qty: 1, category: 'other' } as CartLine,
  ]);
  assert.equal(dirty.subtotalCents, 2598);
});
