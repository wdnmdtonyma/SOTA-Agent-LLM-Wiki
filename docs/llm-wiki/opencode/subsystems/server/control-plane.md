---
id: server.control-plane
title: Control Plane：Workerd 宿主、Hibernation 机器链路、插件 RPC 与 Browser Tunnel
kind: subsystem
tier: T2
v: v2
source:
  - packages/server/src/workerd.ts
  - packages/server/src/workerd-machine-link.ts
  - packages/sdk/src/workerd.ts
  - packages/core/src/rpc.ts
  - packages/core/src/experimental/browser-tunnel.ts
symbols:
  - ServerWorkerd
  - WorkerdMachineLink
  - OpenCodeWorkerd
  - Rpc
  - BrowserTunnelGateway
  - MAX_WS_FRAME_BYTES
related:
  - server.http-server
  - server.embedded-public-api
  - execution.machines-environments
  - integrations.artifacts-automations
  - integrations.image
  - server.plugin-system
  - tool.browser
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的控制面基础设施由四块组成：`ServerWorkerd` 与 `OpenCodeWorkerd`（在 Cloudflare Durable Object / workerd 上以零空闲成本运行完整服务端与 SQLite），`WorkerdMachineLink`（基于 `WebSocketPair` 与 WebSocket Hibernation 的加密机器链路托管），`Rpc`（Location 级插件自定义强类型 RPC 与 `rpc.<id>.<event>` 事件），以及 `BrowserTunnelGateway`（单次 30 秒升级票据与保留端口网关）。

## 能回答的问题

- `ServerWorkerd.replacements()` 替换或禁用了哪些本地依赖，为何 `events.persist` 强制为 `true` 且 `keepWarm: 0`？
- `WorkerdMachineLink` 如何在 Durable Object 休眠（hibernation）与唤醒间安全保存并恢复加密链路状态（2,048 字节附件限制、单实例 `claimed` 防 nonce 复用）？
- `Rpc.Service` 如何校验 Standard Schema / Effect Schema / JSON Schema，以及如何把异常与 `rpc.<id>.<event>` 事件映射到 Location 总线？
- `BrowserTunnelGateway` 如何签发与原子消费单次升级票据并维护本地保留端口集合？

## 职责边界

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/server/src/workerd.ts` | workerd / Durable Object 运行时配置文件与 `fetch` + `alarm` 入口 | `ServerWorkerd.create`, `routes`, `serve`, `serverOptions`, `replacements`, `Handler` |
| `packages/server/src/workerd-machine-link.ts` | workerd `WebSocketPair` 升级、Hibernation 附件持久化与唤醒恢复 | `WorkerdMachineLink.make`, `serve`, `carrier`, `isUpgrade`, `TAG`, `Hibernation` |
| `packages/sdk/src/workerd.ts` | `@opencode/sdk/workerd` Promise 门面，整合 `OpenCode.Interface` + `fetch` + `alarm` + `Hibernation` | `OpenCodeWorkerd.create`, `CreateOptions`, `Interface` |
| `packages/core/src/rpc.ts` | Location 级插件自定义 RPC 注册、调用、错误编解码与事件发布 | `Rpc.Service`, `define`, `eventDefinition`, `node` |
| `packages/core/src/experimental/browser-tunnel.ts` | Global 级实验性浏览器隧道票据签发/单次消费与保留端口登记 | `BrowserTunnelGateway.Service`, `MAX_WS_FRAME_BYTES`, `node` |

## 1. Workerd 运行时 Profile（`ServerWorkerd`）

### 服务替换矩阵（`ServerWorkerd.replacements`）

| 原服务 | 替换 / 配置 | 原因 |
|---|---|---|
| `Database.node` | `sqliteLayer({ storage: options.storage })` | 使用 Durable Object 注入的 SQLite [E: packages/server/src/workerd.ts:172] |
| `Identity.node` | `Identity.kvNode` | 节点密钥改存 KV [E: packages/server/src/workerd.ts:172] |
| `MachinesFlag.node` | `MachinesFlag.inline(options.config?.content)` | 直接解析内联配置，避免唤醒休眠 socket 时启动 config Location 与空闲清扫定时器 [E: packages/server/src/workerd.ts:173-175] |
| `Workspace.node` | `keepWarm: 0`, `pollInterval: null`, `storage.setAlarm` / `deleteAlarm` | 禁用后台轮询，改由 DO `alarm()` 休眠空闲远程工作区 [E: packages/server/src/workerd.ts:178-184] |
| `EnvironmentHost` / `CrossSpawnSpawner` | `unavailableLayer` / `unavailableSpawnerLayer` | 无本地执行平面，裸 Location 报带类型错误 [E: packages/server/src/workerd.ts:190-191] |
| `Npm` / `BlobStore` / `VideoGeneration` | `unsupportedLayer` | 无包安装与本地磁盘（`blobs/`）[E: packages/server/src/workerd.ts:189-192] |
| `ConfigPluginSource` | `ConfigPluginSource.empty` | 仅预编译插件（内置 + SDK），禁止磁盘扫描/npm 安装 [E: packages/server/src/workerd.ts:195] |
| `Image.node` | 可选 `Image.configured(options.image)` | 注入宿主缩放器（如 Cloudflare Images）；缺省时报 `ResizerUnavailableError` 并原图透传 [E: packages/server/src/workerd.ts:92] [E: packages/server/src/workerd.ts:195] |

此外，`serverOptions()` 强制设 `fs.filewatcher: false`、`events.persist: true`（不可关闭：DO 被驱逐后靠持久化事件日志重放恢复中断回合）与 `models.fetch: false` [E: packages/server/src/workerd.ts:155-166]。

### 启动顺序（`ServerWorkerd.serve`）

1. 先建立 `WorkerdMachineLink.make(options)`，确保唤醒恢复的既有机器链路立即上线 [E: packages/server/src/workerd.ts:132-133]。
2. 再调用 `ServerFetch.serve(context, ServerFetch.middleware(options))`，使重启恢复中的 Session 可立即访问已恢复的机器 [E: packages/server/src/workerd.ts:136]。
3. 返回的 `Handler` 优先把 `machine.link` WebSocket 升级交由 `link(request)` 处理（绕过 Effect web handler，因为后者会重建 `Response` 并丢失 workerd 特有的 `webSocket` 属性），其余请求走 HTTP handler [E: packages/server/src/workerd.ts:140-143] [E: packages/server/src/workerd.ts:138-149]。

## 2. Workerd Machine Link 与 WebSocket Hibernation

- **跨站检查与鉴权**：`isUpgrade()` 仅匹配 `GET`、`Upgrade: websocket`、精确路径 `MACHINE_LINK_PATH` 且未被 `RequestSite.rejected()` 拦截的请求；跳过 Basic 密码（凭握手验签），关闭 `machines` flag 时返回 `404` [E: packages/server/src/workerd-machine-link.ts:141-143] [E: packages/server/src/workerd-machine-link.ts:227] [E: packages/server/src/workerd-machine-link.ts:391-395]。
- **握手并发槽**：使用 `Semaphore.makeUnsafe(MAX_HANDSHAKES)` 限制握手并发，满载或 scope 已关闭返回 `503` [E: packages/server/src/workerd-machine-link.ts:144] [E: packages/server/src/workerd-machine-link.ts:227-229]。
- **Hibernation 安全机制**：
  - 所有可休眠 socket 均打标 `TAG = "opencode-machine-link"` [E: packages/server/src/workerd-machine-link.ts:42]。
  - 进程内用 `claimed = new WeakMap<State, WeakSet<HibernatableSocket>>()` 记录已被某个活 `make` 实例接管的 socket，防止同一个 DO 误启动第二个实例后用相同密钥/nonce 重复加密 [E: packages/server/src/workerd-machine-link.ts:110-116]。
  - **空闲才持久化附件**：`keeper()` 仅在 `!busy` 且链路空闲时把 `{ v: 1, ...Link.Resumable }`（剥离 `processes` 与 `links` 以满足 workerd 2,048 字节附件上限）同步写入 `serializeAttachment()`；有在途工作时清掉附件并挂起一个 `KEEPALIVE = 25_000` ms 的 `setInterval` 阻止 DO 休眠 [E: packages/server/src/workerd-machine-link.ts:42] [E: packages/server/src/workerd-machine-link.ts:148-161] [E: packages/server/src/workerd-machine-link.ts:300-334]。
  - 唤醒时立即枚举 `state.getWebSockets(TAG)`，用 `Link.resume(..., { budgets: Mux.WORKERD_BUDGETS })` 无重连恢复在线；若遇到已关闭或附件缺失/版本不符的 socket，清空附件并以 `CLOSE` 关闭（worker 自动重连发完整 hello）[E: packages/server/src/workerd-machine-link.ts:183-208] [E: packages/server/src/workerd-machine-link.ts:300-303]。
  - `webSocketClose()` 显式回送合法关闭码（否则 workerd 端对端会看到 `1006`）[E: packages/server/src/workerd-machine-link.ts:273-276]。
  - `carrier()` 显式设置 `socket.binaryType = "arraybuffer"`（适配 workerd 2026+ 兼容日期默认返回 `Blob` 的变更）[E: packages/server/src/workerd-machine-link.ts:371-372]。

## 3. 插件强类型 RPC（`packages/core/src/rpc.ts`）

- Location 级服务 `@opencode/Rpc`，以 `Map<string, Array<{ definition, handlers }>>` 存栈（后注册者覆盖先注册者，`call()` 取 `.at(-1)`）[E: packages/core/src/rpc.ts:45-50] [E: packages/core/src/rpc.ts:108]。
- **多 Schema 支持**：`parse()` / `encode()` 自动适配 Effect `Schema`、Standard Schema（`~standard`）以及 JSON Schema Draft 2020-12（经 `SchemaRepresentation.fromJsonSchemaDocument` 编译并缓存于 `WeakMap`）[E: packages/core/src/rpc.ts:199-227]。
- **调用生命周期与错误规范化**：
  - `close` 打开 `closed` `Deferred`；任何运行中调用都与 `closed` 竞速（`Effect.raceFirst`），确保路由缓存失效时立即释放 Location [E: packages/core/src/rpc.ts:39] [E: packages/core/src/rpc.ts:133-134]。
  - 系统错误码：`rpc.unavailable`、`rpc.method_not_found`、`rpc.invalid_input`、`rpc.internal`、`rpc.invalid_output` [E: packages/core/src/rpc.ts:108-135]；业务错误必须通过 `callContext.error(type, message, data)` 抛出且已在 `method.errors` 中声明，否则视为 defect（`Effect.die`）[E: packages/core/src/rpc.ts:41-43] [E: packages/core/src/rpc.ts:231-236]。
- **事件映射**：每个注册事件对应 Bus 上的 ephemeral 事件类型 `rpc.<definition.id>.<name>`，经 `events.emit()` 编码后发布到当前 Location，由 `client.events.subscribe()` 订阅并还原类型 [E: packages/core/src/rpc.ts:90-100] [E: packages/core/src/rpc.ts:158-166] [E: packages/core/src/rpc.ts:188-197]。

## 4. Browser Tunnel Gateway（`packages/core/src/experimental/browser-tunnel.ts`）

- Global 级服务 `@opencode/BrowserTunnelGateway`，复用 `@opencode/plugin-browser/experimental/{stream,tunnel-host}` 的 `EgressPolicy.createPinStore()` 与 `MAX_WS_FRAME_BYTES` [E: packages/core/src/experimental/browser-tunnel.ts:4-12] [E: packages/core/src/experimental/browser-tunnel.ts:59]。
- **票据机制**：默认 `DEFAULT_TTL = Duration.seconds(30)`（最低 1s），待消费上限 `MAX_PENDING_TICKETS = 2_048`；`issueTicket()` 生成 32 字节随机 `base64url` 票据并按 `sessionID\0connectionID\0generation` 索引；`consumeTicket()` 校验 `sessionID`、`connectionID`、`protocol` 与 `location` 全匹配后立即删除（原子单次使用，不可重放）；`revokeAttachment()` 可批量撤销某次挂载的所有票据 [E: packages/core/src/experimental/browser-tunnel.ts:14-15] [E: packages/core/src/experimental/browser-tunnel.ts:45-46] [E: packages/core/src/experimental/browser-tunnel.ts:80-131]。
- **保留端口**：`addReservedLocalPort` / `removeReservedLocalPort` 维护本机保留端口集合（例如 `ServerProcess.start()` 会登记自身监听端口），防止浏览器隧道反向代理回连 OpenCode 自身 [E: packages/core/src/experimental/browser-tunnel.ts:137-145] [E: packages/server/src/process.ts:207-212]。

## 设计动机与权衡

- **workerd 无 ping 与无发送缓冲探测**：`workerd` 原生 socket 不支持 ping 或查询未发字节数，因此 `WorkerdMachineLink` 无空闲超时与背压上限，仅在对端或平台关闭 socket 时感知断开 [E: packages/server/src/workerd-machine-link.ts:141]。
- **Standard Schema 只解析一次**：`Rpc` 的 `read()` 对 Standard Schema 直接透传已解析结果，避免发布端与订阅端二次执行转换 [E: packages/core/src/rpc.ts:256-257]。
- **单向票据隔离**：`BrowserTunnelGateway` 把票据严格绑定到 `(sessionID, connectionID, generation, location, protocol)` 五元组，杜绝跨会话重放 [E: packages/core/src/experimental/browser-tunnel.ts:110-121]。

## Gotchas

- `workerd` 中 `OpenCodeWorkerd` 若传入 `state`，请务必在 DO 构造函数 `ctx.blockConcurrencyWhile` 内仅创建一次实例 [E: packages/sdk/src/workerd.ts:29]。
- `WorkerdMachineLink` 在附件序列化失败（超 2,048 字节或抛错）时会清空附件并返回 `false`，下次唤醒时 socket 将以 1008 关闭迫使 worker 重连 [E: packages/server/src/workerd-machine-link.ts:332-334]。
- `BrowserTunnelGateway.hostForLocation()` 对 `issueTicket` 做了 `Effect.orDie`，若待消费票据触及 `2_048` 上限会直接 die [E: packages/core/src/experimental/browser-tunnel.ts:84-86] [E: packages/core/src/experimental/browser-tunnel.ts:152]。

## Sources

- `packages/server/src/workerd.ts`
- `packages/server/src/workerd-machine-link.ts`
- `packages/sdk/src/workerd.ts`
- `packages/core/src/rpc.ts`
- `packages/core/src/experimental/browser-tunnel.ts`

## 相关

- [HTTP Server](http-server.md)
- [Embedded Public API](embedded-public-api.md)
- [Machines & Environments](../execution/machines-environments.md)
- [Artifacts & Automations](../integrations/artifacts-automations.md)
- [Image Normalization](../integrations/image.md)
- [Plugin System](plugin-system.md)
- [Browser 工具](../../surface/tools/browser.md)
