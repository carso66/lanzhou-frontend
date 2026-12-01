import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLCP,
  computeCLS,
  computeINP,
  rateMetric,
  evaluateBudget,
  buildCacheControl,
  THRESHOLDS,
} from '../src/web-vitals.mjs';

const shift = (value, startTime, hadRecentInput = false) => ({
  value,
  startTime,
  hadRecentInput,
});

test('computeLCP：取 size 最大的候选，size 相同取更晚的 startTime', () => {
  const entries = [
    { startTime: 1200, size: 100, element: 'hero' },
    { startTime: 900, size: 50 },
    { startTime: 1500, size: 100 },
    { startTime: 2000, size: 0 },
    { startTime: 2100, size: 80 },
    { startTime: -1, size: 999 },
    null,
  ];

  assert.equal(computeLCP(entries), 1500);
  assert.equal(computeLCP([{ startTime: 800, size: 0 }]), 0);
  assert.equal(computeLCP([]), 0);
  assert.throws(() => computeLCP(null), TypeError);
});

test('computeCLS：忽略用户输入后的位移与非法条目，保留 4 位小数', () => {
  const cls = computeCLS([
    shift(0.1, 0),
    shift(0.05, 200),
    shift(0.2, 400, true),
    { value: '0.3', startTime: 600 },
    shift(-0.1, 700),
    null,
  ]);

  assert.equal(cls, 0.15);
  assert.equal(computeCLS([]), 0);
  assert.throws(() => computeCLS('nope'), TypeError);
});

test('computeCLS：间隔 > 1000ms 开新会话，取最大会话而不是全部相加', () => {
  const cls = computeCLS([
    shift(0.1, 0),
    shift(0.2, 500),
    shift(0.3, 6000),
  ]);

  assert.equal(cls, 0.3, '[0,500] 累计 0.3，[6000] 累计 0.3');

  const boundary = computeCLS([shift(0.1, 0), shift(0.1, 1000)]);
  assert.equal(boundary, 0.2, '间隔恰好 1000ms 仍在同一会话');
});

test('computeCLS：距窗口起点 > 5000ms 也开新会话', () => {
  const within = computeCLS([
    shift(0.01, 0),
    shift(0.01, 1000),
    shift(0.01, 2000),
    shift(0.01, 3000),
    shift(0.01, 4000),
    shift(0.01, 5000),
  ]);
  assert.equal(within, 0.06, '跨度恰好 5000ms 仍算一个窗口');

  const overflow = computeCLS([
    shift(0.01, 0),
    shift(0.01, 1000),
    shift(0.01, 2000),
    shift(0.01, 3000),
    shift(0.01, 4000),
    shift(0.01, 5000),
    shift(0.5, 5001),
  ]);
  assert.equal(overflow, 0.5, '5001ms 处另起窗口，取 0.5');
});

test('computeCLS：按 startTime 处理但不修改入参顺序', () => {
  const shifts = [shift(0.1, 200), shift(0.2, 0)];
  assert.equal(computeCLS(shifts), 0.3);
  assert.equal(shifts[0].startTime, 200);
  assert.equal(shifts[1].startTime, 0);
});

test('computeINP：空数组为 0，100 条取 p98', () => {
  const interactions = Array.from({ length: 100 }, (_, index) => ({
    duration: index + 1,
    startTime: index * 10,
  }));

  assert.equal(computeINP(interactions), 98);
  assert.equal(computeINP([]), 0);
  assert.equal(computeINP([{ duration: 80 }, { duration: 600 }, { duration: 120 }]), 600);
  assert.equal(computeINP([{ duration: 80 }, { duration: -1 }, null, { duration: '90' }]), 80);
  assert.throws(() => computeINP({}), TypeError);
});

test('rateMetric：三项指标的 good / needs-improvement / poor 边界', () => {
  assert.equal(THRESHOLDS.lcp.good, 2500);
  assert.equal(THRESHOLDS.cls.poor, 0.25);
  assert.equal(THRESHOLDS.inp.good, 200);

  assert.equal(rateMetric('lcp', 2500), 'good');
  assert.equal(rateMetric('lcp', 2500.1), 'needs-improvement');
  assert.equal(rateMetric('lcp', 4000), 'needs-improvement');
  assert.equal(rateMetric('lcp', 4000.1), 'poor');

  assert.equal(rateMetric('cls', 0.1), 'good');
  assert.equal(rateMetric('cls', 0.1001), 'needs-improvement');
  assert.equal(rateMetric('cls', 0.25), 'needs-improvement');
  assert.equal(rateMetric('cls', 0.2501), 'poor');

  assert.equal(rateMetric('inp', 200), 'good');
  assert.equal(rateMetric('inp', 201), 'needs-improvement');
  assert.equal(rateMetric('inp', 500), 'needs-improvement');
  assert.equal(rateMetric('inp', 501), 'poor');
});

test('rateMetric：非法指标名和值抛 TypeError', () => {
  assert.throws(() => rateMetric('fcp', 100), TypeError);
  assert.throws(() => rateMetric('lcp', -1), TypeError);
  assert.throws(() => rateMetric('lcp', Number.NaN), TypeError);
  assert.throws(() => rateMetric('cls', '0.1'), TypeError);
});

test('evaluateBudget：全部达标，结果包含预算与评级', () => {
  const result = evaluateBudget(
    { lcp: 2200, cls: 0.08, inp: 180 },
    { lcp: 2500, cls: 0.1, inp: 200 },
  );

  assert.equal(result.passed, true);
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.results.lcp, {
    value: 2200,
    budget: 2500,
    rating: 'good',
    withinBudget: true,
  });
  assert.equal(result.results.cls.rating, 'good');
  assert.equal(result.results.inp.withinBudget, true);
});

test('evaluateBudget：失败项按 lcp / cls / inp 顺序收集，支持部分预算', () => {
  const result = evaluateBudget(
    { lcp: 4200, cls: 0.1, inp: 600 },
    { lcp: 2500, cls: 0.1, inp: 200 },
  );

  assert.equal(result.passed, false);
  assert.deepEqual(result.failed, ['lcp', 'inp']);
  assert.equal(result.results.lcp.rating, 'poor');
  assert.equal(result.results.cls.withinBudget, true);
  assert.equal(result.results.inp.rating, 'poor');

  const partial = evaluateBudget({ lcp: 2000, cls: 1 }, { lcp: 2500 });
  assert.equal(partial.passed, true);
  assert.deepEqual(Object.keys(partial.results), ['lcp']);
});

test('evaluateBudget：未知指标键 / 缺失指标值 / 非法值抛 TypeError', () => {
  assert.throws(() => evaluateBudget({ lcp: 1 }, { fcp: 1000 }), TypeError);
  assert.throws(() => evaluateBudget({ lcp: 1 }, { inp: 200 }), TypeError);
  assert.throws(() => evaluateBudget({ lcp: 1 }, { lcp: -1 }), TypeError);
  assert.throws(() => evaluateBudget(null, { lcp: 1 }), TypeError);
  assert.throws(() => evaluateBudget({ lcp: Number.NaN }, { lcp: 1 }), TypeError);
});

test('buildCacheControl：四种资源类型的预设', () => {
  assert.equal(
    buildCacheControl({ type: 'hashed-asset' }),
    'public, max-age=31536000, immutable',
  );
  assert.equal(
    buildCacheControl({ type: 'html' }),
    'public, max-age=0, must-revalidate',
  );
  assert.equal(
    buildCacheControl({ type: 'image' }),
    'public, max-age=86400, stale-while-revalidate=604800',
  );
  assert.equal(buildCacheControl({ type: 'api' }), 'private, no-store');
});

test('buildCacheControl：覆盖项与固定指令顺序', () => {
  assert.equal(
    buildCacheControl({ type: 'hashed-asset', maxAge: 3600 }),
    'public, max-age=3600, immutable',
  );
  assert.equal(
    buildCacheControl({ type: 'html', sMaxAge: 31_536_000, staleWhileRevalidate: 60 }),
    'public, max-age=0, s-maxage=31536000, stale-while-revalidate=60',
  );
  assert.equal(
    buildCacheControl({
      type: 'image',
      maxAge: 3600,
      staleWhileRevalidate: 0,
      immutable: true,
    }),
    'public, max-age=3600, stale-while-revalidate=0, immutable',
  );
});

test('buildCacheControl：api 不允许缓存覆盖，非法参数抛 TypeError', () => {
  assert.throws(() => buildCacheControl({ type: 'api', maxAge: 60 }), TypeError);
  assert.throws(() => buildCacheControl({ type: 'api', immutable: true }), TypeError);
  assert.throws(() => buildCacheControl({ type: 'font' }), TypeError);
  assert.throws(() => buildCacheControl({ type: 'image', maxAge: -1 }), TypeError);
  assert.throws(() => buildCacheControl({ type: 'image', maxAge: 1.5 }), TypeError);
  assert.throws(() => buildCacheControl({ type: 'image', sMaxAge: '60' }), TypeError);
  assert.throws(() => buildCacheControl({ type: 'image', immutable: 'yes' }), TypeError);
  assert.throws(() => buildCacheControl(null), TypeError);
});
