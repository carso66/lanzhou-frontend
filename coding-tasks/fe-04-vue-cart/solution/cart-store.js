// 参考答案：迷你 Vue 响应式 + StarMall 购物车 store
export let activeEffect = null;
const targetMap = new WeakMap();

export function track(target, key) {
  if (!activeEffect) return;
  let depsMap = targetMap.get(target);
  if (!depsMap) {
    depsMap = new Map();
    targetMap.set(target, depsMap);
  }
  let dep = depsMap.get(key);
  if (!dep) {
    dep = new Set();
    depsMap.set(key, dep);
  }
  if (!dep.has(activeEffect)) {
    dep.add(activeEffect);
    activeEffect.deps.push(dep);
  }
}

export function trigger(target, key) {
  const dep = targetMap.get(target)?.get(key);
  if (!dep) return;
  for (const effect of [...dep]) {
    if (effect.scheduler) effect.scheduler();
    else effect.run();
  }
}

export class ReactiveEffect {
  constructor(fn, scheduler) {
    this.fn = fn;
    this.scheduler = scheduler;
    this.deps = [];
    this.active = true;
  }

  run() {
    if (!this.active) return this.fn();
    cleanup(this);
    const prev = activeEffect;
    activeEffect = this;
    try {
      return this.fn();
    } finally {
      activeEffect = prev;
    }
  }

  stop() {
    cleanup(this);
    this.active = false;
  }
}

function cleanup(effect) {
  for (const dep of effect.deps) dep.delete(effect);
  effect.deps.length = 0;
}

const isObject = (v) => typeof v === 'object' && v !== null;
const proxyMap = new WeakMap();

export function reactive(target) {
  if (!isObject(target)) return target;
  const cached = proxyMap.get(target);
  if (cached) return cached;

  const proxy = new Proxy(target, {
    get(t, key, receiver) {
      if (typeof key === 'symbol') return Reflect.get(t, key, receiver);
      track(t, key);
      const value = Reflect.get(t, key, receiver);
      return isObject(value) ? reactive(value) : value;
    },
    set(t, key, value, receiver) {
      const oldValue = t[key];
      const ok = Reflect.set(t, key, value, receiver);
      if (!Object.is(oldValue, value)) trigger(t, key);
      // 数组索引赋值会隐式改 length，而这次 length 更新不经过 Proxy 的 set 陷阱；
      // 所以依赖 length 的 effect（push/reduce 之后要重算）必须在这里手动唤醒。
      if (Array.isArray(t) && typeof key === 'string' && /^\d+$/.test(key)) trigger(t, 'length');
      return ok;
    },
    deleteProperty(t, key) {
      const had = Object.hasOwn(t, key);
      const ok = Reflect.deleteProperty(t, key);
      if (had) trigger(t, key);
      return ok;
    },
  });

  proxyMap.set(target, proxy);
  return proxy;
}

export function computed(getter) {
  let value;
  let dirty = true;
  const self = {
    get value() {
      track(self, 'value');
      if (dirty) {
        value = effect.run();
        dirty = false;
      }
      return value;
    },
  };
  const effect = new ReactiveEffect(getter, () => {
    if (!dirty) {
      dirty = true;
      trigger(self, 'value');
    }
  });
  return self;
}

const MAX_QTY = 99;
const COUPONS = {
  SAVE10: { type: 'percent', value: 10 },
  FREESHIP: { type: 'fixed', value: 500 },
};

export function createCartStore() {
  const state = reactive({ items: [], coupon: null });

  const subtotalView = computed(() =>
    state.items.reduce((sum, it) => sum + it.priceCents * it.qty, 0),
  );
  const discountView = computed(() => {
    const coupon = COUPONS[state.coupon];
    if (!coupon) return 0;
    const subtotal = subtotalView.value;
    return coupon.type === 'percent'
      ? Math.round((subtotal * coupon.value) / 100)
      : Math.min(subtotal, coupon.value);
  });
  const totalView = computed(() => Math.max(0, subtotalView.value - discountView.value));
  const countView = computed(() => state.items.reduce((sum, it) => sum + it.qty, 0));

  const clamp = (qty) => Math.min(MAX_QTY, Math.max(1, Math.trunc(qty)));

  return {
    state,

    addItem(item) {
      if (!item || !item.id || !Number.isInteger(item.priceCents) || item.priceCents <= 0) return;
      const existing = state.items.find((it) => it.id === item.id);
      if (existing) {
        existing.qty = Math.min(MAX_QTY, existing.qty + 1);
        return;
      }
      state.items.push({
        id: item.id,
        name: item.name,
        priceCents: item.priceCents,
        qty: clamp(item.qty ?? 1),
      });
    },

    updateQty(id, qty) {
      const index = state.items.findIndex((it) => it.id === id);
      if (index < 0) return;
      if (qty <= 0) {
        state.items.splice(index, 1);
        return;
      }
      state.items[index].qty = clamp(qty);
    },

    removeItem(id) {
      const index = state.items.findIndex((it) => it.id === id);
      if (index >= 0) state.items.splice(index, 1);
    },

    applyCoupon(code) {
      if (code === null || code === undefined) {
        state.coupon = null;
        return;
      }
      if (COUPONS[code]) state.coupon = code;
    },

    get subtotal() {
      return subtotalView.value;
    },
    get discount() {
      return discountView.value;
    },
    get total() {
      return totalView.value;
    },
    get count() {
      return countView.value;
    },
  };
}
