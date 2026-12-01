// StarMall 购物车：迷你响应式引擎 + 虚拟 DOM 列表 diff（前端第二篇练习）
// 运行测试：npm test（只用 Node 内置 node:test，零依赖、断网可跑）
//
// 目标：亲手实现框架最核心的两块机制。
//   1) 响应式：Proxy 拦截读写 -> 收集依赖 -> 数据变化时精确重跑 effect；
//   2) 虚拟 DOM：按 key 比较新旧列表，产出 remove / insert / move 补丁。
//
// 本实现是教学版：reactive 只处理第一层对象，不做深层代理、不做数组方法重写。
// 依赖收集所需的模块级状态可以复用下面两个变量，也可以自己重新设计。

let activeEffect = null;
const targetMap = new WeakMap();

/**
 * TODO(1)：把普通对象变成响应式对象（浅层）。
 * - initial 必须是普通对象（null / 数组 / 原始值抛 TypeError）
 * - get：返回 Reflect.get 的值；若当前有 activeEffect，登记 target -> key 的依赖
 * - set：用 Reflect.set 写回；值没变（Object.is）不触发；值变化时通知该 key 的 effect
 * - 只在字符串 key 上收集/触发依赖即可
 * - 返回 Proxy
 */
export function reactive(initial) {
  // TODO(1)
  throw new Error('TODO(1): reactive 尚未实现');
}

/**
 * TODO(2)：注册一个副作用函数。
 * - fn 不是函数抛 TypeError
 * - 立即执行一次；执行期间被读到的 key 成为它的依赖
 * - 依赖变化时同步重跑；重跑前必须先清理旧依赖（否则条件分支会留下幽灵依赖）
 * - 返回 stop()：停止响应，之后再改数据也不执行
 * 提示：每个 effect 需要一个 deps 数组记录自己进过哪些 Set；
 *       触发时先复制 Set 再遍历，避免执行中增删导致漏跑。
 */
export function effect(fn) {
  // TODO(2)
  throw new Error('TODO(2): effect 尚未实现');
}

/**
 * TODO(3)：惰性 computed。
 * - fn 不是函数抛 TypeError
 * - 返回 { get value() }；第一次读 .value 才执行 fn（惰性）
 * - 依赖不变时重复读 .value 只用缓存，不重复执行 fn
 * - 依赖变化后不立即重算；下一次读 .value 才重算（脏标记）
 * - 在 effect 里读 computed.value 时，computed 变化要能让该 effect 重跑
 * - computed 可以套 computed
 */
export function computed(fn) {
  // TODO(3)
  throw new Error('TODO(3): computed 尚未实现');
}

/**
 * TODO(4)：按 key 比较两个虚拟列表，产出结构补丁。
 * 节点形如 { key: 'sku-1', ...任意业务字段 }；key 必须是非空字符串且在同一数组内唯一，
 * 否则抛 TypeError。本函数只做结构 diff，不比较/更新节点属性。
 *
 * 补丁格式（按这个顺序返回）：
 *   { type: 'remove', key }
 *   { type: 'insert', key, index, node }   // node 是新列表里的节点对象
 *   { type: 'move', key, from, to }        // from/to 是「删除完成后」的工作数组下标
 *
 * 算法：
 * 1. 先为「新列表里不存在」的旧节点产出 remove（旧列表顺序）
 * 2. working = 保留下来的旧 key 顺序
 * 3. 从左到右遍历新列表：位置已对上就跳过；否则在 working 中找 key：
 *    找不到 -> 在当前位置 insert 并插入 working；
 *    找到   -> 从原位置删掉、插到当前位置，产出 move
 * 结果要能按顺序喂给 applyPatches 得到新列表。
 */
export function diffKeyed(oldChildren, newChildren) {
  // TODO(4)
  throw new Error('TODO(4): diffKeyed 尚未实现');
}

/**
 * TODO(5)：把 diffKeyed 的补丁应用到一个列表上，返回新数组（不修改入参）。
 * - children / patches 不是数组抛 TypeError
 * - remove：按 key 查找；找不到抛 Error
 * - insert：index 必须是 0..length 的整数，patch.node.key 必须等于 patch.key
 * - move：from/to 必须是合法下标，且当前 from 位置的 key 必须等于 patch.key
 * - 未知 type 抛 TypeError
 */
export function applyPatches(children, patches) {
  // TODO(5)
  throw new Error('TODO(5): applyPatches 尚未实现');
}
