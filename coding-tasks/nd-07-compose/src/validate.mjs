// Starter：StarMall compose.yaml 静态校验器
// TODO(1)~(3) 待实现；YAML 解析器与 checkServices 已给出，可直接参考。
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
  // TODO(1)：三个服务都要有 healthcheck，且 test / interval / timeout / retries 齐全。
  //   缺 test             → errors.push(`${name} 缺少 healthcheck.test`)
  //   缺 interval/timeout/retries → errors.push(`${name} healthcheck 缺少 ${key}`)
  throw new Error('TODO(1): 实现 checkHealthchecks(doc, errors)');
}

function checkDependencies(doc, errors) {
  // TODO(2)：app 的 depends_on.mysql / .redis 必须是 condition: service_healthy。
  //   否则 → errors.push(`app 需通过 depends_on.${name}.condition=service_healthy 等待依赖`)
  throw new Error('TODO(2): 实现 checkDependencies(doc, errors)');
}

function checkEnvironmentAndPorts(doc, errors) {
  // TODO(3)：mysql 四个环境变量（MYSQL_*）、app 七个变量（DB_* / REDIS_*）必填；
  //   DB_HOST 必须是 mysql、REDIS_HOST 必须是 redis；app 端口需包含 '3000:3000'。
  //   变量清单见文件上方的 MYSQL_ENV / APP_ENV。
  throw new Error('TODO(3): 实现 checkEnvironmentAndPorts(doc, errors)');
}

export function validateCompose(doc) {
  const errors = [];
  checkServices(doc, errors);
  checkHealthchecks(doc, errors);
  checkDependencies(doc, errors);
  checkEnvironmentAndPorts(doc, errors);
  return { ok: errors.length === 0, errors };
}
