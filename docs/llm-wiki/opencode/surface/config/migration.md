---
id: config.migration
title: V1 → V2 配置归一化与历史迁移接口
kind: surface
tier: T1
v: shared
source:
  - packages/core/src/v1/config/migrate.ts
  - packages/core/src/config/normalize.ts
  - packages/protocol/src/groups/migration.ts
  - packages/server/src/handlers/migration.ts
  - packages/core/src/database/v1-migration.ts
symbols: [ConfigMigrateV1.normalizeAction, ConfigMigrateV1.renamedTool, ConfigMigrateV1.migrateAgent, ConfigMigrateV1.migrateCommand, ConfigMigrateV1.migrateMcp, ConfigMigrateV1.migrateProvider, ConfigMigrateV1.providerID, ConfigNormalize.normalize, MigrationGroup, V1MigrationStatus, MigrationHandler]
related: [config.v1-core, config.v2-schema, config.v2-integrations, persistence.database, server-api.v2-routes-ext]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 包含两条彼此独立的迁移链路：① **配置归一化**——由 `ConfigNormalize.normalize` 调用 `ConfigMigrateV1` 在每次加载配置时于内存把 V1 字段无损映射到 V2 规范结构（保留诊断日志）；② **会话历史迁移状态接口**——由 `GET /api/experimental/migration/v1`（`MigrationGroup` + `MigrationHandler`）暴露 `V1Migration.status()` 的实时进度。

## 能回答的问题

- `ConfigMigrateV1` 把哪些 V1 工具名、Agent 颜色、MCP 字段与 Provider ID 改写成了 V2 形式？
- `ConfigNormalize.normalize` 在同时存在 V1 与 V2 键时如何裁决冲突，会丢弃哪些不支持的字段？
- `azure-cognitive-services` 与 `google-vertex-anthropic` 两个退役 provider ID 做了什么特殊迁移？
- `GET /api/experimental/migration/v1` 返回哪些状态枚举与进度字段？

## V1 配置迁移转换（`ConfigMigrateV1`）

`packages/core/src/v1/config/migrate.ts` 提供纯函数式字段转换（由 `ConfigNormalize` 与 `ConfigAgentPlugin` 共用）：

### 动作与工具名映射

- `normalizeAction(action)`：`write`/`patch`/`apply_patch` → `edit`；`task` → `subagent`；`bash` → `shell`；再经 `renamedTool` [E: packages/core/src/v1/config/migrate.ts:29]。
- `renamedTool(action)`：`experimental_image_generate` → `generate_image`；`experimental_video_generate` → `generate_video` [E: packages/core/src/v1/config/migrate.ts:37]。

### Agent / Command / ModelSelection

- **`migrateAgent`**：`options` + `temperature` + `top_p` 合并进 `request.body`；`prompt` → `system`；`disable` → `disabled`；非 `#` 开头的 V1 主题颜色统一回退为 `"#aaaaaa"`（再经 `ConfigAgent.Info` 解码）；`permission` 展开为 V2 `Ruleset` 数组 [E: packages/core/src/v1/config/migrate.ts:43] [E: packages/core/src/v1/config/migrate.ts:56]。
- **`migrateCommand`**：`subtask` → `subagent`；`model` + `variant` 交由 `modelSelection` 合并并重命名退役 provider ID [E: packages/core/src/v1/config/migrate.ts:65] [E: packages/core/src/v1/config/migrate.ts:75]。

### MCP 迁移

- **`migrateMcp`**：`enabled` 取反为 `disabled`；单数值 `timeout` 经 `migrateMcpTimeout` 复制为 `{ startup, catalog, execution }`；远端 `oauth` 字段从 camelCase（`clientId` 等）转为 snake_case（`client_id` 等）；保留 `protocol` 与 `codemode` [E: packages/core/src/v1/config/migrate.ts:87] [E: packages/core/src/v1/config/migrate.ts:91]。
- 在 `ConfigNormalize.normalizeMcp` 中，兼容 `experimental.mcp_timeout`（仅填 `catalog` 与 `execution`，不含 `startup`），以及原生 `mcp.servers` 中混写的单数值 `timeout` 和 V1 `oauth` snake_case/camelCase 混写（camelCase 优先） [E: packages/core/src/config/normalize.ts:273] [E: packages/core/src/config/normalize.ts:335] [E: packages/core/src/config/normalize.ts:355]。

### Provider 与 Model 迁移

- **`providerID`**：`azure-cognitive-services` → `azure`；`google-vertex-anthropic` → `google-vertex` [E: packages/core/src/v1/config/migrate.ts:193]。
- **常规 provider**：剥离 `setCacheKey`（改为 `compatibility.supportsPromptCacheKey`）与 `enterpriseUrl`（已迁入凭据）；`npm` 若归一化后以 `@opencode/ai/` 开头则保持原生 specifier，否则包装为 `Provider.aisdk(npm)`；`api` 作为回退 `settings.baseURL` [E: packages/core/src/v1/config/migrate.ts:128] [E: packages/core/src/v1/config/migrate.ts:177]。
- **`azure-cognitive-services` 特例**：移除 `AZURE_COGNITIVE_SERVICES_RESOURCE_NAME` env 列表项，若用 `@ai-sdk/openai-compatible` 且未指定 `api`，补上模板 `baseURL` [E: packages/core/src/v1/config/migrate.ts:151] [E: packages/core/src/v1/config/migrate.ts:154]。
- **`google-vertex-anthropic` 特例**：不在 provider 级覆盖 `package`（避免影响同 provider 的 Gemini 模型），而是把 Anthropic SDK 包下推到各个未指定 `package` 的 model [E: packages/core/src/v1/config/migrate.ts:167]。
- **`migrateModel`**：把 `options.thinking.blockBinding === false` 或 `options.reasoningConfig.blockBinding === false` 转为 `compatibility.supportsThinkingBlockBinding: false`；`cost.context_over_200k` 拆成第二条 `tier: { type: "context", size: 200_000 }` 定价阶梯；`status === "deprecated"` 转为 `disabled: true`；`variants.<id>.disabled` 被剥离（V1 仅隐藏于选择器） [E: packages/core/src/v1/config/migrate.ts:199] [E: packages/core/src/v1/config/migrate.ts:226] [E: packages/core/src/v1/config/migrate.ts:264]。

## `ConfigNormalize.normalize` 归一化策略（`packages/core/src/config/normalize.ts`）

- 根节点非对象直接返回 `{ type: "rejected" }`；其余问题记录 `kind: "conflict" | "invalid" | "removed" | "unsupported"` 诊断（其中 `removed`/`invalid` 及整体拒绝打印 warning） [E: packages/core/src/config/normalize.ts:31] [E: packages/core/src/config/normalize.ts:59]。
- **顶层键映射**：`snapshot` → `snapshots`、`autoupdate` (`true`/`false`/`"notify"`) → `update` (`"auto"`/`"disable"`/`"notify"`)、`autoshare: true` → `share: "auto"`、`attachment` → `media`、`small_model` → `agents.title.model`、`mode.<id>` → `agents.<id>`（强制 `mode: "primary"`）、`reference` → `references`、`command` → `commands`、`plugin` → `plugins`、`tools`/`permission` → `permissions`、`skills.{paths,urls}` → `skills` [E: packages/core/src/config/normalize.ts:71] [E: packages/core/src/config/normalize.ts:138] [E: packages/core/src/config/normalize.ts:257]。
- **Compaction 映射**：`preserve_recent_tokens` → `keep.tokens`、`reserved` → `buffer`；`tail_turns` 与 `prune` 记录为 `unsupported` [E: packages/core/src/config/normalize.ts:399] [E: packages/core/src/config/normalize.ts:412] [E: packages/core/src/config/normalize.ts:433]。
- **Policy 合并**：`enabled_providers` 生成 `provider.use:* deny` + 白名单 `allow`；`disabled_providers` 生成对应 `deny`；再依次拼接 `experimental.policies` 与顶层 `policies` [E: packages/core/src/config/normalize.ts:451]。
- **冲突与弃用**：同一字段同时出现 legacy 与 native 时，`prefer`/`mergeMaps` 保留 native 并记录 `conflict` 诊断 [E: packages/core/src/config/normalize.ts:819] [E: packages/core/src/config/normalize.ts:853]。显式记录为 `unsupported` 的键：`logLevel`、`server`、`subagent_depth`、`layout` 及 `experimental.{disable_paste_summary,batch_tool,openTelemetry,primary_tools,continue_loop_on_deny}`；`experimental.{automations,schedules}` 记录为 `removed` [E: packages/core/src/config/normalize.ts:46] [E: packages/core/src/config/normalize.ts:509]。

## V1 会话历史迁移状态 API

`packages/protocol/src/groups/migration.ts` 注册了 `server.migration` HTTP API 组，仅含一个只读端点 [E: packages/protocol/src/groups/migration.ts:16]：

- **`GET /api/experimental/migration/v1`**（OpenAPI ID `experimental.migration.v1.status`）
- 响应体 `V1MigrationStatus` 联合类型 [E: packages/protocol/src/groups/migration.ts:10]：
  - `{ status: "required" | "completed" }`
  - `{ status: "running", progress: { label: string, numerator?: number, denominator?: number } }`
  - `{ status: "error", error: string }`
- `packages/server/src/handlers/migration.ts` 直接转调 `@opencode/core/database/v1-migration` 的 `V1Migration.status()`（该文件为 `#v1-migration` 路径别名重导出） [E: packages/server/src/handlers/migration.ts:6] [E: packages/core/src/database/v1-migration.ts:1]。

## Sources

- `packages/core/src/v1/config/migrate.ts`
- `packages/core/src/config/normalize.ts`
- `packages/protocol/src/groups/migration.ts`
- `packages/server/src/handlers/migration.ts`
- `packages/core/src/database/v1-migration.ts`

## 相关

- [config.v1-core](./v1-core.md) — V1 legacy schema 原型
- [config.v2-schema](./v2-schema.md) — V2 核心配置 Schema
- [config.v2-integrations](./v2-integrations.md) — V2 集成配置 Schema
- [persistence.database](../../subsystems/persistence/database.md) — SQLite 数据库与历史迁移
- [server-api.v2-routes-ext](../server-api/v2-routes-ext.md) — 实验性 HTTP 端点目录
