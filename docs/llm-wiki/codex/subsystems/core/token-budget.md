---
id: subsys.core.token-budget
title: Token budget
kind: subsystem
tier: T2
source: [codex-rs/core/src/session/token_budget.rs, codex-rs/core/src/session/context_window.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/turn_context.rs, codex-rs/core/src/session/world_state.rs, codex-rs/core/src/state/auto_compact_window.rs, codex-rs/core/src/state/session.rs, codex-rs/core/src/context/world_state/context_window_guidance.rs, codex-rs/core/src/config/mod.rs, codex-rs/features/src/lib.rs, codex-rs/features/src/feature_configs.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/account.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_usage.rs, codex-rs/app-server/src/request_processors/account_processor.rs, codex-rs/backend-client/src/client/thread_usage.rs, codex-rs/tui/src/chatwidget/thread_usage.rs]
symbols: [TokenBudgetConfig, has_explicit_settings, resolve_token_budget, ContextWindowGuidanceState, maybe_record, ThreadUsage, token-budget::GetAccountTokenUsageParams]
related: [subsys.config-auth.features-system, config.model-provider, subsys.providers.model-catalog, subsys.core.rollout-budget, subsys.core.context-manager, subsys.core.compaction, rpc.thread-methods]
evidence: explicit
status: verified
updated: c38deaad74
---

> Token budget 管理当前模型 context window 临近 rollover 时的 guidance、reminder 和 auto-compact fallback。它按每个 turn 选中的 model/config 生效；它不是 root agent tree 的累计 inference quota。[E: codex-rs/core/src/session/token_budget.rs:90][E: codex-rs/core/src/session/token_budget.rs:178][E: codex-rs/core/src/session/turn_context.rs:1255][E: codex-rs/core/src/session/context_window.rs:143]

## 能回答的问题

- user config 与 model catalog defaults 谁优先？
- model switch 为什么会切换 token-budget defaults？
- reminder 与 fallback prompt 分别在何时注入？
- fallback buffer 如何改变 auto-compaction threshold？
- context-window guidance 为什么不会每 step 重复发给模型？
- `account/usage/read` 怎样读取单 thread 的估算用量？

## Config 与 model defaults

`TokenBudget` 是 under-development、default-off feature。Structured config 包含 reminder threshold/template、guidance message、auto-compact fallback prompt、fallback buffer，以及是否暴露 history/notes extension。[E: codex-rs/features/src/lib.rs:2907][E: codex-rs/features/src/feature_configs.rs:533][E: codex-rs/features/src/feature_configs.rs:538][E: codex-rs/features/src/feature_configs.rs:545][E: codex-rs/features/src/feature_configs.rs:550][E: codex-rs/features/src/feature_configs.rs:554][E: codex-rs/features/src/feature_configs.rs:558][E: codex-rs/features/src/feature_configs.rs:562]

Model catalog 可在 `ModelMessages.token_budget` 携带同一组 model-owned defaults（`ModelTokenBudgetConfig`）。[E: codex-rs/protocol/src/openai_models.rs:681][E: codex-rs/protocol/src/openai_models.rs:947]

config 解析分两层。第一层：`model_defaults` 在 catalog 标记 `enabled` 且用户没有任何 `token_budget` 配置时给出默认值，`apply_model_defaults` 据此打开 feature 并写入占位 config（prompt 留到每个 turn 再解析）。[E: codex-rs/core/src/session/token_budget.rs:143][E: codex-rs/core/src/session/token_budget.rs:162] 第二层：`resolve_token_budget` 在允许用 model defaults 时复制并校验 catalog 值，校验失败 warning 后回退用户配置。`has_explicit_settings` 判断用户是否写过除 `enabled`、`use_history_notes_extension`、`context_window_as_tool_output` 以外的偏好。当启用了 history notes extension 且模型声明 `history_notes_api_version = "harness_v1"` 时，`context_window_as_tool_output` 被置 true。[E: codex-rs/core/src/session/token_budget.rs:66][E: codex-rs/core/src/session/token_budget.rs:75][E: codex-rs/core/src/session/token_budget.rs:90][E: codex-rs/core/src/session/token_budget.rs:106][E: codex-rs/core/src/session/token_budget.rs:109]

`TurnContext` 构造时保存 `configured_token_budget` 与 `use_model_token_budget_defaults`（非 `SessionIsolation::Explicit`、feature 开、notes 未被 tool_registry 关闭、且无 explicit settings），再对当前 `model_info` 调用 `resolve_token_budget`，因此每次 model switch 都重新解析当前模型 metadata。isolation 为 Explicit 时会先清掉 guidance、reminder template 与 fallback 设置。[E: codex-rs/core/src/session/turn_context.rs:1237][E: codex-rs/core/src/session/turn_context.rs:1240][E: codex-rs/core/src/session/turn_context.rs:1246][E: codex-rs/core/src/session/turn_context.rs:1255][E: codex-rs/core/src/session/turn_context.rs:1326]

`Feature::ContextManagement` 另有一条实验路径：ChatGPT 登录且套餐为 Plus/Pro/ProLite/ProMax、模型 `supports_experimental_context`、provider 走 Codex backend 时，session 会打开 TokenBudget 并置 `use_history_notes_extension`。[E: codex-rs/core/src/session/token_budget.rs:15][E: codex-rs/core/src/session/token_budget.rs:25][E: codex-rs/core/src/session/token_budget.rs:31][E: codex-rs/core/src/session/token_budget.rs:62]

## Reminder 与 fallback

sampling 完成后，只有 `auto_compaction_enabled` 时 turn loop 才把 base/unbuffered remaining tokens 交给 `maybe_record`。若低于 reminder threshold，session 通过 auto-compact-window claim state 保证一个 context window 只注入一次 reminder fragment，并用 `{n_remaining}` 渲染当前剩余 token；window advance 会重置该 claim。[E: codex-rs/core/src/session/turn.rs:990][E: codex-rs/core/src/session/turn.rs:992][E: codex-rs/core/src/session/token_budget.rs:195][E: codex-rs/core/src/session/token_budget.rs:201][E: codex-rs/core/src/state/auto_compact_window.rs:74][E: codex-rs/core/src/state/auto_compact_window.rs:77][E: codex-rs/core/src/state/auto_compact_window.rs:82][E: codex-rs/core/src/state/session.rs:373]

Fallback buffer 只有配置了 fallback prompt 才预留，并加到 auto-compaction scope limit；模型 full context window 仍是不可越过的 hard cap。`model_post_turn_compact_threshold_percent` 另算 `turn_end_compaction_threshold_reached`（percent>0 且 active tokens 达到 usable window 的该百分比，或已撞 token limit）；它属于 turn-end compaction，不是 TokenBudget reminder。[E: codex-rs/core/src/session/context_window.rs:144][E: codex-rs/core/src/session/context_window.rs:167][E: codex-rs/core/src/session/context_window.rs:170][E: codex-rs/core/src/session/context_window.rs:171]

只有没有立即 rollover、也尚未撞到 hard/buffered limit，且 base remaining 正好为 0 时，fallback prompt 才可能通过 per-window one-shot claim 写入 history；window advance 会重置该 claim。它为 compaction threshold 后的 note-taking 留出一次 developer-message sampling 机会。[E: codex-rs/core/src/session/turn.rs:986][E: codex-rs/core/src/session/turn.rs:991][E: codex-rs/core/src/session/token_budget.rs:218][E: codex-rs/core/src/session/token_budget.rs:221][E: codex-rs/core/src/session/token_budget.rs:225][E: codex-rs/core/src/state/auto_compact_window.rs:78][E: codex-rs/core/src/state/auto_compact_window.rs:86][E: codex-rs/core/src/state/session.rs:377]

## World-state guidance

`ContextWindowGuidanceState` 总会 `add_section`：guidance 来自 step 的 token-budget config，经 `token_budget_enabled()` 过滤；当 catalog defaults 生效且 `tool_registry.history = false` 时也被过滤掉（catalog 的恢复指引假定有 History 访问）。过滤后传入 `None`，section 仍插入但消息为空。[E: codex-rs/core/src/session/world_state.rs:317][E: codex-rs/core/src/session/world_state.rs:321][E: codex-rs/core/src/session/world_state.rs:324][E: codex-rs/core/src/session/world_state.rs:327]

该 section id 是 `context_window_guidance`，以 developer-role contextual fragment 输出；和 previous snapshot 完全相同时 `render_diff` 返回 `None`，只在首次出现或 guidance 内容改变时重新注入。[E: codex-rs/core/src/context/world_state/context_window_guidance.rs:31][E: codex-rs/core/src/context/world_state/context_window_guidance.rs:50][E: codex-rs/core/src/context/world_state/context_window_guidance.rs:54]

## Thread usage 读取面

`account/usage/read` 带 `thread_id` 时不读 account-wide profile，而是 60s timeout 调 backend `get_thread_usage`。403/404 返回 `thread_usage: None` 而不是失败；其它错误才是 internal error。此时 `summary` 与 `daily_usage_buckets` 为空。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1556][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:498][E: codex-rs/app-server/src/request_processors/account_processor.rs:47][E: codex-rs/app-server/src/request_processors/account_processor.rs:1384][E: codex-rs/app-server/src/request_processors/account_processor.rs:1416][E: codex-rs/app-server/src/request_processors/account_processor.rs:1426]

`ThreadUsage` 含 `estimated_usage_credits_micros`、optional USD micros，以及按 model/effort/speed 分组的 token 分解。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_usage.rs:11][E: codex-rs/backend-client/src/client/thread_usage.rs:30]

Backend 路径：Codex API 用 `/api/codex/usage/thread_usage/query`，ChatGPT API 用 `/wham/usage/thread_usage/query`。请求体是单个 `thread_ids`；响应必须包含所请求 thread，否则 client 报错。[E: codex-rs/backend-client/src/client/thread_usage.rs:116][E: codex-rs/backend-client/src/client/thread_usage.rs:59][E: codex-rs/backend-client/src/client/thread_usage.rs:66]

TUI `ThreadUsageState` 在 turn 结束后按 15/60/120s 再拉 settlement，失败按 5/15/60s 有限重试；`Disabled` 会停后续请求。[E: codex-rs/tui/src/chatwidget/thread_usage.rs:19][E: codex-rs/tui/src/chatwidget/thread_usage.rs:22][E: codex-rs/tui/src/chatwidget/thread_usage.rs:27][E: codex-rs/tui/src/chatwidget/thread_usage.rs:97][E: codex-rs/tui/src/chatwidget/thread_usage.rs:219]

这是 account/billing 估算，不是 `TokenBudget` feature 的 context-window reminder。[I]

## Gotchas

- 在 `[features.token_budget]` 里只写 `enabled`、`use_history_notes_extension` 或 `context_window_as_tool_output` 不算 explicit settings，所以每个 turn 的 model defaults 仍可应用；其它 key 会阻止 model override。[E: codex-rs/core/src/session/token_budget.rs:66][E: codex-rs/core/src/session/token_budget.rs:77]
- fallback buffer 不增加模型 hard context window，只延后 auto-compaction scope threshold。[E: codex-rs/core/src/session/context_window.rs:144][E: codex-rs/core/src/session/context_window.rs:161][E: codex-rs/core/src/session/context_window.rs:167]
- Token budget 是 per-model/per-window guidance 与 rollover behavior；累计 root/subagent inference accounting 由 `subsys.core.rollout-budget` 负责。[I]

## Sources

- `codex-rs/core/src/session/token_budget.rs`
- `codex-rs/core/src/session/context_window.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/session/turn_context.rs`
- `codex-rs/core/src/session/world_state.rs`
- `codex-rs/core/src/state/auto_compact_window.rs`
- `codex-rs/core/src/state/session.rs`
- `codex-rs/core/src/context/world_state/context_window_guidance.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/features/src/feature_configs.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/account.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_usage.rs`
- `codex-rs/app-server/src/request_processors/account_processor.rs`
- `codex-rs/backend-client/src/client/thread_usage.rs`
- `codex-rs/tui/src/chatwidget/thread_usage.rs`

## 相关

- [Rollout budget](rollout-budget.md)
- [Model catalog](../providers/model-catalog.md)
- [Feature 系统](../config-auth/features-system.md)
- [thread 方法](../../surface/app-server/thread-methods.md)
