---
id: subsys.core.compaction
title: 历史压缩与 compaction
kind: subsystem
tier: T2
source: [codex-rs/core/src/compact.rs, codex-rs/core/src/compact_token_budget.rs, codex-rs/core/src/compact_remote_v2.rs, codex-rs/core/src/compact_remote_v2_attempt.rs, codex-rs/core/src/compact_remote_history.rs, codex-rs/core/src/compact_model_fallback.rs, codex-rs/core/src/tasks/compact.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/session/context_window.rs, codex-rs/core/src/lib.rs, codex-rs/features/src/lib.rs, codex-rs/config/src/config_toml.rs, codex-rs/core/src/session/async_compaction.rs, codex-rs/core/src/session/compaction_replacement.rs, codex-rs/core/src/compact_remote_v2_installation.rs]
symbols: [build_compaction_replacement_history, run_manual_compaction, run_compact_task, run_inline_auto_compact_task, run_remote_compact_task, run_inline_remote_auto_compact_task, build_compacted_history, insert_initial_context_before_last_real_user_or_summary, HistoryItemGroup, trim_function_call_history_to_fit_context_window]
related: [subsys.core.turn-engine, subsys.core.context-manager, subsys.core.instruction-assembly, subsys.core.session-lifecycle, subsys.core.token-budget, subsys.core.history-notes]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Compaction 是 Codex 在上下文接近或跨越模型限制时安装 replacement history 的机制。实现路径有三条：`Feature::TokenBudget` 短路（开新 context window）、local summarization、`RemoteCompactionSupport::V2`；另有可选的后台预压缩 `Feature::AsyncCompaction`。`model_post_turn_compact_threshold_percent` 大于 0、无 pending input 时还可在 turn 结束触发 `CompactionPhase::PostTurn`。[E: codex-rs/core/src/compact.rs:267][E: codex-rs/core/src/compact_remote_v2.rs:182][E: codex-rs/core/src/session/async_compaction.rs:48][E: codex-rs/core/src/session/turn.rs:1118]

## 能回答的问题

- 手动 compact、pre-turn、model downshift、mid-turn、post-turn compact 分别怎么触发？
- compaction 之后 initial context 与 world-state baseline 如何重建？
- TokenBudget、local、remote v2 三条路径的差异是什么？
- AsyncCompaction 后台预压缩在什么条件下启用，结果如何安装？
- remote v2 保留哪些 message，oversized tool output 在哪里裁剪？

## 职责边界

`compact.rs` 负责 local summarization、summary history 构造、user message 截断和 initial context 插入；`compact_token_budget.rs` 负责 TokenBudget reset；`compact_remote_v2.rs` 负责 remote v2 lifecycle 与 retained-message filter；`compact_remote_v2_attempt.rs` 负责 trim、prompt、`CompactionTrigger` 与 stream attempt；`compact_remote_v2_installation.rs` 负责安装结果；`session/compaction_replacement.rs` 负责后台结果对已捕获 prefix 的拼接；`session/async_compaction.rs` 持有投机请求；`tasks/compact.rs` 是手动 compact 的路径选择入口；`session/turn.rs` 触发 auto compact。[E: codex-rs/core/src/compact.rs:99][E: codex-rs/core/src/session/compaction_replacement.rs:44][E: codex-rs/core/src/tasks/compact.rs:34][E: codex-rs/core/src/session/turn.rs:1979]

路径选择不再看 `Feature::RemoteCompactionV2`（`Stage::Removed`），也没有 remote v1。手动与 auto 都是：TokenBudget 开则短路；否则 `RemoteCompactionSupport::V2` 走 remote v2，`Unsupported` 走 local。[E: codex-rs/core/src/tasks/compact.rs:34][E: codex-rs/core/src/tasks/compact.rs:40][E: codex-rs/core/src/session/turn.rs:2032][E: codex-rs/features/src/lib.rs:3117]

## 数据模型

不再有 `InitialContextInjection` 参数：local 与 remote v2 安装 replacement history 时都用 `build_compaction_replacement_history` 重新准备 initial context，插到最后一个真实 user message 或 agent message（或 summary/compaction item）之前，prefix 部分放在最前，并推进 auto-compact window。安装时以 replacement step 的 `TurnContextItem` 作为 `reference_context_item`，同时写入 world-state baseline。[E: codex-rs/core/src/compact.rs:99][E: codex-rs/core/src/compact.rs:121][E: codex-rs/core/src/compact.rs:714][E: codex-rs/core/src/compact_remote_v2_installation.rs:296]

Local `CompactedItem` 保存 `message: summary_text`；remote v2 写空字符串。两者都带 window number/ids。[E: codex-rs/core/src/compact.rs:495][E: codex-rs/core/src/compact_remote_v2_installation.rs:283]

`build_compacted_history` 按 token budget 从最近 user messages 反向挑选并追加 summary，user message 上限 `COMPACT_USER_MESSAGE_MAX_TOKENS`（20_000）；尚未处理的 pending mail 会保留一份。[E: codex-rs/core/src/compact.rs:71][E: codex-rs/core/src/compact.rs:765][E: codex-rs/core/src/compact.rs:446]

## 控制流

1. 手动 compact: `session/handlers.rs::compact` 先中止旧 turn，创建新 turn context 并以 `TurnKind::Compact` 启动 `Session::run_manual_compaction`。[E: codex-rs/core/src/session/handlers.rs:384][E: codex-rs/core/src/session/handlers.rs:427][E: codex-rs/core/src/session/handlers.rs:447]
2. 手动路径先构造新窗口的 world state，再按 TokenBudget / remote v2 / local 分派。[E: codex-rs/core/src/tasks/compact.rs:31][E: codex-rs/core/src/tasks/compact.rs:47][E: codex-rs/core/src/tasks/compact.rs:60]
3. Pre-turn auto compact: `run_pre_sampling_compact` 先尝试 previous-model compact，再取可能就绪的后台结果，并按 token 状态决定 fallback；即将超限的 pending input 可以在记录前触发 `BeforeInput`。[E: codex-rs/core/src/session/turn.rs:1817][E: codex-rs/core/src/session/turn.rs:1824][E: codex-rs/core/src/session/turn.rs:1847]
4. Mid-turn: 仍需 follow-up 且有 `new_context` 请求、token limit reached 或后台结果就绪时 roll over。[E: codex-rs/core/src/session/turn.rs:986][E: codex-rs/core/src/session/turn.rs:1003]
5. Post-turn: 阈值大于 0、无待采样输入、未 cancel，且前台到期或后台结果就绪时以 `CompactionPhase::PostTurn` 运行。[E: codex-rs/core/src/session/turn.rs:1118][E: codex-rs/core/src/session/turn.rs:1130][E: codex-rs/core/src/session/turn.rs:1137]
6. `run_auto_compact` 先检查 inline compaction 是否允许；guardian reviewer 的 pre-turn 另有自己的判断；TokenBudget 开则短路，否则按 `RemoteCompactionSupport` 分派。[E: codex-rs/core/src/session/turn.rs:1990][E: codex-rs/core/src/session/turn.rs:1995][E: codex-rs/core/src/session/turn.rs:2023]

## Async compaction

`Feature::AsyncCompaction`（key 见 features，UnderDevelopment，默认关）要求 auto compaction 开启、未开 TokenBudget、provider 支持 remote v2；`AsyncCompactionRootOnly` 再限制为 root session。后台请求基于捕获的 history prefix；安装前校验 history generation、长度和 auth owner，不匹配则丢弃，匹配则把新 suffix（去掉 reasoning）接在压缩结果之后。[E: codex-rs/features/src/lib.rs:3124][E: codex-rs/core/src/session/async_compaction.rs:48][E: codex-rs/core/src/session/async_compaction.rs:61][E: codex-rs/core/src/session/compaction_replacement.rs:52][E: codex-rs/core/src/session/compaction_replacement.rs:93]

## Local path

Local compaction clone history，用 `for_prompt_annotated` 生成输入走普通 streaming completion；超上下文窗口时删除最早 history item 重试。[E: codex-rs/core/src/compact.rs:325][E: codex-rs/core/src/compact.rs:402]

成功后取 summary（PostTurn 从本次响应取，空则报错；其余取 history 中最后 assistant message），拼上 `SUMMARY_PREFIX`，构建并安装 replacement history，再 `recompute_token_usage`。[E: codex-rs/core/src/compact.rs:430][E: codex-rs/core/src/compact.rs:436][E: codex-rs/core/src/compact.rs:504]

## Remote v2 path

Remote v2 attempt 先用 `trim_function_call_history_to_fit_context_window` 按 `HistoryItemGroup` 裁剪 oversized tool outputs，再 `for_prompt_annotated`，末尾追加 `ResponseItem::CompactionTrigger`，带 model-visible tool specs 与 `parallel_tool_calls: true` 走普通 Responses stream。[E: codex-rs/core/src/compact_remote_v2_attempt.rs:391][E: codex-rs/core/src/compact_remote_v2_attempt.rs:138][E: codex-rs/core/src/compact_remote_v2_attempt.rs:282][E: codex-rs/core/src/compact_remote_v2_attempt.rs:233][E: codex-rs/core/src/compact_remote_history.rs:22]

Stream 完成时要求 exactly one compaction output。[E: codex-rs/core/src/compact_remote_v2.rs:567]

`build_v2_compacted_history` 保留 user 类消息、可选 client-authored developer messages，以及非 descendant 进度、非 `FINAL_ANSWER` 且大小受限的 inter-agent message（Guardian 引用的加密 subagent reply 例外）；受 `RETAINED_MESSAGE_TOKEN_BUDGET`（64_000）限制，再追加 compaction output。[E: codex-rs/core/src/compact_remote_v2.rs:583][E: codex-rs/core/src/compact_remote_v2.rs:668][E: codex-rs/core/src/compact_remote_v2.rs:700][E: codex-rs/core/src/compact_remote_v2.rs:100]

## 设计动机与权衡

统一在安装时重建 initial context，使 pre-turn、手动与 mid-turn 得到同样的 prompt 形状。[E: codex-rs/core/src/compact.rs:99][I]

TokenBudget compact 把“压缩”做成 reset：不调用 summarizer，直接装新窗口，但仍走 compact hooks 与 `ContextCompaction` lifecycle。[E: codex-rs/core/src/compact_token_budget.rs:63][I]

## gotcha

- `CompactedItem.message` 只有 local path 保存 summary text；消费 remote v2 rollout 必须看 `replacement_history`。[E: codex-rs/core/src/compact.rs:495][E: codex-rs/core/src/compact_remote_v2_installation.rs:283]
- `insert_initial_context_before_last_real_user_or_summary` 优先插在最后一个真实 user / agent message 前，没有时回退到 summary/compaction item 或 append。[E: codex-rs/core/src/compact.rs:714]
- `Feature::TokenBudget` 打开时手动和 auto compact 都不走 remote v2 / local summarizer。[E: codex-rs/core/src/tasks/compact.rs:34][E: codex-rs/core/src/session/turn.rs:2023]
- compaction 丢掉的旧窗口细节可由 History notes 扩展回读；那是 backend 私有 store，不是 replacement history。[I]

## Sources

- `codex-rs/core/src/compact.rs`
- `codex-rs/core/src/compact_token_budget.rs`
- `codex-rs/core/src/compact_remote_v2.rs`
- `codex-rs/core/src/compact_remote_v2_attempt.rs`
- `codex-rs/core/src/compact_remote_history.rs`
- `codex-rs/core/src/compact_model_fallback.rs`
- `codex-rs/core/src/tasks/compact.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/core/src/session/async_compaction.rs`
- `codex-rs/core/src/session/compaction_replacement.rs`
- `codex-rs/core/src/compact_remote_v2_installation.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/session/context_window.rs`
- `codex-rs/config/src/config_toml.rs`
- `codex-rs/core/src/lib.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- [Turn 引擎](turn-engine.md) — auto compact 触发点位于 run turn loop。
- [Context manager](context-manager.md) — replacement history 与 `reference_context_item` 的 state 语义。
- [指令/prompt 装配](instruction-assembly.md) — mid-turn compaction 为什么要重新注入 initial context。
- [Session 生命周期](session-lifecycle.md) — `CompactTask` 如何作为 session task 运行。
- [Token budget](token-budget.md) — TokenBudget compact 短路。
- [History notes 扩展](history-notes.md) — compaction 之后如何回读私有 history/notes。
