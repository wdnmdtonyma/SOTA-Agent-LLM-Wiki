---
id: integrations.mcp-client
title: MCP Client 子系统（池化、OAuth、Events、Skills 与反向 Socket）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/mcp/index.ts
  - packages/core/src/mcp/client.ts
  - packages/core/src/mcp/connection.ts
  - packages/core/src/mcp/pool.ts
  - packages/core/src/mcp/lifecycle.ts
  - packages/core/src/mcp/resilience.ts
  - packages/core/src/mcp/oauth.ts
  - packages/core/src/mcp/stdio.ts
  - packages/core/src/mcp/socket-client.ts
  - packages/core/src/mcp/target.ts
  - packages/core/src/mcp/errors.ts
  - packages/core/src/mcp/event-stream.ts
  - packages/core/src/mcp/instructions.ts
  - packages/core/src/plugin/mcp-codemode-defaults.ts
  - packages/core/src/plugin/mcp-skill.ts
  - packages/client/src/mcp.ts
symbols:
  - Mcp
  - McpClient
  - McpConnection
  - McpPool
  - McpLifecycle
  - McpResilience
  - McpOAuth
  - McpStdio
  - McpSocketClient
  - McpTarget
  - McpError
  - McpInstructions
  - McpCodeModeDefaultsPlugin
  - McpSkillPlugin
  - connectClientMcp
related:
  - tool.mcp-tools
  - subsys.tools.codemode
  - integrations.integration-v2
  - integrations.skills
  - integrations.commands
  - integrations.question
  - integrations.artifacts-automations
  - model-layer.credential-v2
  - session-v2.context-instructions
  - config.v2-integrations
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 MCP 子系统（`@opencode/MCP`）以双协议时代（`2026-07-28` modern 与 legacy `initialize`）为核心，提供跨 `Location` 连接池（`McpPool`）、面向 `Environment` 抽象的 `McpStdio`、支持 CIMD/DCR/共享身份的 `McpOAuth`、持久化工具目录快照（`McpResilience`）、MCP Events（SEP-3415）/ MCP Skills（SEP-2640）/ MCP Apps 扩展，以及客户端反向 WebSocket MCP（`McpSocketClient` + `@opencode/client` `connectClientMcp`）。

## 能回答的问题

- `Mcp.Service` 如何把配置解析、`McpLifecycle` 纯状态机、`McpPool` 连接池、持久化目录与 `Integration`/`Credential` 热重连串在一起？
- 哪些连接会被 `McpPool` 跨 `Location` 共享，以及遭遇 legacy 协议或握手拒绝后如何永久降级为私有连接？
- `McpClient.connect()` 如何实现 `auto` 协议探测、`?codemode=false` 拨号重试、`x-mcp-header` 镜像（SEP-2243）、Session 过期自动重连与 `ReplyLostError`/`RequestInterruptedError` 防重放语义？
- `McpOAuth` 如何选择 `static`/`cimd`/`dcr` 注册策略、处理 `REFRESH_AHEAD` 与 401 失效化、以及兼容 Entra/JumpCloud/awork/Clerk 等特殊 OAuth 实现？
- MCP Events（`follow` / `subscribe`）、MCP Skills（`McpSkillPlugin`）与反向客户端 MCP（`/api/experimental/client-mcp`）各自如何工作？

## 职责边界

| 模块 | 作用域 / 文件 | 职责与关键符号 |
|---|---|---|
| 编排入口 | Location · `packages/core/src/mcp/index.ts` | `Mcp.Service`：配置 reconcile、服务器/附着栈管理、`tools`/`prompts`/`resources`/`skills`/`events`/`follow`/`subscribe`、`elicitation` 转 `Form` |
| 协议客户端 | `packages/core/src/mcp/client.ts` | `McpClient.connect`：封装 `@modelcontextprotocol/client`、协议协商、工具校验规范化、SEP-3415 Events、SEP-2640 Skills、SEP-2243 `x-mcp-header` |
| 单连接管理 | `packages/core/src/mcp/connection.ts` | `McpConnection.make`：重连、回调串行化、`recovering`（过期重连重试一次）与目录快照刷新 |
| 跨 Location 连接池 | Global · `packages/core/src/mcp/pool.ts` | `McpPool.Service`：引用计数复用连接、按 `key()` 区分指纹、私有降级与 `endpointLoads` 互斥锁 |
| 状态机与容错 | `lifecycle.ts`, `resilience.ts`, `errors.ts`, `event-stream.ts` | `McpLifecycle.Phase`、`McpResilience`（30 天 KV 工具快照与退避）、`McpError`（无 SDK 依赖）、`reopen` 退避 |
| 传输与目标解析 | `stdio.ts`, `socket-client.ts`, `target.ts` | `McpStdio.make`（经 `Environment.spawner`）、`McpSocketClient.make`（反向 WS）、`McpTarget.dialUrl`/`withoutDialParams` |
| OAuth | `packages/core/src/mcp/oauth.ts` | `McpOAuth.authorize` / `connectProvider` / `identityProvider` / `loggedFetch` / `discoverMetadata` |
| 指令与插件 | `instructions.ts`, `plugin/mcp-codemode-defaults.ts`, `plugin/mcp-skill.ts` | `McpInstructions`（`core/mcp-guidance`）、PostHog/`executor.sh` Code Mode 默认项、`McpSkillPlugin`（`opencode.mcp.skill`） |
| 反向客户端 SDK | `packages/client/src/mcp.ts` | `connectClientMcp`：连入 `ws(s)://.../api/experimental/client-mcp` 暴露客户端工具 |

（除另注明外，上表路径均位于 `packages/core/src/mcp/` 或 `packages/core/src/`。）

## 核心数据模型

### 1. 纯生命周期状态机（`McpLifecycle.Phase`）

禁止非法状态组合 [E: packages/core/src/mcp/lifecycle.ts:20-29]：

- `Starting`（`started`, `settled: Latch`, `retained?`, `retry?`）
- `Idle`（`retained?`；仅当 `connection.client` 存在时 `status()` 投影为 `"connected"`）[E: packages/core/src/mcp/index.ts:161-162]
- `Disabled`（不可携带 `retained` 或 `retry`）
- `NeedsAuth`（`error`, `retained?`；不可携带 `retry`）
- `Failed`（`error`, `retained?`, `retry?`）

### 2. 错误语义分级（`McpError`）

独立模块不引入 MCP SDK，避免拖慢启动 [E: packages/core/src/mcp/errors.ts:7]：

- `NeedsAuthError` / `InvalidConfigError` / `ConnectError`（带 `refusal?: "answered" | "missing"`）[E: packages/core/src/mcp/errors.ts:9-28]
- `SessionExpiredError`（legacy `Mcp-Session-Id` 失效，可自动重连重试一次）[E: packages/core/src/mcp/errors.ts:32-36]
- `RequestInterruptedError` 与 `ReplyLostError`：**请求已发出可能已被执行，禁止自动重试**，在 `Mcp.callTool()` 中明确提示检查后再调用 [E: packages/core/src/mcp/errors.ts:44-61] [E: packages/core/src/mcp/index.ts:1430-1467]
- `SkillMismatchError`（`unlisted` / `size` / `digest` / `frontmatter`）[E: packages/core/src/mcp/errors.ts:66-69]

### 3. 退避与快照常量

- 曾连接后的断线重连 `nextRetry`：`1_000 ms` 指数退避封顶 `10_000 ms` [E: packages/core/src/mcp/resilience.ts:24-31]。
- 冷启动从未连上 `nextColdStartRetry`：`2_000 ms * 4^(n-1)`（`2s, 8s, 32s, 128s, 512s, 2048s`，最多 6 次后停止重试）[E: packages/core/src/mcp/resilience.ts:35-42]。
- 持久化工具目录快照 KV 前缀 `mcp/tools/`，TTL `30 天`（`McpResilience.prune` 由 `McpPool` 缓存执行一次）[E: packages/core/src/mcp/resilience.ts:45-46] [E: packages/core/src/mcp/resilience.ts:124-140]；`savedKey()` 仅哈希影响工具/指令列表的字段，跳过 `timeout`/`protocol`/`oauth`/`disabled`/`pool` [E: packages/core/src/mcp/resilience.ts:55-91]。
- 步骤启动宽限窗 `STARTUP_GRACE_MS = 2_000` ms（仅阻塞首次启动或手动重连，不阻塞后台重试）[E: packages/core/src/mcp/index.ts:174] [E: packages/core/src/mcp/index.ts:1412-1420]。

## 控制流

### 1. 启动、`reconcile` 与池化（`McpPool`）

1. `Mcp.layer` 初始化 `servers` 并行子 scope（关闭时并行终止所有 server，避免单个慢 server 拖过重启超时）与后建的 `callbacks` runtime（先于 `servers` 销毁，确保关闭时回调不再发布事件）[E: packages/core/src/mcp/index.ts:471-481]。
2. `reconcile()` 首次启动时先向 `Integration` 注册 OAuth 方法（ID 为 `"mcp_" + sha1(name + "\0" + url).slice(0, 16)`，若配置了 `identity` 且为 `oidc` 则注册共享身份登录），再并发从 KV 加载历史快照，最后异步发起连接不阻塞 `Location` 启动 [E: packages/core/src/mcp/index.ts:625-662] [E: packages/core/src/mcp/index.ts:1222-1255]。
3. `pooled` 判定条件：`identity === undefined && config.protocol !== "legacy"`，且 remote 默认开启（除非 `pool: false`）、local 仅在 `pool === true && environment.local === true` 时开启 [E: packages/core/src/mcp/index.ts:914-919]。
4. `McpPool.key()` 对所有影响行为的字段（含 `headers` / `client_secret` / `environment` 的 `SharedCache.fingerprint` 指纹与 `credential` ID）做 `canonicalJson` [E: packages/core/src/mcp/pool.ts:82-135]。
5. 共享连接（`shared: true`）不声明 `roots` 且**仅接受 `2026-07-28` modern 协议**；若握手发现是 legacy 协议或远端拒绝（`refusal === "answered"`），则记入进程级 `unpoolable` Map，后续该 key 直接走私有连接 [E: packages/core/src/mcp/connection.ts:288-303] [E: packages/core/src/mcp/pool.ts:213-234] [E: packages/core/src/mcp/pool.ts:397-412]。
6. 未共享的远端连接在握手时通过 `endpointLoads.withLock(url)` 串行化，避免多个 `Location` 同时启动打爆同一端点 [E: packages/core/src/mcp/connection.ts:300-303]。
7. 共享连接绑定每个 `Location` 的 `claim` Scope 与 `released` Latch，一旦该 `Location` 释放持有权，其打开的事件流立即中断；最后一个 holder 离开时立刻中断启动并关闭底层连接 [E: packages/core/src/mcp/pool.ts:280-286] [E: packages/core/src/mcp/pool.ts:331-341]。
8. 监听 `Credential.Event.Switched`：凭据切换后调用 `switchCredential()` 清理旧账号的 retained 工具并换上新账号快照与连接 [E: packages/core/src/mcp/index.ts:806-812] [E: packages/core/src/mcp/index.ts:1271-1291]。

### 2. 协议协商、`?codemode=false` 与请求恢复（`McpClient`）

1. **拨号重写（`McpTarget.dialUrl`）**：默认给远端 URL 追加 `?codemode=false` 以让自带 Code Mode 的服务（如 Cloudflare）暴露原始工具；跳过已知拒绝未知查询参数的域名（`*.googleapis.com`、`zohomcp.*`、`mcp.dropbox.com`、`agenttools.wolfram.com`、`mcp.launchdarkly.com` 及 loopback 地址）[E: packages/core/src/mcp/target.ts:61-97]。若拨号返回 HTTP 400/404，自动以原始 configured URL 重试一次 [E: packages/core/src/mcp/client.ts:696-702]。
2. **`auto` 探测回退**：默认 `ProbeTimeout = 5_000` ms；stdio 遭遇 `ConnectionClosed` / `EraNegotiationFailed` 时重生为 `legacy`；HTTP 遭遇 `RequestTimeout` / `EraNegotiationFailed`（如 Spring AI 对未知探针返回 500）且未超 `deadline` 时回退 `legacy` [E: packages/core/src/mcp/client.ts:69-71] [E: packages/core/src/mcp/client.ts:655-691]。
3. **工具列表清洗与缓存绕过**：`client.listTools(..., { cacheMode: "bypass" })` 绕过 SDK 内置缓存；逐个校验并按 `canonicalize()`（保留 `const`/`default`/`example`/`examples`/`enum` 内序，对 `required` 排序）归一化以保证与 KV 快照键序一致、保护 prompt prefix cache [E: packages/core/src/mcp/client.ts:77-92] [E: packages/core/src/mcp/client.ts:1049-1091]。`callTool` 传入 `outputSchema: undefined` 跳过 SDK 输出校验以免 204 等响应被误判失败 [E: packages/core/src/mcp/client.ts:1142-1143]。
4. **SEP-2243 `x-mcp-header` 与 `HEADER_MISMATCH (-32020)`**：仅允许出现在纯 `properties` 路径可达的 `string`/`integer`/`boolean` 属性上；非可见 ASCII 或形似哨兵的值以 `=?base64?...?=` 编码写入 `Mcp-Param-<header>`；调用工具/事件流/轮询收到 `-32020` 时自动重拉列表并重试一次 [E: packages/core/src/mcp/client.ts:73] [E: packages/core/src/mcp/client.ts:843-847] [E: packages/core/src/mcp/client.ts:1152-1155] [E: packages/core/src/mcp/client.ts:1357-1450]。
5. **Legacy Session 过期恢复**：仅当 `session.transport?.sessionId !== undefined` 时，把 404（非 `-32601`）或特定 400（`"Server not initialized"` / `"No valid session ID provided"`）识别为 `SessionExpiredError`，由 `McpConnection.recovering` 重连并重试一次；并发被关闭的在途请求抛 `RequestInterruptedError` 不重发 [E: packages/core/src/mcp/client.ts:615-632] [E: packages/core/src/mcp/connection.ts:231-249]。
6. **主动终止**：closing 期间设 `auth.closing = true`（复用末次 token 不触发可能丢失轮转 refresh token 的刷新），并在 `client.close()` 前以 `1_000 ms` 超时发送 legacy `terminateSession()` DELETE [E: packages/core/src/mcp/client.ts:584-592] [E: packages/core/src/mcp/client.ts:713-736]。
7. **List Change 监听**：modern 协议自动持有 SDK 的 `subscriptions/listen` 流并在断开后按 `reopen`（1s→30s jitter）重连且全量重拉（遇到 `ProtocolError` 拒绝则停止重试）[E: packages/core/src/mcp/client.ts:1174-1213]。

### 3. `McpStdio`、`McpSocketClient` 与 `attach`

- **`McpStdio`**：通过 `Environment.spawner.spawn` 在目标执行平面（本地或远程沙箱）启动进程，避免宿主环境变量跨界泄漏；以 `OUTGOING_CAPACITY = 64` 有界队列写入 stdin，单帧上限 `MAX_FRAME_BYTES = 16 MiB`，保留末 `1_000` 字符 stderr 用于异常退出归因；关闭时等 2s 后 `SIGTERM`，再等 2s `SIGKILL` [E: packages/core/src/mcp/stdio.ts:12-20] [E: packages/core/src/mcp/stdio.ts:96-117] [E: packages/core/src/mcp/stdio.ts:165-217]。
- **`McpSocketClient` + `connectClientMcp`**：方向反转——客户端主动连入 `ws(s)://.../api/experimental/client-mcp?name=...&location[directory]=...` 并充当 MCP server，OpenCode 服务端以 `attach()` 充当 MCP client。同一 `name` 多次 attach 时按**栈**管理（最新连接服务并遮蔽同名配置 server，关闭后栈顶自动接管并限时 5s 重拉工具）[E: packages/core/src/mcp/socket-client.ts:33-35] [E: packages/core/src/mcp/index.ts:174] [E: packages/core/src/mcp/index.ts:1114-1180] [E: packages/client/src/mcp.ts:64-105]。客户端重连退避 `500 ms → 10_000 ms`，仅在收到 `notifications/initialized` 后重置退避 [E: packages/client/src/mcp.ts:55-81]。

### 4. `McpOAuth` 注册、刷新与兼容

1. **发现与回环监听**：先对目标 URL 发 5 秒超时的 `initialize` 探测提取 `WWW-Authenticate`；复用顺序为 `callback_port → redirect_uri 端口 → 上次注册端口 → 临时端口 0`；同时注册 `127.0.0.1` 与 `localhost` 两个 redirect URI 以兼容 Clerk 改写；容忍 issuer 尾斜杠差异与 Microsoft Entra 的 `{tenantid}` 模板 [E: packages/core/src/mcp/oauth.ts:170-189] [E: packages/core/src/mcp/oauth.ts:660-725]。
2. **注册优先级**：`static`（配置 `client_id`）→ `cimd`（`https://opencode.ai/oauth/opencode/client.json`，要求无自定义 `redirect_uri`、服务端声明支持且允许 `none` 认证方法）→ `dcr`（动态客户端注册）[E: packages/core/src/mcp/oauth.ts:39] [E: packages/core/src/mcp/oauth.ts:713-720]。
3. **Google 与 awork/Entra/Samokat 兼容**：对 `accounts.google.com` 自动补 `access_type=offline` [E: packages/core/src/mcp/oauth.ts:264-265]；将 token endpoint 响应里误放在 `code` 字段的 OAuth 错误改写为 `error` [E: packages/core/src/mcp/oauth.ts:547-554]；遇到 `InvalidScope` 时无 `scope` 重试刷新 [E: packages/core/src/mcp/oauth.ts:588-592]。
4. **刷新与失效化语义**：`REFRESH_AHEAD = 30 seconds` 提前刷新失败不登出且记住 `spent` token 直至 401；**仅在 401 后**刷新遭遇 `InvalidGrant`/`InvalidClient`/`UnauthorizedClient` 才调用 `Credential.invalidated()` 就地失效化（不删除行，避免静默切换到另一个已保存账号）[E: packages/core/src/mcp/oauth.ts:49-54] [E: packages/core/src/mcp/oauth.ts:404-462]。`loggedFetch` 仅向 MCP 服务器自身 origin 附加 `target.config.headers`（如 Cloudflare Access），不会泄漏到授权服务器 [E: packages/core/src/mcp/oauth.ts:73-77]。
5. **共享身份（`identityProvider`）**：若配置了 `identity`，每次请求从 `Identity.Service` 取 token；未登录或被拒直接转 `UnauthorizedError → needs_auth` [E: packages/core/src/mcp/oauth.ts:496-515]。

### 5. MCP Events、MCP Skills、Elicitation 与插件

- **MCP Events（SEP-3415）**：仅在 `2026-07-28` 且扩展 `io.modelcontextprotocol/events` 启用时可用。优先 `events/stream`（push），无 push 时回退 `events/poll`（客户端强制 `POLL_INTERVAL_FLOOR_MS = 3_000` ms）；push 流按 `3 * heartbeatMs`（授时前 90s）看门狗判死；恢复时默认 `maxAgeMs = 1 hour`，保留最近 `SEEN_EVENTS = 100` 个去重 ID，游标上限 `MAX_CURSOR = 4096`；`subscribe()` 以 `mcpsub_<sha256[:24]>` 幂等去重并把事件发布为 `experimental.mcp.event` [E: packages/core/src/mcp/client.ts:130-143] [E: packages/core/src/mcp/client.ts:814-955] [E: packages/core/src/mcp/index.ts:189] [E: packages/core/src/mcp/index.ts:364-441] [E: packages/core/src/mcp/index.ts:1580-1607]。
- **MCP Skills（SEP-2640）**：`McpSkillPlugin`（`opencode.mcp.skill`）把列出的技能注册为 `<server>:<name>`（同名用末尾路径段加 `.` 区分，必要时附 hash），拒绝 `dynamic` 与缺少 `SKILL.md` 的条目；支持 `<server>:<SKILL.md uri>` 通过 `skills/get` 按需确认；所有文件读取均经 SDK 校验 size/digest/frontmatter 后按 `(server, uri, file, digest)` 缓存于内存 [E: packages/core/src/plugin/mcp-skill.ts:20-54] [E: packages/core/src/plugin/mcp-skill.ts:166-244]。
- **Elicitation**：MCP elicitation 绑定哨兵会话 `GLOBAL_ELICITATION_SESSION_ID = "global"`，支持 `url`（`external` 字段，legacy 兼容 `notifications/elicitation/complete`）与 `form` 模式（过滤机器式标题如 `"string with format email"`）；在 `McpPool` 共享连接上，带 `origin.options.signal` 的请求级 elicitation 路由回发起的 `Location`，无归属 elicitation 向所有 holder `raceAll` 竞速 [E: packages/core/src/mcp/index.ts:181] [E: packages/core/src/mcp/index.ts:830-901] [E: packages/core/src/mcp/client.ts:552-562] [E: packages/core/src/mcp/pool.ts:199-210]。
- **`McpCodeModeDefaultsPlugin`**：未显式配置 `codemode` 时，对 `executor.sh/<id>/mcp` 和本地 `executor mcp` 设 `codemode = false`（避免嵌套两层 Code Mode）；对 PostHog MCP 注入 `x-posthog-mcp-mode: tools` header（不改 URL 以免破坏凭据键）[E: packages/core/src/plugin/mcp-codemode-defaults.ts:10-37]。
- **`McpInstructions`**：仅当某个 server 在当前会话的 direct 工具或 Code Mode 目录中至少有一个可见工具时，才把该 server 指令渲染进 `core/mcp-guidance` [E: packages/core/src/mcp/instructions.ts:62-97]。

## 设计动机与权衡

- **每请求 `perRequest.elicitation` 与 SDK 补丁**：依赖对 `@modelcontextprotocol/client` 的补丁传递 `mcpReq.origin`、放开 `listTools` 校验以及暴露 `ResponseStreamEnded`，换取共享连接安全路由、坏工具不拖垮全列表、以及不误重试可能已执行的工具调用 [E: packages/core/src/mcp/client.ts:552-557] [E: packages/core/src/mcp/client.ts:607-608] [E: packages/core/src/mcp/client.ts:1052-1053]。
- **凭据切换保留旧账号隔离**：`switchCredential()` 先停止并替换快照，绝不让上一个账号的 retained 工具在新账号或 `needs_auth` 状态下残留 [E: packages/core/src/mcp/index.ts:806-812]。
- **未设 `cwd` 的本地 server 不池化**：无固定 `cwd` 时各项目目录会被编入池键并记 warning 提醒，避免不同目录共享错误工作目录 [E: packages/core/src/mcp/pool.ts:383-393]。

## Gotchas

- `Mcp.remove()` 故意保留 `Credential` 中的 OAuth 凭据（按 `name + "\0" + url` 键控），便于重新添加时免重登 [E: packages/core/src/mcp/index.ts:1104-1108]。
- `Mcp.connect` 与 `disconnect` 会经 `transition()` 派发到 `root` scope 下运行并 `Fiber.join`，防止 HTTP 客户端中途断开把状态卡死在半途 [E: packages/core/src/mcp/index.ts:491-496]。
- `McpClient.connect` 对 `command === "opencode"` 的本地 server 默认注入 `BUN_BE_BUN: "1"` [E: packages/core/src/mcp/client.ts:648]。
- 远端 server 在从未连上过时收到 404/410 会被判定 `gone` 并清空 KV 工具快照且不再重试；但一旦 `entry.connected` 为真，后续 404/410 会被视为服务端重启丢失会话而保留工具并重试 [E: packages/core/src/mcp/index.ts:956-972]。
- `Mcp.callTool` 对 `ReplyLostError` 与 `RequestInterruptedError` 均明确拒绝自动重发，避免非幂等工具被执行两次 [E: packages/core/src/mcp/index.ts:1430-1467]。

## Sources

- `packages/core/src/mcp/index.ts`
- `packages/core/src/mcp/client.ts`
- `packages/core/src/mcp/connection.ts`
- `packages/core/src/mcp/pool.ts`
- `packages/core/src/mcp/lifecycle.ts`
- `packages/core/src/mcp/resilience.ts`
- `packages/core/src/mcp/oauth.ts`
- `packages/core/src/mcp/stdio.ts`
- `packages/core/src/mcp/socket-client.ts`
- `packages/core/src/mcp/target.ts`
- `packages/core/src/mcp/errors.ts`
- `packages/core/src/mcp/event-stream.ts`
- `packages/core/src/mcp/instructions.ts`
- `packages/core/src/plugin/mcp-codemode-defaults.ts`
- `packages/core/src/plugin/mcp-skill.ts`
- `packages/client/src/mcp.ts`

## 相关

- [MCP 工具面](../../surface/tools/mcp-tools.md)
- [Code Mode](../tools/codemode.md)
- [Integration v2](integration-v2.md)
- [Skills](skills.md)
- [Commands](commands.md)
- [Question / Form](question.md)
- [Artifacts & Automations](artifacts-automations.md)
- [Credential v2](../model-layer/credential-v2.md)
- [Context Instructions](../session-v2/context-instructions.md)
- [Config v2 Integrations](../../surface/config/v2-integrations.md)
- [事件目录](../../reference/events.md)
