---
id: spine.boot
title: CLI 启动、后台服务选举与 Effect 运行时引导
kind: flow
tier: T0
v: v2
source:
  - packages/cli/src/index.ts
  - packages/cli/src/server-process.ts
  - packages/cli/src/services/server-connection.ts
  - packages/cli/src/services/service-registration.ts
  - packages/client/src/effect/service.ts
  - packages/core/src/effect/app-node-builder.ts
  - packages/core/src/effect/app-node-platform.ts
  - packages/server/src/process.ts
  - packages/server/src/routes.ts
  - packages/process-daemon/src/main.rs
symbols: [ServerProcess, ServerConnection, ServiceRegistration, Service, AppNodeBuilder, createRoutes]
related:
  - spine.overview
  - spine.cli-to-session
  - cli.lildax-framework
  - cli.commands
  - server.http-server
  - peripheral.process-daemon
  - persistence.database
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.6.7 的 CLI 入口在完成本地代理豁免、插件运行时预备和日志脱敏后，通过 `ServerConnection.resolve` 连接显式 `--server`、拉起 `--standalone` 私有服务，或经由 `Service.ensure` 竞争选举唯一的受管后台服务；服务端在 Effect `LayerNode` 两阶段图上绑定 HTTP、注册文件、`SessionRestart` 恢复及 `opencode-pty` 持久终端守护进程。

## 能回答的问题

1. `packages/cli/src/index.ts` 在命令分发前做了哪些进程级初始化与安全脱敏？
2. 受管后台服务（`serve --service`）如何在多客户端并发启动时选出唯一胜出者？
3. 服务注册文件（registration file）如何被原子写入、轮询自检并在被替代时优雅退出？
4. `AppNodeBuilder.build` 与 `buildLocationServiceMap` 的两阶段全局/Location 图如何工作？
5. `ServerProcess.start` 启动时怎样处理 `SessionRestart`、PTY handoff 与 `opencode-pty` 守护进程？

## 启动与服务选举流程图

```mermaid
flowchart TD
  Entry["packages/cli/src/index.ts<br/>合并 NO_PROXY/no_proxy + delete OSC7577_TOKEN"]
  Askpass{"OPENCODE_SSH_ASKPASS_PORT?"}
  AskpassRun["ssh-askpass 模式退出"]
  Dispatch["Runtime.run(Commands, Handlers)<br/>(懒加载各子命令 handler)"]
  Resolve["ServerConnection.resolve()"]
  Explicit["--server URL<br/>校验 /api/info 版本并警告"]
  Standalone["--standalone 或 service.disabled<br/>拉起私有进程"]
  Ensure["Service.ensure()<br/>读注册文件 → probe /api/info"]
  Contend["contenderPool 拉起 opencode serve --service"]
  Bind["ServerProcess.start()<br/>绑定端口 + Status=starting"]
  Register["ServiceRegistration.register()<br/>0600 原子 rename + 5s 自检"]
  Build["createRoutes() → AppNodeBuilder.build()<br/>编译全局 LayerNode + 懒加载 Stage 1"]
  Ready["安装 SessionRestart + Automation + SearchBuild<br/>Status=ready"]
  Pty["packages/process-daemon (opencode-pty)<br/>独立管理持久 PTY 与 restart handoff"]

  Entry --> Askpass
  Askpass -- 是 --> AskpassRun
  Askpass -- 否 --> Dispatch
  Dispatch --> Resolve
  Resolve -- "--server" --> Explicit
  Resolve -- "--standalone" --> Standalone
  Resolve -- "managed" --> Ensure
  Ensure -- "未发现或版本不匹配" --> Contend
  Contend --> Bind
  Bind --> Register
  Bind --> Build
  Build --> Ready
  Build -. "PersistentPty.node" .-> Pty
```

## 端到端编号步骤

1. **进程入口与环境卫生**（`packages/cli/src/index.ts`）：启动时先把 `127.0.0.1,localhost,::1` 并入同时生效的 `NO_PROXY` 与 `no_proxy`，避免本地服务请求绕道代理 [E: packages/cli/src/index.ts:24]；立即清除 `OSC7577_TOKEN` 防止终端恢复令牌泄露给子进程 [E: packages/cli/src/index.ts:36]。调用 `ensurePluginRuntime()` 初始化插件运行时 [E: packages/cli/src/index.ts:38]，若存在 `OPENCODE_SSH_ASKPASS_PORT` 则直接走 askpass 辅助进程路径 [E: packages/cli/src/index.ts:40]。
2. **日志脱敏与命令懒分发**（`packages/cli/src/index.ts`）：对 `service set <key> <value>` 和 `service set env <name> <value>` 参数进行 `<redacted>` 脱敏 [E: packages/cli/src/index.ts:52]。`Handlers` 表对每个子命令采用动态 `import()` 懒加载（如 `$`、`run`、`serve`、`service.*`、`acp`、`api` 等）[E: packages/cli/src/index.ts:54]，随后安装 `Heap`、`CpuProfile`、`ShutdownDeadline` 监听及 `SIGTERM`（映射退出码 `143`）[E: packages/cli/src/index.ts:119]，再挂载 `Config.layer`、`Updater.layer`、`Global/AppProcess/Npm/EffectFlock` 与 `Observability.layer` [E: packages/cli/src/index.ts:168]。
3. **连接策略决议**（`ServerConnection.resolve@packages/cli/src/services/server-connection.ts`）：禁止同时传 `--server` 与 `--standalone` [E: packages/cli/src/services/server-connection.ts:33]。显式 `--server` 会请求 `client.server.info` 检查版本并在不一致时只告警继续 [E: packages/cli/src/services/server-connection.ts:47]；`--standalone` 或 `disabled === true` 时直接拉起私有服务端 [E: packages/cli/src/services/server-connection.ts:51]；`autostart === false`（如 `opencode run`）先 `Service.discover`，未找到则改用私有服务端 [E: packages/cli/src/services/server-connection.ts:57]；否则经 `resolveManaged` 依据 `mismatch`（`replace` / `ignore` / `error`）执行发现或 `Service.ensure` [E: packages/cli/src/services/server-connection.ts:89]。
4. **后台服务竞争选举**（`Service.ensure@packages/client/src/effect/service.ts`）：以注册文件（包含 `id`、`version`、`url`、`pid`、`password`）[E: packages/client/src/effect/service.ts:142] 为唯一发现契约。循环读取注册文件并探测 `/api/info`：若连续 3 次超时则清理 PTY handoff、发送 `SIGTERM`/`SIGKILL` 并立即招募新 contender [E: packages/client/src/effect/service.ts:80]；若发现健康且版本匹配的实例则完成 handoff 并复用；若版本不匹配且允许替换则执行 `stop({ pty: decision.pty })` 后重新选举 [E: packages/client/src/effect/service.ts:98]；若无可用服务，通过 `contenderPool` 拉起 `opencode serve --service` [E: packages/client/src/effect/service.ts:60]。
5. **服务进程启动与端口竞争**（`ServerProcess.run@packages/cli/src/server-process.ts`）：读取并立即删除 `OPENCODE_PTY_HANDOFF` 环境变量以免工具继承 [E: packages/cli/src/server-process.ts:49]。`service` 模式下先 `chdir(global.home)`，检查目标 URL 上是否已有兼容 incumbent [E: packages/cli/src/server-process.ts:64]，注入 `ServiceConfig.processEnv(config.env)`，然后动态导入 `@opencode/server/process` 的 `start` [E: packages/cli/src/server-process.ts:85]。若绑定遇 `EADDRINUSE`，在 15 秒窗口内以 100 ms 轮询检查 incumbent 是否接管并重试绑定 `launch`，否则通过 `PortOwner` 诊断占用进程或 Windows 保留端口范围 [E: packages/cli/src/server-process.ts:184]。
6. **原子注册与租约自检**（`ServiceRegistration.register@packages/cli/src/services/service-registration.ts`）：将 JSON 信息写入临时文件（权限 `0o600`）后重试 `rename` 原子覆盖目标注册文件 [E: packages/cli/src/services/service-registration.ts:41]；同时 fork 一个后台协程每 `5 seconds` 校验文件内容是否仍与自身 `id/version/url/pid/password` 完全一致，一旦被其他进程替换或损坏即记录告警并触发 `options.shutdown` 自退 [E: packages/cli/src/services/service-registration.ts:71]。
7. **HTTP 监听与路由构建**（`ServerProcess.start@packages/server/src/process.ts`）：先绑定 TCP socket（未指定端口时从 `4096` 递增尝试，设置 `keepAliveTimeout = 60_000`、`headersTimeout = 65_000`）[E: packages/server/src/process.ts:248]，此时 `GET /api/info` 仍可携带鉴权走 `infoResponse` 返回 `{ version, pid, urls, paths: { tmp } }`（`starting`/`stopping` 为 `503` + `retry-after: 1`，`failed` 为 `500`）[E: packages/server/src/process.ts:336]，其余鉴权请求则由 `unavailable` 返回 `503`（`service_starting` / `service_stopping` / `service_failed`）[E: packages/server/src/process.ts:352]。随后在独立的 `applicationScope`（去除启动 parent span，避免全进程请求挂在一条长 trace 下）内调用 `createRoutes()` [E: packages/server/src/process.ts:190]。
8. **Effect `LayerNode` 图与 AI/HTTP 平台层**：`createRoutes` 在 `packages/server/src/routes.ts` 将 `Database`、`Bus`、`PersistentPty`、`Shell.daemonNode`、`Session`、`LocationServiceMap`、`SessionRestart`、`Automation`、`SessionSearchBuild`、`Machines` 等全局节点交给 `AppNodeBuilder.build` [E: packages/server/src/routes.ts:78]。`AppNodeBuilder.build` 注入默认 `Instance.Service` selector 与 `buildLocationServiceMap` [E: packages/core/src/effect/app-node-builder.ts:14]。AI 请求经由 `aiHttpClient`（关闭 Bun 5 分钟默认 fetch 超时并支持 `AI.CurrentTls` 客户端证书）提供给 `AI.layer` [E: packages/core/src/effect/app-node-platform.ts:12] [E: packages/core/src/effect/app-node-platform.ts:61] [E: packages/core/src/effect/app-node-platform.ts:76]。
9. **恢复与守护后台任务**：路由就绪后，受管服务（存在 `lifecycle`）会执行 `installRestartContinuity` 在后台 fork `SessionRestart.Service.resumeSuspendedSessions` [E: packages/server/src/process.ts:202] [E: packages/server/src/process.ts:373]；所有服务进程均会启动 `Automation.Service.run` 与 `SessionSearchBuild.Service.run` [E: packages/server/src/process.ts:205] [E: packages/server/src/process.ts:207]。最后把路由器写入 `application` Ref 并调用 `status.ready` [E: packages/server/src/process.ts:216]。
10. **持久终端守护进程**：`PersistentPty.node` 与 `Shell.daemonNode` 排在 `Session` 之前注册（因 finalizer 按 LIFO 逆序释放），确保服务关闭时中断的 shell/job 仍能联系到 `packages/process-daemon` 的 `opencode-pty` 进程执行停止或 handoff [E: packages/server/src/routes.ts:91]。

## 关键决策点

- **为什么受管服务与 CLI 显式 `--server` 版本策略不同**：TUI 默认入口传 `mismatch: "replace"` 自动替换旧版后台服务 [E: packages/cli/src/commands/handlers/default.ts:52]；而 `dev:live` 或显式 `--server` 只打印版本不一致警告并继续，以免开发工作树意外杀掉正在运行的共享服务 [E: AGENTS.md:10] [E: packages/cli/src/services/server-connection.ts:47]。
- **为什么 `boot` 剥离启动 span 且延后切 `ready`**：剥离启动 span 防止所有后续 HTTP 请求和 Session 步骤挂在一个进程级 trace 之下；先 listen 再构建路由使客户端在 `starting`/`stopping` 期间能即时收到 `503` + `retry-after: 1` 而非连接拒绝。
- **为什么 Stage 1 全局服务懒构建**：`buildLocationServiceMap` 只在首次打开某个 Location 时构建仅 Location 需要的全局节点（`globalScope`），从未打开 Location 的宿主进程无需支付这部分初始化开销 [E: packages/core/src/location-services.ts:273]。

## 深入阅读

- Monorepo 全景：[overview.md](./overview.md)
- CLI 到 Session 的请求流转：[cli-to-session.md](./cli-to-session.md)
- CLI 命令框架：[lildax-framework.md](../surface/cli/lildax-framework.md)、[commands.md](../surface/cli/commands.md)
- HTTP 服务器与中间件：[http-server.md](../subsystems/server/http-server.md)
- 持久终端守护进程：[process-daemon.md](../subsystems/peripheral/process-daemon.md)
- 数据库与迁移：[database.md](../subsystems/persistence/database.md)

## Sources

- `packages/cli/src/index.ts`
- `packages/cli/src/server-process.ts`
- `packages/cli/src/services/server-connection.ts`
- `packages/cli/src/services/service-registration.ts`
- `packages/cli/src/commands/handlers/default.ts`
- `packages/client/src/effect/service.ts`
- `packages/core/src/effect/app-node-builder.ts`
- `packages/core/src/effect/app-node-platform.ts`
- `packages/core/src/location-services.ts`
- `packages/server/src/process.ts`
- `packages/server/src/routes.ts`
- `packages/process-daemon/src/main.rs`
- `AGENTS.md`

## 相关

- [overview.md](./overview.md)
- [cli-to-session.md](./cli-to-session.md)
- [lildax-framework.md](../surface/cli/lildax-framework.md)
- [commands.md](../surface/cli/commands.md)
- [http-server.md](../subsystems/server/http-server.md)
- [process-daemon.md](../subsystems/peripheral/process-daemon.md)
- [database.md](../subsystems/persistence/database.md)
