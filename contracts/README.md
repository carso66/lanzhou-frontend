# StarMall 大作业接口契约（前后端共用）

前端第八篇与 Node 第八篇原来各写了一套接口，字段名、状态枚举、金额单位都不一致，联调时必然对不上。这里只保留**一份**，两边都以本目录为准。

## 文件

| 文件 | 内容 | 谁维护 |
| --- | --- | --- |
| `openapi.yaml` | 核心 REST 接口（认证 / 商品 / 购物车 / 订单 / 支付回调 / 管理端） | 后端出 PR，前端 Review |
| `erd.md` | 数据模型、索引、订单状态机、库存扣减规则 | 后端主笔，前端确认字段 |
| `CHANGELOG.md` | 契约变更记录，按 `v1.x` 递增 | 提 PR 的人 |

## 三条硬规则

1. **金额一律用整数分**（`amount: 1990` 表示 ¥19.90），禁止浮点。前端展示时再除 100。
2. **时间一律 ISO 8601 UTC**（`2026-11-30T08:00:00Z`），前端本地化。
3. **破坏性变更必须升 minor 版本并写 CHANGELOG**；增字段不算破坏性，删字段/改类型算。

## 大作业怎么用

- 开题：按 `erd.md` 建表，按 `openapi.yaml` 生成 Mock（可用 Prism / MSW，任选）。
- 中期：前后端各跑一遍 `npx @redocly/cli lint openapi.yaml`（或在线 Swagger Editor 校验），确保契约本身合法。
- 终期：验收时逐条对照 `openapi.yaml` 的 `x-acceptance` 字段，与 `考核方案.md` 附录 B 的 16 项对应。

## 本地预览

```bash
# 任选其一，不需要装到项目里
npx @redocly/cli preview-docs contracts/openapi.yaml
npx swagger-ui-watcher contracts/openapi.yaml
```

离线时直接看 `openapi.yaml` 与 `erd.md` 即可，两个文件都是纯文本。

## 版本

当前 `v1.0.0`（2026-11-30）。首次统一，之前两篇第八篇里的旧字段作废，见 `CHANGELOG.md` 的「作废字段」。
