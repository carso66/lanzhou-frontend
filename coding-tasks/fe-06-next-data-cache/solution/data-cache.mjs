// 参考答案：StarMall Next.js App Router 缓存语义模拟
const CACHE_MODES = new Set(['default', 'force-cache', 'no-store']);

export function createCacheState() {
  return { entries: {} };
}

function assertOptionsObject(options) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
}

function normalizeTags(tags) {
  if (tags === undefined) return [];
  if (!Array.isArray(tags)) throw new TypeError('tags must be an array');
  const result = [];
  for (const tag of tags) {
    if (typeof tag !== 'string' || tag.trim() === '') {
      throw new TypeError('tags must contain non-empty strings');
    }
    if (!result.includes(tag)) result.push(tag);
  }
  return result;
}

export function normalizeFetchOptions(options = {}) {
  assertOptionsObject(options);

  const cache = options.cache ?? 'default';
  if (!CACHE_MODES.has(cache)) {
    throw new TypeError(`unknown cache mode: ${String(cache)}`);
  }

  let revalidate = null;
  if (options.revalidate !== undefined) {
    if (options.revalidate === false) {
      revalidate = null;
    } else if (typeof options.revalidate === 'number') {
      if (
        !Number.isInteger(options.revalidate) ||
        !Number.isFinite(options.revalidate) ||
        options.revalidate < 0
      ) {
        throw new TypeError('revalidate must be false or a non-negative integer');
      }
      revalidate = options.revalidate;
    } else {
      throw new TypeError('revalidate must be false or a non-negative integer');
    }
  }

  const tags = normalizeTags(options.tags);

  let path = null;
  if (options.path !== undefined) {
    if (typeof options.path !== 'string' || options.path.trim() === '') {
      throw new TypeError('path must be a non-empty string');
    }
    path = options.path;
  }

  let mode;
  if (cache === 'no-store' || revalidate === 0) mode = 'no-store';
  else if (revalidate !== null) mode = 'revalidate';
  else mode = 'forever';

  return {
    mode,
    revalidate: mode === 'revalidate' ? revalidate : null,
    tags: mode === 'no-store' ? [] : tags,
    path,
  };
}

export function isFresh(entry, now) {
  if (!Number.isFinite(now) || now < 0) {
    throw new TypeError('now must be a non-negative finite number');
  }
  if (entry === null || typeof entry !== 'object') return false;
  if (entry.mode === 'forever') return true;
  if (entry.mode !== 'revalidate') return false;

  if (
    !Number.isFinite(entry.storedAt) ||
    !Number.isFinite(entry.revalidate) ||
    entry.revalidate <= 0
  ) {
    return false;
  }
  return now - entry.storedAt < entry.revalidate * 1000;
}

function assertState(state) {
  if (
    state === null ||
    typeof state !== 'object' ||
    state.entries === null ||
    typeof state.entries !== 'object' ||
    Array.isArray(state.entries)
  ) {
    throw new TypeError('state must look like { entries: object }');
  }
}

function assertRequest(request) {
  if (request === null || typeof request !== 'object') {
    throw new TypeError('request must be an object');
  }
  if (typeof request.key !== 'string' || request.key.length === 0) {
    throw new TypeError('request.key must be a non-empty string');
  }
  if (!Number.isFinite(request.now) || request.now < 0) {
    throw new TypeError('request.now must be a non-negative finite number');
  }
}

export function planCacheRead(state, request) {
  assertState(state);
  assertRequest(request);

  const options = normalizeFetchOptions(request.options);
  const key = request.key;

  if (options.mode === 'no-store') {
    return { action: 'bypass', key, reason: 'no-store' };
  }

  const entry = state.entries[key];
  if (!entry) {
    return { action: 'miss', key, reason: 'not-cached' };
  }
  if (isFresh(entry, request.now)) {
    return { action: 'hit', key, entry };
  }
  return { action: 'stale', key, reason: 'expired', entry };
}

export function commitCacheWrite(state, request, data) {
  assertState(state);
  assertRequest(request);

  const options = normalizeFetchOptions(request.options);
  const entries = { ...state.entries };

  if (options.mode === 'no-store') {
    delete entries[request.key];
  } else {
    entries[request.key] = {
      key: request.key,
      data,
      storedAt: request.now,
      mode: options.mode,
      revalidate: options.revalidate,
      tags: [...options.tags],
      path: options.path,
    };
  }

  return { ...state, entries };
}

export function revalidateCache(state, criteria = {}) {
  assertState(state);
  if (criteria === null || typeof criteria !== 'object' || Array.isArray(criteria)) {
    throw new TypeError('criteria must be an object');
  }

  const tags = normalizeTags(criteria.tags === undefined ? [] : criteria.tags);
  const paths = criteria.paths === undefined ? [] : criteria.paths;
  if (!Array.isArray(paths)) throw new TypeError('paths must be an array');
  for (const path of paths) {
    if (typeof path !== 'string' || path.trim() === '') {
      throw new TypeError('paths must contain non-empty strings');
    }
  }

  const tagSet = new Set(tags);
  const pathSet = new Set(paths);
  const entries = {};
  const invalidatedKeys = [];

  for (const [key, entry] of Object.entries(state.entries)) {
    const hitTag =
      Array.isArray(entry.tags) && entry.tags.some((tag) => tagSet.has(tag));
    const hitPath = typeof entry.path === 'string' && pathSet.has(entry.path);
    if (hitTag || hitPath) invalidatedKeys.push(key);
    else entries[key] = entry;
  }

  return { state: { ...state, entries }, invalidatedKeys };
}
