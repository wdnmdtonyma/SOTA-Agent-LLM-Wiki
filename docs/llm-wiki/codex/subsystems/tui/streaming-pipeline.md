---
id: subsys.tui.streaming-pipeline
title: Streaming Pipeline
kind: subsystem
tier: T2
source: [codex-rs/tui/src/markdown_stream.rs, codex-rs/tui/src/markdown_render/streaming.rs, codex-rs/tui/src/streaming/mod.rs, codex-rs/tui/src/streaming/render.rs, codex-rs/tui/src/streaming/chunking.rs, codex-rs/tui/src/streaming/commit_tick.rs, codex-rs/tui/src/streaming/controller.rs, codex-rs/tui/src/chatwidget/streaming.rs, codex-rs/tui/src/exec_cell/live_output.rs, codex-rs/tui/src/app/resize_reflow.rs]
symbols: [MarkdownStreamCollector, StreamingMarkdownRender, StreamingRender, StreamState, AdaptiveChunkingPolicy, ChunkingMode, DrainPlan, run_commit_tick, StreamController, PlanStreamController, LiveCommandOutput, App::maybe_run_resize_reflow]
related: [subsys.tui.chatwidget, subsys.tui.rendering-theming, subsys.tui.event-system]
evidence: explicit
status: verified
updated: f8cc658d46
---

> TUI streaming pipeline 现在由 newline-gated markdown collector、FIFO `StreamState`、adaptive chunking policy、commit-tick orchestrator、message/plan stream controllers 和 `ChatWidget` glue 组成；`chunking.rs` 的注释仍保留旧补充 Markdown 路径列表，但当前可验证事实应从 `codex-rs/tui/src/streaming/*` 代码本身取。[E: codex-rs/tui/src/chatwidget/streaming.rs:310][I]

## 能回答的问题

- markdown delta 什么时候变成可提交的 stable source？
- queue ordering 和 queue-age pressure 在哪里维护？
- catch-up mode 的进入/退出门槛是什么？
- commit tick 如何同时 drain answer stream 和 plan stream？

## Markdown 边界

`MarkdownStreamCollector` 缓冲 token deltas，并只在 newline boundary 暴露 completed prefix；`commit_complete_source` 找最后一个 `\n`，返回新 committed source 的 byte range，而 `committed_source()` 借用完整 newline-safe prefix，避免每个 delta 复制 String。[E: codex-rs/tui/src/markdown_stream.rs:87][E: codex-rs/tui/src/markdown_stream.rs:94][E: codex-rs/tui/src/markdown_stream.rs:99]

finalize path 的 `finalize_and_take_source` 转移完整 buffer ownership，必要时补 newline 后 clear collector；这只应在 stream 真正完成或 intentionally consolidated interrupted output 时调用。[E: codex-rs/tui/src/markdown_stream.rs:114][E: codex-rs/tui/src/markdown_stream.rs:119]

`render_streaming_markdown_lines_with_width_and_cwd` 在同一次 pulldown-cmark parse 中同时产出 styled lines、最后一个 top-level block 的 source offset、reference-link-definition flag、首 block 是否 raw HTML，以及末尾 block 内可变 fence 的起点 `mutable_fence_start`；offset 永远针对传入的原字符串。[E: codex-rs/tui/src/markdown_render/streaming.rs:39][E: codex-rs/tui/src/markdown_render/streaming.rs:20][E: codex-rs/tui/src/markdown_render/streaming.rs:30][E: codex-rs/tui/src/markdown_render/streaming.rs:32][E: codex-rs/tui/src/markdown_render/streaming.rs:39][E: codex-rs/tui/src/markdown_render/streaming.rs:39]

## Queue State

`StreamState` 持有 collector、FIFO queued lines 和 `has_text`；drain 只从 front pop，enqueue 记录 arrival timestamp 以便 policy 计算 oldest queued age。[E: codex-rs/tui/src/streaming/mod.rs:37][E: codex-rs/tui/src/streaming/mod.rs:39][E: codex-rs/tui/src/streaming/mod.rs:40]

state API 包括 `step` drain one、`drain_n` bounded multi-line drain、`clear_queue`、`is_idle`、`queued_len`、`oldest_queued_age` 和 `enqueue`；`enqueue` 给同一批 lines 共享 `Instant::now()`。[E: codex-rs/tui/src/streaming/mod.rs:62][E: codex-rs/tui/src/streaming/mod.rs:73][E: codex-rs/tui/src/streaming/mod.rs:81][E: codex-rs/tui/src/streaming/mod.rs:85][E: codex-rs/tui/src/streaming/mod.rs:89][E: codex-rs/tui/src/streaming/mod.rs:93][E: codex-rs/tui/src/streaming/mod.rs:99]

## Adaptive Chunking

`AdaptiveChunkingPolicy` 是 two-gear model：`Smooth` 一 tick 一行，`CatchUp` backlog 存在时批量 drain；它只看 queue depth 和 oldest age，不看 source identity 或 transport。[I]

进入/退出门槛在代码常量里：enter depth 8 行或 oldest age 120ms，exit depth 2 行且 oldest age 40ms 以下并保持 250ms，catch-up exit 后 250ms re-entry hold，severe depth 64 行或 oldest age 300ms 可绕过 hold。[E: codex-rs/tui/src/streaming/chunking.rs:85][E: codex-rs/tui/src/streaming/chunking.rs:90][E: codex-rs/tui/src/streaming/chunking.rs:95][E: codex-rs/tui/src/streaming/chunking.rs:100][E: codex-rs/tui/src/streaming/chunking.rs:103][E: codex-rs/tui/src/streaming/chunking.rs:108][E: codex-rs/tui/src/streaming/chunking.rs:113][E: codex-rs/tui/src/streaming/chunking.rs:116]

policy output 是 `ChunkingDecision { mode, entered_catch_up, drain_plan }`，drain plan 只有 `Single` 或 `Batch(usize)`；`decide` 对给定 mode/snapshot/now deterministic，空 queue 会 reset 到 smooth。[E: codex-rs/tui/src/streaming/chunking.rs:137][E: codex-rs/tui/src/streaming/chunking.rs:141][E: codex-rs/tui/src/streaming/chunking.rs:146][E: codex-rs/tui/src/streaming/chunking.rs:148][E: codex-rs/tui/src/streaming/chunking.rs:152][E: codex-rs/tui/src/streaming/chunking.rs:180][E: codex-rs/tui/src/streaming/chunking.rs:181][E: codex-rs/tui/src/streaming/chunking.rs:183]

## Commit Tick

`run_commit_tick` 收集 answer/plan controllers 的 combined queue snapshot，调用 policy 决策；`CommitTickScope` 有 `AnyMode`、`CatchUpOnly`、`Replay` 三种：`Replay` 跳过 policy，一次提交全部排队行；`CatchUpOnly` 且 mode 不是 catch-up 时返回 default output；否则把 drain plan 应用到两个 controller。[E: codex-rs/tui/src/streaming/commit_tick.rs:31][E: codex-rs/tui/src/streaming/commit_tick.rs:33][E: codex-rs/tui/src/streaming/commit_tick.rs:35][E: codex-rs/tui/src/streaming/commit_tick.rs:37][E: codex-rs/tui/src/streaming/commit_tick.rs:85][E: codex-rs/tui/src/streaming/commit_tick.rs:86][E: codex-rs/tui/src/streaming/commit_tick.rs:71][E: codex-rs/tui/src/streaming/commit_tick.rs:78][E: codex-rs/tui/src/streaming/commit_tick.rs:90][E: codex-rs/tui/src/streaming/commit_tick.rs:91][E: codex-rs/tui/src/streaming/commit_tick.rs:95]

snapshot 会 sum controller queue depth，并取最大 oldest age；plan application 只从 controller queue head drain，`Single` 映射到 `on_commit_tick`，`Batch` 映射到 `on_commit_tick_batch`。[E: codex-rs/tui/src/streaming/commit_tick.rs:106][E: codex-rs/tui/src/streaming/commit_tick.rs:111][E: codex-rs/tui/src/streaming/commit_tick.rs:115][E: codex-rs/tui/src/streaming/commit_tick.rs:119][E: codex-rs/tui/src/streaming/commit_tick.rs:123][E: codex-rs/tui/src/streaming/commit_tick.rs:157][E: codex-rs/tui/src/streaming/commit_tick.rs:164][E: codex-rs/tui/src/streaming/commit_tick.rs:172][E: codex-rs/tui/src/streaming/commit_tick.rs:189][E: codex-rs/tui/src/streaming/commit_tick.rs:194][E: codex-rs/tui/src/streaming/commit_tick.rs:195][E: codex-rs/tui/src/streaming/commit_tick.rs:203][E: codex-rs/tui/src/streaming/commit_tick.rs:208][E: codex-rs/tui/src/streaming/commit_tick.rs:209]

## Controllers 与 ChatWidget Glue

`StreamingRender` 保存 source 与 rendered-line 两个 stable prefix boundary，只重新渲染最后一个 top-level Markdown block；width/render-mode change、reference-style link definition 或 inline-visualization rewrite 会退化为 full recompute，因为它们可能影响已稳定的前缀。未闭合 mermaid fence 由 markdown streaming tracker 标 `mutable_fence_start`，避免半图被当 stable prefix。[E: codex-rs/tui/src/streaming/render.rs:188][E: codex-rs/tui/src/streaming/render.rs:200][E: codex-rs/tui/src/markdown_render/streaming.rs:138][E: codex-rs/tui/src/streaming/render.rs:246]

`StreamController` 包装 `StreamCore`（注释标明 table-aware holdback）并产出 `AgentMessageCell`；`PlanStreamController` 包装同一 core 但带 plan-specific header、indentation 和 background styling。两者都有 new/push/finalize/on_commit_tick/on_commit_tick_batch/queued_lines/oldest_queued_age 等接口。[E: codex-rs/tui/src/streaming/controller.rs:598][E: codex-rs/tui/src/streaming/controller.rs:617][E: codex-rs/tui/src/streaming/controller.rs:643][E: codex-rs/tui/src/streaming/controller.rs:649][E: codex-rs/tui/src/streaming/controller.rs:661][E: codex-rs/tui/src/streaming/controller.rs:666][E: codex-rs/tui/src/streaming/controller.rs:678][E: codex-rs/tui/src/streaming/controller.rs:682][E: codex-rs/tui/src/streaming/controller.rs:755][E: codex-rs/tui/src/streaming/controller.rs:780][E: codex-rs/tui/src/streaming/controller.rs:801][E: codex-rs/tui/src/streaming/controller.rs:813][E: codex-rs/tui/src/streaming/controller.rs:649][E: codex-rs/tui/src/streaming/controller.rs:837][E: codex-rs/tui/src/streaming/controller.rs:845]

controller 还暴露给外层做收尾和视图交接的接口：`has_text`、`emitted_cells`、`source_snapshot`（含未换行的末行），以及在 reference definition 可能改动早先 block 时要求重排 scrollback 的 `needs_scrollback_reflow`。`PlanStreamController::finalize` 返回 `FinalizedPlan`。[E: codex-rs/tui/src/streaming/controller.rs:639][E: codex-rs/tui/src/streaming/controller.rs:704][E: codex-rs/tui/src/streaming/controller.rs:709][E: codex-rs/tui/src/streaming/controller.rs:719][E: codex-rs/tui/src/streaming/controller.rs:771][E: codex-rs/tui/src/streaming/controller.rs:819]

command execution 的 live cell 另有独立内存边界：`LiveCommandOutput` 在累计输出超过 1 MiB 后切换为 bounded preview，保留最前与最后各 50 条 completed lines、当前 partial line，并对单条超长行再保留 head/tail。[E: codex-rs/tui/src/exec_cell/live_output.rs:6][E: codex-rs/tui/src/exec_cell/live_output.rs:7][E: codex-rs/tui/src/exec_cell/live_output.rs:20]

`ChatWidget` glue 中，answer stream 进入 `on_agent_message_delta`，plan stream 进入 `on_plan_delta`；后者会 lazily 创建 `PlanStreamController`，发送 `StartCommitAnimation` 并立即补一个 catch-up tick。[E: codex-rs/tui/src/chatwidget/streaming.rs:310][E: codex-rs/tui/src/chatwidget/streaming.rs:314][E: codex-rs/tui/src/chatwidget/streaming.rs:323][E: codex-rs/tui/src/chatwidget/streaming.rs:350]

status row 方面，commit tick 只在提交 proposed-plan cell 时隐藏 status indicator；普通回答流式输出期间它一直保留到 turn 结束。[E: codex-rs/tui/src/chatwidget/streaming.rs:824][E: codex-rs/tui/src/chatwidget/streaming.rs:824][E: codex-rs/tui/src/chatwidget/streaming.rs:834][E: codex-rs/tui/src/chatwidget/streaming.rs:835]

## Resize Reflow

pending resize reflow 到期后会按当前宽度从 transcript cells 重建 history。`handle_draw_pre_render` 先判断是否需要 rebuild，再调用 `maybe_run_resize_reflow`；overlay 活跃时不重画 transcript，因为 overlay 拥有当前 draw surface。[E: codex-rs/tui/src/app/resize_reflow.rs:432][E: codex-rs/tui/src/app/resize_reflow.rs:477][E: codex-rs/tui/src/app/resize_reflow.rs:487][E: codex-rs/tui/src/app/resize_reflow.rs:514]

## Gotchas

- chunking policy 的 non-responsibilities 明确包括 tick scheduling、line reordering 和 transport-specific semantics；调参时不要把 source 类型塞进 policy。[I]
- `commit_tick.rs` 不直接 mutate UI state；调用者负责 animation events 和 history insertion side effects。[I]
- incremental stable-prefix optimization 对 reference definitions 与 inline visualization 主动 fail open 到 full render；不能假设所有 Markdown 都只重绘 tail。[E: codex-rs/tui/src/streaming/render.rs:188][E: codex-rs/tui/src/streaming/render.rs:200]

## Sources

- `codex-rs/tui/src/markdown_stream.rs`
- `codex-rs/tui/src/markdown_render/streaming.rs`
- `codex-rs/tui/src/streaming/mod.rs`
- `codex-rs/tui/src/streaming/render.rs`
- `codex-rs/tui/src/streaming/chunking.rs`
- `codex-rs/tui/src/streaming/commit_tick.rs`
- `codex-rs/tui/src/streaming/controller.rs`
- `codex-rs/tui/src/chatwidget/streaming.rs`
- `codex-rs/tui/src/exec_cell/live_output.rs`
- `codex-rs/tui/src/app/resize_reflow.rs`

## 相关

- `subsys.tui.chatwidget`: streaming notifications 进入 UI 状态机的位置。
- `subsys.tui.rendering-theming`: emitted history cells 的渲染基础。
