// StarMall 订单金额计算（TypeScript strict 练习）
// 运行测试：npm test（Node 26 原生剥离类型，无需 tsc）
// 可选类型检查：npm run typecheck（本机有 tsc 时）
//
// 金额一律为「分」的整数。优惠券按传入顺序依次作用于「当前应付金额」。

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
  percent: number; // 1..100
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

/**
 * TODO(1)：实现两个类型守卫。入参是 unknown（来自 JSON.parse / 表单），
 * 必须逐字段校验，不能只判断 truthy。
 * - isCartLine: sku 非空字符串；unitPriceCents 为正整数；qty 为正整数；
 *   category 是 'food' | 'digital' | 'other' 之一
 * - isCoupon: kind 合法；code 非空；
 *     percent -> percent 是 1..100 的整数
 *     fixed   -> amountCents 为正整数
 *     threshold -> minCents / amountCents 均为正整数
 */
export function isCartLine(value: unknown): value is CartLine {
  // TODO(1)
  return false;
}

export function isCoupon(value: unknown): value is Coupon {
  // TODO(1)
  return false;
}

/**
 * TODO(2)：把 unknown 解析成 Coupon[]。
 * - 非数组返回 []
 * - 过滤掉 isCoupon 不通过的元素
 * - 按 code 去重（保留第一次出现的），避免同一张券叠加两次
 */
export function parseCouponList(raw: unknown): Coupon[] {
  // TODO(2)
  return [];
}

/**
 * TODO(3)：计算小计并为优惠券结算。
 * - calcSubtotal(lines)：过滤非法行后求和，空数组返回 0
 * - applyCoupons(payable, coupons)：按顺序逐张应用，返回 { payable, applied, discount }
 *     percent   -> 扣 Math.round(payable * percent / 100)
 *     fixed     -> 扣 min(payable, amountCents)
 *     threshold -> 当前 payable >= minCents 才可用，否则跳过且不记入 applied
 *   每张券扣减后 payable 不得小于 0；已扣到 0 后剩余券仍可记入 applied 但不再减钱
 */
export function calcSubtotal(lines: readonly CartLine[]): number {
  // TODO(3)
  return 0;
}

export function applyCoupons(
  payable: number,
  coupons: readonly Coupon[],
): { payable: number; applied: string[]; discount: number } {
  // TODO(3)
  return { payable, applied: [], discount: 0 };
}

/**
 * TODO(4)：汇总订单。
 * - subtotal = calcSubtotal(lines)
 * - 用 applyCoupons 得到折后应付
 * - 包邮看「优惠前的商品小计」：小计为 0 或 >= FREE_SHIPPING_THRESHOLD_CENTS 时免运费；
 *   否则收 SHIPPING_FEE_CENTS（用券不影响包邮资格，这是 StarMall 的运营口径）
 * - totalCents = 折后应付 + 运费
 * - freeShipping 与 shippingCents 保持一致
 */
export function calculateOrder(
  lines: readonly CartLine[],
  coupons: readonly Coupon[] = [],
): OrderSummary {
  // TODO(4)
  return {
    subtotalCents: 0,
    discountCents: 0,
    shippingCents: 0,
    totalCents: 0,
    appliedCoupons: [],
    freeShipping: false,
  };
}
