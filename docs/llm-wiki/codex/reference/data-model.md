---
id: ref.data-model
title: Protocol data model 索引
kind: reference
tier: T3
source: [codex-rs/config/src/config_toml.rs, codex-rs/protocol/src/models.rs, codex-rs/protocol/src/models/executed_tool_calls.rs, codex-rs/protocol/src/user_input.rs, codex-rs/protocol/src/thread_id.rs, codex-rs/protocol/src/response_item_id.rs, codex-rs/protocol/src/dynamic_tools.rs, codex-rs/protocol/src/request_permissions.rs, codex-rs/protocol/src/request_user_input.rs, codex-rs/protocol/src/plan_tool.rs, codex-rs/protocol/src/protocol.rs, codex-rs/history/src/lib.rs, codex-rs/rollout/src/policy.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs, codex-rs/app-server/src/request_processors/thread_processor.rs]
symbols: [ThreadId, ResponseItemId, UserInput, TextElement, ByteRange, ResponseInputItem, ContentItem, AgentMessageInputContent, ImageDetail, MessagePhase, ResponseItem, InternalChatMessageMetadataPassthrough, ExecutedToolCall, BaseInstructions, DynamicToolCallRequest, RequestUserInputResponse, ThreadHistoryMode, HistoryPosition, SessionMeta, history::RolloutItem, RolloutLine, TurnContextItem, TurnItemsView]
related: [ref.protocol-op, ref.protocol-items, ref.key-types, subsys.core.turn-metadata, sdk.ts-events-items, sdk.py-inputs-errors]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 这些 `codex-rs/protocol/src` 文件定义用户输入、Responses input/output item、dynamic tool payload、request tool payload、plan tool payload、session metadata 与 rollout persistence item。[E: codex-rs/protocol/src/user_input.rs:21][E: codex-rs/protocol/src/models.rs:926][E: codex-rs/protocol/src/models.rs:1150][E: codex-rs/protocol/src/dynamic_tools.rs:14][E: codex-rs/protocol/src/request_permissions.rs:50][E: codex-rs/protocol/src/request_user_input.rs:32][E: codex-rs/protocol/src/plan_tool.rs:24][E: codex-rs/protocol/src/protocol.rs:3653][E: codex-rs/history/src/lib.rs:476]

`ConfigToml` 的 `cloud` 与 `model_post_turn_compact_threshold_percent` 属于 config crate，不在 protocol data model 本表展开；字段分别是 cloud-owned feature settings 与 0–100 的 turn-end compaction 百分比。[E: codex-rs/config/src/config_toml.rs:202][E: codex-rs/config/src/config_toml.rs:451]

## 能回答的问题

- `UserInput` 当前有哪些 variant,rich text span 如何表示?
- Responses API input/output 在 protocol 层用哪些 enum 表示?
- dynamic tool 的 spec、call request、response payload 字段是什么?
- `request_permissions` 与 `request_user_input` 的 args/event/response 类型如何对应?
- rollout 持久化写入哪些 item 类型?
- app-server thread/turn payload 如何表达 section、summary view 与 timing？
- warehouse-only attempted-tool metadata 如何限额？

## Identity / input model

| Symbol | Shape | 字段/变体 | 定义锚 |
|---|---|---|---|
| `ThreadId` | wrapper struct | wraps `Uuid`; `new()` 使用 `Uuid::now_v7()`,serialize 通过 `serializer.collect_str(&self.uuid)` 输出 string。[E: codex-rs/protocol/src/thread_id.rs:16][E: codex-rs/protocol/src/thread_id.rs:17][E: codex-rs/protocol/src/thread_id.rs:25][E: codex-rs/protocol/src/thread_id.rs:66][E: codex-rs/protocol/src/thread_id.rs:72] | `thread_id.rs:16` |
| `ResponseItemId` | untagged enum | `Text(String)` 或 `Generated { id, id_allocation }`（保留产生该 id 的 `ResponseItemIdAllocation`：prefix / `ModelFacingId` / suffix），wire 上都是 string；新 id 要求显式 prefix，deserialization 仍接受 legacy unprefixed id。[E: codex-rs/protocol/src/response_item_id.rs:17][E: codex-rs/protocol/src/response_item_id.rs:18][E: codex-rs/protocol/src/response_item_id.rs:21][E: codex-rs/protocol/src/response_item_id.rs:29][E: codex-rs/protocol/src/response_item_id.rs:63][E: codex-rs/protocol/src/response_item_id.rs:68] | `response_item_id.rs:17` |
| `UserInput` | non-exhaustive tagged enum | 7 variants：`Text`、remote/local `Image`、remote/local `Audio`、`Skill`、`Mention`；`Image` 携带 flatten 的 `ImageReference`（inline `image_url` 或上传文件 `file_id`），remote audio 携带 URL/引用，local media 携带 `PathBuf`。[E: codex-rs/protocol/src/user_input.rs:18][E: codex-rs/protocol/src/user_input.rs:21][E: codex-rs/protocol/src/user_input.rs:22][E: codex-rs/protocol/src/user_input.rs:33][E: codex-rs/protocol/src/user_input.rs:33][E: codex-rs/protocol/src/user_input.rs:41][E: codex-rs/protocol/src/user_input.rs:42][E: codex-rs/protocol/src/user_input.rs:53][E: codex-rs/protocol/src/user_input.rs:56][E: codex-rs/protocol/src/user_input.rs:64][E: codex-rs/protocol/src/models.rs:1014][E: codex-rs/protocol/src/models.rs:1015][E: codex-rs/protocol/src/models.rs:1016] | `user_input.rs:21` |
| `MAX_USER_INPUT_TEXT_CHARS` | const | conservative cap: `1 << 20` chars per user message text。[E: codex-rs/protocol/src/user_input.rs:11] | `user_input.rs:11` |
| `TextElement` | struct | `byte_range: ByteRange`, private optional `placeholder`; `placeholder(text)` falls back to source text slice for that byte range。[E: codex-rs/protocol/src/user_input.rs:68][E: codex-rs/protocol/src/user_input.rs:72][E: codex-rs/protocol/src/user_input.rs:112][E: codex-rs/protocol/src/user_input.rs:115] | `user_input.rs:68` |
| `ByteRange` | struct | `start` / `end` 保存 UTF-8 text buffer byte offsets；用作 Rust `start..end` slice。[E: codex-rs/protocol/src/user_input.rs:120][E: codex-rs/protocol/src/user_input.rs:122][E: codex-rs/protocol/src/user_input.rs:124][E: codex-rs/protocol/src/user_input.rs:115] | `user_input.rs:120` |

## Model request / response item model

| Symbol | Shape | 字段/变体 | 定义锚 |
|---|---|---|---|
| `ResponseInputItem` | tagged enum | 5 variants: `Message`, `FunctionCallOutput`, `McpToolCallOutput`, `CustomToolCallOutput`, `ToolSearchOutput`。[E: codex-rs/protocol/src/models.rs:926][E: codex-rs/protocol/src/models.rs:927][E: codex-rs/protocol/src/models.rs:934][E: codex-rs/protocol/src/models.rs:940][E: codex-rs/protocol/src/models.rs:944][E: codex-rs/protocol/src/models.rs:953] | `models.rs:926` |
| `ContentItem` | tagged enum | `InputText`、`InputImage`（flatten `ImageReference` + optional `detail`）、`InputAudio`（flatten `AudioReference`）、`OutputText`。[E: codex-rs/protocol/src/models.rs:964][E: codex-rs/protocol/src/models.rs:965][E: codex-rs/protocol/src/models.rs:969][E: codex-rs/protocol/src/models.rs:976][E: codex-rs/protocol/src/models.rs:980][E: codex-rs/protocol/src/models.rs:1014][E: codex-rs/protocol/src/models.rs:1023] | `models.rs:964` |
| `AgentMessageInputContent` | tagged enum | `InputText` or `EncryptedContent`; helper returns plaintext only when all parts are `InputText`。[E: codex-rs/protocol/src/models.rs:1030][E: codex-rs/protocol/src/models.rs:1031][E: codex-rs/protocol/src/models.rs:1032][E: codex-rs/protocol/src/models.rs:1036] | `models.rs:1030` |
| `ImageDetail` | enum | `Auto`, `Low`, `High`, `Original`; default constant is `High`。[E: codex-rs/protocol/src/models.rs:1051][E: codex-rs/protocol/src/models.rs:1052][E: codex-rs/protocol/src/models.rs:1053][E: codex-rs/protocol/src/models.rs:1054][E: codex-rs/protocol/src/models.rs:1055][E: codex-rs/protocol/src/models.rs:1058] | `models.rs:1051` |
| `MessagePhase` | enum | `Commentary`, `PartialAnswer`, `FinalAnswer`；`ResponseInputItem::Message.phase` 是 optional。[E: codex-rs/protocol/src/models.rs:932][E: codex-rs/protocol/src/models.rs:1066][E: codex-rs/protocol/src/models.rs:1071][E: codex-rs/protocol/src/models.rs:1073][E: codex-rs/protocol/src/models.rs:1075] | `models.rs:1066` |
| `InternalChatMessageMetadataPassthrough` | struct | optional `turn_id`、warehouse-only `create_time` / `content_token_count` / `content_item_kinds` / `content_item_metadata` / `cell_id` / `executed_tool_calls` / `tool_calls_complete`。attempted-tool calls skip deserialize/schema/TS, so they are not a public app-server input surface。[E: codex-rs/protocol/src/models.rs:1084][E: codex-rs/protocol/src/models.rs:1087][E: codex-rs/protocol/src/models.rs:1092][E: codex-rs/protocol/src/models.rs:1099][E: codex-rs/protocol/src/models.rs:1105][E: codex-rs/protocol/src/models.rs:1111][E: codex-rs/protocol/src/models.rs:1118][E: codex-rs/protocol/src/models.rs:1123][E: codex-rs/protocol/src/models.rs:1131] | `models.rs:1084` |
| `ExecutedToolCall` | struct | tool `name` + `Raw`/`Truncated` arguments，另有只由 host 记录、不进 public schema 的 `tool_result_sources` 与 `tool_result_metadata`；发送前按 outgoing message 剩余预算收缩：先丢 generic result metadata 与 sources，再截断 arguments。[E: codex-rs/protocol/src/models/executed_tool_calls.rs:390][E: codex-rs/protocol/src/models/executed_tool_calls.rs:401][E: codex-rs/protocol/src/models/executed_tool_calls.rs:410][E: codex-rs/protocol/src/models/executed_tool_calls.rs:420][E: codex-rs/protocol/src/models/executed_tool_calls.rs:119][E: codex-rs/protocol/src/models/executed_tool_calls.rs:130][E: codex-rs/protocol/src/models/executed_tool_calls.rs:134][E: codex-rs/protocol/src/models/executed_tool_calls.rs:301] | `models/executed_tool_calls.rs:401` |
| `ResponseItem` | tagged enum | 18 variants: `AdditionalTools`, `Message`, `AgentMessage`, `Reasoning`, `LocalShellCall`, `FunctionCall`, `ToolSearchCall`, `FunctionCallOutput`, `CustomToolCall`, `CustomToolCallOutput`, `ToolSearchOutput`, `WebSearchCall`, `ImageGenerationCall`, `Compaction`, `ConfigurationUpdate`, `CompactionTrigger`, `ContextCompaction`, `Other`。[E: codex-rs/protocol/src/models.rs:1150][E: codex-rs/protocol/src/models.rs:1151][E: codex-rs/protocol/src/models.rs:1161][E: codex-rs/protocol/src/models.rs:1407][E: codex-rs/protocol/src/models.rs:1418][E: codex-rs/protocol/src/models.rs:1422][E: codex-rs/protocol/src/models.rs:1436] | `models.rs:1150` |
| `BaseInstructions` | struct | `text: String` plus optional `provenance`; default text comes from `prompts/base_instructions/default.md` include。[E: codex-rs/protocol/src/models.rs:1835][E: codex-rs/protocol/src/models.rs:1851][E: codex-rs/protocol/src/models.rs:1852][E: codex-rs/protocol/src/models.rs:1856] | `models.rs:1851` |

## Dynamic tools / request tools

| Symbol | Shape | 字段/变体 | 定义锚 |
|---|---|---|---|
| `DynamicToolSpec` | tagged enum | `Function(DynamicToolFunctionSpec)` or `Namespace(DynamicToolNamespaceSpec)`; namespace tools are `Function(DynamicToolFunctionSpec)` entries。[E: codex-rs/protocol/src/dynamic_tools.rs:14][E: codex-rs/protocol/src/dynamic_tools.rs:15][E: codex-rs/protocol/src/dynamic_tools.rs:16][E: codex-rs/protocol/src/dynamic_tools.rs:37][E: codex-rs/protocol/src/dynamic_tools.rs:40][E: codex-rs/protocol/src/dynamic_tools.rs:46][E: codex-rs/protocol/src/dynamic_tools.rs:47] | `dynamic_tools.rs:14` |
| `DynamicToolFunctionSpec` | struct | `name`, `description`, `input_schema`, defaulted `defer_loading`。[E: codex-rs/protocol/src/dynamic_tools.rs:22][E: codex-rs/protocol/src/dynamic_tools.rs:31] | `dynamic_tools.rs:22` |
| `DynamicToolCallRequest` | struct | `call_id`, `turn_id`, defaulted `started_at_ms`, optional `namespace`, `tool`, `arguments`。[E: codex-rs/protocol/src/dynamic_tools.rs:52][E: codex-rs/protocol/src/dynamic_tools.rs:53][E: codex-rs/protocol/src/dynamic_tools.rs:54][E: codex-rs/protocol/src/dynamic_tools.rs:55][E: codex-rs/protocol/src/dynamic_tools.rs:56][E: codex-rs/protocol/src/dynamic_tools.rs:58][E: codex-rs/protocol/src/dynamic_tools.rs:59][E: codex-rs/protocol/src/dynamic_tools.rs:60] | `dynamic_tools.rs:52` |
| `DynamicToolResponse` | struct | `content_items`, `success`；content item variants 是 `InputText`、`InputImage`（`Arc<str>`）、`InputAudio`。[E: codex-rs/protocol/src/dynamic_tools.rs:65][E: codex-rs/protocol/src/dynamic_tools.rs:66][E: codex-rs/protocol/src/dynamic_tools.rs:67][E: codex-rs/protocol/src/dynamic_tools.rs:99][E: codex-rs/protocol/src/dynamic_tools.rs:101][E: codex-rs/protocol/src/dynamic_tools.rs:103][E: codex-rs/protocol/src/dynamic_tools.rs:105] | `dynamic_tools.rs:65` |
| `RequestPermissionsArgs` | struct | optional `environment_id` / `environmentId` alias, optional `reason`, `permissions`。[E: codex-rs/protocol/src/request_permissions.rs:50][E: codex-rs/protocol/src/request_permissions.rs:53][E: codex-rs/protocol/src/request_permissions.rs:54][E: codex-rs/protocol/src/request_permissions.rs:58][E: codex-rs/protocol/src/request_permissions.rs:60][E: codex-rs/protocol/src/request_permissions.rs:61] | `request_permissions.rs:50` |
| `RequestPermissionsResponse` | struct | `permissions`, default `scope: PermissionGrantScope`, default `strict_auto_review`。[E: codex-rs/protocol/src/request_permissions.rs:12][E: codex-rs/protocol/src/request_permissions.rs:14][E: codex-rs/protocol/src/request_permissions.rs:15][E: codex-rs/protocol/src/request_permissions.rs:65][E: codex-rs/protocol/src/request_permissions.rs:66][E: codex-rs/protocol/src/request_permissions.rs:67][E: codex-rs/protocol/src/request_permissions.rs:68][E: codex-rs/protocol/src/request_permissions.rs:70][E: codex-rs/protocol/src/request_permissions.rs:71] | `request_permissions.rs:65` |
| `RequestUserInputArgs` | protocol struct | `questions`, required `isBlocking`, deprecated optional `autoResolutionMs`；model-facing tool schema has its own `RequestUserInputToolArgs` and exposes only `questions`。[E: codex-rs/protocol/src/request_user_input.rs:32][E: codex-rs/protocol/src/request_user_input.rs:33][E: codex-rs/protocol/src/request_user_input.rs:37][E: codex-rs/protocol/src/request_user_input.rs:39][E: codex-rs/protocol/src/request_user_input.rs:41][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:48][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:49][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:111] | `request_user_input.rs:32` |
| `RequestUserInputQuestion` | struct | `id`, `header`, `question`, `isOther`, `isSecret`, optional `options`。[E: codex-rs/protocol/src/request_user_input.rs:15][E: codex-rs/protocol/src/request_user_input.rs:16][E: codex-rs/protocol/src/request_user_input.rs:17][E: codex-rs/protocol/src/request_user_input.rs:18][E: codex-rs/protocol/src/request_user_input.rs:22][E: codex-rs/protocol/src/request_user_input.rs:26][E: codex-rs/protocol/src/request_user_input.rs:28] | `request_user_input.rs:21` |
| `RequestUserInputResponse` | struct | `answers: HashMap<String, RequestUserInputAnswer>`, each answer holds `Vec<String>`。[E: codex-rs/protocol/src/request_user_input.rs:45][E: codex-rs/protocol/src/request_user_input.rs:46][E: codex-rs/protocol/src/request_user_input.rs:50][E: codex-rs/protocol/src/request_user_input.rs:51] | `request_user_input.rs:50` |
| `UpdatePlanArgs` | struct | optional `explanation`, `plan: Vec<PlanItemArg>`; `StepStatus` is `Pending`, `InProgress`, `Completed`。[E: codex-rs/protocol/src/plan_tool.rs:9][E: codex-rs/protocol/src/plan_tool.rs:19][E: codex-rs/protocol/src/plan_tool.rs:24][E: codex-rs/protocol/src/plan_tool.rs:28] | `plan_tool.rs:24` |

## Persistence / rollout model

| Symbol | Shape | 字段/变体 | 定义锚 |
|---|---|---|---|
| `ThreadHistoryMode` | enum | `Legacy`（default）或 `Paginated`。[E: codex-rs/protocol/src/protocol.rs:943][E: codex-rs/protocol/src/protocol.rs:945][E: codex-rs/protocol/src/protocol.rs:946] | `protocol.rs:943` |
| `HistoryPosition` | struct | inherited paginated prefix 的 thread id、exclusive end ordinal 与 JSONL byte offset。[E: codex-rs/protocol/src/protocol.rs:3633][E: codex-rs/protocol/src/protocol.rs:3640][E: codex-rs/protocol/src/protocol.rs:3642][E: codex-rs/protocol/src/protocol.rs:3644] | `protocol.rs:3633` |
| `SessionMeta` | struct | thread/session identity、source/agent fields、provider/instructions/tools/capability roots，并记录 `history_mode`、optional inherited `history_base`、subagent 自有 history 起点及 initial context-window identity。[E: codex-rs/protocol/src/protocol.rs:3653] | `protocol.rs:3653` |
| `SessionMetaLine` | struct | flattened `SessionMeta` plus optional `GitInfo`。[E: codex-rs/protocol/src/protocol.rs:3777] | `protocol.rs:3777` |
| `RolloutItem` | tagged enum | 位于 `history` crate，13 variants: `SessionMeta`, `DynamicToolsUpdated`, `ResponseItem`, `InterAgentCommunication`, `InterAgentCommunicationMetadata`, `Compacted`, `TurnContext`, `TokenUsageRecord`, `WorldState`, `SecurityRiskScore`, `RetainedContext`, `EventMsg`, `RealtimeItem`。`DynamicToolsUpdated` 记录后续 model step 的完整 dynamic-tool catalog（可为空）；`EventMsg` 带 optional rollout metadata。[E: codex-rs/history/src/lib.rs:476][E: codex-rs/history/src/lib.rs:477][E: codex-rs/history/src/lib.rs:479][E: codex-rs/history/src/lib.rs:483][E: codex-rs/history/src/lib.rs:484][E: codex-rs/history/src/lib.rs:485][E: codex-rs/history/src/lib.rs:488][E: codex-rs/history/src/lib.rs:489][E: codex-rs/history/src/lib.rs:490][E: codex-rs/history/src/lib.rs:491][E: codex-rs/history/src/lib.rs:492][E: codex-rs/history/src/lib.rs:493][E: codex-rs/history/src/lib.rs:495][E: codex-rs/history/src/lib.rs:500] | `history/src/lib.rs:476` |
| `CompactedItem` | struct | `message`, optional `replacement_history`, optional `guardian_history`, optional `retained_context`, optional `mcp_resource_origins`, optional `window_number`/`first_window_id`/`previous_window_id`/`window_id`, optional `compaction_response_id`, optional `latest_token_usage_record`, optional `resume_metadata`。[E: codex-rs/history/src/lib.rs:648][E: codex-rs/history/src/lib.rs:649][E: codex-rs/history/src/lib.rs:650][E: codex-rs/history/src/lib.rs:651][E: codex-rs/history/src/lib.rs:652][E: codex-rs/history/src/lib.rs:653][E: codex-rs/history/src/lib.rs:654][E: codex-rs/history/src/lib.rs:655][E: codex-rs/history/src/lib.rs:656][E: codex-rs/history/src/lib.rs:658][E: codex-rs/history/src/lib.rs:663][E: codex-rs/history/src/lib.rs:666] | `history/src/lib.rs:647` |
| `TurnContextItem` | struct | `turn_id`, `root_turn_id`, `direct_only_tool_namespaces`, `disabled_plugin_ids`, `cwd`, `approval_policy`, `approvals_reviewer`, `permission_profile`, `active_permission_profile`, `model`, `comp_hash`, `collaboration_mode`, `multi_agent_version`, `realtime_active`, `cyber_access_program`, `effort`, `summary`；`summary` 是给旧 reader 的 legacy placeholder。[E: codex-rs/protocol/src/protocol.rs:3836][E: codex-rs/protocol/src/protocol.rs:3838][E: codex-rs/protocol/src/protocol.rs:3841][E: codex-rs/protocol/src/protocol.rs:3845][E: codex-rs/protocol/src/protocol.rs:3849][E: codex-rs/protocol/src/protocol.rs:3850][E: codex-rs/protocol/src/protocol.rs:3851][E: codex-rs/protocol/src/protocol.rs:3853][E: codex-rs/protocol/src/protocol.rs:3854][E: codex-rs/protocol/src/protocol.rs:3858][E: codex-rs/protocol/src/protocol.rs:3859][E: codex-rs/protocol/src/protocol.rs:3861][E: codex-rs/protocol/src/protocol.rs:3863][E: codex-rs/protocol/src/protocol.rs:3865][E: codex-rs/protocol/src/protocol.rs:3867][E: codex-rs/protocol/src/protocol.rs:3869][E: codex-rs/protocol/src/protocol.rs:3871][E: codex-rs/protocol/src/protocol.rs:3875] | `protocol.rs:3836` |
| `RolloutLine` | struct | timestamp + optional paginated `ordinal` + flattened `RolloutItem`。[E: codex-rs/history/src/lib.rs:726][E: codex-rs/history/src/lib.rs:727][E: codex-rs/history/src/lib.rs:729][E: codex-rs/history/src/lib.rs:731] | `history/src/lib.rs:726` |

## App-server thread / turn model

| Symbol | Shape | 字段/变体 | 定义锚 |
|---|---|---|---|
| `Thread` | struct | Adds independently persisted optional `section` and `section_entered_at`, plus a `turns` list；`thread/read` only materializes history when `includeTurns=true`。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:205][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:232][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:236][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:304]Paginated thread 上带 `includeTurns` 会发 deprecation notice。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:1063][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3467] | `thread_data.rs:205` |
| `Turn` | struct (generic `Turn<Item = ThreadItem>`) | `id`、`client_turn_id`、`root_turn_id`、`items` + `items_view`、`status`/`error`、optional `started_at` / `completed_at` / `duration_ms`。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:402][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:404][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:406][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:410][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:412][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:415][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:416][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:418][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:421][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:424][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:427] | `thread_data.rs:402` |
| `TurnItemsView` | enum | `NotLoaded`, `Summary`, default `Full`; it makes an intentionally empty payload distinguishable from a display-only summary。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:442][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:444][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:446][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:449] | `thread_data.rs:442` |

## 设计动机速记

- `UserInput` is `#[non_exhaustive]`,so consumers should treat future input variants as protocol evolution instead of a closed set。[E: codex-rs/protocol/src/user_input.rs:18][I]
- `ResponseItem` now includes agent-to-agent messages, additional tool declarations, and compaction lifecycle variants alongside model/tool output variants。[E: codex-rs/protocol/src/models.rs:1151][E: codex-rs/protocol/src/models.rs:1184][E: codex-rs/protocol/src/models.rs:1407][E: codex-rs/protocol/src/models.rs:1422][E: codex-rs/protocol/src/models.rs:1423]
- `RolloutItem` persists model/provider items, protocol events, inter-agent communication metadata, dynamic-tool catalog updates, security risk scores, token-usage records, retained context, world-state snapshots, and paginated realtime presentation facts; replay/resume can therefore reconstruct state from `SessionMeta`, `TurnContext`, `ResponseItem`, `InterAgentCommunication`, compaction records, `TokenUsageRecord`, `WorldState`, `RetainedContext`, `EventMsg`, and `RealtimeItem` lines。[E: codex-rs/history/src/lib.rs:476][E: codex-rs/history/src/lib.rs:479][E: codex-rs/history/src/lib.rs:492][E: codex-rs/history/src/lib.rs:477][E: codex-rs/history/src/lib.rs:483][E: codex-rs/history/src/lib.rs:484][E: codex-rs/history/src/lib.rs:489][E: codex-rs/history/src/lib.rs:490][E: codex-rs/history/src/lib.rs:491][E: codex-rs/history/src/lib.rs:493][E: codex-rs/history/src/lib.rs:495][E: codex-rs/history/src/lib.rs:500][E: codex-rs/rollout/src/policy.rs:32]

## Sources

- `codex-rs/config/src/config_toml.rs`
- `codex-rs/protocol/src/models.rs`
- `codex-rs/protocol/src/models/executed_tool_calls.rs`
- `codex-rs/protocol/src/user_input.rs`
- `codex-rs/protocol/src/thread_id.rs`
- `codex-rs/protocol/src/response_item_id.rs`
- `codex-rs/protocol/src/dynamic_tools.rs`
- `codex-rs/protocol/src/request_permissions.rs`
- `codex-rs/protocol/src/request_user_input.rs`
- `codex-rs/protocol/src/plan_tool.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/history/src/lib.rs`
- `codex-rs/rollout/src/policy.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs`
- `codex-rs/app-server/src/request_processors/thread_processor.rs`

## 相关

- [ref.protocol-op](protocol-op.md)
- [ref.protocol-items](protocol-items.md)
- [ref.key-types](key-types.md)
- 索引 id：`subsys.core.turn-metadata`
- [sdk.ts-events-items](../sdk/ts-events-items.md)
- [sdk.py-inputs-errors](../sdk/py-inputs-errors.md)
