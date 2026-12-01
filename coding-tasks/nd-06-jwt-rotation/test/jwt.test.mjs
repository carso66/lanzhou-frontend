import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  signToken,
  verifyToken,
  createTokenService,
  createIdempotentConsumer,
  TokenError,
} from '../src/jwt.mjs';

const SECRET = 'starmall-test-secret';

function fakeClock(start = 1_700_000_000_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms) => {
      t += ms;
    },
  };
}

test('签发与校验：HS256 三段式，claims 含 iat / exp', () => {
  const clock = fakeClock();
  const token = signToken({ sub: 'user-1', type: 'access' }, SECRET, {
    ttlSeconds: 60,
    now: clock.now,
  });

  const parts = token.split('.');
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  assert.deepEqual(header, { alg: 'HS256', typ: 'JWT' });

  const payload = verifyToken(token, SECRET, { now: clock.now });
  const iat = Math.floor(clock.now() / 1000);
  assert.equal(payload.sub, 'user-1');
  assert.equal(payload.iat, iat);
  assert.equal(payload.exp, iat + 60);
});

test('篡改 payload 会导致签名校验失败', () => {
  const clock = fakeClock();
  const token = signToken({ sub: 'user-1' }, SECRET, { ttlSeconds: 60, now: clock.now });
  const [header, payload, signature] = token.split('.');
  const body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  body.sub = 'attacker';

  const forged = `${header}.${Buffer.from(JSON.stringify(body)).toString('base64url')}.${signature}`;
  assert.throws(() => verifyToken(forged, SECRET, { now: clock.now }), (error) => error.code === 'signature');
});

test('密钥不对签名失败；过期后报 expired', () => {
  const clock = fakeClock();
  const token = signToken({ sub: 'user-1' }, SECRET, { ttlSeconds: 1, now: clock.now });

  assert.throws(
    () => verifyToken(token, 'another-secret', { now: clock.now }),
    (error) => error.code === 'signature',
  );

  clock.advance(1_000);
  assert.throws(() => verifyToken(token, SECRET, { now: clock.now }), (error) => error.code === 'expired');
});

test('格式错误与 alg=none 都被拒绝', () => {
  const clock = fakeClock();
  assert.throws(() => verifyToken('not-a-token', SECRET), (error) => error.code === 'malformed');
  assert.throws(() => verifyToken('a.b', SECRET), (error) => error.code === 'malformed');

  const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: 'user-1', exp: Math.floor(clock.now() / 1000) + 60 }),
  ).toString('base64url');
  assert.throws(
    () => verifyToken(`${noneHeader}.${payload}.`, SECRET, { now: clock.now }),
    (error) => error.code === 'malformed',
  );
});

test('双令牌：access 可鉴权，refresh 不能当 access 用', () => {
  const clock = fakeClock();
  const service = createTokenService({
    secret: SECRET,
    accessTtlSeconds: 60,
    refreshTtlSeconds: 3_600,
    now: clock.now,
  });
  const pair = service.login('user-1');

  const payload = service.authenticate(pair.accessToken);
  assert.equal(payload.sub, 'user-1');
  assert.equal(payload.type, 'access');
  assert.equal(payload.family, pair.familyId);

  assert.throws(
    () => service.authenticate(pair.refreshToken),
    (error) => error.code === 'malformed',
  );
});

test('刷新轮换：换出新的双令牌，旧 refresh 立即作废', () => {
  const clock = fakeClock();
  const service = createTokenService({
    secret: SECRET,
    accessTtlSeconds: 60,
    refreshTtlSeconds: 3_600,
    now: clock.now,
  });
  const pair = service.login('user-1');
  const next = service.refresh(pair.refreshToken);

  assert.notEqual(next.refreshToken, pair.refreshToken);
  assert.notEqual(next.accessToken, pair.accessToken);
  assert.equal(next.familyId, pair.familyId, '同一条会话链');
  assert.equal(service.isRevoked(pair.refreshJti), true);
  assert.equal(service.authenticate(next.accessToken).sub, 'user-1');
});

test('重放检测：旧 refresh 再次使用会吊销整个 family', () => {
  const clock = fakeClock();
  const service = createTokenService({ secret: SECRET, now: clock.now });
  const pair = service.login('user-1');
  const next = service.refresh(pair.refreshToken);

  assert.throws(
    () => service.refresh(pair.refreshToken),
    (error) => error.code === 'replayed',
  );
  assert.equal(service.isFamilyRevoked(pair.familyId), true);

  assert.throws(
    () => service.refresh(next.refreshToken),
    (error) => error.code === 'revoked',
  );
  assert.throws(
    () => service.authenticate(next.accessToken),
    (error) => error.code === 'revoked',
  );
});

test('吊销黑名单：revoke 后 access 立即失效', () => {
  const clock = fakeClock();
  const service = createTokenService({ secret: SECRET, now: clock.now });
  const pair = service.login('user-1');
  const payload = service.authenticate(pair.accessToken);

  service.revoke(payload.jti);
  assert.equal(service.isRevoked(payload.jti), true);
  assert.throws(
    () => service.authenticate(pair.accessToken),
    (error) => error.code === 'revoked',
  );

  assert.throws(() => service.revoke(''), TypeError);
});

test('登出：吊销 refresh，之后再刷新被拒绝', () => {
  const clock = fakeClock();
  const service = createTokenService({ secret: SECRET, now: clock.now });
  const pair = service.login('user-1');

  assert.equal(service.logout(pair.refreshToken), true);
  assert.throws(
    () => service.refresh(pair.refreshToken),
    (error) => error.code === 'revoked',
  );
});

test('MQ 幂等消费：同一个 message.id 只处理一次', async () => {
  const seen = [];
  const consumer = createIdempotentConsumer(async (message) => {
    seen.push(message.id);
  });

  const first = await consumer.consume({ id: 'msg-1', payload: { orderId: 1001 } });
  const second = await consumer.consume({ id: 'msg-1', payload: { orderId: 1001 } });
  const other = await consumer.consume({ id: 'msg-2', payload: { orderId: 1002 } });

  assert.deepEqual(first, { messageId: 'msg-1', processed: true, duplicate: false });
  assert.deepEqual(second, { messageId: 'msg-1', processed: false, duplicate: true });
  assert.equal(other.processed, true);
  assert.deepEqual(seen, ['msg-1', 'msg-2']);
  assert.equal(consumer.processedCount(), 2);
});

test('MQ 幂等消费：handler 失败不记账，允许重试', async () => {
  let attempts = 0;
  const consumer = createIdempotentConsumer(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('mq consumer down');
  });

  await assert.rejects(() => consumer.consume({ id: 'msg-3' }), /mq consumer down/);
  assert.equal(consumer.hasProcessed('msg-3'), false);

  const retried = await consumer.consume({ id: 'msg-3' });
  assert.equal(retried.processed, true);
  assert.equal(attempts, 2);
});

test('MQ 幂等消费：并发重复消息只触发一次 handler', async () => {
  let calls = 0;
  let release;
  const consumer = createIdempotentConsumer(() => {
    calls += 1;
    return new Promise((resolve) => {
      release = resolve;
    });
  });

  const first = consumer.consume({ id: 'msg-4' });
  const second = consumer.consume({ id: 'msg-4' });
  assert.equal(calls, 1);

  release();
  const [a, b] = await Promise.all([first, second]);

  assert.equal(a.processed, true);
  assert.equal(b.duplicate, true);
  assert.equal(calls, 1);
});

test('参数校验：secret / message.id / handler 非法时抛错', async () => {
  assert.throws(() => signToken({ sub: 'u' }, ''), TypeError);
  assert.throws(() => verifyToken('a.b.c', ''), TypeError);
  assert.throws(
    () => createTokenService({ secret: 's', accessTtlSeconds: 0 }),
    RangeError,
  );

  const consumer = createIdempotentConsumer(async () => {});
  await assert.rejects(() => consumer.consume({ id: '' }), TypeError);
  assert.throws(() => createIdempotentConsumer('not-a-function'), TypeError);
});
