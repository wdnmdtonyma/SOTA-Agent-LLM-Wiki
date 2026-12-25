---
id: sdk.surface
title: SDK 与 Client 方法面目录
kind: catalog
tier: T1
v: v2
source:
  - packages/client/src/promise/generated/client.ts
  - packages/client/src/effect/generated/client.ts
  - packages/protocol/src/client.ts
  - packages/client/src/solid/connection.ts
  - packages/client/src/solid/data.ts
  - packages/client/src/solid/pty.ts
  - packages/client/src/solid/retention.ts
  - packages/client/src/solid/usage.ts
  - packages/sdk/src/opencode.ts
  - packages/sdk/src/effect/opencode.ts
  - packages/sdk/src/workerd.ts
  - packages/sdk/src/effect/workerd.ts
symbols:
  - OpenCodeClient
  - createData
  - createClientConnection
  - createPersistentPtyClient
  - createSessionRetention
  - lastAssistantWithUsage
related:
  - sdk.overview
  - server-api.v2-routes
  - server-api.v2-routes-ext
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# SDK 与 Client 方法面目录

> 本页完整列出 `@opencode/client` 生成的 **208** 个 Promise 规范方法（Effect 客户端为 **203** 个，省略 5 个二进制/通配端点）、**26** 条历史兼容别名、`@opencode/client/solid` 的响应式工具函数，以及 `@opencode/sdk`（`opencode`、`tool`、`environment`、`workerd`）在客户端方法面之上叠加的宿主方法。

## 能回答的问题

- `@opencode/client` 的每个命名空间（稳定与 `experimental.*`）下究竟有哪些具体方法？
- 哪些方法属于 `deprecatedClientPaths` 历史别名，应迁移到哪条新路径？
- `@opencode/client/solid` 提供了哪些状态同步、连接保活、持久化终端帧编解码与缓存淘汰原语？
- `@opencode/sdk`（Promise / Effect / Workerd）各自扩展了哪些进程内方法？

## 1. `@opencode/client` 稳定命名空间（27 个，111 个规范方法）

注：`packages/client/src/promise/generated/client.ts` 由 `@opencode/httpapi-codegen` 自动生成 [E: packages/client/src/promise/generated/client.ts:434]；Effect 客户端在所有稳定命名空间中与下表一致（仅额外省略 `experimental.file.write`、`file.read`、`experimental.media.get`、`experimental.artifacts.view`、`experimental.skill.file`）。

| 命名空间 | 方法数 | 方法列表 | Effect 差异 |
|---|---:|---|---|
| `agent` | 2 | `list`, `get` | 同 |
| `command` | 1 | `list` | 同 |
| `config` | 2 | `get`, `shells` | 同 |
| `credential` | 5 | `list`, `create`, `update`, `activate`, `remove` | 同 |
| `debug` | 3 | `heapDump`, `location.list`, `location.evict` | 同 |
| `event` | 1 | `subscribe`（经 `SharedEvents` 复用连接） | 同 |
| `file` | 3 | `read`, `list`, `find` | 省略 `file.read` [E: packages/protocol/src/client.ts:116] |
| `form` | 1 | `list` | 同 |
| `integration` | 11 | `list`, `get`, `connect.key`, `connect.external`, `oauth.connect`, `oauth.status`, `oauth.complete`, `oauth.cancel`, `command.connect`, `command.status`, `command.cancel` | 同 |
| `location` | 2 | `get`, `reload` | 同 |
| `mcp` | 2 | `list`, `resource.catalog` | 同 |
| `message` | 1 | `list` | 同 |
| `model` | 2 | `list`, `default` | 同 |
| `permission` | 8 | `request.list`, `saved.list`, `saved.update`, `saved.remove`, `create`, `list`, `get`, `reply` | 同 |
| `plugin` | 4 | `list`, `gui`, `check`, `update` | 同 |
| `project` | 2 | `list`, `update` | 同 |
| `provider` | 2 | `list`, `get` | 同 |
| `pty` | 6 | `list`, `create`, `get`, `update`, `remove`, `connect.token` | 同 |
| `reference` | 1 | `list` | 同 |
| `rpc` | 1 | `call`（且 `client.rpc` 叠加 `makeRpc`/`RpcClientRuntime` 动态代理） | 同 |
| `server` | 3 | `info`, `pair`, `connect` | 同 |
| `session` | 34 | `list`, `create`, `active`, `get`, `remove`, `fork`, `switchAgent`, `switchModel`, `update`, `move`, `prompt`, `command`, `synthetic`, `shell`, `compact`, `revert.stage`, `revert.clear`, `revert.commit`, `context`, `diff`, `inbox.list`, `inbox.cancel`, `inbox.update`, `generate`, `interrupt`, `background`, `message.get`, `form.list`, `form.create`, `form.get`, `form.reply`, `form.cancel`, `environment`, `view` | 同 |
| `shell` | 5 | `list`, `create`, `get`, `output`, `remove` | 同 |
| `skill` | 1 | `list` | 同 |
| `vcs` | 6 | `init`, `get`, `base`, `status`, `branch.list`, `diff` | 同 |
| `websearch` | 2 | `providers`, `query` | 同 |
| `worktree` | 4 | `list`, `create`, `remove`, `refresh` | 同 |

## 2. `@opencode/client` `experimental.*` 命名空间（21 个子组，97 个规范方法）

| 命名空间 | 方法数 | 方法列表 | Effect 差异 |
|---|---:|---|---|
| `experimental.artifacts` | 7 | `providers`, `list`, `create`, `get`, `update`, `delete`, `view` | 省略 `view` |
| `experimental.automation` | 8 | `create`, `list`, `get`, `update`, `pause`, `resume`, `run`, `delete` | 同 |
| `experimental.blob` | 6 | `list`, `create`, `get`, `content`, `update`, `remove` | 同 |
| `experimental.browser` | 1 | `tunnel` | 同 |
| `experimental.config` | 1 | `update` | 同 |
| `experimental.file` | 3 | `write`, `watch`, `unwatch` | 省略 `write` |
| `experimental.flag` | 1 | `get` | 同 |
| `experimental.generate` | 7 | `text`, `image`, `speech`, `transcription`, `video.create`, `video.get`, `decisions` | 同 |
| `experimental.integration` | 1 | `wellknown.add` | 同 |
| `experimental.job` | 2 | `list`, `cancel` | 同 |
| `experimental.machine` | 7 | `list`, `add`, `remove`, `update`, `file.ticket`, `file.read`, `file.list` | 同 |
| `experimental.mcp` | 7 | `add`, `remove`, `connect`, `disconnect`, `app.resource`, `app.call`, `client.token` | 同 |
| `experimental.media` | 1 | `get` | 省略 `get` |
| `experimental.migration` | 1 | `v1.status` | 同 |
| `experimental.persistentPty` | 10 | `read`, `list`, `create`, `shutdown`, `handoff`, `get`, `update`, `snapshot`, `remove`, `connectToken` | 同 |
| `experimental.push` | 9 | `get`, `device.register`, `device.remove`, `device.update`, `device.session.set`, `device.session.remove`, `session.set`, `session.remove`, `settings.set` | 同 |
| `experimental.session` | 12 | `stats`, `import`, `export`, `skill`, `wait`, `contextUsage`, `contextRaw`, `asset`, `instructions.entry.list`, `instructions.entry.put`, `instructions.entry.remove`, `log` | 同 |
| `experimental.skill` | 1 | `file` | 省略 `file` |
| `experimental.space` | 5 | `write`, `sync`, `subscribe`, `unsubscribe`, `reset` | 同 |
| `experimental.usage` | 1 | `limits` | 同 |
| `experimental.voice` | 2 | `models`, `session` | 同 |

（注：稳定组 `2+1+2+5+3+1+3+1+11+2+2+1+2+8+4+2+2+6+1+1+3+34+5+1+6+2+4 = 111`，实验组 `7+8+6+1+1+3+1+7+1+2+7+7+1+1+10+9+12+1+5+1+2 = 97`，总计 `111 + 97 = 208` 个规范 Promise 方法；加上 `promiseOmitEndpoints` 的 5 项恰好对应 213 个协议端点。）

## 3. 已弃用别名（`deprecatedClientPaths`，26 条）

以下路径在 `client.*` 保留 `@deprecated` 别名直至下一 minor 版本，应迁往 `client.experimental.<path>` [E: packages/protocol/src/client.ts:80]（Effect 端因省略 `fs.write` 不含 `file.write` 别名）：

- `config.update` · `file.watch` · `file.unwatch` · `file.write`
- `generate.text` · `generate.image` · `generate.decisions`
- `integration.wellknown.add`
- `mcp.add` · `mcp.remove` · `mcp.connect` · `mcp.disconnect` · `mcp.client.token`
- `migration.v1.status`
- `session.stats` · `session.import` · `session.export` · `session.skill` · `session.wait` · `session.log` · `session.instructions.entry.{list,put,remove}`
- `usage.limits`
- `voice.models` · `voice.session`

## 4. `@opencode/client/solid` 响应式表面

| 模块 | 主要导出 | 核心行为 |
|---|---|---|
| `connection.ts` | `createClientConnection`, `defaultIdleTimeout` (`45_000`), `foregroundIdleThreshold` (`20_000`) | 管理 SSE 连接状态机（`connected`/`connecting`/`reconnecting`）、50 条连接事件历史、心跳超时重连与页面前后台切换恢复 [E: packages/client/src/solid/connection.ts:36] |
| `data.ts` | `createData`, `locationKey`, `settleMs` | 维护多 Location 的 Solid Store，自动监听事件流并增量刷新会话、消息、模型、Provider、MCP、参考、Skill、WebSearch 等资源 [E: packages/client/src/solid/data.ts:2850] |
| `pty.ts` | `createPersistentPtyClient`, `PersistentPtyMessage`, `decodePersistentPtyMessage`, `persistentPtyFrame` | 换取一次性 ticket 建立 `ws(s)://.../api/experimental/persistent-pty/:ptyID/connect` 连接；5 字节头二进制帧 `[type(0/1), cols(u16BE), rows(u16BE), payload]` [E: packages/client/src/solid/pty.ts:40] |
| `retention.ts` | `createSessionRetention` | 按 `current`、`keep` 与最近访问 `limit` 自动调用 `session.evict(root)` 淘汰非保留根会话（含后台回填后的重新淘汰） [E: packages/client/src/solid/retention.ts:4] |
| `usage.ts` | `lastAssistantWithUsage` | 在最后一次已完成 `compaction` 之后、`revert` 边界之前选取最新带 `tokens` 的 assistant 步骤，统一 TUI 与桌面端的上下文用量口径 [E: packages/client/src/solid/usage.ts:8] |

## 5. `@opencode/sdk` 宿主叠加表面

| 入口 | 叠加方法/导出 | 说明 |
|---|---|---|
| `@opencode/sdk` (`opencode.ts`) | `OpenCode.create(options)`、`sessions`、`events`、`plugin(p) & OpenCodeClient["plugin"]`、`close()`、`[Symbol.asyncDispose]()` | `session`/`event` 标为 deprecated；`plugin` 既支持运行时注册插件对象又保留 HTTP 客户端方法 [E: packages/sdk/src/opencode.ts:28] |
| `@opencode/sdk` (`tool.ts`) | `Error`, `RegistrationError`, `type Context`, `type Info` | 复用 `@opencode/schema/tool` 与 `@opencode/plugin/promise/tool` [E: packages/sdk/src/tool.ts:1] |
| `@opencode/sdk/effect` (`opencode.ts`) | `sessions.{create,get,move}`（直连进程内 `Session.Interface`）、`workspace.{create,attach,provision,destroy,suspendIdle}`、`Service`、`layer` | 避免经 HTTP 往返创建或迁移会话，并暴露远程 workspace 生命周期 [E: packages/sdk/src/effect/opencode.ts:28] |
| `@opencode/sdk/workerd` / `./workerd/effect` | `fetch(request)`, `alarm()`, `webSocketMessage`, `webSocketClose`, `webSocketError` | 适配 Cloudflare Durable Object 的 HTTP 入口、定时挂起与 WebSocket Hibernation [E: packages/sdk/src/workerd.ts:31] [E: packages/sdk/src/effect/workerd.ts:34] |
| `@opencode/sdk/environment` / `./environment/effect` | `WorkspaceProvider`, `EnvironmentDriver`, `WorkerTransport`（Effect 版含 `EnvironmentFiles`、`HostIdentity`） | 自定义远端执行沙箱与 worker 通道 [E: packages/sdk/src/environment/index.ts:1] |

## Sources

- `packages/client/src/promise/generated/client.ts`
- `packages/client/src/effect/generated/client.ts`
- `packages/protocol/src/client.ts`
- `packages/client/src/solid/connection.ts`
- `packages/client/src/solid/data.ts`
- `packages/client/src/solid/pty.ts`
- `packages/client/src/solid/retention.ts`
- `packages/client/src/solid/usage.ts`
- `packages/sdk/src/opencode.ts`
- `packages/sdk/src/tool.ts`
- `packages/sdk/src/effect/opencode.ts`
- `packages/sdk/src/workerd.ts`
- `packages/sdk/src/effect/workerd.ts`
- `packages/sdk/src/environment/index.ts`

## 相关

- [SDK、Client 与 Codegen 总览](overview.md) (`sdk.overview`)
- [V2 路由目录 Part 1](../server-api/v2-routes.md) (`server-api.v2-routes`)
- [V2 路由目录 Part 2](../server-api/v2-routes-ext.md) (`server-api.v2-routes-ext`)
