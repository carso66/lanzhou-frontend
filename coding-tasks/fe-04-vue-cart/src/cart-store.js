// StarMall 购物车（Vue 3 响应式思路练习，无需安装 Vue）
//
// 目标：亲手实现一个 80 行左右的「迷你响应式」：
//   reactive(obj)  -> Proxy 收集依赖 / 触发更新
//   computed(fn)   -> 惰性求值 + 依赖变化后失效
// 然后基于它写一个购物车 store：直接修改 state，派生数据靠 computed 自动更新。
//
// 只允许使用标准 JS（Proxy / WeakMap / Set）。所有 TODO 见下方。

// TODO(1)：实现依赖收集的三个基础设施。
// - activeEffect：当前正在执行的 effect
// - track(target, key)：把 activeEffect 记录到 target[key] 的依赖集合
// - trigger(target, key)：取出 target[key] 的所有 effect 并执行
//   若 effect 带 scheduler，则调用 scheduler()，否则调用 effect.run()
// 提示：targetMap 用 WeakMap<target, Map<key, Set<effect>>>。
export let activeEffect = null;
const targetMap = new WeakMap();

export function track(target, key) {
  // TODO(1)
}

export function trigger(target, key) {
  // TODO(1)
}

export class ReactiveEffect {
  constructor(fn, scheduler) {
    this.fn = fn;
    this.scheduler = scheduler;
    this.deps = [];
    this.active = true;
  }

  // TODO(2)：执行 effect。
  // - 执行前先清理旧依赖（cleanup），避免条件分支导致依赖残留
  // - 把 activeEffect 指向自己，执行 fn，结束后恢复为 null（用 try/finally）
  // - 返回 fn 的返回值
  run() {
    // TODO(2)
    return this.fn();
  }

  stop() {
    // TODO(2)：清理依赖并标记 inactive
  }
}

function cleanup(effect) {
  for (const dep of effect.deps) dep.delete(effect);
  effect.deps.length = 0;
}

const isObject = (v) => typeof v === 'object' && v !== null;
const proxyMap = new WeakMap();

// TODO(3)：实现 reactive。
// - 对象才代理，原始值原样返回；同一个原始对象要返回同一个 proxy（proxyMap 缓存）
// - get：track(target, key)；返回值若是对象，递归 reactive 后再返回
// - set：用 Reflect.set 写入；只有当新旧值不同（Object.is 不相等）才 trigger
// - 数组特例：state.list.push(x) 会先写索引、再隐式改 length，而后一步不经过 set 陷阱。
//   所以当 target 是数组且 key 是数字字符串时，写完要额外 trigger(target, 'length')，
//   否则依赖 length 的 effect 不会重跑（测试里「push 后应重新执行」就是这一条）。
export function reactive(target) {
  // TODO(3)
  return target;
}

// TODO(4)：实现 computed。
// - 返回 { get value() {...} }
// - 第一次读取（或依赖变化后第一次读取）才执行 getter，其余读缓存（dirty 标记）
// - 读取 value 时也要 track 外层 effect，这样 computed 可以参与链式依赖
// - getter 依赖变化时：把 dirty 置 true，并 trigger 自身的 'value'
export function computed(getter) {
  // TODO(4)
  return {
    get value() {
      return getter();
    },
  };
}

const MAX_QTY = 99;

/**
 * TODO(5)：购物车 store。state 是 reactive 的，方法直接原地修改 state。
 * - addItem({ id, name, priceCents })：同 id 合并数量并封顶 MAX_QTY，非法入参忽略
 * - updateQty(id, qty)：qty <= 0 删除；否则夹在 1..MAX_QTY；id 不存在忽略
 * - removeItem(id)
 * - applyCoupon(code)：只接受 'SAVE10' | 'FREESHIP'，传 null 清空
 * - subtotal / discount / total / count：用 computed 实现，通过 getter 暴露
 *   SAVE10 = 打 9 折（Math.round），FREESHIP = 减 500 分，均不超过小计
 */
export function createCartStore() {
  const state = reactive({ items: [], coupon: null });

  return {
    state,
    addItem(item) {
      // TODO(5)
    },
    updateQty(id, qty) {
      // TODO(5)
    },
    removeItem(id) {
      // TODO(5)
    },
    applyCoupon(code) {
      // TODO(5)
    },
    get subtotal() {
      // TODO(5)
      return 0;
    },
    get discount() {
      // TODO(5)
      return 0;
    },
    get total() {
      // TODO(5)
      return 0;
    },
    get count() {
      // TODO(5)
      return 0;
    },
  };
}
