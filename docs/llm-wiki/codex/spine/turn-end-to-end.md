---
id: spine.turn-end-to-end
title: 一次 turn 端到端
kind: flow
tier: T0
source: [codex-rs/protocol/src/protocol.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/turn_input.rs, codex-rs/core/src/session/input_queue.rs, codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/tasks/regular.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/stream_events_utils.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/context_manager/history.rs, codex-rs/config/src/config_toml.rs, codex-rs/protocol/src/turn_input.rs, codex-rs/core/src/session/submission.rs, codex-rs/core/src/tasks/worker.rs]
symbols: [turn_input::admit, TurnInput, handle_output_item_done]
related: [spine.overview, spine.sq-eq-architecture, spine.tool-call-anatomy, spine.context-and-compaction, ref.protocol-op, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 一次 regular turn 从 core 内部的 `SubmissionOp::TurnInput` 进入 `submission_loop` 开始，经 `turn_input::admit` 决定 start/steer/reject 并创建 `TurnContext` 和 regular task，再由 `run_turn` 构造 prompt、stream 模型、调度工具 future；turn 结束后可按 `model_post_turn_compact_threshold_percent` 做 post-turn compact。[E: codex-rs/core/src/session/handlers.rs:831][E: codex-rs/core/src/session/handlers.rs:841][E: codex-rs/core/src/session/turn_input.rs:311][E: codex-rs/core/src/session/turn_input.rs:662][E: codex-rs/core/src/session/turn.rs:297][E: codex-rs/core/src/session/turn.rs:1118]

## 能回答的问题

- `SubmissionOp::TurnInput` 如何变成 turn-scoped settings 和 session `TurnInput`？
- `TurnStarted`、context update、prompt build、model stream、tool futures 的顺序是什么？
- tool call 为什么会导致 follow-up sampling？
- pending input 和 auto compact 如何影响 turn loop？

```mermaid
sequenceDiagram
    participant SQ as Submission Queue
    participant Handler as turn_input::admit
    participant Task as regular::run
    participant Turn as run_turn
    participant Model as ModelClientSession
    participant Tool as ToolCallRuntime
    participant EQ as Event Queue
    SQ->>Handler: SubmissionOp::TurnInput
    Handler->>Handler: apply_started / steer
    Handler->>Task: spawn_agent_turn (TurnKind::Regular)
    Task->>EQ: TurnStarted
    Task->>Turn: run_turn(input)
    Turn->>Turn: compact/context/hooks/skills
    Turn->>Model: stream(prompt)
    Model-->>Turn: ResponseEvent
    Turn->>Tool: tool futures
    Tool-->>Turn: ResponseInputItem
    Turn->>Turn: follow-up loop if needed
```

## 端到端步骤

1. `submission_loop` 在 `SubmissionOp::TurnInput` 分支调用 `turn_input::admit`，传入 `TurnInputRequest`、`TurnInputMode` 和 submission id，再把路由结果写入 oneshot reply。`TurnInput` 不再是 protocol `Op` 变体。[E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/core/src/session/submission.rs:23][E: codex-rs/core/src/session/handlers.rs:831][E: codex-rs/core/src/session/handlers.rs:841][E: codex-rs/core/src/session/handlers.rs:851]
2. `admit` 按 mode 分流：`StartOrSteer` 与 `Steer { expected_turn_id }` 走 `start_or_steer`，`StartIfIdle` / `ContinueIfIdle` 走 `start_if_idle`。`Op::RecoverTurn` 走独立 `handle_recovery`。[E: codex-rs/protocol/src/turn_input.rs:261][E: codex-rs/core/src/session/turn_input.rs:346][E: codex-rs/core/src/session/turn_input.rs:347][E: codex-rs/core/src/session/turn_input.rs:358][E: codex-rs/core/src/session/turn_input.rs:378][E: codex-rs/core/src/session/turn_input.rs:400][E: codex-rs/core/src/session/handlers.rs:952][E: codex-rs/core/src/session/turn_input.rs:436]
3. `start_or_steer` 只有用户输入可以带 `expected_turn_id`；agent message 走原生 mailbox 投递（`agent::submit`），standalone function-call output 与用户输入组装成 `TurnOffer` 进入 `admit_offer`。`PreparedTurnInputSettings::prepare` 只在 thread settings 非默认时 `preview_settings`，不立即应用。[E: codex-rs/core/src/session/turn_input.rs:669][E: codex-rs/core/src/session/turn_input.rs:674][E: codex-rs/core/src/session/turn_input.rs:682][E: codex-rs/core/src/session/turn_input.rs:694][E: codex-rs/core/src/session/turn_input.rs:701][E: codex-rs/core/src/session/turn_input.rs:121]
4. `admit_offer` 在 active turn 上先检查能否 steer，提交后 `apply_steered` 并返回 `TurnInputSubmission::Steered`；否则 `TurnOffer::start` 调 `apply_started`（内部 `new_turn_with_sub_id` 创建 turn context 并写入 parent/root provenance），再 `spawn_agent_turn`。server 正在 drain 时返回 `NotSubmitted`。[E: codex-rs/core/src/session/turn_input.rs:1106][E: codex-rs/core/src/session/turn_input.rs:1181][E: codex-rs/core/src/session/turn_input.rs:1210][E: codex-rs/core/src/session/turn_input.rs:598][E: codex-rs/core/src/session/turn_input.rs:627][E: codex-rs/core/src/session/turn_input.rs:203][E: codex-rs/core/src/session/turn_input.rs:259][E: codex-rs/core/src/session/turn_input.rs:662][E: codex-rs/core/src/tasks/mod.rs:224][E: codex-rs/core/src/tasks/mod.rs:234]
5. 提交侧 `TurnInput` enum 有用户输入、`ResponseItem`、带注解的 `AnnotatedResponseItem` 和 `InterAgentCommunication` 四类。[E: codex-rs/protocol/src/turn_input.rs:34][E: codex-rs/protocol/src/turn_input.rs:35][E: codex-rs/protocol/src/turn_input.rs:39][E: codex-rs/protocol/src/turn_input.rs:40][E: codex-rs/protocol/src/turn_input.rs:41]
6. task 注册后由 worker 发 `EventMsg::TurnStarted`（review 除外），随后 regular task 运行 turn-start lifecycle contributors、取 startup prewarm session 并调用 `run_turn`；`finish_attempt` 发现仍有待 sampling 的 input 时以空 input 继续。[E: codex-rs/core/src/tasks/worker.rs:57][E: codex-rs/core/src/tasks/worker.rs:105][E: codex-rs/core/src/tasks/worker.rs:109][E: codex-rs/core/src/session/mod.rs:3050][E: codex-rs/core/src/tasks/regular.rs:57][E: codex-rs/core/src/tasks/regular.rs:67][E: codex-rs/core/src/tasks/regular.rs:116][E: codex-rs/core/src/tasks/regular.rs:117][E: codex-rs/core/src/tasks/regular.rs:146]
7. `run_turn` 先建立或复用 turn-scoped `ModelClientSession`，再执行 pre-sampling compact、记录 world state / context、session-start hooks、input recording 和 skills/plugins build。[E: codex-rs/core/src/session/turn.rs:297][E: codex-rs/core/src/session/turn.rs:332][E: codex-rs/core/src/session/turn.rs:354][E: codex-rs/core/src/session/turn.rs:474][E: codex-rs/core/src/session/turn.rs:482][E: codex-rs/core/src/session/turn.rs:503][E: codex-rs/core/src/session/turn.rs:528]
8. 每次 sampling 前，`run_sampling_request` 从 cloned history 调 `for_prompt_annotated` 构造模型输入；`ContextManager` 的 prompt 投影按模型 input modalities 处理不适配 items。[E: codex-rs/core/src/session/turn.rs:2249][E: codex-rs/core/src/context_manager/history.rs:957][E: codex-rs/core/src/context_manager/history.rs:970]
9. `run_sampling_request` 复用 `StepContext.tool_router`，创建 `ToolCallRuntime`，再用 `build_prompt` 构造 `Prompt`（Guardian 另走 `prepare_guardian_prompt`）。[E: codex-rs/core/src/session/turn.rs:2197][E: codex-rs/core/src/session/turn.rs:2209][E: codex-rs/core/src/session/turn.rs:2323][E: codex-rs/core/src/session/turn.rs:2329]
10. `try_run_sampling_request` 调 `client_session.open_model_response(...)` 发起 provider stream，并用 `FuturesOrdered` 保存 in-flight tool futures。[E: codex-rs/core/src/session/turn.rs:3305][E: codex-rs/core/src/session/turn.rs:3383][E: codex-rs/core/src/session/turn.rs:3439]
11. stream 收到 `ResponseEvent::OutputItemDone(item)` 时调用 `handle_output_item_done`；产生 tool future 时推入 `in_flight`。[E: codex-rs/core/src/session/turn.rs:3656][E: codex-rs/core/src/session/turn.rs:3777][E: codex-rs/core/src/session/turn.rs:3790]
12. `handle_output_item_done` 调 `ToolRouter::build_tool_call`；识别到工具调用后先记录 model-emitted item，再创建 `runtime.handle_tool_call(...)` future，并把 `needs_follow_up` 设为 true。[E: codex-rs/core/src/stream_events_utils.rs:361][E: codex-rs/core/src/stream_events_utils.rs:380][E: codex-rs/core/src/stream_events_utils.rs:387][E: codex-rs/core/src/stream_events_utils.rs:414]
13. provider `ResponseEvent::Completed` 先经 `record_observed_response_completed` 发出含 response id 与 usage 的 `RawResponseCompleted` event，再返回 `SamplingRequestResult { needs_follow_up, last_agent_message, .. }`。它只结束一次 sampling request。[E: codex-rs/core/src/session/turn.rs:3987][E: codex-rs/core/src/session/turn.rs:4036][E: codex-rs/core/src/session/turn.rs:4069][E: codex-rs/core/src/session/mod.rs:6670]
14. sampling 后，`run_turn` 合并 model follow-up、pending input 与 resume prompt；需要 rollover 时执行 mid-turn auto compact 后继续 loop。[E: codex-rs/core/src/session/turn.rs:927][E: codex-rs/core/src/session/turn.rs:986][E: codex-rs/core/src/session/turn.rs:1002][E: codex-rs/core/src/session/turn.rs:1003][E: codex-rs/core/src/session/turn.rs:1009]
15. 当 turn 不再 follow-up 时，若自动摘要启用、`model_post_turn_compact_threshold_percent > 0` 且没有待 sampling 的 input，达到 turn-end 阈值或已有 async compaction 候选时跑 `CompactionPhase::PostTurn` compact。[E: codex-rs/core/src/session/turn.rs:325][E: codex-rs/core/src/session/turn.rs:1117][E: codex-rs/core/src/session/turn.rs:1118][E: codex-rs/core/src/session/turn.rs:1119][E: codex-rs/core/src/session/turn.rs:1129][E: codex-rs/core/src/session/turn.rs:1130][E: codex-rs/core/src/session/turn.rs:1137][E: codex-rs/config/src/config_toml.rs:202]

## 关键决策点

- regular turn 的公开入口是 `CodexThread` 的 turn API，队列 payload 是 `SubmissionOp::TurnInput`；旧 `Op::UserInput` 与 `Op::TurnInput` 都不在 protocol `Op` 中。turn settings 通过 `ThreadSettingsOverrides` 嵌在 request 内，也可单独走 `Op::ThreadSettings`；单 turn 的运行中覆盖走 `Op::TurnSettings`。`Op` 共 **34** 个变体。[E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/protocol/src/protocol.rs:792][E: codex-rs/protocol/src/protocol.rs:810][E: codex-rs/protocol/src/protocol.rs:703]
- `RawResponseCompleted` 是 provider response boundary，`TurnComplete` 才是 task lifecycle boundary；一次 turn 可能包含多次 sampling response。[E: codex-rs/core/src/session/mod.rs:6670][E: codex-rs/core/src/tasks/mod.rs:960]
- 工具调用的 follow-up 是 runtime 需要把工具输出写回 history 后再让模型继续推理的结果；该判断落在 `handle_output_item_done` 的 `needs_follow_up` 字段上。[E: codex-rs/core/src/stream_events_utils.rs:414][I]

## 深挖入口

- `spine.tool-call-anatomy` 展开 tool router、registry、parallel runtime。
- `spine.context-and-compaction` 展开 history normalization、context diff、auto compact。
- `ref.protocol-event-lifecycle` 解释 turn events 与 streaming events。

## Sources

- codex-rs/protocol/src/protocol.rs
- codex-rs/core/src/session/handlers.rs
- codex-rs/core/src/session/turn_input.rs
- codex-rs/core/src/session/input_queue.rs
- codex-rs/core/src/tasks/mod.rs
- codex-rs/core/src/tasks/regular.rs
- codex-rs/core/src/session/turn.rs
- codex-rs/core/src/stream_events_utils.rs
- codex-rs/core/src/session/mod.rs
- codex-rs/core/src/context_manager/history.rs
- codex-rs/config/src/config_toml.rs
- codex-rs/protocol/src/turn_input.rs
- codex-rs/core/src/session/submission.rs
- codex-rs/core/src/tasks/worker.rs

## 相关

- [Codex 源码总览](overview.md)
- [SQ/EQ 双队列架构](sq-eq-architecture.md)
- [工具调用解剖](tool-call-anatomy.md)
- [Context 与 compaction](context-and-compaction.md)
- 索引 id：`ref.protocol-op`
- 索引 id：`ref.protocol-event-lifecycle`
