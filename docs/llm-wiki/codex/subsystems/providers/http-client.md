---
id: subsys.providers.http-client
title: HTTP client、proxy route 与 redirect
kind: subsystem
tier: T2
source: [codex-rs/http-client/src/client.rs, codex-rs/http-client/src/client_builder.rs, codex-rs/http-client/src/outbound_proxy.rs, codex-rs/http-client/src/route_aware_client_pool.rs, codex-rs/http-client/src/route_aware_redirect.rs, codex-rs/http-client/src/tls_backend_fallback.rs, codex-rs/http-client/src/request.rs, codex-rs/http-client/src/transport.rs, codex-rs/core/src/config/mod.rs, codex-rs/features/src/lib.rs, codex-rs/codex-api/src/files.rs, codex-rs/core/src/mcp_openai_file.rs, codex-rs/core/src/state/service.rs, codex-rs/core/src/session/session.rs, codex-rs/codex-client/src/retry.rs, codex-rs/backend-client/src/client.rs, codex-rs/http-client/src/network_policy.rs]
symbols: [HttpClient, HttpClientBuilder, HttpClientFactory, OutboundProxyPolicy, OutboundProxyRoute, ClientRouteClass, RouteAwareClientPool, RouteAwareRequestBuilder, RouteAwareRequestError, upload_openai_file, HttpTransport, with_tls_backend_fallback, should_retry_with_rustls]
related: [subsys.providers.overview, subsys.providers.responses-api, subsys.providers.retry-errors, subsys.providers.auth-layer, subsys.platform.network-proxy, subsys.core.code-mode-runtime]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex-http-client` 不再只有一个默认 reqwest wrapper。应用先解析 `OutboundProxyPolicy`，固定目标可由 `HttpClientFactory` 构建 client；目标或 redirect 会变化的调用方必须走 `RouteAwareClientPool`，让每个 URL/hop 都按自己的 system/PAC/env route 选择或复用 transport client。

## 分层

| 层 | 职责 |
|---|---|
| `HttpClient` | reqwest wrapper、trace header 与可关闭的 request diagnostics;产品调用方应由 factory/pool 获得实例。[E: codex-rs/http-client/src/client.rs:24][E: codex-rs/http-client/src/client.rs:183] |
| `HttpClientBuilder` | TLS、redirect、timeout、UA 等构造选项，并针对已解析 route 构造 client。[E: codex-rs/http-client/src/client_builder.rs:37][E: codex-rs/http-client/src/client_builder.rs:262] |
| `HttpClientFactory` | 保存一次解析出的 outbound proxy policy，并可附加 ChatGPT cookie store（含 PSP cookie）。[E: codex-rs/http-client/src/outbound_proxy.rs:168][E: codex-rs/http-client/src/outbound_proxy.rs:321] |
| `RouteAwareClientPool` | 按 `OutboundProxyRoute` 缓存最多 16 个 client；每个 request URL 与每个 redirect hop 独立解析 route。[E: codex-rs/http-client/src/route_aware_client_pool.rs:60] |
| `HttpTransport` / retry | 通用 prepared request 的 execute/stream boundary 与 codex-client 的重试策略；不负责 provider auth 或 route policy。[E: codex-rs/http-client/src/transport.rs:39][E: codex-rs/codex-client/src/retry.rs:9] |

`default_client.rs` 已被重构为 `client.rs`；继续引用旧文件会把普通 wrapper 和新 route policy 混成一个层次。[I]

## Proxy policy

`proxy_resolution_url` 把 `wss://`/`ws://` 改写成 `https://`/`http://` 再解析 proxy，使 WebSocket 与 HTTP 能复用平台 PAC/system proxy 规则；system resolution 不可用时，显式 environment 设置优先，最后 direct。[E: codex-rs/http-client/src/outbound_proxy.rs:488][E: codex-rs/http-client/src/outbound_proxy.rs:490]

route class 让 builder 区分一般 product traffic 与本地/internal exceptions;直接构造 client 的 `build_direct*` 是少数显式边界，不应被概括成全局绕过策略。[E: codex-rs/http-client/src/outbound_proxy.rs:48][E: codex-rs/http-client/src/client_builder.rs:223][E: codex-rs/http-client/src/client_builder.rs:307][I]

system-proxy resolution 另有独立的 URL decision cache,不等于 pool 的 16-route client cache。key 是 URL-specific SHA-256,不保存 raw URL;Direct/Proxy 缓存 60 秒，Unavailable 缓存 5 秒，容量最多 256,过期时清理、满时逐出最早到期项，cache miss 在 mutex 内 single-flight。[E: codex-rs/http-client/src/outbound_proxy.rs:30][E: codex-rs/http-client/src/outbound_proxy.rs:31][E: codex-rs/http-client/src/outbound_proxy.rs:32][E: codex-rs/http-client/src/outbound_proxy.rs:619][E: codex-rs/http-client/src/outbound_proxy.rs:714][E: codex-rs/http-client/src/outbound_proxy.rs:746]

## Route-aware request 与 redirect

pool 在发送前解析当前 URL，按 resolved route 复用/新建 client；route cache 满 `MAX_CACHED_ROUTES`（16）项时逐出一个已有 route。[E: codex-rs/http-client/src/route_aware_client_pool.rs:32][E: codex-rs/http-client/src/route_aware_client_pool.rs:499][E: codex-rs/http-client/src/route_aware_client_pool.rs:602][E: codex-rs/http-client/src/route_aware_client_pool.rs:605]

只要 builder 允许 redirect,且满足以下任一条件:policy 为 `RespectSystemProxy`、network policy 为 managed、factory 开启 sensitive-header protection、或启用了 rustls fallback,pool 就关闭 reqwest 自动 redirect,对 valid、可 replay 的 redirect 逐 hop 手工执行：[E: codex-rs/http-client/src/route_aware_client_pool.rs:615][E: codex-rs/http-client/src/route_aware_client_pool.rs:618][E: codex-rs/http-client/src/route_aware_client_pool.rs:619][E: codex-rs/http-client/src/route_aware_client_pool.rs:218][E: codex-rs/http-client/src/route_aware_client_pool.rs:621]

1. 为 redirect target 重新解析 route；
2. route 改变时移除 `Proxy-Authorization`；
3. 跨 origin 清理 sensitive headers，并按规则设置 Referer；
4. 拒绝非 HTTP(S) target，限制 redirect 次数；
5. 一个 request timeout deadline 覆盖 route resolution、建连、所有 hops 与最终响应。[E: codex-rs/http-client/src/route_aware_client_pool/execution.rs:91][E: codex-rs/http-client/src/route_aware_client_pool/execution.rs:131]

若 `Location` 缺失/invalid，或 307/308 等保留 body 的 redirect 无法 `try_clone()` 原请求，`redirect_request` 返回 `None`，pool 会把原 redirect response 交给 caller，而不是强行继续下一 hop。[E: codex-rs/http-client/src/route_aware_redirect.rs:45][E: codex-rs/http-client/src/route_aware_redirect.rs:50][E: codex-rs/http-client/src/route_aware_redirect.rs:94]

这意味着“同一次逻辑请求”不等于“固定使用初始 proxy”：redirect 目标可命中另一条 PAC/system route，但总 timeout budget 不重置。[I]

## Application network policy

`HttpClientFactory` 现在带 `NetworkPolicy`(默认 `unmanaged`)。它是应用级目的地检查与撤销机制：`DestinationPolicy::Restricted` 只放行列出 host 的 HTTPS/WSS;发布端是 `NetworkPolicyController`，每个请求持有 permit,失效后旧请求不能继续保持授权，拒绝以可区分的 `NetworkPolicyDenied` 返回。`with_account_binding` 可把 pool 绑定到账号代次。[E: codex-rs/http-client/src/network_policy.rs:19][E: codex-rs/http-client/src/network_policy.rs:32][E: codex-rs/http-client/src/network_policy.rs:43][E: codex-rs/http-client/src/network_policy.rs:113][E: codex-rs/http-client/src/network_policy.rs:337][E: codex-rs/http-client/src/outbound_proxy.rs:293][E: codex-rs/http-client/src/outbound_proxy.rs:276][E: codex-rs/http-client/src/route_aware_client_pool.rs:354][E: codex-rs/http-client/src/route_aware_client_pool/execution.rs:68][E: codex-rs/core/src/config/mod.rs:2091]

同一 crate 还新增了 ChatGPT routing affinity(连接级 routing cookie,不跨原 endpoint 转发)、Windows proxy CONNECT 407 认证、native root 读取合并，以及 OpenAI API URL 分类。[E: codex-rs/http-client/src/chatgpt_routing_affinity.rs:23][E: codex-rs/http-client/src/windows_proxy_auth.rs:82][E: codex-rs/http-client/src/native_roots.rs:85][E: codex-rs/http-client/src/openai_endpoints.rs:12]

## Request body、transport 与 retry

通用 `Request` 仍可在发送前把 JSON 序列化/可选 zstd 压缩成可复用 bytes；raw body 不能请求该 compression。prepared clone 让 retry 与 request-signing 看见相同 bytes。[E: codex-rs/http-client/src/request.rs:167][E: codex-rs/http-client/src/request.rs:208][E: codex-rs/http-client/src/request.rs:218][E: codex-rs/http-client/src/request.rs:238]

`RouteAwareRequestBuilder::body_stream` 把 `TryStream` 包装成 reqwest streaming body,同时把底层 URL 留在 shared route-aware boundary 内；`RouteAwareRequestError` 暴露 timeout/connect/body/request 分类，并允许对含签名凭据的 URL 调用 `without_url()` 后再记录或向上返回。[E: codex-rs/http-client/src/route_aware_client_pool.rs:174][E: codex-rs/http-client/src/route_aware_client_pool.rs:178][E: codex-rs/http-client/src/route_aware_client_pool.rs:186][E: codex-rs/http-client/src/route_aware_client_pool.rs:190][E: codex-rs/http-client/src/route_aware_client_pool.rs:204]

`HttpTransport` 将非 success status、timeout、network 与 build error 映射为 transport error；`codex-client` 的 `RetryPolicy` 再按 429、5xx、transport flags 与 attempt budget 决定是否重试。[E: codex-rs/http-client/src/transport.rs:39][E: codex-rs/http-client/src/transport.rs:53][E: codex-rs/codex-client/src/retry.rs:10][E: codex-rs/codex-client/src/retry.rs:33]

## OpenAI file upload consumer

MCP Apps 的 `openai/fileParams` 路径使用 session-owned、关闭 request logging 的 `RouteAwareClientPool`；该 pool 跨 turn 复用。默认保留 transport-default route 的 legacy custom-CA fallback;当 `RuntimeAgentInstances` 启用且 base URL 是 OpenAI API 时,改为带 sensitive-header protection 的 pool 且不挂该 fallback。[E: codex-rs/core/src/session/session.rs:1962][E: codex-rs/core/src/session/session.rs:2184][E: codex-rs/core/src/session/session.rs:2192][E: codex-rs/core/src/state/service.rs:70][E: codex-rs/core/src/session/session.rs:2176][E: codex-rs/core/src/session/session.rs:2181][E: codex-rs/core/src/mcp_openai_file.rs:32]

`upload_openai_file` 是三阶段协议：先对 OpenAI `/files` 创建上传，再以 streaming body `PUT` 到服务端返回的 blob URL,最后轮询 `/files/{id}/uploaded` 完成 finalize。blob transport failure 只记录 host/request IDs/分类与耗时，向上错误会移除可能含凭据的完整 URL。[E: codex-rs/codex-api/src/files.rs:132][E: codex-rs/codex-api/src/files.rs:154][E: codex-rs/codex-api/src/files.rs:248][E: codex-rs/codex-api/src/files.rs:230][E: codex-rs/codex-api/src/files.rs:286][E: codex-rs/codex-api/src/files.rs:374]

legacy custom-CA fallback 不是 system-proxy route 的通用兜底：只有显式 opt-in pool 且 outbound policy 为 `ReqwestDefault` 时，custom CA 构建失败才回退 system roots；`RespectSystemProxy` 仍按 resolved route 构建并传播错误。fallback 本身发出 log-only warning event。[E: codex-rs/http-client/src/route_aware_client_pool.rs:391]

## TLS backend fallback 与 PSP routing

`RouteAwareClientPool::with_tls_backend_fallback` 打开 per-origin rustls 回退：Native TLS 仍是默认；只有 recognized connection-time protocol negotiation failure 才会为该 HTTPS origin + outbound route 记住 rustls client，最多缓存 16 个 destination。[E: codex-rs/http-client/src/tls_backend_fallback.rs:15][E: codex-rs/http-client/src/route_aware_client_pool.rs:370][E: codex-rs/http-client/src/tls_backend_fallback.rs:104]

`should_retry_with_rustls` 要求 `is_connect()`、非 timeout，并识别 macOS “bad protocol version”、Linux “tlsv1 alert protocol version”、Windows Schannel `0x80090302`；证书/hostname/过期类错误不会回退。[E: codex-rs/http-client/src/tls_backend_fallback.rs:104][E: codex-rs/http-client/src/tls_backend_fallback.rs:132][E: codex-rs/http-client/src/tls_backend_fallback.rs:134][E: codex-rs/http-client/src/tls_backend_fallback.rs:136]

成功回退后 pool 记录 `codex.http_client.tls_backend_fallback` 并复用该 route 的 rustls client；其它 destination 仍用 transport-default backend。[E: codex-rs/http-client/src/route_aware_client_pool/execution.rs:301][E: codex-rs/http-client/src/route_aware_client_pool.rs:370]

`Feature::Psp`（key `psp`，UnderDevelopment，默认关）让 `Config::http_client_factory()` 给 factory 加上 `oai-chat-psp=true` cookie；只有打开该 feature 的 ChatGPT cookie-store clients 才会带这条 PSP routing cookie。[E: codex-rs/features/src/lib.rs:2151][E: codex-rs/core/src/config/mod.rs:2102][E: codex-rs/core/src/config/mod.rs:2103]

`Feature::SystemProxyFallback`（key `system_proxy_fallback`，Stable，默认开）只在 **未** `respect_system_proxy` 时给 factory `with_system_proxy_fallback()`。`allows_system_proxy_fallback()` 还要求 policy 是 `ReqwestDefault`；它只允许 bootstrap 可 replay 请求失败后经 system proxy 重试，不改变普通 HTTP 的 destination routing。[E: codex-rs/features/src/lib.rs:2034][E: codex-rs/core/src/config/mod.rs:2100][E: codex-rs/http-client/src/outbound_proxy.rs:310][E: codex-rs/http-client/src/outbound_proxy.rs:315][E: codex-rs/http-client/src/outbound_proxy.rs:316]

delegated/local MCP HTTP 与部分 CLI MCP login 路径显式调用 `with_tls_backend_fallback()`，因此这些任意目标请求保留 rustls 协议协商回退，而不是只给固定 OpenAI endpoint 用。[E: codex-rs/codex-mcp/src/runtime.rs:1378][E: codex-rs/cli/src/mcp_cmd.rs:385]

## 边界与不确定性

- system proxy 支持受 feature/platform 与 application-resolved policy 控制；存在代码路径不代表所有构建默认启用。[U]
- PAC resolver 返回 ordered candidates 时，当前 policy 只折叠为一条 route;该 route 连接失败不会继续尝试后续 proxy 或 `DIRECT` candidate。[E: codex-rs/http-client/src/outbound_proxy.rs:838]
- route-aware pool 解决的是 destination→transport route 一致性，不替代 network sandbox/proxy 的 allow/deny/ask policy。[I]
- backend-client 仍有自己的 typed API/path/auth layer；本节点不把它等同于 provider generic transport。[E: codex-rs/backend-client/src/client.rs:191][I]

## Sources

- `codex-rs/http-client/src/client.rs`
- `codex-rs/http-client/src/client_builder.rs`
- `codex-rs/http-client/src/outbound_proxy.rs`
- `codex-rs/http-client/src/route_aware_client_pool.rs`
- `codex-rs/http-client/src/route_aware_redirect.rs`
- `codex-rs/http-client/src/tls_backend_fallback.rs`
- `codex-rs/http-client/src/request.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/http-client/src/transport.rs`
- `codex-rs/codex-api/src/files.rs`
- `codex-rs/core/src/mcp_openai_file.rs`
- `codex-rs/core/src/state/service.rs`
- `codex-rs/core/src/session/session.rs`
- `codex-rs/codex-client/src/retry.rs`
- `codex-rs/backend-client/src/client.rs`
- `codex-rs/http-client/src/network_policy.rs`

## 相关

- [Network proxy](../platform/network-proxy.md)
- [Code Mode runtime](../core/code-mode-runtime.md)
- [Provider overview](overview.md)
