---
id: command.config-system
title: 配置与系统命令
kind: command
tier: T1
source: [codex-rs/tui/src/slash_command.rs, codex-rs/tui/src/bottom_pane/slash_commands.rs, codex-rs/tui/src/bottom_pane/command_popup.rs, codex-rs/tui/src/chatwidget/slash_dispatch.rs]
symbols: [SlashCommand::ElevateSandbox, SlashCommand::Memories, SlashCommand::Status, SlashCommand::Daemon, SlashCommand::Rc, SlashCommand::Config, SlashCommand::Warnings, SlashCommand::Cd, SlashCommand::Pwd, SlashCommand::Usage, SlashCommand::DebugConfig, SlashCommand::Title, SlashCommand::Statusline, SlashCommand::Logout, SlashCommand::Feedback, SlashCommand::Ps, SlashCommand::Stop]
related: [config.approval-sandbox, config.ui-tui, config.storage-telemetry-misc, subsys.platform.telemetry-otel, subsys.core.unified-exec]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 配置与系统 slash commands 是 `SlashCommand` enum（当前 **68** 个变体）中负责 sandbox setup、memory settings、config panel、status/usage/debug views、daemon、remote control、retained warnings、title/statusline、logout、feedback 和 background terminal 的 TUI built-in command 子集。[E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:23][E: codex-rs/tui/src/slash_command.rs:42][E: codex-rs/tui/src/slash_command.rs:59][E: codex-rs/tui/src/slash_command.rs:61]

## 能回答的问题

- `/setup-default-sandbox` 的 command string 从哪里来?
- `/cd`、`/pwd`、`/status`、`/usage`、`/debug-config` 当前如何映射，哪些可在 task 中使用?
- `/ps` 与 `/stop` 是否仍是 background terminal controls?
- `/daemon`、`/rc`、`/config`、`/warnings` 如何映射，哪些在与 app server 断连时仍可用?

## Catalog

`SlashCommand` 使用 `#[strum(serialize_all = "kebab-case")]`；`command()` 返回 strum 转换结果，`built_in_slash_commands()` 遍历全部变体并按 `is_visible()` 过滤。[E: codex-rs/tui/src/slash_command.rs:11][E: codex-rs/tui/src/slash_command.rs:183][E: codex-rs/tui/src/slash_command.rs:379][E: codex-rs/tui/src/slash_command.rs:381]

`supports_inline_args()` 与 `available_in_side_conversation()` 都是正向白名单。[E: codex-rs/tui/src/slash_command.rs:188][E: codex-rs/tui/src/slash_command.rs:220] `during_task()` 把命令分为 `Run`、`Queue`、`Disable` 三类，`available_during_task()` 只排除 `Disable`；`Compact`、`Review`、`Plan`、`Init` 是 `Queue`。[E: codex-rs/tui/src/slash_command.rs:290][E: codex-rs/tui/src/slash_command.rs:291][E: codex-rs/tui/src/slash_command.rs:294][E: codex-rs/tui/src/slash_command.rs:299][E: codex-rs/tui/src/slash_command.rs:305][E: codex-rs/tui/src/slash_command.rs:363] 切换会话的命令在当前 turn 不可恢复时还可能被 dispatch 层拒绝。[E: codex-rs/tui/src/slash_command.rs:243][E: codex-rs/tui/src/slash_command.rs:244]

表中的“可见性门控”列出 `is_visible()` 与 composer 的 feature flag 过滤；popup 另外隐藏 `debug*` 与 `/apps`，空过滤时跳过 alias。[E: codex-rs/tui/src/bottom_pane/slash_commands.rs:82][E: codex-rs/tui/src/bottom_pane/slash_commands.rs:120][E: codex-rs/tui/src/bottom_pane/command_popup.rs:201]

| 命令名 | enum variant | description | inline args | available_during_task | side conversation | 可见性门控 | 定义证据 |
|---|---|---|---|---|---|---|---|
| `/setup-default-sandbox` | `ElevateSandbox` | set up elevated agent sandbox | 否 | 否 [E: codex-rs/tui/src/slash_command.rs:301] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `allow_elevate_sandbox` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:85] | [E: codex-rs/tui/src/slash_command.rs:23][E: codex-rs/tui/src/slash_command.rs:166][E: codex-rs/tui/src/slash_command.rs:22] |
| `/memories` | `Memories` | configure memory use and generation | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:323] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:27][E: codex-rs/tui/src/slash_command.rs:169] |
| `/config` | `Config` | configure Codex preferences | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:361] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:42][E: codex-rs/tui/src/slash_command.rs:105] |
| `/status` | `Status` | show current session configuration and token usage | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:331] | 是 [E: codex-rs/tui/src/slash_command.rs:231] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:58][E: codex-rs/tui/src/slash_command.rs:133] |
| `/daemon` | `Daemon` | Manage the local background server | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:332] | 是 [E: codex-rs/tui/src/slash_command.rs:232] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:59][E: codex-rs/tui/src/slash_command.rs:130] |
| `/rc` | `Rc` | manage remote control for the local background server | 是 [E: codex-rs/tui/src/slash_command.rs:215] | 是 [E: codex-rs/tui/src/slash_command.rs:333] | 是 [E: codex-rs/tui/src/slash_command.rs:233] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:61][E: codex-rs/tui/src/slash_command.rs:131][E: codex-rs/tui/src/slash_command.rs:60] |
| `/warnings` | `Warnings` | view retained warnings and diagnostic details | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:334] | 是 [E: codex-rs/tui/src/slash_command.rs:234] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:62][E: codex-rs/tui/src/slash_command.rs:132] |
| `/cd` | `Cd` | change the current working directory | 是 [E: codex-rs/tui/src/slash_command.rs:208] | 否 [E: codex-rs/tui/src/slash_command.rs:303] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:63][E: codex-rs/tui/src/slash_command.rs:134] |
| `/pwd` | `Pwd` | show the current working directory | 是 [E: codex-rs/tui/src/slash_command.rs:209] | 是 [E: codex-rs/tui/src/slash_command.rs:335] | 是 [E: codex-rs/tui/src/slash_command.rs:235] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:65][E: codex-rs/tui/src/slash_command.rs:135][E: codex-rs/tui/src/slash_command.rs:64] |
| `/usage` | `Usage` | view ChatGPT account analytics（member usage 隐藏时为 use a usage limit reset） | 是 [E: codex-rs/tui/src/slash_command.rs:210] | 是 [E: codex-rs/tui/src/slash_command.rs:336] | 是 [E: codex-rs/tui/src/slash_command.rs:236] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `token_activity_command_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:89] | [E: codex-rs/tui/src/slash_command.rs:66][E: codex-rs/tui/src/slash_command.rs:139] |
| `/debug-config` | `DebugConfig` | show config layers and requirement sources for debugging | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:337] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:67][E: codex-rs/tui/src/slash_command.rs:140] |
| `/title` | `Title` | configure which items appear in the terminal title | 是 [E: codex-rs/tui/src/slash_command.rs:194] | 是 [E: codex-rs/tui/src/slash_command.rs:347] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:68][E: codex-rs/tui/src/slash_command.rs:141] |
| `/statusline` | `Statusline` | configure which items appear in the status line | 是 [E: codex-rs/tui/src/slash_command.rs:195] | 是 [E: codex-rs/tui/src/slash_command.rs:348] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:69][E: codex-rs/tui/src/slash_command.rs:142] |
| `/logout` | `Logout` | log out of Codex | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:309] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:76][E: codex-rs/tui/src/slash_command.rs:175] |
| `/feedback` | `Feedback` | send logs to maintainers or save a ZIP | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:350] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:79][E: codex-rs/tui/src/slash_command.rs:106] |
| `/ps` | `Ps` | list background terminals | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:338] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:81][E: codex-rs/tui/src/slash_command.rs:145] |
| `/stop` | `Stop` | stop all background terminals | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:339] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:83][E: codex-rs/tui/src/slash_command.rs:146][E: codex-rs/tui/src/slash_command.rs:82] |

`/daemon` 发送 `AppEvent::OpenDaemonMenu`，`/rc` 打开 remote control 菜单，`/warnings` 发送 `AppEvent::OpenWarnings`，`/config` 打开 config panel。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:673][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:674][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:677][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:716] 与 app server 断连时仍可本地处理的命令是 `Warnings`、`Config`、`Rc`、`Feedback`、`Quit`、`Exit`。[E: codex-rs/tui/src/slash_command.rs:259][E: codex-rs/tui/src/slash_command.rs:262]

## Sources

- `codex-rs/tui/src/slash_command.rs`
- `codex-rs/tui/src/bottom_pane/slash_commands.rs`
- `codex-rs/tui/src/bottom_pane/command_popup.rs`
- `codex-rs/tui/src/chatwidget/slash_dispatch.rs`

## 相关

- [config.approval-sandbox](../config/approval-sandbox.md)
- [config.ui-tui](../config/ui-tui.md)
- [config.storage-telemetry-misc](../config/storage-telemetry-misc.md)
- [subsys.platform.telemetry-otel](../../subsystems/platform/telemetry-otel.md)
- [subsys.core.unified-exec](../../subsystems/core/unified-exec.md)
