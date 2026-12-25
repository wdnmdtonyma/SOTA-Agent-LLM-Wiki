---
id: subsys.core.session-lifecycle
title: Session 生命周期
kind: subsystem
tier: T2
source: [codex-rs/core/src/session/mod.rs, codex-rs/core/src/session/session.rs, codex-rs/core/src/session/startup.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/turn_input.rs, codex-rs/core/src/session/thread_settings.rs, codex-rs/core/src/session/extension_interruption.rs, codex-rs/core/src/elicitation.rs, codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/tasks/worker.rs, codex-rs/core/src/state/active_turn.rs, codex-rs/core/src/session/submission.rs, codex-rs/core/src/codex_thread.rs, codex-rs/core/src/tasks/regular.rs, codex-rs/core/src/tasks/compact.rs, codex-rs/core/src/tasks/review.rs, codex-rs/core/src/state/session.rs, codex-rs/core/src/state/turn.rs, codex-rs/core/src/state/service.rs, codex-rs/core/src/session/review.rs, codex-rs/protocol/src/turn_input.rs, codex-rs/core/src/thread_manager.rs, codex-rs/protocol/src/protocol.rs]
symbols: [Session, SessionIo, SessionSpawnArgs, SessionConfiguration, SessionState, ActiveTurn, TurnState, SubmissionOp, TurnInputMode, ElicitationService, ElicitationRegistration, submission_loop, Session::spawn, Session::start_command, Session::run_installed_turn, Session::finish_attempt, Session::interrupt_turn_if_no_pending_input, CodexThread, ThreadManager, Op::InterruptIfNoPendingInput]
related: [spine.sq-eq-architecture, spine.turn-end-to-end, subsys.core.turn-engine, subsys.core.compaction, subsys.core.unified-exec, subsys.core.thread-queue]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Session lifecycle is the core SQ/EQ control plane: runtime state lives on `Session`，`SessionIo` 持 submission sender、event receiver、agent-status receiver 与 loop-termination future；`Session::spawn` 包一层 `thread_spawn` span 后进 `spawn_internal`，后台跑 `submission_loop`。protocol `Op` 现为 **34** 个变体。`SessionTask` trait 与 `RegularTask`/`CompactTask`/`ReviewTask` 类型已移除：每个 turn 由 `TurnKind`（`Regular`/`Review`/`Compact`）加一个可选 command future 表达；`Op::TurnInput` 与 user shell 的启动路径归入本页“控制流”与“Turn 类型”。[E: codex-rs/core/src/session/mod.rs:512][E: codex-rs/core/src/session/mod.rs:832][E: codex-rs/core/src/session/mod.rs:848][E: codex-rs/core/src/session/mod.rs:1407][E: codex-rs/protocol/src/protocol.rs:703][E: codex-rs/core/src/state/active_turn.rs:216][E: codex-rs/core/src/state/active_turn.rs:217][E: codex-rs/core/src/state/active_turn.rs:218][E: codex-rs/core/src/state/active_turn.rs:219][E: codex-rs/core/src/tasks/mod.rs:201]

## 能回答的问题

- `Session::spawn` 如何建立 session、`SessionIo` queue endpoints 和后台 loop？
- `Session`、`SessionState`、`ActiveTurn`、`TurnState` 分别保存哪些生命周期状态？
- turn input 如何变成 active turn，又何时只是 steer 当前 turn？
- `Op::InterruptIfNoPendingInput` 与 `Op::Interrupt` 有何差别？
- `Op::ThreadSettings` / `Op::TurnSettings` / `Op::SuspendTurnAndShutdown` 如何进入 submission loop？
- reserved thread ID 何时覆盖自动生成的 id？
- regular/review/compact turn 共享哪些启动与收尾路径？
- shutdown 会清理哪些 session-scoped runtime？

## 职责边界

`Session` 是状态和服务容器，`SessionIo` 是 queue/lifecycle endpoints；public `CodexThread` 组合二者成为 bidirectional conduit。[E: codex-rs/core/src/session/mod.rs:512][E: codex-rs/core/src/session/session.rs:80][E: codex-rs/core/src/codex_thread.rs:274][E: codex-rs/core/src/codex_thread.rs:275][E: codex-rs/core/src/codex_thread.rs:276]

内部提交类型是 `SubmissionOp`：除了包装 protocol `Op`，还承载 `TurnInput`（带 reply oneshot）、`AttachEnvironment`、`Answer` 与 `StopWorker`。因此 turn input 不再是 `Op` 变体。[E: codex-rs/core/src/session/submission.rs:15][E: codex-rs/core/src/session/submission.rs:16][E: codex-rs/core/src/session/submission.rs:17][E: codex-rs/core/src/session/submission.rs:18][E: codex-rs/core/src/session/submission.rs:19][E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/core/src/session/handlers.rs:829][E: codex-rs/core/src/session/handlers.rs:831]

## 关键 crate/文件

- `codex-rs/core/src/session/mod.rs`: `SessionIo`、`SessionSpawnArgs`、`Session::spawn`、submit/event queue endpoints。[E: codex-rs/core/src/session/mod.rs:512][E: codex-rs/core/src/session/mod.rs:605][E: codex-rs/core/src/session/mod.rs:832][E: codex-rs/core/src/session/mod.rs:1436]
- `codex-rs/core/src/session/session.rs`: `Session` 和 `SessionConfiguration` fields。[E: codex-rs/core/src/session/session.rs:80][E: codex-rs/core/src/session/session.rs:142]
- `codex-rs/core/src/session/startup.rs`: `SessionStartup`、`StartupPersistence`、`begin_persistence`、`take_persistence` 与取消清理。[E: codex-rs/core/src/session/startup.rs:24][E: codex-rs/core/src/session/startup.rs:33][E: codex-rs/core/src/session/startup.rs:46][E: codex-rs/core/src/session/startup.rs:58][E: codex-rs/core/src/session/startup.rs:113][E: codex-rs/core/src/session/startup.rs:133]
- `codex-rs/core/src/session/handlers.rs`: `submission_loop` 与 per-op dispatch。[E: codex-rs/core/src/session/handlers.rs:713]
- `codex-rs/core/src/session/turn_input.rs`: turn input 的 start/steer/reject。[E: codex-rs/core/src/session/turn_input.rs:282][E: codex-rs/core/src/session/turn_input.rs:311]
- `codex-rs/core/src/session/thread_settings.rs`: standalone `Op::ThreadSettings`。[E: codex-rs/core/src/session/thread_settings.rs:164]
- `codex-rs/core/src/tasks/mod.rs` + `tasks/worker.rs`: turn 注册、执行与收尾。[E: codex-rs/core/src/tasks/mod.rs:201][E: codex-rs/core/src/tasks/mod.rs:280][E: codex-rs/core/src/tasks/mod.rs:666][E: codex-rs/core/src/tasks/worker.rs:33][E: codex-rs/core/src/tasks/worker.rs:86]
- `codex-rs/core/src/state/session.rs`、`state/active_turn.rs`、`state/turn.rs`: session state、active turn 相位与 turn-local waiters。[E: codex-rs/core/src/state/session.rs:75][E: codex-rs/core/src/state/active_turn.rs:23][E: codex-rs/core/src/state/active_turn.rs:227][E: codex-rs/core/src/state/turn.rs:26]

## 数据模型

`Session` 持有 `thread_id`、`tx_event`、`agent_status`、`SessionState` mutex、与 compaction 解耦的 `thread_settings_persistence` semaphore、`active_turn`、`input_queue`、`services` 和 `next_internal_sub_id`。[E: codex-rs/core/src/session/session.rs:81][E: codex-rs/core/src/session/session.rs:93][E: codex-rs/core/src/session/session.rs:97][E: codex-rs/core/src/session/session.rs:98][E: codex-rs/core/src/session/session.rs:103][E: codex-rs/core/src/session/session.rs:130][E: codex-rs/core/src/session/session.rs:132][E: codex-rs/core/src/session/session.rs:133][E: codex-rs/core/src/session/session.rs:138]

`SessionState` 保存 `session_configuration`、persisted dynamic tools、`history: ContextManager`、`history_reset` token、rate limit / token usage record、previous turn settings、`last_started_turn_id`、`turn_attribution`、auto-compact window、async compaction 状态等。[E: codex-rs/core/src/state/session.rs:76][E: codex-rs/core/src/state/session.rs:85][E: codex-rs/core/src/state/session.rs:92][E: codex-rs/core/src/state/session.rs:99][E: codex-rs/core/src/state/session.rs:100][E: codex-rs/core/src/state/session.rs:101][E: codex-rs/core/src/state/session.rs:106][E: codex-rs/core/src/state/session.rs:109][E: codex-rs/core/src/state/session.rs:111][E: codex-rs/core/src/state/session.rs:115][E: codex-rs/core/src/state/session.rs:117]

`ActiveTurn` 是一个相位机：`Preparing`（仅有 turn_id 与 pending input）、`Running(RunningTurn)`、`Finishing`；外层还持 sampling interrupt、prompts 与 `TurnState`。`RunningTurn` 持 `pending_input`、`kind`、cancellation tokens、join handle 与 `TurnContext`。[E: codex-rs/core/src/state/active_turn.rs:24][E: codex-rs/core/src/state/active_turn.rs:27][E: codex-rs/core/src/state/active_turn.rs:30][E: codex-rs/core/src/state/active_turn.rs:31][E: codex-rs/core/src/state/active_turn.rs:34][E: codex-rs/core/src/state/active_turn.rs:35][E: codex-rs/core/src/state/active_turn.rs:39][E: codex-rs/core/src/state/active_turn.rs:40][E: codex-rs/core/src/state/active_turn.rs:228][E: codex-rs/core/src/state/active_turn.rs:230][E: codex-rs/core/src/state/active_turn.rs:231][E: codex-rs/core/src/state/active_turn.rs:233][E: codex-rs/core/src/state/active_turn.rs:234][E: codex-rs/core/src/state/active_turn.rs:235]

`TurnState` 现在较小：pending approvals / elicitations / dynamic tools、tool call 数、memory citation 标志、turn 起始与按模型的 token usage、last known step context。pending input 已移到 `ActiveTurn` 相位里。[E: codex-rs/core/src/state/turn.rs:27][E: codex-rs/core/src/state/turn.rs:28][E: codex-rs/core/src/state/turn.rs:29][E: codex-rs/core/src/state/turn.rs:30][E: codex-rs/core/src/state/turn.rs:31][E: codex-rs/core/src/state/turn.rs:32][E: codex-rs/core/src/state/turn.rs:33][E: codex-rs/core/src/state/turn.rs:36]

`SessionServices` 是 long-lived managers 的集合，包括 MCP runtime、unified exec、elicitation service、analytics、hooks、auth/model managers、skills/plugins、extensions、agent control 和 network proxy。[E: codex-rs/core/src/state/service.rs:56][E: codex-rs/core/src/state/service.rs:59][E: codex-rs/core/src/state/service.rs:60][E: codex-rs/core/src/state/service.rs:61][E: codex-rs/core/src/state/service.rs:62][E: codex-rs/core/src/state/service.rs:67][E: codex-rs/core/src/state/service.rs:71][E: codex-rs/core/src/state/service.rs:79][E: codex-rs/core/src/state/service.rs:81][E: codex-rs/core/src/state/service.rs:83][E: codex-rs/core/src/state/service.rs:92][E: codex-rs/core/src/state/service.rs:95]

`ElicitationService` 用 registration guard 表示 session 是否暂停等待交互；watch 订阅者在全部 holder 释放后看到解除。[E: codex-rs/core/src/elicitation.rs:52][E: codex-rs/core/src/elicitation.rs:166][E: codex-rs/core/src/session/mod.rs:4012]

## 控制流

1. `Session::spawn` 在 `thread_spawn` span 里进入 `spawn_internal`；`SessionSpawnArgs` 含 optional `reserved_thread_id`。[E: codex-rs/core/src/session/mod.rs:832][E: codex-rs/core/src/session/mod.rs:848][E: codex-rs/core/src/session/mod.rs:856][E: codex-rs/core/src/session/mod.rs:655]
2. spawn 后启动后台 task 运行 `submission_loop`。启动期持久化交接不再跨 await 持有 mutex：`Session::new` 调用 `SessionStartup::begin_persistence()` 返回 `StartupPersistence` guard，其 `Drop` 通过容量为 1 的 `async_channel` 把 `LiveThreadInitGuard` 交回 `SessionStartup`；`Session::initialize`（`spawn_internal` 的内层 future）在 `if let Some(startup) = startup` 分支通过 `startup.take_persistence().await.commit()` 提交，并在取消启动时让 cleanup 继续等待未完成的 acquisition。对任意 `InitialHistory::Resumed(_)` 且带 `inherited_environments` 的会话，`FromThread` 槽位若绑定为 `inherited_offline`，会在 `Session::new` 前比较其绑定配置与 `EnvironmentConfigState::Ready(defaults.for_selection(slot))`，不一致（含偏离已验证 grant 或非 `Ready`）时标为 `EnvironmentConfigState::Failed`。[E: codex-rs/core/src/session/mod.rs:870][E: codex-rs/core/src/session/mod.rs:1407][E: codex-rs/core/src/session/mod.rs:1408][E: codex-rs/core/src/session/session.rs:1246][E: codex-rs/core/src/session/startup.rs:24][E: codex-rs/core/src/session/startup.rs:33][E: codex-rs/core/src/session/startup.rs:38][E: codex-rs/core/src/session/startup.rs:46][E: codex-rs/core/src/session/startup.rs:47][E: codex-rs/core/src/session/startup.rs:58][E: codex-rs/core/src/session/startup.rs:113][E: codex-rs/core/src/session/startup.rs:133][E: codex-rs/core/src/session/mod.rs:1422][E: codex-rs/core/src/session/mod.rs:1424][E: codex-rs/core/src/session/session.rs:214][E: codex-rs/core/src/session/mod.rs:1310][E: codex-rs/core/src/session/mod.rs:1318][E: codex-rs/core/src/session/mod.rs:1320][E: codex-rs/core/src/session/mod.rs:1322]
3. `submit`/`submit_with_trace` 构造 `Submission` 送入 `tx_sub`；`next_event` 从 `rx_event` 读取。[E: codex-rs/core/src/session/mod.rs:1436][E: codex-rs/core/src/session/mod.rs:1447][E: codex-rs/core/src/session/mod.rs:1560]
4. `submission_loop` 按 `SubmissionOp`/`Op` 分派：`Op::Interrupt` 中断；`Op::InterruptIfNoPendingInput` 仅在该 turn 无排队 input 时中断，经 `reply` 回执。[E: codex-rs/core/src/session/handlers.rs:864][E: codex-rs/core/src/session/handlers.rs:872][E: codex-rs/core/src/session/handlers.rs:873][E: codex-rs/core/src/session/extension_interruption.rs:61]
5. turn input 进 `turn_input::admit`，按 `TurnInputMode` 分派：`StartOrSteer`、`StartIfIdle`、`ContinueIfIdle`、`Steer`。结果经 reply 返回；被取代时是 `NotSubmitted`。[E: codex-rs/core/src/session/handlers.rs:842][E: codex-rs/core/src/session/turn_input.rs:311][E: codex-rs/core/src/session/turn_input.rs:347][E: codex-rs/core/src/session/turn_input.rs:358][E: codex-rs/core/src/session/turn_input.rs:378][E: codex-rs/core/src/session/turn_input.rs:408][E: codex-rs/core/src/session/turn_input.rs:791][E: codex-rs/core/src/session/turn_input.rs:792]
6. `Op::ThreadSettings` 走 `thread_settings::update`，不启动 turn；`Op::TurnSettings` 单独分支；`Op::SuspendTurnAndShutdown` 仅在 `Suspended` 时退出 loop。未知 op 落入 `_ => false`。[E: codex-rs/core/src/session/handlers.rs:970][E: codex-rs/core/src/session/handlers.rs:971][E: codex-rs/core/src/session/handlers.rs:983][E: codex-rs/core/src/session/handlers.rs:1043][E: codex-rs/core/src/session/handlers.rs:1137]
7. reserved thread ID：`New`/`Cleared`/`Forked` 使用预分配 id；`Resumed` 带 reserved id 是错误。[E: codex-rs/core/src/session/session.rs:1037][E: codex-rs/core/src/session/session.rs:1039][E: codex-rs/core/src/session/session.rs:1046]
8. `spawn_agent_turn`、manual compact、review 与无 active turn 时的 user shell 在启动前调用 `prepare_turn_replacement`，以 `Replaced` 中止当前 turn 并清 connector selection（`start_reserved_turn` 不做 replace）；`register_turn` 安装 `RunningTurn`。[E: codex-rs/core/src/tasks/mod.rs:196][E: codex-rs/core/src/tasks/mod.rs:197][E: codex-rs/core/src/tasks/mod.rs:198][E: codex-rs/core/src/tasks/mod.rs:229][E: codex-rs/core/src/session/handlers.rs:230][E: codex-rs/core/src/session/handlers.rs:442][E: codex-rs/core/src/session/review.rs:164][E: codex-rs/core/src/tasks/mod.rs:280][E: codex-rs/core/src/tasks/mod.rs:468]
9. `run_installed_turn` 发 `TurnStarted`（review 除外，由 delegate 转发）；有 command 就执行 command，否则进 `regular::run`。regular 在 `finish_attempt` 要求继续时再次 sampling。[E: codex-rs/core/src/tasks/worker.rs:56][E: codex-rs/core/src/tasks/worker.rs:57][E: codex-rs/core/src/tasks/worker.rs:80][E: codex-rs/core/src/tasks/worker.rs:85][E: codex-rs/core/src/tasks/regular.rs:44][E: codex-rs/core/src/tasks/regular.rs:116][E: codex-rs/core/src/tasks/regular.rs:121]
10. 收尾在发出 terminal event 后 flush rollout。[E: codex-rs/core/src/tasks/mod.rs:992]
11. `Op::Shutdown` 走 `shutdown()`；`shutdown_session_runtime` 中止 startup prewarm 与当前 turn、关闭 realtime、code mode、MCP，并跑 session-end hooks 与 `on_thread_stop`。[E: codex-rs/core/src/session/handlers.rs:1128][E: codex-rs/core/src/session/handlers.rs:485][E: codex-rs/core/src/session/handlers.rs:501][E: codex-rs/core/src/session/handlers.rs:502][E: codex-rs/core/src/session/handlers.rs:582][E: codex-rs/core/src/session/handlers.rs:599][E: codex-rs/core/src/session/handlers.rs:607][E: codex-rs/core/src/session/handlers.rs:608]

## Turn 类型

- Regular：`start_reserved_turn` / `spawn_agent_turn` 注册，无 command，进入 `regular::run` → `run_turn`。user shell 也注册为 `TurnKind::Regular`，但带 command。[E: codex-rs/core/src/tasks/mod.rs:224][E: codex-rs/core/src/tasks/mod.rs:241][E: codex-rs/core/src/tasks/regular.rs:146][E: codex-rs/core/src/session/handlers.rs:233]
- Compact：`Op::Compact` 经 `start_command(TurnKind::Compact, ..., Session::run_manual_compaction)`；先查 rollout budget，再按 `TokenBudget` feature、provider 的 `RemoteCompactionSupport::V2` 或本地路径三选一。[E: codex-rs/core/src/session/handlers.rs:443][E: codex-rs/core/src/session/handlers.rs:445][E: codex-rs/core/src/session/handlers.rs:446][E: codex-rs/core/src/session/handlers.rs:447][E: codex-rs/core/src/tasks/compact.rs:34][E: codex-rs/core/src/tasks/compact.rs:36][E: codex-rs/core/src/tasks/compact.rs:41][E: codex-rs/core/src/tasks/compact.rs:47][E: codex-rs/core/src/tasks/compact.rs:60]
- Review：`start_review` 经 `start_command(TurnKind::Review)`；child config 关闭 web search、Collab、MultiAgentV2，使用 review prompt 与 `AskForApproval::Never`。[E: codex-rs/core/src/tasks/review.rs:39][E: codex-rs/core/src/tasks/review.rs:41][E: codex-rs/core/src/tasks/review.rs:90][E: codex-rs/core/src/tasks/review.rs:94][E: codex-rs/core/src/tasks/review.rs:95][E: codex-rs/core/src/tasks/review.rs:98][E: codex-rs/core/src/tasks/review.rs:100]

## 设计动机与权衡

`SessionIo` 暴露 queue-pair API，`Session` 持 mutable state/services，`submission_loop` 统一分发。[E: codex-rs/core/src/session/mod.rs:512][E: codex-rs/core/src/session/handlers.rs:713][I]

把 task 类型收敛成 `TurnKind` + future，使启动、准入与收尾共用一条路径。[E: codex-rs/core/src/tasks/mod.rs:201][E: codex-rs/core/src/tasks/mod.rs:224][E: codex-rs/core/src/tasks/mod.rs:280][I]

## gotcha

- `SessionIo::submit` 只返回 submission id；用户可见结果来自 `next_event`。[E: codex-rs/core/src/session/mod.rs:1436][E: codex-rs/core/src/session/mod.rs:1560]
- turn input 不总是启动新 turn；regular turn 活跃时 `StartOrSteer` 会 steer。[E: codex-rs/protocol/src/turn_input.rs:263][E: codex-rs/core/src/session/turn_input.rs:347]
- `shutdown_and_wait` 是提交 `Op::Shutdown` 后等待 loop termination，不是直接同步 teardown。[E: codex-rs/core/src/session/mod.rs:1549][E: codex-rs/core/src/session/mod.rs:1551]
- 不要把 `EventMsg::ThreadRolledBack` 当成活 SQ 操作：`Op` 没有 rollback 变体。[E: codex-rs/protocol/src/protocol.rs:703][E: codex-rs/core/src/session/handlers.rs:1137]

## Sources

- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/session/session.rs`
- `codex-rs/core/src/session/startup.rs`
- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/core/src/session/turn_input.rs`
- `codex-rs/core/src/session/thread_settings.rs`
- `codex-rs/core/src/session/extension_interruption.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/core/src/elicitation.rs`
- `codex-rs/core/src/tasks/mod.rs`
- `codex-rs/core/src/tasks/worker.rs`
- `codex-rs/core/src/state/active_turn.rs`
- `codex-rs/core/src/session/submission.rs`
- `codex-rs/core/src/codex_thread.rs`
- `codex-rs/core/src/tasks/regular.rs`
- `codex-rs/core/src/tasks/compact.rs`
- `codex-rs/core/src/tasks/review.rs`
- `codex-rs/core/src/state/session.rs`
- `codex-rs/core/src/state/turn.rs`
- `codex-rs/core/src/state/service.rs`
- `codex-rs/core/src/session/review.rs`
- `codex-rs/protocol/src/turn_input.rs`

## 相关

- [SQ/EQ 架构](../../spine/sq-eq-architecture.md) — submission queue 与 event queue 的 T0 视角。
- [Turn 引擎](turn-engine.md) — regular turn 内部的 sampling loop。
- [Compaction](compaction.md) — compact turn 如何替换 history。
- [Unified-exec 运行时](unified-exec.md) — session shutdown 如何清理 background terminals。
- [Thread queue](thread-queue.md) — idle 时从 durable queue 调 `start_turn_if_idle`。
