---
id: spine.overview
title: Codex 源码总览
kind: flow
tier: T0
source: [codex-rs/Cargo.toml, codex-rs/cli/src/main.rs, codex-rs/arg0/src/lib.rs, codex-rs/core/src/lib.rs, codex-rs/protocol/src/protocol.rs, codex-rs/core/src/session/submission.rs, codex-rs/core/src/thread_manager.rs, codex-rs/core/src/codex_thread.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/turn_input.rs, codex-rs/core/src/tasks/regular.rs, codex-rs/core/src/tasks/worker.rs, codex-rs/cli/src/config_override_args.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/stream_events_utils.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/features/src/lib.rs, codex-rs/tui/src/lib.rs, codex-rs/tui/src/onboarding/directory_trust.rs]
symbols: []
related: [spine.sq-eq-architecture, spine.process-lifecycle, spine.turn-end-to-end, spine.tool-call-anatomy, subsys.core.session-lifecycle, subsys.core.tool-system]
evidence: explicit
status: verified
updated: c38deaad74
---

> Codex 的主干从 CLI/arg0 dispatch 进入 `ThreadManagerState::spawn_thread`，由 `Session::spawn` 返回 runtime state 与 `SessionIo` queue endpoints，`CodexThread` 再把它们组合成 thread conduit；之后经 `SubmissionOp::TurnInput`、regular turn、Responses stream、ToolRouter、Event Queue 返回 client。[E: codex-rs/cli/src/main.rs:1096][E: codex-rs/core/src/thread_manager.rs:2822][E: codex-rs/core/src/session/mod.rs:831][E: codex-rs/core/src/codex_thread.rs:377][E: codex-rs/core/src/session/submission.rs:15][E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/core/src/session/turn.rs:297]

## 能回答的问题

- CLI/TUI/exec/app-server 如何汇入 core？`codex mcp-server` 是否还存在？
- 当前 workspace 有多少 crate，本轮新增了哪些？
- Thread、Session、Submission Queue、Event Queue 的主边界在哪里？
- 一次 regular turn 如何从 `SubmissionOp::TurnInput` 到 model stream，再到 tool futures？
- 当前工具系统为什么在 `StepContext` capture 时经 `turn::built_tools` / `spec_plan::build_tool_router` 组装？

```mermaid
flowchart TD
    CLI["cli main"] --> ARG0["arg0_dispatch_or_else"]
    ARG0 --> CLI_MAIN["dispatch_cli / subcommands"]
    CLI_MAIN --> TM["ThreadManagerState::spawn_thread"]
    TM --> SPAWN["Session::spawn"]
    SPAWN --> SESSION["Session + SessionIo"]
    SESSION --> FINALIZE["finalize_thread_spawn"]
    FINALIZE --> CLIENT["registered CodexThread"]
    CLIENT --> SQ["Submission channel"]
    SQ --> LOOP["submission_loop"]
    LOOP --> TURNIN["SubmissionOp::TurnInput / turn_input::admit"]
    TURNIN --> TASK["register_turn / RunningTurn"]
    TASK --> TURN["regular::run -> run_turn"]
    TURN --> STEP["capture StepContext"]
    STEP --> BUILT["turn::built_tools"]
    BUILT --> SPECPLAN["spec_plan::build_tool_router / finalize_tool_router"]
    SPECPLAN --> ROUTER["ToolRouter"]
    TURN --> STREAM["ModelClientSession sampling"]
    STREAM --> TOOLS["handle_output_item_done -> tool futures"]
    TOOLS --> EQ["Event / rollout"]
    TURN --> EQ
```

该图是当前源码主线的压缩索引；细节以本节点下面的 evidence 为准。

## 0 Workspace crates

`codex-rs/Cargo.toml` workspace `members` 共 **177** 个 crate（含 `exec-server/tests/support` 等）。[E: codex-rs/Cargo.toml:2][E: codex-rs/Cargo.toml:179]

其中 `ext/` 子 crate **17** 个。[E: codex-rs/Cargo.toml:67][E: codex-rs/Cargo.toml:70][E: codex-rs/Cargo.toml:75][E: codex-rs/Cargo.toml:83]

没有 `mcp-server` member；MCP **client** crates `codex-mcp` / `rmcp-client` 仍在。[E: codex-rs/Cargo.toml:91][E: codex-rs/Cargo.toml:111]

Folder consent（`check_directory_trust`）是 TUI 在 picker 解析 destination 之后、创建/resume task 之前的门，不是新 crate。[E: codex-rs/tui/src/lib.rs:2110][E: codex-rs/tui/src/onboarding/directory_trust.rs:38]

`Feature` enum 与 `FEATURES` registry 均为 **266** 项。[E: codex-rs/features/src/lib.rs:108][E: codex-rs/features/src/lib.rs:1292]

技能相关有两个 member：`ext/skills`（扩展实现）与 `skills`（解析、mention/selection 等基础库）。[E: codex-rs/Cargo.toml:82][E: codex-rs/Cargo.toml:45]

## 1 Entry Surfaces

CLI binary 的 `main` 读取 resume token 与 remote-control env，在 `arg0_dispatch_or_else` 的 closure 里调用 `dispatch_cli`（原 `cli_main`），TUI 分支返回的 future 之后再 await。[E: codex-rs/cli/src/main.rs:1091][E: codex-rs/cli/src/main.rs:1094][E: codex-rs/cli/src/main.rs:1095][E: codex-rs/cli/src/main.rs:1096][E: codex-rs/cli/src/main.rs:1109][E: codex-rs/cli/src/main.rs:1110][E: codex-rs/cli/src/main.rs:1111]

`arg0_dispatch` 先处理 argv0/argv1 helper dispatch；未接管时 `arg0_dispatch_or_else` 在 `codex-main` 线程里构建 Tokio runtime 并运行 async main。[E: codex-rs/arg0/src/lib.rs:71][E: codex-rs/arg0/src/lib.rs:114][E: codex-rs/arg0/src/lib.rs:229][E: codex-rs/arg0/src/lib.rs:250]

`dispatch_cli` 解析 `MultitoolCli`，由 `config_override_args::expand_flags` 把 `--enable/--disable` feature toggles 折叠进 config overrides，然后按 `Subcommand`（**29** 个变体，含隐藏 `TcpTunnel`，无 `McpServer`）分流到 TUI（含 `codex agents`）、exec、review、MCP **client** 管理、app-server、exec-server、doctor 等 surface。[E: codex-rs/cli/src/main.rs:1158][E: codex-rs/cli/src/main.rs:1159][E: codex-rs/cli/src/main.rs:142][E: codex-rs/cli/src/main.rs:144][E: codex-rs/cli/src/main.rs:148][E: codex-rs/cli/src/config_override_args.rs:93][E: codex-rs/cli/src/config_override_args.rs:96][E: codex-rs/cli/src/main.rs:1894]

`codex-core` 是共享 runtime crate：`lib.rs` 公开 re-export `TurnInput`/`TurnInputRequest`/`CodexThread`/`TurnContext`/`ThreadManager` 等 selected surfaces，同时以 private modules 挂载 `unified_exec`、`thread_manager`、`tools` 等内部实现。[E: codex-rs/core/src/lib.rs:31][E: codex-rs/core/src/lib.rs:32][E: codex-rs/core/src/lib.rs:64][E: codex-rs/core/src/lib.rs:81][E: codex-rs/core/src/lib.rs:177][E: codex-rs/core/src/lib.rs:185][E: codex-rs/core/src/lib.rs:271]

## 2 Thread 与 Session

`ThreadManagerState::spawn_thread`（经 `spawn_thread_inner`）是创建/恢复入口，处理 resumed-thread 去重，调用 `Session::spawn(SessionSpawnArgs)` 得到 `(session, io)`，再由 `finalize_thread_spawn` 组装 `CodexThread` 并登记。[E: codex-rs/core/src/thread_manager.rs:2822][E: codex-rs/core/src/thread_manager.rs:2827][E: codex-rs/core/src/thread_manager.rs:3017][E: codex-rs/core/src/thread_manager.rs:3019][E: codex-rs/core/src/thread_manager.rs:3358][E: codex-rs/core/src/thread_manager.rs:3498]

`Session::spawn` 初始化 session；submission channel capacity 为 512；spawn 最终返回 `Arc<Session>` 与独立 `SessionIo`。[E: codex-rs/core/src/session/mod.rs:731][E: codex-rs/core/src/session/mod.rs:831][E: codex-rs/core/src/session/mod.rs:866][E: codex-rs/core/src/session/mod.rs:938][E: codex-rs/core/src/session/mod.rs:1395][E: codex-rs/core/src/session/mod.rs:1410]

协议层 `Op` enum 共 **34** 个变体，从 `Interrupt` 到 `RunUserShellCommand`，含 `InterruptIfNoPendingInput`；没有 `TurnInput`，也没有 `ThreadRollback`。[E: codex-rs/protocol/src/protocol.rs:703][E: codex-rs/protocol/src/protocol.rs:706][E: codex-rs/protocol/src/protocol.rs:715][E: codex-rs/protocol/src/protocol.rs:925] Core 侧队列元素是 `Submission { id, op: SubmissionOp, turn_extension_init, trace, parent_turn_id, root_turn_id, residency_guard, message_delivery }`，`SubmissionOp` 把公开 `Op` 包在 `Protocol` 分支里，turn input 与审批类回答走独立分支。[E: codex-rs/core/src/session/submission.rs:15][E: codex-rs/core/src/session/submission.rs:17][E: codex-rs/core/src/session/submission.rs:18][E: codex-rs/core/src/session/submission.rs:20][E: codex-rs/core/src/session/submission.rs:71][E: codex-rs/core/src/session/submission.rs:73][E: codex-rs/core/src/session/submission.rs:83] 输出仍是 `Event { id, msg }` 和 `EventMsg` enum（**88** 个变体）。`EventMsg::ThreadRolledBack` 仍在。[E: codex-rs/protocol/src/protocol.rs:1527][E: codex-rs/protocol/src/protocol.rs:1545][E: codex-rs/protocol/src/protocol.rs:1591]

`CodexThread::submit` 委托给内部 `SessionIo`；公开 turn API 是 `start_or_steer_turn` / `start_turn_if_idle` / `steer_turn`，解析 client input 后经 `SessionIo::submit_turn_input` 发送带 oneshot reply 的 turn input。[E: codex-rs/core/src/codex_thread.rs:377][E: codex-rs/core/src/codex_thread.rs:732][E: codex-rs/core/src/codex_thread.rs:744][E: codex-rs/core/src/codex_thread.rs:909][E: codex-rs/core/src/codex_thread.rs:935][E: codex-rs/core/src/codex_thread.rs:973][E: codex-rs/core/src/session/mod.rs:1416][E: codex-rs/core/src/session/mod.rs:1420][E: codex-rs/core/src/session/mod.rs:1471]

## 3 Turn 主线

`submission_loop` 从 SQ 读取 `Submission` 并按 `SubmissionOp` 分派；`TurnInput` 分支交给 `turn_input::admit`，由它决定 start / steer / reject，start 路径经 `spawn_agent_turn` 或 `start_reserved_turn` 注册 regular turn。`Op::InterruptIfNoPendingInput` 调 `sess.interrupt_turn_if_no_pending_input`。[E: codex-rs/core/src/session/handlers.rs:713][E: codex-rs/core/src/session/handlers.rs:831][E: codex-rs/core/src/session/handlers.rs:841][E: codex-rs/core/src/session/handlers.rs:872][E: codex-rs/core/src/session/handlers.rs:873][E: codex-rs/core/src/session/turn_input.rs:311][E: codex-rs/core/src/session/turn_input.rs:662][E: codex-rs/core/src/session/turn_input.rs:917]

regular turn（`tasks/regular.rs`，不再是 `RegularTask` 类型）：`run_installed_turn` 发 `TurnStarted`，`regular::run` 消费 startup prewarm 并调用 `run_turn`；`finish_attempt` 发现仍有可采样输入时返回 continue，以空输入再采样。[E: codex-rs/core/src/tasks/worker.rs:57][E: codex-rs/core/src/tasks/worker.rs:85][E: codex-rs/core/src/tasks/worker.rs:111][E: codex-rs/core/src/tasks/regular.rs:67][E: codex-rs/core/src/tasks/regular.rs:116][E: codex-rs/core/src/tasks/regular.rs:121][E: codex-rs/core/src/tasks/regular.rs:146]

`run_turn` 先做 pre-sampling compaction，再解析 input 所需 MCP servers，capture 第一份 `StepContext`，随后记录 context（`record_step_context`）、运行 hooks/记录 input、构建 skills/plugins，然后进入 sampling loop。[E: codex-rs/core/src/session/turn.rs:354][E: codex-rs/core/src/session/turn.rs:417][E: codex-rs/core/src/session/turn.rs:442][E: codex-rs/core/src/session/turn.rs:474][E: codex-rs/core/src/session/turn.rs:503][E: codex-rs/core/src/session/turn.rs:528]

`capture_step_context_with_required_mcp_servers` 调用 `turn::built_tools` 把 router 放入 `StepContext`；`run_sampling_request` 从中构造 `ToolCallRuntime` 与 prompt。[E: codex-rs/core/src/session/mod.rs:4917][E: codex-rs/core/src/session/mod.rs:5396][E: codex-rs/core/src/session/turn.rs:2197][E: codex-rs/core/src/session/turn.rs:2209]

`turn::built_tools` 汇总 connectors 与 tool-suggest candidates 后调用 `spec_plan::build_tool_router`。后者按 core → MCP → extension → dynamic sources 填充 ordered `ToolRegistry`，构造 hosted specs，并由 `finalize_tool_router` 产出最终 router。Guardian basic session（`is_basic_session_source`）在 turn 层跳过 skill/plugin mention 解析，并走 `prepare_guardian_prompt`；planner 本身用 `tool_policy.require_managed_sandbox` 裁剪 core sources，而不是第二条 planner。[E: codex-rs/core/src/session/turn.rs:2528][E: codex-rs/core/src/session/turn.rs:2582][E: codex-rs/core/src/tools/spec_plan.rs:166][E: codex-rs/core/src/tools/spec_plan.rs:271][E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/session/turn.rs:408][E: codex-rs/core/src/session/turn.rs:2329]

当 stream item 完成时，`handle_output_item_done` 调 `ToolRouter::build_tool_call`；若产生 tool future，sampling loop 放入 `in_flight`，最后 drain 把 tool output 写回 conversation history。[E: codex-rs/core/src/stream_events_utils.rs:353][E: codex-rs/core/src/stream_events_utils.rs:397][E: codex-rs/core/src/session/turn.rs:3789][E: codex-rs/core/src/session/turn.rs:3790][E: codex-rs/core/src/session/turn.rs:4273]

事件由 `Session::send_event` 包成 `Event { id: turn_context.sub_id, msg }` 后经 `send_event_raw_with_persistence` 持久化 rollout 并 deliver 到 event channel（`McpToolCallProgress` 例外：瞬时投递，不持久化）。[E: codex-rs/core/src/session/mod.rs:3046][E: codex-rs/core/src/session/mod.rs:3047][E: codex-rs/core/src/session/mod.rs:3107][E: codex-rs/core/src/session/mod.rs:3144][E: codex-rs/core/src/session/mod.rs:3370]

## Sources

- `codex-rs/Cargo.toml`
- `codex-rs/cli/src/main.rs`
- `codex-rs/arg0/src/lib.rs`
- `codex-rs/core/src/lib.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/core/src/session/submission.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/core/src/codex_thread.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/core/src/session/turn_input.rs`
- `codex-rs/core/src/tasks/regular.rs`
- `codex-rs/core/src/tasks/worker.rs`
- `codex-rs/cli/src/config_override_args.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/stream_events_utils.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/tui/src/lib.rs`
- `codex-rs/tui/src/onboarding/directory_trust.rs`

## 相关

- [SQ/EQ 架构](sq-eq-architecture.md)
- [进程生命周期](process-lifecycle.md)
- [一次 turn 端到端](turn-end-to-end.md)
- [工具调用解剖](tool-call-anatomy.md)
- [工具系统机制](../subsystems/core/tool-system.md)
