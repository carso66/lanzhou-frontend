// 参考答案：StarMall 订单金额计算
export type Category = 'food' | 'digital' | 'other';

export interface CartLine {
  sku: string;
  unitPriceCents: number;
  qty: number;
  category: Category;
}

export interface PercentCoupon {
  kind: 'percent';
  code: string;
  percent: number;
}

export interface FixedCoupon {
  kind: 'fixed';
  code: string;
  amountCents: number;
}

export interface ThresholdCoupon {
  kind: 'threshold';
  code: string;
  minCents: number;
  amountCents: number;
}

export type Coupon = PercentCoupon | FixedCoupon | ThresholdCoupon;

export interface OrderSummary {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  appliedCoupons: string[];
  freeShipping: boolean;
}

export const FREE_SHIPPING_THRESHOLD_CENTS = 9900;
export const SHIPPING_FEE_CENTS = 800;

const isPositiveInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const nonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export function isCartLine(value: unknown): value is CartLine {
  if (typeof value !== 'object' || value === null) return false;
  const line = value as Record<string, unknown>;
  return (
    nonEmptyString(line.sku) &&
    isPositiveInt(line.unitPriceCents) &&
    isPositiveInt(line.qty) &&
    (line.category === 'food' || line.category === 'digital' || line.category === 'other')
  );
}

export function isCoupon(value: unknown): value is Coupon {
  if (typeof value !== 'object' || value === null) return false;
  const coupon = value as Record<string, unknown>;
  if (!nonEmptyString(coupon.code)) return false;

  switch (coupon.kind) {
    case 'percent':
      return (
        isPositiveInt(coupon.percent) &&
        (coupon.percent as number) >= 1 &&
        (coupon.percent as number) <= 100
      );
    case 'fixed':
      return isPositiveInt(coupon.amountCents);
    case 'threshold':
      return isPositiveInt(coupon.minCents) && isPositiveInt(coupon.amountCents);
    default:
      return false;
  }
}

export function parseCouponList(raw: unknown): Coupon[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: Coupon[] = [];
  for (const item of raw) {
    if (!isCoupon(item) || seen.has(item.code)) continue;
    seen.add(item.code);
    result.push(item);
  }
  return result;
}

export function calcSubtotal(lines: readonly CartLine[]): number {
  return lines
    .filter(isCartLine)
    .reduce((sum, line) => sum + line.unitPriceCents * line.qty, 0);
}

function couponBites(payable: number, coupon: Coupon): number {
  switch (coupon.kind) {
    case 'percent':
      return Math.round((payable * coupon.percent) / 100);
    case 'fixed':
      return coupon.amountCents;
    case 'threshold':
      return coupon.amountCents;
  }
}

export function applyCoupons(
  payable: number,
  coupons: readonly Coupon[],
): { payable: number; applied: string[]; discount: number } {
  const start = Math.max(0, payable);
  let current = start;
  const applied: string[] = [];

  for (const coupon of coupons) {
    if (coupon.kind === 'threshold' && current < coupon.minCents) continue;
    current = Math.max(0, current - couponBites(current, coupon));
    applied.push(coupon.code);
  }

  return { payable: current, applied, discount: start - current };
}

export function calculateOrder(
  lines: readonly CartLine[],
  coupons: readonly Coupon[] = [],
): OrderSummary {
  const subtotalCents = calcSubtotal(lines);
  const { payable, applied, discount } = applyCoupons(subtotalCents, coupons);
  // 包邮门槛看「优惠前的商品小计」：用了券也不该丢掉包邮资格（StarMall 运营口径）。
  const freeShipping = subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS;
  const shippingCents = freeShipping ? 0 : SHIPPING_FEE_CENTS;

  return {
    subtotalCents,
    discountCents: discount,
    shippingCents,
    totalCents: payable + shippingCents,
    appliedCoupons: applied,
    freeShipping,
  };
}
