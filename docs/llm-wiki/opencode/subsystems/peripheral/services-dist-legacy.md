---
id: peripheral.services-dist-legacy
title: 分发与遗留服务（`update`、`files`、`legacy`）
kind: subsystem
tier: T2
v: shared
source:
  - services/README.md
  - services/update/wrangler.jsonc
  - services/update/src/index.ts
  - services/update/migrations/0001_artifact.sql
  - services/update/migrations/0002_artifact_time_created.sql
  - services/update/migrations/0003_artifact_minimum.sql
  - services/update/migrations/0004_channel_rollout.sql
  - services/update/migrations/0005_artifact_rollout.sql
  - services/files/wrangler.jsonc
  - services/files/src/index.ts
  - services/legacy/cloudflare.config.ts
  - services/legacy/src/index.ts
  - services/legacy/src/share.ts
  - services/legacy/src/api.ts
symbols:
  - opencode-update
  - opencode-files
  - validGitHubClaims
  - allowedChannels
  - resolveChannel
  - markArtifact
related:
  - infra.ci-workflows
  - infra.native-binary-release
  - peripheral.service-site
  - server.sharing
  - clients.rune-engines
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点覆盖除官网（`services/site`）和数据平台（`services/data`）外的 3 个独立 Cloudflare Worker 服务：`services/update`（D1 发布元数据与灰度放量）、`services/files`（R2 `/files/*` 公开文件分发）与 `services/legacy`（已废弃的 `opncd.ai` 会话分享墓碑页与 `api.opencode.ai` V1 GitHub App token 交换）。本节点属 `v: shared`，同时承载 2.x 更新分发与 V1 遗留兼容端点。

## 能回答的问题

- `services/update` 如何基于 D1 与按 IP 确定性哈希实现分阶段灰度放量（rollout）与最低兼容版本保底（`minimum`）？
- `services/update` 如何通过 GitHub Actions OIDC JWT 校验发布请求，并通过 Cloudflare Access 保护 `/update/admin`？
- `services/files` 如何处理 Range 请求、ETag 条件缓存与 `site/` 前缀的不可变缓存头？
- `services/legacy` 在 `opncd.ai` 与 `api.opencode.ai` 上分别保留了什么最小兼容行为？

## 三个服务总览

| 目录 | 部署工具与工作流 | 路由 / 域名 | 存储 / 绑定 |
| --- | --- | --- | --- |
| `services/update/` | Wrangler / `deploy-update.yml` [E: .github/workflows/deploy-update.yml:1] | `opencode.ai/update`、`opencode.ai/update/*` [E: services/update/wrangler.jsonc:17] [E: services/update/wrangler.jsonc:21] | D1 `opencode-update`（`DB`）+ Pipeline 数据湖 `EVENTS` [E: services/update/wrangler.jsonc:10] [E: services/update/wrangler.jsonc:27] |
| `services/files/` | Wrangler / `deploy-files.yml` [E: services/README.md:12] | `dev.opencode.ai/files/*`、`opencode.ai/files/*` [E: services/files/wrangler.jsonc:13] [E: services/files/wrangler.jsonc:19] | R2 Bucket `opencode-{dev,production}-files`（`FILES`） [E: services/files/wrangler.jsonc:14] [E: services/files/wrangler.jsonc:20] |
| `services/legacy/` | `cf` / `deploy.yml` [E: services/README.md:9] | `opncd.ai`、`api.opencode.ai`（dev：`dev.opncd.ai`、`api.dev.opencode.ai`） [E: services/legacy/cloudflare.config.ts:19] | 生产环境注入 `GITHUB_APP_ID`、`GITHUB_APP_PRIVATE_KEY` secret [E: services/legacy/cloudflare.config.ts:22] |

## `services/update`：D1 发布元数据与灰度选择

`services/update/src/index.ts` 服务于 CLI、桌面端及 sidecar 引擎（如 `browser-engine`）的更新查询与发布。

### D1 Schema（5 个迁移）

- `artifact` 表（`WITHOUT ROWID`）：主键 `(channel, name, distribution, version)`，包含 `metadata`（JSON）、`active`（唯一部分索引 `artifact_active`）、`time_created`、`time_updated` 与 `minimum`（唯一部分索引 `artifact_minimum`） [E: services/update/migrations/0001_artifact.sql:1] [E: services/update/migrations/0001_artifact.sql:12] [E: services/update/migrations/0002_artifact_time_created.sql:1] [E: services/update/migrations/0003_artifact_minimum.sql:1]。
- `channel_rollout` 表：主键 `channel`，字段 `duration_hours >= 0` [E: services/update/migrations/0004_channel_rollout.sql:1]。
- `artifact_rollout` 索引：`(channel, name, distribution, time_created DESC, version DESC)` 用于回溯上一版本候选 [E: services/update/migrations/0005_artifact_rollout.sql:1]。

### 灰度选择、缓存与鉴权

- **确定性 IP 灰度**：基于 `SHA-256("${resolved}:${ip}")` 的高 32 位计算放量时间点 `cutoff`；缺失 IP 时等待 100% 放量 [E: services/update/src/index.ts:116] [E: services/update/src/index.ts:119] [E: services/update/src/index.ts:122]。
- **`latest` 最低兼容保底**：若识别到客户端版本低于 `minimum` 记录，优先返回 `minimum` 版本；灰度回退也不会将已知客户端降到 `minimum` 以下 [E: services/update/src/index.ts:225] [E: services/update/src/index.ts:232] [E: services/update/src/index.ts:241]。`next` 渠道名被统一映射为 `beta` [E: services/update/src/index.ts:628]。
- **Isolate 级缓存**：`cachedRead` 在每个 Worker isolate 内对无关调用方的 D1 查询缓存 60 秒（上限 1,000 键，仅缓存 settled 结果避免跨请求 I/O 报错）；D1 过载时返回 `503` + `Retry-After: 60` [E: services/update/src/index.ts:47] [E: services/update/src/index.ts:97] [E: services/update/src/index.ts:632]。
- **双通道鉴权**：
  - `POST /update/api/publish` 校验 GitHub Actions OIDC JWT，严格绑定仓库 `anomalyco/opencode`（`repository_id: 975734319`）、`workflow_ref` 为 `release.yml` 且 `environment === "release"`；只有 `dev` 分支上的 `workflow_dispatch` 才允许发布 `latest` [E: services/update/src/index.ts:610] [E: services/update/src/index.ts:614] [E: services/update/src/index.ts:623]。
  - `/update/admin*` 校验 Cloudflare Access JWT（`Cf-Access-Jwt-Assertion` 或 `CF_Authorization` cookie），提供激活、设置 `minimum` 与调整灰度时长的表单面板 [E: services/update/src/index.ts:77] [E: services/update/src/index.ts:660]。
- **Yaml Manifest 生成**：请求 `desktop` 的 `latest*.yml` 时实时输出 `application/yaml`；普通文件链接则 `302` 重定向至 `metadata.files[manifest].url` [E: services/update/src/index.ts:173] [E: services/update/src/index.ts:178] [E: services/update/src/index.ts:184]。

## `services/files`：R2 `/files/*` 公开分发

`services/files/src/index.ts` 为所有公开静态二进制与站点媒体提供带 CORS 的 `GET`/`HEAD`/`OPTIONS` 访问：

- **条件请求与 Range**：先调用 `env.FILES.head(key)` 校验 `If-Match` / `If-Unmodified-Since`（`412`）与 `If-None-Match` / `If-Modified-Since`（`304`）；解析单段字节范围返回 `206`（越界返回 `416`）；再用 `onlyIf: { etagMatches: object.etag }` 调用 `get` 防止 `head` 与 `get` 之间的并发覆盖混杂 [E: services/files/src/index.ts:66] [E: services/files/src/index.ts:88] [E: services/files/src/index.ts:129]。
- **边缘缓存策略**：`site/` 前缀默认设置 `public, max-age=31536000, immutable`（其余为 3,600s）；仅对 ≤ 512 MiB 的完整 `200` 响应异步写入 `caches.default` [E: services/files/src/index.ts:79] [E: services/files/src/index.ts:141]。
- `dev` 环境自动附带 `X-Robots-Tag: noindex, nofollow` [E: services/files/src/index.ts:12]。

## `services/legacy`：V1 遗留兼容 Worker

### V1

`services/legacy` 替代原先部署于 V1 托管栈中的残余端点，明确标注为 **deprecated，禁止新增特性** [E: services/legacy/cloudflare.config.ts:1]：

- **`api.opencode.ai`**（`src/api.ts`）：按主机名前缀 `api.` 分发 [E: services/legacy/src/index.ts:8]，暴露 `POST /exchange_github_app_token`，验证 GitHub Action OIDC token（`audience: "opencode-github-action"`）后签发 GitHub App installation access token [E: services/legacy/src/api.ts:17] [E: services/legacy/src/api.ts:22] [E: services/legacy/src/api.ts:72]。
- **`opncd.ai`**（`src/share.ts`）：会返回 `"Session sharing has been discontinued | opencode"` 墓碑页（带 `noindex`）及 V1 share API 桩响应 [E: services/legacy/src/share.ts:7] [E: services/legacy/src/share.ts:9]。

### V2

OpenCode 2.x 不再提供托管会话分享功能；V2 客户端与引擎分发仅依赖 `services/update` 与 `services/files`，不再向 `services/legacy` 增加流量。

## Gotcha

- `services/README.md` 将 `services/update` 写作 `updates` 并写错部署工作流为 `release.yml`，实际目录为 `services/update/` 且由 `.github/workflows/deploy-update.yml` 部署 [E: services/README.md:11] [E: .github/workflows/deploy-update.yml:1]。
- `services/update` 故意只缓存已 settled 的 Promise 结果，避免 Cloudflare Workers 抛出 `"Cannot perform I/O on behalf of a different request"` [E: services/update/src/index.ts:644]。

## Sources

- `services/README.md`
- `services/update/wrangler.jsonc`
- `services/update/src/index.ts`
- `services/update/migrations/0001_artifact.sql`
- `services/update/migrations/0002_artifact_time_created.sql`
- `services/update/migrations/0003_artifact_minimum.sql`
- `services/update/migrations/0004_channel_rollout.sql`
- `services/update/migrations/0005_artifact_rollout.sql`
- `services/files/wrangler.jsonc`
- `services/files/src/index.ts`
- `services/legacy/cloudflare.config.ts`
- `services/legacy/src/index.ts`
- `services/legacy/src/share.ts`
- `services/legacy/src/api.ts`
- `.github/workflows/deploy-update.yml`

## 相关

- [CI 工作流](../infra/ci-workflows.md)
- [原生二进制与发布](../infra/native-binary-release.md)
- [官网与 V2 文档 Worker](service-site.md)
- [会话分享（已下线）](../server/sharing.md)
- [Rune Sidecar 引擎](../clients/rune-engines.md)
