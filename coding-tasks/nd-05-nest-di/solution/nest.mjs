// 参考答案：StarMall NestJS 模块依赖图 + DI 容器 + 五层切面执行链
//
// 不安装 @nestjs/*，用纯对象模拟：
//   1. resolveModuleOrder：模块依赖图拓扑排序，检测循环依赖与未知模块；
//   2. collectProviders：计算每个模块「自己提供 + 从直接 import 拿到」的可见 provider；
//   3. createContainer：按依赖递归实例化，模块内单例，检测 provider 循环依赖；
//   4. runNestPipeline：中间件 → 守卫 → 拦截器 → 管道 → 处理器 → 拦截器 → 过滤器。

export class DiError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DiError';
  }
}

export class ForbiddenError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ForbiddenError';
    this.status = 403;
  }
}

function assertModule(module) {
  if (!module || typeof module !== 'object') throw new DiError('module must be an object');
  if (typeof module.name !== 'string' || module.name.length === 0) {
    throw new DiError('module.name must be a non-empty string');
  }
  if (module.imports !== undefined && !Array.isArray(module.imports)) {
    throw new DiError(`module "${module.name}" imports must be an array`);
  }
  if (module.providers !== undefined && (typeof module.providers !== 'object' || module.providers === null)) {
    throw new DiError(`module "${module.name}" providers must be an object`);
  }
  if (module.exports !== undefined && !Array.isArray(module.exports)) {
    throw new DiError(`module "${module.name}" exports must be an array`);
  }
}

const ownProviders = (module) => module.providers ?? {};
const importsOf = (module) => module.imports ?? [];
const exportsOf = (module) => module.exports ?? [];

export function resolveModuleOrder(modules) {
  if (!Array.isArray(modules)) throw new DiError('modules must be an array');
  modules.forEach(assertModule);

  const byName = new Map();
  for (const module of modules) {
    if (byName.has(module.name)) {
      throw new DiError(`duplicate module name: ${module.name}`);
    }
    byName.set(module.name, module);
  }

  for (const module of modules) {
    for (const dep of importsOf(module)) {
      if (!byName.has(dep)) {
        throw new DiError(`unknown module "${dep}" imported by "${module.name}"`);
      }
    }
  }

  const state = new Map(); // 0 未访问 / 1 访问中 / 2 已完成
  const stack = [];
  const order = [];

  const visit = (name) => {
    const current = state.get(name) ?? 0;
    if (current === 2) return;
    if (current === 1) {
      const start = stack.indexOf(name);
      const cycle = [...stack.slice(start), name].join(' -> ');
      throw new DiError(`circular module dependency: ${cycle}`);
    }

    state.set(name, 1);
    stack.push(name);
    for (const dep of importsOf(byName.get(name))) visit(dep);
    stack.pop();
    state.set(name, 2);
    order.push(name);
  };

  for (const module of modules) visit(module.name);
  return order;
}

export function collectProviders(modules) {
  const order = resolveModuleOrder(modules);
  const byName = new Map(modules.map((m) => [m.name, m]));

  // 先校验 exports 与 provider 结构
  for (const module of modules) {
    for (const [token, provider] of Object.entries(ownProviders(module))) {
      if (!provider || typeof provider.create !== 'function') {
        throw new DiError(`provider "${token}" in "${module.name}" must have a create() function`);
      }
      if (provider.deps !== undefined && !Array.isArray(provider.deps)) {
        throw new DiError(`provider "${token}" deps must be an array`);
      }
    }
    for (const token of exportsOf(module)) {
      if (!(token in ownProviders(module))) {
        throw new DiError(`module "${module.name}" exports unknown provider "${token}"`);
      }
    }
  }

  const collected = new Map();
  for (const name of order) {
    const module = byName.get(name);
    const own = new Map(Object.entries(ownProviders(module)));
    const visible = new Map(own);

    for (const depName of importsOf(module)) {
      const depModule = byName.get(depName);
      for (const token of exportsOf(depModule)) {
        visible.set(token, ownProviders(depModule)[token]);
      }
    }

    collected.set(name, { own, visible });
  }

  return collected;
}

export function createContainer(modules) {
  const collected = collectProviders(modules);
  const byName = new Map(modules.map((m) => [m.name, m]));
  const instances = new Map();
  const trace = [];
  const resolving = [];

  function findProvider(moduleName, token) {
    const own = collected.get(moduleName).own;
    if (own.has(token)) return { module: moduleName, provider: own.get(token) };

    const module = byName.get(moduleName);
    for (const depName of importsOf(module)) {
      const depModule = byName.get(depName);
      if (exportsOf(depModule).includes(token) && token in ownProviders(depModule)) {
        return { module: depName, provider: ownProviders(depModule)[token] };
      }
    }
    return null;
  }

  function resolve(moduleName, token) {
    const found = findProvider(moduleName, token);
    if (!found) {
      throw new DiError(`provider "${token}" is not available in module "${moduleName}"`);
    }

    const key = `${found.module}:${token}`;
    if (instances.has(key)) return instances.get(key);

    if (resolving.includes(key)) {
      const start = resolving.indexOf(key);
      const cycle = [...resolving.slice(start), key].join(' -> ');
      throw new DiError(`circular provider dependency: ${cycle}`);
    }

    resolving.push(key);
    const deps = (found.provider.deps ?? []).map((dep) => resolve(found.module, dep));
    const instance = found.provider.create(...deps);
    resolving.pop();

    instances.set(key, instance);
    trace.push(key);
    return instance;
  }

  return {
    get(moduleName, token) {
      if (!byName.has(moduleName)) throw new DiError(`unknown module: ${moduleName}`);
      return resolve(moduleName, token);
    },
    trace() {
      return [...trace];
    },
    has(moduleName, token) {
      return Boolean(findProvider(moduleName, token));
    },
  };
}

export async function runNestPipeline(spec = {}, ctx = {}) {
  if (!spec || typeof spec !== 'object') throw new TypeError('spec must be an object');

  const middleware = spec.middleware ?? [];
  const guards = spec.guards ?? [];
  const interceptors = spec.interceptors ?? [];
  const pipes = spec.pipes ?? [];
  const handler = spec.handler;
  const filter = spec.filter;

  if (typeof handler !== 'function') throw new TypeError('handler must be a function');
  for (const stage of [middleware, guards, interceptors, pipes]) {
    if (!Array.isArray(stage)) throw new TypeError('pipeline stages must be arrays');
  }

  const trace = Array.isArray(ctx.trace) ? ctx.trace : [];
  ctx.trace = trace;
  let finalResult;

  async function runHandlerStage() {
    for (const guard of guards) {
      trace.push(`guard:${guard.name}`);
      if (!(await guard.canActivate(ctx))) {
        throw new ForbiddenError(`guard "${guard.name}" rejected the request`);
      }
    }

    const afterCallbacks = [];
    for (const interceptor of interceptors) {
      trace.push(`interceptor:${interceptor.name}:before`);
      if (interceptor.before) await interceptor.before(ctx);
      afterCallbacks.push(interceptor);
    }

    let value = ctx.params;
    for (const pipe of pipes) {
      trace.push(`pipe:${pipe.name}`);
      value = await pipe.transform(value, ctx);
    }

    trace.push('handler');
    let result = await handler(value, ctx);

    for (let i = afterCallbacks.length - 1; i >= 0; i -= 1) {
      const interceptor = afterCallbacks[i];
      trace.push(`interceptor:${interceptor.name}:after`);
      if (interceptor.after) {
        const replaced = await interceptor.after(ctx, result);
        if (replaced !== undefined) result = replaced;
      }
    }

    finalResult = result;
    return result;
  }

  let lastIndex = -1;
  const dispatch = (index) => {
    if (index <= lastIndex) {
      return Promise.reject(new Error('next() called multiple times'));
    }
    lastIndex = index;

    if (index === middleware.length) return runHandlerStage();

    const layer = middleware[index];
    trace.push(`mw:${layer.name}`);
    try {
      return Promise.resolve(layer.use(ctx, () => dispatch(index + 1)));
    } catch (error) {
      return Promise.reject(error);
    }
  };

  try {
    await dispatch(0);
    return finalResult;
  } catch (error) {
    if (typeof filter !== 'function') throw error;
    trace.push('filter');
    const handled = await filter(error, ctx);
    if (handled === undefined) throw error;
    return handled;
  }
}
