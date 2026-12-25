---
id: tui.feature-plugins
title: TUI 内置 Feature Plugins、槽位系统与 Storybook
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/plugin/builtins.ts
  - packages/tui/src/plugin/context.tsx
  - packages/tui/src/plugin/api.tsx
  - packages/tui/src/plugin/render.tsx
  - packages/tui/src/plugin/structure.ts
  - packages/tui/src/plugin/discovery.ts
  - packages/tui/src/feature-plugins/system/storybook/index.tsx
  - packages/tui/src/feature-plugins/prompt/goal.tsx
  - packages/plugin/src/tui/context.ts
  - AGENTS.md
symbols: [builtins, PluginProvider, usePlugin, Slot, PluginRoute, resolveSlots, contains, SlotMap, Story, StorybookIndex, discoverPluginTargets, localPluginDirectories]
related: [tui.architecture, tui.routing, tui.home-screen, tui.session-screen, tui.keybindings, plugin-api.tui, ref.tui-slots, ref.tui-api, clients.rich-renderers, tui.cli-rs]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> TUI 的页脚、侧边栏卡片、差异查看器、统计页、通知、插件管理以及富媒体渲染器全部构建在同一套插件 API 之上：`packages/tui/src/plugin/builtins.ts` 装配 `14` 个常驻内置插件与 `1` 个由 `OPENCODE_STORY` 门控的 `opencode.storybook`（内置 `9` 个 fixture 驱动 story）；`resolveSlots()` 对 `10` 个公开槽位路径执行纯函数合并、接管与降级 [E: packages/tui/src/plugin/builtins.ts:17] [E: packages/tui/src/feature-plugins/system/storybook/index.tsx:25] [E: packages/plugin/src/tui/context.ts:196]。

## 能回答的问题

- `builtins.ts` 注册了哪 15 个内置插件（含外部渲染器插件与 `OPENCODE_STORY` 门控项）？
- `SlotMap` 公开了哪 10 个槽位路径，`<Slot>` 与 `resolveSlots()` 如何处理 `prepend`/`append`/`before`/`after`/`replace`？
- 当插件目标槽位消失或存在嵌套 `replace` 时，降级与抑制策略是什么？
- `feature-plugins/system/storybook/` 如何工作，包含哪 9 个 story，如何用 `OPENCODE_STORY` 启动调试？
- 内置插件与外部本地/npm 插件如何共享同一套 `PluginProvider` 生命周期与 `PluginBoundary` 容错？

## 职责边界

- **所属层**：TUI 插件宿主与内置 UI 功能层（`v: na`）。公共类型与 API 合同见 [plugin-api.tui](../../surface/plugin-api/tui.md) 与 [ref.tui-api](../../reference/tui-api.md)；槽位目录见 [ref.tui-slots](../../reference/tui-slots.md)；Mermaid/LaTeX 渲染器实现见 [clients.rich-renderers](../clients/rich-renderers.md)。
- **统一契约**：除 `prompt/goal.tsx` 作为被 `prompt/footer.tsx` 引用的辅助模块外，其余内置功能均通过 `Plugin.define({ id, setup })` 导出并注册在 `builtins` 数组中 [E: packages/tui/src/feature-plugins/prompt/footer.tsx:8] [E: packages/tui/src/plugin/builtins.ts:17]。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/plugin/builtins.ts` | 汇总 14 个常驻内置插件 + 1 个条件加载 `Storybook` [E: packages/tui/src/plugin/builtins.ts:17] |
| `packages/tui/src/plugin/context.tsx` | 776 行 `PluginProvider` 与 `usePlugin()`：发现、加载、激活/停用、热重载与槽位解析 [E: packages/tui/src/plugin/context.tsx:99] [E: packages/tui/src/plugin/context.tsx:772] |
| `packages/tui/src/plugin/api.tsx` | `createPluginContext()`、`createDialogApi()` 与 `PluginBoundary` 崩溃隔离 [E: packages/tui/src/plugin/api.tsx:112] [E: packages/tui/src/plugin/api.tsx:359] [E: packages/tui/src/plugin/api.tsx:464] |
| `packages/tui/src/plugin/render.tsx` | `<Slot>` 挂载/嵌套校验/桶级浅比较与 `<PluginRoute>` [E: packages/tui/src/plugin/render.tsx:20] |
| `packages/tui/src/plugin/structure.ts` | 169 行纯函数 `resolveSlots()` 与 `contains()` 层次包含判定 [E: packages/tui/src/plugin/structure.ts:53] |
| `packages/tui/src/plugin/discovery.ts` | `localPluginDirectories()`、`discoverPluginTargets()`、`mergePluginTargets()` [E: packages/tui/src/plugin/discovery.ts:8] |
| `packages/plugin/src/tui/context.ts` | 公开 `SlotMap`（10 路径）与互斥 `SlotClaim` 类型契约 [E: packages/plugin/src/tui/context.ts:196] |
| `packages/tui/src/feature-plugins/system/storybook/index.tsx` | `opencode.storybook`：9 个真实组件 story 与 `app.storybook.*` 命令 [E: packages/tui/src/feature-plugins/system/storybook/index.tsx:25] [E: packages/tui/src/feature-plugins/system/storybook/index.tsx:144] |

## 内置插件清单（`builtins.ts`）

| # | 插件 ID | 源码 | 分组 | 门控 |
| --- | --- | --- | --- | --- |
| 1 | `opencode.home.footer` | `packages/tui/src/feature-plugins/home/footer.tsx` | home | 常驻 [E: packages/tui/src/feature-plugins/home/footer.tsx:108] |
| 2 | `opencode.prompt.footer` | `packages/tui/src/feature-plugins/prompt/footer.tsx` | prompt | 常驻（内嵌引用 `goal.tsx`）[E: packages/tui/src/feature-plugins/prompt/footer.tsx:8] [E: packages/tui/src/feature-plugins/prompt/footer.tsx:154] |
| 3 | `opencode.btw` | `packages/tui/src/feature-plugins/prompt/btw.tsx` | prompt | 常驻 [E: packages/tui/src/feature-plugins/prompt/btw.tsx:26] |
| 4 | `opencode.sidebar.context` | `packages/tui/src/feature-plugins/sidebar/context.tsx` | sidebar | 常驻 [E: packages/tui/src/feature-plugins/sidebar/context.tsx:58] |
| 5 | `opencode.sidebar.limit` | `packages/tui/src/feature-plugins/sidebar/limit.tsx` | sidebar | 常驻 [E: packages/tui/src/feature-plugins/sidebar/limit.tsx:40] |
| 6 | `opencode.sidebar.mcp` | `packages/tui/src/feature-plugins/sidebar/mcp.tsx` | sidebar | 常驻 [E: packages/tui/src/feature-plugins/sidebar/mcp.tsx:96] |
| 7 | `opencode.sidebar.todo` | `packages/tui/src/feature-plugins/sidebar/todo.tsx` | sidebar | 常驻 [E: packages/tui/src/feature-plugins/sidebar/todo.tsx:51] |
| 8 | `opencode.sidebar.footer` | `packages/tui/src/feature-plugins/sidebar/footer.tsx` | sidebar | 常驻 [E: packages/tui/src/feature-plugins/sidebar/footer.tsx:117] |
| 9 | `opencode.notifications` | `packages/tui/src/feature-plugins/system/notifications.ts` | system | 常驻 [E: packages/tui/src/feature-plugins/system/notifications.ts:35] |
| 10 | `opencode.plugins` | `packages/tui/src/feature-plugins/system/plugins.tsx` | system | 常驻（提供 `/plugins` 等管理命令）[E: packages/tui/src/feature-plugins/system/plugins.tsx:12] [E: packages/tui/src/feature-plugins/system/plugins.tsx:337] |
| 11 | `opencode.stats` | `packages/tui/src/feature-plugins/system/stats.tsx` | system | 常驻 [E: packages/tui/src/feature-plugins/system/stats.tsx:183] |
| 12 | `opencode.merman` | `packages/merman/src/plugin.ts` | renderer | 常驻（`@opencode/merman/plugin`）[E: packages/tui/src/plugin/builtins.ts:15] [E: packages/merman/src/plugin.ts:6] |
| 13 | `opencode.latex` | `packages/latex/src/plugin.ts` | renderer | 常驻（`@opencode/latex/plugin`）[E: packages/tui/src/plugin/builtins.ts:14] [E: packages/latex/src/plugin.ts:6] |
| 14 | `opencode.storybook` | `packages/tui/src/feature-plugins/system/storybook/index.tsx` | system | 仅 `process.env.OPENCODE_STORY` 为真时加载 [E: packages/tui/src/plugin/builtins.ts:33] |
| 15 | `opencode.diffs` | `packages/tui/src/feature-plugins/system/diff-viewer.tsx` | system | 常驻 [E: packages/tui/src/feature-plugins/system/diff-viewer.tsx:1365] |

## 槽位系统（Slots）

### 公开 `SlotMap`（10 路径）

`app`、`home.footer`、`home.footer.status`、`prompt.footer`、`prompt.footer.status`、`prompt.footer.file`、`session.composer.top`、`session.panel`、`sidebar.content`、`sidebar.footer` [E: packages/plugin/src/tui/context.ts:196]。

### `resolveSlots()` 两趟解析规则

1. **Pass 1 — `replace` 边界**：目标路径非法或未挂载的 `replace` 直接进入 `suppressed`（绝不降级）；同一目标多个 `replace` 按后启用者胜出；随后按路径深度从浅到深排序，**外层边界吞噬一切严格嵌套在内的子 `replace`**（“层级优先于启用顺序”）[E: packages/tui/src/plugin/structure.ts:74]。
2. **Pass 2 — 附加声明（`before`、`prepend`、`append`、`after`）**：目标落在已替换边界内的声明被抑制并记录；目标路径未挂载的附加声明则降级追加到最近的存活祖先路径，同时写入 `degraded` 诊断 [E: packages/tui/src/plugin/structure.ts:103]。
3. **运行时嵌套断言**：`<Slot>` 通过 `SlotParent` Context 检查 `contains(parent, path)`（即 `path.startsWith(ancestor + ".")`），若宿主代码把非子路径槽位挂在父槽位内，挂载即抛错 [E: packages/tui/src/plugin/render.tsx:67] [E: packages/tui/src/plugin/structure.ts:53]。
4. **渲染稳定性**：`<Slot>` 仅比较 `before`/`prepend`/`append`/`after` 数组与 `replace` 的浅引用相等性，因此其他槽位的变动不会触发当前槽位重绘 [E: packages/tui/src/plugin/render.tsx:79]。

## Storybook（开发调试组件库）

`packages/tui/src/feature-plugins/system/storybook/index.tsx` 注册了路由 `storybook` 与命令面板入口 `app.storybook` 及 `app.storybook.<id>`，并登记 `9` 个 fixture 驱动的真实生产组件 story [E: packages/tui/src/feature-plugins/system/storybook/index.tsx:25]：

- `mermanLayoutsStory`（`merman-layouts.tsx`）
- `sessionTabsStory`（`session-tabs.tsx`）
- `sessionLocationMissingStory`（`session-location-missing.tsx`）
- `oneCellSpinnerStory`（`one-cell-spinner.tsx` + `one-cell-spinner.fixtures.ts`）
- `linkClicksStory`（`link-clicks.tsx`）
- `highlightsStory`（`highlights.tsx`）
- `todoStory`（`todo.tsx`）
- `mediaStory`（`media.tsx`）
- `jobsStory`（`composer-jobs.tsx`）

按 `AGENTS.md` 约定：每个 story 必须渲染真实生产组件而非视觉仿制品、保持提交等副作用局限于本地、用 `StoryFooter` 暴露按键维度并在需要时提供重置键，且通过 `OPENCODE_STORY=<story-id> bun run dev:live` 启动（`OPENCODE_STORY=1` 打开索引页）[E: AGENTS.md:22] [E: packages/tui/src/app.tsx:379]。

## 设计动机与权衡

- **按需注册 `Storybook`**：正常发布启动完全不将 `opencode.storybook` 纳入 `builtins`，确保调试路由与命令不会污染用户命令面板 [E: packages/tui/src/plugin/builtins.ts:33]。
- **Slot 引用计数与组件语义**：同一个槽位路径可同时挂载多份（例如多个会话标签各挂一个 `prompt.footer`），`plugins.slots.register(path)` 通过清理函数引用计数；贡献项用 `createComponent(claim.render, mergeProps(input))` 渲染，使内部状态稳定且 `input` 保持响应式 [E: packages/tui/src/plugin/render.tsx:58]。
- **Rust 客户端对等**：`packages/cli-rs` 也通过 `opencode-plugin-abi` 2.0 契约以内置 Linked Rust 插件运行相同生态，并支持 Script（psychoscript）与 Pipe（Bun JS host）运行外部 TUI 插件，见 [tui.cli-rs](./cli-rs.md)。

## Gotcha

- `before` 和 `after` 贡献项在 `<SlotParent.Provider value={path}>` **之外**渲染，因为它们在语义上是目标槽位边界外的兄弟节点 [E: packages/tui/src/plugin/render.tsx:98]。
- `packages/tui/src/feature-plugins/prompt/goal.tsx` 虽然位于 `feature-plugins/` 下，但并未作为独立插件放进 `builtins.ts`，而是由 `prompt/footer.tsx` 直接导入 `createGoal` 与 `GoalStatus` [E: packages/tui/src/feature-plugins/prompt/footer.tsx:8] [E: packages/tui/src/feature-plugins/prompt/goal.tsx:16]。
- `packages/tui/src/feature-plugins/system/storybook/` 中还存在 `footer.tsx`（公共页脚组件）与 `subcell-spinner.fixtures.ts`（辅助 fixture），并非独立注册的 story [E: packages/tui/src/feature-plugins/system/storybook/index.tsx:25]。

## Sources

- `AGENTS.md`
- `packages/tui/src/plugin/builtins.ts`
- `packages/tui/src/plugin/context.tsx`
- `packages/tui/src/plugin/api.tsx`
- `packages/tui/src/plugin/render.tsx`
- `packages/tui/src/plugin/structure.ts`
- `packages/tui/src/plugin/discovery.ts`
- `packages/plugin/src/tui/context.ts`
- `packages/tui/src/feature-plugins/home/footer.tsx`
- `packages/tui/src/feature-plugins/prompt/btw.tsx`
- `packages/tui/src/feature-plugins/prompt/footer.tsx`
- `packages/tui/src/feature-plugins/prompt/goal.tsx`
- `packages/tui/src/feature-plugins/sidebar/context.tsx`
- `packages/tui/src/feature-plugins/sidebar/footer.tsx`
- `packages/tui/src/feature-plugins/sidebar/limit.tsx`
- `packages/tui/src/feature-plugins/sidebar/mcp.tsx`
- `packages/tui/src/feature-plugins/sidebar/todo.tsx`
- `packages/tui/src/feature-plugins/system/diff-viewer.tsx`
- `packages/tui/src/feature-plugins/system/notifications.ts`
- `packages/tui/src/feature-plugins/system/plugins.tsx`
- `packages/tui/src/feature-plugins/system/stats.tsx`
- `packages/tui/src/feature-plugins/system/storybook/index.tsx`
- `packages/latex/src/plugin.ts`
- `packages/merman/src/plugin.ts`
- `packages/tui/src/app.tsx`

## 相关

- [tui.architecture](./architecture.md)
- [tui.routing](./routing.md)
- [tui.home-screen](./home-screen.md)
- [tui.session-screen](./session-screen.md)
- [tui.keybindings](./keybindings.md)
- [plugin-api.tui](../../surface/plugin-api/tui.md)
- [ref.tui-slots](../../reference/tui-slots.md)
- [ref.tui-api](../../reference/tui-api.md)
- [clients.rich-renderers](../clients/rich-renderers.md)
- [tui.cli-rs](./cli-rs.md)
