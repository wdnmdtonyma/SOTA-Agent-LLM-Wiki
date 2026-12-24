---
id: spine.context-and-compaction
title: Context 与 compaction
kind: flow
tier: T0
source: [codex-rs/core/src/context_manager/history.rs, codex-rs/core/src/context_manager/history_user_authorization.rs, codex-rs/core/src/context_manager/updates.rs, codex-rs/core/src/context/world_state/mod.rs, codex-rs/core/src/session/world_state.rs, codex-rs/core/src/session/multi_agents.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/step_settings.rs, codex-rs/core/src/compact.rs, codex-rs/core/src/session/async_compaction.rs, codex-rs/core/src/compact_token_budget.rs, codex-rs/core/src/compact_remote_v2.rs, codex-rs/core/src/compact_remote_v2_attempt.rs, codex-rs/core/src/compact_remote_history.rs, codex-rs/utils/audio/src/lib.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/models-manager/src/model_info.rs, codex-rs/features/src/lib.rs, codex-rs/config/src/config_toml.rs]
symbols: [run_pre_sampling_compact, run_auto_compact, replace_compacted_history]
related: [spine.turn-end-to-end, spine.sq-eq-architecture, subsys.core.session-lifecycle, subsys.core.compaction, subsys.core.context-manager, subsys.core.history-notes, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: c38deaad74
---

> Context system 用 `ContextManager` 保存 model-visible history、`history_version`、独立的 `user_message_revision`、token info、settings diff baseline 和 world-state baseline；compaction 在 pre-turn、mid-turn 或 post-turn 把历史替换成 compacted history，并把 replacement 通过 rollout 持久化。`Feature::TokenBudget` 打开时 auto compact 走 token-budget 短路，不再走 remote/local summarizer。[E: codex-rs/core/src/context_manager/history.rs:130][E: codex-rs/core/src/context_manager/history.rs:154][E: codex-rs/core/src/session/turn.rs:2015][E: codex-rs/core/src/session/turn.rs:2023][E: codex-rs/core/src/session/mod.rs:5681]

## 能回答的问题

- `ContextManager` 保存哪些 state？`user_message_revision` 和 `history_version` 有何不同？
- history 发送模型前如何 normalize 和按 modality 过滤？
- `reference_context_item` 如何驱动 full context 与 settings diff？
- local / remote / TokenBudget / async compaction 的边界是什么？
- compaction 后 rollout、token usage、pending session start 如何更新？

```mermaid
flowchart TD
    ITEMS["record_conversation_items"] --> CM["ContextManager.items"]
    TURN["TurnContext"] --> BASE["reference_context_item"]
    BASE --> DIFF["full initial context or settings diff"]
    CM --> PROMPT["for_prompt(input_modalities)"]
    PROMPT --> MODEL["model / compact endpoint"]
    MODEL --> TB["compact_token_budget"]
    MODEL --> LOCAL["run_inline_auto_compact_task"]
    MODEL --> REMOTE["remote v2"]
    REMOTE -.-> ASYNC["async speculative compaction (feature-gated)"]
    TB --> REPLACE["replace_compacted_history"]
    LOCAL --> REPLACE
    REMOTE --> REPLACE
    REPLACE --> ROLLOUT["RolloutItem::Compacted / TurnContext"]
```

## 端到端步骤

1. `ContextManager` 的核心 state 包括 `Arc<Vec<ResponseItemEnvelope>>` 的 `items`、`history_version`、**`user_message_revision`**、`token_info`、`guardian_review_mode`、`retained_context`、`rejected_audio_file_ids` 等。`user_message_revision` 独立于 compaction 的 history generation。[E: codex-rs/core/src/context_manager/history.rs:130][E: codex-rs/core/src/context_manager/history.rs:138][E: codex-rs/core/src/context_manager/history.rs:144][E: codex-rs/core/src/context_manager/history.rs:147][E: codex-rs/core/src/context_manager/history.rs:150][E: codex-rs/core/src/context_manager/history.rs:154][E: codex-rs/core/src/context_manager/history.rs:158][E: codex-rs/core/src/context_manager/history.rs:161]
2. `record_items` 与 `record_annotated_items` 都经 `record_item_with_metadata`，其中 `is_api_message` 决定是否入列。truncation 可用 metadata 的 `history_truncation_token_limit`，否则 `with_serialization_allowance(policy)`。用户授权消息会递增 `user_message_revision`。[E: codex-rs/core/src/context_manager/history.rs:796][E: codex-rs/core/src/context_manager/history.rs:802][E: codex-rs/core/src/context_manager/history.rs:808][E: codex-rs/core/src/context_manager/history.rs:828][E: codex-rs/core/src/context_manager/history.rs:902][E: codex-rs/core/src/context_manager/history.rs:908][E: codex-rs/core/src/context_manager/history.rs:922][E: codex-rs/core/src/context_manager/history.rs:924][E: codex-rs/core/src/context_manager/history.rs:935]
3. `for_prompt` 是发送模型前的边界：它走 `for_prompt_annotated`，并经 `normalize_history(input_modalities)` 补齐 call/output 配对、移除孤儿 output、剥离模型不支持的 media。被 Responses 拒绝的 audio file id 只从请求投影里省略。audio token 估计走 `codex_utils_audio`。[E: codex-rs/core/src/context_manager/history.rs:957][E: codex-rs/core/src/context_manager/history.rs:970][E: codex-rs/core/src/context_manager/history.rs:983][E: codex-rs/core/src/context_manager/history.rs:1444][E: codex-rs/core/src/context_manager/history.rs:1448][E: codex-rs/core/src/context_manager/history.rs:1451][E: codex-rs/core/src/context_manager/history.rs:1453][E: codex-rs/core/src/context_manager/history.rs:147][E: codex-rs/core/src/context_manager/history.rs:76]
4. regular turn 开头，`run_turn` 先跑 `run_pre_sampling_compact`（在 context updates / user input **之前**，失败时仍记录输入），再记录 context updates。baseline 为空时 build full initial context；否则生成 diff，并在 `TurnContextItem` 变化时追加 extension contributions。[E: codex-rs/core/src/session/turn.rs:354][E: codex-rs/core/src/session/turn.rs:365][E: codex-rs/core/src/session/turn.rs:474][E: codex-rs/core/src/session/mod.rs:6435][E: codex-rs/core/src/session/mod.rs:6541][E: codex-rs/core/src/session/mod.rs:6542][E: codex-rs/core/src/session/mod.rs:6076]
5. model instructions、context-window guidance、permissions、collaboration、realtime、environment、extension state 与 multi-agent policy 都由 `build_world_state_for_step` 组装成 typed sections。personality **不是** world-state section：world-state 用 `render_model_instructions(model_info)` 填 `ModelInstructionsState`。`Personality::None` opt-out 由 models-manager 在解析 catalog 时 `strip_personality_section`。[E: codex-rs/core/src/session/world_state.rs:149][E: codex-rs/core/src/session/world_state.rs:172][E: codex-rs/core/src/session/world_state.rs:221][E: codex-rs/prompts/src/model_instructions.rs:8][E: codex-rs/models-manager/src/model_info.rs:50][E: codex-rs/models-manager/src/model_info.rs:56][E: codex-rs/models-manager/src/model_info.rs:62]
6. `record_step_context` 按需持久化 `RolloutItem::WorldState` 和 `RolloutItem::TurnContext`（需要 checkpoint 时附带 settings 事件），并更新 in-memory baseline。[E: codex-rs/core/src/session/mod.rs:6563][E: codex-rs/core/src/session/mod.rs:6573][E: codex-rs/core/src/session/mod.rs:6584][E: codex-rs/core/src/session/mod.rs:6586]
7. `run_pre_sampling_compact` 在 sampling 前检查 token status：待记录输入会顶到上限时用 `CompactionFallback::BeforeInput`（`UserPromptSubmit` hook 为 Sync 时除外），已到上限用 `Foreground`，否则 `Skip`；非 `Skip` 或已有后台压缩候选时以 `CompactionPhase::PreTurn` 调 `run_auto_compact`。[E: codex-rs/core/src/session/turn.rs:1817][E: codex-rs/core/src/session/turn.rs:1837][E: codex-rs/core/src/session/turn.rs:1838][E: codex-rs/core/src/session/turn.rs:1845][E: codex-rs/core/src/session/turn.rs:1847][E: codex-rs/core/src/session/turn.rs:1848][E: codex-rs/core/src/session/turn.rs:1849][E: codex-rs/core/src/session/turn.rs:1851][E: codex-rs/core/src/session/turn.rs:1853][E: codex-rs/core/src/session/turn.rs:1864]
8. sampling 后（且允许 auto compaction），存在 `new_context` 请求（需仍有 follow-up 或 worker self-stop），或仍需 follow-up 且（token limit reached 或已有后台候选）时，`run_turn` 以 `CompactionPhase::MidTurn` 压缩。[E: codex-rs/core/src/session/turn.rs:985][E: codex-rs/core/src/session/turn.rs:986][E: codex-rs/core/src/session/turn.rs:988][E: codex-rs/core/src/session/turn.rs:989][E: codex-rs/core/src/session/turn.rs:1002][E: codex-rs/core/src/session/turn.rs:1003][E: codex-rs/core/src/session/turn.rs:1009]
9. `run_auto_compact` 先建 replacement world state；`Feature::TokenBudget` 开则调用 `compact_token_budget::run_inline_auto_compact_task` 并返回。否则按 provider `RemoteCompactionSupport::V2` 走 remote v2，`Unsupported` 走 local。不再有 remote v1。[E: codex-rs/core/src/session/turn.rs:1979][E: codex-rs/core/src/session/turn.rs:1999][E: codex-rs/core/src/session/turn.rs:2000][E: codex-rs/core/src/session/turn.rs:2015][E: codex-rs/core/src/session/turn.rs:2023][E: codex-rs/core/src/session/turn.rs:2032][E: codex-rs/core/src/session/turn.rs:2033][E: codex-rs/core/src/session/turn.rs:2063]
9b. turn 结束后若自动摘要可用、`model_post_turn_compact_threshold_percent > 0` 且无待采样输入，并且达到 turn-end 阈值或已有后台候选，则以 `CompactionPhase::PostTurn` 压缩；失败保留已完成的回答。[E: codex-rs/core/src/session/turn.rs:1117][E: codex-rs/core/src/session/turn.rs:1118][E: codex-rs/core/src/session/turn.rs:1119][E: codex-rs/core/src/session/turn.rs:1127][E: codex-rs/core/src/session/turn.rs:1130][E: codex-rs/core/src/session/turn.rs:1137][E: codex-rs/core/src/session/turn.rs:1167][E: codex-rs/config/src/config_toml.rs:202]
10. local auto compact 构造 compact prompt，调用 `run_compact_task_inner`；inner 克隆 history，用普通 stream 生成 summary；context window exceeded 时移除最老 item 后重试。[E: codex-rs/core/src/compact.rs:137][E: codex-rs/core/src/compact.rs:267][E: codex-rs/core/src/compact.rs:325][E: codex-rs/core/src/compact.rs:396][E: codex-rs/core/src/compact.rs:402]
11. local compaction 用 summary 和 user messages 构造 replacement history，再由 `build_compaction_replacement_history` 把 initial context 插到最后一个真实 user 或 summary 前（pre-turn / mid-turn 共用；旧的 `InitialContextInjection` 枚举已移除）。[E: codex-rs/core/src/compact.rs:438][E: codex-rs/core/src/compact.rs:477][E: codex-rs/core/src/compact.rs:99][E: codex-rs/core/src/compact.rs:126]
11b. **async speculative compaction**（新增，`session/async_compaction.rs`）：`Feature::AsyncCompaction` 默认关闭、UnderDevelopment；只在允许 auto compaction、provider 支持 remote v2、且未开 `TokenBudget` 时启用，`AsyncCompactionRootOnly` 可限制为 root agent。后台请求在 checkpoint 处轮询（`take_ready`），或在压缩到期时等待。[E: codex-rs/core/src/session/async_compaction.rs:26][E: codex-rs/core/src/session/async_compaction.rs:50][E: codex-rs/core/src/session/async_compaction.rs:51][E: codex-rs/core/src/session/async_compaction.rs:52][E: codex-rs/core/src/session/async_compaction.rs:54][E: codex-rs/core/src/session/async_compaction.rs:57][E: codex-rs/core/src/session/async_compaction.rs:163][E: codex-rs/features/src/lib.rs:3122][E: codex-rs/features/src/lib.rs:3125][E: codex-rs/features/src/lib.rs:3126]
12. remote v2 attempt 在 `compact_remote_v2_attempt.rs`：先用 `trim_function_call_history_to_fit_context_window` 截短 oversize tool outputs，再用 `history.for_prompt_annotated` 和 model-visible specs 构造 prompt，末尾 append `CompactionTrigger`，走普通 Responses stream。[E: codex-rs/core/src/compact_remote_v2_attempt.rs:112][E: codex-rs/core/src/compact_remote_v2_attempt.rs:138][E: codex-rs/core/src/compact_remote_v2_attempt.rs:231][E: codex-rs/core/src/compact_remote_v2_attempt.rs:282][E: codex-rs/core/src/compact_remote_history.rs:112]
13. `replace_compacted_history` 先补缺失 item id，再替换 in-memory history（`HistoryReplacement::Compaction`），持久化 `RolloutItem::Compacted`、`WorldState`、`TurnContext` 与 settings 事件，并 queue `SessionStartSource::Compact`。[E: codex-rs/core/src/session/mod.rs:5681][E: codex-rs/core/src/session/mod.rs:5799][E: codex-rs/core/src/session/mod.rs:5830][E: codex-rs/core/src/session/mod.rs:5876][E: codex-rs/core/src/session/mod.rs:5877][E: codex-rs/core/src/session/mod.rs:5878][E: codex-rs/core/src/session/mod.rs:5880][E: codex-rs/core/src/session/mod.rs:5885]
14. compaction 完成后 local path 调用 `recompute_token_usage`。[E: codex-rs/core/src/compact.rs:504]

## 关键决策点

- `reference_context_item` 是 context diff baseline；baseline 为空意味着下一次 regular turn 要 full reinject context。[E: codex-rs/core/src/session/mod.rs:6541][E: codex-rs/core/src/context_manager/history.rs:177]
- personality 不再有 world-state section；model 切换时注入的是 `ModelInstructionsState` 里已解析好的 template，`Feature::Personality` 仍在。[E: codex-rs/core/src/context/world_state/mod.rs:12][E: codex-rs/core/src/session/world_state.rs:221][E: codex-rs/features/src/lib.rs:599][E: codex-rs/features/src/lib.rs:3012]
- pre-turn 与 mid-turn 的区别现在体现在 `CompactionPhase` 和传入的 step context 上：pre-turn 为压缩单独 capture 一个 `StepContext`。[E: codex-rs/core/src/session/turn.rs:1855][E: codex-rs/core/src/session/turn.rs:1856][E: codex-rs/core/src/session/turn.rs:1860][E: codex-rs/core/src/session/turn.rs:1864][E: codex-rs/core/src/session/turn.rs:1009]
- `replace_annotated` 会递增 `user_message_revision`；`replace_compacted` 只在 guardian review 从 Legacy 升级为 ThreadOwned 时递增。[E: codex-rs/core/src/context_manager/history.rs:1130][E: codex-rs/core/src/context_manager/history.rs:1136][E: codex-rs/core/src/context_manager/history.rs:1158][E: codex-rs/core/src/context_manager/history.rs:1161][E: codex-rs/core/src/context_manager/history.rs:1163]
- `is_api_message` 含 `AdditionalTools`；`CompactionTrigger` 与 `Other` 不记入 history。[E: codex-rs/core/src/context_manager/history.rs:1537][E: codex-rs/core/src/context_manager/history.rs:1551][E: codex-rs/core/src/context_manager/history.rs:1552]
- TokenBudget compact 跳过模型/server summarization，改为 `start_new_context_window`，但仍走 compact hooks 与 `ContextCompaction` turn item。[E: codex-rs/core/src/compact_token_budget.rs:47][E: codex-rs/core/src/compact_token_budget.rs:54][E: codex-rs/core/src/compact_token_budget.rs:63][E: codex-rs/core/src/compact_token_budget.rs:65][E: codex-rs/core/src/compact_token_budget.rs:68][E: codex-rs/core/src/session/mod.rs:6362][E: codex-rs/core/src/session/mod.rs:6391]
- audio token 估计在 `utils/audio`，`ContextManager` 通过 `codex_utils_audio` 消费它。[E: codex-rs/core/src/context_manager/history.rs:75][E: codex-rs/core/src/context_manager/history.rs:76][E: codex-rs/utils/audio/src/lib.rs:225]
- compaction 截断后的旧窗口细节，可由 History notes 扩展经 backend `history`/`notes` 回读；那是另一份 private store，不是 `ContextManager.items`。

## 深挖入口

- `spine.turn-end-to-end` 说明 context update 与 sampling 的顺序。
- `subsys.core.session-lifecycle` 展开 rollout replay、resume、rollback 与 history version。
- `subsys.core.compaction` 展开三条 compact 实现与 TokenBudget 短路。
- `subsys.core.history-notes` 说明 compaction 之后如何回读私有 history/notes。
- `ref.protocol-event-lifecycle` 列出 context compaction 和 token usage events。

## Sources

- codex-rs/core/src/context_manager/history.rs
- codex-rs/core/src/context_manager/history_user_authorization.rs
- codex-rs/core/src/context_manager/updates.rs
- codex-rs/core/src/context/world_state/mod.rs
- codex-rs/core/src/session/world_state.rs
- codex-rs/core/src/session/multi_agents.rs
- codex-rs/core/src/session/mod.rs
- codex-rs/core/src/session/turn.rs
- codex-rs/core/src/session/step_settings.rs
- codex-rs/core/src/compact.rs
- codex-rs/core/src/session/async_compaction.rs
- codex-rs/core/src/compact_token_budget.rs
- codex-rs/core/src/compact_remote_v2.rs
- codex-rs/core/src/compact_remote_v2_attempt.rs
- codex-rs/core/src/compact_remote_history.rs
- codex-rs/utils/audio/src/lib.rs
- codex-rs/protocol/src/openai_models.rs
- codex-rs/models-manager/src/model_info.rs
- codex-rs/features/src/lib.rs
- codex-rs/config/src/config_toml.rs

## 相关

- [一次 turn 端到端](turn-end-to-end.md)
- [SQ/EQ 双队列架构](sq-eq-architecture.md)
- [core session lifecycle](../subsystems/core/session-lifecycle.md)
- [历史压缩与 compaction](../subsystems/core/compaction.md)
- [Context manager](../subsystems/core/context-manager.md)
- [History notes 扩展](../subsystems/core/history-notes.md)
- 索引 id：`ref.protocol-event-lifecycle`
