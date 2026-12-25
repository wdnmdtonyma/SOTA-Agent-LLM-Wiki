---
id: subsys.tui.event-system
title: TUI Event System
kind: subsystem
tier: T2
source: [codex-rs/tui/src/app.rs, codex-rs/tui/src/app_event.rs, codex-rs/tui/src/app_event_sender.rs, codex-rs/tui/src/app/event_dispatch.rs, codex-rs/tui/src/app/app_server_events.rs, codex-rs/tui/src/app/thread_routing.rs, codex-rs/tui/src/app/input.rs, codex-rs/tui/src/app/startup.rs, codex-rs/tui/src/app/history_pagination.rs, codex-rs/tui/src/tui.rs, codex-rs/tui/src/tui/event_stream.rs, codex-rs/tui/src/chatwidget/protocol.rs, codex-rs/tui/src/app/event_dispatch/legacy.rs, codex-rs/tui/src/app/backend_sessions.rs]
symbols: [AppEvent, HistoryLookupResponse, RateLimitRefreshOrigin, TranscriptExportDestination, AppEventSender, App::handle_event, App::handle_app_server_event, EventBroker, TuiEventStream, TuiEvent]
related: [subsys.tui.architecture, subsys.tui.chatwidget, subsys.tui.keymap, subsys.app-server.session-management]
evidence: explicit
status: verified
updated: f8cc658d46
---

> TUI 事件系统的主要入口是内部 `AppEvent` channel、active thread event channel、terminal input stream，以及多个 backend 的 app-server event stream（`BackendSessions` 轮询）。`App::run` 的 `wait::select!` 位于 `app/startup.rs`。[E: codex-rs/tui/src/app/startup.rs:2034][E: codex-rs/tui/src/app/startup.rs:2098][E: codex-rs/tui/src/app/startup.rs:2233][E: codex-rs/tui/src/app/startup.rs:2258][E: codex-rs/tui/src/app/startup.rs:2264][E: codex-rs/tui/src/app/startup.rs:2299][E: codex-rs/tui/src/app/startup.rs:2312][E: codex-rs/tui/src/app/backend_sessions.rs:101][E: codex-rs/tui/src/app/backend_sessions.rs:106]

## 能回答的问题

- `AppEvent` 当前承载哪些 UI/internal actions？
- `AppEventSender` 如何避免把 channel 泄漏到所有 widget？
- app-server notification/request 和 fatal disconnect 如何进入 UI？
- terminal event broker 为什么存在，pause/resume 的边界在哪里？
- older history page 和 transcript export 走哪条 AppEvent？

## AppEvent Channel

`AppEvent` 是 TUI 内部动作总线，覆盖 thread/agent 操作、paginated history refill、transcript export、message history、session lifecycle、exit/logout、Codex op forwarding、file search、rate-limit refresh、permission profile fetch/select 和更多 UI actions。[E: codex-rs/tui/src/app_event.rs:350][E: codex-rs/tui/src/app_event.rs:395][E: codex-rs/tui/src/app_event.rs:525][E: codex-rs/tui/src/app_event.rs:682][E: codex-rs/tui/src/app_event.rs:715][E: codex-rs/tui/src/app_event.rs:760][E: codex-rs/tui/src/app_event.rs:990][E: codex-rs/tui/src/app_event.rs:1949]

rate-limit refresh 有明确 origin：startup prefetch、`/status` command、`/usage` menu、reset picker、reset-credit consume、inference-limit 后的 `Recovery`，以及 `Periodic`；`RateLimitsLoaded` 带 origin 与结果。[E: codex-rs/tui/src/app_event.rs:248][E: codex-rs/tui/src/app_event.rs:250][E: codex-rs/tui/src/app_event.rs:253][E: codex-rs/tui/src/app_event.rs:255][E: codex-rs/tui/src/app_event.rs:257][E: codex-rs/tui/src/app_event.rs:259][E: codex-rs/tui/src/app_event.rs:261][E: codex-rs/tui/src/app_event.rs:263][E: codex-rs/tui/src/app_event.rs:1080]

`AppEventSender` 包共享的 `UnboundedSender<AppEvent>`，并携带 `voice_only`、backend id/generation 和 thread view 地址；`send` 在 parked voice 时丢掉大部分 UI 事件，随后经 `scope_event` 把事件包成 `ThreadViewEvent` / `BackendCompletion` 以路由回正确的 view 与 backend，发送失败只 log。它还提供 `send_when_ready`、interrupt/compact/user input answer/approval 等 typed helpers。[E: codex-rs/tui/src/app_event_sender.rs:38][E: codex-rs/tui/src/app_event_sender.rs:39][E: codex-rs/tui/src/app_event_sender.rs:45][E: codex-rs/tui/src/app_event_sender.rs:48][E: codex-rs/tui/src/app_event_sender.rs:51][E: codex-rs/tui/src/app_event_sender.rs:210][E: codex-rs/tui/src/app_event_sender.rs:219][E: codex-rs/tui/src/app_event_sender.rs:222][E: codex-rs/tui/src/app_event_sender.rs:240][E: codex-rs/tui/src/app_event_sender.rs:245][E: codex-rs/tui/src/app_event_sender.rs:247][E: codex-rs/tui/src/app_event_sender.rs:255][E: codex-rs/tui/src/app_event_sender.rs:273][E: codex-rs/tui/src/app_event_sender.rs:277][E: codex-rs/tui/src/app_event_sender.rs:289][E: codex-rs/tui/src/app_event_sender.rs:301]

## Dispatch Layer

`app/event_dispatch.rs` 的 `App::handle_event` 先经 `route_thread_view_event` 做 view 路由，再由同步的 exhaustive `dispatch_event` 处理；需要跨 await 借用 `App` 的转场返回 `Dispatch::Legacy`，交给 `event_dispatch/legacy.rs` 的 `run_legacy_event`。command center 新建 session/worktree、`OpenDaemonMenu`、`OpenWarnings` 都在 legacy 路径。[E: codex-rs/tui/src/app/event_dispatch.rs:39][E: codex-rs/tui/src/app/event_dispatch.rs:76][E: codex-rs/tui/src/app/event_dispatch.rs:82][E: codex-rs/tui/src/app/event_dispatch.rs:95][E: codex-rs/tui/src/app/event_dispatch.rs:100][E: codex-rs/tui/src/app/event_dispatch.rs:107][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:11][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:22][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:154][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:1905][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:1972]

older transcript 由 `RequestOlderScrollbackHistory` / `OlderThreadHistoryLoaded` 驱动：dispatcher 在 overlay 未打开、`scrollback_has_older_history` 且 server 不按需分页时发起 `request_older_history_page`，后台结果校验 backend id 后进 `handle_older_history_page`。[E: codex-rs/tui/src/app/event_dispatch.rs:609][E: codex-rs/tui/src/app/event_dispatch.rs:611][E: codex-rs/tui/src/app/event_dispatch.rs:612][E: codex-rs/tui/src/app/event_dispatch.rs:613][E: codex-rs/tui/src/app/event_dispatch.rs:615][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:140][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:141][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:146][E: codex-rs/tui/src/app/history_pagination.rs:47]

`/export` 是两条 AppEvent：`OpenTranscriptExportFilePrompt { alternative_to, loaded_only }` 打开 filename 或 checkpoint prompt，`ExportTranscript { destination, loaded_only }` 调用 `App::export_transcript`；失败写回命令反馈。[E: codex-rs/tui/src/app/event_dispatch.rs:636][E: codex-rs/tui/src/app/event_dispatch.rs:638][E: codex-rs/tui/src/app/event_dispatch.rs:639][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:155][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:156][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:158][E: codex-rs/tui/src/app_event.rs:694][E: codex-rs/tui/src/app_event.rs:695][E: codex-rs/tui/src/app_event.rs:696]

persistent-history batch path 使用 `LookupMessageHistoryBatch { thread_id, cursor, log_id }`；transcript prompt edit 是显式 `RevertSessionForPromptEdit`：legacy 路径先校验当前 thread、remote 下的本地图片/命令语法与 pending permission selection，读取并补齐历史后调用 `revert_thread`。[E: codex-rs/tui/src/app_event.rs:760][E: codex-rs/tui/src/app_event.rs:968][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:495][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:500][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:503][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:513][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:537][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:551][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:568]

关键分支包括 `DiffResult`（按 thread id 与 cwd 丢弃过期结果，再进 alternate screen）、`FetchPermissionProfiles` / `PermissionProfilesLoaded`、shutdown-first exit 的 `handle_exit_mode`。[E: codex-rs/tui/src/app/event_dispatch.rs:897][E: codex-rs/tui/src/app/event_dispatch.rs:898][E: codex-rs/tui/src/app/event_dispatch.rs:902][E: codex-rs/tui/src/app/event_dispatch.rs:1642][E: codex-rs/tui/src/app/event_dispatch.rs:1653][E: codex-rs/tui/src/app/event_dispatch.rs:2698]

`handle_exit_mode` 的 `ShutdownFirst` / `ShutdownAfterInterrupt` path 记录 pending shutdown thread，给 `shutdown_current_thread` 一个 2 秒 UI escape-hatch timeout；前者返回 `ExitReason::UserRequested`，后者返回 `TurnInterrupted`。immediate path 清 pending id 后直接以 user-requested 退出。[E: codex-rs/tui/src/app/event_dispatch.rs:2698][E: codex-rs/tui/src/app/event_dispatch.rs:2715][E: codex-rs/tui/src/app/event_dispatch.rs:2738][E: codex-rs/tui/src/app/event_dispatch.rs:2748][E: codex-rs/tui/src/app/event_dispatch.rs:2754]

## App-Server Events

`handle_app_server_event` 处理 lagged、server notification、server request 和 disconnect；disconnect 会给 chat widget 加错误并发送 `FatalExitRequest`（若 reconnect 未接管）。[E: codex-rs/tui/src/app/app_server_events.rs:175][E: codex-rs/tui/src/app/app_server_events.rs:216][E: codex-rs/tui/src/app/app_server_events.rs:387][E: codex-rs/tui/src/app/app_server_events.rs:277][E: codex-rs/tui/src/app/app_server_events.rs:376][E: codex-rs/tui/src/app/app_server_events.rs:388]非当前展示 backend 的事件走 `handle_polled_backend_event` 或按该 backend 的配置处理 server request；还有单 thread stream 断开的 `ThreadStreamDisconnected` 分支。[E: codex-rs/tui/src/app/app_server_events.rs:325][E: codex-rs/tui/src/app/startup.rs:2348]

## Terminal Event Stream

`TuiEvent` 有 key、paste、`Mouse`、resize、draw、resume、`FocusGained` 和 `FocusLost`；`EventBroker` 维护 subscriber channel 和 paused/running stream state，`pause` drop underlying stream，`resume` 按需重建。[E: codex-rs/tui/src/tui.rs:680][E: codex-rs/tui/src/tui.rs:682][E: codex-rs/tui/src/tui.rs:684][E: codex-rs/tui/src/tui.rs:689][E: codex-rs/tui/src/tui.rs:691][E: codex-rs/tui/src/tui.rs:696][E: codex-rs/tui/src/tui.rs:698][E: codex-rs/tui/src/tui.rs:700]

terminal 事件先经 `begin_tui_event` 预处理，再由 `route_tui_event` 分发：解析 screen size，非输入类事件让 pending chord 过期并运行 pre-render reflow；physical key 经 `route_key_chord_event`，pending/cancelled 被吞掉，completed chord 改写后进入原 handler。[E: codex-rs/tui/src/app.rs:883][E: codex-rs/tui/src/app.rs:1105][E: codex-rs/tui/src/app.rs:1241][E: codex-rs/tui/src/app.rs:1259][E: codex-rs/tui/src/app.rs:1261][E: codex-rs/tui/src/app.rs:1336][E: codex-rs/tui/src/app/input.rs:136]

## Gotchas

- `AppEvent::CodexOp` 是内部转发路径，不代表 app-server notification；真正的 server notifications 先由 `app_server_events.rs` 处理，再进入 `ChatWidget::handle_server_notification`。[E: codex-rs/tui/src/app/app_server_events.rs:258][E: codex-rs/tui/src/chatwidget/protocol.rs:50]
- UI 退出默认应走 `ExitMode::ShutdownFirst`，`Immediate` 是 last-resort escape hatch，注释明确可能丢背景任务、rollout flush 或 child cleanup。[E: codex-rs/tui/src/app_event.rs:990][E: codex-rs/tui/src/app_event.rs:990][E: codex-rs/tui/src/app/event_dispatch.rs:2715]
- history lookup 与 async usage / thread-usage response 都带 request/log identity；接收方会丢弃 stale response，不能把 channel delivery 当作仍与当前 popup/search 对应。[I]
- startup select loop 会在 session header 或 queued protected request 未清空时挡住 terminal input；这不是 event broker pause。[E: codex-rs/tui/src/app/startup.rs:1977][E: codex-rs/tui/src/app/startup.rs:2264][E: codex-rs/tui/src/app/startup.rs:2265]

## Sources

- `codex-rs/tui/src/app.rs`
- `codex-rs/tui/src/app_event.rs`
- `codex-rs/tui/src/app_event_sender.rs`
- `codex-rs/tui/src/app/event_dispatch.rs`
- `codex-rs/tui/src/app/app_server_events.rs`
- `codex-rs/tui/src/app/thread_routing.rs`
- `codex-rs/tui/src/app/event_dispatch/legacy.rs`
- `codex-rs/tui/src/app/backend_sessions.rs`
- `codex-rs/tui/src/app/input.rs`
- `codex-rs/tui/src/app/startup.rs`
- `codex-rs/tui/src/app/history_pagination.rs`
- `codex-rs/tui/src/tui.rs`
- `codex-rs/tui/src/tui/event_stream.rs`
- `codex-rs/tui/src/chatwidget/protocol.rs`

## 相关

- `subsys.tui.chatwidget`: notification 到聊天 UI 状态的细分处理。
- `subsys.tui.keymap`: context-aware chord matcher 与 internal dispatch token。
- `subsys.app-server.session-management`: app-server session/event stream 的另一侧。
