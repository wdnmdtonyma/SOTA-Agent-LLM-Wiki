---
id: subsys.core.rollout-budget
title: Rollout budget
kind: subsystem
tier: T2
source: [codex-rs/core/src/rollout_budget.rs, codex-rs/core/src/session/rollout_budget.rs, codex-rs/core/src/rollout_budget/work_gate.rs, codex-rs/core/src/agent/control/runtime.rs, codex-rs/core/src/agent/control/budget.rs, codex-rs/core/src/context/rollout_budget.rs, codex-rs/core/src/tasks/compact.rs, codex-rs/core/src/tools/registry.rs, codex-rs/core/src/agent/control.rs, codex-rs/core/src/thread_manager.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/compact.rs, codex-rs/core/src/compact_remote_v2.rs, codex-rs/core/src/config/mod.rs, codex-rs/features/src/lib.rs, codex-rs/features/src/feature_configs.rs, codex-rs/codex-api/src/sse/responses.rs, codex-rs/protocol/src/protocol.rs]
symbols: [RolloutBudget, RolloutBudgetReminder, RolloutBudgetConfig, RolloutWorkGate, ThreadBudgetPolicy, LocalAgentRuntime::rollout_budget, Session::record_rollout_budget_usage, maybe_record_reminder]
related: [subsys.config-auth.features-system, subsys.providers.sse-streaming, subsys.core.token-budget, subsys.core.context-manager, spine.trace-subagent]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Rollout budget 是一个 root thread 与其全部 subagents 共享的 inference accounting 上限。记账优先使用 provider 的 `codex_rollout_budget_units`，否则用 token 加权值，再叠加 hook 附加费用；超过上限后关闭共享 work gate，阻止开始新工作。它不是 context-window token budget，也不是 `rollout/compress` RPC。[E: codex-rs/core/src/rollout_budget.rs:117][E: codex-rs/core/src/rollout_budget.rs:128][E: codex-rs/core/src/rollout_budget.rs:136][E: codex-rs/core/src/rollout_budget.rs:141][E: codex-rs/core/src/rollout_budget.rs:162][E: codex-rs/core/src/rollout_budget/work_gate.rs:24]

## 能回答的问题

- budget 为什么能覆盖 root agent 与所有 subagents？
- provider units、本地 weighted-token fallback 与 hook 费用如何合成？
- reminder 如何按 thread/window 去重？
- 预算耗尽后在哪些入口被拒绝？
- host runtime 与本地 controller 谁拥有记账？

## Config 与 feature gate

`RolloutBudget` 是 under-development、default-off feature。[E: codex-rs/features/src/lib.rs:2921][E: codex-rs/features/src/lib.rs:2924][E: codex-rs/features/src/lib.rs:2925] TOML 字段是 `enforce_limit`、`limit_tokens` 或 `limit_budget`、`reminder_at_context_start`、`reminder_at_remaining_tokens` 与两个 weight。[E: codex-rs/features/src/feature_configs.rs:573][E: codex-rs/features/src/feature_configs.rs:576][E: codex-rs/features/src/feature_configs.rs:583][E: codex-rs/features/src/feature_configs.rs:588][E: codex-rs/features/src/feature_configs.rs:592][E: codex-rs/features/src/feature_configs.rs:595][E: codex-rs/features/src/feature_configs.rs:598][E: codex-rs/features/src/feature_configs.rs:601]

`limit_tokens` 与 `limit_budget` 不能同时设置；feature 开启时二者必须有一个，allowance 必须为有限正数，且 reminder thresholds 必填、为正并低于 allowance。`enforce_limit` 与 `reminder_at_context_start` 默认 true，weights 默认 1.0 且须有限非负。校验失败阻断 config resolve。[E: codex-rs/core/src/config/mod.rs:3325][E: codex-rs/core/src/config/mod.rs:3334][E: codex-rs/core/src/config/mod.rs:3347][E: codex-rs/core/src/config/mod.rs:3353][E: codex-rs/core/src/config/mod.rs:3358][E: codex-rs/core/src/config/mod.rs:3371][E: codex-rs/core/src/config/mod.rs:3377][E: codex-rs/core/src/config/mod.rs:3388]

## Accounting data source

Responses SSE 把 optional `codex_rollout_budget_units` 解析进 `TokenUsage`；该字段跳过 serialization、JSON schema 和 TypeScript export。[E: codex-rs/codex-api/src/sse/responses.rs:137][E: codex-rs/codex-api/src/sse/responses.rs:153][E: codex-rs/protocol/src/protocol.rs:2677][E: codex-rs/protocol/src/protocol.rs:2678][E: codex-rs/protocol/src/protocol.rs:2679][E: codex-rs/protocol/src/protocol.rs:2680]

`record_usage` 的费用是 `provider_units + hook_units`。有 provider units 时直接使用（NaN/Infinity/负数是 fatal）；否则用 `output_tokens * sampling_weight + non_cached_input * prefill_weight`，没有 usage 时为 0。累加溢出会报错且不改变已入账余额。`enforce_limit` 为真且总额超过 allowance（恰好花完仍允许）时调用 `stop_new_work`；`record_usage` 本身返回 `Ok`。[E: codex-rs/core/src/rollout_budget.rs:119][E: codex-rs/core/src/rollout_budget.rs:124][E: codex-rs/core/src/rollout_budget.rs:127][E: codex-rs/core/src/rollout_budget.rs:128][E: codex-rs/core/src/rollout_budget.rs:136][E: codex-rs/core/src/rollout_budget.rs:141][E: codex-rs/core/src/rollout_budget.rs:149][E: codex-rs/core/src/rollout_budget.rs:160][E: codex-rs/core/src/rollout_budget.rs:162][E: codex-rs/core/src/rollout_budget.rs:163]

session 侧的 hook 费用带 invalid price 时报 `UsageAccountingFailed`。[E: codex-rs/core/src/session/rollout_budget.rs:145][E: codex-rs/core/src/session/rollout_budget.rs:148]

## Root-tree sharing 与记账归属

`LocalAgentRuntime` 持有 `Arc<RolloutBudget>`，root 按 effective config 构造 agent control 时 configure 它，无 config 的 control 不配置。[E: codex-rs/core/src/agent/control/runtime.rs:233][E: codex-rs/core/src/agent/control/runtime.rs:271][E: codex-rs/core/src/agent/control/runtime.rs:272][E: codex-rs/core/src/thread_manager.rs:2284][E: codex-rs/core/src/agent/control.rs:130]

`AgentRuntimeServices::Controller` 时由本地 `agent_control` 记账；`Host` 时改由 host 的 `usage_accounting.report_usage` 决定 `Continue`/`Exhausted`/`ExhaustedForTurn`，且不注入原生 reminder。`Exhausted` 关闭共享 work gate，`ExhaustedForTurn` 返回 `SessionBudgetExceeded`。[E: codex-rs/core/src/session/rollout_budget.rs:20][E: codex-rs/core/src/session/rollout_budget.rs:178][E: codex-rs/core/src/session/rollout_budget.rs:201][E: codex-rs/core/src/session/rollout_budget.rs:204][E: codex-rs/core/src/agent/control/budget.rs:17]

## 耗尽后的执行点

work gate 是一次性 `OnceLock`，关闭后 `check_start` 返回 `SessionBudgetExceeded`，也不再接收 turn input。[E: codex-rs/core/src/rollout_budget/work_gate.rs:13][E: codex-rs/core/src/rollout_budget/work_gate.rs:16][E: codex-rs/core/src/rollout_budget/work_gate.rs:24][E: codex-rs/core/src/rollout_budget/work_gate.rs:26][E: codex-rs/core/src/rollout_budget/work_gate.rs:31] 手动 compaction task 启动前检查预算，compaction 结束时 `finish_compaction` 再检查；工具调用经 `tool_start_denial` 以 "rollout budget exhausted" 拒绝。[E: codex-rs/core/src/tasks/compact.rs:26][E: codex-rs/core/src/compact.rs:251][E: codex-rs/core/src/compact_remote_v2.rs:275][E: codex-rs/core/src/session/rollout_budget.rs:92][E: codex-rs/core/src/session/rollout_budget.rs:93][E: codex-rs/core/src/tools/registry.rs:1026]

普通 sampling 与 remote compaction 的 usage 走同一个 `record_rollout_budget_usage`。[E: codex-rs/core/src/session/mod.rs:6812][E: codex-rs/core/src/compact_remote_v2.rs:486][E: codex-rs/core/src/compact_remote_v2.rs:551]

## Reminder delivery

delivery state 按 `ThreadId` 保存 `(window_id, reminder_index)`。仅当跨过了比上次更高的 threshold，或 `reminder_at_context_start` 开启且是新 window 时才产生 reminder。fragment 写入 history 后才 mark delivered。[E: codex-rs/core/src/rollout_budget.rs:175][E: codex-rs/core/src/rollout_budget.rs:182][E: codex-rs/core/src/rollout_budget.rs:183][E: codex-rs/core/src/rollout_budget.rs:184][E: codex-rs/core/src/rollout_budget.rs:186][E: codex-rs/core/src/rollout_budget.rs:202][E: codex-rs/core/src/session/rollout_budget.rs:32][E: codex-rs/core/src/session/rollout_budget.rs:38]

reminder 是 developer role 的 `<rollout_budget>` fragment，报告剩余 weighted tokens。[E: codex-rs/core/src/context/rollout_budget.rs:48][E: codex-rs/core/src/context/rollout_budget.rs:56][E: codex-rs/core/src/context/rollout_budget.rs:62] Turn loop 在 sampling 前尝试注入。[E: codex-rs/core/src/session/turn.rs:773]

## Gotchas

- Provider units 一旦存在就取代 local weights，但 hook units 仍叠加。[E: codex-rs/core/src/rollout_budget.rs:117][E: codex-rs/core/src/rollout_budget.rs:136]
- 已入账金额没有退还/回滚路径；gate 关闭后不会重新打开。[E: codex-rs/core/src/rollout_budget.rs:157][E: codex-rs/core/src/rollout_budget/work_gate.rs:17]
- 该 feature 的 scope 是 root agent tree；per-model context rollover 由 `subsys.core.token-budget` 负责。[I]

## Sources

- `codex-rs/core/src/rollout_budget.rs`
- `codex-rs/core/src/session/rollout_budget.rs`
- `codex-rs/core/src/rollout_budget/work_gate.rs`
- `codex-rs/core/src/agent/control/runtime.rs`
- `codex-rs/core/src/agent/control/budget.rs`
- `codex-rs/core/src/context/rollout_budget.rs`
- `codex-rs/core/src/tasks/compact.rs`
- `codex-rs/core/src/tools/registry.rs`
- `codex-rs/core/src/agent/control.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/compact.rs`
- `codex-rs/core/src/compact_remote_v2.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/features/src/feature_configs.rs`
- `codex-rs/codex-api/src/sse/responses.rs`
- `codex-rs/protocol/src/protocol.rs`

## 相关

- [SSE streaming](../providers/sse-streaming.md)
- [Token budget](token-budget.md)
- [Feature 系统](../config-auth/features-system.md)
