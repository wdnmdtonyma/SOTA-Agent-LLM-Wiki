---
id: subsys.providers.overview
title: Provider overview
kind: subsystem
tier: T2
source: [codex-rs/model-provider/src/provider.rs, codex-rs/model-provider/src/auth.rs, codex-rs/model-provider-info/src/lib.rs, codex-rs/codex-api/src/provider.rs, codex-rs/model-provider/src/gcp/mod.rs, codex-rs/codex-client/src/provider.rs]
symbols: [ModelProvider, create_model_provider, ConfiguredModelProvider, GcpModelProvider, ModelProviderInfo, WireApi]
related: [subsys.providers.provider-openai, subsys.providers.provider-bedrock, subsys.providers.provider-oss, subsys.providers.auth-layer, subsys.providers.http-client, subsys.providers.responses-api, subsys.providers.model-catalog, config.model-provider]
evidence: explicit
status: verified
updated: c38deaad74
---

> Provider subsystem 把配置层的 `ModelProviderInfo` 转成 runtime `ModelProvider`，再转成 `codex_api::Provider` 和 `SharedAuthProvider`；wire API 目前只支持 Responses API。[E: codex-rs/model-provider-info/src/lib.rs:122][E: codex-rs/model-provider-info/src/lib.rs:125][E: codex-rs/model-provider/src/provider.rs:126][E: codex-rs/model-provider/src/provider.rs:449][E: codex-rs/model-provider/src/provider.rs:315]

## 能回答的问题

- built-in providers 有哪些，哪些能被用户配置覆盖？
- `ModelProviderInfo` 和 `codex_api::Provider` 分别表示什么？
- provider auth 是如何从 Codex login、env key、experimental bearer token、command auth 或 AWS SigV4 生成的？
- retry、headers、query params、timeout 如何进入 HTTP request？
- Amazon Bedrock 与 Google Cloud Vertex AI 为什么不是普通 configured provider?

## 职责边界

`model-provider-info` 是静态/配置层 registry,`model-provider` 是 runtime provider trait 和 auth selection;endpoint client 看到的 base URL、headers、query params、retry 和 stream idle timeout 类型现在定义在 `codex-client`，`codex-api` 只做 re-export 和 Azure 判定。本节点不展开 HTTP transport 和 model catalog。[E: codex-rs/model-provider-info/src/lib.rs:154][E: codex-rs/model-provider/src/provider.rs:126][E: codex-rs/codex-client/src/provider.rs:50][E: codex-rs/codex-client/src/provider.rs:23][E: codex-rs/codex-api/src/provider.rs:1][E: codex-rs/codex-api/src/provider.rs:5]

## 关键 crate/文件

- `codex-rs/model-provider-info/src/lib.rs`: `ModelProviderInfo` schema、built-ins、validation、provider-to-API conversion。[E: codex-rs/model-provider-info/src/lib.rs:154][E: codex-rs/model-provider-info/src/lib.rs:368][E: codex-rs/model-provider-info/src/lib.rs:490][E: codex-rs/model-provider-info/src/lib.rs:789]
- `codex-rs/model-provider/src/provider.rs`: `ModelProvider` trait、runtime provider creation、Bedrock / GCP 分支。[E: codex-rs/model-provider/src/provider.rs:126][E: codex-rs/model-provider/src/provider.rs:449][E: codex-rs/model-provider/src/provider.rs:471][E: codex-rs/model-provider/src/provider.rs:474]
- `codex-rs/model-provider/src/gcp/mod.rs`: Vertex AI 的 OpenAI-compatible routing、command-backed credentials 与支持的模型能力。[E: codex-rs/model-provider/src/gcp/mod.rs:37][E: codex-rs/model-provider/src/gcp/mod.rs:201]
- `codex-rs/model-provider/src/auth.rs`: non-Bedrock provider auth manager 和 auth provider selection。[E: codex-rs/model-provider/src/auth.rs:342][E: codex-rs/model-provider/src/auth.rs:369]
- `codex-rs/codex-client/src/provider.rs`: endpoint-level `Provider` 和 `RetryConfig`(`codex-api/src/provider.rs` re-export)。[E: codex-rs/codex-client/src/provider.rs:23][E: codex-rs/codex-client/src/provider.rs:50][E: codex-rs/codex-api/src/provider.rs:2]

## 数据模型

- `ModelProvider` trait 暴露 `info()`、`auth_manager()`、`runtime_auth()`、`gateway_auth_manager()`、`auth()`、未授权恢复、`api_provider()`、`api_auth()` / `request_auth()` 以及一组 `models_manager*` 构造器。[E: codex-rs/model-provider/src/provider.rs:126][E: codex-rs/model-provider/src/provider.rs:128][E: codex-rs/model-provider/src/provider.rs:178][E: codex-rs/model-provider/src/provider.rs:181][E: codex-rs/model-provider/src/provider.rs:187][E: codex-rs/model-provider/src/provider.rs:208][E: codex-rs/model-provider/src/provider.rs:226][E: codex-rs/model-provider/src/provider.rs:315][E: codex-rs/model-provider/src/provider.rs:348][E: codex-rs/model-provider/src/provider.rs:368]
- `ModelProviderInfo` 包含 name、base_url、model_catalog_url、usage_url、env_key、experimental_bearer_token、auth、`gateway_oauth`、aws、GCP 的 project_id/location/credential_file、wire_api、capabilities、query_params、headers、retry/timeouts、requires_openai_auth、supports_websockets、supports_standalone_web_search、include_internal_metadata。[E: codex-rs/model-provider-info/src/lib.rs:154][E: codex-rs/model-provider-info/src/lib.rs:172][E: codex-rs/model-provider-info/src/lib.rs:176][E: codex-rs/model-provider-info/src/lib.rs:178][E: codex-rs/model-provider-info/src/lib.rs:192][E: codex-rs/model-provider-info/src/lib.rs:194][E: codex-rs/model-provider-info/src/lib.rs:197][E: codex-rs/model-provider-info/src/lib.rs:203][E: codex-rs/model-provider-info/src/lib.rs:206][E: codex-rs/model-provider-info/src/lib.rs:209][E: codex-rs/model-provider-info/src/lib.rs:240][E: codex-rs/model-provider-info/src/lib.rs:243][E: codex-rs/model-provider-info/src/lib.rs:248]
- `WireApi` 只有 `Responses` variant，且 default 是 `Responses`；deserialization 对 legacy `chat` 给出 removed error。[E: codex-rs/model-provider-info/src/lib.rs:122][E: codex-rs/model-provider-info/src/lib.rs:125][E: codex-rs/model-provider-info/src/lib.rs:115][E: codex-rs/model-provider-info/src/lib.rs:145]
- `codex_api::Provider`(即 `codex_client::Provider`)是 HTTP endpoint 形态，保存 name、base_url、query_params、headers、retry、stream_idle_timeout,并能为 path 拼 URL。[E: codex-rs/codex-client/src/provider.rs:50][E: codex-rs/codex-client/src/provider.rs:51][E: codex-rs/codex-client/src/provider.rs:52][E: codex-rs/codex-client/src/provider.rs:53][E: codex-rs/codex-client/src/provider.rs:54][E: codex-rs/codex-client/src/provider.rs:55][E: codex-rs/codex-client/src/provider.rs:56]

## 控制流

1. `create_model_provider` 按 `is_amazon_bedrock()`(含 Mantle 与 Runtime)构造 `AmazonBedrockModelProvider`，按 `is_gcp()` 构造 `GcpModelProvider`，其余构造 `ConfiguredModelProvider`，后者绑定 `auth_manager_for_provider`、在 `gateway_oauth` 存在时 eagerly 建 `GatewayAuthManager`，并可带 runtime-agent auth。[E: codex-rs/model-provider/src/provider.rs:466][E: codex-rs/model-provider/src/provider.rs:472][E: codex-rs/model-provider/src/provider.rs:475][E: codex-rs/model-provider/src/provider.rs:501][E: codex-rs/model-provider/src/provider.rs:508][E: codex-rs/model-provider-info/src/lib.rs:753][E: codex-rs/model-provider-info/src/lib.rs:762]
2. `ConfiguredModelProvider::auth()` 读取 `AuthManager` 的 Codex auth；没有 auth manager 时返回 `None`。[E: codex-rs/model-provider/src/provider.rs:647][E: codex-rs/model-provider/src/provider.rs:649][E: codex-rs/model-provider/src/provider.rs:651]
3. `ModelProviderInfo::validate` 禁止 AWS provider 同时配置 websocket、env_key、experimental bearer、command auth 或 requires_openai_auth,`aws.credential_export` 与 `aws.profile` 互斥；command auth 也不能与 env_key/experimental bearer/requires_openai_auth 同用；`usage_url` 只允许自定义 provider。[E: codex-rs/model-provider-info/src/lib.rs:368][E: codex-rs/model-provider-info/src/lib.rs:386][E: codex-rs/model-provider-info/src/lib.rs:391][E: codex-rs/model-provider-info/src/lib.rs:413][E: codex-rs/model-provider-info/src/lib.rs:453][E: codex-rs/model-provider-info/src/lib.rs:375]
4. `to_api_provider` 在 auth mode 为 `Chatgpt | ChatgptAuthTokens | Headers | AgentIdentity | PersonalAccessToken` 且无 base_url override 时用 `CHATGPT_CODEX_BASE_URL`，否则 `https://api.openai.com/v1`；配置了 base_url 则用配置值。managed residency requirement 存在时还会加 residency header。[E: codex-rs/model-provider-info/src/lib.rs:490][E: codex-rs/model-provider-info/src/lib.rs:501][E: codex-rs/model-provider-info/src/lib.rs:503][E: codex-rs/model-provider-info/src/lib.rs:508][E: codex-rs/model-provider-info/src/lib.rs:511]
5. retry config 里 `request_max_retries` 进入 `max_attempts`，base_delay 200ms,retry_429 false,retry_5xx true,retry_transport true。[E: codex-rs/model-provider-info/src/lib.rs:518][E: codex-rs/model-provider-info/src/lib.rs:519][E: codex-rs/model-provider-info/src/lib.rs:520][E: codex-rs/model-provider-info/src/lib.rs:521][E: codex-rs/model-provider-info/src/lib.rs:522]
6. `build_header_map` 先插入静态 HTTP headers,再从 env_http_headers 读取非空环境变量。[E: codex-rs/model-provider-info/src/lib.rs:460][E: codex-rs/model-provider-info/src/lib.rs:464][E: codex-rs/model-provider-info/src/lib.rs:474]
7. `built_in_model_providers` 返回 OpenAI、Amazon Bedrock、GCP、Amazon Bedrock Runtime、Ollama、LM Studio。`merge_configured_model_providers` 对两个 Bedrock id 只接受 `base_url`、command `auth`、`http_headers`、`aws` 覆盖；GCP 只接受 `base_url`、`auth`、`http_headers`、`project_id`、`location`、`credential_file`；`openai` 只接受限于 ChatGPT host 的 `model_catalog_url`；其它 id 仅在不存在时插入。[E: codex-rs/model-provider-info/src/lib.rs:789][E: codex-rs/model-provider-info/src/lib.rs:804][E: codex-rs/model-provider-info/src/lib.rs:829][E: codex-rs/model-provider-info/src/lib.rs:850][E: codex-rs/model-provider-info/src/lib.rs:859][E: codex-rs/model-provider-info/src/lib.rs:889][E: codex-rs/model-provider-info/src/lib.rs:881]

8. `models_manager_without_cache` 用于不写盘的 hosted caller:configured provider 走 `ModelCatalogSettings::default()`(保留远端发现、无 cache)，配置了 `model_catalog_url` 时只用 provider catalog。[E: codex-rs/model-provider/src/provider.rs:793][E: codex-rs/model-provider/src/provider.rs:797][E: codex-rs/model-provider/src/provider.rs:787][E: codex-rs/model-provider/src/provider.rs:788]

## 设计动机与权衡

- provider registry 层把 wire API 收敛到 Responses,对 legacy `chat` 直接报 removed。[E: codex-rs/model-provider-info/src/lib.rs:122][E: codex-rs/model-provider-info/src/lib.rs:115][I]
- Bedrock 与 GCP 作为 special-case runtime provider 存在，各自管理 routing 与凭据。[E: codex-rs/model-provider/src/provider.rs:471][E: codex-rs/model-provider/src/provider.rs:474][I]
- built-in providers 默认不被 user config 整体覆盖，只开放上述按 id 限定的字段；这让 built-ins 的默认 URL/auth 行为稳定。[E: codex-rs/model-provider-info/src/lib.rs:881][I]

## gotcha

- `api_key()` 只读取 `env_key` 指定的环境变量；变量缺失或为空会带上 `env_key_instructions` 形成 `EnvVarError`。[E: codex-rs/model-provider-info/src/lib.rs:543][E: codex-rs/model-provider-info/src/lib.rs:546][E: codex-rs/model-provider-info/src/lib.rs:550]
- effective retry caps 使用 `min(100)`；配置很大的 retry 数会被截断到 100。[E: codex-rs/model-provider-info/src/lib.rs:84][E: codex-rs/model-provider-info/src/lib.rs:562][E: codex-rs/model-provider-info/src/lib.rs:565][E: codex-rs/model-provider-info/src/lib.rs:569][E: codex-rs/model-provider-info/src/lib.rs:572]
- `supports_websockets` 是 provider info 字段，AWS validation 禁止它与 aws auth 同时启用。[E: codex-rs/model-provider-info/src/lib.rs:240][E: codex-rs/model-provider-info/src/lib.rs:386]
- 默认 memory extraction/consolidation models 是 `gpt-6-luna` 与 `gpt-6.1-terra`；API key auth 时 approval review 默认模型为 `gpt-5.6-luna`，否则 `codex-auto-review`。provider 可经 trait methods 覆盖。[E: codex-rs/model-provider/src/provider.rs:107][E: codex-rs/model-provider/src/provider.rs:111][E: codex-rs/model-provider/src/provider.rs:99][E: codex-rs/model-provider/src/provider.rs:101][E: codex-rs/model-provider/src/provider.rs:156][E: codex-rs/model-provider/src/provider.rs:163]

## Sources

- codex-rs/model-provider/src/provider.rs
- codex-rs/model-provider/src/auth.rs
- codex-rs/model-provider-info/src/lib.rs
- codex-rs/codex-api/src/provider.rs

## 相关

- `subsys.providers.provider-openai`
- `subsys.providers.provider-bedrock`
- `subsys.providers.provider-oss`
- `subsys.providers.auth-layer`
- `subsys.providers.http-client`
- `subsys.providers.responses-api`
- `subsys.providers.model-catalog`
- `config.model-provider`
