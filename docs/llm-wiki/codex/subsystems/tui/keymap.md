---
id: subsys.tui.keymap
title: TUI Keymap 与两段式快捷键
kind: subsystem
tier: T2
source: [codex-rs/config/src/tui_keymap.rs, codex-rs/tui/src/keymap.rs, codex-rs/tui/src/keymap/bindings.rs, codex-rs/tui/src/keymap/chords.rs, codex-rs/tui/src/keymap_setup.rs, codex-rs/tui/src/keymap_setup/capture.rs, codex-rs/tui/src/app/input.rs, codex-rs/tui/src/app/event_dispatch.rs, codex-rs/tui/src/chatwidget/keymap_picker.rs, codex-rs/tui/src/vim_search.rs, codex-rs/tui/src/bottom_pane/textarea/vim_search.rs, codex-rs/tui/src/bottom_pane/chat_composer.rs, codex-rs/tui/src/bottom_pane/textarea.rs, codex-rs/tui/src/bottom_pane/mod.rs, codex-rs/tui/src/startup_draft.rs, codex-rs/tui/src/bottom_pane/request_user_input/mod.rs, codex-rs/tui/src/bottom_pane/mcp_server_elicitation.rs]
symbols: [TuiKeymap, RuntimeKeymap, KeymapContext, KeymapActionId, RuntimeChordKeymap, KeyChordMatcher, KeymapCaptureView, App::route_key_chord_event, TuiVimSearchKeymap, KeymapContext::VimSearch]
related: [config.ui-tui, command.model-mode, subsys.tui.architecture, subsys.tui.event-system, subsys.tui.bottom-pane, subsys.tui.overlays-dialogs]
evidence: explicit
status: verified
updated: c38deaad74
---

> TUI keymap 子系统把 `[tui.keymap]` 的持久化配置解析成 context-aware runtime bindings；目标版本同时支持单键和最多两段的 chord，并让 `/keymap` picker 复用同一套解析、冲突校验与在线更新路径。composer、textarea、startup draft、notes overlay 都通过同一份 `RuntimeKeymap` 安装 editor bindings。[E: codex-rs/config/src/tui_keymap.rs:617][E: codex-rs/tui/src/keymap.rs:812][E: codex-rs/tui/src/bottom_pane/chat_composer.rs:1136][E: codex-rs/tui/src/bottom_pane/textarea.rs:271]

## 能回答的问题

- `[tui.keymap]` 的 context、action、fallback 与显式 unbind 如何表达？
- `ctrl-x ctrl-s` 怎样被解析、等待、取消并分发到既有 action handler？
- 两段式快捷键为什么不能遮蔽现有单键或使用某些保留键？
- `/keymap` 怎样 capture、校验、持久化并立即刷新 live bindings？
- editor keymap 如何在 composer、textarea、startup draft 和 notes overlay 之间共享？

## 配置模型与 runtime resolution

`KeybindingSpec` 保存规范化后的单键或两段 chord；字符串中的空白分隔 stroke，数组表达多个备选 binding 而不是一个 chord，空数组则显式 unbind。解析最多接受两段，并把每段分别 canonicalize 后再用一个空格连接。[E: codex-rs/config/src/tui_keymap.rs:35][E: codex-rs/config/src/tui_keymap.rs:45][E: codex-rs/config/src/tui_keymap.rs:85][E: codex-rs/config/src/tui_keymap.rs:86][E: codex-rs/config/src/tui_keymap.rs:87][E: codex-rs/config/src/tui_keymap.rs:698]

`TuiKeymap` 现有 **12** 个配置 context：`global`、`chat`、`composer`、`editor`、`vim_normal`、`vim_operator`、`vim_search`、`vim_text_object`、`pager`、`list`、`agents`、`approval`。`agents` context 覆盖 command center（含 `new_task` / `new_worktree` 绑定）。runtime `KeymapContext` 另有 `Voice`（config_name 仍映射到 `chat`，并与 `Pager` overlap）。四个 Vim context（含 `VimSearch`）允许 plain-character chord prefix。[E: codex-rs/config/src/tui_keymap.rs:617][E: codex-rs/config/src/tui_keymap.rs:639][E: codex-rs/config/src/tui_keymap.rs:641][E: codex-rs/tui/src/keymap/bindings.rs:15][E: codex-rs/tui/src/keymap/bindings.rs:19][E: codex-rs/tui/src/keymap/bindings.rs:36][E: codex-rs/tui/src/keymap/bindings.rs:50]

`TuiVimSearchKeymap` 暴露 `forward` / `backward` / `next` / `previous`（默认 `/` `?` `n` `N`）。查询文本存在 `codex-rs/tui/src/vim_search.rs`：按 grapheme 匹配、调用方负责导航与 operator range；textarea 的 `VimSearch` 在 footer 编辑 query，接受后 wrap、跳过 atomic elements，且不改 buffer。[E: codex-rs/config/src/tui_keymap.rs:458][E: codex-rs/config/src/tui_keymap.rs:460][E: codex-rs/tui/src/vim_search.rs:24][E: codex-rs/tui/src/vim_search.rs:29][E: codex-rs/tui/src/bottom_pane/textarea/vim_search.rs:27]

`RuntimeKeymap` 现在是 `Arc<RuntimeKeymapData>` 的包装。`from_config` 按 context override、支持的 global fallback、built-in defaults 解析；`for_session(keymap, workspace)` 在 classic（非 workspace）模式下不让 pane 类快捷键占用按键或 chord prefix。单键冲突校验后再校验 chord，并把内部 dispatch binding 安装回已有 action binding set，UI handler 不直接解释 raw config。[E: codex-rs/tui/src/keymap.rs:99][E: codex-rs/tui/src/keymap.rs:812][E: codex-rs/tui/src/keymap.rs:819][E: codex-rs/tui/src/keymap.rs:821][E: codex-rs/tui/src/keymap.rs:823][E: codex-rs/tui/src/keymap.rs:847][E: codex-rs/tui/src/keymap.rs:856][E: codex-rs/tui/src/keymap/chords.rs:847]

## Chord matcher 与分发

`RuntimeChordKeymap` 从有效配置中提取两段 binding，并保留用户声明顺序给 shortcut hints；`KeyChordMatcher` 只有一个 pending prefix。普通 prefix 等待 1 秒，context 改变或超时清除；`leader <key>` 形式（`global.leader` 配置 leader 键）的 prefix 可为 persistent，不受超时限制。pending 超过 350ms 才显示 `ShortcutHud` 提示。[E: codex-rs/tui/src/keymap/chords.rs:431][E: codex-rs/tui/src/keymap/chords.rs:33][E: codex-rs/tui/src/keymap/chords.rs:32][E: codex-rs/tui/src/keymap/chords.rs:383][E: codex-rs/tui/src/keymap/chords.rs:432][E: codex-rs/tui/src/keymap/chords.rs:748][E: codex-rs/tui/src/keymap/chords.rs:749][E: codex-rs/tui/src/keymap/chords.rs:774][E: codex-rs/tui/src/keymap/chords.rs:825][E: codex-rs/config/src/tui_keymap.rs:147][E: codex-rs/config/src/tui_keymap.rs:687]

首键命中 prefix 时 matcher 返回 `Pending`；第二键命中返回内部 function-key event，plain `Esc` 返回 `Cancelled`。第二键不匹配时旧 prefix 不会被重放，当前第二键仍可继续作为新的 prefix 或普通 key；实现刻意不缓存普通输入。[E: codex-rs/tui/src/keymap/chords.rs:800][E: codex-rs/tui/src/keymap/chords.rs:804][E: codex-rs/tui/src/keymap/chords.rs:840][E: codex-rs/tui/src/keymap/chords.rs:843]

完成的 chord 被编码成 `F25..=F255` 内部 token（`MAX_FUNCTION_KEY + 1` 到 `u8::MAX`），并追加到目标 action 的既有 binding set，从而继续走原 action handlers，而不是建立第二套 dispatch table。[E: codex-rs/config/src/tui_keymap.rs:32][E: codex-rs/tui/src/keymap/chords.rs:35][E: codex-rs/tui/src/keymap/chords.rs:36][E: codex-rs/tui/src/keymap/chords.rs:847][E: codex-rs/tui/src/keymap/chords.rs:874][E: codex-rs/tui/src/keymap/chords.rs:881]

`App::route_key_chord_event` 根据当前 overlay/composer context 驱动 matcher；`Pending` 时吞掉首键并请求重绘，过期由 `expire_pending_key_chord` 在非输入事件上清除。[E: codex-rs/tui/src/app/input.rs:136][E: codex-rs/tui/src/app/input.rs:322][E: codex-rs/tui/src/app.rs:1259]

## 冲突与安全约束

chord prefix 不得遮蔽会在重叠 context 中生效的单键；相同 chord 也不能绑定到重叠 context 的不同 action。[E: codex-rs/tui/src/keymap/chords.rs:941][E: codex-rs/tui/src/keymap/chords.rs:961][E: codex-rs/tui/src/keymap/chords.rs:978]

非 Vim 且非 Agents/command-center 的 character prefix 必须带 Ctrl/Alt，以免截获普通文本（Vim 靠 `allows_plain_chord_prefix`，Agents 有单独豁免，错误文案也允许 command-center 无 ctrl/alt 的 prefix）；Windows 上可能代表 AltGr 的 Ctrl-Alt character prefix 也会被拒绝。plain `Esc` 保留给取消，Unix 的 `Ctrl-Z` 保留给 suspend，main/list/approval surface 的固定快捷键也参与 reserved-stroke 校验。[E: codex-rs/tui/src/keymap/chords.rs:1010][E: codex-rs/tui/src/keymap/chords.rs:1014][E: codex-rs/tui/src/keymap/chords.rs:1025][E: codex-rs/tui/src/keymap/chords.rs:1028][E: codex-rs/tui/src/keymap/chords.rs:1031][E: codex-rs/tui/src/keymap/chords.rs:1069][E: codex-rs/tui/src/keymap/chords.rs:1086]

## `/keymap` 编辑闭环

`/keymap` picker 先用当前 config 重建 `RuntimeKeymap`，无效配置直接显示错误；action menu 再选择 replace/add/remove，capture view 捕获单键或恰好两段 chord，只发出 canonical `KeymapCaptured` event，本身不写 config。[E: codex-rs/tui/src/chatwidget/keymap_picker.rs:29][E: codex-rs/tui/src/chatwidget/keymap_picker.rs:30][E: codex-rs/tui/src/keymap_setup.rs:139][E: codex-rs/tui/src/keymap_setup/capture.rs:27][E: codex-rs/tui/src/keymap_setup/capture.rs:36]

app dispatcher 用最新 raw config 与 runtime snapshot 应用 edit；`KeymapCaptured` 进入 `apply_keymap_capture`，成功时通过 `ConfigEditsBuilder` 持久化，并调用 `apply_keymap_update` 同步 App / ChatWidget / BottomPane 的 runtime bindings。[E: codex-rs/tui/src/app/event_dispatch.rs:2525][E: codex-rs/tui/src/app/event_dispatch.rs:2619]

## 跨 composer 组件共享 editor keymap

`tui.keymap.editor` 不是 composer 私有表。`BottomPane::set_keymap_bindings` 把同一份 `RuntimeKeymap` 交给 composer；composer 再把它交给 embedded textarea，并同时更新 submit/queue/history-search。startup draft、request-user-input notes 和 MCP elicitation 都走 `ChatComposer::set_keymap_bindings`，因此 remap 一次就会同时影响这些 surface。[E: codex-rs/tui/src/bottom_pane/mod.rs:647][E: codex-rs/tui/src/bottom_pane/chat_composer.rs:1136][E: codex-rs/tui/src/bottom_pane/textarea.rs:271][E: codex-rs/tui/src/startup_draft.rs:370][E: codex-rs/tui/src/bottom_pane/request_user_input/mod.rs:217][E: codex-rs/tui/src/bottom_pane/mcp_server_elicitation.rs:781]

## Gotchas

- 用户数组是 alternatives，只有单个字符串内部的空格才形成 chord。[E: codex-rs/config/src/tui_keymap.rs:85][E: codex-rs/config/src/tui_keymap.rs:86][E: codex-rs/config/src/tui_keymap.rs:87]
- chord matcher 不重放已经消费的 prefix；把常用文本键放在非 Vim prefix 会被校验拒绝。[E: codex-rs/tui/src/keymap/chords.rs:722][E: codex-rs/tui/src/keymap/chords.rs:1025]
- capture 与配置持久化分层；直接改 `ChatWidget.config.tui_keymap` 会让可见 hint 与 active handler 漂移。[E: codex-rs/tui/src/keymap_setup/capture.rs:27][E: codex-rs/tui/src/app/event_dispatch.rs:2525][E: codex-rs/tui/src/app/event_dispatch.rs:2619]

## Sources

- `codex-rs/config/src/tui_keymap.rs`
- `codex-rs/tui/src/keymap.rs`
- `codex-rs/tui/src/keymap/bindings.rs`
- `codex-rs/tui/src/keymap/chords.rs`
- `codex-rs/tui/src/keymap_setup.rs`
- `codex-rs/tui/src/keymap_setup/capture.rs`
- `codex-rs/tui/src/app/input.rs`
- `codex-rs/tui/src/app/event_dispatch.rs`
- `codex-rs/tui/src/chatwidget/keymap_picker.rs`
- `codex-rs/tui/src/vim_search.rs`
- `codex-rs/tui/src/bottom_pane/textarea/vim_search.rs`
- `codex-rs/tui/src/bottom_pane/chat_composer.rs`
- `codex-rs/tui/src/bottom_pane/textarea.rs`
- `codex-rs/tui/src/bottom_pane/mod.rs`
- `codex-rs/tui/src/startup_draft.rs`
- `codex-rs/tui/src/bottom_pane/request_user_input/mod.rs`
- `codex-rs/tui/src/bottom_pane/mcp_server_elicitation.rs`

## 相关

- `config.ui-tui`: `[tui.keymap]` 的配置入口。
- `command.model-mode`: `/keymap` command catalog。
- `subsys.tui.event-system`: physical key 到 internal dispatch event 的上层路由。
- `subsys.tui.bottom-pane`: picker、capture view 和 composer action handlers。
