---
id: rpc.notifications-thread
title: server notifications: thread/turn/item
kind: rpc
tier: T1
source: [codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/thread.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs, codex-rs/app-server-protocol/src/protocol/v2/turn.rs, codex-rs/app-server-protocol/src/protocol/v2/item.rs, codex-rs/app-server-protocol/src/protocol/v2/hook.rs, codex-rs/app-server-protocol/src/protocol/v2/realtime.rs, codex-rs/app-server-protocol/src/protocol/v2/mcp.rs, codex-rs/app-server-protocol/src/protocol/v2/model.rs, codex-rs/app-server/src/bespoke_event_handling.rs, codex-rs/app-server/src/request_processors/thread_processor.rs, codex-rs/app-server/src/request_processors/thread_attachments.rs]
symbols: [ThreadStartedNotification, TurnStartedNotification, ItemStartedNotification, RawResponseCompletedNotification, AgentMessageDeltaNotification, ThreadRealtimeStartedNotification, ThreadAttachmentUpdatedNotification]
related: [rpc.overview, rpc.thread-methods, rpc.turn-methods, rpc.notifications-system, rpc.server-requests, subsys.core.thread-queue]
evidence: explicit
status: verified
updated: f8cc658d46
---

> thread/turn/item server notifications 是 app-server 从服务器推给客户端的 thread lifecycle、turn lifecycle、hook、item streaming、reasoning 和 realtime 事件 catalog。

## 能回答的问题

- thread/turn/item notification 当前有哪些 wire method？
- 哪些 notification 是 experimental？
- item streaming、reasoning delta、realtime delta 分别落在哪些 payload type？
- thread notification 与 system notification 的边界是什么？
- `thread/attachment/updated` 在什么时候发出？

## 共性机制

`ServerNotification` 是 serde tag `method`、content `params` 的 tagged enum；默认命名是 camelCase，显式 wire method 在宏实例行给出。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1948]

本节点按 thread lifecycle、turn/item streaming、hook、realtime 与 raw-response completion 语义列出 **56** 个 notification。两个 `thread/environment/*` connectivity notifications 仍归入 system catalog。`thread/reverted` 是稳定 wire。全量 server notification 现为 **91**（本表 56 + system 35）。本表新增的是 `thread/readState/changed`、`thread/section/changed`、`thread/prediction/updated`、`thread/sample/textDelta` 与 `thread/search/partial`（第 6 个新增通知 `model/list/changed` 归入 `rpc.notifications-system`）。[E: codex-rs/app-server-protocol/src/protocol/common.rs:2176][E: codex-rs/app-server-protocol/src/protocol/common.rs:2184][E: codex-rs/app-server-protocol/src/protocol/common.rs:2188][E: codex-rs/app-server-protocol/src/protocol/common.rs:2204][E: codex-rs/app-server-protocol/src/protocol/common.rs:2230][E: codex-rs/app-server-protocol/src/protocol/common.rs:2181][E: codex-rs/app-server-protocol/src/protocol/common.rs:2185][E: codex-rs/app-server-protocol/src/protocol/common.rs:2197][E: codex-rs/app-server-protocol/src/protocol/common.rs:2199]

## Notification catalog

| Variant | Wire method | Payload type | Gate | Evidence |
|---|---|---|---|---|
| `ThreadStarted` | `thread/started` | `v2::ThreadStartedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2173] |
| `ThreadStatusChanged` | `thread/status/changed` | `v2::ThreadStatusChangedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2174] |
| `ThreadReadStateChanged` | `thread/readState/changed` | `v2::ThreadReadStateChangedNotification` | experimental: thread/readState/changed | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2176] |
| `ThreadArchived` | `thread/archived` | `v2::ThreadArchivedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2177] |
| `ThreadDeleted` | `thread/deleted` | `v2::ThreadDeletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2178] |
| `ThreadUnarchived` | `thread/unarchived` | `v2::ThreadUnarchivedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2179] |
| `ThreadClosed` | `thread/closed` | `v2::ThreadClosedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2180] |
| `ThreadReverted` | `thread/reverted` | `v2::ThreadRevertedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2181] |
| `ThreadNameUpdated` | `thread/name/updated` | `v2::ThreadNameUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2183] |
| `ThreadSectionChanged` | `thread/section/changed` | `v2::ThreadSectionChangedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2184] |
| `ThreadAttachmentUpdated` | `thread/attachment/updated` | `v2::ThreadAttachmentUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2185] |
| `ThreadGoalUpdated` | `thread/goal/updated` | `v2::ThreadGoalUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2186] |
| `ThreadPredictionUpdated` | `thread/prediction/updated` | `v2::ThreadPredictionUpdatedNotification` | experimental: thread/prediction/updated | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2188] |
| `ThreadGoalCleared` | `thread/goal/cleared` | `v2::ThreadGoalClearedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2189] |
| `ThreadQueueChanged` | `thread/queue/changed` | `v2::ThreadQueueChangedNotification` | experimental: thread/queue/changed | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2191] |
| `ThreadProjectUpdated` | `thread/project/updated` | `v2::ThreadProjectUpdatedNotification` | experimental: thread/project/updated | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2195] |
| `ThreadSettingsUpdated` | `thread/settings/updated` | `v2::ThreadSettingsUpdatedNotification` | experimental: thread/settings/updated | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2201] |
| `ThreadTokenUsageUpdated` | `thread/tokenUsage/updated` | `v2::ThreadTokenUsageUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2202] |
| `ThreadSampleTextDelta` | `thread/sample/textDelta` | `v2::ThreadSampleTextDeltaNotification` | experimental: thread/sample/textDelta | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2204] |
| `TurnStarted` | `turn/started` | `v2::TurnStartedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2205] |
| `HookStarted` | `hook/started` | `v2::HookStartedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2206] |
| `TurnCompleted` | `turn/completed` | `v2::TurnCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2207] |
| `HookCompleted` | `hook/completed` | `v2::HookCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2208] |
| `TurnDiffUpdated` | `turn/diff/updated` | `v2::TurnDiffUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2209] |
| `TurnPlanUpdated` | `turn/plan/updated` | `v2::TurnPlanUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2210] |
| `ItemStarted` | `item/started` | `v2::ItemStartedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2211] |
| `ItemGuardianApprovalReviewStarted` | `item/autoApprovalReview/started` | `v2::ItemGuardianApprovalReviewStartedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2212] |
| `ItemGuardianApprovalReviewCompleted` | `item/autoApprovalReview/completed` | `v2::ItemGuardianApprovalReviewCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2213] |
| `StrictReviewRequired` | `autoApprovalReview/strictReviewRequired` | `v2::StrictReviewRequiredNotification` | experimental: autoApprovalReview/strictReviewRequired | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2215] |
| `ItemCompleted` | `item/completed` | `v2::ItemCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2216] |
| `RawResponseItemCompleted` | `rawResponseItem/completed` | `v2::RawResponseItemCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2218] |
| `RawResponseCompleted` | `rawResponse/completed` | `v2::RawResponseCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2220] |
| `AgentMessageDelta` | `item/agentMessage/delta` | `v2::AgentMessageDeltaNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2221] |
| `PlanDelta` | `item/plan/delta` | `v2::PlanDeltaNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2223] |
| `ThreadSearchPartial` | `thread/search/partial` | `v2::ThreadSearchPartialNotification` | experimental: thread/search/partial | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2230] |
| `CommandExecutionOutputDelta` | `item/commandExecution/outputDelta` | `v2::CommandExecutionOutputDeltaNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2234] |
| `TerminalInteraction` | `item/commandExecution/terminalInteraction` | `v2::TerminalInteractionNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2235] |
| `FileChangeOutputDelta` | `item/fileChange/outputDelta` | `v2::FileChangeOutputDeltaNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2237] |
| `FileChangePatchUpdated` | `item/fileChange/patchUpdated` | `v2::FileChangePatchUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2238] |
| `McpToolCallProgress` | `item/mcpToolCall/progress` | `v2::McpToolCallProgressNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2240] |
| `ReasoningSummaryTextDelta` | `item/reasoning/summaryTextDelta` | `v2::ReasoningSummaryTextDeltaNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2254] |
| `ReasoningSummaryPartAdded` | `item/reasoning/summaryPartAdded` | `v2::ReasoningSummaryPartAddedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2255] |
| `ReasoningTextDelta` | `item/reasoning/textDelta` | `v2::ReasoningTextDeltaNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2256] |
| `ContextCompacted` | `thread/compacted` | `v2::ContextCompactedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2258] |
| `TurnModerationMetadata` | `turn/moderationMetadata` | `v2::TurnModerationMetadataNotification` | experimental: turn/moderationMetadata | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2264] |
| `ThreadRealtimeStarted` | `thread/realtime/started` | `v2::ThreadRealtimeStartedNotification` | experimental: thread/realtime/started | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2273] |
| `ThreadRealtimeItemAdded` | `thread/realtime/itemAdded` | `v2::ThreadRealtimeItemAddedNotification` | experimental: thread/realtime/itemAdded | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2275] |
| `ThreadRealtimeItemStarted` | `thread/realtime/item/started` | `v2::ThreadRealtimeItemStartedNotification` | experimental: thread/realtime/item/started | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2277] |
| `ThreadRealtimeItemTranscriptDelta` | `thread/realtime/item/transcript/delta` | `v2::ThreadRealtimeItemTranscriptDeltaNotification` | experimental: thread/realtime/item/transcript/delta | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2279] |
| `ThreadRealtimeItemCompleted` | `thread/realtime/item/completed` | `v2::ThreadRealtimeItemCompletedNotification` | experimental: thread/realtime/item/completed | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2281] |
| `ThreadRealtimeTranscriptDelta` | `thread/realtime/transcript/delta` | `v2::ThreadRealtimeTranscriptDeltaNotification` | experimental: thread/realtime/transcript/delta | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2283] |
| `ThreadRealtimeTranscriptDone` | `thread/realtime/transcript/done` | `v2::ThreadRealtimeTranscriptDoneNotification` | experimental: thread/realtime/transcript/done | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2285] |
| `ThreadRealtimeOutputAudioDelta` | `thread/realtime/outputAudio/delta` | `v2::ThreadRealtimeOutputAudioDeltaNotification` | experimental: thread/realtime/outputAudio/delta | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2287] |
| `ThreadRealtimeSdp` | `thread/realtime/sdp` | `v2::ThreadRealtimeSdpNotification` | experimental: thread/realtime/sdp | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2289] |
| `ThreadRealtimeError` | `thread/realtime/error` | `v2::ThreadRealtimeErrorNotification` | experimental: thread/realtime/error | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2291] |
| `ThreadRealtimeClosed` | `thread/realtime/closed` | `v2::ThreadRealtimeClosedNotification` | experimental: thread/realtime/closed | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2293] |

`thread/reverted` 只带 `thread_id`，在 paginated revert 成功并 reload 后发出。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2556][E: codex-rs/app-server/src/request_processors/thread_processor.rs:786]

`thread/attachment/updated` 带 `threadId`、`attachmentType`、`identityKey`、`attachmentId` 与 `operation`（`created` / `deleted`）。processor 在 `thread/attachment/add` 创建成功、`thread/attachment/remove` 删除成功后广播；`Existing` add 不发通知。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs:92][E: codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs:101][E: codex-rs/app-server/src/request_processors/thread_attachments.rs:71][E: codex-rs/app-server/src/request_processors/thread_attachments.rs:86][E: codex-rs/app-server/src/request_processors/thread_attachments.rs:206]

`thread/queue/changed` 只带 `thread_id`；客户端必须再 `thread/queue/list`。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2587][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2588]

`turn/completed` 的成功通知现在可在 `turn.items` 中携带最终 agent message，并把 `itemsView` 标为 `summary`；没有 final item（包括失败路径）时 items 为空、view 为 `notLoaded`。客户端不能再假设 completed notification 的 items 恒为空。[E: codex-rs/app-server/src/bespoke_event_handling.rs:1434][E: codex-rs/app-server/src/bespoke_event_handling.rs:1435][E: codex-rs/app-server/src/bespoke_event_handling.rs:1436]

`RawResponseCompletedNotification` 带 thread/turn/response ids 和 optional `TokenUsageBreakdown`，面向需要 exact upstream usage 的内部客户端；它与逐 item 的 `rawResponseItem/completed` 是不同粒度。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2368][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2369][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2372]

`item/started`/`item/completed` 承载的 `ThreadItem::McpToolCall` 新增 nullable `readOnlyHint`，把 MCP tool annotations 的只读意图带到客户端；这不新增 notification method。[E: codex-rs/app-server-protocol/src/protocol/v2/item.rs:481][E: codex-rs/app-server-protocol/src/protocol/v2/item.rs:497]

## Sources

- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/turn.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/item.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/hook.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/realtime.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/mcp.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/model.rs`
- `codex-rs/app-server/src/bespoke_event_handling.rs`
- `codex-rs/app-server/src/request_processors/thread_processor.rs`
- `codex-rs/app-server/src/request_processors/thread_attachments.rs`

## 相关

- `rpc.overview` -> [App-Server 协议总览](overview.md)
- `rpc.notifications-system` -> [server notifications: system](notifications-system.md)
- `rpc.server-requests` -> [server->client requests](server-requests.md)
- `subsys.core.thread-queue` -> [Thread queue](../../subsystems/core/thread-queue.md)
