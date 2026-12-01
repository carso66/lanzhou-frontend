// 参考答案：StarMall 迷你响应式引擎 + keyed 虚拟 DOM diff
let activeEffect = null;
const targetMap = new WeakMap();

function cleanupEffect(effectFn) {
  for (const dep of effectFn.deps) dep.delete(effectFn);
  effectFn.deps.length = 0;
}

function track(target, key) {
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

function trigger(target, key) {
  const depsMap = targetMap.get(target);
  if (!depsMap) return;
  const dep = depsMap.get(key);
  if (!dep) return;

  for (const effectFn of [...dep]) {
    if (effectFn.scheduler) effectFn.scheduler();
    else effectFn();
  }
}

function createEffect(fn, options = {}) {
  const effectFn = () => {
    if (!effectFn.active) return undefined;
    if (effectFn === activeEffect) return undefined;
    cleanupEffect(effectFn);
    const previous = activeEffect;
    activeEffect = effectFn;
    try {
      return fn();
    } finally {
      activeEffect = previous;
    }
  };

  effectFn.deps = [];
  effectFn.scheduler = options.scheduler;
  effectFn.active = true;
  if (!options.lazy) effectFn();
  return effectFn;
}

export function reactive(initial) {
  if (initial === null || typeof initial !== 'object' || Array.isArray(initial)) {
    throw new TypeError('reactive() expects a plain object');
  }

  return new Proxy(initial, {
    get(target, key, receiver) {
      if (typeof key === 'string') track(target, key);
      return Reflect.get(target, key, receiver);
    },
    set(target, key, value, receiver) {
      if (typeof key !== 'string') return Reflect.set(target, key, value, receiver);
      const hadKey = Object.prototype.hasOwnProperty.call(target, key);
      const oldValue = target[key];
      const ok = Reflect.set(target, key, value, receiver);
      if (ok && (!hadKey || !Object.is(oldValue, value))) trigger(target, key);
      return ok;
    },
  });
}

export function effect(fn) {
  if (typeof fn !== 'function') throw new TypeError('effect() expects a function');
  const runner = createEffect(fn);
  return function stop() {
    runner.active = false;
    cleanupEffect(runner);
  };
}

export function computed(fn) {
  if (typeof fn !== 'function') throw new TypeError('computed() expects a function');

  let dirty = true;
  let value;
  const dep = new Set();

  const notify = () => {
    for (const subscriber of [...dep]) {
      if (subscriber.scheduler) subscriber.scheduler();
      else subscriber();
    }
  };

  const runner = createEffect(fn, {
    lazy: true,
    scheduler: () => {
      if (dirty) return;
      dirty = true;
      notify();
    },
  });

  return {
    get value() {
      if (dirty) {
        value = runner();
        dirty = false;
      }
      if (activeEffect) {
        dep.add(activeEffect);
        activeEffect.deps.push(dep);
      }
      return value;
    },
  };
}

function assertNodes(nodes, name) {
  if (!Array.isArray(nodes)) throw new TypeError(`${name} must be an array`);
  const seen = new Set();
  for (const node of nodes) {
    if (node === null || typeof node !== 'object') {
      throw new TypeError(`${name} items must be objects`);
    }
    if (typeof node.key !== 'string' || node.key.length === 0) {
      throw new TypeError(`${name} items need a non-empty string key`);
    }
    if (seen.has(node.key)) throw new TypeError(`duplicate key: ${node.key}`);
    seen.add(node.key);
  }
}

export function diffKeyed(oldChildren, newChildren) {
  assertNodes(oldChildren, 'oldChildren');
  assertNodes(newChildren, 'newChildren');

  const newKeys = new Set(newChildren.map((node) => node.key));
  const patches = [];

  for (const node of oldChildren) {
    if (!newKeys.has(node.key)) patches.push({ type: 'remove', key: node.key });
  }

  const working = oldChildren.filter((node) => newKeys.has(node.key)).map((node) => node.key);

  for (let i = 0; i < newChildren.length; i += 1) {
    const node = newChildren[i];
    const key = node.key;
    if (working[i] === key) continue;

    const from = working.indexOf(key);
    if (from === -1) {
      working.splice(i, 0, key);
      patches.push({ type: 'insert', key, index: i, node });
    } else {
      working.splice(from, 1);
      working.splice(i, 0, key);
      patches.push({ type: 'move', key, from, to: i });
    }
  }

  return patches;
}

export function applyPatches(children, patches) {
  if (!Array.isArray(children)) throw new TypeError('children must be an array');
  if (!Array.isArray(patches)) throw new TypeError('patches must be an array');

  const result = children.slice();

  for (const patch of patches) {
    if (patch === null || typeof patch !== 'object') throw new TypeError('patch must be an object');

    switch (patch.type) {
      case 'remove': {
        const index = result.findIndex((node) => node.key === patch.key);
        if (index === -1) throw new Error(`remove: key not found: ${patch.key}`);
        result.splice(index, 1);
        break;
      }
      case 'insert': {
        if (!Number.isInteger(patch.index) || patch.index < 0 || patch.index > result.length) {
          throw new RangeError(`insert: invalid index: ${patch.index}`);
        }
        if (!patch.node || patch.node.key !== patch.key) {
          throw new TypeError('insert: patch.node.key must match patch.key');
        }
        result.splice(patch.index, 0, patch.node);
        break;
      }
      case 'move': {
        if (
          !Number.isInteger(patch.from) ||
          !Number.isInteger(patch.to) ||
          patch.from < 0 ||
          patch.from >= result.length ||
          patch.to < 0 ||
          patch.to > result.length
        ) {
          throw new RangeError(`move: invalid from/to: ${patch.from} -> ${patch.to}`);
        }
        if (result[patch.from].key !== patch.key) {
          throw new Error(`move: key mismatch at ${patch.from}`);
        }
        const [node] = result.splice(patch.from, 1);
        result.splice(patch.to, 0, node);
        break;
      }
      default:
        throw new TypeError(`unknown patch type: ${patch.type}`);
    }
  }

  return result;
}
