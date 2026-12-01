// StarMall 缓存三兄弟与分布式锁（Node 第四篇：Redis 缓存与分布式锁）
//
// 用内存 Map 模拟 Redis，不连接真实服务、不需要 npm install。
// 时间可以通过注入 now() 假时钟推进，因此 TTL / 续期逻辑都能被确定性地测试。
//
// 本任务要解决的三类线上故障：
//   1. 穿透：查一个根本不存在的 SKU，每次都打到数据库 -> 空值缓存（负缓存）；
//   2. 击穿：热点 key 过期的瞬间，大量并发全部回源 -> 单飞（single-flight）；
//   3. 雪崩：同一批 key 同时过期，数据库瞬时被打满 -> TTL 抖动。
// 另外还要实现「分布式锁 + 续期」与「延迟双删」，前者保护重建，后者清理脏缓存。

const isPositiveNumber = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const isTtl = (v) => v === Infinity || isPositiveNumber(v);

/**
 * TODO(1)：内存缓存（含 TTL 与统计）。
 * - 入参 { now = () => Date.now() }，now 返回毫秒时间戳
 * - set(key, value, ttlMs)：
 *     key 必须是非空字符串（否则 TypeError），ttlMs 必须是正数或 Infinity（否则 RangeError）；
 *     记录 expiresAt = now() + ttlMs（Infinity 永不过期）
 * - get(key)：不存在或已过期返回 undefined，命中返回存入的值；
 *     过期条目要顺手删除并计入 expired；命中计 hits、未命中计 misses
 * - has(key) / ttl(key)：ttl 返回剩余毫秒，不存在或已过期返回 undefined
 * - del(...keys) 返回实际删除的个数并计 deletes
 * - size() 返回当前键数量；stats() 返回 { hits, misses, expired, sets, deletes } 的副本
 * - resetStats() 把五项计数清零
 */
export function createCache({ now = () => Date.now() } = {}) {
  throw new Error('TODO(1): createCache 尚未实现');
}

/**
 * TODO(2)：读缓存（防穿透 / 击穿 / 雪崩）。
 * - createReadThroughCache(cache, loader, { ttlMs=60000, negativeTtlMs=5000, jitterMs=0, random=Math.random })
 * - 返回 { get(key), inflightSize() }，get 返回 Promise
 * - 缓存命中（get 返回的不是 undefined）直接返回，不再回源
 * - 同一个 key 并发请求共享同一次回源（把进行中的 Promise 存进 inflight Map）
 * - 回源结果为 null / undefined：按 negativeTtlMs 写入 null 空值缓存（负缓存）
 * - 正常结果：TTL = ttlMs + floor(random() * jitterMs)（抖动，防雪崩）
 * - 回源抛错不得写缓存，错误继续抛出；无论成功失败都要清理 inflight
 * - 参数非法抛 TypeError / RangeError
 */
export function createReadThroughCache(cache, loader, options = {}) {
  throw new Error('TODO(2): createReadThroughCache 尚未实现');
}

/**
 * TODO(3)：分布式锁（带安全续期）。
 * - createDistributedLock(cache, { now = () => Date.now() }) 返回：
 *   - acquire(key, token, ttlMs)：锁不存在（或已过期）才写入 { token, acquiredAt } 并返回 true，
 *     否则 false
 *   - renew(key, token, ttlMs)：只有锁存在且 token 属于自己时才刷新 TTL，返回 true；
 *     锁已过期或属于别人一律 false，绝不能把过期锁复活
 *   - release(key, token)：只有持有者才能删除，返回 true / false
 *   - owner(key)：返回当前持有者 token，没有则 null
 * - token 必须是非空字符串；ttlMs 必须是正数或 Infinity
 */
export function createDistributedLock(cache, options = {}) {
  throw new Error('TODO(3): createDistributedLock 尚未实现');
}

/**
 * TODO(4)：延迟双删。
 * - invalidateDoubleDelete(cache, key, writer, { delayMs=500, sleep=默认 setTimeout })
 * - 顺序必须是：await writer() -> 删除缓存 -> await sleep(delayMs) -> 再删除缓存
 * - 返回 { key, delayMs, deletes: 2 }
 * - writer 抛错时不要删除缓存，错误原样抛出
 * - delayMs 必须是非负有限数；sleep 必须是函数
 */
export async function invalidateDoubleDelete(cache, key, writer, options = {}) {
  throw new Error('TODO(4): invalidateDoubleDelete 尚未实现');
}
