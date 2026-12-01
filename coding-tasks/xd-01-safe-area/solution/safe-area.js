// 参考答案：StarMall 安全区与多端容器适配
export const MOBILE_MAX = 767;
export const TABLET_MAX = 1199;
export const CONTENT_MAX = { mobile: Infinity, tablet: 720, desktop: 1200 };

const toNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const round2 = (n) => Math.round(n * 100) / 100;

export function normalizeInsets(insets, viewport) {
  const source = insets ?? {};
  return {
    top: Math.min(toNumber(source.top), viewport.height / 2),
    right: Math.min(toNumber(source.right), viewport.width / 2),
    bottom: Math.min(toNumber(source.bottom), viewport.height / 2),
    left: Math.min(toNumber(source.left), viewport.width / 2),
  };
}

export function resolveBreakpoint(width) {
  if (width <= MOBILE_MAX) return 'mobile';
  if (width <= TABLET_MAX) return 'tablet';
  return 'desktop';
}

export function resolveScale(viewportWidth, designWidth) {
  if (!(designWidth > 0)) throw new RangeError(`designWidth must be positive: ${designWidth}`);
  return round2(Math.min(1.25, Math.max(0.85, viewportWidth / designWidth)));
}

export function computeSafeLayout({ viewport, insets = {}, design = { width: 375, height: 812 } }) {
  if (!(viewport?.width > 0) || !(viewport?.height > 0)) {
    throw new RangeError(`viewport must be positive: ${viewport?.width}x${viewport?.height}`);
  }

  const safe = normalizeInsets(insets, viewport);
  const safeArea = {
    x: safe.left,
    y: safe.top,
    width: viewport.width - safe.left - safe.right,
    height: viewport.height - safe.top - safe.bottom,
  };

  const breakpoint = resolveBreakpoint(viewport.width);
  const contentWidth = Math.min(safeArea.width, CONTENT_MAX[breakpoint]);
  const gutter = (safeArea.width - contentWidth) / 2;
  const content = {
    x: safeArea.x + gutter,
    y: safeArea.y,
    width: contentWidth,
    height: safeArea.height,
  };

  const scale = resolveScale(viewport.width, design.width);
  const needsScroll = design.height * scale > safeArea.height;

  return {
    breakpoint,
    safeArea,
    content,
    gutter,
    scale,
    needsScroll,
    cssVars: {
      '--safe-top': `${safeArea.y}px`,
      '--safe-right': `${safe.right}px`,
      '--safe-bottom': `${safe.bottom}px`,
      '--safe-left': `${safeArea.x}px`,
      '--content-width': `${contentWidth}px`,
      '--content-gutter': `${gutter}px`,
    },
  };
}

export function toStyleString(layout) {
  return Object.entries(layout.cssVars ?? {})
    .map(([key, value]) => `${key}: ${value};`)
    .join(' ');
}
