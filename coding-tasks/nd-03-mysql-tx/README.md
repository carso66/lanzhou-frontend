# nd-03-mysql-tx｜库存扣减事务 + 乐观锁重试

> 对应课程：Nodejs 后端与中间件课程 · 第三篇《MySQL 关系建模与 ORM 事务》
> 预计用时：55 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 秒杀场次里，运营发现两个事故：

1. **超卖**：两个请求同时读到 `stock = 1`，各自扣 1，最后库存变成 `-1`；
2. **扣了库存但订单没落库**：写订单失败抛异常，库存扣减却没有回滚，用户付不了款，商品也被占住。

这一篇讲 MySQL 事务与 ORM。本任务不连真实数据库，而是用 `Map` 模拟一张 `products(sku, stock, version)` 表，要求你：

- 实现**快照式事务**：`begin / commit / rollback`，事务内能读自己的写，回滚后外界看不到任何改动；
- 用 `UPDATE ... WHERE version = ?` 的**乐观锁**语义扣库存：版本不符返回 `conflict`，库存不足返回 `out_of_stock`；
- 在冲突时**重新读取并重试**，用尽次数后返回明确失败，而不是死循环或静默少卖。

所有逻辑同步执行，零依赖。

## 学习目标

- 理解事务的原子性与隔离边界：未提交数据只有事务自己可见；
- 区分「业务失败」和「并发冲突」，知道哪些该重试、哪些不该；
- 会用版本号实现乐观锁，并说清它和 `SELECT ... FOR UPDATE` 的取舍；
- 正确组织「begin → 更新 → commit / rollback」的异常安全代码；
- 能设计可观测的返回值（attempts / reason），便于线上排查。

## 操作步骤

1. 打开 `src/inventory.js`，先跑 `npm test`。先只盯事务相关的三个失败用例。
2. **TODO(1)**：实现 `begin / commit / rollback / updateStock`。注意 `begin` 要复制快照，`read` 优先读 working，返回值必须是副本。
3. 手动推演：commit 后 `db.get` 能不能看到新值？rollback 后 version 是否回到原样？
4. **TODO(2)**：实现 `transaction(db, fn)`，用 `try/catch` 保证抛错回滚；顺手拦截异步回调。
5. **TODO(3)**：实现 `deductStock`。顺序很关键：**先读已提交行 → 再调 onAttempt 模拟并发 → 用读到的 version 去 update**；冲突才重试。
6. 跑冲突用例（`onAttempt` 第一次调用 `externalSale`），确认 attempts 是 `[1, 2]`，最终库存扣了两次不同的量。
7. 全绿后再看 `maxRetries` 耗尽和参数校验两个用例，确认失败路径不会产生扣减。
8. 对照 `solution/inventory.js`。

## 验收标准

```bash
cd coding-tasks/nd-03-mysql-tx
npm test   # 10 个 test 全部通过
```

- [ ] commit 后外部可见，rollback 后版本与库存完全还原；
- [ ] 事务内 `read` 能看到自己的修改，事务外 `get` 看不到；
- [ ] 嵌套事务、无事务 commit/rollback/updateStock 均抛 `TransactionError`；
- [ ] 乐观锁三种失败原因返回值正确，且失败不产生任何修改；
- [ ] `deductStock` 冲突重试成功时 attempts=2，库存同时反映并发与本单的扣减；
- [ ] 重试耗尽返回 `conflict`，非法 qty / maxRetries 抛 `RangeError`。

## 思考题

1. 为什么 `onAttempt` 要放在「读取之后、更新之前」？如果放在读取之前，测试还能复现版本冲突吗？这对应真实系统中哪个时间窗口？
2. 乐观锁冲突时直接重试，最多 3 次。什么业务场景下应该改成「快速失败 + 提示用户重试」？什么场景适合排队串行化（悲观锁）？
3. 当前快照在 `begin` 时全表复制，数据量大时会有什么问题？真实 MySQL 的 InnoDB 是如何做到「只有被修改的行才保留旧版本」的（提示：undo log + MVCC）？

## 参考答案

参考答案在 `solution/inventory.js`：

```bash
cp solution/inventory.js src/inventory.js && npm test
# 验证后请恢复 TODO 版本再交给学员
```
