---
id: server.http-server
title: HTTP Server 装配、鉴权、配对与路由中间件
kind: subsystem
tier: T2
v: v2
source:
  - packages/server/src/api.ts
  - packages/server/src/routes.ts
  - packages/server/src/handlers.ts
  - packages/server/src/fetch.ts
  - packages/server/src/process.ts
  - packages/server/src/auth.ts
  - packages/server/src/pairing.ts
  - packages/server/src/remote-access.ts
  - packages/server/src/media-uri.ts
  - packages/server/src/range.ts
  - packages/server/src/cors.ts
  - packages/server/src/service-status.ts
symbols:
  - Api
  - createRoutes
  - createEmbeddedRoutes
  - handlers
  - ServerFetch
  - ServerProcess
  - ServerAuth
  - ServerPairing
  - RemoteAccess
  - wantsMediaRefs
  - ByteRange
  - CorsConfig
  - isAllowedCorsOrigin
  - isAllowedRequestOrigin
  - Status
related:
  - server-api.overview
  - server-api.v2-routes
  - server-api.v2-routes-ext
  - server.embedded-public-api
  - server.control-plane
  - server.sharing
  - server.observability
  - subsys.tools.codemode
  - spine.boot
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `packages/server` 基于 Effect `HttpApiBuilder` 与 `NodeHttpServer` 装配所有应用服务与 HTTP/WebSocket 路由，既支持独立进程监听（`ServerProcess.start`），也支持无端口的 web-standard `fetch` handler（`ServerFetch.make` / `createEmbeddedRoutes`），并在统一管线中实施 Basic Auth / 签名 Session / 单次文件票据、设备配对、`RemoteAccess` 托管策略拦截、Code Mode 内部路由白名单与 SSE gzip 流压缩。

## 能回答的问题

- `ServerProcess.start()` 与 `ServerFetch.make()` 在启动顺序、就绪状态机（`Status`）与崩溃恢复（`SessionRestart.resumeSuspendedSessions`）上如何分工？
- `createRoutes()` 如何装配 `applicationServiceNodes`、`internalAllowlist`（Code Mode `opencode://` 防绕过门控）与 31+ 路由 handler？
- `ServerAuth` 如何派生和校验 Basic 密码、400 天配对 Session Token 与 1 小时机器文件票据（`FILE_TICKET_TTL_SECONDS`）？
- `dispatch()` 在路由分发前对路径做了哪些安全校验（防 `..` / `;` / `#` / `//host` 规范化绕过）以及哪些 ticket/upgrade 跳过 Basic Auth？
- `RemoteAccess`、`ServerPairing`、`CorsConfig`、`ByteRange`、`wantsMediaRefs` 与 `compressEventStream` 各解决什么问题？

## 职责边界

| 文件 | 角色 / 关键符号 |
|---|---|
| `packages/server/src/api.ts` | 调用 `makeDefaultApi()` 绑定 `LocationMiddleware`、`FormLocationMiddleware`（含 `"global"` MCP elicitation 哨兵）与 `SessionLocationMiddleware` [E: packages/server/src/api.ts:6-11] |
| `packages/server/src/routes.ts` | 声明 `applicationServiceNodes`，提供 `createRoutes()` / `createEmbeddedRoutes()`、标准层替换与 `internalAllowlist` 中间件 [E: packages/server/src/routes.ts:78-167] [E: packages/server/src/routes.ts:306-327] |
| `packages/server/src/handlers.ts` | `Layer.mergeAll` 聚合所有 HTTP handler 组（含注入 `SpaceStore.extension` 的 `EventHandler`）[E: packages/server/src/handlers.ts:38-71] |
| `packages/server/src/fetch.ts` | 无监听 web-standard `(Request) => Promise<Response>` 入口，供 workerd、Bun/Deno 或嵌入宿主使用 [E: packages/server/src/fetch.ts:23-98] |
| `packages/server/src/process.ts` | Node HTTP 监听进程、`/api/event` 显式 gzip、`dispatch()` 预鉴权、启动 `Automation`/`SessionSearchBuild` 与重启连续性 [E: packages/server/src/process.ts:118-245] |
| `packages/server/src/auth.ts` | `ServerAuth`：Basic 密码（`timingSafeEqual` + SHA-256）、签名 Session Token、机器文件票据 [E: packages/server/src/auth.ts:17-103] |
| `packages/server/src/pairing.ts` | `ServerPairing`：5 分钟一次性 `base64url` 配对码（`Cache` 容量 1,000，原子 `invalidateWhen` 消费）[E: packages/server/src/pairing.ts:7-30] |
| `packages/server/src/remote-access.ts` | `RemoteAccess`：读取托管策略 `experimental.server.pair`，拒绝非回环或配对会话请求（403）[E: packages/server/src/remote-access.ts:21-52] |
| `packages/server/src/cors.ts` | 允许 `localhost` / `127.0.0.1` / `oc://renderer` / `tauri://localhost` / `*.opencode.ai` 及自定义 `cors` 列表 [E: packages/server/src/cors.ts:3-32] |
| `packages/server/src/media-uri.ts` | 解析 `x-opencode-capabilities: experimental-media-uri` 决定是否返回 `media:` URI 引用 [E: packages/server/src/media-uri.ts:3-13] |
| `packages/server/src/range.ts` | 解析单段 HTTP `Range: bytes=start-end` 请求头（返回区间、`"unsatisfiable"` 或 `undefined`）[E: packages/server/src/range.ts:4-15] |
| `packages/server/src/service-status.ts` | `starting` → `ready` / `failed` 与 `stopping` 单调状态机 [E: packages/server/src/service-status.ts:5-29] |

## 数据模型与鉴权机制

### 1. `ServerAuth` 三类凭据

- **密码比较**：`equalSecret()` 先对 `actual` 与 `expected` 取 SHA-256 再做 `timingSafeEqual`，消除长度泄露；用户名固定 `"opencode"` [E: packages/server/src/auth.ts:22] [E: packages/server/src/auth.ts:35-47]。
- **配对 Session Token**：格式 `<seconds>.<mac>`，密钥为 `HMAC-SHA256(password, "opencode-session-v1")`，有效期设为 `SESSION_COOKIE_SECONDS = 400 * 24 * 60 * 60`（RFC 6265bis 浏览器上限）；轮换服务器密码自动吊销全部会话 [E: packages/server/src/auth.ts:17] [E: packages/server/src/auth.ts:54-64] [E: packages/server/src/auth.ts:98-103]。
- **机器文件票据（File Ticket）**：格式 `<expires>.<mac>`，使用独立密钥标签 `"opencode-machine-file-v1"` 并绑定 `${expires}\n${path}`，有效期 `FILE_TICKET_TTL_SECONDS = 3600`（1 小时），且与 Session Token 互不可伪造 [E: packages/server/src/auth.ts:18] [E: packages/server/src/auth.ts:70-84]。

### 2. `ServerPairing`

全局服务 `@opencode/ServerPairing` 使用 `Cache.make`（容量 1,000，TTL 5 分钟）；`issue()` 生成 16 字节随机 `base64url` 码，`consume()` 借 `Cache.invalidateWhen` 实现单次原子核销 [E: packages/server/src/pairing.ts:7-30]。

### 3. `Server.Info` 状态响应

服务未就绪期间，`GET /api/info` 仍通过 Basic Auth 后返回 `503`（`starting`/`stopping` 带 `retry-after: 1`）或 `500`（`failed`）；其他路径返回 `{ code: "service_starting" | "service_stopping" | "service_failed" }` [E: packages/server/src/process.ts:303-364]。

## 控制流

### 1. 路由图装配（`createRoutes` / `makeRoutes`）

1. `applicationServiceNodes` 包含 `App`、`CodeModeApi`、`ServerHandoff`、`CodeModeSnapshotFile`、`Database`、`KV`、`Bus`、`PersistentPty`、`Shell.daemonNode`、`EventLogger`、`Job`、`Project`、`Worktree`、`Session`、`SdkPlugins`、`PermissionSaved`、`PtyTicket`、`BrowserTunnelGateway`、`Credential`、`WellKnown`、`ServerPairing`、`SpaceStore`、`LocationServiceMap`、`SessionRestart`、`Automation`、`BlobStore`、`VideoGeneration`、`SessionSearchBuild`、`Workspace`、`Environments`、`Machines`、`Identity`、`FileWatch` 与 Push 全家桶 [E: packages/server/src/routes.ts:78-136]。
2. `standard` 替换集合将 `CodeModeApi.Service` 指向进程内 `internal` router handler（自动附加服务端自己的 Basic 凭据，脚本本身不可见），并透传 `database`、`pty`、`events.persist`、`fs`、`config`、`windows.gitbash` 等配置 [E: packages/server/src/routes.ts:173-235]。
3. 当启用 `options.simulation` 时动态加载 `@opencode/simulation/backend` 并覆盖服务替换层 [E: packages/server/src/routes.ts:241-247]。
4. `HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" })` 挂载全部 handler、位置中间件、`authorizationLayer`、`schemaErrorLayer`、`internalAllowlist`、`defectResponseLayer` 与 `RemoteAccess.layer`；将 `HttpRouter.RouterConfig.maxParamLength` 扩至 `512`（适配超长 MCP server 名路径参数）；配置 `UrlParams.CurrentRedactedNames` 隐藏 URL 查询参数中的凭据与票据 [E: packages/server/src/routes.ts:267-288]。
5. 同时 merge `V1Migration.layer` [E: packages/server/src/routes.ts:294]。

### 2. Code Mode `internalAllowlist` 门控

`internal` web handler 注入 `InternalRequest = true`；`internalAllowlist` 在 `HttpRouter` **完成路径解析之后**才校验 `CodeModeApi.allowsRoute(request.method, route.route.path)` 与 `canonicalStaticSegments()`，从而彻底封堵大小写折叠、重复/尾斜杠、`;`、`%` 解码或 `HEAD → GET` 绕过；外部 HTTP 请求不含 `InternalRequest`，不受影响 [E: packages/server/src/routes.ts:290-327]。

### 3. `ServerProcess.start` 启动与分发

1. 强制要求 `options.password`；若未指定端口则从 `4096` 起递增试探直到 `< 65_535` 绑定空闲端口；设 `keepAliveTimeout = 60_000`、`headersTimeout = 65_000`（避开 Node/Bun 默认 5s 导致的代理链路频繁断开）[E: packages/server/src/process.ts:122-127] [E: packages/server/src/process.ts:249-271]。
2. 外层中间件顺序（由内到外）：`transform` → `RequestSite.middleware`（跨站 403）→ `compressEventStream` → `etagMiddleware` → `HttpMiddleware.compression()` → `HttpMiddleware.cors()` [E: packages/server/src/process.ts:151-164]。
3. `compressEventStream`：因 `/api/event` 带 `Cache-Control: no-transform` 会跳过通用压缩中间件，此处仅在客户端**显式** `Accept-Encoding: gzip`（`q > 0`）时手动经 `gzip` 流压缩并保留 `no-transform` 与 `Vary: Accept-Encoding` [E: packages/server/src/process.ts:88-112]。
4. `dispatch()` 预路由校验：用 `rawRequestURL()` 拒绝含 `;`、`#`、`\`、`//host` 或 `.`/`..`/`%2e` 段的请求；放行配对连接 URL 与已签发票据 URL（PTY / persistent PTY / client MCP / machine file / browser tunnel upgrade / machines 开启时的 machine link upgrade），其余全部强制 `authorizedRequest` [E: packages/server/src/process.ts:290-333]。
5. 应用层在 `withoutParentSpan` 下构建（防止进程生命周期内所有请求挂在同一个 startup trace 下），随后启动 `SessionRestart.resumeSuspendedSessions`（若带 `lifecycle`）、`Automation.Service.run`、`SessionSearchBuild.Service.run` 以及将本服务监听端口登记进 `BrowserTunnelGateway.addReservedLocalPort` [E: packages/server/src/process.ts:190-215]。

### 4. `ServerFetch.make`（无端口嵌入）

1. `build()` 在调用方 `Scope` 内**立即**（eager）构建完整路由图（避免 workerd 首请求中断导致 Effect layer 建设死锁）[E: packages/server/src/fetch.ts:48-50] [E: packages/server/src/fetch.ts:48-50]。
2. `serve()` 在返回的 scope 中启动 `resumeSuspendedSessions` 并输出经 `RequestSite` / `etag` / `cors` 包裹的 web handler [E: packages/server/src/fetch.ts:57-72]。

## 设计动机与权衡

- **先监听再构建应用层**：`ServerProcess.start()` 先绑定端口并以 `Status = starting` 响应 `/api/info`，让 CLI 或守护管理器在数据库迁移/插件加载期间即可感知服务存活而非连接被拒 [E: packages/server/src/process.ts:127-166]。
- **预置 `applicationScope` 与 `closeAllConnections`**：退出时先切换 `stopping`、清空路由引用并强制关闭长连接，防止 SSE/WebSocket 阻塞进程退出 [E: packages/server/src/process.ts:179-184]。
- **托管策略 `RemoteAccess` 同时拦截非回环与配对会话**：即使流量经隧道从回环网卡进入，只要携带配对 Session Token 仍会被拦截返回 403 [E: packages/server/src/remote-access.ts:33-46]。

## Gotchas

- `createEmbeddedRoutes()` 不设 Basic 密码，嵌入方必须自行负责访问控制 [E: packages/server/src/routes.ts:146-156]。
- `FormLocationMiddleware` 中仍保留 `sessionID === "global"` 的 MCP elicitation 临时哨兵，严禁将其用于普通会话 API [E: packages/server/src/api.ts:10]。
- `dispatch()` 在 `machines` flag 开启之前把 machine link 升级视为未知路由返回 401 [E: packages/server/src/process.ts:313-314]。
- `ServerAuth.verifySession()` 当前仅校验 HMAC 签名与格式，并未拒绝过期时间戳（保留未来时间戳格式仅为兼容回滚到旧版本）[E: packages/server/src/auth.ts:54-64]。

## Sources

- `packages/server/src/api.ts`
- `packages/server/src/routes.ts`
- `packages/server/src/handlers.ts`
- `packages/server/src/fetch.ts`
- `packages/server/src/process.ts`
- `packages/server/src/auth.ts`
- `packages/server/src/pairing.ts`
- `packages/server/src/remote-access.ts`
- `packages/server/src/media-uri.ts`
- `packages/server/src/range.ts`
- `packages/server/src/cors.ts`
- `packages/server/src/service-status.ts`

## 相关

- [Server API 概览](../../surface/server-api/overview.md)
- [v2 路由表](../../surface/server-api/v2-routes.md)
- [v2 扩展路由表](../../surface/server-api/v2-routes-ext.md)
- [Embedded Public API](embedded-public-api.md)
- [Control Plane & Workerd](control-plane.md)
- [Space Sync Store](sharing.md)
- [Observability](observability.md)
- [Code Mode](../tools/codemode.md)
- [启动流程](../../spine/boot.md)
