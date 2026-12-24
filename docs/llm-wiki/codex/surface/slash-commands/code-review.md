---
id: command.code-review
title: 代码与评审命令
kind: command
tier: T1
source: [codex-rs/tui/src/slash_command.rs, codex-rs/tui/src/chatwidget/slash_dispatch.rs, codex-rs/tui/src/chatwidget/transcript_export.rs]
symbols: [SlashCommand::Review, SlashCommand::Diff, SlashCommand::Copy, SlashCommand::Export, SlashCommand::Raw]
related: [subsys.core.review-mode, cli.exec-mode, cli.subcommands, subsys.config-auth.config-loading, subsys.tui.chatwidget]
evidence: explicit
status: verified
updated: c38deaad74
---

> 代码与评审 slash commands 是 `SlashCommand` enum（当前 **68** 个变体）中负责 review、diff、copy、export 和 raw scrollback 的 TUI built-in command 子集。[E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:31][E: codex-rs/tui/src/slash_command.rs:52][E: codex-rs/tui/src/slash_command.rs:53][E: codex-rs/tui/src/slash_command.rs:54][E: codex-rs/tui/src/slash_command.rs:56]

## 能回答的问题

- `/review` 是否支持 inline args?
- `/export` 如何选择 clipboard 或文件路径?
- `/diff`、`/copy`、`/raw`、`/export` 是否可在 task 运行中使用?
- 哪些代码与评审命令可在 active side conversation 中使用?
- `/copy` 的平台可见性门控是什么?

## Catalog

`SlashCommand` 使用 `#[strum(serialize_all = "kebab-case")]`；`command()` 返回 strum 转换结果，`built_in_slash_commands()` 遍历全部变体并按 `is_visible()` 过滤。[E: codex-rs/tui/src/slash_command.rs:11][E: codex-rs/tui/src/slash_command.rs:183][E: codex-rs/tui/src/slash_command.rs:379][E: codex-rs/tui/src/slash_command.rs:381]

`supports_inline_args()` 与 `available_in_side_conversation()` 都是正向白名单。[E: codex-rs/tui/src/slash_command.rs:188][E: codex-rs/tui/src/slash_command.rs:220] `during_task()` 把命令分为 `Run`、`Queue`、`Disable` 三类，`available_during_task()` 只排除 `Disable`；`Compact`、`Review`、`Plan`、`Init` 是 `Queue`。[E: codex-rs/tui/src/slash_command.rs:290][E: codex-rs/tui/src/slash_command.rs:291][E: codex-rs/tui/src/slash_command.rs:294][E: codex-rs/tui/src/slash_command.rs:299][E: codex-rs/tui/src/slash_command.rs:305][E: codex-rs/tui/src/slash_command.rs:363] 切换会话的命令在当前 turn 不可恢复时还可能被 dispatch 层拒绝。[E: codex-rs/tui/src/slash_command.rs:243][E: codex-rs/tui/src/slash_command.rs:244]

表中的“可见性门控”列出 `is_visible()` 与 composer 的 feature flag 过滤；popup 另外隐藏 `debug*` 与 `/apps`，空过滤时跳过 alias。[E: codex-rs/tui/src/bottom_pane/slash_commands.rs:82][E: codex-rs/tui/src/bottom_pane/slash_commands.rs:120][E: codex-rs/tui/src/bottom_pane/command_popup.rs:201]

`/export` 无参数打开 clipboard/file picker；带路径则直接导出到该文件。clipboard 选项在 Android 上禁用。[E: codex-rs/tui/src/slash_command.rs:206][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:646][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:647][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:982][E: codex-rs/tui/src/chatwidget/transcript_export.rs:64][E: codex-rs/tui/src/chatwidget/transcript_export.rs:87] task 运行中触发 `/review` 会排队；若带本地或远程图片则保留草稿并拒绝。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:252]

| 命令名 | enum variant | description | inline args | available_during_task | side conversation | 可见性门控 | 定义证据 |
|---|---|---|---|---|---|---|---|
| `/review` | `Review` | review my current changes and find issues | 是 [E: codex-rs/tui/src/slash_command.rs:191] | 排队（Queue） [E: codex-rs/tui/src/slash_command.rs:297] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:31][E: codex-rs/tui/src/slash_command.rs:111] |
| `/diff` | `Diff` | show git diff (including untracked files) | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:306] | 是 [E: codex-rs/tui/src/slash_command.rs:229] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:56][E: codex-rs/tui/src/slash_command.rs:125] |
| `/copy` | `Copy` | copy the last response or part of it | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:324] | 是 [E: codex-rs/tui/src/slash_command.rs:223] | Android 隐藏 [E: codex-rs/tui/src/slash_command.rs:369] | [E: codex-rs/tui/src/slash_command.rs:52][E: codex-rs/tui/src/slash_command.rs:121] |
| `/export` | `Export` | export the conversation as markdown | 是 [E: codex-rs/tui/src/slash_command.rs:206] | 是 [E: codex-rs/tui/src/slash_command.rs:311] | 是 [E: codex-rs/tui/src/slash_command.rs:227] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:53][E: codex-rs/tui/src/slash_command.rs:122] |
| `/raw` | `Raw` | toggle raw scrollback mode for copy-friendly terminal selection | 是 [E: codex-rs/tui/src/slash_command.rs:207] | 是 [E: codex-rs/tui/src/slash_command.rs:325] | 是 [E: codex-rs/tui/src/slash_command.rs:228] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:54][E: codex-rs/tui/src/slash_command.rs:123] |

## Sources

- `codex-rs/tui/src/slash_command.rs`
- `codex-rs/tui/src/chatwidget/slash_dispatch.rs`
- `codex-rs/tui/src/chatwidget/transcript_export.rs`

## 相关

- [subsys.core.review-mode](../../subsystems/core/review-mode.md)
- [cli.exec-mode](../cli/exec-mode.md)
- [cli.subcommands](../cli/subcommands.md)
- [subsys.config-auth.config-loading](../../subsystems/config-auth/config-loading.md)
- [subsys.tui.chatwidget](../../subsystems/tui/chatwidget.md)
