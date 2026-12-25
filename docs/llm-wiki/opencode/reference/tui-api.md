---
id: ref.tui-api
title: TUI Plugin API Reference (Context)
kind: reference
tier: T3
v: na
source:
  - packages/plugin/src/tui/plugin.ts
  - packages/plugin/src/tui/solid.ts
  - packages/plugin/src/tui/context.ts
  - packages/tui/src/plugin/api.tsx
  - packages/tui/src/plugin/context.tsx
symbols:
  - define
  - Definition
  - Cleanup
  - Context
  - Data
  - Storage
  - UI
  - Dialog
  - Toast
  - Attention
  - Keymap
  - usePlugin
  - createPluginContext
  - createDialogApi
  - PluginBoundary
related:
  - plugin-api.tui
  - ref.tui-slots
  - ref.tui-dialogs
  - ref.keybinds
  - tui.feature-plugins
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> TUI 插件通过 `@opencode/plugin/tui` 的 `define({ id, setup(context) })` 声明，运行时由 `createPluginContext()`（`packages/tui/src/plugin/api.tsx`）构造 `Context` 对象，并通过 Solid 上下文 `PluginContextProvider` / `usePlugin()`（`packages/plugin/src/tui/solid.ts`）向所有插槽、路由与弹窗组件注入。

## 能回答的问题

- `Context` 顶层暴露哪 13 个属性与服务命名空间？
- `storage.store()` 与 `storage.memory()` 的持久化、热重载及键名前缀语义有何差异？
- `ui` 子对象下的 `dialog`、`toast`、`router`、`panel`、`tabs`、`model`、`slot` 各提供哪些方法？
- `PluginBoundary` 如何隔离渲染期崩溃，以及为何禁止插件组件直接返回裸字符串或数字？

## 插件入口与 Solid 绑定

- `Definition`：`{ readonly id: string; readonly setup: (context: Context) => Promise<Cleanup | void> | Cleanup | void }`，通过 `define(plugin)` 原样返回 [E: packages/plugin/src/tui/plugin.ts:7]。
- `PluginContextProvider` 与 `usePlugin()` 用于在插件渲染的任意组件树中取回当前插件专属 `Context` [E: packages/plugin/src/tui/solid.ts:6]。
- `createPluginContext()` 为每次激活创建 `owned: Dispose[]` 清理栈，在插件停用或热重载时自动释放 `panel`、注销 `routes`/`slots`/`markdown`/`inlineMath` 与销毁 `keymap.layer` 的 Solid root [E: packages/tui/src/plugin/api.tsx:112]。

## `Context` 顶层成员（`packages/plugin/src/tui/context.ts`）

| 成员 | 类型 / 签名 | 说明 | 定义行 |
|---|---|---|---|
| `options` | `Readonly<Record<string, any>>` | 插件配置传入的 options（缺省 `{}`） | [E: packages/plugin/src/tui/context.ts:553] |
| `location` | `LocationRef \| undefined` | 当前工作位置 getter | [E: packages/plugin/src/tui/context.ts:554] |
| `app` | `App`（`version`, `channel`） | TUI 客户端版本与发布通道 | [E: packages/plugin/src/tui/context.ts:555] |
| `renderer` | `CliRenderer` | OpenTUI 底层终端渲染器 | [E: packages/plugin/src/tui/context.ts:556] |
| `client` | `OpenCodeClient` | SDK HTTP/SSE 客户端实例 | [E: packages/plugin/src/tui/context.ts:557] |
| `data` | `Data` | 响应式同步存储（`on`/`listen`/`session`/`project`/`job`/`shell`/`location`） | [E: packages/plugin/src/tui/context.ts:558] |
| `attention` | `Attention` | `notify(options)` 发送系统通知与音效，返回 `{ ok, notification, sound, skipped? }` | [E: packages/plugin/src/tui/context.ts:559] |
| `theme` | `ResolvedTheme` | 当前解析后的 V2 主题对象（getter，响应式） | [E: packages/plugin/src/tui/context.ts:560] |
| `themeMode` | `"dark" \| "light"` | 当前明暗模式（getter，响应式） | [E: packages/plugin/src/tui/context.ts:561] |
| `markdown` | `{ registerCodeBlockRenderer, registerInlineMathRenderer }` | 注册代码块与行内数学公式渲染器（行内数学以单一键 `INLINE_MATH = "math"` 存储，后注册者覆盖） | [E: packages/plugin/src/tui/context.ts:562] |
| `keymap` | `Keymap` | 响应式键位层、命令派发与输入模式栈 | [E: packages/plugin/src/tui/context.ts:570] |
| `storage` | `Storage` | 持久化 JSON Store 与热重载存活内存 Store | [E: packages/plugin/src/tui/context.ts:571] |
| `ui` | `UI` | 弹窗、Toast、路径格式化、路由、面板、标签页、模型变体与插槽注册 | [E: packages/plugin/src/tui/context.ts:572] |

## 核心子接口摘要

### `Data`（`packages/plugin/src/tui/context.ts:64`）

- 事件订阅：`on(type, handler)`（按 `OpenCodeEvent["type"]` 强类型窄化）与 `listen(handler)`，均返回取消订阅函数 [E: packages/plugin/src/tui/context.ts:65]。
- `session`：`list`, `get`, `root`, `family`, `cost`, `status`, `sync`, `invalidate`；子域 `pending`、`message`、`permission`、`form`（`form` 额外提供 `reply` 与 `cancel`）[E: packages/plugin/src/tui/context.ts:70]。
- `project`：`list`, `get`, `sync`, `invalidate`, `permission.{list,sync,invalidate}` [E: packages/plugin/src/tui/context.ts:103]。
- `job`：`list(sessionID)`（实验性，返回该会话及子会话的运行中后台任务）[E: packages/plugin/src/tui/context.ts:114]。
- `shell`：`list`, `get`, `sync`, `invalidate` [E: packages/plugin/src/tui/context.ts:118]。
- `location`：`default`, `sync`, `invalidate`, `vcs.{info,sync,invalidate}`，以及 8 个 `LocationCollection<T>`：`agent`、`command`、`integration`、`mcp.{server,resource}`、`model`、`provider`、`reference`、`skill` [E: packages/plugin/src/tui/context.ts:124]。

### `Storage`（`packages/plugin/src/tui/context.ts:32`）

- `store<Value>(key, { initial })`：持久化到磁盘、跨热重载与重启保留、在多个 TUI 实例间实时同步，返回 `[Store<Value>, (draft) => Promise<void>]`；宿主自动加命名空间前缀 ``plugin.${input.id}.${key}`` [E: packages/tui/src/plugin/api.tsx:230]。
- `memory<Value>(key, { initial })`：仅内存态，但跨热重载保留（新旧代共享同一 store），更新同步且不要求 JSON 可序列化 [E: packages/plugin/src/tui/context.ts:48]。

### `Keymap`（`packages/plugin/src/tui/context.ts:442`）

- `layer(factory)`：创建响应式 `KeymapLayer`（`mode?`, `enabled?`, `target?`, `priority?`, `commands?`, `bindings?`）；在 `api.tsx` 中先经 `untrack(factory)` 执行一次 `Keymap.validateCommands()` 使初始形状错误同步抛出，再在 Solid root 内响应式绑定 [E: packages/tui/src/plugin/api.tsx:214]。
- `dispatch(id, input?)`、`shortcuts(id)`、`commands()`、`pending()`、`active()`、`mode.{current(), push(mode)}` [E: packages/plugin/src/tui/context.ts:450]。

### `UI`（`packages/plugin/src/tui/context.ts:471`）

- `dialog`：`show(render, onClose?)`、`set({ size?, centered? })`、`clear()`、`alert()`、`confirm()`、`prompt()`、`select<Value>()`；Promise 经 `settle()` 确保最多 resolve 一次 [E: packages/tui/src/plugin/api.tsx:350]。
- `toast.show(options)`：支持 `variant: "info" | "success" | "warning" | "error"`；传入 `sessionID` 且该会话家族未打开时，默认以会话标题为 title 并附 `"Open"` 跳转按钮 [E: packages/tui/src/plugin/api.tsx:133]。
- `format.path(value)`：通过 `abbreviateHome` 缩写 `$HOME` 前缀 [E: packages/tui/src/plugin/api.tsx:237]。
- `router`：`register(page)`、`navigate(destination)`、`current()`；重复注册同名 route 会抛错 [E: packages/tui/src/plugin/api.tsx:240]。
- `panel`：`open(name, { presentation? })`（仅在当前路由为 `session` 时生效）、`close()`（只释放本插件自己的面板）、`current()` [E: packages/tui/src/plugin/api.tsx:260]。
- `tabs`：`enabled()`、`list()`、`open(sessionID)`、`focus(sessionID)`、`move(sessionID, index)`、`close(sessionID?)` [E: packages/tui/src/plugin/api.tsx:275]。
- `model`：`current()`、`variant.list()`、`variant.set(variant | undefined)` [E: packages/tui/src/plugin/api.tsx:312]。
- `slot(claim)`：按注册顺序分配 `slot#${claims++}` 键并校验互斥放置键，返回注销函数 [E: packages/tui/src/plugin/api.tsx:328]。

### `Attention` 与崩溃隔离

- `AttentionNotifySkipReason` 枚举 6 种跳过原因：`"attention_disabled" | "empty_message" | "blurred" | "focused" | "focus_unknown" | "renderer_destroyed"`；`AttentionSoundName` 枚举 6 种音效：`"default" | "question" | "permission" | "error" | "done" | "subagent_done"` [E: packages/plugin/src/tui/context.ts:276]。
- `PluginBoundary` 包裹插件渲染的 dialog、route 与 slot：使用 `ErrorBoundary` 捕获异常并在 `onMount` 中仅触发一次 error toast；子组件 `PluginOutput` 显式检查并拒绝裸 `string` / `number` 返回值（抛 `"rendered bare text; wrap it in <text>"`），防止宿主插入异常绕过边界 [E: packages/tui/src/plugin/api.tsx:464]。

## Sources

- `packages/plugin/src/tui/plugin.ts`
- `packages/plugin/src/tui/solid.ts`
- `packages/plugin/src/tui/context.ts`
- `packages/tui/src/plugin/api.tsx`
- `packages/tui/src/plugin/context.tsx`

## 相关

- [plugin-api.tui](../surface/plugin-api/tui.md) — TUI 插件装配、发现与热重载
- [ref.tui-slots](tui-slots.md) — 全部 10 个 SlotPath 与 15 个内置插件
- [ref.tui-dialogs](tui-dialogs.md) — 弹窗组件目录
- [ref.keybinds](keybinds.md) — 键位绑定清单
- [tui.feature-plugins](../subsystems/tui/feature-plugins.md) — 内置功能插件实现
