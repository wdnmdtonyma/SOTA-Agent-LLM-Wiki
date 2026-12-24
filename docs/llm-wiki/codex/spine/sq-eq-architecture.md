---
id: spine.sq-eq-architecture
title: SQ/EQ 双队列架构
kind: flow
tier: T0
source: [codex-rs/protocol/src/protocol.rs, codex-rs/core/src/session/submission.rs, codex-rs/core/src/codex_thread.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/turn_input.rs]
symbols: [Session::spawn_internal]
related: [spine.overview, spine.turn-end-to-end, subsys.core.session-lifecycle, ref.protocol-op, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: c38deaad74
---

> Codex 的 SQ/EQ 是 thread 的双向消息骨架：core `Submission { id, op: SubmissionOp, turn_extension_init, trace, parent_turn_id, root_turn_id, residency_guard, message_delivery }` 进入 submission channel，`Event { id, msg }` 从 event channel 回到 client。`parent_turn_id` 只表达 Core 内直接发起该 submission 的父 turn，`root_turn_id` 表达因果根 turn，二者都不取代 W3C trace。[E: codex-rs/core/src/session/submission.rs:71][E: codex-rs/core/src/session/submission.rs:73][E: codex-rs/core/src/session/submission.rs:78][E: codex-rs/core/src/session/submission.rs:79][E: codex-rs/protocol/src/protocol.rs:1527]

## 能回答的问题

- Submission Queue 与 Event Queue 分别承载什么 Rust 类型？
- `CodexThread`、`SessionIo`、`Session` 在双队列中各自负责什么？
- `Submission.id`、W3C trace、`parent_turn_id`、`root_turn_id`、`Event.id` 的边界在哪里？
- 当前 regular turn 入口为什么是 core 内部的 `SubmissionOp::TurnInput`，而不是 protocol `Op`？
- `ThreadSettings` / `TurnSettings` / `SuspendTurnAndShutdown` / `ApproveGuardianDeniedAction` / `InterruptIfNoPendingInput` 如何与 EQ 事件对应？`Op::ThreadRollback` 是否还在 SQ 上？

```mermaid
sequenceDiagram
    participant Client
    participant Thread as CodexThread
    participant IO as SessionIo
    participant SQ as tx_sub/rx_sub
    participant Loop as submission_loop
    participant Session
    participant EQ as tx_event/rx_event
    Client->>Thread: start_or_steer_turn / submit(Op)
    Thread->>IO: submit_turn_input / submit
    IO->>SQ: Submission { id, op: SubmissionOp, trace, parent_turn_id, root_turn_id }
    SQ->>Loop: rx_sub.recv()
    Loop->>Session: dispatch op
    Session->>EQ: Event { id: turn sub_id, msg }
    EQ-->>IO: next_event()
    IO-->>Thread: Event
```

## 端到端步骤

1. Protocol 层把 `Op` 与 `W3cTraceContext` 定义在 `protocol.rs`；core 把 SQ entry 定义为 `Submission`。其 `op` 不是裸 `Op`，而是 core 私有的 `SubmissionOp`：`Protocol(Box<Op>)`、`TurnInput { request, mode, reply }`、`Answer`、`StopWorker`、`AttachEnvironment` 五类；其余字段为 correlation id、settings 附带的 extension init、W3C trace carrier、直接父 turn id、因果根 turn id、V2 residency guard 与 `message_delivery`。[E: codex-rs/protocol/src/protocol.rs:180][E: codex-rs/core/src/session/submission.rs:15][E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/core/src/session/submission.rs:71][E: codex-rs/core/src/session/submission.rs:73][E: codex-rs/core/src/session/submission.rs:75][E: codex-rs/core/src/session/submission.rs:77][E: codex-rs/core/src/session/submission.rs:78][E: codex-rs/core/src/session/submission.rs:79][E: codex-rs/core/src/session/submission.rs:81][E: codex-rs/core/src/session/submission.rs:83]
2. protocol `Op` 当前有 **34** 个变体，从 `Interrupt` 到 `RunUserShellCommand`，没有 `ThreadRollback`、`TurnInput`、`UserInputAnswer` 或 `RequestPermissionsResponse`。`InterruptAgent` 按子 agent 的 sampling boundary 中断；`InterruptIfNoPendingInput { turn_id, reply }` 仅在该 turn 无 queued input 时中断，并在 cancellation 完成前经 oneshot ack。[E: codex-rs/protocol/src/protocol.rs:703][E: codex-rs/protocol/src/protocol.rs:709][E: codex-rs/protocol/src/protocol.rs:715][E: codex-rs/protocol/src/protocol.rs:925] regular turn 的 submission payload 是 `SubmissionOp::TurnInput`，请求里的附件在提交方 host 解析完之后才过队列。[E: codex-rs/core/src/session/submission.rs:15][E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/core/src/session/submission.rs:21] 独立 mutation 还有 `Op::RecoverTurn`、`Op::ThreadSettings`、`Op::TurnSettings`、`Op::SuspendTurnAndShutdown`、`Op::ApproveGuardianDeniedAction`，`Op::InterAgentCommunication` 也走同一条 submission loop。[E: codex-rs/protocol/src/protocol.rs:775][E: codex-rs/protocol/src/protocol.rs:792][E: codex-rs/protocol/src/protocol.rs:810][E: codex-rs/protocol/src/protocol.rs:783][E: codex-rs/protocol/src/protocol.rs:914][E: codex-rs/protocol/src/protocol.rs:819]
3. Protocol 层把 EQ entry 定义为 `Event { id, msg }`，`EventMsg` 是 tagged enum（**88** 个变体），本轮新增 `McpToolCallProgress`、`NetworkApprovalResolved`、`PermissionReplyError`、`ElicitationAbandoned`、`PrivateSessionEvent`。[E: codex-rs/protocol/src/protocol.rs:1527][E: codex-rs/protocol/src/protocol.rs:1545][E: codex-rs/protocol/src/protocol.rs:1650][E: codex-rs/protocol/src/protocol.rs:1682][E: codex-rs/protocol/src/protocol.rs:1690][E: codex-rs/protocol/src/protocol.rs:1705][E: codex-rs/protocol/src/protocol.rs:1755] 另有 `ThreadRolledBack`、`ThreadSettingsApplied`、`ThreadQueueChanged`；`ThreadRolledBack` 用来 replay 已持久化的 legacy marker，不对应任何 SQ `Op`。[E: codex-rs/protocol/src/protocol.rs:1591][E: codex-rs/protocol/src/protocol.rs:1600][E: codex-rs/protocol/src/protocol.rs:1639]
4. `CodexThread` 是 public bidirectional conduit，内部组合 `Arc<Session>` 和 `SessionIo`。公开 turn API 是 `start_or_steer_turn` / `start_turn_if_idle` / `steer_turn`。[E: codex-rs/core/src/codex_thread.rs:274][E: codex-rs/core/src/codex_thread.rs:275][E: codex-rs/core/src/codex_thread.rs:276][E: codex-rs/core/src/codex_thread.rs:732][E: codex-rs/core/src/codex_thread.rs:744][E: codex-rs/core/src/codex_thread.rs:909]
5. `Session::spawn_internal` 创建 bounded submission channel 和 unbounded event channel；capacity 是 512。[E: codex-rs/core/src/session/mod.rs:731][E: codex-rs/core/src/session/mod.rs:938][E: codex-rs/core/src/session/mod.rs:939]
6. `spawn_internal` 初始化 `Session`，启动 `submission_loop`，返回 `(session, SessionIo)`；io 只持 tx/rx/status/termination endpoints。[E: codex-rs/core/src/session/mod.rs:1388][E: codex-rs/core/src/session/mod.rs:1395][E: codex-rs/core/src/session/mod.rs:1410]
7. `SessionIo::submit_with_trace` 生成 UUID v7 submission id，并接受 trace、`parent_turn_id`、`root_turn_id`、residency guard 与 message delivery；`submit_with_id` 在 trace 为空时补当前 span W3C trace，再发送到 `tx_sub`。普通 `SessionIo::submit` 把这些全部置空。`submit_turn_input` 另外走 oneshot reply，parent/root 置空，turn provenance 放在 `TurnStartOptions` 里。[E: codex-rs/core/src/session/mod.rs:1560][E: codex-rs/core/src/session/mod.rs:1427][E: codex-rs/core/src/session/mod.rs:1456][E: codex-rs/core/src/session/mod.rs:1416][E: codex-rs/core/src/session/mod.rs:1471]
8. `submission_loop` 在 `tokio::select!` 中取下一个 `Submission`（同一 loop 还监听 shutdown、model catalog、pending work、turn admission 和 mailbox 更新），建 dispatch span 后分派：`SubmissionOp::TurnInput` 调 `turn_input::admit` 并回写 reply；`Answer` / `AttachEnvironment` / `StopWorker` 就地处理；`Protocol(op)` 再按 `Op` 匹配。`Op::InterruptIfNoPendingInput` 调 `interrupt_turn_if_no_pending_input`；`Op::ThreadSettings` 走 `thread_settings::update`；`Op::TurnSettings` 走 `sess.apply_turn_settings`；`Op::SuspendTurnAndShutdown` 成功挂起后退出 loop；`Op::ApproveGuardianDeniedAction` 批准被拒动作；未知 op 落入 `_ => false`。[E: codex-rs/core/src/session/handlers.rs:713][E: codex-rs/core/src/session/handlers.rs:774][E: codex-rs/core/src/session/handlers.rs:827][E: codex-rs/core/src/session/handlers.rs:831][E: codex-rs/core/src/session/handlers.rs:841][E: codex-rs/core/src/session/handlers.rs:861][E: codex-rs/core/src/session/handlers.rs:872][E: codex-rs/core/src/session/handlers.rs:992][E: codex-rs/core/src/session/handlers.rs:1048][E: codex-rs/core/src/session/handlers.rs:970][E: codex-rs/core/src/session/handlers.rs:1133][E: codex-rs/core/src/session/handlers.rs:1137]
9. `Session::send_event` 用 `turn_context.sub_id` 构造 `Event.id`，持久化后 deliver 到 `tx_event`；`McpToolCallProgress` 是例外的瞬时事件，不写 history，积压超限时直接丢弃。`SessionIo::next_event` 从 `rx_event.recv()` 读取。[E: codex-rs/core/src/session/mod.rs:3046][E: codex-rs/core/src/session/mod.rs:3047][E: codex-rs/core/src/session/mod.rs:3048][E: codex-rs/core/src/session/mod.rs:3108][E: codex-rs/core/src/session/mod.rs:3505][E: codex-rs/core/src/session/mod.rs:1540]

## 关键决策点

- SQ bounded、EQ unbounded 是源码事实：入口 submissions 受 `SUBMISSION_CHANNEL_CAPACITY` 限制，事件出口不复用该容量常量。[E: codex-rs/core/src/session/mod.rs:731][E: codex-rs/core/src/session/mod.rs:938][E: codex-rs/core/src/session/mod.rs:939]
- `Submission.id` 是进入 SQ 的请求相关 id；regular turn 的 `Event.id` 在 `send_event` 路径上来自 `TurnContext.sub_id`。`PreparedTurnInputSettings::apply_started` 用 submission id 创建 turn context，因此普通用户 turn 下二者对齐。[E: codex-rs/core/src/session/turn_input.rs:153][E: codex-rs/core/src/session/turn_input.rs:203][E: codex-rs/core/src/session/mod.rs:3108]
- W3C trace 是 submission handoff 的 carrier，不是模型请求体字段；dispatch span 会尝试从 `Submission.trace` 设置 parent trace。[E: codex-rs/protocol/src/protocol.rs:180][E: codex-rs/core/src/session/handlers.rs:827][E: codex-rs/core/src/session/handlers.rs:1219][E: codex-rs/core/src/session/handlers.rs:1220]
- `parent_turn_id` / `root_turn_id` 是 turn provenance，不是 observability trace。start 路径把 `TurnStartOptions` 里的值写入 turn metadata。[E: codex-rs/core/src/session/turn_input.rs:259][E: codex-rs/core/src/session/turn_input.rs:264]
- public `CodexThread` API 与内部 provenance 隔离：`submit` 委托给 `submit_with_trace`，后者还会对 `Op::InterAgentCommunication` 做 V2 residency pin，并按 session policy 拒绝部分 `Op::Review`。[E: codex-rs/core/src/codex_thread.rs:377][E: codex-rs/core/src/codex_thread.rs:378][E: codex-rs/core/src/codex_thread.rs:671][E: codex-rs/core/src/codex_thread.rs:680][E: codex-rs/core/src/codex_thread.rs:686]
- `ThreadSettingsApplied` 由 SQ 上的 `Op::ThreadSettings` / turn-start settings 触发；`ThreadQueueChanged` 来自 `ext/queue` 的 durable per-thread 队列，不是 submission payload 本身。[E: codex-rs/protocol/src/protocol.rs:1600][E: codex-rs/protocol/src/protocol.rs:1639][I] `ThreadRolledBack` 仍在 EQ enum 里，供 replay 已写入 rollout 的 marker。[E: codex-rs/protocol/src/protocol.rs:1591]
- 相对上一轮 wiki 的 29 个 `Op` 变体，`TurnInput` 移出 protocol 进入 core `SubmissionOp`，`UserInputAnswer` 与 `RequestPermissionsResponse` 被移除，新增 realtime attach/detach/end、`InterruptAgent`、`ReplaceDynamicTools`、`CancelPatchApproval`、`DynamicToolResult`，现为 **34**；`EventMsg` 从 83 增到 **88**。[E: codex-rs/protocol/src/protocol.rs:703][E: codex-rs/protocol/src/protocol.rs:709][E: codex-rs/protocol/src/protocol.rs:802][E: codex-rs/protocol/src/protocol.rs:846][E: codex-rs/protocol/src/protocol.rs:873][E: codex-rs/protocol/src/protocol.rs:1545]

## 深挖入口

- `spine.turn-end-to-end` 展开 `SubmissionOp::TurnInput` 如何变成 regular turn（`tasks/regular.rs`）和 model streaming。
- `spine.tool-call-anatomy` 展开 model output item 如何变成 tool future。
- `ref.protocol-op` 和 `ref.protocol-event-lifecycle` 全量列出 Op/EventMsg 变体。

## Sources

- codex-rs/protocol/src/protocol.rs
- codex-rs/core/src/session/submission.rs
- codex-rs/core/src/codex_thread.rs
- codex-rs/core/src/session/mod.rs
- codex-rs/core/src/session/handlers.rs
- codex-rs/core/src/session/turn_input.rs

## 相关

- [Codex 源码总览](overview.md)
- [一次 turn 端到端](turn-end-to-end.md)
- [core session lifecycle](../subsystems/core/session-lifecycle.md)
- 索引 id：`ref.protocol-op`
- 索引 id：`ref.protocol-event-lifecycle`
