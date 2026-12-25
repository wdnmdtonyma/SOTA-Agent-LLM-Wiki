---
id: tui.architecture
title: TUI 总架构与 Provider 栈
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/package.json
  - packages/tui/src/index.tsx
  - packages/tui/src/app.tsx
  - packages/tui/src/attention.ts
  - packages/tui/src/attention-sounds.bun.ts
  - packages/tui/src/attention-sounds.node.ts
  - packages/tui/src/audio.ts
  - packages/tui/src/clipboard.ts
  - packages/tui/src/context/attention.tsx
  - packages/tui/src/context/clipboard.tsx
  - packages/tui/src/context/storage.tsx
  - packages/tui/src/context/runtime.tsx
symbols: [run, TuiInput, createTuiAttention, createTuiClipboard, createClipboardAdapter, loadSoundFile, createStorage, StorageProvider, AttentionProvider, ClipboardProvider]
related: [tui.routing, tui.sync-store, tui.session-screen, tui.home-screen, tui.theming, tui.keybindings, tui.feature-plugins, tui.dialog-kit, tui.runtime-hosting, tui.cli-rs, config.tui, ref.tui-api]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `@opencode/tui` 是基于 OpenTUI `0.9.18`（`@opentui/core`、`@opentui/keymap`、`@opentui/solid`）与 SolidJS `1.9.17` 构建的全屏终端客户端，以 `run()` 为唯一宿主入口，在 Effect `scoped` 生命周期内装配渲染器、剪贴板、通知音效与二十余层嵌套 Provider [E: package.json:71] [E: packages/tui/src/app.tsx:220]。

## 能回答的问题

- `packages/tui` 在 OpenCode `2.6.7` 中依赖哪一版 OpenTUI 与 SolidJS，对外导出哪些入口？
- `Tui.run()` 如何初始化 `CliRenderer`、支持 `terminalHandoff` 与 `OPENCODE_DRIVE` 仿真模式，并在退出时输出 epilogue？
- `App()` 外部的 SolidJS Provider 嵌套顺序是什么，每层承担什么职责？
- 终端通知与音效（`attention.ts` + `audio.ts`）以及跨平台剪贴板（`clipboard.ts`）如何封装 OpenTUI 原生能力？
- TUI 本地状态如何按 `channel` 与 `serverKey` 隔离持久化并跨终端同步？

## 职责边界

- **所属层**：纯前端展示与本地交互层（`v: na`）。`@opencode/tui` 只通过 `@opencode/client` 访问服务端 HTTP/SSE API，不直接导入 `packages/core` 运行时服务 [E: packages/tui/package.json:45] [E: packages/tui/src/app.tsx:7]。
- **包导出与运行时分支**：`packages/tui/package.json` 暴露根入口 `.`（`./src/index.tsx`）、`./config`、`./config/keybind`、`./config/v1`、`./plugin/discovery`、`./editor`、`./mini`、`./mini/tool`、`./model-preference`、`./util/form`、`./logo` 以及 spinner 组件 [E: packages/tui/package.json:14]。同时通过 `imports` 条件字段为 Bun 与 Node 运行时切换 `#attention-sounds`、`#string-width`、`#zed-sqlite`、`#runtime-plugin-support` 四个实现 [E: packages/tui/package.json:29]。
- **姊妹实现**：Rust 重写的 `opencode-native` TUI 位于 `packages/cli-rs/`，详见 [tui.cli-rs](./cli-rs.md)；滚屏式交互界面 `opencode mini` 与非交互 `opencode run` 见 [tui.run-scrollback](./run-scrollback.md)。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/index.tsx` | 导出 `run`、`TuiInput` 及日志上下文 `LogProvider`/`useLog` [E: packages/tui/src/index.tsx:1] |
| `packages/tui/src/app.tsx` | 1,556 行总装配文件：Effect `run()` 生命周期、Provider 栈、`App()` 根组件与全局命令层 [E: packages/tui/src/app.tsx:220] |
| `packages/tui/src/context/runtime.tsx` | `TuiPathsProvider`、`TuiAppProvider`、`TuiTerminalEnvironmentProvider`、`TuiStartupProvider` 与 `TuiLifecycleProvider` [E: packages/tui/src/context/runtime.tsx:54] |
| `packages/tui/src/context/storage.tsx` | 基于 `Flock` 文件锁与原子写盘的 `createStorage()` 持久化与 `memory()` 跨热重载状态 [E: packages/tui/src/context/storage.tsx:50] |
| `packages/tui/src/attention.ts` | 终端桌面通知与提示音调度器 `createTuiAttention()`，处理焦点状态与 ANSI 清洗 [E: packages/tui/src/attention.ts:85] |
| `packages/tui/src/audio.ts` | 基于 `@opentui/core` `Audio` 的懒初始化音效缓存与播放模块 [E: packages/tui/src/audio.ts:1] |
| `packages/tui/src/attention-sounds.bun.ts` / `.node.ts` | Bun 内嵌文件资源与 Node `OPENCODE_NODE_ASSETS_DIR` / `require.resolve` 双实现 [E: packages/tui/src/attention-sounds.bun.ts:2] [E: packages/tui/src/attention-sounds.node.ts:5] |
| `packages/tui/src/clipboard.ts` | 组合宿主机剪贴板与终端 OSC 52 的 `createTuiClipboard()` 与 `createClipboardAdapter()` [E: packages/tui/src/clipboard.ts:13] |
| `packages/tui/src/context/attention.tsx` / `clipboard.tsx` | 将注意力和剪贴板实例注入 SolidJS Context [E: packages/tui/src/context/attention.tsx:9] [E: packages/tui/src/context/clipboard.tsx:14] |

## 数据模型与 Provider 栈

### `TuiInput` 启动契约

`run()` 接收 `TuiInput`，由 CLI 默认命令 handler 构造，包含：`app`（名称、版本、channel、更新亮点）、`server`（`endpoint`、可选 `storageKey`、`local` 标记及托管服务的 `reconnect`/`restart`）、`args`、`config`（`Config.Interface`）、可选 `updater`、`packages`（插件包准备器）、`environment`、`terminalHandoff`、`reconnectDelay` 与 `log` [E: packages/tui/src/app.tsx:192]。

### SolidJS Provider 嵌套顺序

在 `render()` 回调中，`app.tsx` 按严格依赖顺序嵌套 Provider [E: packages/tui/src/app.tsx:324]：

1. **基础观测与退出**：`LogProvider` → `ExitProvider`（触发 `destroyRenderer(renderer)`）→ `EpilogueProvider`（记录退出后的会话摘要与更新版本）→ `TuiAppProvider` → `ErrorBoundary`（出错时仍包裹 `ClipboardProvider` 以支持复制报错）[E: packages/tui/src/app.tsx:326]。
2. **环境与本地存储**：`TuiPathsProvider` → `StorageProvider`（按 `channel` 与可选 `serverKey` 分片）→ `TuiLifecycleProvider`（逆序执行注册的异步 finalizer）→ `TuiTerminalEnvironmentProvider` → `TuiStartupProvider`（解析 `OPENCODE_STORY`、`OPENCODE_ROUTE` 与 `OPENCODE_FAST_BOOT`）[E: packages/tui/src/app.tsx:354]。
3. **交互核心**：`ClipboardProvider` → `ArgsProvider` → `ConfigProvider` → `Keymap.Provider` → `ToastProvider` → `RouteProvider` [E: packages/tui/src/app.tsx:396]。
4. **服务端状态与业务域**：`ClientProvider` → `PermissionProvider` → `DataProvider` → `LocationProvider` → `SessionTabsProvider` → `SessionTerminalsProvider` → `ThemeProvider`（后接 `ThemeErrorToast` 与无渲染副作用组件 `ClientMcp`）[E: packages/tui/src/app.tsx:406]。
5. **编辑与扩展**：`LocalProvider` → `PromptStashProvider` → `DialogProvider` → `FrecencyProvider` → `PromptHistoryProvider` → `PromptRefProvider` → `EditorContextProvider` → `AttentionProvider` → `UpdateNotificationProvider` → `PanelProvider` → `MediaProvider` → `PluginProvider` → `<App />` [E: packages/tui/src/app.tsx:427]。

## 控制流

### `Tui.run()` 启动与关闭

1. **解析配置与初始 Location**：先读取并解析 `Config.resolve()`，构造 `OpenCode.make()` 客户端；通过 `api.file.list({ location: { directory: process.cwd() } })` 探测服务端归一化的 `location.directory`，失败时回退到 `api.location.get()` [E: packages/tui/src/app.tsx:216]。
2. **准备渲染器**：在 `Effect.scoped` 内，优先复用 `input.terminalHandoff()` 移交的 `CliRenderer`（更新预检界面无缝接管）；若设 `OPENCODE_DRIVE`，则动态加载 `@opencode/simulation/frontend` 的 `Drive.create()` 驱动无头仿真；否则调用 `createCliRenderer(options)`（启用 `targetFps: 60`、`exitOnCtrlC: false`、`useKittyKeyboard: {}`、`externalOutputMode: "passthrough"`，并在有 `XDG_RUNTIME_DIR` 时把 `TMPDIR` 指向内存目录以减少 Kitty 图像帧落盘）[E: packages/tui/src/app.tsx:264]。
3. **注册资源释放与信号**：将 `renderer.setMaxListeners(15)` 调大，绑定 `clipboard.dispose()`、`finalizers` 逆序清理以及 `SIGHUP` 触发 `destroyRenderer(renderer)`；用 `Latch.make()` 等待 `renderer.once("destroy")` [E: packages/tui/src/app.tsx:301]。
4. **首帧后预热**：`renderer.once(CliRenderEvents.FRAME, afterFrame)` 延迟 `50ms` 再调用 `themes.afterPaint()`（发出 OSC 调色板探测，避免与首帧输出交错）并异步初始化 tree-sitter 预加载 `markdown` 与 `markdown_inline` 语法 [E: packages/tui/src/app.tsx:536]。
5. **退出收尾**：`shutdown.await` 返回后，若 `exit.reason !== undefined` 则把格式化错误写入 `stderr`，最后用 `epilogue()` 把恢复会话命令或更新提示写入 `stdout` [E: packages/tui/src/app.tsx:468]。

### 通知音效（`attention.ts` + `audio.ts`）与剪贴板（`clipboard.ts`）

- **Attention 焦点门控**：`createTuiAttention()` 监听 `renderer` 的 `focus` 与 `blur` 事件维护 `unknown | focused | blurred` 状态 [E: packages/tui/src/attention.ts:20] [E: packages/tui/src/attention.ts:95]。通知默认 `when: "blurred"`，音效默认 `when: "always"`；若焦点状态为 `unknown`，带焦点限制的请求返回 `skipped("focus_unknown")` [E: packages/tui/src/attention.ts:78] [E: packages/tui/src/attention.ts:138]。
- **文本清洗与音效回退**：通知标题截断至 `80` 字符、正文截断至 `240` 字符并剥离 ANSI 与控制字符 [E: packages/tui/src/attention.ts:35] [E: packages/tui/src/attention.ts:56]。内置 5 个 MP3（`default`/`done` 共用 `bip-bop-01.mp3`，另含 `question`、`permission`、`error`、`subagent_done`），用户配置路径优先于内置文件 [E: packages/tui/src/attention.ts:38] [E: packages/tui/src/attention.ts:105]。`audio.ts` 以 `Audio.create({ autoStart: false })` 懒创建音频引擎，并按文件路径缓存 `Promise<AudioSound | null>` [E: packages/tui/src/audio.ts:10]。
- **双通道剪贴板**：`createTuiClipboard()` 通过 `@opentui/core` 的 `createClipboard()` 组合 `createHostClipboard()` 与 `createRendererClipboardAdapter(renderer)` [E: packages/tui/src/clipboard.ts:13]。读取优先 `["image/png", "text/plain"]` 并把 PNG 转为 base64；写入时先剔除 `\0` 字节，再以 `destination: "all-available"` 同时尝试宿主机与终端，只要任一通道报告 `written` 或 `attempted` 即视为成功 [E: packages/tui/src/clipboard.ts:25]。

### 本地存储隔离（`storage.tsx`）

`createStorage(root, channel, serverKey)` 把 JSON 文件落在 `<state>/<channel>/tui/<key>[-<serverKey>].json`，并发锁放在 `<state>/<channel>/locks` [E: packages/tui/src/context/storage.tsx:50]。所有 `segment()` 均经正则校验防止路径穿越 [E: packages/tui/src/context/storage.tsx:44]。写入通过 `Flock.withLock()` 重新读盘后执行 `mutation` 再 `writeJsonAtomic()`，目录监听带 `50ms` 防抖以合并原子重命名事件，并额外提供跨插件热重载存活的进程内 `memory()` store [E: packages/tui/src/context/storage.tsx:76]。

### 布局与根 UI 装配

`App()` 根 `<box>` 绑定右键复制和鼠标抬起链接点击（`clickedLink`）及选区复制，水平主区按 `verticalTabsVisible()` 决定是否渲染左侧竖向 `SessionTabs` 与拖拽手柄 `PaneResizeHandle`；主内容区用 `<Switch>` 渲染 `Home`、`SessionFrame` 或 `PluginRoute`，紧随其后挂载 `<Slot path="app" />` [E: packages/tui/src/app.tsx:1509]。全局浮层按固定层级叠加：`DevToolsBar`、`StartupLoading`、`Reconnecting`（初始连接延迟 `5000ms`、重连延迟 `1000ms` 才出现）、`MediaHost`、`MigrationOverlay`、`Toast` [E: packages/tui/src/app.tsx:1540]。

## 设计动机与权衡

- **首帧优先**：调色板 OSC 查询、tree-sitter `markdown` 语法预热与更新亮点弹窗均延后至首帧或插件就绪后执行，避免阻塞终端首屏绘制 [E: packages/tui/src/app.tsx:536] [E: packages/tui/src/app.tsx:792]。
- **选区按键最高优先级**：选区复制/取消以 `priority: 101` 注册在 `keymap.intercept("key", ...)` 上，确保早于应用快捷键和 PTY 终端面板的原始按键转发 [E: packages/tui/src/app.tsx:609]。
- **禁用 `exitOnCtrlC`**：Ctrl+C 交由 keymap 处理，以便优先关闭对话框、清空输入或触发中断确认，而非直接杀死终端进程 [E: packages/tui/src/app.tsx:263]。

## Gotcha

- `packages/tui` 在 `package.json` 的 `devDependencies` 中使用 `@typescript/native` 做 `typecheck:tsc`，而本地 `typecheck` 使用 `bun check --no-script -b` [E: packages/tui/package.json:9] [E: packages/tui/package.json:77]。
- `ThemeProvider` 的 `mode` 初始化会优先采用 `config.theme.mode` 锁定的明暗模式，其次是 `handoff?.mode`、`renderer.waitForThemeMode(1000)`，最后兜底 `"dark"` [E: packages/tui/src/app.tsx:321] [E: packages/tui/src/context/theme.tsx:137]。
- `appGlobalBindingCommands`（`session.list`、`session.new`、`open.menu`）、标签页切换及快速切换快捷键在全屏 `media.viewer()` 打开时被自动停用，以免用户切走会话时媒体查看器状态错乱 [E: packages/tui/src/app.tsx:122] [E: packages/tui/src/app.tsx:1371]。

## Sources

- `package.json`
- `packages/tui/package.json`
- `packages/tui/src/index.tsx`
- `packages/tui/src/app.tsx`
- `packages/tui/src/attention.ts`
- `packages/tui/src/attention-sounds.bun.ts`
- `packages/tui/src/attention-sounds.node.ts`
- `packages/tui/src/audio.ts`
- `packages/tui/src/clipboard.ts`
- `packages/tui/src/context/attention.tsx`
- `packages/tui/src/context/clipboard.tsx`
- `packages/tui/src/context/runtime.tsx`
- `packages/tui/src/context/storage.tsx`
- `packages/tui/src/context/theme.tsx`

## 相关

- [tui.routing](./routing.md)
- [tui.sync-store](./sync-store.md)
- [tui.session-screen](./session-screen.md)
- [tui.home-screen](./home-screen.md)
- [tui.theming](./theming.md)
- [tui.keybindings](./keybindings.md)
- [tui.feature-plugins](./feature-plugins.md)
- [tui.dialog-kit](./dialog-kit.md)
- [tui.runtime-hosting](./runtime-hosting.md)
- [tui.cli-rs](./cli-rs.md)
- [config.tui](../../surface/config/tui.md)
- [ref.tui-api](../../reference/tui-api.md)
