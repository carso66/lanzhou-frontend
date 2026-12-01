// 参考答案：StarMall compose.yaml 静态校验器
const indentOf = (line) => line.length - line.trimStart().length;

function parseScalar(raw) {
  const text = raw.trim();
  if (text.startsWith('[')) return JSON.parse(text);
  if (text.startsWith('"') && text.endsWith('"')) return text.slice(1, -1);
  if (text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1);
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (/^-?\d+$/.test(text)) return Number(text);
  return text;
}

function parseMap(lines, cursor, indent) {
  const map = {};
  while (cursor.i < lines.length) {
    const line = lines[cursor.i];
    const actual = indentOf(line);
    if (actual < indent) break;
    if (actual > indent) throw new Error(`缩进异常：${line}`);
    const content = line.slice(indent);
    if (content.startsWith('- ')) break;

    const colon = content.indexOf(':');
    if (colon < 0) throw new Error(`无法解析的行：${line}`);
    const key = content.slice(0, colon).trim();
    const rest = content.slice(colon + 1).trim();
    cursor.i += 1;

    if (rest === '') {
      const next = lines[cursor.i];
      map[key] = next && indentOf(next) > indent ? parseBlock(lines, cursor, indentOf(next)) : null;
    } else {
      map[key] = parseScalar(rest);
    }
  }
  return map;
}

function parseList(lines, cursor, indent) {
  const list = [];
  while (cursor.i < lines.length) {
    const line = lines[cursor.i];
    const actual = indentOf(line);
    if (actual < indent || !line.trimStart().startsWith('- ')) break;
    if (actual > indent) throw new Error(`缩进异常：${line}`);
    list.push(parseScalar(line.slice(indent + 2)));
    cursor.i += 1;
  }
  return list;
}

function parseBlock(lines, cursor, indent) {
  return lines[cursor.i].trimStart().startsWith('- ')
    ? parseList(lines, cursor, indent)
    : parseMap(lines, cursor, indent);
}

export function parseCompose(text) {
  const lines = String(text)
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));
  if (lines.length === 0) return {};
  const cursor = { i: 0 };
  return parseBlock(lines, cursor, indentOf(lines[0]));
}

const REQUIRED_SERVICES = ['mysql', 'redis', 'app'];
const MYSQL_ENV = ['MYSQL_DATABASE', 'MYSQL_ROOT_PASSWORD', 'MYSQL_USER', 'MYSQL_PASSWORD'];
const APP_ENV = [
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME',
  'REDIS_HOST',
  'REDIS_PORT',
];

function checkServices(doc, errors) {
  const services = doc?.services;
  if (!services || typeof services !== 'object') {
    errors.push('services 段缺失');
    return;
  }

  for (const name of REQUIRED_SERVICES) {
    if (!services[name]) errors.push(`缺少 service: ${name}`);
  }

  const mysqlImage = String(services.mysql?.image ?? '');
  if (services.mysql && !mysqlImage.startsWith('mysql:')) {
    errors.push('mysql 需使用 mysql:8.x 镜像');
  }

  const redisImage = String(services.redis?.image ?? '');
  if (services.redis && !redisImage.startsWith('redis:')) {
    errors.push('redis 需使用 redis:7 镜像');
  }

  const app = services.app;
  if (app && !(app.build || app.image)) errors.push('app 需配置 build 或 image');
}

function checkHealthchecks(doc, errors) {
  const services = doc?.services ?? {};
  for (const name of REQUIRED_SERVICES) {
    const service = services[name];
    if (!service) continue;
    const healthcheck = service.healthcheck;
    if (!healthcheck || !Array.isArray(healthcheck.test) || healthcheck.test.length === 0) {
      errors.push(`${name} 缺少 healthcheck.test`);
      continue;
    }
    for (const key of ['interval', 'timeout', 'retries']) {
      if (healthcheck[key] === undefined || healthcheck[key] === null || healthcheck[key] === '') {
        errors.push(`${name} healthcheck 缺少 ${key}`);
      }
    }
  }
}

function checkDependencies(doc, errors) {
  const dependsOn = doc?.services?.app?.depends_on;
  for (const name of ['mysql', 'redis']) {
    const dependency = dependsOn?.[name];
    if (!dependency || dependency.condition !== 'service_healthy') {
      errors.push(`app 需通过 depends_on.${name}.condition=service_healthy 等待依赖`);
    }
  }
}

function checkEnvironmentAndPorts(doc, errors) {
  const services = doc?.services ?? {};
  const mysqlEnv = services.mysql?.environment ?? {};
  for (const key of MYSQL_ENV) {
    if (!mysqlEnv[key]) errors.push(`mysql 环境变量缺少 ${key}`);
  }

  const appEnv = services.app?.environment ?? {};
  for (const key of APP_ENV) {
    if (!appEnv[key]) errors.push(`app 环境变量缺少 ${key}`);
  }

  if (appEnv.DB_HOST !== 'mysql') errors.push('app 的 DB_HOST 应指向 mysql');
  if (appEnv.REDIS_HOST !== 'redis') errors.push('app 的 REDIS_HOST 应指向 redis');

  const ports = services.app?.ports;
  if (!Array.isArray(ports) || !ports.includes('3000:3000')) {
    errors.push('app 需暴露宿主 3000 端口（3000:3000）');
  }
}

export function validateCompose(doc) {
  const errors = [];
  checkServices(doc, errors);
  checkHealthchecks(doc, errors);
  checkDependencies(doc, errors);
  checkEnvironmentAndPorts(doc, errors);
  return { ok: errors.length === 0, errors };
}
