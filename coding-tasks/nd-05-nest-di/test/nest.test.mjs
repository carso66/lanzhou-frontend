import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveModuleOrder,
  collectProviders,
  createContainer,
  runNestPipeline,
  DiError,
  ForbiddenError,
} from '../src/nest.mjs';

const modules = () => [
  {
    name: 'ConfigModule',
    imports: [],
    providers: { CONFIG: { deps: [], create: () => ({ env: 'test' }) } },
    exports: ['CONFIG'],
  },
  {
    name: 'DbModule',
    imports: ['ConfigModule'],
    providers: { DB: { deps: ['CONFIG'], create: (config) => ({ config }) } },
    exports: ['DB'],
  },
  {
    name: 'OrderModule',
    imports: ['DbModule'],
    providers: {
      ORDER_REPO: { deps: ['DB'], create: (db) => ({ db }) },
      ORDER_SERVICE: { deps: ['ORDER_REPO'], create: (repo) => ({ repo }) },
    },
    exports: ['ORDER_SERVICE'],
  },
];

test('模块图：imports 排在被依赖模块之后，输入不被修改', () => {
  const input = modules();
  const snapshot = input.map((m) => ({ name: m.name, imports: [...m.imports], exports: [...m.exports] }));
  assert.deepEqual(resolveModuleOrder(input), ['ConfigModule', 'DbModule', 'OrderModule']);
  assert.deepEqual(
    input.map((m) => ({ name: m.name, imports: [...m.imports], exports: [...m.exports] })),
    snapshot,
  );
});

test('模块图：循环依赖报错并带出完整环路', () => {
  assert.throws(
    () => resolveModuleOrder([
      { name: 'A', imports: ['B'] },
      { name: 'B', imports: ['C'] },
      { name: 'C', imports: ['A'] },
    ]),
    /circular module dependency: A -> B -> C -> A/,
  );
});

test('模块图：未知 import 与重名模块都被拒绝', () => {
  assert.throws(
    () => resolveModuleOrder([{ name: 'A', imports: ['Ghost'] }]),
    /unknown module "Ghost" imported by "A"/,
  );
  assert.throws(
    () => resolveModuleOrder([{ name: 'A' }, { name: 'A' }]),
    /duplicate module name: A/,
  );
});

test('provider 可见性：只拿到直接 import 的 export，拿不到传递依赖', () => {
  const collected = collectProviders(modules());

  assert.deepEqual([...collected.get('OrderModule').visible.keys()].sort(), [
    'DB',
    'ORDER_REPO',
    'ORDER_SERVICE',
  ]);
  assert.equal(collected.get('OrderModule').visible.has('CONFIG'), false, 'CONFIG 不向上透传');
  assert.equal(collected.get('DbModule').visible.has('CONFIG'), true);

  assert.throws(
    () => collectProviders([
      { name: 'Bad', providers: { A: { create: () => 1 } }, exports: ['MISSING'] },
    ]),
    /exports unknown provider "MISSING"/,
  );
});

test('容器：按依赖顺序实例化，模块内单例', () => {
  const container = createContainer(modules());
  const service = container.get('OrderModule', 'ORDER_SERVICE');

  assert.deepEqual(container.trace(), [
    'ConfigModule:CONFIG',
    'DbModule:DB',
    'OrderModule:ORDER_REPO',
    'OrderModule:ORDER_SERVICE',
  ]);
  assert.equal(service.repo.db.config.env, 'test');
  assert.equal(container.get('OrderModule', 'ORDER_SERVICE'), service, '默认单例');
  assert.equal(container.trace().length, 4);
});

test('容器：使用未导出的 provider 会被拒绝', () => {
  const withApi = [
    ...modules(),
    {
      name: 'ApiModule',
      imports: ['OrderModule'],
      providers: { API: { deps: ['ORDER_REPO'], create: (repo) => ({ repo }) } },
    },
  ];
  const container = createContainer(withApi);
  assert.throws(
    () => container.get('ApiModule', 'API'),
    /provider "ORDER_REPO" is not available in module "ApiModule"/,
  );

  const ok = createContainer([
    ...modules(),
    {
      name: 'ApiModule',
      imports: ['OrderModule'],
      providers: { API: { deps: ['ORDER_SERVICE'], create: (service) => ({ service }) } },
    },
  ]);
  assert.equal(ok.get('ApiModule', 'API').service.repo.db.config.env, 'test');
});

test('容器：provider 之间的循环依赖会报错', () => {
  const container = createContainer([
    {
      name: 'LoopModule',
      providers: {
        A: { deps: ['B'], create: (b) => ({ b }) },
        B: { deps: ['A'], create: (a) => ({ a }) },
      },
    },
  ]);
  assert.throws(
    () => container.get('LoopModule', 'A'),
    /circular provider dependency: LoopModule:A -> LoopModule:B -> LoopModule:A/,
  );
});

test('五层切面：中间件 -> 守卫 -> 拦截器 -> 管道 -> 处理器 -> 拦截器逆序', async () => {
  const trace = [];
  const ctx = { trace, params: { price: '9.9' } };

  const result = await runNestPipeline(
    {
      middleware: [
        {
          name: 'logger',
          use: async (innerCtx, next) => {
            trace.push('logger:in');
            await next();
            trace.push('logger:out');
          },
        },
        { name: 'requestId', use: (innerCtx, next) => next() },
      ],
      guards: [{ name: 'roles', canActivate: () => true }],
      interceptors: [
        { name: 'timing', before: () => {}, after: (innerCtx, value) => value },
        { name: 'cache', before: () => {}, after: () => 'cached-response' },
      ],
      pipes: [{ name: 'price', transform: (params) => ({ ...params, price: Number(params.price) }) }],
      handler: (params) => `price=${params.price}`,
      filter: () => 'fallback',
    },
    ctx,
  );

  assert.deepEqual(trace, [
    'mw:logger',
    'logger:in',
    'mw:requestId',
    'guard:roles',
    'interceptor:timing:before',
    'interceptor:cache:before',
    'pipe:price',
    'handler',
    'interceptor:cache:after',
    'interceptor:timing:after',
    'logger:out',
  ]);
  assert.equal(result, 'cached-response');
});

test('守卫返回 false：抛 ForbiddenError，处理器与拦截器都不执行', async () => {
  const trace = [];
  let handlerCalled = false;

  await assert.rejects(
    () => runNestPipeline(
      {
        guards: [{ name: 'admin', canActivate: () => false }],
        interceptors: [{ name: 'timing', before: () => trace.push('should-not-run') }],
        handler: () => {
          handlerCalled = true;
        },
      },
      { trace },
    ),
    (error) => error instanceof ForbiddenError && /admin/.test(error.message),
  );

  assert.equal(handlerCalled, false);
  assert.deepEqual(trace, ['guard:admin']);
});

test('异常过滤器：接住守卫错误并返回降级响应', async () => {
  const trace = [];
  const result = await runNestPipeline(
    {
      guards: [{ name: 'admin', canActivate: () => false }],
      handler: () => 'never',
      filter: (error, ctx) => ({ status: error.status, message: error.message, traceLength: ctx.trace.length }),
    },
    { trace },
  );

  assert.deepEqual(trace, ['guard:admin', 'filter']);
  assert.equal(result.status, 403);
  assert.match(result.message, /admin/);
});

test('管道按顺序转换参数；中间件不调用 next 时短路', async () => {
  const seen = [];
  const result = await runNestPipeline({
    pipes: [
      { name: 'trim', transform: (params) => { seen.push('trim'); return { ...params, sku: params.sku.trim() }; } },
      { name: 'upper', transform: (params) => { seen.push('upper'); return { ...params, sku: params.sku.toUpperCase() }; } },
    ],
    handler: (params) => params.sku,
  }, { params: { sku: '  milk  ' } });

  assert.deepEqual(seen, ['trim', 'upper']);
  assert.equal(result, 'MILK');

  let handlerCalled = false;
  const short = await runNestPipeline({
    middleware: [{ name: 'cacheHit', use: (ctx) => { ctx.status = 200; } }],
    handler: () => {
      handlerCalled = true;
    },
  });
  assert.equal(short, undefined);
  assert.equal(handlerCalled, false);
});

test('中间件抛错同样进入过滤器', async () => {
  const trace = [];
  const result = await runNestPipeline(
    {
      middleware: [{
        name: 'auth',
        use: async () => {
          throw new ForbiddenError('token expired');
        },
      }],
      handler: () => 'never',
      filter: (error) => `handled:${error.message}`,
    },
    { trace },
  );

  assert.deepEqual(trace, ['mw:auth', 'filter']);
  assert.equal(result, 'handled:token expired');
});
