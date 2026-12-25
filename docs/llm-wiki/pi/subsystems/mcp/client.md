---
id: subsys.mcp.client
title: pi-mcp 独立 MCP client
kind: subsystem
tier: T2
pkg: mcp
source:
  - packages/mcp/package.json
  - packages/mcp/README.md
  - packages/mcp/src/index.ts
  - packages/mcp/src/client.ts
  - packages/mcp/src/auth-provider.ts
  - packages/mcp/src/config.ts
  - packages/mcp/src/config-schema.ts
  - packages/mcp/src/naming.ts
  - packages/mcp/src/input-schema.ts
  - packages/mcp/src/result-schema.ts
  - packages/mcp/src/output-limit.ts
  - packages/mcp/src/model-content.ts
  - packages/mcp/src/protocol/jsonrpc.ts
  - packages/mcp/src/protocol/types.ts
  - packages/mcp/src/protocol/content.ts
  - packages/mcp/src/protocol/stateless.ts
  - packages/mcp/src/protocol/http-headers.ts
  - packages/mcp/src/transports/transport.ts
  - packages/mcp/src/transports/lines.ts
  - packages/mcp/src/transports/stdio.ts
  - packages/mcp/src/transports/pipe.ts
  - packages/mcp/src/transports/streamable-http.ts
  - packages/mcp/src/transports/in-memory.ts
  - packages/mcp/src/oauth/index.ts
  - packages/mcp/src/oauth/flow.ts
  - packages/mcp/src/oauth/auth-provider.ts
  - packages/mcp/src/oauth/sign-in.ts
  - packages/mcp/src/oauth/loopback.ts
  - packages/mcp/src/oauth/discovery.ts
  - packages/mcp/src/oauth/provider.ts
  - packages/mcp/src/oauth/errors.ts
  - packages/mcp/src/oauth/callback.ts
  - packages/mcp/src/testing/index.ts
  - packages/mcp/test/client.test.ts
  - packages/mcp/test/content.test.ts
  - packages/mcp/test/stdio.test.ts
  - packages/mcp/test/streamable-http.test.ts
  - packages/mcp/test/oauth.test.ts
  - packages/coding-agent/package.json
  - packages/coding-agent/src/extensions/mcp/runtime.ts
symbols:
  - McpClient
  - McpClientOptions
  - McpRequestOptions
  - McpExtensionResultHandler
  - McpSubscription
  - McpInitializeRejectedError
  - AuthProvider
  - toLlmContent
  - toMcpModelContent
  - limitMcpContent
  - MCP_OUTPUT_MAX_BYTES
  - createMcpToolName
  - mcpNamespace
  - mcpServerSummary
  - normalizeMcpInputSchema
  - isMcpInputSchemaDeclarable
  - createMcpResultSchema
  - validateMcpServerConfig
  - isMcpServerOverride
  - McpStdioServerSchema
  - McpHttpServerSchema
  - LATEST_PROTOCOL_VERSION
  - SUPPORTED_PROTOCOL_VERSIONS
  - STATELESS_PROTOCOL_VERSION
  - McpProtocolMode
  - HEADER_MISMATCH_ERROR_CODE
  - STATELESS_ERROR_CODES
  - McpTransport
  - StdioTransport
  - PipeTransport
  - StreamableHttpTransport
  - InMemoryTransport
  - createInMemoryTransportPair
  - McpError
  - McpConnectionClosedError
  - McpTimeoutError
  - McpAbortError
  - McpAuthRequiredError
  - McpHttpError
  - McpSessionExpiredError
  - McpRefreshLockBusyError
  - McpSignInCancelledError
  - authorizeMcp
  - adaptOAuthProvider
  - createMcpAuthProvider
  - startMcpSignIn
  - completeMcpSignIn
  - listenForLoopbackSignIn
  - waitForLoopbackSignIn
  - responseFromRedirectUrl
  - McpOAuthProvider
  - MemoryOAuthStateStore
  - OAuthCallbackServer
  - McpOAuthAuthorizationRequiredError
  - discoverOAuthServerInfo
  - startAuthorization
  - registerClient
  - exchangeAuthorizationCode
  - refreshAuthorization
  - stepUpScope
related:
  - spine.layered-architecture
  - ref.package-index
  - surface.mcp.overview
  - subsys.coding-agent.mcp
  - subsys.schema.validator
  - surface.extensions.api
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-mcp`（**1.11.0**）是独立的 Model Context Protocol **client**：`McpClient` 负责 JSON-RPC 请求关联、协议协商（含无状态修订 `2026-07-28`）、超时、取消与扩展结果续传；transport 负责成帧与 I/O（stdio、`PipeTransport`、Streamable HTTP、in-memory）。运行时依赖为 `@earendil-works/pi-schema` `1.11.0` 与 `cross-spawn` `7.1.2`，**不**依赖官方 MCP SDK，也不依赖 `pi-ai` / `pi-agent-core` / `pi-coding-agent`。[E: packages/mcp/package.json:2] [E: packages/mcp/package.json:3] [E: packages/mcp/package.json:58] [E: packages/mcp/package.json:59] [E: packages/mcp/README.md:3]

## 能回答的问题

- `McpClient` 怎样协商经典 `initialize` 协议与无状态 `2026-07-28`（`server/discover`、`subscriptions/listen`、`input_required`、`Mcp-*` HTTP headers）？
- 共享配置/命名/schema helper（`createMcpToolName`、`mcpNamespace`、`validateMcpServerConfig`、`createMcpResultSchema`、`limitMcpContent`、`toMcpModelContent`）为什么下沉到了 `pi-mcp`？
- `PipeTransport` 与 `StdioTransport`、`StreamableHttpTransport`、`InMemoryTransport` 的边界在哪里？
- `@earendil-works/pi-mcp/oauth` 的两段式登录（`startMcpSignIn` / `completeMcpSignIn`）和 `createMcpAuthProvider` 刷新锁怎样工作？
- 预注册 OAuth client 被拒时的行为在 `cd9c7cd4bc` 实际是什么状态？

## 职责边界

公开 npm 名 `@earendil-works/pi-mcp`，版本 `1.11.0`，`engines.node >= 22.19.0`，导出 **4** 个子路径：`.`、`./config-schema`、`./oauth`、`./testing`。[E: packages/mcp/package.json:2] [E: packages/mcp/package.json:3] [E: packages/mcp/package.json:8] [E: packages/mcp/package.json:14] [E: packages/mcp/package.json:19] [E: packages/mcp/package.json:24] [E: packages/mcp/package.json:56]

`dependencies` 包含 `@earendil-works/pi-schema`（`1.11.0`，供 `./config-schema` 无 `eval` JSON Schema 构建器使用）与 `cross-spawn`（`7.1.2`）。[E: packages/mcp/package.json:58] [E: packages/mcp/package.json:59] [E: packages/mcp/package.json:60] OAuth 逻辑改编自 MCP TypeScript SDK v1.29.0（MIT，许可证在 `THIRD_PARTY_NOTICES/`），运行时无官方 SDK 依赖。[E: packages/mcp/README.md:3] [E: packages/mcp/README.md:173]

产品侧 `mcp.json` 读取、`/mcp` TUI、`pi mcp` CLI 与内置扩展生命周期不在本节点，权威在 [surface.mcp.overview](../../surface/mcp/overview.md) 与 [subsys.coding-agent.mcp](../coding-agent/mcp.md)。

## 关键文件

- `packages/mcp/src/index.ts`：根 barrel，新增导出 `createMcpToolName`、`mcpNamespace`、`mcpServerSummary`、`validateMcpServerConfig`、`normalizeMcpInputSchema`、`isMcpInputSchemaDeclarable`、`createMcpResultSchema`、`toMcpModelContent`、`limitMcpContent`、`MCP_OUTPUT_MAX_BYTES`、`PipeTransport`、`STATELESS_PROTOCOL_VERSION`。[E: packages/mcp/src/index.ts:18] [E: packages/mcp/src/index.ts:20] [E: packages/mcp/src/index.ts:21] [E: packages/mcp/src/index.ts:22] [E: packages/mcp/src/index.ts:25] [E: packages/mcp/src/index.ts:26] [E: packages/mcp/src/index.ts:80] [E: packages/mcp/src/index.ts:88] [E: packages/mcp/src/index.ts:92]
- `packages/mcp/src/client.ts`：`McpClient`、`connect()`、`initialize()`、`discover()`、`listTools()`、`callTool()`、`listen()`、`close()`。[E: packages/mcp/src/client.ts:267] [E: packages/mcp/src/client.ts:339] [E: packages/mcp/src/client.ts:392] [E: packages/mcp/src/client.ts:421] [E: packages/mcp/src/client.ts:495] [E: packages/mcp/src/client.ts:596] [E: packages/mcp/src/client.ts:621] [E: packages/mcp/src/client.ts:668]
- `packages/mcp/src/protocol/stateless.ts` 与 `http-headers.ts`：`2026-07-28` 的 `_meta` 注入、`resultType` 解析、`server/discover` 验证、订阅过滤与 `Mcp-Method`/`Mcp-Name`/`Mcp-Param-*` headers。[E: packages/mcp/src/protocol/stateless.ts:15] [E: packages/mcp/src/protocol/stateless.ts:32] [E: packages/mcp/src/protocol/stateless.ts:59] [E: packages/mcp/src/protocol/http-headers.ts:39] [E: packages/mcp/src/protocol/http-headers.ts:55]
- `packages/mcp/src/config.ts` 与 `src/config-schema.ts`：共享 `mcpServers` 配置校验器与 `pi-schema` JSON Schema 定义。[E: packages/mcp/src/config.ts:57] [E: packages/mcp/src/config-schema.ts:36] [E: packages/mcp/src/config-schema.ts:154]
- `packages/mcp/src/naming.ts`：`createMcpToolName`、`mcpNamespace`、`mcpServerSummary`（自 coding-agent 下沉）。[E: packages/mcp/src/naming.ts:18] [E: packages/mcp/src/naming.ts:33] [E: packages/mcp/src/naming.ts:42]
- `packages/mcp/src/input-schema.ts`、`src/result-schema.ts`、`src/output-limit.ts`、`src/model-content.ts`：工具输入归一化与属性名可声明检查、`CallToolResult` 输出 schema（含 `title: "McpContent"` 便于 codemode `api()` 去重）、20 KiB 中间截断与模型内容转换。[E: packages/mcp/src/input-schema.ts:7] [E: packages/mcp/src/input-schema.ts:22] [E: packages/mcp/src/result-schema.ts:12] [E: packages/mcp/src/result-schema.ts:28] [E: packages/mcp/src/output-limit.ts:9] [E: packages/mcp/src/model-content.ts:21]
- `packages/mcp/src/transports/{transport,lines,stdio,pipe,streamable-http,in-memory}.ts`：通用契约、行缓冲、stdio、外部管道、Streamable HTTP、内存测试 transport。[E: packages/mcp/src/transports/pipe.ts:38] [E: packages/mcp/src/transports/stdio.ts:83] [E: packages/mcp/src/transports/streamable-http.ts:273]
- `packages/mcp/src/oauth/{flow,auth-provider,sign-in,loopback,discovery,provider,errors,callback,index}.ts`：PKCE / DCR / CIMD / 两段式登录 / 刷新锁 / loopback 回调。[E: packages/mcp/src/oauth/sign-in.ts:83] [E: packages/mcp/src/oauth/sign-in.ts:192] [E: packages/mcp/src/oauth/auth-provider.ts:46] [E: packages/mcp/src/oauth/loopback.ts:36]

## 数据模型

### 协议版本与无状态修订 `2026-07-28`

`LATEST_PROTOCOL_VERSION` 仍为 `"2025-11-25"`，`SUPPORTED_PROTOCOL_VERSIONS` 含 `"2025-11-25"`、`"2025-06-18"`、`"2025-03-26"`、`"2024-11-05"`。[E: packages/mcp/src/protocol/types.ts:4] [E: packages/mcp/src/protocol/types.ts:9] 新增 `STATELESS_PROTOCOL_VERSION = "2026-07-28"` 与 `McpProtocolMode = "auto" | "2026-07-28"`。[E: packages/mcp/src/protocol/types.ts:16] [E: packages/mcp/src/protocol/types.ts:23]

无状态修订没有 `initialize` 握手和 session，每条请求在 `_meta` 携带 `io.modelcontextprotocol/protocolVersion`、`clientInfo`、`clientCapabilities` 与可选 `logLevel`。[E: packages/mcp/src/protocol/stateless.ts:32] [E: packages/mcp/src/protocol/stateless.ts:40] 保留错误码 `STATELESS_ERROR_CODES = [-32020, -32021, -32022]`（其中 `HEADER_MISMATCH_ERROR_CODE = -32020`）。[E: packages/mcp/src/protocol/stateless.ts:15] [E: packages/mcp/src/protocol/stateless.ts:21]

### `McpClientOptions` 与 `McpRequestOptions`

`McpClientOptions` 扩展 `Implementation`，含 `capabilities`、`protocolVersion`、`protocol`（默认 `"auto"`）、`logLevel`、`requestTimeoutMs`（默认 `DEFAULT_REQUEST_TIMEOUT_MS = 30_000`）、`connectTimeoutMs`、`roots`。[E: packages/mcp/src/client.ts:57] [E: packages/mcp/src/client.ts:78] [E: packages/mcp/src/client.ts:83] [E: packages/mcp/src/client.ts:88] [E: packages/mcp/src/client.ts:91] [E: packages/mcp/src/client.ts:736] `McpRequestOptions` 支持 `signal`、`timeoutMs`、`onProgress` 与无状态扩展续传回调 `onExtensionResult`。[E: packages/mcp/src/client.ts:99] [E: packages/mcp/src/client.ts:105]

### 共享配置、命名与结果 helper

- `validateMcpServerConfig(name, raw, options)` 校验 `command` / `url` / `type` / `enabled` / `timeout` / `description` / `protocol`（`"auto" | "2026-07-28"`）/ `oauth` 并保留未知字段；`"cimd"` 仅在提供 `options.checkMetadataDocumentCallback` 时放行。[E: packages/mcp/src/config.ts:57] [E: packages/mcp/src/config.ts:91] [E: packages/mcp/src/config.ts:155] `isMcpServerOverride(entry)` 判断无 `command`/`url`/`type` 的覆盖项。[E: packages/mcp/src/config.ts:188]
- `config-schema.ts` 用 `@earendil-works/pi-schema` 导出 `mcpServerBaseProperties`、`mcpOAuthProperties`、`mcpStdioServerProperties`、`mcpHttpServerProperties` 及闭合对象 `McpStdioServerSchema` / `McpHttpServerSchema`。[E: packages/mcp/src/config-schema.ts:36] [E: packages/mcp/src/config-schema.ts:56] [E: packages/mcp/src/config-schema.ts:128] [E: packages/mcp/src/config-schema.ts:142] [E: packages/mcp/src/config-schema.ts:154] [E: packages/mcp/src/config-schema.ts:156]
- `createMcpToolName(server, tool, isTaken?)` 生成 `mcp__<server>__<tool>`，非 `[A-Za-z0-9_]` 替换为 `_`，超 64 字符或碰撞时加 `sha256` 8 hex 后缀；`mcpNamespace(server)` 返回 `mcp__${server.replace(/-/g, "_")}`。[E: packages/mcp/src/naming.ts:18] [E: packages/mcp/src/naming.ts:33]
- `createMcpResultSchema(outputSchema)` 将 MCP 工具输出包成 `{ content: McpContent[], structuredContent, isError? }` 并重写局部 `$ref` 到 `#/properties/structuredContent`；`CONTENT_BLOCK_SCHEMA` 带 `title: "McpContent"` 供 codemode `api()` 只声明一次。[E: packages/mcp/src/result-schema.ts:12] [E: packages/mcp/src/result-schema.ts:28]
- `isMcpInputSchemaDeclarable(schema)` 校验所有层级属性名是否符合 `^[a-zA-Z0-9_.-]{1,64}$`（避免 Anthropic 拒绝整次请求）。[E: packages/mcp/src/input-schema.ts:16] [E: packages/mcp/src/input-schema.ts:22]
- `toLlmContent` 与 `toMcpModelContent`（加上 `limitMcpContent`、`MCP_OUTPUT_MAX_BYTES = 20 * 1024`）分别负责通用转换与 coding-agent 风格的资源链接/二进制落盘/20 KiB 中间截断。[E: packages/mcp/src/protocol/content.ts:112] [E: packages/mcp/src/model-content.ts:21] [E: packages/mcp/src/output-limit.ts:9] [E: packages/mcp/src/output-limit.ts:28]

### 错误与 Transport 契约

`McpError` / `McpConnectionClosedError` / `McpTimeoutError` / `McpAbortError`（注意 `this.name === "AbortError"`）与 `parseJsonRpcMessage` 位于 `protocol/jsonrpc.ts`。[E: packages/mcp/src/protocol/jsonrpc.ts:53] [E: packages/mcp/src/protocol/jsonrpc.ts:65] [E: packages/mcp/src/protocol/jsonrpc.ts:72] [E: packages/mcp/src/protocol/jsonrpc.ts:85] [E: packages/mcp/src/protocol/jsonrpc.ts:118]

`McpTransport` 支持 `send(message, { signal, headers })`、可选 `readonly sendsHeaders?: boolean` 与 `setProtocolVersion?(version)`。[E: packages/mcp/src/transports/transport.ts:9] [E: packages/mcp/src/transports/transport.ts:20] [E: packages/mcp/src/transports/transport.ts:31] `TransportEvents.emitClose()` 最多触发一次。[E: packages/mcp/src/transports/transport.ts:71]

## 控制流

### `connect()` 双协议协商与无状态请求

1. `new McpClient(options)` 冻结 options，构造 `this.meta`，注册 `ping`（及可选 `roots/list`）handler。[E: packages/mcp/src/client.ts:292] [E: packages/mcp/src/client.ts:306] [E: packages/mcp/src/client.ts:309]
2. `connect(transport)` 仅允许 `idle`，挂 listener 并 `transport.start()`。[E: packages/mcp/src/client.ts:339] [E: packages/mcp/src/client.ts:351] 若 `options.protocol === "2026-07-28"` 直接走 `discover()`；否则先发 `initialize`。[E: packages/mcp/src/client.ts:353] [E: packages/mcp/src/client.ts:392]
3. 经典 `initialize` 成功后检查 `SUPPORTED_PROTOCOL_VERSIONS`、`transport.setProtocolVersion?.(...)`、发 `notifications/initialized`。[E: packages/mcp/src/client.ts:408] [E: packages/mcp/src/client.ts:415] [E: packages/mcp/src/client.ts:416] 若 `initialize` 被拒绝（`StatelessInitializeError` 判为 `"stateless"`，或 `initializeRejection()` 判定的 JSON-RPC error / HTTP 400），回退发 `server/discover`；超时为 `rejection === "stateless" ? this.connectTimeoutMs() : Math.min(this.connectTimeoutMs(), DISCOVER_AFTER_INITIALIZE_TIMEOUT_MS)`（`DISCOVER_AFTER_INITIALIZE_TIMEOUT_MS = 10_000`）。[E: packages/mcp/src/client.ts:63] [E: packages/mcp/src/client.ts:375] [E: packages/mcp/src/client.ts:377] 若 `server/discover` 也失败且 `rejection === "stateless" && !answered && !isConnectionLost(discoverError)`（`answered = discoverError instanceof McpError`），则直接重抛 `discoverError`；否则抛出 `McpInitializeRejectedError`（附 `rejection`、`discoverError`；仅 `rejection === "stateless" && answered` 时沿用 `discoverError.message`）。[E: packages/mcp/src/client.ts:384] [E: packages/mcp/src/client.ts:385] [E: packages/mcp/src/client.ts:386] [E: packages/mcp/src/client.ts:387] [E: packages/mcp/README.md:36]
4. `discover()` 设置 `stateless = true`、`transport.setProtocolVersion?.("2026-07-28")`，验证 `supportedVersions` 含 `2026-07-28`，保存 `serverInfo`/`capabilities`/`instructions`。[E: packages/mcp/src/client.ts:421] [E: packages/mcp/src/client.ts:427] 此后 `ping()` 实际发 `server/discover`。[E: packages/mcp/src/client.ts:487]
5. 无状态请求经 `requestConnected()` 循环处理（最多 `MAX_INPUT_ROUNDS = 16` 轮）：`resultType === "input_required"`（仅限 `tools/call`、`resources/read`、`prompts/get`）调已注册 handler 回填 `inputResponses` 与 `requestState` 重发；其它自定义 `resultType` 交给 `onExtensionResult` 返回 `requestState` 续传，否则抛错。[E: packages/mcp/src/client.ts:68] [E: packages/mcp/src/client.ts:70] [E: packages/mcp/src/client.ts:682] [E: packages/mcp/src/client.ts:710]
6. `listTools()` 分页上限 `MAX_LIST_PAGES = 1_000`；在无状态 + `transport.sendsHeaders` 时解析 `x-mcp-header` 绑定，非法工具被剔除并通过 `onError` 上报，合法工具的 `Mcp-Param-*` headers 随 `tools/call` 发送。[E: packages/mcp/src/client.ts:58] [E: packages/mcp/src/client.ts:495] [E: packages/mcp/src/client.ts:500] [E: packages/mcp/src/client.ts:579]
7. `listen(filter, { signal })` 发起 `subscriptions/listen` 流，在收到 `notifications/subscriptions/acknowledged` 后 resolve 为 `McpSubscription`（含 agreed `notifications`、`closed`、`close()`）。[E: packages/mcp/src/client.ts:621]
8. `callTool()` 省略 `content` 时补 `[]`，`isError: true` 不抛协议错误；`close()` 清理 pending 并触发一次 `onClose`。[E: packages/mcp/src/client.ts:232] [E: packages/mcp/src/client.ts:596] [E: packages/mcp/src/client.ts:668] [E: packages/mcp/src/client.ts:959]

### 四种 Transport

- **`StdioTransport`**：`crossSpawn`（`cross-spawn` `7.1.2`），非 Windows `detached: USE_PROCESS_GROUPS` 并按负 pid 杀进程组；Windows 走 `taskkill /pid … /T /F`；`close` 先关 stdin 等 `STDIN_CLOSE_GRACE_MS = 500`，再 `SIGTERM`，再 `closeTimeoutMs`（默认 `2_000`）`SIGKILL`；stderr 缓冲默认 `64 KiB`（在 `lines.ts`）。[E: packages/mcp/src/transports/stdio.ts:3] [E: packages/mcp/src/transports/stdio.ts:8] [E: packages/mcp/src/transports/stdio.ts:10] [E: packages/mcp/src/transports/stdio.ts:11] [E: packages/mcp/src/transports/stdio.ts:26] [E: packages/mcp/src/transports/stdio.ts:115] [E: packages/mcp/src/transports/stdio.ts:121] [E: packages/mcp/src/transports/stdio.ts:198] [E: packages/mcp/src/transports/lines.ts:4]
- **`PipeTransport`**：复用 `JsonRpcLineReader`，把外部启动进程的 `McpPipe`（如 `@earendil-works/pi-env` 的 `openProcess()`）适配成 MCP stdio transport；`close()` 先 `closeStdin()`，超时 `2_000` ms 后 `pipe.close()`。[E: packages/mcp/src/transports/pipe.ts:5] [E: packages/mcp/src/transports/pipe.ts:38] [E: packages/mcp/src/transports/pipe.ts:100]
- **`StreamableHttpTransport`**：声明 `readonly sendsHeaders = true`；以无 receiver 包装调用 `fetch`（防 Cloudflare Workers `Illegal invocation`）；`setProtocolVersion("2026-07-28")` 启用无状态模式并清空 session id；捕获 `mcp-session-id`、发 `MCP-Protocol-Version` 与 `Authorization: Bearer`；`needsAuthorization()` 对 401 及带 `insufficient_scope` 的 403 回调 `onUnauthorized` 并重试一次；SSE 经 `consumeSseStream` 解析与 `last-event-id` 续传；有 session 时 `close()` 发 DELETE。[E: packages/mcp/src/transports/streamable-http.ts:203] [E: packages/mcp/src/transports/streamable-http.ts:273] [E: packages/mcp/src/transports/streamable-http.ts:298] [E: packages/mcp/src/transports/streamable-http.ts:311] [E: packages/mcp/src/transports/streamable-http.ts:383] [E: packages/mcp/src/transports/streamable-http.ts:418] [E: packages/mcp/src/transports/streamable-http.ts:461] [E: packages/mcp/src/transports/streamable-http.ts:576]
- **`InMemoryTransport`**：仅从 `@earendil-works/pi-mcp/testing` 导出，`createInMemoryTransportPair()` 成对 `queueMicrotask` 投递。[E: packages/mcp/src/testing/index.ts:1] [E: packages/mcp/src/transports/in-memory.ts:24] [E: packages/mcp/src/transports/in-memory.ts:45]

### OAuth 与两段式登录

- Discovery / 端点安全：`parseWwwAuthenticate`、`discoverProtectedResourceMetadata`、`discoverAuthorizationServerMetadata`、`discoverOAuthServerInfo`（可注入 `authorizationServerMetadataUrl`）、`selectResource`；非 loopback 非 HTTPS 抛 `OAuthInsecureEndpointError`。[E: packages/mcp/src/oauth/discovery.ts:39] [E: packages/mcp/src/oauth/discovery.ts:148] [E: packages/mcp/src/oauth/discovery.ts:202] [E: packages/mcp/src/oauth/flow.ts:135]
- PKCE S256、DCR、CIMD、RFC 9207 `iss` 校验与 `stepUpScope()` 均在 `flow.ts`；`invalid_client` / `unauthorized_client` 在 `refreshOnly` 时仅当 stored `client_id` 未变才清 `client`/`tokens`/`discovery`（非 `refreshOnly` 清 `"all"`），`invalid_grant` 清 `"tokens"`。[E: packages/mcp/src/oauth/flow.ts:206] [E: packages/mcp/src/oauth/flow.ts:327] [E: packages/mcp/src/oauth/flow.ts:394] [E: packages/mcp/src/oauth/flow.ts:424] [E: packages/mcp/src/oauth/flow.ts:473] [E: packages/mcp/src/oauth/flow.ts:486]
- `createMcpAuthProvider()`（`oauth/auth-provider.ts`）：在过期前 `REFRESH_SKEW_MS = 30_000` 或 401 后，经 `store.withRefreshLock(...)` 共享单次 refresh；`insufficient_scope` 直接抛 `McpOAuthAuthorizationRequiredError`；暴露 `settled()` 供关闭前等 rotated token 落盘。[E: packages/mcp/src/oauth/auth-provider.ts:30] [E: packages/mcp/src/oauth/auth-provider.ts:46] [E: packages/mcp/src/oauth/auth-provider.ts:101] [E: packages/mcp/src/oauth/auth-provider.ts:104]
- `startMcpSignIn()` 与 `completeMcpSignIn()`（`oauth/sign-in.ts`）把登录拆成可跨请求的两段，搭配 `listenForLoopbackSignIn()` / `waitForLoopbackSignIn()` / `responseFromRedirectUrl()`（`oauth/loopback.ts`）；另一进程持锁超时抛 `McpRefreshLockBusyError` 时跳过 refresh 转入浏览器步骤。[E: packages/mcp/src/oauth/sign-in.ts:83] [E: packages/mcp/src/oauth/sign-in.ts:109] [E: packages/mcp/src/oauth/sign-in.ts:192] [E: packages/mcp/src/oauth/loopback.ts:36] [E: packages/mcp/src/oauth/loopback.ts:73] [E: packages/mcp/src/oauth/loopback.ts:114]

> [!NOTE]
> 关于 commit `52bddb5f7d`（预注册 OAuth client 被拒时保留登录态并抛 `OAuthClientRejectedError` / `OAuthRegistrationUnsupportedError`）：该提交虽在 git 历史中，但已在 `cd9c7cd4bc` 的祖先提交 `6f9680ef3d` 中被回退。**当前 `HEAD`（`cd9c7cd4bc`）中不存在 `OAuthClientRejectedError`、`OAuthRegistrationUnsupportedError` 或 `preRegisteredClient`**，`invalid_client` / `unauthorized_client` 仍按 `flow.ts:473` 清除凭证重试。[E: packages/mcp/src/oauth/errors.ts:1] [E: packages/mcp/src/oauth/flow.ts:473] [U]

## 设计动机与权衡

- **无官方 MCP SDK 依赖**：只依赖 `pi-schema` 与 `cross-spawn`，保持体积小且无 Zod；OAuth PKCE 直接用 WebCrypto。[E: packages/mcp/package.json:58] [E: packages/mcp/README.md:3]
- **共享工具契约下沉**：`createMcpToolName`、`validateMcpServerConfig`、`config-schema.ts`、`toMcpModelContent`、`limitMcpContent`、`createMcpResultSchema` 迁入 `pi-mcp`，使 coding-agent 与其它宿主（如 `apps/roam`）以相同规则命名、校验与呈现 MCP 工具。[E: packages/mcp/src/naming.ts:18] [E: packages/mcp/src/config-schema.ts:156]
- **默认先试 `initialize`**：兼容所有旧版 server，仅在明确被拒时再 probe `server/discover` 切到 `2026-07-28`；部分只支持无状态协议且拒绝 `initialize` 后直接退出的 stdio server，则由宿主用 `protocol: "2026-07-28"` 重启。[E: packages/mcp/README.md:36]

## gotcha

- `McpClient` 只能从 `idle` 连接一次；失败即进入 `closed`，重连需新建实例。[E: packages/mcp/src/client.ts:340]
- `McpAbortError.name === "AbortError"`，不是 `"McpAbortError"`。[E: packages/mcp/src/protocol/jsonrpc.ts:85]
- `CallToolResult.isError === true` 仍是成功的 JSON-RPC 响应，不抛异常。[E: packages/mcp/src/protocol/content.ts:65] [E: packages/mcp/src/client.ts:232]
- `InMemoryTransport` / `createInMemoryTransportPair` 只从 `@earendil-works/pi-mcp/testing` 导出。[E: packages/mcp/package.json:24] [E: packages/mcp/src/testing/index.ts:1]
- `config-schema.ts` 不表达跨字段约束（transport 选择、端口一致、`cimd` 限制），`validateMcpServerConfig()` 才是运行时信任边界。[E: packages/mcp/src/config.ts:57]
- `cd9c7cd4bc` 不含 `52bddb5f7d` 引入的 `OAuthClientRejectedError` / `OAuthRegistrationUnsupportedError`（已在 `6f9680ef3d` 回退）。[U]
- 未安装上游 `node_modules`，本页未运行 `packages/mcp` 的 vitest。[U]

## 跨包边界

- 依赖 `@earendil-works/pi-schema` `1.11.0`（[subsys.schema.validator](../schema/validator.md)）与 `cross-spawn` `7.1.2`；不依赖 `pi-ai`、`pi-agent-core`、`pi-coding-agent`、`chord`、`pi-durable`。[E: packages/mcp/package.json:58] [E: packages/mcp/package.json:59]
- coding-agent 是主要消费者，`extensions/mcp/runtime.ts`、`config.ts`、`tools.ts`、`oauth.ts`、`index.ts` 直接复用本包的 `McpClient`、共享配置/命名/内容 helper 与两段式 OAuth 登录；详见 [subsys.coding-agent.mcp](../coding-agent/mcp.md) 与 [surface.mcp.overview](../../surface/mcp/overview.md)。
- 分层位置：[spine.layered-architecture](../../spine/layered-architecture.md) 与 [ref.package-index](../../reference/package-index.md)。

## Sources

- packages/mcp/package.json
- packages/mcp/README.md
- packages/mcp/src/index.ts
- packages/mcp/src/client.ts
- packages/mcp/src/auth-provider.ts
- packages/mcp/src/config.ts
- packages/mcp/src/config-schema.ts
- packages/mcp/src/naming.ts
- packages/mcp/src/input-schema.ts
- packages/mcp/src/result-schema.ts
- packages/mcp/src/output-limit.ts
- packages/mcp/src/model-content.ts
- packages/mcp/src/protocol/jsonrpc.ts
- packages/mcp/src/protocol/types.ts
- packages/mcp/src/protocol/content.ts
- packages/mcp/src/protocol/stateless.ts
- packages/mcp/src/protocol/http-headers.ts
- packages/mcp/src/transports/transport.ts
- packages/mcp/src/transports/lines.ts
- packages/mcp/src/transports/stdio.ts
- packages/mcp/src/transports/pipe.ts
- packages/mcp/src/transports/streamable-http.ts
- packages/mcp/src/transports/in-memory.ts
- packages/mcp/src/oauth/index.ts
- packages/mcp/src/oauth/flow.ts
- packages/mcp/src/oauth/auth-provider.ts
- packages/mcp/src/oauth/sign-in.ts
- packages/mcp/src/oauth/loopback.ts
- packages/mcp/src/oauth/discovery.ts
- packages/mcp/src/oauth/provider.ts
- packages/mcp/src/oauth/errors.ts
- packages/mcp/src/oauth/callback.ts
- packages/mcp/src/testing/index.ts
- packages/mcp/test/client.test.ts
- packages/mcp/test/content.test.ts
- packages/mcp/test/stdio.test.ts
- packages/mcp/test/streamable-http.test.ts
- packages/mcp/test/oauth.test.ts
- packages/coding-agent/package.json
- packages/coding-agent/src/extensions/mcp/runtime.ts

## 相关

- [spine.layered-architecture](../../spine/layered-architecture.md) — monorepo 分层与构建顺序。
- [ref.package-index](../../reference/package-index.md) — `@earendil-works/pi-mcp` 包信息与 exports。
- [subsys.schema.validator](../schema/validator.md) — 本包依赖的 `@earendil-works/pi-schema`。
- [surface.mcp.overview](../../surface/mcp/overview.md) — 用户可见 `/mcp`、`pi mcp` 与 `mcp.json`。
- [subsys.coding-agent.mcp](../coding-agent/mcp.md) — 内置 `mcp` 扩展与 `McpServerConnection`。
- [surface.extensions.api](../../surface/extensions/api.md) — `registerTool` / `registerCommand` / `registerMcpServer` 契约。
