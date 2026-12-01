// 参考答案：StarMall 库存扣减（内存事务 + 乐观锁）
export class TransactionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TransactionError';
  }
}

const isPositiveInt = (v) => Number.isInteger(v) && v > 0;

export function createDatabase(seed = []) {
  const committed = new Map(seed.map((p) => [p.sku, { ...p }]));
  let working = null;

  const db = {
    get(sku) {
      const row = committed.get(sku);
      return row ? { ...row } : null;
    },

    begin() {
      if (working) throw new TransactionError('nested transaction is not supported');
      working = new Map([...committed].map(([sku, row]) => [sku, { ...row }]));
      return db;
    },

    commit() {
      if (!working) throw new TransactionError('no active transaction');
      for (const [sku, row] of working) committed.set(sku, { ...row });
      working = null;
    },

    rollback() {
      if (!working) throw new TransactionError('no active transaction');
      working = null;
    },

    read(sku) {
      const source = working ?? committed;
      const row = source.get(sku);
      return row ? { ...row } : null;
    },

    updateStock(sku, qty, expectedVersion) {
      if (!working) throw new TransactionError('no active transaction');
      const row = working.get(sku);
      if (!row) return { ok: false, reason: 'not_found' };
      if (row.version !== expectedVersion) return { ok: false, reason: 'conflict' };
      if (row.stock < qty) return { ok: false, reason: 'out_of_stock' };

      row.stock -= qty;
      row.version += 1;
      return { ok: true, sku, stock: row.stock, version: row.version };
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

export function transaction(db, fn) {
  db.begin();
  try {
    const result = fn(db);
    if (result && typeof result.then === 'function') {
      throw new TransactionError('transaction callback must be synchronous');
    }
    db.commit();
    return result;
  } catch (error) {
    db.rollback();
    throw error;
  }
}

export function deductStock(db, sku, qty, options = {}) {
  const { maxRetries = 3, onAttempt } = options;
  if (!isPositiveInt(qty)) throw new RangeError(`qty must be a positive integer: ${qty}`);
  if (!isPositiveInt(maxRetries)) {
    throw new RangeError(`maxRetries must be a positive integer: ${maxRetries}`);
  }

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const row = db.get(sku);
    if (!row) return { ok: false, reason: 'not_found', attempts: attempt };
    if (row.stock < qty) return { ok: false, reason: 'out_of_stock', attempts: attempt };

    onAttempt?.({ attempt, sku });

    db.begin();
    const result = db.updateStock(sku, qty, row.version);
    if (result.ok) {
      db.commit();
      return {
        ok: true,
        sku,
        deducted: qty,
        stock: result.stock,
        version: result.version,
        attempts: attempt,
      };
    }

    db.rollback();
    if (result.reason !== 'conflict') {
      return { ok: false, reason: result.reason, attempts: attempt };
    }
  }

  return { ok: false, reason: 'conflict', attempts: maxRetries };
}
