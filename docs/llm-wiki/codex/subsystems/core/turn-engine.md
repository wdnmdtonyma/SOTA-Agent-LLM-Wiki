---
id: subsys.core.turn-engine
title: Turn 引擎
kind: subsystem
tier: T2
source: [codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/step_context.rs, codex-rs/core/src/tasks/regular.rs, codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/tools/parallel.rs]
symbols: [run_turn, run_sampling_request, try_run_sampling_request, built_tools, build_prompt, drain_in_flight, regular::run, TurnKind, RunningTurn, ToolCallTimingGuard, TurnContext]
related: [spine.turn-end-to-end, subsys.core.session-lifecycle, subsys.core.context-manager, subsys.core.tool-router, subsys.core.compaction]
evidence: explicit
status: verified
updated: c38deaad74
---

> Turn 引擎是 regular turn worker 内部的 model-turn 状态机：`tasks/regular.rs` 的 `run` 解析 startup prewarm 后调用 `run_turn`，并在 `finish_attempt` 要求继续时重复。旧的 `RegularTask`/`SessionTask` trait 已由 `TurnKind` + `RunningTurn` 取代。`run_turn` 做 pre-sampling compaction、step context、skill/plugin 注入、sampling 与 follow-up；turn 结束还可按 `model_post_turn_compact_threshold_percent` 跑 `CompactionPhase::PostTurn`。[E: codex-rs/core/src/tasks/regular.rs:44][E: codex-rs/core/src/tasks/regular.rs:117][E: codex-rs/core/src/tasks/regular.rs:146][E: codex-rs/core/src/tasks/worker.rs:85][E: codex-rs/core/src/tasks/mod.rs:468][E: codex-rs/core/src/session/turn.rs:297][E: codex-rs/core/src/session/turn.rs:354][E: codex-rs/core/src/session/turn.rs:1118][E: codex-rs/core/src/session/turn.rs:1137]

## 能回答的问题

- 一次 regular turn 从 `TurnStarted` 到 `run_turn` 结束经过哪些核心阶段？
- prompt 中的 history、tools、parallel tool flag 与 output schema 从哪里来？
- model stream 里的 assistant item、tool call、token usage 和 follow-up 如何回写 session？
- pre-turn 与 mid-turn auto compaction 的触发点在哪里？
- tool call 为什么可以并行或串行执行？

## 职责边界

`regular::run` 先触发 turn-start lifecycle 并消费 startup prewarm，得到可选 `ModelClientSession`，再经 `sample` 调用 `run_turn`。[E: codex-rs/core/src/tasks/regular.rs:57][E: codex-rs/core/src/tasks/regular.rs:67][E: codex-rs/core/src/tasks/regular.rs:86][E: codex-rs/core/src/tasks/regular.rs:146]

`run_turn` 负责一次 regular turn 内部的 sampling/follow-up loop；`Session::spawn`、submission dispatch、task 启动/取消属于 `subsys.core.session-lifecycle`，具体 tool spec 和 handler 分派属于 `subsys.core.tool-router`。[E: codex-rs/core/src/session/turn.rs:297][E: codex-rs/core/src/session/turn.rs:634][E: codex-rs/core/src/tasks/mod.rs:269][E: codex-rs/core/src/session/handlers.rs:713][I]

## 关键 crate/文件

- `codex-rs/core/src/session/turn.rs`: `run_turn`、pre/mid compaction、prompt 构造、Responses stream loop 和 in-flight tool drain。[E: codex-rs/core/src/session/turn.rs:297][E: codex-rs/core/src/session/turn.rs:1817][E: codex-rs/core/src/session/turn.rs:2134][E: codex-rs/core/src/session/turn.rs:3271][E: codex-rs/core/src/session/turn.rs:3305]
- `codex-rs/core/src/tasks/regular.rs`: regular turn worker 的 `run_turn` 循环。[E: codex-rs/core/src/tasks/regular.rs:44][E: codex-rs/core/src/tasks/regular.rs:117]
- `codex-rs/core/src/tools/parallel.rs`: `ToolCallRuntime` 从 `StepContext.tool_router` 读取本次 request 已 finalize 的 router，在 runtime readiness 后加 parallel policy 锁，再 dispatch。[E: codex-rs/core/src/tools/parallel.rs:54][E: codex-rs/core/src/tools/parallel.rs:219][E: codex-rs/core/src/tools/parallel.rs:339][E: codex-rs/core/src/tools/parallel.rs:349][E: codex-rs/core/src/tools/parallel.rs:400]

## 数据模型

`build_prompt` 在有 top-level instructions 时把 `step_context.tool_router.model_visible_specs()` 全部放进 `Prompt.tools`，没有时只保留其中的 `ToolSpec::WebSearch`（hosted tool 仍需 top-level Responses 配置）；它还把 `parallel_tool_calls` 硬编码为 `true`；输出 schema 来自 `TurnContext`，strict flag 对 guardian reviewer source 关闭。[E: codex-rs/core/src/session/turn.rs:2134][E: codex-rs/core/src/session/turn.rs:2142][E: codex-rs/core/src/session/turn.rs:2148][E: codex-rs/core/src/session/turn.rs:2152][E: codex-rs/core/src/session/turn.rs:2154][E: codex-rs/core/src/session/turn.rs:2159][E: codex-rs/core/src/session/turn.rs:2160]

`try_run_sampling_request` 的 stream-local state 包括 `in_flight`、`needs_follow_up`、`last_agent_message`、active turn item、tool argument diff consumer、turn diff/token emit flags 和 plan-mode parsers。[E: codex-rs/core/src/session/turn.rs:3439][E: codex-rs/core/src/session/turn.rs:3441][E: codex-rs/core/src/session/turn.rs:3442][E: codex-rs/core/src/session/turn.rs:3443][E: codex-rs/core/src/session/turn.rs:3461]

## 控制流

1. `run_turn` 创建或复用 `ModelClientSession`，在允许 auto compaction 时先跑 `run_pre_sampling_compact`；失败时先保存本次 input，interrupted 类错误与 `ToolCollision` 直接返回 `Err`，其余错误发 turn error lifecycle 并返回 `Ok(None)`。[E: codex-rs/core/src/session/turn.rs:350][E: codex-rs/core/src/session/turn.rs:378][E: codex-rs/core/src/session/turn.rs:385][E: codex-rs/core/src/session/turn.rs:354][E: codex-rs/core/src/session/turn.rs:389]
2. pre-sampling 后，`run_turn` 捕获第一份 `StepContext`（含 required MCP server/plugin 要求），记录 step context，运行 session-start hooks 和 user-prompt hooks（hook block 则直接返回），再构建 skill/plugin 注入并写入 conversation history。[E: codex-rs/core/src/session/turn.rs:441][E: codex-rs/core/src/session/turn.rs:474][E: codex-rs/core/src/session/turn.rs:482][E: codex-rs/core/src/session/turn.rs:505][E: codex-rs/core/src/session/turn.rs:528][E: codex-rs/core/src/session/turn.rs:559]
3. 主 loop 在允许时取 pending input，捕获该次 request 的 `StepContext`，使 context、advertised tools 和 tool calls 共享同一个 request view，然后调用 `run_sampling_request`。[E: codex-rs/core/src/session/turn.rs:634][E: codex-rs/core/src/session/turn.rs:635][E: codex-rs/core/src/session/turn.rs:781][E: codex-rs/core/src/session/turn.rs:834]
4. `run_sampling_request` 创建不另存 router 的 `ToolCallRuntime`，并启动 code-mode turn worker。router 已在捕获该 request 的 `StepContext` 时完成 finalize。[E: codex-rs/core/src/session/turn.rs:2197][E: codex-rs/core/src/session/turn.rs:2209][E: codex-rs/core/src/session/turn.rs:2214][E: codex-rs/core/src/session/step_context.rs:88]
5. `run_sampling_request` retry loop 优先使用传入 input，重试时重新捕获 `SamplingInput` 并按 `step_context.settings.model_info.input_modalities` 生成 prompt（必要时做 audio trimming），再调用 `try_run_sampling_request`。[E: codex-rs/core/src/session/turn.rs:2238][E: codex-rs/core/src/session/turn.rs:2241][E: codex-rs/core/src/session/turn.rs:2243][E: codex-rs/core/src/session/turn.rs:2249][E: codex-rs/core/src/session/turn.rs:2367]
6. `try_run_sampling_request` 打开 model stream；`OutputItemDone` 完成当前 diff consumer，调用 `handle_output_item_done`，把产生的 `tool_future` 推入 `in_flight`，并 OR 合并 `needs_follow_up`。[E: codex-rs/core/src/session/turn.rs:3415][E: codex-rs/core/src/session/turn.rs:3656][E: codex-rs/core/src/session/turn.rs:3777][E: codex-rs/core/src/session/turn.rs:3790][E: codex-rs/core/src/session/turn.rs:3795]
7. `Completed` 事件 flush assistant text，并把 response id/token usage 发成 `RawResponseCompleted`。若 `end_turn == Some(false)`，仍把 `needs_follow_up` 置 true。[E: codex-rs/core/src/session/turn.rs:3987][E: codex-rs/core/src/session/turn.rs:4029][E: codex-rs/core/src/session/turn.rs:4036][E: codex-rs/core/src/session/turn.rs:4094]
8. tool futures 由 `drain_in_flight` 逐个写入 conversation history，并在外部上下文污染 memory mode 时标记污染。[E: codex-rs/core/src/session/turn.rs:3271][E: codex-rs/core/src/session/turn.rs:3281]
9. `run_turn` 收到 sampling result 后把 model follow-up、pending input 和 retained prompt 合并成 `needs_follow_up`；在允许 auto compaction 时，若请求了 new context（需要 follow-up 或 worker self-stop），或在需要 follow-up 时撞到 token limit（或已有 async compaction candidate），就用 `BeforeLastUserMessage` 做 mid-turn auto compact 并继续 loop。[E: codex-rs/core/src/session/turn.rs:926][E: codex-rs/core/src/session/turn.rs:927][E: codex-rs/core/src/session/turn.rs:984][E: codex-rs/core/src/session/turn.rs:984][E: codex-rs/core/src/session/turn.rs:986][E: codex-rs/core/src/session/turn.rs:1002]
10. 如果不需要 follow-up，`run_turn` 记录 `last_agent_message` 并执行 stop hooks；stop hook 若 block，可把 hook continuation 写回 history，再继续 turn。[E: codex-rs/core/src/session/turn.rs:1062][E: codex-rs/core/src/session/turn.rs:1083][E: codex-rs/core/src/session/turn.rs:1085][E: codex-rs/core/src/session/turn.rs:1330]

## 自动 compaction

`run_pre_sampling_compact` 先尝试 previous-model inline compact，再根据 `context_window_token_status` 判断 token limit；触发时捕获 pre-turn `StepContext`，以 `CompactionReason::ContextLimit`、`CompactionPhase::PreTurn` 运行（可消费 async compaction 的 ready candidate）。[E: codex-rs/core/src/session/turn.rs:1817][E: codex-rs/core/src/session/turn.rs:1824][E: codex-rs/core/src/session/turn.rs:1831][E: codex-rs/core/src/session/turn.rs:1863][E: codex-rs/core/src/session/turn.rs:1864]

previous-model compact 有两条 pre-turn 路径：compaction compatibility hash 改变时用 `CompHashChanged`；切到不同且更小 context-window 的新模型时，如果 active tokens 已越过新模型的限制（`Total` scope 看 auto-compact limit 或 context window，`BodyAfterPrefix` scope 只看 context window），就用 `ModelDownshift`。[E: codex-rs/core/src/session/turn.rs:1885][E: codex-rs/core/src/session/turn.rs:1916][E: codex-rs/core/src/session/turn.rs:1948]

## 设计动机与权衡

turn engine 把 context update、tool construction、sampling retry、stream parsing、tool future drain 和 follow-up loop 收束在 `session/turn.rs`，便于沿一次 turn 追踪状态，但也让该文件成为多个子系统的 glue 层。[E: codex-rs/core/src/session/turn.rs:297][E: codex-rs/core/src/session/turn.rs:3305][I]

tool runtime 用一个 `RwLock<()>` 区分 parallel-supported 与 non-parallel-supported tool：支持并行的 tool 取 read lock，不支持并行的 tool 取 write lock，再调用 router dispatch。[E: codex-rs/core/src/tools/parallel.rs:59][E: codex-rs/core/src/tools/parallel.rs:220][E: codex-rs/core/src/tools/parallel.rs:349][E: codex-rs/core/src/tools/parallel.rs:355][E: codex-rs/core/src/tools/parallel.rs:400]

Direct tool call 的 timing 把等待 parallel gate 的 dispatch latency 与拿锁后的 handler latency 分开；`ToolCallTimingGuard::capture` 只对 `ToolCallSource::Direct | DirectPlaintextMessage` 建 guard，code-mode nested call 被刻意排除，避免一次用户可见调用产生重叠计时事件。[E: codex-rs/core/src/tools/parallel.rs:563][E: codex-rs/core/src/tools/parallel.rs:575][E: codex-rs/core/src/tools/parallel.rs:577][E: codex-rs/core/src/tools/parallel.rs:619][E: codex-rs/core/src/tools/parallel.rs:623]

## gotcha

- `run_turn` 返回 `Option<String>`，不是完整 response item；regular worker 把它交给 `finish_attempt` 作为本次 attempt 的 final agent message。[E: codex-rs/core/src/session/turn.rs:297][E: codex-rs/core/src/tasks/regular.rs:117][E: codex-rs/core/src/tasks/regular.rs:143]
- `Prompt.tools` 是模型可见 tools，不等于 router 内部可 dispatch 的完整工具集合。[E: codex-rs/core/src/session/turn.rs:2152][I]
- follow-up 不只由 tool call 决定；model result 和 pending input 都参与判断，token limit 只在需要 follow-up 时触发 mid-turn compaction。[E: codex-rs/core/src/session/turn.rs:927][E: codex-rs/core/src/session/turn.rs:986]

## Sources

- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/core/src/tasks/regular.rs`
- `codex-rs/core/src/tasks/mod.rs`
- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/core/src/tools/parallel.rs`

## 相关

- [一次 turn 端到端](../../spine/turn-end-to-end.md) — T0 图解入口。
- [Session 生命周期](session-lifecycle.md) — regular turn 如何被创建、取消和完成。
- [Tool router 与并行执行](tool-router.md) — tool future 如何执行。
- [Compaction](compaction.md) — pre-turn/mid-turn replacement history 规则。
