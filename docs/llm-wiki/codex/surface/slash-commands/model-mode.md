---
id: command.model-mode
title: 模型、模式与输入体验命令
kind: command
tier: T1
source: [codex-rs/tui/src/slash_command.rs, codex-rs/tui/src/chatwidget/slash_dispatch.rs, codex-rs/tui/src/bottom_pane/slash_commands.rs, codex-rs/tui/src/bottom_pane/command_popup.rs, codex-rs/features/src/lib.rs, codex-rs/config/src/config_toml.rs, codex-rs/protocol/src/config_types.rs]
symbols: [SlashCommand::Model, SlashCommand::Presets, SlashCommand::Daybreak, SlashCommand::Persistent, SlashCommand::Ide, SlashCommand::Permissions, SlashCommand::Keymap, SlashCommand::Vim, SlashCommand::Experimental, SlashCommand::AutoReview, SlashCommand::Plan, SlashCommand::Theme, SlashCommand::Pets, SlashCommand::Tui]
related: [subsys.core.collaboration-modes, subsys.config-auth.features-system, config.model-provider, config.approval-sandbox, config.ui-tui, subsys.tui.keymap, subsys.providers.model-catalog]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 模型、模式与输入体验 slash commands 是 `SlashCommand` enum 中选择模型、prompt presets、Daybreak、IDE context、权限、keymap、Vim、experimental features、auto-review retry、Plan / persistent mode、TUI mode、theme 和 terminal pet 的子集。`SlashCommand` 当前 **68** 个变体，没有 `Personality`，因此 TUI 不提供 `/personality`。[E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:16][E: codex-rs/tui/src/slash_command.rs:17][E: codex-rs/tui/src/slash_command.rs:47][E: codex-rs/tui/src/slash_command.rs:92]

## 能回答的问题

- `/model`、`/ide`、`/permissions`、`/plan` 当前是否仍存在?
- 哪些模型/模式命令支持 inline args?
- 哪些模型/模式命令不能在 task 运行中触发?
- `/approve` 和 `/pets` 的 canonical command string 从哪里来?
- `/personality` 是否仍是 TUI slash command？config `personality` 和 `Feature::Personality` 还在吗?
- `/tui` 做什么？能否在 task 运行中触发?

## Catalog

`SlashCommand` 使用 `#[strum(serialize_all = "kebab-case")]`；`command()` 返回 strum 转换结果，`built_in_slash_commands()` 遍历全部变体并按 `is_visible()` 过滤。[E: codex-rs/tui/src/slash_command.rs:11][E: codex-rs/tui/src/slash_command.rs:183][E: codex-rs/tui/src/slash_command.rs:379][E: codex-rs/tui/src/slash_command.rs:381]

`supports_inline_args()` 与 `available_in_side_conversation()` 都是正向白名单。[E: codex-rs/tui/src/slash_command.rs:188][E: codex-rs/tui/src/slash_command.rs:220] `during_task()` 把命令分为 `Run`、`Queue`、`Disable` 三类，`available_during_task()` 只排除 `Disable`；`Compact`、`Review`、`Plan`、`Init` 是 `Queue`。[E: codex-rs/tui/src/slash_command.rs:290][E: codex-rs/tui/src/slash_command.rs:291][E: codex-rs/tui/src/slash_command.rs:294][E: codex-rs/tui/src/slash_command.rs:299][E: codex-rs/tui/src/slash_command.rs:305][E: codex-rs/tui/src/slash_command.rs:363] 切换会话的命令在当前 turn 不可恢复时还可能被 dispatch 层拒绝。[E: codex-rs/tui/src/slash_command.rs:243][E: codex-rs/tui/src/slash_command.rs:244]

表中的“可见性门控”列出 `is_visible()` 与 composer 的 feature flag 过滤；popup 另外隐藏 `debug*` 与 `/apps`，空过滤时跳过 alias。[E: codex-rs/tui/src/bottom_pane/slash_commands.rs:82][E: codex-rs/tui/src/bottom_pane/slash_commands.rs:120][E: codex-rs/tui/src/bottom_pane/command_popup.rs:201]

| 命令名 | enum variant | description | inline args | available_during_task | side conversation | 可见性门控 | 定义证据 |
|---|---|---|---|---|---|---|---|
| `/model` | `Model` | choose what model and reasoning effort to use | 是 [E: codex-rs/tui/src/slash_command.rs:192] | 是 [E: codex-rs/tui/src/slash_command.rs:316] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:15][E: codex-rs/tui/src/slash_command.rs:149] |
| `/presets` | `Presets` | run or save reusable prompts and slash commands | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:317] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:16][E: codex-rs/tui/src/slash_command.rs:150] |
| `/daybreak` | `Daybreak` | turn Daybreak on or off | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:318] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `daybreak_command_description` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:103] | [E: codex-rs/tui/src/slash_command.rs:17][E: codex-rs/tui/src/slash_command.rs:151] |
| `/ide` | `Ide` | include current selection, open files, and other context from your IDE | 是 [E: codex-rs/tui/src/slash_command.rs:203] | 是 [E: codex-rs/tui/src/slash_command.rs:351] | 是 [E: codex-rs/tui/src/slash_command.rs:237] | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:18][E: codex-rs/tui/src/slash_command.rs:152] |
| `/permissions` | `Permissions` | choose what Codex is allowed to do | 是 [E: codex-rs/tui/src/slash_command.rs:193] | 是 [E: codex-rs/tui/src/slash_command.rs:319] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:19][E: codex-rs/tui/src/slash_command.rs:163] |
| `/keymap` | `Keymap` | remap TUI shortcuts | 是 [E: codex-rs/tui/src/slash_command.rs:204] | 是 [E: codex-rs/tui/src/slash_command.rs:320] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:20][E: codex-rs/tui/src/slash_command.rs:164] |
| `/vim` | `Vim` | toggle Vim mode for the composer | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:321] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:21][E: codex-rs/tui/src/slash_command.rs:165] |
| `/experimental` | `Experimental` | toggle experimental features | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:322] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:24][E: codex-rs/tui/src/slash_command.rs:167] |
| `/approve` | `AutoReview` | approve one retry of a recent auto-review denial | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:349] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:26][E: codex-rs/tui/src/slash_command.rs:168][E: codex-rs/tui/src/slash_command.rs:25] |
| `/plan` | `Plan` | switch to Plan mode | 是 [E: codex-rs/tui/src/slash_command.rs:200] | 排队（Queue） [E: codex-rs/tui/src/slash_command.rs:298] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `collaboration_modes_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:86] | [E: codex-rs/tui/src/slash_command.rs:44][E: codex-rs/tui/src/slash_command.rs:155] |
| `/persistent` | `Persistent` | enable persistent mode | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:342] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `persistent_command_description` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:96] | [E: codex-rs/tui/src/slash_command.rs:47][E: codex-rs/tui/src/slash_command.rs:157] |
| `/tui` | `Tui` | choose the TUI mode for the next launch | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:326] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:55][E: codex-rs/tui/src/slash_command.rs:124] |
| `/theme` | `Theme` | choose a syntax highlighting theme | 否 | 是 [E: codex-rs/tui/src/slash_command.rs:362] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373] | [E: codex-rs/tui/src/slash_command.rs:70][E: codex-rs/tui/src/slash_command.rs:143] |
| `/pets` | `Pets` | choose or hide the terminal pet | 是 [E: codex-rs/tui/src/slash_command.rs:211] | 是 [E: codex-rs/tui/src/slash_command.rs:363] | 否 | 默认 true [E: codex-rs/tui/src/slash_command.rs:373]；composer 另需 `pets_command_enabled` [E: codex-rs/tui/src/bottom_pane/slash_commands.rs:98] | [E: codex-rs/tui/src/slash_command.rs:72][E: codex-rs/tui/src/slash_command.rs:144][E: codex-rs/tui/src/slash_command.rs:71] |

`/tui` dispatch 调用 `show_tui_mode_picker()`，为下一 launch 选 TUI mode。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:653]

`/presets` 打开 quick-dial 菜单；`/daybreak` 在 `CliDaybreak` feature 开启时切换当前 thread 的 Daybreak 选择，账号或模型 catalog 不支持时给出提示。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:522][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:334][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:335][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:370]

## `/personality` 已删除

删掉的是 TUI 选择器，不是 personality 配置类型本身。`SlashCommand` 与 `slash_dispatch` 都没有 `Personality` 分支。[E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:92]

仍在的路径：

- `Feature::Personality` key `personality` 是 **Removed** compatibility no-op，`default_enabled: false`。[E: codex-rs/features/src/lib.rs:599][E: codex-rs/features/src/lib.rs:3014][E: codex-rs/features/src/lib.rs:3015][E: codex-rs/features/src/lib.rs:3016]
- `ConfigToml.personality: Option<Personality>` 仍是顶层 config 键；`Personality` 变体是 `None`、`Friendly`、`Pragmatic`。[E: codex-rs/config/src/config_toml.rs:429][E: codex-rs/protocol/src/config_types.rs:345][E: codex-rs/protocol/src/config_types.rs:346][E: codex-rs/protocol/src/config_types.rs:347][E: codex-rs/protocol/src/config_types.rs:348]
- 旧的 `personality_opt_out_only` 转发辅助函数在当前 TUI 源码中已不存在。[I]

## `/keymap` 子命令边界

`/keymap` 无参数时打开交互式 shortcut picker；`/keymap debug` 用当前 `[tui.keymap]` 构建 `RuntimeKeymap` 并打开 debug view；其他参数只显示 `Usage: /keymap [debug]`。单键、两段式 chord、context precedence、conflict validation 和持久化由 `subsys.tui.keymap` 权威覆盖。[E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:1076][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:1077][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:1078][E: codex-rs/tui/src/chatwidget/slash_dispatch.rs:1091]

## Sources

- `codex-rs/tui/src/slash_command.rs`
- `codex-rs/tui/src/chatwidget/slash_dispatch.rs`
- `codex-rs/tui/src/bottom_pane/slash_commands.rs`
- `codex-rs/tui/src/bottom_pane/command_popup.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/config/src/config_toml.rs`
- `codex-rs/protocol/src/config_types.rs`

## 相关

- [subsys.core.collaboration-modes](../../subsystems/core/collaboration-modes.md)
- [subsys.config-auth.features-system](../../subsystems/config-auth/features-system.md)
- [config.model-provider](../config/model-provider.md)
- [config.approval-sandbox](../config/approval-sandbox.md)
- [config.ui-tui](../config/ui-tui.md)
- [subsys.tui.keymap](../../subsystems/tui/keymap.md)
- [subsys.providers.model-catalog](../../subsystems/providers/model-catalog.md)
