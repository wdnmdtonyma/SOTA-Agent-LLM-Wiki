---
id: ref.glossary
title: Codex 术语表
kind: reference
tier: T3
source: [codex-rs/core/src/state/active_turn.rs, codex-rs/core/src/session/submission.rs, codex-rs/protocol/src/protocol.rs, codex-rs/protocol/src/turn_input.rs, codex-rs/protocol/src/models.rs, codex-rs/protocol/src/items.rs, codex-rs/protocol/src/dynamic_tools.rs, codex-rs/protocol/src/request_permissions.rs, codex-rs/protocol/src/request_user_input.rs, codex-rs/protocol/src/config_types.rs, codex-rs/protocol/src/permissions.rs, codex-rs/protocol/src/approvals.rs, codex-rs/ext/items/src/lib.rs, codex-rs/history/src/lib.rs, codex-rs/core/src/codex_thread.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/step_context.rs, codex-rs/core/src/session/turn_context.rs, codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/tasks/review.rs, codex-rs/core/src/sandboxing/mod.rs, codex-rs/codex-mcp/src/runtime.rs, codex-rs/codex-mcp/src/binding.rs, codex-rs/plugin-materialization/src/manifest.rs, codex-rs/plugin-materialization/src/agent_plugin_manifest.rs, codex-rs/http-client/src/outbound_proxy.rs, codex-rs/http-client/src/route_aware_client_pool.rs, codex-rs/utils/path-uri/src/lib.rs, codex-rs/rollout/src/writer_lock.rs, codex-rs/thread-store/src/local/live_writer.rs, codex-rs/app-server-protocol/src/protocol/v2/thread.rs, codex-rs/state/src/lib.rs, codex-rs/app-server/src/code_mode_host.rs, codex-rs/sandboxing/src/lib.rs, codex-rs/linux-sandbox/README.md, codex-rs/features/src/lib.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/tools/src/tool_payload.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/rollout/src/recorder.rs, codex-rs/rollout/src/policy.rs, codex-rs/exec-server/src/environment.rs, codex-rs/exec-server/src/environment_provider.rs, codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/network-proxy/src/proxy.rs, codex-rs/Cargo.toml, codex-rs/app-server/src/main.rs, codex-rs/tui/src/session_logs.rs, codex-rs/tui/src/slash_command.rs, codex-rs/config/src/config_toml.rs, codex-rs/core-plugin-common/src/plugin_id.rs, codex-rs/websocket-auth/src/lib.rs, codex-rs/cli/src/main.rs]
symbols: []
related: [spine.overview, spine.sq-eq-architecture, ref.protocol-op, ref.protocol-event-lifecycle, ref.data-model, ref.key-types]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 本术语表面向检索型 AI agent：源码中有明确定义的术语用 `[E]` 标注，wiki 组织层面的简称或跨文件归纳用 `[I]` 标注。

## Architecture / protocol

| Term | 中文解释 | Evidence |
|---|---|---|
| SQ / Submission Queue | wiki 对 core 输入队列的简称[I]；源码 `Submission` struct 的字段是 correlation `id`、`op: SubmissionOp`、`turn_extension_init`、optional W3C `trace`、optional `parent_turn_id` 与 `root_turn_id`、residency guard 以及 `message_delivery`。用户消息 id 挂在 `TurnInput::UserInput.client_id`。 | [E: codex-rs/core/src/session/submission.rs:71][E: codex-rs/core/src/session/submission.rs:72][E: codex-rs/core/src/session/submission.rs:73][E: codex-rs/core/src/session/submission.rs:75][E: codex-rs/core/src/session/submission.rs:77][E: codex-rs/core/src/session/submission.rs:78][E: codex-rs/core/src/session/submission.rs:79][E: codex-rs/core/src/session/submission.rs:81][E: codex-rs/core/src/session/submission.rs:83][E: codex-rs/protocol/src/turn_input.rs:35][E: codex-rs/protocol/src/turn_input.rs:37] |
| `parent_turn_id` / `root_turn_id` | core 内部 `Submission` provenance：`parent_turn_id` 标识直接发起该 submission 的 parent turn，`root_turn_id` 标识因果根 turn。`TurnStartedEvent.root_turn_id` 是 event payload 上的同名字段，不是 `Submission` 字段。[I] | [E: codex-rs/core/src/session/submission.rs:78][E: codex-rs/core/src/session/submission.rs:79] |
| EQ / Event Queue | wiki 对 core 输出队列的简称[I]；源码 `Event` 注释为 "Event Queue Entry - events from agent"，字段是 correlated submission id 与 `EventMsg` payload。 | [E: codex-rs/protocol/src/protocol.rs:1527][E: codex-rs/protocol/src/protocol.rs:1529][E: codex-rs/protocol/src/protocol.rs:1531] |
| `Op` | 客户端提交给 core 的 `#[non_exhaustive]` operation enum，当前 34 个变体（`Interrupt`、`InterruptIfNoPendingInput` … `RunUserShellCommand`）；turn 输入走 `TurnInput` / `RecoverTurn`，不再有 `Op::UserInput` 或 `Op::ThreadRollback`。 | [E: codex-rs/protocol/src/protocol.rs:703][E: codex-rs/protocol/src/protocol.rs:706][E: codex-rs/protocol/src/protocol.rs:715][E: codex-rs/protocol/src/protocol.rs:925] |
| `EventMsg` | agent 发给客户端的 response event tagged enum，当前 88 个变体；serde 与 strum 使用 snake_case，TS 只声明 `tag = "type"`。ServerNotification 另有 91 个变体（90 个 wire method + `AccountLoginCompleted`），不是同一份 enum。 | [E: codex-rs/protocol/src/protocol.rs:1542][E: codex-rs/protocol/src/protocol.rs:1544][E: codex-rs/protocol/src/protocol.rs:1545][E: codex-rs/app-server-protocol/src/protocol/common.rs:2170][E: codex-rs/app-server-protocol/src/protocol/common.rs:2302] |
| Turn | wiki 对一次模型/工具工作单元的简称[I]；源码 `TurnContext` 是 single-turn context，运行中的 turn 由 `ActiveTurn` 内的 `RunningTurn` 表示。 | [E: codex-rs/core/src/session/turn_context.rs:385][E: codex-rs/core/src/state/active_turn.rs:227] |
| `TurnContext` | 单轮上下文，聚合 sub/trace id、realtime/code-mode state、config/auth/model/provider/telemetry、environment、instructions、permission/network/sandbox、dynamic tools 和 extension/timing state。`personality()` 从 `initial_settings` 读取，不是 `TurnContext` 字段。 | [E: codex-rs/core/src/session/turn_context.rs:385][E: codex-rs/core/src/session/turn_context.rs:396][E: codex-rs/core/src/session/turn_context.rs:406][E: codex-rs/core/src/session/turn_context.rs:728] |
| `TurnKind` | 运行中 turn 的种类：`Regular`、`Review`、`Compact`；非 regular 工作经 `Session::start_command` 以 closure 注册，不再有 `SessionTask` trait。[I] | [E: codex-rs/core/src/state/active_turn.rs:216][E: codex-rs/core/src/state/active_turn.rs:217][E: codex-rs/core/src/state/active_turn.rs:218][E: codex-rs/core/src/state/active_turn.rs:219][E: codex-rs/core/src/tasks/mod.rs:201] |
| `Session` / `SessionIo` | `Session` 拥有运行时状态；`SessionIo` 单独持有 submission sender、event receiver、agent-status watch 与 session-loop completion future。`Session::spawn` 返回二者，外层 `CodexThread` 再把它们组合成客户端句柄。 | [E: codex-rs/core/src/session/mod.rs:512][E: codex-rs/core/src/session/mod.rs:832][E: codex-rs/core/src/codex_thread.rs:274] |
| `McpRuntime` | thread-owned MCP publication owner；用 `ArcSwap` 原子替换包含 connection set、config 和 auth context 的 published runtime。 | [E: codex-rs/codex-mcp/src/runtime.rs:147][E: codex-rs/codex-mcp/src/runtime.rs:148] |
| `McpBinding` | 单次 model sampling request 捕获的不可变 MCP catalog/authority；包含 exact connection set、clients、config、tools 与 prepared calls。 | [E: codex-rs/codex-mcp/src/binding.rs:41][E: codex-rs/codex-mcp/src/binding.rs:42][E: codex-rs/codex-mcp/src/binding.rs:43][E: codex-rs/codex-mcp/src/binding.rs:44][E: codex-rs/codex-mcp/src/binding.rs:46][E: codex-rs/codex-mcp/src/binding.rs:53][E: codex-rs/codex-mcp/src/binding.rs:54][E: codex-rs/core/src/session/step_context.rs:86] |

## Persistence / history

| Term | 中文解释 | Evidence |
|---|---|---|
| rollout | Codex 会话 JSONL transcript / replay persistence 的 wiki 术语[I]；recorder 把记录序列化为逐行 JSON，policy 会按 `ThreadHistoryMode` 决定持久化 canonical `ItemCompleted` 还是 legacy event。 | [E: codex-rs/rollout/src/recorder.rs:2366][E: codex-rs/rollout/src/policy.rs:32][E: codex-rs/rollout/src/policy.rs:53][E: codex-rs/rollout/src/policy.rs:142][E: codex-rs/rollout/src/policy.rs:165][E: codex-rs/rollout/src/policy.rs:187] |
| `RolloutItem` | rollout item tagged union，现定义在 `history` crate（13 variants）：`SessionMeta`、`DynamicToolsUpdated`、`ResponseItem`、inter-agent communication、inter-agent communication metadata、compacted item、turn context item、`TokenUsageRecord`、world state item、`SecurityRiskScore`、`RetainedContext`、event msg 和 `RealtimeItem`。 | [E: codex-rs/history/src/lib.rs:476][E: codex-rs/history/src/lib.rs:477][E: codex-rs/history/src/lib.rs:479][E: codex-rs/history/src/lib.rs:483][E: codex-rs/history/src/lib.rs:484][E: codex-rs/history/src/lib.rs:485][E: codex-rs/history/src/lib.rs:488][E: codex-rs/history/src/lib.rs:489][E: codex-rs/history/src/lib.rs:490][E: codex-rs/history/src/lib.rs:491][E: codex-rs/history/src/lib.rs:492][E: codex-rs/history/src/lib.rs:493][E: codex-rs/history/src/lib.rs:495][E: codex-rs/history/src/lib.rs:500] |
| `RolloutLine` | single JSONL line schema：timestamp、paginated history 使用的 optional ordinal，以及 flattened rollout item。 | [E: codex-rs/history/src/lib.rs:726][E: codex-rs/history/src/lib.rs:727][E: codex-rs/history/src/lib.rs:729][E: codex-rs/history/src/lib.rs:731] |
| `SessionMeta` | session-level rollout metadata；除 base instructions 外，还记录 `history_mode`、可继承的 `history_base`、subagent 自有投影起点和 initial context-window identity。 | [E: codex-rs/protocol/src/protocol.rs:3653][E: codex-rs/protocol/src/protocol.rs:3718][E: codex-rs/protocol/src/protocol.rs:3721][E: codex-rs/protocol/src/protocol.rs:3727] |
| `ThreadHistoryMode` | thread history 的兼容模式：默认 `Legacy`，或使用 ordinal/SQLite 投影的 `Paginated`。 | [E: codex-rs/protocol/src/protocol.rs:943][E: codex-rs/protocol/src/protocol.rs:945][E: codex-rs/protocol/src/protocol.rs:946] |
| single writer | live thread 的 append/fork 写入约束，不区分 `Legacy` / `Paginated` history mode：thread store 对同一 thread 获取进程内 lifecycle lock，并用 `rollout` crate 的 writer lock file 排除另一个进程的 live writer。[I] | [E: codex-rs/thread-store/src/local/live_writer.rs:335][E: codex-rs/thread-store/src/local/live_writer.rs:74][E: codex-rs/thread-store/src/local/live_writer.rs:97][E: codex-rs/thread-store/src/local/live_writer.rs:99][E: codex-rs/rollout/src/writer_lock.rs:24][E: codex-rs/rollout/src/writer_lock.rs:46][E: codex-rs/rollout/src/writer_lock.rs:95] |
| pinned thread | thread 被移动到内置 `Pinned` section 的状态；当前模型以 `ThreadSection` membership 表达，RPC 用 `threadSection/move` 设置或清除 `section_id`，不再持久化独立 `is_pinned` 布尔值。[I] | [E: codex-rs/state/src/lib.rs:150][E: codex-rs/state/src/lib.rs:153][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1218][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1228] |
| `ResponseItem` | model/history response item 的 18-variant union；`FunctionCall` 可带 encrypted function args，可携 metadata 的 variants 复用 internal passthrough，其中 attempted-tool calls 是 warehouse-only，不进入 public schema/TS。 | [E: codex-rs/protocol/src/models.rs:1150][E: codex-rs/protocol/src/models.rs:1227][E: codex-rs/protocol/src/models.rs:1248][E: codex-rs/protocol/src/models.rs:1084][E: codex-rs/protocol/src/models.rs:1123] |
| compaction | `ContextCompactedEvent` is an empty event struct; `CompactedItem` stores summary `message`, optional `replacement_history`, `guardian_history`, `retained_context`, `mcp_resource_origins`, window identity fields, `compaction_response_id`, `latest_token_usage_record`, and `resume_metadata`。 | [E: codex-rs/protocol/src/protocol.rs:2520][E: codex-rs/history/src/lib.rs:647][E: codex-rs/history/src/lib.rs:648][E: codex-rs/history/src/lib.rs:649][E: codex-rs/history/src/lib.rs:650][E: codex-rs/history/src/lib.rs:651][E: codex-rs/history/src/lib.rs:652][E: codex-rs/history/src/lib.rs:658][E: codex-rs/history/src/lib.rs:663][E: codex-rs/history/src/lib.rs:666] |

## Tools / model interaction

| Term | 中文解释 | Evidence |
|---|---|---|
| `ToolSpec` | Responses API model-visible tool spec union：function、namespace、tool_search、web_search、custom/freeform。Image generation 不再是这个 enum 的 variant。 | [E: codex-rs/tools/src/tool_spec.rs:21][E: codex-rs/tools/src/tool_spec.rs:23][E: codex-rs/tools/src/tool_spec.rs:25][E: codex-rs/tools/src/tool_spec.rs:27][E: codex-rs/tools/src/tool_spec.rs:39][E: codex-rs/tools/src/tool_spec.rs:54] |
| `ToolPayload` | runtime 接收的 canonical payload union：function arguments、tool_search args、custom/freeform input。 | [E: codex-rs/tools/src/tool_payload.rs:7][E: codex-rs/tools/src/tool_payload.rs:8][E: codex-rs/tools/src/tool_payload.rs:9][E: codex-rs/tools/src/tool_payload.rs:10] |
| `ToolExecutor` | executable runtime contract：tool name, spec, exposure, search info, parallel support, handle。 | [E: codex-rs/tools/src/tool_executor.rs:119][E: codex-rs/tools/src/tool_executor.rs:121][E: codex-rs/tools/src/tool_executor.rs:123][E: codex-rs/tools/src/tool_executor.rs:126][E: codex-rs/tools/src/tool_executor.rs:130][E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:157] |
| `ToolExposure` | tool runtime exposure mode：direct、deferred、deferred-model-only、direct-model-only、code-mode-only、hidden。 | [E: codex-rs/tools/src/tool_executor.rs:51][E: codex-rs/tools/src/tool_executor.rs:56][E: codex-rs/tools/src/tool_executor.rs:62][E: codex-rs/tools/src/tool_executor.rs:66][E: codex-rs/tools/src/tool_executor.rs:72][E: codex-rs/tools/src/tool_executor.rs:76][E: codex-rs/tools/src/tool_executor.rs:79] |
| dynamic tool | runtime-provided tool spec; `DynamicToolSpec` can be `Function` or `Namespace`, with function name/description/input schema/defer-loading fields and namespace name/description/tools fields。 | [E: codex-rs/protocol/src/dynamic_tools.rs:11][E: codex-rs/protocol/src/dynamic_tools.rs:14][E: codex-rs/protocol/src/dynamic_tools.rs:15][E: codex-rs/protocol/src/dynamic_tools.rs:16][E: codex-rs/protocol/src/dynamic_tools.rs:22][E: codex-rs/protocol/src/dynamic_tools.rs:23][E: codex-rs/protocol/src/dynamic_tools.rs:24][E: codex-rs/protocol/src/dynamic_tools.rs:25][E: codex-rs/protocol/src/dynamic_tools.rs:31][E: codex-rs/protocol/src/dynamic_tools.rs:37][E: codex-rs/protocol/src/dynamic_tools.rs:38][E: codex-rs/protocol/src/dynamic_tools.rs:40] |
| request permissions | `RequestPermissionsArgs` carries optional environment id, optional reason, and requested permission profile。 | [E: codex-rs/protocol/src/request_permissions.rs:49][E: codex-rs/protocol/src/request_permissions.rs:50][E: codex-rs/protocol/src/request_permissions.rs:58][E: codex-rs/protocol/src/request_permissions.rs:60][E: codex-rs/protocol/src/request_permissions.rs:61] |
| request user input | `RequestUserInputArgs` 是 questions + explicit `isBlocking` + deprecated optional auto-resolution timeout；event 侧也携带同一个 blocking bit，旧 wire payload 缺失时兼容为 `true`。 | [E: codex-rs/protocol/src/request_user_input.rs:32][E: codex-rs/protocol/src/request_user_input.rs:33][E: codex-rs/protocol/src/request_user_input.rs:34][E: codex-rs/protocol/src/request_user_input.rs:37][E: codex-rs/protocol/src/request_user_input.rs:39][E: codex-rs/protocol/src/request_user_input.rs:41][E: codex-rs/protocol/src/request_user_input.rs:55][E: codex-rs/protocol/src/request_user_input.rs:71][E: codex-rs/protocol/src/request_user_input.rs:101] |
| `TurnItem` | normalized turn-item stream 的 19-variant tagged union[I]；本轮新增 `FunctionCallOutput`。standalone image generation / sleep / web search 走 `Extension(ExtensionItem)`，hosted web/image 仍有 core-owned variant。 | [E: codex-rs/protocol/src/items.rs:61][E: codex-rs/protocol/src/items.rs:63][E: codex-rs/protocol/src/items.rs:76][E: codex-rs/protocol/src/items.rs:82][E: codex-rs/protocol/src/items.rs:87] |
| `ExtensionItem` | extension-owned display item envelope；`kind` 使用 namespaced 值，当前是 `image_gen.generation`、`clock.sleep`、`web.search`。 | [E: codex-rs/ext/items/src/lib.rs:39][E: codex-rs/ext/items/src/lib.rs:40][E: codex-rs/ext/items/src/lib.rs:43][E: codex-rs/ext/items/src/lib.rs:46] |
| Agent Plugin | root `plugin.json` 采用 Agent Plugins schema 的 installable manifest dialect；Codex 将其 allow-listed metadata 与默认 `./skills`、`./mcp.json` 资源投影到现有 plugin model。 | [E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:132][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:141][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:169][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:170] |

## Safety / sandbox / approval

| Term | 中文解释 | Evidence |
|---|---|---|
| sandbox mode | config-facing `SandboxMode`: `read-only`, `workspace-write`, `danger-full-access`; default variant is `ReadOnly`。 | [E: codex-rs/protocol/src/config_types.rs:116][E: codex-rs/protocol/src/config_types.rs:119][E: codex-rs/protocol/src/config_types.rs:122][E: codex-rs/protocol/src/config_types.rs:125] |
| network sandbox | `NetworkSandboxPolicy` has `Restricted` and `Enabled`; `is_enabled()` checks the enabled variant。 | [E: codex-rs/protocol/src/permissions.rs:141][E: codex-rs/protocol/src/permissions.rs:143][E: codex-rs/protocol/src/permissions.rs:144][E: codex-rs/protocol/src/permissions.rs:148][E: codex-rs/protocol/src/permissions.rs:149] |
| auto review / guardian assessment | approval-review events use `GuardianAssessmentEvent`, with id, target item, turn id, timestamps, status, risk level, user authorization and rationale fields。 | [E: codex-rs/protocol/src/approvals.rs:218][E: codex-rs/protocol/src/approvals.rs:228][E: codex-rs/protocol/src/approvals.rs:244][E: codex-rs/protocol/src/approvals.rs:251][E: codex-rs/protocol/src/approvals.rs:255][E: codex-rs/protocol/src/approvals.rs:259][E: codex-rs/protocol/src/approvals.rs:263] |
| seatbelt | macOS sandbox marker sets `CODEX_SANDBOX=seatbelt`; non-macOS seatbelt transform errors with "seatbelt sandbox is only available on macOS"。 | [E: codex-rs/core/src/sandboxing/mod.rs:286][E: codex-rs/sandboxing/src/lib.rs:103] |
| bubblewrap / bwrap | Linux sandbox preferred path; README states Codex prefers first `bwrap` on PATH outside cwd and falls back to bundled `codex-resources/bwrap` when missing。 | [E: codex-rs/linux-sandbox/README.md:53][E: codex-rs/linux-sandbox/README.md:54][E: codex-rs/linux-sandbox/README.md:57][E: codex-rs/linux-sandbox/README.md:58] |
| Landlock | legacy Linux 路径；README 写明 filesystem-restricted 执行必须用 bubblewrap，对这类 policy 会拒绝 legacy Landlock 选项（无法隔离 app-server Unix socket），升级时应关闭 `features.use_legacy_landlock`。 | [E: codex-rs/linux-sandbox/README.md:85][E: codex-rs/linux-sandbox/README.md:86][E: codex-rs/linux-sandbox/README.md:87][E: codex-rs/linux-sandbox/README.md:90] |
| managed network proxy | proxy code lists URL env keys and applies managed HTTP/WS/no-proxy overrides plus `CODEX_NETWORK_PROXY_ACTIVE` and local-binding marker。 | [E: codex-rs/network-proxy/src/proxy.rs:823][E: codex-rs/network-proxy/src/proxy.rs:843][E: codex-rs/network-proxy/src/proxy.rs:844][E: codex-rs/network-proxy/src/proxy.rs:999][E: codex-rs/network-proxy/src/proxy.rs:1001] |
| exec-server environment | `CODEX_EXEC_SERVER_URL` is the legacy environment selector; `none` disables default environment access, and `Environment::create_inner()` normalizes the raw value before choosing remote/local environment。 | [E: codex-rs/exec-server/src/environment.rs:65][E: codex-rs/exec-server/src/environment_provider.rs:74] |
| `PathUri` | 以 `url::Url` 为内核的 host-neutral absolute path URI；跨 executor/host 的协议与 approval identity 用它代替平台原生 path serialization。 | [E: codex-rs/utils/path-uri/src/lib.rs:78] |
| `HttpClientFactory` / `RouteAwareClientPool` | factory 按目标 URL 解析 direct/system/managed outbound route；pool 为请求及每次 redirect 重新选路并缓存 bounded route-specific clients。 | [E: codex-rs/http-client/src/outbound_proxy.rs:168][E: codex-rs/http-client/src/route_aware_client_pool.rs:60] |

## Feature / collaboration / UI shorthand

| Term | 中文解释 | Evidence |
|---|---|---|
| feature flag | `Feature` 是 config-toggled identity enum；`FEATURES` 把 266 个 ids 映射到 keys/stages/defaults，removed compatibility flags 仍留在 registry。`UnifiedExec` 默认全平台 `true`。`Feature::Personality` 现为 Removed 默认关。 | [E: codex-rs/features/src/lib.rs:108][E: codex-rs/features/src/lib.rs:599][E: codex-rs/features/src/lib.rs:685][E: codex-rs/features/src/lib.rs:1292][E: codex-rs/features/src/lib.rs:1418][E: codex-rs/features/src/lib.rs:1422][E: codex-rs/features/src/lib.rs:3015][E: codex-rs/features/src/lib.rs:3016] |
| personality | 模型沟通风格偏好。`Personality` 变体 `None` / `Friendly` / `Pragmatic`。TUI 已无 `SlashCommand::Personality` / `/personality`；`ConfigToml.personality` 仍在，`Feature::Personality` 为 Removed。SlashCommand 当前 68 个变体，含 `Tui` / `Daemon` / `Warnings`。 | [E: codex-rs/protocol/src/config_types.rs:345][E: codex-rs/config/src/config_toml.rs:429][E: codex-rs/features/src/lib.rs:599][E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:55][E: codex-rs/tui/src/slash_command.rs:59][E: codex-rs/tui/src/slash_command.rs:62][E: codex-rs/tui/src/slash_command.rs:92] |
| code mode | feature `CodeMode` 开启 JavaScript Code Mode；app-server 进程默认选择 local host transport，也可用 `--code-mode-host ws://...`/`wss://...` 共享远端 host。 | [E: codex-rs/features/src/lib.rs:169][E: codex-rs/app-server/src/code_mode_host.rs:9][E: codex-rs/app-server/src/code_mode_host.rs:13][E: codex-rs/app-server/src/code_mode_host.rs:17][E: codex-rs/app-server/src/code_mode_host.rs:21][E: codex-rs/app-server/src/code_mode_host.rs:25] |
| review mode | review 是 `TurnKind::Review` 的 turn：`Session::start_review` 经 `start_command` 以 span `session_task.review` 启动 sub-codex review conversation。 | [E: codex-rs/core/src/tasks/review.rs:34][E: codex-rs/core/src/tasks/review.rs:41][E: codex-rs/core/src/tasks/review.rs:42][E: codex-rs/core/src/tasks/review.rs:50][E: codex-rs/core/src/tasks/review.rs:78] |
| app-server | workspace includes `app-server` and adjacent app-server crates，包括 no-op protocol derive macro crate；app-server CLI accepts a transport endpoint URL via `--listen`。 | [E: codex-rs/Cargo.toml:17][E: codex-rs/Cargo.toml:18][E: codex-rs/Cargo.toml:19][E: codex-rs/Cargo.toml:20][E: codex-rs/Cargo.toml:22][E: codex-rs/Cargo.toml:23][E: codex-rs/app-server/src/main.rs:33][E: codex-rs/app-server/src/main.rs:49] |
| TUI | workspace includes `tui`（Cargo.toml 第 119 行）；TUI 日志在 `session_logs` 模块中只持久化 TUI events/spans。Mermaid 渲染 crate 是 `mermaid`。 | [E: codex-rs/Cargo.toml:94][E: codex-rs/Cargo.toml:119][E: codex-rs/tui/src/session_logs.rs:23] |
| `PluginId` | 稳定 plugin identifier，字段 `plugin_name` + `marketplace_name`，定义在 `core-plugin-common`。 | [E: codex-rs/core-plugin-common/src/plugin_id.rs:10][E: codex-rs/core-plugin-common/src/plugin_id.rs:11][E: codex-rs/core-plugin-common/src/plugin_id.rs:12] |
| WebSocket auth | 入站 WebSocket 鉴权在 crate `websocket-auth`（`WebsocketAuthArgs`），不再位于 `app-server-transport/.../auth.rs`。 | [E: codex-rs/websocket-auth/src/lib.rs:31][E: codex-rs/websocket-auth/src/lib.rs:34] |
| ConfigToml | user config TOML 根 struct，当前 109 个 pub 字段；含 `cloud` 与 `model_post_turn_compact_threshold_percent`（`Option<u8>`，omit/0 关掉 turn-end compaction）。 | [E: codex-rs/config/src/config_toml.rs:177][E: codex-rs/config/src/config_toml.rs:202][E: codex-rs/config/src/config_toml.rs:451] |
| CLI `Subcommand` | `cli` crate clap subcommand enum 当前 29 个变体，含隐藏 `TcpTunnel`；`App` 仅 macos/windows。 | [E: codex-rs/cli/src/main.rs:142][E: codex-rs/cli/src/main.rs:148][E: codex-rs/cli/src/main.rs:181][E: codex-rs/cli/src/main.rs:237] |

## Sources

- `codex-rs/core/src/session/submission.rs`
- `codex-rs/core/src/state/active_turn.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/protocol/src/turn_input.rs`
- `codex-rs/history/src/lib.rs`
- `codex-rs/protocol/src/models.rs`
- `codex-rs/protocol/src/items.rs`
- `codex-rs/protocol/src/dynamic_tools.rs`
- `codex-rs/protocol/src/request_permissions.rs`
- `codex-rs/protocol/src/request_user_input.rs`
- `codex-rs/protocol/src/config_types.rs`
- `codex-rs/protocol/src/permissions.rs`
- `codex-rs/protocol/src/approvals.rs`
- `codex-rs/ext/items/src/lib.rs`
- `codex-rs/core/src/codex_thread.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/core/src/session/turn_context.rs`
- `codex-rs/core/src/tasks/mod.rs`
- `codex-rs/core/src/tasks/review.rs`
- `codex-rs/core/src/sandboxing/mod.rs`
- `codex-rs/codex-mcp/src/runtime.rs`
- `codex-rs/codex-mcp/src/binding.rs`
- `codex-rs/plugin-materialization/src/manifest.rs`
- `codex-rs/plugin-materialization/src/agent_plugin_manifest.rs`
- `codex-rs/http-client/src/outbound_proxy.rs`
- `codex-rs/http-client/src/route_aware_client_pool.rs`
- `codex-rs/utils/path-uri/src/lib.rs`
- `codex-rs/rollout/src/writer_lock.rs`
- `codex-rs/thread-store/src/local/live_writer.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread.rs`
- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/state/src/lib.rs`
- `codex-rs/app-server/src/code_mode_host.rs`
- `codex-rs/sandboxing/src/lib.rs`
- `codex-rs/linux-sandbox/README.md`
- `codex-rs/features/src/lib.rs`
- `codex-rs/core-plugin-common/src/plugin_id.rs`
- `codex-rs/websocket-auth/src/lib.rs`
- `codex-rs/config/src/config_toml.rs`
- `codex-rs/cli/src/main.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/tools/src/tool_payload.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/rollout/src/recorder.rs`
- `codex-rs/rollout/src/policy.rs`
- `codex-rs/exec-server/src/environment.rs`
- `codex-rs/exec-server/src/environment_provider.rs`
- `codex-rs/network-proxy/src/proxy.rs`
- `codex-rs/Cargo.toml`
- `codex-rs/app-server/src/main.rs`
- `codex-rs/tui/src/session_logs.rs`
- `codex-rs/tui/src/slash_command.rs`

## 相关

- [spine.overview](../spine/overview.md)
- [spine.sq-eq-architecture](../spine/sq-eq-architecture.md)
- [ref.protocol-op](protocol-op.md)
- [ref.protocol-event-lifecycle](protocol-event-lifecycle.md)
- [ref.data-model](data-model.md)
- [ref.key-types](key-types.md)
