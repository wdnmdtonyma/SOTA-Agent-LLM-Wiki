---
id: server.embedded-public-api
title: Embedded Public API（@opencode/sdk）
kind: subsystem
tier: T2
v: v2
source:
  - packages/sdk/src/opencode.ts
  - packages/sdk/src/tool.ts
  - packages/sdk/src/workerd.ts
  - packages/sdk/src/effect/index.ts
  - packages/sdk/src/effect/opencode.ts
  - packages/sdk/src/effect/tool.ts
  - packages/sdk/src/effect/workerd.ts
  - packages/sdk/src/environment/index.ts
  - packages/sdk/src/environment/effect.ts
  - packages/sdk/src/internal/host.ts
symbols:
  - OpenCode
  - OpenCodeWorkerd
  - EmbeddedHost
  - WorkspaceProvider
  - EnvironmentDriver
  - EnvironmentFiles
  - WorkerTransport
related:
  - sdk.overview
  - sdk.surface
  - server.http-server
  - server.control-plane
  - execution.machines-environments
  - server.plugin-system
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `@opencode/sdk`（`packages/sdk/src/`）是 OpenCode 2.x 的进程内嵌入宿主，通过 `EmbeddedHost.create()` 在独立 `ManagedRuntime` 中构建完整服务端路由图（默认 `:memory:` SQLite 或传入 `WorkerdProfile`），并以进程内 `fetch` 传输向 Promise 与 Effect 两套 API 暴露类型化的 `OpenCodeClient`、直连 `Session`/`Workspace` 方法、动态插件注册和远程 `Environment` 驱动原语。

## 能回答的问题

- Promise 版（`packages/sdk/src/opencode.ts`）与 Effect 版（`packages/sdk/src/effect/opencode.ts`）接口有哪些核心差异？
- `EmbeddedHost.create()` 的启动顺序为何必须“先注册 `plugins`，再调用 `serve()` 恢复挂起会话，最后启动 `Automation.Service.run`”？
- `OpenCodeWorkerd.create()` 如何同时暴露 `OpenCode.Interface`、`fetch()`、`alarm()` 与 Durable Object WebSocket Hibernation 回调？
- `packages/sdk/src/environment/` 导出了哪些远程工作区与环境驱动构建原语？
- `instances` 选项如何在同一 `Location` 下按会话切分插件配置？

## 职责边界

| 入口 / 模块 | 面向受众 / 角色 | 关键符号 |
|---|---|---|
| `packages/sdk/src/opencode.ts` | Promise 版嵌入入口（含 `close()` 与 `Symbol.asyncDispose`） | `OpenCode.create`, `CreateOptions`, `InstanceOptions`, `Interface` [E: packages/sdk/src/opencode.ts:15-41] |
| `packages/sdk/src/effect/opencode.ts` | Effect 版嵌入入口（直连进程内 `sessions.{create,get,move}`、`workspace.*`、`Service`、`layer`） | `OpenCode.create`, `Service`, `layer`, `Interface` [E: packages/sdk/src/effect/opencode.ts:23-62] |
| `packages/sdk/src/effect/index.ts` | Effect 聚合导出（含 `EnvironmentDriver`、`EnvironmentFiles`、`Identity`、`WorkerClient`、`WorkspaceDriver`、`contracts`） | 聚合 re-export [E: packages/sdk/src/effect/index.ts:1-11] |
| `packages/sdk/src/workerd.ts` / `effect/workerd.ts` | Cloudflare Durable Object 嵌入入口（Promise 与 Effect） | `OpenCodeWorkerd.create`, `Hibernation`, `Interface`, `layer` [E: packages/sdk/src/workerd.ts:29-81] [E: packages/sdk/src/effect/workerd.ts:31-73] |
| `packages/sdk/src/tool.ts` / `effect/tool.ts` | 极薄工具类型与错误重导出 | `Error`, `RegistrationError`, `Context`, `Info` [E: packages/sdk/src/tool.ts:1-2] [E: packages/sdk/src/effect/tool.ts:1-2] |
| `packages/sdk/src/environment/{index,effect}.ts` | Promise 与 Effect 双栈环境/工作区驱动导出 | `WorkspaceProvider`, `EnvironmentDriver`, `EnvironmentFiles`, `WorkerTransport` [E: packages/sdk/src/environment/index.ts:1-17] [E: packages/sdk/src/environment/effect.ts:1-5] |
| `packages/sdk/src/internal/host.ts` | 共享宿主内核，编排 `ManagedRuntime`、覆盖层、插件注册、恢复与 `OwnedFetch` | `EmbeddedHost.create`, `Profile`, `RequestHandler` [E: packages/sdk/src/internal/host.ts:53-112] |

## 数据模型与接口形态

### 1. Promise vs Effect 接口差异

- **共同点**：均基于 `@opencode/client` 的 `OpenCodeClient`（`sessions`、`events` 取代已弃用单数别名 `session`/`event`），支持将 `plugin` 作为可调用函数直接注册内存态插件 [E: packages/sdk/src/opencode.ts:28-36] [E: packages/sdk/src/effect/opencode.ts:23-41]。
- **Effect 独有**：`sessions.create` / `sessions.get` / `sessions.move` 直接绕过 HTTP 走进程内 `Session.Service`；额外暴露 `workspace.{create, attach, provision, destroy, suspendIdle}` 与 `workspaceProviders` 配置选项 [E: packages/sdk/src/effect/opencode.ts:28-41] [E: packages/sdk/src/effect/workerd.ts:20]。
- **Promise 独有**：提供 `close()` 与 `[Symbol.asyncDispose]` 释放 `ManagedRuntime` [E: packages/sdk/src/opencode.ts:36-37]。

### 2. `InstanceOptions` 会话级实例分片

`instances` 允许调用方按会话字段计算分片键 `key(session)`（严禁在此初始化插件），并在缓存未命中或宿主重启时通过 `configure(key)` 重建插件集合 [E: packages/sdk/src/opencode.ts:15-19] [E: packages/sdk/src/internal/host.ts:66-70]。

### 3. `OpenCodeWorkerd.Interface` 扩展

在 `OpenCode.Interface` 基础上合并：
- `fetch(request)`: 将外部请求转发至 Durable Object 的 `Workerd` 路由与 machine-link 升级 handler（而内部 SDK 调用经 `withPassword()` 自动注入 Basic 密码）[E: packages/sdk/src/workerd.ts:38] [E: packages/sdk/src/internal/host.ts:104] [E: packages/sdk/src/internal/host.ts:117-127]。
- `alarm()`: 调用 `workspace.suspendIdle()` 挂起空闲远程工作区 [E: packages/sdk/src/workerd.ts:38] [E: packages/sdk/src/workerd.ts:79-81]。
- `Hibernation`: `webSocketMessage` / `webSocketClose` / `webSocketError` 三个同步转发函数（传入 `state: ctx` 时要求每个 `ctx` 最多创建一个活实例）[E: packages/sdk/src/workerd.ts:29] [E: packages/sdk/src/effect/workerd.ts:31]。

## 控制流（`EmbeddedHost.create`）

1. **构建覆盖层**：若传入 `instances` 则替换为 `SdkInstances.node(selector)`；合入 `embed.overrides` 与 `workspaceProviders` 注册的 `WorkspaceDriver.registryNode` [E: packages/sdk/src/internal/host.ts:66-70]。
2. **生成路由层**：若有 `embed.profile`（如 `WorkerdProfile.make`）调用 `profile.routes(overrides)`，否则调用 `createEmbeddedRoutes()`，默认 `app.name = "sdk"`、`database.path = ":memory:"` [E: packages/sdk/src/internal/host.ts:71-80]。
3. **隔离运行时**：使用 `ManagedRuntime.make(Layer.effectContext(ServerFetch.build(...)))` 在独立根 fiber 构建，绝不继承调用方的 `Context`、时钟或父 trace span [E: packages/sdk/src/internal/host.ts:82]。
4. **先注册插件再恢复**：先逐个执行 `sdkPlugins.register(plugin)`，再在 `runtime.scope` 内执行 `profile.serve(services)` 或 `ServerFetch.serve(services)`（保证挂起会话恢复时所有插件已就位）[E: packages/sdk/src/internal/host.ts:88-91]。
5. **启动调度器与封装传输**：`runtime.runFork(Automation.Service.run)` 后台启动自动化调度；用 `OwnedFetch.make(served, runtime.dispose)` 将关闭生命周期绑定到 `transport.close`；出错时 `Effect.onError(() => runtime.disposeEffect)` 自动清理 [E: packages/sdk/src/internal/host.ts:95-110]。

## 设计动机与权衡

- **独立 `ManagedRuntime` 隔离**：嵌入式宿主可能被多个测试或业务服务并行实例化，隔离运行时避免父作用域的服务/Logger/Trace 污染应用图 [E: packages/sdk/src/internal/host.ts:66-82]。
- **进程内 `fetch` 复用 HTTP 协议契约**：大部分 SDK 方法直接复用 `@opencode/client` 发往进程内 handler，保证与远端 HTTP 服务行为零漂移；仅高频/低开销方法（Effect 版 `sessions.{create,get,move}`）走直连 [E: packages/sdk/src/effect/opencode.ts:28-31] [E: packages/sdk/src/internal/host.ts:104]。
- **内部 `embed.profile` 钩子**：`EffectSdk.create` 上的两参重载与 `EmbedOptions` 已标 `@deprecated`，统一收敛到 `OpenCodeWorkerd.create` [E: packages/sdk/src/effect/opencode.ts:19] [E: packages/sdk/src/effect/opencode.ts:46-52]。

## Gotchas

- `EmbeddedHost.create` 中 `cors` 与 `simulation` 选项均已标 `@deprecated`（嵌入式宿主不直接服务浏览器；`cors` 仅影响 WebSocket Origin 检查）[E: packages/sdk/src/internal/host.ts:33-35]。
- 在 Durable Object 中传入 `state` 启用 WebSocket Hibernation 时，若为同一个 `ctx` 创建了第二个 `OpenCodeWorkerd` 实例，会遗弃首个实例持有的 machine link [E: packages/sdk/src/workerd.ts:29]。
- `packages/sdk/src/opencode.ts` 的 `session` / `event` 单数属性已标 `@deprecated`，后续小版本移除，新代码应使用 `sessions` / `events` [E: packages/sdk/src/opencode.ts:30-34]。

## Sources

- `packages/sdk/src/opencode.ts`
- `packages/sdk/src/tool.ts`
- `packages/sdk/src/workerd.ts`
- `packages/sdk/src/effect/index.ts`
- `packages/sdk/src/effect/opencode.ts`
- `packages/sdk/src/effect/tool.ts`
- `packages/sdk/src/effect/workerd.ts`
- `packages/sdk/src/environment/index.ts`
- `packages/sdk/src/environment/effect.ts`
- `packages/sdk/src/internal/host.ts`

## 相关

- [SDK 概览](../../surface/sdk/overview.md)
- [SDK Surface 目录](../../surface/sdk/surface.md)
- [HTTP Server](http-server.md)
- [Control Plane & Workerd](control-plane.md)
- [Machines & Environments](../execution/machines-environments.md)
- [Plugin System](plugin-system.md)
