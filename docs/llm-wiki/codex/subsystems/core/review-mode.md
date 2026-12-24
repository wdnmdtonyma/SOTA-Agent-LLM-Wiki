---
id: subsys.core.review-mode
title: Review mode 与 Guardian review session
kind: subsystem
tier: T2
source: [codex-rs/core/src/session/handlers.rs, codex-rs/core/src/session/review.rs, codex-rs/core/src/tasks/review.rs, codex-rs/core/src/tasks/mod.rs, codex-rs/core/src/session/turn_context.rs, codex-rs/protocol/src/items.rs, codex-rs/protocol/src/legacy_events.rs, codex-rs/protocol/src/review_format.rs, codex-rs/core/src/guardian/review_session.rs, codex-rs/ext/guardian-reviewer/src/outcome.rs, codex-rs/ext/guardian-reviewer/src/pool.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/protocol/src/protocol.rs]
symbols: [start_review, abort_review, spawn_review_thread, ReviewRequest, ReviewOutputEvent, ReviewFinding, EnteredReviewModeItem, ExitedReviewModeItem, EnteredReviewModeEvent, ExitedReviewModeEvent, format_review_findings_block, render_review_output_text]
related: [ref.protocol-op, ref.protocol-event-lifecycle, subsys.core.session-lifecycle, subsys.core.approval-guardian]
evidence: explicit
status: verified
updated: c38deaad74
---

> Review mode 有两条相邻但独立的路径：显式 `Op::Review` dispatch 到 `review(...)`、经 `Session::start_review` 起一个 `TurnKind::Review` turn（已无独立的 `ReviewTask` 类型），并以 canonical `TurnItem` 宣告 enter/exit；legacy `EnteredReviewMode`/`ExitedReviewMode` 由 item 兼容转换 fan out。Guardian review session 则是 approval auto-review path：host adapter 在 `review_session.rs`（已删除 `review_session_factory.rs`），pool/outcome 在 `ext/guardian-reviewer`。[E: codex-rs/protocol/src/protocol.rs:909][E: codex-rs/core/src/session/handlers.rs:1129][E: codex-rs/core/src/tasks/review.rs:34][E: codex-rs/core/src/tasks/review.rs:41][E: codex-rs/core/src/session/review.rs:167][E: codex-rs/core/src/tasks/review.rs:253][E: codex-rs/protocol/src/legacy_events.rs:159][E: codex-rs/core/src/guardian/review_session.rs:129][E: codex-rs/core/src/guardian/review_session.rs:133]

## 能回答的问题

- `Op::Review` 从 protocol 到 session handler 如何进入 review thread？
- review child turn 为什么禁用 web search、spawn/collab features？
- reviewer 输出如何解析成 `ReviewOutputEvent`，失败时如何 fallback？
- `EnteredReviewMode`/`ExitedReviewMode` 的 event payload 是什么？
- Guardian review session 与显式 review mode 有哪些共享概念和边界差异？

## 关键文件

| 文件 | 角色 |
|---|---|
| `codex-rs/protocol/src/items.rs` / `legacy_events.rs` | 定义 canonical review enter/exit `TurnItem`，并在兼容层转换为带 turn/item correlation 的 legacy events。[E: codex-rs/protocol/src/items.rs:88][E: codex-rs/protocol/src/items.rs:89][E: codex-rs/protocol/src/items.rs:298][E: codex-rs/protocol/src/items.rs:305][E: codex-rs/protocol/src/legacy_events.rs:159][E: codex-rs/protocol/src/legacy_events.rs:170] |
| `codex-rs/protocol/src/protocol.rs` | 定义 `Op::Review`、legacy review enter/exit events、`ReviewRequest`、`ReviewOutputEvent`、`ReviewFinding`。[E: codex-rs/protocol/src/protocol.rs:909][E: codex-rs/protocol/src/protocol.rs:1743][E: codex-rs/protocol/src/protocol.rs:1746][E: codex-rs/protocol/src/protocol.rs:4067][E: codex-rs/protocol/src/protocol.rs:4076][E: codex-rs/protocol/src/protocol.rs:4096] |
| `codex-rs/core/src/session/handlers.rs` | submission loop 把 `Op::Review` dispatch 到 `review(...)`。[E: codex-rs/core/src/session/handlers.rs:713][E: codex-rs/core/src/session/handlers.rs:1129][E: codex-rs/core/src/session/handlers.rs:1130] |
| `codex-rs/core/src/session/review.rs` | 构造 review turn context（`TurnContext::for_review`），发送 `EnteredReviewMode`，再调用 `start_review`。[E: codex-rs/core/src/session/review.rs:7][E: codex-rs/core/src/session/review.rs:138][E: codex-rs/core/src/session/review.rs:167][E: codex-rs/core/src/session/review.rs:176] |
| `codex-rs/core/src/tasks/review.rs` | review turn 生命周期、one-shot reviewer child、event filtering、output parsing、exit event。[E: codex-rs/core/src/tasks/review.rs:34][E: codex-rs/core/src/tasks/review.rs:78][E: codex-rs/core/src/tasks/review.rs:129][E: codex-rs/core/src/tasks/review.rs:188][E: codex-rs/core/src/tasks/review.rs:207] |
| `codex-rs/protocol/src/review_format.rs` | 纯文本 rendering，和 session/task 状态机解耦。[E: codex-rs/protocol/src/review_format.rs:23][E: codex-rs/protocol/src/review_format.rs:64] |
| `codex-rs/core/src/guardian/review_session.rs` | Guardian host adapter：`GuardianReviewSession` 实现 `ReviewerSession`，pool 类型是 `ReviewerPool`。[E: codex-rs/core/src/guardian/review_session.rs:129][E: codex-rs/core/src/guardian/review_session.rs:133][E: codex-rs/core/src/guardian/review_session.rs:970] |
| `codex-rs/ext/guardian-reviewer/src/pool.rs` | trunk reuse 与 ephemeral isolated session。[E: codex-rs/ext/guardian-reviewer/src/pool.rs:85][E: codex-rs/ext/guardian-reviewer/src/pool.rs:184][E: codex-rs/ext/guardian-reviewer/src/pool.rs:284] |
| `codex-rs/ext/guardian-reviewer/src/outcome.rs` | `GuardianReviewSessionOutcome` 定义处。[E: codex-rs/ext/guardian-reviewer/src/outcome.rs:82] |

## 数据模型

| 实体 | 当前形态 |
|---|---|
| `ReviewRequest` | 包含 `target` 和可选 `user_facing_hint`。[E: codex-rs/protocol/src/protocol.rs:4067][E: codex-rs/protocol/src/protocol.rs:4068][E: codex-rs/protocol/src/protocol.rs:4071] |
| `ReviewOutputEvent` | 包含 `findings`、`overall_correctness`、`overall_explanation`、`overall_confidence_score`；default 是空 findings/strings 和 0 confidence。[E: codex-rs/protocol/src/protocol.rs:4076][E: codex-rs/protocol/src/protocol.rs:4077][E: codex-rs/protocol/src/protocol.rs:4078][E: codex-rs/protocol/src/protocol.rs:4079][E: codex-rs/protocol/src/protocol.rs:4080][E: codex-rs/protocol/src/protocol.rs:4083][E: codex-rs/protocol/src/protocol.rs:4089] |
| `ReviewFinding` | 结构化 finding 包含 title、body、confidence、priority、code location。[E: codex-rs/protocol/src/protocol.rs:4096][E: codex-rs/protocol/src/protocol.rs:4097][E: codex-rs/protocol/src/protocol.rs:4098][E: codex-rs/protocol/src/protocol.rs:4099][E: codex-rs/protocol/src/protocol.rs:4100][E: codex-rs/protocol/src/protocol.rs:4101] |
| review turn | 不再是零字段 `ReviewTask`：`Session::start_review` 用 `start_command(ctx, TurnKind::Review, ...)` 跑一个闭包，接收单个 `ResolvedUserInput` prompt；abort 路径按 `TurnKind::Review` 调 `abort_review` 补发 exit。[E: codex-rs/core/src/tasks/review.rs:34][E: codex-rs/core/src/tasks/review.rs:37][E: codex-rs/core/src/tasks/review.rs:39][E: codex-rs/core/src/tasks/review.rs:41][E: codex-rs/core/src/tasks/review.rs:74][E: codex-rs/core/src/tasks/mod.rs:761][E: codex-rs/core/src/tasks/mod.rs:1142] |
| `GuardianReviewSessionOutcome` | 定义在 `ext/guardian-reviewer`：`Completed`、`PromptBuildFailed`、`InputBudgetExceeded`、`SessionFailed`、`TimedOut`、`Aborted`、`StaleAuthorization`；core 再 `pub use`。[E: codex-rs/ext/guardian-reviewer/src/outcome.rs:82][E: codex-rs/ext/guardian-reviewer/src/outcome.rs:83][E: codex-rs/ext/guardian-reviewer/src/outcome.rs:84][E: codex-rs/ext/guardian-reviewer/src/outcome.rs:85][E: codex-rs/ext/guardian-reviewer/src/outcome.rs:86][E: codex-rs/ext/guardian-reviewer/src/outcome.rs:91][E: codex-rs/ext/guardian-reviewer/src/outcome.rs:92][E: codex-rs/ext/guardian-reviewer/src/outcome.rs:93][E: codex-rs/core/src/guardian/review_session.rs:109] |

## 显式 review mode 控制流

1. Protocol 入口是 `Op::Review { review_request }`；submission loop 收到后调用 `review(&sess, &config, ...)`。[E: codex-rs/protocol/src/protocol.rs:909][E: codex-rs/core/src/session/handlers.rs:1129][E: codex-rs/core/src/session/handlers.rs:1130]
2. `review(...)` 用 `new_turn_with_default_settings` 创建 turn context、resolve review request，成功后调用 `spawn_review_thread`。[E: codex-rs/core/src/session/handlers.rs:676][E: codex-rs/core/src/session/handlers.rs:683][E: codex-rs/core/src/session/handlers.rs:688][E: codex-rs/core/src/session/handlers.rs:690]
3. `spawn_review_thread` 选择 `review_model`，没有配置时回退 parent model；它为 review 禁用 `Feature::WebSearchRequest`、`WebSearchCached` 和 `Goals`。注释仍提到 view_image，但没有 `Feature::ViewImage` disable 调用。[E: codex-rs/core/src/session/review.rs:14][E: codex-rs/core/src/session/review.rs:17][E: codex-rs/core/src/session/review.rs:32][E: codex-rs/core/src/session/review.rs:33][E: codex-rs/core/src/session/review.rs:34][E: codex-rs/core/src/session/review.rs:35]
4. `TurnContext::for_review` 构造 review turn context，复制 parent 的 environments、network、cwd 和 skills snapshot；token budget 使用 config 中的显式设置，不带入 parent model 的默认值。[E: codex-rs/core/src/session/review.rs:138][E: codex-rs/core/src/session/turn_context.rs:508][E: codex-rs/core/src/session/turn_context.rs:547][E: codex-rs/core/src/session/turn_context.rs:554][E: codex-rs/core/src/session/turn_context.rs:557][E: codex-rs/core/src/session/turn_context.rs:518][E: codex-rs/core/src/session/review.rs:45]
5. review prompt 构造为 `ResolvedUserInput`（Custom target 用普通文本，其余 target 用 `ReviewPrompt`），不进入 parent transcript；session 先 emit `EnteredReviewModeItem` 的 started/completed lifecycle，再调用 `start_review`。[E: codex-rs/core/src/session/review.rs:147][E: codex-rs/core/src/session/review.rs:148][E: codex-rs/core/src/session/review.rs:152][E: codex-rs/core/src/session/review.rs:167][E: codex-rs/core/src/session/review.rs:172][E: codex-rs/core/src/session/review.rs:173][E: codex-rs/core/src/session/review.rs:176][E: codex-rs/core/src/tasks/review.rs:34]
6. review turn 闭包记录 telemetry，启动 child review conversation；若未取消，结束时调用 `exit_review_mode`。[E: codex-rs/core/src/tasks/review.rs:45][E: codex-rs/core/src/tasks/review.rs:50][E: codex-rs/core/src/tasks/review.rs:64][E: codex-rs/core/src/tasks/review.rs:65]
7. `start_review_conversation` 复制 config，禁用 web search、Collab 与 MultiAgentV2，设置 `base_instructions = REVIEW_PROMPT`，并把 approval policy 限制为 `AskForApproval::Never`。[E: codex-rs/core/src/tasks/review.rs:88][E: codex-rs/core/src/tasks/review.rs:94][E: codex-rs/core/src/tasks/review.rs:95][E: codex-rs/core/src/tasks/review.rs:98][E: codex-rs/core/src/tasks/review.rs:100]
8. child reviewer 用 `run_codex_thread_one_shot` 以 `SubAgentSource::Review` 运行。[E: codex-rs/core/src/tasks/review.rs:107][E: codex-rs/core/src/tasks/review.rs:115]
9. `process_review_events` 抑制 assistant item-completed/delta，`TurnComplete.last_agent_message` 作为 review 输出文本，并在同一 turn 内文本匹配时带上该消息的 `file_environment`；`TurnAborted` 返回 None。[E: codex-rs/core/src/tasks/review.rs:129][E: codex-rs/core/src/tasks/review.rs:146][E: codex-rs/core/src/tasks/review.rs:158][E: codex-rs/core/src/tasks/review.rs:159][E: codex-rs/core/src/tasks/review.rs:163][E: codex-rs/core/src/tasks/review.rs:166][E: codex-rs/core/src/tasks/review.rs:170]
10. `parse_review_output_event` 先尝试整段 JSON，再尝试抽取首尾 `{...}`，仍失败则把原文放入 `overall_explanation` fallback。[E: codex-rs/core/src/tasks/review.rs:188][E: codex-rs/core/src/tasks/review.rs:189][E: codex-rs/core/src/tasks/review.rs:192][E: codex-rs/core/src/tasks/review.rs:199]
11. `exit_review_mode` 记录 review rollout message，emit `ExitedReviewModeItem { review_output }` 的 started/completed lifecycle，再输出 assistant message，最后显式 materialize rollout persistence。[E: codex-rs/core/src/tasks/review.rs:237][E: codex-rs/core/src/tasks/review.rs:253][E: codex-rs/core/src/tasks/review.rs:257][E: codex-rs/core/src/tasks/review.rs:258][E: codex-rs/core/src/tasks/review.rs:259][E: codex-rs/core/src/tasks/review.rs:283]

## Guardian review session 对照

- `ReviewerPool` 维护一个 reusable trunk；busy 或不兼容的 trunk 走 isolated ephemeral session。显式 review turn 通过 one-shot child runner 运行，不使用 Guardian pool。[E: codex-rs/ext/guardian-reviewer/src/pool.rs:84][E: codex-rs/ext/guardian-reviewer/src/pool.rs:184][E: codex-rs/ext/guardian-reviewer/src/pool.rs:332][E: codex-rs/core/src/tasks/review.rs:107][I]
- request 要求 fresh session，或 trunk 已取消、context 不匹配、标记了 rollback，且能拿到 review permit 时，pool 处理掉旧 trunk；ephemeral 走 `review_ephemeral`。[E: codex-rs/ext/guardian-reviewer/src/pool.rs:209][E: codex-rs/ext/guardian-reviewer/src/pool.rs:210][E: codex-rs/ext/guardian-reviewer/src/pool.rs:211][E: codex-rs/ext/guardian-reviewer/src/pool.rs:212][E: codex-rs/ext/guardian-reviewer/src/pool.rs:213][E: codex-rs/ext/guardian-reviewer/src/pool.rs:332]
- Guardian reviewer settings 把 approval policy 设为 `AskForApproval::Never`；review turn 带 `final_output_json_schema`。显式 review mode 解析 reviewer 文本，失败则落入 `overall_explanation`。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:106][E: codex-rs/ext/guardian-reviewer/src/settings.rs:125][E: codex-rs/core/src/tasks/review.rs:188][E: codex-rs/core/src/tasks/review.rs:199]

## 输出格式

- `format_review_findings_block` 输出标题、location 和 body；有 selection 时用 checkbox marker，没有 selection 时用简单 bullet。[E: codex-rs/protocol/src/review_format.rs:23][E: codex-rs/protocol/src/review_format.rs:41][E: codex-rs/protocol/src/review_format.rs:43][E: codex-rs/protocol/src/review_format.rs:47][E: codex-rs/protocol/src/review_format.rs:49][E: codex-rs/protocol/src/review_format.rs:52]
- `render_review_output_text` 拼接 overall explanation 和 findings block；两者都空时返回 fallback message。[E: codex-rs/protocol/src/review_format.rs:64][E: codex-rs/protocol/src/review_format.rs:66][E: codex-rs/protocol/src/review_format.rs:70][E: codex-rs/protocol/src/review_format.rs:77][E: codex-rs/protocol/src/review_format.rs:80]

## Gotcha

- `ReviewDecision` 是 approval 决策 enum，不是显式 review mode 的输出格式；显式 review mode 输出是 `ReviewOutputEvent`。[E: codex-rs/protocol/src/protocol.rs:4076][E: codex-rs/protocol/src/protocol.rs:4743][I]
- 显式 review mode 的 child reviewer 不保证输出 structured findings；非 JSON 会变成 `overall_explanation`。[E: codex-rs/core/src/tasks/review.rs:188][E: codex-rs/core/src/tasks/review.rs:199]
- review turns 退出时专门 materialize rollout；这是为了避免 review 输出后没有持久化文件。[E: codex-rs/core/src/tasks/review.rs:283][I]

## Sources

- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/core/src/session/review.rs`
- `codex-rs/core/src/tasks/review.rs`
- `codex-rs/core/src/tasks/mod.rs`
- `codex-rs/core/src/session/turn_context.rs`
- `codex-rs/protocol/src/items.rs`
- `codex-rs/protocol/src/legacy_events.rs`
- `codex-rs/protocol/src/review_format.rs`
- `codex-rs/core/src/guardian/review_session.rs`
- `codex-rs/ext/guardian-reviewer/src/outcome.rs`
- `codex-rs/ext/guardian-reviewer/src/pool.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`
- `codex-rs/protocol/src/protocol.rs`

## 相关

- 索引 id：`ref.protocol-op`
- 索引 id：`ref.protocol-event-lifecycle`
- [Session lifecycle](session-lifecycle.md)
- [Approval Guardian](approval-guardian.md)
