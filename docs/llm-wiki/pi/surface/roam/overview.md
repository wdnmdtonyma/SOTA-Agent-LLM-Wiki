---
id: surface.roam.overview
title: Pi Roam CLI 与多端入口
kind: surface
tier: T1
pkg: roam
source:
  - apps/roam/README.md
  - apps/roam/package.json
  - apps/roam/src/bin.ts
  - apps/roam/src/files.ts
  - apps/roam/src/minimum-node.ts
  - apps/roam/src/app.ts
  - apps/roam/src/login-command.ts
  - apps/roam-mac/README.md
  - apps/roam-windows/README.md
  - packages/env/docs/paths.md
  - packages/coding-agent/package.json
symbols:
  - MINIMUM_NODE
  - tooOld
  - DEFAULT_PI
  - DEFAULT_PORT
  - dirsOf
  - piDirsOn
  - inOneDirectory
  - PiRoamPrincipal
  - API
  - BASE_PREFIX
  - OLD_BASE_PREFIX
  - INVITE_PATH
  - SIGNED_IN_PATH
  - SIGN_OUT_PATH
  - loginCommand
  - logoutCommand
related:
  - subsys.roam.architecture
  - subsys.durable.runtime
  - subsys.env.remote-execution
  - subsys.chord.plugins-surfaces
  - spine.layered-architecture
  - ref.package-index
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-roam`（命令 `pi-roam`，版本 `1.11.0`）是面向个人的常驻 Pi 服务器与多设备客户端入口：本机单人一台服务器、每会话独立 worker 进程，建立在 Chord 与 Durable 之上，并配套原生 macOS（`roam-mac`）与 Windows（`roam-windows`）应用。它与产品 CLI `pi-coding-agent`（`pi`）是两条平行产品线。

## 能回答的问题

- `pi-roam` 要求什么 Node 与浏览器版本，入口和包名是什么？
- `pi-roam` 有哪些子命令与 `plugin` 子命令，各自解决什么问题？
- `--pi <name>` 与 `--dir <path>` 在 macOS、Linux/Android、Windows 上如何决定目录布局？
- `pi-roam` 怎样处理反向代理监听（`--host 0.0.0.0`、`--public-host`）与设备策略文件？
- 原生伴生应用 `roam-mac` 与 `roam-windows` 分别用什么技术栈，如何与本机 Pi 通信和登录？
- `pi-roam` 与 `pi`（`pi-coding-agent`）的依赖和职责边界是什么？

## 是什么与运行前提

npm 包名 `@earendil-works/pi-roam`，版本 `1.11.0`，可执行入口 `pi-roam` 指向 `dist/pi-roam.js`。[E: apps/roam/package.json:2] [E: apps/roam/package.json:3] [E: apps/roam/package.json:12] 包声明 `engines.node >=26.15.1`；启动最先执行的 `src/minimum-node.ts` 会校验 `MINIMUM_NODE = "26.15.1"`，旧版本直接打印错误并以退出码 `1` 结束。[E: apps/roam/package.json:130] [E: apps/roam/src/minimum-node.ts:6] [E: apps/roam/src/minimum-node.ts:9]

Web 页面要求浏览器支持 Navigation API（Chrome 102、Safari 26.2、Firefox 147 或更新版本），不支持时页面会给出提示。[E: apps/roam/README.md:5]

`src/app.ts` 定义了 API 标识 `API = { name: "@earendil-works/pi-roam", versions: ["v1"] }` 与三类 principal（`person` / `worker` / `server`），以及基础 HTTP 路由前缀 `BASE_PREFIX = "/_pi-roam/"`（同时兼容旧前缀 `OLD_BASE_PREFIX = "/_p4/"`），包含 `/_pi-roam/invite/`、`/_pi-roam/signed-in`、`/_pi-roam/sign-out`。[E: apps/roam/src/app.ts:13] [E: apps/roam/src/app.ts:23] [E: apps/roam/src/app.ts:133] [E: apps/roam/src/app.ts:141] [E: apps/roam/src/app.ts:147] [E: apps/roam/src/app.ts:150] [E: apps/roam/src/app.ts:156]

## CLI 子命令面

无参数执行 `pi-roam` 等同于 `start`：在后台启动服务器（若未运行），打印端口及 owner 一次性登录链接。[E: apps/roam/README.md:11] CLI 命令通过本地数据目录里的 socket（Windows 为命名管道并校验证书密钥）与服务器和 supervisor 通信，不经 HTTP、不传 token，以 OS 用户为信任边界。[E: apps/roam/README.md:130] [E: apps/roam/README.md:133]

| 命令 | 作用 | 分派位置 |
| --- | --- | --- |
| `start`（默认） | 后台启动服务器（经 supervisor）并打印端口与 owner link | [E: apps/roam/src/bin.ts:365] |
| `server` | 前台直接运行服务器进程 | [E: apps/roam/src/bin.ts:411] |
| `login [--radius \| --link]` | 进入 Pi（未运行则先启动）：登录 Radius 启用远程访问（含 QR code），或生成本机一次性 owner link | [E: apps/roam/src/bin.ts:413] [E: apps/roam/src/login-command.ts:51] |
| `logout` | 退出运行中 Pi 的 Radius 登录（停用 Radius 模型、工具、机器和远程访问；已登录浏览器保持） | [E: apps/roam/src/bin.ts:414] [E: apps/roam/src/login-command.ts:63] |
| `status` | 查看运行状态：端口、监听地址、pid、data dir、版本、构建、启动时间与 session workers | [E: apps/roam/src/bin.ts:420] |
| `stop [--wait <s>]` | 停止服务器；超过等待时间（默认 10s，最小 1s）则强杀服务器与状态列出的 workers | [E: apps/roam/src/bin.ts:419] |
| `restart [--replacing <pid>]` | 停止并以当前构建后台重启，沿用监听参数（除非显式重传 `--port` / `--host` / `--public-host`） | [E: apps/roam/src/bin.ts:415] |
| `apply` | 构建并热滚动更新自上次启动/apply 后变动的插件；若改了 base 文件则提示 `restart needed` | [E: apps/roam/src/bin.ts:421] |
| `list [--json]` | 列出本机所有 Pi 实例与状态 | [E: apps/roam/src/bin.ts:422] |
| `paths [--json]` | 打印当前 Pi 的 config / plugin roots / data / state / cache 目录 | [E: apps/roam/src/bin.ts:423] |
| `config [check] [--json]` | 展示各层配置文件（设备策略与 Pi 自有）来源、问题与 owner 处置；`check` 重读并等待回报（出错退 1） | [E: apps/roam/src/bin.ts:425] |
| `restore [--from <folder> \| --radius] [--device <id>]` | 从备份新建并启动一个 Pi（可来自本机目录、Radius 或远程机器） | [E: apps/roam/src/bin.ts:427] |
| `migrate [--dry-run]` | 转换已停止的早期数据目录（预检复制后原子替换，保留 `.pre-reset-*` 备份） | [E: apps/roam/src/bin.ts:426] |

### `plugin` 子命令族

`pi-roam plugin` 管理插件仓库、开关与外部来源（`npm:`、`git:`、git URL 或目录）：[E: apps/roam/src/bin.ts:424]

- `plugin new <folder> --name <name> --description <text> [--title <text>] [--release <folder>]`：在所有 plugin root 之外创建脚手架插件仓库，运行中则立即登记为源并滚动加载。[E: apps/roam/src/bin.ts:1245]
- `plugin check [<folder>] [--json]`：离线按加载规则检查插件仓库，有 error 返回 1。[E: apps/roam/src/bin.ts:1239]
- `plugin off|on <names…> [--only]`：在运行中 Pi 开关插件（依赖冲突时拒绝并说明原因；停止态走 `pi.json`）。[E: apps/roam/src/bin.ts:1262] [E: apps/roam/src/bin.ts:1263]
- `plugin list [--json]`：列出运行中 Pi 的全部插件来源、开关状态、锁定原因与运行状态。[E: apps/roam/src/bin.ts:1269]
- `plugin install <source> [--yes]`：安装并滚动上线外部插件源（非交互需 `--yes`）。[E: apps/roam/src/bin.ts:1271]
- `plugin remove <source>` / `plugin update [<source>]` / `plugin retry <source>`：移除、更新（省略则全部可更新源）或重试来源。[E: apps/roam/src/bin.ts:1277] [E: apps/roam/src/bin.ts:1278] [E: apps/roam/src/bin.ts:1284]
- `plugin check-updates [--json]` / `plugin sources [--json]`：查询或刷新全部插件来源的版本与状态。[E: apps/roam/src/bin.ts:1290] [E: apps/roam/src/bin.ts:1291]

## OS 目录布局与 `--pi` / `--dir`

默认 Pi 名为 `DEFAULT_PI = "default"`，默认端口 `DEFAULT_PORT = 8799`；其他命名 Pi 首次启动取空闲端口并记入 data 目录的 `port.json`。[E: apps/roam/src/files.ts:66] [E: apps/roam/src/files.ts:69] [E: apps/roam/src/files.ts:193] `dirsOf()` 在传入 `--dir <path>` 时走 `inOneDirectory()`（config、data、state 全部收拢到该目录，log 在 `logs/`、cache 在 `cache/`，仅加载该目录下的 `plugins/`）；否则调用 `piDirsOn()` 依据 `@earendil-works/pi-env` 的 `piFoldersOn()` 解析各平台标准目录。[E: apps/roam/src/files.ts:79] [E: apps/roam/src/files.ts:99] [E: apps/roam/src/files.ts:107]

| 类别 | macOS（不读 `XDG_*`） | Linux / Android（绝对路径 `XDG_*` 可覆盖） | Windows |
| --- | --- | --- | --- |
| Config（`pi.json`、`plugins/`） | `~/.config/pi/server/<name>` | `$XDG_CONFIG_HOME/pi/server/<name>` | `%USERPROFILE%\.config\pi\server\<name>` |
| 共享插件目录（所有 Pi 加载） | `~/.config/pi/plugins` | `$XDG_CONFIG_HOME/pi/plugins` | `%USERPROFILE%\.config\pi\plugins` |
| Agent 文件（`AGENTS.md`、`mcp.json`、`skills/`、`prompts/`） | `~/.config/pi` | `~/.config/pi` | `%USERPROFILE%\.config\pi` |
| Data（store、sign-ins、sockets、`plugin-sources/`、`plugin-copies/`） | `~/Library/Application Support/Pi/pis/<name>` | `$XDG_DATA_HOME/pi/pis/<name>` | `%LOCALAPPDATA%\Pi\pis\<name>` |
| State（`logs/server.log`） | `~/Library/Logs/Pi/pis/<name>` | `$XDG_STATE_HOME/pi/pis/<name>` | `%LOCALAPPDATA%\Pi\logs\pis\<name>` |
| Cache（Node compile cache） | `~/Library/Caches/Pi/pis/<name>` | `$XDG_CACHE_HOME/pi/pis/<name>` | `%LOCALAPPDATA%\Pi\cache\pis\<name>` |
| Device policy（管理员只读） | `/Library/Application Support/Pi/<file>` 与托管偏好 `com.earendil.pi`（`Policy`） | `/etc/pi/<file>` 及 `<stem>.d/*.json` | 注册表 `HKLM\SOFTWARE\Policies\Pi\Policy`（仅 `pi.json`） |

[E: packages/env/docs/paths.md:27] [E: packages/env/docs/paths.md:28] [E: packages/env/docs/paths.md:29] [E: packages/env/docs/paths.md:30] [E: packages/env/docs/paths.md:31] [E: packages/env/docs/paths.md:32] [E: packages/env/docs/paths.md:33]

细节约束：
- macOS 刻意不读 `XDG_*`，确保 Finder 启动的桌面 App 与终端 CLI 找到同一套 Pi 目录。[E: apps/roam/README.md:60]
- 同名插件在 Pi 自身 `plugins/` 与共享 `~/.config/pi/plugins` 同时存在时，优先加载 Pi 自身那份，另一份被标为 shadow / problem。[E: apps/roam/README.md:62]
- socket 路径长度上限为 macOS 103 字节、Linux/Android 108 字节；超长时在临时目录（macOS）或 `$XDG_RUNTIME_DIR`（其他平台）创建短链接中转。[E: apps/roam/README.md:77]
- 默认只监听 `127.0.0.1`。传 `--host 0.0.0.0`（或 `pi.json` 中 `"host": "0.0.0.0"`）监听全部 IPv4 接口供反向代理接入；此时必须配合 Public address 或 `--public-host <name>`，未列出的 Host（含 `localhost` 与裸 IP）均被拒绝。[E: apps/roam/README.md:84] [E: apps/roam/README.md:86]
- Windows 支持标注为进行中（`ERNDL-1059`）：强杀直接终止进程（无进程组），SSH host 暂不可用，内置文件 vault 的密钥未加密、依赖目录 ACL 保护。[E: apps/roam/README.md:135] [U]

## 原生伴生应用

- **macOS (`apps/roam-mac`)**：SwiftUI + SwiftUI `WebView`，包名 `Pi Roam.app`（开发变体 `Pi Roam Dev.app`），要求 macOS 26.2+（WebKit 26.2 提供 Navigation API），仅支持 Apple Silicon；共享核心库为 `PiKit`。[E: apps/roam-mac/README.md:3] [E: apps/roam-mac/README.md:7] [E: apps/roam-mac/README.md:8] 打包版在 `Contents/Resources/runtime/` 内嵌独立 Node v26.15.1 与 Pi Roam 构建产物，可自启默认或指定命名 Pi；Window switcher 支持在本地多个 Pi 与 Radius 账号远端 Pi 间切换。[E: apps/roam-mac/README.md:22] [E: apps/roam-mac/README.md:199]
- **Windows (`apps/roam-windows`)**：C# / .NET 10 + WinUI 3（Windows App SDK 2.7）+ WebView2，发布构建使用 Native AOT（MSIX 打包），覆盖 Windows 11 x64 与 ARM64。[E: apps/roam-windows/README.md:3] [E: apps/roam-windows/README.md:7] [E: apps/roam-windows/README.md:8] 它通过命名管道（校验 data dir 密钥）连接本机默认 Pi 或 `--pi` / `--dir` 指定的 Pi，本身不启停 Pi；未安装默认 Pi 时回退到 `host-bridge` 共享 stand-in 页面。[E: apps/roam-windows/README.md:12] [E: apps/roam-windows/README.md:14] [E: apps/roam-windows/README.md:22] 两端共用 `host-bridge` 协议（`/_pi-roam/signed-in` 探活、owner link 兑换、`ready`/`signedOut` 消息与单次崩溃恢复表）。[E: apps/roam-windows/README.md:30] [E: apps/roam-windows/README.md:31]

## 与 `pi-coding-agent`（`pi` CLI）的边界

| 维度 | `pi-coding-agent`（`pi`） | `pi-roam`（`pi-roam`） |
| --- | --- | --- |
| 产品定位 | 单机交互式/RPC/SDK 编码 CLI | 常驻个人多设备服务器 + 插件平台 + 桌面伴生应用 |
| Node 要求 | `>=22.19.0` | `>=26.15.1` [E: apps/roam/package.json:130] |
| 会话运行时与存储 | `pi-agent-core` `Agent` + JSONL `SessionManager` v3 [E: packages/coding-agent/src/core/session-manager.ts:41] | `@earendil-works/chord` + `@earendil-works/pi-durable` `Harness` / `StoreStorage` [E: apps/roam/src/api/v1/worker.ts:46] |
| 包依赖关系 | 依赖 `pi-agent-core` / `pi-ai` / `pi-codemode`，**不**依赖 `pi-roam`、`pi-durable` 或 `chord` [E: packages/coding-agent/package.json:44] [E: packages/coding-agent/package.json:45] [E: packages/coding-agent/package.json:46] | 通过 `src/api/v1/*` 统一重导出 `chord`、`pi-schema`、`pi-ai`、`pi-durable`、`pi-env`、`pi-codemode`、`pi-mcp` |

## 跨包关系

- 内部架构（supervisor、per-session worker、Chord 插件与热更新、44 个内置插件清单）见 [subsys.roam.architecture](../../subsystems/roam/architecture.md)。
- 目录规范复用 `@earendil-works/pi-env` 的 `piFoldersOn()` 与 `packages/env/docs/paths.md`（见 [subsys.env.remote-execution](../../subsystems/env/remote-execution.md)）。
- 底座持久化与 Agent 运行时复用 [subsys.durable.runtime](../../subsystems/durable/runtime.md) 与 [subsys.chord.plugins-surfaces](../../subsystems/chord/plugins-surfaces.md)。

## Sources

- apps/roam/README.md
- apps/roam/package.json
- apps/roam/src/bin.ts
- apps/roam/src/files.ts
- apps/roam/src/minimum-node.ts
- apps/roam/src/app.ts
- apps/roam/src/login-command.ts
- apps/roam-mac/README.md
- apps/roam-windows/README.md
- packages/env/docs/paths.md
- packages/coding-agent/package.json
- packages/coding-agent/src/core/session-manager.ts

## 相关

- [subsys.roam.architecture](../../subsystems/roam/architecture.md) - supervisor / worker 进程模型、Chord 插件宿主与 44 个内置插件。
- [subsys.durable.runtime](../../subsystems/durable/runtime.md) - `pi-roam` worker 所承载的 Durable Session 内核。
- [subsys.env.remote-execution](../../subsystems/env/remote-execution.md) - 平台目录规范与远端执行环境。
- [subsys.chord.plugins-surfaces](../../subsystems/chord/plugins-surfaces.md) - Chord 插件发现、构建、滚动与 Web surface。
- [spine.layered-architecture](../../spine/layered-architecture.md) - monorepo 分层位置。
- [ref.package-index](../../reference/package-index.md) - 包与 app 清单。
