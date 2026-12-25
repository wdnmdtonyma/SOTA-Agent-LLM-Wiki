---
id: ref.protocol-event-lifecycle
title: Protocol EventMsg 生命周期事件索引
kind: reference
tier: T3
source: [codex-rs/protocol/src/protocol.rs]
symbols: [Event, EventMsg, EnvironmentConnectionEvent, TurnStartedEvent, TurnCompleteEvent, ThreadSettingsAppliedEvent, SessionConfiguredEvent, TurnAbortedEvent, ThreadGoalUpdatedEvent, ThreadQueueChangedEvent, SubAgentActivityEvent, AuthRecoveryEvent]
related: [spine.turn-end-to-end, subsys.core.turn-engine, ref.protocol-event-streaming, ref.protocol-op]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `Event` 是 agent 到客户端的 queue entry,用 submission correlation `id` 和 `msg: EventMsg` 承载 response payload；`EventMsg` 是 `serde(tag = "type", rename_all = "snake_case")` 的 tagged enum。[E: codex-rs/protocol/src/protocol.rs:1527][E: codex-rs/protocol/src/protocol.rs:1529][E: codex-rs/protocol/src/protocol.rs:1531][E: codex-rs/protocol/src/protocol.rs:1542][E: codex-rs/protocol/src/protocol.rs:1545]

## 能回答的问题

- 当前 `EventMsg` 一共有多少个变体,生命周期/control 子集覆盖哪些?
- `task_started` / `task_complete` 和 `turn_started` / `turn_complete` 的兼容关系在哪里定义?
- session、thread settings、thread goal、thread queue、turn abort、review mode、shutdown 分别对应哪些 event?
- approval、permission、elicitation、guardian、auth recovery 请求分别对应哪些 event?
- collab agent 和 v2 sub-agent activity 的 event 名称有哪些?

## EventMsg 分区

当前 `EventMsg` enum 有 88 个变体，从 `Error` 到 `SubAgentActivity`。[E: codex-rs/protocol/src/protocol.rs:1545][E: codex-rs/protocol/src/protocol.rs:1547][E: codex-rs/protocol/src/protocol.rs:1554][E: codex-rs/protocol/src/protocol.rs:1557][E: codex-rs/protocol/src/protocol.rs:1789] 其中 32 个内容/item/tool/patch streaming 变体由 `ref.protocol-event-streaming` 收录；本节点收录其余 56 个 lifecycle/control 变体。

`TurnStarted` 的 wire name 保留 v1 `task_started`,同时接受 `turn_started` alias；`TurnComplete` 的 wire name 保留 v1 `task_complete`,同时接受 `turn_complete` alias。[E: codex-rs/protocol/src/protocol.rs:1595][E: codex-rs/protocol/src/protocol.rs:1604][E: codex-rs/protocol/src/protocol.rs:1605]

`TokenUsage` 仍带 provider-reported `codex_rollout_budget_units`。该字段明确 `skip_serializing`、`schemars(skip)`、`ts(skip)`，因此供 core 内部 rollout-budget 计算使用，不扩张 `TokenCount` 的公开 JSON/TS schema。[E: codex-rs/protocol/src/protocol.rs:2662][E: codex-rs/protocol/src/protocol.rs:2677][E: codex-rs/protocol/src/protocol.rs:2678][E: codex-rs/protocol/src/protocol.rs:2679][E: codex-rs/protocol/src/protocol.rs:2680][E: codex-rs/protocol/src/protocol.rs:1609]

`EventMsg` 仍是 88 个变体；lifecycle 页 56 + streaming 页 32。[E: codex-rs/protocol/src/protocol.rs:1545][E: codex-rs/protocol/src/protocol.rs:1789]

## Lifecycle / control EventMsg 表

| # | Variant | Payload | 生命周期/control 含义 | 定义锚 |
|---:|---|---|---|---|
| 1 | `Error` | `ErrorEvent` | submission 执行失败；payload 含 message 和 optional `codex_error_info`。[E: codex-rs/protocol/src/protocol.rs:1547] | `protocol.rs:1547` |
| 2 | `Warning` | `WarningEvent` | turn 继续执行但需要通知用户。[E: codex-rs/protocol/src/protocol.rs:1551] | `protocol.rs:1551` |
| 3 | `AuthRecoveryStarted` | `AuthRecoveryEvent` | provider-owned authentication recovery 已为本 turn 开始；payload 是 `provider` 与 `message`。[E: codex-rs/protocol/src/protocol.rs:1554][E: codex-rs/protocol/src/protocol.rs:2437] | `protocol.rs:1554` |
| 4 | `AuthRecoveryCompleted` | `AuthRecoveryEvent` | provider-owned authentication recovery 已完成本 turn。[E: codex-rs/protocol/src/protocol.rs:1557][E: codex-rs/protocol/src/protocol.rs:2437] | `protocol.rs:1557` |
| 5 | `GuardianWarning` | `WarningEvent` | Guardian automatic approval reviewer 发出的 warning。[E: codex-rs/protocol/src/protocol.rs:1560] | `protocol.rs:1560` |
| 6 | `RealtimeConversationStarted` | `RealtimeConversationStartedEvent` | realtime conversation lifecycle start。[E: codex-rs/protocol/src/protocol.rs:1563] | `protocol.rs:1563` |
| 7 | `RealtimeConversationClosed` | `RealtimeConversationClosedEvent` | realtime conversation lifecycle close。[E: codex-rs/protocol/src/protocol.rs:1569] | `protocol.rs:1569` |
| 8 | `ModelReroute` | `ModelRerouteEvent` | backend/model routing 从 requested model 切换到另一个 model。[E: codex-rs/protocol/src/protocol.rs:1575] | `protocol.rs:1575` |
| 9 | `ModelVerification` | `ModelVerificationEvent` | backend 建议本 turn 需要额外 account verification。[E: codex-rs/protocol/src/protocol.rs:1578] | `protocol.rs:1578` |
| 10 | `TurnModerationMetadata` | `TurnModerationMetadataEvent` | first-party turn presentation 用 moderation metadata。[E: codex-rs/protocol/src/protocol.rs:1581] | `protocol.rs:1581` |
| 11 | `SafetyBuffering` | `SafetyBufferingEvent` | backend safety review buffering state。[E: codex-rs/protocol/src/protocol.rs:1584] | `protocol.rs:1584` |
| 12 | `ContextCompacted` | `ContextCompactedEvent` | conversation history 被自动或手动 compaction。[E: codex-rs/protocol/src/protocol.rs:1587] | `protocol.rs:1587` |
| 13 | `ThreadRolledBack` | `ThreadRolledBackEvent` | legacy 持久化标记（丢弃最后 N 个 user turns），只为回放旧 rollout 保留；live rollback 操作不支持。[E: codex-rs/protocol/src/protocol.rs:1591] | `protocol.rs:1591` |
| 14 | `TurnStarted` | `TurnStartedEvent` | agent turn started,带 turn id、trace id、started time、context window、collaboration mode kind。[E: codex-rs/protocol/src/protocol.rs:1596] | `protocol.rs:1596` |
| 15 | `ThreadSettingsApplied` | `ThreadSettingsAppliedEvent` | correlated submission 的 persistent thread settings 已应用到 session config。[E: codex-rs/protocol/src/protocol.rs:1600] | `protocol.rs:1600` |
| 16 | `TurnComplete` | `TurnCompleteEvent` | agent 完成所有 actions。[E: codex-rs/protocol/src/protocol.rs:1605] | `protocol.rs:1605` |
| 17 | `TokenCount` | `TokenCountEvent` | current session usage update,包括 totals 和 last turn；optional 表示 unknown。[E: codex-rs/protocol/src/protocol.rs:1609] | `protocol.rs:1609` |
| 18 | `SessionConfigured` | `SessionConfiguredEvent` | configure ack,返回 session/thread id、model/provider、approval/permission/settings 等 session snapshot。[E: codex-rs/protocol/src/protocol.rs:1627] | `protocol.rs:1627` |
| 19 | `EnvironmentConnected` | `EnvironmentConnectionEvent` | selected environment 完成 connection handshake；payload 是 `environment_id`。[E: codex-rs/protocol/src/protocol.rs:1535][E: codex-rs/protocol/src/protocol.rs:1630] | `protocol.rs:1535` |
| 20 | `EnvironmentDisconnected` | `EnvironmentConnectionEvent` | selected environment 丢失已建立的连接；复用同一个 environment-id payload。[E: codex-rs/protocol/src/protocol.rs:1633] | `protocol.rs:1633` |
| 21 | `ThreadGoalUpdated` | `ThreadGoalUpdatedEvent` | long-running goal metadata 更新。[E: codex-rs/protocol/src/protocol.rs:1636] | `protocol.rs:1636` |
| 22 | `ThreadQueueChanged` | `ThreadQueueChangedEvent` | durable thread-scoped user-message queue 发生变化。[E: codex-rs/protocol/src/protocol.rs:1639] | `protocol.rs:1639` |
| 23 | `McpStartupUpdate` | `McpStartupUpdateEvent` | MCP startup incremental progress。[E: codex-rs/protocol/src/protocol.rs:1642] | `protocol.rs:1642` |
| 24 | `McpStartupComplete` | `McpStartupCompleteEvent` | MCP startup aggregate completion summary。[E: codex-rs/protocol/src/protocol.rs:1645] | `protocol.rs:1645` |
| 25 | `ExecApprovalRequest` | `ExecApprovalRequestEvent` | command execution approval prompt。[E: codex-rs/protocol/src/protocol.rs:1676] | `protocol.rs:1676` |
| 26 | `RequestPermissions` | `RequestPermissionsEvent` | `request_permissions` tool 向客户端发起权限请求。[E: codex-rs/protocol/src/protocol.rs:1694] | `protocol.rs:1694` |
| 27 | `RequestUserInput` | `RequestUserInputEvent` | `request_user_input` tool 向客户端发起用户输入请求。[E: codex-rs/protocol/src/protocol.rs:1696] | `protocol.rs:1696` |
| 28 | `ElicitationRequest` | `ElicitationRequestEvent` | MCP elicitation request event。[E: codex-rs/protocol/src/protocol.rs:1702] | `protocol.rs:1702` |
| 29 | `ApplyPatchApprovalRequest` | `ApplyPatchApprovalRequestEvent` | apply_patch approval prompt。[E: codex-rs/protocol/src/protocol.rs:1707] | `protocol.rs:1707` |
| 30 | `GuardianAssessment` | `GuardianAssessmentEvent` | Guardian-reviewed approval request 的 structured lifecycle event。[E: codex-rs/protocol/src/protocol.rs:1710] | `protocol.rs:1710` |
| 31 | `DeprecationNotice` | `DeprecationNoticeEvent` | deprecated feature guidance。[E: codex-rs/protocol/src/protocol.rs:1714] | `protocol.rs:1714` |
| 32 | `StreamError` | `StreamErrorEvent` | model stream error/disconnect,系统正在处理 retry/backoff 等恢复路径。[E: codex-rs/protocol/src/protocol.rs:1718] | `protocol.rs:1718` |
| 33 | `TurnDiff` | `TurnDiffEvent` | turn diff payload,字段是 `unified_diff`。[E: codex-rs/protocol/src/protocol.rs:1730] | `protocol.rs:1730` |
| 34 | `RealtimeConversationListVoicesResponse` | `RealtimeConversationListVoicesResponseEvent` | realtime conversation voices list response。[E: codex-rs/protocol/src/protocol.rs:1733] | `protocol.rs:1733` |
| 35 | `PlanUpdate` | `UpdatePlanArgs` | update_plan tool/checklist 状态事件。[E: codex-rs/protocol/src/protocol.rs:1735] | `protocol.rs:1735` |
| 36 | `TurnAborted` | `TurnAbortedEvent` | turn aborted notification。[E: codex-rs/protocol/src/protocol.rs:1737] | `protocol.rs:1737` |
| 37 | `ShutdownComplete` | unit | agent shutdown complete notification。[E: codex-rs/protocol/src/protocol.rs:1740] | `protocol.rs:1740` |
| 38 | `EnteredReviewMode` | `EnteredReviewModeEvent` | legacy entered-review notification。[E: codex-rs/protocol/src/protocol.rs:1743] | `protocol.rs:1743` |
| 39 | `ExitedReviewMode` | `ExitedReviewModeEvent` | exited review mode,可带 optional final review output。[E: codex-rs/protocol/src/protocol.rs:1746] | `protocol.rs:1746` |
| 40 | `HookStarted` | `HookStartedEvent` | hook run started。[E: codex-rs/protocol/src/protocol.rs:1759] | `protocol.rs:1759` |
| 41 | `HookCompleted` | `HookCompletedEvent` | hook run completed。[E: codex-rs/protocol/src/protocol.rs:1760] | `protocol.rs:1760` |
| 42 | `CollabAgentSpawnBegin` | `CollabAgentSpawnBeginEvent` | collab agent spawn begin。[E: codex-rs/protocol/src/protocol.rs:1768] | `protocol.rs:1768` |
| 43 | `CollabAgentSpawnEnd` | `CollabAgentSpawnEndEvent` | collab agent spawn end。[E: codex-rs/protocol/src/protocol.rs:1770] | `protocol.rs:1770` |
| 44 | `CollabAgentInteractionBegin` | `CollabAgentInteractionBeginEvent` | collab agent interaction begin。[E: codex-rs/protocol/src/protocol.rs:1772] | `protocol.rs:1772` |
| 45 | `CollabAgentInteractionEnd` | `CollabAgentInteractionEndEvent` | collab agent interaction end。[E: codex-rs/protocol/src/protocol.rs:1774] | `protocol.rs:1774` |
| 46 | `CollabWaitingBegin` | `CollabWaitingBeginEvent` | collab waiting begin。[E: codex-rs/protocol/src/protocol.rs:1776] | `protocol.rs:1776` |
| 47 | `CollabWaitingEnd` | `CollabWaitingEndEvent` | collab waiting end。[E: codex-rs/protocol/src/protocol.rs:1778] | `protocol.rs:1778` |
| 48 | `CollabCloseBegin` | `CollabCloseBeginEvent` | collab close begin。[E: codex-rs/protocol/src/protocol.rs:1780] | `protocol.rs:1780` |
| 49 | `CollabCloseEnd` | `CollabCloseEndEvent` | collab close end。[E: codex-rs/protocol/src/protocol.rs:1782] | `protocol.rs:1782` |
| 50 | `CollabResumeBegin` | `CollabResumeBeginEvent` | collab resume begin。[E: codex-rs/protocol/src/protocol.rs:1784] | `protocol.rs:1784` |
| 51 | `CollabResumeEnd` | `CollabResumeEndEvent` | collab resume end。[E: codex-rs/protocol/src/protocol.rs:1786] | `protocol.rs:1786` |
| 52 | `SubAgentActivity` | `SubAgentActivityEvent` | path-based v2 sub-agent activity。[E: codex-rs/protocol/src/protocol.rs:1789] | `protocol.rs:1789` |
| 53 | `NetworkApprovalResolved` | inline struct `{ approval_id }` | 进程内 network prompt 结束（含 proxy request 被丢弃）；`serde(skip)`，不上 wire。[E: codex-rs/protocol/src/protocol.rs:1682] | `protocol.rs:1682` |
| 54 | `PermissionReplyError` | inline struct `{ message }` | 发给客户端的 live 诊断，属于发起请求的 turn 但不让它失败；`serde(skip)`。[E: codex-rs/protocol/src/protocol.rs:1690] | `protocol.rs:1690` |
| 55 | `ElicitationAbandoned` | `ElicitationAbandonedEvent` | 未应答的 MCP elicitation responder 在其无界来源处被放弃。[E: codex-rs/protocol/src/protocol.rs:1705] | `protocol.rs:1705` |
| 56 | `PrivateSessionEvent` | `PrivateSessionEvent` | private reviewer 经 parent subscription 做的进程内投递；`serde(skip)`。[E: codex-rs/protocol/src/protocol.rs:1755] | `protocol.rs:1755` |

## 设计动机速记

- `Event` 的 submission correlation `id` 与 `EventMsg` payload 分离,让同一种 payload 可以在不同 submission 上复用。[E: codex-rs/protocol/src/protocol.rs:1527][E: codex-rs/protocol/src/protocol.rs:1529][E: codex-rs/protocol/src/protocol.rs:1531]
- lifecycle/control 与 streaming 是文档分区；Rust 源码里它们都是同一个 `EventMsg` enum 的 sibling variants。[E: codex-rs/protocol/src/protocol.rs:1545]
- v1 wire names `task_started` / `task_complete` 仍是 serialized names,`turn_started` / `turn_complete` 只是 accepted aliases。[E: codex-rs/protocol/src/protocol.rs:1595][E: codex-rs/protocol/src/protocol.rs:1604]
- `AuthRecoveryStarted` / `AuthRecoveryCompleted` 复用同一个 `AuthRecoveryEvent`，只区分 recovery 阶段。[E: codex-rs/protocol/src/protocol.rs:1554][E: codex-rs/protocol/src/protocol.rs:1557][E: codex-rs/protocol/src/protocol.rs:2437]

## Sources

- `codex-rs/protocol/src/protocol.rs`

## 相关

- [spine.turn-end-to-end](../spine/turn-end-to-end.md)
- [subsys.core.turn-engine](../subsystems/core/turn-engine.md)
- [ref.protocol-event-streaming](protocol-event-streaming.md)
- [ref.protocol-op](protocol-op.md)
