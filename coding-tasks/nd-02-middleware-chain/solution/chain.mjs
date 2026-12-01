// 参考答案：StarMall 中间件链路模拟（Koa 洋葱 + Express 线性 + 鉴权顺序审计）
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

function assertMiddleware(fn, label) {
  if (typeof fn !== 'function') {
    throw new TypeError(`${label} must be a function`);
  }
}

export function composeOnion(middlewares) {
  if (!Array.isArray(middlewares)) {
    throw new TypeError('middlewares must be an array');
  }
  middlewares.forEach((fn, i) => assertMiddleware(fn, `middlewares[${i}]`));

  return function dispatch(ctx, downstream) {
    let lastIndex = -1;

    function run(i) {
      // 同一个中间件里第二次调用 next()：拒绝，防止下游执行两次
      if (i <= lastIndex) {
        return Promise.reject(new Error('next() called multiple times'));
      }
      lastIndex = i;

      const fn = i === middlewares.length ? downstream : middlewares[i];
      if (!fn) return Promise.resolve();

      try {
        return Promise.resolve(fn(ctx, () => run(i + 1)));
      } catch (error) {
        return Promise.reject(error);
      }
    }

    return run(0);
  };
}

export function createExpressApp() {
  const stack = [];
  const app = {};

  app.use = (fn) => {
    assertMiddleware(fn, 'use(fn)');
    stack.push({ kind: 'normal', fn });
    return app;
  };

  app.useError = (fn) => {
    assertMiddleware(fn, 'useError(fn)');
    stack.push({ kind: 'error', fn });
    return app;
  };

  app.handle = async (ctx = {}) => {
    const state = { log: [], body: undefined, status: 404, error: null, ...ctx };

    await new Promise((resolve) => {
      const step = (i, err) => {
        if (i >= stack.length) {
          if (err) {
            state.error = err;
            state.status = 500;
          }
          resolve();
          return;
        }

        const layer = stack[i];

        // 错误通道：跳过普通中间件，只交给错误中间件
        if (err) {
          if (layer.kind !== 'error') {
            step(i + 1, err);
            return;
          }
          let called = false;
          const next = (nextErr) => {
            called = true;
            step(i + 1, nextErr ?? null);
          };
          let ret;
          try {
            ret = layer.fn(err, state, next);
          } catch (thrown) {
            step(i + 1, thrown);
            return;
          }
          Promise.resolve(ret).then(
            () => {
              if (!called) resolve();
            },
            (thrown) => {
              if (!called) step(i + 1, thrown);
            },
          );
          return;
        }

        // 正常通道：跳过错误中间件
        if (layer.kind === 'error') {
          step(i + 1, null);
          return;
        }

        let called = false;
        const next = (nextErr) => {
          called = true;
          step(i + 1, nextErr ?? null);
        };
        let ret;
        try {
          ret = layer.fn(state, next);
        } catch (thrown) {
          step(i + 1, thrown);
          return;
        }
        Promise.resolve(ret).then(
          () => {
            if (!called) resolve();
          },
          (thrown) => {
            if (!called) step(i + 1, thrown);
          },
        );
      };

      step(0, null);
    });

    return state;
  };

  return app;
}

function coversPath(protects, path) {
  if (protects === undefined || protects === null) return true;
  const list = Array.isArray(protects) ? protects : [protects];
  return list.some((prefix) => {
    if (prefix === '/') return true;
    return path === prefix || path.startsWith(`${prefix.replace(/\/$/, '')}/`);
  });
}

export function auditAuthOrder(registrations) {
  if (!Array.isArray(registrations)) {
    throw new TypeError('registrations must be an array');
  }

  const seenGuards = [];
  const violations = [];

  for (const entry of registrations) {
    if (!entry || typeof entry !== 'object') {
      throw new TypeError('registration must be an object');
    }
    if (entry.kind === 'guard') {
      seenGuards.push(entry);
      continue;
    }
    if (entry.kind !== 'route') {
      throw new TypeError(`unknown registration kind: ${entry.kind}`);
    }

    const needs = entry.needs ?? [];
    const missing = needs.filter(
      (name) => !seenGuards.some((guard) => guard.name === name && coversPath(guard.protects, entry.path)),
    );

    if (missing.length > 0) {
      violations.push({ route: entry.name ?? entry.path, path: entry.path, missing });
    }
  }

  return violations;
}
