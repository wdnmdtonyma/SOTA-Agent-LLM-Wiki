---
id: subsys.env.remote-execution
title: pi-env 远程与 daemon 支撑的 ExecutionEnv
kind: subsystem
tier: T2
pkg: env
source:
  - packages/env/package.json
  - packages/env/README.md
  - packages/env/docs/protocol.md
  - packages/env/docs/semantics.md
  - packages/env/docs/paths.md
  - packages/env/docs/http.md
  - packages/env/docs/agent.md
  - packages/env/src/index.ts
  - packages/env/src/connection.ts
  - packages/env/src/errors.ts
  - packages/env/src/ssh.ts
  - packages/env/src/paths.ts
  - packages/env/src/remote-env.ts
  - packages/env/src/list-files.ts
  - packages/env/src/file-search.ts
  - packages/env/src/daemon-commands.ts
  - packages/env/src/process.ts
  - packages/env/src/terminal.ts
  - packages/env/src/http.ts
  - packages/env/src/watch.ts
  - packages/env/daemon/Cargo.toml
  - packages/env/daemon/src/main.rs
  - packages/env/daemon/src/frame.rs
  - packages/env/daemon/src/paths.rs
  - packages/env/daemon/src/kept/holder.rs
symbols:
  - Connection
  - ConnectionOptions
  - Transport
  - TransportEvents
  - RemoteError
  - RemoteInfo
  - isConnectionLost
  - nodePlatform
  - RemoteExecutionEnv
  - RemoteExecutionEnvOptions
  - LocalExecutionEnv
  - LocalExecutionEnvOptions
  - DaemonCommandsExecutionEnv
  - RemoteWatcher
  - RemoteWatchOptions
  - scanHostKey
  - acceptHostKey
  - forgetHostKey
  - HostKeyUnknownError
  - HostKeyChangedError
  - SshError
  - sshArguments
  - detectPlatform
  - deployDaemon
  - runDaemon
  - connectSsh
  - sshConnection
  - packagedDaemon
  - localDaemon
  - openProcess
  - RemoteProcess
  - openTerminal
  - attachTerminal
  - listTerminals
  - closeTerminal
  - RemoteTerminal
  - KeptTerminal
  - TerminalForeground
  - openHttp
  - connectionFetch
  - MachineHttp
  - ConnectionFetch
  - envPathsOn
  - piFoldersOn
  - remoteToolsDir
  - remoteUploadsDir
related:
  - spine.layered-architecture
  - subsys.durable.runtime
  - subsys.chord.runtime
  - ref.package-index
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-env` 为 `@earendil-works/pi-durable` 提供跨机器（及本机 daemon 支撑）的 `ExecutionEnv` 实现：在远端运行一个轻量 Rust daemon（`pi-env`），通过带同步行和二进制帧的协议完成文件操作、进程组/Job Object 命令执行、文件监听与搜索、纯管道子进程、伪终端与保活终端，以及出站 HTTP 代理。[E: packages/env/package.json:2][E: packages/env/src/remote-env.ts:352][E: packages/env/daemon/src/main.rs:44][E: packages/env/daemon/src/frame.rs:14]

## 能回答的问题

- `RemoteExecutionEnv`、`LocalExecutionEnv`、`DaemonCommandsExecutionEnv` 三者各把哪些操作交给 Node、哪些交给 `pi-env` daemon？
- `scanHostKey` / `acceptHostKey` / `connectSsh` / `sshConnection` 如何锁死 SSH 主机密钥、探测远端平台并按 SHA-256 原子部署 daemon？
- `pi-env` 帧协议如何解决 login shell 噪声、请求取消、背压优先级、心跳失联与分块写入原子性？
- `openProcess`、`openTerminal`、`attachTerminal`（kept terminals）与 `openHttp` / `connectionFetch` 各自的边界和失败语义是什么？
- Rust daemon 有哪些运行模式（`serve` / `http` / `hold` / `agent` 等）和跨平台目录约定（为什么 Linux/Android 忽略 `XDG_*`）？

## 职责边界

`@earendil-works/pi-env`（`1.11.0`）依赖 `@earendil-works/chord`（仅取 `Context` 等子路径）和 `@earendil-works/pi-durable`（实现 `ExecutionEnv`、`FileWatcher`、`FileSearch` 与错误类型），零其它 workspace 依赖。[E: packages/env/package.json:2][E: packages/env/package.json:49][E: packages/env/package.json:50][E: packages/env/src/remote-env.ts:30]

分工边界明确：路径解析（`~`、`file://`、相对 `cwd`、Windows 盘符相对路径）、abort 检查点、Node 错误码到 `FileError` 映射、`readFile` / `writeFile` 分块与流式解码、超时校验和结果优先级在 TypeScript 客户端完成；系统调用、进程组/Windows Job Object、spill 文件、`listFiles`、`searchOpen`、`NodeFileWatcher` 的 Rust 移植及命令输出 WHATWG UTF-8 解码在 `daemon/` 完成。[E: packages/env/docs/semantics.md:6][E: packages/env/src/errors.ts:9]

支持的目标平台为 Linux、macOS、Android（Termux）与 Windows，架构为 `x64`（`x86_64`）与 `arm64`（`aarch64`）。[E: packages/env/src/ssh.ts:12][E: packages/env/README.md:139] 注意在源码检出中 `packages/env/bin/` 不存在（CI 打包时才放入预编译二进制），本地开发依赖 `npm run build:daemon` 构建 `daemon/target/{release,debug}/pi-env`。[E: packages/env/src/ssh.ts:487][E: packages/env/README.md:144]

## 关键文件

- `packages/env/src/index.ts`：包根导出全部连接、SSH、环境、进程、终端、HTTP、路径与 watcher API。[E: packages/env/src/index.ts:1]
- `packages/env/src/connection.ts`：`Connection`、`Transport`、`RemoteError`、`RemoteInfo`、`nodePlatform()`、`isConnectionLost()`、帧编解码与心跳失联检测。[E: packages/env/src/connection.ts:40][E: packages/env/src/connection.ts:55][E: packages/env/src/connection.ts:85][E: packages/env/src/connection.ts:193][E: packages/env/src/connection.ts:282]
- `packages/env/src/ssh.ts`：`sshArguments()`、`scanHostKey()`、`acceptHostKey()`、`forgetHostKey()`、`detectPlatform()`、`deployDaemon()`、`runDaemon()`、`connectSsh()`、`sshConnection()`、`packagedDaemon()`、`localDaemon()`。[E: packages/env/src/ssh.ts:100][E: packages/env/src/ssh.ts:252][E: packages/env/src/ssh.ts:331][E: packages/env/src/ssh.ts:355][E: packages/env/src/ssh.ts:444][E: packages/env/src/ssh.ts:487][E: packages/env/src/ssh.ts:546][E: packages/env/src/ssh.ts:653][E: packages/env/src/ssh.ts:709][E: packages/env/src/ssh.ts:722]
- `packages/env/src/remote-env.ts`：`RemoteExecutionEnv`（含 `RemoteBinaryReader`、`RemoteDirReader`、`RemoteTextLineReader`、`stagedWrite` 分块写入、`listFiles`、`openFileSearch`、`watch`、`exec`）。[E: packages/env/src/remote-env.ts:51][E: packages/env/src/remote-env.ts:352][E: packages/env/src/remote-env.ts:645][E: packages/env/src/remote-env.ts:679][E: packages/env/src/remote-env.ts:762][E: packages/env/src/remote-env.ts:777][E: packages/env/src/remote-env.ts:880][E: packages/env/src/remote-env.ts:905]
- `packages/env/src/list-files.ts`：`listFilesOver()` 与 `LocalExecutionEnv`（Node 文件 + 本机 daemon `listFiles`/`openFileSearch`）。[E: packages/env/src/list-files.ts:27][E: packages/env/src/list-files.ts:87]
- `packages/env/src/daemon-commands.ts`：`DaemonCommands`（共用 `exec` / `cleanup` 实现）与 `DaemonCommandsExecutionEnv`。[E: packages/env/src/daemon-commands.ts:36][E: packages/env/src/daemon-commands.ts:69]
- `packages/env/src/file-search.ts`：`openFileSearchOver()` 与 `RemoteFileSearch`（`searchOpen`/`searchQuery`）。[E: packages/env/src/file-search.ts:21]
- `packages/env/src/process.ts`：`openProcess()` 与 `RemoteProcess`（纯管道 `process`/`processWrite`/`processCloseStdin`）。[E: packages/env/src/process.ts:26][E: packages/env/src/process.ts:81]
- `packages/env/src/terminal.ts`：`openTerminal()`、`attachTerminal()`、`listTerminals()`、`closeTerminal()`、`RemoteTerminal`。[E: packages/env/src/terminal.ts:99][E: packages/env/src/terminal.ts:255][E: packages/env/src/terminal.ts:276][E: packages/env/src/terminal.ts:283][E: packages/env/src/terminal.ts:290]
- `packages/env/src/http.ts`：`openHttp()` 与 `connectionFetch()`（通过 `openProcess` 拉起 `pi-env http` 的嵌套 `Connection`）。[E: packages/env/src/http.ts:45][E: packages/env/src/http.ts:110]
- `packages/env/src/watch.ts`：`RemoteWatcher`（断线指数退避重连并补报 `overflow`）。[E: packages/env/src/watch.ts:26]
- `packages/env/src/paths.ts` 与 `packages/env/daemon/src/paths.rs`：跨平台目录表（与 `docs/platform-paths.json` 共享 fixture 校验）。[E: packages/env/src/paths.ts:46][E: packages/env/src/paths.ts:80][E: packages/env/src/paths.ts:95][E: packages/env/src/paths.ts:105][E: packages/env/daemon/src/paths.rs:45]
- `packages/env/daemon/src/main.rs`、`frame.rs`、`kept/holder.rs`：Rust daemon 协议入口、帧读写器、`FEATURES` 能力表与 kept terminal holder。[E: packages/env/daemon/src/main.rs:44][E: packages/env/daemon/src/main.rs:48][E: packages/env/daemon/src/frame.rs:14][E: packages/env/daemon/src/kept/holder.rs:25]

## 数据模型

### 三种 `ExecutionEnv` 变体

| 类 | 文件操作 | `listFiles` / `openFileSearch` | `exec` / `cleanup` | 典型用途 |
| --- | --- | --- | --- | --- |
| `RemoteExecutionEnv` | daemon | daemon | daemon | SSH / Radius 远端会话 |
| `LocalExecutionEnv` | Node | daemon | Node | 本机 `@` 文件搜索与快速列表 |
| `DaemonCommandsExecutionEnv` | Node | daemon | daemon | 本机利用 daemon 进程组/Job Object 彻底清理子进程（尤其 Windows） |

[E: packages/env/src/remote-env.ts:352][E: packages/env/src/list-files.ts:87][E: packages/env/src/daemon-commands.ts:36]

### 线协议与帧格式（Protocol 1）

每帧大端编码：`u32 length | u8 type | u32 id | u32 jsonLength | json (UTF-8) | raw payload`，上限 `MAX_FRAME = 16 MiB`。[E: packages/env/daemon/src/frame.rs:14][E: packages/env/src/connection.ts:13][E: packages/env/docs/protocol.md:23]

| `type` | 名称 | 方向 | 含义 |
| --- | --- | --- | --- |
| 1 | `REQUEST` | client → daemon | `json.op` 指定操作 |
| 2 | `RESULT` | daemon → client | 成功结束请求 `id` |
| 3 | `ERROR` | daemon → client | 失败 `{ code, message, syscall?, path? }` |
| 4 | `EVENT` | daemon → client | 流式事件（`exec`/`pty`/`ptyAttach`/`process`/`watch`/`http`） |
| 5 | `CANCEL` | client → daemon | 取消请求 `id`（含 `{ mode: "kill" }`） |
| 6 | `PING` | 双向 | 保活，接收端忽略内容 |

[E: packages/env/daemon/src/frame.rs:6][E: packages/env/daemon/src/frame.rs:7][E: packages/env/daemon/src/frame.rs:8][E: packages/env/daemon/src/frame.rs:9][E: packages/env/daemon/src/frame.rs:10][E: packages/env/daemon/src/frame.rs:11][E: packages/env/src/connection.ts:6]

`hello { protocol: 1 }` 返回 `RemoteInfo`，其中 `os` / `arch` 是 Rust `std::env::consts` 拼写，`nodePlatform()` 映射回 Node 的 `win32`/`darwin`/`x64`/`arm64`；`exe` 给出运行中二进制路径（供 `openHttp` 拉起同二进制 `http` 模式）；`features` 列出 Protocol 1 之后增量加入的能力：`serve` 模式默认宣告 `["listFiles", "process", "fsyncdir", "search", "pty", "keptPty", "stagedWrite"]`，`pi-env agent` 会话额外追加 `"forwards"`，`pi-env http` 宣告 `["http"]`。[E: packages/env/daemon/src/main.rs:48][E: packages/env/daemon/src/main.rs:110][E: packages/env/daemon/src/main.rs:201][E: packages/env/src/connection.ts:55][E: packages/env/src/connection.ts:85][E: packages/env/docs/protocol.md:86]

### Daemon 运行模式与路径约定

`daemon/src/main.rs` 的子命令分发包含：`serve --token <hex>`（stdio）、`http --token <hex>`（出站 HTTP/1.1 代理）、`hold`（kept terminal holder 守护进程）、`agent|install|enroll|status|uninstall|paths`（Radius 中继直连宿主机代理）与 `--version`。[E: packages/env/daemon/src/main.rs:672][E: packages/env/daemon/src/main.rs:692]

`envPathsOn(platform, env, home)` 与 `daemon/src/paths.rs::dirs()` 遵循同一平台布局：macOS 为 `~/Library/Application Support/Pi/{env,tools,uploads}` 与 `~/Library/Logs/Pi/env`；Windows 为 `%LOCALAPPDATA%\Pi\{env,tools,uploads}` 与 `logs\env`；Linux/Android 固定为 `~/.local/share/pi/{env,tools,uploads}` 与 `~/.local/state/pi/env`（故意忽略 `XDG_*` 环境变量，避免 login shell、纯 `ssh host cmd` 与服务管理器各自看到不同的 enrollment）。[E: packages/env/src/paths.ts:46][E: packages/env/src/paths.ts:80][E: packages/env/daemon/src/paths.rs:45][E: packages/env/docs/paths.md:47][E: packages/env/docs/paths.md:51]

## 控制流

### SSH 主机密钥、探测与 SHA-256 部署

1. **首次信任（TOFU + 带外指纹核验）**：`scanHostKey(target)` 在临时 `known_hosts` 上以 `accept-new` 运行 `ssh ... exit 0` 捕获主机公钥，再用 `ssh-keygen -lf` 生成指纹；用户核对后 `acceptHostKey(target, lines)` 串行、原子地写入 `target.knownHostsFile`（强制匹配 `hostKeyAlias`，遇同类型不同密钥抛 `HostKeyChangedError`，需先 `forgetHostKey()`）。[E: packages/env/src/ssh.ts:252][E: packages/env/src/ssh.ts:331][E: packages/env/src/ssh.ts:355]
2. **加固 `ssh` 参数**：`sshArguments()` 强制 `-T -a -x`、`BatchMode=yes`、`ClearAllForwardings=yes`、`ForwardAgent=no`、`ForwardX11=no`、`ControlMaster=no`（仅可选复用应用自有 `controlPath`）、`RemoteCommand=none`、`PermitLocalCommand=no`、`SendEnv=-*`、`ConnectTimeout=15`、`ServerAliveInterval=15`、`StrictHostKeyChecking=yes`、`GlobalKnownHostsFile=none`、`KnownHostsCommand=none`、`VerifyHostKeyDNS=no`、`UpdateHostKeys=no`、`HashKnownHosts=no` 与 `HostKeyAlias`。[E: packages/env/src/ssh.ts:100][E: packages/env/src/ssh.ts:116]
3. **平台探测**：`detectPlatform()` 先发 `POSIX_PROBE`（`uname` / `$HOME` / `$TMPDIR` / `$LD_PRELOAD`）；若失败或返回 `MINGW`/`MSYS`/`CYGWIN`，改用 Base64 `-EncodedCommand` 的 `WINDOWS_PROBE`（PowerShell）获取 `OSArchitecture`、`$HOME`、`$env:LOCALAPPDATA`，并用 `echo %OS%` 区分默认 `sshd` shell 是 `cmd` 还是 `powershell`。[E: packages/env/src/ssh.ts:444][E: packages/env/src/ssh.ts:451][E: packages/env/src/ssh.ts:458]
4. **内容寻址部署**：`deployDaemon()` 计算本地二进制 SHA-256，目标路径为 `remoteToolsDir(remote)/pi-env-<sha256前32位>[.exe]`。远端已存在且哈希一致直接复用；否则 POSIX 用 `mktemp` + `cat` + 哈希校验 + `chmod 700` + `mv -f`，Windows 用 PowerShell 读 base64 文本行到 `PI-ENV-END` 标记 + `Get-FileHash` + `Move-Item` 重试，并清理旧版本文件。[E: packages/env/src/ssh.ts:546][E: packages/env/src/ssh.ts:555][E: packages/env/src/ssh.ts:582][E: packages/env/src/ssh.ts:593]
5. **急切 vs 惰性连接**：`connectSsh()` 立即探测并部署（失败直接拒接）；`sshConnection()` 在首次请求时才探测与部署，失败记为 `spawn_error` 且下次请求重试。[E: packages/env/src/ssh.ts:709][E: packages/env/src/ssh.ts:722]

### `Connection` 同步、心跳与失联恢复

1. `Connection` 既可用 `command`（自动追加 `serve --token <hex>`），也可用任意自定义 `transport` 字节流工厂（如 `pi-env agent` 的 Radius 通道或 `openHttp` 的嵌套管道）。[E: packages/env/src/connection.ts:115][E: packages/env/src/connection.ts:563]
2. 每次启动先丢弃 `PI-ENV <token>\n` 同步行之前的所有 login shell 输出（记入 `onLog`）；启动超时 `START_TIMEOUT_MS = 60_000`。[E: packages/env/src/connection.ts:21][E: packages/env/src/connection.ts:494]
3. 建连后每 `PING_INTERVAL_MS = 5000` 发送 `PING`；连续 `SILENCE_LIMIT_MS = 30_000` 未收到任何字节即判定失联（`isConnectionLost(err)` 返回 true，即 `code === "unknown" && fields.lost === true`），终止当前 session 并让所有 pending 请求失败。[E: packages/env/src/connection.ts:14][E: packages/env/src/connection.ts:19][E: packages/env/src/connection.ts:193][E: packages/env/src/connection.ts:443]
4. 句柄（file / dir / search / staged）带 `session` 编号：重连开启新 daemon 后，旧句柄请求直接失败而不会误发到新 daemon。[E: packages/env/src/connection.ts:140][E: packages/env/src/remote-env.ts:137][E: packages/env/src/remote-env.ts:148]

### Daemon 文件、命令、终端与 HTTP 子通道

- **文件与写入原子性**：daemon 侧用 `WORKERS = 16` 个文件工作线程，单连接最多 `MAX_HANDLES = 4096` 个句柄（超限报 `EMFILE`）。小于等于 512 KiB 的 `writeFile` 单帧落盘；更大且 daemon 支持 `stagedWrite` 时，客户端走 `write { stage, size }` → 并发 `stageChunk`（可乱序带 offset）→ `commit`，中途取消或断线原文件完好无损。[E: packages/env/daemon/src/main.rs:61][E: packages/env/daemon/src/main.rs:63][E: packages/env/src/remote-env.ts:42][E: packages/env/src/remote-env.ts:593]
- **列表与模糊搜索**：`listFiles` 复用 Rust `ignore` crate（同 `fd`/ripgrep），输出 `f`/`d`/`l` + UTF-8 相对路径 + NUL 的紧凑二进制流，不跟随符号链接；`openFileSearch` 在后台按“深度 + 隐藏目录罚 3 层”顺序建立内存索引，用 `nucleo-matcher` 做 fzf 风格打分与高亮偏移。[E: packages/env/daemon/Cargo.toml:10][E: packages/env/daemon/Cargo.toml:11][E: packages/env/src/list-files.ts:27][E: packages/env/src/file-search.ts:21]
- **命令与输出优先级**：`exec` / `pty` / `process` / `watch` 各自独占线程。结果、错误、ping、`watch` 事件优先于积压的命令输出发送，payload 超过 `CONTROL_PAYLOAD = 64 KiB` 的结果也排在输出后面；无 output window 的命令在未发送输出超过 4 MiB 时背压阻塞。[E: packages/env/daemon/src/main.rs:65][E: packages/env/docs/protocol.md:65]
- **纯管道子进程（`openProcess`）**：用于 MCP stdio server 等协议子进程，不回显、不合并 stdout/stderr，按 `WRITE_CHUNK = 1 MiB` 切分写入。退出时杀掉整个会话/Windows Job Object，防止 `npx` 等包装器遗留孤儿进程。[E: packages/env/src/process.ts:4][E: packages/env/src/process.ts:81][E: packages/env/docs/protocol.md:300]
- **交互与保活终端（`openTerminal` / `attachTerminal`）**：Windows 打包微软 ConPTY（`OpenConsole.exe` + `conpty.dll`，首次使用解压到 Tools 目录 `conpty-<hash>`）。带 `keep: { scope, tag? }` 时由独立的 `pi-env hold` 守护进程接管终端并保留最后 4 MiB 带绝对偏移的输出；Unix 通过 `<tmpdir>/pi-env-<user>/<scopeHash>/<id>.sock`（校验 `SO_PEERCRED`/`getpeereid`；macOS `TMPDIR` 过长时回退 `confstr(_CS_DARWIN_USER_TEMP_DIR)`），Windows 通过仅限当前用户的命名管道通信。断连只 detach，已结束程序保留 `ENDED_LIFETIME = 24 小时` 后自动退出；`closeTerminal()` 杀掉程序并移除文件。[E: packages/env/src/terminal.ts:255][E: packages/env/src/terminal.ts:276][E: packages/env/src/terminal.ts:290][E: packages/env/daemon/src/kept/holder.rs:25][E: packages/env/docs/protocol.md:190][E: packages/env/docs/protocol.md:223][E: packages/env/docs/protocol.md:274]
- **出站 HTTP 代理（`connectionFetch` / `openHttp`）**：通过 `openProcess` 拉起 `hello.exe` 的 `http --token <hex>` 模式并在其 stdio 上套一层嵌套 `Connection`，让请求从目标机器（如内网/VPN）发出。响应体走 `httpCredit` 1 MiB 滑动窗口防背压失控；daemon `pi-env http` 本身不跟随重定向（`3xx` 原样返回），`MAX_REDIRECTS = 20` 的重定向循环由 TS 客户端 `fetchThrough()` 实现；支持 OS 根证书（`rustls-native-certs`）、环境变量代理（loopback 永远直连）、最多 64 并发请求与 64 条空闲 HTTP/1.1 Keep-Alive 连接；断连/进程退出后 `connectionFetch` 在下次请求时重开但不自动重发失败请求。[E: packages/env/src/http.ts:5][E: packages/env/src/http.ts:45][E: packages/env/src/http.ts:110][E: packages/env/src/http.ts:182][E: packages/env/src/http.ts:201][E: packages/env/docs/http.md:62][E: packages/env/docs/http.md:91][E: packages/env/docs/http.md:97][E: packages/env/docs/http.md:141]
- **文件监听（`RemoteWatcher`）**：在 daemon 侧运行 Durable `NodeFileWatcher` 的 Rust 移植（`notify` crate），断线后按 1 s → 30 s 指数退避重开并补发 `{ kind: "overflow" }`。[E: packages/env/src/watch.ts:26][E: packages/env/daemon/Cargo.toml:13]

## 设计动机与权衡

- **独立 `pi-env http` / `pi-env hold` 模式而非膨胀 `serve`**：`http` 经既有 `process` 通道拉起，不增加未使用 HTTP 的客户端开销且权限不高于 `process`；`hold` 独立于 daemon 进程组存活，使终端可跨越 SSH 重连。[E: packages/env/docs/http.md:17][E: packages/env/docs/protocol.md:177]
- **忽略 Linux/Android 的 `XDG_*`**：避免因登录 shell、非交互 SSH、cron、systemd 对 `XDG_*` 设置不一致而造成重复 enrollment 或找不到部署的二进制；`paths.rs::ignored_variables()` 会主动输出警告。[E: packages/env/daemon/src/paths.rs:89][E: packages/env/docs/paths.md:47][E: packages/env/docs/paths.md:50]
- **严格主机密钥隔离**：使用应用专属 `knownHostsFile` 与固定 `hostKeyAlias`，屏蔽 `~/.ssh/known_hosts`、DNS 指纹与 `KnownHostsCommand`，确保端口复用或跳板机变更不会误信任其它主机。[E: packages/env/src/ssh.ts:100]
- **分块同步写与 Windows Job Object**：`stagedWrite` 保证大文件写入中途取消或断连时不留半截文件；Windows 上挂起创建进程并加入 Job Object，解决 Node `taskkill /T` 漏杀“父进程已退出之孙进程”的顽疾。[E: packages/env/docs/semantics.md:14][E: packages/env/docs/semantics.md:65][E: packages/env/docs/semantics.md:71][E: packages/env/docs/semantics.md:73][E: packages/env/src/remote-env.ts:593]
- **Post-quantum 混合密钥交换**：`pi-env agent` 连接 Radius 网关（`wss://.../v1/servers/<id>/connect`）使用 `rustls` + `aws-lc-rs`，首选 `X25519MLKEM768`，避免未来解密录制流量。[E: packages/env/daemon/Cargo.toml:14][E: packages/env/daemon/Cargo.toml:15][E: packages/env/docs/agent.md:79]

## Gotcha

- **Windows 的 `cmd.exe` 特殊字符与批处理拒绝**：若 `LOCALAPPDATA` 含 `&<>()@^|%!"` 等 `CMD_SPECIAL` 字符，`dataHomeOf()` 将其视为未设置；`openProcess` / `pty` 的 `argv` 模式在 Windows 拒绝 `.cmd`/`.bat` 批处理，需显式经 `cmd.exe` 启动。[E: packages/env/src/ssh.ts:409][E: packages/env/src/ssh.ts:415][E: packages/env/README.md:93]
- **Windows `terminal.foreground()` 恒为 `unknown`**：Windows 无 POSIX 进程组概念，无法区分 shell 提示符与前台任务，UI 应视作可能忙碌并确认后再关闭。[E: packages/env/src/terminal.ts:154][E: packages/env/docs/protocol.md:209]
- **systemd `KillMode=control-group` 会连带杀死 kept terminals**：`pi-env hold` 仍位于启动 daemon 的 cgroup 内，重启 `pi-env agent` 的 user service 会终止保活终端；Windows 下若 SSH 服务禁止进程脱离其 job 同样如此。[E: packages/env/docs/protocol.md:296]
- **`pi-env agent` 的 Windows 与 Android 服务尚未真机验证**：`docs/agent.md` 明确标注 Linux `systemd-user` 为交叉编译通过未运行、macOS `launchd` 已通过 `test/agent-launchd.test.ts` 验证，而 Windows `schtasks` 与 Termux Boot 均为 unvalidated。[E: packages/env/docs/agent.md:247][E: packages/env/docs/agent.md:248]
- **无 `bin/` 的源码检出**：从源码运行本地会话时若未执行 `npm run build:daemon`，`localDaemon()` 找不到可用二进制，依赖它的 `@` 文件搜索与本地终端会失败。[E: packages/env/src/ssh.ts:487][E: packages/env/README.md:144]
- **`RemoteExecutionEnv` 中旧 daemon 能力降级**：使用 `listFiles`、`openFileSearch`、`openProcess`、`openTerminal`（Windows）、`attachTerminal`、`flushDir`、`openHttp` 前均需检查 `hello.features`（或 `hello.exe`），否则会收到 `not_supported`。[E: packages/env/src/list-files.ts:43][E: packages/env/src/process.ts:82][E: packages/env/src/http.ts:113]
- **未读取的 `connectionFetch` 响应会占满 64 并发槽位**：`openHttp` 依赖 V8 回收未读响应并发送 `CANCEL`，调用方在不需要响应体时应及时 cancel/消费。[E: packages/env/docs/http.md:139][E: packages/env/docs/http.md:140]

## 跨包边界

- **`@earendil-works/pi-durable`**：`pi-env` 依赖 `@earendil-works/pi-durable/env`（接口与 `NodeExecutionEnv`），是 Durable 远端会话的 `ExecutionEnv` 实现；详见 [subsys.durable.runtime](../durable/runtime.md)。[E: packages/env/package.json:50][E: packages/env/src/remote-env.ts:30]
- **`@earendil-works/chord`**：`pi-env` 仅依赖 `@earendil-works/chord/context`（`Context` 与 `abortSignal`），不依赖 Chord 的对象 host 或 plugins；详见 [subsys.chord.runtime](../chord/runtime.md)。[E: packages/env/package.json:49][E: packages/env/src/remote-env.ts:5]
- **`apps/roam`**：`apps/roam` 是目前 monorepo 中 `@earendil-works/pi-env` 的直接应用消费者（远程机器管理、Radius env 通道、终端与远端 MCP HTTP 代理）。[E: packages/env/README.md:124]

## Sources

- packages/env/package.json
- packages/env/README.md
- packages/env/docs/protocol.md
- packages/env/docs/semantics.md
- packages/env/docs/paths.md
- packages/env/docs/http.md
- packages/env/docs/agent.md
- packages/env/src/index.ts
- packages/env/src/connection.ts
- packages/env/src/errors.ts
- packages/env/src/ssh.ts
- packages/env/src/paths.ts
- packages/env/src/remote-env.ts
- packages/env/src/list-files.ts
- packages/env/src/file-search.ts
- packages/env/src/daemon-commands.ts
- packages/env/src/process.ts
- packages/env/src/terminal.ts
- packages/env/src/http.ts
- packages/env/src/watch.ts
- packages/env/daemon/Cargo.toml
- packages/env/daemon/src/main.rs
- packages/env/daemon/src/frame.rs
- packages/env/daemon/src/paths.rs
- packages/env/daemon/src/kept/holder.rs

## 相关

- [spine.layered-architecture](../../spine/layered-architecture.md): Pi 分层栈，`pi-env` 位于 `durable` 之上、`apps/roam` 之下。
- [subsys.durable.runtime](../durable/runtime.md): `ExecutionEnv` 契约与 `NodeExecutionEnv` 语义基准。
- [subsys.chord.runtime](../chord/runtime.md): `pi-env` 借用的显式 `@earendil-works/chord/context`。
- [ref.package-index](../../reference/package-index.md): monorepo 包清单与构建顺序。
