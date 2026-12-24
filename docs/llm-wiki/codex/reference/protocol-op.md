---
id: ref.protocol-op
title: Protocol Op 变体索引
kind: reference
tier: T3
source: [codex-rs/protocol/src/protocol.rs, codex-rs/protocol/src/turn_input.rs, codex-rs/core/src/session/submission.rs, codex-rs/core/src/session/prompts.rs]
symbols: [Submission, Op, ThreadMemoryMode, TurnInputRequest, RecoverTurnRequest, TurnSettingsUpdate]
related: [spine.turn-end-to-end, subsys.core.session-lifecycle, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: c38deaad74
---

> `Submission` 是 core 内部提交到 agent queue 的 envelope，字段是 `id`、`op`、可选 `turn_extension_init`、W3C trace carrier、`parent_turn_id`、`root_turn_id`、residency guard 与 `message_delivery`；`op` 的类型是 `SubmissionOp`，公开的 `Op` 只是其中一个分支。[E: codex-rs/core/src/session/submission.rs:71][E: codex-rs/core/src/session/submission.rs:72][E: codex-rs/core/src/session/submission.rs:73][E: codex-rs/core/src/session/submission.rs:75][E: codex-rs/core/src/session/submission.rs:77][E: codex-rs/core/src/session/submission.rs:78][E: codex-rs/core/src/session/submission.rs:79][E: codex-rs/core/src/session/submission.rs:81][E: codex-rs/core/src/session/submission.rs:83][E: codex-rs/core/src/session/submission.rs:17]

## 能回答的问题

- 当前 `Op` 一共有多少个变体,每个变体在哪一行定义?
- `Op::InterruptIfNoPendingInput` 与 `Op::Interrupt` 有何不同?
- 哪些 `Op` 开启/更新 turn,哪些只改变 thread/session 状态?
- approval、elicitation、dynamic tool 的 response 走哪些 `Op`，user input 与 permissions 回答走哪里?
- realtime conversation 相关 operation 覆盖哪些输入形态?
- `ThreadSettingsOverrides` 与 `ThreadMemoryMode` 当前承载哪些 thread 级配置?
- `SubmissionOp::TurnInput` / `RecoverTurn` / `SuspendTurnAndShutdown` / `TurnSettings` 如何分工?
- `Op::ThreadRollback` 是否还在?

## Wire surface

`Op` 是 `#[non_exhaustive]` enum，外部 consumer 不能假设变体集合封闭。[E: codex-rs/protocol/src/protocol.rs:702][E: codex-rs/protocol/src/protocol.rs:703] 当前 `Op` 定义 **34** 个变体，从 `Interrupt` 到 `RunUserShellCommand`。没有 `ThreadRollback`。[E: codex-rs/protocol/src/protocol.rs:706][E: codex-rs/protocol/src/protocol.rs:925]

三类此前常被当作 `Op` 的提交现在不在 `Op` 里：`TurnInput`、user-input 回答、`request_permissions` 回答。core 的队列 payload 是 `SubmissionOp` enum，其中 `Protocol(Box<Op>)` 之外另有 `AttachEnvironment`、`Answer`、`StopWorker` 与 `TurnInput { request, mode, reply }`。[E: codex-rs/core/src/session/submission.rs:15][E: codex-rs/core/src/session/submission.rs:16][E: codex-rs/core/src/session/submission.rs:17][E: codex-rs/core/src/session/submission.rs:18][E: codex-rs/core/src/session/submission.rs:19][E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/core/src/session/submission.rs:21][E: codex-rs/core/src/session/submission.rs:22][E: codex-rs/core/src/session/submission.rs:23] `Answer` 携带 `QueuedAnswer`，分派到 permissions、invalid-paths 或 question 回答。[E: codex-rs/core/src/session/prompts.rs:174][E: codex-rs/core/src/session/prompts.rs:175][E: codex-rs/core/src/session/prompts.rs:176]

`TurnInputRequest` 携带 `input`、`user_input_extension_data`、`thread_settings`、`start`、`additional_context`、`responsesapi_client_metadata` 与 optional `trace`。[E: codex-rs/protocol/src/turn_input.rs:122][E: codex-rs/protocol/src/turn_input.rs:123][E: codex-rs/protocol/src/turn_input.rs:126][E: codex-rs/protocol/src/turn_input.rs:127][E: codex-rs/protocol/src/turn_input.rs:128][E: codex-rs/protocol/src/turn_input.rs:130][E: codex-rs/protocol/src/turn_input.rs:131][E: codex-rs/protocol/src/turn_input.rs:132] `SuspendTurnAndShutdown` 回报 `SuspendTurnOutcome`（`Suspended`、`NotActive`、`UnsupportedTask`）。[E: codex-rs/protocol/src/turn_input.rs:26][E: codex-rs/protocol/src/turn_input.rs:27][E: codex-rs/protocol/src/turn_input.rs:28][E: codex-rs/protocol/src/turn_input.rs:29]

`CodexErrorInfo::ThreadRollbackFailed` 仍在错误枚举中；它不是 `Op` 变体。[E: codex-rs/protocol/src/protocol.rs:2143]

## Op 全量变体表

| # | Variant | Payload | 语义 |
|---:|---|---|---|
| 1 | `Interrupt` | unit | 中断当前 task,不终止后台 terminal process；响应侧发送 `TurnAborted`。[E: codex-rs/protocol/src/protocol.rs:706] |
| 2 | `InterruptAgent` | unit | 中断一个 spawned agent,遵守其配置的 sampling 边界。[E: codex-rs/protocol/src/protocol.rs:709] |
| 3 | `InterruptIfNoPendingInput` | `turn_id`, `reply: oneshot::Sender<bool>` | 仅当该 named turn 无 queued input 时才中断；`reply` 在 cancellation 完成前 ack 决策。[E: codex-rs/protocol/src/protocol.rs:715][E: codex-rs/protocol/src/protocol.rs:716][E: codex-rs/protocol/src/protocol.rs:717] |
| 4 | `CleanBackgroundTerminals` | unit | 终止当前 thread 的所有后台 terminal process。[E: codex-rs/protocol/src/protocol.rs:722] |
| 5 | `RealtimeConversationStart` | `ConversationStartParams` | 启动 realtime conversation stream。[E: codex-rs/protocol/src/protocol.rs:726] |
| 6 | `RealtimeConversationAttach` | `params`, `options`, oneshot `reply` | 启动 realtime conversation 并回报连接尝试的结果。[E: codex-rs/protocol/src/protocol.rs:730][E: codex-rs/protocol/src/protocol.rs:731][E: codex-rs/protocol/src/protocol.rs:732][E: codex-rs/protocol/src/protocol.rs:733] |
| 7 | `RealtimeConversationAttachStream` | `params`, `transport`, oneshot `reply` | 用调用方提供的 I/O attach 现有 call,不自行开 socket。[E: codex-rs/protocol/src/protocol.rs:737][E: codex-rs/protocol/src/protocol.rs:738][E: codex-rs/protocol/src/protocol.rs:739][E: codex-rs/protocol/src/protocol.rs:740] |
| 8 | `RealtimeConversationAudio` | `ConversationAudioParams` | 向运行中的 realtime stream 发送 audio input。[E: codex-rs/protocol/src/protocol.rs:745] |
| 9 | `RealtimeConversationText` | `ConversationTextParams` | 向 realtime stream 发送 text input。[E: codex-rs/protocol/src/protocol.rs:749] |
| 10 | `RealtimeConversationSpeech` | `ConversationSpeechParams` | 向 realtime stream 追加 speakable text。[E: codex-rs/protocol/src/protocol.rs:753] |
| 11 | `RealtimeConversationClose` | unit | 关闭运行中的 realtime stream。[E: codex-rs/protocol/src/protocol.rs:756] |
| 12 | `RealtimeConversationEnd` | `realtime_session_id`, oneshot `reply` | 结束指定的 logical call,即使其 transport owner 已丢失。[E: codex-rs/protocol/src/protocol.rs:759][E: codex-rs/protocol/src/protocol.rs:760][E: codex-rs/protocol/src/protocol.rs:761] |
| 13 | `RealtimeConversationDetach` | `realtime_session_id`, oneshot `reply` | 只断开匹配的 transport,且排在更早的 start 操作之后。[E: codex-rs/protocol/src/protocol.rs:765][E: codex-rs/protocol/src/protocol.rs:766][E: codex-rs/protocol/src/protocol.rs:767] |
| 14 | `RealtimeConversationListVoices` | unit | 请求 realtime 支持的 voice 列表。[E: codex-rs/protocol/src/protocol.rs:771] |
| 15 | `RecoverTurn` | `thread_settings`, `start_options`, oneshot `reply` | 恢复被打断的 regular turn。[E: codex-rs/protocol/src/protocol.rs:775][E: codex-rs/protocol/src/protocol.rs:776][E: codex-rs/protocol/src/protocol.rs:777][E: codex-rs/protocol/src/protocol.rs:778] |
| 16 | `SuspendTurnAndShutdown` | oneshot `reply` | 停掉 active root turn 且不记录 terminal turn event。[E: codex-rs/protocol/src/protocol.rs:783][E: codex-rs/protocol/src/protocol.rs:784] |
| 17 | `ThreadSettings` | `thread_settings`, optional `reply` | 只应用持久 thread-settings overrides,不启动 turn；与 turn start 共用 submission queue 以保序。给了 `reply` 时校验错误经它回报。[E: codex-rs/protocol/src/protocol.rs:792][E: codex-rs/protocol/src/protocol.rs:794][E: codex-rs/protocol/src/protocol.rs:797] |
| 18 | `ReplaceDynamicTools` | `tools`, oneshot `reply` | 替换 dynamic tool catalog,不启动 turn。[E: codex-rs/protocol/src/protocol.rs:802][E: codex-rs/protocol/src/protocol.rs:803][E: codex-rs/protocol/src/protocol.rs:804] |
| 19 | `TurnSettings` | `turn_id`, `update: TurnSettingsUpdate`, oneshot `reply` | 只更新 named running turn,不改 future settings。[E: codex-rs/protocol/src/protocol.rs:810][E: codex-rs/protocol/src/protocol.rs:811][E: codex-rs/protocol/src/protocol.rs:812][E: codex-rs/protocol/src/protocol.rs:813] |
| 20 | `InterAgentCommunication` | `communication`, `start_options` | 投递 inter-agent communication。[E: codex-rs/protocol/src/protocol.rs:819][E: codex-rs/protocol/src/protocol.rs:820][E: codex-rs/protocol/src/protocol.rs:821] |
| 21 | `ExecApproval` | `id`, `turn_id?`, `decision` | 回答 command execution approval request。[E: codex-rs/protocol/src/protocol.rs:826][E: codex-rs/protocol/src/protocol.rs:828][E: codex-rs/protocol/src/protocol.rs:830][E: codex-rs/protocol/src/protocol.rs:832] |
| 22 | `PatchApproval` | `id`, `decision` | 回答 code patch approval request。[E: codex-rs/protocol/src/protocol.rs:837][E: codex-rs/protocol/src/protocol.rs:839][E: codex-rs/protocol/src/protocol.rs:841] |
| 23 | `CancelPatchApproval` | `id`, `turn_id` | 取消指定 turn 发出的 file change approval。[E: codex-rs/protocol/src/protocol.rs:846] |
| 24 | `ResolveElicitation` | `server_name`, `request_id`, `decision`, `content?`, `meta?` | 回答 MCP elicitation request。[E: codex-rs/protocol/src/protocol.rs:850][E: codex-rs/protocol/src/protocol.rs:852][E: codex-rs/protocol/src/protocol.rs:854][E: codex-rs/protocol/src/protocol.rs:856][E: codex-rs/protocol/src/protocol.rs:858][E: codex-rs/protocol/src/protocol.rs:860] |
| 25 | `DynamicToolResponse` | `id`, `response` | 回答 dynamic tool call request。[E: codex-rs/protocol/src/protocol.rs:865][E: codex-rs/protocol/src/protocol.rs:867][E: codex-rs/protocol/src/protocol.rs:869] |
| 26 | `DynamicToolResult` | `id`, `response: DynamicToolCallResult` | 来自支持 structured dynamic tool result 的客户端的回复。[E: codex-rs/protocol/src/protocol.rs:873][E: codex-rs/protocol/src/protocol.rs:874][E: codex-rs/protocol/src/protocol.rs:875] |
| 27 | `RefreshMcpServers` | unit | 重新初始化 MCP servers 并刷新 cached tool lists。[E: codex-rs/protocol/src/protocol.rs:879] |
| 28 | `ReloadUserConfig` | unit | 重新加载 active session 的 user config layer overrides。[E: codex-rs/protocol/src/protocol.rs:885] |
| 29 | `Compact` | unit | 要求 agent 总结当前 conversation context。[E: codex-rs/protocol/src/protocol.rs:890] |
| 30 | `SetThreadMemoryMode` | `mode: ThreadMemoryMode` | 持久化 thread 是否 eligible for memory generation,不调用模型。[E: codex-rs/protocol/src/protocol.rs:897] |
| 31 | `Review` | `review_request` | 请求 agent 做 code review。[E: codex-rs/protocol/src/protocol.rs:909] |
| 32 | `ApproveGuardianDeniedAction` | `event: GuardianAssessmentEvent` | 记录用户批准重试一个具体 Guardian-denied action。[E: codex-rs/protocol/src/protocol.rs:914] |
| 33 | `Shutdown` | unit | 请求关闭 codex instance。[E: codex-rs/protocol/src/protocol.rs:917] |
| 34 | `RunUserShellCommand` | `command`, `timeout_ms?` | 执行 `!cmd` 触发的 user-initiated shell command。[E: codex-rs/protocol/src/protocol.rs:925][E: codex-rs/protocol/src/protocol.rs:927][E: codex-rs/protocol/src/protocol.rs:929] |

## Thread settings companion

`ThreadSettingsOverrides` 集中承载 future-turn/thread 级覆盖项：`request_country`、`environments`、`runtime_workspace_roots`、`profile_workspace_roots`、`approval_policy`、`approvals_reviewer`、`sandbox_policy`、`permission_profile`、`active_permission_profile`、`windows_sandbox_level`、`model`、`effort`、`summary`、`service_tier`、`collaboration_mode`、`personality` 与 `disabled_plugin_ids`。[E: codex-rs/protocol/src/protocol.rs:582][E: codex-rs/protocol/src/protocol.rs:584][E: codex-rs/protocol/src/protocol.rs:586][E: codex-rs/protocol/src/protocol.rs:590][E: codex-rs/protocol/src/protocol.rs:594][E: codex-rs/protocol/src/protocol.rs:597][E: codex-rs/protocol/src/protocol.rs:600][E: codex-rs/protocol/src/protocol.rs:603][E: codex-rs/protocol/src/protocol.rs:606][E: codex-rs/protocol/src/protocol.rs:610][E: codex-rs/protocol/src/protocol.rs:613][E: codex-rs/protocol/src/protocol.rs:616][E: codex-rs/protocol/src/protocol.rs:622][E: codex-rs/protocol/src/protocol.rs:625][E: codex-rs/protocol/src/protocol.rs:631][E: codex-rs/protocol/src/protocol.rs:635][E: codex-rs/protocol/src/protocol.rs:638][E: codex-rs/protocol/src/protocol.rs:642]

`TurnSettingsUpdate` 是 live-turn 稀疏更新：`request_country`、`approvals_reviewer`、`environments`（`Vec<TurnEnvironmentRequest>`）、`model`、`effort`（`Some(None)` 清除）、`summary`、`service_tier`（`Some(None)` 清除）。[E: codex-rs/protocol/src/protocol.rs:539][E: codex-rs/protocol/src/protocol.rs:541][E: codex-rs/protocol/src/protocol.rs:543][E: codex-rs/protocol/src/protocol.rs:547][E: codex-rs/protocol/src/protocol.rs:548][E: codex-rs/protocol/src/protocol.rs:550][E: codex-rs/protocol/src/protocol.rs:551][E: codex-rs/protocol/src/protocol.rs:553]

`ThreadMemoryMode` 是 `SetThreadMemoryMode` 的 payload enum，只有 `Enabled` 与 `Disabled`。[E: codex-rs/protocol/src/protocol.rs:935][E: codex-rs/protocol/src/protocol.rs:936][E: codex-rs/protocol/src/protocol.rs:937]

`TurnInput` payload enum（不是 `Op` variant）有 `UserInput`（带 `content` 与 `client_id`）、`ResponseItem`、`AnnotatedResponseItem`、`InterAgentCommunication` 四个形态。[E: codex-rs/protocol/src/turn_input.rs:34][E: codex-rs/protocol/src/turn_input.rs:35][E: codex-rs/protocol/src/turn_input.rs:36][E: codex-rs/protocol/src/turn_input.rs:37][E: codex-rs/protocol/src/turn_input.rs:39][E: codex-rs/protocol/src/turn_input.rs:40][E: codex-rs/protocol/src/turn_input.rs:41] core 的 `Submission` envelope 还带 `turn_extension_init` 与 `message_delivery`。[E: codex-rs/core/src/session/submission.rs:75][E: codex-rs/core/src/session/submission.rs:83]

## 设计动机速记

- `SubmissionOp::TurnInput` 与 `Op::ThreadSettings` 共享 `ThreadSettingsOverrides`，把“更新 thread defaults”和“发起/steer 用户输入”拆成可排序的两个提交动作。[E: codex-rs/protocol/src/turn_input.rs:127][E: codex-rs/protocol/src/protocol.rs:792][E: codex-rs/protocol/src/protocol.rs:794][I]
- approval / elicitation / dynamic-tool response 都带 id，用于关联回等待中的交互。[E: codex-rs/protocol/src/protocol.rs:828][E: codex-rs/protocol/src/protocol.rs:839][E: codex-rs/protocol/src/protocol.rs:854][E: codex-rs/protocol/src/protocol.rs:867]
- `RunUserShellCommand` 是 user-initiated shell path。[E: codex-rs/protocol/src/protocol.rs:925][I]
- 磁盘上的 paginated 历史撤销不走 `Op`；`EventMsg::ThreadRolledBack` 事件仍保留。[E: codex-rs/protocol/src/protocol.rs:1591][I]

## Sources

- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/protocol/src/turn_input.rs`
- `codex-rs/core/src/session/submission.rs`
- `codex-rs/core/src/session/prompts.rs`

## 相关

- [spine.turn-end-to-end](../spine/turn-end-to-end.md)
- [subsys.core.session-lifecycle](../subsystems/core/session-lifecycle.md)
- [ref.protocol-event-lifecycle](protocol-event-lifecycle.md)
