# nd-06-jwt-rotation｜JWT 双令牌轮换、吊销黑名单与幂等消费

> 对应课程：Nodejs 后端与中间件课程 · 第六篇《JWT 鉴权与消息队列》
> 预计用时：55 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 会员中心上线「30 天免登录」后，安全同学连着报了三个事故：

1. **令牌被重放**：抓包拿到用户的 refresh token 后可以无限换新。旧方案只校验签名，不关心这个 refresh 是不是**已经被用过**；
2. **封号不生效**：运营把账号拉黑，用户手里的 access token 仍然能下单半小时 —— 没有吊销黑名单，JWT 又天然无状态；
3. **重复扣款**：支付回调进入消息队列后，MQ 至少投递一次，同一个 `message.id` 被消费两次，积分加了两遍。

本任务不连真实 MQ、不装 `jsonwebtoken`，用 `node:crypto` 手写 HS256，并用内存 Set / Map 模拟 Redis 黑名单与消费记录。时间可以注入假时钟，因此过期、轮换、重放都能写成确定性测试。

你要实现三件事：

- **签发 / 校验**：三段式 JWT、`timingSafeEqual` 比对签名、`exp` 过期判断；
- **双令牌轮换**：每次 refresh 都换新，旧 refresh 立即作废；旧 token 再次出现视为重放，**吊销整条会话链（family）**；
- **幂等消费**：同一个 `message.id` 只执行一次 handler；handler 失败不记账，允许 MQ 重投。

## 学习目标

- 说清 JWT 三段结构（header.payload.signature）与 HS256 签名覆盖的范围；
- 理解为什么签名比较必须用常量时间比较，以及 `alg: none` 为什么必须显式拒绝；
- 掌握 refresh token rotation 与「重放 = 吊销整个 family」的安全模型；
- 知道 JWT 吊销为什么需要黑名单，以及黑名单该存 jti 还是 family；
- 会用「处理成功后再记账」实现 MQ 至少一次投递下的幂等消费。

## 操作步骤

1. 打开 `src/jwt.mjs`，先跑 `npm test`，确认全红。先只看 TODO(1) 的签发用例。
2. **TODO(1)** `signToken`：校验参数 → 计算 `iat / exp` → base64url 编码 header 与 body → `createHmac('sha256').update(`${h}.${p}`)` → 拼三段。注意不要修改传入的 payload。
3. **TODO(2)** `verifyToken`：先切三段、再解码 JSON；**先查 `header.alg`**，再算签名；用 `Buffer.from(sig, 'base64url')` 取字节，长度一致后 `timingSafeEqual`；最后判 `exp`。
4. 跑篡改用例：只改 payload 不改签名，必须得到 `code === 'signature'`。
5. **TODO(3)** `createTokenService`：
   - `login` 生成 `familyId` 与两个 jti，签发 access / refresh；
   - `refresh` 先 verify，再查 `rotated`（重放）→ `revoked` → 正常轮换；
   - 轮换时把旧 refresh 的 jti 同时写入 `rotated` 与 `revokedJtis`；
   - 重放时把 family 加入 `revokedFamilies`，之后同 family 的 access / refresh 全部失效。
6. 手动推演：`login → refresh → 再用旧 refresh` 会发生什么？为什么不能只吊销被重放的那一个 token？
7. **TODO(4)** `createIdempotentConsumer`：先查 `store`，再查 `inflight`；handler 成功后才 `store.add(id)`；失败要在 `finally` 清理 `inflight` 且不记账。
8. 全绿后对照 `solution/jwt.mjs`，重点看重放检测为什么放在 `assertActiveRefresh` 之前。

## 验收标准

```bash
cd coding-tasks/nd-06-jwt-rotation
npm test   # 13 个 test 全部通过
```

- [ ] 签发结果是三段式，header 为 `{ alg: 'HS256', typ: 'JWT' }`，payload 含正确的 `iat / exp`；
- [ ] 篡改 payload、换密钥都得到 `code === 'signature'`；过期得到 `expired`；
- [ ] 非三段式、乱码、`alg: none` 都得到 `malformed`；
- [ ] access 可鉴权，refresh 不能当 access 用；
- [ ] refresh 轮换后新旧令牌都变化、family 不变，旧 refresh 的 jti 被吊销；
- [ ] 旧 refresh 重放触发 `replayed`，同 family 的新 refresh 与 access 都变成 `revoked`；
- [ ] `revoke(jti)` 后 access 立即失效；`logout` 后 refresh 失效；
- [ ] 同一个 `message.id` 只处理一次；并发重复只触发一次 handler；
- [ ] handler 失败不记账，重投后可以成功；非法参数抛 `TypeError / RangeError`。

## 提示

- `Buffer.from(value).toString('base64url')` 与 `Buffer.from(value, 'base64url')` 是一对，不用手写补位。
- `timingSafeEqual` 要求两个 Buffer 长度一致，先比长度再比内容。
- `refresh` 里先查 `rotated`（重放）再查 `revoked`，顺序反了会把重放误判成普通吊销。

## 思考题

1. 为什么「旧 refresh 被重放」要吊销整个 family，而不是只拒绝这一次？攻击者与正常用户同时持有 refresh 时，吊销 family 对用户体验意味着什么？
2. access token 不查库可以做到无状态校验，为什么还要黑名单？如果黑名单也放 Redis，Redis 挂掉时应该「放行」还是「拒绝」（fail-open vs fail-close）？
3. MQ 的「至少一次」与「恰好一次」有什么区别？当前实现把消费记录放在进程内存里，多实例部署时会怎样？应该把 `store` 换成什么？

## 参考答案

参考答案在 `solution/jwt.mjs`：

```bash
cp solution/jwt.mjs src/jwt.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
