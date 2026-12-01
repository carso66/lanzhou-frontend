#!/usr/bin/env node
// StarMall compose.yaml 静态校验入口
// 用法：
//   node scripts/check-compose.mjs [compose 文件路径] [--docker]
// 不带 --docker 时只做本地静态检查（零依赖、断网可跑）；
// 带 --docker 时额外尝试 `docker compose config -q`，Docker 不可用会友好跳过。

import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { parseCompose, validateCompose } from '../src/validate.mjs';

const args = process.argv.slice(2);
const withDocker = args.includes('--docker');
const file = args.find((arg) => !arg.startsWith('--')) ?? 'compose.yaml';

console.log(`▶ 校验编排文件：${file}`);

let text;
try {
  text = await readFile(file, 'utf8');
} catch {
  console.error(`✖ 读取失败：${file} 不存在`);
  process.exit(1);
}

let doc;
try {
  doc = parseCompose(text);
} catch (error) {
  console.error(`✖ YAML 解析失败：${error.message}`);
  process.exit(1);
}

const { ok, errors } = validateCompose(doc);
const services = Object.keys(doc.services ?? {});

if (services.length > 0) {
  console.log(`  services: ${services.join(', ')}`);
  console.log(`  services 数量: ${services.length}`);
}

if (!ok) {
  console.error(`✖ 未通过，共 ${errors.length} 个问题：`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log('✔ 静态检查通过：服务齐全 / 健康检查 / 依赖顺序 / 环境变量与端口');

if (withDocker) {
  const probe = spawnSync('docker', ['--version'], { encoding: 'utf8' });
  if (probe.error || probe.status !== 0) {
    console.log('· 未检测到可用的 Docker，跳过 docker compose config');
  } else {
    const result = spawnSync('docker', ['compose', '-f', file, 'config', '-q'], {
      encoding: 'utf8',
    });
    if (result.status === 0) {
      console.log('✔ docker compose config 通过');
    } else {
      console.error('✖ docker compose config 未通过：');
      console.error(result.stderr?.trim() || result.stdout?.trim());
      process.exit(1);
    }
  }
}
