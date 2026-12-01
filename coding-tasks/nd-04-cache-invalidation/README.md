# nd-04-cache-invalidation｜缓存三兄弟、锁续期与延迟双删

> 对应课程：Nodejs 后端与中间件课程 · 第四篇《Redis 缓存与分布式锁》
> 预计用时：50 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 商品详情接口在流量上来之后连续出了三次事故：

1. **缓存雪崩**：凌晨批量刷新商品，所有详情 key 的 TTL 都是整 60 分钟，整点同时失效，MySQL 连接数瞬间打满；
2. **缓存击穿**：爆款 `sku:MILK` 的缓存在大促开始那一秒过期，3 万个并发请求同时回源，数据库被打挂；
3. **缓存穿透**：爬虫拿不存在的 `sku:GHOST-999` 反复请求，既查不到也不缓存，每次都穿到数据库。

救火之后复盘，又发现两处隐患：

- 重建缓存用了 `SETNX` 锁，但锁的 TTL 只有 10 秒，重建耗时 30 秒 —— **锁提前过期，两个 worker 同时写缓存**；
- 更新商品后只删一次缓存，删除瞬间的并发读又把旧值回填，导致「刚改完价格，用户看到的还是旧价」—— 需要**延迟双删**。

本任务不启动 Redis，用内存 `Map` 模拟一个带 TTL 的缓存，时间用注入的假时钟推进。你要把上面的防护逐条实现出来。

## 学习目标

- 区分缓存穿透、击穿、雪崩的触发条件，并说清各自的成本最低解法；
- 会用「空值负缓存 + 单飞 + TTL 抖动」三件套保护回源；
- 理解分布式锁必须带**持有者 token**，续期只能延长自己的锁，过期绝不允许复活；
- 掌握「先写库、再删缓存、延迟再删一次」的时序，以及它解决的具体窗口问题；
- 能用假时钟把 TTL / 续期 / 过期边界写成确定性测试，而不是 `sleep` 等真实时间。

## 操作步骤

1. 打开 `src/cache.mjs`，先跑 `npm test`，确认全红。先只看 TODO(1) 的两个失败用例。
2. **TODO(1)** `createCache`：实现 `set / get / has / ttl / del / size / stats / resetStats`。注意：
   - 过期判断用 `expiresAt <= now()`，过期条目在 `get` 时顺手删除并计入 `expired`；
   - `get` 每次都要计 `hits` 或 `misses`，否则后面的单飞测试对不上；
   - `stats()` 返回副本，不能让外部改到内部计数。
3. **TODO(2)** `createReadThroughCache`：
   - 先查缓存，命中直接 `Promise.resolve`；
   - 用 `inflight` Map 存「进行中的回源 Promise」，同一个 key 的第二个请求直接复用；
   - 回源结果为空写 `negativeTtlMs` 的负缓存；正常结果的 TTL 加上 `floor(random() * jitterMs)`；
   - `finally` 里删 `inflight`，失败不写缓存。
4. 跑并发用例：两个 `get` 前后脚发出，`loads` 必须是 1。
5. **TODO(3)** `createDistributedLock`：`acquire` 用 `cache.get` 判断是否存在；`renew` 必须先比对 `token` 再用**新的 TTL** 重写；`release` 同样先比对再删。想清楚为什么不能 `del` 后 `set`（会丢原子性）。
6. **TODO(4)** `invalidateDoubleDelete`：严格按「写库 → 删 → `sleep(delayMs)` → 再删」执行；`writer` 抛错时直接抛出且不删缓存。
7. 全绿后对照 `solution/cache.mjs`，重点看 `renew` 为什么要在过期后返回 `false` 而不是重新 `set`。

## 验收标准

```bash
cd coding-tasks/nd-04-cache-invalidation
npm test   # 11 个 test 全部通过
```

- [ ] 缓存 TTL 到期后 `get` 返回 `undefined`，`ttl()` 剩余时间正确，过期计入 `expired`；
- [ ] 非法 key 抛 `TypeError`，非法 TTL 抛 `RangeError`；
- [ ] 第二次读命中缓存，回源只发生一次；
- [ ] 同一 key 并发请求共享一次回源，`inflightSize()` 归零；
- [ ] 空结果按 `negativeTtlMs` 缓存，到期后才重新回源；
- [ ] TTL 抖动结果为 `ttlMs + floor(random() * jitterMs)`；
- [ ] 回源失败不写缓存，失败后下一次请求能重试成功；
- [ ] 锁只能由一个 token 持有，释放后可以换人；
- [ ] 续期只延长自己的锁，过期后 `renew` 返回 `false` 且不复活；
- [ ] 延迟双删顺序为「写库 → 删 → 等待 → 再删」，写库失败不删缓存。

## 提示

- 过期判断用 `expiresAt <= now()`；`ttl()` 返回剩余毫秒，过期条目要顺手 `delete`。
- 单飞的关键是「先把进行中的 Promise 放进 Map，再返回它」，并且 `finally` 里一定要删。
- 锁续期只做 `set`，不要先 `del` 再 `set` —— 中间的空窗会让别人抢到锁。

## 思考题

1. 负缓存的 TTL 为什么应该远小于正常缓存？如果攻击者每次换一个不存在的 SKU，负缓存还能挡住吗？还需要什么兜底（提示：布隆过滤器、参数校验）？
2. 单飞只能挡住**单个进程内**的并发。多实例部署时，同一 key 仍会被每个实例回源一次。这时应该用「分布式锁」还是「逻辑过期 + 异步重建」？各自的代价是什么？
3. 延迟双删的延迟时间该设多长？如果主从复制有延迟，第二次删除有没有可能还是删在旧数据之前？这和「先删缓存再写库」相比，风险差在哪里？

## 参考答案

参考答案在 `solution/cache.mjs`：

```bash
cp solution/cache.mjs src/cache.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
