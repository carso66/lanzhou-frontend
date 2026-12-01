# fe-06-next-data-cache｜App Router 数据获取 / 缓存 / 重新验证

> 对应课程：前端框架课程 · 第六篇《Next.js 全栈与混合渲染实战》
> 预计用时：55 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 用 Next.js App Router 重写商品页后，缓存连出三次事故：

- 运营在后台把商品价格从 199 改成 169，商品页 6 小时都不变——`fetch` 用了默认缓存，但没有声明 `next.revalidate`，也没有打 tag；
- 购物车接口被 CDN 缓存，A 用户看到了 B 用户的收货地址——本该 `cache: 'no-store'` 的个性化数据被当成公共数据；
- 运营点了「立即刷新」调用 `revalidateTag('products')`，但代码里写的是 `revalidateTag('product')`（单复数不一致），tag 根本没打上，缓存纹丝不动。

这一篇讲 App Router 的数据获取与缓存语义。本任务不启动 Next.js、不发请求，把 `fetch` 缓存、ISR 定时再验证、tag/path 失效抽象成一组**纯函数**：你传入 `now`、缓存状态和选项，函数返回「这次该 hit / miss / stale / bypass」以及「写回后的新状态」。零依赖、断网可跑，行为可精确断言。

## 学习目标

- 区分 `cache: 'no-store'` / `force-cache` / `next.revalidate` 三种缓存策略；
- 理解 `revalidate: 0`、`revalidate: false`、正整数的不同含义；
- 理解定时再验证的边界：`now - storedAt < revalidate * 1000` 才算新鲜；
- 用 tag 与 path 精确失效，知道「失效后下一次读取必然 miss」；
- 用不可变更新维护缓存状态，方便测试与并发排查。

## 操作步骤

1. 打开 `src/data-cache.mjs`，先读顶部注释与状态形状，跑 `npm test` 看红。
2. **TODO(1)** `normalizeFetchOptions`：先定 `mode` 的优先级（no-store > revalidate > forever），再处理 tags / path 校验。
3. **TODO(2)** `isFresh`：注意 `now` 校验、`forever`、`no-store`、恰好到期三种情况。
4. **TODO(3)** `planCacheRead`：先判断 no-store（bypass），再查 entries（miss），再用 `isFresh` 分 hit / stale。
5. **TODO(4)** `commitCacheWrite`：复制 entries；no-store 删除 key，其他模式写入完整 entry。
6. **TODO(5)** `revalidateCache`：tag 与 path 取并集，删除命中项，按插入顺序返回 `invalidatedKeys`。
7. 跑 `npm test` 全绿，对照 `solution/data-cache.mjs`。
8. 打开第六篇课程目录下的 `examples/04_全栈下单与ISR缓存模拟器_改价秒级再生演示.html`，把本任务的规则和模拟器里的 ISR 倒计时对照一遍。

## 验收标准

```bash
cd coding-tasks/fe-06-next-data-cache
npm test          # 12 个 test 全部通过
```

- [ ] 默认（未声明）按永久缓存处理；`force-cache` 同理；
- [ ] `revalidate: 0` 与 `cache: 'no-store'` 都走 no-store，且 no-store 优先级最高；
- [ ] `revalidate: false` 永久缓存；正整数按时钟过期，恰好到期算 stale；
- [ ] `planCacheRead` 四种 action 与 reason 和题目约定一致；
- [ ] `commitCacheWrite` 不修改入参；no-store 会删除旧条目；
- [ ] tag / path 失效取并集，未命中的条目保留，`invalidatedKeys` 顺序稳定；
- [ ] 所有非法输入抛 `TypeError`，不静默吞掉。

## 提示

- 先归一化再判断，`mode` 的优先级是 `no-store > revalidate > forever`；
- 所有状态更新都返回新对象：`{ ...state, entries: { ...state.entries } }`，不要在入参上原地 `delete`；
- 失效是「删除条目」，不是改 `storedAt`；`invalidatedKeys` 按 `Object.entries` 的插入顺序收集；
- 新鲜度边界用严格小于：`now - storedAt` 恰好等于 TTL 时已经 stale。

## 思考题

1. Next.js 15 把 App Router 的默认 `fetch` 缓存从 `force-cache` 改成了 `no-store`。这个改动解决了哪类事故？又会给哪些页面带来性能回退？StarMall 的数据层应该显式传参还是依赖默认值？
2. `revalidateTag` 在真实 Next.js 里通常是「标记 stale，下一次请求先返回旧值、后台再生」（stale-while-revalidate），而本任务实现的是「立即删除」。两种语义分别适合商品列表、库存、订单状态中的哪一种？为什么？
3. tag 失效与 path 失效的粒度有什么不同？如果运营改了某个 SKU 的价格，但它同时出现在首页、类目页、详情页，你会怎么设计 tag 命名，才能既不漏刷也不全站刷新？

## 参考答案

参考答案在 `solution/data-cache.mjs`：

```bash
cp solution/data-cache.mjs src/data-cache.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
