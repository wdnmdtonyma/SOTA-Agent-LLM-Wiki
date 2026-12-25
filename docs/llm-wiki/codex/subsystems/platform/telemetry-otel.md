---
id: subsys.platform.telemetry-otel
title: 遥测 / OTEL
kind: subsystem
tier: T2
source: [codex-rs/otel/src/lib.rs, codex-rs/otel/src/config.rs, codex-rs/otel/src/provider.rs, codex-rs/otel/src/otlp.rs, codex-rs/otel/src/trace_context.rs, codex-rs/otel/src/metrics/config.rs, codex-rs/otel/src/metrics/client.rs, codex-rs/otel/src/metrics/names.rs, codex-rs/otel/src/events/session_telemetry.rs, codex-rs/ext/extension-api/src/capabilities/metrics.rs, codex-rs/core/src/session/extension_metrics.rs, codex-rs/core/src/session/mod.rs, codex-rs/otel-trace-websocket/src/lib.rs, codex-rs/code-mode-host/src/main.rs, codex-rs/otel/src/provider/exporters.rs, codex-rs/otel/src/headers_helper.rs]
symbols: [OtelSettings, OtelExporter, OtelProvider, OtelHeadersHelper, BlockingHttpService, TelemetryAuthMode, MetricsConfig, MetricsClient, resolve_exporter, build_header_map, resolve_otlp_timeout, validate_tracestate_entries, validate_tracestate_member, TraceWebSocket]
related: [subsys.platform.analytics, subsys.platform.diagnostics, spine.extension-system, config.storage-telemetry-misc]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `codex_otel` 是 Codex 的 OpenTelemetry provider crate：它导出 OTEL settings/exporter types、trace-context validators 和 `OtelProvider`，把 Statsig exporter 解析成 OTLP HTTP JSON 或在 debug build 中禁用，并按 settings 构造 logs/traces/metrics exporters。[E: codex-rs/otel/src/lib.rs:29][E: codex-rs/otel/src/lib.rs:32][E: codex-rs/otel/src/lib.rs:48][E: codex-rs/otel/src/lib.rs:63][E: codex-rs/otel/src/config.rs:16][E: codex-rs/otel/src/config.rs:23][E: codex-rs/otel/src/config.rs:27][E: codex-rs/otel/src/provider.rs:75][E: codex-rs/otel/src/provider.rs:211]

## 能回答的问题

- `OtelSettings` 与 `OtelExporter` 的真实字段是什么？
- Statsig exporter 在 debug/release 下怎样解析？
- `OtelProvider::try_new` 什么时候返回 `None`，什么时候安装 global metrics/tracer provider？
- logs/traces 的 gRPC/HTTP/TLS/client 构造分别走哪些 helper？
- header parse、timeout parse、TLS 文件读取的失败语义是什么？

## 数据模型

`OtelSettings` 字段是 headers_helper、http_client_factory、environment、service_name、service_version、exporter、trace_exporter、metrics_exporter、runtime_metrics、span_attributes、resource_attributes 和 tracestate;`codex_home` 已移到 `OtelHeadersHelper` 上，attributes 用 `HashMap`。[E: codex-rs/otel/src/config.rs:55][E: codex-rs/otel/src/config.rs:57][E: codex-rs/otel/src/config.rs:58][E: codex-rs/otel/src/config.rs:59][E: codex-rs/otel/src/config.rs:60][E: codex-rs/otel/src/config.rs:61][E: codex-rs/otel/src/config.rs:62][E: codex-rs/otel/src/config.rs:63][E: codex-rs/otel/src/config.rs:64][E: codex-rs/otel/src/config.rs:65][E: codex-rs/otel/src/config.rs:66][E: codex-rs/otel/src/config.rs:68][E: codex-rs/otel/src/config.rs:69] protocol、headers 和 TLS 在 `OtelExporter::OtlpGrpc` / `OtlpHttp` variants 中，不在顶层。[E: codex-rs/otel/src/config.rs:121][E: codex-rs/otel/src/config.rs:127][E: codex-rs/otel/src/config.rs:27]

`OtelHeadersHelper` 是显式 OTLP HTTP exporter 共用的凭据命令(command、codex_home、managed、refresh_interval、按 logs/traces/metrics 授权的开关)，built-in analytics 从不使用；命令输出 JSON 字符串对象，覆盖静态 header,执行失败时暂停导出直到恢复。[E: codex-rs/otel/src/config.rs:76][E: codex-rs/otel/src/config.rs:77][E: codex-rs/otel/src/config.rs:80][E: codex-rs/otel/src/config.rs:81][E: codex-rs/otel/src/config.rs:83][E: codex-rs/otel/src/config.rs:76] `resource_attributes` 只进入显式 OTLP 目的地，不进入内置分析。[E: codex-rs/otel/src/config.rs:68][E: codex-rs/otel/src/provider.rs:488] `OtlpHttp` 还带可选 `auth`(`GatewayAuth`)，用于 gateway OAuth 导出。[E: codex-rs/otel/src/config.rs:134]

`OtelExporter` variants 是 `None`、`Statsig`、`OtlpGrpc` 和 `OtlpHttp`；`OtelHttpProtocol` variants 是 `Binary` 和 `Json`；`OtelTlsConfig` 支持 CA certificate、client certificate 和 client private key paths。[E: codex-rs/otel/src/config.rs:106][E: codex-rs/otel/src/config.rs:108][E: codex-rs/otel/src/config.rs:110][E: codex-rs/otel/src/config.rs:114][E: codex-rs/otel/src/config.rs:115][E: codex-rs/otel/src/config.rs:116][E: codex-rs/otel/src/config.rs:117][E: codex-rs/otel/src/config.rs:121][E: codex-rs/otel/src/config.rs:122][E: codex-rs/otel/src/config.rs:126][E: codex-rs/otel/src/config.rs:127][E: codex-rs/otel/src/config.rs:132]

`TelemetryAuthMode` 只有 `ApiKey` 与 `Chatgpt`；`AuthMode::ApiKey`、`BedrockApiKey` 和 `BedrockAccessKeys` 映射成 `TelemetryAuthMode::ApiKey`，`Chatgpt`、`ChatgptAuthTokens`、`Headers`、`AgentIdentity` 和 `PersonalAccessToken` 映射成 `TelemetryAuthMode::Chatgpt`。[E: codex-rs/otel/src/lib.rs:78][E: codex-rs/otel/src/lib.rs:79][E: codex-rs/otel/src/lib.rs:86][E: codex-rs/otel/src/lib.rs:89]

## Exporter resolution

`resolve_exporter` 遇到 `OtelExporter::Statsig` 时，在 debug build 直接返回 `OtelExporter::None`；非 debug path 会构造 `OtelExporter::OtlpHttp`，endpoint 是 Statsig OTLP HTTP endpoint，headers 包含 Statsig API key，protocol 是 JSON，TLS 为 None。[E: codex-rs/otel/src/config.rs:13][E: codex-rs/otel/src/config.rs:23][E: codex-rs/otel/src/config.rs:24][E: codex-rs/otel/src/config.rs:27][E: codex-rs/otel/src/config.rs:29][E: codex-rs/otel/src/config.rs:31][E: codex-rs/otel/src/config.rs:32][E: codex-rs/otel/src/config.rs:34][E: codex-rs/otel/src/config.rs:35] 非 Statsig exporter 会 clone 原 exporter 返回。[E: codex-rs/otel/src/config.rs:38]

## Provider 初始化

`OtelProvider` 持有 logger、tracer_provider、tracer、metrics、headers_helper 以及一次性 shutdown 状态；首次 `shutdown()` 才关闭各 handle 和 helper,之后是 no-op。[E: codex-rs/otel/src/provider.rs:75][E: codex-rs/otel/src/provider.rs:80][E: codex-rs/otel/src/provider.rs:81][E: codex-rs/otel/src/provider.rs:110][E: codex-rs/otel/src/provider.rs:125]

`try_new` 走 `try_new_with_exporters::<AllExporters>`；另有 `try_new_http_traces` / `try_new_http_metrics` 两个受限构造器(配置了不支持的 signal 会报错)，以及 `try_new_for_process`(没有 metrics 时丢弃 startup 缓冲的 metrics 操作)。logs、traces、resolved metrics 都未启用时清空 process-global tracestate、装 noop tracer 并返回 `Ok(None)`。[E: codex-rs/otel/src/provider.rs:211][E: codex-rs/otel/src/provider.rs:212][E: codex-rs/otel/src/provider.rs:217][E: codex-rs/otel/src/provider.rs:220][E: codex-rs/otel/src/provider.rs:227][E: codex-rs/otel/src/provider.rs:233][E: codex-rs/otel/src/provider.rs:246][E: codex-rs/otel/src/provider.rs:260][E: codex-rs/otel/src/provider.rs:261] `BlockingHttpService` 为单信号 OTLP/HTTP 服务提供固定设置的构造入口，`code-mode-host` 用它导出 trace。[E: codex-rs/otel/src/provider/exporters.rs:43][E: codex-rs/otel/src/provider/exporters.rs:86][E: codex-rs/otel/src/provider/exporters.rs:94][E: codex-rs/code-mode-host/src/main.rs:100]

Statsig metrics config 有一个排除列表(API call、conversation turn、exec-server client request、Responses API 时延、tool call 计数/时长、turn cost/token 等):client 仍先校验并构造 attributes,但在创建 instrument 前返回；显式 OTLP exporter 不套用该列表，不能概括成全局禁用。[E: codex-rs/otel/src/metrics/config.rs:27][E: codex-rs/otel/src/metrics/config.rs:28][E: codex-rs/otel/src/metrics/config.rs:36][E: codex-rs/otel/src/metrics/config.rs:39][E: codex-rs/otel/src/metrics/client.rs:170][E: codex-rs/otel/src/metrics/client.rs:172]

Extension API 的 host-provided `ExtensionMetrics` capability 提供 counter、histogram 和带显式 buckets 的 histogram;core adapter 委托 `SessionTelemetry`。`MetricsClient::is_active()` 检查是否存在活跃 inner，`SessionTelemetry::metrics_enabled()` 据此供 core `capture_step_context_inner` 在无活跃 exporter 时省略 `ExtensionMetrics`。Session telemetry 先接收 extension tags,再追加 host metadata tags,使同名 session attribution 由 host 值覆盖；底层 metrics client 的 caller tags 又覆盖 exporter default tags,这两个 merge 层级不可混写。[E: codex-rs/ext/extension-api/src/capabilities/metrics.rs:5][E: codex-rs/ext/extension-api/src/capabilities/metrics.rs:7][E: codex-rs/ext/extension-api/src/capabilities/metrics.rs:10][E: codex-rs/ext/extension-api/src/capabilities/metrics.rs:14][E: codex-rs/core/src/session/extension_metrics.rs:10][E: codex-rs/core/src/session/extension_metrics.rs:12][E: codex-rs/core/src/session/mod.rs:5195][E: codex-rs/otel/src/metrics/client.rs:495][E: codex-rs/otel/src/events/session_telemetry.rs:232][E: codex-rs/otel/src/events/session_telemetry.rs:605][E: codex-rs/otel/src/events/session_telemetry.rs:609][E: codex-rs/otel/src/events/session_telemetry.rs:610][E: codex-rs/otel/src/metrics/client.rs:321][E: codex-rs/otel/src/metrics/client.rs:330][E: codex-rs/otel/src/metrics/client.rs:334]

logs 和 traces 各自构造 Resource;attributes 包含 service version 和 env,logs 在 host name 可用时加 `host.name`，显式 OTLP 目的地再合并 `resource_attributes`。[E: codex-rs/otel/src/provider.rs:452][E: codex-rs/otel/src/provider.rs:463][E: codex-rs/otel/src/provider.rs:470][E: codex-rs/otel/src/provider.rs:473][E: codex-rs/otel/src/provider.rs:478][E: codex-rs/otel/src/provider.rs:488] 启用时先校验 span attributes(仅 trace)、tracestate 与 resource attributes,之后才安装 process-global 状态。[E: codex-rs/otel/src/provider.rs:270][E: codex-rs/otel/src/provider.rs:272][E: codex-rs/otel/src/provider.rs:273]

## OTLP helpers

`build_header_map` 会尝试把 string headers 转成 HTTP headers；无效 header name/value 不会返回 error，而是因为 `if let Ok(...)` 条件不满足而被跳过。[E: codex-rs/otel/src/otlp.rs:27][E: codex-rs/otel/src/otlp.rs:30][E: codex-rs/otel/src/otlp.rs:31][E: codex-rs/otel/src/otlp.rs:33][E: codex-rs/otel/src/otlp.rs:36]

gRPC TLS helper 解析 endpoint host、可读 CA certificate,并要求 client_certificate 与 client_private_key 同时存在。[E: codex-rs/otel/src/otlp.rs:39][E: codex-rs/otel/src/otlp.rs:64] OTLP HTTP 的 transport 安装集中在 `configure_http_exporter`：有 headers helper、gateway auth、managed network policy 或要求 async 时用 async client(managed 时绑定当前账号)，否则仅在有 TLS 时装 blocking client。[E: codex-rs/otel/src/otlp.rs:161][E: codex-rs/otel/src/otlp.rs:176][E: codex-rs/otel/src/otlp.rs:182][E: codex-rs/otel/src/otlp.rs:187][E: codex-rs/otel/src/otlp.rs:195] timeout 由 `resolve_otlp_timeout` 按 signal env、generic env、默认值回退；解析失败或负数视为未设置。[E: codex-rs/otel/src/otlp.rs:284][E: codex-rs/otel/src/otlp.rs:294]

trace HTTP exporter 在 `E::CONFIGURE_HTTP_CLIENT` 且当前 Tokio runtime 为 multi-thread 时走 async transport 和 `TokioBatchSpanProcessor`，否则走 `PreferBlocking` 与 `BatchSpanProcessor`；导出器统一包一层 `PolicyExporter`。[E: codex-rs/otel/src/provider.rs:688][E: codex-rs/otel/src/provider.rs:692][E: codex-rs/otel/src/provider.rs:694][E: codex-rs/otel/src/provider.rs:713][E: codex-rs/otel/src/provider.rs:722][E: codex-rs/otel/src/otlp.rs:99]

## OTEL trace WebSocket bridge

`codex-otel-trace-websocket` 的 `TraceWebSocket` 接收 loopback OTLP `/v1/traces` 并转发给 `ws://` client;落后的 client 会丢 batch。[E: codex-rs/otel-trace-websocket/src/lib.rs:40][E: codex-rs/otel-trace-websocket/src/lib.rs:71][E: codex-rs/otel-trace-websocket/src/lib.rs:172] `code-mode-host` 用 `--otel-trace-listen` 启动该 bridge,`--otel-trace-exporter` 与之互斥。[E: codex-rs/code-mode-host/src/main.rs:43][E: codex-rs/code-mode-host/src/main.rs:32][E: codex-rs/code-mode-host/src/main.rs:36]

## 设计动机与权衡

`OtelProvider` 用一个 object 持有 logger/tracer/metrics handles，并用 atomic gate 把显式 shutdown 绑定成一次性 teardown，减少 batch telemetry 丢失和重复关闭 exporter 的风险。[I][E: codex-rs/otel/src/provider.rs:75][E: codex-rs/otel/src/provider.rs:81][E: codex-rs/otel/src/provider.rs:110]

Statsig 被解析成 OTLP HTTP JSON，而不是独立 transport，说明 Codex 复用 OTEL exporter 管道上报 Statsig 后端。[I] 该结论由 `resolve_exporter` 的 Statsig branch 支撑。[E: codex-rs/otel/src/config.rs:24][E: codex-rs/otel/src/config.rs:31]

## Gotchas

- debug build 默认禁用 Statsig exporter；本地开发看到 no exporter 不代表 release 行为一致。[E: codex-rs/otel/src/config.rs:18][E: codex-rs/otel/src/config.rs:23][E: codex-rs/otel/src/config.rs:24][E: codex-rs/otel/src/config.rs:27]
- header parse 不会返回 config error；invalid header 会被 `build_header_map` 跳过。[E: codex-rs/otel/src/otlp.rs:30][E: codex-rs/otel/src/otlp.rs:31][E: codex-rs/otel/src/otlp.rs:33]
- `start_global_timer` 依赖已经安装的 global metrics client；没有 global metrics 时返回 `MetricsError::ExporterDisabled`。[E: codex-rs/otel/src/lib.rs:108][E: codex-rs/otel/src/lib.rs:109][E: codex-rs/otel/src/lib.rs:110]

## Sources

- `codex-rs/otel/src/lib.rs`
- `codex-rs/otel/src/config.rs`
- `codex-rs/otel/src/provider.rs`
- `codex-rs/otel/src/otlp.rs`
- `codex-rs/otel/src/trace_context.rs`
- `codex-rs/otel/src/metrics/config.rs`
- `codex-rs/otel/src/metrics/client.rs`
- `codex-rs/otel/src/metrics/names.rs`
- `codex-rs/otel/src/events/session_telemetry.rs`
- `codex-rs/ext/extension-api/src/capabilities/metrics.rs`
- `codex-rs/core/src/session/extension_metrics.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/otel-trace-websocket/src/lib.rs`
- `codex-rs/code-mode-host/src/main.rs`
- `codex-rs/otel/src/provider/exporters.rs`
- `codex-rs/otel/src/headers_helper.rs`

## 相关

- `subsys.platform.analytics`: analytics events 与 OTEL 指标/日志是不同管道。
- `subsys.platform.diagnostics`: process gauges 与 `server/diagnostics` 不经过 OTEL exporter。
- `config.storage-telemetry-misc`: OTEL config keys 的用户配置入口。
