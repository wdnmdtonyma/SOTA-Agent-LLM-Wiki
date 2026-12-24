---
id: subsys.providers.auth-layer
title: Provider auth layer
kind: subsystem
tier: T2
source: [codex-rs/codex-api/src/auth.rs, codex-rs/model-provider/src/auth.rs, codex-rs/model-provider/src/bearer_auth_provider.rs, codex-rs/model-provider/src/amazon_bedrock/auth.rs, codex-rs/workload-identity/src/lib.rs, codex-rs/workload-identity/src/exchange.rs, codex-rs/login/src/auth/workload_identity.rs, codex-rs/login/src/auth/manager.rs, codex-rs/model-provider/src/provider.rs, codex-rs/model-provider/src/combined_auth.rs, codex-rs/model-provider/src/gateway_auth.rs, codex-rs/model-provider/src/runtime_auth.rs, codex-rs/model-provider/src/client_auth.rs, codex-rs/workload-identity/src/assertion.rs]
symbols: [AuthProvider, SharedAuthProvider, AuthError, auth_header_telemetry, auth_manager_for_provider, resolve_provider_auth, auth_provider_from_auth, auth_provider_from_auth_manager, BearerAuthProvider, ResolvedProviderAuth, ProviderAuthContext, GatewayAuthManager, ClientAuth, AgentIdentityAuthProvider, HeaderAuthProvider, AuthManagerAuthProvider, BedrockSigV4AuthProvider, WorkloadIdentityConfig, WorkloadIdentityExchange, WorkloadIdentityExternalAuth]
related: [subsys.providers.overview, subsys.providers.provider-openai, subsys.providers.provider-bedrock, subsys.providers.http-client, subsys.config-auth.auth-flows]
evidence: explicit
status: verified
updated: c38deaad74
---

> Provider auth layer turns provider/login state into request mutation: generic providers usually attach header-only auth, AgentIdentity uses a signed authorization header, Amazon Bedrock can sign the prepared request with AWS SigV4, and gateway OAuth credentials can be composed on top。[E: codex-rs/codex-api/src/auth.rs:34][E: codex-rs/model-provider/src/auth.rs:183][E: codex-rs/model-provider/src/auth.rs:186][E: codex-rs/model-provider/src/auth.rs:369][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:319][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:327][E: codex-rs/model-provider/src/combined_auth.rs:22]

## 能回答的问题

- `AuthProvider` 的同步 header 接口与异步 refresh/签名接口怎样分工？
- Provider API key、experimental bearer token、CodexAuth token 的优先级是什么？
- ChatGPT account id 和 FedRAMP headers 从哪里来？
- command auth provider 如何影响 `AuthManager`？
- Bedrock SigV4 auth 为什么要 prepare body 后再签名？
- workload identity 怎样从 assertion file 换成 ChatGPT token？

## 职责边界

`codex-api::AuthProvider` is the endpoint auth abstraction; `model-provider` selects the concrete implementation from provider config, login state and (optionally) a selected runtime-agent credential; endpoint request construction and transport execution are outside this node。[E: codex-rs/codex-api/src/auth.rs:34][E: codex-rs/model-provider/src/provider.rs:551][E: codex-rs/model-provider/src/provider.rs:563][E: codex-rs/model-provider/src/runtime_auth.rs:25]

## 关键 crate/文件

- `codex-rs/codex-api/src/auth.rs`: AuthProvider trait, AuthError mapping, telemetry types。[E: codex-rs/codex-api/src/auth.rs:11][E: codex-rs/codex-api/src/auth.rs:34][E: codex-rs/codex-api/src/auth.rs:120]
- `codex-rs/model-provider/src/auth.rs`: auth manager selection, provider auth resolution, AgentIdentity/static-header/current-manager providers, `ResolvedProviderAuth` / `ProviderAuthContext`。[E: codex-rs/model-provider/src/auth.rs:41][E: codex-rs/model-provider/src/auth.rs:80][E: codex-rs/model-provider/src/auth.rs:213][E: codex-rs/model-provider/src/auth.rs:224][E: codex-rs/model-provider/src/auth.rs:550]
- 组合层：`combined_auth.rs`(主凭据 + gateway OAuth)、`gateway_auth.rs`(`GatewayAuthManager`)、`runtime_auth.rs`(runtime-agent 凭据选择)、`client_auth.rs`(长连接 client 固定凭据来源)。[E: codex-rs/model-provider/src/combined_auth.rs:53][E: codex-rs/model-provider/src/gateway_auth.rs:24][E: codex-rs/model-provider/src/runtime_auth.rs:37][E: codex-rs/model-provider/src/client_auth.rs:18]
- `codex-rs/model-provider/src/bearer_auth_provider.rs`: bearer/account/FedRAMP header injection。[E: codex-rs/model-provider/src/bearer_auth_provider.rs:9][E: codex-rs/model-provider/src/bearer_auth_provider.rs:34]
- `codex-rs/model-provider/src/amazon_bedrock/auth.rs`: Bedrock bearer shortcut and SigV4 auth provider。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:53][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:93][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:309]

## 数据模型

- `AuthError` has Build and Transient variants and converts Build to `TransportError::Build`，Transient to `TransportError::Network`。[E: codex-rs/codex-api/src/auth.rs:11][E: codex-rs/codex-api/src/auth.rs:15][E: codex-rs/codex-api/src/auth.rs:17][E: codex-rs/codex-api/src/auth.rs:24][E: codex-rs/codex-api/src/auth.rs:25]
- `AuthProvider` requires a **fallible** `add_auth_headers(&mut HeaderMap) -> Result<(), AuthError>`(需要异步工作的 provider 在此返回错误)；默认方法还有 `to_auth_headers`、`auth_header_telemetry`、`refresh_after_unauthorized`(显式 401 后是否可重试，默认 false)、异步 `apply_auth_headers`，以及默认调用它的 `apply_auth(Request)`。[E: codex-rs/codex-api/src/auth.rs:41][E: codex-rs/codex-api/src/auth.rs:44][E: codex-rs/codex-api/src/auth.rs:52][E: codex-rs/codex-api/src/auth.rs:66][E: codex-rs/codex-api/src/auth.rs:75][E: codex-rs/codex-api/src/auth.rs:93]
- `BearerAuthProvider` stores token、account_id、is_fedramp_account and adds Authorization/ChatGPT-Account-ID/X-OpenAI-Fedramp headers when present;`new(api_key)` 从 key 本身推断 FedRAMP。[E: codex-rs/model-provider/src/bearer_auth_provider.rs:10][E: codex-rs/model-provider/src/bearer_auth_provider.rs:11][E: codex-rs/model-provider/src/bearer_auth_provider.rs:12][E: codex-rs/model-provider/src/bearer_auth_provider.rs:17][E: codex-rs/model-provider/src/bearer_auth_provider.rs:39][E: codex-rs/model-provider/src/bearer_auth_provider.rs:44][E: codex-rs/model-provider/src/bearer_auth_provider.rs:47]
- `AgentIdentityAuthProvider` builds an authorization header from the agent identity record and also attaches ChatGPT account/FedRAMP headers。[E: codex-rs/model-provider/src/auth.rs:179][E: codex-rs/model-provider/src/auth.rs:186][E: codex-rs/model-provider/src/auth.rs:202][E: codex-rs/model-provider/src/auth.rs:206]
- `HeaderAuthProvider` extends a predefined `AuthHeaders` map verbatim;`AuthManagerAuthProvider` reads the current managed auth snapshot, refreshes via `AuthManager::auth()` in `apply_auth_headers`，and returns `AuthError::Transient` when identity no longer matches。ChatGPT 身份按 account id、user id、workspace membership 锚定；API workload identity 则按 auth owner 锚定。它还实现 `refresh_after_unauthorized`。[E: codex-rs/model-provider/src/auth.rs:219][E: codex-rs/model-provider/src/auth.rs:233][E: codex-rs/model-provider/src/auth.rs:244][E: codex-rs/model-provider/src/auth.rs:238][E: codex-rs/model-provider/src/auth.rs:258][E: codex-rs/model-provider/src/auth.rs:278]
- `AuthHeaderTelemetry` records whether Authorization is attached and its name;异步 provider 应覆盖 `auth_header_telemetry`，避免为遥测去解析凭据。[E: codex-rs/codex-api/src/auth.rs:120][E: codex-rs/codex-api/src/auth.rs:55][E: codex-rs/codex-api/src/auth.rs:52]

## 控制流

1. `auth_manager_for_provider`:provider 有 command `auth` 时，GCP provider 建带 `GOOGLE_APPLICATION_CREDENTIALS` 的 external-bearer manager;其它 provider 有 base manager 时用进程级共享的 command credentials,否则建 external-bearer-only manager;无 `auth` 时返回 base manager。[E: codex-rs/model-provider/src/auth.rs:342][E: codex-rs/model-provider/src/auth.rs:348][E: codex-rs/model-provider/src/auth.rs:352][E: codex-rs/model-provider/src/auth.rs:360][E: codex-rs/model-provider/src/auth.rs:365]
2. `resolve_provider_auth` first returns provider `env_key` / experimental bearer (`bearer_auth_for_provider`)；if the provider needs no OpenAI auth and has no `auth` block it returns unauthenticated; then it rejects `CodexAuth::BedrockApiKey`/`BedrockAccessKeys`；remaining CodexAuth goes through `auth_provider_from_auth`，else unauthenticated。`resolve_provider_auth_for_scope` 另处理 AgentIdentity 与 ChatGPT agent-identity bootstrap,bootstrap 不可用时本 session 回退到 bearer。[E: codex-rs/model-provider/src/auth.rs:369][E: codex-rs/model-provider/src/auth.rs:373][E: codex-rs/model-provider/src/auth.rs:377][E: codex-rs/model-provider/src/auth.rs:386][E: codex-rs/model-provider/src/auth.rs:396][E: codex-rs/model-provider/src/auth.rs:413][E: codex-rs/model-provider/src/auth.rs:432][E: codex-rs/model-provider/src/auth.rs:440]
3. `auth_provider_from_auth` maps AgentIdentity to its signed provider、Headers to `HeaderAuthProvider`，and maps API key、ChatGPT token variants、PersonalAccessToken to `BearerAuthProvider`。[E: codex-rs/model-provider/src/auth.rs:550][E: codex-rs/model-provider/src/auth.rs:555][E: codex-rs/model-provider/src/auth.rs:562]
4. `auth_provider_from_auth_manager` wraps a manager plus expected identity(API-key auth 时另记 auth owner)；requests see refreshed credentials for that identity, account/user/workspace switch 则请求失败，直到 account-scoped state 重建。[E: codex-rs/model-provider/src/auth.rs:575][E: codex-rs/model-provider/src/auth.rs:579][E: codex-rs/model-provider/src/auth.rs:248]
5. Bedrock `auth_source` / `resolve_auth_method` resolve command auth、`CredentialExport`(`aws.credential_export`)、configured AWS profile、managed/env bearer、env AWS credentials、AWS SDK;bearer methods yield `BearerAuthProvider`，SDK 类方法 yield `BedrockSigV4AuthProvider`。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:53][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:105][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:71][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:93][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:207][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:213]
6. Bedrock SigV4 `apply_auth` removes legacy snake_case headers on Mantle, prepares body for send, signs method/url/headers/body, replaces URL/headers/body with signed values, and disables request compression。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:319][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:292][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:324][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:327][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:339]

7. Workload identity 不是独立 provider auth 实现，而是 `AuthManager` 的 process-scoped external auth。`shared_from_auth_config` 路径调用 `WorkloadIdentityExternalAuth::from_process_config`；assertion 来源由 `OPENAI_IDENTITY_TOKEN_SOURCE` 选择(`file` 或 `spiffe`)，配置不完整或冲突时报错而不是回退。换出的主体可以是 ChatGPT 账号，也可以是 API 的 organization/project/service account。[E: codex-rs/login/src/auth/manager.rs:3644][E: codex-rs/login/src/auth/workload_identity.rs:436][E: codex-rs/login/src/auth/workload_identity.rs:182][E: codex-rs/login/src/auth/workload_identity.rs:170][E: codex-rs/login/src/auth/workload_identity.rs:312][E: codex-rs/login/src/auth/workload_identity.rs:318]

8. `codex-rs/workload-identity` crate 用 JWT bearer grant 把 assertion 换成短期 access token:assertion file 路径必须是绝对路径，大小 ≤16 KiB;token URL 只接受 HTTPS 或 loopback HTTP;refresh 提前量是 min(120s, lifetime/2)。ChatGPT 主体经 `CodexAuth::from_external_chatgpt_tokens` 进入 generic bearer path。[E: codex-rs/workload-identity/src/lib.rs:52][E: codex-rs/workload-identity/src/assertion.rs:8][E: codex-rs/workload-identity/src/exchange.rs:35][E: codex-rs/workload-identity/src/exchange.rs:297][E: codex-rs/workload-identity/src/exchange.rs:338][E: codex-rs/login/src/auth/workload_identity.rs:499]

## 设计动机与权衡

- `add_auth_headers` serves header-only auth and telemetry, while `apply_auth` / `apply_auth_headers` allow async refresh and request-body-aware auth such as SigV4;Bedrock overrides `apply_auth` and leaves `add_auth_headers` empty。[E: codex-rs/codex-api/src/auth.rs:41][E: codex-rs/codex-api/src/auth.rs:93][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:345][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:349][I]
- Bedrock removes snake_case legacy OpenAI compatibility headers before signing。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:292]

## gotcha

- The provider `api_key()?` branch wins over CodexAuth token: `resolve_provider_auth` returns `bearer_auth_for_provider` first, which has no account id; CodexAuth bearer conversion uses `auth.get_account_id()`。[E: codex-rs/model-provider/src/auth.rs:464][E: codex-rs/model-provider/src/auth.rs:467][E: codex-rs/model-provider/src/auth.rs:468][E: codex-rs/model-provider/src/auth.rs:564]
- Headers auth is not converted to `Authorization: Bearer ...`；its already-parsed map is extended into the request as-is。[E: codex-rs/model-provider/src/auth.rs:219]
- `auth_header_telemetry` reports only Authorization presence/name, not account id or FedRAMP headers;它现在返回 `Result`。[E: codex-rs/codex-api/src/auth.rs:125][E: codex-rs/codex-api/src/auth.rs:56]
- `AuthError::Transient` becomes `TransportError::Network`；retry behavior after this mapping is outside this node。[E: codex-rs/codex-api/src/auth.rs:25][I]

## Sources

- codex-rs/codex-api/src/auth.rs
- codex-rs/model-provider/src/auth.rs
- codex-rs/model-provider/src/bearer_auth_provider.rs
- codex-rs/model-provider/src/amazon_bedrock/auth.rs
- codex-rs/workload-identity/src/lib.rs
- codex-rs/workload-identity/src/exchange.rs
- codex-rs/login/src/auth/workload_identity.rs
- codex-rs/login/src/auth/manager.rs
- `codex-rs/model-provider/src/provider.rs`
- `codex-rs/model-provider/src/combined_auth.rs`
- `codex-rs/model-provider/src/gateway_auth.rs`
- `codex-rs/model-provider/src/runtime_auth.rs`
- `codex-rs/model-provider/src/client_auth.rs`
- `codex-rs/workload-identity/src/assertion.rs`

## 相关

- `subsys.providers.overview`
- `subsys.providers.provider-openai`
- `subsys.providers.provider-bedrock`
- `subsys.providers.http-client`
- `subsys.config-auth.auth-flows`：login policy 与 workload identity process-session 入口。
