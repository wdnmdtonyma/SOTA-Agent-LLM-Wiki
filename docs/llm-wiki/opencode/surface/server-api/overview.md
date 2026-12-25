---
id: server-api.overview
title: Server HTTP API 总览（@opencode/protocol 与 @opencode/server）
kind: surface
tier: T1
v: v2
source:
  - packages/protocol/src/api.ts
  - packages/protocol/src/groups/experimental.ts
  - packages/server/src/api.ts
  - packages/server/src/routes.ts
  - packages/server/src/handlers.ts
  - packages/server/src/auth.ts
  - packages/server/src/pairing.ts
  - packages/server/src/remote-access.ts
  - packages/server/src/cors.ts
  - packages/server/src/event-feed.ts
symbols:
  - makeApi
  - makeDefaultApi
  - Api
  - createRoutes
  - createEmbeddedRoutes
  - handlers
  - ServerAuth
  - ServerPairing
  - RemoteAccess
  - EventFeed
  - isAllowedCorsOrigin
related:
  - server-api.v2-routes
  - server-api.v2-routes-ext
  - server.http-server
  - server.embedded-public-api
  - sdk.overview
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# Server HTTP API 总览（@opencode/protocol 与 @opencode/server）

> OpenCode 2.x 的 HTTP API 以 `effect/http-api` 契约驱动：`@opencode/protocol` 定义 **33** 个顶层 `HttpApiGroup` 槽位（底层横跨 **43** 个 group/endpoint 源文件、**213** 个端点，并自动生成 `/openapi.json`），`@opencode/server` 在 `routes.ts` 中注入 Location/Session/Form 中间件、Basic/Session/FileTicket 认证、远程访问策略、Code Mode 内置路由白名单与 SSE `EventFeed`，对外提供独立服务与嵌入式路由两种装配形态。

## 能回答的问题

- `@opencode/protocol` 与 `@opencode/server` 之间是如何解耦 Core 服务依赖和中间件位置的？
- 独立 `createRoutes` 与嵌入式 `createEmbeddedRoutes` 的认证与覆写边界有何不同？
- 密码、配对码、Session Token、File Ticket 四类认证凭据各自如何签发、校验与吊销？
- `RemoteAccess` 策略、`CorsConfig` 与 Code Mode `opencode://` 内部请求白名单分别保护哪些入口？
- `EventFeed` SSE 事件流如何做类型过滤、容量丢弃保护以及扩展事件（如 `SpaceStore`）注入？

## 1. 契约与实现分层

| 层 | 核心文件 | 职责 |
|---|---|---|
| 协议契约 | `packages/protocol/src/api.ts` | `makeApi` / `makeDefaultApi` 装配 33 个顶层 group，统一挂接 `Authorization` 与 `SchemaErrorMiddleware`；中间件具体实现键由 Server 注入，使 Core 服务标识留在下游 [E: packages/protocol/src/api.ts:147] |
| 实验聚合组 | `packages/protocol/src/groups/experimental.ts` | `ExperimentalGroup`（`server.experimental`）在 `PersistentPtyGroup` 之上聚合 9 个子端点集（`media`、`blob`、`browser-tunnel`、`automation`、`artifact`、`job`、`machine`、`push`、`space`），合计 58 个端点 [E: packages/protocol/src/groups/experimental.ts:13] |
| 中间件键绑定 | `packages/server/src/api.ts` | 向 `makeDefaultApi` 注入 `LocationMiddleware`、`FormLocationMiddleware`（含临时 `sessionID === "global"` MCP elicitation 特例，勿用于常规会话 API）与 `SessionLocationMiddleware` [E: packages/server/src/api.ts:6] |
| 路由与服务图 | `packages/server/src/routes.ts` | 构建 `applicationServices`，挂接 `HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" })`、各中间件、`V1Migration.layer` 以及 `maxParamLength: 512` 的路由器配置 [E: packages/server/src/routes.ts:267] |
| Handler 聚合 | `packages/server/src/handlers.ts` | `Layer.mergeAll` 合并 33 个 Handler Layer（含 `EventHandler.pipe(Layer.provide(EventFeed.layer(SpaceStore.extension)))`） [E: packages/server/src/handlers.ts:38] |

### 中间件位置矩阵

- **全局中间件（所有端点）**：`Authorization`、`SchemaErrorMiddleware`（协议层）、`defectResponseLayer`、`RemoteAccess.layer`（Server 层） [E: packages/protocol/src/api.ts:210]。
- **Location 中间件（`locationMiddleware`）**：挂在 `agent`、`plugin`、`model`、`provider`、`integration`、`websearch`、`usage`、`flag`、`fs`、`command`、`skill`、`rpc`、`shell`、`reference`、`vcs`、`config`、`location`、`mcp`、`form`、`pty` 以及 `permission` 的部分端点。
- **Session / Form Location 中间件**：`session` 组接受 `sessionLocationMiddleware` 与 `formLocationMiddleware`；`permission` 混合使用 `locationMiddleware` 与 `sessionLocationMiddleware` [E: packages/protocol/src/api.ts:83]。
- **独立免 Location 组**：`server`、`debug`、`migration`、`worktree`、`generate`、`voice`、`experimental`、`credential`、`project`、`message`、`event`。

## 2. 认证、配对与访问控制

### 2.1 `ServerAuth`：密码、Session Token 与 File Ticket

- **用户名与密码校验**：固定用户名 `"opencode"`；`equalSecret` 先对双方做 SHA-256 摘要再调用 `timingSafeEqual`，避免时序攻击 [E: packages/server/src/auth.ts:22]。`createEmbeddedRoutes` 传 `Option.none()` 关闭 Basic Auth，由宿主自行控制访问 [E: packages/server/src/routes.ts:159]。
- **配对会话令牌（`issueSession` / `verifySession`）**：使用 `HMAC-SHA256(password, "opencode-session-v1")` 对 `<unixSeconds>` 签名，输出 `<stamp>.<base64urlMac>`，默认 `SESSION_COOKIE_SECONDS = 400 * 24 * 60 * 60`（RFC 6265bis 上限 400 天）。当前 `verifySession` 仅校验签名而不检查过期（签发时保留未来时间戳以兼容回滚到旧版服务端）；轮换服务器密码即刻吊销所有历史会话，令牌可在任何接受密码的入口通用 [E: packages/server/src/auth.ts:54]。
- **单文件票据（`issueFileTicket` / `verifyFileTicket`）**：用于无法携带请求头的媒体 URL；独立派生键 `"opencode-machine-file-v1"` 对 `<expires>\n<path>` 签名，有效期 `FILE_TICKET_TTL_SECONDS = 3600`（1 小时），且强校验未过期 [E: packages/server/src/auth.ts:70]。

### 2.2 `ServerPairing`：一次性配对码

- 基于 `effect` `Cache`（容量 `1_000`，`TTL = 5 minutes`）签发 `randomBytes(16).toString("base64url")` 配对码，通过 `invalidateWhen` 实现一次性原子消费 [E: packages/server/src/pairing.ts:22]。

### 2.3 `RemoteAccess`、`CorsConfig` 与 `internalAllowlist`

- **`RemoteAccess.layer`**：从基础全局配置 Location 读取 `ManagedPolicy` 的 `experimental.server.pair`（资源 `"*"`）规则；若为 `deny`，拒绝所有非回环 peer（非 `127.*`/`::1`/`::ffff:127.*`）及所有经配对令牌访问的请求（HTTP `403` `ForbiddenError`） [E: packages/server/src/remote-access.ts:33]。嵌入式/workerd/Unix Socket 无远端地址时仅靠配对标记拦截。
- **`CorsConfig`**：`isAllowedCorsOrigin` 默认放行无 `Origin`、`http://localhost:*`、`http://127.0.0.1:*`、`oc://renderer`、`tauri://localhost`（含 http/https）、`https://([a-z0-9-]+\.)*opencode.ai` 以及配置项 `opts.cors` 列表；`isAllowedRequestOrigin` 额外放行与 `Host` 同源的请求 [E: packages/server/src/cors.ts:11]。
- **Code Mode `internalAllowlist`**：`routes.ts` 为进程内 `CodeModeApi.Service` 提供 `InternalRequest = true` 直连路由器的 Web Handler（自动附加服务器 Basic 凭据），并依据 `HttpRouter.RouteContext` 实际解析后的 `route.path` 执行 `CodeModeApi.allowsRoute` 与 `canonicalStaticSegments` 校验，防止大小写折叠、尾斜杠、分号或百分号编码绕过白名单 [E: packages/server/src/routes.ts:306]。

## 3. `EventFeed` SSE 事件流

- 监听 `Bus.Service` 全局事件，过滤 `isOpenCodeEvent(event)` 后序列化为 SSE `data: <json>\n\n` [E: packages/server/src/event-feed.ts:43]。
- **有界背压**：每个订阅者分配容量 `SubscriberCapacity = 4_096` 的 `Queue.dropping`；队列满时立即剔除该订阅者并以 `EventFeed.SubscriberOverflow` 终止流，防止慢客户端拖垮服务端内存 [E: packages/server/src/event-feed.ts:101]。
- **单次编码与扩展注入**：同一事件按需序列化一次并广播给匹配 `types` 的订阅者；编码失败会触发 `EventFeed.EncodingError` 关闭所有当前订阅。每个连接分配随机 `stream` UUID 并挂载 `Extension`（目前 `handlers.ts` 接入 `SpaceStore.extension`），扩展事件独立捕获异常且不阻断主流 [E: packages/server/src/event-feed.ts:123]。

## 4. 路由目录拆分

- [V2 HTTP API 路由目录（Part 1：22 组 / 111 端点）](v2-routes.md) (`server-api.v2-routes`)
- [V2 HTTP API 路由目录（Part 2：21 组 / 102 端点）](v2-routes-ext.md) (`server-api.v2-routes-ext`)

## Sources

- `packages/protocol/src/api.ts`
- `packages/protocol/src/groups/experimental.ts`
- `packages/protocol/src/middleware/authorization.ts`
- `packages/protocol/src/middleware/schema-error.ts`
- `packages/server/src/api.ts`
- `packages/server/src/routes.ts`
- `packages/server/src/handlers.ts`
- `packages/server/src/auth.ts`
- `packages/server/src/pairing.ts`
- `packages/server/src/remote-access.ts`
- `packages/server/src/cors.ts`
- `packages/server/src/event-feed.ts`

## 相关

- [V2 路由目录 Part 1](v2-routes.md) (`server-api.v2-routes`)
- [V2 路由目录 Part 2](v2-routes-ext.md) (`server-api.v2-routes-ext`)
- [HTTP Server 运行时](../../subsystems/server/http-server.md) (`server.http-server`)
- [嵌入式 Public API](../../subsystems/server/embedded-public-api.md) (`server.embedded-public-api`)
- [SDK 与 Client 总览](../sdk/overview.md) (`sdk.overview`)
