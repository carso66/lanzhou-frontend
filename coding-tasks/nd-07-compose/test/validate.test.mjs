import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseCompose, validateCompose } from '../src/validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const VALID_YAML = `# StarMall 参考编排
services:
  mysql:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: "rootpass"
      MYSQL_DATABASE: starmall
      MYSQL_USER: starmall
      MYSQL_PASSWORD: "starmallpass"
    ports:
      - "3306:3306"
    healthcheck:
      test: ["CMD-SHELL", "mysqladmin ping -h localhost"]
      interval: 5s
      timeout: 5s
      retries: 10
  redis:
    image: redis:7-alpine
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
  app:
    image: starmall/app:latest
    environment:
      NODE_ENV: production
      DB_HOST: mysql
      DB_PORT: "3306"
      DB_USER: starmall
      DB_PASSWORD: "starmallpass"
      DB_NAME: starmall
      REDIS_HOST: redis
      REDIS_PORT: "6379"
    ports:
      - "3000:3000"
    depends_on:
      mysql:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 10s
      timeout: 3s
      retries: 5
volumes:
  mysql-data:
`;

const clone = (value) => structuredClone(value);

test('parseCompose：解析 services / 环境变量 / healthcheck / depends_on', () => {
  const doc = parseCompose(VALID_YAML);
  assert.deepEqual(Object.keys(doc.services).sort(), ['app', 'mysql', 'redis']);
  assert.equal(doc.services.mysql.image, 'mysql:8.0');
  assert.equal(doc.services.mysql.environment.MYSQL_DATABASE, 'starmall');
  assert.deepEqual(doc.services.redis.healthcheck.test, ['CMD', 'redis-cli', 'ping']);
  assert.equal(doc.services.mysql.healthcheck.retries, 10);
  assert.equal(doc.services.app.depends_on.mysql.condition, 'service_healthy');
  assert.deepEqual(doc.services.app.ports, ['3000:3000']);
  assert.equal(doc.services.app.environment.DB_PORT, '3306');
  assert.ok(doc.volumes['mysql-data'] !== undefined || doc.volumes['mysql-data'] === null);
});

test('validateCompose：完整编排通过校验', () => {
  const result = validateCompose(parseCompose(VALID_YAML));
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.deepEqual(result.errors, []);
});

test('validateCompose：缺少 mysql service', () => {
  const doc = clone(parseCompose(VALID_YAML));
  delete doc.services.mysql;
  const result = validateCompose(doc);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('缺少 service: mysql')));
});

test('validateCompose：healthcheck 不完整', () => {
  const doc = clone(parseCompose(VALID_YAML));
  delete doc.services.redis.healthcheck;
  delete doc.services.app.healthcheck.interval;
  const result = validateCompose(doc);
  assert.ok(result.errors.some((e) => e.includes('redis 缺少 healthcheck.test')));
  assert.ok(result.errors.some((e) => e.includes('app healthcheck 缺少 interval')));
});

test('validateCompose：depends_on 未等待健康', () => {
  const doc = clone(parseCompose(VALID_YAML));
  doc.services.app.depends_on.mysql.condition = 'service_started';
  delete doc.services.app.depends_on.redis;
  const result = validateCompose(doc);
  assert.ok(result.errors.some((e) => e.includes('depends_on.mysql.condition=service_healthy')));
  assert.ok(result.errors.some((e) => e.includes('depends_on.redis.condition=service_healthy')));
});

test('validateCompose：环境变量与端口注入缺失', () => {
  const doc = clone(parseCompose(VALID_YAML));
  delete doc.services.app.environment.DB_HOST;
  delete doc.services.app.environment.REDIS_PORT;
  doc.services.app.environment.REDIS_HOST = 'localhost';
  doc.services.app.ports = ['80:80'];
  const result = validateCompose(doc);
  assert.ok(result.errors.some((e) => e.includes('app 环境变量缺少 DB_HOST')));
  assert.ok(result.errors.some((e) => e.includes('app 环境变量缺少 REDIS_PORT')));
  assert.ok(result.errors.some((e) => e.includes('REDIS_HOST 应指向 redis')));
  assert.ok(result.errors.some((e) => e.includes('3000:3000')));
});

test('validateCompose：镜像不合法', () => {
  const doc = clone(parseCompose(VALID_YAML));
  doc.services.mysql.image = 'mariadb:latest';
  doc.services.redis.image = 'valkey:7';
  const result = validateCompose(doc);
  assert.ok(result.errors.some((e) => e.includes('mysql 需使用 mysql:8.x 镜像')));
  assert.ok(result.errors.some((e) => e.includes('redis 需使用 redis:7 镜像')));
});

test('项目根目录的 compose.yaml 必须通过静态校验', () => {
  const text = readFileSync(join(root, 'compose.yaml'), 'utf8');
  const result = validateCompose(parseCompose(text));
  assert.equal(result.ok, true, result.errors.join('; '));
});
