// StarMall 购物车状态机（React useReducer 同构练习，无需安装 React）
// 约定：金额一律用「分」的整数表示，避免浮点误差。
//
// 你的任务：补全下面 5 个 TODO。所有函数必须是纯函数：
// - 不修改传入的 state / action
// - 有变化时返回新的对象，没变化时返回原 state 引用

export const MAX_QTY = 99;

export const COUPONS = {
  SAVE10: { type: 'percent', value: 10 }, // 9 折
  FREESHIP: { type: 'fixed', value: 500 }, // 立减 5 元运费
};

export const initialState = {
  items: [], // [{ id, name, priceCents, qty }]
  coupon: null, // 'SAVE10' | 'FREESHIP' | null
};

/**
 * TODO(1)：实现 ADD_ITEM。
 * - payload: { item: { id, name, priceCents } }，默认数量为 1
 * - 已存在同 id：数量相加（沿用已有条目的 name/priceCents），上限 MAX_QTY
 * - 不存在：追加到末尾，qty 取 1（或 payload.item.qty，若提供则夹在 1..MAX_QTY）
 * - 返回新的 { ...state, items: 新数组 }，不要修改原 state
 * - 非法 item（无 id / priceCents 非正整数）时原样返回 state
 */
function addItem(state, action) {
  // TODO(1)
  return state;
}

/**
 * TODO(2)：实现 REMOVE_ITEM。
 * - payload: { id }
 * - 删除对应条目；id 不存在时返回原 state（同一引用）
 */
function removeItem(state, action) {
  // TODO(2)
  return state;
}

/**
 * TODO(3)：实现 UPDATE_QTY。
 * - payload: { id, qty }
 * - qty <= 0：删除该条目
 * - qty > MAX_QTY：夹到 MAX_QTY
 * - qty 与原值相同或 id 不存在：返回原 state（同一引用）
 * - 其余情况返回新 state，且只替换被修改的那一条
 */
function updateQty(state, action) {
  // TODO(3)
  return state;
}

/**
 * TODO(4)：实现 APPLY_COUPON / CLEAR_COUPON。
 * - APPLY_COUPON: payload { code }，只有 COUPONS 里存在的 code 才生效；
 *   重复应用同一 code 返回原 state；未知 code 返回原 state
 * - CLEAR_COUPON: 把 coupon 置为 null；本来就是 null 时返回原 state
 */
function applyCoupon(state, action) {
  // TODO(4)
  return state;
}

export function cartReducer(state = initialState, action) {
  switch (action?.type) {
    case 'ADD_ITEM':
      return addItem(state, action);
    case 'REMOVE_ITEM':
      return removeItem(state, action);
    case 'UPDATE_QTY':
      return updateQty(state, action);
    case 'APPLY_COUPON':
    case 'CLEAR_COUPON':
      return applyCoupon(state, action);
    default:
      return state;
  }
}

/**
 * TODO(5)：实现 3 个 selector。
 * - selectSubtotal(state): 所有条目 priceCents * qty 之和
 * - selectDiscount(state): 依据 state.coupon 与 COUPONS 计算优惠金额（分）
 *     percent: Math.round(subtotal * value / 100)
 *     fixed:   Math.min(subtotal, value)
 *     无券 / 未知券：0
 * - selectTotal(state): subtotal - discount，永远不为负
 * - selectItemCount(state): 所有条目 qty 之和（不是条目数）
 */
export function selectSubtotal(state) {
  // TODO(5)
  return 0;
}

export function selectDiscount(state) {
  // TODO(5)
  return 0;
}

export function selectTotal(state) {
  // TODO(5)
  return 0;
}

export function selectItemCount(state) {
  // TODO(5)
  return 0;
}
