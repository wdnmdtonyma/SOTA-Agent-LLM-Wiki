---
id: config.v1-core
title: 保留的 V1 Legacy 配置 Schema（packages/core/src/v1/config）
kind: surface
tier: T1
v: shared
source:
  - packages/core/src/v1/config/agent.ts
  - packages/core/src/v1/config/command.ts
  - packages/core/src/v1/config/mcp.ts
  - packages/core/src/v1/config/permission.ts
  - packages/core/src/v1/config/plugin.ts
  - packages/core/src/v1/config/provider.ts
  - packages/core/src/v1/config/provider-options.ts
symbols: [ConfigAgentV1.Info, ConfigCommandV1.Info, ConfigMCPV1.Info, ConfigPermissionV1.Info, ConfigPermissionV1.Entries, ConfigPluginV1.Spec, ConfigProviderV1.Info, ConfigProviderOptionsV1.provider, ConfigProviderOptionsV1.compatibleModel]
related: [config.migration, config.v2-schema, config.v2-integrations, agent.config]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 已删除 `packages/opencode/` 运行时，但为兼容存量 `opencode.json` 与 Markdown Agent 文件，在 `packages/core/src/v1/config/` 中保留了 7 个 V1 legacy Schema/辅助模块（`agent`、`command`、`mcp`、`permission`、`plugin`、`provider`、`provider-options`），仅供 `ConfigNormalize` 与 `ConfigAgentPlugin` 读取并交给 `ConfigMigrateV1` 转换。

## 能回答的问题

- `packages/core/src/v1/config/` 中保留了哪些 V1 schema 文件，它们各自服务于哪条兼容路径？
- V1 `permission` 为什么要解码成 `[key, rule][]` 元组数组而不是普通 JS 对象？
- V1 `agent` 如何把未知扩展字段收进 `options`，并将旧 `tools` 布尔表合并进 `permission`？
- V1 `mcp` 中的 `protocol` 字段为何是特例？
- `provider-options.ts` 如何拆分 `@ai-sdk/openai-compatible` 的 `settings` 与透传 `body`？

## V1 模块清单

这 7 个模块**不直接驱动 V2 运行时**；V2 唯一活跑配置模型见 [config.v2-schema](./v2-schema.md) 与 [config.v2-integrations](./v2-integrations.md)，转换逻辑见 [config.migration](./migration.md)。

| 文件 | 导出命名空间 | 关键结构与兼容细节 |
|---|---|---|
| `agent.ts` | `ConfigAgentV1` | 使用 `Schema.StructWithRest` 接收额外未知键并在 `normalize` 中并入 `options`；`color` 允许 6 位十六进制或 7 个主题名（`primary`/`secondary`/`accent`/`success`/`warning`/`error`/`info`）；将旧 `tools` 布尔表（`write`/`patch` 映射为 `edit`）合入 `permission`（用 `Map` 保留首次键顺序，后写覆盖值）；`steps ?? maxSteps` 统一为 `steps` [E: packages/core/src/v1/config/agent.ts:7] [E: packages/core/src/v1/config/agent.ts:43] [E: packages/core/src/v1/config/agent.ts:52] |
| `command.ts` | `ConfigCommandV1` | 单纯字段结构：`template`（必填）、`description`、`agent`、`model`、`variant`、`subtask` [E: packages/core/src/v1/config/command.ts:5] |
| `mcp.ts` | `ConfigMCPV1` | `Local` / `Remote` 联合体（`discriminator: "type"`）；使用 `enabled`（而非 V2 `disabled`）、单个正整数 `timeout`（默认注释为 5000ms）与 camelCase `OAuth` 字段（`clientId`/`clientSecret`/`callbackPort`/`redirectUri`）；**特例**：已提前接收 V2 键 `protocol`（`ConfigMCP.Protocol`），因为跨 Agent 配置工具仍沿用 V1 布局 [E: packages/core/src/v1/config/mcp.ts:18] [E: packages/core/src/v1/config/mcp.ts:28] [E: packages/core/src/v1/config/mcp.ts:32] |
| `permission.ts` | `ConfigPermissionV1` | `Action = "ask" \| "allow" \| "deny"`；`Entries` 通过 `Object.entries` 转为有序元组数组以保留 authoring 顺序（因权限采用 last-match-wins，而 Effect 不保证解码对象键顺序）；`question`/`websearch`/`doom_loop` 约束为纯标量 `Action`，不可为子对象 [E: packages/core/src/v1/config/permission.ts:5] [E: packages/core/src/v1/config/permission.ts:11] [E: packages/core/src/v1/config/permission.ts:27] |
| `plugin.ts` | `ConfigPluginV1` | `Spec = string \| [string, Record<string, unknown>]` [E: packages/core/src/v1/config/plugin.ts:8] |
| `provider.ts` | `ConfigProviderV1` | 包含 `api`、`name`、`env`、`id`、`npm`、`whitelist`/`blacklist`、`options`（含 `setCacheKey`、`enterpriseUrl`、`timeout`/`headerTimeout`/`chunkTimeout`）与 `models`（含 `interleaved`、`cost.context_over_200k`、`modalities`、`status`、`provider.{npm,api}`、`variants`） [E: packages/core/src/v1/config/provider.ts:8] [E: packages/core/src/v1/config/provider.ts:77] |
| `provider-options.ts` | `ConfigProviderOptionsV1` | `provider()` 将 `headers`（仅字符串值）与 `body` 从 `options` 剥离出来作为顶层叠加项；`compatibleModel()` 针对 V1 `@ai-sdk/openai-compatible`，只把 13 个已知键（`apiKey`/`baseURL`/`headers`/`body`/`extraBody`/`timeout`/`chunkTimeout`/`headerTimeout`/`disabled`/`reasoningEffort`/`textVerbosity`/`user`/`strictJsonSchema`）放进 `settings`，其余未知键全部移入透传 `body` [E: packages/core/src/v1/config/provider-options.ts:13] [E: packages/core/src/v1/config/provider-options.ts:36] [E: packages/core/src/v1/config/provider-options.ts:52] |

## Sources

- `packages/core/src/v1/config/agent.ts`
- `packages/core/src/v1/config/command.ts`
- `packages/core/src/v1/config/mcp.ts`
- `packages/core/src/v1/config/permission.ts`
- `packages/core/src/v1/config/plugin.ts`
- `packages/core/src/v1/config/provider.ts`
- `packages/core/src/v1/config/provider-options.ts`

## 相关

- [config.migration](./migration.md) — `ConfigMigrateV1` 与 `ConfigNormalize` 的完整转换规则
- [config.v2-schema](./v2-schema.md) — 2.x 目标核心配置 Schema
- [config.v2-integrations](./v2-integrations.md) — 2.x 目标集成配置 Schema
- [agent.config](../agents/config.md) — Markdown Agent 文件触发 V1 解码的条件
