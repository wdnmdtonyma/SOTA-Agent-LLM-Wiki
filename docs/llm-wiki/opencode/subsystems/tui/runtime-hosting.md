---
id: tui.runtime-hosting
title: TUI 宿主启动与托管背景服务选举
kind: subsystem
tier: T2
v: v2
source:
  - packages/cli/src/commands/handlers/default.ts
  - packages/cli/src/services/server-connection.ts
  - packages/cli/src/services/service-config.ts
  - packages/client/src/service.ts
  - packages/client/src/service-probe.ts
  - packages/client/src/service-contender.ts
  - packages/client/src/service-timing.ts
  - packages/client/src/effect/service.ts
  - package.json
symbols: [ServerConnection, ServiceConfig, Service, decide, probeResult, fallback, contenderPool, spawnServiceContender, defaultEnsureTiming, shutdownDeadline, shutdownLogFlush]
related: [tui.architecture, tui.sync-store, tui.run-scrollback, tui.cli-rs, spine.boot, spine.cli-to-session, cli.commands, server.http-server, ref.env-vars]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 在 OpenCode `2.6.7` 中，全屏 TUI 由 `packages/cli/src/commands/handlers/default.ts` 宿主启动，通过 `ServerConnection.resolve()` 统一选择显式 `--server`、独立 `--standalone` 进程或由 `packages/client/src/service*.ts` 选举与守护的托管背景服务（`opencode serve --service`），并注入 `OPENCODE_TUI_CHANNEL` 与 `storageKey` 隔离客户端状态 [E: packages/cli/src/commands/handlers/default.ts:47] [E: packages/cli/src/services/server-connection.ts:27]。

## 能回答的问题

- CLI 默认命令如何在进入 `@opencode/tui` 之前完成目录校验、更新预检（`UpdatePreflight`）与 `terminalHandoff`？
- `ServerConnection.resolve()` 对 `--server`、`--standalone`、`disabled: true` 与托管背景服务的优先级和版本失配策略（`replace` / `ignore` / `error`）是什么？
- `packages/client/src/service*.ts` 如何通过 `service.json`、`probeResult()` 与 `contenderPool()` 实现并发安全的背景服务选举与启动重试？
- `OPENCODE_TUI_CHANNEL`、`OPENCODE_PASSWORD` 与 `bun run dev:live` 如何协同连接正在运行的背景服务而不误替换它？
- 不同发布 channel 的默认端口（`0xc0de` / `0xc0df` / Windows `0x7000` 避让）与注册文件名如何推导？

## 职责边界

- **所属层**：CLI 与 Client 之间的进程托管与服务发现层（`v: v2`）。服务端 HTTP 进程内部见 [server.http-server](../server/http-server.md)；`opencode mini` 与 `opencode run` 的宿主路径见 [tui.run-scrollback](./run-scrollback.md)；Rust `opencode-native` 的保守不替换策略见 [tui.cli-rs](./cli-rs.md)。
- **关键分层**：
  - `packages/client/src/service*.ts` 保持 Effect 无关（供 Promise 与 Effect 双客户端共享），封装注册文件默认路径、`/api/info` 健康探测、竞争者进程池与时间预算 [E: packages/client/src/service-probe.ts:10] [E: packages/client/src/service-contender.ts:1]。
  - `packages/client/src/effect/service.ts` 暴露 `Service = { discover, incumbent, ensure, stop, headers, Info }` Effect API [E: packages/client/src/effect/service.ts:199]。
  - `packages/cli/src/services/service-config.ts` 与 `server-connection.ts` 把通道、版本号、密码与 `selfCommand()` 绑定进 `EnsureOptions` [E: packages/cli/src/services/service-config.ts:16] [E: packages/cli/src/services/service-config.ts:165]。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/cli/src/commands/handlers/default.ts` | 178 行默认命令 handler：启动预检、解析服务端、每 10 分钟检查更新、`OPENCODE_TUI_CHANNEL` 注入与动态导入 `@opencode/tui` [E: packages/cli/src/commands/handlers/default.ts:20] |
| `packages/cli/src/services/server-connection.ts` | 118 行 `ServerConnection.resolve()` 与 `managedService()`（含 `pty: "handoff"` 重启）[E: packages/cli/src/services/server-connection.ts:27] |
| `packages/cli/src/services/service-config.ts` | 415 行 `ServiceConfig`：配置 Schema、注册文件名/端口映射、旧文件迁移、`storageKey` 计算与 `remote` 隧道开关 [E: packages/cli/src/services/service-config.ts:17] |
| `packages/client/src/service.ts` | 63 行类型与关闭常量：`shutdownDeadline = 10_000`、`shutdownLogFlush = 1_500` [E: packages/client/src/service.ts:38] |
| `packages/client/src/service-probe.ts` | 109 行 `decide()`、`fallback()`、`same()`、`probeResult()`、`headers()` [E: packages/client/src/service-probe.ts:22] |
| `packages/client/src/service-contender.ts` | 157 行 `spawnServiceContender()` 与 `contenderPool()`（最多 2 个并发候选进程）[E: packages/client/src/service-contender.ts:22] |
| `packages/client/src/service-timing.ts` | 38 行 `defaultEnsureTiming`：轮询/超时/退避参数 [E: packages/client/src/service-timing.ts:19] |
| `packages/client/src/effect/service.ts` | `Service.discover` / `incumbent` / `ensure` / `stop` 实现 [E: packages/client/src/effect/service.ts:25] |

## 数据模型与时序参数

### 注册与配置文件（`ServiceConfig`）

- **默认注册路径**：`<XDG_STATE_HOME || ~/.local/state>/opencode/<filename>`；`latest`/`dev`/`beta`/`next` 共用 `service.json`，其余通道用 `service-<sanitized-channel>.json` [E: packages/client/src/service-probe.ts:43] [E: packages/cli/src/services/service-config.ts:52]。
- **默认端口**：`latest`/`dev`/`beta`/`next` 用 `0xc0de`（49374）；`local` 用 `0xc0df`（49375）；其余通道按 `Hash.fast(channel)` 映射到 `10_000..59_999`。在 Windows 上，为避开 Hyper-V/WinNAT 与 WSL 镜像网络保留的 `0xC000-0xFFFF` 段，`>= 0x8000` 端口重映射为 `0x7000 | (port & 0xfff)`（如 `0xC0DE → 0x70DE`）[E: packages/cli/src/services/service-config.ts:69]。
- **`Service.Info` 字段**：`id?`、`version?`、`url`、`pid`、`password?` [E: packages/client/src/service.ts:52]。
- **`ServiceConfig.Info` 字段**：`disabled?`、`remote?: { route }`、`remoteAccepted?: true`、`hostname?`、`port?`、`password?`、`cors?`、`env?`；构建子进程环境时 `processEnv()` 会剔除 `XDG_STATE_HOME`，防止服务端把注册文件写偏 [E: packages/cli/src/services/service-config.ts:17] [E: packages/cli/src/services/service-config.ts:152]。

### `defaultEnsureTiming` 与关闭预算

| 参数 | 值 | 说明 |
| --- | --- | --- |
| `pollInterval` | `25ms` | 探测刚启动服务（典型 ~250ms 注册）的间隔 [E: packages/client/src/service-timing.ts:19] |
| `requestTimeout` | `2_000ms` | 单次 `/api/info` 探测超时 [E: packages/client/src/service-timing.ts:21] |
| `spawnDelay` / `maxSpawnDelay` | `5_000ms` / `30_000ms` | 候选启动延迟与指数退避上限 [E: packages/client/src/service-timing.ts:22] |
| `promiseTimeout` | `120_000ms` | 整体 `ensure()` 墙钟超时 [E: packages/client/src/service-timing.ts:24] |
| `shutdownDeadline` / `shutdownLogFlush` | `10_000ms` / `1_500ms` | `SIGTERM` 后优雅退出与日志刷盘预算 [E: packages/client/src/service.ts:38] |
| `stopPollInterval` / `stopPollAttempts` | `50ms` / `230` | 等待停机完成的轮询参数（覆盖完整关闭+刷盘预算）[E: packages/client/src/service-timing.ts:14] [E: packages/client/src/service-timing.ts:25] |

## 控制流

### 1. 默认命令启动 TUI（`default.ts`）

1. 若传入位置参数 `directory` 但不是目录，直接返回 `CliError.ShowHelp`（例如误输入 `opencode login` 时给出帮助而非 `ENOENT`）[E: packages/cli/src/commands/handlers/default.ts:21]。
2. 创建 `UpdatePreflight.make()` 并挂接 finalizer，在更新重启服务期间渲染过渡界面；启动完成后通过 `terminalHandoff: () => preflight.finish()` 把同一个 `CliRenderer` 移交给 TUI [E: packages/cli/src/commands/handlers/default.ts:38] [E: packages/cli/src/commands/handlers/default.ts:164]。
3. 调用 `ServerConnection.resolve({ server, standalone, mismatch: "replace", onStart })` [E: packages/cli/src/commands/handlers/default.ts:49]。
4. 若传 `--session`，先调用 `findSession()` 判断是否存在：已存在传 `sessionID`，不存在则传 `newSessionID` 作为首条 prompt 创建时的会话 ID [E: packages/cli/src/commands/handlers/default.ts:67] [E: packages/cli/src/commands/handlers/default.ts:132]。
5. 启动后台每 `10 minutes` 重复一次的 `Updater` 检查协程（由 `Semaphore.make(1)` 与手动 `/update` 互斥）[E: packages/cli/src/commands/handlers/default.ts:82]。
6. 计算 `channel = process.env.OPENCODE_TUI_CHANNEL ?? OPENCODE_CHANNEL`；仅当传了显式 `--server` 时计算 `storageKey`（若该 URL 恰好等于当前通道注册表中的服务地址则返回 `undefined`，从而与托管 TUI 共享标签与布局）[E: packages/cli/src/commands/handlers/default.ts:110] [E: packages/cli/src/commands/handlers/default.ts:121] [E: packages/cli/src/services/service-config.ts:57]。
7. 动态导入 `@opencode/tui` 并调用 `run(...)` [E: packages/cli/src/commands/handlers/default.ts:111]。

### 2. `ServerConnection.resolve()` 四分支决策

1. **`--server` 与 `--standalone` 互斥**：同时传入直接失败 [E: packages/cli/src/services/server-connection.ts:32]。
2. **显式 `--server`**：使用 `Env.password` 组装 Basic Auth（用户名固定 `"opencode"`），调用 `client.server.info()`（`5_000ms` 超时）；若版本不一致仅向 `stderr` 打印警告并继续连接，不提供 `service`（无 `restart`/`reconnect`）[E: packages/cli/src/services/server-connection.ts:34]。
3. **`--standalone` 或 `service-config.disabled === true`**：调用 `start()` 启动仅归当前命令所有的私有进程，标记 `standalone: true` [E: packages/cli/src/services/server-connection.ts:51]。
4. **托管背景服务**：`mismatch` 支持 `"replace"`（默认 TUI 行为，版本不符即用 `pty: "handoff"` 重启替换）、`"ignore"`（接受任意运行中版本）与 `"error"`（存在不兼容服务直接报错）；`autostart === false` 且无运行中服务时退回 `standalone` [E: packages/cli/src/services/server-connection.ts:55] [E: packages/cli/src/services/server-connection.ts:89]。

### 3. 健康探测与竞争者选举（`service-probe.ts` + `service-contender.ts`）

- `probeResult()` 请求 `<info.url>/api/info`，校验返回的 `pid` 与注册表一致且（若有）`version` 一致；返回 `404` 标记 `compatible: false`（协议不兼容但不当成旧版本盲目替换）；`2xx` 为 `"ready"`，`500` 为 `"failed"`，其余为 `"waiting"` [E: packages/client/src/service-probe.ts:53]。
- `decide()` 顺序判定：版本不符 → `replace`（服务 ready 时带 `pty: "handoff"` 移交持久终端，否则 `"clear"`）；协议不兼容 → `fail`；`ready` → `reuse`；`failed` → `fail`；`waiting` → `wait` [E: packages/client/src/service-probe.ts:22]。
- `contenderPool()` 最多同时保持 `2` 个 detached 子进程（1 个候选 + 1 个锁探测以应对锁前挂起）；子进程启动时剥离 AppImage 环境变量（`APPIMAGE`、`APPDIR`、`ARGV0`、`OWD`），并将最后 `8 KiB` `stderr` 保留到退出后 `100ms`（避免子孙进程继承 stderr 管道导致 EOF 永不关闭）；遇到 Windows `0xc000001d` 或 Unix `SIGILL` 会附带 CPU 指令集排查提示 [E: packages/client/src/service-contender.ts:12] [E: packages/client/src/service-contender.ts:119]。

## 设计动机与权衡

- **`dev:live` 显式 `--server` 工作流**：根 `package.json` 的 `dev:live` 脚本执行 `OPENCODE_TUI_CHANNEL=dev OPENCODE_PASSWORD="$(opencode service get password)" exec bun run dev "$@" --server "$(opencode service status)"`，借显式 `--server` 绕开隐式托管的 `mismatch: "replace"`，防止开发分支误杀正在工作的正式背景服务，同时靠 `OPENCODE_TUI_CHANNEL=dev` 和 `ServiceConfig.storageKey()` 复用已有标签页与布局 [E: package.json:9] [E: packages/cli/src/services/service-config.ts:57]。
- **失败后停止补员**：`contenderPool.shouldRecruit()` 在记下首个启动失败后不再拉起新候选，防止无限重试掩盖真正的崩溃原因 [E: packages/client/src/service-contender.ts:119]。

## Gotcha

- 显式 `--server` 下 `environment` 传 `undefined`（远端服务器不在本机），而本机托管或 standalone 服务会注入 `Env.session()` [E: packages/cli/src/commands/handlers/default.ts:163] [E: packages/cli/src/commands/handlers/default.ts:163]。
- `Service.ensure()` 与 `ServiceConfig.registrationFile()` 会自动尝试迁移旧哈希命名 `service-<hash>.json` 注册文件，但仅当其中 `version` 归属当前通道时才以 `flag: "wx"`、`mode: 0o600` 迁移 [E: packages/cli/src/services/service-config.ts:104] [E: packages/cli/src/services/service-config.ts:158]。
- `dev` / `latest` / `beta` / `next` 共用同一个 `service.json` 和默认端口 `0xc0de`；只有 `local` 或自定义通道拥有独立的注册文件与端口 [E: packages/cli/src/services/service-config.ts:52] [E: packages/cli/src/services/service-config.ts:79]。

## Sources

- `package.json`
- `packages/cli/src/commands/handlers/default.ts`
- `packages/cli/src/services/server-connection.ts`
- `packages/cli/src/services/service-config.ts`
- `packages/client/src/service.ts`
- `packages/client/src/service-probe.ts`
- `packages/client/src/service-contender.ts`
- `packages/client/src/service-timing.ts`
- `packages/client/src/effect/service.ts`

## 相关

- [tui.architecture](./architecture.md)
- [tui.sync-store](./sync-store.md)
- [tui.run-scrollback](./run-scrollback.md)
- [tui.cli-rs](./cli-rs.md)
- [spine.boot](../../spine/boot.md)
- [spine.cli-to-session](../../spine/cli-to-session.md)
- [cli.commands](../../surface/cli/commands.md)
- [server.http-server](../server/http-server.md)
- [ref.env-vars](../../reference/env-vars.md)
