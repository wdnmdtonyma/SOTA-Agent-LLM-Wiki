---
id: peripheral.data-platform
title: OpenCode Data 数据平台（`opencode.ai/data`）
kind: subsystem
tier: T2
v: na
source:
  - packages/data/README.md
  - packages/data/core/package.json
  - packages/data/core/src/database/schema.ts
  - packages/data/core/src/domain/catalog-identity.ts
  - packages/data/core/src/domain/inference.ts
  - packages/data/core/src/domain/retention.ts
  - packages/data/core/src/r2-sql.ts
  - packages/data/core/src/stat-sync.ts
  - packages/data/core/src/sync-range.ts
  - packages/data/server/package.json
  - packages/data/server/src/worker.ts
  - packages/data/server/src/workflow.ts
  - packages/data/server/src/cron.ts
  - packages/data/server/src/schedule.ts
  - packages/data/app/package.json
  - packages/data/app/src/routes/stats-cache.ts
  - services/data/cloudflare.config.ts
  - services/data/og.config.ts
  - services/data/sync.config.ts
  - services/data/script/build.ts
symbols:
  - DataSyncWorkflow
  - planDataSync
  - syncStatPeriod
  - syncRetentionCohort
  - R2SqlQueryError
  - isDeterministicR2SqlError
  - RetentionStatRepo
  - modelStat
  - providerStat
  - geoStat
  - modelRetention
  - statsPageCacheControl
  - HOURLY_SCHEDULE
  - HISTORY_SCHEDULE
  - skipReason
related:
  - clients.ui
  - infra.ci-workflows
  - peripheral.service-site
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode Data（`opencode.ai/data`）是独立于 console 的公开统计数据平台，由 `packages/data/{app,core,server}` 三个包组成，并由 `services/data` 打包部署为 3 个 Cloudflare Worker：`opencode-data-<stage>`（SolidStart 站点）、`opencode-data-og-<stage>`（OG 图片渲染）和 `opencode-data-sync-<stage>`（R2 SQL → PlanetScale 同步 Workflow）。

## 能回答的问题

- `packages/data/{app,core,server}` 与 `services/data` 如何协作，部署出哪 3 个 Worker？
- `DataSyncWorkflow` 如何从 R2 SQL 同步到 PlanetScale `opencode-stats`，为什么对 Zen 模型列表做快照？
- 留存率队列（cohort）使用什么请求数与主模型占比阈值？
- 同步 cron 的每小时/每日调度如何防止同类任务重叠？
- `/data` 页面的浏览器与共享缓存策略是什么，为什么不走自定义域名？

## 架构与 3 个 Worker

| 组件 / Worker | 源码入口 | 作用与配置 |
| --- | --- | --- |
| `packages/data/core`（`@opencode/data-core`） | `src/database/schema.ts`、`src/r2-sql.ts`、`src/stat-sync.ts`、`src/domain/*` | Effect 服务、Drizzle PlanetScale schema（4 张表：`model_stat`、`provider_stat`、`geo_stat`、`model_retention`）、R2 SQL 客户端与统计领域逻辑 [E: packages/data/core/package.json:2] [E: packages/data/core/src/database/schema.ts:3] [E: packages/data/core/src/database/schema.ts:32] [E: packages/data/core/src/database/schema.ts:74] [E: packages/data/core/src/database/schema.ts:120] |
| `packages/data/app`（`@opencode/data-app`） | `src/routes/`（SolidStart + Nitro `cloudflare-module`） | `/data` 前端站点与 OG 渲染逻辑（依赖 `@opencode/ui`、`@opencode/locale`、`@opencode/nav-menus`、`@resvg/resvg-wasm`、`satori`、`d3-scale`） [E: packages/data/app/package.json:2] [E: packages/data/app/package.json:25] [E: packages/data/app/package.json:29] |
| `packages/data/server`（`@opencode/data-server`） | `src/worker.ts`、`src/workflow.ts`、`src/cron.ts`、`src/schedule.ts` | 导出 `DataSyncWorkflow` Cloudflare Workflow、cron 调度器与本地 `bun run sync` 脚本 [E: packages/data/server/package.json:2] [E: packages/data/server/src/worker.ts:2] [E: packages/data/server/src/worker.ts:3] |
| `opencode-data-<stage>` | `services/data/cloudflare.config.ts` | 绑定 `ASSETS`、`OG_WORKER` Service Binding 与 PlanetScale secret，挂载主域 `/data*` 与 `/<locale>/data*` 路由（无自定义域名/workers.dev） [E: services/data/cloudflare.config.ts:19] [E: services/data/cloudflare.config.ts:27] [E: services/data/cloudflare.config.ts:35] |
| `opencode-data-og-<stage>` | `services/data/og.config.ts` | 私有 OG 图片 Worker，独立承载 Wasm 引擎与字体模块，避免主站 Worker 膨胀 [E: services/data/og.config.ts:4] [E: services/data/og.config.ts:13] |
| `opencode-data-sync-<stage>` | `services/data/sync.config.ts` | CPU 限额调至 `300_000` ms（5 分钟），绑定 `DataSyncWorkflow` 与两个 cron 触发器（`5 * * * *` 与 `20 3 * * *`） [E: services/data/sync.config.ts:17] [E: services/data/sync.config.ts:20] [E: services/data/sync.config.ts:33] |

`services/data/script/build.ts` 将三者编译进同一个 `.cloudflare/output` Build Output Specification 树，由 `services/data/script/deploy.ts` 分发 [E: services/data/script/build.ts:9]；`stage.ts` 仅接受 `--mode dev` 或 `--mode production` [E: services/data/stage.ts:10]。

## `DataSyncWorkflow` 同步链路

1. **规划步（`plan`）**：调用 `planDataSync`，快照公共 Zen 模型列表 `https://opencode.ai/zen/v1/models`（只对列表内精确 ID 计入付费 Zen 请求，列表不可用则整轮在写入前失败），同时清理 `DATA_HIDDEN_MODELS` 中模型在全周期的旧行 [E: packages/data/server/src/workflow.ts:25] [E: packages/data/core/src/domain/catalog-identity.ts:4] [E: packages/data/core/src/stat-sync.ts:91]。
2. **串行统计步**：逐个执行 `plan.periods`（`week` / `day`）的 `syncStatPeriod` 与 `plan.retentionPeriods` 的 `syncRetentionCohort`，保证内存中一次只保留一个周期的数据 [E: packages/data/server/src/workflow.ts:53] [E: packages/data/server/src/workflow.ts:60] [E: packages/data/core/src/stat-sync.ts:149] [E: packages/data/core/src/stat-sync.ts:334]。
3. **重试与失败短路**：每步超时 `30 minutes`，指数退避重试 2 次（初始延迟 1 分钟）；但 R2 SQL 返回 HTTP 400/401/403 或超过 `10_000` 行上限时（`isDeterministicR2SqlError`），经 `deterministicFailureAsResult` 仅跑 1 次即记录失败，避免重复消耗 R2 SQL 配额 [E: packages/data/server/src/workflow.ts:17] [E: packages/data/core/src/r2-sql.ts:4] [E: packages/data/core/src/r2-sql.ts:52]。单步失败不中断后续周期，但整轮结束时抛出异常汇总失败步骤 [E: packages/data/server/src/workflow.ts:67]。
4. **R2 SQL 超时与窗口**：单次查询超时 10 分钟；`sync-range.ts` 定义数据湖 5 分钟摄入延迟（`DATALAKE_INGESTION_LAG_MS`）、起点 `2026-05-28` 与 56 天展示窗口（`DISPLAY_WINDOW_MS`） [E: packages/data/core/src/r2-sql.ts:5] [E: packages/data/core/src/sync-range.ts:3] [E: packages/data/core/src/sync-range.ts:4] [E: packages/data/core/src/sync-range.ts:6]。

## 口径与留存队列（Cohort）

- **Tier 聚合**：按 Go、Free 与付费 Zen（`product = 'standard'` 且 `payment_source = 'balance'`）分 tier 存储，排除自定义与 BYOK 请求；跨 tier 的用户/会话去重读取 `all` 行 [I]（据 `packages/data/README.md`）。
- **留存阈值**：仅覆盖 Go 与付费 Zen，筛选 SQL 要求用户在窗口内总请求数 `>= 10` 且单一主模型占比 `>= 0.8` [E: packages/data/core/src/domain/inference.ts:207] [E: packages/data/core/src/domain/inference.ts:208]。

## Cron 防重叠调度

- `5 * * * *`：每小时同步当前 ISO 周，实例 ID 为 `data-hourly-YYYY-MM-DDTHH`，回查最近 6 个槽位（`HOURLY_LOOKBACK = 6`） [E: packages/data/server/src/schedule.ts:2] [E: packages/data/server/src/schedule.ts:9] [E: packages/data/server/src/schedule.ts:18]。
- `20 3 * * *`：每日同步 56 天窗口其余周期与 7 个已完成留存队列，实例 ID 为 `data-history-YYYY-MM-DD`，回查最近 3 天（`HISTORY_LOOKBACK = 3`） [E: packages/data/server/src/schedule.ts:3] [E: packages/data/server/src/schedule.ts:10] [E: packages/data/server/src/schedule.ts:17]。
- `cron.ts` 若发现自身槽位已创建或同类近期实例处于 `queued`/`running`/`waiting`/`paused`/`waitingForPause` 则跳过；查询状态若遇除 `instance.not_found` 外的错误直接抛错防止并发重复跑 [E: packages/data/server/src/schedule.ts:11] [E: packages/data/server/src/schedule.ts:32] [E: packages/data/server/src/cron.ts:26]。

## 缓存策略与路由说明

- 统计页面 HTML/JSON/Markdown 返回 `statsPageCacheControl = "public, max-age=60, s-maxage=300, must-revalidate"`（浏览器 1 分钟、共享缓存 5 分钟、过期强制回源校验） [E: packages/data/app/src/routes/stats-cache.ts:4]。
- `opencode-data-<stage>` 不绑定自定义域名，而是经主域 `/data*` 与 `/<locale>/data*` 路由直达 Worker，绕过 Cloudflare 默认缓存以确保响应头原样抵达浏览器（静态资产则挂载在 `/data` 下并保留不可变 `_headers`）。
- 动态路由目录 `packages/data/app/src/routes/`（包含通配 404 文件与 `[lab]` 参数子目录）属于 SolidStart 文件路由约定 `[I]`。

## Sources

- `packages/data/README.md`
- `packages/data/core/package.json`
- `packages/data/core/src/database/schema.ts`
- `packages/data/core/src/domain/catalog-identity.ts`
- `packages/data/core/src/domain/inference.ts`
- `packages/data/core/src/domain/retention.ts`
- `packages/data/core/src/r2-sql.ts`
- `packages/data/core/src/stat-sync.ts`
- `packages/data/core/src/sync-range.ts`
- `packages/data/server/package.json`
- `packages/data/server/src/worker.ts`
- `packages/data/server/src/workflow.ts`
- `packages/data/server/src/cron.ts`
- `packages/data/server/src/schedule.ts`
- `packages/data/app/package.json`
- `packages/data/app/src/routes/stats-cache.ts`
- `services/data/cloudflare.config.ts`
- `services/data/og.config.ts`
- `services/data/sync.config.ts`
- `services/data/stage.ts`
- `services/data/script/build.ts`

## 相关

- [共享 UI、主题、本地化与导航菜单包](../clients/ui.md)
- [CI 工作流](../infra/ci-workflows.md)
- [官网与 V2 文档 Worker](service-site.md)
