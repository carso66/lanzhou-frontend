// StarMall JWT 双令牌与幂等消费（Node 第六篇：JWT 鉴权与消息队列）
//
// 用 node:crypto 手写 HS256 JWT（不安装 jsonwebtoken），状态全部放内存：
//   - access：短 TTL，用于每次请求鉴权；
//   - refresh：长 TTL，用于换新；每次刷新都轮换，旧 refresh 立即作废；
//   - 黑名单：吊销单个 jti，或吊销整条 family（会话链）；
//   - 重放检测：已被轮换的 refresh 再次出现，视为令牌泄露，吊销整个 family。
// 另外用一个内存消费者模拟 MQ 的「至少一次」投递，保证同一个 message.id 只处理一次。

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

/**
 * TODO(1)：签发 HS256 JWT。
 * - payload 必须是普通对象；secret 必须是非空字符串；ttlSeconds 必须是正整数
 * - header 固定 { alg: 'HS256', typ: 'JWT' }
 * - body = { ...payload, iat: floor(now()/1000), exp: iat + ttlSeconds }
 * - 签名 = HMAC-SHA256(`${headerB64}.${payloadB64}`, secret) 的 base64url
 * - 返回 `${headerB64}.${payloadB64}.${signature}`
 * - 入参 payload 不能被修改；opts 支持 { ttlSeconds = 900, now = () => Date.now() }
 */
export function signToken(payload, secret, options = {}) {
  throw new Error('TODO(1): signToken 尚未实现');
}

/**
 * TODO(2)：校验 JWT。
 * - 必须是三段式；header / payload 必须能 base64url 解码并 JSON.parse
 * - header.alg 不是 'HS256' -> TokenError('malformed')
 * - 签名不符 -> TokenError('signature')；比较必须用 timingSafeEqual（长度不同先判长度）
 * - exp 不是数字 -> malformed；now >= exp + clockToleranceSeconds -> TokenError('expired')
 * - 成功返回 payload
 * - opts 支持 { now = () => Date.now(), clockToleranceSeconds = 0 }
 * 所有失败都要抛 TokenError，并带 code：'malformed' | 'signature' | 'expired'
 */
export function verifyToken(token, secret, options = {}) {
  throw new Error('TODO(2): verifyToken 尚未实现');
}

/**
 * TODO(3)：双令牌服务。
 * createTokenService({ secret, accessTtlSeconds=900, refreshTtlSeconds=604800, now })
 * 返回：
 *   - login(userId) -> { accessToken, refreshToken, accessJti, refreshJti, familyId }
 *   - authenticate(accessToken)：verify + 必须是 type='access'（否则 malformed）
 *       + jti 或 family 被吊销 -> TokenError('revoked')；返回 payload
 *   - refresh(refreshToken)：
 *       verify + type='refresh'；
 *       旧 jti 已被轮换过（rotated 里存在）-> 吊销整个 family 并抛 TokenError('replayed')；
 *       已被吊销 -> 'revoked'；
 *       否则把旧 jti 记入 rotated / revoked，签发同一 family 的新双令牌
 *   - revoke(jti)：加入黑名单
 *   - logout(refreshToken)：吊销该 refresh 的 jti，返回 true
 *   - isRevoked(jti) / isFamilyRevoked(familyId)
 * 约束：accessTtlSeconds / refreshTtlSeconds 必须是正整数；userId 非空字符串
 */
export function createTokenService(options = {}) {
  throw new Error('TODO(3): createTokenService 尚未实现');
}

/**
 * TODO(4)：MQ 幂等消费者。
 * createIdempotentConsumer(handler, { store = new Set() }) 返回：
 *   - consume(message)：要求 message.id 是非空字符串
 *       已处理过 -> { messageId, processed:false, duplicate:true }
 *       处理成功 -> 记账并返回 { messageId, processed:true, duplicate:false }
 *       handler 抛错 -> 不记账、错误继续抛（允许 MQ 重投）
 *       同一个 id 正在处理时，第二个调用等它结束后按 duplicate 返回
 *   - hasProcessed(id) / processedCount()
 */
export function createIdempotentConsumer(handler, options = {}) {
  throw new Error('TODO(4): createIdempotentConsumer 尚未实现');
}
