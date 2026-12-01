import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDatabase,
  transaction,
  deductStock,
  TransactionError,
} from '../src/inventory.js';

const seed = () => [
  { sku: 'MILK', stock: 10, version: 1 },
  { sku: 'COFFEE', stock: 3, version: 7 },
];

test('事务：commit 持久化，rollback 丢弃，事务内可读自己的写', () => {
  const db = createDatabase(seed());

  db.begin();
  assert.deepEqual(db.updateStock('MILK', 2, 1), {
    ok: true,
    sku: 'MILK',
    stock: 8,
    version: 2,
  });
  assert.equal(db.read('MILK').stock, 8, '事务内应读到未提交的修改');
  assert.equal(db.get('MILK').stock, 10, '外部仍读到旧值');
  db.rollback();
  assert.equal(db.get('MILK').stock, 10);
  assert.equal(db.get('MILK').version, 1);

  db.begin();
  db.updateStock('MILK', 2, 1);
  db.commit();
  assert.equal(db.get('MILK').stock, 8);
  assert.equal(db.get('MILK').version, 2);
});

test('事务：非法生命周期抛 TransactionError', () => {
  const db = createDatabase(seed());
  assert.throws(() => db.commit(), TransactionError);
  assert.throws(() => db.rollback(), TransactionError);
  assert.throws(() => db.updateStock('MILK', 1, 1), TransactionError);

  db.begin();
  assert.throws(() => db.begin(), TransactionError);
  db.rollback();
});

test('乐观锁：版本冲突 / 库存不足 / 行不存在', () => {
  const db = createDatabase(seed());

  db.begin();
  assert.deepEqual(db.updateStock('MILK', 1, 99), { ok: false, reason: 'conflict' });
  db.rollback();
  assert.equal(db.get('MILK').stock, 10, '冲突不应产生修改');

  db.begin();
  assert.deepEqual(db.updateStock('MILK', 11, 1), { ok: false, reason: 'out_of_stock' });
  db.rollback();

  db.begin();
  assert.deepEqual(db.updateStock('GHOST', 1, 0), { ok: false, reason: 'not_found' });
  db.rollback();
});

test('transaction：正常提交，抛错自动回滚', () => {
  const db = createDatabase(seed());

  const result = transaction(db, () => {
    db.updateStock('COFFEE', 1, 7);
    return 'done';
  });
  assert.equal(result, 'done');
  assert.equal(db.get('COFFEE').stock, 2);

  assert.throws(
    () =>
      transaction(db, () => {
        db.updateStock('COFFEE', 1, 8);
        throw new Error('payment failed');
      }),
    /payment failed/,
  );
  assert.equal(db.get('COFFEE').stock, 2, '异常应回滚');
  assert.equal(db.get('COFFEE').version, 8);
});

test('transaction：不允许异步函数', () => {
  const db = createDatabase(seed());
  assert.throws(() => transaction(db, async () => 'nope'), TransactionError);
  assert.equal(db.get('MILK').stock, 10);
});

test('deductStock：成功扣减并提升版本', () => {
  const db = createDatabase(seed());
  const result = deductStock(db, 'MILK', 4);
  assert.deepEqual(result, {
    ok: true,
    sku: 'MILK',
    deducted: 4,
    stock: 6,
    version: 2,
    attempts: 1,
  });
  assert.equal(db.get('MILK').stock, 6);
});

test('deductStock：库存不足 / 商品不存在直接返回，不重试', () => {
  const db = createDatabase(seed());
  assert.deepEqual(deductStock(db, 'COFFEE', 4), {
    ok: false,
    reason: 'out_of_stock',
    attempts: 1,
  });
  assert.deepEqual(deductStock(db, 'GHOST', 1), {
    ok: false,
    reason: 'not_found',
    attempts: 1,
  });
  assert.equal(db.get('COFFEE').stock, 3);
});

test('deductStock：版本冲突时重新读取并重试成功', () => {
  const db = createDatabase([
    { sku: 'MILK', stock: 20, version: 1 },
  ]);
  const attempts = [];

  const result = deductStock(db, 'MILK', 3, {
    maxRetries: 3,
    onAttempt: ({ attempt }) => {
      attempts.push(attempt);
      if (attempt === 1) db.externalSale('MILK', 5); // 模拟另一个事务抢先提交
    },
  });

  assert.deepEqual(attempts, [1, 2]);
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 2);
  assert.equal(result.stock, 12, '20 - 5(并发) - 3(本单)');
  assert.equal(db.get('MILK').stock, 12);
  assert.equal(db.get('MILK').version, 3);
});

test('deductStock：重试耗尽返回 conflict 且不产生扣减', () => {
  const db = createDatabase([{ sku: 'MILK', stock: 100, version: 1 }]);
  const attempts = [];

  const result = deductStock(db, 'MILK', 1, {
    maxRetries: 2,
    onAttempt: ({ attempt }) => {
      attempts.push(attempt);
      db.externalSale('MILK', 0); // 每次提交都让 version 前进
    },
  });

  assert.deepEqual(attempts, [1, 2]);
  assert.deepEqual(result, { ok: false, reason: 'conflict', attempts: 2 });
  assert.equal(db.get('MILK').stock, 100);
  assert.equal(db.get('MILK').version, 3, '只发生并发事务的 2 次版本推进');
});

test('deductStock：参数校验', () => {
  const db = createDatabase(seed());
  assert.throws(() => deductStock(db, 'MILK', 0), RangeError);
  assert.throws(() => deductStock(db, 'MILK', -1), RangeError);
  assert.throws(() => deductStock(db, 'MILK', 1.5), RangeError);
  assert.throws(() => deductStock(db, 'MILK', 1, { maxRetries: 0 }), RangeError);
});
