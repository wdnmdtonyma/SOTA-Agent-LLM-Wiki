---
id: subsys.providers.provider-openai
title: OpenAI provider
kind: subsystem
tier: T2
source: [codex-rs/model-provider-info/src/lib.rs, codex-rs/model-provider/src/auth.rs, codex-rs/model-provider/src/bearer_auth_provider.rs]
symbols: [create_openai_provider, OPENAI_PROVIDER_ID]
related: [subsys.providers.overview, subsys.providers.auth-layer, subsys.providers.responses-api, subsys.providers.model-catalog]
evidence: explicit
status: verified
updated: f8cc658d46
---

> OpenAI built-in provider 的 provider id/name 是 `openai`/`OpenAI`，wire API 是 Responses，默认 base URL 会按 ChatGPT-family auth mode 切到 ChatGPT backend，否则使用 public OpenAI API。[E: codex-rs/model-provider-info/src/lib.rs:86][E: codex-rs/model-provider-info/src/lib.rs:88][E: codex-rs/model-provider-info/src/lib.rs:589][E: codex-rs/model-provider-info/src/lib.rs:591][E: codex-rs/model-provider-info/src/lib.rs:601][E: codex-rs/model-provider-info/src/lib.rs:490][E: codex-rs/model-provider-info/src/lib.rs:494][E: codex-rs/model-provider-info/src/lib.rs:501][E: codex-rs/model-provider-info/src/lib.rs:503]

## 能回答的问题

- OpenAI provider 默认 base URL 怎么选？
- OpenAI provider 为什么 `requires_openai_auth = true`？
- OpenAI-Organization 和 OpenAI-Project header 从哪里来？
- OpenAI provider 与 Azure/custom OpenAI-compatible provider 的边界是什么？
- OpenAI provider 是否支持 websockets？

## 职责边界

本节点只描述 built-in OpenAI provider 的 provider-info/auth 行为；Responses request payload、SSE event parsing 和 HTTP retry 分别由 `subsys.providers.responses-api`、`subsys.providers.sse-streaming`、`subsys.providers.retry-errors` 覆盖。[I]

## 关键 crate/文件

- `codex-rs/model-provider-info/src/lib.rs`: OpenAI constants、provider construction、default URL/auth/websocket fields、API provider conversion。[E: codex-rs/model-provider-info/src/lib.rs:86][E: codex-rs/model-provider-info/src/lib.rs:88][E: codex-rs/model-provider-info/src/lib.rs:589][E: codex-rs/model-provider-info/src/lib.rs:628][E: codex-rs/model-provider-info/src/lib.rs:490]
- `codex-rs/model-provider/src/auth.rs`: 从 env_key、experimental bearer、Codex auth/agent identity 中选择 `SharedAuthProvider`。[E: codex-rs/model-provider-info/src/lib.rs:543][E: codex-rs/model-provider/src/auth.rs:369][E: codex-rs/model-provider/src/auth.rs:464][E: codex-rs/model-provider/src/auth.rs:550]
- `codex-rs/model-provider/src/bearer_auth_provider.rs`: Authorization、ChatGPT account、FedRAMP headers。[E: codex-rs/model-provider/src/bearer_auth_provider.rs:34]

## 数据模型

- `create_openai_provider` 创建 name 为 `OpenAI`、base_url 来自参数、wire API 为 Responses 的 `ModelProviderInfo`。[E: codex-rs/model-provider-info/src/lib.rs:589][E: codex-rs/model-provider-info/src/lib.rs:591]
- OpenAI provider static headers 包含 `version`；env headers 映射 `OPENAI_ORGANIZATION` 到 `OpenAI-Organization`，`OPENAI_PROJECT` 到 `OpenAI-Project`。[E: codex-rs/model-provider-info/src/lib.rs:604][E: codex-rs/model-provider-info/src/lib.rs:612][E: codex-rs/model-provider-info/src/lib.rs:616]
- OpenAI provider 设置 `requires_openai_auth = true`、`supports_websockets = true`、`supports_standalone_web_search = true`、`include_internal_metadata = true`。[E: codex-rs/model-provider-info/src/lib.rs:627][E: codex-rs/model-provider-info/src/lib.rs:628][E: codex-rs/model-provider-info/src/lib.rs:629][E: codex-rs/model-provider-info/src/lib.rs:634]
- `BearerAuthProvider` 的 token、account_id、is_fedramp_account 分别写成 Authorization、ChatGPT-Account-ID、X-OpenAI-Fedramp。[E: codex-rs/model-provider/src/bearer_auth_provider.rs:10][E: codex-rs/model-provider/src/bearer_auth_provider.rs:11][E: codex-rs/model-provider/src/bearer_auth_provider.rs:12][E: codex-rs/model-provider/src/bearer_auth_provider.rs:39][E: codex-rs/model-provider/src/bearer_auth_provider.rs:44][E: codex-rs/model-provider/src/bearer_auth_provider.rs:47]

## 控制流

1. built-in registry 把 OpenAI provider 插入 `OPENAI_PROVIDER_ID` key；该 id 是 `openai`。[E: codex-rs/model-provider-info/src/lib.rs:88][E: codex-rs/model-provider-info/src/lib.rs:789][E: codex-rs/model-provider-info/src/lib.rs:802]
2. `to_api_provider` 在 auth mode 是 `Chatgpt`、`ChatgptAuthTokens`、`Headers`、`AgentIdentity` 或 `PersonalAccessToken` 且没有 base_url override 时使用 `https://chatgpt.com/backend-api/codex`。[E: codex-rs/model-provider-info/src/lib.rs:490][E: codex-rs/model-provider-info/src/lib.rs:494][E: codex-rs/model-provider-info/src/lib.rs:501]
3. `to_api_provider` 在 auth mode 不匹配 ChatGPT-family 且没有 base_url override 时使用 `https://api.openai.com/v1`；如果 provider info 配置了 base_url，则配置值覆盖默认 URL。[E: codex-rs/model-provider-info/src/lib.rs:503][E: codex-rs/model-provider-info/src/lib.rs:505][E: codex-rs/model-provider-info/src/lib.rs:508]
4. `resolve_provider_auth` 优先使用 provider `env_key` API key,其次 experimental bearer token;否则把 `CodexAuth` 转成对应 auth provider:`AgentIdentity` 走签名 provider,`Headers` 原样扩展，API key/ChatGPT/PAT 走 bearer provider。[E: codex-rs/model-provider/src/auth.rs:369][E: codex-rs/model-provider/src/auth.rs:464][E: codex-rs/model-provider/src/auth.rs:550][E: codex-rs/model-provider/src/auth.rs:555]
5. `BearerAuthProvider::add_auth_headers` 写 `Authorization: Bearer ...`、`ChatGPT-Account-ID`，FedRAMP 时写 `X-OpenAI-Fedramp: true`(API key 的 FedRAMP 由 key 本身推断)。[E: codex-rs/model-provider/src/bearer_auth_provider.rs:35][E: codex-rs/model-provider/src/bearer_auth_provider.rs:37][E: codex-rs/model-provider/src/bearer_auth_provider.rs:44][E: codex-rs/model-provider/src/bearer_auth_provider.rs:47][E: codex-rs/model-provider/src/bearer_auth_provider.rs:17]

## 设计动机与权衡

- auth path 支持 public API key、experimental bearer token、static Headers、AgentIdentity 和 ChatGPT/PAT bearer;URL 选择依赖 `auth_mode`，headers 由 concrete auth provider 决定。[E: codex-rs/model-provider/src/auth.rs:464][E: codex-rs/model-provider/src/auth.rs:550][E: codex-rs/model-provider-info/src/lib.rs:490]
- OpenAI provider 设置 `supports_websockets = true`；GCP 与 OSS provider infos 为 `false`。[E: codex-rs/model-provider-info/src/lib.rs:628][E: codex-rs/model-provider-info/src/lib.rs:713][E: codex-rs/model-provider-info/src/lib.rs:970]
- OpenAI Organization/Project 走 env header map;`to_api_provider` 调用 `build_header_map` 写入 `ApiProvider`。[E: codex-rs/model-provider-info/src/lib.rs:608][E: codex-rs/model-provider-info/src/lib.rs:460][E: codex-rs/model-provider-info/src/lib.rs:510]

## gotcha

- `OpenAI` provider 的 default base URL 不是单个固定 URL；它取决于 `AuthMode::Chatgpt | ChatgptAuthTokens | Headers | AgentIdentity | PersonalAccessToken` 和 base_url override。[E: codex-rs/model-provider-info/src/lib.rs:490][E: codex-rs/model-provider-info/src/lib.rs:494][E: codex-rs/model-provider-info/src/lib.rs:501][E: codex-rs/model-provider-info/src/lib.rs:503][E: codex-rs/model-provider-info/src/lib.rs:508]
- OpenAI built-in default static header 是 `version`；OSS constructor 的 `http_headers` 为 `None`，不会继承它。[E: codex-rs/model-provider-info/src/lib.rs:604][E: codex-rs/model-provider-info/src/lib.rs:949]
- `is_openai()` 只检查 provider name 是否等于 `OpenAI`；name 不同但 base_url 指向 OpenAI-compatible endpoint 的 provider 不会被当作 OpenAI。[E: codex-rs/model-provider-info/src/lib.rs:730]

## Sources

- codex-rs/model-provider-info/src/lib.rs
- codex-rs/model-provider/src/auth.rs
- codex-rs/model-provider/src/bearer_auth_provider.rs

## 相关

- `subsys.providers.overview`
- `subsys.providers.auth-layer`
- `subsys.providers.responses-api`
- `subsys.providers.model-catalog`
