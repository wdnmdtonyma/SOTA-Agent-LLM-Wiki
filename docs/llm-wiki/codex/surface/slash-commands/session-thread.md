---
id: command.session-thread
title: 会话与线程命令
kind: command
tier: T1
source: [codex-rs/tui/src/slash_command.rs, codex-rs/tui/src/chatwidget/slash_dispatch.rs, codex-rs/tui/src/chatwidget/worktree_picker.rs, codex-rs/tui/src/app_event.rs, codex-rs/tui/src/app/event_dispatch.rs, codex-rs/tui/src/bottom_pane/slash_commands.rs, codex-rs/tui/src/bottom_pane/command_popup.rs]
symbols: [SlashCommand::New, SlashCommand::Rename, SlashCommand::Archive, SlashCommand::Delete, SlashCommand::Resume, SlashCommand::Fork, SlashCommand::Worktree, SlashCommand::App, SlashCommand::Init, SlashCommand::Compact, SlashCommand::Recap, SlashCommand::Goal, SlashCommand::Clear, SlashCommand::Rollout, SlashCommand::Quit, SlashCommand::Exit]
related: [spine.sq-eq-architecture, spine.process-lifecycle, subsys.core.session-lifecycle, subsys.core.rollout-persistence, cli.subcommands]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 会话与线程 slash commands 是 `SlashCommand` enum 中负责新建、恢复、fork、worktree、归档、删除、压缩、目标、桌面接续、清屏、退出和定位 rollout 文件的 TUI built-in command 子集。当前 `SlashCommand` 共 **68** 个变体（enum 顺序不是字母序），没有 `Personality`。[E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:92]

## 能回答的问题

- `/new`、`/resume`、`/fork`、`/archive`、`/delete`、`/recap` 当前如何映射到 enum variant?
- 哪些会话命令支持 inline args?
- 哪些会话命令可在 task 运行中触发?
- `/app` 与 `/rollout` 的可见性门控是什么?

## Catalog

`SlashCommand` 使用 `#[strum(serialize_all = "kebab-case")]`；`command()` 返回 strum 转换结果，`built_in_slash_commands()` 遍历全部变体并按 `is_visible()` 过滤。[E: codex-rs/tui/src/slash_command.rs:11][E: codex-rs/tui/src/slash_command.rs:183][E: codex-rs/tui/src/slash_command.rs:379][E: codex-rs/tui/src/slash_command.rs:381]

`supports_inline_args()` 与 `available_in_side_conversation()` 都是正向白名单。[E: codex-rs/tui/src/slash_command.rs:188][E: codex-rs/tui/src/slash_command.rs:220] `during_task()` 把命令分为 `Run`、`Queue`、`Disable` 三类，`available_during_task()` 只排除 `Disable`；`Compact`、`Review`、`Plan`、`Init` 是 `Queue`。[E: codex-rs/tui/src/slash_command.rs:290][E: codex-rs/tui/src/slash_command.rs:291][E: codex-rs/tui/src/slash_command.rs:294][E: codex-rs/tui/src/slash_command.rs:299][E: codex-rs/tui/src/slash_command.rs:305][E: codex-rs/tui/src/slash_command.rs:363] 切换会话的命令在当前 turn 不可恢复时还可能被 dispatch 层拒绝。[E: codex-rs/tui/src/slash_command.rs:243][E: codex-rs/tui/src/slash_command.rs:244]

表中的“可见性门控”列出 `is_visible()` 与 composer 的 feature flag 过滤；popup 另外隐藏 `debug*` 与 `/apps`，空过滤时跳过 alias。[E: codex-rs/tui/src/bottom_pane/slash_commands.rs:82][E: codex-rs/tui/src/bottom_pane/slash_commands.rs:120][E: codex-rs/tui/src/bottom_pane/command_popup.rs:201]

| 命令名 | enum variant | description | inline args | available_during_task | side conversation | 可见性门控 | 定义证据 |
|---|---|---|---|---|---|---|---|
| `/new` | `New` | start a new chat during a conversation | 是 [E: codex-rs/tui/src/slash_command.rs:197] | 是 [E: codex-rs/tui/src/slash_command.rs:314] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:33][E: codex-rs/tui/src/slash_command.rs:107] |
| `/rename` | `Rename` | rename the current thread | 是 [E: codex-rs/tui/src/slash_command.rs:196] | 是 [E: codex-rs/tui/src/slash_command.rs:327] | 是 [E: codex-rs/tui/src/slash_command.rs:238] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:32][E: codex-rs/tui/src/slash_command.rs:112] |
| `/archive` | `Archive` | archive this session | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:307] | 是 [E: codex-rs/tui/src/slash_command.rs:224] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:34][E: codex-rs/tui/src/slash_command.rs:114] |
| `/delete` | `Delete` | permanently delete this session | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:308] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:35][E: codex-rs/tui/src/slash_command.rs:115] |
| `/resume` | `Resume` | resume a saved chat | 是 [E: codex-rs/tui/src/slash_command.rs:214] | 是 [E: codex-rs/tui/src/slash_command.rs:315] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:36][E: codex-rs/tui/src/slash_command.rs:113] |
| `/fork` | `Fork` | fork the current chat | 是 [E: codex-rs/tui/src/slash_command.rs:199] | 是 [E: codex-rs/tui/src/slash_command.rs:313] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:37][E: codex-rs/tui/src/slash_command.rs:117] |
| `/worktree` | `Worktree` | start or continue a conversation in a new worktree | 否 | 否 [E: codex-rs/tui/src/slash_command.rs:300] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `worktrees_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:100] | [E: codex-rs/tui/src/slash_command.rs:38][E: codex-rs/tui/src/slash_command.rs:118] |
| `/app` | `App` | continue this session in the Desktop app | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:340] | 否 | 仅 macOS/Windows [E: codex-rs/tui/src/slash_command.rs:370] | [E: codex-rs/tui/src/slash_command.rs:39][E: codex-rs/tui/src/slash_command.rs:119] |
| `/init` | `Init` | create an AGENTS.md file with instructions for Codex | 否 | 排队（Queue） [E: codex-rs/tui/src/slash_command.rs:299] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:40][E: codex-rs/tui/src/slash_command.rs:108] |
| `/compact` | `Compact` | summarize conversation to prevent hitting the context limit | 否 | 排队（Queue） [E: codex-rs/tui/src/slash_command.rs:296] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:41][E: codex-rs/tui/src/slash_command.rs:109] |
| `/recap` | `Recap` | summarize the current conversation now | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:310] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:43][E: codex-rs/tui/src/slash_command.rs:110] |
| `/goal` | `Goal` | set or view the goal for a long-running task | 是 [E: codex-rs/tui/src/slash_command.rs:201] | 是 [E: codex-rs/tui/src/slash_command.rs:341] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `goal_command_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:93] | [E: codex-rs/tui/src/slash_command.rs:46][E: codex-rs/tui/src/slash_command.rs:158] |
| `/clear` | `Clear` | clear the terminal and start a new chat | 是 [E: codex-rs/tui/src/slash_command.rs:198] | 是 [E: codex-rs/tui/src/slash_command.rs:312] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:84][E: codex-rs/tui/src/slash_command.rs:116] |
| `/rollout` | `Rollout` | print the rollout file path | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:356] | 否 | 仅 debug_assertions [E: codex-rs/tui/src/slash_command.rs:372] | [E: codex-rs/tui/src/slash_command.rs:80][E: codex-rs/tui/src/slash_command.rs:176] |
| `/quit` | `Quit` | exit Codex | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:352] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:77][E: codex-rs/tui/src/slash_command.rs:120] |
| `/exit` | `Exit` | exit Codex | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:353] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:78][E: codex-rs/tui/src/slash_command.rs:120] |

## Named fork 执行语义

bare `/fork` 与 `/fork <name>` 都先走 `show_session_checkout_picker(ManagedWorktreeMode::Fork, …)`。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:461][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:1129] 该 helper 在 worktrees 不可用或用户选择 current checkout 时仍发 `ForkCurrentSession`。[E: codex-rs/tui/src/chatwidget/worktree_picker.rs:20][E: codex-rs/tui/src/chatwidget/worktree_picker.rs:37][E: codex-rs/tui/src/chatwidget/worktree_picker.rs:69] `/worktree` 打开 managed worktree picker。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:463][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:464] task 运行中 `/resume` 不带名称会被拒绝，因为全屏 picker 会停止轮询 approvals。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:294]

## Sources

- `codex-rs/tui/src/slash_command.rs`
- `codex-rs/tui/src/chatwidget/slash_dispatch.rs`
- `codex-rs/tui/src/chatwidget/worktree_picker.rs`
- `codex-rs/tui/src/app_event.rs`
- `codex-rs/tui/src/app/event_dispatch.rs`
- `codex-rs/tui/src/bottom_pane/slash_commands.rs`
- `codex-rs/tui/src/bottom_pane/command_popup.rs`

## 相关

- [spine.sq-eq-architecture](../../spine/sq-eq-architecture.md)
- [spine.process-lifecycle](../../spine/process-lifecycle.md)
- [subsys.core.session-lifecycle](../../subsystems/core/session-lifecycle.md)
- [subsys.core.rollout-persistence](../../subsystems/core/rollout-persistence.md)
- [cli.subcommands](../cli/subcommands.md)
