import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertSerializable,
  createRegistry,
  authorize,
  listChannelsFor,
  handleMessage,
} from '../src/ipc.mjs';

const specs = () => [
  {
    channel: 'cart:add',
    allow: ['window:main'],
    schema: { sku: 'string', qty: 'number' },
    handler: (payload, context) => ({
      added: payload.sku,
      by: context.sender,
      total: payload.qty,
    }),
  },
  {
    channel: 'cart:clear',
    allow: '*',
    schema: {},
    handler: () => ({ cleared: true }),
  },
  {
    channel: 'fs:delete',
    allow: ['main'],
    schema: { path: 'string' },
    handler: (payload) => ({ deleted: payload.path }),
  },
];

const message = (overrides = {}) => ({
  id: 'm1',
  channel: 'cart:add',
  sender: 'window:main',
  payload: { sku: 'A', qty: 2 },
  ...overrides,
});

test('createRegistry：注册通道并拒绝重复 / 非法定义', () => {
  const registry = createRegistry(specs());
  assert.equal(registry.channels.size, 3);
  assert.equal(registry.channels.get('cart:add').channel, 'cart:add');

  assert.throws(() => createRegistry([...specs(), specs()[0]]), RangeError);
  assert.throws(
    () => createRegistry([{ ...specs()[0], channel: 'Cart Add' }]),
    TypeError,
  );
  assert.throws(
    () => createRegistry([{ ...specs()[0], allow: 'window:main' }]),
    TypeError,
  );
  assert.throws(
    () => createRegistry([{ ...specs()[0], schema: { qty: 'integer' } }]),
    TypeError,
  );
  assert.throws(
    () => createRegistry([{ ...specs()[0], handler: undefined }]),
    TypeError,
  );
});

test('authorize：白名单、通配与未知通道', () => {
  const registry = createRegistry(specs());
  assert.equal(authorize(registry, 'window:main', 'cart:add'), true);
  assert.equal(authorize(registry, 'window:checkout', 'cart:add'), false);
  assert.equal(authorize(registry, 'window:main', 'fs:delete'), false);
  assert.equal(authorize(registry, 'window:guest', 'cart:clear'), true);
  assert.equal(authorize(registry, 'window:main', 'nope:none'), false);
  assert.equal(authorize(registry, '', 'cart:add'), false);
});

test('listChannelsFor：按发送者过滤并保持注册顺序', () => {
  const registry = createRegistry(specs());
  assert.deepEqual(listChannelsFor(registry, 'window:main'), ['cart:add', 'cart:clear']);
  assert.deepEqual(listChannelsFor(registry, 'main'), ['cart:clear', 'fs:delete']);
  assert.deepEqual(listChannelsFor(registry, 'window:guest'), ['cart:clear']);
  assert.deepEqual(listChannelsFor({}, 'window:main'), []);
});

test('assertSerializable：接受嵌套普通数据', () => {
  assert.equal(
    assertSerializable({
      sku: 'A',
      qty: 2,
      meta: { tags: ['x', 'y'], vip: false, coupon: null },
    }),
    true,
  );
  assert.equal(assertSerializable([]), true);
  assert.equal(assertSerializable('ok'), true);
});

test('assertSerializable：拒绝函数、undefined、NaN、循环与宿主对象', () => {
  assert.throws(
    () => assertSerializable({ sku: 'A', cb: () => {} }),
    /payload\.cb/,
  );
  assert.throws(() => assertSerializable(undefined), TypeError);
  assert.throws(() => assertSerializable({ n: Number.NaN }), TypeError);
  assert.throws(() => assertSerializable({ n: 10n }), TypeError);
  assert.throws(() => assertSerializable({ d: new Date() }), TypeError);

  const circular = {};
  circular.self = circular;
  assert.throws(() => assertSerializable(circular), /circular/i);
});

test('handleMessage：合法调用返回 handler 结果与上下文', () => {
  const registry = createRegistry(specs());
  const result = handleMessage(registry, message());
  assert.deepEqual(result, {
    ok: true,
    id: 'm1',
    channel: 'cart:add',
    data: { added: 'A', by: 'window:main', total: 2 },
  });
});

test('handleMessage：未注册通道返回 CHANNEL_NOT_FOUND', () => {
  const registry = createRegistry(specs());
  const result = handleMessage(registry, message({ channel: 'cart:remove' }));
  assert.equal(result.ok, false);
  assert.equal(result.code, 'CHANNEL_NOT_FOUND');
  assert.equal(result.channel, 'cart:remove');
});

test('handleMessage：越权调用返回 FORBIDDEN，handler 不执行', () => {
  const registry = createRegistry(specs());
  const result = handleMessage(
    registry,
    message({ channel: 'fs:delete', payload: { path: '/etc/passwd' } }),
  );
  assert.equal(result.ok, false);
  assert.equal(result.code, 'FORBIDDEN');
});

test('handleMessage：schema 缺字段 / 类型错误返回 INVALID_PAYLOAD', () => {
  const registry = createRegistry(specs());
  const wrongType = handleMessage(registry, message({ payload: { sku: 'A', qty: '2' } }));
  assert.equal(wrongType.code, 'INVALID_PAYLOAD');
  assert.match(wrongType.message, /qty/);

  const missing = handleMessage(registry, message({ payload: { qty: 2 } }));
  assert.equal(missing.code, 'INVALID_PAYLOAD');
  assert.match(missing.message, /sku/);
});

test('handleMessage：不可序列化的 payload 返回 INVALID_PAYLOAD', () => {
  const registry = createRegistry(specs());
  const fn = handleMessage(
    registry,
    message({ payload: { sku: 'A', qty: 2, cb: () => {} } }),
  );
  assert.equal(fn.code, 'INVALID_PAYLOAD');
  assert.match(fn.message, /cb/);

  const undef = handleMessage(registry, message({ payload: undefined }));
  assert.equal(undef.code, 'INVALID_PAYLOAD');
});

test('handleMessage：handler 抛错返回 HANDLER_ERROR 而不崩溃', () => {
  const registry = createRegistry([
    ...specs(),
    {
      channel: 'boom:run',
      allow: '*',
      schema: {},
      handler: () => {
        throw new Error('db down');
      },
    },
  ]);
  const result = handleMessage(registry, message({ channel: 'boom:run', payload: {} }));
  assert.equal(result.ok, false);
  assert.equal(result.code, 'HANDLER_ERROR');
  assert.equal(result.message, 'db down');
});

test('handleMessage：非法消息返回 INVALID_MESSAGE', () => {
  const registry = createRegistry(specs());
  assert.equal(handleMessage(registry, null).code, 'INVALID_MESSAGE');
  assert.equal(handleMessage(registry, {}).code, 'INVALID_MESSAGE');
  assert.equal(handleMessage(registry, message({ id: '' })).code, 'INVALID_MESSAGE');
  assert.equal(handleMessage(registry, message({ sender: '' })).code, 'INVALID_MESSAGE');
  assert.equal(handleMessage(registry, message({ channel: 'cart-add' })).code, 'INVALID_MESSAGE');
  assert.equal(
    handleMessage(registry, { id: 'm1', channel: 'cart:add', sender: 'window:main' }).code,
    'INVALID_MESSAGE',
  );
});

test("handleMessage：allow='*' 的通道允许任意渲染进程", () => {
  const registry = createRegistry(specs());
  const result = handleMessage(
    registry,
    message({ channel: 'cart:clear', sender: 'window:checkout', payload: {} }),
  );
  assert.deepEqual(result, {
    ok: true,
    id: 'm1',
    channel: 'cart:clear',
    data: { cleared: true },
  });
});
