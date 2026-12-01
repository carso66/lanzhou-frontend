// StarMall RN 结算底栏：跨端状态归一化 + 组件契约（跨端第四篇练习）
//
// 背景：同一个购物车在 iOS App、Android App、H5 三个端字段名各不相同，
// 结算底栏组件只应该吃「归一化后的标准状态」：
//
//   CartState = {
//     lines: [{ sku, unitPriceCents, qty, selected }],
//     couponCode: string | null
//   }
//
// 金额一律为「分」整数。优惠券规则：
//   SAVE10 -> 9 折（Math.round(subtotal * 10%)）
//   MINUS5 -> 立减 500 分（不超过 subtotal）
//   未知券 -> 忽略（discount 为 0）

export const COUPONS = {
  SAVE10: { type: 'percent', value: 10 },
  MINUS5: { type: 'fixed', value: 500 },
};

/**
 * TODO(1)：把各端原始行归一化为标准行。
 * 字段别名：
 *   sku      <- sku | productId | id
 *   价格     <- priceCents | unit_price_cents | unitPriceCents | price
 *   数量     <- qty | quantity | count
 *   选中状态 <- selected | checked（未提供时默认 true）
 * - 过滤非法行：sku 非空；价格是正整数；数量是正整数
 * - 数量上限 99（超过按 99 算）
 * - 返回新数组，不修改入参
 */
export function normalizeLines(rawLines) {
  // TODO(1)
  return [];
}

/**
 * TODO(2)：按平台抽取原始结构并归一化。
 * - platform: 'ios' | 'android' | 'web'，其他值抛 TypeError
 * - ios:     raw.items, 券字段 couponCode
 * - android: raw.lines, 券字段 coupon_code
 * - web:     raw.cart,  券字段 voucherCode
 * - 结构缺失时按空数组处理
 * - 返回 { lines: normalizeLines(...), couponCode: string | null }
 */
export function normalizeCartPayload(platform, raw) {
  // TODO(2)
  return { lines: [], couponCode: null };
}

/**
 * TODO(3)：统计金额与件数（只统计 selected 的行）。
 * 返回 { subtotalCents, discountCents, totalCents, count }
 * - subtotal = Σ unitPriceCents × qty（selected）
 * - discount 依据 state.couponCode，规则见文件顶部；合计永不为负
 */
export function summarize(state) {
  // TODO(3)
  return { subtotalCents: 0, discountCents: 0, totalCents: 0, count: 0 };
}

const formatYuan = (cents) => `¥${(cents / 100).toFixed(2)}`;

/**
 * TODO(4)：构造结算底栏组件的 props（RN 组件契约）。
 * 返回：
 * {
 *   visible,          // lines.length > 0
 *   totalCents, discountCents, count,
 *   allSelected,      // 非空且每一行都 selected
 *   canCheckout,      // count > 0
 *   disabledReason,   // 'empty' | 'no_selection' | null
 *   label,            // canCheckout ? `结算(${count})` : '结算'
 *   subLabel,         // discount > 0 ? `已优惠 ¥x.xx` : ''
 *   accessibilityLabel // `结算，共 n 件，应付 ¥x.xx`（不可结算时为 `结算，暂无可结算商品`）
 * }
 * 金额展示统一两位小数。
 */
export function buildCheckoutBarModel(state) {
  // TODO(4)
  return {
    visible: false,
    totalCents: 0,
    discountCents: 0,
    count: 0,
    allSelected: false,
    canCheckout: false,
    disabledReason: 'empty',
    label: '结算',
    subLabel: '',
    accessibilityLabel: '结算，暂无可结算商品',
  };
}

/**
 * TODO(5)：选择态更新（不可变）。
 * - toggleLine(state, sku)：翻转指定行的 selected；sku 不存在返回原 state 引用
 * - setAllSelected(state, selected)：把每一行设为 !!selected；值未变化返回原 state 引用
 * - 都返回新的 { ...state, lines: 新数组 }
 */
export function toggleLine(state, sku) {
  // TODO(5)
  return state;
}

export function setAllSelected(state, selected) {
  // TODO(5)
  return state;
}
