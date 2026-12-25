---
id: tui.keybindings
title: Keymap、快捷键配置与命令面板
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/context/keymap.tsx
  - packages/tui/src/config/keybind.ts
  - packages/tui/src/component/command-palette.tsx
  - packages/tui/src/app.tsx
symbols: [Keymap, COMMAND_PALETTE_COMMAND, TuiKeybind, Definitions, LeaderDefault, BindingValueSchema, CommandPaletteDialog]
related: [tui.architecture, tui.dialog-kit, tui.prompt, tui.feature-plugins, config.tui, ref.keybinds, tui.cli-rs]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> TUI 快捷键系统构建在 `@opentui/keymap` `0.9.18`（及 Solid 绑定 `@opentui/keymap/solid`）之上，`packages/tui/src/context/keymap.tsx` 统一封装输入模式栈、Leader 序列（默认 `ctrl+x`、`2000ms` 超时）、命令层稳定化与 Textarea 键位桥接；`TuiKeybind.Definitions` 定义了 `253` 条命名快捷键，`CommandPaletteDialog` 则聚合所有 `palette: true` 命令、设置项与按 ID 实时检索的会话 [E: package.json:72] [E: packages/tui/src/context/keymap.tsx:100] [E: packages/tui/src/config/keybind.ts:43] [E: packages/tui/src/component/command-palette.tsx:24]。

## 能回答的问题

- `Keymap.Provider` 注册了哪些 `@opentui/keymap` 插件与扩展（如别名展开、Leader 序列、`key:after` 拦截）？
- `Keymap.createLayer()` 如何区分 `mode: "global"` 与局部输入模式（`base` / `modal` / `autocomplete`），并避免每次响应式重算重建命令对象？
- `TuiKeybind.Definitions` 的默认快捷键 Schema 支持哪些写法（字符串、对象、数组、`false`/`"none"`）？
- `CommandPaletteDialog` 除了注册命令外还展示哪两类结果（设置项与直搜会话）？
- `TextareaBindings` 为何单独桥接 37 个编辑器命令？

## 职责边界

- **所属层**：客户端输入分发与命令注册层（`v: na`）。全量键位默认表见 [ref.keybinds](../../reference/keybinds.md)，配置文件写法见 [config.tui](../../surface/config/tui.md)。
- **全局与局部解耦**：`Keymap` 既接收宿主 `App()` / `SessionFrame` / `Dialog` 注册的层，也经 `Plugin.Context.keymap` 暴露给内置与外部 TUI 插件（见 [tui.feature-plugins](./feature-plugins.md) 和 [plugin-api.tui](../../surface/plugin-api/tui.md)）。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/context/keymap.tsx` | 532 行 `Keymap` 门面：`Provider`、`TextareaBindings`、`createLayer()`、`use()`、命令对象稳定化 [E: packages/tui/src/context/keymap.tsx:66] [E: packages/tui/src/context/keymap.tsx:464] |
| `packages/tui/src/config/keybind.ts` | 373 行 `TuiKeybind`：Effect `BindingValueSchema`、`LeaderDefault = "ctrl+x"` 与 `253` 条 `Definitions` [E: packages/tui/src/config/keybind.ts:28] |
| `packages/tui/src/component/command-palette.tsx` | 159 行 `CommandPaletteDialog`：汇总命令、设置项与按 ID 远端/本地查会话 [E: packages/tui/src/component/command-palette.tsx:24] |
| `packages/tui/src/app.tsx` | 注册 `appCommands`、选区最高优先级拦截器（`priority: 101`）与受 `media.viewer()` 门控的绑定层 [E: packages/tui/src/app.tsx:609] [E: packages/tui/src/app.tsx:1371] |

## 数据模型

### 模块扩展（`@opentui/keymap` `Command`）

`keymap.tsx` 通过 TypeScript module augmentation 给 `@opentui/keymap` 的 `Command` 增加两个可选字段：`opencode?: KeymapCommand` 与 `slash?: { name: string; aliases?: string[]; arguments?: true }`，让 slash 命令与命令面板复用同一份命令注册源 [E: packages/tui/src/context/keymap.tsx:32]。

### `BindingValueSchema`

每条配置项接受以下值之一 [E: packages/tui/src/config/keybind.ts:8]：

- `false` 或 `"none"`：显式解绑。
- 字符串（支持逗号分隔多绑定，如 `"ctrl+c,ctrl+d,<leader>q"`）。
- `KeyStroke` 对象（`{ name, ctrl?, shift?, meta?, super?, hyper? }`）。
- `BindingObject`（`{ key, event?: "press" | "release", preventDefault?, fallthrough?, ... }`）。
- 以上单条元素的数组。

## 控制流

### 1. `Keymap.Provider` 初始化扩展链

在 `createDefaultOpenTuiKeymap(renderer)` 上按顺序挂载 7 组 addon/拦截器 [E: packages/tui/src/context/keymap.tsx:69]：

1. `registerCommaBindings(keymap)`（逗号分隔多绑定）。
2. 自定义 binding expander：把别名 `enter→return`、`esc→escape`、`pgdown→pagedown`、`pgup→pageup` 归一化 [E: packages/tui/src/context/keymap.tsx:83]。
3. `registerBaseLayoutFallback(keymap)`（非美式键盘布局回退）。
4. `registerEscapeClearsPendingSequence(keymap)`（`Escape` 清空未完结按键序列）。
5. `registerBackspacePopsPendingSequence(keymap)`（`Backspace` 退回序列上一步）。
6. `registerEditBufferCommands(keymap, renderer)` 与 `registerTextareaMappingSuspension(keymap, renderer)`。
7. 若配置了 `leader`（默认 `"ctrl+x"`），注册 `registerTimedLeader()`（超时取 `config.leader?.timeout ?? config.leader_timeout ?? 2000` ms），并追加 `key:after` 拦截器：当 `sequence-miss` 且首键 token 为 `"leader"` 时调用 `context.consume()`，防止失败的 leader 组合把末键字符敲进输入框 [E: packages/tui/src/context/keymap.tsx:100]。

### 2. 命令层装配与稳定化（`createLayer`）

- **交互域隔离**：`createLayer()` 读取外层 `useInteractivity()`；当所在面板失活时整层自动 `enabled: false` [E: packages/tui/src/context/keymap.tsx:224]。
- **模式默认**：除显式 `mode: "global"` 外，其余层默认归入 `MODE.base`（`"base"`）[E: packages/tui/src/context/keymap.tsx:43] [E: packages/tui/src/context/keymap.tsx:234]。弹窗与自动补全通过 `keymap.mode.push("autocomplete")` / `mode: "modal"` 抢占按键 [E: packages/tui/src/component/prompt/autocomplete.tsx:128]。
- **对象稳定化**：`stable` Map 按 `command.id` 缓存命令对象；`sameData()` 只比对非函数字段，函数闭包则原地 `Object.assign` 更新，避免 Solid 响应式重算导致 `@opentui/keymap` 反复重建整层 [E: packages/tui/src/context/keymap.tsx:229] [E: packages/tui/src/context/keymap.tsx:285]。
- **绑定回退优先级**：命名命令若 `bind !== false`，优先使用 `config.keybinds.get(command.id)` 的用户/默认配置；无配置项时才回退到 `command.bind` 字符串 [E: packages/tui/src/context/keymap.tsx:274]。

### 3. `CommandPaletteDialog` 检索聚合

打开命令面板（默认 `ctrl+p`、`ctrl+shift+p`、`super+k`）时 [E: packages/tui/src/config/keybind.ts:57]：

- **空查询**：先列 `suggested: true` 的推荐项（分类标为 `"Suggested"`），再列全部 `palette: true` 命令（排除自身 `command.palette.show`）[E: packages/tui/src/component/command-palette.tsx:94] [E: packages/tui/src/component/command-palette.tsx:126]。
- **有查询**：合并三路结果——① `sessionOptions()`（把输入解析为 session ID 或本地匹配后，未缓存时调用 `client.api.session.get` 远程查询）、② 全部命令、③ `DialogConfig` 导出的全部 `settings`（可直接跳进对应设置项）[E: packages/tui/src/component/command-palette.tsx:34] [E: packages/tui/src/component/command-palette.tsx:114]。
- 过滤阈值固定 `filterThreshold={0.7}`，开启 `searchInTitle` 与 `flat={true}` [E: packages/tui/src/component/command-palette.tsx:142]。

### 4. `TextareaBindings`

`TextareaBindings` 仅当 `renderer.currentFocusedEditor` 是 `TextareaRenderable` 且**不是**单行 `InputRenderable` 时启用，通过 `createTextareaBindings()` 把 `37` 个 `input.*` 快捷键映射到编辑器动作 [E: packages/tui/src/context/keymap.tsx:133]。

## 设计动机与权衡

- **保留已废弃键位名**：`TuiKeybind.Definitions` 刻意保留 `diff.toggle`/`diff.expand`/`session.share`/`session.unshare`/`model.dialog.usage` 等已移除功能键位（默认 `"none"` 并标注 Deprecated），避免旧用户 `cli.json` 触发严格校验报错 [E: packages/tui/src/config/keybind.ts:75] [E: packages/tui/src/config/keybind.ts:128] [E: packages/tui/src/config/keybind.ts:166]。
- **Leader 失败吞键**：宁可吞掉无效的 `<leader>z` 也不让 `"z"` 漏入代码编辑器或提示框，保证误触快捷键不会污染输入草稿 [E: packages/tui/src/context/keymap.tsx:107]。

## Gotcha

- `app.exit` 层仅在提示框未聚焦或当前输入为空时生效；非空输入按 `ctrl+c` 会先走 `prompt.clear` 清空输入 [E: packages/tui/src/app.tsx:1395]。
- `dispatch(id, input)` 通过闭包变量 `invocation` 暂存 `input` 参数并在 `finally` 中恢复，支持在一次命令调用内部同步传参而不污染 `@opentui/keymap` 的签名 [E: packages/tui/src/context/keymap.tsx:70]。
- `command.suggested` 支持布尔值或返回布尔值的函数（如 `"session.list"` 仅在已有会话时推荐，`"provider.connect"` 仅在未连接时推荐）[E: packages/tui/src/component/command-palette.tsx:17] [E: packages/tui/src/app.tsx:819] [E: packages/tui/src/app.tsx:1066]。

## Sources

- `package.json`
- `packages/tui/src/context/keymap.tsx`
- `packages/tui/src/config/keybind.ts`
- `packages/tui/src/component/command-palette.tsx`
- `packages/tui/src/component/prompt/autocomplete.tsx`
- `packages/tui/src/app.tsx`

## 相关

- [tui.architecture](./architecture.md)
- [tui.dialog-kit](./dialog-kit.md)
- [tui.prompt](./prompt.md)
- [tui.feature-plugins](./feature-plugins.md)
- [config.tui](../../surface/config/tui.md)
- [ref.keybinds](../../reference/keybinds.md)
- [tui.cli-rs](./cli-rs.md)
