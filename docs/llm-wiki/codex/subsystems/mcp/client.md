---
id: subsys.mcp.client
title: MCP client runtime
kind: subsystem
tier: T2
source: [codex-rs/codex-mcp/src/runtime.rs, codex-rs/codex-mcp/src/binding.rs, codex-rs/codex-mcp/src/binding_clients.rs, codex-rs/codex-mcp/src/pagination.rs, codex-rs/codex-mcp/src/connection_manager.rs, codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs, codex-rs/codex-mcp/src/rmcp_client.rs, codex-rs/codex-mcp/src/connection_pool.rs, codex-rs/codex-mcp/src/server.rs, codex-rs/codex-mcp/src/resource_client.rs, codex-rs/codex-mcp/src/tools.rs, codex-rs/codex-mcp/src/elicitation.rs, codex-rs/rmcp-client/src/protocol_mode.rs, codex-rs/rmcp-client/src/elicitation_client_service.rs, codex-rs/core/src/mcp.rs, codex-rs/core/src/environment_selection/state/snapshot.rs, codex-rs/core/src/session/mcp.rs, codex-rs/core/src/session/cloud_plugins.rs, codex-rs/core/src/session/mcp_refresh.rs, codex-rs/core/src/session/mcp_prewarm.rs, codex-rs/core/src/session/mcp_runtime.rs, codex-rs/core/src/tools/handlers/mcp.rs, codex-rs/core/src/mcp_tool_call.rs, codex-rs/ext/mcp/src/plugin_contributor_state.rs, codex-rs/config/src/mcp_ema.rs, codex-rs/config/src/config_toml.rs, codex-rs/core/src/config/mod.rs]
symbols: [McpRuntime, McpConnectionPool, McpRuntimeInput, PublishedMcpRuntime, McpBinding, PreparedMcpCall, McpConnectionSet, McpResourceClient, McpRefresh, ElicitationRequestRouter, record_protocol_discovery_metrics, validate_mcp_server_name, prepare_mcp_call, list_available_server_capabilities]
related: [spine.extension-system, subsys.mcp.transports, subsys.mcp.oauth, subsys.mcp.name-qualification, subsys.mcp.connectors, spine.trace-mcp-call, tool.mcp-namespace-tools, tool.list-mcp-resources, tool.read-mcp-resource]
evidence: explicit
status: verified
updated: f8cc658d46
---

> MCP client 的线程级 owner 现在是 `McpRuntime`：它原子发布最新 `McpConnectionSet`，每个 model sampling step 捕获不可变 `McpBinding` 来构建广告目录和 resource tools；普通 MCP tool 真正执行前则再次 refresh，并从 call-time current binding 取得 client、metadata 与 approval authority。

## 能回答的问题

- MCP 配置、auth、plugin/capability 变化怎样触发 refresh？
- 新旧 connection set 在什么条件下复用或强制重连？
- 广告目录与最终 MCP call 为什么可能来自不同 binding？
- step-bound resource tools、thread-owned resource client 与 ordinary tool call 为什么读取三种视图？
- Codex Apps 的 hard refresh 怎样建立新的 publication？
- MCP initialize 怎样上报 protocol discovery metrics？
- `ToolInfo.namespace_description` 怎样进入 cache 并被 model-visible namespace 使用？
- package-style MCP server name（含 `/`、`@`）何时被接受？
- `mcp_enterprise_managed_auth` 怎样选 IdP，advertised server capabilities 存在哪？

## 1 三层状态

| 层 | 生命周期 | 一致性语义 |
|---|---|---|
| `McpRuntime` | 每个 Codex thread 一个 | `ArcSwap<PublishedMcpRuntime>` 原子发布最新 connections/config/auth；旧 snapshot 由现存 binding 持有。[E: codex-rs/codex-mcp/src/runtime.rs:147][E: codex-rs/codex-mcp/src/runtime.rs:148][E: codex-rs/codex-mcp/src/runtime.rs:167] |
| `McpConnectionSet` | 一次 runtime publication | 启动/复用 enabled servers，保存最新可发现的工具、资源与 metadata；`replace` 从当前 publication 做安全复用。[E: codex-rs/codex-mcp/src/runtime.rs:440][E: codex-rs/codex-mcp/src/runtime.rs:451] |
| `McpBinding` | 一次 captured runtime view | 冻结该 view 的 `tools`、prepared calls、config、plugin availability 与 exact clients；step capture 用它广告 tools，ordinary call 又会从 current runtime capture 一次。[E: codex-rs/codex-mcp/src/binding.rs:41][E: codex-rs/codex-mcp/src/binding.rs:104][E: codex-rs/codex-mcp/src/binding.rs:118][E: codex-rs/core/src/session/mcp_runtime.rs:63][E: codex-rs/core/src/session/mcp_runtime.rs:74] |

`McpRuntimeInput` 把 exact config、server projection、auth、environment/runtime context、Apps cache、selected capability roots 和 elicitation plumbing 聚成一次 publication 的输入。[E: codex-rs/codex-mcp/src/runtime.rs:116][E: codex-rs/codex-mcp/src/runtime.rs:134]

协议模式也属于 exact config：`McpProtocolMode` 有 `Legacy`（默认，2025-06-18 initialize）、`V20260728`（2026-07-28 discovery/lifecycle，允许回退 legacy）和 `DiscoverLocalStdio`（launch config 未声明版本时仍探测符合条件的本地 stdio server）。[E: codex-rs/rmcp-client/src/protocol_mode.rs:18][E: codex-rs/rmcp-client/src/protocol_mode.rs:23][E: codex-rs/rmcp-client/src/protocol_mode.rs:25][E: codex-rs/rmcp-client/src/protocol_mode.rs:28][E: codex-rs/rmcp-client/src/protocol_mode.rs:42][E: codex-rs/rmcp-client/src/protocol_mode.rs:48] feature `mcp_2026_07_28` 控制普通 server 的 mode，`codex_apps_mcp_2026_07_28` 控制 host-owned Apps 的 mode。[E: codex-rs/core/src/config/mod.rs:2318][E: codex-rs/core/src/config/mod.rs:2337] stdio 在 `V20260728` 下仍需 server env 的 `CODEX_MCP_PROTOCOL_VERSION=2026-07-28` 二次 opt-in，否则按 legacy 启动。[E: codex-rs/rmcp-client/src/protocol_mode.rs:55][E: codex-rs/rmcp-client/src/protocol_mode.rs:57] `DiscoverLocalStdio` 只用于非 Apps、本地环境、无 runtime auth provider、非 EMA auth 的 server。[E: codex-rs/codex-mcp/src/server.rs:121][E: codex-rs/codex-mcp/src/server.rs:126][E: codex-rs/codex-mcp/src/server.rs:131]

2026-07-28 连接可经线程间共享的 `McpConnectionPool` 复用：连接按 server identity、account、auth 状态、startup timeout 和 catalog item limit 匹配，各 chat 保留自己的 lease 与 elicitation authority；legacy 连接和启动时就请求输入的 server 保持私有。[E: codex-rs/codex-mcp/src/connection_pool.rs:78][E: codex-rs/codex-mcp/src/connection_pool.rs:83][E: codex-rs/core/src/mcp.rs:146]

## 2 Refresh 与 publication

session 的 `McpRefresh` 使用 atomic pending bit 加单 permit semaphore；多个 invalidation 被合并。取消发生在 publication 前时，guard 会把 dirty bit 放回去。[E: codex-rs/core/src/session/mcp_refresh.rs:17][E: codex-rs/core/src/session/mcp_refresh.rs:21][E: codex-rs/core/src/session/mcp_refresh.rs:128][E: codex-rs/core/src/session/mcp_refresh.rs:156]

`refresh_mcp_if_dirty` 在 gate 内重新检查 auth/plugin mode、解析 selected capability roots 与 executor discovery，再构造并发布 runtime；只有 pending 被耗尽才退出。`McpManager::runtime_config_for_step` 通过 `with_selected_root_file_systems` 把 `selected_root_file_systems(resolved_roots)` 注入 `McpServerContributionContext`，`CachedSelectedRoot` 用 `root` 与 `EnvironmentAccessKey::same_file_system` 共同判断缓存命中，并在 rebinding 时由 `PluginContributorState::cache_root` 整体替换条目。`Session::mcp_runtime_context` 用 `environments.mcp_executors()` 保留全部 ready handles 以及 `inherited_offline` startup 的 captured handle（不限 `is_remote()`）；cloud catalog 刷新与快照捕获在 `CloudCatalogPreparation` 中由单 permit `Semaphore` 串行化。[E: codex-rs/core/src/session/mcp.rs:250][E: codex-rs/core/src/mcp.rs:250][E: codex-rs/core/src/mcp.rs:651][E: codex-rs/ext/mcp/src/plugin_contributor_state.rs:83][E: codex-rs/ext/mcp/src/plugin_contributor_state.rs:197][E: codex-rs/core/src/session/mcp.rs:237][E: codex-rs/core/src/environment_selection/state/snapshot.rs:182][E: codex-rs/core/src/session/cloud_plugins.rs:19][E: codex-rs/core/src/session/cloud_plugins.rs:34]

普通 `McpRuntime::replace` 从当前 publication 复用兼容连接；`replace_fresh` 强制 fresh connections。[E: codex-rs/codex-mcp/src/runtime.rs:440][E: codex-rs/codex-mcp/src/runtime.rs:451]

Codex Apps 的 explicit hard refresh（`hard_refresh_latest_codex_apps_tools`）取得 refresh gate 后用 `claim_forced` 标记强制工作，重建 desired state 并以 `replace_fresh` 发布新 clients；后续 ordinary call 仍按 call-time `prepare_call` 解析。[E: codex-rs/core/src/session/mcp.rs:460][E: codex-rs/core/src/session/mcp.rs:465][E: codex-rs/core/src/session/mcp.rs:472][E: codex-rs/core/src/session/mcp.rs:498]

## 3 Step binding 与 call authority

每个 step 在 `mcp_runtime_for_step` 比较 selected capability roots（以及 OAuth 凭据恢复），必要时标 dirty、完成 refresh，再用 `current_binding_with_requirements` 等待 required servers/plugins 并捕获 current binding。[E: codex-rs/core/src/session/mcp.rs:530][E: codex-rs/core/src/session/mcp.rs:544][E: codex-rs/core/src/session/mcp.rs:547][E: codex-rs/core/src/session/mcp.rs:634][E: codex-rs/codex-mcp/src/runtime.rs:642]

`McpBinding::tools` 是冻结目录；step planner 据此创建只保存 `ToolInfo/spec` 的 `McpHandler`，handler 不保存 step binding 或 prepared call。[E: codex-rs/codex-mcp/src/binding.rs:104][E: codex-rs/core/src/tools/handlers/mcp.rs:108][E: codex-rs/core/src/tools/handlers/mcp.rs:118]

真正调用时，`McpHandler` 调 `Session::prepare_mcp_call`：先 `refresh_mcp_if_dirty()`，Apps tool 还等待 in-flight 的 catalog refresh，再 `mcp_runtime.prepare_call(advertised_tool)` 对当前 publication 生成 `PreparedMcpCall`，结果交给 `handle_mcp_tool_call`。`current_binding_for_call(server)` 是另一套按 server 捕获 binding 的 API。tool 已从当前 catalog 消失或被 filter 时返回 “not available to the model”；否则 approval metadata、config 与 exact client 来自这个 call-time prepare，而非广告时 binding。[E: codex-rs/core/src/tools/handlers/mcp.rs:256][E: codex-rs/core/src/tools/handlers/mcp.rs:360][E: codex-rs/core/src/session/mcp_runtime.rs:63][E: codex-rs/core/src/session/mcp_runtime.rs:67][E: codex-rs/core/src/session/mcp_runtime.rs:70][E: codex-rs/core/src/session/mcp_runtime.rs:71][E: codex-rs/core/src/session/mcp_runtime.rs:74][E: codex-rs/codex-mcp/src/runtime.rs:840][E: codex-rs/codex-mcp/src/runtime.rs:872][E: codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs:800][E: codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs:806][E: codex-rs/codex-mcp/src/tools.rs:102]

真正发送前，`PreparedMcpCall::call_with_admission` 在 `run_with_snapshot` 固定的 catalog snapshot 下完成参数准备和 exact-client `tools/call`，并在交给 peer 前检查 admission；catalog 已变化则拒绝调用。这个 guard 保护 “call-time prepare → send” 窗口，不把广告时 binding 延长到执行时。[E: codex-rs/codex-mcp/src/binding.rs:471][E: codex-rs/codex-mcp/src/binding.rs:491][E: codex-rs/codex-mcp/src/binding.rs:513][E: codex-rs/codex-mcp/src/binding.rs:578][I]

## 4 Discovery 与 resources

非模型 discovery 可以调用 runtime 的 `latest_list_all_tools`、`latest_call_tool`、`latest_read_resource` 等 API；它们明确读取最新 connection set，而不是某个旧 step binding。[E: codex-rs/codex-mcp/src/runtime.rs:1025][E: codex-rs/codex-mcp/src/runtime.rs:1088]

`McpResourceClient` 同样持有 `Arc<McpRuntime>`，每次 list/read 都从 `latest_connections()` 取当前 set；`cache_key` 用 connection-set weak identity，让上层在 publication 更换时失效资源 cache。[E: codex-rs/codex-mcp/src/resource_client.rs:188][E: codex-rs/codex-mcp/src/resource_client.rs:251][E: codex-rs/codex-mcp/src/resource_client.rs:256][E: codex-rs/codex-mcp/src/resource_client.rs:349][E: codex-rs/codex-mcp/src/resource_client.rs:349]

binding 自己也能 list/read resources：capture 过程会跳过无法取得 exact ready client 的 server，并只把成功取得的 client 插入 `McpBindingClients`。all-server aggregation 只走这组 step-ready clients，并用公共 pagination collector 拉完所有页；指定 server 则优先同一步的 ready client，缺失时回退 binding 持有的 live connection set。因此它不是无条件 frozen resource view。[E: codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs:586][E: codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs:492][E: codex-rs/codex-mcp/src/binding.rs:145][E: codex-rs/codex-mcp/src/binding.rs:150][E: codex-rs/codex-mcp/src/binding.rs:158][E: codex-rs/codex-mcp/src/binding.rs:194][E: codex-rs/codex-mcp/src/pagination.rs:15]

## 5 Elicitation compatibility

RMCP client service 同时接受 typed `ElicitRequest`、legacy/custom `elicitation/create` 和 capability-gated `openai/form`；现代 2026 session 返回 typed `ElicitResult`，legacy session 返回 custom result。它会把 RMCP 从 JSON-RPC 提升到 request context 的 `_meta` 放回请求，但移除 transport-only `progressToken`。[E: codex-rs/rmcp-client/src/elicitation_client_service.rs:38][E: codex-rs/rmcp-client/src/elicitation_client_service.rs:215][E: codex-rs/rmcp-client/src/elicitation_client_service.rs:240][E: codex-rs/rmcp-client/src/elicitation_client_service.rs:277][E: codex-rs/rmcp-client/src/elicitation_client_service.rs:393][E: codex-rs/rmcp-client/src/elicitation_client_service.rs:451]

线程共享 `ElicitationRequestRouter` 用 Codex 自己生成的 public token 路由并发 responder，避免不同 runtime 复用 server request id 冲突；approval policy 判定可自动批准且 schema 符合时直接 accept，否则走 review/用户 surface 或 decline。[E: codex-rs/codex-mcp/src/elicitation.rs:160][E: codex-rs/codex-mcp/src/elicitation.rs:632][E: codex-rs/codex-mcp/src/elicitation.rs:777]

## 6 Protocol discovery metrics 与 namespace cache

`start_server_task` 在 `initialize` 完成后立刻调用 `record_protocol_discovery_metrics`：mode 把 `McpProtocolMode::Legacy` 标为 `legacy`、`V20260728` 标为 `auto`；outcome 按协商到的 `ProtocolVersion::V_2026_07_28` 记 `modern`，其它成功记 `legacy`，错误记 `failure`。指标名是 `codex.mcp.protocol_discovery` 与 `codex.mcp.protocol_discovery.duration_ms`，没有 global metrics client 时静默跳过。[E: codex-rs/codex-mcp/src/rmcp_client.rs:1316][E: codex-rs/codex-mcp/src/rmcp_client.rs:1471]

`ToolInfo.namespace_description` 是 model-visible namespace 说明。serde 用 `alias = "connector_description"` 读取旧 cache 行，新写入走 `namespace_description`。[E: codex-rs/codex-mcp/src/tools.rs:47][E: codex-rs/codex-mcp/src/tools.rs:48]

Codex Apps 转换在存在 connector metadata 时用 `connector_description`，否则回退 server instructions；regular MCP 转换始终用 server instructions，并清掉不可信 connector 字段。[E: codex-rs/codex-mcp/src/rmcp_client.rs:1153][E: codex-rs/codex-mcp/src/rmcp_client.rs:1155][E: codex-rs/codex-mcp/src/rmcp_client.rs:1189][E: codex-rs/codex-mcp/src/rmcp_client.rs:1193]

`McpHandler` 把该字段写进 tool-search source description 和 namespace 广告文本；agent-plugin path 会按更严字节上限截断。approval metadata 只在 Codex Apps server 上把 `namespace_description` 回填为 `connector_description`。[E: codex-rs/core/src/tools/handlers/mcp.rs:231][E: codex-rs/core/src/tools/handlers/mcp.rs:753][E: codex-rs/core/src/tools/handlers/mcp.rs:805][E: codex-rs/core/src/mcp_tool_call.rs:2527]

`ManagedClientStartup::start` 在构造 RMCP client 之前调用 `validate_mcp_server_name`：合法字符集是 `^[a-zA-Z0-9_:@/.-]+$`，因此 npm/pypi 式名字（如 `@scope/pkg`、`org/name`）可通过；旧规则 `^[a-zA-Z0-9_-]+$` 已放宽。校验失败会阻止该 server 启动，而不是等到 tool 名 sanitize 阶段。[E: codex-rs/codex-mcp/src/rmcp_client.rs:395][E: codex-rs/codex-mcp/src/rmcp_client.rs:1242]

本地 HTTP MCP client 由 `McpRuntimeContext::new` 构造 `RouteAwareHttpClient` 并打开 `with_tls_backend_fallback()`，因此 delegated/local HTTP MCP 与 product HTTP 共用 rustls 协议协商回退。[E: codex-rs/codex-mcp/src/runtime.rs:1377][E: codex-rs/codex-mcp/src/runtime.rs:1379]

MCP hook handler 的注册与 plugin 变更后 refresh hook runtime 由 skills/hooks 批次覆盖；本节点只负责 MCP tool catalog 与 call-time binding。[I]

## 7 Enterprise MCP auth 与 advertised capabilities

runtime 在 `xaa_enabled` 且存在启用的 `McpServerAuth::EmaAuth` server 时建立线程级 EMA auth context（`ema_auth`），移除线程时用 `revoke_ema` / `quiesce_ema` 撤销。[E: codex-rs/codex-mcp/src/runtime.rs:158][E: codex-rs/codex-mcp/src/runtime.rs:457][E: codex-rs/codex-mcp/src/runtime.rs:465]

`ConfigToml.mcp_enterprise_managed_auth` 是可选 `McpEnterpriseManagedAuthConfig { idp }`（issuer + client_id）。config load 调用 `McpEnterpriseManagedAuthConfig::resolve(stack, fallback, servers, xaa_enabled)`：先 `validate_ema_auth_sources`，再 `validate_xaa_opt_in_source`，最后从 **一层** trusted config 选出完整 IdP，不跨层拼 issuer/client。[E: codex-rs/config/src/config_toml.rs:314][E: codex-rs/config/src/mcp_ema.rs:61][E: codex-rs/config/src/mcp_ema.rs:150][E: codex-rs/config/src/mcp_ema.rs:156][E: codex-rs/config/src/mcp_ema.rs:157][E: codex-rs/core/src/config/mod.rs:3922]

IdP 选择优先 MDM / System / EnterpriseManaged / legacy managed；否则取非 `Project` 层。plugin 与 project **不能**重定向 enterprise credential source。若 `xaa_enabled`，`[features].use_xaa = true` 必须来自非 project 层或 requirements。[E: codex-rs/config/src/mcp_ema.rs:203][E: codex-rs/config/src/mcp_ema.rs:211][E: codex-rs/config/src/mcp_ema.rs:393][E: codex-rs/config/src/mcp_ema.rs:418]

`initialize` 成功后把 `initialize_result.capabilities` JSON 写入 per-client `server_capabilities`。`McpConnectionSet::list_available_server_capabilities` 从当前 connection 的这把锁读取，注释写明 capabilities 属于 initialized connection，从不走共享 tool cache。[E: codex-rs/codex-mcp/src/rmcp_client.rs:1323][E: codex-rs/codex-mcp/src/rmcp_client.rs:1337][E: codex-rs/codex-mcp/src/connection_manager.rs:1738][E: codex-rs/codex-mcp/src/connection_manager.rs:1750]

## 8 边界与 gotcha

- “refresh 成功”表示新 publication 对未来读取可见，不会修改已经捕获的 binding；旧连接会由引用生命周期自然保留。[E: codex-rs/codex-mcp/src/runtime.rs:147][I]
- model-advertised schema 来自 step binding，但 ordinary MCP execution follow call-time current binding；因此 refresh 后同名 tool 的 execution authority 可以变化，删除则得到 unavailable。不要把 revision guard描述成整步冻结。[E: codex-rs/core/src/session/mcp_runtime.rs:63][E: codex-rs/core/src/mcp_tool_call.rs:174][I]
- tool-facing list/read resource handlers 从 step binding 进入；capture 只把 exact ready clients 插入 client map。指定 server 不在这组 step-ready clients 中时会 live fallback；extension-facing `McpResourceClient` 每次 follow latest runtime；ordinary MCP call 则在执行前主动 refresh 后取 current binding。[E: codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs:586][E: codex-rs/codex-mcp/src/binding.rs:150][E: codex-rs/core/src/session/mcp_runtime.rs:63][E: codex-rs/codex-mcp/src/resource_client.rs:349][I]
- prewarm 是 bounded best-effort 启动优化；step path 的 refresh/capture 才是正确性屏障，不能把 prewarm 完成当成 binding 已冻结。[U]

## Sources

- `codex-rs/codex-mcp/src/runtime.rs`
- `codex-rs/codex-mcp/src/binding.rs`
- `codex-rs/codex-mcp/src/binding_clients.rs`
- `codex-rs/codex-mcp/src/pagination.rs`
- `codex-rs/codex-mcp/src/connection_manager.rs`
- `codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs`
- `codex-rs/codex-mcp/src/rmcp_client.rs`
- `codex-rs/codex-mcp/src/connection_pool.rs`
- `codex-rs/codex-mcp/src/server.rs`
- `codex-rs/codex-mcp/src/resource_client.rs`
- `codex-rs/codex-mcp/src/tools.rs`
- `codex-rs/codex-mcp/src/elicitation.rs`
- `codex-rs/rmcp-client/src/protocol_mode.rs`
- `codex-rs/rmcp-client/src/elicitation_client_service.rs`
- `codex-rs/core/src/session/mcp.rs`
- `codex-rs/core/src/mcp.rs`
- `codex-rs/core/src/environment_selection/state/snapshot.rs`
- `codex-rs/core/src/session/cloud_plugins.rs`
- `codex-rs/core/src/session/mcp_refresh.rs`
- `codex-rs/core/src/session/mcp_prewarm.rs`
- `codex-rs/core/src/session/mcp_runtime.rs`
- `codex-rs/core/src/tools/handlers/mcp.rs`
- `codex-rs/core/src/mcp_tool_call.rs`
- `codex-rs/ext/mcp/src/plugin_contributor_state.rs`
- `codex-rs/config/src/mcp_ema.rs`
- `codex-rs/config/src/config_toml.rs`
- `codex-rs/core/src/config/mod.rs`

## 相关

- [trace:MCP 工具调用](../../spine/trace-mcp-call.md)
- [MCP transports](transports.md)
- [MCP resource tools](../../surface/tools/list-mcp-resources.md)
