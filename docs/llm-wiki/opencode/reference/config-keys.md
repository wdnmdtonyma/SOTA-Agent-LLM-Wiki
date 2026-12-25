---
id: ref.config-keys
title: OpenCode 2.x 配置键全集与 V1 迁移映射
kind: catalog
tier: T3
v: v2
source:
  - packages/schema/src/config.ts
  - packages/schema/src/config/agent.ts
  - packages/schema/src/config/command.ts
  - packages/schema/src/config/compaction.ts
  - packages/schema/src/config/experimental.ts
  - packages/schema/src/config/flag.ts
  - packages/schema/src/config/formatter.ts
  - packages/schema/src/config/identity.ts
  - packages/schema/src/config/lsp.ts
  - packages/schema/src/config/mcp.ts
  - packages/schema/src/config/media.ts
  - packages/schema/src/config/model.ts
  - packages/schema/src/config/plugin.ts
  - packages/schema/src/config/policy.ts
  - packages/schema/src/config/provider.ts
  - packages/schema/src/config/reference.ts
  - packages/schema/src/config/shell.ts
  - packages/schema/src/config/tool-output.ts
  - packages/schema/src/config/warming.ts
  - packages/schema/src/config/watcher.ts
  - packages/schema/src/config/websearch.ts
  - packages/schema/src/config/worktree.ts
  - packages/core/src/v1/config/migrate.ts
symbols:
  - Config.Info
  - Config.Patch
  - ConfigExperimental.Info
  - ConfigFlag.registry
  - ConfigProvider.Info
  - ConfigMigrateV1
related:
  - config.v2-schema
  - config.v2-integrations
  - config.v1-core
  - config.migration
  - persistence.config-loading
  - ref.env-vars
  - ref.permission-actions
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/schema/src/config.ts` 定义 OpenCode 2.x 顶层 **`Config.Info` 共 32 个配置键**，下辖 21 个 `packages/schema/src/config/*.ts` 子模块（含 `experimental` 下的 **11 个显式非 Flag 键 + 21 个 `ConfigFlag.registry` 布尔开关**）；`packages/core/src/v1/config/migrate.ts` 负责把 V1 的 agent/command/mcp/provider/model/permission 键结构迁移到 2.x Schema。

## 能回答的问题

- `Config.Info` 的全部 32 个顶层键及类型是什么？
- `agents`、`commands`、`compaction`、`formatter`、`lsp`、`mcp`、`media`、`providers`、`identities`、`warming`、`worktree` 等子对象包含哪些字段？
- `experimental` 区块有哪些非 Flag 配置项与废弃兼容项？
- V1 配置（如 `tools`/`permission`/`task`/`bash`/`subtask`/`enabled`/`npm`/`api`/`setCacheKey`/`enterpriseUrl`/`interleaved`/`context_over_200k`）如何映射到 2.x 字段？

## 1. 顶层 `Config.Info` 全部 32 键（`packages/schema/src/config.ts`）

| # | 键名 | 类型 / 子 Schema | 行号 | 说明 |
|---:|---|---|---:|---|
| 1 | `$schema` | `string?` | [E: packages/schema/src/config.ts:28] | JSON Schema URI |
| 2 | `shell` | `string?` | [E: packages/schema/src/config.ts:31] | 默认 shell 路径 |
| 3 | `model` | `ConfigModel.Selection?` | [E: packages/schema/src/config.ts:34] | `"provider/model#variant"` 或 `{ providerID, model, variant? }` |
| 4 | `default_agent` | `string?` | [E: packages/schema/src/config.ts:37] | 默认主代理 ID |
| 5 | `update` | `"disable" \| "notify" \| "auto"?` | [E: packages/schema/src/config.ts:40] | 自动更新策略 |
| 6 | `share` | `"manual" \| "auto" \| "disabled"?` | [E: packages/schema/src/config.ts:43] | 会话分享策略 |
| 7 | `enterprise` | `{ url? }?` | [E: packages/schema/src/config.ts:46] | 企业服务地址 |
| 8 | `username` | `string?` | [E: packages/schema/src/config.ts:53] | 自定义用户名 |
| 9 | `timezone` | `string?` | [E: packages/schema/src/config.ts:56] | 默认时区 |
| 10 | `automations` | `boolean?` | [E: packages/schema/src/config.ts:59] | 是否启用自动化任务 |
| 11 | `permissions` | `Permission.Ruleset?` | [E: packages/schema/src/config.ts:63] | 全局权限规则数组（`{ action, resource, effect }`） |
| 12 | `policies` | `ConfigPolicy.Info[]?` | [E: packages/schema/src/config.ts:66] | 顶层受管策略（11 种 `ConfigPolicy.Action`） |
| 13 | `agents` | `Record<string, ConfigAgent.Info>?` | [E: packages/schema/src/config.ts:69] | Agent 覆盖与自定义 |
| 14 | `snapshots` | `boolean?` | [E: packages/schema/src/config.ts:72] | 文件快照开关 |
| 15 | `watcher` | `ConfigWatcher.Info?` | [E: packages/schema/src/config.ts:75] | 文件监视忽略规则 |
| 16 | `formatter` | `ConfigFormatter.Info?` | [E: packages/schema/src/config.ts:78] | 格式化器开关或映射 |
| 17 | `lsp` | `ConfigLSP.Info?` | [E: packages/schema/src/config.ts:81] | LSP 开关或 server 映射 |
| 18 | `media` | `ConfigMedia.Info?` | [E: packages/schema/src/config.ts:84] | 图像缩放与大小限制 |
| 19 | `tool_output` | `ConfigToolOutput.Info?` | [E: packages/schema/src/config.ts:87] | 工具输出行数/字节截断上限 |
| 20 | `mcp` | `ConfigMCP.Info?` | [E: packages/schema/src/config.ts:90] | MCP 超时与服务器表 |
| 21 | `compaction` | `ConfigCompaction.Info?` | [E: packages/schema/src/config.ts:93] | 上下文压缩策略 |
| 22 | `skills` | `string[]?` | [E: packages/schema/src/config.ts:96] | 额外 skill 搜索路径 |
| 23 | `commands` | `Record<string, ConfigCommand.Info>?` | [E: packages/schema/src/config.ts:99] | 自定义斜杠命令 |
| 24 | `instructions` | `string[]?` | [E: packages/schema/src/config.ts:102] | 额外指令文件列表 |
| 25 | `references` | `ConfigReference.Info?` | [E: packages/schema/src/config.ts:105] | Git/本地参考仓库映射 |
| 26 | `websearch` | `false \| { provider: "random" \| WebSearch.ID }?` | [E: packages/schema/src/config.ts:108] | Web 搜索开关与提供商 |
| 27 | `plugins` | `(string \| { package, options? })[]?` | [E: packages/schema/src/config.ts:111] | 插件清单 |
| 28 | `worktree` | `ConfigWorktree.Info?` | [E: packages/schema/src/config.ts:114] | Worktree 父目录 |
| 29 | `warming` | `boolean \| ConfigWarming.Info?` | [E: packages/schema/src/config.ts:117] | 提示词缓存保活 |
| 30 | `providers` | `Record<string, ConfigProvider.Info>?` | [E: packages/schema/src/config.ts:120] | Provider 与模型覆写 |
| 31 | `identities` | `Record<string, ConfigIdentity.Info>?` | [E: packages/schema/src/config.ts:121] | 企业 OIDC/command 身份源 |
| 32 | `experimental` | `ConfigExperimental.Info?` | [E: packages/schema/src/config.ts:125] | 实验设置与 21 个 Flag |

另外导出轻量局部补丁 Schema `Config.Patch`：`{ shell?, agents?: Record<NonEmptyString, { model? }>, experimental? }` [E: packages/schema/src/config.ts:132]。

## 2. 子 Schema 键全集（`packages/schema/src/config/*.ts`）

| 子模块 | 完整字段列表 |
|---|---|
| `agent.ts` | `model`, `request`（`headers`, `body`）, `system`, `description`, `mode`（`subagent \| primary \| all`）, `hidden`, `color`（`#RRGGBB`，非法值解码忽略）, `steps`, `disabled`, `permissions` [E: packages/schema/src/config/agent.ts:12] |
| `command.ts` | `template`（必填）, `description`, `agent`, `model`, `subagent`, `subtask`（deprecated alias） [E: packages/schema/src/config/command.ts:7] |
| `compaction.ts` | `auto`, `background`（默认 `true`）, `keep`（`{ tokens? }`）, `buffer`（`"1%".."99%"` 或 `NonNegativeInt`） [E: packages/schema/src/config/compaction.ts:16] |
| `formatter.ts` | `boolean \| Record<string, Entry>`；`Entry`: `disabled`, `command`, `environment`, `extensions` [E: packages/schema/src/config/formatter.ts:6] |
| `identity.ts` | `oidc`: `name`, `issuer`, `client_id`, `client_secret`, `scope`, `token`（`access \| id`）, `callback_port`, `redirect_uri`；`command`: `name`, `command: string[]` [E: packages/schema/src/config/identity.ts:13] [E: packages/schema/src/config/identity.ts:40] |
| `lsp.ts` | `boolean \| Record<string, { disabled: true } \| Server>`；`Server`: `command`, `extensions`, `disabled`, `env`, `initialization` [E: packages/schema/src/config/lsp.ts:10] |
| `mcp.ts` | `timeout`, `servers`（`Record<string, Mcp.ServerConfig>`） [E: packages/schema/src/config/mcp.ts:19] |
| `media.ts` | `image`: `auto_resize`, `max_width`, `max_height`, `max_base64_bytes` [E: packages/schema/src/config/media.ts:6] |
| `model.ts` | 短串 `^[^/#]+/[^#]+(?:#[^#]+)?$` 或 `{ providerID, model, variant? }` [E: packages/schema/src/config/model.ts:19] |
| `plugin.ts` | `string \| { package, options? }` 数组 [E: packages/schema/src/config/plugin.ts:6] |
| `policy.ts` | `{ action: ConfigPolicy.Action (11 项), resource, effect: "allow" \| "deny" }`（参见 [权限 Action 目录](./permission-actions.md)） [E: packages/schema/src/config/policy.ts:24] |
| `provider.ts` | Provider 级：`canonical`, `name`, `env`, `package`, `compatibility`, `settings`, `headers`, `body`, `identity`, `discovery`（`format: openai \| openrouter \| litellm`, `path?`）, `models`；Model 级：`modelID`, `type`, `family`, `name`, `releaseDate`, `compatibility`, `package`, `realtime`, `settings`, `headers`, `body`, `capabilities`（含 `reasoning`）, `variants`（禁止覆写 `cache`）, `cost`, `disabled`, `limit` [E: packages/schema/src/config/provider.ts:91] [E: packages/schema/src/config/provider.ts:130] |
| `reference.ts` | `Record<string, string \| Git \| Local>`；`Git`: `repository`, `branch`, `description`, `hidden`；`Local`: `path`, `description`, `hidden` [E: packages/schema/src/config/reference.ts:6] |
| `shell.ts` | `ConfigShell.Option`: `path`, `name`, `acceptable`（运行时选项结构） [E: packages/schema/src/config/shell.ts:5] |
| `tool-output.ts` | `max_lines`, `max_bytes` [E: packages/schema/src/config/tool-output.ts:6] |
| `warming.ts` | `boolean \| { prompt?, interval?: "auto" \| Duration, duration?: Duration }`（默认 `"auto"` / `"30 minutes"`） [E: packages/schema/src/config/warming.ts:6] |
| `watcher.ts` | `ignore: string[]?` [E: packages/schema/src/config/watcher.ts:6] |
| `websearch.ts` | `false \| { provider: "random" \| WebSearch.ID }` [E: packages/schema/src/config/websearch.ts:6] |
| `worktree.ts` | `directory`（必填非空字符串） [E: packages/schema/src/config/worktree.ts:5] |

## 3. `ConfigExperimental.Info`（11 个显式键 + 21 个 Flag 键）

21 个布尔 Flag 键由 `Record.map(ConfigFlag.registry, ...)` 自动展开（完整清单见 [环境变量与 Flag 目录](./env-vars.md)） [E: packages/schema/src/config/experimental.ts:25]；其余 **11** 个显式键如下：

| 键名 | 类型 | 状态 / 默认 | 源码 |
|---|---|---|---|
| `portable_shell_scanner` | `boolean?` | Deprecated（内建扫描器已常开） | [E: packages/schema/src/config/experimental.ts:11] |
| `codemode_vm` | `boolean?` | Deprecated（Code Mode 恒运行在 VM） | [E: packages/schema/src/config/experimental.ts:14] |
| `session_tools` | `boolean?` | Deprecated（本地会话已常开） | [E: packages/schema/src/config/experimental.ts:17] |
| `all_flags` | `boolean?` | 除 `optInOnly` 外全部启用（等价 `OPENCODE_FLAGS=all`） | [E: packages/schema/src/config/experimental.ts:20] |
| `video_generate` | `boolean \| { model?, duration? }` | `generate_video` 工具默认模型与时长 | [E: packages/schema/src/config/experimental.ts:33] |
| `part_rows` | `boolean?` | 默认 `true`；写入独立 `session_part` 行 | [E: packages/schema/src/config/experimental.ts:50] |
| `image_generate` | `boolean \| { model? }` | `generate_image` 工具默认模型 | [E: packages/schema/src/config/experimental.ts:54] |
| `subagent_depth` | `NonNegativeInt?` | 默认 `2` | [E: packages/schema/src/config/experimental.ts:68] |
| `location_idle_timeout` | `DurationFromString \| false` | 默认 `"60 minutes"` | [E: packages/schema/src/config/experimental.ts:71] |
| `machine_relays` | `RelayUrl[] \| false` | Iroh 中继 URL，`false`/`[]` 仅直连 UDP | [E: packages/schema/src/config/experimental.ts:77] |
| `policies` | `ConfigPolicy.Info[]?` | Deprecated（改用顶层 `policies`） | [E: packages/schema/src/config/experimental.ts:83] |

## 4. V1 → V2 迁移键映射表（`packages/core/src/v1/config/migrate.ts`）

| V1 来源 | V1 键 / 值 | 2.x 目标键 / 值 | 锚点 |
|---|---|---|---|
| 权限动作 | `write` / `patch` / `apply_patch` | `edit` | [E: packages/core/src/v1/config/migrate.ts:30] |
| 权限动作 | `task` / `bash` | `subagent` / `shell` | [E: packages/core/src/v1/config/migrate.ts:31] |
| 权限动作 | `experimental_image_generate` / `experimental_video_generate` | `generate_image` / `generate_video` | [E: packages/core/src/v1/config/migrate.ts:38] |
| Agent | `options` + `temperature` + `top_p` | `request.body` | [E: packages/core/src/v1/config/migrate.ts:43] |
| Agent | `prompt` / `disable` / `permission` / `model`+`variant` | `system` / `disabled` / `permissions` / `model`（含 `#variant`） | [E: packages/core/src/v1/config/migrate.ts:49] |
| Agent | 非 `#RRGGBB` 主题色名 | 回退 `"#aaaaaa"` | [E: packages/core/src/v1/config/migrate.ts:57] |
| Command | `subtask` / `model`+`variant` | `subagent` / `model` | [E: packages/core/src/v1/config/migrate.ts:65] |
| MCP | `enabled` / `timeout: number` | `disabled = !enabled` / `{ startup, catalog, execution }` | [E: packages/core/src/v1/config/migrate.ts:91] |
| MCP OAuth | `clientId` / `clientSecret` / `callbackPort` / `redirectUri` | `client_id` / `client_secret` / `callback_port` / `redirect_uri` | [E: packages/core/src/v1/config/migrate.ts:107] |
| Provider ID | `azure-cognitive-services` / `google-vertex-anthropic` | `azure` / `google-vertex`（后者仅给 Claude 模型挂 `@ai-sdk/google-vertex/anthropic`） | [E: packages/core/src/v1/config/migrate.ts:189] |
| Provider | `npm` / `api` / `setCacheKey` / `enterpriseUrl` | `package`（原生或 `aisdk(...)`） / `settings.baseURL` / `compatibility.supportsPromptCacheKey` / 丢弃（已存凭据） | [E: packages/core/src/v1/config/migrate.ts:128] |
| Model | `id` / `tool_call` / `modalities` / `status: "deprecated"` | `modelID` / `capabilities.tools` / `capabilities.{input,output}` / `disabled: true` | [E: packages/core/src/v1/config/migrate.ts:199] |
| Model | `options.thinking.blockBinding: false` / `interleaved` | `compatibility.supportsThinkingBlockBinding: false` / `Model.compatibility(interleaved)` | [E: packages/core/src/v1/config/migrate.ts:196] |
| Model | `cost.context_over_200k` / `variants.<id>.disabled` | `cost[]` 追加 `tier: { type: "context", size: 200_000 }` / 丢弃 `disabled` | [E: packages/core/src/v1/config/migrate.ts:226] |

## Sources

- `packages/schema/src/config.ts`
- `packages/schema/src/config/*.ts`（21 个子模块）
- `packages/core/src/v1/config/migrate.ts`

## 相关

- [V2 配置 Schema](../surface/config/v2-schema.md)
- [V2 集成与 MCP 配置](../surface/config/v2-integrations.md)
- [V1 核心配置](../surface/config/v1-core.md)
- [V1 → V2 配置迁移](../surface/config/migration.md)
- [配置加载子系统](../subsystems/persistence/config-loading.md)
- [环境变量与 Flag 目录](./env-vars.md)
- [权限 Action 目录](./permission-actions.md)
