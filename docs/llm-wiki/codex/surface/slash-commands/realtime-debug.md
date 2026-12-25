---
id: command.realtime-debug
title: 实时、子代理与调试命令
kind: command
tier: T1
source: [codex-rs/tui/src/slash_command.rs, codex-rs/tui/src/bottom_pane/slash_commands.rs, codex-rs/tui/src/bottom_pane/command_popup.rs, codex-rs/tui/src/chatwidget/slash_dispatch.rs]
symbols: [SlashCommand::Agents, SlashCommand::Dot, SlashCommand::MultiAgents, SlashCommand::Side, SlashCommand::Btw, SlashCommand::Voice, SlashCommand::TestApproval, SlashCommand::MemoryDrop, SlashCommand::MemoryUpdate]
related: [subsys.core.realtime-conversation, spine.trace-subagent, tool.spawn-agent-v2, config.ui-tui, config.agents-memory]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 实时、子代理与调试 slash commands 是 `SlashCommand` enum（当前 **68** 个变体）中负责 voice、agent command center、Dot conversation、side conversation、approval testing 和 memory debug hooks 的子集。[E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:45][E: codex-rs/tui/src/slash_command.rs:48][E: codex-rs/tui/src/slash_command.rs:49][E: codex-rs/tui/src/slash_command.rs:92]

## 能回答的问题

- `/agents` 和 `/subagents` 当前如何映射?
- `/side` 与 `/btw` 是否都支持 inline args?
- `/voice` 与 `/voice settings` 如何映射，可见性由什么门控?
- 哪些 realtime/debug 命令可在 task 运行中使用?
- `/debug-m-drop`、`/debug-m-update` 和 `/test-approval` 的调试属性在哪里定义?

## Catalog

`SlashCommand` 使用 `#[strum(serialize_all = "kebab-case")]`；`command()` 返回 strum 转换结果，`built_in_slash_commands()` 遍历全部变体并按 `is_visible()` 过滤。[E: codex-rs/tui/src/slash_command.rs:11][E: codex-rs/tui/src/slash_command.rs:183][E: codex-rs/tui/src/slash_command.rs:379][E: codex-rs/tui/src/slash_command.rs:381]

`supports_inline_args()` 与 `available_in_side_conversation()` 都是正向白名单。[E: codex-rs/tui/src/slash_command.rs:188][E: codex-rs/tui/src/slash_command.rs:220] `during_task()` 把命令分为 `Run`、`Queue`、`Disable` 三类，`available_during_task()` 只排除 `Disable`；`Compact`、`Review`、`Plan`、`Init` 是 `Queue`。[E: codex-rs/tui/src/slash_command.rs:290][E: codex-rs/tui/src/slash_command.rs:291][E: codex-rs/tui/src/slash_command.rs:294][E: codex-rs/tui/src/slash_command.rs:299][E: codex-rs/tui/src/slash_command.rs:305][E: codex-rs/tui/src/slash_command.rs:363] 切换会话的命令在当前 turn 不可恢复时还可能被 dispatch 层拒绝。[E: codex-rs/tui/src/slash_command.rs:243][E: codex-rs/tui/src/slash_command.rs:244]

表中的“可见性门控”列出 `is_visible()` 与 composer 的 feature flag 过滤；popup 另外隐藏 `debug*` 与 `/apps`，空过滤时跳过 alias。[E: codex-rs/tui/src/bottom_pane/slash_commands.rs:82][E: codex-rs/tui/src/bottom_pane/slash_commands.rs:120][E: codex-rs/tui/src/bottom_pane/command_popup.rs:201]

`/side` 与 `/btw` 在 review mode 下会被 dispatch 层拒绝。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:289] `SlashCommand::Voice` 的 `is_visible()` 恒为 true，但 composer 在 `voice_command_enabled` 为假时过滤掉它；带参接受 `settings`、`mute`、`stop`。[E: codex-rs/tui/src/slash_command.rs:371][E: codex-rs/tui/src/bottom_pane/slash_commands.rs:101][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:1011]

| 命令名 | enum variant | description | inline args | available_during_task | side conversation | 可见性门控 | 定义证据 |
|---|---|---|---|---|---|---|---|
| `/voice` | `Voice` | start or stop voice; use /voice settings to choose a voice | 是 [E: codex-rs/tui/src/slash_command.rs:202] | 是 [E: codex-rs/tui/src/slash_command.rs:343] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `voice_command_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:101] | [E: codex-rs/tui/src/slash_command.rs:45][E: codex-rs/tui/src/slash_command.rs:156] |
| `/agents` | `Agents` | open the agent command center | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:359] | 是 [E: codex-rs/tui/src/slash_command.rs:226] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:48][E: codex-rs/tui/src/slash_command.rs:160] |
| `/dot` | `Dot` | open your Dot conversation | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:358] | 是 [E: codex-rs/tui/src/slash_command.rs:225] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `dots_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:99] | [E: codex-rs/tui/src/slash_command.rs:49][E: codex-rs/tui/src/slash_command.rs:159] |
| `/subagents` | `MultiAgents` | switch between this session's subagents | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:360] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:87][E: codex-rs/tui/src/slash_command.rs:161][E: codex-rs/tui/src/slash_command.rs:86] |
| `/side` | `Side` | start a side conversation | 是 [E: codex-rs/tui/src/slash_command.rs:212] | 是 [E: codex-rs/tui/src/slash_command.rs:354] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:50][E: codex-rs/tui/src/slash_command.rs:162] |
| `/btw` | `Btw` | start a side conversation | 是 [E: codex-rs/tui/src/slash_command.rs:213] | 是 [E: codex-rs/tui/src/slash_command.rs:355] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:51][E: codex-rs/tui/src/slash_command.rs:162] |
| `/test-approval` | `TestApproval` | test approval request | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:357] | 否 | 仅 debug_assertions [E: codex-rs/tui/src/slash_command.rs:372] | [E: codex-rs/tui/src/slash_command.rs:85][E: codex-rs/tui/src/slash_command.rs:177] |
| `/debug-m-drop` | `MemoryDrop` | DO NOT USE | 否 | 否 [E: codex-rs/tui/src/slash_command.rs:304] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:90][E: codex-rs/tui/src/slash_command.rs:147][E: codex-rs/tui/src/slash_command.rs:89] |
| `/debug-m-update` | `MemoryUpdate` | DO NOT USE | 否 | 否 [E: codex-rs/tui/src/slash_command.rs:305] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:92][E: codex-rs/tui/src/slash_command.rs:148][E: codex-rs/tui/src/slash_command.rs:91] |

## Sources

- `codex-rs/tui/src/slash_command.rs`
- `codex-rs/tui/src/bottom_pane/slash_commands.rs`
- `codex-rs/tui/src/bottom_pane/command_popup.rs`
- `codex-rs/tui/src/chatwidget/slash_dispatch.rs`

## 相关

- [subsys.core.realtime-conversation](../../subsystems/core/realtime-conversation.md)
- [spine.trace-subagent](../../spine/trace-subagent.md)
- [tool.spawn-agent-v2](../tools/spawn-agent-v2.md)
- [config.ui-tui](../config/ui-tui.md)
- [config.agents-memory](../config/agents-memory.md)
