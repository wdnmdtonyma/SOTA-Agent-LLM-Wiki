---
id: ref.session-tasks
title: Turn workflow 类型与调度索引
kind: reference
tier: T3
source: [codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/tasks/worker.rs, codex-rs/core/src/tasks/admission.rs, codex-rs/core/src/tasks/regular.rs, codex-rs/core/src/tasks/compact.rs, codex-rs/core/src/tasks/review.rs, codex-rs/core/src/tasks/user_shell.rs, codex-rs/core/src/tasks/lifecycle.rs, codex-rs/core/src/state/active_turn.rs, codex-rs/core/src/state/turn.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/turn_context.rs, codex-rs/core/src/session/turn_input.rs]
symbols: [TurnAdmission, UserShellCommandMode]
related: [subsys.core.turn-engine, subsys.core.session-lifecycle, subsys.core.ghost-undo, subsys.core.review-mode]
evidence: explicit
status: verified
updated: c38deaad74
---

> `SessionTask` / `AnySessionTask` trait、`RunningTask` 与 `TaskKind` 已移除。当前一个 turn 由 `ActiveTurn`（`Preparing` / `Running` / `Finishing` 三相）承载，运行态记录是 `RunningTurn`，种类是 `TurnKind::{Regular, Review, Compact}`，不同 workflow 是 `Session` 上的方法或 future，而不是 trait 实现。[E: codex-rs/core/src/state/active_turn.rs:34][E: codex-rs/core/src/state/active_turn.rs:35][E: codex-rs/core/src/state/active_turn.rs:39][E: codex-rs/core/src/state/active_turn.rs:40][E: codex-rs/core/src/state/active_turn.rs:216][E: codex-rs/core/src/state/active_turn.rs:217][E: codex-rs/core/src/state/active_turn.rs:218][E: codex-rs/core/src/state/active_turn.rs:219][E: codex-rs/core/src/state/active_turn.rs:227]

## 能回答的问题

- 旧的 `SessionTask` trait 被什么取代?
- turn 如何注册、安装并在后台 Tokio task 上运行?
- `ActiveTurn` / `RunningTurn` / `TurnState` 当前保存哪些状态?
- regular、compact、review、`/shell` 分别从哪里进入?
- turn 结束与中止走哪条路径?

## Active turn state

`ActiveTurn` 保存 `phase`、`from_recorded_mail`、`sampling_interrupt`、`injected_mail_ids`、`prompts` 与 `turn_state: Arc<Mutex<TurnState>>`。[E: codex-rs/core/src/state/active_turn.rs:23][E: codex-rs/core/src/state/active_turn.rs:24][E: codex-rs/core/src/state/active_turn.rs:26][E: codex-rs/core/src/state/active_turn.rs:27][E: codex-rs/core/src/state/active_turn.rs:29][E: codex-rs/core/src/state/active_turn.rs:30][E: codex-rs/core/src/state/active_turn.rs:31] `Preparing` 持有可选 `turn_id` 与 pending input；`Finishing` 持有 admission 状态与 `recorded` token。[E: codex-rs/core/src/state/active_turn.rs:36][E: codex-rs/core/src/state/active_turn.rs:37][E: codex-rs/core/src/state/active_turn.rs:41][E: codex-rs/core/src/state/active_turn.rs:43] `try_bind` 只给尚无 id 的 reservation 绑定 turn id，`install` 再把它切到 `Running`。[E: codex-rs/core/src/state/active_turn.rs:120][E: codex-rs/core/src/state/active_turn.rs:122][E: codex-rs/core/src/state/active_turn.rs:132][E: codex-rs/core/src/state/active_turn.rs:142]

`RunningTurn` 字段：`pending_input`、`span_link`、`kind`、`cancellation_token`、`mcp_elicitation_cancellation`、`handle`、`turn_context`、`admission`、`slot_released`、`outcome_handoff`、diagnostics gauge 与 E2E timer。[E: codex-rs/core/src/state/active_turn.rs:228][E: codex-rs/core/src/state/active_turn.rs:229][E: codex-rs/core/src/state/active_turn.rs:230][E: codex-rs/core/src/state/active_turn.rs:231][E: codex-rs/core/src/state/active_turn.rs:233][E: codex-rs/core/src/state/active_turn.rs:234][E: codex-rs/core/src/state/active_turn.rs:235][E: codex-rs/core/src/state/active_turn.rs:236][E: codex-rs/core/src/state/active_turn.rs:238][E: codex-rs/core/src/state/active_turn.rs:240][E: codex-rs/core/src/state/active_turn.rs:241][E: codex-rs/core/src/state/active_turn.rs:243] turn-scoped extension data 由 `TurnContext.extension_data` 持有。[E: codex-rs/core/src/session/turn_context.rs:441] `admission` 是 `Pending` 或 `Granted`（可带 agent execution guard）。[E: codex-rs/core/src/state/active_turn.rs:222][E: codex-rs/core/src/state/active_turn.rs:223][E: codex-rs/core/src/state/active_turn.rs:224]

`TurnState` 保存 pending approvals、elicitations、dynamic tools、tool-call 计数、memory-citation 标记、turn 起始 token usage、按 model 的 token usage 与 last-known `StepContext`。pending input 与 user-input / permissions responders 不在这里。[E: codex-rs/core/src/state/turn.rs:26][E: codex-rs/core/src/state/turn.rs:27][E: codex-rs/core/src/state/turn.rs:28][E: codex-rs/core/src/state/turn.rs:29][E: codex-rs/core/src/state/turn.rs:30][E: codex-rs/core/src/state/turn.rs:31][E: codex-rs/core/src/state/turn.rs:32][E: codex-rs/core/src/state/turn.rs:33][E: codex-rs/core/src/state/turn.rs:36]

## 启动与调度

所有 turn 经 `register_turn()` 注册。三个入口是 `start_command()`（带一个 command future）、`spawn_agent_turn()`（先 replace 当前 turn）与 `start_reserved_turn()`（使用已预留的 `TurnState`）。后两者固定为 `TurnKind::Regular`。[E: codex-rs/core/src/tasks/mod.rs:201][E: codex-rs/core/src/tasks/mod.rs:219][E: codex-rs/core/src/tasks/mod.rs:224][E: codex-rs/core/src/tasks/mod.rs:229][E: codex-rs/core/src/tasks/mod.rs:234][E: codex-rs/core/src/tasks/mod.rs:241][E: codex-rs/core/src/tasks/mod.rs:269][E: codex-rs/core/src/tasks/mod.rs:280] replace 即 `abort_turn(TurnAbortReason::Replaced)` 后清 connector selection。[E: codex-rs/core/src/tasks/mod.rs:196][E: codex-rs/core/src/tasks/mod.rs:197][E: codex-rs/core/src/tasks/mod.rs:198]

`register_turn()` 依次绑定 turn id、记录起始 token usage、发 `BeforeTaskRegistration` 阶段的 start lifecycle、取走 mailbox input、决定 admission、`tokio::spawn` 出 `run_installed_turn()`，最后 `install` 一个 `RunningTurn`。server draining 或被 supersede 时返回 `NotSubmitted`。[E: codex-rs/core/src/tasks/mod.rs:321][E: codex-rs/core/src/tasks/mod.rs:323][E: codex-rs/core/src/tasks/mod.rs:332][E: codex-rs/core/src/tasks/mod.rs:339][E: codex-rs/core/src/tasks/mod.rs:340][E: codex-rs/core/src/tasks/mod.rs:343][E: codex-rs/core/src/tasks/mod.rs:382][E: codex-rs/core/src/tasks/mod.rs:403][E: codex-rs/core/src/tasks/mod.rs:447][E: codex-rs/core/src/tasks/mod.rs:461][E: codex-rs/core/src/tasks/mod.rs:466][E: codex-rs/core/src/tasks/mod.rs:468]

`run_installed_turn()` 发 `TurnStarted`（`Review` 除外），在 host 提供 turn admission 时先等准入。有 command 就执行它并记为 `Finished`；没有则进入 `regular::run`。[E: codex-rs/core/src/tasks/worker.rs:32][E: codex-rs/core/src/tasks/worker.rs:56][E: codex-rs/core/src/tasks/worker.rs:57][E: codex-rs/core/src/tasks/worker.rs:62][E: codex-rs/core/src/tasks/worker.rs:65][E: codex-rs/core/src/tasks/worker.rs:80][E: codex-rs/core/src/tasks/worker.rs:83][E: codex-rs/core/src/tasks/worker.rs:85] 收尾 `finish_attempt()` 先按需 flush rollout（失败发 warning），未取消时调用 `try_finish_turn()`。[E: codex-rs/core/src/tasks/worker.rs:92][E: codex-rs/core/src/tasks/worker.rs:119][E: codex-rs/core/src/tasks/worker.rs:126][E: codex-rs/core/src/tasks/worker.rs:129][E: codex-rs/core/src/tasks/worker.rs:133] 正常的 agent 结果在仍有可采样输入时返回 `Continue`，让 regular turn 再采样一轮。[E: codex-rs/core/src/tasks/worker.rs:105][E: codex-rs/core/src/tasks/worker.rs:109][E: codex-rs/core/src/tasks/worker.rs:111]

## Workflow

| Workflow | `TurnKind` | Span | 行为 |
|---|---|---|---|
| regular (`tasks/regular.rs`) | `Regular` | `session_task.turn` | 发 `RegularTaskStart` 阶段 lifecycle、消费 startup prewarm、调用 `run_turn()`，`finish_attempt` 返回 continue 时以空输入再采样。[E: codex-rs/core/src/tasks/regular.rs:44][E: codex-rs/core/src/tasks/regular.rs:57][E: codex-rs/core/src/tasks/regular.rs:60][E: codex-rs/core/src/tasks/regular.rs:67][E: codex-rs/core/src/tasks/regular.rs:116][E: codex-rs/core/src/tasks/regular.rs:117][E: codex-rs/core/src/tasks/regular.rs:121][E: codex-rs/core/src/tasks/regular.rs:146][E: codex-rs/core/src/tasks/mod.rs:235] |
| `run_manual_compaction` (`tasks/compact.rs`) | `Compact` | `session_task.compact` | 开启 `Feature::TokenBudget` 时走 `run_manual_compact_task`；否则按 `RemoteCompactionSupport::V2` 走 remote v2，`Unsupported` 走本地 `run_compact_task`。[E: codex-rs/core/src/tasks/compact.rs:13][E: codex-rs/core/src/tasks/compact.rs:34][E: codex-rs/core/src/tasks/compact.rs:37][E: codex-rs/core/src/tasks/compact.rs:40][E: codex-rs/core/src/tasks/compact.rs:41][E: codex-rs/core/src/tasks/compact.rs:47][E: codex-rs/core/src/tasks/compact.rs:54][E: codex-rs/core/src/tasks/compact.rs:60][E: codex-rs/core/src/session/handlers.rs:445][E: codex-rs/core/src/session/handlers.rs:446][E: codex-rs/core/src/session/handlers.rs:447] |
| `start_review` (`tasks/review.rs`) | `Review` | `session_task.review` | 记 telemetry，启动 review conversation，处理事件，未取消则退出 review mode。[E: codex-rs/core/src/tasks/review.rs:34][E: codex-rs/core/src/tasks/review.rs:41][E: codex-rs/core/src/tasks/review.rs:42][E: codex-rs/core/src/tasks/review.rs:45][E: codex-rs/core/src/tasks/review.rs:50][E: codex-rs/core/src/tasks/review.rs:59][E: codex-rs/core/src/tasks/review.rs:64][E: codex-rs/core/src/tasks/review.rs:65] abort 路径 `abort_review` 同样退出 review mode。[E: codex-rs/core/src/tasks/review.rs:74][E: codex-rs/core/src/tasks/review.rs:75] |
| `/shell` (`tasks/user_shell.rs`) | `Regular` | `session_task.user_shell` | 有 active turn 时直接 `tokio::spawn` 以 `ActiveTurnAuxiliary` 执行；否则 replace 后用 `start_command` 以 `StandaloneTurn` 执行。[E: codex-rs/core/src/session/handlers.rs:209][E: codex-rs/core/src/session/handlers.rs:213][E: codex-rs/core/src/session/handlers.rs:220][E: codex-rs/core/src/session/handlers.rs:230][E: codex-rs/core/src/session/handlers.rs:231][E: codex-rs/core/src/session/handlers.rs:233][E: codex-rs/core/src/session/handlers.rs:234][E: codex-rs/core/src/session/handlers.rs:242] |

## Handler 入口

manual compact handler 在 turn context 上插入 `StandaloneCompaction`，replace 当前 turn，再 `start_command(..., Session::run_manual_compaction)`。[E: codex-rs/core/src/session/handlers.rs:441][E: codex-rs/core/src/session/handlers.rs:442][E: codex-rs/core/src/session/handlers.rs:443][E: codex-rs/core/src/session/handlers.rs:447] `review()` 创建默认 turn context，resolve review request 后调用 `spawn_review_thread`。[E: codex-rs/core/src/session/handlers.rs:676][E: codex-rs/core/src/session/handlers.rs:683][E: codex-rs/core/src/session/handlers.rs:688][E: codex-rs/core/src/session/handlers.rs:690] `Review` 与 `Compact` turn 不接受 steer。[E: codex-rs/core/src/session/turn_input.rs:571][E: codex-rs/core/src/session/turn_input.rs:573][E: codex-rs/core/src/session/turn_input.rs:576][E: codex-rs/core/src/session/turn_input.rs:578]

`Op::ThreadRollback` 已删除；paginated 磁盘撤销是 app-server `thread/revert`，不是 turn workflow。[I]

## 结束、中止与 lifecycle

`try_finish_turn()` 在仍有 follow-up input 且允许继续时返回 `Continue`，否则把 `ActiveTurn` 切到 `Finishing` 并 detach handle。[E: codex-rs/core/src/tasks/mod.rs:666][E: codex-rs/core/src/tasks/mod.rs:697][E: codex-rs/core/src/tasks/mod.rs:698][E: codex-rs/core/src/tasks/mod.rs:707][E: codex-rs/core/src/tasks/mod.rs:712] 被判定为 interrupted 的错误转为 `TurnAbortReason::Interrupted`。[E: codex-rs/core/src/tasks/mod.rs:674][E: codex-rs/core/src/tasks/mod.rs:676] 外部中止经 `abort_turn` / `abort_turn_if_active`，两者用 `claim_abort` 认领后走 `finish_abort`。[E: codex-rs/core/src/tasks/mod.rs:603][E: codex-rs/core/src/tasks/mod.rs:604][E: codex-rs/core/src/tasks/mod.rs:625][E: codex-rs/core/src/tasks/mod.rs:650][E: codex-rs/core/src/tasks/mod.rs:660]

extension 回调在 `tasks/lifecycle.rs`：`on_turn_start`（按 contributor 声明的 phase 过滤）、`on_turn_stop`、`on_turn_abort`、`on_turn_error`；`on_thread_idle` 在仍有 trigger-turn mailbox work 时不发。[E: codex-rs/core/src/tasks/lifecycle.rs:30][E: codex-rs/core/src/tasks/lifecycle.rs:34][E: codex-rs/core/src/tasks/lifecycle.rs:50][E: codex-rs/core/src/tasks/lifecycle.rs:93][E: codex-rs/core/src/tasks/lifecycle.rs:111][E: codex-rs/core/src/tasks/lifecycle.rs:71][E: codex-rs/core/src/tasks/lifecycle.rs:77]

## Gotchas

- 不要沿用 `SessionTask`、`RunningTask`、`TaskKind`、`MailboxDeliveryPhase` 这些旧名字；当前对应物是 `TurnKind` 与 `RunningTurn`。[E: codex-rs/core/src/state/active_turn.rs:216][E: codex-rs/core/src/state/active_turn.rs:227]
- `/shell` 在已有 turn 时不新建 `RunningTurn`。[E: codex-rs/core/src/session/handlers.rs:209][E: codex-rs/core/src/session/handlers.rs:220][E: codex-rs/core/src/session/handlers.rs:224]
- span 名仍沿用 `session_task.*` 前缀，但背后没有 task 类型。[E: codex-rs/core/src/tasks/mod.rs:235][E: codex-rs/core/src/tasks/mod.rs:270][E: codex-rs/core/src/tasks/worker.rs:81]

## Sources

- `codex-rs/core/src/tasks/mod.rs`
- `codex-rs/core/src/tasks/worker.rs`
- `codex-rs/core/src/tasks/admission.rs`
- `codex-rs/core/src/tasks/regular.rs`
- `codex-rs/core/src/tasks/compact.rs`
- `codex-rs/core/src/tasks/review.rs`
- `codex-rs/core/src/tasks/user_shell.rs`
- `codex-rs/core/src/tasks/lifecycle.rs`
- `codex-rs/core/src/state/active_turn.rs`
- `codex-rs/core/src/state/turn.rs`
- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/core/src/session/turn_context.rs`
- `codex-rs/core/src/session/turn_input.rs`

## 相关

- [subsys.core.turn-engine](../subsystems/core/turn-engine.md)
- [subsys.core.session-lifecycle](../subsystems/core/session-lifecycle.md)
- [subsys.core.ghost-undo](../subsystems/core/ghost-undo.md)
- [subsys.core.review-mode](../subsystems/core/review-mode.md)
