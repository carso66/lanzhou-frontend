// 参考答案：StarMall 购物车状态机
export const MAX_QTY = 99;

export const COUPONS = {
  SAVE10: { type: 'percent', value: 10 },
  FREESHIP: { type: 'fixed', value: 500 },
};

export const initialState = {
  items: [],
  coupon: null,
};

const clampQty = (qty) => Math.min(MAX_QTY, Math.max(1, Math.trunc(qty)));

function addItem(state, action) {
  const item = action?.item;
  if (!item || !item.id || !Number.isInteger(item.priceCents) || item.priceCents <= 0) {
    return state;
  }

  const index = state.items.findIndex((it) => it.id === item.id);
  if (index >= 0) {
    const current = state.items[index];
    const qty = Math.min(MAX_QTY, current.qty + (item.qty ?? 1));
    if (qty === current.qty) return state;
    const items = state.items.slice();
    items[index] = { ...current, qty };
    return { ...state, items };
  }

  const qty = clampQty(item.qty ?? 1);
  return {
    ...state,
    items: [...state.items, { id: item.id, name: item.name, priceCents: item.priceCents, qty }],
  };
}

function removeItem(state, action) {
  const index = state.items.findIndex((it) => it.id === action?.id);
  if (index < 0) return state;
  return { ...state, items: state.items.filter((_, i) => i !== index) };
}

function updateQty(state, action) {
  const index = state.items.findIndex((it) => it.id === action?.id);
  if (index < 0) return state;

  const qty = Math.trunc(action.qty);
  if (!Number.isFinite(qty) || qty === state.items[index].qty) return state;

  if (qty <= 0) {
    return { ...state, items: state.items.filter((_, i) => i !== index) };
  }

  const items = state.items.slice();
  items[index] = { ...items[index], qty: Math.min(MAX_QTY, qty) };
  return { ...state, items };
}

function applyCoupon(state, action) {
  if (action.type === 'CLEAR_COUPON') {
    return state.coupon === null ? state : { ...state, coupon: null };
  }
  const code = action.code;
  if (!COUPONS[code] || state.coupon === code) return state;
  return { ...state, coupon: code };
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

export function selectSubtotal(state) {
  return state.items.reduce((sum, it) => sum + it.priceCents * it.qty, 0);
}

export function selectDiscount(state) {
  const coupon = COUPONS[state.coupon];
  if (!coupon) return 0;
  const subtotal = selectSubtotal(state);
  return coupon.type === 'percent'
    ? Math.round((subtotal * coupon.value) / 100)
    : Math.min(subtotal, coupon.value);
}

export function selectTotal(state) {
  return Math.max(0, selectSubtotal(state) - selectDiscount(state));
}

export function selectItemCount(state) {
  return state.items.reduce((sum, it) => sum + it.qty, 0);
}
