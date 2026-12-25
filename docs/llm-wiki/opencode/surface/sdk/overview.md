---
id: sdk.overview
title: SDK、Client 与 HttpApi Codegen 总览
kind: surface
tier: T1
v: v2
source:
  - packages/sdk/package.json
  - packages/sdk/src/index.ts
  - packages/sdk/src/opencode.ts
  - packages/sdk/src/tool.ts
  - packages/sdk/src/workerd.ts
  - packages/sdk/src/contracts.ts
  - packages/sdk/src/effect/index.ts
  - packages/sdk/src/effect/opencode.ts
  - packages/sdk/src/effect/tool.ts
  - packages/sdk/src/effect/workerd.ts
  - packages/sdk/src/environment/index.ts
  - packages/sdk/src/environment/effect.ts
  - packages/client/package.json
  - packages/client/src/promise/index.ts
  - packages/client/src/promise/client.ts
  - packages/client/src/effect/index.ts
  - packages/client/src/effect/client.ts
  - packages/client/src/solid/index.ts
  - packages/protocol/src/client.ts
  - packages/httpapi-codegen/src/index.ts
symbols:
  - OpenCode
  - OpenCodeWorkerd
  - ClientApi
  - clientNamespace
  - deprecatedClientPaths
  - promiseOmitEndpoints
  - effectOmitEndpoints
  - compile
related:
  - sdk.surface
  - server-api.overview
  - server-api.v2-routes
  - server.embedded-public-api
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# SDK、Client 与 HttpApi Codegen 总览

> OpenCode 2.x 的程序化接入层由三部分组成：`@opencode/httpapi-codegen` 将 `@opencode/protocol` 的 `ClientApi` 编译为强类型客户端（含 Promise、Effect 及 Rust `cli-rs` 产物）；`@opencode/client` 提供网络客户端（`.`/`./promise`、`./effect`、`./solid`、`./service`、`./mcp` 等子路径，并复用 `SharedEvents` 与 `RpcClient`）；`@opencode/sdk` 则通过进程内 Fetch 嵌入完整 Core 运行时，并额外暴露 `./workerd`（Cloudflare Durable Object）与 `./environment` 远程执行驱动。

## 能回答的问题

- `@opencode/sdk`、`@opencode/client` 与 `@opencode/httpapi-codegen` 三者的职责边界和依赖方向是什么？
- 为什么实验性路由在生成客户端中被自动嵌套到 `client.experimental.*` 命名空间下？
- `@opencode/client` 的 Promise 与 Effect 客户端各自省略了哪些协议端点？原因是什么？
- `@opencode/sdk` 的标准进程内入口与 `workerd` Durable Object 入口有何差异？

## 1. 三包职责与生成流水线

```mermaid
flowchart LR
  P["@opencode/protocol\n(ClientApi / 213 endpoints)"] --> CG["@opencode/httpapi-codegen\n(compile + emit*)"]
  CG --> CP["@opencode/client/promise\n(208 canonical methods)"]
  CG --> CE["@opencode/client/effect\n(203 canonical methods)"]
  CG --> RS["packages/cli-rs\n(generated Rust api/types)"]
  CP --> CS["@opencode/client/solid\n(createData / connection / pty)"]
  CP --> SP["@opencode/sdk\n(in-process fetch + plugin)"]
  CE --> SE["@opencode/sdk/effect\n(Effect + workspace API)"]
  SP --> SW["@opencode/sdk/workerd\n(Durable Object fetch/alarm/hibernation)"]
```

- **`@opencode/httpapi-codegen`**：导出 `compile(api, options)`，通过 `HttpApi.reflect` 遍历每个端点并校验单一 success/payload schema、`requiredForClient` 中间件与命名空间合法性，随后由 `emitPromise` / `emitEffectImported` / `emitEffectShape` 输出客户端代码与 `.httpapi-codegen.json` 清单 [E: packages/httpapi-codegen/src/index.ts:116]。
- **`@opencode/protocol/src/client.ts`**：定义 `ClientApi`（使用客户端侧 `LocationMiddleware` 与 `SessionLocationMiddleware` 占位类型，不依赖 Core/Server），并声明三张关键映射表 [E: packages/protocol/src/client.ts:28]：
  - `groupNames`：把 33 个 `server.*` group ID 映射为简洁的客户端属性名（例如 `server.fs` → `file`） [E: packages/protocol/src/client.ts:36]。
  - `clientNamespace`：按 URL 前缀判定（`path === "/api/experimental"` 或以 `"/api/experimental/"` 开头），将实验端点统一嵌套进 `client.experimental.*` [E: packages/protocol/src/client.ts:75]。
  - `deprecatedClientPaths`：冻结的 **26** 条历史顶层别名，保证旧调用方迁移前继续可用 [E: packages/protocol/src/client.ts:80]。
- **代码生成校验**：`packages/client/package.json` 的 `generate` 脚本同时运行 TS 客户端生成和 `../cli-rs` 的 `generate:api`，`check:generated` 通过 `git diff --exit-code` 校验两端生成物同步 [E: packages/client/package.json:21]。

## 2. `@opencode/client` 子路径导出

`packages/client/package.json` 暴露 9 个子路径 [E: packages/client/package.json:18]：

- `.` / `./promise`：默认 Promise 客户端，`OpenCode.make(options)` 在生成的 `raw` 客户端上叠加 `SharedEvents.make`（复用单一 SSE 连接分发事件）与 `makeRpc`（RPC 调用 + 事件协同） [E: packages/client/src/promise/client.ts:10]。
- `./promise/api`、`./service`：Promise API 类型与服务连接/探测辅助。
- `./effect`：Effect 客户端，`OpenCode.make(options)` 通过 `CurrentHeaders` `Context.Reference` 为 RPC 注入按次请求头，并在 `SharedEvents` 异步迭代器中用 `EventFailure` 无损保留 Effect `Cause` 里的类型化错误与缺陷 [E: packages/client/src/effect/client.ts:17]。
- `./effect/api`、`./effect/service`：Effect API 类型与 `Service.headers` 等辅助。
- `./solid`：SolidJS 响应式状态层，导出 `data`（`createData`）、`connection`（`createClientConnection`）、`pty`（`createPersistentPtyClient`）、`retention`（`createSessionRetention`）和 `usage`（`lastAssistantWithUsage`） [E: packages/client/src/solid/index.ts:1]。
- `./mcp`：MCP 客户端辅助入口。

## 3. `@opencode/sdk` 子路径导出

`packages/sdk/package.json` 暴露 6 个子路径 [E: packages/sdk/package.json:12]：

| 子路径 | 核心导出 | 说明 |
|---|---|---|
| `.` | `OpenCode`, `Tool`, `ClientError`, `OpenCodeEvent` 及 `@opencode/schema/*` 契约 | Promise 嵌入式 SDK；`OpenCode.create()` 返回 `OpenCodeClient` 的扩展：`sessions` / `events`（保留已弃用 `session` / `event` 别名）、可同时作函数注册插件的 `plugin`、`close()` 及 `[Symbol.asyncDispose]()` [E: packages/sdk/src/opencode.ts:28] |
| `./effect` | `OpenCode`, `Tool`, `EnvironmentDriver`, `EnvironmentFiles`, `Identity`, `WorkerClient`, `WorkspaceDriver`, 契约 | Effect 嵌入式 SDK；`sessions.{create,get,move}` 直连进程内 `Session.Interface`，并新增 `workspace.{create,attach,provision,destroy,suspendIdle}` 与 `OpenCode.Service` / `layer` [E: packages/sdk/src/effect/opencode.ts:28] |
| `./workerd` | `OpenCodeWorkerd` | Cloudflare Durable Object Promise 入口；在 `OpenCode.Interface` 上叠加 WebSocket Hibernation（`webSocketMessage`/`webSocketClose`/`webSocketError`）、`fetch(request)` 与 `alarm()`（挂起空闲远程 workspace） [E: packages/sdk/src/workerd.ts:31] |
| `./workerd/effect` | `OpenCodeWorkerd`（`create`、`layer`） | Durable Object 的 Effect 版本，`alarm` 为 `Effect.Effect<void>`，保留 `workspaceProviders` 注入 [E: packages/sdk/src/effect/workerd.ts:34] |
| `./environment` | `WorkspaceProvider`, `EnvironmentDriver`, `WorkerTransport` 及相关类型 | Promise 版远程环境/Worker 传输抽象 [E: packages/sdk/src/environment/index.ts:1] |
| `./environment/effect` | `WorkspaceProvider`, `EnvironmentDriver`, `EnvironmentFiles`, `WorkerTransport`, `HostIdentity` | Effect 版远程环境/Worker 传输抽象 [E: packages/sdk/src/environment/effect.ts:1] |

## 4. Promise 与 Effect 端点省略差异

- **`promiseOmitEndpoints`（5 项）**：`pty.connect`、`persistentPty.connect`、`mcp.client`、`machine.link`（均为 WebSocket 升级端点）与 `generate.textLegacy` → **213 - 5 = 208** 个规范方法 [E: packages/protocol/src/client.ts:109]。
- **`effectOmitEndpoints`（10 项）**：在上述 5 项基础上额外省略 `fs.read`、`fs.write`、`media.get`、`artifacts.view`、`skill.file`（二进制/通配流式读写端点） → **213 - 10 = 203** 个规范方法 [E: packages/protocol/src/client.ts:116]。

## Sources

- `packages/sdk/package.json`
- `packages/sdk/src/index.ts`
- `packages/sdk/src/opencode.ts`
- `packages/sdk/src/tool.ts`
- `packages/sdk/src/workerd.ts`
- `packages/sdk/src/contracts.ts`
- `packages/sdk/src/effect/index.ts`
- `packages/sdk/src/effect/opencode.ts`
- `packages/sdk/src/effect/tool.ts`
- `packages/sdk/src/effect/workerd.ts`
- `packages/sdk/src/environment/index.ts`
- `packages/sdk/src/environment/effect.ts`
- `packages/client/package.json`
- `packages/client/src/promise/index.ts`
- `packages/client/src/promise/client.ts`
- `packages/client/src/effect/index.ts`
- `packages/client/src/effect/client.ts`
- `packages/client/src/solid/index.ts`
- `packages/client/script/generate.ts`
- `packages/protocol/src/client.ts`
- `packages/httpapi-codegen/src/index.ts`

## 相关

- [SDK 与 Client 方法面目录](surface.md) (`sdk.surface`)
- [Server HTTP API 总览](../server-api/overview.md) (`server-api.overview`)
- [V2 HTTP API 路由目录 Part 1](../server-api/v2-routes.md) (`server-api.v2-routes`)
- [嵌入式 Public API](../../subsystems/server/embedded-public-api.md) (`server.embedded-public-api`)
