import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  composeOnion,
  createExpressApp,
  auditAuthOrder,
  HttpError,
} from '../src/chain.mjs';

const onionLog = (trace, name) =>
  async function middleware(ctx, next) {
    trace.push(`${name}:in`);
    await next();
    trace.push(`${name}:out`);
  };

test('洋葱：进入正序、返回逆序', async () => {
  const trace = [];
  const dispatch = composeOnion([
    onionLog(trace, 'A'),
    onionLog(trace, 'B'),
    onionLog(trace, 'C'),
  ]);
  await dispatch({});
  assert.deepEqual(trace, ['A:in', 'B:in', 'C:in', 'C:out', 'B:out', 'A:out']);
});

test('洋葱：不调用 next 就短路，后续中间件不执行', async () => {
  const trace = [];
  const dispatch = composeOnion([
    async (ctx, next) => {
      trace.push('first');
      ctx.status = 401;
    },
    onionLog(trace, 'never'),
  ]);
  const ctx = {};
  await dispatch(ctx);
  assert.deepEqual(trace, ['first']);
  assert.equal(ctx.status, 401);
});

test('洋葱：同一层重复调用 next 会 reject', async () => {
  const dispatch = composeOnion([
    async (ctx, next) => {
      await next();
      await next();
    },
  ]);
  await assert.rejects(() => dispatch({}), /next\(\) called multiple times/);
});

test('洋葱：下游异常向上一层冒泡，可被上游 catch', async () => {
  const trace = [];
  const dispatch = composeOnion([
    async (ctx, next) => {
      try {
        await next();
      } catch (error) {
        trace.push(`caught:${error.message}`);
        ctx.status = 500;
      }
    },
    async () => {
      throw new HttpError(500, '商品服务超时');
    },
  ]);
  const ctx = {};
  await dispatch(ctx);
  assert.deepEqual(trace, ['caught:商品服务超时']);
  assert.equal(ctx.status, 500);
});

test('洋葱：同步抛错也会变成 rejection，且上游能读到下游写入的 ctx', async () => {
  const dispatch = composeOnion([
    async (ctx, next) => {
      await next();
      assert.equal(ctx.body, 'ok');
    },
    async () => {
      throw new HttpError(400, 'bad request');
    },
  ]);
  await assert.rejects(() => dispatch({}), /bad request/);

  const trace = [];
  const echo = composeOnion([
    async (ctx, next) => {
      await next();
      trace.push(`after:${ctx.body}`);
    },
    async (ctx) => {
      ctx.body = 'ok';
    },
  ]);
  await echo({});
  assert.deepEqual(trace, ['after:ok']);
});

test('express：按注册顺序执行，默认 404', async () => {
  const app = createExpressApp();
  const log = [];
  app.use((ctx, next) => {
    log.push('a');
    next();
  });
  app.use(async (ctx, next) => {
    log.push('b');
    await next();
  });

  const res = await app.handle({ log });
  assert.deepEqual(log, ['a', 'b']);
  assert.equal(res.status, 404);
  assert.equal(res.error, null);
});

test('express：next(err) 跳过普通中间件，交给错误中间件', async () => {
  const app = createExpressApp();
  const log = [];
  app.use((ctx, next) => {
    log.push('normal');
    next(new HttpError(500, 'db down'));
  });
  app.use((ctx, next) => {
    log.push('skipped');
    next();
  });
  app.useError((err, ctx, next) => {
    log.push(`error:${err.message}`);
    ctx.status = 503;
  });

  const res = await app.handle({ log });
  assert.deepEqual(log, ['normal', 'error:db down']);
  assert.equal(res.status, 503);
  assert.equal(res.error, null);
});

test('express：错误中间件调用 next() 后恢复普通链路', async () => {
  const app = createExpressApp();
  const log = [];
  app.use(() => {
    throw new HttpError(500, 'down');
  });
  app.useError((err, ctx, next) => {
    log.push('recover');
    ctx.status = 200;
    next();
  });
  app.use((ctx, next) => {
    log.push('after');
    next();
  });

  const res = await app.handle({ log });
  assert.deepEqual(log, ['recover', 'after']);
  assert.equal(res.status, 200);
});

test('express：注册在出错点之前的错误中间件接不到这个错误', async () => {
  const app = createExpressApp();
  const log = [];
  app.useError((err, ctx, next) => {
    log.push('early-handler');
    next();
  });
  app.use((ctx, next) => {
    next(new HttpError(500, 'late failure'));
  });

  const res = await app.handle({ log });
  assert.deepEqual(log, []);
  assert.equal(res.status, 500);
  assert.equal(res.error.message, 'late failure');
});

test('express：不调用 next 视为短路；异步抛错也能冒泡', async () => {
  const app = createExpressApp();
  const log = [];
  app.use((ctx) => {
    ctx.status = 204;
    log.push('end');
  });
  app.use(() => {
    log.push('never');
  });
  let res = await app.handle({ log });
  assert.deepEqual(log, ['end']);
  assert.equal(res.status, 204);

  const app2 = createExpressApp();
  app2.use(async () => {
    throw new HttpError(500, 'async boom');
  });
  res = await app2.handle();
  assert.equal(res.status, 500);
  assert.equal(res.error.message, 'async boom');
});

test('审计：守卫在路由之前注册、且前缀覆盖时没有违规', () => {
  const violations = auditAuthOrder([
    { kind: 'guard', name: 'auth', protects: ['/admin', '/orders'] },
    { kind: 'guard', name: 'csrf', protects: ['/admin'] },
    { kind: 'route', name: 'GET /admin/users', path: '/admin/users', needs: ['auth', 'csrf'] },
    { kind: 'route', name: 'GET /catalog', path: '/catalog', needs: [] },
  ]);
  assert.deepEqual(violations, []);
});

test('审计：路由先注册、守卫后注册会被判定为绕过', () => {
  const violations = auditAuthOrder([
    { kind: 'route', name: 'PATCH /admin/price', path: '/admin/price', needs: ['auth'] },
    { kind: 'guard', name: 'auth', protects: ['/admin'] },
  ]);
  assert.deepEqual(violations, [
    { route: 'PATCH /admin/price', path: '/admin/price', missing: ['auth'] },
  ]);
});

test('审计：前缀不匹配、只覆盖部分守卫、未知 kind', () => {
  const violations = auditAuthOrder([
    { kind: 'guard', name: 'auth', protects: ['/orders'] },
    { kind: 'guard', name: 'admin', protects: ['/admin'] },
    { kind: 'route', name: 'GET /admin/users', path: '/admin/users', needs: ['auth', 'admin'] },
    { kind: 'route', name: 'GET /administrator', path: '/administrator', needs: ['admin'] },
  ]);
  assert.deepEqual(violations, [
    { route: 'GET /admin/users', path: '/admin/users', missing: ['auth'] },
    { route: 'GET /administrator', path: '/administrator', missing: ['admin'] },
  ]);

  assert.throws(() => auditAuthOrder([{ kind: 'socket' }]), TypeError);
});
