// StarMall 桌面端：主进程 / 渲染进程 IPC 路由（跨端第六篇练习）
//
// 不装 Electron / Tauri、不起真实窗口：把 IPC 的安全边界抽象成纯函数模型。
// 真实桌面应用里，渲染进程是不可信来源；主进程必须自己完成三件事：
//   1. 通道白名单：这个窗口允许调用哪些 channel
//   2. 序列化校验：Structured Clone / JSON 传不了函数、undefined、循环引用
//   3. 入参 schema：类型不对直接拒绝，不把脏数据交给 handler
//
// 通道注册项：
//   {
//     channel: 'cart:add',                 // '域:动作'，只允许小写字母、数字、连字符
//     allow: ['window:main'] | '*',        // 允许的发送者；'*' 表示不限制
//     schema: { sku: 'string', qty: 'number' },  // 必填字段与类型
//     handler: (payload, context) => data  // context = { id, channel, sender }
//   }
//
// 消息：
//   { id: 'm1', channel: 'cart:add', sender: 'window:main', payload: { sku: 'A', qty: 1 } }
//
// 统一返回（不抛异常，交给调用方判断）：
//   成功 { ok: true, id, channel, data }
//   失败 { ok: false, id, channel, code, message }
//   code: 'INVALID_MESSAGE' | 'CHANNEL_NOT_FOUND' | 'FORBIDDEN'
//       | 'INVALID_PAYLOAD' | 'HANDLER_ERROR'

const CHANNEL_RE = /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/;
const SCHEMA_TYPES = new Set(['string', 'number', 'boolean', 'object', 'array']);

/**
 * TODO(1)：校验 payload 可被 IPC 序列化。
 * 允许：null、string、boolean、有限 number、普通对象（原型为 Object.prototype 或 null）、数组
 * 拒绝并抛 TypeError（message 带路径，如 'payload.cb'）：
 *   - undefined、function、symbol、bigint
 *   - NaN / Infinity
 *   - 循环引用
 *   - Date / Map / class 实例等非普通对象
 * 成功返回 true。
 */
export function assertSerializable(value, path = 'payload') {
  // TODO(1)
  return false;
}

/**
 * TODO(2)：创建通道注册表。
 * - specs 必须是数组；每项包含合法的 channel、allow、handler
 * - allow 只能是 '*' 或非空字符串数组
 * - schema 可选，默认 {}；值只能是 'string' | 'number' | 'boolean' | 'object' | 'array'
 * - handler 必须是函数
 * - 重复 channel 抛 RangeError；其他非法输入抛 TypeError
 * - 返回 { channels: Map<channel, spec> }，保持注册顺序
 */
export function createRegistry(specs) {
  // TODO(2)
  return { channels: new Map() };
}

/**
 * TODO(3)：判断某个发送者能否调用某个通道。
 * - 通道不存在 -> false
 * - sender 不是非空字符串 -> false
 * - allow === '*' -> true
 * - 否则 allow 包含 sender 才为 true
 */
export function authorize(registry, sender, channel) {
  // TODO(3)
  return false;
}

/**
 * TODO(4)：按发送者列出可调用的通道（注册顺序）。
 * - 非法 registry / sender 返回 []
 * - 只返回 authorize 为 true 的 channel
 */
export function listChannelsFor(registry, sender) {
  // TODO(4)
  return [];
}

/**
 * TODO(5)：IPC 消息总入口。
 * 校验顺序：
 *   1. message 是普通对象，id / channel / sender 为非空字符串
 *   2. channel 形如 'domain:action'，否则 INVALID_MESSAGE
 *   3. 必须显式携带 payload 字段，否则 INVALID_MESSAGE
 *   4. channel 未注册 -> CHANNEL_NOT_FOUND
 *   5. 发送者不在 allow 中 -> FORBIDDEN
 *   6. payload 不可序列化 -> INVALID_PAYLOAD
 *   7. schema 校验失败（缺字段 / 类型不符）-> INVALID_PAYLOAD
 *   8. 执行 handler；抛错 -> HANDLER_ERROR（包含原始 message）
 * 成功：{ ok:true, id, channel, data: handler 返回值 }
 * 失败：{ ok:false, id, channel, code, message }，任何情况都不向外抛异常
 */
export function handleMessage(registry, message) {
  // TODO(5)
  return {
    ok: false,
    id: null,
    channel: null,
    code: 'NOT_IMPLEMENTED',
    message: 'TODO(5): handleMessage not implemented',
  };
}
