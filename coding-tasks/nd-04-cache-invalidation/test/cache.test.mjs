import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCache,
  createReadThroughCache,
  createDistributedLock,
  invalidateDoubleDelete,
} from '../src/cache.mjs';

function fakeClock(start = 1_000_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms) => {
      t += ms;
    },
  };
}

test('内存缓存：TTL 到期后读不到，命中/未命中/过期计数正确', () => {
  const clock = fakeClock();
  const cache = createCache({ now: clock.now });

  cache.set('product:1', { name: 'StarMall 牛奶' }, 1_000);
  assert.deepEqual(cache.get('product:1'), { name: 'StarMall 牛奶' });

  clock.advance(250);
  assert.equal(cache.ttl('product:1'), 750);

  clock.advance(750);
  assert.equal(cache.get('product:1'), undefined);

  assert.deepEqual(cache.stats(), {
    hits: 1,
    misses: 1,
    expired: 1,
    sets: 1,
    deletes: 0,
  });
});

test('内存缓存：del 返回删除数量，非法 key / TTL 抛错', () => {
  const cache = createCache({ now: () => 0 });
  cache.set('a', 1, 100);
  cache.set('b', 2, 100);

  assert.equal(cache.del('a', 'missing'), 1);
  assert.equal(cache.get('a'), undefined);
  assert.equal(cache.size(), 1);

  assert.throws(() => cache.set('', 1, 100), TypeError);
  assert.throws(() => cache.set('c', 1, 0), RangeError);
  assert.throws(() => cache.set('c', 1, -5), RangeError);
});

test('读缓存：命中直接返回，回源只发生一次', async () => {
  const cache = createCache();
  let loads = 0;
  const repo = createReadThroughCache(cache, async (key) => {
    loads += 1;
    return { key, stock: 10 };
  });

  assert.deepEqual(await repo.get('sku:LATTE'), { key: 'sku:LATTE', stock: 10 });
  assert.deepEqual(await repo.get('sku:LATTE'), { key: 'sku:LATTE', stock: 10 });

  assert.equal(loads, 1);
  assert.equal(cache.stats().hits, 1);
  assert.equal(cache.stats().misses, 1);
});

test('击穿保护：同一 key 的并发请求只回源一次（单飞）', async () => {
  const cache = createCache();
  let loads = 0;
  let releaseLoader;
  const repo = createReadThroughCache(cache, (key) => {
    loads += 1;
    return new Promise((resolve) => {
      releaseLoader = () => resolve({ key });
    });
  });

  const first = repo.get('sku:MOCHA');
  const second = repo.get('sku:MOCHA');
  assert.equal(loads, 1);
  assert.equal(repo.inflightSize(), 1);

  releaseLoader();
  const results = await Promise.all([first, second]);

  assert.deepEqual(results, [{ key: 'sku:MOCHA' }, { key: 'sku:MOCHA' }]);
  assert.equal(loads, 1);
  assert.equal(repo.inflightSize(), 0);
});

test('穿透保护：空结果写负缓存，短 TTL 到期后才会重新回源', async () => {
  const clock = fakeClock();
  const cache = createCache({ now: clock.now });
  let loads = 0;
  const repo = createReadThroughCache(
    cache,
    async (key) => {
      loads += 1;
      return loads === 1 ? null : { key };
    },
    { ttlMs: 60_000, negativeTtlMs: 3_000 },
  );

  assert.equal(await repo.get('sku:GHOST'), null);
  assert.equal(await repo.get('sku:GHOST'), null);
  assert.equal(loads, 1, '负缓存期内不再回源');
  assert.equal(cache.ttl('sku:GHOST'), 3_000);

  clock.advance(3_000);
  assert.deepEqual(await repo.get('sku:GHOST'), { key: 'sku:GHOST' });
  assert.equal(loads, 2);
});

test('雪崩保护：TTL 抖动按 random 摊开除时间', async () => {
  const clock = fakeClock();
  const cache = createCache({ now: clock.now });
  const repo = createReadThroughCache(
    cache,
    async () => 'payload',
    { ttlMs: 1_000, jitterMs: 2_000, random: () => 0.5 },
  );

  await repo.get('banner:home');
  assert.equal(cache.ttl('banner:home'), 2_000, '1000 + floor(0.5 * 2000)');
});

test('回源失败不写缓存，下一次请求会重试', async () => {
  const cache = createCache();
  let loads = 0;
  const repo = createReadThroughCache(cache, async () => {
    loads += 1;
    if (loads === 1) throw new Error('db timeout');
    return 'ok';
  });

  await assert.rejects(() => repo.get('sku:ERROR'), /db timeout/);
  assert.equal(cache.get('sku:ERROR'), undefined);
  assert.equal(await repo.get('sku:ERROR'), 'ok');
  assert.equal(loads, 2);
});

test('分布式锁：同一把锁只能被一个 token 持有，释放后才能换人', () => {
  const cache = createCache();
  const lock = createDistributedLock(cache);

  assert.equal(lock.acquire('lock:stock:MILK', 'worker-a', 5_000), true);
  assert.equal(lock.acquire('lock:stock:MILK', 'worker-b', 5_000), false);
  assert.equal(lock.owner('lock:stock:MILK'), 'worker-a');

  assert.equal(lock.release('lock:stock:MILK', 'worker-b'), false, '不能删别人的锁');
  assert.equal(lock.owner('lock:stock:MILK'), 'worker-a');

  assert.equal(lock.release('lock:stock:MILK', 'worker-a'), true);
  assert.equal(lock.owner('lock:stock:MILK'), null);
  assert.equal(lock.acquire('lock:stock:MILK', 'worker-b', 5_000), true);
});

test('分布式锁续期：续期后超过原 TTL 仍持有，过期后不得复活', () => {
  const clock = fakeClock();
  const cache = createCache({ now: clock.now });
  const lock = createDistributedLock(cache, { now: clock.now });

  assert.equal(lock.acquire('lock:order:1001', 'a', 1_000), true);

  clock.advance(800);
  assert.equal(lock.renew('lock:order:1001', 'a', 1_000), true);
  clock.advance(500); // 已超过最初的 1000ms，但续期把它延到了 1800ms
  assert.equal(lock.owner('lock:order:1001'), 'a');

  assert.equal(lock.renew('lock:order:1001', 'b', 1_000), false, '不能给别人的锁续命');

  clock.advance(1_000); // 总计 2300ms，续期后的锁也过期了
  assert.equal(lock.owner('lock:order:1001'), null);
  assert.equal(lock.renew('lock:order:1001', 'a', 1_000), false, '过期后不能复活');
});

test('延迟双删：写库 → 删 → 等待 → 再删，清掉窗口期回填的旧值', async () => {
  const cache = createCache();
  cache.set('product:1', 'stale', 60_000);

  const steps = [];
  const originalDel = cache.del.bind(cache);
  cache.del = (...keys) => {
    steps.push(`del:${keys.join(',')}`);
    return originalDel(...keys);
  };

  await invalidateDoubleDelete(cache, 'product:1', async () => {
    steps.push('write-db');
  }, {
    delayMs: 500,
    sleep: async (ms) => {
      steps.push(`sleep:${ms}`);
      cache.set('product:1', 'stale-again', 60_000); // 模拟窗口期被并发读回填
    },
  });

  assert.deepEqual(steps, ['write-db', 'del:product:1', 'sleep:500', 'del:product:1']);
  assert.equal(cache.get('product:1'), undefined);
});

test('延迟双删：写库失败时不删缓存，错误继续抛出', async () => {
  const cache = createCache();
  cache.set('product:1', 'old', 60_000);
  let touched = false;
  const originalDel = cache.del.bind(cache);
  cache.del = (...keys) => {
    touched = true;
    return originalDel(...keys);
  };

  await assert.rejects(
    () => invalidateDoubleDelete(cache, 'product:1', async () => {
      throw new Error('mysql deadlock');
    }),
    /mysql deadlock/,
  );

  assert.equal(touched, false);
  assert.equal(cache.get('product:1'), 'old');
});
