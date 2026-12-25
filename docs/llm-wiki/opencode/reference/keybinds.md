---
id: ref.keybinds
title: TUI Keybinds & Commands Catalog
kind: catalog
tier: T3
v: na
source:
  - packages/tui/src/config/keybind.ts
  - packages/tui/src/config/v1/keybind.ts
  - packages/tui/src/context/keymap.tsx
symbols:
  - TuiKeybind
  - LeaderDefault
  - BindingValueSchema
  - Definitions
  - KeybindOverrides
  - Descriptions
  - parse
  - unknownKeys
  - toBindingConfig
  - bindingDefaults
related:
  - tui.keybindings
  - config.tui
  - ref.tui-api
  - ref.tui-dialogs
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/tui/src/config/keybind.ts` 的 `TuiKeybind.Definitions` 共定义 **253** 个键位绑定（含默认 leader `ctrl+x` 及 **8** 个已标为 `Deprecated`、为兼容旧配置而保留的键名）；运行时经 `@opentui/keymap` 与 `Keymap` 上下文（`packages/tui/src/context/keymap.tsx`）分层调度。

## 能回答的问题

- OpenCode 2.x TUI 的默认 leader 键是什么，`BindingValueSchema` 支持哪些值形态？
- 全部 253 个键位标识符的默认绑定和说明分别是什么？
- 哪些键名虽然保留在 `Definitions` 中，但已标记为 `Deprecated`？
- `parse()` 如何校验未知键名及过滤数组中的 `"none"`？

## 结构与解析契约

- 默认 leader 常量 `LeaderDefault = "ctrl+x"` [E: packages/tui/src/config/keybind.ts:41]。
- `BindingValueSchema` 支持 `false`、`"none"`、字符串组合键（逗号分隔多绑定）、`KeyStroke` 对象、带 `event`/`preventDefault`/`fallthrough` 的 `BindingObject`，或这些项的数组 [E: packages/tui/src/config/keybind.ts:28]。
- `parse()` 会对不在 `KeybindNames` 集合内的未知键名抛错；若值为数组，会过滤 `"none"` 条目以免被解析为按键序列 `n-o-n-e` [E: packages/tui/src/config/keybind.ts:352]。
- 按首段前缀分布：`session` (72), `input` (36), `diff` (26), `dialog` (20), `prompt` (18), `composer` (14), `which-key` (11), `app` (9), `model` (8), `terminal` (5), `agent` (3), `media` (3), `opencode` (3), `theme` (3), `pane` (2), `plugins` (2), `queued_prompt` (2), `variant` (2), `command` (1), `docs` (1), `help` (1), `leader` (1), `location` (1), `mcp` (1), `messages` (1), `open` (1), `permission` (1), `provider` (1), `server` (1), `service` (1), `stash` (1), `usage` (1)。
- 已标记 `Deprecated` 的保留键（共 8 个）：`diff.toggle`, `diff.expand`, `diff.expand_all`, `diff.collapse`, `diff.switch_focus`, `session.share`, `session.unshare`, `model.dialog.usage`。
- 旧版 V1 键位配置迁移映射位于 `packages/tui/src/config/v1/keybind.ts`。

## 全部 253 个键位定义

| # | 键位名 | 默认值 | 说明 | 锚点 |
|---|---|---|---|---|
| 1 | `leader` | `LeaderDefault` | Leader key for keybind combinations | [E: packages/tui/src/config/keybind.ts:46] |
| 2 | `app.exit` | `"ctrl+c,ctrl+d,<leader>q"` | Exit the application | [E: packages/tui/src/config/keybind.ts:48] |
| 3 | `app.clear` | `"ctrl+l"` | Clear the screen in mini | [E: packages/tui/src/config/keybind.ts:49] |
| 4 | `app.debug` | `"none"` | Toggle debug panel | [E: packages/tui/src/config/keybind.ts:50] |
| 5 | `app.console` | `"none"` | Toggle console | [E: packages/tui/src/config/keybind.ts:51] |
| 6 | `app.scrap` | `"none"` | Open scrap screen | [E: packages/tui/src/config/keybind.ts:52] |
| 7 | `app.toggle.animations` | `"none"` | Toggle animations | [E: packages/tui/src/config/keybind.ts:53] |
| 8 | `app.toggle.file_context` | `"none"` | Toggle file context | [E: packages/tui/src/config/keybind.ts:54] |
| 9 | `app.toggle.diffwrap` | `"none"` | Toggle diff wrapping | [E: packages/tui/src/config/keybind.ts:55] |
| 10 | `app.toggle.paste_summary` | `"none"` | Toggle paste summary | [E: packages/tui/src/config/keybind.ts:56] |
| 11 | `command.palette.show` | `"ctrl+p,ctrl+shift+p,super+k"` | List available commands | [E: packages/tui/src/config/keybind.ts:57] |
| 12 | `help.show` | `"none"` | Open help dialog | [E: packages/tui/src/config/keybind.ts:58] |
| 13 | `docs.open` | `"none"` | Open documentation | [E: packages/tui/src/config/keybind.ts:59] |
| 14 | `opencode.settings` | `"none"` | Open settings | [E: packages/tui/src/config/keybind.ts:60] |
| 15 | `server.pair` | `"none"` | Pair device | [E: packages/tui/src/config/keybind.ts:61] |
| 16 | `service.restart` | `"none"` | Restart service | [E: packages/tui/src/config/keybind.ts:62] |
| 17 | `location.reload` | `"none"` | Reload configuration | [E: packages/tui/src/config/keybind.ts:63] |
| 18 | `diff.open` | `"none"` | Open diff viewer | [E: packages/tui/src/config/keybind.ts:64] |
| 19 | `diff.close` | `"escape,q"` | Close diff viewer | [E: packages/tui/src/config/keybind.ts:65] |
| 20 | `diff.down` | `"j,down"` | Move diff viewer down | [E: packages/tui/src/config/keybind.ts:66] |
| 21 | `diff.up` | `"k,up"` | Move diff viewer up | [E: packages/tui/src/config/keybind.ts:67] |
| 22 | `diff.page.down` | `"pagedown,ctrl+f"` | Page diff viewer down | [E: packages/tui/src/config/keybind.ts:68] |
| 23 | `diff.page.up` | `"pageup,ctrl+b"` | Page diff viewer up | [E: packages/tui/src/config/keybind.ts:69] |
| 24 | `diff.half_page.down` | `"ctrl+d"` | Scroll diff viewer down half a page | [E: packages/tui/src/config/keybind.ts:70] |
| 25 | `diff.half_page.up` | `"ctrl+u"` | Scroll diff viewer up half a page | [E: packages/tui/src/config/keybind.ts:71] |
| 26 | `diff.first` | `"gg,home"` | Go to the start of the diff | [E: packages/tui/src/config/keybind.ts:72] |
| 27 | `diff.last` | `"shift+g,end"` | Go to the end of the diff | [E: packages/tui/src/config/keybind.ts:73] |
| 28 | `diff.toggle` | `"none"` | Deprecated: file tree is mouse-controlled | [E: packages/tui/src/config/keybind.ts:75] |
| 29 | `diff.expand` | `"none"` | Deprecated: file tree is mouse-controlled | [E: packages/tui/src/config/keybind.ts:76] |
| 30 | `diff.expand_all` | `"none"` | Deprecated: file tree is mouse-controlled | [E: packages/tui/src/config/keybind.ts:77] |
| 31 | `diff.collapse` | `"none"` | Deprecated: file tree is mouse-controlled | [E: packages/tui/src/config/keybind.ts:78] |
| 32 | `diff.switch_focus` | `"none"` | Deprecated: keyboard navigation always controls the diff | [E: packages/tui/src/config/keybind.ts:79] |
| 33 | `diff.next_hunk` | `"]"` | Jump to next diff hunk | [E: packages/tui/src/config/keybind.ts:80] |
| 34 | `diff.previous_hunk` | `"["` | Jump to previous diff hunk | [E: packages/tui/src/config/keybind.ts:81] |
| 35 | `diff.next_file` | `"n,alt+down"` | Jump to next diff file | [E: packages/tui/src/config/keybind.ts:82] |
| 36 | `diff.previous_file` | `"p,alt+up"` | Jump to previous diff file | [E: packages/tui/src/config/keybind.ts:83] |
| 37 | `diff.toggle_file_tree` | `"b"` | Toggle diff viewer file tree | [E: packages/tui/src/config/keybind.ts:84] |
| 38 | `diff.single_patch` | `"s"` | Toggle single patch view | [E: packages/tui/src/config/keybind.ts:85] |
| 39 | `diff.switch_source` | `"d"` | Switch diff viewer source | [E: packages/tui/src/config/keybind.ts:86] |
| 40 | `diff.toggle_view` | `"v"` | Toggle diff viewer split or unified view | [E: packages/tui/src/config/keybind.ts:87] |
| 41 | `diff.toggle_fullscreen` | `"f"` | Toggle diff viewer full screen | [E: packages/tui/src/config/keybind.ts:88] |
| 42 | `diff.mark_reviewed` | `"m"` | Toggle selected diff file reviewed | [E: packages/tui/src/config/keybind.ts:89] |
| 43 | `diff.help` | `"?,shift+?,shift+/"` | Show more diff viewer shortcuts | [E: packages/tui/src/config/keybind.ts:90] |
| 44 | `prompt.editor` | `"<leader>e"` | Open external editor | [E: packages/tui/src/config/keybind.ts:92] |
| 45 | `theme.switch` | `"none"` | List available themes | [E: packages/tui/src/config/keybind.ts:93] |
| 46 | `theme.switch_mode` | `"none"` | Switch between light and dark theme mode | [E: packages/tui/src/config/keybind.ts:94] |
| 47 | `theme.mode.lock` | `"none"` | Lock or unlock theme mode | [E: packages/tui/src/config/keybind.ts:95] |
| 48 | `session.sidebar.toggle` | `"<leader>b"` | Toggle sidebar | [E: packages/tui/src/config/keybind.ts:96] |
| 49 | `pane.focus.left` | `"<leader>left"` | Focus session pane | [E: packages/tui/src/config/keybind.ts:97] |
| 50 | `pane.focus.right` | `"<leader>right"` | Focus right pane | [E: packages/tui/src/config/keybind.ts:98] |
| 51 | `terminal.select` | `"<leader>down"` | Select terminal | [E: packages/tui/src/config/keybind.ts:99] |
| 52 | `terminal.toggle` | `"<leader>t"` | Toggle terminal pane | [E: packages/tui/src/config/keybind.ts:100] |
| 53 | `terminal.close` | `"<leader>up"` | Close terminal pane | [E: packages/tui/src/config/keybind.ts:101] |
| 54 | `session.toggle.scrollbar` | `"none"` | Toggle session scrollbar | [E: packages/tui/src/config/keybind.ts:102] |
| 55 | `opencode.status` | `"<leader>s"` | View status | [E: packages/tui/src/config/keybind.ts:103] |
| 56 | `opencode.debug` | `"none"` | View debug info | [E: packages/tui/src/config/keybind.ts:104] |
| 57 | `session.export` | `"<leader>x"` | Export session to editor | [E: packages/tui/src/config/keybind.ts:106] |
| 58 | `session.copy` | `"none"` | Copy session transcript | [E: packages/tui/src/config/keybind.ts:107] |
| 59 | `session.copy.id` | `"none"` | Copy session ID | [E: packages/tui/src/config/keybind.ts:108] |
| 60 | `session.move` | `"none"` | Manage workspaces | [E: packages/tui/src/config/keybind.ts:109] |
| 61 | `session.new` | `"<leader>n"` | Create a new session | [E: packages/tui/src/config/keybind.ts:110] |
| 62 | `session.list` | `"<leader>l"` | List all sessions | [E: packages/tui/src/config/keybind.ts:111] |
| 63 | `open.menu` | `"ctrl+o"` | Open recent sessions and projects | [E: packages/tui/src/config/keybind.ts:112] |
| 64 | `session.tab.next` | `"ctrl+tab,alt+down"` | Switch to next open session tab | [E: packages/tui/src/config/keybind.ts:113] |
| 65 | `session.tab.previous` | `"ctrl+shift+tab,alt+up"` | Switch to previous open session tab | [E: packages/tui/src/config/keybind.ts:114] |
| 66 | `session.tab.history.back` | `"none"` | Go back in session tab history | [E: packages/tui/src/config/keybind.ts:115] |
| 67 | `session.tab.history.forward` | `"ctrl+i"` | Go forward in session tab history | [E: packages/tui/src/config/keybind.ts:116] |
| 68 | `session.tab.next_unread` | `"alt+shift+down"` | Switch to next unread session tab | [E: packages/tui/src/config/keybind.ts:117] |
| 69 | `session.tab.previous_unread` | `"alt+shift+up"` | Switch to previous unread session tab | [E: packages/tui/src/config/keybind.ts:118] |
| 70 | `session.tab.close` | `"<leader>w"` | Close current session tab | [E: packages/tui/src/config/keybind.ts:119] |
| 71 | `session.tab.reopen` | `"ctrl+shift+t"` | Reopen last closed session tab | [E: packages/tui/src/config/keybind.ts:120] |
| 72 | `session.timeline` | `"<leader>g"` | Show session timeline | [E: packages/tui/src/config/keybind.ts:121] |
| 73 | `session.find` | `"<leader>f,super+f"` | Find in session | [E: packages/tui/src/config/keybind.ts:122] |
| 74 | `session.media.view` | `"<leader>i"` | View session media | [E: packages/tui/src/config/keybind.ts:123] |
| 75 | `session.fork` | `"none"` | Fork session from message | [E: packages/tui/src/config/keybind.ts:124] |
| 76 | `session.rename` | `"ctrl+r"` | Rename session | [E: packages/tui/src/config/keybind.ts:125] |
| 77 | `session.delete` | `"ctrl+d"` | Delete session | [E: packages/tui/src/config/keybind.ts:126] |
| 78 | `session.share` | `"none"` | Deprecated: session sharing was removed | [E: packages/tui/src/config/keybind.ts:128] |
| 79 | `session.unshare` | `"none"` | Deprecated: session sharing was removed | [E: packages/tui/src/config/keybind.ts:129] |
| 80 | `session.interrupt` | `"escape"` | Interrupt current session | [E: packages/tui/src/config/keybind.ts:130] |
| 81 | `session.background` | `"ctrl+b"` | Background blocking session tools | [E: packages/tui/src/config/keybind.ts:131] |
| 82 | `session.compact` | `"<leader>c"` | Compact the session | [E: packages/tui/src/config/keybind.ts:132] |
| 83 | `session.aside` | `"none"` | Ask a side question | [E: packages/tui/src/config/keybind.ts:133] |
| 84 | `session.cd` | `"none"` | Change working directory | [E: packages/tui/src/config/keybind.ts:134] |
| 85 | `session.queued_prompts` | `"<leader>q"` | Manage queued prompts | [E: packages/tui/src/config/keybind.ts:135] |
| 86 | `queued_prompt.undo` | `"ctrl+u"` | Undo queued prompt | [E: packages/tui/src/config/keybind.ts:136] |
| 87 | `queued_prompt.delete` | `"ctrl+d"` | Delete queued prompt | [E: packages/tui/src/config/keybind.ts:137] |
| 88 | `session.toggle.exploration_grouping` | `"none"` | Toggle related tool call grouping | [E: packages/tui/src/config/keybind.ts:138] |
| 89 | `session.verbosity.cycle` | `"none"` | Cycle transcript verbosity | [E: packages/tui/src/config/keybind.ts:139] |
| 90 | `session.child.first` | `"down"` | Toggle subagent picker | [E: packages/tui/src/config/keybind.ts:140] |
| 91 | `session.child.next` | `"right"` | Go to next child session | [E: packages/tui/src/config/keybind.ts:141] |
| 92 | `session.child.previous` | `"left"` | Go to previous child session | [E: packages/tui/src/config/keybind.ts:142] |
| 93 | `session.parent` | `"up"` | Go to parent session | [E: packages/tui/src/config/keybind.ts:143] |
| 94 | `session.pin.toggle` | `"ctrl+f"` | Pin or unpin session in the session list | [E: packages/tui/src/config/keybind.ts:144] |
| 95 | `session.quick_switch.1` | `"<leader>1"` | Switch to session in quick slot 1 | [E: packages/tui/src/config/keybind.ts:145] |
| 96 | `session.quick_switch.2` | `"<leader>2"` | Switch to session in quick slot 2 | [E: packages/tui/src/config/keybind.ts:146] |
| 97 | `session.quick_switch.3` | `"<leader>3"` | Switch to session in quick slot 3 | [E: packages/tui/src/config/keybind.ts:147] |
| 98 | `session.quick_switch.4` | `"<leader>4"` | Switch to session in quick slot 4 | [E: packages/tui/src/config/keybind.ts:148] |
| 99 | `session.quick_switch.5` | `"<leader>5"` | Switch to session in quick slot 5 | [E: packages/tui/src/config/keybind.ts:149] |
| 100 | `session.quick_switch.6` | `"<leader>6"` | Switch to session in quick slot 6 | [E: packages/tui/src/config/keybind.ts:150] |
| 101 | `session.quick_switch.7` | `"<leader>7"` | Switch to session in quick slot 7 | [E: packages/tui/src/config/keybind.ts:151] |
| 102 | `session.quick_switch.8` | `"<leader>8"` | Switch to session in quick slot 8 | [E: packages/tui/src/config/keybind.ts:152] |
| 103 | `session.quick_switch.9` | `"<leader>9"` | Switch to session in quick slot 9 | [E: packages/tui/src/config/keybind.ts:153] |
| 104 | `session.tab.select.1` | `"<leader>1,ctrl+1"` | Switch to session tab 1 | [E: packages/tui/src/config/keybind.ts:154] |
| 105 | `session.tab.select.2` | `"<leader>2,ctrl+2"` | Switch to session tab 2 | [E: packages/tui/src/config/keybind.ts:155] |
| 106 | `session.tab.select.3` | `"<leader>3,ctrl+3"` | Switch to session tab 3 | [E: packages/tui/src/config/keybind.ts:156] |
| 107 | `session.tab.select.4` | `"<leader>4,ctrl+4"` | Switch to session tab 4 | [E: packages/tui/src/config/keybind.ts:157] |
| 108 | `session.tab.select.5` | `"<leader>5,ctrl+5"` | Switch to session tab 5 | [E: packages/tui/src/config/keybind.ts:158] |
| 109 | `session.tab.select.6` | `"<leader>6,ctrl+6"` | Switch to session tab 6 | [E: packages/tui/src/config/keybind.ts:159] |
| 110 | `session.tab.select.7` | `"<leader>7,ctrl+7"` | Switch to session tab 7 | [E: packages/tui/src/config/keybind.ts:160] |
| 111 | `session.tab.select.8` | `"<leader>8,ctrl+8"` | Switch to session tab 8 | [E: packages/tui/src/config/keybind.ts:161] |
| 112 | `session.tab.select.9` | `"<leader>9,ctrl+9"` | Switch to session tab 9 | [E: packages/tui/src/config/keybind.ts:162] |
| 113 | `session.tab.select.10` | `"<leader>0,ctrl+0"` | Switch to session tab 10 | [E: packages/tui/src/config/keybind.ts:163] |
| 114 | `stash.delete` | `"ctrl+d"` | Delete stash entry | [E: packages/tui/src/config/keybind.ts:165] |
| 115 | `model.dialog.provider` | `"ctrl+a"` | Open provider list from model dialog | [E: packages/tui/src/config/keybind.ts:166] |
| 116 | `model.dialog.favorite` | `"ctrl+f"` | Toggle model favorite status | [E: packages/tui/src/config/keybind.ts:167] |
| 117 | `model.dialog.usage` | `"none"` | Deprecated: usage moved to /usage | [E: packages/tui/src/config/keybind.ts:169] |
| 118 | `model.list` | `"<leader>m"` | List available models | [E: packages/tui/src/config/keybind.ts:170] |
| 119 | `model.cycle_recent` | `"f2"` | Next recently used model | [E: packages/tui/src/config/keybind.ts:171] |
| 120 | `model.cycle_recent_reverse` | `"shift+f2"` | Previous recently used model | [E: packages/tui/src/config/keybind.ts:172] |
| 121 | `model.cycle_favorite` | `"none"` | Next favorite model | [E: packages/tui/src/config/keybind.ts:173] |
| 122 | `model.cycle_favorite_reverse` | `"none"` | Previous favorite model | [E: packages/tui/src/config/keybind.ts:174] |
| 123 | `mcp.list` | `"none"` | List MCP servers | [E: packages/tui/src/config/keybind.ts:175] |
| 124 | `usage.show` | `"none"` | View usage limits | [E: packages/tui/src/config/keybind.ts:176] |
| 125 | `provider.connect` | `"none"` | Connect integration | [E: packages/tui/src/config/keybind.ts:177] |
| 126 | `agent.list` | `"<leader>a"` | List agents | [E: packages/tui/src/config/keybind.ts:178] |
| 127 | `agent.cycle` | `"shift+tab"` | Next agent | [E: packages/tui/src/config/keybind.ts:179] |
| 128 | `agent.cycle.reverse` | `"none"` | Previous agent | [E: packages/tui/src/config/keybind.ts:180] |
| 129 | `variant.cycle` | `"ctrl+t"` | Cycle model variants | [E: packages/tui/src/config/keybind.ts:181] |
| 130 | `variant.list` | `"none"` | List model variants | [E: packages/tui/src/config/keybind.ts:182] |
| 131 | `session.page.up` | `"pageup,ctrl+alt+b,kppageup"` | Scroll messages up by one page | [E: packages/tui/src/config/keybind.ts:184] |
| 132 | `session.page.down` | `"pagedown,ctrl+alt+f,kppagedown"` | Scroll messages down by one page | [E: packages/tui/src/config/keybind.ts:185] |
| 133 | `session.line.up` | `"ctrl+alt+y"` | Scroll messages up by one line | [E: packages/tui/src/config/keybind.ts:186] |
| 134 | `session.line.down` | `"ctrl+alt+e"` | Scroll messages down by one line | [E: packages/tui/src/config/keybind.ts:187] |
| 135 | `session.half.page.up` | `"ctrl+alt+u"` | Scroll messages up by half page | [E: packages/tui/src/config/keybind.ts:188] |
| 136 | `session.half.page.down` | `"ctrl+alt+d"` | Scroll messages down by half page | [E: packages/tui/src/config/keybind.ts:189] |
| 137 | `session.first` | `"ctrl+g,home,alt+home,kphome"` | Navigate to first message | [E: packages/tui/src/config/keybind.ts:190] |
| 138 | `session.last` | `"ctrl+alt+g,end,kpend"` | Navigate to last message | [E: packages/tui/src/config/keybind.ts:191] |
| 139 | `session.message.next` | `"none"` | Navigate to next message | [E: packages/tui/src/config/keybind.ts:192] |
| 140 | `session.message.previous` | `"none"` | Navigate to previous message | [E: packages/tui/src/config/keybind.ts:193] |
| 141 | `session.message.user.next` | `"super+alt+]"` | Navigate to next user message | [E: packages/tui/src/config/keybind.ts:194] |
| 142 | `session.message.user.previous` | `"super+alt+["` | Navigate to previous user message | [E: packages/tui/src/config/keybind.ts:195] |
| 143 | `session.messages_last_user` | `"alt+end"` | Navigate to last user message | [E: packages/tui/src/config/keybind.ts:196] |
| 144 | `messages.copy` | `"<leader>y"` | Copy message | [E: packages/tui/src/config/keybind.ts:197] |
| 145 | `session.undo` | `"<leader>u"` | Undo message | [E: packages/tui/src/config/keybind.ts:198] |
| 146 | `session.redo` | `"<leader>r"` | Redo message | [E: packages/tui/src/config/keybind.ts:199] |
| 147 | `session.toggle.thinking` | `"none"` | Toggle thinking blocks visibility | [E: packages/tui/src/config/keybind.ts:200] |
| 148 | `prompt.submit` | `"none"` | Submit prompt | [E: packages/tui/src/config/keybind.ts:202] |
| 149 | `prompt.queue` | `"<leader>return"` | Queue prompt | [E: packages/tui/src/config/keybind.ts:203] |
| 150 | `prompt.editor_context.clear` | `"none"` | Clear editor context | [E: packages/tui/src/config/keybind.ts:204] |
| 151 | `prompt.images.view` | `"<leader>i"` | View image attachments | [E: packages/tui/src/config/keybind.ts:205] |
| 152 | `prompt.skills` | `"none"` | Open skill selector | [E: packages/tui/src/config/keybind.ts:206] |
| 153 | `prompt.stash` | `"none"` | Stash prompt | [E: packages/tui/src/config/keybind.ts:207] |
| 154 | `prompt.stash.pop` | `"none"` | Pop stashed prompt | [E: packages/tui/src/config/keybind.ts:208] |
| 155 | `prompt.stash.list` | `"none"` | List stashed prompts | [E: packages/tui/src/config/keybind.ts:209] |
| 156 | `prompt.clear` | `"ctrl+c"` | Clear input field | [E: packages/tui/src/config/keybind.ts:211] |
| 157 | `prompt.paste` | `{ key: "ctrl+v", preventDefault: false }` | Paste from clipboard | [E: packages/tui/src/config/keybind.ts:212] |
| 158 | `input.submit` | `"return"` | Submit input | [E: packages/tui/src/config/keybind.ts:213] |
| 159 | `input.newline` | `"shift+return,ctrl+return,alt+return,ctrl+j"` | Insert newline in input | [E: packages/tui/src/config/keybind.ts:214] |
| 160 | `input.move.left` | `"left,ctrl+b"` | Move cursor left in input | [E: packages/tui/src/config/keybind.ts:215] |
| 161 | `input.move.right` | `"right,ctrl+f"` | Move cursor right in input | [E: packages/tui/src/config/keybind.ts:216] |
| 162 | `input.move.up` | `"up"` | Move cursor up in input | [E: packages/tui/src/config/keybind.ts:217] |
| 163 | `input.move.down` | `"down"` | Move cursor down in input | [E: packages/tui/src/config/keybind.ts:218] |
| 164 | `input.select.left` | `"shift+left"` | Select left in input | [E: packages/tui/src/config/keybind.ts:219] |
| 165 | `input.select.right` | `"shift+right"` | Select right in input | [E: packages/tui/src/config/keybind.ts:220] |
| 166 | `input.select.up` | `"shift+up"` | Select up in input | [E: packages/tui/src/config/keybind.ts:221] |
| 167 | `input.select.down` | `"shift+down"` | Select down in input | [E: packages/tui/src/config/keybind.ts:222] |
| 168 | `input.line.home` | `"ctrl+a"` | Move to start of line in input | [E: packages/tui/src/config/keybind.ts:223] |
| 169 | `input.line.end` | `"ctrl+e"` | Move to end of line in input | [E: packages/tui/src/config/keybind.ts:224] |
| 170 | `input.select.line.home` | `"ctrl+shift+a"` | Select to start of line in input | [E: packages/tui/src/config/keybind.ts:225] |
| 171 | `input.select.line.end` | `"ctrl+shift+e"` | Select to end of line in input | [E: packages/tui/src/config/keybind.ts:226] |
| 172 | `input.visual.line.home` | `"alt+a"` | Move to start of visual line in input | [E: packages/tui/src/config/keybind.ts:227] |
| 173 | `input.visual.line.end` | `"alt+e"` | Move to end of visual line in input | [E: packages/tui/src/config/keybind.ts:228] |
| 174 | `input.select.visual.line.home` | `"alt+shift+a"` | Select to start of visual line in input | [E: packages/tui/src/config/keybind.ts:229] |
| 175 | `input.select.visual.line.end` | `"alt+shift+e"` | Select to end of visual line in input | [E: packages/tui/src/config/keybind.ts:230] |
| 176 | `input.buffer.home` | `"none"` | Move to start of buffer in input | [E: packages/tui/src/config/keybind.ts:231] |
| 177 | `input.buffer.end` | `"none"` | Move to end of buffer in input | [E: packages/tui/src/config/keybind.ts:232] |
| 178 | `input.select.buffer.home` | `"shift+home"` | Select to start of buffer in input | [E: packages/tui/src/config/keybind.ts:233] |
| 179 | `input.select.buffer.end` | `"shift+end"` | Select to end of buffer in input | [E: packages/tui/src/config/keybind.ts:234] |
| 180 | `input.delete.line` | `"ctrl+shift+d"` | Delete line in input | [E: packages/tui/src/config/keybind.ts:235] |
| 181 | `input.delete.to.line.end` | `"ctrl+k"` | Delete to end of line in input | [E: packages/tui/src/config/keybind.ts:236] |
| 182 | `input.delete.to.line.start` | `"ctrl+u"` | Delete to start of line in input | [E: packages/tui/src/config/keybind.ts:237] |
| 183 | `input.backspace` | `"backspace,shift+backspace"` | Backspace in input | [E: packages/tui/src/config/keybind.ts:238] |
| 184 | `input.delete` | `"ctrl+d,delete,shift+delete"` | Delete character in input | [E: packages/tui/src/config/keybind.ts:239] |
| 185 | `input.undo` | `"ctrl+-,super+z"` | Undo in input | [E: packages/tui/src/config/keybind.ts:240] |
| 186 | `input.redo` | `"ctrl+.,super+shift+z"` | Redo in input | [E: packages/tui/src/config/keybind.ts:241] |
| 187 | `input.word.forward` | `"alt+f,alt+right,ctrl+right"` | Move word forward in input | [E: packages/tui/src/config/keybind.ts:242] |
| 188 | `input.word.backward` | `"alt+b,alt+left,ctrl+left"` | Move word backward in input | [E: packages/tui/src/config/keybind.ts:243] |
| 189 | `input.select.word.forward` | `"alt+shift+f,alt+shift+right"` | Select word forward in input | [E: packages/tui/src/config/keybind.ts:244] |
| 190 | `input.select.word.backward` | `"alt+shift+b,alt+shift+left"` | Select word backward in input | [E: packages/tui/src/config/keybind.ts:245] |
| 191 | `input.delete.word.forward` | `"alt+d,alt+delete,ctrl+delete"` | Delete word forward in input | [E: packages/tui/src/config/keybind.ts:246] |
| 192 | `input.delete.word.backward` | `"ctrl+w,ctrl+backspace,alt+backspace"` | Delete word backward in input | [E: packages/tui/src/config/keybind.ts:247] |
| 193 | `input.select.all` | `"super+a"` | Select all in input | [E: packages/tui/src/config/keybind.ts:248] |
| 194 | `prompt.history.previous` | `"up"` | Previous history item | [E: packages/tui/src/config/keybind.ts:249] |
| 195 | `prompt.history.next` | `"down"` | Next history item | [E: packages/tui/src/config/keybind.ts:250] |
| 196 | `composer.subagent.up` | `"up"` | Previous subagent | [E: packages/tui/src/config/keybind.ts:252] |
| 197 | `composer.subagent.down` | `"down"` | Next subagent | [E: packages/tui/src/config/keybind.ts:253] |
| 198 | `composer.subagent.select` | `"return"` | Navigate to subagent | [E: packages/tui/src/config/keybind.ts:254] |
| 199 | `composer.subagent.interrupt` | `"ctrl+d"` | Interrupt subagent | [E: packages/tui/src/config/keybind.ts:255] |
| 200 | `composer.shell.up` | `"up"` | Previous shell | [E: packages/tui/src/config/keybind.ts:256] |
| 201 | `composer.shell.down` | `"down"` | Next shell | [E: packages/tui/src/config/keybind.ts:257] |
| 202 | `composer.shell.select` | `"return"` | View shell output | [E: packages/tui/src/config/keybind.ts:258] |
| 203 | `composer.shell.kill` | `"ctrl+d"` | Kill shell command | [E: packages/tui/src/config/keybind.ts:259] |
| 204 | `composer.script.up` | `"up"` | Previous script | [E: packages/tui/src/config/keybind.ts:260] |
| 205 | `composer.script.down` | `"down"` | Next script | [E: packages/tui/src/config/keybind.ts:261] |
| 206 | `composer.script.cancel` | `"ctrl+d"` | Cancel script | [E: packages/tui/src/config/keybind.ts:262] |
| 207 | `composer.terminal.up` | `"up,k"` | Previous terminal | [E: packages/tui/src/config/keybind.ts:263] |
| 208 | `composer.terminal.down` | `"down,j"` | Next terminal | [E: packages/tui/src/config/keybind.ts:264] |
| 209 | `composer.terminal.select` | `"return"` | Select terminal | [E: packages/tui/src/config/keybind.ts:265] |
| 210 | `dialog.select.prev` | `"up,ctrl+p"` | Move to previous dialog item | [E: packages/tui/src/config/keybind.ts:267] |
| 211 | `dialog.select.next` | `"down,ctrl+n"` | Move to next dialog item | [E: packages/tui/src/config/keybind.ts:268] |
| 212 | `dialog.select.page_up` | `"pageup"` | Move up one page in dialog | [E: packages/tui/src/config/keybind.ts:269] |
| 213 | `dialog.select.page_down` | `"pagedown"` | Move down one page in dialog | [E: packages/tui/src/config/keybind.ts:270] |
| 214 | `dialog.select.home` | `"home"` | Move to first dialog item | [E: packages/tui/src/config/keybind.ts:271] |
| 215 | `dialog.select.end` | `"end"` | Move to last dialog item | [E: packages/tui/src/config/keybind.ts:272] |
| 216 | `dialog.select.submit` | `"return"` | Submit selected dialog item | [E: packages/tui/src/config/keybind.ts:273] |
| 217 | `dialog.prompt.submit` | `"return"` | Submit dialog prompt | [E: packages/tui/src/config/keybind.ts:274] |
| 218 | `dialog.integration.rename` | `"ctrl+r"` | Rename integration account | [E: packages/tui/src/config/keybind.ts:275] |
| 219 | `dialog.integration.delete` | `"ctrl+d"` | Delete integration account | [E: packages/tui/src/config/keybind.ts:276] |
| 220 | `dialog.integration.copy` | `"tab"` | Copy authorization link | [E: packages/tui/src/config/keybind.ts:277] |
| 221 | `dialog.worktree.generate` | `"tab"` | Generate worktree name | [E: packages/tui/src/config/keybind.ts:278] |
| 222 | `dialog.move_session.new` | `"ctrl+a"` | New worktree | [E: packages/tui/src/config/keybind.ts:279] |
| 223 | `dialog.move_session.move` | `"ctrl+m"` | Move session to worktree | [E: packages/tui/src/config/keybind.ts:280] |
| 224 | `dialog.move_session.delete` | `"ctrl+d"` | Delete worktree | [E: packages/tui/src/config/keybind.ts:281] |
| 225 | `dialog.move_session.refresh` | `"ctrl+r"` | Refresh worktrees | [E: packages/tui/src/config/keybind.ts:282] |
| 226 | `prompt.autocomplete.prev` | `"up,ctrl+p"` | Move to previous autocomplete item | [E: packages/tui/src/config/keybind.ts:283] |
| 227 | `prompt.autocomplete.next` | `"down,ctrl+n"` | Move to next autocomplete item | [E: packages/tui/src/config/keybind.ts:284] |
| 228 | `prompt.autocomplete.hide` | `"escape"` | Hide autocomplete | [E: packages/tui/src/config/keybind.ts:285] |
| 229 | `prompt.autocomplete.select` | `"return"` | Select autocomplete item | [E: packages/tui/src/config/keybind.ts:286] |
| 230 | `prompt.autocomplete.complete` | `"tab"` | Complete autocomplete item | [E: packages/tui/src/config/keybind.ts:287] |
| 231 | `permission.prompt.fullscreen` | `"ctrl+f"` | Toggle permission prompt fullscreen | [E: packages/tui/src/config/keybind.ts:288] |
| 232 | `plugins.toggle` | `"return"` | Toggle plugin | [E: packages/tui/src/config/keybind.ts:289] |
| 233 | `dialog.mcp.toggle` | `"space"` | Toggle MCP server | [E: packages/tui/src/config/keybind.ts:290] |
| 234 | `dialog.plugins.error` | `"space"` | View plugin error | [E: packages/tui/src/config/keybind.ts:291] |
| 235 | `dialog.plugins.update` | `"ctrl+u"` | Update plugin from plugin dialog | [E: packages/tui/src/config/keybind.ts:292] |
| 236 | `dialog.plugins.check` | `"ctrl+r"` | Check for plugin updates from plugin dialog | [E: packages/tui/src/config/keybind.ts:293] |
| 237 | `terminal.suspend` | `"ctrl+z"` | Suspend terminal | [E: packages/tui/src/config/keybind.ts:295] |
| 238 | `terminal.title.toggle` | `"none"` | Toggle terminal title | [E: packages/tui/src/config/keybind.ts:296] |
| 239 | `plugins.list` | `"none"` | Open plugin manager dialog | [E: packages/tui/src/config/keybind.ts:297] |
| 240 | `which-key.toggle` | `"ctrl+alt+k"` | Toggle which-key panel | [E: packages/tui/src/config/keybind.ts:299] |
| 241 | `which-key.layout.toggle` | `"ctrl+alt+shift+k"` | Switch which-key layout | [E: packages/tui/src/config/keybind.ts:300] |
| 242 | `which-key.pending.toggle` | `"ctrl+alt+shift+p"` | Toggle which-key pending preview | [E: packages/tui/src/config/keybind.ts:301] |
| 243 | `which-key.group.previous` | `"ctrl+alt+left,ctrl+alt+["` | Previous which-key group | [E: packages/tui/src/config/keybind.ts:302] |
| 244 | `which-key.group.next` | `"ctrl+alt+right,ctrl+alt+]"` | Next which-key group | [E: packages/tui/src/config/keybind.ts:303] |
| 245 | `which-key.scroll.up` | `"ctrl+alt+up,ctrl+alt+p"` | Scroll which-key up | [E: packages/tui/src/config/keybind.ts:304] |
| 246 | `which-key.scroll.down` | `"ctrl+alt+down,ctrl+alt+n"` | Scroll which-key down | [E: packages/tui/src/config/keybind.ts:305] |
| 247 | `which-key.page.up` | `"ctrl+alt+pageup"` | Page which-key up | [E: packages/tui/src/config/keybind.ts:306] |
| 248 | `which-key.page.down` | `"ctrl+alt+pagedown"` | Page which-key down | [E: packages/tui/src/config/keybind.ts:307] |
| 249 | `which-key.home` | `"ctrl+alt+home"` | Jump to first which-key binding | [E: packages/tui/src/config/keybind.ts:308] |
| 250 | `which-key.end` | `"ctrl+alt+end"` | Jump to last which-key binding | [E: packages/tui/src/config/keybind.ts:309] |
| 251 | `media.pip.toggle` | `"<leader>p"` | Play or pause the picture-in-picture video | [E: packages/tui/src/config/keybind.ts:311] |
| 252 | `media.pip.expand` | `"<leader>o"` | Open the picture-in-picture video in the media viewer | [E: packages/tui/src/config/keybind.ts:312] |
| 253 | `media.pip.close` | `"none"` | Close the picture-in-picture video | [E: packages/tui/src/config/keybind.ts:313] |

## Sources

- `packages/tui/src/config/keybind.ts`
- `packages/tui/src/config/v1/keybind.ts`
- `packages/tui/src/context/keymap.tsx`

## 相关

- [tui.keybindings](../subsystems/tui/keybindings.md) — TUI Keymap 分层与输入模式机制
- [config.tui](../surface/config/tui.md) — `tui.json` 中 `keybinds` 配置项说明
- [ref.tui-api](tui-api.md) — 插件侧 `context.keymap` API
- [ref.tui-dialogs](tui-dialogs.md) — 弹窗类交互组件目录
