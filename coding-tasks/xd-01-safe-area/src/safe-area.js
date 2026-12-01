// StarMall 跨端布局：刘海屏 / 安全区 / 多端容器适配（跨端第一篇练习）
//
// 输入统一的「视口 + 安全区 + 设计稿」，输出：
//   - breakpoint：mobile(<768) / tablet(<1200) / desktop
//   - safeArea：扣除刘海、Home Indicator 后可用的矩形
//   - content：在 safeArea 内、按端限制最大宽度后居中的内容区
//   - scale：按设计稿宽度等比缩放（夹在 0.85..1.25，保留两位小数）
//   - needsScroll：设计稿高度 × scale 是否超出安全区高度
//   - cssVars：可直接注入 <html> / 容器的 CSS 变量
//
// 注意：所有尺寸都是 CSS px；insets 来自 env(safe-area-inset-*) 或原生桥接。

export const MOBILE_MAX = 767;
export const TABLET_MAX = 1199;
export const CONTENT_MAX = { mobile: Infinity, tablet: 720, desktop: 1200 };

/**
 * TODO(1)：归一化安全区。
 * - 四个方向都转为数字，非有限值 / 负数按 0 处理
 * - left/right 各自不超过 viewport.width / 2；top/bottom 各自不超过 viewport.height / 2
 *   避免脏数据把可用区域算成负数
 * - 返回新的 { top, right, bottom, left }
 */
export function normalizeInsets(insets, viewport) {
  // TODO(1)
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

/**
 * TODO(2)：判断端类型。
 * - width <= MOBILE_MAX -> 'mobile'
 * - width <= TABLET_MAX -> 'tablet'
 * - 否则 -> 'desktop'
 */
export function resolveBreakpoint(width) {
  // TODO(2)
  return 'mobile';
}

/**
 * TODO(3)：计算缩放比例。
 * - scale = viewport.width / design.width
 * - 夹在 0.85..1.25 之间
 * - 四舍五入保留两位小数
 * - design.width 非正数时抛 RangeError
 */
export function resolveScale(viewportWidth, designWidth) {
  // TODO(3)
  return 1;
}

/**
 * TODO(4)：核心布局计算。
 * 入参：{ viewport: {width,height}, insets, design = {width:375,height:812} }
 * - viewport 宽高必须是正数，否则抛 RangeError
 * - safeArea = { x: insets.left, y: insets.top,
 *                width: width - left - right, height: height - top - bottom }
 * - breakpoint = resolveBreakpoint(width)
 * - contentWidth = min(safeArea.width, CONTENT_MAX[breakpoint])
 * - content = { x: safeArea.x + (safeArea.width - contentWidth) / 2,
 *               y: safeArea.y, width: contentWidth, height: safeArea.height }
 * - gutter = (safeArea.width - contentWidth) / 2（内容两侧留白）
 * - scale = resolveScale(viewport.width, design.width)
 * - needsScroll = design.height * scale > safeArea.height
 * - cssVars：'--safe-top' / '--safe-right' / '--safe-bottom' / '--safe-left' /
 *   '--content-width' / '--content-gutter'，值均为 `${number}px`
 * - 返回 { breakpoint, safeArea, content, gutter, scale, needsScroll, cssVars }
 */
export function computeSafeLayout({ viewport, insets = {}, design = { width: 375, height: 812 } }) {
  // TODO(4)
  return {
    breakpoint: 'mobile',
    safeArea: { x: 0, y: 0, width: 0, height: 0 },
    content: { x: 0, y: 0, width: 0, height: 0 },
    gutter: 0,
    scale: 1,
    needsScroll: false,
    cssVars: {},
  };
}

/**
 * TODO(5)：把布局对象转成可读的样式字符串，方便直接塞进 style 属性。
 * 例：`--safe-top: 44px; --safe-bottom: 34px; --content-width: 390px;`
 * - 遍历 cssVars，按插入顺序拼接 `${key}: ${value};`，以空格分隔
 * - 空对象返回 ''
 */
export function toStyleString(layout) {
  // TODO(5)
  return '';
}
