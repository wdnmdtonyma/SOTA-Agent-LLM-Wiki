---
id: command.tools-integrations
title: 工具与集成命令
kind: command
tier: T1
source: [codex-rs/tui/src/slash_command.rs, codex-rs/tui/src/bottom_pane/slash_commands.rs, codex-rs/tui/src/bottom_pane/command_popup.rs, codex-rs/tui/src/history_cell/mcp.rs]
symbols: [SlashCommand::Skills, SlashCommand::Import, SlashCommand::Hooks, SlashCommand::Mcp, SlashCommand::Apps, SlashCommand::Plugins, SlashCommand::Mention]
related: [surface.cli.external-agent-import, subsys.config-auth.skills, subsys.mcp.client, subsys.config-auth.plugins, subsys.mcp.connectors, tool.mcp-namespace-tools]
evidence: explicit
status: verified
updated: c38deaad74
---

> 工具与集成 slash commands 是 `SlashCommand` enum（当前 **68** 个变体）中打开 skills、Claude Code import、hooks、MCP、apps、plugins 和 file mention surface 的 TUI built-in command 子集。[E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:28]

## 能回答的问题

- `/skills`、`/import`、`/hooks`、`/mcp`、`/apps`、`/plugins`、`/mention` 当前是否存在?
- 哪些工具与集成命令支持 inline args?
- 哪些工具与集成命令可在 task 运行中使用?
- 为什么 `/mention` 可在 active side conversation 中使用?

## Catalog

`SlashCommand` 使用 `#[strum(serialize_all = "kebab-case")]`；`command()` 返回 strum 转换结果，`built_in_slash_commands()` 遍历全部变体并按 `is_visible()` 过滤。[E: codex-rs/tui/src/slash_command.rs:11][E: codex-rs/tui/src/slash_command.rs:183][E: codex-rs/tui/src/slash_command.rs:379][E: codex-rs/tui/src/slash_command.rs:381]

`supports_inline_args()` 与 `available_in_side_conversation()` 都是正向白名单。[E: codex-rs/tui/src/slash_command.rs:188][E: codex-rs/tui/src/slash_command.rs:220] `during_task()` 把命令分为 `Run`、`Queue`、`Disable` 三类，`available_during_task()` 只排除 `Disable`；`Compact`、`Review`、`Plan`、`Init` 是 `Queue`。[E: codex-rs/tui/src/slash_command.rs:290][E: codex-rs/tui/src/slash_command.rs:291][E: codex-rs/tui/src/slash_command.rs:294][E: codex-rs/tui/src/slash_command.rs:299][E: codex-rs/tui/src/slash_command.rs:305][E: codex-rs/tui/src/slash_command.rs:363] 切换会话的命令在当前 turn 不可恢复时还可能被 dispatch 层拒绝。[E: codex-rs/tui/src/slash_command.rs:243][E: codex-rs/tui/src/slash_command.rs:244]

表中的“可见性门控”列出 `is_visible()` 与 composer 的 feature flag 过滤；popup 另外隐藏 `debug*` 与 `/apps`，空过滤时跳过 alias。[E: codex-rs/tui/src/bottom_pane/slash_commands.rs:82][E: codex-rs/tui/src/bottom_pane/slash_commands.rs:120][E: codex-rs/tui/src/bottom_pane/command_popup.rs:201]

| 命令名 | enum variant | description | inline args | available_during_task | side conversation | 可见性门控 | 定义证据 |
|---|---|---|---|---|---|---|---|
| `/skills` | `Skills` | use skills to improve how Codex performs specific tasks | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:329] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:28][E: codex-rs/tui/src/slash_command.rs:127] |
| `/import` | `Import` | import setup, this project, and recent chats from Claude Code | 否 | 否 [E: codex-rs/tui/src/slash_command.rs:302] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:29][E: codex-rs/tui/src/slash_command.rs:128] |
| `/hooks` | `Hooks` | view and manage lifecycle hooks | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:330] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:30][E: codex-rs/tui/src/slash_command.rs:129] |
| `/mcp` | `Mcp` | list MCP tools; /mcp verbose or /mcp login <name> [--environment <id>] | 是 [E: codex-rs/tui/src/slash_command.rs:205] | 是 [E: codex-rs/tui/src/slash_command.rs:344] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:73][E: codex-rs/tui/src/slash_command.rs:170] |
| `/apps` | `Apps` | manage apps | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:345] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `connectors_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:87] | [E: codex-rs/tui/src/slash_command.rs:74][E: codex-rs/tui/src/slash_command.rs:173] |
| `/plugins` | `Plugins` | browse plugins | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:346] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `plugins_command_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:88] | [E: codex-rs/tui/src/slash_command.rs:75][E: codex-rs/tui/src/slash_command.rs:174] |
| `/mention` | `Mention` | mention a file | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:328] | 是 [E: codex-rs/tui/src/slash_command.rs:230] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:57][E: codex-rs/tui/src/slash_command.rs:126] |

## MCP inventory 状态

`/mcp` 的 inventory surface 现在区分 `Unknown` 与 `Unsupported`：app-server `McpAuthStatus::Unknown` 会原样映射到 TUI auth status，并显示 `Auth: Unknown`。[E: codex-rs/tui/src/history_cell/mcp.rs:50][E: codex-rs/tui/src/history_cell/mcp.rs:578][E: codex-rs/tui/src/history_cell/mcp.rs:579] `/mcp` 带参支持 `verbose` 与 `login <name> [--environment <id>]`。[E: codex-rs/tui/src/slash_command.rs:171][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:1025]

## Sources

- `codex-rs/tui/src/slash_command.rs`
- `codex-rs/tui/src/bottom_pane/slash_commands.rs`
- `codex-rs/tui/src/bottom_pane/command_popup.rs`
- `codex-rs/tui/src/history_cell/mcp.rs`

## 相关

- [subsys.config-auth.skills](../../subsystems/config-auth/skills.md)
- [subsys.mcp.client](../../subsystems/mcp/client.md)
- [subsys.config-auth.plugins](../../subsystems/config-auth/plugins.md)
- [subsys.mcp.connectors](../../subsystems/mcp/connectors.md)
- [tool.mcp-namespace-tools](../tools/mcp-namespace-tools.md)
- [从外部 agent 导入](../cli/external-agent-import.md)
