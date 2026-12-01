// 参考答案：StarMall Core Web Vitals + 预算判定 + 缓存头策略
export const METRIC_NAMES = ['lcp', 'cls', 'inp'];

export const THRESHOLDS = Object.freeze({
  lcp: Object.freeze({ good: 2500, poor: 4000, unit: 'ms' }),
  cls: Object.freeze({ good: 0.1, poor: 0.25, unit: '' }),
  inp: Object.freeze({ good: 200, poor: 500, unit: 'ms' }),
});

const round4 = (n) => Math.round(n * 10000) / 10000;

export function computeLCP(entries) {
  if (!Array.isArray(entries)) throw new TypeError('entries must be an array');

  let best = null;
  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object') continue;
    const { startTime, size } = entry;
    if (!Number.isFinite(startTime) || startTime < 0) continue;
    if (!Number.isFinite(size) || size <= 0) continue;

    if (
      !best ||
      size > best.size ||
      (size === best.size && startTime > best.startTime)
    ) {
      best = { size, startTime };
    }
  }

  return best ? best.startTime : 0;
}

export function computeCLS(shifts) {
  if (!Array.isArray(shifts)) throw new TypeError('shifts must be an array');

  const valid = shifts
    .filter(
      (shift) =>
        shift !== null &&
        typeof shift === 'object' &&
        Number.isFinite(shift.value) &&
        shift.value >= 0 &&
        Number.isFinite(shift.startTime) &&
        shift.startTime >= 0 &&
        shift.hadRecentInput !== true,
    )
    .map((shift) => ({ value: shift.value, startTime: shift.startTime }))
    .sort((a, b) => a.startTime - b.startTime);

  if (valid.length === 0) return 0;

  let maxSession = 0;
  let sessionValue = 0;
  let sessionStart = 0;
  let lastTime = null;

  for (const shift of valid) {
    if (lastTime === null) {
      sessionStart = shift.startTime;
      sessionValue = 0;
    } else if (shift.startTime - lastTime > 1000 || shift.startTime - sessionStart > 5000) {
      maxSession = Math.max(maxSession, sessionValue);
      sessionStart = shift.startTime;
      sessionValue = 0;
    }

    sessionValue += shift.value;
    lastTime = shift.startTime;
  }

  return round4(Math.max(maxSession, sessionValue));
}

export function computeINP(interactions) {
  if (!Array.isArray(interactions)) throw new TypeError('interactions must be an array');

  const durations = interactions
    .filter(
      (item) =>
        item !== null &&
        typeof item === 'object' &&
        Number.isFinite(item.duration) &&
        item.duration >= 0,
    )
    .map((item) => item.duration)
    .sort((a, b) => a - b);

  if (durations.length === 0) return 0;

  const index = Math.min(durations.length - 1, Math.ceil(durations.length * 0.98) - 1);
  return durations[index];
}

function assertPlainObject(value, name) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${name} must be a plain object`);
  }
}

export function rateMetric(name, value) {
  if (!METRIC_NAMES.includes(name)) throw new TypeError(`unknown metric: ${String(name)}`);
  if (!Number.isFinite(value) || value < 0) {
    throw new TypeError(`value must be a non-negative finite number: ${String(value)}`);
  }

  const threshold = THRESHOLDS[name];
  if (value <= threshold.good) return 'good';
  if (value <= threshold.poor) return 'needs-improvement';
  return 'poor';
}

export function evaluateBudget(metrics, budgets) {
  assertPlainObject(metrics, 'metrics');
  assertPlainObject(budgets, 'budgets');

  for (const name of Object.keys(budgets)) {
    if (!METRIC_NAMES.includes(name)) throw new TypeError(`unknown budget metric: ${name}`);
  }

  const results = {};
  const failed = [];

  for (const name of METRIC_NAMES) {
    if (!Object.prototype.hasOwnProperty.call(budgets, name)) continue;

    const budget = budgets[name];
    if (!Number.isFinite(budget) || budget < 0) {
      throw new TypeError(`budget for ${name} must be a non-negative finite number`);
    }

    const value = metrics[name];
    if (!Number.isFinite(value) || value < 0) {
      throw new TypeError(`metric ${name} must be a non-negative finite number`);
    }

    const withinBudget = value <= budget;
    results[name] = {
      value,
      budget,
      rating: rateMetric(name, value),
      withinBudget,
    };
    if (!withinBudget) failed.push(name);
  }

  return { passed: failed.length === 0, failed, results };
}

const CACHE_PRESETS = {
  'hashed-asset': {
    visibility: 'public',
    maxAge: 31_536_000,
    immutable: true,
    mustRevalidate: false,
    swr: null,
    noStore: false,
  },
  html: {
    visibility: 'public',
    maxAge: 0,
    immutable: false,
    mustRevalidate: true,
    swr: null,
    noStore: false,
  },
  image: {
    visibility: 'public',
    maxAge: 86_400,
    immutable: false,
    mustRevalidate: false,
    swr: 604_800,
    noStore: false,
  },
  api: {
    visibility: 'private',
    maxAge: null,
    immutable: false,
    mustRevalidate: false,
    swr: null,
    noStore: true,
  },
};

function assertSeconds(value, name) {
  if (!Number.isInteger(value) || !Number.isFinite(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative integer`);
  }
}

export function buildCacheControl(options) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }

  const preset = Object.prototype.hasOwnProperty.call(CACHE_PRESETS, options.type)
    ? CACHE_PRESETS[options.type]
    : null;
  if (!preset) throw new TypeError(`unknown resource type: ${String(options.type)}`);

  if (preset.noStore) {
    const cachingOverride =
      options.maxAge !== undefined ||
      options.sMaxAge !== undefined ||
      options.staleWhileRevalidate !== undefined ||
      options.immutable === true;
    if (cachingOverride) {
      throw new TypeError('api responses are private, no-store; caching overrides are invalid');
    }
    return 'private, no-store';
  }

  const maxAge = options.maxAge !== undefined ? options.maxAge : preset.maxAge;
  const sMaxAge = options.sMaxAge !== undefined ? options.sMaxAge : null;
  const swr =
    options.staleWhileRevalidate !== undefined
      ? options.staleWhileRevalidate
      : preset.swr;
  const immutable = options.immutable !== undefined ? options.immutable : preset.immutable;

  assertSeconds(maxAge, 'maxAge');
  if (sMaxAge !== null) assertSeconds(sMaxAge, 'sMaxAge');
  if (swr !== null) assertSeconds(swr, 'staleWhileRevalidate');
  if (typeof immutable !== 'boolean') throw new TypeError('immutable must be a boolean');

  const parts = [preset.visibility, `max-age=${maxAge}`];
  if (sMaxAge !== null) parts.push(`s-maxage=${sMaxAge}`);
  if (swr !== null) parts.push(`stale-while-revalidate=${swr}`);
  if (immutable) parts.push('immutable');
  // must-revalidate 与 stale-while-revalidate 语义冲突：允许后台再生时不再输出。
  if (preset.mustRevalidate && swr === null) parts.push('must-revalidate');

  return parts.join(', ');
}
