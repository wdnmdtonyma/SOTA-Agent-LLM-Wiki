---
id: subsys.chord.plugins-surfaces
title: Chord 插件系统、HTTP、Client Surfaces 与存储/同步子路径
kind: subsystem
tier: T2
pkg: chord
source:
  - packages/chord/package.json
  - packages/chord/README.md
  - packages/chord/src/node/plugins/README.md
  - packages/chord/src/node/plugins/index.ts
  - packages/chord/src/node/plugins/discover.ts
  - packages/chord/src/node/plugins/build.ts
  - packages/chord/src/node/plugins/evaluate.ts
  - packages/chord/src/node/plugins/install.ts
  - packages/chord/src/node/plugins/plugins.ts
  - packages/chord/src/node/plugins/runtime.ts
  - packages/chord/src/node/plugins/testing.ts
  - packages/chord/src/node/http/README.md
  - packages/chord/src/node/http/index.ts
  - packages/chord/src/node/http/http.ts
  - packages/chord/src/node/http/router.ts
  - packages/chord/src/node/http/authenticate.ts
  - packages/chord/src/node/http/cookies.ts
  - packages/chord/src/node/surfaces/README.md
  - packages/chord/src/node/surfaces/index.ts
  - packages/chord/src/node/surfaces/web.ts
  - packages/chord/src/node/surfaces/tui.ts
  - packages/chord/src/surfaces/README.md
  - packages/chord/src/surfaces/scripts.ts
  - packages/chord/src/surfaces/themes.ts
  - packages/chord/src/surfaces/messages.ts
  - packages/chord/src/surfaces/translations.ts
  - packages/chord/src/web/README.md
  - packages/chord/src/web/page.ts
  - packages/chord/src/react/README.md
  - packages/chord/src/react/hooks.ts
  - packages/chord/src/tui/README.md
  - packages/chord/src/tui/runtime.ts
  - packages/chord/src/tui/scope.ts
  - packages/chord/src/node/tui/README.md
  - packages/chord/src/node/tui/launcher.ts
  - packages/chord/src/node/tui/sandbox.ts
  - packages/chord/src/node/files/README.md
  - packages/chord/src/node/files/file-watcher.ts
  - packages/chord/src/node/files/flush-dir.ts
  - packages/chord/src/node/workers/README.md
  - packages/chord/src/node/workers/lock.ts
  - packages/chord/src/node/workers/crossed.ts
  - packages/chord/src/node/workers/runs.ts
  - packages/chord/src/node/compression.ts
  - packages/chord/src/sqlite/index.ts
  - packages/chord/src/sqlite/database.ts
  - packages/chord/src/sqlite/node.ts
  - packages/chord/src/sqlite/cloudflare.ts
  - packages/chord/src/telemetry-sqlite/index.ts
  - packages/chord/src/telemetry-sqlite/node.ts
  - packages/chord/src/telemetry-ingest/index.ts
  - packages/chord/src/sync/index.ts
  - packages/chord/src/sync/client.ts
  - packages/chord/src/sync/filesystem.ts
  - packages/chord/src/sync/state.ts
symbols:
  - createPlugins
  - discoverPlugins
  - buildFacet
  - evaluateFacet
  - pluginFile
  - installPlugin
  - fetchPlugin
  - installDependencies
  - testPlugin
  - createPluginRuntime
  - FacetCache
  - CodeCache
  - createHttp
  - Http
  - Authenticators
  - cookie
  - readCookie
  - nodeRequest
  - fileResponse
  - webSurface
  - tuiSurface
  - pageBootstrap
  - pageScripts
  - WebScripts
  - TuiScripts
  - Themes
  - Translations
  - defineMessages
  - startPage
  - HostProvider
  - useHold
  - useWatch
  - useRegistry
  - useLive
  - useEvents
  - useMessages
  - usePageState
  - startTerminalRuntime
  - TuiScope
  - startTerminal
  - requireSandboxNode
  - FileWatcher
  - flushDir
  - processLock
  - processLockState
  - crossed
  - crossedReport
  - runsAll
  - sameStart
  - nodeCompression
  - BOUND_LIMIT
  - NodeSqliteDatabase
  - openNodeSqliteDatabase
  - DurableObjectSqliteDatabase
  - createSqliteTelemetry
  - openTelemetryStore
  - uploadSession
  - pullSession
  - foldSession
  - FlushScheduler
  - FileSystemSyncRemote
  - FileSyncStateStore
related:
  - subsys.chord.runtime
  - subsys.chord.delta
  - subsys.durable.storage
  - subsys.telemetry.contracts
  - ref.package-index
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 在核心对象运行时之外，`@earendil-works/chord` 通过一系列独立子路径提供完整的应用外壳能力：插件发现/esbuild 构建/热重载与 worker 运行时（`./plugins`、`./plugins/runtime`）、带默认安全基线的 HTTP/WebSocket 入口（`./http`）、Web/React/双层沙箱终端 client surfaces（`./surfaces`、`./web`、`./react`、`./tui`、`./tui/launcher`），以及文件监听、进程锁、同步压缩、跨平台 SQLite、SQLite 遥测存储/摄取和实验性 outbox 同步。[E: packages/chord/package.json:69][E: packages/chord/package.json:74][E: packages/chord/package.json:79][E: packages/chord/package.json:84][E: packages/chord/package.json:89][E: packages/chord/package.json:94][E: packages/chord/package.json:99][E: packages/chord/package.json:104][E: packages/chord/package.json:109][E: packages/chord/package.json:114][E: packages/chord/package.json:119][E: packages/chord/package.json:124]

## 能回答的问题

- `./plugins` 如何发现、构建、校验版本化 API 导入、监听内容变化、安装并跨 host/worker 编排热重载？为什么 worker 单独导入 `./plugins/runtime`？
- `./http` 的安全基线（本地/relay/host 准入、Fetch Metadata、默认 CSP nonce、deny-by-default、socket/link 撤销）是如何工作的？
- `webSurface` + `startPage` + `./react` 与 `tuiSurface` + `startTerminal` + `startTerminalRuntime` 各自如何加载 base bundle 与插件脚本？
- `./tui/launcher` 的两层沙箱（OS `--permission` + JS `vm.Script` + 输出过滤器 + 确认动作）能防什么、有哪些已知缺口？
- `./files`、`./workers`、`./compression`、`./sqlite*`、`./telemetry-sqlite*`、`./telemetry-ingest` 与 `./sync` 各解决什么问题？

## 职责边界

本节点覆盖 `@earendil-works/chord` 中所有核心对象模型之外的 Node/Browser/便携子路径，避免把 `esbuild`、`ws`、`react` 与 Node `fs`/`vm`/`zlib` 污染进可移植核。[E: packages/chord/package.json:167][E: packages/chord/src/node/plugins/README.md:4] 核心 `contracts` / `host` / `documents` / `jobs` / `store` / `link` / `remote` 见 [subsys.chord.runtime](runtime.md)；`@earendil-works/chord/delta` 见 [subsys.chord.delta](delta.md)。

| 子路径 | 运行环境 | 关键导出 | 可选 peer 依赖 |
| --- | --- | --- | --- |
| `./plugins` | Node | `createPlugins`, `discoverPlugins`, `buildFacet`, `evaluateFacet`, `installPlugin`, `fetchPlugin`, `installDependencies`, `testPlugin`, `pluginFile`, `esbuildBuild` | `esbuild` |
| `./plugins/runtime` | Node | `createPluginRuntime`, `CodeCache`, `buildFailure`, `PluginError` | 无（不载 esbuild） |
| `./http` | Node | `createHttp`, `Http`, `Authenticators`, `cookie`, `readCookie`, `fileResponse`, `nodeRequest` | `ws` |
| `./surfaces` | Node | `webSurface`, `tuiSurface`, `buildBase`, `pageBootstrap`, `pageScripts`, `nodeBaseInputs` | `esbuild` |
| `./web` | Browser | `startPage`, `followThemes`, `followLanguage`, `pageEnvironment` | 无 |
| `./react` | Browser | `HostProvider`, `useHold`, `useWatch`, `useRegistry`, `useLive`, `useEvents`, `useMessages`, `usePageState`, `watchStore` | `react` |
| `./tui` | Node（沙箱） | `startTerminalRuntime`, `TuiScope`, `BridgeTerminal`, `TerminalTheme` | 无 |
| `./tui/launcher` | Node（受信） | `startTerminal`, `requireSandboxNode`, `filterOutput`, `terminalFile` | `ws` |
| `./files` | Node | `FileWatcher`, `flushDir` | 无 |
| `./workers` | Node | `processLock`, `processLockState`, `crossed`, `crossedReport`, `runsAll`, `sameStart` | 无 |
| `./compression` | Node | `nodeCompression` | 无 |
| `./sqlite`, `./sqlite/node`, `./sqlite/cloudflare` | 便携 / Node / CF DO | `applySqliteMigrations`, `BOUND_LIMIT`, `openNodeSqliteDatabase`, `DurableObjectSqliteDatabase` | 无 |
| `./telemetry-sqlite`, `./telemetry-sqlite/node`, `./telemetry-ingest` | 便携 / Node | `createSqliteTelemetry`, `openTelemetryStore`, `PageTelemetry`, `WorkerTelemetry`, `telemetryIngestFacet` | 无 |
| `./sync` | 便携（实验） | `uploadSession`, `pullSession`, `foldSession`, `FlushScheduler`, `FileSystemSyncRemote`, `FileSyncStateStore` | 无 |

[E: packages/chord/package.json:39][E: packages/chord/package.json:44][E: packages/chord/package.json:49][E: packages/chord/package.json:54][E: packages/chord/package.json:59][E: packages/chord/package.json:64][E: packages/chord/package.json:69][E: packages/chord/package.json:74][E: packages/chord/package.json:79][E: packages/chord/package.json:84][E: packages/chord/package.json:89][E: packages/chord/package.json:94][E: packages/chord/package.json:99][E: packages/chord/package.json:104][E: packages/chord/package.json:109][E: packages/chord/package.json:114][E: packages/chord/package.json:119][E: packages/chord/package.json:124]

## 关键文件

- `packages/chord/src/node/plugins/{index,discover,build,evaluate,install,plugins,runtime,testing,watcher}.ts`：插件完整管线与 `PluginRuntime`。[E: packages/chord/src/node/plugins/plugins.ts:311][E: packages/chord/src/node/plugins/runtime.ts:104][E: packages/chord/src/node/plugins/discover.ts:189][E: packages/chord/src/node/plugins/build.ts:145][E: packages/chord/src/node/plugins/evaluate.ts:41][E: packages/chord/src/node/plugins/install.ts:103][E: packages/chord/src/node/plugins/testing.ts:94]
- `packages/chord/src/node/http/{http,router,authenticate,admission,headers,cookies,file,upgrades,node}.ts`：Web 标准 `fetch` 处理器与可选 Node 监听器。[E: packages/chord/src/node/http/http.ts:110][E: packages/chord/src/node/http/router.ts:138][E: packages/chord/src/node/http/authenticate.ts:21][E: packages/chord/src/node/http/cookies.ts:25]
- `packages/chord/src/node/surfaces/{web,tui,bundle,published,served,base-process,script-positions}.ts`：服务端 base bundle 构建（独立子进程）、已发布脚本与 Brotli 缓存。[E: packages/chord/src/node/surfaces/web.ts:113][E: packages/chord/src/node/surfaces/tui.ts:59]
- `packages/chord/src/surfaces/{scripts,themes,messages,translations,client,connection,loaded}.ts`：Web/TUI 共享的 `WebScripts` / `TuiScripts`、`Themes`、`Translations`、`defineMessages` 与重连客户端。[E: packages/chord/src/surfaces/scripts.ts:38][E: packages/chord/src/surfaces/scripts.ts:41][E: packages/chord/src/surfaces/themes.ts:30][E: packages/chord/src/surfaces/messages.ts:81][E: packages/chord/src/surfaces/translations.ts:51]
- `packages/chord/src/web/page.ts`、`packages/chord/src/react/hooks.ts`、`packages/chord/src/tui/{runtime,scope}.ts`、`packages/chord/src/node/tui/{launcher,sandbox,filter,actions,credentials}.ts`：浏览器与终端客户端两侧实现。[E: packages/chord/src/web/page.ts:70][E: packages/chord/src/react/hooks.ts:42][E: packages/chord/src/tui/runtime.ts:72][E: packages/chord/src/tui/scope.ts:24][E: packages/chord/src/node/tui/launcher.ts:101][E: packages/chord/src/node/tui/sandbox.ts:121]
- `packages/chord/src/node/files/{file-watcher,flush-dir}.ts`、`packages/chord/src/node/workers/{lock,crossed,runs}.ts`、`packages/chord/src/node/compression.ts`。[E: packages/chord/src/node/files/file-watcher.ts:55][E: packages/chord/src/node/files/flush-dir.ts:12][E: packages/chord/src/node/workers/lock.ts:68][E: packages/chord/src/node/workers/crossed.ts:22][E: packages/chord/src/node/workers/runs.ts:40][E: packages/chord/src/node/compression.ts:13]
- `packages/chord/src/sqlite/{database,migrations,node,cloudflare}.ts`、`packages/chord/src/telemetry-sqlite/{index,node}.ts`、`packages/chord/src/telemetry-ingest/index.ts`、`packages/chord/src/sync/{client,filesystem,state}.ts`。[E: packages/chord/src/sqlite/database.ts:50][E: packages/chord/src/sqlite/node.ts:208][E: packages/chord/src/sqlite/cloudflare.ts:146][E: packages/chord/src/telemetry-sqlite/index.ts:185][E: packages/chord/src/telemetry-sqlite/node.ts:20][E: packages/chord/src/sync/client.ts:158][E: packages/chord/src/sync/client.ts:376][E: packages/chord/src/sync/client.ts:467][E: packages/chord/src/sync/client.ts:547]

## 子系统详述

### 1. 插件管线（`./plugins` 与 `./plugins/runtime`）

1. **发现（`discoverPlugins`）**：识别多插件仓库（`package.json` 的 `chord.plugins` 支持路径、glob 与 `!` 排除）、单插件仓库（顶层或 `src/` 含 `<kind>.{ts,tsx,js,mjs}`）以及单文件插件（`<name>.<kind>.<ext>`）。支持 `stack` 分层遮蔽（更具体 root 覆盖同名插件，broken 高优先级副本仍占位）；`createPlugins({ select })` 允许应用按发现结果动态启用或排除插件（排除项仍保留路径归属与名字占位，与 `only` 不同）。[E: packages/chord/src/node/plugins/discover.ts:189][E: packages/chord/src/node/plugins/README.md:69][E: packages/chord/src/node/plugins/README.md:204]
2. **构建（`buildFacet`）**：esbuild 冷构建为紧凑 CommonJS 脚本（带相对路径行内 source map，保证跨检出 `digest` 一致）。严格校验导入边界：相对路径不得越出 root，bare import 必须在导入文件最近 `package.json` 的 `dependencies` 中且实路径在 `install top` 的 `node_modules` 内；启用 `api` 时禁止混用多个 API 版本或直接导入 `@earendil-works/chord`（`/plugins` 例外）；启用 `hostExports` 时检查 ES 具名导入是否存在；拒绝 `import.meta`、`__dirname`、`__filename`、字面量 `import("x")` 与顶层 `await`；浏览器端额外打包 `*.module.css` 与 `?url`/`.wasm` 资产。[E: packages/chord/src/node/plugins/build.ts:145][E: packages/chord/src/node/plugins/README.md:80]
3. **求值与源码映射（`evaluateFacet` / `mapStack`）**：使用 `vm.Script` 在当前上下文执行，自定义 `require` 仅放行 `hostPackages`、`@earendil-works/chord/plugins`（绑定 `pluginFile`）、`chord.external` 与 Node 内建（浏览器端禁止），不进 Node 模块缓存，使旧代码随引用释放被 GC。[E: packages/chord/src/node/plugins/evaluate.ts:41][E: packages/chord/src/node/plugins/evaluate.ts:79][E: packages/chord/src/node/plugins/README.md:125]
4. **内容比对而非事件锁存（`watcher.ts`）**：基于 `FileWatcher` 比较磁盘真实内容哈希与正在运行的 facet 记录（`running-records`）及 `base` 记录；`touch` / `chmod` / 相同字节重写不会标脏；`apply` / `applyOnly` 先调用 `verify()` 强制重读所有相关文件后再构建并按序执行 `rollout(steps, built, ctx)`。[E: packages/chord/src/node/plugins/plugins.ts:311][E: packages/chord/src/node/plugins/README.md:280][E: packages/chord/src/node/plugins/README.md:283][E: packages/chord/src/node/plugins/README.md:284]
5. **安装与单测**：`installPlugin({ git, ref } | { npm, version })` 在隐藏暂存目录拉取并校验发现规则后原子 rename；`installDependencies()` 执行 `npm install --omit=dev --legacy-peer-deps --ignore-scripts --no-audit --no-fund`；`testPlugin()` 在 `:memory:` store 上加载单插件及 stubs，并自动替无 provider 的 registry 挂上收集器。[E: packages/chord/src/node/plugins/install.ts:80][E: packages/chord/src/node/plugins/install.ts:103][E: packages/chord/src/node/plugins/testing.ts:94]
6. **Worker 端运行时（`./plugins/runtime`）**：`createPluginRuntime({ codeCache? })` 不含 esbuild 与 watcher，直接接收 `{ plugin, built }` 脚本集执行 `load`/`reload`，追踪 `runs(host)` 并支持 V8 `CodeCache` 落盘加速冷启。[E: packages/chord/src/node/plugins/runtime.ts:104][E: packages/chord/src/node/plugins/README.md:10][E: packages/chord/src/node/plugins/README.md:176]

### 2. HTTP 与 WebSocket 入口（`./http`）

- `createHttp(server, options, ctx)` 产出核心 facet（`chord.http`），服务 `Http` 与 `Authenticators` 两个 registry；可挂自带 Node listener 或以 `http.fetch(Request, conn)` / `nodeRequest()` 嵌入已有服务器。[E: packages/chord/src/node/http/http.ts:110][E: packages/chord/src/node/http/router.ts:138][E: packages/chord/src/node/http/authenticate.ts:21][E: packages/chord/src/node/http/README.md:45]
- **安全基线**：
  - **准入**：本地请求要求 loopback 地址 + loopback `Host` + 无 `Forwarded`/`X-Forwarded-*`；转发请求须通过贡献的 `relays[].verify`；其余须命中 `hosts`；拒绝双 `Host`、userinfo `Host` 与 absolute-form 目标，`TRACE`/`TRACK`/`CONNECT` 返回 501。[E: packages/chord/src/node/http/README.md:77]
  - **Fetch Metadata 与 Deny-by-default**：跨站请求保持匿名（非 `public: true` 路由与 socket、以及 `/chord` link endpoint 一律 401；`crossSite: true` 路由强制匿名）；签名 cookie 通过 `cookie()` / `readCookie()` / `readSignedCookie()` 实现（`HttpOnly`、`SameSite=Strict/Lax`、远程源 `Secure`）。[E: packages/chord/src/node/http/cookies.ts:25][E: packages/chord/src/node/http/README.md:88][E: packages/chord/src/node/http/README.md:96][E: packages/chord/src/node/http/README.md:99]
  - **响应与默认头**：所有响应（含 403/404/503）附带 `Cache-Control: no-store`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`X-Frame-Options: DENY`（无 framers）与带每响应 `nonce` 的严格 CSP；路由返回描述对象（`json`/`html`/`redirect`/`error`/`bytes`/`fileResponse`）。[E: packages/chord/src/node/http/README.md:128][E: packages/chord/src/node/http/README.md:138][E: packages/chord/src/node/http/README.md:139]
  - **生命周期与撤销**：每个请求/socket 独占一个 `host.root` 作用域；router 更新若移除了 host、relay 或 socket handler，已有 socket/link 会被立即强断；关机时先 `await http.close(ctx)` 排空请求，再 `server.close(ctx)`。[E: packages/chord/src/node/http/README.md:30][E: packages/chord/src/node/http/README.md:31][E: packages/chord/src/node/http/README.md:105][E: packages/chord/src/node/http/README.md:155][E: packages/chord/src/node/http/README.md:159]

### 3. Client Surfaces：Web、React 与双层沙箱终端

- **共享可移植契约（`src/surfaces/`）**：`WebScripts` 与 `TuiScripts` 把 `{ base, combined, plugins }` 暴露为远端对象；`Themes`、`ThemeChoice`、`Translations`、`LocaleChoice` 与 `defineMessages()` 提供跨 Web/TUI 统一的主题与 i18n；`startClient` 维护指数退避重连（250 ms → 5 s）、`base` 变更检测与按插件差异拉取/热重载。[E: packages/chord/src/surfaces/scripts.ts:38][E: packages/chord/src/surfaces/scripts.ts:41][E: packages/chord/src/surfaces/themes.ts:30][E: packages/chord/src/surfaces/messages.ts:81][E: packages/chord/src/surfaces/translations.ts:51][E: packages/chord/src/surfaces/README.md:20][E: packages/chord/src/surfaces/README.md:27][E: packages/chord/src/surfaces/README.md:57]
- **服务端（`./surfaces`）**：`webSurface` 与 `tuiSurface` 在独立子进程（`base-process.ts`）里用 esbuild 构建 base bundle（避免常驻 esbuild 内存），支持 Web 端字面量 `import()` 懒分包与 `modulepreload`，并把 ≥1 KiB 静态文件按请求 Brotli 压缩缓存在 `WeakMap`；保留最近 4 个已发布脚本集，并提供 `pagePosition()` 还原报错堆栈。[E: packages/chord/src/node/surfaces/web.ts:113][E: packages/chord/src/node/surfaces/tui.ts:59][E: packages/chord/src/node/surfaces/README.md:29][E: packages/chord/src/node/surfaces/README.md:62][E: packages/chord/src/node/surfaces/README.md:79]
- **浏览器端（`./web` 与 `./react`）**：`startPage()` 通过内联 `bootstrap`（带 nonce）接管 `chordFacet` 注册，禁用 `eval`；新插件 CSS 先以 `media="not all"` 预加载，代码采纳后再切换并在一帧后撤下旧样式；可选 `telemetry: true` 每 3 s 将浏览器 span 上报到 `PageTelemetry`。`./react` 提供 `HostProvider`、`useHold`、`useWatch`、`useRegistry`、`useLive`、`useEvents`、`useMessages`、`usePageState`（跨 reload 保活 UI 状态）与 `watchStore`。[E: packages/chord/src/web/page.ts:70][E: packages/chord/src/web/README.md:18][E: packages/chord/src/web/README.md:48][E: packages/chord/src/react/hooks.ts:42][E: packages/chord/src/react/hooks.ts:141][E: packages/chord/src/react/hooks.ts:155]
- **终端端（`./tui/launcher` 与 `./tui`）**：`startTerminal()` 要求 Node `26.5.1+`（`requireSandboxNode()`），负责 token/pairing 凭证、WS 代理与输出转义序列过滤（丢弃 OSC/DCS 等控制串，仅放行绘图序列，三击 Ctrl-C 强制退出）；以**两层沙箱**隔离下载代码——OS 层使用空环境、`--permission`（仅允许读 bootstrap 文件）、`--no-experimental-sqlite` 与 96 MiB heap，JS 层用 `vm.Script` 配合极简 `SANDBOX_BUILTINS` 与冻结 `SANDBOX_PROCESS`。`copy`/`open`/`attach` 须经受信底栏 `y` 确认；沙箱内 `startTerminalRuntime()` 与 `TuiScope` 提供与 React 对应的渲染原语及 `optimistic()`。[E: packages/chord/src/node/tui/launcher.ts:101][E: packages/chord/src/node/tui/sandbox.ts:121][E: packages/chord/src/node/tui/README.md:23][E: packages/chord/src/node/tui/README.md:57][E: packages/chord/src/tui/runtime.ts:72][E: packages/chord/src/tui/scope.ts:24]

### 4. 基础设施子路径

- **`./files`**：`FileWatcher` 把 `fs.watch` 仅当作“重新看一眼”信号（Windows/macOS 树级递归监听，Linux/Android 每目录监听），通过 `ContentReads`（上限 8 并发）比对 stamp + 内容哈希，5 s 内修改的文件视为 racy 必重读；`flushDir()` 执行目录 fsync。[E: packages/chord/src/node/files/file-watcher.ts:55][E: packages/chord/src/node/files/flush-dir.ts:12][E: packages/chord/src/node/files/README.md:36][E: packages/chord/src/node/files/README.md:75][E: packages/chord/src/node/files/README.md:78]
- **`./workers`**：不加载 esbuild。提供基于内核原语的 `processLock` / `processLockState`（Linux abstract socket、Windows named pipe、macOS/BSD flock）、跨控制通道安全序列化错误与重载报告的 `crossed` / `crossedReport`，以及核对 worker 运行集合的 `runsAll` / `sameStart`。[E: packages/chord/src/node/workers/lock.ts:68][E: packages/chord/src/node/workers/crossed.ts:22][E: packages/chord/src/node/workers/runs.ts:40][E: packages/chord/src/node/workers/runs.ts:54]
- **`./compression`**：`nodeCompression` 封装同步 `zlib.deflateRawSync`（level 1）与带 `maxOutputLength` 的 `inflateRawSync`。[E: packages/chord/src/node/compression.ts:13]
- **`./sqlite`、`./sqlite/node`、`./sqlite/cloudflare`**：便携 `SqliteDatabase` 接口、`applySqliteMigrations` 与 `BOUND_LIMIT = "LIMIT +?"`（让 SQLite 复编译执行计划）；Node 适配器基于内置 `node:sqlite` 的 `DatabaseSync`（WAL + LRU 256 语句缓存 + 串行队列），Cloudflare 适配器包装 Durable Object 的 `ctx.storage.sql`（`bigint` 超安全整数范围抛 `RangeError`）。[E: packages/chord/src/sqlite/database.ts:50][E: packages/chord/src/sqlite/node.ts:208][E: packages/chord/src/sqlite/cloudflare.ts:146]
- **`./telemetry-sqlite`、`./telemetry-sqlite/node`、`./telemetry-ingest`**：`createSqliteTelemetry(db, { retentionMs?, maxQueuedSpans? })` 异步零 SQL 录制，每 1 s 批量落盘 settled span 与 10 s metric 聚合区间（默认保留 7 天、队列上限 10,000），并实现 `TelemetryStore` 查询（`findTraces`/`getTrace`/`findMetrics`）；`telemetryIngestFacet` 接收浏览器（`PageTelemetry`）与 worker（`WorkerTelemetry`）上报并调用 `ingest()` 合入同一库。[E: packages/chord/src/telemetry-sqlite/index.ts:185][E: packages/chord/src/telemetry-sqlite/node.ts:20][E: packages/chord/README.md:115]
- **`./sync`（实验）**：基于 store outbox 的会话同步协议——`uploadSession()` 上传到只创建一次的远程 slot，`pullSession()` 在另一副本重放，`foldSession()` 折叠快照，`FlushScheduler` 节流刷新；附带面向开发/测试的 `FileSystemSyncRemote` 与 `FileSyncStateStore`。[E: packages/chord/src/sync/client.ts:158][E: packages/chord/src/sync/client.ts:376][E: packages/chord/src/sync/client.ts:467][E: packages/chord/src/sync/client.ts:547][E: packages/chord/src/sync/filesystem.ts:67][E: packages/chord/src/sync/state.ts:15]

## 设计动机与权衡

- **插件重载以内容哈希为准**：操作系统文件事件存在漏报、重复与读事件伪报（Windows `atime`），以磁盘字节哈希对比运行记录保证幂等与零误标脏。[E: packages/chord/src/node/files/README.md:75][E: packages/chord/src/node/plugins/README.md:280]
- **分离 `./plugins` 与 `./plugins/runtime`、子进程构建 base**：esbuild 内存开销大，生产 worker 永不加载 esbuild；server 构建 web/tui base bundle 也在短命子进程完成后退出归还内存。[E: packages/chord/src/node/surfaces/README.md:29][E: packages/chord/src/node/workers/README.md:3]
- **沙箱纵深防御而非信任插件 JS**：TUI 客户端直面远端下载的插件代码，因此叠加 OS `--permission`、冻结 `process`、输出控制串过滤、终端模式退出复位与人工确认的 `copy`/`open`/`attach`。[E: packages/chord/src/node/tui/README.md:23]
- **可移植 SQLite 与零 SQL 热路径录制**：遥测适配器只依赖 `SqliteDatabase` 抽象，写库故障永久停止录制但不阻塞业务回调。[E: packages/chord/README.md:130][E: packages/chord/README.md:132]

## Gotcha

- **TUI 沙箱已知残余缺口**：需先突破 JS 层才可触及，但文档明确列出：子进程仍可向同用户进程发信号（launcher 忽略 `SIGUSR1`）、读取 `os` 系统信息、借 `require.resolve` 报错差异探测路径存在性，且 V8 堆外内存不受 96 MiB 限制。[E: packages/chord/src/node/tui/README.md:41][E: packages/chord/src/node/tui/README.md:44]
- **对象贡献的 UI 在热重载时可能短暂失配 CSS**：`PageStyles` 在 reload 后一帧即撤下旧样式表，若 UI 来自重启较慢的对象而非 facet，重启期间可能短暂无样式。[E: packages/chord/src/web/README.md:37][E: packages/chord/src/web/README.md:38]
- **浏览器端懒分包加载失败会永久缓存**：fetch 失败的 ES dynamic `import()` 会被浏览器模块表记住，只能刷新页面恢复；且共享模块可能被 esbuild 提前，依赖副作用的模块须显式 `import`。[E: packages/chord/src/node/surfaces/README.md:49][E: packages/chord/src/node/surfaces/README.md:54]
- **关机顺序必须是 `http.close()` 先于 `host.close()`**：若先关 host 会立刻封禁正在响应中的请求作用域。[E: packages/chord/src/node/http/README.md:30][E: packages/chord/src/node/http/README.md:31]
- **`createPlugins.build()` 不会更新当前 `scripts(kind)`**：只有 `rollout` 步骤或直接 `reload` 才推进当前集；`rollout` 传入 build 的克隆对象会跳过 running record 更新，导致插件继续保持 dirty。[E: packages/chord/src/node/plugins/README.md:232][E: packages/chord/src/node/plugins/README.md:234][E: packages/chord/src/node/plugins/README.md:266]
- **Windows 下 `FileWatcher` 锁定被监听树的祖先目录**：监听运行期间祖先目录无法重命名，树内文件在扫描读取瞬间也无法重命名。[E: packages/chord/src/node/files/README.md:78][E: packages/chord/src/node/files/README.md:90]
- **遥测 SQLite 写入失败不重试**：首次写事务失败即永久停录，`flush()` 与 `close()` 均抛原错误，但已提交行仍可通过 `TelemetryStore` 读取。[E: packages/chord/README.md:132][E: packages/chord/README.md:134]

## 跨包边界

- **[subsys.chord.runtime](runtime.md)** 与 **[subsys.chord.delta](delta.md)**：本节点所有组件均建立在 Chord 核心 `createHost`、`defineFacet`、`defineRegistry`、`openStore` 与 `Watchable` 之上。
- **[subsys.durable.storage](../durable/storage.md)**：Durable SQLite 后端复用 `@earendil-works/chord/sqlite`（含 `sqlite/node` 与 `sqlite/cloudflare`），并在 SQLite 存储中配合 `telemetry-sqlite`。[E: packages/chord/package.json:39][E: packages/chord/package.json:44]
- **[subsys.telemetry.contracts](../telemetry/contracts.md)**：`telemetry-sqlite` 与 `telemetry-ingest` 实现 `@earendil-works/pi-telemetry` 的 `TelemetryContext` / `TelemetryStore` 契约。[E: packages/chord/src/telemetry-sqlite/index.ts:30]
- **`apps/roam`**：组合使用 `.`、`/context`、`/delta`、`/files`、`/http`、`/json`、`/output`、`/plugins`、`/plugins/runtime`、`/react`、`/sqlite/node`、`/surfaces`、`/sync`、`/watch`、`/web` 与 `/workers`。

## Sources

- packages/chord/package.json
- packages/chord/README.md
- packages/chord/src/node/plugins/README.md
- packages/chord/src/node/plugins/index.ts
- packages/chord/src/node/plugins/discover.ts
- packages/chord/src/node/plugins/build.ts
- packages/chord/src/node/plugins/evaluate.ts
- packages/chord/src/node/plugins/install.ts
- packages/chord/src/node/plugins/plugins.ts
- packages/chord/src/node/plugins/runtime.ts
- packages/chord/src/node/plugins/testing.ts
- packages/chord/src/node/http/README.md
- packages/chord/src/node/http/index.ts
- packages/chord/src/node/http/http.ts
- packages/chord/src/node/http/router.ts
- packages/chord/src/node/http/authenticate.ts
- packages/chord/src/node/http/cookies.ts
- packages/chord/src/node/surfaces/README.md
- packages/chord/src/node/surfaces/index.ts
- packages/chord/src/node/surfaces/web.ts
- packages/chord/src/node/surfaces/tui.ts
- packages/chord/src/surfaces/README.md
- packages/chord/src/surfaces/scripts.ts
- packages/chord/src/surfaces/themes.ts
- packages/chord/src/surfaces/messages.ts
- packages/chord/src/surfaces/translations.ts
- packages/chord/src/web/README.md
- packages/chord/src/web/page.ts
- packages/chord/src/react/README.md
- packages/chord/src/react/hooks.ts
- packages/chord/src/tui/README.md
- packages/chord/src/tui/runtime.ts
- packages/chord/src/tui/scope.ts
- packages/chord/src/node/tui/README.md
- packages/chord/src/node/tui/launcher.ts
- packages/chord/src/node/tui/sandbox.ts
- packages/chord/src/node/files/README.md
- packages/chord/src/node/files/file-watcher.ts
- packages/chord/src/node/files/flush-dir.ts
- packages/chord/src/node/workers/README.md
- packages/chord/src/node/workers/lock.ts
- packages/chord/src/node/workers/crossed.ts
- packages/chord/src/node/workers/runs.ts
- packages/chord/src/node/compression.ts
- packages/chord/src/sqlite/index.ts
- packages/chord/src/sqlite/database.ts
- packages/chord/src/sqlite/node.ts
- packages/chord/src/sqlite/cloudflare.ts
- packages/chord/src/telemetry-sqlite/index.ts
- packages/chord/src/telemetry-sqlite/node.ts
- packages/chord/src/telemetry-ingest/index.ts
- packages/chord/src/sync/index.ts
- packages/chord/src/sync/client.ts
- packages/chord/src/sync/filesystem.ts
- packages/chord/src/sync/state.ts

## 相关

- [subsys.chord.runtime](runtime.md): Chord 核心对象运行时，承载 plugins/http/surfaces 的 facet 与 registry。
- [subsys.chord.delta](delta.md): 支撑 `Watchable`、`Replica` 与同步变更批次的 delta 原语。
- [subsys.durable.storage](../durable/storage.md): 复用 `@earendil-works/chord/sqlite*` 的 Durable 持久化后端。
- [subsys.telemetry.contracts](../telemetry/contracts.md): `telemetry-sqlite` 与 `telemetry-ingest` 实现的遥测存储与 span 契约。
- [ref.package-index](../../reference/package-index.md): monorepo 包清单与可选 peer 依赖说明。
