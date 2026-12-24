---
id: ref.key-types
title: Codex key types 跨 crate 索引
kind: reference
tier: T3
source: [codex-rs/core/src/session/mod.rs, codex-rs/core/src/session/turn_context.rs, codex-rs/core/src/session/step_settings.rs, codex-rs/core/src/session/submission.rs, codex-rs/core/src/codex_thread.rs, codex-rs/core/src/client.rs, codex-rs/core/src/thread_manager.rs, codex-rs/core/src/state/turn.rs, codex-rs/core/src/state/active_turn.rs, codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/registry.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/config/mod.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/tools/src/tool_payload.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/protocol/src/config_types.rs, codex-rs/protocol/src/permissions.rs, codex-rs/features/src/lib.rs, codex-rs/model-provider/src/provider.rs, codex-rs/login/src/auth/manager.rs, codex-rs/core-plugin-common/src/plugin_id.rs, codex-rs/websocket-auth/src/lib.rs]
symbols: [ModelClient, ModelClientSession, Config, ConfigBuilder, FileSystemSandboxPolicy]
related: [ref.data-model, ref.session-tasks, ref.feature-flags, subsys.core.tool-system, subsys.config-auth.config-loading]
evidence: explicit
status: verified
updated: c38deaad74
---

> `key-types` 是 Codex Rust workspace 的跨 crate 类型速查，覆盖 session/turn、client/thread manager、tool router/runtime、config/permissions/features、provider/auth 等 agent 读源码时最常遇到的 struct/enum/trait。[I]

## Core session / turn / client

| Symbol | Kind | 当前字段/方法/变体 | 定义处 |
|---|---|---|---|
| `SessionIo` | struct | queue/lifecycle endpoints: `tx_sub`（`Sender<Box<Submission>>`）, `rx_event`, agent-status receiver, shared session-loop termination future；runtime state 不再混在 queue handle 中。[E: codex-rs/core/src/session/mod.rs:511][E: codex-rs/core/src/session/mod.rs:515][E: codex-rs/core/src/session/mod.rs:516][E: codex-rs/core/src/session/mod.rs:518][E: codex-rs/core/src/session/mod.rs:521] | `core/src/session/mod.rs` |
| `Session` / `SessionSpawnArgs` | struct | `Session::spawn(args)` 返回 `(Arc<Session>, SessionIo)`；spawn args 汇集 config、history、provider/services 与 thread-store inputs。[E: codex-rs/core/src/session/mod.rs:604][E: codex-rs/core/src/session/mod.rs:680] | `core/src/session/mod.rs` |
| `CodexThread` | struct | public thread conduit，组合 `Arc<Session>` 与 `SessionIo`；submit/next_event 代理到 `io`，thread-specific reads/control 代理到 session。[E: codex-rs/core/src/codex_thread.rs:274][E: codex-rs/core/src/codex_thread.rs:275][E: codex-rs/core/src/codex_thread.rs:276][E: codex-rs/core/src/codex_thread.rs:351] | `core/src/codex_thread.rs` |
| `TurnContext` | struct | single-turn context: sub/trace id、realtime/code-mode state、config/auth/model/provider/telemetry、session source/history/parent thread、environment/cwd、instructions、permission/network/sandbox、dynamic tools、metadata/extension/timing state。`personality()` 不是 struct 字段，而是从 `initial_settings.personality()` 读取的 legacy accessor；权威值在 `StepSettings.personality`。[E: codex-rs/core/src/session/turn_context.rs:383][E: codex-rs/core/src/session/turn_context.rs:394][E: codex-rs/core/src/session/turn_context.rs:404][E: codex-rs/core/src/session/turn_context.rs:726][E: codex-rs/core/src/session/turn_context.rs:727][E: codex-rs/core/src/session/step_settings.rs:43][E: codex-rs/core/src/session/step_settings.rs:150] | `core/src/session/turn_context.rs` |
| `ModelClient` | struct | session-scoped API client; comments say it shares auth/provider/thread id/transport fallback across turns while turn-scoped settings are passed explicitly。[E: codex-rs/core/src/client.rs:376] | `core/src/client.rs` |
| `ModelClientSession` | struct | turn-scoped streaming session; comment says create a fresh session for each Codex turn to avoid replaying sticky-routing token across turns。[E: codex-rs/core/src/client.rs:409] | `core/src/client.rs` |
| `ThreadManager` | struct | `state: Arc<ThreadManagerState>` plus test guard; `StartThreadOptions` carries config, initial history, source, dynamic tools, metrics and parent trace inputs。[E: codex-rs/core/src/thread_manager.rs:396][E: codex-rs/core/src/thread_manager.rs:397][E: codex-rs/core/src/thread_manager.rs:425][E: codex-rs/core/src/thread_manager.rs:428][E: codex-rs/core/src/thread_manager.rs:447][E: codex-rs/core/src/thread_manager.rs:459][E: codex-rs/core/src/thread_manager.rs:460][E: codex-rs/core/src/thread_manager.rs:461] | `core/src/thread_manager.rs` |

## Turn state / tasks

| Symbol | Kind | 当前字段/方法/变体 | 定义处 |
|---|---|---|---|
| `ActiveTurn` | struct | 私有 `phase`（`Preparing { turn_id, pending_input }` / `Running(Box<RunningTurn>)` / `Finishing { admission, recorded }`）、`from_recorded_mail`、`sampling_interrupt`、`injected_mail_ids`、`prompts`、`turn_state`。[E: codex-rs/core/src/state/active_turn.rs:23][E: codex-rs/core/src/state/active_turn.rs:24][E: codex-rs/core/src/state/active_turn.rs:26][E: codex-rs/core/src/state/active_turn.rs:27][E: codex-rs/core/src/state/active_turn.rs:29][E: codex-rs/core/src/state/active_turn.rs:30][E: codex-rs/core/src/state/active_turn.rs:31][E: codex-rs/core/src/state/active_turn.rs:34][E: codex-rs/core/src/state/active_turn.rs:35][E: codex-rs/core/src/state/active_turn.rs:39][E: codex-rs/core/src/state/active_turn.rs:40] | `core/src/state/active_turn.rs` |
| `TurnKind` | enum | `Regular`, `Review`, `Compact`。[E: codex-rs/core/src/state/active_turn.rs:216][E: codex-rs/core/src/state/active_turn.rs:217][E: codex-rs/core/src/state/active_turn.rs:218][E: codex-rs/core/src/state/active_turn.rs:219] | `core/src/state/active_turn.rs` |
| `RunningTurn` / `TurnAdmission` | struct / enum | `pending_input`、`span_link`、`kind`、`cancellation_token`、`mcp_elicitation_cancellation`、abort-on-drop `handle`、`turn_context`、`admission`（`Pending` / `Granted`）、`slot_released`、`outcome_handoff`、diagnostics guard 与 timer。[E: codex-rs/core/src/state/active_turn.rs:222][E: codex-rs/core/src/state/active_turn.rs:227][E: codex-rs/core/src/state/active_turn.rs:228][E: codex-rs/core/src/state/active_turn.rs:229][E: codex-rs/core/src/state/active_turn.rs:230][E: codex-rs/core/src/state/active_turn.rs:231][E: codex-rs/core/src/state/active_turn.rs:233][E: codex-rs/core/src/state/active_turn.rs:234][E: codex-rs/core/src/state/active_turn.rs:235][E: codex-rs/core/src/state/active_turn.rs:236][E: codex-rs/core/src/state/active_turn.rs:238][E: codex-rs/core/src/state/active_turn.rs:240][E: codex-rs/core/src/state/active_turn.rs:241][E: codex-rs/core/src/state/active_turn.rs:243] | `core/src/state/active_turn.rs` |
| `Session::start_command` | method | 非 regular 工作（如 review）以 `TurnKind` + span name + async closure 注册 turn；regular turn 走 `spawn_agent_turn` / `start_reserved_turn`，三者都经 `register_turn`。取代旧的 `SessionTask` trait 分派。[I][E: codex-rs/core/src/tasks/mod.rs:201][E: codex-rs/core/src/tasks/mod.rs:224][E: codex-rs/core/src/tasks/mod.rs:241][E: codex-rs/core/src/tasks/mod.rs:280] | `core/src/tasks/mod.rs` |
| `TurnState` | struct | pending approvals / elicitations / dynamic-tool responders、tool call 计数、memory citation flag、turn 起始与按 model 的 token usage、`last_known_step_context`。pending input 与 admission 在 `ActiveTurn` 的 phase 里。[E: codex-rs/core/src/state/turn.rs:26][E: codex-rs/core/src/state/turn.rs:27][E: codex-rs/core/src/state/turn.rs:28][E: codex-rs/core/src/state/turn.rs:29][E: codex-rs/core/src/state/turn.rs:30][E: codex-rs/core/src/state/turn.rs:31][E: codex-rs/core/src/state/turn.rs:32][E: codex-rs/core/src/state/turn.rs:33][E: codex-rs/core/src/state/turn.rs:36] | `core/src/state/turn.rs` |

## Tool system types

| Symbol | Kind | 当前字段/方法/变体 | 定义处 |
|---|---|---|---|
| `ToolSpec` | enum | Responses API tool spec union: `Function`, `Namespace`, `ToolSearch`, `WebSearch`, `Freeform`；hosted image generation 已不在该 enum。[E: codex-rs/tools/src/tool_spec.rs:21][E: codex-rs/tools/src/tool_spec.rs:23][E: codex-rs/tools/src/tool_spec.rs:25][E: codex-rs/tools/src/tool_spec.rs:27][E: codex-rs/tools/src/tool_spec.rs:39][E: codex-rs/tools/src/tool_spec.rs:54] | `tools/src/tool_spec.rs` |
| `ToolPayload` | enum | canonical runtime payloads: `Function`, `ToolSearch`, `Custom`。[E: codex-rs/tools/src/tool_payload.rs:7][E: codex-rs/tools/src/tool_payload.rs:8][E: codex-rs/tools/src/tool_payload.rs:9][E: codex-rs/tools/src/tool_payload.rs:10] | `tools/src/tool_payload.rs` |
| `ToolExposure` | enum | `Direct`, `Deferred`, `DeferredModelOnly`, `DirectModelOnly`, `CodeModeOnly`, `Hidden`。[E: codex-rs/tools/src/tool_executor.rs:51][E: codex-rs/tools/src/tool_executor.rs:56][E: codex-rs/tools/src/tool_executor.rs:62][E: codex-rs/tools/src/tool_executor.rs:66][E: codex-rs/tools/src/tool_executor.rs:72][E: codex-rs/tools/src/tool_executor.rs:76][E: codex-rs/tools/src/tool_executor.rs:79] | `tools/src/tool_executor.rs` |
| `ToolExecutor<Input = BorrowedToolCall>` | trait | runtime contract binding `tool_name`, `spec`, `exposure`, `search_info`, `supports_parallel_tool_calls`, `uses_only_default_environment`, `environment_arguments`, `handle`。[E: codex-rs/tools/src/tool_executor.rs:119][E: codex-rs/tools/src/tool_executor.rs:121][E: codex-rs/tools/src/tool_executor.rs:123][E: codex-rs/tools/src/tool_executor.rs:126][E: codex-rs/tools/src/tool_executor.rs:130][E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:141][E: codex-rs/tools/src/tool_executor.rs:149][E: codex-rs/tools/src/tool_executor.rs:157] | `tools/src/tool_executor.rs` |
| `CoreToolRuntime` | trait | core extension over `ToolExecutor<ToolInvocation>`：新增 exact-tool readiness wait，并继续承载 kind matching、runtime cancellation、同步 telemetry tags、hook payload/input rewrite 与 diff consumer。[E: codex-rs/core/src/tools/registry.rs:78][E: codex-rs/core/src/tools/registry.rs:111] | `core/src/tools/registry.rs` |
| `ToolCall` | struct | `tool_name`、`call_id: ToolCallId`、`payload`、optional `encrypted_function_args`、optional `native_call`（保留原始 function call，供 native review / encrypted-argument MCP 工具使用）。[E: codex-rs/core/src/tools/router.rs:56][E: codex-rs/core/src/tools/router.rs:57][E: codex-rs/core/src/tools/router.rs:58][E: codex-rs/core/src/tools/router.rs:59][E: codex-rs/core/src/tools/router.rs:60][E: codex-rs/core/src/tools/router.rs:62] | `core/src/tools/router.rs` |
| `ToolRouter` | struct | 组合 ordered runtime registry 与 `model_visible_specs`；production path 由 `spec_plan::build_tool_router`/`finalize_tool_router` 构造。[E: codex-rs/core/src/tools/router.rs:106][E: codex-rs/core/src/tools/router.rs:107][E: codex-rs/core/src/tools/router.rs:108][E: codex-rs/core/src/tools/spec_plan.rs:166][E: codex-rs/core/src/tools/spec_plan.rs:554] | `core/src/tools/router.rs` |
| `RegisteredTool` / `ToolRegistry` | struct | registry 现在用 `IndexMap<ToolName, RegisteredTool>` 同时保存 runtime 与 step-effective exposure，保留插入顺序；trusted duplicate 会 error/panic。[E: codex-rs/core/src/tools/registry.rs:444][E: codex-rs/core/src/tools/registry.rs:482][E: codex-rs/core/src/tools/registry.rs:483][E: codex-rs/core/src/tools/registry.rs:587][E: codex-rs/core/src/tools/registry.rs:613] | `core/src/tools/registry.rs` |

## Config / permissions / features

| Symbol | Kind | 当前字段/方法/变体 | 定义处 |
|---|---|---|---|
| `Config` | struct | merged runtime config: provenance/warnings/model/service/review/context/auto-compact/provider/`personality`/permissions and many more fields beyond the initial block。`personality` 仍在；TUI slash 选择器已删。[E: codex-rs/core/src/config/mod.rs:718][E: codex-rs/core/src/config/mod.rs:775] | `core/src/config/mod.rs` |
| `ConfigBuilder` | struct | `codex_home`, CLI/harness/loader overrides, strict mode, cloud config bundle, thread config loader and fallback cwd。[E: codex-rs/core/src/config/mod.rs:1690][E: codex-rs/core/src/config/mod.rs:1691][E: codex-rs/core/src/config/mod.rs:1692][E: codex-rs/core/src/config/mod.rs:1693][E: codex-rs/core/src/config/mod.rs:1694][E: codex-rs/core/src/config/mod.rs:1695][E: codex-rs/core/src/config/mod.rs:1696][E: codex-rs/core/src/config/mod.rs:1697][E: codex-rs/core/src/config/mod.rs:1698] | `core/src/config/mod.rs` |
| `SandboxMode` | enum | `read-only`, `workspace-write`, `danger-full-access`; default is `ReadOnly`。[E: codex-rs/protocol/src/config_types.rs:116][E: codex-rs/protocol/src/config_types.rs:119][E: codex-rs/protocol/src/config_types.rs:122][E: codex-rs/protocol/src/config_types.rs:125] | `protocol/src/config_types.rs` |
| `ApprovalsReviewer` | enum | `User` or `AutoReview`; serde accepts `auto_review` and aliases `guardian_subagent` to `AutoReview`。[E: codex-rs/protocol/src/config_types.rs:196][E: codex-rs/protocol/src/config_types.rs:199][E: codex-rs/protocol/src/config_types.rs:200][E: codex-rs/protocol/src/config_types.rs:202] | `protocol/src/config_types.rs` |
| `NetworkSandboxPolicy` | enum | `Restricted` or `Enabled`; `is_enabled()` matches `Enabled`。[E: codex-rs/protocol/src/permissions.rs:141][E: codex-rs/protocol/src/permissions.rs:143][E: codex-rs/protocol/src/permissions.rs:144][E: codex-rs/protocol/src/permissions.rs:148][E: codex-rs/protocol/src/permissions.rs:149] | `protocol/src/permissions.rs` |
| `FileSystemAccessMode` | enum | `Read`, `Write`, `Deny`; `none` remains a legacy alias for `Deny`。[E: codex-rs/protocol/src/permissions.rs:175][E: codex-rs/protocol/src/permissions.rs:176][E: codex-rs/protocol/src/permissions.rs:177][E: codex-rs/protocol/src/permissions.rs:179][E: codex-rs/protocol/src/permissions.rs:180] | `protocol/src/permissions.rs` |
| `FileSystemSandboxPolicy` | struct | `kind`, optional `glob_scan_max_depth`, and `entries`。[E: codex-rs/protocol/src/permissions.rs:334][E: codex-rs/protocol/src/permissions.rs:335][E: codex-rs/protocol/src/permissions.rs:336][E: codex-rs/protocol/src/permissions.rs:337] | `protocol/src/permissions.rs` |
| `Feature` / `FEATURES` | enum/registry | feature enum includes active flags plus removed compatibility flags；当前 `Feature` 变体与 `FEATURES` registry 各 266 条。`Feature::Personality` key `personality` 为 Removed 默认关。`UnifiedExec` 默认全平台 `true`。[E: codex-rs/features/src/lib.rs:108][E: codex-rs/features/src/lib.rs:599][E: codex-rs/features/src/lib.rs:685][E: codex-rs/features/src/lib.rs:1292][E: codex-rs/features/src/lib.rs:1418][E: codex-rs/features/src/lib.rs:1422][E: codex-rs/features/src/lib.rs:3015][E: codex-rs/features/src/lib.rs:3016] | `features/src/lib.rs` |
| `PluginId` | struct | `plugin_name` + `marketplace_name`；解析/校验在 `core-plugin-common`，不在 `plugin/src/plugin_id.rs`。[E: codex-rs/core-plugin-common/src/plugin_id.rs:10][E: codex-rs/core-plugin-common/src/plugin_id.rs:11][E: codex-rs/core-plugin-common/src/plugin_id.rs:12] | `core-plugin-common/src/plugin_id.rs` |
| `WebsocketAuthArgs` | struct | 入站 WebSocket 鉴权 CLI：`--ws-auth`、`--ws-token-file` 等；crate `websocket-auth`。[E: codex-rs/websocket-auth/src/lib.rs:31][E: codex-rs/websocket-auth/src/lib.rs:34][E: codex-rs/websocket-auth/src/lib.rs:38] | `websocket-auth/src/lib.rs` |

## Provider / auth

| Symbol | Kind | 当前字段/方法/变体 | 定义处 |
|---|---|---|---|
| `ModelProvider` | trait | provider metadata/capabilities/preferred review+memory models/attestation/auth manager/auth/account state/API provider/runtime URL/API auth。[E: codex-rs/model-provider/src/provider.rs:126][E: codex-rs/model-provider/src/provider.rs:128][E: codex-rs/model-provider/src/provider.rs:142][E: codex-rs/model-provider/src/provider.rs:149][E: codex-rs/model-provider/src/provider.rs:156][E: codex-rs/model-provider/src/provider.rs:168] | `model-provider/src/provider.rs` |
| `CodexAuth` | enum | `ApiKey`, `Chatgpt`, `ChatgptAuthTokens`, `Headers`, `AgentIdentity`, `PersonalAccessToken`, `BedrockApiKey`, `BedrockAccessKeys`。[E: codex-rs/login/src/auth/manager.rs:119][E: codex-rs/login/src/auth/manager.rs:120][E: codex-rs/login/src/auth/manager.rs:121][E: codex-rs/login/src/auth/manager.rs:122][E: codex-rs/login/src/auth/manager.rs:123][E: codex-rs/login/src/auth/manager.rs:124][E: codex-rs/login/src/auth/manager.rs:125][E: codex-rs/login/src/auth/manager.rs:126][E: codex-rs/login/src/auth/manager.rs:127] | `login/src/auth/manager.rs` |
| `AuthManager` | struct | auth home、cached auth lock、change notifiers、workspace routing resolver、env API key flag、credential store mode、keyring backend、forced login method/workspace id、managed auth policy、ChatGPT/agent-identity base URL、refresh lock 与 unsettled refresh、agent-identity lock/cooldown、external auth、workload identity、auth route config、allowed auth modes。[E: codex-rs/login/src/auth/manager.rs:2380][E: codex-rs/login/src/auth/manager.rs:2381][E: codex-rs/login/src/auth/manager.rs:2382][E: codex-rs/login/src/auth/manager.rs:2383][E: codex-rs/login/src/auth/manager.rs:2384][E: codex-rs/login/src/auth/manager.rs:2385][E: codex-rs/login/src/auth/manager.rs:2386][E: codex-rs/login/src/auth/manager.rs:2387][E: codex-rs/login/src/auth/manager.rs:2388][E: codex-rs/login/src/auth/manager.rs:2389][E: codex-rs/login/src/auth/manager.rs:2390][E: codex-rs/login/src/auth/manager.rs:2391][E: codex-rs/login/src/auth/manager.rs:2392][E: codex-rs/login/src/auth/manager.rs:2393][E: codex-rs/login/src/auth/manager.rs:2394][E: codex-rs/login/src/auth/manager.rs:2396][E: codex-rs/login/src/auth/manager.rs:2397][E: codex-rs/login/src/auth/manager.rs:2398][E: codex-rs/login/src/auth/manager.rs:2399][E: codex-rs/login/src/auth/manager.rs:2400][E: codex-rs/login/src/auth/manager.rs:2401][E: codex-rs/login/src/auth/manager.rs:2404] | `login/src/auth/manager.rs` |

## Gotchas

- The deleted registry-plan structs and old handler-kind enum are not current key types for core routing；runtime registration 现在以 `ToolExecutor` / `CoreToolRuntime` / ordered `ToolRegistry` 为中心，由 `core/src/tools/spec_plan.rs` 组装并 finalize 成 `ToolRouter`。[E: codex-rs/tools/src/tool_executor.rs:119][E: codex-rs/core/src/tools/registry.rs:78][E: codex-rs/core/src/tools/registry.rs:482][E: codex-rs/core/src/tools/spec_plan.rs:166][E: codex-rs/core/src/tools/spec_plan.rs:554]
- `ApprovalsReviewer`'s current non-user variant is `AutoReview`; `guardian_subagent` is a serde alias, not the variant name.[E: codex-rs/protocol/src/config_types.rs:200][E: codex-rs/protocol/src/config_types.rs:202]
- Removed compatibility feature flags such as `GhostCommit`/`JsRepl` may still parse old config keys, but their registry stage is `Removed`.[E: codex-rs/features/src/lib.rs:1369][E: codex-rs/features/src/lib.rs:1372][E: codex-rs/features/src/lib.rs:1520]

## Sources

- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/session/turn_context.rs`
- `codex-rs/core/src/session/step_settings.rs`
- `codex-rs/core/src/codex_thread.rs`
- `codex-rs/core/src/client.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/core/src/state/turn.rs`
- `codex-rs/core/src/state/active_turn.rs`
- `codex-rs/core/src/tasks/mod.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/registry.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/tools/src/tool_payload.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/protocol/src/config_types.rs`
- `codex-rs/protocol/src/permissions.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/model-provider/src/provider.rs`
- `codex-rs/login/src/auth/manager.rs`
- `codex-rs/core/src/session/submission.rs`
- `codex-rs/core-plugin-common/src/plugin_id.rs`
- `codex-rs/websocket-auth/src/lib.rs`

## 相关

- [ref.data-model](data-model.md)
- [ref.session-tasks](session-tasks.md)
- [ref.feature-flags](feature-flags.md)
- [subsys.core.tool-system](../subsystems/core/tool-system.md)
- [subsys.config-auth.config-loading](../subsystems/config-auth/config-loading.md)
