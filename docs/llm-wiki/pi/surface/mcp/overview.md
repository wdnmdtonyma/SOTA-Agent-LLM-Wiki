---
id: surface.mcp.overview
title: MCP 服务器与 /mcp
kind: surface
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/extensions/mcp/index.ts
  - packages/coding-agent/src/extensions/mcp/cli.ts
  - packages/coding-agent/src/extensions/mcp/cli.lazy.ts
  - packages/coding-agent/src/extensions/mcp/config.ts
  - packages/coding-agent/src/extensions/mcp/ui.ts
  - packages/coding-agent/src/extensions/mcp/oauth.ts
  - packages/coding-agent/src/extensions/mcp/runtime.ts
  - packages/coding-agent/src/extensions/mcp/tools.ts
  - packages/coding-agent/src/extensions/mcp/resources.ts
  - packages/coding-agent/src/extensions/mcp/log.ts
  - packages/coding-agent/src/core/mcp-servers.ts
  - packages/coding-agent/src/core/mcp-config-schema.ts
  - packages/coding-agent/schemas/mcp.schema.json
  - packages/coding-agent/src/extensions/index.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/cli/args.ts
  - packages/coding-agent/src/config.ts
  - packages/coding-agent/src/core/slash-commands.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/trust-manager.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/docs/mcp.md
  - packages/coding-agent/test/mcp-extension.test.ts
  - packages/coding-agent/test/mcp-command.test.ts
symbols:
  - createMcpExtension
  - runMcpCommand
  - loadMcpConfig
  - validateMcpServerConfig
  - McpExposure
  - McpOAuthConfig
  - McpServerConfig
  - getMcpToolExposure
  - showMcpManager
  - signInMcpServer
  - McpOAuthCredentialStore
related:
  - subsys.coding-agent.mcp
  - subsys.mcp.client
  - surface.codemode.overview
  - surface.slash-commands.overview
  - ref.coding-agent.slash-commands
  - surface.extensions.api
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.mcp.overview` 是 pi-coding-agent 的 MCP 用户面：内置 replaceable 扩展 `builtin:mcp` 注册 `/mcp` 管理器（可用 `--no-mcp` 禁用）；会话外 `pi mcp` 支持 `add`/`remove`/`list`/`login`/`logout`（含 `--oauth-client-registration`、`list --json` 的 `resources: true` 与 `login --timeout` 的 `signInMcpServer()` 超时）；配置来自 `~/.pi/agent/mcp.json` 与受信任项目的 `.pi/mcp.json`，现发布 JSON Schema `schemas/mcp.schema.json` 并支持无状态协议 `"protocol": "2026-07-28"`。[E: packages/coding-agent/src/cli/args.ts:235] [E: packages/coding-agent/src/main.ts:865] [E: packages/coding-agent/src/extensions/mcp/cli.ts:69] [E: packages/coding-agent/src/extensions/mcp/cli.ts:76] [E: packages/coding-agent/src/extensions/mcp/cli.ts:112] [E: packages/coding-agent/schemas/mcp.schema.json:3]

## 能回答的问题

- `/mcp` 从哪里注册？为什么它不在 `BUILTIN_SLASH_COMMANDS`？怎样用 `--no-mcp` 关掉内置 MCP？
- `pi mcp` 的子命令和选项（含 `--oauth-client-registration`、`list --json` 的 `resources`、`login --timeout`）有哪些？
- `mcp.json` 的 published schema（`mcp.schema.json`）和 `"protocol": "2026-07-28"` 怎么配？
- user-level `~/.pi/agent/mcp.json` 与 project `.pi/mcp.json` 如何合并？
- `McpExposure` 四档（默认 `codemode`）和 `codemode` section / `api()` 如何配合？
- 预注册 OAuth client 被拒保留登录态（`52bddb5f7d`）在 `cd9c7cd4bc` 是否存在？

## 1 Identity

内置 replaceable 扩展 `mcp` 工厂为 `createMcpExtension()`，可用 CLI `--no-mcp` 设置 `disabledBuiltinExtensions: ["mcp"]` 彻底关闭。[E: packages/coding-agent/src/extensions/index.ts:13] [E: packages/coding-agent/src/cli/args.ts:38] [E: packages/coding-agent/src/cli/args.ts:235] [E: packages/coding-agent/src/cli/args.ts:379] [E: packages/coding-agent/src/main.ts:865]

会话外入口 `pi mcp` 在 `main.ts` 中于 `parseArgs()` 前短路懒加载 `runMcpCommand()`。[E: packages/coding-agent/src/main.ts:672] [E: packages/coding-agent/src/extensions/mcp/cli.lazy.ts:2]

## 2 入口：`/mcp` 与 `pi mcp`

### `/mcp`（会话内）

`BUILTIN_SLASH_COMMANDS`（24 项）不含 `mcp`；`/mcp` 由扩展 `pi.registerCommand("mcp", ...)` 提供，支持 `/mcp`、`/mcp login [server]`、`/mcp logout [server]`、`/mcp reconnect [server]`。[E: packages/coding-agent/src/core/slash-commands.ts:19] [E: packages/coding-agent/src/extensions/mcp/index.ts:313] [E: packages/coding-agent/src/extensions/mcp/index.ts:1358] TUI 下调 `showMcpManager()`，非 TUI 下 `formatStatus()`。[E: packages/coding-agent/src/extensions/mcp/ui.ts:253] [E: packages/coding-agent/src/extensions/mcp/index.ts:1383] 菜单按 attention 排序，Exposure 选择器提供 `codemode`、`deferred`、`direct`（不含 `hidden`）。[E: packages/coding-agent/src/extensions/mcp/index.ts:127] [E: packages/coding-agent/src/extensions/mcp/index.ts:291] `/reload` 重新触发 `session_start` 以重读 `mcp.json`。[E: packages/coding-agent/src/extensions/mcp/index.ts:1195]

### `pi mcp` CLI（会话外）

`runMcpCommand()` 实现 `add`、`remove`、`list`、`login`、`logout`（无 `reconnect`）：[E: packages/coding-agent/src/extensions/mcp/cli.ts:225]
- `add` 新增支持 **`--oauth-client-registration <mode>`**（`auto` / `cimd` / `dcr`），并支持 `--url`、`--header`、`--bearer-token-env-var`、`--oauth-client-id`、`--oauth-client-secret`、`--oauth-callback-port`、`--oauth-client-name`、`--env`、`--cwd`、`--exposure`、`--description` 与 `-l` / `--local`。[E: packages/coding-agent/src/extensions/mcp/cli.ts:69] [E: packages/coding-agent/src/extensions/mcp/cli.ts:369] [E: packages/coding-agent/src/extensions/mcp/cli.ts:419]
- `list [--json]`：`ServerReport` 新增可选字段 **`resources?: true`**（表明 server 提供 resources，不在 `list` 时全量拉取）；任一配置错误或 enabled server 未 connected 时退出码 1。[E: packages/coding-agent/src/extensions/mcp/cli.ts:112] [E: packages/coding-agent/src/extensions/mcp/cli.ts:548]
- `login <server> [-l] [--timeout <seconds>]`：默认 `DEFAULT_LOGIN_TIMEOUT_SECONDS = 300`，以 `AbortSignal.timeout(timeoutMs)` 包裹 `signInMcpServer()`（刷新与浏览器回调等待），**不含**前置的 `connection.getClient()` 探测与登录后的 `connection.reconnect()`。[E: packages/coding-agent/src/extensions/mcp/cli.ts:76] [E: packages/coding-agent/src/extensions/mcp/cli.ts:80] [E: packages/coding-agent/src/extensions/mcp/cli.ts:614] [E: packages/coding-agent/src/extensions/mcp/cli.ts:639] [E: packages/coding-agent/src/extensions/mcp/cli.ts:651]
- 未信任项目存在 `.pi/mcp.json` 时，`list`/`login` 提示文件被忽略，`add -l` 仍写入并提示需先 trust。[E: packages/coding-agent/test/mcp-command.test.ts:241] [E: packages/coding-agent/test/mcp-command.test.ts:243]

## 3 配置文件、`mcp.schema.json` 与 `protocol: "2026-07-28"`

配置文件为 `~/.pi/agent/mcp.json`（可用 `PI_CODING_AGENT_DIR` / `--agent-dir` 覆盖）与受信任项目的 `.pi/mcp.json`。[E: packages/coding-agent/src/config.ts:610] [E: packages/coding-agent/src/config.ts:637] [E: packages/coding-agent/src/config.ts:650] [E: packages/coding-agent/src/extensions/mcp/config.ts:141] [E: packages/coding-agent/src/core/trust-manager.ts:30]

仓库现由 `core/mcp-config-schema.ts`（组合 `@earendil-works/pi-mcp/config-schema` 与 `@earendil-works/pi-schema`）生成发布版 JSON Schema `packages/coding-agent/schemas/mcp.schema.json`（`$id: "https://pi.dev/schemas/mcp.schema.json"`），可在 `mcp.json` 通过 `$schema` 引用获取编辑器校验与补全。[E: packages/coding-agent/src/core/mcp-config-schema.ts:27] [E: packages/coding-agent/schemas/mcp.schema.json:2] [E: packages/coding-agent/schemas/mcp.schema.json:3]

每条 server 配置新增 **`"protocol": "auto" | "2026-07-28"`**（默认 `"auto"`）：`"auto"` 先发 `initialize`，被拒时自动探查 `server/discover` 并对 stdio server 重启试一次无状态修订；`"2026-07-28"` 跳过握手只使用无状态修订。[E: packages/coding-agent/src/core/mcp-config-schema.ts:88] [E: packages/mcp/src/config-schema.ts:40] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:360]

project 同名条目若无 `command`、`url`、`type` 则视为 override，仅允许 `enabled`、`exposure`、`toolExposure`；`auth` 禁止出现在 project 文件。[E: packages/coding-agent/src/extensions/mcp/config.ts:74] [E: packages/coding-agent/src/extensions/mcp/config.ts:126] [E: packages/coding-agent/test/mcp-extension.test.ts:103] [E: packages/coding-agent/test/mcp-extension.test.ts:288]

## 4 Exposure 与发现机制

`McpExposure` 为 `"codemode" | "deferred" | "direct" | "hidden"`，默认 `"codemode"`；`"codemode-deferred"` 归一为 `"codemode"`。[E: packages/coding-agent/src/core/mcp-servers.ts:51] [E: packages/coding-agent/src/core/mcp-servers.ts:65] [E: packages/coding-agent/src/core/mcp-servers.ts:129] [E: packages/coding-agent/test/mcp-extension.test.ts:157]

| `McpExposure` | 模型可达方式 |
|---|---|
| `codemode`（默认） | 不声明给模型；在 `codemode` section 列为 namespace（含 `aliases: [serverName]`），脚本用 `api()` 查找并调用，必要时激活 `codemode`（受 `autoEnableCodemode` 控制） |
| `deferred` | 不声明，直到 `tool_search` 加载匹配项；激活 `tool_search` |
| `direct` | 直接声明给模型（含非法属性名工具会被 `isDemoted()` 自动降级为 `codemode`）；首 prompt 最多等待 `startupWaitMs`（10s） |
| `hidden` | 已注册但不可达 |

[E: packages/coding-agent/src/extensions/mcp/index.ts:158] [E: packages/coding-agent/src/extensions/mcp/index.ts:258] [E: packages/coding-agent/src/extensions/mcp/index.ts:532] [E: packages/coding-agent/src/extensions/mcp/index.ts:552] [E: packages/coding-agent/src/extensions/mcp/index.ts:1237]

仅在 `codemode` section 未列出某个间接 server（例如失败或需登录）时，`mcp_servers` 系统提示段才补列该 server。[E: packages/coding-agent/src/extensions/mcp/index.ts:1263] 工具名由 `pi-mcp` 的 `createMcpToolName()` 生成（`mcp__<server>__<tool>`）；带 resources 的已启用（`isEnabled(server)`）非 hidden server 自动注册 `list_mcp_resources`、`list_mcp_resource_templates`、`read_mcp_resource`。[E: packages/coding-agent/src/extensions/mcp/index.ts:33] [E: packages/coding-agent/src/extensions/mcp/index.ts:500] [E: packages/coding-agent/src/extensions/mcp/resources.ts:35]

## 5 OAuth 与 `auth.provider`

无 `Authorization` header 与 `auth` 的 HTTP server 走 OAuth，凭据存 `~/.pi/agent/mcp-auth.json`，键为 `mcpNamespace(name)|url`；刷新经 `proper-lockfile` 跨进程加锁。[E: packages/coding-agent/src/extensions/mcp/oauth.ts:60] [E: packages/coding-agent/src/extensions/mcp/oauth.ts:103] [E: packages/coding-agent/src/extensions/mcp/runtime.ts:100]

OAuth 支持 `clientId`、`clientSecret`、`callbackPort`、`callbackUrl`、`scope`、`clientName`、`clientRegistration`（`"auto" | "dcr" | "cimd"`，CLI 可设 `--oauth-client-registration`）与 `authServerMetadataUrl`（需手改 JSON）。[E: packages/coding-agent/src/core/mcp-config-schema.ts:109] [E: packages/coding-agent/src/extensions/mcp/cli.ts:69] `auth: { provider }` 则每请求动态读取 `/login` provider token。[E: packages/coding-agent/src/extensions/mcp/runtime.ts:213]

> [!NOTE]
> commit `52bddb5f7d`（预注册 OAuth client 被拒保留登录态）已在 `cd9c7cd4bc` 历史中被 `6f9680ef3d` 回退；**当前 `HEAD` 中不存在 `OAuthClientRejectedError` 或 `OAuthRegistrationUnsupportedError`**。[E: packages/mcp/src/oauth/flow.ts:473] [U]

## 6 跨包关系

- [subsys.coding-agent.mcp](../../subsystems/coding-agent/mcp.md)：连接状态机、`registerPendingNamespace`、`isDemoted` 与锁机制。
- [subsys.mcp.client](../../subsystems/mcp/client.md)：`@earendil-works/pi-mcp`、`2026-07-28`、共享命名/校验/结果 helper 与两段式 OAuth。
- [surface.codemode.overview](../codemode/overview.md)：`codemode` 工具、`api()`、`codemode` section 与默认 exposure 协作。
- [surface.slash-commands.overview](../commands/overview.md) / [ref.coding-agent.slash-commands](../../reference/slash-commands.md)：`/mcp` 为扩展命令，不在 24 个内置命令内。
- [surface.extensions.api](../extensions/api.md)：`registerCommand`、`registerMcpServer`、`registerPendingNamespace` 与 `reachesTools`。

## Gotcha

- `--no-mcp` 关闭的是内置扩展 `builtin:mcp`；`pi mcp` CLI 仍独立可用。[E: packages/coding-agent/src/main.ts:672] [E: packages/coding-agent/src/main.ts:865]
- TUI Exposure 菜单不列 `hidden`，配置 `hidden` 或 `toolExposure` 需编辑 JSON 或用 `pi mcp add --exposure hidden`。[E: packages/coding-agent/src/extensions/mcp/index.ts:127]
- `authServerMetadataUrl` 无 `pi mcp add` 旗标，须编辑 `mcp.json`。[E: packages/coding-agent/src/extensions/mcp/cli.ts:69]
- 服务器 `notifications/message` 写至 `~/.pi/agent/mcp.log`（超过 `5 MB` 轮转到 `mcp.log.1`）。[E: packages/coding-agent/src/extensions/mcp/log.ts:10]

## Sources

- packages/coding-agent/src/extensions/mcp/index.ts
- packages/coding-agent/src/extensions/mcp/cli.ts
- packages/coding-agent/src/extensions/mcp/cli.lazy.ts
- packages/coding-agent/src/extensions/mcp/config.ts
- packages/coding-agent/src/extensions/mcp/ui.ts
- packages/coding-agent/src/extensions/mcp/oauth.ts
- packages/coding-agent/src/extensions/mcp/runtime.ts
- packages/coding-agent/src/extensions/mcp/tools.ts
- packages/coding-agent/src/extensions/mcp/resources.ts
- packages/coding-agent/src/extensions/mcp/log.ts
- packages/coding-agent/src/core/mcp-servers.ts
- packages/coding-agent/src/core/mcp-config-schema.ts
- packages/coding-agent/schemas/mcp.schema.json
- packages/coding-agent/src/extensions/index.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/config.ts
- packages/coding-agent/src/core/slash-commands.ts
- packages/coding-agent/src/core/resource-loader.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/trust-manager.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/docs/mcp.md
- packages/coding-agent/test/mcp-extension.test.ts
- packages/coding-agent/test/mcp-command.test.ts

## 相关

- [subsys.coding-agent.mcp](../../subsystems/coding-agent/mcp.md): 内置 MCP 扩展的连接、工具注册、resource tools 与 `mcp_servers` section。
- [subsys.mcp.client](../../subsystems/mcp/client.md): `@earendil-works/pi-mcp` 的 `McpClient`、transport 与 OAuth。
- [surface.codemode.overview](../codemode/overview.md): `codemode` 工具；MCP 默认 exposure 与 `autoEnableCodemode` 的协作面。
- [surface.slash-commands.overview](../commands/overview.md): slash 命令总览；`/mcp` 是 extension command，不是 24 个内置命令之一。
- [ref.coding-agent.slash-commands](../../reference/slash-commands.md): `BUILTIN_SLASH_COMMANDS` 逐项 catalog。
- [surface.extensions.api](../extensions/api.md): `registerCommand` / `registerMcpServer` / replaceable builtin 的 API。
