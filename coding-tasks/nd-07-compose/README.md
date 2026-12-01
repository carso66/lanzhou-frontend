# nd-07-compose｜MySQL + Redis + NestJS 编排与静态校验

> 对应课程：Nodejs 后端与中间件课程 · 第七篇《Docker 容器编排与高可用运维》
> 预计用时：50 分钟（时间盒 30–60 分钟）

## 任务背景

StarMall 后端要上预发环境，运维同学给了三条硬性要求：

1. **启动顺序不能靠 sleep**：`app` 必须在 MySQL 和 Redis 都**健康**之后才启动，否则 NestJS 启动时连不上库直接崩溃重启；
2. **配置不能写死**：数据库密码必须从 `.env` 注入，容器间用 service 名互访（`DB_HOST=mysql`、`REDIS_HOST=redis`）；
3. **排障要快**：三个服务都要有 healthcheck，`app` 要暴露 `3000:3000` 并配置重启策略。

这一篇讲 Docker Compose 与运维。本任务分两部分：写出 `compose.yaml`，以及实现一个**零依赖静态校验器**——它不启动容器，只解析 YAML 并检查上述规则。这样 CI 里不装 Docker 也能拦住「忘记 healthcheck」「depends_on 写成启动顺序」这类低级错误。

## 学习目标

- 能写出生产可用的三服务 `compose.yaml`：网络别名、卷、环境变量注入、重启策略；
- 理解 `depends_on: condition: service_healthy` 与 `service_started` 的差别；
- 理解 healthcheck 的 `test/interval/timeout/retries` 各自作用；
- 能用 Node 实现一个最小 YAML 子集解析器 + 规则校验器（`node --test` 覆盖）；
- 学会把「运维约定」固化成可执行的检查脚本。

## 操作步骤

1. 阅读 `compose.yaml` 里的 TODO(1)~(4)，跑 `node scripts/check-compose.mjs` 看当前报错。
2. 先补 `mysql` service：`mysql:8.0`、`MYSQL_DATABASE/USER/PASSWORD/ROOT_PASSWORD`、数据卷、healthcheck（`mysqladmin ping`）。
3. 补 `redis` service：`redis:7-alpine`、healthcheck（`redis-cli ping`）。
4. 给 `app` 注入 `DB_*` / `REDIS_*` 环境变量（主机名用 service 名），并暴露 `3000:3000`。
5. 打开 `src/validate.mjs`，实现 **TODO(1)~TODO(3)** 三组校验规则（服务齐全性已实现，可参考它）。YAML 解析器已提供，不要修改。
6. 反复运行 `npm test` 与 `node scripts/check-compose.mjs`，直到 8 个测试和静态检查都通过。
7. 如果本机 Docker 可用，设置 `MYSQL_ROOT_PASSWORD` 和 `MYSQL_PASSWORD` 后运行：
   `node scripts/check-compose.mjs --docker`（不可用会自动跳过，不要安装任何东西）。
8. 对照 `solution/compose.yaml` 与 `solution/validate.mjs`。

## 验收标准

```bash
cd coding-tasks/nd-07-compose
node scripts/check-compose.mjs   # 静态检查通过
npm test                         # 8 个 test 全部通过
```

- [ ] `compose.yaml` 包含 `mysql`、`redis`、`app` 三个 service；
- [ ] 三个 service 均有 healthcheck，且 test/interval/timeout/retries 完整；
- [ ] `app.depends_on` 对 mysql、redis 都使用 `condition: service_healthy`；
- [ ] 关键环境变量齐全，`DB_HOST=mysql`、`REDIS_HOST=redis`，端口 `3000:3000`；
- [ ] `validateCompose` 对缺服务、缺健康检查、错依赖、缺变量分别给出可读错误；
- [ ] 全流程零第三方依赖，断网可跑。

## 思考题

1. `depends_on` 加 `service_healthy` 能保证「MySQL 已能接受连接」，但能保证「数据库表已迁移完成」吗？生产上通常还要什么手段（init 容器 / migration job / 重试）？
2. healthcheck 的 `retries` 设太小会发生什么？`start_period` 解决的是什么问题？请结合 MySQL 首次初始化较慢的场景说明。
3. 当前校验器把「镜像必须是 mysql:8.x」写死了。如果团队要支持 MariaDB，你会怎么改造规则，才能既保持约束又不让校验器变成维护负担？

## 参考答案

参考答案在 `solution/`：`compose.yaml` 与 `validate.mjs`。

```bash
cp solution/compose.yaml compose.yaml
cp solution/validate.mjs src/validate.mjs
npm test && node scripts/check-compose.mjs
# 验证后请恢复 TODO 版本再交给学员
```
