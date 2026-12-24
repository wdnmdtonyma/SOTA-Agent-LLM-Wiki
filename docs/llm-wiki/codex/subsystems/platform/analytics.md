---
id: subsys.platform.analytics
title: Analytics
kind: subsystem
tier: T2
source: [codex-rs/analytics/src/lib.rs, codex-rs/analytics/src/events.rs, codex-rs/analytics/src/client.rs, codex-rs/analytics/src/facts.rs, codex-rs/analytics/src/reducer.rs, codex-rs/core/src/tools/code_mode/telemetry.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/image_preparation.rs, codex-rs/app-server/src/outgoing_message.rs, codex-rs/ext/image-generation/src/backend.rs, codex-rs/ext/image-generation/src/tool.rs, codex-rs/features/src/lib.rs]
symbols: [AnalyticsEventsClient, AnalyticsEventsQueue, AnalyticsFact, CodeModeToolCallFact, CodeModeToolCallStatus, ImagePreparationFact, ImagePreparationMetadata, TrackEventRequest, AnalyticsReducer, CodeModeToolCallGuard, build_track_events_context]
related: [subsys.platform.telemetry-otel, subsys.config-auth.auth-flows, subsys.core.code-mode-runtime, tool.code-mode-exec, tool.code-mode-wait, tool.image-generation, config.storage-telemetry-misc]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex_analytics` 是 Codex 的 product analytics 管道：runtime 记录 `AnalyticsFact`，`AnalyticsReducer` 把 facts 转成 `TrackEventRequest`，queue 在后台消费并发送 events；Codex-backend auth 可发送正常事件，API-key auth 只保留带 plugin identity 的子集，再用认证 headers POST 到 `<base_url>/codex/analytics-events/events`。[E: codex-rs/analytics/src/facts.rs:551][E: codex-rs/analytics/src/reducer.rs:223][E: codex-rs/analytics/src/client.rs:209][E: codex-rs/analytics/src/client.rs:1143][E: codex-rs/analytics/src/client.rs:1160][E: codex-rs/analytics/src/client.rs:189][E: codex-rs/analytics/src/events.rs:220]

## 能回答的问题

- analytics fact 和 track event request 的区别是什么？
- queue 怎样做 app/plugin used 去重与满队列丢弃？
- subagent thread started 怎样复用 thread initialized event？
- reducer 怎样保存 connection/thread/request/turn state？
- analytics request 什么时候会因为 auth、backend capability 或 config 被跳过？
- hooks、skills、plugins、turn config/tokens 怎样进入 analytics？

## Public exports 与数据模型

`lib.rs` re-export `AnalyticsEventsClient`、guardian/app/hook/skill/plugin/turn 相关 public input types、`TrackEventsContext` 和 `build_track_events_context`。[E: codex-rs/analytics/src/lib.rs:20][E: codex-rs/analytics/src/lib.rs:27][E: codex-rs/analytics/src/lib.rs:58][E: codex-rs/analytics/src/lib.rs:84][E: codex-rs/analytics/src/lib.rs:87]

`TrackEventRequest` 是 untagged enum：除 skill/thread/guardian（含 `GuardianV2`）/app/hook/compaction/goal/turn 外，还包括 `ModelFallback`、`ThreadHintStatus`、`McpRuntimeRefresh`、artifact、command/file/MCP/dynamic/control/collab tool、`CuaToolCallStarted`、plugin measurement、web/image、accepted-line、review、plugin used/install/state/failure，以及 external-agent import completed/failure。`TrackEventsRequest` 是批量发送 wrapper，字段是 `events: Vec<TrackEventRequest>`。[E: codex-rs/analytics/src/events.rs:69][E: codex-rs/analytics/src/events.rs:75][E: codex-rs/analytics/src/events.rs:80][E: codex-rs/analytics/src/events.rs:86][E: codex-rs/analytics/src/events.rs:87][E: codex-rs/analytics/src/events.rs:88][E: codex-rs/analytics/src/events.rs:91][E: codex-rs/analytics/src/events.rs:93][E: codex-rs/analytics/src/events.rs:95][E: codex-rs/analytics/src/events.rs:105][E: codex-rs/analytics/src/events.rs:113]

`TrackEventsContext` 携带 turn 归属信息（model slug、thread/turn id、product client id 等），由 `build_track_events_context` 构造。[E: codex-rs/analytics/src/facts.rs:45][E: codex-rs/analytics/src/facts.rs:49][E: codex-rs/analytics/src/facts.rs:140]

`AnalyticsFact` 是内部 fact enum，顶层覆盖 Initialize、ClientRequest、ExplicitClientInterruptRequest、ClientResponse、ErrorResponse、ServerRequest、ServerResponse、EffectivePermissionsApprovalResponse、ServerRequestAborted、四个 realtime 事实（handoff requested / session started / updated / closed）、Notification 和 Custom；Custom facts 覆盖 artifact/code-mode/control tool、subagent、compaction、goal、model fallback、thread hint、MCP runtime refresh、guardian（含 v2）、turn config/token/profile/error、accepted user input、image preparation、skill/app/MCP elicitation/hook/plugin、plugin measurements 和 external-agent import。[E: codex-rs/analytics/src/facts.rs:551][E: codex-rs/analytics/src/facts.rs:552][E: codex-rs/analytics/src/facts.rs:564][E: codex-rs/analytics/src/facts.rs:599][E: codex-rs/analytics/src/facts.rs:611][E: codex-rs/analytics/src/facts.rs:615][E: codex-rs/analytics/src/facts.rs:621][E: codex-rs/analytics/src/facts.rs:628][E: codex-rs/analytics/src/facts.rs:635][E: codex-rs/analytics/src/facts.rs:648][E: codex-rs/analytics/src/facts.rs:654][E: codex-rs/analytics/src/facts.rs:656]

## Queue 与 client

queue 常量包括 256 的 channel size、10 秒 HTTP request timeout、25 秒 flush timeout 和 4096 的 dedupe key 上限；10 秒 timeout 用在 HTTP POST，不是 `try_send` timeout。[E: codex-rs/analytics/src/client.rs:97][E: codex-rs/analytics/src/client.rs:98][E: codex-rs/analytics/src/client.rs:100][E: codex-rs/analytics/src/client.rs:101][E: codex-rs/analytics/src/client.rs:1309] `AnalyticsEventsQueue::new` 创建 mpsc channel，spawn background task；task 处理三类消息：fact（交给 reducer 再 `send_track_events`）、thread product 注册、flush。[E: codex-rs/analytics/src/client.rs:209][E: codex-rs/analytics/src/client.rs:216][E: codex-rs/analytics/src/client.rs:231][E: codex-rs/analytics/src/client.rs:232][E: codex-rs/analytics/src/client.rs:264][E: codex-rs/analytics/src/client.rs:281]

`try_send` 在 queue 满时 drop fact 并经 `report_queue_drop` 记录；不会阻塞 caller。[E: codex-rs/analytics/src/client.rs:301][E: codex-rs/analytics/src/client.rs:306][E: codex-rs/analytics/src/client.rs:352] app used 去重 key 是 `(turn_id, connector_id)`，plugin used 去重按 turn 与 plugin identity；dedupe set 达到上限会 clear。[E: codex-rs/analytics/src/client.rs:310][E: codex-rs/analytics/src/client.rs:325][E: codex-rs/analytics/src/client.rs:328][E: codex-rs/analytics/src/client.rs:323]

`AnalyticsEventsClient` 提供 track_* methods，把输入包装成对应 `AnalyticsFact`；`record_fact` 只有在 queue 存在时调用 queue `try_send`，而 queue 会在 `analytics_enabled == Some(false)` 时不创建。[E: codex-rs/analytics/src/client.rs:122][E: codex-rs/analytics/src/client.rs:123][E: codex-rs/analytics/src/client.rs:419][E: codex-rs/analytics/src/client.rs:476][E: codex-rs/analytics/src/client.rs:895]

## HTTP 发送

`send_track_events` 对空 events 或缺少 auth 直接返回；API-key auth 通过 `TrackEventRequest::can_send_with_api_key_auth` 过滤事件（allowlist：`PluginUsed` / `SkillInvocation` / `CuaToolCallStarted` / `McpToolCall` / `ArtifactOperation` / `PluginMeasurement`，均要求带 plugin id），非 API-key 且非 Codex-backend auth 则整体跳过。过滤后的 events 先按 thread 的 product SKU 分流并行发送（带 `X-OpenAI-Product-Sku` header），每个流内再按 isolated request 规则拆 batch。[E: codex-rs/analytics/src/client.rs:1143][E: codex-rs/analytics/src/client.rs:1155][E: codex-rs/analytics/src/client.rs:1160][E: codex-rs/analytics/src/client.rs:1161][E: codex-rs/analytics/src/client.rs:1171][E: codex-rs/analytics/src/client.rs:1181][E: codex-rs/analytics/src/client.rs:1314][E: codex-rs/analytics/src/events.rs:216][E: codex-rs/analytics/src/events.rs:204][E: codex-rs/analytics/src/events.rs:195][E: codex-rs/analytics/src/events.rs:193] HTTP 请求是带认证 headers 与 JSON content type 的 `TrackEventsRequest` POST；失败只记 `codex.analytics.delivery_failed` warning（4xx/5xx/request 分类）。[E: codex-rs/analytics/src/client.rs:1230][E: codex-rs/analytics/src/client.rs:1308][E: codex-rs/analytics/src/client.rs:1311][E: codex-rs/analytics/src/client.rs:1325] 嵌入方可以用 `new_with_event_transport` 提供自定义 transport；debug build 可用 capture file 代替网络发送。[E: codex-rs/analytics/src/client.rs:410][E: codex-rs/analytics/src/client.rs:197]

## Reducer

`AnalyticsReducer` state 保存 requests、turns 及其顺序、connections、threads、tool item 起始时间、tool response / code mode cell 关联状态、pending reviews、item review summaries、待处理的 MCP elicitation 与 runtime refresh；`ingest` dispatcher 按 fact kind 调用对应 handler。[E: codex-rs/analytics/src/reducer.rs:223][E: codex-rs/analytics/src/reducer.rs:224][E: codex-rs/analytics/src/reducer.rs:229][E: codex-rs/analytics/src/reducer.rs:230][E: codex-rs/analytics/src/reducer.rs:232][E: codex-rs/analytics/src/reducer.rs:236][E: codex-rs/analytics/src/reducer.rs:629]

`ingest_initialize` 把 connection metadata 存入 `connections`；thread start/resume/fork response 通过 `emit_thread_initialized` 写入 thread 关联与 metadata，并 emit `ThreadInitialized` event。[E: codex-rs/analytics/src/reducer.rs:1343][E: codex-rs/analytics/src/reducer.rs:1801][E: codex-rs/analytics/src/reducer.rs:2590]

subagent thread started 没有独立 `TrackEventRequest` variant；reducer 把 `CustomAnalyticsFact::SubAgentThreadStarted` 转成 `TrackEventRequest::ThreadInitialized`。[E: codex-rs/analytics/src/reducer.rs:1368][E: codex-rs/analytics/src/events.rs:1672]

request facts 保存 pending turn start/turn steer state；turn resolved config 和 token usage 更新 turn state 后尝试 `maybe_emit_turn_event`。[E: codex-rs/analytics/src/reducer.rs:468][E: codex-rs/analytics/src/reducer.rs:473][E: codex-rs/analytics/src/reducer.rs:1479][E: codex-rs/analytics/src/reducer.rs:1510][E: codex-rs/analytics/src/reducer.rs:1531][E: codex-rs/analytics/src/reducer.rs:2926]

skill invocation reducer 会尝试从 skill path 推导 git repo root/repo URL，并构造 `skill_invocation` event；app/hook/plugin reducers 分别构造对应的 event request。[E: codex-rs/analytics/src/reducer.rs:1570][E: codex-rs/analytics/src/reducer.rs:1591][E: codex-rs/analytics/src/reducer.rs:1632][E: codex-rs/analytics/src/reducer.rs:1666][E: codex-rs/analytics/src/reducer.rs:1686][E: codex-rs/analytics/src/reducer.rs:1694]

## Code Mode 与 response correlation

`CodeModeToolCallFact` 给 reducer 提供 cell started/child started/cell closed/sampling response completed/tool completed 五类 lifecycle facts；terminal status 明确区分 completed、failed、interrupted。[E: codex-rs/analytics/src/facts.rs:75][E: codex-rs/analytics/src/facts.rs:76][E: codex-rs/analytics/src/facts.rs:82][E: codex-rs/analytics/src/facts.rs:88][E: codex-rs/analytics/src/facts.rs:93][E: codex-rs/analytics/src/facts.rs:99][E: codex-rs/analytics/src/facts.rs:113]

Code Mode runtime 使用 RAII guard：默认 terminal status 为 interrupted，正常返回时显式改成 completed/failed，Drop 发出 completed fact；sampling `response.completed` 再把 response id 与该轮 tool call ids 关联。[E: codex-rs/core/src/tools/code_mode/telemetry.rs:27][E: codex-rs/core/src/tools/code_mode/telemetry.rs:45][E: codex-rs/core/src/tools/code_mode/telemetry.rs:51][E: codex-rs/core/src/tools/code_mode/telemetry.rs:108][E: codex-rs/core/src/session/turn.rs:4019]

Reducer 维护 call→response、child call→cell 与 cell→parent/response state，把 `cell_id`、`parent_call_id`、originating/subsequent response ids 补到 tool events。correlation map/pending queue 有界（`MAX_TOOL_RESPONSE_ENTRIES` = 256），pending 满时先 flush oldest。[E: codex-rs/analytics/src/events.rs:763][E: codex-rs/analytics/src/events.rs:764][E: codex-rs/analytics/src/events.rs:765][E: codex-rs/analytics/src/events.rs:766][E: codex-rs/analytics/src/reducer.rs:192][E: codex-rs/analytics/src/reducer.rs:980][E: codex-rs/analytics/src/reducer.rs:1227][E: codex-rs/analytics/src/reducer.rs:1258][E: codex-rs/analytics/src/reducer.rs:1309]

## Image preparation 与 interrupt attribution

每个成功 decode 的 image preparation 会记录为 `ImagePreparationFact`（含 `ImagePreparationMetadata`）；session 在 durable history boundary 调用 `prepare_image_response_items`，再逐项 `track_image_preparation`。[E: codex-rs/analytics/src/facts.rs:166][E: codex-rs/analytics/src/facts.rs:180][E: codex-rs/core/src/session/mod.rs:4483][E: codex-rs/core/src/session/mod.rs:4753][E: codex-rs/core/src/session/mod.rs:4756]

Turn event 因此携带 `image_preparations` 和首个成功 explicit interrupt 请求时间；app-server 在 notification fan-out 前按引用交给 analytics。[E: codex-rs/analytics/src/events.rs:1232][E: codex-rs/analytics/src/events.rs:1237][E: codex-rs/app-server/src/outgoing_message.rs:274][E: codex-rs/app-server/src/outgoing_message.rs:277][E: codex-rs/analytics/src/client.rs:1004]

Image generation backend 另以 `x-codex-image-turn-id` 携带 turn id；它是 request correlation header，不等同于上面的 image-preparation analytics fact。[E: codex-rs/ext/image-generation/src/backend.rs:18][E: codex-rs/ext/image-generation/src/backend.rs:104][E: codex-rs/ext/image-generation/src/backend.rs:145]

## 设计动机与权衡

analytics 使用 fact reducer，而不是每个调用点直接 POST event，是为了让 thread/request/turn context 可以在 reducer 中统一补齐，并允许 queue 层做去重与 backpressure drop。[I] 该设计由 `AnalyticsFact`、`AnalyticsReducer` state 和 `AnalyticsEventsQueue` 共同体现。[E: codex-rs/analytics/src/facts.rs:551][E: codex-rs/analytics/src/reducer.rs:223][E: codex-rs/analytics/src/client.rs:209][E: codex-rs/analytics/src/client.rs:301][E: codex-rs/analytics/src/client.rs:310]

analytics sender 对 API-key auth 采用 event-level allowlist，而对其它非 Codex-backend auth 采用整体拒绝；这让 plugin-attributed usage 可以在 API-key 模式发送，又不把全部 product analytics 开放给任意 auth mode。[I] 该结论由 auth 分支和 allowlist variants 支撑。[E: codex-rs/analytics/src/client.rs:1159][E: codex-rs/analytics/src/client.rs:1161][E: codex-rs/analytics/src/events.rs:220]

## Gotchas

- analytics disabled config 会阻止 queue 创建；之后 `record_fact` 没有 queue 可发送，所以不是仅发送层丢弃。[E: codex-rs/analytics/src/client.rs:419][E: codex-rs/analytics/src/client.rs:895]
- plugin install failure 记录 `PluginInstallSource`（manual 或 external-agent migration）、error type 与 optional sub-error type。[E: codex-rs/analytics/src/facts.rs:768][E: codex-rs/analytics/src/facts.rs:770][E: codex-rs/analytics/src/facts.rs:773][E: codex-rs/analytics/src/facts.rs:777][E: codex-rs/analytics/src/client.rs:833]
- 如果没有 thread connection context，guardian 等事件可能被 reducer drop。[E: codex-rs/analytics/src/reducer.rs:295][E: codex-rs/analytics/src/reducer.rs:304][E: codex-rs/analytics/src/reducer.rs:2995][E: codex-rs/analytics/src/reducer.rs:3002]
- hook event/source mapping 使用固定字符串；hook status 只把 unexpected `Running` 归一化为 `Failed`，不是字符串 mapping。[E: codex-rs/analytics/src/events.rs:1606][E: codex-rs/analytics/src/events.rs:1625][E: codex-rs/analytics/src/events.rs:1644][E: codex-rs/analytics/src/events.rs:1706][E: codex-rs/analytics/src/events.rs:1709]
- `Feature::AnalyticsPlanHistory`（key `analytics_plan_history`）现在是 `Stage::Removed` 的兼容条目（`default_enabled: true`），不再作为开关，也不创建或关闭本 crate 的 `AnalyticsEventsQueue`。[E: codex-rs/features/src/lib.rs:1294][E: codex-rs/features/src/lib.rs:1296][E: codex-rs/features/src/lib.rs:1297]

## Sources

- `codex-rs/analytics/src/lib.rs`
- `codex-rs/analytics/src/events.rs`
- `codex-rs/analytics/src/client.rs`
- `codex-rs/analytics/src/facts.rs`
- `codex-rs/analytics/src/reducer.rs`
- `codex-rs/core/src/tools/code_mode/telemetry.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/image_preparation.rs`
- `codex-rs/app-server/src/outgoing_message.rs`
- `codex-rs/ext/image-generation/src/backend.rs`
- `codex-rs/ext/image-generation/src/tool.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- `subsys.platform.telemetry-otel`: metrics/tracing/logging exporter 管道。
- `subsys.config-auth.auth-flows`: analytics 发送依赖 ChatGPT auth。
- `config.storage-telemetry-misc`: analytics 开关配置入口。
