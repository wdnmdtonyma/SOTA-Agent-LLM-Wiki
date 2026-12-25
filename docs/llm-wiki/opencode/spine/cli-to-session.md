---
id: spine.cli-to-session
title: 从 CLI / TUI 到 Location 与 Session
kind: flow
tier: T0
v: v2
source:
  - packages/cli/src/commands/handlers/default.ts
  - packages/cli/src/commands/handlers/run.ts
  - packages/cli/src/run/run.ts
  - packages/cli/src/run/noninteractive.ts
  - packages/client/src/effect/client.ts
  - packages/protocol/src/api.ts
  - packages/protocol/src/groups/session.ts
  - packages/server/src/api.ts
  - packages/server/src/routes.ts
  - packages/server/src/handlers/session.ts
  - packages/server/src/middleware/session-location.ts
  - packages/core/src/location-services.ts
  - packages/core/src/instance.ts
symbols: [OpenCode, Api, SessionHandler, SessionLocationMiddleware, buildLocationServiceMap, Instance]
related:
  - spine.boot
  - spine.v2-overview
  - cli.run
  - server-api.overview
  - sdk.overview
  - persistence.project-instance-location
  - server.http-server
  - tui.runtime-hosting
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.6.7 的所有客户端入口（TUI、`opencode run`、桌面端、SDK）均不直接调用 `packages/core`；它们统一经由 `@opencode/client`（Promise 或 Effect API）向 `@opencode/server` 的 `HttpApi` 发起带 Basic Auth 的 HTTP + SSE 请求，服务端再通过 `SessionLocationMiddleware` 或 `Instance.provide` 将请求路由到按 `Location.Ref` 懒加载并缓存的 `Instance` 服务图与全局 `Session.Service`。

## 能回答的问题

1. 默认交互式 TUI（`opencode`）与非交互式 `opencode run` 在连接服务端和创建客户端时有何区别？
2. `@opencode/client` 如何复用 SSE 事件流（`SharedEvents`）并暴露生成的 `HttpApi` 方法？
3. `@opencode/protocol` 与 `@opencode/server` 的中间件（`Authorization`、`SchemaErrorMiddleware`、`LocationMiddleware`、`SessionLocationMiddleware`）如何分层？
4. `SessionLocationMiddleware` 与 `LocationServiceMap` 怎样把一个 `sessionID` 解析为对应目录的 Location 服务图？
5. 为什么 `server` 端对冷 Location 从不等待插件激活，而把等待职责交给客户端？

## CLI → Client → Server → Location/Session 流程图

```mermaid
sequenceDiagram
  autonumber
  participant CLI as CLI Handler (default / run)
  participant Conn as ServerConnection.resolve
  participant Client as @opencode/client (OpenCode.make)
  participant HTTP as @opencode/server (dispatch + HttpApi)
  participant MW as SessionLocationMiddleware
  participant Loc as LocationServiceMap / Instance
  participant Ses as Session.Service (全局)

  CLI->>Conn: 解析 --server / --standalone / managed
  Conn-->>CLI: endpoint { url, auth }
  CLI->>Client: OpenCode.make({ baseUrl, headers })
  Client->>HTTP: GET /api/event (SSE, SharedEvents)
  HTTP-->>Client: server.connected + 后续公开事件
  Client->>HTTP: POST /api/session/:sessionID/prompt
  HTTP->>HTTP: Authorization + SchemaErrorMiddleware
  alt 需 Location 作用域的 Session 路由
    HTTP->>MW: 按 route.params.sessionID 查 Session
    MW->>Loc: instances.provide(session)
    Loc-->>MW: 缓存或懒构建 Instance.Services
  end
  HTTP->>Ses: SessionHandler -> session.prompt(...)
  Ses-->>HTTP: 返回已入箱记录 (不等模型结束)
  HTTP-->>Client: HTTP 200 { data: SessionInbox.User }
```

## 端到端编号步骤

1. **CLI 入口选择连接模式**：
   - 默认 TUI 入口（`packages/cli/src/commands/handlers/default.ts`）：解析可选目录参数并 `chdir`，通过 `ServerConnection.resolve({ mismatch: "replace" })` 获取服务端端点 [E: packages/cli/src/commands/handlers/default.ts:52]；检查 `--session` 是否已存在（不存在则记为 `newSessionID`）[E: packages/cli/src/commands/handlers/default.ts:69]；启动后台 `Updater` 定时检查，随后动态导入 `@opencode/tui` 并传入 `endpoint`、`service`（`reconnect`/`restart`）、`config` 与 `updater` 回调 [E: packages/cli/src/commands/handlers/default.ts:111]。
   - 非交互式 `opencode run`（`packages/cli/src/commands/handlers/run.ts`）：调用 `ServerConnection.resolve({ autostart: false })`——复用已在运行的后台服务，否则起私有 standalone 进程而不留下后台守护进程 [E: packages/cli/src/commands/handlers/run.ts:10]。随后在 `packages/cli/src/run/run.ts` 用 `noTimeoutFetch` 创建 `OpenCode.make` 客户端（绕开 Bun 5 分钟请求超时）[E: packages/cli/src/run/run.ts:81]，并经 `resolveSessionTarget` 定位或新建目标 Session（支持 `--worktree`、`--continue`、`--session`、`--fork`）[E: packages/cli/src/run/run.ts:98]。
2. **订阅全局 SSE 事件流**：`runNonInteractivePrompt` 先订阅 `client.event.subscribe` 并等待首条帧（`server.connected`），确保提示词入箱前事件流已就绪 [E: packages/cli/src/run/noninteractive.ts:73]。在 Effect 客户端侧，`OpenCode.make`（`packages/client/src/effect/client.ts`）通过 `SharedEvents.make` 把单一底层 `/api/event` SSE 流复用到多个类型过滤订阅者，同时保留 `EventFailure` 原始 typed error/defect [E: packages/client/src/effect/client.ts:35]。
3. **发送 HttpApi 请求**：以提交提示词为例，客户端调用 `POST /api/session/:sessionID/prompt` [E: packages/protocol/src/groups/session.ts:384]。所有路由由 `@opencode/protocol/api` 的 `makeApiFromGroup` 统一注册，全局挂载 `Authorization` 与 `SchemaErrorMiddleware` [E: packages/protocol/src/api.ts:210] [E: packages/protocol/src/api.ts:211]；需要工作区/目录上下文的路由组（如 `AgentGroup`、`ModelGroup`、`ProviderGroup`、`FileSystemGroup`、`CommandGroup`、`SkillGroup`、`ShellGroup` 等）与 `makeFormGroup` 挂 `locationMiddleware` [E: packages/protocol/src/api.ts:171] [E: packages/protocol/src/api.ts:183]，`makeSessionGroup` 挂 `sessionLocationMiddleware` 与 `formLocationMiddleware`（后者用于会话内表单端点）[E: packages/protocol/src/api.ts:173]，`makePermissionGroup` 挂 `locationMiddleware` 与 `sessionLocationMiddleware` [E: packages/protocol/src/api.ts:184]。
4. **前置鉴权与 URL 安全检查**（`packages/server/src/process.ts`）：请求先经过 `rawRequestURL` 检查，拒绝 `..`、`%2e`/`%2E` 编码点段、`//host`、`;`、`#`、`\` 等可能导致 FindMyWay 与 WHATWG URL 解析不一致的路径 [E: packages/server/src/process.ts:327]；再校验 Basic Auth（放行带一次性 ticket 的 PTY/MCP/machine 文件下载、pairing connect 以及启用时的 machine link upgrade）[E: packages/server/src/process.ts:282]；若服务尚未 `ready`，`GET /api/info` 走 `infoResponse`（`starting`/`stopping` 返回 `503` + `retry-after: 1`，`failed` 返回 `500`）[E: packages/server/src/process.ts:336]，其余鉴权请求由 `unavailable` 返回 `503`（`service_starting` / `service_stopping` / `service_failed`）[E: packages/server/src/process.ts:298] [E: packages/server/src/process.ts:352]。
5. **注入 Location 中间件与错误映射**（`packages/server/src/api.ts`、`packages/server/src/middleware/session-location.ts`）：`packages/server/src/api.ts` 把具体的 `LocationMiddleware`、`FormLocationMiddleware` 和 `SessionLocationMiddleware` 传给 `makeDefaultApi` [E: packages/server/src/api.ts:6]。`SessionLocationMiddleware` 从 `route.params.sessionID` 读取 Session 记录后，调用 `instances.provide(session)` 把该 Session 所属 `Location.Ref` 的服务集合注入请求 Fiber [E: packages/server/src/middleware/session-location.ts:25] [E: packages/server/src/middleware/session-location.ts:26]。
6. **Location 服务图懒构建与永久缓存**（`packages/core/src/location-services.ts`、`packages/core/src/instance.ts`）：`buildLocationServiceMap` 底层使用 Effect `LayerMap.make`（`idleTimeToLive: Duration.infinity`），健康实例一直缓存直到被显式 `invalidate` 或 `reload` [E: packages/core/src/location-services.ts:171]。首次进入某个 `Location.Ref` 时，先构建 Stage 1 共享全局节点，再调用 `Instance.layer(ref, { host })` 编译包含 `Agent`、`ModelResolver`、`PluginSupervisor`、`Tool`、`Permission`、`Mcp`、`SessionContext`、`SessionRunnerLLM`、`SessionCompaction`、`Vcs`、`LocationWatcher` 等在内的完整 Location 节点图 [E: packages/core/src/instance.ts:69]。目录不存在会返回 `FileSystem.DirectoryNotFoundError`，其余启动失败提升为 defect [E: packages/core/src/instance.ts:138]。
7. **SessionHandler 委派至全局 `Session.Service`**：`SessionHandler`（`packages/server/src/handlers/session.ts`）从请求上下文取全局 `Session.Service`、`SessionTransfer.Service`、`InstructionEntry.Service` 与 `Instance.Service`，把每个 HTTP 动作映射为域方法调用并转换错误标签 [E: packages/server/src/handlers/session.ts:52] [E: packages/server/src/handlers/session.ts:351]。需要 `Instance` 的读端点（如 `session.contextUsage`、`session.contextRaw`）通过 `withLiveLocation` 仅在目标 Location 已活时才挂载它，避免为只读查询触发冷启动 [E: packages/server/src/handlers/session.ts:68]。
8. **Code Mode 内部回环路由**：当服务端内嵌的 Code Mode 脚本请求 `opencode://` 时，走 `packages/server/src/routes.ts` 注入的 `CodeModeApi.Service`，直接在内存调用 `HttpRouter.asHttpEffect()` 并附带 `InternalRequest = true` 与服务端凭据 [E: packages/server/src/routes.ts:179]；`internalAllowlist` 中间件基于已解析的 `route.route.path` 与规范化静态段校验 `CodeModeApi.allowsRoute`，防止 URL 变形绕过白名单 [E: packages/server/src/routes.ts:306]。

## 关键决策点

- **异步插件加载契约**：HTTP 路由处理器绝不调用 `Plugin.awaitActivation`，列表接口在冷 Location 上可能返回空集或部分数据，调用未加载的模型/provider 直接返回 not-found；等待由客户端负责（长驻客户端监听 `*.updated`，一次性客户端如 CLI/ACP/SDK 自行轮询等待）[E: AGENTS.md:221]。
- **`FormLocationMiddleware` 的隔离**：`sessionID === "global"` 的临时哨兵仅用于 MCP elicitation，严禁扩展到常规 Session API [E: packages/server/src/api.ts:10]。
- **热重载安全驱逐**：`LocationServiceMap.invalidate` 先从路由表摘除并触发 `lifecycle.shutdown`，正在执行中的 Step 继续持有已借用的图直至边界结束；若 30 秒后仍有持有者则打告警日志，避免无声泄漏 [E: packages/core/src/location-services.ts:29] [E: packages/core/src/location-services.ts:187]。

## 深入阅读

- 启动与服务选举：[boot.md](./boot.md)
- Session Core 架构：[v2-overview.md](./v2-overview.md)
- `opencode run` 子命令：[run.md](../surface/cli/run.md)
- Server API 总览：[overview.md](../surface/server-api/overview.md)
- SDK 总览：[overview.md](../surface/sdk/overview.md)
- Project / Instance / Location 生命周期：[project-instance-location.md](../subsystems/persistence/project-instance-location.md)
- HTTP Server 子系统：[http-server.md](../subsystems/server/http-server.md)
- TUI 运行时托管：[runtime-hosting.md](../subsystems/tui/runtime-hosting.md)

## Sources

- `packages/cli/src/commands/handlers/default.ts`
- `packages/cli/src/commands/handlers/run.ts`
- `packages/cli/src/run/run.ts`
- `packages/cli/src/run/noninteractive.ts`
- `packages/client/src/effect/client.ts`
- `packages/protocol/src/api.ts`
- `packages/protocol/src/groups/session.ts`
- `packages/server/src/api.ts`
- `packages/server/src/routes.ts`
- `packages/server/src/handlers/session.ts`
- `packages/server/src/middleware/session-location.ts`
- `packages/server/src/process.ts`
- `packages/core/src/location-services.ts`
- `packages/core/src/instance.ts`
- `AGENTS.md`

## 相关

- [boot.md](./boot.md)
- [v2-overview.md](./v2-overview.md)
- [run.md](../surface/cli/run.md)
- [overview.md](../surface/server-api/overview.md)
- [overview.md](../surface/sdk/overview.md)
- [project-instance-location.md](../subsystems/persistence/project-instance-location.md)
- [http-server.md](../subsystems/server/http-server.md)
- [runtime-hosting.md](../subsystems/tui/runtime-hosting.md)
