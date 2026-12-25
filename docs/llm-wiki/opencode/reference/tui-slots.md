---
id: ref.tui-slots
title: TUI Plugin Slots & Built-in Feature Plugins
kind: catalog
tier: T3
v: na
source:
  - packages/plugin/src/tui/context.ts
  - packages/tui/src/plugin/structure.ts
  - packages/tui/src/plugin/builtins.ts
  - packages/tui/src/feature-plugins/
  - packages/latex/src/plugin.ts
  - packages/merman/src/plugin.ts
symbols:
  - SlotMap
  - SlotPath
  - SlotClaim
  - PlacementKind
  - resolveSlots
  - contains
  - builtins
related:
  - tui.feature-plugins
  - plugin-api.tui
  - ref.tui-api
  - tui.home-screen
  - tui.session-screen
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `SlotMap`（`packages/plugin/src/tui/context.ts`）公布 **10** 个点分绝对路径插槽；`resolveSlots()`（`packages/tui/src/plugin/structure.ts`）按 `prepend` / `append` / `before` / `after` / `replace` 5 种锚点纯函数归并；`packages/tui/src/plugin/builtins.ts` 装配 **14 个常驻 + 1 个条件（`OPENCODE_STORY`）共 15 个**内置插件。

## 能回答的问题

- TUI 插件系统对外暴露哪 10 个插槽路径，各自携带什么响应式 `input`？
- `resolveSlots()` 在多插件竞争、父路径 `replace` 与目标路径缺失时遵循什么规则？
- `builtins.ts` 装配了哪些内置功能插件，各自挂载在哪个插槽或 Markdown 渲染器上？
- `feature-plugins/prompt/goal.tsx` 是否已随 `builtins.ts` 启用？

## 插槽合成规则（`packages/tui/src/plugin/structure.ts`）

- 5 种互斥放置键 `PlacementKind`：`prepend` / `append`（边界内首尾）、`before` / `after`（边界外相邻兄弟）、`replace`（接管目标及其子树）[E: packages/tui/src/plugin/structure.ts:7]。
- 包含关系 `contains(ancestor, path)` 为 `path.startsWith(ancestor + ".")`；例如替换 `prompt.footer` 会压制 `prompt.footer.status` 与 `prompt.footer.file` [E: packages/tui/src/plugin/structure.ts:53]。
- 同目标多插件 `replace` 时后启用者胜出；祖先 `replace` 无条件压制后代 `replace`，无论启用顺序 [E: packages/plugin/src/tui/context.ts:229]。
- 目标路径已卸载或不再发布时，追加类 claim 降级 `append` 到最近存活祖先并记录在 `Degraded`，而 `replace` 直接压制且不降级 [E: packages/tui/src/plugin/structure.ts:39]。
- 类型层利用 `?: never` 联合确保一个 `SlotClaim` 只能携带一个放置键，运行时 `api.tsx` 亦强制校验 `kinds.length !== 1` 抛错 [E: packages/plugin/src/tui/context.ts:260]。

## 全部 10 个 `SlotPath` 定义与宿主挂载点

| # | `SlotPath` | `input` 类型 | 宿主挂载点 | 定义行 |
|---|---|---|---|---|
| 1 | `app` | `Readonly<Record<string, never>>` | `packages/tui/src/app.tsx:1532` `<Slot path="app" />`（全局无视觉命令注册） | [E: packages/plugin/src/tui/context.ts:197] |
| 2 | `home.footer` | `Readonly<Record<string, never>>` | `packages/tui/src/routes/home.tsx:110` `<Slot path="home.footer" />` | [E: packages/plugin/src/tui/context.ts:198] |
| 3 | `home.footer.status` | `Readonly<Record<string, never>>` | `packages/tui/src/feature-plugins/home/footer.tsx:95` `<Slot path="home.footer.status" />`（由内置 `opencode.home.footer` 插件提供） | [E: packages/plugin/src/tui/context.ts:199] |
| 4 | `prompt.footer` | `PromptFooterInput`（`sessionID?`, `mode: "normal" \| "shell"`, `showDetails`） | `packages/tui/src/component/prompt/index.tsx:2125` | [E: packages/plugin/src/tui/context.ts:200] |
| 5 | `prompt.footer.status` | `PromptFooterInput` | `packages/tui/src/component/prompt/index.tsx:2126` | [E: packages/plugin/src/tui/context.ts:201] |
| 6 | `prompt.footer.file` | `PromptFooterInput` | `packages/tui/src/component/prompt/index.tsx:2193` | [E: packages/plugin/src/tui/context.ts:202] |
| 7 | `session.composer.top` | `{ readonly sessionID: string }` | `packages/tui/src/routes/session/index.tsx:1941` | [E: packages/plugin/src/tui/context.ts:203] |
| 8 | `session.panel` | `PanelInput`（`name`, `sessionID`, `width`, `presentation`, `focused`, `focus`, `close`, `toggleFullscreen`） | `packages/tui/src/component/panel-host.tsx:37` `path="session.panel"`（经 `ui.panel.open()` 驱动） | [E: packages/plugin/src/tui/context.ts:204] |
| 9 | `sidebar.content` | `{ readonly sessionID: string }` | `packages/tui/src/routes/session/sidebar.tsx:70` | [E: packages/plugin/src/tui/context.ts:205] |
| 10 | `sidebar.footer` | `{ readonly sessionID: string }` | `packages/tui/src/routes/session/sidebar.tsx:75` | [E: packages/plugin/src/tui/context.ts:206] |

## 全部 15 个内置功能插件（`packages/tui/src/plugin/builtins.ts`）

数组顺序即启用顺序（`Storybook` 仅在 `process.env.OPENCODE_STORY` 为真时注入）[E: packages/tui/src/plugin/builtins.ts:17]。

| # | Plugin ID | 源文件 | 门控 | 挂载的 Slot / 扩展点 | 关键行为 |
|---|---|---|---|---|---|
| 1 | `opencode.home.footer` | `packages/tui/src/feature-plugins/home/footer.tsx` | 常驻 | `append: "home.footer"`（同时向外发布 `home.footer.status`） | 首页底栏状态与版本信息 [E: packages/tui/src/feature-plugins/home/footer.tsx:108] |
| 2 | `opencode.prompt.footer` | `packages/tui/src/feature-plugins/prompt/footer.tsx` | 常驻 | `append: "prompt.footer"` | 输入框底栏快捷键提示 [E: packages/tui/src/feature-plugins/prompt/footer.tsx:154] |
| 3 | `opencode.btw` | `packages/tui/src/feature-plugins/prompt/btw.tsx` | 常驻 | `append: "prompt.footer.status"`、`append: "app"` | 注册 `session.aside` 侧边提问命令与状态指示 [E: packages/tui/src/feature-plugins/prompt/btw.tsx:26] |
| 4 | `opencode.sidebar.context` | `packages/tui/src/feature-plugins/sidebar/context.tsx` | 常驻 | `append: "sidebar.content"` | 侧栏上下文用量卡片 [E: packages/tui/src/feature-plugins/sidebar/context.tsx:58] |
| 5 | `opencode.sidebar.limit` | `packages/tui/src/feature-plugins/sidebar/limit.tsx` | 常驻 | `append: "sidebar.content"` | 侧栏额度/限制卡片 [E: packages/tui/src/feature-plugins/sidebar/limit.tsx:40] |
| 6 | `opencode.sidebar.mcp` | `packages/tui/src/feature-plugins/sidebar/mcp.tsx` | 常驻 | `append: "sidebar.content"` | 侧栏 MCP 服务器状态 [E: packages/tui/src/feature-plugins/sidebar/mcp.tsx:96] |
| 7 | `opencode.sidebar.todo` | `packages/tui/src/feature-plugins/sidebar/todo.tsx` | 常驻 | `append: "sidebar.content"` | 侧栏待办清单 [E: packages/tui/src/feature-plugins/sidebar/todo.tsx:51] |
| 8 | `opencode.sidebar.footer` | `packages/tui/src/feature-plugins/sidebar/footer.tsx` | 常驻 | `append: "sidebar.footer"` | 侧栏底栏（目录/状态等） [E: packages/tui/src/feature-plugins/sidebar/footer.tsx:117] |
| 9 | `opencode.notifications` | `packages/tui/src/feature-plugins/system/notifications.ts` | 常驻 | 无 Slot（订阅 `data.on` 事件） | 监听 `form.*`、`permission.*`、`session.execution.*` 触发桌面通知与音效 [E: packages/tui/src/feature-plugins/system/notifications.ts:35] |
| 10 | `opencode.plugins` | `packages/tui/src/feature-plugins/system/plugins.tsx` | 常驻 | `append: "app"` | 监听 `plugin.updated` 并注册 `plugins.list` 命令与管理弹窗 [E: packages/tui/src/feature-plugins/system/plugins.tsx:12] |
| 11 | `opencode.stats` | `packages/tui/src/feature-plugins/system/stats.tsx` | 常驻 | `append: "app"` + `router.register("stats")` | 注册 `stats` 路由与 `stats.open` 命令 [E: packages/tui/src/feature-plugins/system/stats.tsx:183] |
| 12 | `opencode.merman` | `packages/merman/src/plugin.ts` | 常驻 | `markdown.registerCodeBlockRenderer`（Mermaid） | 渲染 Mermaid 矢量/字符流程图代码块 [E: packages/merman/src/plugin.ts:6] |
| 13 | `opencode.latex` | `packages/latex/src/plugin.ts` | 常驻 | `registerCodeBlockRenderer("latex"\|"math")` + `registerInlineMathRenderer` | 渲染块级与行内 LaTeX 数学公式 [E: packages/latex/src/plugin.ts:6] |
| 14 | `opencode.storybook` | `packages/tui/src/feature-plugins/system/storybook/index.tsx` | `OPENCODE_STORY` | `append: "app"` + `router.register("storybook")` | 开发调试组件预览路由与 `app.storybook.*` 命令 [E: packages/tui/src/feature-plugins/system/storybook/index.tsx:145] |
| 15 | `opencode.diffs` | `packages/tui/src/feature-plugins/system/diff-viewer.tsx` | 常驻 | `append: "session.panel"`、`append: "app"` | 交互式 Diff 查看面板与 `diff.*` 键位命令 [E: packages/tui/src/feature-plugins/system/diff-viewer.tsx:1365] |

- **文件挂载说明**：`packages/tui/src/feature-plugins/prompt/goal.tsx` 未单独列入 `builtins.ts` 顶层注册表，而是由 `packages/tui/src/feature-plugins/prompt/footer.tsx` 直接导入 `createGoal` 与 `GoalStatus`（并导出 `GoalDialog`）[E: packages/tui/src/feature-plugins/prompt/footer.tsx:8] [E: packages/tui/src/feature-plugins/prompt/goal.tsx:16] [E: packages/tui/src/feature-plugins/prompt/goal.tsx:70]。

## Sources

- `packages/plugin/src/tui/context.ts`
- `packages/tui/src/plugin/structure.ts`
- `packages/tui/src/plugin/builtins.ts`
- `packages/tui/src/plugin/api.tsx`
- `packages/tui/src/component/panel-host.tsx`
- `packages/tui/src/feature-plugins/`
- `packages/latex/src/plugin.ts`
- `packages/merman/src/plugin.ts`

## 相关

- [tui.feature-plugins](../subsystems/tui/feature-plugins.md) — 内置 TUI 插件架构与演化
- [plugin-api.tui](../surface/plugin-api/tui.md) — TUI 插件开发入口与生命周期
- [ref.tui-api](tui-api.md) — `TuiPluginApi` 完整字段与方法参考
- [tui.home-screen](../subsystems/tui/home-screen.md) — 首页插槽布局
- [tui.session-screen](../subsystems/tui/session-screen.md) — 会话与侧栏插槽布局
