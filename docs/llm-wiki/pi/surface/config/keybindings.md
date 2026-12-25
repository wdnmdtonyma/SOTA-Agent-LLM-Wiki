---
id: surface.config.keybindings
title: 键位绑定与自定义
kind: surface
tier: T1
pkg: coding-agent
source:
 - packages/coding-agent/src/core/keybindings.ts
 - packages/coding-agent/src/core/keybindings-schema.ts
 - packages/coding-agent/docs/keybindings.md
 - packages/tui/src/keybindings.ts
 - packages/tui/src/keys.ts
 - packages/coding-agent/src/config.ts
 - packages/coding-agent/src/core/slash-commands.ts
 - packages/coding-agent/src/modes/interactive/interactive-mode.ts
 - packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts
 - packages/coding-agent/src/modes/interactive/components/model-selector.ts
 - packages/coding-agent/src/modes/interactive/components/thinking-selector.ts
 - packages/coding-agent/src/modes/interactive/components/login-dialog.ts
 - packages/coding-agent/src/modes/interactive/components/auth-url.ts
 - packages/coding-agent/src/extensions/mcp/ui.ts
 - packages/coding-agent/docs/settings.md
symbols:
 - KEYBINDINGS
 - KeybindingsManager
 - KeybindingsSchema
 - migrateKeybindingsConfig
 - AppKeybindings
 - TUI_KEYBINDINGS
 - KeyId
 - useWindowsKeybindings
related:
 - subsys.coding-agent.keybindings
 - ref.coding-agent.default-keybindings
 - subsys.tui.keybinding-matching
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `keybindings.json` 是 pi-coding-agent 的用户可见键位配置面:用户用 namespaced action id 覆盖默认快捷键,interactive mode 启动和 `/reload` 时把它读入同一个 app keybinding manager。

## 能回答的问题

- pi 的自定义键位文件放在哪里,默认路径和环境变量改写有什么关系?
- `keybindings.json` 的 JSON shape 是什么,单个快捷键和多个快捷键怎样写?
- action id 为什么是 `tui.*` 与 `app.*` 两类,默认键位从哪些源码表合并?
- 修改键位后怎样热加载,`/reload` 具体刷新哪一个 manager?
- legacy 的 `cursorUp`、`expandTools` 这类旧名字会怎样迁移?
- key format 文档、TypeScript `KeyId` 类型和终端支持之间有哪些边界?
- `app.message.copy` 在 OAuth 登录屏上复制什么?

## 用户入口

用户文档把自定义键位入口写成 `<agent-dir>/keybindings.json`，默认 agent directory 是 `~/.pi/agent`；每个 action 可以绑一个 key 或 key 列表，并支持 `"$schema": "https://pi.dev/schemas/keybindings.schema.json"` 提供编辑器补全与校验 [E: packages/coding-agent/docs/keybindings.md:9] [E: packages/coding-agent/docs/keybindings.md:11] [E: packages/coding-agent/docs/keybindings.md:15]。源码里的 `KeybindingsSchema` 由 `KEYBINDINGS` 生成，含可选 `$schema` 且 `additionalProperties` 复用 `KeybindingValueSchema` [E: packages/coding-agent/src/core/keybindings-schema.ts:7] [E: packages/coding-agent/src/core/keybindings-schema.ts:8] [E: packages/coding-agent/src/core/keybindings-schema.ts:11] [E: packages/coding-agent/src/core/keybindings-schema.ts:19] [E: packages/coding-agent/src/core/keybindings-schema.ts:20]。源码里的默认 agent config directory 由 `getAgentDir()` 返回 `homedir() + CONFIG_DIR_NAME + "agent"`,其中 `CONFIG_DIR_NAME` 来自包配置或默认 `.pi`,所以默认路径与用户文档的 `~/.pi/agent` 对齐 [E: packages/coding-agent/src/config.ts:606] [E: packages/coding-agent/src/config.ts:637] [E: packages/coding-agent/src/config.ts:651]。

`getAgentDir()` 先检查 `ENV_AGENT_DIR`,有值时展开 `~` 并直接返回,因此 `keybindings.json` 的实际目录可被 agent-dir 环境变量改写;`ENV_AGENT_DIR` 的名字由 `APP_NAME.toUpperCase()` 拼出,当前源码形态是 product app name 加 `_CODING_AGENT_DIR` [E: packages/coding-agent/src/config.ts:610] [E: packages/coding-agent/src/config.ts:651] [E: packages/coding-agent/src/config.ts:640] [I]。

## 配置语法

`keybindings.json` 是一个 object:键是 namespaced keybinding id,值是一个 key string 或 key string array;用户文档的 custom-config 例子把 `tui.editor.historyPrevious` 绑到 `"ctrl+p"`、`tui.editor.historyNext` 绑到 `"ctrl+n"`、`tui.editor.deleteWordBackward` 绑到 `["ctrl+w", "alt+backspace"]` 。文档也明确说 user config overrides defaults 。

源码的 sanitizer 与文档 shape 对齐:`toKeybindingsConfig(value)` 会跳过 `$schema`，并用预编译的 TypeBox `Compile(KeybindingValueSchema)` 校验每个 binding 值，其它不合法 value 被忽略 [E: packages/coding-agent/src/core/keybindings.ts:268] [E: packages/coding-agent/src/core/keybindings.ts:270] [E: packages/coding-agent/src/core/keybindings.ts:273] [E: packages/coding-agent/src/core/keybindings.ts:274]。这个过滤只检查 value shape,不校验 action id 是否存在于 `KEYBINDINGS`,未知 action id 能进入 user bindings object,但 pi-tui manager 在 rebuild 时只对 definitions 中存在的 id 建立有效按键映射 [E: packages/coding-agent/src/core/keybindings.ts:274] [E: packages/tui/src/keybindings.ts:248] [E: packages/tui/src/keybindings.ts:249] [E: packages/tui/src/keybindings.ts:263] [I]。

## Action id 与默认表

配置文件使用 pi 内部和 extension API 共同使用的 namespaced keybinding ids [E: packages/coding-agent/docs/keybindings.md:3]。`tui.*` action 来自 pi-tui 的 `TUI_KEYBINDINGS`,覆盖编辑器、输入框、通用选择列表，以及 alt-screen viewport 动作:`pageUp`/`pageDown`、`halfPageUp`/`halfPageDown`、`lineUp`/`lineDown`、`previousPrompt`/`nextPrompt`、`search`/`searchNext`/`searchPrevious`/`searchClose`、`top`/`bottom` [E: packages/tui/src/keybindings.ts:45] [E: packages/tui/src/keybindings.ts:47] [E: packages/tui/src/keybindings.ts:53] [E: packages/tui/src/keybindings.ts:57] [E: packages/tui/src/keybindings.ts:160] [E: packages/tui/src/keybindings.ts:210]。

`tui.editor.cursorLineStart` 的 `defaultKeys` 是 `home` 与 `ctrl+a`，`tui.editor.cursorLineEnd` 是 `end` 与 `ctrl+e`。[E: packages/tui/src/keybindings.ts:98] [E: packages/tui/src/keybindings.ts:99] [E: packages/tui/src/keybindings.ts:102] [E: packages/tui/src/keybindings.ts:103] `tui.altScreen.top` / `bottom` 的 `defaultKeys` 是 `ctrl+home` / `ctrl+end`，fullscreen viewport 滚到顶或底用这两项。[E: packages/tui/src/keybindings.ts:208] [E: packages/tui/src/keybindings.ts:209] `KEYBINDINGS` 只覆盖 `tui.editor.undo` 与 `tui.altScreen.previousPrompt` / `nextPrompt` / `search`，所以上面四项保持 TUI 默认；裸 `home` / `end` 留在 editor 行首/行尾。用户文档的同名表在 `packages/coding-agent/docs/keybindings.md`，默认键以 `packages/tui/src/keybindings.ts` 为准。[E: packages/coding-agent/src/core/keybindings.ts:182] [E: packages/coding-agent/src/core/keybindings.ts:183] [E: packages/coding-agent/src/core/keybindings.ts:187] [E: packages/coding-agent/src/core/keybindings.ts:191] [E: packages/coding-agent/src/core/keybindings.ts:195]

`app.*` action 来自 pi-coding-agent 的 `APP_KEYBINDINGS`（推导 `AppKeybinding` / `AppKeybindings`）并合入 `KEYBINDINGS`，覆盖取消、清屏、模型切换、会话树、session 操作和 scoped models selector 等产品动作 [E: packages/coding-agent/src/core/keybindings.ts:27] [E: packages/coding-agent/src/core/keybindings.ts:174] [E: packages/coding-agent/src/core/keybindings.ts:175] [E: packages/coding-agent/src/core/keybindings.ts:181]。

`KEYBINDINGS` 是 surface 层默认键位的合并表:它先展开 `TUI_KEYBINDINGS`,再覆盖 `tui.editor.undo` 与三条 `tui.altScreen.*` 默认键,最后展开 `APP_KEYBINDINGS` 并用 `satisfies KeybindingDefinitions` 做静态约束 [E: packages/coding-agent/src/core/keybindings.ts:181] [E: packages/coding-agent/src/core/keybindings.ts:182] [E: packages/coding-agent/src/core/keybindings.ts:183] [E: packages/coding-agent/src/core/keybindings.ts:187] [E: packages/coding-agent/src/core/keybindings.ts:199] [E: packages/coding-agent/src/core/keybindings.ts:200]。

`useWindowsKeybindings()` 把 native Windows 与 WSL（复用 `isWSL(platform, env)`）算作同一避让面:undo、alt-screen prompt/search、`app.model.cycleBackward`、`app.message.followUp` / `dequeue`、`app.clipboard.pasteImage`（Windows/WSL 默认为 `["alt+v", "ctrl+v"]`）走 Windows/WSL 默认;`app.suspend` 仍只在 native `win32` 取消默认 `ctrl+z` [E: packages/coding-agent/src/core/keybindings.ts:17] [E: packages/coding-agent/src/core/keybindings.ts:21] [E: packages/coding-agent/src/core/keybindings.ts:76] [E: packages/coding-agent/src/core/keybindings.ts:77]。`tui.editor.deleteCharBackward` 与 `tui.editor.deleteCharForward` 分别新增 `shift+backspace` 与 `shift+delete` 默认键 [E: packages/tui/src/keybindings.ts:116] [E: packages/tui/src/keybindings.ts:117] [E: packages/tui/src/keybindings.ts:120] [E: packages/tui/src/keybindings.ts:121]。

`KEYBINDINGS` 当前共 **90** 个 id：`TUI_KEYBINDINGS` 47 个 `tui.*` + `APP_KEYBINDINGS` 43 个 `app.*`（spread 后覆盖 4 个 TUI 默认键，不增加 id）[E: packages/tui/src/keybindings.ts:71] [E: packages/coding-agent/src/core/keybindings.ts:27] [E: packages/coding-agent/src/core/keybindings.ts:174] [E: packages/coding-agent/src/core/keybindings.ts:181] [E: packages/coding-agent/src/core/keybindings.ts:199]。逐项 catalog 见 [ref.coding-agent.default-keybindings](../../reference/default-keybindings.md)。

`app.models.save` 默认 `ctrl+s`,供 `/model` picker 和 scoped models selector 把当前选择写入启动默认;`app.thinking.save` 同样默认 `ctrl+s`,供 `/thinking` picker persist [E: packages/coding-agent/src/core/keybindings.ts:120] [E: packages/coding-agent/src/core/keybindings.ts:38] [E: packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts:384] [E: packages/coding-agent/src/modes/interactive/components/model-selector.ts:423] [E: packages/coding-agent/src/modes/interactive/components/thinking-selector.ts:131] [E: packages/coding-agent/docs/keybindings.md:155] [E: packages/coding-agent/docs/keybindings.md:157]。`app.message.copy` 默认 `ctrl+x`：OAuth 登录屏（`/login`、`/mcp`、`/mcp login`）由 `LoginDialogComponent` / MCP UI 复制 sign-in URL；editor 路径在 fullscreen 且 `fullscreenCopyOnSelect` 关闭时 `preferSelection` 先复制当前 selection，否则复制最后一条 assistant text [E: packages/coding-agent/src/core/keybindings.ts:64] [E: packages/coding-agent/src/modes/interactive/components/login-dialog.ts:307] [E: packages/coding-agent/src/modes/interactive/components/auth-url.ts:22] [E: packages/coding-agent/src/modes/interactive/components/auth-url.ts:31] [E: packages/coding-agent/src/extensions/mcp/ui.ts:224] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3365] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7067] [E: packages/coding-agent/docs/keybindings.md:165] [E: packages/coding-agent/docs/settings.md:103]。

本节点不逐项列出所有默认键位;逐项 catalog 应由 [ref.coding-agent.default-keybindings](../../reference/default-keybindings.md) 覆盖 [I]。当前 `index.json` 与源码已统一到 `KEYBINDINGS`、`migrateKeybindingsConfig`、`KeybindingsManager` 和 `AppKeybindings`;旧名 `DEFAULT_APP_KEYBINDINGS` / `DEFAULT_EDITOR_KEYBINDINGS` 不再作为权威符号 [E: packages/coding-agent/src/core/keybindings.ts:175] [E: packages/coding-agent/src/core/keybindings.ts:181] [E: packages/coding-agent/src/core/keybindings.ts:279] [E: packages/coding-agent/src/core/keybindings.ts:337]。

## Key format

用户文档承诺的 key string 形态是 `modifier+key`;文档列出的 modifier 是 `ctrl`、`shift`、`alt`、`super`(可组合),例如 `ctrl+shift+x`、`alt+ctrl+x`、`ctrl+shift+alt+x`、`super+k`、`ctrl+super+k` [E: packages/coding-agent/docs/keybindings.md:33] [E: packages/coding-agent/docs/keybindings.md:41]。`super` 绑定需要终端单独上报该 modifier,通常走 Kitty keyboard protocol,没有该支持的终端可能无效 [E: packages/coding-agent/docs/keybindings.md:43]。可写的 base key 包括 `a-z`、`0-9`、一批 special key、`f1`-`f12` 和 symbols [E: packages/coding-agent/docs/keybindings.md:35] [E: packages/coding-agent/docs/keybindings.md:36] [E: packages/coding-agent/docs/keybindings.md:37] [E: packages/coding-agent/docs/keybindings.md:38] [E: packages/coding-agent/docs/keybindings.md:39]。

pi-tui 的 `KeyId` 类型与用户文档一致,`ModifierName` 含 `super` [E: packages/tui/src/keys.ts:142] [E: packages/tui/src/keys.ts:152]。

## 读取、覆盖与冲突

interactive mode 构造时调用 `KeybindingsManager.create()` 并把返回值注入全局 TUI keybindings,随后默认 editor 和其它组件复用同一个 manager [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:798] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:799]。`KeybindingsManager.create(agentDir = getAgentDir())` 把配置路径拼成 `<agentDir>/keybindings.json`,读取 user bindings 及 `error` 后构造 coding-agent manager [E: packages/coding-agent/src/core/keybindings.ts:347] [E: packages/coding-agent/src/core/keybindings.ts:348] [E: packages/coding-agent/src/core/keybindings.ts:349] [E: packages/coding-agent/src/core/keybindings.ts:350]。

文件不存在时 `loadRawConfig()` 返回空对象 `{}`；JSON parse 失败或 parse 后不是 object 时返回 `{ error }`，`KeybindingsManager.loadFromFile()` 把错误格式化为 `Invalid keybindings file ${path}: ${error}` 并通过 `getLoadError()` 暴露 warning，同时回退空 bindings 不阻止启动 [E: packages/coding-agent/src/core/keybindings.ts:324] [E: packages/coding-agent/src/core/keybindings.ts:325] [E: packages/coding-agent/src/core/keybindings.ts:327] [E: packages/coding-agent/src/core/keybindings.ts:328] [E: packages/coding-agent/src/core/keybindings.ts:329] [E: packages/coding-agent/src/core/keybindings.ts:361] [E: packages/coding-agent/src/core/keybindings.ts:369] [E: packages/coding-agent/src/core/keybindings.ts:371]。

pi-tui manager 的覆盖语义是:每个 definition 若没有 user value 就使用 `definition.defaultKeys`,若有 user value 就使用 user keys;因此在同一 action id 上,用户配置替代默认键,不是与默认键追加合并 [E: packages/tui/src/keybindings.ts:263] [E: packages/tui/src/keybindings.ts:264] [E: packages/tui/src/keybindings.ts:265]。冲突检测只统计 user bindings 中多个已知 action claim 同一个 key 的情况,把它们加入 `conflicts`;当前 surface 节点只确认 manager 能计算冲突,不确认 interactive UI 一定展示这些冲突 [E: packages/tui/src/keybindings.ts:247] [E: packages/tui/src/keybindings.ts:257] [E: packages/tui/src/keybindings.ts:259] [E: packages/tui/src/keybindings.ts:287] [I]。

## Reload 与迁移

用户文档说编辑 `keybindings.json` 后运行 `/reload` 可在不重启 session 的情况下应用变更 [E: packages/coding-agent/docs/keybindings.md:29]。内置 slash command 列表包含 `reload`,说明是 Reload keybindings、extensions、skills、prompts、themes 和 context files [E: packages/coding-agent/src/core/slash-commands.ts:42]。interactive mode 收到文本 `/reload` 时调用 `handleReloadCommand()`,该流程在 session reload 后执行 `this.keybindings.reload()` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3567] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3569] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6904]。

`KeybindingsManager.reload()` 在有 `configPath` 时重新读取配置文件、刷新 `loadError` 并调用 `setUserBindings(...)`;`getEffectiveConfig()` 返回 pi-tui manager 的 resolved bindings,extension shortcut 和 UI hint 可以基于这个 effective config 渲染用户实际按键 [E: packages/coding-agent/src/core/keybindings.ts:353] [E: packages/coding-agent/src/core/keybindings.ts:354] [E: packages/coding-agent/src/core/keybindings.ts:355] [E: packages/coding-agent/src/core/keybindings.ts:356] [E: packages/coding-agent/src/core/keybindings.ts:365] [I]。

旧配置会自动迁移到 namespaced action id。用户文档不再点名 `cursorUp` / `expandTools`；源码的 `KEYBINDING_NAME_MIGRATIONS` 仍把旧 editor/select/input names 映射到 `tui.*`,把旧 app names（含 `expandTools`）映射到 `app.*`。`migrateKeybindingsConfig()` 遍历 raw entries,如果发现 legacy name 就替换 key,并在新旧 key 同时存在时跳过旧 value 以保留显式新 key [E: packages/coding-agent/src/core/keybindings.ts:202] [E: packages/coding-agent/src/core/keybindings.ts:224] [E: packages/coding-agent/src/core/keybindings.ts:234] [E: packages/coding-agent/src/core/keybindings.ts:242] [E: packages/coding-agent/src/core/keybindings.ts:279] [E: packages/coding-agent/src/core/keybindings.ts:287] [E: packages/coding-agent/src/core/keybindings.ts:291]。

当前读取路径只使用 `migrateKeybindingsConfig(config).config`,没有把迁移后的 JSON 写回磁盘;因此迁移影响运行时读取结果,不等价于自动格式化用户文件 [E: packages/coding-agent/src/core/keybindings.ts:369] [E: packages/coding-agent/src/core/keybindings.ts:373] [I]。

## 跨包关系

[subsys.coding-agent.keybindings](../../subsystems/coding-agent/keybindings.md) 是同一功能的实现节点:它覆盖 `KEYBINDINGS`、legacy migration、config sanitizer、file loader 和 coding-agent `KeybindingsManager` subclass 的 source-level 行为;本 surface 节点覆盖用户如何写 `keybindings.json` 以及 `/reload` 怎样应用 [I]。

[ref.coding-agent.default-keybindings](../../reference/default-keybindings.md) 应逐项列出默认 action id、默认键和描述;本 surface 节点只解释默认表来自 `TUI_KEYBINDINGS` 与 app action definitions 的合并 [E: packages/coding-agent/src/core/keybindings.ts:181] [E: packages/coding-agent/src/core/keybindings.ts:182] [I]。

[subsys.tui.keybinding-matching](../../subsystems/tui/keybinding-matching.md) 应覆盖 `matchesKey(data, keyId)`、Kitty keyboard protocol、legacy terminal sequences 和 resolved bindings 的匹配语义;coding-agent manager 继承 pi-tui manager,所以按键字节流是否命中 action 不是本 surface 节点的权威范围 [E: packages/coding-agent/src/core/keybindings.ts:7] [E: packages/coding-agent/src/core/keybindings.ts:337] [I]。

## Sources

- packages/coding-agent/src/core/keybindings.ts
- packages/coding-agent/src/core/keybindings-schema.ts
- packages/coding-agent/docs/keybindings.md
- packages/tui/src/keybindings.ts
- packages/tui/src/keys.ts
- packages/coding-agent/src/config.ts
- packages/coding-agent/src/core/slash-commands.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts
- packages/coding-agent/src/modes/interactive/components/model-selector.ts
- packages/coding-agent/src/modes/interactive/components/thinking-selector.ts
- packages/coding-agent/src/modes/interactive/components/login-dialog.ts
- packages/coding-agent/src/modes/interactive/components/auth-url.ts
- packages/coding-agent/src/extensions/mcp/ui.ts
- packages/coding-agent/docs/settings.md

## 相关

- [subsys.coding-agent.keybindings](../../subsystems/coding-agent/keybindings.md): keybinding definitions、config loading、legacy migration 和 coding-agent manager subclass。
- [ref.coding-agent.default-keybindings](../../reference/default-keybindings.md): 默认键位逐项 catalog。
- [subsys.tui.keybinding-matching](../../subsystems/tui/keybinding-matching.md): pi-tui 的 key parsing、matching 和 resolved bindings 语义。
