---
id: cli.lildax-framework
title: CLI 框架与后台服务托管（effect/cli + services + server-process）
kind: surface
tier: T1
v: v2
source:
  - packages/cli/src/index.ts
  - packages/cli/src/framework/spec.ts
  - packages/cli/src/framework/runtime.ts
  - packages/cli/src/framework/flag.ts
  - packages/cli/src/server-process.ts
  - packages/cli/src/shutdown-deadline.ts
  - packages/cli/src/services/server-connection.ts
  - packages/cli/src/services/service-config.ts
  - packages/cli/src/services/service-registration.ts
  - packages/cli/src/services/standalone.ts
  - packages/cli/src/services/service-urls.ts
  - packages/cli/src/services/web-ui.ts
  - packages/cli/src/services/remote-tunnel.ts
  - packages/cli/src/services/port-owner.ts
  - packages/cli/src/services/retained-image.ts
  - packages/cli/src/services/updater.ts
  - packages/cli/src/services/updater-action.ts
  - packages/cli/src/services/update-preflight.tsx
  - packages/cli/src/services/plugin-startup.ts
symbols: [Spec.make, Runtime.handlers, Runtime.run, CliFlag.optionalValue, ServerProcess.run, ShutdownDeadline.install, ServerConnection.resolve, ServiceConfig.Info, ServiceRegistration.register, Standalone.start, WebUi.handler, RemoteTunnel.run]
related: [cli.commands, cli.run, spine.boot, spine.cli-to-session, server.http-server, ref.env-vars]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点沿用历史 ID `cli.lildax-framework`，但 OpenCode 2.6.7 中已不存在 `lildax` 依赖；`packages/cli/src/framework/` 现为基于 `effect/cli` 的极简声明式包装层（`Spec`、`Runtime`、`CliFlag`），配合 `packages/cli/src/services/`、`server-process.ts` 与 `shutdown-deadline.ts` 完成命令懒加载、后台托管服务、stdio 独立子进程、Web UI 嵌入与有界退出。

## 能回答的问题

- CLI 命令树如何声明，如何通过 `Runtime.handlers` 实现按需动态 `import()`？
- 为什么 `packages/cli/src/index.ts` 启动时要合并 `NO_PROXY`/`no_proxy` 并对 `service set` 参数脱敏？
- `ServerConnection.resolve` 在 `--server`、`--standalone` 与托管后台服务之间如何路由？
- `opencode serve` 的三种模式（`default`、`service`、`stdio`）有什么差异，注册文件与端口冲突如何处理？
- `ShutdownDeadline.install` 如何防止卡死的 Effect finalizer 无限挂住退出？

## `packages/cli/src/framework/` 包装层

| 模块 | 核心导出 | 职责 |
|---|---|---|
| `spec.ts` | `Spec.make` | 封装 `effect/cli` 的 `Command.make`，统一挂载描述、全局 flag、`Command.unlisted`（隐藏命令）与多别名（首个用原生 `Command.withAlias`，其余复制为同级 sibling node） [E: packages/cli/src/framework/spec.ts:27] [E: packages/cli/src/framework/spec.ts:42] |
| `runtime.ts` | `Runtime.handler` / `Runtime.handlers` / `Runtime.run` | 用嵌套对象将 `Spec` 树映射到懒加载 `() => import(...)`；根命令挂载全局 `PrintLogs` flag，命中后设置 `process.env.OPENCODE_PRINT_LOGS = "1"` 再动态加载 handler 模块 [E: packages/cli/src/framework/runtime.ts:53] [E: packages/cli/src/framework/runtime.ts:80] [E: packages/cli/src/framework/runtime.ts:94] |
| `flag.ts` | `CliFlag.optionalValue` | 实现类似 `git --color[=when]` 的可选值 flag：`--name` / `--name=` 解析为 `true`，`--name=value` 解析为字符串，不吞掉后续位置参数 [E: packages/cli/src/framework/flag.ts:5] |

## CLI 进程入口与启动守护（`index.ts`）

`packages/cli/src/index.ts` 在运行 `Runtime.run(Commands, Handlers, ...)` 前执行以下关键初始化：

1. **回环代理豁免**：合并 `NO_PROXY`、`no_proxy` 与 `127.0.0.1,localhost,::1`，同时写回大小写两个环境变量（Bun 只要看到小写 `no_proxy` 就会忽略大写） [E: packages/cli/src/index.ts:24]。
2. **清除父终端令牌**：删除 `OSC7577_TOKEN`，防止泄露到后台服务或子 shell [E: packages/cli/src/index.ts:36]。
3. **插件运行时与 SSH Askpass**：调用 `ensurePluginRuntime()`；若设置 `OPENCODE_SSH_ASKPASS_PORT`，直接进入 `ssh-askpass` 流程并退出 [E: packages/cli/src/index.ts:38] [E: packages/cli/src/index.ts:40]。
4. **日志脱敏**：定位参数中的 `service set`，在 `service set <key> <value>` 或 `service set env <name> <value>` 之后的位置全部替换为 `<redacted>` [E: packages/cli/src/index.ts:49]。
5. **诊断与退出码**：安装 `Heap.listen`、`CpuProfile.listen` 与 `ShutdownDeadline.install()`，记录 `SIGTERM` 以便在退出时将中断码 `130` 修正为 `143`，并等待 `stdout`/`stderr` flush 后退出 [E: packages/cli/src/index.ts:119] [E: packages/cli/src/index.ts:124] [E: packages/cli/src/index.ts:193]。

## `server-process.ts`：三种服务端模式

`ServerProcess.run` 通过动态导入 `@opencode/server/process` 启动 HTTP API 服务，支持 `default`、`service`、`stdio` 三种模式 [E: packages/cli/src/server-process.ts:21] [E: packages/cli/src/server-process.ts:84]：

- **`default`（前台）**：默认监听 `127.0.0.1` 随机/指定端口；未设环境密码时自动生成 32 字节 random base64url 密码并在 stdout 打印 `server password <password>`；永久等待 `Effect.never` [E: packages/cli/src/server-process.ts:70] [E: packages/cli/src/server-process.ts:227] [E: packages/cli/src/server-process.ts:238]。
- **`service`（后台托管）**：启动时尝试 `chdir(global.home)`；读取 `ServiceConfig`（默认端口：主流 channel 为 `0xC0DE`、local 为 `0xC0DF`，Windows 下大于等于 `0x8000` 时映射到 `0x7000 | (port & 0xfff)` 避开 Hyper-V/WSL 保留端口段）[E: packages/cli/src/server-process.ts:63] [E: packages/cli/src/services/service-config.ts:69] [E: packages/cli/src/services/service-config.ts:79]。遇到 `EADDRINUSE` 会在 15 秒窗口内探测已有 incumbent 或用 `PortOwner.describe`/`reserved` 诊断占用进程与 Windows 保留段 [E: packages/cli/src/server-process.ts:174] [E: packages/cli/src/server-process.ts:194]。通过 `ServiceRegistration.register` 以 `0o600` 原子写入注册 JSON，并每 5 秒自检归属权，失权即主动 shutdown [E: packages/cli/src/services/service-registration.ts:40] [E: packages/cli/src/services/service-registration.ts:71]。若启用 `config.remote`，还会启动 `RemoteTunnel.run` 暴露路由 [E: packages/cli/src/server-process.ts:227]。
- **`stdio`（私有租约）**：向 stdout 输出单行 JSON `{"url":"..."}`，启动后立即删除进程环境中的 `OPENCODE_PASSWORD`/`OPENCODE_SERVER_PASSWORD` 避免泄露给工具，并监听 stdin EOF 作为租约结束信号触发关闭 [E: packages/cli/src/server-process.ts:88] [E: packages/cli/src/server-process.ts:237] [E: packages/cli/src/server-process.ts:249]。

此外，`ServerProcess` 在启动前消费并清理 `OPENCODE_PTY_HANDOFF` 以支持重启期间持久终端接力，并在 Windows 自管安装下通过 `RetainedImage.retain` 保留硬链接使升级器可以替换运行中的二进制文件 [E: packages/cli/src/server-process.ts:49] [E: packages/cli/src/server-process.ts:83]。

## `shutdown-deadline.ts`：有界关闭

`ShutdownDeadline.install` 限制 `SIGTERM`/`SIGINT` 引发的 teardown 时间（默认值取自 `@opencode/client/effect/service` 的 `shutdownDeadline`），超时后打印 `Teardown.pending()` 中卡住的 `LayerNode` 标签与耗时，等待 `shutdownLogFlush` 后强制 `process.exit(1)`；关闭期间再次收到信号会立即打印并退出 [E: packages/cli/src/shutdown-deadline.ts:6] [E: packages/cli/src/shutdown-deadline.ts:21] [E: packages/cli/src/shutdown-deadline.ts:35]。当 stdin 或 stdout 是 TTY 时，还会将 `SIGHUP` 转发为 `SIGTERM` 以便终端关闭时仍执行清理（守护进程无 TTY 时不挂载，避免覆盖 `nohup`） [E: packages/cli/src/shutdown-deadline.ts:45]。

## `packages/cli/src/services/` 服务模块总览

| 文件 | 核心作用 |
|---|---|
| `server-connection.ts` | 统一解析连接目标：互斥检查 `--server` 与 `--standalone` → `--server` 走 `server.info()` 校验版本告警 → `--standalone` 或 `service.disabled` 调 `Standalone.start()` → 托管服务支持 `mismatch: "replace" \| "ignore" \| "error"` 与 `autostart: false` [E: packages/cli/src/services/server-connection.ts:27] [E: packages/cli/src/services/server-connection.ts:31] [E: packages/cli/src/services/server-connection.ts:49] [E: packages/cli/src/services/server-connection.ts:89] |
| `standalone.ts` | 通过 `ChildProcessSpawner` 拉起 `self serve --stdio --port 0`，注入随机 `OPENCODE_PASSWORD`，通过 stdout 首行 JSON 获知监听 URL 并持续 drain 防止 `EPIPE` [E: packages/cli/src/services/standalone.ts:17] [E: packages/cli/src/services/standalone.ts:42] |
| `service-config.ts` | 读写 `service.json`（含 `disabled`、`remote`、`remoteAccepted`、`hostname`、`port`、`password`、`cors`、`env`）及 channel 端口/注册文件名迁移 [E: packages/cli/src/services/service-config.ts:16] [E: packages/cli/src/services/service-config.ts:41] |
| `service-registration.ts` | 注册文件原子写（`0o600`）、Windows EPERM 重试与 5s 周期归属权守卫 [E: packages/cli/src/services/service-registration.ts:40] |
| `service-urls.ts` | `parseServerURL`（拒绝凭据/query/fragment）与 `inferServerURL`（裸 host 对回环补 `http://`，远端补 `https://` 防明文发送密码） [E: packages/cli/src/services/service-urls.ts:4] [E: packages/cli/src/services/service-urls.ts:14] |
| `web-ui.ts` | 在 API 认证前拦截非 `/api`、`/auth/`、`/openapi.json` 请求并返回内置 Rune Web 静态资产（支持 Brotli 透传、ETag `304` 与严格 CSP，包含 `'wasm-unsafe-eval'`、`worker-src blob:` 与 `media-src blob:`） [E: packages/cli/src/services/web-ui.ts:22] [E: packages/cli/src/services/web-ui.ts:52] [E: packages/cli/src/services/web-ui.ts:180] |
| `remote-tunnel.ts` | 基于 `@opentunnel/client/effect` 为 `config.remote.route` 保持随机子域隧道，非致命错误指数退避（1s→30s） [E: packages/cli/src/services/remote-tunnel.ts:15] [E: packages/cli/src/services/remote-tunnel.ts:37] |
| `port-owner.ts` | 跨平台（`lsof`+`ps` / `netstat`+`tasklist`+`netsh excludedportrange`）定位端口占用者与 Windows 保留段 [E: packages/cli/src/services/port-owner.ts:9] [E: packages/cli/src/services/port-owner.ts:33] |
| `retained-image.ts` | Windows 运行中二进制文件硬链接保留与过期清理，防止更新器卡死 [E: packages/cli/src/services/retained-image.ts:15] |
| `updater.ts` / `updater-action.ts` / `update-preflight.tsx` | 支持 8 种安装方式（`curl`/`npm`/`pnpm`/`bun`/`yarn`/`vp`/`brew`/`winget`）的版本检查、semver 判定与服务替换期间的 OpenTUI 过渡界面 [E: packages/cli/src/services/updater.ts:14] [E: packages/cli/src/services/updater-action.ts:8] [E: packages/cli/src/services/update-preflight.tsx:25] |
| `plugin-startup.ts` | `waitForPlugins` 轮询 `client.plugin.list`（每 25ms，上限 5s），供一次性 CLI 命令等待冷启动 Location 激活完成 [E: packages/cli/src/services/plugin-startup.ts:6] |

## Sources

- `packages/cli/src/index.ts`
- `packages/cli/src/framework/spec.ts`
- `packages/cli/src/framework/runtime.ts`
- `packages/cli/src/framework/flag.ts`
- `packages/cli/src/server-process.ts`
- `packages/cli/src/shutdown-deadline.ts`
- `packages/cli/src/services/server-connection.ts`
- `packages/cli/src/services/service-config.ts`
- `packages/cli/src/services/service-registration.ts`
- `packages/cli/src/services/standalone.ts`
- `packages/cli/src/services/service-urls.ts`
- `packages/cli/src/services/web-ui.ts`
- `packages/cli/src/services/remote-tunnel.ts`
- `packages/cli/src/services/port-owner.ts`
- `packages/cli/src/services/retained-image.ts`
- `packages/cli/src/services/updater.ts`
- `packages/cli/src/services/updater-action.ts`
- `packages/cli/src/services/update-preflight.tsx`
- `packages/cli/src/services/plugin-startup.ts`

## 相关

- [cli.commands](./commands.md) — 完整 CLI 子命令与参数目录
- [cli.run](./run.md) — `run` 非交互执行与 `mini` 终端前端
- [spine.boot](../../spine/boot.md) — 系统启动总览
- [spine.cli-to-session](../../spine/cli-to-session.md) — 从 CLI 命令到会话执行的端到端链路
- [server.http-server](../../subsystems/server/http-server.md) — `@opencode/server/process` HTTP 服务实现
- [ref.env-vars](../../reference/env-vars.md) — `OPENCODE_*` 环境变量参考
