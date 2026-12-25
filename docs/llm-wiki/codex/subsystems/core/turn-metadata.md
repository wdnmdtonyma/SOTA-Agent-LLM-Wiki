---
id: subsys.core.turn-metadata
title: Turn metadata 与 attempted-tool lineage
kind: subsystem
tier: T2
source: [codex-rs/core/src/turn_metadata.rs, codex-rs/core/src/responses_metadata.rs, codex-rs/core/src/client_tool_metadata.rs, codex-rs/core/src/tools/executed_tool_calls.rs, codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs, codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/turn_input.rs, codex-rs/protocol/src/models.rs, codex-rs/protocol/src/models/executed_tool_calls.rs]
symbols: [TurnMetadataState, CodexResponsesMetadata, TurnMetadataWorkspace, ExecutedToolCalls]
related: [subsys.core.tool-system, subsys.core.context-manager, ref.data-model]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `TurnMetadataState` 是单 turn 的 Responses metadata source of truth：它携带 thread/turn lineage、sandbox tags、workspace enrichment、turn timing 与 caller extra metadata；`ExecutedToolCalls` 则把模型尝试执行的 direct/nested tool calls 以有界、warehouse-only metadata 附到对应 tool output 上。[E: codex-rs/core/src/turn_metadata.rs:178][E: codex-rs/core/src/turn_metadata.rs:182][E: codex-rs/core/src/turn_metadata.rs:186][E: codex-rs/core/src/turn_metadata.rs:188][E: codex-rs/core/src/tools/executed_tool_calls.rs:71][E: codex-rs/protocol/src/models.rs:1123]

## 能回答的问题

- Responses request 的 `turn_id`、parent thread/turn 与 subagent metadata 从哪里生成？
- `parent_turn_id` 为什么只能第一次写入，何时由 mailbox pending input 设置？
- MCP request 为什么看不到 parent-turn 和 code-mode tool map？
- attempted tool call 如何与 direct output、code-mode cell output 对齐？
- pending calls、turn metadata 与出站 message 的大小上限是什么？
- 为什么 `executed_tool_calls` 不是 public app-server request field？

## 职责边界

`TurnMetadataState` 属于 turn-scoped runtime metadata；它不改变 conversation history，也不定义 tool dispatch。`CodexResponsesMetadata` 把该 state 投影成 canonical `x-codex-turn-metadata` client metadata 与兼容 headers。[E: codex-rs/core/src/turn_metadata.rs:355][E: codex-rs/core/src/turn_metadata.rs:533][E: codex-rs/core/src/responses_metadata.rs:247][E: codex-rs/core/src/responses_metadata.rs:381][I]

`ExecutedToolCalls` 记录“模型尝试调用了什么”，再附着到下一次 prompt 的 tool output；actual tool result、approval 与 runtime event 仍由 tool system/context history 负责。[E: codex-rs/core/src/tools/executed_tool_calls.rs:658][E: codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs:120][E: codex-rs/core/src/session/turn.rs:2321][I]

## 数据模型

| 实体 | 关键字段/约束 | 语义 |
|---|---|---|
| `TurnMetadataState` | cwd、session/thread/fork/parent IDs、`OnceLock<String>` parent turn 与 root turn、subagent kind/header、turn id、`SandboxTags`、`enriched_workspaces`、turn start time、extra metadata、user-input-requested flag | Mutable turn-scoped metadata accumulator。[E: codex-rs/core/src/turn_metadata.rs:178][E: codex-rs/core/src/turn_metadata.rs:180][E: codex-rs/core/src/turn_metadata.rs:181][E: codex-rs/core/src/turn_metadata.rs:182][E: codex-rs/core/src/turn_metadata.rs:185][E: codex-rs/core/src/turn_metadata.rs:186] |
| `CodexResponsesMetadata` | installation/session/thread/turn/window IDs、request kind、lineage、subagent、sandbox、workspaces、tool names、turn timestamp、extra | Caller-owned request snapshot；canonical blob lives in `client_metadata["x-codex-turn-metadata"]`。[E: codex-rs/core/src/responses_metadata.rs:247][E: codex-rs/core/src/responses_metadata.rs:262][E: codex-rs/core/src/responses_metadata.rs:266][E: codex-rs/core/src/responses_metadata.rs:276][E: codex-rs/core/src/responses_metadata.rs:491] |
| `InternalChatMessageMetadataPassthrough` | optional `turn_id`, optional `executed_tool_calls` | attempted calls are warehouse-only: skipped during deserialization, schema generation, and TypeScript export。[E: codex-rs/protocol/src/models.rs:1084][E: codex-rs/protocol/src/models.rs:1087][E: codex-rs/protocol/src/models.rs:1120][E: codex-rs/protocol/src/models.rs:1121][E: codex-rs/protocol/src/models.rs:1122][E: codex-rs/protocol/src/models.rs:1123] |
| `ExecutedToolCall` | `name` + untagged raw/truncated arguments | truncation marker is locally trusted metadata；model-provided marker-shaped JSON is wrapped as raw data instead of being trusted。[E: codex-rs/protocol/src/models/executed_tool_calls.rs:390][E: codex-rs/protocol/src/models/executed_tool_calls.rs:401][E: codex-rs/protocol/src/models/executed_tool_calls.rs:402][E: codex-rs/protocol/src/models/executed_tool_calls.rs:404][E: codex-rs/protocol/src/models/executed_tool_calls.rs:704][E: codex-rs/protocol/src/models/executed_tool_calls.rs:705] |

## Parent lineage 与 Responses metadata

1. `TurnMetadataState::new` captures thread/fork/parent identity and computes repo root/sandbox；`parent_turn_id` starts empty as `OnceLock`。[E: codex-rs/core/src/turn_metadata.rs:243][E: codex-rs/core/src/turn_metadata.rs:273][E: codex-rs/core/src/turn_metadata.rs:274][E: codex-rs/core/src/turn_metadata.rs:275]
2. `set_parent_turn_id` ignores blank values and accepts only the first non-empty value, so later delivery cannot rewrite lineage。[E: codex-rs/core/src/turn_metadata.rs:396][E: codex-rs/core/src/turn_metadata.rs:397][E: codex-rs/core/src/turn_metadata.rs:400]
3. Session start writes optional `parent_turn_id` from `start_options` / `TurnInput` into `TurnMetadataState`；there is no `MailboxParentProvenance` type on HEAD。[E: codex-rs/core/src/tasks/mod.rs:559][E: codex-rs/core/src/tasks/mod.rs:565][E: codex-rs/core/src/session/turn_input.rs:251][E: codex-rs/core/src/session/turn_input.rs:259]
4. `responses_metadata_template` copies turn/fork/parent/subagent/sandbox/workspace/tool/timing/extra state into a request snapshot；caller-provided extra metadata is filtered so reserved core keys cannot be overridden。[E: codex-rs/core/src/turn_metadata.rs:533][E: codex-rs/core/src/turn_metadata.rs:538][E: codex-rs/core/src/turn_metadata.rs:510][E: codex-rs/core/src/responses_metadata.rs:651]
5. `client_metadata()` emits flat compatibility IDs plus full `x-codex-turn-metadata` JSON；parent turn is also projected as a flat key when present。[E: codex-rs/core/src/responses_metadata.rs:381][E: codex-rs/core/src/responses_metadata.rs:482][E: codex-rs/core/src/responses_metadata.rs:491]
6. MCP projection (`current_meta_value_for_mcp_request`) clears harness-owned tool inventory, then removes `parent_turn_id` / `root_turn_id` / agent name before adding current model/effort and whether user input was requested during the turn。[E: codex-rs/core/src/turn_metadata.rs:299][E: codex-rs/core/src/turn_metadata.rs:328][E: codex-rs/core/src/turn_metadata.rs:330][E: codex-rs/core/src/turn_metadata.rs:335][E: codex-rs/core/src/turn_metadata.rs:92][E: codex-rs/core/src/turn_metadata.rs:98][E: codex-rs/core/src/turn_metadata.rs:341]

## Executed tool metadata 控制流

1. Recorder sees both direct and Code Mode nested calls. It omits the public Code Mode wrapper/wait calls themselves, records the underlying attempted call name, and may replace arguments with truncation metadata (for example at the pending-call limit)。[E: codex-rs/core/src/tools/executed_tool_calls.rs:663][E: codex-rs/core/src/tools/executed_tool_calls.rs:1083][E: codex-rs/core/src/tools/executed_tool_calls.rs:1086][E: codex-rs/core/src/tools/executed_tool_calls.rs:1092][E: codex-rs/core/src/tools/executed_tool_calls.rs:803]
2. Direct calls are keyed by call id；nested calls accumulate per code-mode cell, then `output_cells` maps a later output call id back to the cell。[E: codex-rs/core/src/tools/executed_tool_calls.rs:65][E: codex-rs/core/src/tools/executed_tool_calls.rs:265][E: codex-rs/core/src/tools/executed_tool_calls.rs:266][E: codex-rs/core/src/tools/executed_tool_calls.rs:814][E: codex-rs/core/src/tools/executed_tool_calls.rs:830][E: codex-rs/core/src/tools/executed_tool_calls.rs:1002]
3. `attach_pending_to_prompt`（`request_metadata.rs`）scans prompt items newest-first, attaches calls only to matching function/custom/tool-search outputs, and keeps retry/retained caches so a retry sees the same metadata。[E: codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs:120][E: codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs:123][E: codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs:318][E: codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs:326][E: codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs:424]
4. Sampling calls `attach_to_prompt` before `build_prompt`。大小约束推迟到发送时：`client_tool_metadata::bounded_input` 仅当整条出站 Responses message 超过 `MAX_RESPONSE_MESSAGE_BYTES`（15 MiB）时，在 wire copy 上裁剪 tool-call metadata；model-visible input 与 continuation history 不变。[E: codex-rs/core/src/session/turn.rs:2320][E: codex-rs/core/src/session/turn.rs:2322][E: codex-rs/core/src/session/turn.rs:2323][E: codex-rs/core/src/client_tool_metadata.rs:12][E: codex-rs/core/src/client_tool_metadata.rs:25][E: codex-rs/core/src/client_tool_metadata.rs:32][E: codex-rs/codex-api/src/common.rs:38][E: codex-rs/core/src/client.rs:2495][E: codex-rs/core/src/client.rs:2882]

## Hard bounds 与 failure semantics

- recorder 的 pending direct/nested calls 上限是 256；达到上限的那一条以 0 字节预算记为 truncation marker，超出后该 cell 标记为 incomplete。保留的 direct metadata 上限 1 MiB。旧的单参数 8 KiB / 每 output 32 KiB 上限已移除。[E: codex-rs/core/src/tools/executed_tool_calls.rs:58][E: codex-rs/core/src/tools/executed_tool_calls.rs:62][E: codex-rs/core/src/tools/executed_tool_calls.rs:675][E: codex-rs/core/src/tools/executed_tool_calls.rs:731][E: codex-rs/core/src/tools/executed_tool_calls.rs:893][E: codex-rs/core/src/tools/executed_tool_calls.rs:902][E: codex-rs/core/src/tools/executed_tool_calls.rs:909]
- Protocol 侧 `bound_executed_tool_calls_for_message` 只在超出给定预算时裁剪：先丢 generic result metadata 与 result sources，再按剩余 item 平均分配预算。[E: codex-rs/protocol/src/models/executed_tool_calls.rs:119][E: codex-rs/protocol/src/models/executed_tool_calls.rs:126][E: codex-rs/protocol/src/models/executed_tool_calls.rs:130][E: codex-rs/protocol/src/models/executed_tool_calls.rs:135][E: codex-rs/protocol/src/models/executed_tool_calls.rs:352]
- `x-codex-turn-metadata` JSON 另有 8096 字节上限（超限时缩减 workspaces 等）；caller extra metadata 限 16 项、key 64 字节、value 128 字节。[E: codex-rs/core/src/responses_metadata.rs:50][E: codex-rs/core/src/responses_metadata.rs:128][E: codex-rs/core/src/responses_metadata.rs:129][E: codex-rs/core/src/responses_metadata.rs:130][E: codex-rs/core/src/responses_metadata.rs:670]
- Recorder is best effort: cancellation、compaction or a yielded code-mode cell without a later wait may leave pending attempted calls unreported；this metadata is observability, not an execution ledger。[E: codex-rs/core/src/tools/executed_tool_calls.rs:71][I]

## Gotcha

- `parent_thread_id` and `parent_turn_id` are different lineage dimensions；the latter is first-write-wins and intentionally removed from MCP metadata。[E: codex-rs/core/src/turn_metadata.rs:185][E: codex-rs/core/src/turn_metadata.rs:186][E: codex-rs/core/src/turn_metadata.rs:400][E: codex-rs/core/src/turn_metadata.rs:335]
- `executed_tool_calls` is attached to tool-output chat metadata, not emitted as a standalone rollout item or public app-server field。[E: codex-rs/protocol/src/models.rs:1120][E: codex-rs/protocol/src/models.rs:1123][E: codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs:442]
- Full Code Mode tool mapping remains in canonical client metadata, while direct compatibility headers omit that unbounded mapping。[E: codex-rs/core/src/responses_metadata.rs:491][E: codex-rs/core/src/responses_metadata.rs:501][E: codex-rs/core/src/responses_metadata.rs:503][E: codex-rs/core/src/responses_metadata.rs:504]

## Sources

- `codex-rs/core/src/turn_metadata.rs`
- `codex-rs/core/src/responses_metadata.rs`
- `codex-rs/core/src/client_tool_metadata.rs`
- `codex-rs/core/src/tools/executed_tool_calls.rs`
- `codex-rs/core/src/tools/executed_tool_calls/request_metadata.rs`
- `codex-rs/core/src/tasks/mod.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/session/turn_input.rs`
- `codex-rs/protocol/src/models.rs`
- `codex-rs/protocol/src/models/executed_tool_calls.rs`

## 相关

- [工具系统](tool-system.md) — tool call routing and execution boundary。
- [Context manager](context-manager.md) — prompt history materialization before metadata attachment。
- 索引 id：`ref.data-model`
