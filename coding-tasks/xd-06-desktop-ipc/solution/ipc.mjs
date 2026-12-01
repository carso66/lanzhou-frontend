// 参考答案：StarMall 桌面端 IPC 路由与权限白名单
const CHANNEL_RE = /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/;
const SCHEMA_TYPES = new Set(['string', 'number', 'boolean', 'object', 'array']);

const isPlainObject = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

export function assertSerializable(value, path = 'payload') {
  const seen = new WeakSet();

  const visit = (current, at) => {
    if (current === null) return;
    const type = typeof current;

    if (type === 'string' || type === 'boolean') return;
    if (type === 'number') {
      if (!Number.isFinite(current)) throw new TypeError(`${at}: number must be finite`);
      return;
    }
    if (type === 'undefined') throw new TypeError(`${at}: undefined is not serializable`);
    if (type === 'function') throw new TypeError(`${at}: function is not serializable`);
    if (type === 'symbol') throw new TypeError(`${at}: symbol is not serializable`);
    if (type === 'bigint') throw new TypeError(`${at}: bigint is not serializable`);
    if (type !== 'object') throw new TypeError(`${at}: unsupported value`);

    if (seen.has(current)) throw new TypeError(`${at}: circular reference`);
    const proto = Object.getPrototypeOf(current);
    const isArray = Array.isArray(current);
    if (!isArray && proto !== Object.prototype && proto !== null) {
      const name = current.constructor?.name ?? 'object';
      throw new TypeError(`${at}: unsupported object type ${name}`);
    }

    seen.add(current);
    if (isArray) {
      current.forEach((item, index) => visit(item, `${at}[${index}]`));
    } else {
      for (const [key, item] of Object.entries(current)) {
        visit(item, `${at}.${key}`);
      }
    }
    seen.delete(current);
  };

  visit(value, path);
  return true;
}

export function createRegistry(specs) {
  if (!Array.isArray(specs)) throw new TypeError('specs must be an array');
  const channels = new Map();

  for (const spec of specs) {
    if (!isPlainObject(spec)) throw new TypeError('channel spec must be an object');

    const { channel, allow, schema = {}, handler } = spec;
    if (typeof channel !== 'string' || !CHANNEL_RE.test(channel)) {
      throw new TypeError(`invalid channel name: ${String(channel)}`);
    }
    if (channels.has(channel)) throw new RangeError(`duplicate channel: ${channel}`);

    const allowOk =
      allow === '*' ||
      (Array.isArray(allow) &&
        allow.length > 0 &&
        allow.every((item) => typeof item === 'string' && item.length > 0));
    if (!allowOk) {
      throw new TypeError(`channel ${channel}: allow must be '*' or a non-empty string array`);
    }

    if (typeof handler !== 'function') {
      throw new TypeError(`channel ${channel}: handler must be a function`);
    }
    if (!isPlainObject(schema)) {
      throw new TypeError(`channel ${channel}: schema must be an object`);
    }
    for (const type of Object.values(schema)) {
      if (!SCHEMA_TYPES.has(type)) {
        throw new TypeError(`channel ${channel}: unsupported schema type ${String(type)}`);
      }
    }

    channels.set(channel, { channel, allow, schema, handler });
  }

  return { channels };
}

export function authorize(registry, sender, channel) {
  const spec = registry?.channels?.get?.(channel);
  if (!spec) return false;
  if (typeof sender !== 'string' || sender.length === 0) return false;
  return spec.allow === '*' || spec.allow.includes(sender);
}

export function listChannelsFor(registry, sender) {
  if (typeof registry?.channels?.values !== 'function') return [];
  if (typeof sender !== 'string' || sender.length === 0) return [];

  const allowed = [];
  for (const spec of registry.channels.values()) {
    if (authorize(registry, sender, spec.channel)) allowed.push(spec.channel);
  }
  return allowed;
}

const checkSchema = (payload, schema) => {
  const fields = Object.entries(schema ?? {});
  if (fields.length === 0) return null;
  if (!isPlainObject(payload)) return 'payload must be a plain object';

  for (const [key, type] of fields) {
    if (!Object.hasOwn(payload, key)) return `missing field: ${key}`;
    const value = payload[key];
    const ok =
      type === 'string'
        ? typeof value === 'string'
        : type === 'number'
          ? typeof value === 'number' && Number.isFinite(value)
          : type === 'boolean'
            ? typeof value === 'boolean'
            : type === 'array'
              ? Array.isArray(value)
              : isPlainObject(value);
    if (!ok) return `field ${key} must be ${type}`;
  }
  return null;
};

const failure = (id, channel, code, message) => ({
  ok: false,
  id,
  channel,
  code,
  message,
});

export function handleMessage(registry, message) {
  if (!isPlainObject(message)) {
    return failure(null, null, 'INVALID_MESSAGE', 'message must be an object');
  }

  const id = typeof message.id === 'string' && message.id.length > 0 ? message.id : null;
  const channel =
    typeof message.channel === 'string' && message.channel.length > 0
      ? message.channel
      : null;
  const sender =
    typeof message.sender === 'string' && message.sender.length > 0
      ? message.sender
      : null;

  if (!id || !channel || !sender) {
    return failure(id, channel, 'INVALID_MESSAGE', 'id, channel and sender must be non-empty strings');
  }
  if (!CHANNEL_RE.test(channel)) {
    return failure(id, channel, 'INVALID_MESSAGE', `invalid channel format: ${channel}`);
  }
  if (!Object.hasOwn(message, 'payload')) {
    return failure(id, channel, 'INVALID_MESSAGE', 'payload is required');
  }

  const spec = registry?.channels?.get?.(channel);
  if (!spec) {
    return failure(id, channel, 'CHANNEL_NOT_FOUND', `channel not registered: ${channel}`);
  }
  if (!authorize(registry, sender, channel)) {
    return failure(id, channel, 'FORBIDDEN', `sender ${sender} is not allowed to call ${channel}`);
  }

  try {
    assertSerializable(message.payload);
  } catch (error) {
    return failure(id, channel, 'INVALID_PAYLOAD', error.message);
  }

  const schemaError = checkSchema(message.payload, spec.schema);
  if (schemaError) {
    return failure(id, channel, 'INVALID_PAYLOAD', schemaError);
  }

  try {
    const data = spec.handler(message.payload, { id, channel, sender });
    return { ok: true, id, channel, data };
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    return failure(id, channel, 'HANDLER_ERROR', text);
  }
}
