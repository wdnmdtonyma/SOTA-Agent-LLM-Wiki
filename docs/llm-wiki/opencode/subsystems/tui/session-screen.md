---
id: tui.session-screen
title: TUI 会话画面与工具渲染器
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/component/session-frame.tsx
  - packages/tui/src/routes/session/index.tsx
  - packages/tui/src/routes/session/rows.ts
  - packages/tui/src/routes/session/grouping/session.ts
  - packages/tui/src/routes/session/mount-budget.ts
  - packages/tui/src/routes/session/render-context.tsx
  - packages/tui/src/routes/session/message-parts.tsx
  - packages/tui/src/routes/session/group-view.tsx
  - packages/tui/src/routes/session/sidebar.tsx
  - packages/tui/src/routes/session/composer/tabs.ts
symbols: [SessionFrame, Session, Sidebar, createSessionRows, reduceSessionRows, projectEntries, partPath, rowWeight, rowsBefore, rowsAfter, SessionGroupView, ReasoningPart, TextPart, InlineToolRow, toolDisplay, createComposerTabs]
related: [tui.architecture, tui.routing, tui.sync-store, tui.prompt, tui.feature-plugins, tui.theming, execution.pty, execution.permissions-v2, integrations.question]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 会话画面由外层 `SessionFrame`（管理主会话区、右侧栏/PTY 终端/插件面板与拖拽分隔）与内层 `Session`（`4,389` 行）组成，后者通过行规约与分组引擎把消息流投影为按渲染开销预算挂载的 transcript，并分发 `14` 种专用工具渲染器与 `GenericTool` 兜底 [E: packages/tui/src/component/session-frame.tsx:31] [E: packages/tui/src/routes/session/index.tsx:174] [E: packages/tui/src/routes/session/message-parts.tsx:29]。

## 能回答的问题

- `SessionFrame` 如何在侧边栏、嵌入式 PTY 终端面板与插件面板之间互斥切换并处理全屏？
- `rows.ts` 与 `grouping/session.ts` 如何把原始消息数组规约为带 `key` 的 `SessionRow`，以及分组规则如何随 `verbosity` 变化？
- 长会话如何通过 `mount-budget.ts` 按“渲染条目权重”而非裸行数懒挂载历史记录？
- `ToolPart` 支持哪些专用工具渲染器，思考块（`ReasoningPart`）与 Markdown 正文（`TextPart`）如何流式渲染？
- Composer 底部标签页（`subagents`、`shell`、`jobs`、`terminals`）的自动选中优先级是什么？

## 职责边界

- **所属层**：会话交互视图层（`v: na`）。权限校验逻辑在 [execution.permissions-v2](../execution/permissions-v2.md)，交互问答后端在 [integrations.question](../integrations/question.md)，持久 PTY 在 [execution.pty](../execution/pty.md)。
- **关键拆分**：`SessionFrame`（`packages/tui/src/component/session-frame.tsx`）管布局、焦点域（`InteractivityProvider`）与右栏；`routes/session/index.tsx` 与同目录辅助模块管 transcript 规约、分组、页内查找、权限/表单提示、工具渲染与导出；`routes/session/sidebar.tsx` 只负责标题 shimmer 与挂载 `sidebar.content` / `sidebar.footer` 两个插件槽位 [E: packages/tui/src/routes/session/sidebar.tsx:69]。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/component/session-frame.tsx` | 427 行会话外框：左右焦点切换、宽屏自动侧边栏（`> 120` 列）、终端/插件面板互斥与拖拽调宽 [E: packages/tui/src/component/session-frame.tsx:115] |
| `packages/tui/src/routes/session/index.tsx` | 4,389 行会话主视图、14 种工具渲染器、回滚/队列停靠栏、导出与快捷键 [E: packages/tui/src/routes/session/index.tsx:174] |
| `packages/tui/src/routes/session/rows.ts` | 501 行：`createSessionRows()`、`reduceSessionRows()`、边界补全 `completeGroupBoundary()` 与 `key` 稳定 reconcile [E: packages/tui/src/routes/session/rows.ts:47] |
| `packages/tui/src/routes/session/grouping/session.ts` | 184 行：四类分组 `activity`、`reasoning`、`exploration`、`instructions` 与 `verbosity`（默认 `"low"`）[E: packages/tui/src/routes/session/grouping/session.ts:21] |
| `packages/tui/src/routes/session/mount-budget.ts` | 38 行：`rowWeight()`、`rowsBefore()`、`rowsAfter()` 预算窗口算法 [E: packages/tui/src/routes/session/mount-budget.ts:10] |
| `packages/tui/src/routes/session/message-parts.tsx` | 370 行：`toolDisplay()`、`ReasoningPart`、`ReasoningBody`、`TextPart`、`SessionMedia` 与 `InlineToolRow` [E: packages/tui/src/routes/session/message-parts.tsx:46] |
| `packages/tui/src/routes/session/group-view.tsx` | 426 行：`SessionGroupView` 渲染可折叠分组头与摘要 [E: packages/tui/src/routes/session/group-view.tsx:38] |
| `packages/tui/src/routes/session/render-context.tsx` | 向子行传递内容宽、终端尺寸、分组展开回调、查找匹配器与媒体图库 [E: packages/tui/src/routes/session/render-context.tsx:14] |
| `packages/tui/src/routes/session/sidebar.tsx` | 侧边栏容器：标题 `title_shimmer` 与 `sidebar.content` / `sidebar.footer` 槽位 [E: packages/tui/src/routes/session/sidebar.tsx:14] |
| `packages/tui/src/routes/session/composer/tabs.ts` | 95 行：`busyCounts()`、`busyTab()` 与 `createComposerTabs()` [E: packages/tui/src/routes/session/composer/tabs.ts:15] |

## 数据模型

### `SessionFrame` 右栏互斥状态

`rightPane()` 按优先级解析唯一右栏：`activePanel()`（插件面板）→ 显式打开的 `sidebar` → `selectedTerminal()`（PTY 终端）→ 宽屏自动 `sidebar`（仅根会话且可用宽 `> 120` 列）[E: packages/tui/src/component/session-frame.tsx:115]。子会话（`parentID` 存在）默认不自动显示侧边栏 [E: packages/tui/src/component/session-frame.tsx:109]。当面板处于 `fullscreen` 展示模式时，左侧 `session-pane` 隐藏并切换至 `activePane("right")`；面板或终端打开期间，会话区通过 `InteractivityProvider` 控制按键隔离，并在覆盖层上拦截鼠标点击以先恢复焦点而非误触权限按钮 [E: packages/tui/src/component/session-frame.tsx:306]。

### `SessionRow` 与分组树

`grouping/session.ts` 定义五类叶子条目（`message`、`compaction-queued`、`part`、`assistant-footer`、`turn-usage`）与四类分组节点（`activity`、`reasoning`、`exploration`、`instructions`）[E: packages/tui/src/routes/session/grouping/session.ts:14]：

- `explorationTools` 集合固定为 `read`、`glob`、`grep`、`webfetch`、`websearch` [E: packages/tui/src/routes/session/grouping/session.ts:78]。
- `question` 工具永远独立成行，不进入任何分组 [E: packages/tui/src/routes/session/grouping/session.ts:86]。
- 默认 `verbosity` 为 `"low"`：此时所有非 `text` 的 assistant part（思考与工具调用）和指令加载消息会被外层 `activity` 组包住；处于权限等待态的工具会被 `partitionPending()` 暴露到分组摘要外以免被折叠掩盖 [E: packages/tui/src/routes/session/grouping/session.ts:32] [E: packages/tui/src/routes/session/grouping/session.ts:85] [E: packages/tui/src/routes/session/grouping/session.ts:163]。

### 渲染预算常量

| 常量 | 值 | 用途 |
| --- | --- | --- |
| `TRANSCRIPT_TAIL_ROWS` | `40` | 首次渲染从尾部挂载的条目预算 [E: packages/tui/src/routes/session/index.tsx:171] |
| `TRANSCRIPT_BACKFILL_CHUNK` | `60` | 用户向上滚动接近边界时每批回填挂载的预算 [E: packages/tui/src/routes/session/index.tsx:172] |
| `BACKGROUND_TOOL_HINT_DELAY` | `3_000` | 长耗时工具显示可后台化提示前的延迟（ms）[E: packages/tui/src/routes/session/index.tsx:167] |
| `SHELL_DISPLAY_LIMIT` | `1024 * 1024` | Shell 输出展示字节上限（1 MiB）[E: packages/tui/src/routes/session/index.tsx:3434] |

## 控制流

### 1. 消息同步、规约与分组边界补全

1. `createSessionRows()` 在 `sessionID` 切换或 `client.connection.status() === "connected"` 时先调用 `rebuild()`，并并行同步 `pending` 与 `message` [E: packages/tui/src/routes/session/rows.ts:133]。
2. `reduce()` 过滤掉尚在 `queue` 中的用户 prompt（由队列 dock 独立展示），按 `revertBoundary` 截断回滚区之后的消息（优先按位置切片，仅边界未加载时回退到 ID 比较），再调用 `reduceSessionRows()` 与 `partitionPending()` [E: packages/tui/src/routes/session/rows.ts:61]。
3. `rebuild()` 先给当前内存行补齐 `rowKey(row)`，再执行 `reconcile(..., { key: "key" })`，防止在头部前置历史页时所有行对象错位导致整屏重挂 [E: packages/tui/src/routes/session/rows.ts:94]。
4. 若最旧一行仍是 `group`，`completeGroupBoundary()` 循环调用 `loadMore()` 拉取更早页面，避免跨页截断产生不完整摘要和临时组 ID [E: packages/tui/src/routes/session/rows.ts:32]。

### 2. 工具与正文渲染分发

`ToolPart` 通过 `toolDisplay(part.name)` 归一化工具名后，用 `<Switch>` 分发到 `14` 种专用渲染器：`shell`、`glob`、`read`、`grep`、`webfetch`、`websearch`、`write`、`edit`、`subagent`、`execute`（Code Mode 调用摘要）、`patch`（`ApplyPatch`）、`todowrite`、`question`、`skill`；其余 MCP 或未知工具统一走 `GenericTool` [E: packages/tui/src/routes/session/message-parts.tsx:29] [E: packages/tui/src/routes/session/index.tsx:3014]。每个工具行下方在开启媒体显示时附挂 `<ToolImages />` [E: packages/tui/src/routes/session/index.tsx:3087]。

- **`TextPart`**：使用 OpenTUI 原生 `<markdown>`，注入 `plugins.markdown()` 自定义代码块渲染器（如 Mermaid、LaTeX）、会话内链接点击、行内数学公式与页内查找高亮 [E: packages/tui/src/routes/session/message-parts.tsx:207]。
- **`ReasoningPart`**：先剥离 OpenRouter 加密占位符 `"[REDACTED]"`；在 `thinkingMode === "hide"` 下默认折叠为单行标题并支持点击展开；正文在 `rendered` 模式用原生 `<markdown>`，在 `source` 模式用高亮 `<code>` [E: packages/tui/src/routes/session/message-parts.tsx:155]。

### 3. Composer 状态标签页

`createComposerTabs()` 按固定顺序 `["subagents", "shell", "jobs", "terminals"]` 排列标签 [E: packages/tui/src/routes/session/composer/tabs.ts:7] [E: packages/tui/src/routes/session/composer/tabs.ts:53]。默认打开优先级由 `busyTab()` 决定：运行中子代理（含 Code Mode 脚本拉起的子代理）→ 后台脚本/图片/视频任务（`jobs`）→ 运行中 Shell（`shell`）→ 兜底 `subagents` [E: packages/tui/src/routes/session/composer/tabs.ts:41]。

## 设计动机与权衡

- **按条目权重预算挂载**：折叠分组不管内部包含多少工具调用都只计 `weight = 1`，展开或未分组时按实际节点数累加。这让包含大量工具探索的历史会话在默认 `low` verbosity 下依然极快挂载 [E: packages/tui/src/routes/session/mount-budget.ts:10]。
- **侧边栏右对齐滚动条**：`Sidebar` 显式关闭水平滚动条并把垂直滚动条 `position: "absolute"` 放在预留的右侧 padding 内，防止滚动条出现/消失引起侧栏内容抖动 [E: packages/tui/src/routes/session/sidebar.tsx:53]。

## Gotcha

- `SessionFrame` 在拖拽调整右栏宽度释放鼠标时，用微任务置位 `resizeRelease` 标志吞掉随后的 overlay `onMouseUp`，避免拖动结束后焦点意外跳回会话区 [E: packages/tui/src/component/session-frame.tsx:60] [E: packages/tui/src/component/session-frame.tsx:338]。
- `revertBoundary` 不能单纯按消息 ID 字符串大小截断，因为排队或引导（steer）的 prompt 保留入队时的 ID，投递时才移到 transcript 末尾；仅当边界不在已加载窗口内时才回退到 ID 比较 [E: packages/tui/src/routes/session/rows.ts:74]。
- `completeGroupBoundary()` 检测 `input.messages() === before` 防止服务端返回空页时陷入死循环 [E: packages/tui/src/routes/session/rows.ts:38]。

## Sources

- `packages/tui/src/component/session-frame.tsx`
- `packages/tui/src/routes/session/index.tsx`
- `packages/tui/src/routes/session/rows.ts`
- `packages/tui/src/routes/session/grouping/session.ts`
- `packages/tui/src/routes/session/mount-budget.ts`
- `packages/tui/src/routes/session/render-context.tsx`
- `packages/tui/src/routes/session/message-parts.tsx`
- `packages/tui/src/routes/session/group-view.tsx`
- `packages/tui/src/routes/session/sidebar.tsx`
- `packages/tui/src/routes/session/composer/tabs.ts`

## 相关

- [tui.architecture](./architecture.md)
- [tui.routing](./routing.md)
- [tui.sync-store](./sync-store.md)
- [tui.prompt](./prompt.md)
- [tui.feature-plugins](./feature-plugins.md)
- [tui.theming](./theming.md)
- [execution.pty](../execution/pty.md)
- [execution.permissions-v2](../execution/permissions-v2.md)
- [integrations.question](../integrations/question.md)
