import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeInsets,
  resolveBreakpoint,
  resolveScale,
  computeSafeLayout,
  toStyleString,
  MOBILE_MAX,
  TABLET_MAX,
} from '../src/safe-area.js';

test('normalizeInsets：负数/非数字归零，超大值封顶到一半', () => {
  const viewport = { width: 390, height: 844 };
  assert.deepEqual(
    normalizeInsets({ top: -10, right: 500, bottom: Number.NaN, left: undefined }, viewport),
    { top: 0, right: 195, bottom: 0, left: 0 },
  );
  assert.deepEqual(
    normalizeInsets({ top: 1000, right: 0, bottom: 1000, left: 0 }, viewport),
    { top: 422, right: 0, bottom: 422, left: 0 },
  );
  assert.deepEqual(
    normalizeInsets({ top: '44', right: 0, bottom: 34, left: 0 }, viewport),
    { top: 44, right: 0, bottom: 34, left: 0 },
  );
  assert.deepEqual(normalizeInsets(undefined, viewport), { top: 0, right: 0, bottom: 0, left: 0 });
});

test('resolveBreakpoint：边界值', () => {
  assert.equal(resolveBreakpoint(375), 'mobile');
  assert.equal(resolveBreakpoint(MOBILE_MAX), 'mobile');
  assert.equal(resolveBreakpoint(MOBILE_MAX + 1), 'tablet');
  assert.equal(resolveBreakpoint(TABLET_MAX), 'tablet');
  assert.equal(resolveBreakpoint(TABLET_MAX + 1), 'desktop');
});

test('resolveScale：按设计稿缩放并夹取', () => {
  assert.equal(resolveScale(390, 375), 1.04);
  assert.equal(resolveScale(320, 375), 0.85);
  assert.equal(resolveScale(1440, 375), 1.25);
  assert.equal(resolveScale(768, 750), 1.02);
  assert.throws(() => resolveScale(390, 0), RangeError);
});

test('computeSafeLayout：iPhone 刘海屏 + Home Indicator', () => {
  const layout = computeSafeLayout({
    viewport: { width: 390, height: 844 },
    insets: { top: 44, right: 0, bottom: 34, left: 0 },
    design: { width: 375, height: 812 },
  });
  assert.equal(layout.breakpoint, 'mobile');
  assert.deepEqual(layout.safeArea, { x: 0, y: 44, width: 390, height: 766 });
  assert.deepEqual(layout.content, { x: 0, y: 44, width: 390, height: 766 });
  assert.equal(layout.gutter, 0);
  assert.equal(layout.scale, 1.04);
  assert.equal(layout.needsScroll, true, '812 × 1.04 超出 766，应滚动');
  assert.deepEqual(layout.cssVars, {
    '--safe-top': '44px',
    '--safe-right': '0px',
    '--safe-bottom': '34px',
    '--safe-left': '0px',
    '--content-width': '390px',
    '--content-gutter': '0px',
  });
});

test('computeSafeLayout：平板居中 720 内容区', () => {
  const layout = computeSafeLayout({
    viewport: { width: 820, height: 1180 },
    insets: { top: 24, right: 0, bottom: 20, left: 0 },
  });
  assert.equal(layout.breakpoint, 'tablet');
  assert.deepEqual(layout.safeArea, { x: 0, y: 24, width: 820, height: 1136 });
  assert.deepEqual(layout.content, { x: 50, y: 24, width: 720, height: 1136 });
  assert.equal(layout.gutter, 50);
  assert.equal(layout.needsScroll, false);
});

test('computeSafeLayout：桌面最大内容宽 1200', () => {
  const layout = computeSafeLayout({ viewport: { width: 1440, height: 900 }, insets: {} });
  assert.equal(layout.breakpoint, 'desktop');
  assert.deepEqual(layout.content, { x: 120, y: 0, width: 1200, height: 900 });
  assert.equal(layout.gutter, 120);
  assert.equal(layout.cssVars['--content-width'], '1200px');
});

test('computeSafeLayout：横屏左右刘海，窄高度触发滚动', () => {
  const layout = computeSafeLayout({
    viewport: { width: 844, height: 390 },
    insets: { top: 0, right: 44, bottom: 21, left: 44 },
  });
  assert.equal(layout.breakpoint, 'tablet');
  assert.deepEqual(layout.safeArea, { x: 44, y: 0, width: 756, height: 369 });
  assert.deepEqual(layout.content, { x: 62, y: 0, width: 720, height: 369 });
  assert.equal(layout.gutter, 18);
  assert.equal(layout.needsScroll, true);
});

test('computeSafeLayout：非法视口抛 RangeError', () => {
  assert.throws(() => computeSafeLayout({ viewport: { width: 0, height: 844 } }), RangeError);
  assert.throws(() => computeSafeLayout({ viewport: { width: 390, height: -1 } }), RangeError);
});

test('toStyleString：按顺序拼接 CSS 变量', () => {
  const layout = computeSafeLayout({
    viewport: { width: 390, height: 844 },
    insets: { top: 44, right: 0, bottom: 34, left: 0 },
  });
  assert.equal(
    toStyleString(layout),
    '--safe-top: 44px; --safe-right: 0px; --safe-bottom: 34px; --safe-left: 0px; --content-width: 390px; --content-gutter: 0px;',
  );
  assert.equal(toStyleString({ cssVars: {} }), '');
});
