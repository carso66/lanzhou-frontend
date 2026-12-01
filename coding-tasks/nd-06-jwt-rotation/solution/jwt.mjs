// 参考答案：StarMall JWT 双令牌轮换、吊销黑名单与 MQ 幂等消费（Node 第六篇）
//
// 用 node:crypto 手写 HS256 JWT，不依赖 jsonwebtoken；所有状态放内存：
//   - 访问令牌 access：短 TTL，用于鉴权；
//   - 刷新令牌 refresh：长 TTL，用于换新，每次刷新都轮换（旧 jti 立即作废）；
//   - 吊销黑名单：revokedJtis（单令牌）+ revokedFamilies（整条会话链）；
//   - 重放检测：旧 refresh 的 jti 出现在 rotated 里，说明被重复使用 -> 吊销整个 family。

import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';

export class TokenError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.name = 'TokenError';
    this.code = code;
  }
}

const encode = (value) => Buffer.from(value).toString('base64url');
const decode = (value) => Buffer.from(value, 'base64url');

function assertSecret(secret) {
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new TypeError('secret must be a non-empty string');
  }
}

function assertPositiveInt(value, label) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive integer: ${value}`);
  }
}

function sign(headerB64, payloadB64, secret) {
  return createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest('base64url');
}

export function signToken(payload, secret, options = {}) {
  assertSecret(secret);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('payload must be an object');
  }

  const { ttlSeconds = 900, now = () => Date.now() } = options;
  assertPositiveInt(ttlSeconds, 'ttlSeconds');
  if (typeof now !== 'function') throw new TypeError('now must be a function');

  const iat = Math.floor(now() / 1000);
  const body = { ...payload, iat, exp: iat + ttlSeconds };
  const header = { alg: 'HS256', typ: 'JWT' };

  const headerB64 = encode(JSON.stringify(header));
  const payloadB64 = encode(JSON.stringify(body));
  const signature = sign(headerB64, payloadB64, secret);

  return `${headerB64}.${payloadB64}.${signature}`;
}

export function verifyToken(token, secret, options = {}) {
  assertSecret(secret);
  const { now = () => Date.now(), clockToleranceSeconds = 0 } = options;
  if (typeof now !== 'function') throw new TypeError('now must be a function');

  if (typeof token !== 'string') throw new TokenError('malformed', 'token must be a string');
  const parts = token.split('.');
  if (parts.length !== 3) throw new TokenError('malformed', 'token must have 3 segments');

  const [headerB64, payloadB64, signatureB64] = parts;

  let header;
  let payload;
  try {
    header = JSON.parse(decode(headerB64).toString('utf8'));
    payload = JSON.parse(decode(payloadB64).toString('utf8'));
  } catch {
    throw new TokenError('malformed', 'token is not valid base64url JSON');
  }

  if (!header || header.alg !== 'HS256') {
    throw new TokenError('malformed', 'unsupported signing algorithm');
  }
  if (!payload || typeof payload !== 'object') {
    throw new TokenError('malformed', 'payload must be an object');
  }

  const expected = Buffer.from(sign(headerB64, payloadB64, secret), 'base64url');
  const given = decode(signatureB64);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new TokenError('signature', 'signature verification failed');
  }

  if (typeof payload.exp !== 'number') {
    throw new TokenError('malformed', 'payload.exp must be a number');
  }
  const nowSeconds = Math.floor(now() / 1000);
  if (nowSeconds >= payload.exp + clockToleranceSeconds) {
    throw new TokenError('expired', 'token has expired');
  }

  return payload;
}

export function createTokenService(options = {}) {
  const {
    secret,
    accessTtlSeconds = 900,
    refreshTtlSeconds = 604_800,
    now = () => Date.now(),
  } = options;

  assertSecret(secret);
  assertPositiveInt(accessTtlSeconds, 'accessTtlSeconds');
  assertPositiveInt(refreshTtlSeconds, 'refreshTtlSeconds');
  if (typeof now !== 'function') throw new TypeError('now must be a function');

  const revokedJtis = new Set();
  const revokedFamilies = new Set();
  const rotated = new Map(); // 旧 refresh jti -> familyId

  const isUser = (userId) => typeof userId === 'string' && userId.length > 0;

  function issuePair(userId, familyId) {
    const accessJti = randomUUID();
    const refreshJti = randomUUID();
    const accessPayload = {
      sub: userId,
      type: 'access',
      jti: accessJti,
      family: familyId,
    };
    const refreshPayload = {
      sub: userId,
      type: 'refresh',
      jti: refreshJti,
      family: familyId,
    };

    return {
      accessToken: signToken(accessPayload, secret, { ttlSeconds: accessTtlSeconds, now }),
      refreshToken: signToken(refreshPayload, secret, { ttlSeconds: refreshTtlSeconds, now }),
      accessJti,
      refreshJti,
      familyId,
    };
  }

  function assertActiveRefresh(payload) {
    if (revokedFamilies.has(payload.family)) {
      throw new TokenError('revoked', 'token family has been revoked');
    }
    if (revokedJtis.has(payload.jti)) {
      throw new TokenError('revoked', 'token has been revoked');
    }
  }

  return {
    login(userId) {
      if (!isUser(userId)) throw new TypeError('userId must be a non-empty string');
      return issuePair(userId, randomUUID());
    },

    authenticate(accessToken) {
      const payload = verifyToken(accessToken, secret, { now });
      if (payload.type !== 'access') {
        throw new TokenError('malformed', 'expected an access token');
      }
      if (revokedFamilies.has(payload.family) || revokedJtis.has(payload.jti)) {
        throw new TokenError('revoked', 'access token has been revoked');
      }
      return payload;
    },

    refresh(refreshToken) {
      const payload = verifyToken(refreshToken, secret, { now });
      if (payload.type !== 'refresh') {
        throw new TokenError('malformed', 'expected a refresh token');
      }

      // 已经轮换过的 refresh 再次出现 = 重放，整条会话链作废
      if (rotated.has(payload.jti)) {
        revokedFamilies.add(payload.family);
        throw new TokenError('replayed', 'refresh token reuse detected');
      }

      assertActiveRefresh(payload);

      rotated.set(payload.jti, payload.family);
      revokedJtis.add(payload.jti);
      return issuePair(payload.sub, payload.family);
    },

    revoke(jti) {
      if (typeof jti !== 'string' || jti.length === 0) {
        throw new TypeError('jti must be a non-empty string');
      }
      revokedJtis.add(jti);
    },

    logout(refreshToken) {
      const payload = verifyToken(refreshToken, secret, { now });
      if (payload.type !== 'refresh') {
        throw new TokenError('malformed', 'expected a refresh token');
      }
      revokedJtis.add(payload.jti);
      return true;
    },

    isRevoked(jti) {
      return revokedJtis.has(jti);
    },

    isFamilyRevoked(familyId) {
      return revokedFamilies.has(familyId);
    },
  };
}

export function createIdempotentConsumer(handler, options = {}) {
  if (typeof handler !== 'function') throw new TypeError('handler must be a function');

  const store = options.store ?? new Set();
  if (!store || typeof store.has !== 'function' || typeof store.add !== 'function') {
    throw new TypeError('store must implement has/add');
  }

  const inflight = new Map();

  return {
    async consume(message) {
      if (!message || typeof message !== 'object') {
        throw new TypeError('message must be an object');
      }
      if (typeof message.id !== 'string' || message.id.length === 0) {
        throw new TypeError('message.id must be a non-empty string');
      }
      const id = message.id;

      if (store.has(id)) {
        return { messageId: id, processed: false, duplicate: true };
      }

      // 同一个 id 正在处理：等它结束，按重复消息处理
      if (inflight.has(id)) {
        await inflight.get(id);
        return { messageId: id, processed: false, duplicate: true };
      }

      const task = (async () => {
        await handler(message);
        store.add(id);
      })();

      inflight.set(id, task);
      try {
        await task;
      } finally {
        inflight.delete(id);
      }

      return { messageId: id, processed: true, duplicate: false };
    },

    hasProcessed(id) {
      return store.has(id);
    },

    processedCount() {
      return store.size;
    },
  };
}
