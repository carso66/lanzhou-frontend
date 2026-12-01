// 参考答案：StarMall 缓存三兄弟与分布式锁（Node 第四篇：Redis 缓存与分布式锁）
//
// 全部使用内存 Map 模拟 Redis：可用假时钟推进时间，不依赖真实 Redis 服务。

const isPositiveNumber = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const isTtl = (v) => v === Infinity || isPositiveNumber(v);

function assertKey(key) {
  if (typeof key !== 'string' || key.length === 0) {
    throw new TypeError(`cache key must be a non-empty string: ${key}`);
  }
}

function assertTtl(ttlMs, label = 'ttlMs') {
  if (!isTtl(ttlMs)) {
    throw new RangeError(`${label} must be positive or Infinity: ${ttlMs}`);
  }
}

export function createCache({ now = () => Date.now() } = {}) {
  if (typeof now !== 'function') throw new TypeError('now must be a function');

  const store = new Map();
  const stats = { hits: 0, misses: 0, expired: 0, sets: 0, deletes: 0 };

  function readEntry(key) {
    assertKey(key);
    const entry = store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now()) {
      store.delete(key);
      stats.expired += 1;
      return undefined;
    }
    return entry;
  }

  return {
    set(key, value, ttlMs) {
      assertKey(key);
      assertTtl(ttlMs);
      const expiresAt = ttlMs === Infinity ? Infinity : now() + ttlMs;
      store.set(key, { value, expiresAt });
      stats.sets += 1;
      return true;
    },

    get(key) {
      const entry = readEntry(key);
      if (!entry) {
        stats.misses += 1;
        return undefined;
      }
      stats.hits += 1;
      return entry.value;
    },

    has(key) {
      return readEntry(key) !== undefined;
    },

    // 剩余存活毫秒；不存在或已过期返回 undefined
    ttl(key) {
      const entry = readEntry(key);
      return entry ? entry.expiresAt - now() : undefined;
    },

    del(...keys) {
      let removed = 0;
      for (const key of keys) {
        assertKey(key);
        if (store.delete(key)) removed += 1;
      }
      stats.deletes += removed;
      return removed;
    },

    size() {
      return store.size;
    },

    stats() {
      return { ...stats };
    },

    resetStats() {
      stats.hits = 0;
      stats.misses = 0;
      stats.expired = 0;
      stats.sets = 0;
      stats.deletes = 0;
    },
  };
}

export function createReadThroughCache(cache, loader, options = {}) {
  if (!cache || typeof cache.get !== 'function' || typeof cache.set !== 'function') {
    throw new TypeError('cache must implement get/set');
  }
  if (typeof loader !== 'function') throw new TypeError('loader must be a function');

  const {
    ttlMs = 60_000,
    negativeTtlMs = 5_000,
    jitterMs = 0,
    random = Math.random,
  } = options;

  assertTtl(ttlMs);
  assertTtl(negativeTtlMs);
  if (typeof jitterMs !== 'number' || !Number.isFinite(jitterMs) || jitterMs < 0) {
    throw new RangeError(`jitterMs must be a non-negative number: ${jitterMs}`);
  }
  if (typeof random !== 'function') throw new TypeError('random must be a function');

  const inflight = new Map();

  return {
    get(key) {
      const cached = cache.get(key);
      if (cached !== undefined) return Promise.resolve(cached);

      // 单飞：同一个 key 的并发请求共享一次回源（防击穿）
      if (inflight.has(key)) return inflight.get(key);

      const task = (async () => {
        try {
          const value = await loader(key);
          const normalized = value ?? null;

          if (normalized === null) {
            // 空值缓存：短 TTL，防止同一个不存在的 key 反复打库（防穿透）
            cache.set(key, null, negativeTtlMs);
            return null;
          }

          // TTL 抖动：把同一批商品详情摊开过期，避免同时失效（防雪崩）
          const jitter = jitterMs > 0 ? Math.floor(random() * jitterMs) : 0;
          cache.set(key, normalized, ttlMs + jitter);
          return normalized;
        } finally {
          inflight.delete(key);
        }
      })();

      inflight.set(key, task);
      return task;
    },

    inflightSize() {
      return inflight.size;
    },
  };
}

export function createDistributedLock(cache, { now = () => Date.now() } = {}) {
  if (!cache || typeof cache.get !== 'function') throw new TypeError('cache is required');
  if (typeof now !== 'function') throw new TypeError('now must be a function');

  const assertToken = (token) => {
    if (typeof token !== 'string' || token.length === 0) {
      throw new TypeError('token must be a non-empty string');
    }
  };

  return {
    acquire(key, token, ttlMs) {
      assertToken(token);
      assertTtl(ttlMs);
      if (cache.get(key) !== undefined) return false;
      cache.set(key, { token, acquiredAt: now() }, ttlMs);
      return true;
    },

    // 续期：只有「还是自己持有」且「尚未过期」时才延长，绝不给别人的锁续命
    renew(key, token, ttlMs) {
      assertToken(token);
      assertTtl(ttlMs);
      const current = cache.get(key);
      if (current === undefined || current.token !== token) return false;
      cache.set(key, { token, acquiredAt: current.acquiredAt, renewedAt: now() }, ttlMs);
      return true;
    },

    release(key, token) {
      assertToken(token);
      const current = cache.get(key);
      if (current === undefined || current.token !== token) return false;
      cache.del(key);
      return true;
    },

    owner(key) {
      const current = cache.get(key);
      return current === undefined ? null : current.token;
    },
  };
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 延迟双删：先删 → 延迟 → 再删，清掉并发读在窗口期回填的旧值
export async function invalidateDoubleDelete(cache, key, writer, options = {}) {
  if (!cache || typeof cache.del !== 'function') throw new TypeError('cache is required');
  assertKey(key);
  if (typeof writer !== 'function') throw new TypeError('writer must be a function');

  const { delayMs = 500, sleep = defaultSleep } = options;
  if (typeof delayMs !== 'number' || !Number.isFinite(delayMs) || delayMs < 0) {
    throw new RangeError(`delayMs must be a non-negative number: ${delayMs}`);
  }
  if (typeof sleep !== 'function') throw new TypeError('sleep must be a function');

  await writer();
  cache.del(key);

  await sleep(delayMs);

  cache.del(key);
  return { key, delayMs, deletes: 2 };
}
