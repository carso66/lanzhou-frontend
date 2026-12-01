// StarMall 商品数据层：Next.js App Router 缓存语义的纯函数模拟（前端第六篇练习）
// 运行测试：npm test（只用 Node 内置 node:test，零依赖、断网可跑）
//
// 不启动 Next.js、不发网络请求，只把 App Router 的缓存语义拆成可测试的纯函数：
//   - normalizeFetchOptions：把 fetch 的 cache / next.revalidate / next.tags 归一化
//   - isFresh：时间维度判断条目是否过期
//   - planCacheRead：读缓存 -> hit / miss / stale / bypass
//   - commitCacheWrite：把 loader 的结果写回新的缓存状态（不可变更新）
//   - revalidateCache：按 tag / path 立即失效（模拟 revalidateTag / revalidatePath）
//
// 状态形状：{ entries: { [cacheKey]: entry } }
// entry 形状：{ key, data, storedAt, mode, revalidate, tags, path }
//
// 约定（README 会解释与 Next 14/15 的差异）：
//   - 未显式声明时按 force-cache 处理（Next 14 App Router 默认）
//   - revalidate: 0 等价于 no-store；revalidate: false 等价于永久缓存
//   - 失效采用「立即删除」，下一次读取必然 miss；不模拟 stale-while-revalidate 后台再生

export function createCacheState() {
  return { entries: {} };
}

/**
 * TODO(1)：归一化 fetch 选项。
 * options：{ cache?: 'default'|'force-cache'|'no-store',
 *            revalidate?: number|false,
 *            tags?: string[], path?: string }
 * 规则：
 * - cache 只能是三个合法值之一；非法值抛 TypeError
 * - revalidate 只能是 false 或非负整数；0 -> no-store；false -> 永久；
 *   正数 -> 定时失效；其他类型 / 负数 / 小数抛 TypeError
 * - no-store 优先级最高（即使同时传了 revalidate / tags）
 * - revalidate 数字优先于 force-cache（显式声明定时失效）
 * - tags：数组，元素为非空字符串，按首次出现去重；no-store 时输出 []
 * - path：非空字符串，缺省 null
 * - 返回 { mode: 'no-store'|'forever'|'revalidate', revalidate: number|null, tags, path }
 */
export function normalizeFetchOptions(options = {}) {
  // TODO(1)
  throw new Error('TODO(1): normalizeFetchOptions 尚未实现');
}

/**
 * TODO(2)：条目是否仍然新鲜。
 * - now 必须是非负有限数，否则抛 TypeError
 * - mode === 'forever' -> true；mode !== 'revalidate' -> false
 * - 定时模式：now - storedAt < revalidate * 1000 才算新鲜（恰好到期算 stale）
 * - entry 非法（null / 缺字段）返回 false，不要抛错
 */
export function isFresh(entry, now) {
  // TODO(2)
  throw new Error('TODO(2): isFresh 尚未实现');
}

/**
 * TODO(3)：读缓存决策。
 * request：{ key, options, now }
 * - state 形如 { entries: {...} }；key 非空字符串；now 非负有限数
 * - 先归一化 options；mode === 'no-store' -> { action: 'bypass', reason: 'no-store' }
 *   （注意：即使缓存里有旧条目也不允许读，调用方应随后用 no-store 覆盖）
 * - 没有条目 -> { action: 'miss', reason: 'not-cached' }
 * - 条目新鲜 -> { action: 'hit', entry }
 * - 条目过期 -> { action: 'stale', reason: 'expired', entry }
 * 返回值至少包含 action 与 key；hit/stale 带上 entry。
 */
export function planCacheRead(state, request) {
  // TODO(3)
  throw new Error('TODO(3): planCacheRead 尚未实现');
}

/**
 * TODO(4)：把加载结果写回缓存，返回新状态（不能修改入参）。
 * commitCacheWrite(state, request, data)
 * - 校验 state / request 同 TODO(3)
 * - no-store：删除该 key（如果存在），不写入 data
 * - 其他模式：写入 entry
 *   { key, data, storedAt: now, mode, revalidate, tags, path }
 *   tags / path 来自归一化后的 options，tags 要复制一份
 * - 返回 { ...state, entries: 新对象 }
 */
export function commitCacheWrite(state, request, data) {
  // TODO(4)
  throw new Error('TODO(4): commitCacheWrite 尚未实现');
}

/**
 * TODO(5)：按 tag / path 批量失效。
 * revalidateCache(state, { tags = [], paths = [] })
 * - tags / paths 必须是非空字符串数组；非法抛 TypeError
 * - 条目的 tags 与任一 tag 相交，或条目的 path 等于任一 path，即失效
 * - 立即从 entries 中删除（不是标记 stale）
 * - 返回 { state: 新状态, invalidatedKeys: 按 entries 插入顺序收集的 key 数组 }
 * - 不修改入参 state
 */
export function revalidateCache(state, criteria = {}) {
  // TODO(5)
  throw new Error('TODO(5): revalidateCache 尚未实现');
}
