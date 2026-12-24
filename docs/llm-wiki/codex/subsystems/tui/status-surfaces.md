---
id: subsys.tui.status-surfaces
title: Status Surfaces
kind: subsystem
tier: T2
source: [codex-rs/tui/src/status/card.rs, codex-rs/tui/src/chatwidget/status_controls.rs, codex-rs/tui/src/chatwidget/status_view.rs, codex-rs/tui/src/subscription.rs, codex-rs/tui/src/status/rate_limits.rs, codex-rs/tui/src/status/helpers.rs, codex-rs/tui/src/status/thread_usage.rs, codex-rs/tui/src/chatwidget/status_surfaces.rs, codex-rs/tui/src/chatwidget/thread_usage.rs, codex-rs/tui/src/chatwidget/usage.rs, codex-rs/tui/src/chatwidget/reset_credits.rs, codex-rs/tui/src/chatwidget/goal_menu.rs, codex-rs/tui/src/goal_display.rs, codex-rs/tui/src/bottom_pane/mod.rs, codex-rs/tui/src/chatwidget.rs, codex-rs/tui/src/chatwidget/rate_limits.rs, codex-rs/tui/src/chatwidget/backend_banners.rs, codex-rs/protocol/src/account.rs]
symbols: [StatusReport, StatusView, StatusRateLimitData, RateLimitSnapshotDisplay, StatusThreadUsage, plan_type_display_name, goal_status_label, ChatWidget::status_surface_selections, ChatWidget::open_usage_menu, ResetCreditOption, reset_credit_options, BottomPane::set_task_running, RateLimitWarningState, BackendBannerState]
related: [subsys.tui.chatwidget, subsys.tui.bottom-pane, subsys.config-auth.features-system]
evidence: explicit
status: verified
updated: c38deaad74
---

> Status surfaces 包括 `/status` bottom-pane view、running-task inline status、status line/terminal title selections、rate-limit display shaping 和 demand-driven thread usage。这些状态横跨 `status/*`、`chatwidget/status_controls.rs`、`chatwidget/status_view.rs`、`chatwidget/status_surfaces.rs`、`chatwidget/thread_usage.rs`、`BottomPane` 和 `ChatWidget`。[E: codex-rs/tui/src/chatwidget/status_controls.rs:221][E: codex-rs/tui/src/chatwidget/status_controls.rs:292][E: codex-rs/tui/src/chatwidget/status_surfaces.rs:111][E: codex-rs/tui/src/chatwidget/thread_usage.rs:40][E: codex-rs/tui/src/bottom_pane/mod.rs:1614][E: codex-rs/tui/src/chatwidget.rs:884]

## 能回答的问题

- `/status` view 保存哪些 display state、分几个 tab？
- thread usage 如何异步写回已打开的 `/status` view？
- rate-limit snapshot 如何被转换成 display-friendly rows？
- threshold warning 与 backend `rate_limit_upsell` banner 怎样分层？
- status line 和 terminal title 的 invalid items 如何 warning？
- running-task status indicator 属于 bottom pane 还是 ChatWidget？

## Status Report 与 View

`ChatWidget::show_status` 构造一个 `Arc<StatusReport>`，先关掉旧的 status view，再用它创建 `StatusView` 并压入 bottom pane；`/status` 不再往 history 里插入 card。ChatWidget 只用 `Weak` 引用跟踪当前 report 和等待 quota 的 report。[E: codex-rs/tui/src/chatwidget/status_controls.rs:221][E: codex-rs/tui/src/chatwidget/status_controls.rs:257][E: codex-rs/tui/src/chatwidget/status_controls.rs:292][E: codex-rs/tui/src/chatwidget.rs:638][E: codex-rs/tui/src/chatwidget.rs:639]

view 分 `Overview`、`Configuration`、`Session` 三个 tab；同一份 report 还能按 full report 布局输出全部行，`copy_text` 用它实现 "copy all"。[E: codex-rs/tui/src/status/card.rs:722][E: codex-rs/tui/src/status/card.rs:724][E: codex-rs/tui/src/status/card.rs:728][E: codex-rs/tui/src/status/card.rs:98][E: codex-rs/tui/src/chatwidget/status_view.rs:289]

`StatusReport` 保存 model details、directory、permissions、agent summary、collaboration mode、provider、remote connection、ChatGPT quota 标志、thread/session/fork data、token usage、rate-limit state（含 account）和 thread usage。[E: codex-rs/tui/src/status/card.rs:143][E: codex-rs/tui/src/status/card.rs:148][E: codex-rs/tui/src/status/card.rs:152][E: codex-rs/tui/src/status/card.rs:153][E: codex-rs/tui/src/status/card.rs:157][E: codex-rs/tui/src/status/card.rs:158][E: codex-rs/tui/src/status/card.rs:159]

异步结果写回同一个 report：`finish_rate_limit_refresh` 按条数选择 single/many compose path，并用 `quota_plan` 覆盖 ChatGPT account 的 plan label；`set_thread_usage` 写进 `StatusThreadUsage`。`usage_url` 只在使用 ChatGPT quota 且 member usage 未被隐藏时给出。[E: codex-rs/tui/src/status/card.rs:112][E: codex-rs/tui/src/status/card.rs:78][E: codex-rs/tui/src/status/card.rs:133][E: codex-rs/tui/src/status/card.rs:93]

## Thread usage

`StatusThreadUsage` 保存 estimate 与 plan type。`/status` 打开时 `ChatWidget::request_thread_usage_for_status` 为 report 预留 label 宽度、写入已有 estimate 并发起请求；estimate 到达后 view 渲染 `Thread usage` 行（credits / 可选 USD）以及 Models / Reasoning / Speed / billed tokens 分组。[E: codex-rs/tui/src/status/thread_usage.rs:46][E: codex-rs/tui/src/status/thread_usage.rs:63][E: codex-rs/tui/src/status/thread_usage.rs:101][E: codex-rs/tui/src/status/thread_usage.rs:135][E: codex-rs/tui/src/status/thread_usage.rs:136][E: codex-rs/tui/src/chatwidget/thread_usage.rs:162][E: codex-rs/tui/src/chatwidget/thread_usage.rs:175][E: codex-rs/tui/src/chatwidget/thread_usage.rs:176]

status line / terminal title 一侧只有选了 `ThreadCredits` 或 `EstimatedThreadCost` 才会主动 request。请求可用的前提是 Codex backend auth、feature 未被禁用、有 thread id、plan 支持 thread usage 且 member usage 未隐藏。`reserve_thread_usage_label_width` 只预留宽度，避免后续 rows 把已有内容挤偏；它不会画 loading placeholder。[E: codex-rs/tui/src/chatwidget/thread_usage.rs:393][E: codex-rs/tui/src/chatwidget/thread_usage.rs:409][E: codex-rs/tui/src/chatwidget/thread_usage.rs:410][E: codex-rs/tui/src/chatwidget/thread_usage.rs:380][E: codex-rs/tui/src/chatwidget/thread_usage.rs:384][E: codex-rs/tui/src/chatwidget/thread_usage.rs:385][E: codex-rs/tui/src/status/thread_usage.rs:58][E: codex-rs/tui/src/status/thread_usage.rs:72]

turn 结束后 ChatWidget 按 15s/60s/120s 再结算；临时失败按 5s/15s/60s 重试。resume replay 的 turn completion 不会启动 settlement。[E: codex-rs/tui/src/chatwidget/thread_usage.rs:22][E: codex-rs/tui/src/chatwidget/thread_usage.rs:27][E: codex-rs/tui/src/chatwidget/thread_usage.rs:97][E: codex-rs/tui/src/chatwidget/thread_usage.rs:98]

## User-Facing Labels

plan label 不是 protocol variant 的直接 title-case，而由 `SubscriptionDisplay::Status` 查表：`Pro` 显示为 `Pro 200`，`ProLite` 为 `Pro 100`，`ProMax` 为 `Pro 500`，`Team` 与 `SelfServeBusinessUsageBased` 为 `Business`，`Business` 为 `Enterprise`，`SelfServeBusinessProLite` 为 `Business Premium`，`EnterpriseCbpAutomation` 为 `Enterprise (Automation)`。[E: codex-rs/tui/src/status/helpers.rs:100][E: codex-rs/tui/src/status/helpers.rs:101][E: codex-rs/tui/src/subscription.rs:17][E: codex-rs/tui/src/subscription.rs:18][E: codex-rs/tui/src/subscription.rs:19][E: codex-rs/tui/src/subscription.rs:20][E: codex-rs/tui/src/subscription.rs:21][E: codex-rs/tui/src/subscription.rs:22][E: codex-rs/tui/src/subscription.rs:26]

goal protocol status 仍是 `Blocked`，但两处 TUI label 都显式显示为 `stalled`：history/status display 使用 `ThreadGoalStatus`，goal menu 使用 `AppThreadGoalStatus`。[E: codex-rs/tui/src/goal_display.rs:33][E: codex-rs/tui/src/goal_display.rs:37][E: codex-rs/tui/src/chatwidget/goal_menu.rs:122][E: codex-rs/tui/src/chatwidget/goal_menu.rs:126]

## Rate-Limit Display

display model 包括 `StatusRateLimitRow`、`StatusRateLimitValue::{Window, Text}`、`StatusRateLimitData::{Available, Stale, Unavailable, Missing}`，stale threshold 是 15 分钟。[E: codex-rs/tui/src/status/rate_limits.rs:31][E: codex-rs/tui/src/status/rate_limits.rs:41][E: codex-rs/tui/src/status/rate_limits.rs:58][E: codex-rs/tui/src/status/rate_limits.rs:70]

`RateLimitWarningState` 在 primary/secondary 用量跨过 **50/75/90/95%** 时各发一条 “Heads up … Run /status” history warning；任一窗口到 100% 则不再发这些 threshold warning。90% 以上且当前 quota provider 是 OpenAI 时还可弹出切到 Luna (`NUDGE_MODEL_SLUG`) 的 switch prompt（view id `rate-limit-switch-prompt`），但 **已有 applicable backend banner 时不弹**。若弹过之后账户用量回落到阈值以下，prompt 进入 5 秒倒计时的 "Recovering" 状态后自动关闭。[E: codex-rs/tui/src/chatwidget/rate_limits.rs:18][E: codex-rs/tui/src/chatwidget/rate_limits.rs:21][E: codex-rs/tui/src/chatwidget/rate_limits.rs:51][E: codex-rs/tui/src/chatwidget/rate_limits.rs:77][E: codex-rs/tui/src/chatwidget/rate_limits.rs:19][E: codex-rs/tui/src/chatwidget/rate_limits.rs:476][E: codex-rs/tui/src/chatwidget/rate_limits.rs:612][E: codex-rs/tui/src/chatwidget/rate_limits.rs:431][E: codex-rs/tui/src/chatwidget/rate_limits.rs:435]

account rate limit 的刷新间隔随已用百分比收紧：>=99% 为 5 秒，>=90% 为 15 秒，>=75% 为 30 秒，否则 60 秒；provider 来源固定 60 秒。[E: codex-rs/tui/src/chatwidget/rate_limits.rs:274][E: codex-rs/tui/src/chatwidget/rate_limits.rs:278][E: codex-rs/tui/src/chatwidget/rate_limits.rs:293][E: codex-rs/tui/src/chatwidget/rate_limits.rs:295][E: codex-rs/tui/src/chatwidget/rate_limits.rs:297][E: codex-rs/tui/src/chatwidget/rate_limits.rs:300]

`update_backend_banner` 从 `GetAccountRateLimitsResponse` 解析 banner。`has_applicable_backend_banner` 在 presented 且未 dismiss 时挡住切模型 prompt。[E: codex-rs/tui/src/chatwidget/backend_banners.rs:316][E: codex-rs/tui/src/chatwidget/backend_banners.rs:521]

## Usage Menu 与 Limit Resets

`/usage` 只在有 Codex backend auth、rate-limit 来源是 ChatGPT account，并且支持 reset 或 member usage 未隐藏时启用。[E: codex-rs/tui/src/chatwidget/usage.rs:17][E: codex-rs/tui/src/chatwidget/usage.rs:18][E: codex-rs/tui/src/chatwidget/usage.rs:19][E: codex-rs/tui/src/chatwidget/usage.rs:20]

menu 包含 `View analytics`（需要 local app server）和 `Redeem reset`。自定义了 `usage_url` 的 gateway provider（Cloud 模式除外）不显示 reset 项；reset 数量为 0 时该项禁用，未知时显示 `Check availability`。[E: codex-rs/tui/src/chatwidget/usage.rs:80][E: codex-rs/tui/src/chatwidget/usage.rs:84][E: codex-rs/tui/src/chatwidget/usage.rs:24][E: codex-rs/tui/src/chatwidget/usage.rs:25][E: codex-rs/tui/src/chatwidget/usage.rs:30][E: codex-rs/tui/src/chatwidget/usage.rs:97][E: codex-rs/tui/src/chatwidget/usage.rs:93][E: codex-rs/tui/src/chatwidget/usage.rs:94]

## Status Line 与 Terminal Title

`CachedProjectRootName` 用 cwd 缓存 project-root display name，避免 terminal-title refresh 重复向上查找同一 root。[E: codex-rs/tui/src/chatwidget/status_surfaces.rs:105]

`status_surface_selections` 同时收集 status-line items/invalids 和 terminal-title items/invalids；invalid warnings 只在 thread id 已存在、invalid list 非空、对应 atomic flag 首次 compare_exchange 成功时发出一次。[E: codex-rs/tui/src/chatwidget/status_surfaces.rs:111][E: codex-rs/tui/src/chatwidget/status_surfaces.rs:130][E: codex-rs/tui/src/chatwidget/status_surfaces.rs:134]

## Running Status

running-task inline status 属于 bottom pane：`set_task_running` 更新 composer task state，首次 running 时创建 `StatusIndicatorWidget`、显示 interrupt hint、同步 inline message，结束时 hide status indicator。retained warnings 走独立 `warnings_view` / `/warnings`，不是 `/status` view。[E: codex-rs/tui/src/bottom_pane/mod.rs:1614][E: codex-rs/tui/src/bottom_pane/mod.rs:1617][E: codex-rs/tui/src/bottom_pane/mod.rs:334]

## Gotchas

- `/status` view 的 rate-limit / thread-usage refresh 是更新同一个 `StatusReport` 的 shared state，不是重开 view。[E: codex-rs/tui/src/status/card.rs:112][E: codex-rs/tui/src/status/card.rs:133]
- invalid status-line/title warnings 有 once-only guard；测试或排障时重复配置错误可能不会重复弹 warning。[E: codex-rs/tui/src/chatwidget/status_surfaces.rs:130]
- thread usage 是 demand-driven；没选 credits/cost 且没打开 `/status` 时不会发 refresh。[E: codex-rs/tui/src/chatwidget/thread_usage.rs:393][E: codex-rs/tui/src/chatwidget/thread_usage.rs:162]

## Sources

- `codex-rs/tui/src/status/card.rs`
- `codex-rs/tui/src/chatwidget/status_controls.rs`
- `codex-rs/tui/src/chatwidget/status_view.rs`
- `codex-rs/tui/src/subscription.rs`
- `codex-rs/tui/src/status/rate_limits.rs`
- `codex-rs/tui/src/status/helpers.rs`
- `codex-rs/tui/src/status/thread_usage.rs`
- `codex-rs/tui/src/chatwidget/status_surfaces.rs`
- `codex-rs/tui/src/chatwidget/thread_usage.rs`
- `codex-rs/tui/src/chatwidget/usage.rs`
- `codex-rs/tui/src/chatwidget/reset_credits.rs`
- `codex-rs/tui/src/chatwidget/goal_menu.rs`
- `codex-rs/tui/src/goal_display.rs`
- `codex-rs/tui/src/bottom_pane/mod.rs`
- `codex-rs/tui/src/chatwidget.rs`
- `codex-rs/tui/src/chatwidget/rate_limits.rs`
- `codex-rs/tui/src/chatwidget/backend_banners.rs`
- `codex-rs/protocol/src/account.rs`

## 相关

- `subsys.tui.chatwidget`: status state 所属的主 UI 状态机。
- `subsys.tui.bottom-pane`: running status indicator 的 footer 位置。
