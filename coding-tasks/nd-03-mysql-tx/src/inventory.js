// StarMall 库存扣减：内存仓储模拟 MySQL 事务 + 乐观锁（Node 第三篇练习）
//
// 你要实现一个「内存版 MySQL」：
//   - 事务：begin 时对已提交数据做快照，事务内读写自己的副本（read-your-writes），
//     commit 把副本写回，rollback 直接丢弃；
//   - 乐观锁：UPDATE ... WHERE sku=? AND version=? AND stock>=?
//     版本不匹配 -> conflict，库存不足 -> out_of_stock，行不存在 -> not_found；
//   - 重试：deductStock 在 conflict 时重新读取并重试，最多 maxRetries 次。
//
// 不涉及真实数据库和网络，全部同步执行。

export class TransactionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TransactionError';
  }
}

/**
 * TODO(1)：创建数据库并实现事务生命周期。
 * - seed: [{ sku, stock, version }]，深拷贝进 committed Map
 * - begin()：已有活动事务时抛 TransactionError('nested transaction is not supported')；
 *   否则把 committed 中的每个商品复制一份到 working Map，active = true
 * - commit()：无活动事务抛 TransactionError；把 working 写回 committed（整个替换），清空事务
 * - rollback()：无活动事务抛 TransactionError；直接丢弃 working
 * - read(sku)：有活动事务读 working，否则读 committed；不存在返回 null（副本，不能泄漏内部引用）
 * - updateStock(sku, qty, expectedVersion)：必须在事务内，否则抛 TransactionError；
 *     - 行不存在 -> { ok:false, reason:'not_found' }
 *     - version !== expectedVersion -> { ok:false, reason:'conflict' }
 *     - stock < qty -> { ok:false, reason:'out_of_stock' }
 *     - 成功：working 中 stock -= qty，version += 1，
 *       返回 { ok:true, sku, stock, version }
 * - 对外仍暴露 get(sku)（读已提交数据）与 externalSale(sku, qty)（模拟并发事务已提交）。
 *   注：read 已经写好给你了，可参考它的写法。
 */
export function createDatabase(seed = []) {
  const committed = new Map(seed.map((p) => [p.sku, { ...p }]));
  let working = null;

  const db = {
    get(sku) {
      const row = committed.get(sku);
      return row ? { ...row } : null;
    },

    begin() {
      // TODO(1)
      return db;
    },

    commit() {
      // TODO(1)
    },

    rollback() {
      // TODO(1)
    },

    read(sku) {
      const source = working ?? committed;
      const row = source.get(sku);
      return row ? { ...row } : null;
    },

    updateStock(sku, qty, expectedVersion) {
      // TODO(1)
      return { ok: false, reason: 'not_implemented' };
    },

    externalSale(sku, qty) {
      if (working) throw new TransactionError('external sale during transaction');
      const row = committed.get(sku);
      if (!row || row.stock < qty) return false;
      committed.set(sku, { ...row, stock: row.stock - qty, version: row.version + 1 });
      return true;
    },
  };

  return db;
}

/**
 * TODO(2)：事务包装器。
 * - begin -> 执行 fn(db) -> commit，返回 fn 的返回值
 * - fn 抛错时 rollback，并把原错误继续抛出
 * - fn 必须是同步函数；返回 Promise 时抛 TransactionError
 */
export function transaction(db, fn) {
  // TODO(2)
  return fn(db);
}

/**
 * TODO(3)：库存扣减（带乐观锁重试）。
 * - qty 必须是正整数，否则抛 RangeError
 * - 每次尝试：读取已提交行（db.get），再调用 options.onAttempt?.({ attempt, sku }) 模拟并发，
 *   然后 begin 并带着读到的 version 去 updateStock：
 *     - 行不存在：{ ok:false, reason:'not_found', attempts: attempt }
 *     - 库存不足：{ ok:false, reason:'out_of_stock', attempts: attempt }
 *     - begin -> updateStock(sku, qty, row.version)
 *         ok：commit，返回 { ok:true, sku, deducted: qty, stock, version, attempts: attempt }
 *         失败：rollback；conflict 则继续下一次尝试，其余原因直接返回失败结果
 * - 用尽 maxRetries 仍冲突：{ ok:false, reason:'conflict', attempts: maxRetries }
 * - maxRetries 默认 3，且必须是正整数
 */
export function deductStock(db, sku, qty, options = {}) {
  const { maxRetries = 3, onAttempt } = options;
  // TODO(3)
  return { ok: false, reason: 'not_implemented', attempts: 0 };
}
