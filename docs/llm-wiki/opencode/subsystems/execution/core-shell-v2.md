---
id: execution.core-shell-v2
title: Core Shell 运行时（V2）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/shell.ts
  - packages/core/src/shell/capture.ts
  - packages/core/src/shell/parse.ts
  - packages/core/src/shell/permissions.ts
  - packages/core/src/shell/result.ts
  - packages/core/src/shell/scan.ts
  - packages/core/src/shell/select.ts
symbols:
  - Shell.Service
  - Shell.Daemon
  - Shell.cleanup
  - Shell.RETENTION
  - Shell.StopGrace
  - ShellCapture.createLocalCapture
  - ShellCapture.createFileStore
  - ShellCapture.remoteStoragePath
  - ShellCapture.sweepRemoteOutputDir
  - ShellParse.scan
  - ShellParse.OpaqueError
  - ShellPermissions.requests
  - ShellPermissions.UnverifiableError
  - ShellResult.output
  - ShellResult.interrupted
  - ShellResult.notification
  - ShellResult.userNotification
  - ShellScan.scan
  - ShellScan.scanPowerShell
  - ShellSelect.Service
  - ShellSelect.resolve
  - ShellSelect.args
related:
  - execution.shell-v2
  - execution.permissions-v2
  - execution.pty
  - execution.machines-environments
  - subsys.tools.output-bounding
  - execution.file-access-mutation
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/core/src/shell.ts` 与 `packages/core/src/shell/` 构成 OpenCode 2.x 的底层非交互命令运行时，统一负责 Shell 选型、安全词法/语法静态扫描与权限前缀提取、双模式进程托管（本地进程守护 `Daemon` 与直接 spawn/远端 `spawnToFile`）、文件落盘输出捕获、UTF-8 安全游标读取及结果格式化。

## 能回答的问题

- 本地命令如何通过 `PersistentPty` 的 `pipe` 模式在服务器重启后幸存并被下一实例接管（`adopt`）？
- `ShellScan` 与 `ShellParse` 在不执行代码的前提下如何拆分 Bash / Zsh / POSIX / PowerShell 命令、解析目录跳转并拒绝不可静态分析的动态结构？
- 远端机器或沙箱命令的输出文件存放在哪里、如何避免通过链路逐帧传输出，以及读取瞬断时如何重试？
- `Shell.result()` 和 `Shell.output()` 如何保证头尾截断、游标切片不劈开多字节 UTF-8 字符？
- `ShellSelect` 在 Windows / macOS / Linux 下如何选取兼容 shell 与参数模板，以及为什么排除 `fish` / `nu`？

## 职责边界

- `Shell.Service` 是 Location 级无会话语义的命令进程服务：只管理命令 ID、状态、超时、停止（`SIGTERM` → 3s → `SIGKILL`）、保留上限与输出读取，不保存会话、消息或权限状态 [E: packages/core/src/shell.ts:177] [E: packages/core/src/shell.ts:412]。
- `Shell.Daemon` 是全局级服务，按 `(directory, workspaceID)` 分组持有 `PersistentPty` 管理的 pipe 进程池，并在首次访问某 Location 时从守护进程接管既有命令 [E: packages/core/src/shell.ts:298] [E: packages/core/src/shell.ts:648]。
- `cleanupNode` 是全局后台节点，在 `EnvironmentHost.available` 为真时每小时扫描并清理超过 `RETENTION = 7 天` 且非运行中的本地输出文件与过期 daemon pipe 记录 [E: packages/core/src/shell.ts:54] [E: packages/core/src/shell.ts:259]。
- `ShellPermissions` / `ShellParse` / `ShellScan` 组成纯分析链路，把命令字符串转化为 `external_directory` 与 `shell` 权限请求；发现 `deny` 规则且命令 opaque 时直接拒绝执行 [E: packages/core/src/shell/permissions.ts:35]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/shell.ts` | `Shell.Service`、`Shell.Daemon`、`makeRunPool` 统一生命周期池、`spawnProcess`、`cleanup` |
| `packages/core/src/shell/capture.ts` | `createLocalCapture`、`createFileStore`、`remoteStoragePath`、远端过期清理与瞬断重试 |
| `packages/core/src/shell/select.ts` | `ShellSelect.Service`、平台兼容策略、`gitbash()`、`args()` 与缓存校验 |
| `packages/core/src/shell/scan.ts` | 零外部依赖的多方言静态扫描器（`bash` / `zsh` / `posix` / PowerShell），含工作预算与深度限制 |
| `packages/core/src/shell/parse.ts` | 基于扫描结果的权限前缀提取（`TWO_WORD` / `THREE_WORD` / `THREE_PAIR`）与目录变更参数展开 |
| `packages/core/src/shell/permissions.ts` | 组合 `ShellParse.scan` 与 `FileAccess.resolve` 输出权限断言请求及 `UnverifiableError` |
| `packages/core/src/shell/result.ts` | 结果文本、退出码（信号转为 `128 + signo`）、中断提示与 `<background-result>` 渲染 |

## 核心子模块

### 1. 进程托管双通道与生命周期池（`shell.ts`）

`makeRunPool` 为“守护进程池”（`persistent: true`）与“Location 内直接 spawn 池”（`persistent: false`）提供统一状态机 [E: packages/core/src/shell.ts:302]：

- **非交互默认环境**：`NON_INTERACTIVE_ENV` 固定注入 `TERM=dumb`、`NO_COLOR=1`、`COLORTERM=""`、`PAGER=cat`、`GIT_PAGER=cat`、`GH_PAGER=cat`、`GIT_TERMINAL_PROMPT=0`、`GIT_EDITOR=false`、`GIT_SEQUENCE_EDITOR=false`、`DEBIAN_FRONTEND=noninteractive`、`CARGO_TERM_PROGRESS_WHEN=never`、`PIP_NO_INPUT=1`、`PIP_PROGRESS_BAR=off`、`OPENCODE_TERMINAL=1` [E: packages/core/src/shell.ts:67]。
- **守护进程回退策略**：当 `environment.local && PersistentPty.available` 时优先走 `daemonRuns.create()`；仅当失败为 `PersistentPty.UnavailableError`（守护进程未启动/不可达，请求未发出）时回退到本地 `spawned.runs.create()`；遇到 `PersistentPty.RequestError`（可能已启动）则直接报错，绝不二次执行 [E: packages/core/src/shell.ts:997]。
- **重启接管（`adopt`）**：`Daemon.at()` 首次被调用时执行 `pty.listPipes()`，将匹配 `(directory, workspaceID, outputDir)` 且解码 `Stored` 成功的进程重新纳入内存池；运行中进程按 `timeoutDeadline` 重装定时器，若此前正在 `stopReason` 优雅停止中被重启打断则立即补发 `SIGKILL` [E: packages/core/src/shell.ts:480] [E: packages/core/src/shell.ts:521]。
- **保留与淘汰**：已退出进程在内存最多保留 `EXITED_LIMIT = 25` 条，标记 `retain: true` 的不计入淘汰配额，直到调用 `release()` 才参与淘汰；淘汰仅从内存移除并保留输出文件，唯有显式 `remove()` 会删文件 [E: packages/core/src/shell.ts:53] [E: packages/core/src/shell.ts:368] [E: packages/core/src/shell.ts:380]。
- **优雅停止**：`stop()` 记录 `stopReason`（`"timeout"` 或 `"killed"`），不可中断地发 `SIGTERM`，并在 `StopGrace`（默认 3 秒）后若仍未退出则补发 `SIGKILL` [E: packages/core/src/shell.ts:57] [E: packages/core/src/shell.ts:412]。

### 2. 文件落盘捕获与游标读取（`shell/capture.ts`）

- **路径规划**：本地写 `<global.data>/shell/<projectID>/<id>.out`（目录权限 `0o700`）；远端 POSIX 写 `~/.cache/opencode/shell/<id>.out`（无 home 则 `/tmp/opencode-shell-<projectID>/<id>.out`），远端 Windows 写 `%USERPROFILE%\AppData\Local\Temp\opencode-shell\<id>.out`（无 home 则 `<root>opencode-shell-<projectID>\<id>.out`） [E: packages/core/src/shell.ts:951] [E: packages/core/src/shell/capture.ts:40]。
- **跨环境前缀**：若命令所在环境与 Location 或当前会话环境不同，`info.file` 自动带 `<envID>:` 前缀（经 `EnvironmentPath.format`），使后续 `read` 工具定位到真正存文件的机器 [E: packages/core/src/shell.ts:966]。
- **背压与远端直写**：`createLocalCapture()` 直接用 `0o600` 的 `WriteStream` 落盘，边写边计字节数与换行数，在 `stream.write` 返回 `false` 时等待 `drain` 提供背压 [E: packages/core/src/shell/capture.ts:226] [E: packages/core/src/shell/capture.ts:280]。远端走 `target.spawnToFile()`，避免输出帧挤占控制链路，单次结果与区间读取均受 `MAX_RESULT_BYTES = 64 MiB` 约束以兼容 worker 与 workerd 堆上限 [E: packages/core/src/shell.ts:1164] [E: packages/core/src/shell/capture.ts:21]。
- **瞬断重试与清理**：远端读遇到 `transient === true` 的 `Environment.Failed` 且确认有数据或进程已退出时，按 `[100, 200, 400, 800]` ms 重试；远端目录每小时至多触发一次清理（上限 250 个文件、超时 10 秒） [E: packages/core/src/shell/capture.ts:10] [E: packages/core/src/shell/capture.ts:13] [E: packages/core/src/shell/capture.ts:117]。
- **UTF-8 安全切片与截断**：`output()` 读取时在 `[cursor-3, cursor+limit+3]` 窗口内经 `ToolOutput.splitCharacter()` 对齐完整字符边界 [E: packages/core/src/shell.ts:807]。`result()` 若总大小超过 `maxBytes`（默认来自 `config.tool_output.max_bytes` 与 `ToolOutput.MAX_BYTES`，且 `options.maxBytes` 作下界、上限 `64 MiB`）或行数超限，只并行读取头尾各半并插入 `ToolOutput.cutNote()`；无已知行数且文件不超过 `COUNT_NEWLINES_LIMIT = 16 MiB` 时才分块扫 `\n` [E: packages/core/src/shell.ts:63] [E: packages/core/src/shell.ts:854] [E: packages/core/src/shell.ts:893]。

### 3. Shell 选型（`shell/select.ts`）

- `META` 标记 `bash`/`dash`/`ksh`/`sh`/`zsh` 为 login shell，`powershell`/`pwsh` 为 `ps: true`，并明确将 `fish` 与 `nu` 标为 `deny: true`（在 `priority: "compat"` 下不可选，以免 POSIX 命令语法不兼容） [E: packages/core/src/shell/select.ts:14]。
- `args()` 对 `cmd` 生成 `["/c", command]`；对 PowerShell 生成 `["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command]`；对 `zsh` 额外加 `"+o", "nomatch"` 让未匹配 glob 与 bash 一样原样传递；其余用 `["-c", command]` [E: packages/core/src/shell/select.ts:173]。
- Windows 优先序：`pwsh` → `powershell` → `gitbash()` → `%COMSPEC% || cmd.exe`；macOS 兜底 `/bin/zsh`，Linux 优先 `bash` 再兜底 `/bin/sh` [E: packages/core/src/shell/select.ts:102] [E: packages/core/src/shell/select.ts:141]。
- 默认解析结果带缓存，但每次复用前都会校验可执行文件是否仍存在（Windows 下先判 App Execution Alias 避免 `stat` 报 `EACCES`） [E: packages/core/src/shell/select.ts:96] [E: packages/core/src/shell/select.ts:202]。

### 4. 多方言静态扫描与权限前缀（`scan.ts` / `parse.ts` / `permissions.ts`）

- `ShellScan.scan(input, dialect)` 支持 `bash`、`zsh` 与保守默认 `posix`（同时兼顾 Dash/Bash/Zsh 语义差异），`ShellScan.scanPowerShell(input)` 独立处理 PowerShell；两者均受 `MAX_INPUT_LENGTH = 64 KiB`、`MAX_SUBSTITUTION_DEPTH = 32` 与总工作预算 `64 KiB * 32` 保护 [E: packages/core/src/shell/scan.ts:94] [E: packages/core/src/shell/scan.ts:228] [E: packages/core/src/shell/scan.ts:1838]。
- **算术与动态执行拦截**：扫描器追踪 `boundDollar`、`boundOpen`、`boundBracket`、`sinkBracket`、`variableSink`、`evalSink` 标记，拦截能通过数组下标、`((...))`、`$[...]`、`${name@P}`、Zsh `${(e)name}` / glob qualifier 或 `alias`/`setopt`/`compgen -C` 触发二次求值的构造，统一返回 `{ kind: "opaque", reason }`（`OpaqueReason` 共 10 种，如 `dynamic-execution`、`command-substitution`、`heredoc`、`compound-command` 等） [E: packages/core/src/shell/scan.ts:3] [E: packages/core/src/shell/scan.ts:230]。
- **权限前缀粒度**：`ShellParse.prefix()` 按 `THREE_PAIR`（如 `docker compose`、`git stash`、`npm run`、`opencode api`、`kubectl rollout`）→ `THREE_WORD`（`aws`/`az`/`doctl`/`gcloud`/`gh`/`sfdx`）→ `TWO_WORD`（`git`/`cargo`/`bun`/`docker`/`kubectl` 等）→ 默认 1 词生成 `save` 模式 `<prefix> *`；无命令重定向使用 `redirectPrefixEnd` 保留重定向前缀 [E: packages/core/src/shell/parse.ts:33] [E: packages/core/src/shell/parse.ts:101] [E: packages/core/src/shell/parse.ts:169] [E: packages/core/src/shell/parse.ts:639]。
- **目录跟踪与 `~` 展开**：`cd`/`chdir`/`pushd`/`popd`/`set-location`/`push-location`（POSIX 下还剥离 `builtin`/`command` 包装）的参数会被提取为 `directories` 参与 `external_directory` 校验；非本地环境不展开宿主 `home`，而是保留 `~` 交由目标环境 `FileAccess.resolve` 处理 [E: packages/core/src/shell/parse.ts:12] [E: packages/core/src/shell/parse.ts:245] [E: packages/core/src/shell/parse.ts:566]。
- **Fail-closed 与降级**：若 `ShellParse.scan()` 返回 `OpaqueError`，`ShellPermissions.requests()` 先查 `PermissionPolicy.hasDeny(policy, "shell")`：存在任一 shell 拒绝规则时直接抛出 `UnverifiableError` 拒绝执行；否则退化为要求 `external_directory: ["*"]` 与完整命令行 `shell` 审批（`save: undefined`，禁止“始终允许”，并在 `metadata.reason` 写入原因以供 `ManagedPolicy` 强制询问） [E: packages/core/src/shell/permissions.ts:35]。

### 5. 结果渲染（`shell/result.ts`）

- 退出码为零且无输出时展示 `(no output, exit code 0)`，非零无输出展示 `(no output)`；信号终止时按 shell 惯例格式化为 `128 + os.constants.signals[signal]` [E: packages/core/src/shell/result.ts:16] [E: packages/core/src/shell/result.ts:63]。
- `notification()` 使用 `BackgroundResult.render` 包裹输出并记录 `outputLength`，把命令本身打印的文本与 shell 追加的退出提示分开 [E: packages/core/src/shell/result.ts:85]。

## Gotchas

- `Shell.create()` 每次在本地都会确保 `outputDir` 存在（权限 `0o700`），因为用户或清理工具可能在 Location 打开期间删掉该目录 [E: packages/core/src/shell.ts:959]。
- `Shell.daemonNode` 通过 `forkIn(scope)` 与 `Effect.setContext(context)` 把守护进程监听 fiber 挂载到服务器级作用域，Location 关闭不会误杀监听 [E: packages/core/src/shell.ts:617]。
- `ShellScan` 的注释明确说明：仅在运行时从环境变量、函数参数或命令替换输出流入变量后再参与算术求值的内容，超出静态扫描范围 [E: packages/core/src/shell/scan.ts:1231]。
- `Shell.create` 在 `target.local` 为真时将 `extendEnv: false`，因为 `invocation.env` 已完整合并了宿主/会话环境并应用了 `shell.create.before` hook 的增删 [E: packages/core/src/shell.ts:1136]。
- `Shell.create` 的 far-side 路径若遇到未支持的 `ManagedPolicy` 或 worker 瞬断，不会回退重跑已发送给 daemon 的命令，以免造成副作用双执行 [E: packages/core/src/shell.ts:1002]。

## Sources

- `packages/core/src/shell.ts`
- `packages/core/src/shell/capture.ts`
- `packages/core/src/shell/parse.ts`
- `packages/core/src/shell/permissions.ts`
- `packages/core/src/shell/result.ts`
- `packages/core/src/shell/scan.ts`
- `packages/core/src/shell/select.ts`

## 相关

- [Shell 工具执行（V2）](./shell-v2.md)
- [权限系统（V2）](./permissions-v2.md)
- [PTY 与持久化终端守护](./pty.md)
- [Machines 与 Environments](./machines-environments.md)
- [工具输出边界与截断](../tools/output-bounding.md)
- [文件访问与变更](./file-access-mutation.md)
