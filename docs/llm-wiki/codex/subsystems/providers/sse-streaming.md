---
id: subsys.providers.sse-streaming
title: SSE streaming
kind: subsystem
tier: T2
source: [codex-rs/codex-api/src/sse/responses.rs, codex-rs/codex-api/src/sse/responses_error.rs, codex-rs/codex-api/src/sse/cyber_refusal.rs, codex-rs/codex-api/src/common.rs, codex-rs/codex-api/src/rate_limits.rs, codex-rs/codex-api/src/safety_buffering.rs, codex-rs/protocol/src/protocol.rs]
symbols: [spawn_response_stream, CyberRefusal, parse_error_event, process_sse, process_sse_with_treatment, process_responses_event, ResponsesStreamEvent, ResponseEvent, SafetyBuffering, SafetyBufferingTreatment, treatment_from_headers, parse_failed_response, try_parse_retry_delay]
related: [subsys.providers.responses-api, subsys.providers.retry-errors, subsys.providers.http-client, subsys.core.rollout-budget]
evidence: explicit
status: verified
updated: c38deaad74
---

> SSE streaming subsystem converts a `ByteStream` parsed as SSE via `eventsource()` into `ResponseEvent` values, pre-emits response headers such as model/rate limits/etag/reasoning flags, then parses each Responses stream event until `response.completed` or an error terminal condition。[E: codex-rs/codex-api/src/sse/responses.rs:49][E: codex-rs/codex-api/src/sse/responses.rs:55][E: codex-rs/codex-api/src/sse/responses.rs:56][E: codex-rs/codex-api/src/sse/responses.rs:57][E: codex-rs/codex-api/src/sse/responses.rs:62][E: codex-rs/codex-api/src/sse/responses.rs:85][E: codex-rs/codex-api/src/sse/responses.rs:88][E: codex-rs/codex-api/src/sse/responses.rs:91][E: codex-rs/codex-api/src/sse/responses.rs:94][E: codex-rs/codex-api/src/sse/responses.rs:99][E: codex-rs/codex-api/src/sse/responses.rs:562][E: codex-rs/codex-api/src/sse/responses.rs:618][E: codex-rs/codex-api/src/sse/responses.rs:701][E: codex-rs/codex-api/src/sse/responses.rs:709][E: codex-rs/codex-api/src/sse/responses.rs:798][E: codex-rs/codex-api/src/sse/responses.rs:803]

## 能回答的问题

- SSE response headers 怎样变成 model、rate-limit、etag events？
- 哪些 Responses stream event types 会产生 Codex `ResponseEvent`？
- `response.failed` 如何映射 context window、quota、cyber-policy、invalid prompt、server overloaded、retryable？
- stream close、idle timeout、missing completed 怎样报错？
- retry-after delay 从哪里解析？

## 职责边界

`sse/responses.rs` 负责把 `StreamResponse` headers and SSE data 解析为 `ResponseEvent` 或 `ApiError`；failed-event 分类在 `sse/responses_error.rs`。request construction、transport retry、core error mapping 不在这些文件实现。[E: codex-rs/codex-api/src/sse/responses.rs:49][E: codex-rs/codex-api/src/sse/responses.rs:83][E: codex-rs/codex-api/src/sse/responses.rs:520][E: codex-rs/codex-api/src/sse/responses.rs:701][E: codex-rs/codex-api/src/sse/responses_error.rs:55][I]

## 关键 crate/文件

- `codex-rs/codex-api/src/sse/responses.rs`: header pre-events、SSE loop、event parser。[E: codex-rs/codex-api/src/sse/responses.rs:49][E: codex-rs/codex-api/src/sse/responses.rs:83][E: codex-rs/codex-api/src/sse/responses.rs:386][E: codex-rs/codex-api/src/sse/responses.rs:701]
- `codex-rs/codex-api/src/sse/responses_error.rs`: `parse_failed_response` / `parse_error_event` classifiers and `try_parse_retry_delay`；`sse/cyber_refusal.rs` 处理 cyber refusal 的 advisory `error` 事件。[E: codex-rs/codex-api/src/sse/responses_error.rs:32][E: codex-rs/codex-api/src/sse/responses_error.rs:55][E: codex-rs/codex-api/src/sse/responses_error.rs:95][E: codex-rs/codex-api/src/sse/cyber_refusal.rs:18][E: codex-rs/codex-api/src/sse/cyber_refusal.rs:108]
- `codex-rs/codex-api/src/common.rs`: `ResponseEvent` and `ResponseStream` normalized types。[E: codex-rs/codex-api/src/common.rs:201][E: codex-rs/codex-api/src/common.rs:576]
- `codex-rs/codex-api/src/rate_limits.rs`: response header parser used by `sse/responses.rs`, plus a separate `codex.rate_limits` event payload parser definition。[E: codex-rs/codex-api/src/sse/responses.rs:10][E: codex-rs/codex-api/src/sse/responses.rs:55][E: codex-rs/codex-api/src/rate_limits.rs:28][E: codex-rs/codex-api/src/rate_limits.rs:135]

## 数据模型

- `ResponsesStreamEvent` deserializes `type` as `kind`，以及 headers/metadata/timing_metrics/response/response_id/daybreak_recovery/error/item/item_id/call_id/delta/`text`/summary_index/content_index/safety_buffering。[E: codex-rs/codex-api/src/sse/responses.rs:171][E: codex-rs/codex-api/src/sse/responses.rs:172][E: codex-rs/codex-api/src/sse/responses.rs:174][E: codex-rs/codex-api/src/sse/responses.rs:175][E: codex-rs/codex-api/src/sse/responses.rs:176][E: codex-rs/codex-api/src/sse/responses.rs:178][E: codex-rs/codex-api/src/sse/responses.rs:180][E: codex-rs/codex-api/src/sse/responses.rs:182][E: codex-rs/codex-api/src/sse/responses.rs:183][E: codex-rs/codex-api/src/sse/responses.rs:184][E: codex-rs/codex-api/src/sse/responses.rs:185][E: codex-rs/codex-api/src/sse/responses.rs:186][E: codex-rs/codex-api/src/sse/responses.rs:187][E: codex-rs/codex-api/src/sse/responses.rs:188][E: codex-rs/codex-api/src/sse/responses.rs:189][E: codex-rs/codex-api/src/sse/responses.rs:190][E: codex-rs/codex-api/src/sse/responses.rs:192]
- `ResponseCompletedUsage` converts input/output/total token fields and cached/cache-write/reasoning details into `TokenUsage`；missing `cache_write_tokens` defaults to zero。它还解析 optional `codex_rollout_budget_units` 并原样保存为 JSON number，供 root-tree rollout accounting 优先使用。[E: codex-rs/codex-api/src/sse/responses.rs:130][E: codex-rs/codex-api/src/sse/responses.rs:137][E: codex-rs/codex-api/src/sse/responses.rs:140][E: codex-rs/codex-api/src/sse/responses.rs:143][E: codex-rs/codex-api/src/sse/responses.rs:152][E: codex-rs/codex-api/src/sse/responses.rs:153]
- `SafetyBuffering` carries wire `retry_model` as `faster_model` plus non-wire `show_buffering_ui`；header treatment supplies a fallback faster model only when the SSE payload omits the key。[E: codex-rs/codex-api/src/common.rs:270][E: codex-rs/codex-api/src/common.rs:274][E: codex-rs/codex-api/src/common.rs:276][E: codex-rs/codex-api/src/common.rs:280][E: codex-rs/codex-api/src/safety_buffering.rs:4][E: codex-rs/codex-api/src/safety_buffering.rs:8][E: codex-rs/codex-api/src/safety_buffering.rs:14][E: codex-rs/codex-api/src/sse/responses.rs:285][E: codex-rs/codex-api/src/sse/responses.rs:292][E: codex-rs/codex-api/src/sse/responses.rs:292][E: codex-rs/codex-api/src/sse/responses.rs:295]
- Error payload 解析 type/code/message/plan_type/resets_at/misalignment；终态错误码由 `error.rs` 的 `parse_terminal_provider_error` 分类，容量与限流码由 `responses_error.rs` 分类。[E: codex-rs/codex-api/src/sse/responses_error.rs:15][E: codex-rs/codex-api/src/sse/responses_error.rs:16][E: codex-rs/codex-api/src/sse/responses_error.rs:17][E: codex-rs/codex-api/src/sse/responses_error.rs:18][E: codex-rs/codex-api/src/sse/responses_error.rs:19][E: codex-rs/codex-api/src/sse/responses_error.rs:22][E: codex-rs/codex-api/src/sse/responses_error.rs:73][E: codex-rs/codex-api/src/sse/responses_error.rs:80][E: codex-rs/codex-api/src/error.rs:170][E: codex-rs/codex-api/src/error.rs:181][E: codex-rs/codex-api/src/error.rs:183][E: codex-rs/codex-api/src/error.rs:215][E: codex-rs/codex-api/src/error.rs:234]

## 控制流

1. `spawn_response_stream` parses all rate-limit headers, 用 `model_refresh_hint` 读取 `x-models-etag`（优先）或 `x-model-etag`, reads `OpenAI-Model`, presence-checks `X-Reasoning-Included`, 取 preferred upstream request id, 记录是否 chunked, reads optional `x-codex-turn-state`, and spawns the SSE task。[E: codex-rs/codex-api/src/sse/responses.rs:55][E: codex-rs/codex-api/src/sse/responses.rs:56][E: codex-rs/codex-api/src/sse/responses.rs:57][E: codex-rs/codex-api/src/sse/responses.rs:62][E: codex-rs/codex-api/src/sse/responses.rs:66][E: codex-rs/codex-api/src/sse/responses.rs:71][E: codex-rs/codex-api/src/sse/responses.rs:75][E: codex-rs/codex-api/src/sse/responses.rs:81][E: codex-rs/codex-api/src/sse/responses.rs:84][E: codex-rs/codex-api/src/responses_headers.rs:12][E: codex-rs/codex-api/src/responses_headers.rs:21][E: codex-rs/codex-api/src/responses_headers.rs:23]
2. The spawned task emits ServerModel, RateLimits, ModelsEtag/ModelEtag, ServerReasoningIncluded events before calling `process_sse_with_treatment`。[E: codex-rs/codex-api/src/sse/responses.rs:85][E: codex-rs/codex-api/src/sse/responses.rs:86][E: codex-rs/codex-api/src/sse/responses.rs:88][E: codex-rs/codex-api/src/sse/responses.rs:89][E: codex-rs/codex-api/src/sse/responses.rs:91][E: codex-rs/codex-api/src/sse/responses.rs:92][E: codex-rs/codex-api/src/sse/responses.rs:94][E: codex-rs/codex-api/src/sse/responses.rs:96][E: codex-rs/codex-api/src/sse/responses.rs:99]
3. `process_sse_with_treatment` polls the eventsource stream with idle timeout；单条 SSE data 解析失败记录后跳过；stream error 与 idle timeout 发送错误并返回（policy transport error 保留为 `ApiError::Transport`，其余为 `Stream`）。[E: codex-rs/codex-api/src/sse/responses.rs:701][E: codex-rs/codex-api/src/sse/responses.rs:718][E: codex-rs/codex-api/src/sse/responses.rs:731][E: codex-rs/codex-api/src/sse/responses.rs:735][E: codex-rs/codex-api/src/sse/responses.rs:737][E: codex-rs/codex-api/src/sse/responses.rs:747][E: codex-rs/codex-api/src/sse/responses.rs:749][E: codex-rs/codex-api/src/sse/responses.rs:757][E: codex-rs/codex-api/src/sse/responses.rs:764][E: codex-rs/codex-api/src/sse/responses.rs:772]
4. If the stream closes before `response.completed`, 发送 `stream closed before response.completed`；若 cyber refusal 有暂存的错误则优先发送它。[E: codex-rs/codex-api/src/sse/responses.rs:723][E: codex-rs/codex-api/src/sse/responses.rs:724][E: codex-rs/codex-api/src/sse/responses.rs:726][E: codex-rs/codex-api/src/sse/responses.rs:742][E: codex-rs/codex-api/src/sse/responses.rs:743]
5. `response.output_item.done` and `response.output_item.added` parse `ResponseItem`; text delta、custom tool call input delta、reasoning summary/content deltas、summary part added become matching variants；`response.reasoning_summary_text.done` additionally emits item id、full text、summary index as `ReasoningSummaryDone`。[E: codex-rs/codex-api/src/sse/responses.rs:387][E: codex-rs/codex-api/src/sse/responses.rs:392][E: codex-rs/codex-api/src/sse/responses.rs:398][E: codex-rs/codex-api/src/sse/responses.rs:399][E: codex-rs/codex-api/src/sse/responses.rs:459][E: codex-rs/codex-api/src/sse/responses.rs:468][E: codex-rs/codex-api/src/sse/responses.rs:469][E: codex-rs/codex-api/src/sse/responses.rs:472][E: codex-rs/codex-api/src/common.rs:251]
6. `response.completed` 与 reason 为 `interrupted` 的 `response.incomplete` 解析 usage 并发出 `ResponseEvent::Completed`（含 cyber access program、reasoning removals）；发出后跳出循环，chunked 响应再以 100ms 上限消费尾部 chunk 以便连接归还连接池。[E: codex-rs/codex-api/src/sse/responses.rs:47][E: codex-rs/codex-api/src/sse/responses.rs:562][E: codex-rs/codex-api/src/sse/responses.rs:575][E: codex-rs/codex-api/src/sse/responses.rs:618][E: codex-rs/codex-api/src/sse/responses.rs:621][E: codex-rs/codex-api/src/sse/responses.rs:625][E: codex-rs/codex-api/src/sse/responses.rs:803][E: codex-rs/codex-api/src/sse/responses.rs:804][E: codex-rs/codex-api/src/sse/responses.rs:819][E: codex-rs/codex-api/src/sse/responses.rs:824]
7. `response.failed` calls `parse_failed_response` 并立即返回 `Err`；cyber policy 失败还会把 response id、token usage、resolved program 写入 context。循环中该错误经 `CyberRefusal::handle_error` 处理后发送并结束流。[E: codex-rs/codex-api/src/sse/responses.rs:520][E: codex-rs/codex-api/src/sse/responses.rs:521][E: codex-rs/codex-api/src/sse/responses.rs:540][E: codex-rs/codex-api/src/sse/responses.rs:541][E: codex-rs/codex-api/src/sse/responses.rs:547][E: codex-rs/codex-api/src/sse/responses.rs:560][E: codex-rs/codex-api/src/sse/responses.rs:808][E: codex-rs/codex-api/src/sse/responses.rs:809][E: codex-rs/codex-api/src/sse/responses.rs:810][E: codex-rs/codex-api/src/sse/responses.rs:811]
8. retry-after 优先取错误内嵌 header；`rate_limit_exceeded` / `slow_down` 缺 header 时从消息解析 “try again in <number> s|ms|seconds”。[E: codex-rs/codex-api/src/sse/responses_error.rs:57][E: codex-rs/codex-api/src/sse/responses_error.rs:80][E: codex-rs/codex-api/src/sse/responses_error.rs:82][E: codex-rs/codex-api/src/sse/responses_error.rs:95][E: codex-rs/codex-api/src/sse/responses_error.rs:121]

## 设计动机与权衡

- `response_model()` checks `response.headers` before top-level `headers`, so normal Responses stream metadata wins over websocket metadata event headers。[E: codex-rs/codex-api/src/sse/responses.rs:204][E: codex-rs/codex-api/src/sse/responses.rs:204][E: codex-rs/codex-api/src/sse/responses.rs:213][I]
- For safety buffering, a wire `retry_model` key wins even when its value is null；only key absence falls back to `x-codex-safety-buffering-faster-model`，解析出的 buffering 置 `show_buffering_ui = true`；metadata type `safety_buffering_released` 产生 `show_buffering_ui = false` 的空事件。[E: codex-rs/codex-api/src/sse/responses.rs:305][E: codex-rs/codex-api/src/sse/responses.rs:309][E: codex-rs/codex-api/src/sse/responses.rs:318][E: codex-rs/codex-api/src/sse/responses.rs:320][E: codex-rs/codex-api/src/sse/responses.rs:321][E: codex-rs/codex-api/src/sse/responses.rs:322]
- Server model changes are de-duplicated by `last_server_model`, so repeated identical model metadata does not emit duplicate `ServerModel` events。[E: codex-rs/codex-api/src/sse/responses.rs:710][E: codex-rs/codex-api/src/sse/responses.rs:778][E: codex-rs/codex-api/src/sse/responses.rs:779][E: codex-rs/codex-api/src/sse/responses.rs:782][E: codex-rs/codex-api/src/sse/responses.rs:788]
- In the `sse/responses.rs` SSE path, rate-limit updates are pre-emitted from response headers through `parse_all_rate_limits`; `rate_limits.rs` also defines `parse_rate_limit_event` for `codex.rate_limits` payloads, but `sse/responses.rs` imports only `parse_all_rate_limits` from that module。[E: codex-rs/codex-api/src/sse/responses.rs:10][E: codex-rs/codex-api/src/sse/responses.rs:55][E: codex-rs/codex-api/src/sse/responses.rs:88][E: codex-rs/codex-api/src/rate_limits.rs:135][E: codex-rs/codex-api/src/rate_limits.rs:137][E: codex-rs/codex-api/src/rate_limits.rs:157][I]

## gotcha

- `codex_rollout_budget_units` 是 provider-to-core 私有 accounting 字段：`TokenUsage` 对它同时 `skip_serializing`、跳过 JSON schema 与 TypeScript export；它不是新增的 app-server token-usage notification 字段。[E: codex-rs/protocol/src/protocol.rs:2680][E: codex-rs/protocol/src/protocol.rs:2675][E: codex-rs/protocol/src/protocol.rs:2677][E: codex-rs/protocol/src/protocol.rs:2677]
- cyber_policy 的 advisory `error` 事件若带 fallback hint，会暂存最多 3 秒等待匹配的 `response.failed`；期间出现其他事件则直接发出暂存错误。其他分类错误立即发送。[E: codex-rs/codex-api/src/sse/cyber_refusal.rs:46][E: codex-rs/codex-api/src/sse/cyber_refusal.rs:108][E: codex-rs/codex-api/src/sse/cyber_refusal.rs:128][E: codex-rs/codex-api/src/sse/cyber_refusal.rs:131][E: codex-rs/codex-api/src/sse/responses.rs:796][E: codex-rs/codex-api/src/sse/responses.rs:809]
- An SSE JSON parse failure for one event is skipped, not fatal；malformed 中间事件可能被掩盖到 stream close 才报错。[E: codex-rs/codex-api/src/sse/responses.rs:757][E: codex-rs/codex-api/src/sse/responses.rs:764][E: codex-rs/codex-api/src/sse/responses.rs:772]
- `response.incomplete`：reason `content_filter` → `ApiError::ContentFilter`，`interrupted` 视为 Completed（`end_turn: Some(false)`），其他 reason → `ApiError::ResponseIncomplete`（带 partial output、response id、usage）。[E: codex-rs/codex-api/src/sse/responses.rs:572][E: codex-rs/codex-api/src/sse/responses.rs:573][E: codex-rs/codex-api/src/sse/responses.rs:575][E: codex-rs/codex-api/src/sse/responses.rs:587][E: codex-rs/codex-api/src/sse/responses.rs:626][E: codex-rs/codex-api/src/sse/responses.rs:627]

## Sources

- codex-rs/codex-api/src/sse/responses.rs
- codex-rs/codex-api/src/sse/responses_error.rs
- codex-rs/codex-api/src/sse/cyber_refusal.rs
- codex-rs/codex-api/src/common.rs
- codex-rs/codex-api/src/rate_limits.rs
- codex-rs/codex-api/src/safety_buffering.rs

## 相关

- `subsys.providers.responses-api`
- `subsys.providers.retry-errors`
- `subsys.providers.http-client`
