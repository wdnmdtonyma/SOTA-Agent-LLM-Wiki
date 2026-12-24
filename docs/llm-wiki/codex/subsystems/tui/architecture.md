---
id: subsys.tui.architecture
title: TUI 架构
kind: subsystem
tier: T2
source: [codex-rs/tui/src/app.rs, codex-rs/tui/src/app/startup.rs, codex-rs/tui/src/app/event_dispatch.rs, codex-rs/tui/src/app/app_server_events.rs, codex-rs/tui/src/app/history_pagination.rs, codex-rs/tui/src/app/resize_reflow.rs, codex-rs/tui/src/app/agents_overview_new.rs, codex-rs/tui/src/startup_orchestration.rs, codex-rs/tui/src/startup_preflight.rs, codex-rs/tui/src/startup_draft.rs, codex-rs/tui/src/bottom_pane/startup.rs, codex-rs/tui/src/tui.rs, codex-rs/tui/src/tui/event_stream.rs, codex-rs/tui/src/tui/screen_size.rs, codex-rs/tui/src/lib.rs, codex-rs/tui/src/onboarding/directory_trust.rs, codex-rs/tui/src/chatwidget.rs, codex-rs/tui/src/chatwidget/input_restore.rs, codex-rs/tui/src/bottom_pane/mod.rs, codex-rs/tui/src/permission_discovery.rs, codex-rs/tui/src/app_event.rs, codex-rs/tui/src/app/backend_sessions.rs, codex-rs/tui/src/app/startup/wait.rs]
symbols: [BackendSessions, tui::App, App::run, resolve_startup_resume_or_fork_cwd, tui::Tui, StartupDraft, StartupDraftPump, tui.architecture::should_delay_startup_composer_for_first_login]
related: [subsys.tui.event-system, subsys.tui.chatwidget, subsys.tui.bottom-pane, subsys.tui.keymap, subsys.tui.rendering-theming, subsys.tui.onboarding, subsys.app-server.session-management]
evidence: explicit
status: verified
updated: c38deaad74
---

> 当前 TUI 是 `App` 会话编排层、`ChatWidget` 主聊天状态机、`BottomPane` 输入/弹层容器、`Tui` 终端包装层和 app-server event stream 的组合。进程入口 `run_main` 把慢启动工作交给 `startup_orchestration`，并在 `StartupDraft` 里先画出可编辑、不可提交的 composer；真正的 `App::run` 已从 `app.rs` 迁到 `app/startup.rs`。[E: codex-rs/tui/src/lib.rs:1174][E: codex-rs/tui/src/lib.rs:1202][E: codex-rs/tui/src/app/startup.rs:428][E: codex-rs/tui/src/startup_draft.rs:104][E: codex-rs/tui/src/chatwidget.rs:562][E: codex-rs/tui/src/bottom_pane/mod.rs:323][E: codex-rs/tui/src/tui.rs:738]

## 能回答的问题

- `run_main` / `App::run` 如何把 CLI、startup draft、`AppServerSession` 和 main loop 接起来？
- 首次登录为什么会延迟 composer，resume/fork 又为什么在 header 下显示 loading？
- 创建或 resume TUI task 时 folder consent 插在 startup 的哪一步？
- terminal events、app events、active thread events、app-server events 在哪里合流？
- `Tui` 和 `App` 的职责边界是什么？
- alternate screen 当前由什么配置真正控制？
- TUI 怎样选择 remote named permission profiles？

## 职责边界

`App` 是 session-level container：它保存 `ModelCatalog`、`SessionTelemetry`、`AppEventSender`、`ChatWidget`、config、file search、transcript cells、pager overlay、resolved keymap 与 chord matcher、commit animation state、thread event channels、side threads、`agents_overview` command center、active/primary thread id、pending app-server requests，以及 startup 边界标志。权限侧持有 `runtime_permission_profile_override`；remote named 选择在确认前挂在 `threads.pending_server_profiles` 上。[E: codex-rs/tui/src/app.rs:603][E: codex-rs/tui/src/app.rs:611][E: codex-rs/tui/src/app.rs:614][E: codex-rs/tui/src/app.rs:634][E: codex-rs/tui/src/app.rs:648][E: codex-rs/tui/src/app.rs:689][E: codex-rs/tui/src/app/backend_threads.rs:278]

backend 连接不再是单个 `AppServerSession`：`BackendSessions` 独立于当前展示的会话持有多个 backend session（含可选 Cloud discovery），公平且 cancel-safe 地轮询，关闭一条 stream 不影响其他。[E: codex-rs/tui/src/app/backend_sessions.rs:29][E: codex-rs/tui/src/app/backend_sessions.rs:75][E: codex-rs/tui/src/app/backend_sessions.rs:101][E: codex-rs/tui/src/app/backend_sessions.rs:106][E: codex-rs/tui/src/app/backend_sessions.rs:107]

`Tui` 是 terminal wrapper：struct 从 `link_hover` 起，还包括 `FrameRequester`、draw channel、shared `EventBroker`、terminal backend、pending history、screen-size policy、ambient/picker pet image state、alt-screen/focus state、notification backend、`ScrollbackStrategy` 和 `alt_screen_enabled` flag。[E: codex-rs/tui/src/tui.rs:738][E: codex-rs/tui/src/tui.rs:740][E: codex-rs/tui/src/tui.rs:741][E: codex-rs/tui/src/tui.rs:745][E: codex-rs/tui/src/tui.rs:769][E: codex-rs/tui/src/tui.rs:771]

`TuiEvent` 当前有八类：terminal key、paste payload、`Mouse`、resize、scheduled draw、suspend 返回后的 resume redraw，以及 `FocusGained` / `FocusLost`；raw crossterm event fan-out 被 `TuiEventStream`/`EventBroker` 封装。[E: codex-rs/tui/src/tui.rs:680][E: codex-rs/tui/src/tui.rs:682][E: codex-rs/tui/src/tui.rs:684][E: codex-rs/tui/src/tui.rs:689][E: codex-rs/tui/src/tui.rs:691][E: codex-rs/tui/src/tui.rs:696][E: codex-rs/tui/src/tui.rs:698][E: codex-rs/tui/src/tui.rs:700]

## Startup 编排

`run_main` 只转发到 `startup_orchestration::run_main_inner`；用户在 draft composer 上 `Ctrl-C`/`Ctrl-D` 取消时，错误被识别为 `StartupCancelled` 并转成 `ExitReason::UserRequested`。[E: codex-rs/tui/src/lib.rs:1183][E: codex-rs/tui/src/lib.rs:1202][E: codex-rs/tui/src/lib.rs:1214][E: codex-rs/tui/src/startup_draft.rs:532]

`run_main_inner` 在拿到终端前先做轻量校验。随后按 CLI 选择初始 surface：resume/fork/`agents_overview` picker 走 `SessionPicker`；未启用 Cloud、没有 OSS/remote endpoint、本地 daemon 可复用或 search-only override、无 packaged defaults、且 `should_delay_startup_composer_for_first_login` 为真时走 `Onboarding`；其余走 `Composer`。[E: codex-rs/tui/src/startup_orchestration.rs:70][E: codex-rs/tui/src/startup_orchestration.rs:382][E: codex-rs/tui/src/startup_orchestration.rs:383][E: codex-rs/tui/src/startup_orchestration.rs:384][E: codex-rs/tui/src/startup_orchestration.rs:395][E: codex-rs/tui/src/startup_orchestration.rs:396][E: codex-rs/tui/src/startup_orchestration.rs:397]

`should_delay_startup_composer_for_first_login` 只在“默认文件账户尚未能认证”时隐藏 composer：环境里已有 access token / federation / identity token、系统 config 存在、`codex_home` 下已有 `auth.json`/`config.toml`/`environments.toml`、daemon socket 存在、或 managed configuration 存在，都会立即显示 composer。[E: codex-rs/tui/src/startup_preflight.rs:14][E: codex-rs/tui/src/startup_preflight.rs:20][E: codex-rs/tui/src/startup_preflight.rs:44][E: codex-rs/tui/src/startup_preflight.rs:65]

`StartupDraft` 拥有真实 `BottomPane`/`ChatComposer`，但 `handle_startup_draft_key` 拒绝 submit/queue/history-search、Tab、以及非 safe editor 的 Ctrl/Alt/Super 键；字符编辑、光标移动、删除、yank 仍可走共享 editor keymap。[E: codex-rs/tui/src/startup_draft.rs:104][E: codex-rs/tui/src/startup_draft.rs:510][E: codex-rs/tui/src/startup_draft.rs:515][E: codex-rs/tui/src/bottom_pane/startup.rs:42]

draft frame 先渲染 session header，再渲染 composer。header 在 cwd 未知时用 `loading` 占位；resume/fork 还会在 header 与 composer 之间插入 `Resuming session…` / `Forking session…`。[E: codex-rs/tui/src/startup_draft.rs:613][E: codex-rs/tui/src/startup_draft.rs:618][E: codex-rs/tui/src/startup_draft.rs:632][E: codex-rs/tui/src/startup_draft.rs:633]

picker 选完后 `update_session_selection` 会把 loading 文案从 New 切到 Resume/Fork，并在 composer surface 上立即重绘。[E: codex-rs/tui/src/startup_draft.rs:377][E: codex-rs/tui/src/startup_draft.rs:386][E: codex-rs/tui/src/startup_draft.rs:420]

startup resume/fork 在真正 attach 前调用 `resolve_startup_resume_or_fork_cwd`：当要求 remote cwd override 时，`current` 模式必须显式给 `--cd`；remote workspace 直接沿用传入的 current cwd，不弹 local cwd prompt。[E: codex-rs/tui/src/lib.rs:981][E: codex-rs/tui/src/lib.rs:1005][E: codex-rs/tui/src/lib.rs:1006][E: codex-rs/tui/src/lib.rs:1007][E: codex-rs/tui/src/lib.rs:1013][E: codex-rs/tui/src/lib.rs:1014]

destination 解析之后、创建或 resume task 之前，`run_main` 调用 `check_directory_trust`；这是 TUI folder-consent 门，不是单独 crate。[E: codex-rs/tui/src/lib.rs:1943][E: codex-rs/tui/src/lib.rs:2110][E: codex-rs/tui/src/onboarding/directory_trust.rs:38]

syntax theme 必须在 onboarding/resume/fork 可能触发的最后一次 config reload 之后设置；`run_ratatui_app` 在把 draft 交给 `App::run` 前调用 `set_theme_override`。[E: codex-rs/tui/src/lib.rs:2282]

## App::run 与 main loop

`App::run` 的第二个参数现在是 `initial_backends: InitialBackendSessions`（初始 session、其他 session、可重复的 Cloud discovery），并接收 `startup_draft: StartupDraftPump`。[E: codex-rs/tui/src/app/startup.rs:428][E: codex-rs/tui/src/app/startup.rs:430][E: codex-rs/tui/src/app/startup.rs:457][E: codex-rs/tui/src/app/backend_sessions.rs:75][E: codex-rs/tui/src/app/backend_sessions.rs:76][E: codex-rs/tui/src/app/backend_sessions.rs:77][E: codex-rs/tui/src/app/backend_sessions.rs:79]

fresh/resume/fork 三种入口都构造 `ChatWidgetInit` 并调用 `ChatWidget::new_with_app_event`。[E: codex-rs/tui/src/app/startup.rs:999][E: codex-rs/tui/src/app/startup.rs:1180][E: codex-rs/tui/src/app/startup.rs:1306]

draft 在首帧前 flush pending events / paste newline，再交给 `ChatWidget::restore_startup_draft_when_ready`。protected request、modal、Windows elevated sandbox setup 未完成时不会交出草稿。[E: codex-rs/tui/src/app/startup.rs:1591][E: codex-rs/tui/src/app/startup.rs:1581][E: codex-rs/tui/src/chatwidget/input_restore.rs:148][E: codex-rs/tui/src/chatwidget/input_restore.rs:200]

command center（agents overview）可在不打断其它 agent 的情况下开新 session 或 managed worktree：`AppEvent::NewAgentsOverviewSession` / `NewAgentsOverviewWorktree` 分别调用 `new_agents_overview_session` 与 `new_agents_overview_worktree`；后者在 remote workspace 或 remote environment 下报错拒绝。[E: codex-rs/tui/src/app/event_dispatch/legacy.rs:1905][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:1906][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:1972][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:1973][E: codex-rs/tui/src/app/agents_overview_new.rs:41][E: codex-rs/tui/src/app/agents_overview_new.rs:297][E: codex-rs/tui/src/app/agents_overview_new.rs:309][E: codex-rs/tui/src/app/agents_overview_new.rs:313]

主循环是 `wait::select!`（只允许事件、定时器、worker 结果和固定控制消息与输入竞争，且各分支必须 cancel-safe）：app event 进入 `App::handle_event`，active thread channel 进入 `handle_active_thread_event`，terminal event 进入 `handle_tui_event`，backend update 由 `BackendSessions` 轮询后路由。startup 期间若 session header / protected request 仍在排队，会暂时挡住 terminal input。退出时 `backends.shutdown()` 并清理 terminal。[E: codex-rs/tui/src/app/startup.rs:2034][E: codex-rs/tui/src/app/startup.rs:2098][E: codex-rs/tui/src/app/startup.rs:2233][E: codex-rs/tui/src/app/startup.rs:2258][E: codex-rs/tui/src/app/startup.rs:2264][E: codex-rs/tui/src/app/startup.rs:2299][E: codex-rs/tui/src/app/startup.rs:2312][E: codex-rs/tui/src/app/startup.rs:2348][E: codex-rs/tui/src/app/startup.rs:1977][E: codex-rs/tui/src/app/startup.rs:2553][E: codex-rs/tui/src/app/startup/wait.rs:50]

## Named permission profiles

`permission_discovery::fetch` 在 settings owner 为 server（Cloud）时直接返回错误“Cloud conversations use server-selected permissions”。否则向 app-server 请求 `ConfigRequirementsRead`，再循环 `PermissionProfileList`（最多 10 页、每页上限 100），拒绝重复 profile id，整体 10 秒超时。`PermissionProfileSelection` 由 TUI 在 guardrail 完成后应用，discovery 本身不 apply。[E: codex-rs/tui/src/permission_discovery.rs:83][E: codex-rs/tui/src/permission_discovery.rs:92][E: codex-rs/tui/src/permission_discovery.rs:95][E: codex-rs/tui/src/permission_discovery.rs:107][E: codex-rs/tui/src/permission_discovery.rs:119][E: codex-rs/tui/src/permission_discovery.rs:127][E: codex-rs/tui/src/permission_discovery.rs:140][E: codex-rs/tui/src/permission_discovery.rs:159][E: codex-rs/tui/src/app_event.rs:2288]

## Terminal 与 alternate screen

`Tui::event_stream` 创建 `TuiEventStream`，共享 `EventBroker` 以避免多个 crossterm readers 争抢 stdin；`pause_events`/`resume_events` 通过 drop/recreate underlying event stream 让外部交互程序临时接管终端输入。[E: codex-rs/tui/src/tui.rs:1310][E: codex-rs/tui/src/tui.rs:1030][E: codex-rs/tui/src/tui.rs:1037]

当前 alternate-screen 控制是代码事实：`determine_alt_screen_mode(no_alt_screen, tui_alternate_screen, prefer_inline_screen)`；`--no-alt-screen` 直接禁用，`Never` 禁用，`Always` 启用，`Auto` 取 `!prefer_inline_screen`（来自终端 startup probe，非 unix 恒为 false）。结果与 `fullscreen_transcript` 一起解析出 `TranscriptMode`（是否 owned screen）。[E: codex-rs/tui/src/lib.rs:2254][E: codex-rs/tui/src/lib.rs:2259][E: codex-rs/tui/src/lib.rs:2626][E: codex-rs/tui/src/lib.rs:2629][E: codex-rs/tui/src/lib.rs:2631][E: codex-rs/tui/src/lib.rs:2638][E: codex-rs/tui/src/tui.rs:624][E: codex-rs/tui/src/tui.rs:625][E: codex-rs/tui/src/tui.rs:628]

`enter_alt_screen` 在 enabled 时走 `ALTERNATE_SCREEN.enter`：queue `EnterAlternateScreen`，未捕获 mouse 时 `EnableAlternateScroll`；保存 inline viewport 并把 viewport 扩到 terminal size。`leave_alt_screen` 发 `LeaveAlternateScreen` 并恢复 alternate scroll 状态与 saved viewport。[E: codex-rs/tui/src/tui.rs:1363][E: codex-rs/tui/src/tui.rs:1383][E: codex-rs/tui/src/tui/alternate_screen.rs:104][E: codex-rs/tui/src/tui/alternate_screen.rs:157][E: codex-rs/tui/src/tui.rs:1423][E: codex-rs/tui/src/tui/alternate_screen.rs:224][E: codex-rs/tui/src/tui/alternate_screen.rs:228][E: codex-rs/tui/src/tui/alternate_screen.rs:243]

## Screen geometry 与 focus

`ScreenSizePolicy` 避免每次 redraw 都查询 terminal backend：`Draw`/`FocusGained` 用 deferred or cached size，`Key`/`Paste`/`FocusLost` 只用 cached size，`Resize` 直接用 event payload，显式 `Resume` 立即重查 backend；若 scheduled `Draw`/`FocusGained` 到达已过期的 recheck deadline，也会经 Resume sampling path 查询 backend。[E: codex-rs/tui/src/tui/screen_size.rs:14][E: codex-rs/tui/src/tui/screen_size.rs:22][E: codex-rs/tui/src/tui/screen_size.rs:25][E: codex-rs/tui/src/tui/screen_size.rs:38][E: codex-rs/tui/src/tui/screen_size.rs:47][E: codex-rs/tui/src/tui/screen_size.rs:50]

`FocusGained` 现在只更新 focus flag 并请求 draw，继续使用 startup-cached palette；它不在 input loop 内重查前景/背景色，避免阻塞并丢失 focus 返回期间已排队的 key。[E: codex-rs/tui/src/tui/event_stream.rs:666][E: codex-rs/tui/src/tui/event_stream.rs:678][E: codex-rs/tui/src/tui/event_stream.rs:679]

## Gotchas

- `App::run` 不再自己“创建 session 后端”，也不再位于 `app.rs`；它接收 `InitialBackendSessions` 与 `StartupDraftPump`。[E: codex-rs/tui/src/app/startup.rs:428][E: codex-rs/tui/src/app/startup.rs:430][E: codex-rs/tui/src/app/startup.rs:457]
- `app.rs` 仍是 type/state hub，但 `App::run`、event dispatch、server events、thread routing、history pagination、transcript export 都已拆到 `app/*`；dispatcher 又分成同步的 `dispatch_event` 与仍需跨 await 借用 app 的 `event_dispatch/legacy.rs`。[E: codex-rs/tui/src/app/startup.rs:428][E: codex-rs/tui/src/app/event_dispatch.rs:107][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:9][E: codex-rs/tui/src/app/event_dispatch/legacy.rs:11][E: codex-rs/tui/src/app/app_server_events.rs:175][E: codex-rs/tui/src/app/history_pagination.rs:47]
- startup composer 可编辑但不提交；把“输入框已经出现”当成 session 已 attach 是错的。[E: codex-rs/tui/src/startup_draft.rs:104][E: codex-rs/tui/src/startup_draft.rs:515]
- folder consent 发生在 picker/cwd 解析之后；destination 变了就要再问，不是 first-login 一次性门。[E: codex-rs/tui/src/lib.rs:2110][E: codex-rs/tui/src/onboarding/directory_trust.rs:38]
- syntax theme 要在 resume/fork/onboarding 可能触发的最后一次 config reload 之后设置；提前设置会拿到错误 cwd 下的 theme config。[E: codex-rs/tui/src/lib.rs:2282]

## Sources

- `codex-rs/tui/src/app.rs`
- `codex-rs/tui/src/app/startup.rs`
- `codex-rs/tui/src/app/event_dispatch.rs`
- `codex-rs/tui/src/app/app_server_events.rs`
- `codex-rs/tui/src/app/history_pagination.rs`
- `codex-rs/tui/src/app/resize_reflow.rs`
- `codex-rs/tui/src/app/agents_overview_new.rs`
- `codex-rs/tui/src/startup_orchestration.rs`
- `codex-rs/tui/src/startup_preflight.rs`
- `codex-rs/tui/src/startup_draft.rs`
- `codex-rs/tui/src/bottom_pane/startup.rs`
- `codex-rs/tui/src/tui.rs`
- `codex-rs/tui/src/tui/event_stream.rs`
- `codex-rs/tui/src/tui/screen_size.rs`
- `codex-rs/tui/src/lib.rs`
- `codex-rs/tui/src/onboarding/directory_trust.rs`
- `codex-rs/tui/src/chatwidget.rs`
- `codex-rs/tui/src/chatwidget/input_restore.rs`
- `codex-rs/tui/src/bottom_pane/mod.rs`
- `codex-rs/tui/src/permission_discovery.rs`
- `codex-rs/tui/src/app_event.rs`
- `codex-rs/tui/src/app/backend_sessions.rs`
- `codex-rs/tui/src/app/startup/wait.rs`

## 相关

- `subsys.tui.event-system`: `AppEvent` 与 app-server events 的路由。
- `subsys.tui.chatwidget`: 主聊天 widget 的输入、协议通知和 rendering state。
- `subsys.tui.bottom-pane`: bottom pane/composer/modal stack。
- `subsys.tui.keymap`: raw config 到 chord-aware runtime dispatch。
- `subsys.tui.rendering-theming`: width、hyperlink 与 terminal diff 细节。
- `subsys.tui.onboarding`: first-login screen loop，以及 create/resume 前的 folder consent。
