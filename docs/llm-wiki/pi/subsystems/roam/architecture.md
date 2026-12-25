---
id: subsys.roam.architecture
title: Pi Roam 进程模型、插件宿主与内置插件
kind: subsystem
tier: T2
pkg: roam
source:
  - apps/roam/README.md
  - apps/roam/src/app.ts
  - apps/roam/src/server.ts
  - apps/roam/src/supervisor.ts
  - apps/roam/src/worker.ts
  - apps/roam/src/worker-contracts.ts
  - apps/roam/src/codemode-worker.ts
  - apps/roam/src/applying.ts
  - apps/roam/src/links.ts
  - apps/roam/src/plugin-manifest.ts
  - apps/roam/src/plugin-policy.ts
  - apps/roam/src/api/v1/index.ts
  - apps/roam/src/api/v1/server.ts
  - apps/roam/src/api/v1/worker.ts
  - apps/roam/plugins/runner/server.ts
  - apps/roam/plugins/runner/local-runner.ts
  - apps/roam/plugins/harness/plugin.json
  - apps/roam/plugins/harness/worker.ts
  - apps/roam/plugins/harness/codemode.ts
  - apps/roam/plugins/harness/runtime.ts
symbols:
  - startServer
  - startWorker
  - admitRoute
  - supervise
  - codemodeWorker
  - WORKER_MODULES
  - workerCoreFacet
  - workerContracts
  - Applying
  - PAGE_BASE_CHANGED
  - SignInLinks
  - readManifest
  - pluginTsName
  - reservedName
  - PluginPolicy
  - pluginPolicyOf
  - admitsSource
  - KINDS
  - callerKey
  - LocalRunner
  - CODEMODE_HEAP_BYTES
  - workerSandbox
  - sessionCodemode
related:
  - surface.roam.overview
  - subsys.chord.plugins-surfaces
  - subsys.chord.runtime
  - subsys.durable.runtime
  - subsys.durable.storage
  - subsys.durable.harness
  - subsys.env.remote-execution
  - subsys.codemode.runtime
  - subsys.mcp.client
  - subsys.schema.validator
  - spine.layered-architecture
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> Pi Roam 采用“supervisor → 主 server → 每会话独立 worker 进程”的三层进程模型，以 Chord 的 `createHost` / `createPlugins` / `webSurface` 作为插件宿主，通过 `@earendil-works/pi-roam/v1*` 统一桥接 `chord`、`pi-schema`、`pi-ai`、`pi-durable`、`pi-env`、`pi-codemode` 与 `pi-mcp`。`apps/roam/plugins/` 当前共包含 **44 个**内置插件（均含 `plugin.json`）。

## 能回答的问题

- supervisor 如何监督主 server，崩溃退避、主动重启和启动失败重试如何区分？
- 会话 worker 何时启动、如何持锁与校对 base 契约、退出与故障恢复策略是什么？
- `Applying` 如何执行“server → workers → web”三步热更新，何时拒绝发布页面脚本并要求重启？
- `SignInLinks` 如何保证撤销登录（revoke）与新连接打开之间没有竞态窗口？
- 插件 manifest 与 device policy（`ownFolder` / `sources` / `allowSources` / `required` / `deny`）如何校验？
- `apps/roam/plugins/` 下全部 44 个内置插件各自提供哪些 facet 与依赖？
- Durable、`pi-env`、`pi-codemode`、`pi-mcp`、`pi-ai` 如何接入 server 与 worker？

## 职责边界

Pi Roam 将底座代码（`src/`，修改后需 `pi-roam restart` 生效）和可热更新的插件（`plugins/`，修改后经 `pi-roam apply` 滚动加载）严格分离。[E: apps/roam/README.md:169] [E: apps/roam/README.md:170] 三类 facet（`server.ts` / `worker.ts` / `web.tsx`）与各自的 host packages 由 `src/app.ts` 的 `KINDS` 锁定；Web facet 共享宿主页面上的 `react`、`react-dom`、`@earendil-works/elanor-react`、`marked`、`@earendil-works/elanor-markdown` 与指定 `@base-ui/react/*` 组件，防止双份 React context。[E: apps/roam/src/app.ts:38]

本节点覆盖进程拓扑、Chord 插件宿主、`Applying` 热更新、链接撤销、策略/manifest 校验、44 个内置插件清单与核心包集成；CLI 命令与平台目录布局见 [surface.roam.overview](../../surface/roam/overview.md)。

## 进程模型：Supervisor → Server → Per-session Worker

```mermaid
flowchart LR
  CLI["pi-roam CLI / 桌面端"] -->|server.sock / named pipe| Sup["supervisor.ts"]
  Sup -->|spawn + IPC| Srv["server.ts (Chord Host + HTTP/WS + webSurface)"]
  Srv -->|LocalRunner fork + IPC| W1["worker.ts (Session 1 + Durable + store.sqlite)"]
  Srv -->|LocalRunner fork + IPC| W2["worker.ts (Session 2 + Durable + store.sqlite)"]
  W1 -->|worker thread| CM["codemode-worker.ts (QuickJS 64 MiB)"]
```

### Supervisor（`src/supervisor.ts`）

- 持有 `supervisor.sock`，以 detached 进程运行并监管 `server.ts` 子进程，把输出写入 state 目录的 `logs/server.log`。[E: apps/roam/src/supervisor.ts:51]
- 只有收到 `{ kind: "listening", port }` 才视本次启动为 served；exit `0` 表示正常停止，`RESTART_EXIT` 且已 served 立即重启。[E: apps/roam/README.md:143] [E: apps/roam/src/supervisor.ts:51]
- served 后崩溃按 `FIRST_DELAY_MS`（1s）起翻倍退避，上限 `LONGEST_DELAY_MS = 30_000`；运行超过 `SETTLED_MS = 60_000` 则重置计数。[E: apps/roam/src/supervisor.ts:36] [E: apps/roam/src/supervisor.ts:39]
- 若曾有一次 served 但后续启动在 listen 前退出，最多重试 `TRIES = 5` 次（1/2/4/8/16s）后放弃；若从未 served 就失败则直接退出以免死循环。[E: apps/roam/src/supervisor.ts:45]

### 主 Server（`src/server.ts`）

- `startServer()` 先抢占 `server.sock` 作为排他锁，准备插件源（`SourcesBase`）与设备策略，再打开私有 `server/store.sqlite`。[E: apps/roam/src/server.ts:327] [E: apps/roam/src/server.ts:464]
- 创建 `createHost<PiRoamPrincipal>()`（`principalKey: callerKey` 保证同一 `person:<id>` 跨设备聚合），挂载 HTTP/WebSocket（`/chord`），并通过 `ObservedPlugins(createPlugins(...))` 管理插件生命周期。[E: apps/roam/src/app.ts:80] [E: apps/roam/src/server.ts:477] [E: apps/roam/src/server.ts:572] [E: apps/roam/src/server.ts:573]
- `webSurface()` 在 `/*` 提供公开页面入口（页面资源本身无秘密，数据只走认证后的 `/chord` 链接）；`host.route(Session, ...)` 经 `admitRoute` 与 `RouteRecovery` 懒启动并追踪会话 worker。[E: apps/roam/src/server.ts:603] [E: apps/roam/src/server.ts:642] [E: apps/roam/src/server.ts:1276]

### 每会话 Worker（`src/worker.ts` + `plugins/runner`）

- `pi.runner` 的 server facet 在 `WorkerRunners` 注册 `LocalRunner`（每个会话单队列串行操作）：启动超时 `START_MS = 60_000`，断链恢复窗口 `RECOVERY_MS = 60_000`，失败自动重试从 `RETRY_MS = 1_000` 指数退避至 `RETRY_MAX_MS = 10 * 60_000`（`FAILURES_MS = 60 * 60_000` 后重置）。[E: apps/roam/plugins/runner/server.ts:15] [E: apps/roam/plugins/runner/local-runner.ts:67] [E: apps/roam/plugins/runner/local-runner.ts:70] [E: apps/roam/plugins/runner/local-runner.ts:73] [E: apps/roam/plugins/runner/local-runner.ts:76] [E: apps/roam/plugins/runner/local-runner.ts:79] [E: apps/roam/plugins/runner/local-runner.ts:85]
- `runWorker()` 启动后先清除 `NODE_COMPILE_CACHE`（防止子命令污染缓存），再对比 `workerContracts()`（检查核心契约 `Workspace` 与 `ThingKindsView` 版本与指纹），不一致则回传 `outdated` 并退出，提醒重启 Pi。[E: apps/roam/src/worker.ts:57] [E: apps/roam/src/worker-contracts.ts:13] [E: apps/roam/src/worker-contracts.ts:16]
- 获取 `processLock` 后打开该会话私有 `store.sqlite`，连接父进程 IPC（`SERVER_SILENCE_MS = 300_000`，避免主进程长 GC 误踢 worker），经 `createPluginRuntime` 加载 worker facets 并注入 `WORKER_MODULES` 与 `workerCoreFacet`（提供 `WorkerRuntime` 与 `WorkerBusy`）。[E: apps/roam/src/worker.ts:48] [E: apps/roam/src/worker.ts:308] [E: apps/roam/src/worker.ts:311]
- 停机有 `FORCED_EXIT_MS = 3000` 硬上限；正在 `ending` 的 worker 拒绝热更新，直接回传 `ending`。[E: apps/roam/src/worker.ts:39] [E: apps/roam/src/worker.ts:57]
- worker 之间严禁互访；`admitRoute` 仅允许服务器自身或通过 `SessionAccess` 校验的调用方进入。[E: apps/roam/README.md:152] [E: apps/roam/src/server.ts:1276]

## Chord 宿主、热更新（`Applying`）与链接/策略控制

- **热更新管线 `Applying`**：`pi-roam apply`、`ControlPlugins.apply()` 与 agent shell 共用 `src/applying.ts` 的唯一路径。[E: apps/roam/src/applying.ts:127] 每次 rollout 严格按 **server → workers → web** 三步执行，并把结果按 rollout 顺序记入 `ApplyRecords`。[E: apps/roam/src/applying.ts:127] [E: apps/roam/src/server.ts:679]
- **base 变动守卫**：若页面所依赖的 base 文件在磁盘上已有需要重启才能生效的修改，web 步骤拒绝发布新插件脚本并返回 `PAGE_BASE_CHANGED = "base code changed: restart first"`，避免新插件调用旧页面 base 缺失的符号。[E: apps/roam/src/applying.ts:121]
- **认证与链接撤销**：WebSocket 子协议首项为 `LINK_PROTOCOL = "pi-roam"`，凭据走 `TOKEN_PROTOCOL = "pi.token."`（不回显、不存 Cookie）。[E: apps/roam/src/app.ts:124] [E: apps/roam/src/app.ts:127] `SignInLinks` 在 `linkOpened` hook 之前同步登记每个 `SignInId` 对应的 `close` 回调；撤销登录时 `close(signIn)` 可无竞态关闭该登录态下的全部活跃连接。[E: apps/roam/src/links.ts:9] [E: apps/roam/src/links.ts:13] [E: apps/roam/src/links.ts:23] [E: apps/roam/src/links.ts:24]
- **Manifest 校验**：`readManifest()` 校验 `plugin.json`（`name` / `version` / `title` / `description` / `icon` / `requires` / `default`，缺省 `default` 由 `defaultOf()` 补为 `"on"`；官方 `"earendil"` 插件沿用 Pi Roam 版本），`pluginTsName()` 解析 `plugin.ts` 中唯一的 `export const … = plugin("…")`，`reservedName()` 保留裸 `"earendil"` 以及 `pi.*` / `earendil.*`（实现以 `name.split(".")[0]` 判定是否等于 `"pi"` 或 `"earendil"`，故裸 `"pi"` 亦会匹配）。[E: apps/roam/src/plugin-manifest.ts:25] [E: apps/roam/src/plugin-manifest.ts:170] [E: apps/roam/src/plugin-manifest.ts:171] [E: apps/roam/src/plugin-manifest.ts:186] [E: apps/roam/src/plugin-manifest.ts:295] [E: apps/roam/src/plugin-manifest.ts:296] [E: apps/roam/src/plugin-manifest.ts:297]
- **Device Policy**：`pluginPolicyOf()` 在启动时把管理员 `pi.json` 的 `plugins` 段编译为不可变 `PluginPolicy`（含 `ownFolder` / `sources` / `allowSources` / `required` / `deny`）；`admitsSource()` 决定 owner 自装插件源是否准入（有 `allowSources` 时只看白名单，否则在 `ownFolder: false` 时拒绝本地 `dir:` 源）。[E: apps/roam/src/plugin-policy.ts:62] [E: apps/roam/src/plugin-policy.ts:112] [E: apps/roam/src/plugin-policy.ts:128]

## 底座依赖包集成方式

插件不直接各自打包底层 SDK，而是从 `@earendil-works/pi-roam/v1`、`/v1/server`、`/v1/worker` 导入由底座统一固定版本的单实例导出：

- **Chord & `pi-schema`**：`/v1` 重导出 `@earendil-works/pi-schema`（无 eval schema builders/validators）与 Chord 类型/工具；server/worker 各自持有 Chord host 与 store。[E: apps/roam/src/api/v1/index.ts:519] [E: apps/roam/src/server.ts:477]
- **Durable (`@earendil-works/pi-durable`)**：`/v1/server` 与 `/v1/worker` 完整重导出根 barrel；`/v1/worker` 额外导出 `StoreStorage`（将 Durable 表与文档直接落在会话的 Chord `store.sqlite` 中，owner 前缀为 `pi.harness:durable`）、`createCodemodeExtension`、`createFitImagesExtension` 与 `createCodingTools`。[E: apps/roam/src/api/v1/server.ts:100] [E: apps/roam/src/api/v1/worker.ts:39] [E: apps/roam/src/api/v1/worker.ts:42] [E: apps/roam/src/api/v1/worker.ts:46] [E: apps/roam/plugins/harness/worker.ts:16]
- **`pi-env` (`@earendil-works/pi-env`)**：`/v1/server` 与 `/v1/worker` 重导出 `Connection`、`RemoteExecutionEnv`、`LocalExecutionEnv`、`connectionFetch`、`sshConnection`、`envPathsOn` 等，供 `environments`、`ssh`、`terminals`、`files` 与 `radius` 复用本机/远端 daemon。[E: apps/roam/src/api/v1/server.ts:140] [E: apps/roam/src/api/v1/worker.ts:69]
- **`pi-codemode` (`@earendil-works/pi-codemode`)**：worker 经 `codemodeWorker()` 启动 `src/codemode-worker.ts` 独立脚本线程（内嵌 `@earendil-works/pi-codemode/worker`），由 `plugins/harness/codemode.ts` 的 `sessionCodemode()` 创建单脚本 heap 上限 `CODEMODE_HEAP_BYTES = 64 MiB` 的 QuickJS 沙箱（禁用 `models.*`，模型统一走会话登录态）。[E: apps/roam/src/codemode-worker.ts:4] [E: apps/roam/src/worker.ts:193] [E: apps/roam/src/api/v1/worker.ts:38] [E: apps/roam/plugins/harness/codemode.ts:20] [E: apps/roam/plugins/harness/codemode.ts:26] [E: apps/roam/plugins/harness/codemode.ts:38]
- **`pi-mcp` (`@earendil-works/pi-mcp`)**：`/v1/server` 重导出 `StdioTransport`（不含 `PipeTransport`），`/v1/worker` 重导出 `PipeTransport`（不含 `StdioTransport`）；两者均重导出 `McpClient`、`StreamableHttpTransport`、`STATELESS_PROTOCOL_VERSION` 与 OAuth 错误类型，支持 Settings 添加的 MCP 服务器和工作区/用户级 `mcp.json`。[E: apps/roam/src/api/v1/server.ts:157] [E: apps/roam/src/api/v1/server.ts:160] [E: apps/roam/src/api/v1/worker.ts:94] [E: apps/roam/src/api/v1/worker.ts:99] [E: apps/roam/src/api/v1/worker.ts:100]
- **`pi-ai` (`@earendil-works/pi-ai`)**：`/v1/server` 与 `/v1/worker` 完整重导出根 barrel，并通过 `src/api/v1/shared/providers.ts` 懒加载内置 providers、OAuth 与 Bedrock；`model-tools` 通过该层暴露 `classify` 与 `generate_images`。[E: apps/roam/src/api/v1/server.ts:90] [E: apps/roam/src/api/v1/worker.ts:30]

## 内置插件全量清单（共 44 个）

`apps/roam/plugins/` 目录下共有 **44** 个含 `plugin.json` 的内置插件（另有一个工作区级 `package.json` 不计入插件）；全部 44 个 `plugin.json` 均省略了 `default` 字段，由 `plugin-manifest.ts` 的 `defaultOf()` 隐式设为 `"on"`。[E: apps/roam/src/plugin-manifest.ts:170] [E: apps/roam/src/plugin-manifest.ts:171] [E: apps/roam/src/plugin-manifest.ts:173] 注意 `apps/roam/README.md` 正文未逐一列出 `agent-to-agent`、`commands`、`onboarding`、`subagents` 这 4 个插件，以下以各目录 `plugin.json` 与 facet 文件为准：

| 目录 | 插件名 | Facets | 依赖 (`requires`) | 职责 |
| --- | --- | --- | --- | --- |
| `agent-to-agent` | `pi.agent-to-agent` | server, worker, web | `pi.harness`, `pi.sessions` | 会话主 agent 与网络内其他会话 agent 互发消息、询问、停止与回复 |
| `auth` | `pi.auth` | server, web | `pi.secrets` | 外部服务登录流、表单与 OAuth 回调页 |
| `backup` | `pi.backup` | server, worker, web | `pi.secrets`, `pi.sessions`, `pi.environments` | 备份目标、上传、恢复及恢复后的 carry-over |
| `canvas` | `pi.canvas` | server, worker, web | `pi.harness` | 多人与 agent 实时协同白板与光标 |
| `chrome` | `pi.chrome` | server, web | `pi.sign-in`, `pi.control`, `pi.things` | 页面框架、应用切换、Plugins 页、个人设置与主题语言 |
| `coding` | `pi.coding` | server, worker, web | `pi.layout`, `pi.sessions`, `pi.transcript` | Coding 应用及项目/会话工作区 kind |
| `commands` | `pi.commands` | server, web | `pi.preferences` | 命令注册、命令面板与快捷键编辑器 |
| `context` | `pi.context` | server, worker, web | `pi.search` | agent 检索/读取历史消息与 handoff 工具 |
| `control` | `pi.control` | server, worker, web | — | owner 查看插件状态、触发 Apply 与重启 |
| `debug` | `pi.debug` | worker, web | — | Session Info 调试面板（trace、prompt、Durable task/doc、存储信息） |
| `docs` | `pi.docs` | server, worker, web | `pi.harness` | 注入 `identity` 段落并提供 Pi Roam 与插件文档读取工具 |
| `environments` | `pi.environments` | server, worker, web | — | 机器抽象、This device、连接管理与从机器发起 HTTP 请求 |
| `files` | `pi.files` | server, worker, web | `pi.sign-in` | 文件浏览/预览/上传下载、附件与 `FileViewers` 注册点 |
| `git` | `pi.git` | server | — | 为 `pi.vcs` 提供 hardening 后的 git 后端 |
| `harness` | `pi.harness` | server, worker, web | — | 会话 worker 上的 Durable Harness、things 工具与 QuickJS code mode |
| `home` | `pi.home` | server, web | `pi.providers` | Home 应用、首次引导与返回首页视图 |
| `host-bridge` | `pi.host-bridge` | server, web | `pi.chrome` | 页面与桌面端 / Radius shell 之间的桥接协议与 stand-in fixture |
| `html-widgets` | `pi.html-widgets` | server, worker, web | `pi.harness`, `pi.sign-in` | agent 编写的多版本 HTML widget、独立 origin 沙箱与 `pi.send` |
| `layout` | `pi.layout` | web | — | 页面分屏窗格网格、chip 与窗格移动 |
| `markdown-documents` | `pi.markdown-documents` | server, worker, web | `pi.harness`, `pi.sign-in` | 多版本实时协同 Markdown 文档与评论回传 |
| `mcp` | `pi.mcp` | server, worker, web | `pi.secrets`, `pi.auth` | MCP 服务器 kind 与 `mcp.json` 文件发现（stdio / HTTP / OAuth） |
| `mentions` | `pi.mentions` | worker, web | `pi.environments` | composer `@` mention 类型并在发送时展开给 agent |
| `model-tools` | `pi.model-tools` | server, worker, web | — | 暴露 `classify` 与 `generate_images` 工具 |
| `onboarding` | `pi.onboarding` | server, web | `pi.home`, `pi.transcript`, `pi.sessions`, `pi.coding` | 面向 owner 的产品引导流程（Build your Pi） |
| `ports` | `pi.ports` | server, worker, web | — | 端口转发与按机器 kind 注册的 carrier 抽象 |
| `preferences` | `pi.preferences` | server, web | — | 带版本的个人偏好值、控件与设置分区扩展点 |
| `prompt` | `pi.prompt` | server, worker, web | — | instructions、`AGENTS.md`、skills 与 prompt templates 装配 |
| `providers` | `pi.providers` | server, worker, web | `pi.secrets`, `pi.auth` | 模型 provider 接口、各 kind 实现与登录来源 |
| `public-address` | `pi.public-address` | server, worker, web | — | 允许访问 Pi 的非 localhost 主机名列表（驱动 HTTP 准入） |
| `radius` | `pi.radius` | server, worker, web | `pi.auth`, `pi.secrets`, `pi.sign-in` | Radius 统一登录、网关模型、MCP、远端机器与反向访问/转发 |
| `runner` | `pi.runner` | server, worker | — | 将每个会话 worker 作为独立进程运行（`LocalRunner`） |
| `search` | `pi.search` | server, worker, web | — | 维护 `server/search.sqlite` 派生转录索引并供人与 agent 检索 |
| `secrets` | `pi.secrets` | server, web | — | 加密值存储、恢复密钥与文件 vault / macOS Keychain / 插件 vault 迁移 |
| `sessions` | `pi.sessions` | server, worker, web | `pi.commands`, `pi.environments`, `pi.files`, `pi.harness`, `pi.mentions`, `pi.providers` | 会话工作区 kind 与 agent、`SessionAccess` 实现 |
| `shell-env` | `pi.shell-env` | server | — | 跟踪服务器登录 shell 环境变量（供 `$NAME` 密钥/header 引用） |
| `sign-in` | `pi.sign-in` | server, web | — | 基于 token 的登录、owner link 与邀请页 |
| `ssh` | `pi.ssh` | server, worker, web | `pi.secrets` | SSH 主机 kind、连接密钥与 ssh alias |
| `subagents` | `pi.subagents` | server, worker, web | `pi.sessions` | 会话 agent 派生的 subagent 及其转录卡片与切换 |
| `terminals` | `pi.terminals` | server, worker, web | `pi.environments`, `pi.files`, `pi.sign-in` | 由 `pi-env` daemon 托管的持久终端、attach socket 与 `terminal__*` 工具 |
| `things` | `pi.things` | web | `pi.sign-in`, `pi.chrome` | things 层 UI（Settings、Share、成员与群组、添加/邀请/移动弹窗） |
| `tools` | `pi.tools` | server, worker, web | — | coding 工具 `read`、`write`、`edit`、`bash` 及其转录卡片 |
| `transcript` | `pi.transcript` | server, web | `pi.sessions`, `pi.mentions` | 对话转录、composer、补全、拖拽附件与上传 |
| `translations` | `pi.translations` | web | — | 内置插件的多语言翻译 catalog |
| `vcs` | `pi.vcs` | server, worker, web | `pi.environments`, `pi.harness`, `pi.sign-in` | 分支栈 diff、行内评论与 `review__*` 工具（后端由 `pi.git` 提供） |

## 设计动机与权衡

- **一会话一进程**：崩溃、OOM 或阻塞事件循环被隔离在单个会话 worker 内；`LocalRunner` 与 `processLock` 避免新旧 worker 同时写同一 `store.sqlite`。
- **Base 与 Plugin 清晰分层**：业务能力几乎全部位于 44 个插件中，支持 `pi-roam apply` 热滚动而不中断服务器；涉及 `/v1` API、进程引导、things 核和 `host-bridge` 基座的修改则通过 `PAGE_BASE_CHANGED` 与 `workerContracts()` 显式要求重启。
- **单实例依赖重导出**：通过 `src/api/v1/*` 集中导出 Chord / Durable / `pi-ai` / `pi-env` / `pi-codemode` / `pi-mcp` / `pi-schema`，避免插件各自捆绑出多份运行时状态或 React context。

## gotcha

- `apps/roam/plugins/package.json` 只是目录级清单文件，不是插件；真正插件数量是含 `plugin.json` 的 **44** 个。
- 不要把 `apps/roam/src/api/v1/server.ts` 暴露给 worker；`WORKER_MODULES` 刻意只提供 `/v1` 与 `/v1/worker`，防止 worker 拉入 HTTP 栈。[E: apps/roam/src/worker.ts:308]
- `CODEMODE_HEAP_BYTES`（64 MiB）被编入 VM 指纹，变动会导致重启前中断的脚本报 sandbox changed 而无法续跑。[E: apps/roam/plugins/harness/codemode.ts:20]
- worker 侧 `SERVER_SILENCE_MS` 为 5 分钟，而 server 侧对 worker 的心跳超时仍为 30 秒，这是为避免服务器 GC 停顿误杀健康 worker。[E: apps/roam/src/worker.ts:48]

## 跨包边界

- **依赖** [subsys.chord.plugins-surfaces](../../subsystems/chord/plugins-surfaces.md) 与 [subsys.chord.runtime](../../subsystems/chord/runtime.md)：宿主、发现、构建、滚动、Web surface 与 `ChordStore`。
- **依赖** [subsys.durable.runtime](../../subsystems/durable/runtime.md)、[subsys.durable.storage](../../subsystems/durable/storage.md)、[subsys.durable.harness](../../subsystems/durable/harness.md)：`StoreStorage` 与 `Harness`。
- **依赖** [subsys.env.remote-execution](../../subsystems/env/remote-execution.md)、[subsys.codemode.runtime](../../subsystems/codemode/runtime.md)、[subsys.mcp.client](../../subsystems/mcp/client.md)、[subsys.schema.validator](../../subsystems/schema/validator.md) 及 `pi-ai` / `pi-images`。
- **不依赖** `pi-coding-agent` 与 `pi-agent-core`；入口定位见 [surface.roam.overview](../../surface/roam/overview.md)。

## Sources

- apps/roam/README.md
- apps/roam/src/app.ts
- apps/roam/src/server.ts
- apps/roam/src/supervisor.ts
- apps/roam/src/worker.ts
- apps/roam/src/worker-contracts.ts
- apps/roam/src/codemode-worker.ts
- apps/roam/src/applying.ts
- apps/roam/src/links.ts
- apps/roam/src/plugin-manifest.ts
- apps/roam/src/plugin-policy.ts
- apps/roam/src/api/v1/index.ts
- apps/roam/src/api/v1/server.ts
- apps/roam/src/api/v1/worker.ts
- apps/roam/plugins/runner/server.ts
- apps/roam/plugins/runner/local-runner.ts
- apps/roam/plugins/harness/plugin.json
- apps/roam/plugins/harness/worker.ts
- apps/roam/plugins/harness/codemode.ts
- apps/roam/plugins/harness/runtime.ts

## 相关

- [surface.roam.overview](../../surface/roam/overview.md) - `pi-roam` CLI、目录布局与原生伴生应用。
- [subsys.chord.plugins-surfaces](../../subsystems/chord/plugins-surfaces.md) - Chord 插件发现与 Web surface。
- [subsys.chord.runtime](../../subsystems/chord/runtime.md) - Chord Host / `Context` / `ChordStore`。
- [subsys.durable.runtime](../../subsystems/durable/runtime.md) - Durable Session 内核。
- [subsys.durable.storage](../../subsystems/durable/storage.md) - `StoreStorage` 等存储适配器。
- [subsys.durable.harness](../../subsystems/durable/harness.md) - Durable `Harness` 与内置任务。
- [subsys.env.remote-execution](../../subsystems/env/remote-execution.md) - 本机/远端 `ExecutionEnv` daemon。
- [subsys.codemode.runtime](../../subsystems/codemode/runtime.md) - QuickJS worker 沙箱。
- [subsys.mcp.client](../../subsystems/mcp/client.md) - MCP client 与 OAuth。
- [subsys.schema.validator](../../subsystems/schema/validator.md) - 无 eval schema 校验器。
- [spine.layered-architecture](../../spine/layered-architecture.md) - 仓库整体分层。
