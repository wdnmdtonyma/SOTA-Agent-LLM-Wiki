---
id: rpc.mcp-skills-plugin-methods
title: mcp/skills/plugin/app 方法
kind: rpc
tier: T1
source: [codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/plugin.rs, codex-rs/app-server-protocol/src/protocol/v2/plugin_search.rs, codex-rs/app-server-protocol/src/protocol/v2/apps.rs, codex-rs/app-server-protocol/src/protocol/v2/mcp.rs, codex-rs/app-server-protocol/src/protocol/v2/memory.rs, codex-rs/app-server/src/request_processors/plugins.rs, codex-rs/app-server/src/request_processors/plugins/search.rs, codex-rs/app-server/src/request_processors/memory_status.rs]
symbols: [MemoryStatusParams, MemoryStatusResponse, SkillsListParams, SkillsListResponse, SkillsExtraRootsSetParams, MarketplaceAddParams, PluginListParams, PluginSearchParams, PluginSearchResponse, PluginSummary, PluginDisabledReason, PluginInstallParams, PluginShareSaveResponse, PluginShareContext, SkillInterface, HookMetadata, AppsListParams, AppsReadParams, AppsReadResponse, AppsInstalledParams, AppsInstalledResponse, ListMcpServerStatusParams, McpServerToolCallParams]
related: [rpc.overview, rpc.notifications-system, rpc.thread-methods, subsys.mcp.client, subsys.config-auth.plugins, subsys.config-auth.skills]
evidence: explicit
status: verified
updated: f8cc658d46
---

> mcp/skills/plugin/app 方法是 app-server 对 MCP server、skills roots/config、marketplace、plugin install/share/read 和 app connector catalog 的 client request catalog。

## 能回答的问题

- skills、marketplace、plugin、app、mcpServer 当前有哪些 wire method？
- `config/mcpServer/reload` 属于哪个 catalog？
- MCP OAuth、status、resource read 和 tool call 使用哪些 params/response 类型？
- plugin share/install/read/list 方法如何分组？
- `memory/status` 是否在本 catalog？

## 字段模型

skills、marketplace 和 plugin 类型集中在 `v2/plugin.rs`；app connector 的 list/read/installed types 在 `v2/apps.rs`；MCP status/resource/tool/OAuth/reload 类型在 `v2/mcp.rs`。[E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:21][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:34][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:132][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:12][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:31][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:176][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:224][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:51][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:131]

`app/read` 一次读取最多 100 个 app ids，可选择返回 display-only public tool summaries，并把找不到的 ids 放进 `missing_app_ids`。`app/installed` 读取已提交的 runtime connector snapshot，可按 thread effective config 计算，并可先 force refresh；每项明确 `enabled` 与 model-visible `callable`。[E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:176][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:224][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:31][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:52][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:55]

`plugin/list` params 含 `forceRefetch`：默认 false。[E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:132][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:143] `plugin/reconcile` 用 optional `reason` 并返回 `changedPlugins` 与 failed remote plugin ids。[E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:202][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:214]

experimental `plugin/search` 以 `searchTerm` 搜索 remote plugin catalog，支持 Global/Workspace/Personal scope、cursor 和 limit。空查询或 Plugins disabled 返回空；无 Codex-backend auth 时跳过 remote catalog，本地 marketplace 仍可能出结果。RemotePlugin 关闭时 remote scope 只允许 Workspace，limit 默认 16 且最大 1,000，plugin sharing 关闭时会过滤 shared marketplace 结果。[E: codex-rs/app-server-protocol/src/protocol/v2/plugin_search.rs:11][E: codex-rs/app-server-protocol/src/protocol/v2/plugin_search.rs:26][E: codex-rs/app-server/src/request_processors/plugins/search.rs:10][E: codex-rs/app-server/src/request_processors/plugins/search.rs:11][E: codex-rs/app-server/src/request_processors/plugins/search.rs:41][E: codex-rs/app-server/src/request_processors/plugins/search.rs:48][E: codex-rs/app-server/src/request_processors/plugins/search.rs:63][E: codex-rs/app-server/src/request_processors/plugins/search.rs:75][E: codex-rs/app-server/src/request_processors/plugins/search.rs:105]

`PluginSummary` 用 `id` 标识 plugin；`installed_path: Option<LegacyAppPathString>`（wire 名 `installedPath`）返回 `localVersion` 在 app-server 主机上的绝对目录（未解析时为 `None`/`null`，可能不同于 `source`），覆盖 `plugin/list`、`plugin/installed`、`plugin/read`、`plugin/share/list` 以及 `plugin/search` 命中的本地 marketplace 条目。`PluginDisabledReason` 覆盖 admin 禁用、plan 不合资格、所需 app 不可用与 unknown。[E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:704][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:716][E: codex-rs/app-server/src/request_processors/plugins.rs:208][E: codex-rs/app-server/src/request_processors/plugins/search.rs:244][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:693]

App metadata 当前包含 categories、screenshots、developer/version、install/composer flags；旧 `firstPartyType` 已不在目标 wire shape。`app/read` 的 public tool summary 则明确提供 enable/read-only/disabled-reason 信息。[E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:100][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:110][E: codex-rs/app-server-protocol/src/protocol/v2/apps.rs:176]

plugin wire types 仍保留四组字段：`PluginShareSaveResponse` 与 `PluginShareContext` 都有 optional `canPublishToWorkspace`；`SkillInterface` 有 remote `iconSmallUrl`/`iconLargeUrl`；`HookMetadata` 有 optional `additionalContextLimit`，其中 null 使用 2,500 tokens、0 禁用 spill。[E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:301][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:305][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:494][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:504][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:506][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:589][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:599][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:749][E: codex-rs/app-server-protocol/src/protocol/v2/plugin.rs:760]

`skills/list` 使用 shared-read config serialization scope，而 skills config write、marketplace mutation 和 plugin install/uninstall 使用 global config serialization。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1032][E: codex-rs/app-server-protocol/src/protocol/common.rs:1037][E: codex-rs/app-server-protocol/src/protocol/common.rs:1047][E: codex-rs/app-server-protocol/src/protocol/common.rs:1186][E: codex-rs/app-server-protocol/src/protocol/common.rs:1191][E: codex-rs/app-server-protocol/src/protocol/common.rs:1196]

experimental `memory/status` 与 `memory/reset` 同属 memory RPC：`memory/reset` 的权威 catalog 在 thread 方法页；本页是 `MemoryStatusParams` / `MemoryStatusResponse` 的权威行。params 可带 `minConsolidatedThreads`（默认 20，范围 1..=4096），response 只给 `v2ConsolidatedThreads` 与 `v2Ready`，不暴露 memory 正文。[E: codex-rs/app-server-protocol/src/protocol/common.rs:792][E: codex-rs/app-server-protocol/src/protocol/v2/memory.rs:28][E: codex-rs/app-server-protocol/src/protocol/v2/memory.rs:37][E: codex-rs/app-server/src/request_processors/memory_status.rs:9][E: codex-rs/app-server/src/request_processors/memory_status.rs:13]

MCP 请求现在可按 environment 定位：`ListMcpServerStatusParams` 与 `McpResourceReadParams` 带 optional `connector_id`、`environment_id`，tool call 与 OAuth login params 带 optional `environment_id`；`McpServerStatus` 增加 `environment_id`、`http_url`（`RedactedString`）与 `tool_list_meta`，OAuth login response 带 optional `login_id`。[E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:70][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:74][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:144][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:147][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:232][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:327][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:93][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:103][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:108][E: codex-rs/app-server-protocol/src/protocol/v2/mcp.rs:360]

## 方法 catalog

本 catalog 覆盖 **31** 个 skills/marketplace/plugin/app/mcp/memory 方法（含 experimental `memory/status`）。Agent message board 的 9 个工具名不在本 RPC 表，由 `Feature::AgentMessageBoard` 门控，见 `config.skills-plugins-features`。


| Variant | Wire method | Params type | Response type | Gate | Evidence |
|---|---|---|---|---|---|
| `MemoryStatus` | `memory/status` | `v2::MemoryStatusParams` | `v2::MemoryStatusResponse` | experimental: memory/status | [E: codex-rs/app-server-protocol/src/protocol/common.rs:793] |
| `SkillsList` | `skills/list` | `v2::SkillsListParams` | `v2::SkillsListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1032] |
| `SkillsExtraRootsSet` | `skills/extraRoots/set` | `v2::SkillsExtraRootsSetParams` | `v2::SkillsExtraRootsSetResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1037] |
| `HooksList` | `hooks/list` | `v2::HooksListParams` | `v2::HooksListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1042] |
| `MarketplaceAdd` | `marketplace/add` | `v2::MarketplaceAddParams` | `v2::MarketplaceAddResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1047] |
| `MarketplaceRemove` | `marketplace/remove` | `v2::MarketplaceRemoveParams` | `v2::MarketplaceRemoveResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1052] |
| `MarketplaceUpgrade` | `marketplace/upgrade` | `v2::MarketplaceUpgradeParams` | `v2::MarketplaceUpgradeResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1057] |
| `PluginList` | `plugin/list` | `v2::PluginListParams` | `v2::PluginListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1062] |
| `PluginSearch` | `plugin/search` | `v2::PluginSearchParams` | `v2::PluginSearchResponse` | experimental: plugin/search | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1068] |
| `PluginInstalled` | `plugin/installed` | `v2::PluginInstalledParams` | `v2::PluginInstalledResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1073] |
| `PluginReconcile` | `plugin/reconcile` | `v2::PluginReconcileParams` | `v2::PluginReconcileResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1078] |
| `PluginRead` | `plugin/read` | `v2::PluginReadParams` | `v2::PluginReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1083] |
| `PluginSkillRead` | `plugin/skill/read` | `v2::PluginSkillReadParams` | `v2::PluginSkillReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1088] |
| `PluginShareSave` | `plugin/share/save` | `v2::PluginShareSaveParams` | `v2::PluginShareSaveResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1093] |
| `PluginShareUpdateTargets` | `plugin/share/updateTargets` | `v2::PluginShareUpdateTargetsParams` | `v2::PluginShareUpdateTargetsResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1098] |
| `PluginShareList` | `plugin/share/list` | `v2::PluginShareListParams` | `v2::PluginShareListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1103] |
| `PluginShareCheckout` | `plugin/share/checkout` | `v2::PluginShareCheckoutParams` | `v2::PluginShareCheckoutResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1108] |
| `PluginShareDelete` | `plugin/share/delete` | `v2::PluginShareDeleteParams` | `v2::PluginShareDeleteResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1113] |
| `AppsRead` | `app/read` | `v2::AppsReadParams` | `v2::AppsReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1118] |
| `AppsList` | `app/list` | `v2::AppsListParams` | `v2::AppsListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1123] |
| `AppsInstalled` | `app/installed` | `v2::AppsInstalledParams` | `v2::AppsInstalledResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1128] |
| `SkillsConfigWrite` | `skills/config/write` | `v2::SkillsConfigWriteParams` | `v2::SkillsConfigWriteResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1186] |
| `PluginInstall` | `plugin/install` | `v2::PluginInstallParams` | `v2::PluginInstallResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1191] |
| `PluginUninstall` | `plugin/uninstall` | `v2::PluginUninstallParams` | `v2::PluginUninstallResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1196] |
| `McpServerOauthLogin` | `mcpServer/oauth/login` | `v2::McpServerOauthLoginParams` | `v2::McpServerOauthLoginResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1413] |
| `McpServerRefresh` | `config/mcpServer/reload` | `Option<()>` | `v2::McpServerRefreshResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1419] |
| `McpServerStatusList` | `mcpServerStatus/list` | `v2::ListMcpServerStatusParams` | `v2::ListMcpServerStatusResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1425] |
| `McpResourceRead` | `mcpServer/resource/read` | `v2::McpResourceReadParams` | `v2::McpResourceReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1431] |
| `McpServerEventStreamStart` | `mcpServer/event/stream/start` | `v2::McpServerEventStreamStartParams` | `v2::McpServerEventStreamStartResponse` | experimental: mcpServer/event/stream/start | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1438] |
| `McpServerEventStreamStop` | `mcpServer/event/stream/stop` | `v2::McpServerEventStreamStopParams` | `v2::McpServerEventStreamStopResponse` | experimental: mcpServer/event/stream/stop | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1445] |
| `McpServerToolCall` | `mcpServer/tool/call` | `v2::McpServerToolCallParams` | `v2::McpServerToolCallResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1451] |

## Sources

- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/plugin.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/plugin_search.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/apps.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/mcp.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/memory.rs`
- `codex-rs/app-server/src/request_processors/plugins.rs`
- `codex-rs/app-server/src/request_processors/memory_status.rs`
- `codex-rs/app-server/src/request_processors/plugins/search.rs`

## 相关

- `rpc.overview` -> [App-Server 协议总览](overview.md)
- `rpc.notifications-system` -> [server notifications: system](notifications-system.md)
- `rpc.thread-methods` -> [thread 方法](thread-methods.md)
