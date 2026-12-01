// 参考答案：StarMall RN 结算底栏归一化与组件契约
export const COUPONS = {
  SAVE10: { type: 'percent', value: 10 },
  MINUS5: { type: 'fixed', value: 500 },
};

const MAX_QTY = 99;
const isPositiveInt = (v) => Number.isInteger(v) && v > 0;

export function normalizeLines(rawLines) {
  if (!Array.isArray(rawLines)) return [];

  return rawLines
    .filter((raw) => raw && typeof raw === 'object')
    .map((raw) => {
      const sku = raw.sku ?? raw.productId ?? raw.id;
      const price = raw.priceCents ?? raw.unit_price_cents ?? raw.unitPriceCents ?? raw.price;
      const qty = raw.qty ?? raw.quantity ?? raw.count;
      const selected = raw.selected ?? raw.checked;
      return { sku, unitPriceCents: price, qty, selected };
    })
    .filter(
      (line) =>
        typeof line.sku === 'string' &&
        line.sku.length > 0 &&
        isPositiveInt(line.unitPriceCents) &&
        isPositiveInt(line.qty),
    )
    .map((line) => ({
      sku: line.sku,
      unitPriceCents: line.unitPriceCents,
      qty: Math.min(MAX_QTY, line.qty),
      selected: line.selected === undefined ? true : Boolean(Number(line.selected)),
    }));
}

const PLATFORM_PATHS = {
  ios: { list: 'items', coupon: 'couponCode' },
  android: { list: 'lines', coupon: 'coupon_code' },
  web: { list: 'cart', coupon: 'voucherCode' },
};

export function normalizeCartPayload(platform, raw) {
  const mapping = PLATFORM_PATHS[platform];
  if (!mapping) throw new TypeError(`unsupported platform: ${platform}`);

  const source = raw ?? {};
  const coupon = source[mapping.coupon];
  return {
    lines: normalizeLines(source[mapping.list]),
    couponCode: typeof coupon === 'string' && coupon.length > 0 ? coupon : null,
  };
}

export function summarize(state) {
  const lines = state?.lines ?? [];
  const subtotalCents = lines
    .filter((line) => line.selected)
    .reduce((sum, line) => sum + line.unitPriceCents * line.qty, 0);

  const coupon = COUPONS[state?.couponCode];
  let discountCents = 0;
  if (coupon) {
    discountCents =
      coupon.type === 'percent'
        ? Math.round((subtotalCents * coupon.value) / 100)
        : Math.min(subtotalCents, coupon.value);
  }

  return {
    subtotalCents,
    discountCents,
    totalCents: Math.max(0, subtotalCents - discountCents),
    count: lines.filter((line) => line.selected).reduce((sum, line) => sum + line.qty, 0),
  };
}

const formatYuan = (cents) => `¥${(cents / 100).toFixed(2)}`;

export function buildCheckoutBarModel(state) {
  const lines = state?.lines ?? [];
  const { totalCents, discountCents, count } = summarize(state);
  const visible = lines.length > 0;
  const canCheckout = count > 0;
  const disabledReason = !visible ? 'empty' : canCheckout ? null : 'no_selection';

  return {
    visible,
    totalCents,
    discountCents,
    count,
    allSelected: visible && lines.every((line) => line.selected),
    canCheckout,
    disabledReason,
    label: canCheckout ? `结算(${count})` : '结算',
    subLabel: discountCents > 0 ? `已优惠 ${formatYuan(discountCents)}` : '',
    accessibilityLabel: canCheckout
      ? `结算，共 ${count} 件，应付 ${formatYuan(totalCents)}`
      : '结算，暂无可结算商品',
  };
}

export function toggleLine(state, sku) {
  const index = state.lines.findIndex((line) => line.sku === sku);
  if (index < 0) return state;
  const lines = state.lines.slice();
  lines[index] = { ...lines[index], selected: !lines[index].selected };
  return { ...state, lines };
}

export function setAllSelected(state, selected) {
  const next = Boolean(selected);
  if (state.lines.every((line) => line.selected === next)) return state;
  return { ...state, lines: state.lines.map((line) => ({ ...line, selected: next })) };
}
