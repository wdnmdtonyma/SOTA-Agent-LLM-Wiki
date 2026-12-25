---
id: subsys.providers.responses-api
title: Responses API
kind: subsystem
tier: T2
source: [codex-rs/codex-api/src/common.rs, codex-rs/codex-api/src/endpoint/responses.rs, codex-rs/codex-api/src/endpoint/session.rs, codex-rs/codex-api/src/requests/responses.rs, codex-rs/core/src/client.rs, codex-rs/responses-api-proxy/src/lib.rs, codex-rs/responses-api-proxy/src/dump.rs, codex-rs/responses-api-proxy/src/read_api_key.rs]
symbols: [ResponsesApiRequest, ResponseStream, StreamOptions, ReasoningSummaryDelivery, ResponsesClient, ResponsesOptions, EndpointSession, Compression, ModelClient::build_responses_request, responses_api_proxy::run_main, forward_request]
related: [subsys.providers.overview, subsys.providers.http-client, subsys.providers.sse-streaming, subsys.providers.retry-errors, subsys.providers.auth-layer]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Responses API subsystem defines Codex 的 canonical streaming request/response shape，并把 `ResponsesApiRequest` 通过 `ResponsesClient` 编码后 POST 到 provider path `/responses`，再把 HTTP SSE stream 交给 `spawn_response_stream`。[E: codex-rs/codex-api/src/common.rs:419][E: codex-rs/codex-api/src/common.rs:201][E: codex-rs/codex-api/src/common.rs:576][E: codex-rs/codex-api/src/endpoint/responses.rs:65][E: codex-rs/codex-api/src/endpoint/responses.rs:100][E: codex-rs/codex-api/src/endpoint/responses.rs:181][E: codex-rs/codex-api/src/endpoint/responses.rs:198][E: codex-rs/codex-api/src/endpoint/responses.rs:194]

## 能回答的问题

- Codex 发给 Responses API 的 request 字段有哪些？
- `text` controls、verbosity、JSON schema output 如何进入 request？
- conversation/session/source headers 怎样附加？
- request compression 和 `Accept: text/event-stream` 在哪里设置？
- `responses-api-proxy` 为什么只允许 `POST /v1/responses`？
- delegated/session HTTP fallback 怎样关掉或冷却 WebSocket？

## 职责边界

`codex-api/src/common.rs` 定义 request/event/stream shared types，`endpoint/responses.rs` 负责 HTTP POST 和 SSE stream handoff，`endpoint/session.rs` 负责 provider URL、auth、retry/telemetry wrapper，`responses-api-proxy` 是本地 forwarding/debug service 而不是 normal provider runtime。[E: codex-rs/codex-api/src/common.rs:419][E: codex-rs/codex-api/src/common.rs:201][E: codex-rs/codex-api/src/common.rs:576][E: codex-rs/codex-api/src/endpoint/responses.rs:65][E: codex-rs/codex-api/src/endpoint/session.rs:48][E: codex-rs/codex-api/src/endpoint/session.rs:125][E: codex-rs/responses-api-proxy/src/lib.rs:130][I]

## 关键 crate/文件

- `codex-rs/codex-api/src/common.rs`: Responses request fields、websocket request conversion、ResponseEvent、ResponseStream、text controls。[E: codex-rs/codex-api/src/common.rs:201][E: codex-rs/codex-api/src/common.rs:419][E: codex-rs/codex-api/src/common.rs:450][E: codex-rs/codex-api/src/common.rs:546][E: codex-rs/codex-api/src/common.rs:576]
- `codex-rs/codex-api/src/endpoint/responses.rs`: `ResponsesClient`、headers/body preparation、compression、Accept header、SSE spawning。[E: codex-rs/codex-api/src/endpoint/responses.rs:30][E: codex-rs/codex-api/src/endpoint/responses.rs:65][E: codex-rs/codex-api/src/endpoint/responses.rs:100][E: codex-rs/codex-api/src/endpoint/responses.rs:104][E: codex-rs/codex-api/src/endpoint/responses.rs:172][E: codex-rs/codex-api/src/endpoint/responses.rs:185][E: codex-rs/codex-api/src/endpoint/responses.rs:189][E: codex-rs/codex-api/src/endpoint/responses.rs:194]
- `codex-rs/codex-api/src/requests/responses.rs`: request compression enum used by Responses endpoint code。[E: codex-rs/codex-api/src/requests/responses.rs:2][E: codex-rs/codex-api/src/requests/responses.rs:2][E: codex-rs/codex-api/src/requests/responses.rs:4][E: codex-rs/codex-api/src/requests/responses.rs:5]
- `codex-rs/responses-api-proxy/src/lib.rs`: local proxy CLI、upstream forwarding、auth header replacement、optional dump files；凭据逻辑在 `auth.rs` / `github_oidc.rs`。[E: codex-rs/responses-api-proxy/src/lib.rs:45][E: codex-rs/responses-api-proxy/src/lib.rs:130][E: codex-rs/responses-api-proxy/src/lib.rs:227][E: codex-rs/responses-api-proxy/src/auth.rs:152]

## 数据模型

- `ResponsesApiRequest` 按声明顺序把路由字段 `model`、`stream`、`service_tier` 放在最前（便于网关增量解析大请求体），其后是 input、optional `tools`、tool_choice、parallel_tool_calls、reasoning、store、optional `stream_options`、include、prompt_cache_key、`prompt_cache_options`、text、client_metadata、`access_programs` 与 `request_country`。`instructions` 已不再是该结构体字段。[E: codex-rs/codex-api/src/common.rs:419][E: codex-rs/codex-api/src/common.rs:422][E: codex-rs/codex-api/src/common.rs:423][E: codex-rs/codex-api/src/common.rs:425][E: codex-rs/codex-api/src/common.rs:426][E: codex-rs/codex-api/src/common.rs:428][E: codex-rs/codex-api/src/common.rs:429][E: codex-rs/codex-api/src/common.rs:430][E: codex-rs/codex-api/src/common.rs:431][E: codex-rs/codex-api/src/common.rs:432][E: codex-rs/codex-api/src/common.rs:434][E: codex-rs/codex-api/src/common.rs:435][E: codex-rs/codex-api/src/common.rs:437][E: codex-rs/codex-api/src/common.rs:439][E: codex-rs/codex-api/src/common.rs:441][E: codex-rs/codex-api/src/common.rs:443][E: codex-rs/codex-api/src/common.rs:445][E: codex-rs/codex-api/src/common.rs:447]
- `StreamOptions` currently carries `reasoning_summary_delivery = sequential_cutoff`；HTTP request 转 websocket request 时该字段也被 clone，因此两种 transport 共享 reasoning-summary delivery contract。[E: codex-rs/codex-api/src/common.rs:327][E: codex-rs/codex-api/src/common.rs:322][E: codex-rs/codex-api/src/common.rs:323][E: codex-rs/codex-api/src/common.rs:327][E: codex-rs/codex-api/src/common.rs:328][E: codex-rs/codex-api/src/common.rs:434][E: codex-rs/codex-api/src/common.rs:434][E: codex-rs/codex-api/src/common.rs:450][E: codex-rs/codex-api/src/common.rs:422]
- `TextControls` carries optional verbosity and optional JSON schema format; `TextFormat` stores type、strict、schema、name。[E: codex-rs/codex-api/src/common.rs:339][E: codex-rs/codex-api/src/common.rs:341][E: codex-rs/codex-api/src/common.rs:343][E: codex-rs/codex-api/src/common.rs:345][E: codex-rs/codex-api/src/common.rs:347][E: codex-rs/codex-api/src/common.rs:353][E: codex-rs/codex-api/src/common.rs:355][E: codex-rs/codex-api/src/common.rs:357]
- `ResponseEvent` is the normalized streaming event enum：Created（带 `response_id` 与 cyber access program）、output item、text/tool/reasoning delta、Completed、rate-limit、model metadata，以及 `GuardianAssessment` 和按模型粒度的 `ModelEtag`。[E: codex-rs/codex-api/src/common.rs:201][E: codex-rs/codex-api/src/common.rs:202][E: codex-rs/codex-api/src/common.rs:206][E: codex-rs/codex-api/src/common.rs:219][E: codex-rs/codex-api/src/common.rs:224][E: codex-rs/codex-api/src/common.rs:266]
- `ResponseStream` is a `futures::Stream` over an mpsc receiver of `Result<ResponseEvent, ApiError>` and carries an optional upstream request id。[E: codex-rs/codex-api/src/common.rs:576][E: codex-rs/codex-api/src/common.rs:579][E: codex-rs/codex-api/src/common.rs:581][E: codex-rs/codex-api/src/common.rs:587][E: codex-rs/codex-api/src/common.rs:588][E: codex-rs/codex-api/src/common.rs:591]

## 控制流

1. `create_text_param_for_request` returns `None` only when both verbosity and output_schema are absent; otherwise it builds `TextControls` and wraps output schema as strict/non-strict `json_schema` format named `codex_output_schema`。[E: codex-rs/codex-api/src/common.rs:546][E: codex-rs/codex-api/src/common.rs:551][E: codex-rs/codex-api/src/common.rs:555][E: codex-rs/codex-api/src/common.rs:556][E: codex-rs/codex-api/src/common.rs:557][E: codex-rs/codex-api/src/common.rs:558][E: codex-rs/codex-api/src/common.rs:559][E: codex-rs/codex-api/src/common.rs:561]
2. `ResponsesClient::stream_request` 转调 `stream_request_with_observer`，后者把 `ResponsesApiRequest` 直接编码为 `EncodedJsonBody`、回调 observer、在有 thread id 时插入 `x-client-request-id`、加 session headers，并为 subagent session source 加 `x-openai-subagent`。若带私有 `tool_results`，会先发送附加了结果的 body；只有收到带 `Location` 的 307/308 才退回不含私有结果的原始 body。[E: codex-rs/codex-api/src/endpoint/responses.rs:65][E: codex-rs/codex-api/src/endpoint/responses.rs:71][E: codex-rs/codex-api/src/endpoint/responses.rs:82][E: codex-rs/codex-api/src/endpoint/responses.rs:100][E: codex-rs/codex-api/src/endpoint/responses.rs:103][E: codex-rs/codex-api/src/endpoint/responses.rs:104][E: codex-rs/codex-api/src/endpoint/responses.rs:106][E: codex-rs/codex-api/src/endpoint/responses.rs:108][E: codex-rs/codex-api/src/endpoint/responses.rs:109][E: codex-rs/codex-api/src/endpoint/responses.rs:113][E: codex-rs/codex-api/src/endpoint/responses.rs:128][E: codex-rs/codex-api/src/endpoint/responses.rs:132]
3. `ResponsesClient::stream_encoded` maps API compression to request compression, calls `EndpointSession::stream_encoded_json_with(Method::POST, "/responses", ...)`, sets `Accept: text/event-stream`, and passes provider stream idle timeout to `spawn_response_stream`。[E: codex-rs/codex-api/src/endpoint/responses.rs:172][E: codex-rs/codex-api/src/endpoint/responses.rs:173][E: codex-rs/codex-api/src/endpoint/responses.rs:181][E: codex-rs/codex-api/src/endpoint/responses.rs:198][E: codex-rs/codex-api/src/endpoint/responses.rs:185][E: codex-rs/codex-api/src/endpoint/responses.rs:187][E: codex-rs/codex-api/src/endpoint/responses.rs:189][E: codex-rs/codex-api/src/endpoint/responses.rs:194][E: codex-rs/codex-api/src/endpoint/responses.rs:196]
4. `EndpointSession::stream_encoded_json_with` 先构造并 `into_prepared` 请求，再在 request telemetry/retry wrapper 内逐次 `auth.apply_auth`，然后调用 `transport.stream_with_deadline`；deadline 取 `stream_idle_timeout`，避免普通 request timeout 中断长时间的 SSE body。[E: codex-rs/codex-api/src/endpoint/session.rs:125][E: codex-rs/codex-api/src/endpoint/session.rs:137][E: codex-rs/codex-api/src/endpoint/session.rs:139][E: codex-rs/codex-api/src/endpoint/session.rs:142][E: codex-rs/codex-api/src/endpoint/session.rs:150][E: codex-rs/codex-api/src/endpoint/session.rs:155][E: codex-rs/codex-api/src/endpoint/session.rs:156][E: codex-rs/codex-api/src/endpoint/session.rs:157]
5. Core 在生成 non-OpenAI provider 的 Responses input 时，除清理 internal chat-message passthrough metadata 外，还把 `FunctionCall.encrypted_function_args` 置为 `None`；OpenAI provider 保留这两类内部延续字段。[E: codex-rs/core/src/client.rs:1385][E: codex-rs/core/src/client.rs:1439][E: codex-rs/core/src/client.rs:1486][E: codex-rs/core/src/client.rs:1488][E: codex-rs/core/src/client.rs:1497][E: codex-rs/core/src/client.rs:1501]
6. `responses-api-proxy::run_main` 先按模式构造 `Auth`（stdin API key，或 GitHub OIDC，后者在发布 server info 前完成首次换取），解析 upstream URL，绑定 localhost，可选写 server info，每个请求起一个线程。[E: codex-rs/responses-api-proxy/src/lib.rs:130][E: codex-rs/responses-api-proxy/src/lib.rs:131][E: codex-rs/responses-api-proxy/src/lib.rs:132][E: codex-rs/responses-api-proxy/src/lib.rs:135][E: codex-rs/responses-api-proxy/src/lib.rs:138][E: codex-rs/responses-api-proxy/src/lib.rs:158][E: codex-rs/responses-api-proxy/src/lib.rs:160][E: codex-rs/responses-api-proxy/src/lib.rs:181]
7. proxy `forward_request` 只允许 `POST /v1/responses`；剥掉传入的 Authorization/Host，注入 `auth.header()` 得到的凭据与 upstream Host（取凭据失败返回 502），转发并回传响应 header/body。[E: codex-rs/responses-api-proxy/src/lib.rs:237][E: codex-rs/responses-api-proxy/src/lib.rs:266][E: codex-rs/responses-api-proxy/src/lib.rs:279][E: codex-rs/responses-api-proxy/src/lib.rs:283][E: codex-rs/responses-api-proxy/src/lib.rs:287][E: codex-rs/responses-api-proxy/src/lib.rs:289][E: codex-rs/responses-api-proxy/src/lib.rs:291][E: codex-rs/responses-api-proxy/src/lib.rs:331][E: codex-rs/responses-api-proxy/src/lib.rs:338][E: codex-rs/responses-api-proxy/src/lib.rs:346]
8. HTTP fallback 现在分两种：WebSocket upgrade 返回 426 时 `force_http_fallback(HttpFallback::Session)` 整个 session 走 HTTP；`try_switch_fallback_transport`（流失败或请求过大）使用 `HttpFallback::Until`，至少冷却 5 分钟（server retry-after 更晚则取后者）。首次启用时清掉 cached websocket session 并记 `codex.transport.fallback_to_http`；`responses_websocket_enabled()` 在 fallback 存在期间返回 false。[E: codex-rs/core/src/client.rs:195][E: codex-rs/core/src/client.rs:2284][E: codex-rs/core/src/client.rs:2285][E: codex-rs/core/src/client.rs:3189][E: codex-rs/core/src/client.rs:3210][E: codex-rs/core/src/client.rs:3210][E: codex-rs/core/src/client.rs:3216][E: codex-rs/core/src/client.rs:3231][E: codex-rs/core/src/client.rs:3236][E: codex-rs/core/src/client.rs:3240][E: codex-rs/core/src/client.rs:1602][E: codex-rs/core/src/client.rs:1611]

## 设计动机与权衡

- HTTP Responses and websocket Responses share request shape through `impl From<&ResponsesApiRequest> for ResponseCreateWsRequest`, so fields like tools、reasoning、stream_options、text、client_metadata stay aligned across transports。[E: codex-rs/codex-api/src/common.rs:450][E: codex-rs/codex-api/src/common.rs:406][E: codex-rs/codex-api/src/common.rs:409][E: codex-rs/codex-api/src/common.rs:419][E: codex-rs/codex-api/src/common.rs:422][E: codex-rs/codex-api/src/common.rs:428][E: codex-rs/codex-api/src/common.rs:471][I]
- API-key 模式下 proxy 从 stdin 读 key，`read_auth_header_with` 清零栈缓冲并在 Unix 上 mlock 泄漏出的 header 字符串，`Auth::header` 把它作为 sensitive 静态 header。新增 `--github-oidc` 模式用 GitHub Actions workload identity 换取可续期的 OpenAI 凭据（仅限默认 Responses endpoint；上游 401 时使该次签发失效，但不重放 POST）。[E: codex-rs/responses-api-proxy/src/read_api_key.rs:83][E: codex-rs/responses-api-proxy/src/read_api_key.rs:95][E: codex-rs/responses-api-proxy/src/read_api_key.rs:151][E: codex-rs/responses-api-proxy/src/read_api_key.rs:157][E: codex-rs/responses-api-proxy/src/read_api_key.rs:159][E: codex-rs/responses-api-proxy/src/read_api_key.rs:160][E: codex-rs/responses-api-proxy/src/auth.rs:175][E: codex-rs/responses-api-proxy/src/auth.rs:176][E: codex-rs/responses-api-proxy/src/lib.rs:68][E: codex-rs/responses-api-proxy/src/lib.rs:94][E: codex-rs/responses-api-proxy/src/lib.rs:95][E: codex-rs/responses-api-proxy/src/lib.rs:303][E: codex-rs/responses-api-proxy/src/lib.rs:306]
- proxy dumps redact Authorization and cookie-like headers, so dump files are meant for request/response debugging without obvious credential leakage。[E: codex-rs/responses-api-proxy/src/dump.rs:16][E: codex-rs/responses-api-proxy/src/dump.rs:160][E: codex-rs/responses-api-proxy/src/dump.rs:186][E: codex-rs/responses-api-proxy/src/dump.rs:187][E: codex-rs/responses-api-proxy/src/dump.rs:188][I]

## gotcha

- `ResponsesClient::stream_request` currently encodes `ResponsesApiRequest` directly and does not perform the older serialized-input item-id mutation before sending the body。[E: codex-rs/codex-api/src/endpoint/responses.rs:100][E: codex-rs/codex-api/src/endpoint/responses.rs:137][I]
- proxy rejects every path except exact `/v1/responses`; query strings or other endpoints receive 403。[E: codex-rs/responses-api-proxy/src/lib.rs:237][E: codex-rs/responses-api-proxy/src/lib.rs:237][E: codex-rs/responses-api-proxy/src/lib.rs:240]
- `client_metadata` trace keys for websocket request headers are inserted by `response_create_client_metadata`; `ResponsesClient::stream_request` only serializes the body and adds conversation/subagent headers, so the negative part is an implementation-scope inference。[E: codex-rs/codex-api/src/common.rs:516][E: codex-rs/codex-api/src/common.rs:522][E: codex-rs/codex-api/src/common.rs:528][E: codex-rs/codex-api/src/common.rs:535][E: codex-rs/codex-api/src/endpoint/responses.rs:100][E: codex-rs/codex-api/src/endpoint/responses.rs:104][E: codex-rs/codex-api/src/endpoint/responses.rs:108][E: codex-rs/codex-api/src/endpoint/responses.rs:137][I]

## Sources

- codex-rs/codex-api/src/common.rs
- codex-rs/codex-api/src/endpoint/responses.rs
- codex-rs/codex-api/src/endpoint/session.rs
- codex-rs/codex-api/src/requests/responses.rs
- codex-rs/core/src/client.rs
- codex-rs/responses-api-proxy/src/lib.rs
- codex-rs/responses-api-proxy/src/dump.rs
- codex-rs/responses-api-proxy/src/read_api_key.rs

## 相关

- `subsys.providers.overview`
- `subsys.providers.http-client`
- `subsys.providers.sse-streaming`
- `subsys.providers.retry-errors`
- `subsys.providers.auth-layer`
