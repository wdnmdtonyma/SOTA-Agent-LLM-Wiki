---
id: plugin-api.tui
title: TUI 插件 API（@opencode/plugin/tui 与宿主加载）
kind: surface
tier: T1
v: na
source:
  - packages/plugin/src/tui/index.ts
  - packages/plugin/src/tui/plugin.ts
  - packages/plugin/src/tui/context.ts
  - packages/plugin/src/tui/solid.ts
  - packages/tui/src/plugin/api.tsx
  - packages/tui/src/plugin/builtins.ts
  - packages/tui/src/plugin/discovery.ts
symbols:
  - define
  - Context
  - SlotMap
  - SlotClaim
  - Keymap
  - Storage
  - UI
  - PluginContextProvider
  - usePlugin
  - builtins
related:
  - plugin-api.v2-hooks
  - tui.feature-plugins
  - ref.tui-slots
  - ref.tui-api
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# TUI 插件 API（@opencode/plugin/tui 与宿主加载）

> OpenCode 的 TUI 插件契约定义在 `packages/plugin/src/tui/`（4 个文件），宿主适配与内置插件加载位于 `packages/tui/src/plugin/`。每个 TUI 插件通过 `define({ id, setup })` 接收包含 `data`、`client`、`ui`（路由、Slot 树、面板、标签页、对话框、Toast、模型变体）、`keymap`、`storage`、`markdown`、`attention` 与 `theme` 的响应式 `Context`，并可通过 `usePlugin()` 在 Solid 组件内读取。

## 能回答的问题

- TUI 插件 `Context` 提供哪些能力，与 Core/Server 插件 `Context` 有何不同？
- 10 个稳定 `SlotMap` 路径及 5 种放置原语（`prepend` / `append` / `before` / `after` / `replace`）的覆盖与降级规则是什么？
- `storage.store` 与 `storage.memory` 的持久化与热重载语义如何区分？
- TUI 宿主内置注册了哪些特性插件，以及本地插件目录如何发现与去重合并？

## 1. 契约定义（`packages/plugin/src/tui/`）

- `index.ts` 导出 `Plugin` 命名空间与 Solid 辅助 `PluginContextProvider`、`usePlugin` [E: packages/plugin/src/tui/index.ts:1]。
- `plugin.ts` 定义 `define({ id, setup })`，`setup(context)` 可返回同步或异步 `Cleanup` 函数 [E: packages/plugin/src/tui/plugin.ts:7]。
- `solid.ts` 创建 `PluginContext` 并在缺失 `PluginContextProvider` 时抛出显式错误 [E: packages/plugin/src/tui/solid.ts:15]。

### `Context` 顶层字段（[E: packages/plugin/src/tui/context.ts:552]）

| 字段 | 类型/作用 | 关键方法 |
|---|---|---|
| `options` / `location` / `app` | 配置选项、当前 Location 引用、版本与渠道 | — |
| `renderer` / `theme` / `themeMode` | OpenTUI `CliRenderer`、已解析主题与 `"dark" \| "light"` | — |
| `client` | `OpenCodeClient`（Promise 网络客户端） | 同 `@opencode/client` |
| `data` | 响应式多域 Store（含事件订阅） | `on`, `listen`, `session`（含 `pending`/`message`/`permission`/`form`）, `project`（含 `permission`）, `job.list`, `shell`, `location`（`vcs`/`agent`/`command`/`integration`/`mcp`/`model`/`provider`/`reference`/`skill`） [E: packages/plugin/src/tui/context.ts:66] |
| `attention` | 系统通知与提示音 | `notify({ title?, message, notification?, sound? })`（提示音含 `default`/`question`/`permission`/`error`/`done`/`subagent_done`） [E: packages/plugin/src/tui/context.ts:294] |
| `markdown` | 自定义 Markdown 渲染器 | `registerCodeBlockRenderer(lang, fn)`、`registerInlineMathRenderer(fn)`（后者注册为唯一槽 `"math"`，后注册者胜出） [E: packages/plugin/src/tui/context.ts:557] |
| `keymap` | 响应式快捷键图层与输入模式 | `layer(factory)`、`dispatch(id, input?)`、`shortcuts`、`commands`、`pending`、`active`、`mode.{current,push}` [E: packages/plugin/src/tui/context.ts:468] |
| `storage` | 双模式状态存储 | `store(key, { initial })`（落盘持久化 + 跨 TUI 实例实时同步）、`memory(key, { initial })`（仅内存但跨插件热重载保留） [E: packages/plugin/src/tui/context.ts:37] |
| `ui` | 宿主 UI 控制与扩展 | `dialog`、`toast`、`format.path`、`router`、`panel`、`tabs`、`model`（含 `variant.{list,set}`）、`slot(claim)` [E: packages/plugin/src/tui/context.ts:495] |

## 2. Slot 树与组合规则

`SlotMap` 暴露 **10** 个命名槽位路径 [E: packages/plugin/src/tui/context.ts:199]：

- `app`
- `home.footer` · `home.footer.status`
- `prompt.footer` · `prompt.footer.status` · `prompt.footer.file`（接收 `{ sessionID?, mode: "normal" | "shell", showDetails }`）
- `session.composer.top`（`{ sessionID }`）
- `session.panel`（`PanelInput`：`name`, `sessionID`, `width`, `presentation: "panel" | "fullscreen"`, `focused`, `focus`, `close`, `toggleFullscreen`）
- `sidebar.content`（`{ sessionID }`） · `sidebar.footer`（`{ sessionID }`）

`SlotClaim` 使用互斥联合类型（`?: never`）保证每条声明只包含以下五种放置键之一 [E: packages/plugin/src/tui/context.ts:232]：`prepend`、`append`、`before`、`after`、`replace`。
- **覆盖优先级**：同一目标上最后启用的 `replace` 胜出；祖先槽位的 `replace` 无视启用顺序压制后代槽位的声明（原边界仍保留，`before`/`after` 兄弟节点继续组合）。
- **路径降级**：当目标路径不再发布时，增量声明（`prepend`/`append`/`before`/`after`）降级追加到最近的存活祖先，`replace` 则被抑制。

## 3. 宿主实现与内置插件（`packages/tui/src/plugin/`）

- **上下文适配 `api.tsx`**：`usePluginHost()` 一次性采集宿主 Solid Context（`renderer`、`client`、`data`、`route`、`keymap`、`themes`、`dialog`、`toast`、`attention`、`storage`、`sessionTabs`、`panel`、`local`），`createPluginContext` 把所有注册写入 `Registry`（`routes`、`slots`、`markdown`、`inlineMath`）并将清理回调压入 `owned`，激活注销时统一释放并 `panel.release(id)` [E: packages/tui/src/plugin/api.tsx:85]。
- **内置插件表 `builtins.ts`**：默认装配 **14** 个常驻内置插件 + 1 个仅 `OPENCODE_STORY` 环境变量开启的开发插件（`Storybook`） [E: packages/tui/src/plugin/builtins.ts:17]：
  `HomeFooter`、`PromptFooter`、`PromptBtw`、`SidebarContext`、`SidebarLimit`、`SidebarMcp`、`SidebarTodo`、`SidebarFooter`、`Notifications`、`Plugins`、`Stats`、`Merman`（`@opencode/merman/plugin`）、`Latex`（`@opencode/latex/plugin`）、`DiffViewer`，以及条件启用的 `Storybook`。
- **本地发现与合并 `discovery.ts`**：
  - `localPluginDirectories` 扫描全局 `configDirectory`、项目根 `.opencode` 以及向上/遍历到的存在目录各自旗下的 `plugins/` 子目录 [E: packages/tui/src/plugin/discovery.ts:8]。
  - `discoverPluginTargets` 按字母序收集子目录或指向目录的符号链接 [E: packages/tui/src/plugin/discovery.ts:24]。
  - `mergePluginTargets` 通过 `localSource(value, directory)?.href ?? value` 作为去重键，后者覆盖前者 [E: packages/tui/src/plugin/discovery.ts:55]。

## Sources

- `packages/plugin/src/tui/index.ts`
- `packages/plugin/src/tui/plugin.ts`
- `packages/plugin/src/tui/context.ts`
- `packages/plugin/src/tui/solid.ts`
- `packages/tui/src/plugin/api.tsx`
- `packages/tui/src/plugin/builtins.ts`
- `packages/tui/src/plugin/discovery.ts`

## 相关

- [Plugin API V2 Hooks](v2-hooks.md) (`plugin-api.v2-hooks`)
- [TUI 特性插件](../../subsystems/tui/feature-plugins.md) (`tui.feature-plugins`)
- [TUI Slot 清单](../../reference/tui-slots.md) (`ref.tui-slots`)
- [TUI API 参考](../../reference/tui-api.md) (`ref.tui-api`)
