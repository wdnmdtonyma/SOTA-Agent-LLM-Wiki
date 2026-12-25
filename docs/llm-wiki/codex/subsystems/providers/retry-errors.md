---
id: subsys.providers.retry-errors
title: Provider retry and errors
kind: subsystem
tier: T2
source: [codex-rs/codex-api/src/error.rs, codex-rs/codex-client/src/provider.rs, codex-rs/codex-api/src/provider.rs, codex-rs/codex-api/src/api_bridge.rs, codex-rs/codex-api/src/sse/responses.rs, codex-rs/codex-api/src/sse/responses_error.rs, codex-rs/http-client/src/error.rs, codex-rs/codex-client/src/retry.rs, codex-rs/http-client/src/transport.rs, codex-rs/model-provider-info/src/lib.rs, codex-rs/protocol/src/error.rs, codex-rs/core/src/responses_retry.rs, codex-rs/features/src/lib.rs]
symbols: [ApiError, RetryConfig, Provider, map_api_error, HttpError, TransportError, RetryPolicy, RetryOn, run_with_retry, ConnectionFailedError, ResponseStreamFailed, handle_response_stream_error, UnboundedConnectionRetries]
related: [subsys.providers.overview, subsys.providers.http-client, subsys.providers.responses-api, subsys.providers.sse-streaming]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Retry/error handling spans three layers: provider config becomes `RetryPolicy`, `http-client` defines transport errors while `codex-client` retries those transport/HTTP failures, and `codex-api` defines `ApiError` plus maps it into core `CodexErr`。[E: codex-rs/codex-client/src/provider.rs:23][E: codex-rs/codex-client/src/provider.rs:32][E: codex-rs/http-client/src/error.rs:10][E: codex-rs/codex-client/src/retry.rs:9][E: codex-rs/codex-client/src/retry.rs:23][E: codex-rs/codex-client/src/retry.rs:87][E: codex-rs/codex-api/src/error.rs:16][E: codex-rs/codex-api/src/api_bridge.rs:26]

## 能回答的问题

- Provider retry config 的 429/5xx/transport flags 如何生效？
- HTTP status、timeout、network、build error 在哪一层区分？
- SSE `response.failed` 如何变成 retryable/context/quota/cyber-policy/invalid/server-overloaded errors？
- `ApiError` 如何映射成 core `CodexErr`？
- 429 usage-limit body 和 headers 如何产生 usage-limit rich error？
- `unbounded_connection_retries` 何时绕过普通 max_retries？

## 职责边界

`http-client` owns `TransportError` and transport execution；`codex-client` owns transport-level request retry；`codex-api` handles endpoint-specific stream errors and public API error enum；`map_api_error` converts `ApiError` into core `CodexErr`。[E: codex-rs/http-client/src/error.rs:10][E: codex-rs/codex-client/src/retry.rs:87][E: codex-rs/codex-api/src/error.rs:16][E: codex-rs/codex-api/src/api_bridge.rs:26]

## 关键 crate/文件

- `codex-rs/codex-client/src/provider.rs`: high-level `RetryConfig`/`Provider`；`codex-api` 只 re-export 这两个类型。[E: codex-rs/codex-client/src/provider.rs:23][E: codex-rs/codex-client/src/provider.rs:32][E: codex-rs/codex-client/src/provider.rs:50][E: codex-rs/codex-api/src/provider.rs:1][E: codex-rs/codex-api/src/provider.rs:2]
- `codex-rs/codex-client/src/retry.rs`: retry policy decisions, exponential backoff with jitter, retry loop。[E: codex-rs/codex-client/src/retry.rs:9][E: codex-rs/codex-client/src/retry.rs:16][E: codex-rs/codex-client/src/retry.rs:23][E: codex-rs/codex-client/src/retry.rs:43][E: codex-rs/codex-client/src/retry.rs:87]
- `codex-rs/http-client/src/error.rs` 与 `transport.rs`: shared transport error taxonomy 与 reqwest execute/stream mapping；retry crate 通过 `codex_http_client` 导入 `Request`/`TransportError`。[E: codex-rs/http-client/src/error.rs:10][E: codex-rs/http-client/src/transport.rs:39][E: codex-rs/codex-client/src/retry.rs:1][E: codex-rs/codex-client/src/retry.rs:3]
- `codex-rs/codex-api/src/error.rs`: endpoint-level `ApiError` variants，以及 HTTP/SSE/WebSocket 共用的 terminal provider error 解析器 `parse_terminal_provider_error`。[E: codex-rs/codex-api/src/error.rs:16][E: codex-rs/codex-api/src/error.rs:147][E: codex-rs/codex-api/src/error.rs:170]
- `codex-rs/codex-api/src/api_bridge.rs`: maps `ApiError`/`TransportError` into core `CodexErr`，并保留 server retry-after。[E: codex-rs/codex-api/src/api_bridge.rs:26][E: codex-rs/codex-api/src/api_bridge.rs:27][E: codex-rs/codex-api/src/api_bridge.rs:58][E: codex-rs/codex-api/src/api_bridge.rs:60][E: codex-rs/codex-api/src/api_bridge.rs:65]

## 数据模型

- `RetryConfig` has max_attempts、base_delay、retry_429、retry_5xx、retry_transport and converts to `RetryPolicy` with `RetryOn` booleans。[E: codex-rs/codex-client/src/provider.rs:23][E: codex-rs/codex-client/src/provider.rs:24][E: codex-rs/codex-client/src/provider.rs:25][E: codex-rs/codex-client/src/provider.rs:26][E: codex-rs/codex-client/src/provider.rs:27][E: codex-rs/codex-client/src/provider.rs:28][E: codex-rs/codex-client/src/provider.rs:32][E: codex-rs/codex-client/src/provider.rs:36]
- `TransportError` 区分 Policy、HTTP status/body、RetryLimit、Timeout、Connection、Network、Build、ResponseTooLarge。[E: codex-rs/http-client/src/error.rs:10][E: codex-rs/http-client/src/error.rs:12][E: codex-rs/http-client/src/error.rs:14][E: codex-rs/http-client/src/error.rs:22][E: codex-rs/http-client/src/error.rs:24][E: codex-rs/http-client/src/error.rs:26][E: codex-rs/http-client/src/error.rs:28][E: codex-rs/http-client/src/error.rs:30][E: codex-rs/http-client/src/error.rs:32]
- `ApiError` 包含 transport、API status、stream、websocket message too large、content filter、response incomplete、context window、quota、spend limit、session budget、retryable / rate-limit-exceeded（带 `RetryAfter`）、invalid request、access program / strong session、model not found、invalid prompt、inference hook、content/cyber/bio/misalignment policy、flex / policy capacity unavailable 与 server overloaded。[E: codex-rs/codex-api/src/error.rs:18][E: codex-rs/codex-api/src/error.rs:20][E: codex-rs/codex-api/src/error.rs:22][E: codex-rs/codex-api/src/error.rs:24][E: codex-rs/codex-api/src/error.rs:26][E: codex-rs/codex-api/src/error.rs:28][E: codex-rs/codex-api/src/error.rs:30][E: codex-rs/codex-api/src/error.rs:32][E: codex-rs/codex-api/src/error.rs:34][E: codex-rs/codex-api/src/error.rs:38][E: codex-rs/codex-api/src/error.rs:40][E: codex-rs/codex-api/src/error.rs:45][E: codex-rs/codex-api/src/error.rs:52][E: codex-rs/codex-api/src/error.rs:54][E: codex-rs/codex-api/src/error.rs:56][E: codex-rs/codex-api/src/error.rs:63][E: codex-rs/codex-api/src/error.rs:69][E: codex-rs/codex-api/src/error.rs:71][E: codex-rs/codex-api/src/error.rs:73][E: codex-rs/codex-api/src/error.rs:78][E: codex-rs/codex-api/src/error.rs:83][E: codex-rs/codex-api/src/error.rs:85][E: codex-rs/codex-api/src/error.rs:90][E: codex-rs/codex-api/src/error.rs:93][E: codex-rs/codex-api/src/error.rs:95]
- Core protocol 的 `ConnectionFailedError` 与 `ResponseStreamFailed` 现在都持有 shared `codex_http_client::HttpError`；HTTP status lookup 直接从该 source 读取，使普通连接失败与 response-stream failure 共用同一 transport error carrier。[E: codex-rs/protocol/src/error.rs:22][E: codex-rs/protocol/src/error.rs:707][E: codex-rs/protocol/src/error.rs:717][E: codex-rs/protocol/src/error.rs:718][E: codex-rs/protocol/src/error.rs:726][E: codex-rs/protocol/src/error.rs:727][E: codex-rs/protocol/src/error.rs:737][E: codex-rs/protocol/src/error.rs:738]

## 控制流

1. Provider retry config is converted to `RetryPolicy` by copying max attempts, base delay, and flags into `RetryOn`。[E: codex-rs/codex-client/src/provider.rs:32][E: codex-rs/codex-client/src/provider.rs:34][E: codex-rs/codex-client/src/provider.rs:36]
2. `RetryOn::should_retry` stops when `attempt >= max_attempts`; otherwise it retries HTTP 429/5xx based on flags and Timeout/Connection/Network based on `retry_transport`；Policy、Build、RetryLimit、ResponseTooLarge 不重试。[E: codex-rs/codex-client/src/retry.rs:23][E: codex-rs/codex-client/src/retry.rs:24][E: codex-rs/codex-client/src/retry.rs:29][E: codex-rs/codex-client/src/retry.rs:32][E: codex-rs/codex-client/src/retry.rs:34][E: codex-rs/codex-client/src/retry.rs:38]
3. `backoff` returns base delay for attempt 0; for positive attempts it uses exponential delay and random jitter in range 0.9 to 1.1。[E: codex-rs/codex-client/src/retry.rs:43][E: codex-rs/codex-client/src/retry.rs:44][E: codex-rs/codex-client/src/retry.rs:50][E: codex-rs/codex-client/src/retry.rs:87]
4. `ReqwestTransport::map_error` maps `HttpError::Policy` to `TransportError::Policy`, `is_connect()` to `Connection`, timeout to `Timeout`, and remaining reqwest errors to `Network`。[E: codex-rs/http-client/src/transport.rs:158][E: codex-rs/http-client/src/transport.rs:160][E: codex-rs/http-client/src/transport.rs:161][E: codex-rs/http-client/src/transport.rs:162][E: codex-rs/http-client/src/transport.rs:163][E: codex-rs/http-client/src/transport.rs:164][E: codex-rs/http-client/src/transport.rs:165][E: codex-rs/http-client/src/transport.rs:167]
5. `ReqwestTransport::execute` sends the request then turns non-success HTTP into `TransportError::Http` with status/url/headers/body; successful responses return status/headers/body bytes。[E: codex-rs/http-client/src/transport.rs:227][E: codex-rs/http-client/src/transport.rs:240][E: codex-rs/http-client/src/transport.rs:252][E: codex-rs/http-client/src/transport.rs:257][E: codex-rs/http-client/src/transport.rs:260]
6. SSE `"response.failed"` calls `parse_failed_response`：先走 `parse_terminal_provider_error`（quota、usage-not-included、invalid prompt、misalignment、spend limit、inference hook、context window、content/cyber policy 等），再识别 `policy_capacity_unavailable`、`server_is_overloaded`、`rate_limit_exceeded`/`slow_down`；其余可解析错误为 `Retryable`，缺失或不可解析的 payload 为 `Stream`（带 retry-after header 时为 `Retryable`）。无 status 的 `error` 事件另由 `parse_error_event` 分类。[E: codex-rs/codex-api/src/sse/responses.rs:520][E: codex-rs/codex-api/src/sse/responses.rs:521][E: codex-rs/codex-api/src/sse/responses_error.rs:32][E: codex-rs/codex-api/src/sse/responses_error.rs:36][E: codex-rs/codex-api/src/sse/responses_error.rs:42][E: codex-rs/codex-api/src/sse/responses_error.rs:55][E: codex-rs/codex-api/src/sse/responses_error.rs:58][E: codex-rs/codex-api/src/sse/responses_error.rs:61][E: codex-rs/codex-api/src/sse/responses_error.rs:69][E: codex-rs/codex-api/src/sse/responses_error.rs:74][E: codex-rs/codex-api/src/sse/responses_error.rs:77][E: codex-rs/codex-api/src/sse/responses_error.rs:80][E: codex-rs/codex-api/src/sse/responses_error.rs:88][E: codex-rs/codex-api/src/error.rs:181][E: codex-rs/codex-api/src/error.rs:183][E: codex-rs/codex-api/src/error.rs:190][E: codex-rs/codex-api/src/error.rs:198][E: codex-rs/codex-api/src/error.rs:208][E: codex-rs/codex-api/src/error.rs:215][E: codex-rs/codex-api/src/error.rs:226][E: codex-rs/codex-api/src/error.rs:234]
7. `map_api_error` 先提取带 retry-after 的变体，再由 `map_api_error_details` 一一映射到 core error（例如 `Retryable`/`Stream` → `Stream`、`RateLimitExceeded` → `RateLimitExceeded`、`ServerOverloaded` → `ServerOverloaded`、`CyberPolicy` 携带 context），最后把 retry-after 挂回结果。[E: codex-rs/codex-api/src/api_bridge.rs:26][E: codex-rs/codex-api/src/api_bridge.rs:27][E: codex-rs/codex-api/src/api_bridge.rs:59][E: codex-rs/codex-api/src/api_bridge.rs:60][E: codex-rs/codex-api/src/api_bridge.rs:65][E: codex-rs/codex-api/src/api_bridge.rs:74][E: codex-rs/codex-api/src/api_bridge.rs:75][E: codex-rs/codex-api/src/api_bridge.rs:86][E: codex-rs/codex-api/src/api_bridge.rs:129]
8. HTTP error 先交给 `parse_http_provider_error`。503 的 `policy_capacity_unavailable` / `server_is_overloaded` / `slow_down` 分别映射为 `PolicyCapacityUnavailable` / `ServerOverloaded` / `RateLimitExceeded`；400 image-data 文本映射为 invalid image request；429 的 `usage_limit_reached` 可映射为 `GatewaySpendLimitExceeded` 或 `UsageLimitReached`，另有 `UsageNotIncluded`、`QuotaExceeded`。[E: codex-rs/codex-api/src/api_bridge.rs:154][E: codex-rs/codex-api/src/api_bridge.rs:156][E: codex-rs/codex-api/src/api_bridge.rs:159][E: codex-rs/codex-api/src/api_bridge.rs:163][E: codex-rs/codex-api/src/api_bridge.rs:166][E: codex-rs/codex-api/src/api_bridge.rs:167][E: codex-rs/codex-api/src/api_bridge.rs:226][E: codex-rs/codex-api/src/api_bridge.rs:241][E: codex-rs/codex-api/src/api_bridge.rs:252][E: codex-rs/codex-api/src/api_bridge.rs:263][E: codex-rs/codex-api/src/api_bridge.rs:273][E: codex-rs/codex-api/src/api_bridge.rs:287][E: codex-rs/codex-api/src/api_bridge.rs:298]

## 设计动机与权衡

- Default provider conversion disables 429 retry but enables 5xx and transport retry, so rate limits normally surface to higher layers instead of being hidden by generic retry。[E: codex-rs/model-provider-info/src/lib.rs:517][E: codex-rs/model-provider-info/src/lib.rs:520][E: codex-rs/model-provider-info/src/lib.rs:521][E: codex-rs/model-provider-info/src/lib.rs:522][E: codex-rs/model-provider-info/src/lib.rs:522]
- `codex-client::run_with_retry` 只重试请求级 transport/HTTP 失败，并优先按 server `Retry-After` 休眠；流建立后的 SSE 语义错误表示为 `ApiError`，由 core 的 `handle_response_stream_error` 按 `CodexErr::retry_delay` 决定是否重试（Never / ServerDirected / Backoff / FallBackToHttp）。[E: codex-rs/codex-client/src/retry.rs:105][E: codex-rs/codex-client/src/retry.rs:111][E: codex-rs/core/src/responses_retry.rs:109][E: codex-rs/core/src/responses_retry.rs:144][E: codex-rs/protocol/src/error.rs:523][E: codex-rs/protocol/src/error.rs:525][E: codex-rs/protocol/src/error.rs:526][E: codex-rs/protocol/src/error.rs:527][E: codex-rs/protocol/src/error.rs:534]
- `map_api_error` 对未分类的 HTTP status 保留 url、`cf-ray`、request id 与 identity auth errors；403 的 workspace 拒绝与 strong-session 代码另有专用变体。[E: codex-rs/codex-api/src/api_bridge.rs:314][E: codex-rs/codex-api/src/api_bridge.rs:318][E: codex-rs/codex-api/src/api_bridge.rs:320][E: codex-rs/codex-api/src/api_bridge.rs:323][E: codex-rs/codex-api/src/api_bridge.rs:326][E: codex-rs/codex-api/src/api_bridge.rs:328][E: codex-rs/codex-api/src/api_bridge.rs:340][E: codex-rs/codex-api/src/api_bridge.rs:341]

## gotcha

- HTTP 429 未解析成更具体错误时落到 core `RetryLimit`，带实际 status 与 request id；`route_rate_limit_exceeded` 额外带 subreason。[E: codex-rs/codex-api/src/api_bridge.rs:237][E: codex-rs/codex-api/src/api_bridge.rs:302][E: codex-rs/codex-api/src/api_bridge.rs:304][E: codex-rs/codex-api/src/api_bridge.rs:305][E: codex-rs/codex-api/src/api_bridge.rs:308]
- `ApiError::RateLimitExceeded` 是 SSE `rate_limit_exceeded`/`slow_down` 路径，映射到 core `RateLimitExceeded`，与遗留的 `ApiError::RateLimit(String)` 不同。[E: codex-rs/codex-api/src/api_bridge.rs:75][E: codex-rs/codex-api/src/api_bridge.rs:76][E: codex-rs/codex-api/src/sse/responses_error.rs:80][E: codex-rs/codex-api/src/sse/responses_error.rs:83][E: codex-rs/codex-api/src/error.rs:50]
- `RetryOn::should_retry` uses caller-provided attempt index; max attempts semantics depend on callers such as `run_with_retry`。[E: codex-rs/codex-client/src/retry.rs:23][E: codex-rs/codex-client/src/retry.rs:87]
- `Feature::UnboundedConnectionRetries`（key `unbounded_connection_retries`，Stable，默认开）让 `ConnectionFailed` 走独立 connection-retry 循环：5s 起步、倍增到 60s 上限，不消耗普通 `max_retries`。该路径排除 post-turn compaction、internal session source 与 Amazon Bedrock。[E: codex-rs/features/src/lib.rs:1989][E: codex-rs/features/src/lib.rs:1991][E: codex-rs/features/src/lib.rs:1993][E: codex-rs/core/src/responses_retry.rs:33][E: codex-rs/core/src/responses_retry.rs:34][E: codex-rs/core/src/responses_retry.rs:150][E: codex-rs/core/src/responses_retry.rs:154][E: codex-rs/core/src/responses_retry.rs:155][E: codex-rs/core/src/responses_retry.rs:156][E: codex-rs/core/src/responses_retry.rs:157][E: codex-rs/core/src/responses_retry.rs:171]
- 普通 retries 耗尽（或错误要求 HTTP）时 `try_switch_fallback_transport` 临时切到 HTTPS，并仍遵守 server retry deadline；`ResponseIncomplete`、session budget、spend limit、inference hook 等是终态结果，不应靠重新生成修复。[E: codex-rs/core/src/responses_retry.rs:71][E: codex-rs/core/src/responses_retry.rs:74][E: codex-rs/core/src/responses_retry.rs:79][E: codex-rs/core/src/responses_retry.rs:182][E: codex-rs/core/src/responses_retry.rs:183][E: codex-rs/core/src/responses_retry.rs:187]

## Sources

- codex-rs/codex-api/src/error.rs
- codex-rs/codex-client/src/provider.rs
- codex-rs/codex-api/src/provider.rs
- codex-rs/codex-api/src/api_bridge.rs
- codex-rs/codex-api/src/sse/responses.rs
- codex-rs/codex-api/src/sse/responses_error.rs
- codex-rs/http-client/src/error.rs
- codex-rs/codex-client/src/retry.rs
- codex-rs/http-client/src/transport.rs
- codex-rs/model-provider-info/src/lib.rs
- codex-rs/protocol/src/error.rs
- codex-rs/core/src/responses_retry.rs
- codex-rs/features/src/lib.rs

## 相关

- `subsys.providers.overview`
- `subsys.providers.http-client`
- `subsys.providers.responses-api`
- `subsys.providers.sse-streaming`
