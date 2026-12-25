---
id: subsys.coding-agent.mcp
title: coding-agent MCP 扩展与服务器装配
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/extensions/index.ts
  - packages/coding-agent/src/extensions/mcp/index.ts
  - packages/coding-agent/src/extensions/mcp/config.ts
  - packages/coding-agent/src/extensions/mcp/tools.ts
  - packages/coding-agent/src/extensions/mcp/oauth.ts
  - packages/coding-agent/src/extensions/mcp/runtime.ts
  - packages/coding-agent/src/extensions/mcp/runtime.lazy.ts
  - packages/coding-agent/src/extensions/mcp/resources.ts
  - packages/coding-agent/src/extensions/mcp/cli.ts
  - packages/coding-agent/src/extensions/mcp/cli.lazy.ts
  - packages/coding-agent/src/extensions/mcp/log.ts
  - packages/coding-agent/src/extensions/mcp/ui.ts
  - packages/coding-agent/src/core/mcp-servers.ts
  - packages/coding-agent/src/core/mcp-config-schema.ts
  - packages/coding-agent/schemas/mcp.schema.json
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/package-manager.ts
  - packages/coding-agent/src/core/slash-commands.ts
  - packages/coding-agent/src/core/source-info.ts
  - packages/coding-agent/src/utils/output-files.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/test/resource-loader.test.ts
  - packages/coding-agent/test/mcp-extension.test.ts
  - packages/coding-agent/test/mcp-oauth-store.test.ts
  - packages/coding-agent/test/mcp-oauth-refresh.test.ts
  - packages/coding-agent/test/suite/agent-session-mcp.test.ts
symbols:
  - createMcpExtension
  - McpServerRegistry
  - validateMcpServerConfig
  - getMcpToolExposure
  - McpOAuthCredentialStore
  - createMcpAuthProvider
  - signInMcpServer
  - createMcpToolDefinition
  - toToolExposure
  - saveToTempFile
  - builtInExtensions
  - MCP_SERVERS_SECTION
  - renderServersSection
  - loadMcpConfig
  - McpServerConnection
  - McpConfigSchema
related:
  - surface.mcp.overview
  - subsys.mcp.client
  - subsys.coding-agent.codemode
  - subsys.schema.validator
  - surface.extensions.events
  - ref.coding-agent.extension-events
  - subsys.coding-agent.extension-runner
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> coding-agent MCP 装配层把 `mcp.json`（含 `schemas/mcp.schema.json`）与 `pi.registerMcpServer()` 接入内置 replaceable 扩展 `createMcpExtension()`：后台连接 `@earendil-works/pi-mcp`（支持 `2026-07-28` 无状态修订与 `subscriptions/listen`），复用已下沉至 `pi-mcp` 的 `createMcpToolName`、`mcpNamespace`、`validateMcpServerConfig`、`createMcpResultSchema` 与 `toMcpModelContent`，并通过 `pi.registerPendingNamespace()`、`ToolNamespace.aliases` 与 `ToolDefinition.reachesTools` 与 codemode / `tool_search` 协作。[E: packages/coding-agent/src/extensions/mcp/index.ts:32] [E: packages/coding-agent/src/extensions/mcp/index.ts:258] [E: packages/coding-agent/src/extensions/mcp/index.ts:577] [E: packages/coding-agent/src/extensions/mcp/index.ts:1299] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:478]

## 能回答的问题

- `createMcpExtension` 怎样作为 `builtin:mcp` 装入，第三方注册 `/mcp` 或传 `--no-mcp` 怎样禁用它？
- 哪些共享 helper（`createMcpToolName`、`mcpNamespace`、`validateMcpServerConfig`、`createMcpResultSchema`、`toMcpModelContent`、`limitMcpContent`）已迁入 `pi-mcp`？
- `schemas/mcp.schema.json` 怎样由 `core/mcp-config-schema.ts` 与 `pi-schema` 生成？
- 无状态 `2026-07-28` 服务器连接（stdio 重启与 `subscriptions/listen` 重连）如何实现？
- `registerPendingNamespace()`、`isDemoted()`、`reachesTools`、`aliases` 怎样协同？
- OAuth 两段式登录与 `mcp-auth.json` 锁文件如何运行，commit `52bddb5f7d` 在 `cd9c7cd4bc` 是否生效？

## 职责边界

- `packages/coding-agent/src/core/mcp-config-schema.ts` 组合 `@earendil-works/pi-mcp/config-schema`（基于 `@earendil-works/pi-schema`）与 pi 自有字段（`exposure`、`toolExposure`、`auth`、`autoEnableCodemode`、project override），生成发布版 `packages/coding-agent/schemas/mcp.schema.json`。[E: packages/coding-agent/src/core/mcp-config-schema.ts:27] [E: packages/coding-agent/src/core/mcp-config-schema.ts:109] [E: packages/coding-agent/schemas/mcp.schema.json:3]
- `packages/coding-agent/src/core/mcp-servers.ts` 调用 `pi-mcp` 的 `validateMcpServerConfig` 并叠加 exposure / `auth` 校验，提供 `McpServerRegistry` 与资源工具名常量。[E: packages/coding-agent/src/core/mcp-servers.ts:10] [E: packages/coding-agent/src/core/mcp-servers.ts:167] [E: packages/coding-agent/src/core/mcp-servers.ts:192]
- `packages/coding-agent/src/extensions/mcp/index.ts` 负责配置合并、后台连接、工具注册、pending namespace、`/mcp`、`mcp_servers` prompt section 与事件监听。[E: packages/coding-agent/src/extensions/mcp/index.ts:315] [E: packages/coding-agent/src/extensions/mcp/index.ts:1195] [E: packages/coding-agent/src/extensions/mcp/index.ts:1358]
- `packages/coding-agent/src/extensions/mcp/runtime.ts`、`tools.ts`、`oauth.ts` 分别封装 `McpServerConnection`、工具适配与 `mcp-auth.json` 凭据/刷新锁。[E: packages/coding-agent/src/extensions/mcp/runtime.ts:156] [E: packages/coding-agent/src/extensions/mcp/tools.ts:122] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:67]
- JSON-RPC 协议、transport 与两段式 OAuth 实现本身权威在 [subsys.mcp.client](../mcp/client.md)；用户可见面在 [surface.mcp.overview](../../surface/mcp/overview.md)。

## 关键文件

- `packages/coding-agent/src/extensions/index.ts`：`mcp` 标为 `replaceable: true, builtin: true`。[E: packages/coding-agent/src/extensions/index.ts:13]
- `packages/coding-agent/src/core/mcp-config-schema.ts` + `schemas/mcp.schema.json`：共享 schema 源与生成的 JSON Schema。[E: packages/coding-agent/src/core/mcp-config-schema.ts:247] [E: packages/coding-agent/schemas/mcp.schema.json:3]
- `packages/coding-agent/src/extensions/mcp/tools.ts`：直接调用 `pi-mcp` 的 `createMcpResultSchema`、`limitMcpContent`、`normalizeMcpInputSchema`、`toMcpModelContent`。[E: packages/coding-agent/src/extensions/mcp/tools.ts:16]
- `packages/coding-agent/src/extensions/mcp/runtime.ts`：支持 `protocol`、`logLevel: "info"`、stdio 无状态重启（`RESTART_CONNECT_TIMEOUT_MS = 10_000`）与 `watchToolChanges()`（`LISTEN_RETRY_DELAYS_MS = [1_000, 5_000, 30_000]`）。[E: packages/coding-agent/src/extensions/mcp/runtime.ts:63] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:68] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:360] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:478]
- `packages/coding-agent/src/extensions/mcp/oauth.ts`：委托 `pi-mcp/oauth` 的 `createMcpAuthProvider` / `startMcpSignIn` / `completeMcpSignIn` / `listenForLoopbackSignIn` / `waitForLoopbackSignIn`，并在本地用 `proper-lockfile` 维护跨进程 refresh lock（stale `20_000` ms / wait `25_000` ms）。[E: packages/coding-agent/src/extensions/mcp/oauth.ts:19] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:39] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:41] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:103]
- `packages/coding-agent/src/extensions/mcp/config.ts`：从 `pi-mcp` 导入 `isMcpServerOverride` 与 `mcpNamespace`。[E: packages/coding-agent/src/extensions/mcp/config.ts:34]
- `packages/coding-agent/src/extensions/mcp/resources.ts`：`list_mcp_resources`、`list_mcp_resource_templates`、`read_mcp_resource`。[E: packages/coding-agent/src/extensions/mcp/resources.ts:35] [E: packages/coding-agent/src/extensions/mcp/resources.ts:259] [E: packages/coding-agent/src/extensions/mcp/resources.ts:283] [E: packages/coding-agent/src/extensions/mcp/resources.ts:307]

## 数据模型

- `McpExposure` 为 `"codemode" | "deferred" | "direct" | "hidden"`，默认 `"codemode"`；`"codemode-deferred"` 校验时归一为 `"codemode"`。[E: packages/coding-agent/src/core/mcp-servers.ts:51] [E: packages/coding-agent/src/core/mcp-servers.ts:65] [E: packages/coding-agent/src/core/mcp-servers.ts:129]
- `createMcpToolName` 与 `mcpNamespace` 已迁至 `@earendil-works/pi-mcp`（本节点不再将其列为 coding-agent 导出符号）。[E: packages/coding-agent/src/extensions/mcp/index.ts:33] [E: packages/coding-agent/src/extensions/mcp/index.ts:36]
- `serverNamespace(entry, instructions)` 生成 `ToolNamespace`：`name: mcpNamespace(entry.name)`、**`aliases: [entry.name]`**、截断 `description`（`MAX_SERVER_DESCRIPTION_CHARS = 250`）与可选 `instructions`。[E: packages/coding-agent/src/extensions/mcp/index.ts:176] [E: packages/coding-agent/src/extensions/mcp/index.ts:258] [E: packages/coding-agent/src/extensions/mcp/index.ts:261]
- `McpServerConfig`（衍生自 `core/mcp-config-schema.ts` 与 `packages/mcp/src/config-schema.ts`）包含 `protocol?: "auto" | "2026-07-28"`。[E: packages/mcp/src/config-schema.ts:40] [E: packages/coding-agent/src/core/mcp-servers.ts:83]

## 控制流

### 1. 装配、禁用与 replaceable 规则

CLI `main()` 注入 `builtInExtensions`，并在传入 `--no-mcp` 时设置 `disabledBuiltinExtensions: ["mcp"]`。[E: packages/coding-agent/src/main.ts:622] [E: packages/coding-agent/src/main.ts:865] 第三方非 replaceable 扩展注册 `/mcp` 时，`omitReplacedExtensions()` 会整份移除 `builtin:mcp`。[E: packages/coding-agent/src/core/resource-loader.ts:150] [E: packages/coding-agent/src/core/resource-loader.ts:179] [E: packages/coding-agent/test/resource-loader.test.ts:1125]

### 2. `session_start`、pending namespace 与无状态连接

1. `session_start` 读 `mcp.json` 与 `pi.getMcpServers()`，`ensureDiscoveryActive()` 按配置激活 `codemode` 或 `tool_search`（识别依据已改为 **`tool.reachesTools` 是否存在**，而非硬编码 schema 引用）。[E: packages/coding-agent/src/extensions/mcp/index.ts:552] [E: packages/coding-agent/src/extensions/mcp/index.ts:1195] [E: packages/coding-agent/src/extensions/mcp/index.ts:1213]
2. `startConnection()` 在 `setImmediate` 后懒加载 `runtime.lazy.ts` 并后台连接；若 server 含间接工具（`codemode`/`deferred`），`declarePending()` 调用 **`pi.registerPendingNamespace(serverNamespace(server.entry), ready)`**，使 codemode 脚本可直接按名调用并在未就绪时等待（`declarePendingReconnect()` 仅在该 server 当前无已注册工具时重新登记 pending）。[E: packages/coding-agent/src/extensions/mcp/index.ts:577] [E: packages/coding-agent/src/extensions/mcp/index.ts:589] [E: packages/coding-agent/src/extensions/mcp/index.ts:670]
3. `McpServerConnection.open()`：默认 `protocol = "auto"`；若未显式配置 `protocol` 且 stdio server 拒绝 `initialize`（排除 `McpTimeoutError`），自动以 **`STATELESS_PROTOCOL_VERSION`（`"2026-07-28"`）** 重启连接一次，超时上限 `RESTART_CONNECT_TIMEOUT_MS = 10_000`。[E: packages/coding-agent/src/extensions/mcp/runtime.ts:68] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:360] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:373]
4. `connectOnce()` 仅在 `this.log` 存在时传递 `logLevel: "info"` 以接收无状态日志；连接成功且为 `2026-07-28` + `tools.listChanged` 时启动 `watchToolChanges()` 保持 `subscriptions/listen` 流打开，断开后按 `LISTEN_RETRY_DELAYS_MS = [1_000, 5_000, 30_000]` ms 退避重试并在重连后刷新工具列表，连续快速结束第 4 次（3 次重试用尽、`delay === undefined`）后停止跟踪直到下次连接。[E: packages/coding-agent/src/extensions/mcp/runtime.ts:63] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:396] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:405] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:437] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:478] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:495] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:496] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:497]

### 3. `before_agent_start` 与 `tool_call` 等待

- `before_agent_start`：当 `codemode` 已写出 `sections["codemode"]` 时，`mcp_servers` section **仅列出尚未被 `codemode` section 收录的服务器**（如连接失败或等待登录的服务器），避免重复占用系统提示预算。[E: packages/coding-agent/src/extensions/mcp/index.ts:1263] [E: packages/coding-agent/src/extensions/mcp/index.ts:1279] 首次 prompt 仍只等待 `direct` server，上限 `startupWaitMs`（默认 `10_000`）。[E: packages/coding-agent/src/extensions/mcp/index.ts:103] [E: packages/coding-agent/src/extensions/mcp/index.ts:1237]
- `tool_call`：若调用工具带 `reachesTools`，按其返回值决定等待哪些 server（`codemode` 返回 `[]`，因为脚本自己等 pending namespace；`tool_search` 返回 `"all"`）；资源工具等待全部 server；单个 MCP 工具只等自己的 owner server。[E: packages/coding-agent/src/extensions/mcp/index.ts:1289] [E: packages/coding-agent/src/extensions/mcp/index.ts:1299]

### 4. 工具包装、降级与输出处理

- 每个工具通过 `createMcpToolDefinition()` 注册，`parameters` 经 `normalizeMcpInputSchema()`、`outputSchema` 经 `createMcpResultSchema()`（codemode 拿到完整 `CallToolResult`，模型侧经 `toMcpModelContent()` + `limitMcpContent()` 截断至 `20 KiB` 并经 `saveToTempFile()` 落盘）。[E: packages/coding-agent/src/extensions/mcp/tools.ts:63] [E: packages/coding-agent/src/extensions/mcp/tools.ts:91] [E: packages/coding-agent/src/extensions/mcp/tools.ts:142] [E: packages/coding-agent/src/extensions/mcp/tools.ts:144]
- `isDemoted(entry, tool)`：配置为 `direct` 但 `isMcpInputSchemaDeclarable(tool.inputSchema)` 为 false 的工具会自动降级为 tool-level `"codemode"`，避免非法属性名导致整次 provider 请求失败（也不会被 `tool_search` 加载）。[E: packages/coding-agent/src/extensions/mcp/index.ts:158] [E: packages/coding-agent/src/extensions/mcp/index.ts:447]
- `toToolExposure("codemode")` 仍返回 `"deferred"`，使工具不进模型声明也不进 `codemode` 工具详情清单，仅列 namespace。[E: packages/coding-agent/src/extensions/mcp/tools.ts:46] [E: packages/coding-agent/src/extensions/mcp/tools.ts:47]

### 5. OAuth 存储、跨进程锁与 `52bddb5f7d` 状态

凭证存放在 `<agent-dir>/mcp-auth.json`，键为 `` `${mcpNamespace(name)}|${String(new URL(serverUrl))}` ``（兼容接管旧 URL-only `legacyKey`）。[E: packages/coding-agent/src/extensions/mcp/oauth.ts:60] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:62] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:72] [E: packages/coding-agent/test/mcp-oauth-store.test.ts:17]

`McpOAuthCredentialStore.withRefreshLock()` 使用 `proper-lockfile`（文件 `mcp-auth-refresh-<sha256-first-16-hex>`，stale 20s，重试 25s，占锁超时抛 `McpRefreshLockBusyError`），防止多进程并发刷新丢 rotating refresh token。[E: packages/coding-agent/src/extensions/mcp/oauth.ts:39] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:41] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:104] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:106] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:121]

`signInMcpServer()` 委托 `pi-mcp/oauth` 的 `listenForLoopbackSignIn()` → `startMcpSignIn()` → `waitForLoopbackSignIn()` → `completeMcpSignIn()`。[E: packages/coding-agent/src/extensions/mcp/oauth.ts:207] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:218] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:226] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:235] RFC 9207 `iss` 校验与 `insufficient_scope` step-up 均由 `pi-mcp/oauth` 执行。[E: packages/coding-agent/test/mcp-oauth-refresh.test.ts:164] [E: packages/coding-agent/test/mcp-oauth-refresh.test.ts:196]

> [!NOTE]
> commit `52bddb5f7d`（预注册 OAuth client 被拒时保留登录态）已在 `cd9c7cd4bc` 的历史祖先 `6f9680ef3d` 中被回退。**当前 `HEAD`（`cd9c7cd4bc`）不包含 `OAuthClientRejectedError` / `OAuthRegistrationUnsupportedError` / `preRegisteredClient`**。[E: packages/mcp/src/oauth/flow.ts:473] [U]

## Gotchas

- `/mcp` 不在 `BUILTIN_SLASH_COMMANDS`（24 项），由扩展动态注册。[E: packages/coding-agent/src/core/slash-commands.ts:19] [E: packages/coding-agent/src/extensions/mcp/index.ts:1358]
- `ensureDiscoveryActive()` 检查 `tool.reachesTools` 是否存在，不再按 schema 引用识别 `codemode`/`tool_search`。[E: packages/coding-agent/src/extensions/mcp/index.ts:552]
- 未信任项目不读 `.pi/mcp.json`；project override 仅允许 `enabled`、`exposure`、`toolExposure`，禁止 `auth`。[E: packages/coding-agent/src/extensions/mcp/config.ts:74] [E: packages/coding-agent/src/extensions/mcp/config.ts:126] [E: packages/coding-agent/src/extensions/mcp/config.ts:141]
- 无 handler 监听 `mcp_servers_change` 时，`reportUnhandledMcpServers()` 把已登记 server 上报为 `register_mcp_server` 扩展错误。[E: packages/coding-agent/src/core/agent-session.ts:3556] [E: packages/coding-agent/src/core/extensions/runner.ts:765]

## 跨包关系

- [surface.mcp.overview](../../surface/mcp/overview.md)：用户面 `/mcp`、`pi mcp`、`--no-mcp` 与 `mcp.json`。
- [subsys.mcp.client](../mcp/client.md)：`@earendil-works/pi-mcp` 客户端、无状态 `2026-07-28`、命名/校验/结果 helper 与两段式 OAuth。
- [subsys.schema.validator](../schema/validator.md)：`@earendil-works/pi-schema` 构建 `mcp.schema.json`。
- [subsys.coding-agent.codemode](codemode.md)：`pendingNamespaces`、`aliases`、`reachesTools` 与 `codemode` section 协作。
- [surface.extensions.events](../../surface/extensions/events.md) / [ref.coding-agent.extension-events](../../reference/extension-events.md) / [subsys.coding-agent.extension-runner](extension-runner.md)：`mcp_servers_change` 与 `registerPendingNamespace`。

## Sources

- packages/coding-agent/src/extensions/index.ts
- packages/coding-agent/src/extensions/mcp/index.ts
- packages/coding-agent/src/extensions/mcp/config.ts
- packages/coding-agent/src/extensions/mcp/tools.ts
- packages/coding-agent/src/extensions/mcp/oauth.ts
- packages/coding-agent/src/extensions/mcp/runtime.ts
- packages/coding-agent/src/extensions/mcp/runtime.lazy.ts
- packages/coding-agent/src/extensions/mcp/resources.ts
- packages/coding-agent/src/extensions/mcp/cli.ts
- packages/coding-agent/src/extensions/mcp/cli.lazy.ts
- packages/coding-agent/src/extensions/mcp/log.ts
- packages/coding-agent/src/extensions/mcp/ui.ts
- packages/coding-agent/src/core/mcp-servers.ts
- packages/coding-agent/src/core/mcp-config-schema.ts
- packages/coding-agent/schemas/mcp.schema.json
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/resource-loader.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/package-manager.ts
- packages/coding-agent/src/core/slash-commands.ts
- packages/coding-agent/src/core/source-info.ts
- packages/coding-agent/src/utils/output-files.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/test/resource-loader.test.ts
- packages/coding-agent/test/mcp-extension.test.ts
- packages/coding-agent/test/mcp-oauth-store.test.ts
- packages/coding-agent/test/mcp-oauth-refresh.test.ts
- packages/coding-agent/test/suite/agent-session-mcp.test.ts

## 相关

- [surface.mcp.overview](../../surface/mcp/overview.md)
- [subsys.mcp.client](../mcp/client.md)
- [subsys.coding-agent.codemode](codemode.md)
- [subsys.schema.validator](../schema/validator.md)
- [surface.extensions.events](../../surface/extensions/events.md)
- [ref.coding-agent.extension-events](../../reference/extension-events.md)
- [subsys.coding-agent.extension-runner](extension-runner.md)
