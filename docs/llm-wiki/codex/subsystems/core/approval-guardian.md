---
id: subsys.core.approval-guardian
title: Guardian 自动审批审查
kind: subsystem
tier: T2
source: [codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs, codex-rs/ext/guardian-reviewer/src/reporting.rs, codex-rs/ext/guardian-reviewer/src/review.rs, codex-rs/core/src/tools/approvals.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/guardian/mod.rs, codex-rs/ext/guardian-reviewer/src/approval_request.rs, codex-rs/ext/guardian-reviewer/src/approval_request_json.rs, codex-rs/core/src/guardian_review.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/ext/guardian-reviewer/src/session.rs, codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs, codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs, codex-rs/core/src/guardian/coverage.rs, codex-rs/core/src/guardian/decision.rs, codex-rs/core/src/guardian/review.rs, codex-rs/core/src/guardian/review_request.rs, codex-rs/core/src/guardian/prompt.rs, codex-rs/core/src/guardian/review_session.rs, codex-rs/core/src/guardian/review_session_setup.rs, codex-rs/core/src/guardian/reviewer_config.rs, codex-rs/core/src/guardian/input_budget.rs, codex-rs/core/src/guardian/request_budget.rs, codex-rs/core/src/guardian/tests.rs, codex-rs/core/src/codex_delegate.rs, codex-rs/protocol/src/approvals.rs, codex-rs/ext/guardian-v2/src/lib.rs, codex-rs/guardian-context/src/composition.rs, codex-rs/ext/guardian-reviewer/src/completion.rs]
symbols: [GuardianApprovalRequest, GuardianAssessmentEvent, routes_approval_to_guardian, decide_approval, spawn_approval_decision, GuardianReviewContext, build_guardian_prompt_items, GuardianReviewSessionManager, GuardianReviewSessionOutcome]
related: [subsys.core.approval-policy, subsys.core.approval-guardian-v2, subsys.core.review-mode, subsys.core.instruction-assembly, subsys.core.tool-router]
evidence: explicit
status: verified
updated: c38deaad74
---

> Guardian V1 是 automatic approval reviewer：host 把具体 approval request 交给名为 `guardian` 的子 Codex 审查。routing 由 `codex_guardian_reviewer::routes_approval_policy_to_guardian` 再 export。session failure、parse failure 等按 fail-closed 处理，timeout 返回 `TimedOut`。同步 review policy / retry / approval request 类型 / parsed assessment 在 `ext/guardian-reviewer`；reviewer pool 与 child session 的 spawn 闭包在 `ext/guardian-v2/src/sync_reviewer/mod.rs`，host 侧 session 配置、复用与单次审查执行在 `core/src/guardian/review_session*.rs`。host 还允许扩展挂载 `AttachedReviewer`（权威同步审查）或 `ShadowReviewer`（旁路观察）。Luna 短路径见 [approval-guardian-v2](approval-guardian-v2.md)。[E: codex-rs/core/src/guardian/mod.rs:84][E: codex-rs/core/src/guardian/review.rs:93][E: codex-rs/core/src/guardian/decision.rs:48][E: codex-rs/core/src/guardian/review_session_setup.rs:443][E: codex-rs/core/src/guardian_review.rs:156][E: codex-rs/core/src/guardian_review.rs:127]

## 能回答的问题

- 哪些 approval mode 会路由到 Guardian V1，哪些不会？
- Guardian request enum 覆盖哪些 action 类型？
- extension `decide_approval` 如何在 V1 child session 之前短路？
- Guardian prompt 如何从 parent history、retry reason 和 planned action JSON 构造？
- Guardian trunk session 何时复用，何时 fork ephemeral review？
- V1 reviewer session 如何与 parent extensions（含 Guardian V2）隔离？

## 关键文件

| 文件 | 角色 |
|---|---|
| `codex-rs/core/src/guardian/mod.rs` | reviewer name、timeout re-export、`GuardianReviewContext`。[E: codex-rs/core/src/guardian/mod.rs:110][E: codex-rs/core/src/guardian/mod.rs:85] |
| `codex-rs/ext/guardian-reviewer/src/approval_request.rs` | `GuardianApprovalRequest` enum（core re-export）；action JSON 序列化在同 crate `approval_request_json.rs`。[E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:19][E: codex-rs/core/src/guardian/mod.rs:62] |
| `codex-rs/core/src/guardian/coverage.rs` | request / `ApprovalAction` → `GuardianScope`。[E: codex-rs/core/src/guardian/coverage.rs:7] |
| `codex-rs/core/src/guardian/decision.rs` | `full_access` 计算、extension `decide_approval`、`require_synchronous_review` 强制同步审查。[E: codex-rs/core/src/guardian/decision.rs:48][E: codex-rs/core/src/guardian/decision.rs:157][E: codex-rs/core/src/guardian/decision.rs:167][E: codex-rs/core/src/guardian/decision.rs:259] |
| `codex-rs/core/src/guardian/prompt.rs` | transcript 收集、prompt 组装入口。[E: codex-rs/core/src/guardian/prompt.rs:58][E: codex-rs/core/src/guardian/prompt.rs:134] |
| `codex-rs/core/src/guardian/review.rs` | reviewer 选择、session config、retry 入口；policy routing 与 `is_basic_session_source` 再 export reviewer crate。[E: codex-rs/core/src/guardian/review.rs:116][E: codex-rs/core/src/guardian/review.rs:129][E: codex-rs/core/src/guardian/review.rs:355] |
| `codex-rs/core/src/guardian/review_request.rs` | host `ReviewHost`：assessment event、cancel abort、complete。[E: codex-rs/core/src/guardian/review_request.rs:240] |
| `codex-rs/core/src/guardian/review_session.rs` | `GuardianReviewSession` 上的单次 verdict 执行（`run_sync_verdict`、`submit_turn`）与 follow-up reminder。[E: codex-rs/core/src/guardian/review_session.rs:807][E: codex-rs/core/src/guardian/review_session.rs:933] |
| `codex-rs/core/src/guardian/review_session_setup.rs` | session 准备、共享判定、`run_guardian_review_session`。[E: codex-rs/core/src/guardian/review_session_setup.rs:114][E: codex-rs/core/src/guardian/review_session_setup.rs:443] |
| `codex-rs/core/src/guardian/reviewer_config.rs` | 把 extracted reviewer overrides 落到 host `Config`，并解析 review model。[E: codex-rs/core/src/guardian/reviewer_config.rs:48][E: codex-rs/core/src/guardian/reviewer_config.rs:225] |
| `codex-rs/core/src/guardian/input_budget.rs` / `request_budget.rs` | pending review input 可行性 (`check_pending`) 与 assembled request (`prepare_prompt`) 的 token 预算。[E: codex-rs/core/src/guardian/input_budget.rs:156][E: codex-rs/core/src/guardian/request_budget.rs:58] |
| `codex-rs/core/src/tools/approvals.rs` | central policy stage：hooks 优先，再按 reviewer 选 Guardian 或用户。[E: codex-rs/core/src/tools/approvals.rs:628][E: codex-rs/core/src/tools/approvals.rs:731] |

## 数据模型

| 实体 | 当前形态 |
|---|---|
| `GuardianApprovalRequest` | 变体覆盖 `NativeToolCall`、`ExecCommand`、`WriteStdin`、`ApplyPatch`、`NetworkAccess`、`McpToolCall`、`RequestPermissions`；不再有 `Execve` 变体。[E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:19][E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:20][E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:24][E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:36][E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:49][E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:56][E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:66][E: codex-rs/ext/guardian-reviewer/src/approval_request.rs:82] |
| Action JSON | request 序列化为 tool-specific JSON（`guardian_approval_request_to_json` / `format_guardian_action_pretty`）。[E: codex-rs/ext/guardian-reviewer/src/approval_request_json.rs:118][E: codex-rs/ext/guardian-reviewer/src/approval_request_json.rs:241] |
| `GuardianAssessmentEvent` | protocol event 记录 id、target item、plugin attribution、turn id、start/end time、status、risk、authorization、rationale、decision source、action。[E: codex-rs/protocol/src/approvals.rs:218][E: codex-rs/protocol/src/approvals.rs:232][E: codex-rs/protocol/src/approvals.rs:244][E: codex-rs/protocol/src/approvals.rs:251][E: codex-rs/protocol/src/approvals.rs:269] |
| Denial interrupt | extracted reviewer `ReviewDenials` / circuit breaker 记 consecutive/recent denials，达阈值后 abort 当前 turn。[E: codex-rs/ext/guardian-reviewer/src/review.rs:357][E: codex-rs/ext/guardian-reviewer/src/review.rs:359][E: codex-rs/ext/guardian-reviewer/src/reporting.rs:184][E: codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs:53] |

## 控制流

1. tool runtime 进入中央审批：`PermissionRequest` hooks 先行，hook deny 总是胜出；需要人工 checkpoint 时 hook allow 也不能跳过。随后 `request_reviewer_approval` 在需要人工时走用户，否则先问 `request_guardian_approval`。[E: codex-rs/core/src/tools/approvals.rs:628][E: codex-rs/core/src/tools/approvals.rs:711][E: codex-rs/core/src/tools/approvals.rs:550]
2. `routes_approval_policy_to_guardian` 由 `codex_guardian_reviewer` 拥有，core 只 `pub(crate) use`。[E: codex-rs/core/src/guardian/review.rs:93]
3. `request_guardian_approval` 把 `ApprovalAction` 收成 `ReviewAction`，再 `decide_approval`（现为返回 `BoxFuture` 的同步函数）。注释写明 `None` 走既有用户流，不是隐式 allow。[E: codex-rs/core/src/guardian/decision.rs:48]
4. `decide_approval` 组装 `codex_guardian_reviewer::ReviewRequest`（含 `full_access`、`model_requires_review`、`require_synchronous_review`、`async_enabled=Feature::GuardianV2`、`retried`、`escalated_exec`、可配置的 `guardian_review_timeout`），再 `.decide(&session.services.extensions)`。hook 改写过输入或（非 full access 时）存在 `AttachedReviewer` 时强制同步审查；serving assessment 的授权上下文不完整或与当前授权不一致时也强制同步审查。history reset / cancel 之后强制 `Abort`。[E: codex-rs/core/src/guardian/decision.rs:168][E: codex-rs/core/src/guardian/decision.rs:250][E: codex-rs/core/src/guardian/decision.rs:259][E: codex-rs/core/src/guardian/decision.rs:263]
5. 走同步审查时，host `ReviewHost::prepare` 计算 target item、assessment turn id 与 plugin attribution，`guardian-reviewer` 随后发出起始 `GuardianAssessment` 事件。[E: codex-rs/core/src/guardian/review_request.rs:240][E: codex-rs/core/src/guardian/review_request.rs:252][E: codex-rs/ext/guardian-reviewer/src/review.rs:139]
6. 如果 cancel 已触发，返回 `ReviewDecision::Abort`。[E: codex-rs/core/src/guardian/review_request.rs:266]
7. 正常路径跑 locked-down guardian review session。completed assessment 的 `outcome` 映射为 approved 或 denied；timeout → `TimedOut`，cancel → `Abort`，session/parse/prompt-build failure 与 `StaleAuthorization` → `denied`；`InputBudgetExceeded` 且未 `require_guardian` 时返回 `decision: None`（改走用户审批，不是 Approved）。[E: codex-rs/ext/guardian-reviewer/src/completion.rs:95][E: codex-rs/ext/guardian-reviewer/src/completion.rs:112][E: codex-rs/ext/guardian-reviewer/src/completion.rs:128][E: codex-rs/ext/guardian-reviewer/src/completion.rs:142][E: codex-rs/ext/guardian-reviewer/src/completion.rs:219]
8. terminal 结果写回 assessment event；只有 assessment `outcome` 为 `Deny` 才记入 denial circuit breaker。每 turn 连续 3 次拒绝，或最近 50 次审查中累计 10 次拒绝会中断 turn；cyber 类模型两个阈值都是 1。[E: codex-rs/ext/guardian-reviewer/src/review.rs:358][E: codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs:4][E: codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs:6][E: codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs:7][E: codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs:3][E: codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs:5]

## Prompt 与 session

1. `build_guardian_prompt_items` 收集 parent history 与 planned action，再交给 `codex_guardian_reviewer::compose_guardian_prompt`。follow-up 文案把 transcript 增量标成 evidence，把 pending action 标成 untrusted evidence。[E: codex-rs/core/src/guardian/prompt.rs:58][E: codex-rs/core/src/guardian/prompt.rs:77][E: codex-rs/guardian-context/src/composition.rs:194][E: codex-rs/guardian-context/src/composition.rs:286]
2. transcript 过滤与 per-entry 截断走 `codex-guardian-context` 的 `ContextProfile::synchronous()`。[E: codex-rs/core/src/guardian/prompt.rs:215]
3. `GuardianReviewSessionManager` 是 reviewer pool；`run_guardian_review_session` 实现在 `review_session_setup.rs`。[E: codex-rs/core/src/guardian/review_session_setup.rs:443]
4. Isolated delegate 使用 `empty_extension_registry()`，不继承 parent 的 V2/MCP/skills extensions。reviewer spawn 时显式插入 `SessionIsolation::Isolated`。[E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:96][E: codex-rs/core/src/codex_delegate.rs:99][E: codex-rs/core/src/codex_delegate.rs:100]
5. reviewer Config 分两层收紧：`sync_reviewer::build_reviewer_config` 禁用 `Feature::GuardianV2` 等 feature，core 的 `build_guardian_review_session_config` 再套用 review model、policy prompt 与 live network 配置。[E: codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs:46][E: codex-rs/core/src/guardian/review.rs:172][E: codex-rs/core/src/guardian/reviewer_config.rs:48]
6. review turn 由 reviewer crate 组装：环境权限收到 read-only 上限、`approval_policy=Never`；submit 走 host `ReviewerRuntime::submit_turn`。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:101][E: codex-rs/ext/guardian-reviewer/src/settings.rs:106][E: codex-rs/core/src/guardian/review_session.rs:933]

Guardian reviewer 在 `guardian-reviewer` `reviewer_tool_policy()` 里设 `require_managed_sandbox: true`（以及 `require_unified_exec` 与 allowed-tools 白名单）。planner `add_core_tool_sources` 只认该 flag：turn 或任一 environment 不是 `PermissionProfile::Managed` 时 early-return，**跳过其余 core tools**；（仅有的例外是在检查之前、按条件注册的 `environment_info`）；flag 通过后继续 `add_shell_tools` 等，不是 guardian-only 白名单后 return。MCP 仍在 `add_core_tool_sources` 之后 `append_mcp_tools`。Guardian 工具面另由 reviewer allowed-tools / empty MCP config / `prepare_guardian_prompt` 收紧。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:58][E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:239]

`is_basic_session_source`（定义在 `guardian-reviewer`）识别 guardian reviewer session。[E: codex-rs/ext/guardian-reviewer/src/session.rs:10]

Pending review input 以 `PendingReviewContext` 挂载；`input_budget::check_pending` 做可行性检查，`request_budget::prepare_prompt` 检查 assembled request，`input_budget::finalize` 收尾。[E: codex-rs/core/src/guardian/input_budget.rs:156][E: codex-rs/core/src/guardian/input_budget.rs:270][E: codex-rs/core/src/guardian/request_budget.rs:58]

## 设计动机与权衡

- Guardian V1 使用独立 child Codex 而不是 parent turn 内自评，是为了把审查运行在单独 prompt、read-only permission ceiling 和 `AskForApproval::Never` 下，并切断 parent extensions。[E: codex-rs/core/src/codex_delegate.rs:100][E: codex-rs/ext/guardian-reviewer/src/settings.rs:106][I]
- `full_access` 随 `ReviewRequest` 传给 extension；需要加密审查的 MCP 调用（强制 Guardian 且带 encrypted call）即使 full access 也不按 full access 处理。[E: codex-rs/core/src/guardian/decision.rs:156][E: codex-rs/core/src/guardian/decision.rs:157]
- extension-before-Guardian 让 V2 这类 contributor 能在开 child session 前 claim 低风险动作；host 侧用 `require_synchronous_review` 标记强制同步审查。[E: codex-rs/core/src/guardian/decision.rs:167][E: codex-rs/core/src/guardian/decision.rs:259][I]
- fail-closed 策略让审查失败不会自动放行：`decide_approval` 的 `None` 只表示改走用户流；timeout / cancel / session-parse failure 由 extracted reviewer 映射，不把动作静默放行。[E: codex-rs/core/src/guardian/decision.rs:48][E: codex-rs/ext/guardian-reviewer/src/completion.rs:142][I]

## Gotcha

- routing 实现不在 `review.rs` 函数体，只 re-export `codex_guardian_reviewer::routes_approval_policy_to_guardian`。[E: codex-rs/core/src/guardian/review.rs:93]
- 不要引用已删除的 `guardian/review_session_factory.rs`。
- Guardian transcript 不等于完整 parent rollout；它会按 context profile 和 entry kind 过滤、截断。[E: codex-rs/core/src/guardian/prompt.rs:215]
- deny 决策由 extracted reviewer 编成 `ReviewDecision::denied(...)` 返回给模型。[E: codex-rs/ext/guardian-reviewer/src/completion.rs:142]
- `InputBudgetExceeded` 且未 `require_guardian` 时返回 `decision: None`（用户流），不是 Approved；`require_guardian` 时同一错误仍 fail-closed deny。[E: codex-rs/ext/guardian-reviewer/src/completion.rs:95]
- V1 reviewer 明确 disable `Feature::GuardianV2`，避免 reviewer turn 再套一层 Luna 分类。[E: codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs:46]
- 旧独立 crate `ext/guardian` 已删除。

## Sources

- `codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs`
- `codex-rs/ext/guardian-reviewer/src/reporting.rs`
- `codex-rs/ext/guardian-reviewer/src/review.rs`
- `codex-rs/core/src/tools/approvals.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/guardian/mod.rs`
- `codex-rs/ext/guardian-reviewer/src/approval_request.rs`
- `codex-rs/ext/guardian-reviewer/src/approval_request_json.rs`
- `codex-rs/core/src/guardian_review.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`
- `codex-rs/ext/guardian-reviewer/src/session.rs`
- `codex-rs/ext/guardian-reviewer/src/circuit_breaker.rs`
- `codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs`
- `codex-rs/core/src/guardian/coverage.rs`
- `codex-rs/core/src/guardian/decision.rs`
- `codex-rs/core/src/guardian/review.rs`
- `codex-rs/core/src/guardian/review_request.rs`
- `codex-rs/core/src/guardian/prompt.rs`
- `codex-rs/core/src/guardian/review_session.rs`
- `codex-rs/core/src/guardian/review_session_setup.rs`
- `codex-rs/core/src/guardian/reviewer_config.rs`
- `codex-rs/core/src/guardian/input_budget.rs`
- `codex-rs/core/src/guardian/request_budget.rs`
- `codex-rs/core/src/guardian/tests.rs`
- `codex-rs/core/src/codex_delegate.rs`
- `codex-rs/protocol/src/approvals.rs`
- `codex-rs/ext/guardian-v2/src/lib.rs`
- `codex-rs/guardian-context/src/composition.rs`
- `codex-rs/ext/guardian-reviewer/src/completion.rs`

## 相关

- [Approval policy](approval-policy.md)
- [Guardian V2 风险分类与预审](approval-guardian-v2.md)
- [Review mode](review-mode.md)
- [指令/prompt 装配](instruction-assembly.md)
- [Tool router](tool-router.md)
