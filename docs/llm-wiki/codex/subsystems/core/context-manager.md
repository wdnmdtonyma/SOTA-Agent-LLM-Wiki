---
id: subsys.core.context-manager
title: Context manager
kind: subsystem
tier: T2
source: [codex-rs/core/src/context_manager/mod.rs, codex-rs/core/src/context_manager/history.rs, codex-rs/core/src/context_manager/normalize.rs, codex-rs/core/src/context_manager/updates.rs, codex-rs/utils/audio/src/lib.rs, codex-rs/core/src/context/world_state/mod.rs, codex-rs/core/src/context/world_state/multi_agent_mode.rs, codex-rs/core/src/context/world_state/tools.rs, codex-rs/core/src/session/world_state.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/state/session.rs]
symbols: [ContextManager, ContextManager::record_items, ContextManager::for_prompt, ContextManager::replace_annotated, ContextManager::replace_compacted, ContextManager::normalize_history, Session::record_step_context, user_message_revision]
related: [spine.context-and-compaction, subsys.core.turn-engine, subsys.core.instruction-assembly, subsys.core.compaction, subsys.core.memory, subsys.core.history-notes]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `ContextManager` 保存 ordered `ResponseItemEnvelope`（`Arc` 共享直到突变）、`history_version`、`reset_version`、独立 `user_message_revision`、`guardian_review_mode` / `guardian_review_context_revision`、retained context、token info、`reference_context_item` 和 `world_state_baseline`。`record_items` 只收 API-visible items；`for_prompt` 在送模型前 normalize。[E: codex-rs/core/src/context_manager/history.rs:130][E: codex-rs/core/src/context_manager/history.rs:154][E: codex-rs/core/src/context_manager/history.rs:158][E: codex-rs/core/src/context_manager/history.rs:177]

## 能回答的问题

- session history、token info 和 context diff baseline 存在哪里？
- `record_items` 与 `for_prompt` 分别执行哪些过滤、截断和 normalize？
- `user_message_revision` 何时递增？compaction 会不会改它？
- 缺失 tool output 或 orphan output 如何在 prompt 前修复？
- `reference_context_item` 如何决定 full initial context 与 settings diff？
- rollback/compaction 如何替换 history 并更新 baseline？

## 职责边界

`ContextManager` 只管理 history materialization、rewrites、token estimate 和 prompt 前 normalization；model sampling、tool execution、event emission 由 turn/session/tool 子系统负责。[E: codex-rs/core/src/context_manager/history.rs:796][E: codex-rs/core/src/context_manager/history.rs:957][I]

`SessionState` 把 `ContextManager` 作为 session-scoped `history` 字段；session 通过 `record_conversation_items` 写 history/rollout/raw items，turn engine 经 `clone_history().await` 快照后 `for_prompt(...)` 取 prompt input（现为 async，需要 attachment store）。[E: codex-rs/core/src/state/session.rs:92][E: codex-rs/core/src/session/mod.rs:4571][E: codex-rs/core/src/context_manager/history.rs:957]

## 关键 crate/文件

- `codex-rs/core/src/context_manager/history.rs`: `ContextManager` fields、record/for_prompt、`replace_annotated` / `replace_compacted`、token usage/estimate 和 normalize glue。[E: codex-rs/core/src/context_manager/history.rs:1130][E: codex-rs/core/src/context_manager/history.rs:1153]
- 同目录另有 `sampling.rs`、`media_availability.rs`、`history_rejected_audio.rs`、`history_user_authorization.rs` 辅助模块。[I]
- `codex-rs/core/src/context_manager/normalize.rs`: missing output insertion、orphan output removal、corresponding call/output removal、unsupported media stripping。[E: codex-rs/core/src/context_manager/normalize.rs:93][E: codex-rs/core/src/context_manager/normalize.rs:261]
- `codex-rs/utils/audio/src/lib.rs`: 校验/规范化 message 与 tool-output audio data URL；token estimate 优先用解码时长。[E: codex-rs/utils/audio/src/lib.rs:225]
- `codex-rs/core/src/context_manager/updates.rs`: 只提供 developer/user message builder 与按 role 合并 contextual fragments 的 helper。[E: codex-rs/core/src/context_manager/updates.rs:9]
- `codex-rs/core/src/session/world_state.rs`: 每 step 聚合 realtime、permissions、collaboration、environment、agents/apps/plugins 与 extension-contributed typed sections。[E: codex-rs/core/src/session/world_state.rs:428]
- `codex-rs/core/src/session/mod.rs`: runtime baseline path `record_step_context`、compaction 后的 history replacement `replace_compacted_history`。[E: codex-rs/core/src/session/mod.rs:6444][E: codex-rs/core/src/session/mod.rs:5690]

## 数据模型

`ContextManager` 字段含 `items`、`review_history`、`retained_context`、`rejected_audio_file_ids`、`guardian_review_mode`、`history_version`、`reset_version`、`user_message_revision`、`guardian_review_context_revision`、`token_info`、`reference_context_item` 等。[E: codex-rs/core/src/context_manager/history.rs:138][E: codex-rs/core/src/context_manager/history.rs:140][E: codex-rs/core/src/context_manager/history.rs:154][E: codex-rs/core/src/context_manager/history.rs:158]

`reference_context_item` 是 turn-context 变化的 optional baseline：缺失时 `record_step_context` 发布 full initial context；已有 baseline 时 world-state 先做 typed diff，若 `TurnContextItem` 变化再追加 extension turn-context contributions。rollback trimming 可以清空 baseline 以强制下次 full reinjection。[E: codex-rs/core/src/context_manager/history.rs:177][E: codex-rs/core/src/session/mod.rs:6454][E: codex-rs/core/src/session/mod.rs:6553][E: codex-rs/core/src/context_manager/history.rs:1514]

`is_api_message` 过滤决定哪些 item 进入 history：保留非 system message、agent messages、calls、outputs、reasoning、web/image calls 和 compaction items，丢弃 `CompactionTrigger` 等。[E: codex-rs/core/src/context_manager/history.rs:1531]

`user_message_revision` 独立于 history generation：记录用户授权消息、`replace_annotated`（reset/用户改写）时递增；`replace_compacted` bump `history_version` 并清空 world-state baseline，仅当它把 guardian review mode 从 Legacy 提升为 ThreadOwned 时才额外递增该 revision。[E: codex-rs/core/src/context_manager/history.rs:1136][E: codex-rs/core/src/context_manager/history.rs:1130][E: codex-rs/core/src/context_manager/history.rs:1158]

## Typed World State 新增 sections

`MultiAgentModeState` 的 section id 是 `multi_agent_mode`。它保存每个 step 的 effective multi-agent mode；custom hint 在进入 snapshot 前按 400 tokens 截断。相同 mode 与 usage hint 不重发；从 `Proactive` 退回无显式配置时会渲染 `ExplicitRequestOnly`。[E: codex-rs/core/src/context/world_state/multi_agent_mode.rs:17][E: codex-rs/core/src/context/world_state/multi_agent_mode.rs:82][E: codex-rs/core/src/context/world_state/multi_agent_mode.rs:89]

`ToolsState`（section id `tools`）汇总 deferred tool namespaces：description 最多 250 chars，整个 fragment 最多 4 KiB，超限时可只列名字（1 KiB 上限）。另有 `TopLevelToolsState` 跟踪 top-level tools。[E: codex-rs/core/src/context/world_state/tools.rs:30][E: codex-rs/core/src/context/world_state/tools.rs:31][E: codex-rs/core/src/context/world_state/tools.rs:32][E: codex-rs/core/src/session/world_state.rs:282]

tools section 仅在 `DeferredToolWorldState` feature 开启时加入；extension contributors 的 sections 随后异步聚合，multi-agent section 最后按 effective mode 加入，并可 `with_usage_hint`。[E: codex-rs/core/src/session/world_state.rs:565][E: codex-rs/core/src/session/world_state.rs:618]

## 控制流

1. `SessionState` 构造时创建 `ContextManager` 并存进 `history`。[E: codex-rs/core/src/state/session.rs:92][E: codex-rs/core/src/state/session.rs:143]
2. `record_conversation_items` 经 `prepare_conversation_items_for_history` 做 media preparation 和 id 分配，再写 history/rollout 并发送 raw items。[E: codex-rs/core/src/session/mod.rs:4571][E: codex-rs/core/src/session/mod.rs:4474]
3. `ContextManager::record_items` 迭代 incoming items，跳过非 API messages，按 truncation policy 处理保留项，push 进 `items`。[E: codex-rs/core/src/context_manager/history.rs:796][E: codex-rs/core/src/context_manager/history.rs:908]
4. `record_item_with_metadata` 截断 `FunctionCallOutput` / `CustomToolCallOutput`（已应用 tool audio budget 的除外）：metadata override 优先，否则给 policy 加 serialization allowance。[E: codex-rs/core/src/context_manager/history.rs:918][E: codex-rs/core/src/context_manager/history.rs:924]
5. `for_prompt` 消费 cloned `ContextManager`，调用 `for_prompt_annotated`：`normalize_history`、把无法解析的 media file 替换为占位、投影被拒绝的 audio file，再剥掉 envelope。[E: codex-rs/core/src/context_manager/history.rs:957][E: codex-rs/core/src/context_manager/history.rs:976][E: codex-rs/core/src/context_manager/history.rs:983]
6. `normalize_history` 调用 `ensure_call_outputs_present`、`remove_orphan_outputs`，再按模型 modality 剥离不支持的 media。[E: codex-rs/core/src/context_manager/history.rs:1444][E: codex-rs/core/src/context_manager/history.rs:1453]
7. `ensure_call_outputs_present` 为缺失输出的 call 补 synthetic output；fork/恢复时可能尚未完成的继承 call 另有处理。[E: codex-rs/core/src/context_manager/normalize.rs:93][E: codex-rs/core/src/context_manager/normalize.rs:98]
8. `remove_first_item` 删除最老 item，再调用 `normalize::remove_corresponding_for`，并清空 `world_state_baseline`。[E: codex-rs/core/src/context_manager/history.rs:1110]
9. `replace_annotated` 整体换 history：重置 retained context、递增 `user_message_revision` 与 `history_version`/`reset_version`。session-level `replace_compacted_history` 走 `replace_compacted`，并写 compacted rollout item 与 turn context。[E: codex-rs/core/src/context_manager/history.rs:1130][E: codex-rs/core/src/context_manager/history.rs:1153][E: codex-rs/core/src/session/mod.rs:5690]
10. `record_step_context` 在无 baseline 时发布 full initial context，否则用 `render_step_world_state` 得到 diff fragments 并按 role 合并；只有 `TurnContextItem` 变化时才追加 extension turn-context contributions。[E: codex-rs/core/src/session/mod.rs:6444][E: codex-rs/core/src/session/mod.rs:6470]
11. rollback 用 `drop_last_n_user_turns` 选 cut index，再 `trim_pre_turn_context_updates`；若被裁掉的 developer message 是 mixed initial-context bundle，baseline 被清空。[E: codex-rs/core/src/context_manager/history.rs:1478]

## Token 与 image estimate

在 durable history boundary，session 先对 media 做 copy-on-write preparation，只改将进入 in-memory/model history 的副本。audio 经 `codex_utils_audio::prepare_response_items`（别名 `prepare_audio_response_items`）处理。[E: codex-rs/core/src/session/mod.rs:213][E: codex-rs/core/src/session/mod.rs:2331]

audio token estimate 优先用解码时长，按 `10` tokens/second 向上取整；解不出时长才回退近似估计。[E: codex-rs/utils/audio/src/lib.rs:44][E: codex-rs/utils/audio/src/lib.rs:231]

## 设计动机与权衡

History normalization 发生在 prompt materialization 时，而不是每次 record。这让 live stream 可以暂时包含不完整的 call/output pair，同时在下一次模型请求前修好它们。[E: codex-rs/core/src/context_manager/history.rs:796][E: codex-rs/core/src/context_manager/history.rs:975][I]

`user_message_revision` 把“用户授权边界”和“history 换代”拆开：普通 compaction 可以换 history 而不假装用户发了新消息。[E: codex-rs/core/src/context_manager/history.rs:1153][I]

`reference_context_item` 避免每个 regular turn 都 reinject full initial context；rollback 在裁掉 mixed initial-context bundle 时故意清空它，宁可 full reinjection 也不对不可重建的 baseline 做 diff。[E: codex-rs/core/src/session/mod.rs:6550][E: codex-rs/core/src/context_manager/history.rs:1514][I]

## gotcha

- `raw_items()` 与 `for_prompt()` 是不同表面：`raw_items()` 返回存储项，`for_prompt()` 消费 snapshot 并 normalize。[E: codex-rs/core/src/context_manager/history.rs:1000][E: codex-rs/core/src/context_manager/history.rs:957]
- `CompactionTrigger` 不记为 API message。[E: codex-rs/core/src/context_manager/history.rs:1531]
- compaction 走 `replace_compacted`，通常不递增 `user_message_revision`（guardian review mode 提升例外）；用户改写/reset 走 `replace_annotated`。[E: codex-rs/core/src/context_manager/history.rs:1158]
- 这不是 History notes 扩展的 backend history/notes store；后者是 private model-only 回读面。

## Sources

- `codex-rs/core/src/context_manager/mod.rs`
- `codex-rs/core/src/context_manager/history.rs`
- `codex-rs/core/src/context_manager/normalize.rs`
- `codex-rs/core/src/context_manager/updates.rs`
- `codex-rs/utils/audio/src/lib.rs`
- `codex-rs/core/src/context/world_state/mod.rs`
- `codex-rs/core/src/context/world_state/multi_agent_mode.rs`
- `codex-rs/core/src/context/world_state/tools.rs`
- `codex-rs/core/src/session/world_state.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/state/session.rs`

## 相关

- [Context and compaction](../../spine/context-and-compaction.md) — T0 history/compaction 图解。
- [指令/prompt 装配](instruction-assembly.md) — initial context 和 settings diff 的 fragment 来源。
- [Compaction](compaction.md) — replacement history 如何更新 `ContextManager`。
- [长期 Memory](memory.md) — `memory_summary.md` 长期记忆，不是 in-memory history。
- [History notes 扩展](history-notes.md) — backend 私有 history/notes 回读。
