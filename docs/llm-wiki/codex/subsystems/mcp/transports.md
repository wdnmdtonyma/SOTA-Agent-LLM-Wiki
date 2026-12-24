---
id: subsys.mcp.transports
title: MCP transports
kind: subsystem
tier: T2
source: [codex-rs/rmcp-client/src/protocol_mode.rs, codex-rs/rmcp-client/src/rmcp_client.rs, codex-rs/rmcp-client/src/http_client_adapter.rs, codex-rs/rmcp-client/src/stdio_server_launcher.rs, codex-rs/rmcp-client/src/executor_process_transport.rs, codex-rs/rmcp-client/src/utils.rs, codex-rs/codex-mcp/src/runtime.rs, codex-rs/codex-mcp/src/rmcp_client.rs, codex-rs/exec-server/src/environment.rs]
symbols: [McpProtocolMode, RmcpClient, TransportRecipe, PendingTransport, StdioServerLauncher, LocalStdioServerLauncher, ExecutorStdioServerLauncher, ExecutorProcessTransport, create_pending_transport, run_service_operation]
related: [subsys.mcp.client, subsys.mcp.oauth, subsys.mcp.server]
evidence: explicit
status: verified
updated: c38deaad74
---

> MCP transports are owned by `rmcp-client`: stdio can run as a local child process or through the executor process API, streamable HTTP uses default headers, optional bearer/runtime auth, optional stored OAuth, session-expiry recovery, and active-time timeouts around RMCP service operations, and in-process / parent-socket byte-stream transports cover host-provided servers.[E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:341][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:879][E: codex-rs/rmcp-client/src/executor_process_transport.rs:158][E: codex-rs/rmcp-client/src/rmcp_client.rs:225][E: codex-rs/rmcp-client/src/rmcp_client.rs:226][E: codex-rs/rmcp-client/src/rmcp_client.rs:227][E: codex-rs/rmcp-client/src/rmcp_client.rs:538]

## 能回答的问题

- local stdio MCP server 和 executor stdio MCP server 的边界是什么？
- `make_rmcp_client` 怎样从 config transport 选择 stdio 或 streamable HTTP？
- remote executor transport 怎样把 stdout/stderr event stream 还原成 MCP JSON-RPC？
- Streamable HTTP 如何组合 bearer token、default headers、stored OAuth 和 runtime auth provider？
- operation timeout、`tools/list` transient retry、session-expired 404 recovery 在哪里处理？

## 职责边界

`rmcp-client` owns transport construction and RMCP service calls; `codex-mcp/src/rmcp_client.rs::make_rmcp_client` owns config/environment selection and passes the chosen launcher or HTTP client into `RmcpClient`。[E: codex-rs/rmcp-client/src/rmcp_client.rs:538][E: codex-rs/rmcp-client/src/rmcp_client.rs:705][E: codex-rs/rmcp-client/src/rmcp_client.rs:789][E: codex-rs/codex-mcp/src/rmcp_client.rs:1579]

OAuth behavior is covered in `subsys.mcp.oauth`; this node only covers how OAuth-bearing transports are plugged into RMCP service operations.[E: codex-rs/rmcp-client/src/rmcp_client.rs:178][E: codex-rs/rmcp-client/src/rmcp_client.rs:180][E: codex-rs/rmcp-client/src/rmcp_client.rs:1888]

## 关键文件

- `codex-rs/rmcp-client/src/rmcp_client.rs`: transport recipes, client constructors, initialize, RMCP operations, pending transport creation, retry/recovery logic.[E: codex-rs/rmcp-client/src/rmcp_client.rs:225][E: codex-rs/rmcp-client/src/rmcp_client.rs:538][E: codex-rs/rmcp-client/src/rmcp_client.rs:640][E: codex-rs/rmcp-client/src/rmcp_client.rs:651][E: codex-rs/rmcp-client/src/rmcp_client.rs:705][E: codex-rs/rmcp-client/src/rmcp_client.rs:789][E: codex-rs/rmcp-client/src/rmcp_client.rs:876][E: codex-rs/rmcp-client/src/rmcp_client.rs:1752][E: codex-rs/rmcp-client/src/rmcp_client.rs:1975][E: codex-rs/rmcp-client/src/rmcp_client.rs:2219][E: codex-rs/rmcp-client/src/rmcp_client.rs:2448]
- `codex-rs/rmcp-client/src/stdio_server_launcher.rs`: stdio launch abstraction, local child process launcher, executor process launcher, remote env policy。[E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:96][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:341][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:879]
- `codex-rs/rmcp-client/src/executor_process_transport.rs`: executor process stdin/stdout/stderr adapter for rmcp `Transport`.[E: codex-rs/rmcp-client/src/executor_process_transport.rs:158][E: codex-rs/rmcp-client/src/executor_process_transport.rs:163][E: codex-rs/rmcp-client/src/executor_process_transport.rs:174][E: codex-rs/rmcp-client/src/executor_process_transport.rs:177][E: codex-rs/rmcp-client/src/executor_process_transport.rs:181][E: codex-rs/rmcp-client/src/executor_process_transport.rs:184][E: codex-rs/rmcp-client/src/executor_process_transport.rs:231][E: codex-rs/rmcp-client/src/executor_process_transport.rs:278]
- `codex-rs/rmcp-client/src/utils.rs`: local vs remote env construction and HTTP default-header construction.[E: codex-rs/rmcp-client/src/utils.rs:16][E: codex-rs/rmcp-client/src/utils.rs:61][E: codex-rs/rmcp-client/src/utils.rs:103]
- `codex-rs/codex-mcp/src/runtime.rs`: configured environment resolution and ambient local route-aware HTTP capability.[E: codex-rs/codex-mcp/src/runtime.rs:1437][E: codex-rs/codex-mcp/src/runtime.rs:1477][E: codex-rs/codex-mcp/src/runtime.rs:1376]
- `codex-rs/exec-server/src/environment.rs`: environment-owned exec/filesystem/HTTP capabilities for local and remote execution backends.[E: codex-rs/exec-server/src/environment.rs:736]

## Config selection

- `TransportRecipe` 有四个变体：`ParentSocket`（经启动方 host 的 socket 说与 stdio 相同的 wire protocol）、`InProcess`、`Stdio`、`StreamableHttp`；前两者走 `PendingTransport::ByteStream`。[E: codex-rs/rmcp-client/src/rmcp_client.rs:226][E: codex-rs/rmcp-client/src/rmcp_client.rs:227][E: codex-rs/rmcp-client/src/rmcp_client.rs:230][E: codex-rs/rmcp-client/src/rmcp_client.rs:234][E: codex-rs/rmcp-client/src/rmcp_client.rs:651][E: codex-rs/rmcp-client/src/rmcp_client.rs:655][E: codex-rs/rmcp-client/src/rmcp_client.rs:167]
- `McpRuntimeContext::resolve_server_environment` resolves the configured environment before `make_rmcp_client` receives it as `Result<Option<Arc<Environment>>, String>`。A registered environment is returned for either transport；a missing local stdio environment is an error，missing local HTTP is the ambient-client exception，and an unknown non-local id is an error。`make_rmcp_client` only consumes this pre-resolved result before branching on `Stdio` or `StreamableHttp`。[E: codex-rs/codex-mcp/src/runtime.rs:1437][E: codex-rs/codex-mcp/src/runtime.rs:1472][E: codex-rs/codex-mcp/src/runtime.rs:1474][E: codex-rs/codex-mcp/src/runtime.rs:1477][E: codex-rs/codex-mcp/src/runtime.rs:1481][E: codex-rs/codex-mcp/src/rmcp_client.rs:1579][E: codex-rs/codex-mcp/src/rmcp_client.rs:1685][E: codex-rs/codex-mcp/src/rmcp_client.rs:1708][E: codex-rs/codex-mcp/src/rmcp_client.rs:1739]
- Stdio uses `LocalStdioServerLauncher` for a local environment and `ExecutorStdioServerLauncher` backed by the resolved environment for a non-local environment，then constructs `RmcpClient::new_stdio_client_with_protocol_mode` with the session protocol mode。[E: codex-rs/codex-mcp/src/rmcp_client.rs:1708][E: codex-rs/codex-mcp/src/rmcp_client.rs:1712][E: codex-rs/codex-mcp/src/rmcp_client.rs:1721][E: codex-rs/codex-mcp/src/rmcp_client.rs:1727]
- Streamable HTTP uses the ambient `RouteAwareHttpClient` when the resolution exception returns `None`，otherwise it uses the selected environment HTTP client；local environments own a route-aware client，while remote environments expose the executor RPC client as their HTTP capability。After resolving a bearer token，the path calls `RmcpClient::new_streamable_http_client_with_protocol_mode_and_redirect_mode`；配置了 `http_headers_helper` 时，HTTP client 先经 helper 包装以注入动态 header。[E: codex-rs/codex-mcp/src/runtime.rs:1477][E: codex-rs/codex-mcp/src/runtime.rs:1488][E: codex-rs/codex-mcp/src/rmcp_client.rs:1739][E: codex-rs/codex-mcp/src/rmcp_client.rs:1771][E: codex-rs/codex-mcp/src/rmcp_client.rs:1816][E: codex-rs/codex-mcp/src/rmcp_client.rs:1832]

## Stdio transports

- `StdioServerLauncher` is the boundary between MCP lifecycle and process placement: it launches the configured command and returns a `StdioServerTransport` for rmcp。[E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:96]
- Local launch moves synchronous program resolution/process creation into `spawn_blocking`, then constructs a cleaned child process with explicit env、cwd、pipes、stderr logging and Unix process-group setup without blocking the async startup deadline。[E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:341][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:359][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:464][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:479]
- Executor launch requires explicit cwd, builds a remote env overlay, rejects non-Unicode argv/env, starts executor with `tty=false` and `pipe_stdin=true`, and wraps the process in `ExecutorProcessTransport`.[E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:879][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:918][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:927][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:933][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:948][E: codex-rs/rmcp-client/src/stdio_server_launcher.rs:949]

## Executor byte adapter

- `ExecutorProcessTransport::send` serializes rmcp JSON-RPC plus newline and holds a single-slot semaphore across the executor stdin write, preventing concurrent send futures from overlapping bytes。[E: codex-rs/rmcp-client/src/executor_process_transport.rs:163][E: codex-rs/rmcp-client/src/executor_process_transport.rs:239][E: codex-rs/rmcp-client/src/executor_process_transport.rs:244][E: codex-rs/rmcp-client/src/executor_process_transport.rs:247]
- `receive_message` drains buffered stdout lines, waits for executor process events, recovers lagged events via retained output, and treats stderr as diagnostics rather than protocol bytes.[E: codex-rs/rmcp-client/src/executor_process_transport.rs:278][E: codex-rs/rmcp-client/src/executor_process_transport.rs:290][E: codex-rs/rmcp-client/src/executor_process_transport.rs:346][E: codex-rs/rmcp-client/src/executor_process_transport.rs:407]
- stdout/PTY chunks feed the MCP line buffer; stderr chunks are logged line-by-line and flushed on close.[E: codex-rs/rmcp-client/src/executor_process_transport.rs:407][E: codex-rs/rmcp-client/src/executor_process_transport.rs:413][E: codex-rs/rmcp-client/src/executor_process_transport.rs:420][E: codex-rs/rmcp-client/src/executor_process_transport.rs:480]
- Remote line buffering caps a stdout protocol line at 8 MiB and a diagnostic stderr line at 1 MiB；overflow discards pending bytes, marks the transport closed, and lets Drop terminate the executor-managed process。[E: codex-rs/rmcp-client/src/executor_process_transport.rs:51][E: codex-rs/rmcp-client/src/executor_process_transport.rs:53][E: codex-rs/rmcp-client/src/executor_process_transport.rs:438]

## Streamable HTTP and service operations

- `McpProtocolMode::Legacy` proposes 2025-06-18 with the initialize lifecycle；`V20260728` 与 `DiscoverLocalStdio` prefer 2026-07-28 through auto discovery and retain 2025-06-18 as legacy fallback。stdio 的握手由 `stdio_mode` 决定：`V20260728` 在 server 没有声明版本时退回 `Legacy`，`DiscoverLocalStdio` 在没有声明时仍然探测；只有传给 `new_stdio_client_with_protocol_mode` 的显式 inline `env` map 会被检查 `CODEX_MCP_PROTOCOL_VERSION=2026-07-28`（`env_vars` allow-list 不参与协商），该标记会从 map 中移除，不进入 child environment。[E: codex-rs/rmcp-client/src/protocol_mode.rs:23][E: codex-rs/rmcp-client/src/protocol_mode.rs:25][E: codex-rs/rmcp-client/src/protocol_mode.rs:30][E: codex-rs/rmcp-client/src/protocol_mode.rs:33][E: codex-rs/rmcp-client/src/protocol_mode.rs:37][E: codex-rs/rmcp-client/src/protocol_mode.rs:40][E: codex-rs/rmcp-client/src/protocol_mode.rs:48][E: codex-rs/rmcp-client/src/protocol_mode.rs:51][E: codex-rs/rmcp-client/src/protocol_mode.rs:52][E: codex-rs/rmcp-client/src/protocol_mode.rs:53][E: codex-rs/rmcp-client/src/rmcp_client.rs:705][E: codex-rs/rmcp-client/src/rmcp_client.rs:714][E: codex-rs/rmcp-client/src/rmcp_client.rs:718][E: codex-rs/rmcp-client/src/rmcp_client.rs:720]
- Modern HTTP discovery accepts JSON or SSE responses, caps discovery/2026 bodies to the stdio line limit, and stops redirects for discovery or 2026-07-28 requests（redirect mode `Disabled`、agent-assertion header 等情况同样 `Stop`，其余 legacy traffic 为 `Follow`）。The downgrade shim only recognizes constrained legacy rejection shapes, not arbitrary HTTP 400 errors。[E: codex-rs/rmcp-client/src/http_client_adapter.rs:91][E: codex-rs/rmcp-client/src/http_client_adapter.rs:337][E: codex-rs/rmcp-client/src/http_client_adapter.rs:428][E: codex-rs/rmcp-client/src/http_client_adapter.rs:435][E: codex-rs/rmcp-client/src/http_client_adapter.rs:437][E: codex-rs/rmcp-client/src/http_client_adapter.rs:438][E: codex-rs/rmcp-client/src/http_client_adapter.rs:1256][E: codex-rs/rmcp-client/src/http_client_adapter.rs:1261][E: codex-rs/rmcp-client/src/http_client_adapter.rs:1269][E: codex-rs/rmcp-client/src/http_client_adapter.rs:1276][E: codex-rs/rmcp-client/src/http_client_adapter.rs:1283][E: codex-rs/rmcp-client/src/http_client_adapter.rs:1282]
- `create_pending_transport` builds default headers, loads stored OAuth tokens only when the store is not `Disabled` and no bearer/runtime auth/Authorization header is present, creates an OAuth transport when possible, otherwise constructs streamable HTTP with optional bearer token and runtime auth provider。[E: codex-rs/rmcp-client/src/rmcp_client.rs:1752][E: codex-rs/rmcp-client/src/rmcp_client.rs:1765][E: codex-rs/rmcp-client/src/rmcp_client.rs:1815][E: codex-rs/rmcp-client/src/rmcp_client.rs:1821][E: codex-rs/rmcp-client/src/rmcp_client.rs:1888]
- `connect_pending_transport` 处理每种 `PendingTransport` 变体并返回 ready session；只有 `StreamableHttpWithOAuth` 携带 `OAuthRuntime`。[E: codex-rs/rmcp-client/src/rmcp_client.rs:167][E: codex-rs/rmcp-client/src/rmcp_client.rs:170][E: codex-rs/rmcp-client/src/rmcp_client.rs:173][E: codex-rs/rmcp-client/src/rmcp_client.rs:178][E: codex-rs/rmcp-client/src/rmcp_client.rs:180][E: codex-rs/rmcp-client/src/rmcp_client.rs:1975]
- `run_service_operation` wraps operations with active-time timeout, retries retryable streamable HTTP `tools/list` send errors, and reinitializes the transport once on session-expired 404 before retrying。[E: codex-rs/rmcp-client/src/rmcp_client.rs:2219][E: codex-rs/rmcp-client/src/rmcp_client.rs:2256][E: codex-rs/rmcp-client/src/rmcp_client.rs:2327][E: codex-rs/rmcp-client/src/rmcp_client.rs:2405][E: codex-rs/rmcp-client/src/rmcp_client.rs:2421][E: codex-rs/rmcp-client/src/rmcp_client.rs:2448]
- 本地 MCP HTTP client 由 `McpRuntimeContext` 构造 `RouteAwareHttpClient` 并打开 `with_tls_backend_fallback()`，让 delegated/local HTTP MCP 在 TLS 协议协商失败时按 origin+route 切 rustls。[E: codex-rs/codex-mcp/src/runtime.rs:1376][E: codex-rs/codex-mcp/src/runtime.rs:1378]

## Sources

- codex-rs/rmcp-client/src/rmcp_client.rs
- codex-rs/rmcp-client/src/protocol_mode.rs
- codex-rs/rmcp-client/src/http_client_adapter.rs
- codex-rs/rmcp-client/src/stdio_server_launcher.rs
- codex-rs/rmcp-client/src/executor_process_transport.rs
- codex-rs/rmcp-client/src/utils.rs
- codex-rs/codex-mcp/src/runtime.rs
- codex-rs/codex-mcp/src/rmcp_client.rs
- codex-rs/exec-server/src/environment.rs

## 相关

- [MCP client runtime](client.md)
- [MCP OAuth](oauth.md)
- [MCP server](server.md)
