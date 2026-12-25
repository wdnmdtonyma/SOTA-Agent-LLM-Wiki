---
id: tui.routing
title: TUI 路由上下文与导航
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/context/route.tsx
  - packages/tui/src/app.tsx
  - packages/tui/src/plugin/render.tsx
  - packages/tui/src/context/session-tabs.tsx
  - packages/tui/src/context/session-tabs-model.ts
  - packages/tui/src/component/plugin-route-missing.tsx
symbols: [Route, HomeRoute, SessionRoute, PluginRoute, RouteProvider, useRoute, useRouteData, RouteContext, openSessionTab, closeSessionTab, cycleSessionTab]
related: [tui.architecture, tui.home-screen, tui.session-screen, tui.feature-plugins, tui.keybindings, ref.tui-api]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> TUI 采用基于 SolidJS store 的三态判别联合路由（`home`、`session`、`plugin`），无 URL 或浏览器历史栈；导航由 `useRoute().navigate()` 以 `reconcile()` 原地更新，并与标签页模型、插件错误边界和媒体查看器联动 [E: packages/tui/src/context/route.tsx:27] [E: packages/tui/src/context/route.tsx:41]。

## 能回答的问题

- TUI 支持哪三种路由类型，各自携带什么字段？
- 启动时如何通过 `OPENCODE_STORY`、`OPENCODE_ROUTE`、`--session`、`--continue` 与 `--fork` 决定初始路由？
- `route.navigate()` 使用 `reconcile()` 原地更新会带来什么响应式副作用？
- `SessionRoute` 的 `sessionID` 切换与 `PluginRoute` 缺失/崩溃如何处理？
- 多会话标签页（`session-tabs-model.ts`）如何与路由协同？

## 职责边界

- **所属层**：客户端视图路由与标签页导航层（`v: na`）。不包含服务端 URL 路由（见 [server-api.overview](../../surface/server-api/overview.md)）。
- **单一数据源**：`RouteProvider` 只保存当前一个 `Route` 对象，不维护全局浏览器式后退栈；会话间切换历史由 `session-tabs-model.ts` 的 `recordSessionTabHistory()` / `moveSessionTabHistory()` 独立管理 [E: packages/tui/src/context/route.tsx:32] [E: packages/tui/src/context/session-tabs-model.ts:123]。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/context/route.tsx` | `Route` 判别联合类型、`RouteProvider`、`useRoute()`、`useRouteData()` 与 `initialRoute()` 校验 [E: packages/tui/src/context/route.tsx:27] |
| `packages/tui/src/app.tsx` | `TuiStartupProvider` 构造初始路由、CLI 参数解析导航、`<Switch>` 分发视图及媒体查看器/面板关闭联动 [E: packages/tui/src/app.tsx:379] [E: packages/tui/src/app.tsx:1509] |
| `packages/tui/src/plugin/render.tsx` | `PluginRoute` 包装器，按路由 keyed 重建 `PluginBoundary` 并提供 `fallback` [E: packages/tui/src/plugin/render.tsx:20] |
| `packages/tui/src/context/session-tabs-model.ts` | 纯函数标签页集合、关闭栈、循环切换、未读跳转与历史记录模型 [E: packages/tui/src/context/session-tabs-model.ts:39] |
| `packages/tui/src/context/session-tabs.tsx` | 基于 `Storage` 持久化的 `SessionTabsProvider` [E: packages/tui/src/context/session-tabs.tsx:59] |

## 数据模型

`Route` 是三个分支的判别联合 [E: packages/tui/src/context/route.tsx:7]：

```ts
export type HomeRoute = {
  type: "home"
  prompt?: PromptInfo
  location?: LocationRef
}

export type SessionRoute = {
  type: "session"
  sessionID: string
  prompt?: PromptInfo
}

export type PluginRoute = {
  type: "plugin"
  id: string
  name: string
  data?: Record<string, unknown>
}
```

- `HomeRoute.location`：从上一个会话或项目选择器带入的目标 Location，使新建会话落在预期目录/工作区，而非退回启动时的 `cwd` [E: packages/tui/src/context/route.tsx:11]。
- `initialRoute(value)` 对来自环境变量 `OPENCODE_ROUTE` 的 JSON 做运行时守卫，验证 `type`、`sessionID` 或 `id`/`name`/`data`（拒绝数组作为 `data`），无效时静默回退 `{ type: "home" }` [E: packages/tui/src/context/route.tsx:48]。

## 控制流

### 1. 启动路由决策

1. **环境变量注入（`TuiStartupProvider`）**：若设置了 `OPENCODE_STORY`，强制初始路由为 `{ type: "plugin", id: "opencode.storybook", name: "storybook", data: ... }`（值等于 `"1"` 时打开索引页，否则直达指定 story ID）；否则尝试 `JSON.parse(process.env.OPENCODE_ROUTE)` [E: packages/tui/src/app.tsx:379]。
2. **CLI 参数覆盖**：`App()` 挂载时若传入显式 `--session` 且未传 `--fork`，立即导航至 `{ type: "session", sessionID: args.sessionID, prompt: startupPrompt }` [E: packages/tui/src/app.tsx:722]。
3. **异步等待分支**：仅在 `--fork` 搭配 `--session` 或未指定 `--session` 的 `--continue` 时，`resolving` 信号保持为 `true`，等待服务端 `session.list` / `session.fork` 返回后再调用 `finishStartup()` 导航到目标会话或回退 `home` [E: packages/tui/src/app.tsx:639] [E: packages/tui/src/app.tsx:733]。

### 2. 视图切换与副作用联动

- **三路分发**：`App()` 通过 `<Switch>` 渲染 `Home`、`SessionFrame` 或 `PluginRoute`。`session` 分支外层使用 `<Show when={...sessionID} keyed>`，确保切换会话时彻底重建 `SessionFrame` 及其局部状态 [E: packages/tui/src/app.tsx:1509]。
- **插件路由容错**：`PluginRoute` 通过 `createMemo` 读取当前插件 `id`/`name`/`data` 并用 `<Show keyed>` 包裹 `PluginBoundary`，确保一次崩溃不会锁死后续其他插件页面；未注册时渲染 `PluginRouteMissing` 并提供回到 `home` 的按钮 [E: packages/tui/src/plugin/render.tsx:20] [E: packages/tui/src/app.tsx:1523]。
- **副作用清理**：
  - 路由变化（含切换 `sessionID`）时自动调用 `media.closeViewer()` 关闭全屏媒体查看器 [E: packages/tui/src/app.tsx:1390]。
  - 离开面板所属会话时自动调用 `panels.close()` 关闭侧边插件面板 [E: packages/tui/src/app.tsx:673]。
  - 收到当前会话的 `session.deleted` 事件时退回 `{ type: "home" }` 并弹出提示 [E: packages/tui/src/app.tsx:1433]。
  - 收到 `tui.session.select` 服务端事件且 `directory` 匹配当前位置时，导航到对应会话 [E: packages/tui/src/app.tsx:1419]。
- **终端标题联动**：`home` 与无自定义标题的会话显示 `"OpenCode"`，有标题的会话截断到 40 字符显示 `OC | <title>`，插件路由显示 `OC | <name>` [E: packages/tui/src/app.tsx:688]。

### 3. 标签页与路由关系

当 `sessionTabs.enabled()` 开启、至少存在一个标签且当前不是 `plugin` 路由时，标签栏可见（全屏插件面板会临时隐藏标签栏）[E: packages/tui/src/app.tsx:659]。`session-tabs-model.ts` 以纯函数管理 `openSessionTab`、`closeSessionTab`、`recordClosedSessionTab`、`reopenSessionTab`、`cycleSessionTab` 与 `adaptiveSessionTabLayout`（基准宽 `22`、上限 `32`、最小 `8`）[E: packages/tui/src/context/session-tabs-model.ts:33]。关闭所有标签或触发 `session.clear` 会回到 `home` 并按 `config.data.session.new_location` 继承目标 Location [E: packages/tui/src/app.tsx:871]。

## 设计动机与权衡

- **无 URL 约束**：终端应用没有地址栏，使用判别联合对象可直接传递内存中的 `PromptInfo` 草稿（如启动参数或回填的提示），省去序列化开销 [E: packages/tui/src/context/route.tsx:7]。
- **`reconcile()` 的响应式陷阱**：由于 `navigate()` 对 SolidJS store 执行 `reconcile(route)`，从 `home` 导航到 `home` 会原地合并 `location` 字段。因此 `Home` 组件在监听 `route.location` 时必须浅拷贝 `{ ...currentLocation() }`，否则单纯追踪对象引用会漏掉变更 [E: packages/tui/src/routes/home.tsx:39]。

## Gotcha

- `useRouteData<T>(type)` 只做类型断言 `route.data as Extract<Route, { type: typeof type }>`，不做运行时检查；调用方必须在 `<Match when={route.data.type === ...}>` 保护下使用 [E: packages/tui/src/context/route.tsx:70]。
- `initialRoute()` 会丢弃 `OPENCODE_ROUTE` 中携带的 `prompt` 字段，只保留 `type`、`sessionID` 或 `id`/`name`/`data` [E: packages/tui/src/context/route.tsx:48]。
- 切到 `plugin` 路由会隐藏标签栏（`route.data.type !== "plugin"`），同时全屏 `opencode.stats` 页面还会隐藏底部 `DevToolsBar` [E: packages/tui/src/app.tsx:659] [E: packages/tui/src/app.tsx:1540]。

## Sources

- `packages/tui/src/context/route.tsx`
- `packages/tui/src/app.tsx`
- `packages/tui/src/routes/home.tsx`
- `packages/tui/src/plugin/render.tsx`
- `packages/tui/src/context/session-tabs.tsx`
- `packages/tui/src/context/session-tabs-model.ts`

## 相关

- [tui.architecture](./architecture.md)
- [tui.home-screen](./home-screen.md)
- [tui.session-screen](./session-screen.md)
- [tui.feature-plugins](./feature-plugins.md)
- [tui.keybindings](./keybindings.md)
- [ref.tui-api](../../reference/tui-api.md)
