---
id: subsys.providers.provider-bedrock
title: Amazon Bedrock provider
kind: subsystem
tier: T2
source: [codex-rs/model-provider-info/src/lib.rs, codex-rs/model-provider/src/provider.rs, codex-rs/model-provider/src/amazon_bedrock/mod.rs, codex-rs/model-provider/src/amazon_bedrock/auth.rs, codex-rs/model-provider/src/amazon_bedrock/mantle.rs, codex-rs/model-provider/src/amazon_bedrock/runtime.rs, codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs, codex-rs/model-provider/src/amazon_bedrock/catalog.rs, codex-rs/aws-auth/src/lib.rs, codex-rs/aws-auth/src/config.rs, codex-rs/aws-auth/src/signing.rs]
symbols: [AmazonBedrockModelProvider, create_amazon_bedrock_provider, create_amazon_bedrock_runtime_provider, BedrockEndpoint, static_runtime_model_catalog, resolve_auth_method, runtime_base_url, base_url, AwsAuthContext, AwsAuthConfig, sign_request]
related: [subsys.providers.overview, subsys.providers.auth-layer, subsys.providers.retry-errors, config.model-provider]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Amazon Bedrock provider 是专用 runtime provider：provider info 携带 AWS auth config，runtime 按 region 生成 Bedrock Mantle 或 Runtime OpenAI-compatible base URL，并在 `auth_source` 里按 command auth、`credential_export`、configured AWS profile、Codex-managed Bedrock API key / access keys、`AWS_BEARER_TOKEN_BEDROCK`、env AWS credentials、AWS SDK/SigV4 的顺序选择认证方式。[E: codex-rs/model-provider-info/src/lib.rs:254][E: codex-rs/model-provider/src/provider.rs:471][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:184][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:53][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:60][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:93]

## 能回答的问题

- Bedrock provider 的 base URL 为什么由 region 生成？
- `AWS_BEARER_TOKEN_BEDROCK` 和 AWS SDK credentials 谁优先？
- SigV4 签名前为什么移除 legacy `session_id` header？
- Bedrock provider config 允许覆盖哪些字段？
- 哪些 Bedrock Mantle regions 被源码接受？
- Amazon Bedrock Runtime catalog 为什么把 global 模型排在 US cross-region 前面？

## 职责边界

Bedrock provider 处理 Amazon Bedrock Mantle 与 Runtime 两条 OpenAI-compatible Responses endpoint。它不走 generic `ConfiguredModelProvider`；`auth_manager()` 只在 command / managed API key / managed access keys 路径返回 manager，env bearer 与 AWS SDK/SigV4 不暴露它。Provider info validation 也不允许 generic env_key/command auth/requires_openai_auth 与 aws config 同时存在。[E: codex-rs/model-provider/src/provider.rs:471][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:75][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:311][E: codex-rs/model-provider-info/src/lib.rs:368][E: codex-rs/model-provider-info/src/lib.rs:386][E: codex-rs/model-provider-info/src/lib.rs:391]

## 关键 crate/文件

- `codex-rs/model-provider-info/src/lib.rs`: Bedrock provider default info、validation、configured override merge。[E: codex-rs/model-provider-info/src/lib.rs:91][E: codex-rs/model-provider-info/src/lib.rs:638][E: codex-rs/model-provider-info/src/lib.rs:368][E: codex-rs/model-provider-info/src/lib.rs:829][E: codex-rs/model-provider-info/src/lib.rs:340]
- `codex-rs/model-provider/src/amazon_bedrock/mod.rs`: `AmazonBedrockModelProvider` trait impl、managed auth gating、runtime base URL/auth resolution。[E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:75][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:139][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:184][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:190][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:201]
- `codex-rs/model-provider/src/amazon_bedrock/auth.rs`: managed/env bearer-vs-SigV4 auth method、legacy header removal、AuthProvider impl。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:53][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:93][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:292][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:319]
- `codex-rs/aws-auth/src/lib.rs`: AWS auth context、request-to-sign model、retryability classification。[E: codex-rs/aws-auth/src/lib.rs:22][E: codex-rs/aws-auth/src/lib.rs:107][E: codex-rs/aws-auth/src/lib.rs:172][E: codex-rs/aws-auth/src/lib.rs:281]

## 数据模型

- `create_amazon_bedrock_provider` sets name `Amazon Bedrock`，built-in `base_url` 为 `None`，让 runtime 按 region 派生 endpoint；`create_amazon_bedrock_runtime_provider` 复用同一构造再改名为 `Amazon Bedrock Runtime` 并清掉 Mantle client-agent header。[E: codex-rs/model-provider-info/src/lib.rs:638][E: codex-rs/model-provider-info/src/lib.rs:646][E: codex-rs/model-provider-info/src/lib.rs:682][E: codex-rs/model-provider-info/src/lib.rs:686]
- `ModelProviderAwsAuthInfo` 包含 optional profile、region、credential_export 和 auth_refresh;env bearer path 的 region 取自 configured region、`AWS_REGION` 或 `AWS_DEFAULT_REGION`。[E: codex-rs/model-provider-info/src/lib.rs:254][E: codex-rs/model-provider-info/src/lib.rs:256][E: codex-rs/model-provider-info/src/lib.rs:258][E: codex-rs/model-provider-info/src/lib.rs:260][E: codex-rs/model-provider-info/src/lib.rs:262][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:253]
- `AwsAuthConfig` 包含 profile、region、service；Bedrock Mantle service name 是 `bedrock-mantle`。[E: codex-rs/aws-auth/src/lib.rs:22][E: codex-rs/aws-auth/src/lib.rs:23][E: codex-rs/aws-auth/src/lib.rs:24][E: codex-rs/aws-auth/src/lib.rs:25][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:11]
- `AwsRequestToSign` 包含 method、url、headers、body；`AwsSignedRequest` 返回 signed url 和 headers。[E: codex-rs/aws-auth/src/lib.rs:107][E: codex-rs/aws-auth/src/lib.rs:108][E: codex-rs/aws-auth/src/lib.rs:109][E: codex-rs/aws-auth/src/lib.rs:110][E: codex-rs/aws-auth/src/lib.rs:111][E: codex-rs/aws-auth/src/lib.rs:116][E: codex-rs/aws-auth/src/lib.rs:117][E: codex-rs/aws-auth/src/lib.rs:118]

## 控制流

1. `create_model_provider` 发现 `is_amazon_bedrock()` 后构造 `AmazonBedrockModelProvider`；该 helper 同时匹配 Mantle `Amazon Bedrock` 与 Runtime `Amazon Bedrock Runtime`，二者都不走 `ConfiguredModelProvider`。[E: codex-rs/model-provider/src/provider.rs:449][E: codex-rs/model-provider/src/provider.rs:471][E: codex-rs/model-provider-info/src/lib.rs:753]
2. `AmazonBedrockModelProvider::api_provider` clone provider info，把 base URL 设置为 `runtime_base_url()`，再调用 `to_api_provider(None)`；`runtime_base_url` 优先返回 configured override，没有 override 才解析 managed/env/AWS auth 所对应的 region。[E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:184][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:186][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:187][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:190][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:191]
3. Mantle `base_url` 接受 `BEDROCK_MANTLE_SUPPORTED_REGIONS` 以及 GovCloud(`us-gov-east-1`、`us-gov-west-1`)region,否则 fatal error;URL 形状是 `https://bedrock-mantle.{region}.api.aws/openai/v1`。[E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:12][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:26][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:45][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:54][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:56][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:58]
4. `auth_source` 先匹配 command auth，再 `credential_export`，然后 configured AWS profile，再匹配 managed Bedrock API key / access keys，然后 `AWS_BEARER_TOKEN_BEDROCK`、env AWS credentials，最后 AWS SDK。`resolve_auth_method` 把该 source 具体化成 bearer 或 SigV4。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:53][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:58][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:60][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:66][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:72][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:82][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:93]
5. managed/env bearer paths return `BearerAuthProvider`; AWS SDK path returns `BedrockSigV4AuthProvider`。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:206][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:207][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:212][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:213]
6. SigV4 provider 的 `apply_auth` 在 Mantle endpoint 上移除 snake_case legacy headers，prepare body，调用 `AwsAuthContext::sign`，再把 signed url/headers/body 写回 request，并禁用 request compression。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:319][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:321][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:292][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:324][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:326]
7. `AwsAuthContext::load` 通过 AWS SDK config 解析 credentials provider 和 region;`AwsAuthContext::sign` 再取 credentials 并调用 `signing::sign_request`。`aws.auth_refresh` 配置且走 AWS SDK auth 时，provider 还持有凭据刷新恢复逻辑。[E: codex-rs/aws-auth/src/lib.rs:173][E: codex-rs/aws-auth/src/lib.rs:246][E: codex-rs/aws-auth/src/lib.rs:277][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:106]
8. `sign_request` 将 headers/body 构造成 AWS SigV4 `SignableRequest`，设置 region/service/time，签名后把 instructions apply 到 HTTP request headers。[E: codex-rs/aws-auth/src/signing.rs:17][E: codex-rs/aws-auth/src/signing.rs:24][E: codex-rs/aws-auth/src/signing.rs:34][E: codex-rs/aws-auth/src/signing.rs:38][E: codex-rs/aws-auth/src/signing.rs:45][E: codex-rs/aws-auth/src/signing.rs:46][E: codex-rs/aws-auth/src/signing.rs:47][E: codex-rs/aws-auth/src/signing.rs:51][E: codex-rs/aws-auth/src/signing.rs:62]
9. `merge_configured_model_providers` 对 Bedrock 只接受 `base_url`、command `auth`、`http_headers` 和 `aws`(profile/region/credential_export/auth_refresh)，其它非默认字段报错；command-auth path 走 configured provider auth,非 command-auth path 才走 Bedrock bearer/SigV4 resolution。[E: codex-rs/model-provider-info/src/lib.rs:829][E: codex-rs/model-provider-info/src/lib.rs:859][E: codex-rs/model-provider-info/src/lib.rs:869][E: codex-rs/model-provider-info/src/lib.rs:340][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:58]

10. Account state no longer exposes an AWS-vs-Codex credential-source enum；`ProviderAccount::AmazonBedrock` 只报告 `uses_codex_managed_credentials` boolean，command auth 与 AWS SDK/env bearer 都是 false。[E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:399][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:401]

11. `AmazonBedrockModelProvider::new` 按 `is_amazon_bedrock_runtime()` 选择 `BedrockEndpoint::Runtime` 或 `Mantle`。Runtime 默认 base URL 是 `https://bedrock-runtime.{region}.amazonaws.com/openai/v1`，Mantle 仍用 `bedrock-mantle.{region}.api.aws`。[E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:80][E: codex-rs/model-provider/src/amazon_bedrock/runtime.rs:21][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:202]

12. `default_model_catalog` 按 Mantle vs Runtime 分支。Mantle 的 `static_model_catalog()` 含 GPT-6.x、GPT-5.6 和 GPT-5.5(GPT-5.4 已不在)。Runtime 的 `static_runtime_model_catalog()` 从中过滤出 GPT-5.6 Sol/Terra/Luna 与各 GPT-6.x(不含 5.5)，按 `global.`(priority 0)、`us.`(priority 1)展开，并设 `use_responses_lite`，因此 picker 优先 global models。[E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:249][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:270][E: codex-rs/model-provider/src/amazon_bedrock/catalog.rs:38][E: codex-rs/model-provider/src/amazon_bedrock/catalog.rs:36][E: codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs:21][E: codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs:18][E: codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs:26][E: codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs:35][E: codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs:49]

## 设计动机与权衡

- `session_id`、`thread_id`、`future_identity_header` 被 header-removal helper 移除，`x-client-request-id` 保留；测试直接覆盖这些 header 行为。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:292][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:299][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:588]
- AWS credential provider timeout/provider error 被标记 retryable，配置/签名类错误不 retry；`aws_auth_error_to_auth_error` 把 retryable AWS auth error 映射为 `AuthError::Transient`，否则映射为 `AuthError::Build`。[E: codex-rs/aws-auth/src/lib.rs:281][E: codex-rs/aws-auth/src/lib.rs:295][E: codex-rs/aws-auth/src/lib.rs:302][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:273][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:285][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:288]
- env bearer token path requires a region from config, `AWS_REGION`, or `AWS_DEFAULT_REGION`; managed bearer token auth carries its own region, and AWS SDK auth uses the SDK-resolved context region。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:139][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:147][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:253]

## gotcha

- Codex-managed Bedrock API key / access keys take precedence over env bearer and AWS SDK auth, but lose to command auth and a configured AWS profile; `AWS_BEARER_TOKEN_BEDROCK` takes precedence over AWS SDK credentials only when those earlier sources are absent。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:58][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:72][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:82][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:89]
- `region_from_config` 会 trim region 并丢弃空字符串；空白 region 等价于未配置。[E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:36][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:39][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:40][E: codex-rs/model-provider/src/amazon_bedrock/mantle.rs:41]
- Bedrock provider validation 禁止 aws 与 websocket、command auth、env_key、experimental bearer、requires_openai_auth 组合；不要按 generic OpenAI-compatible provider 方式配置 Bedrock。[E: codex-rs/model-provider-info/src/lib.rs:386][E: codex-rs/model-provider-info/src/lib.rs:391][E: codex-rs/model-provider-info/src/lib.rs:397][E: codex-rs/model-provider-info/src/lib.rs:400][E: codex-rs/model-provider-info/src/lib.rs:340]

## Sources

- codex-rs/model-provider-info/src/lib.rs
- codex-rs/model-provider/src/provider.rs
- codex-rs/model-provider/src/amazon_bedrock/mod.rs
- codex-rs/model-provider/src/amazon_bedrock/auth.rs
- codex-rs/model-provider/src/amazon_bedrock/mantle.rs
- codex-rs/model-provider/src/amazon_bedrock/runtime.rs
- codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs
- codex-rs/model-provider/src/amazon_bedrock/catalog.rs
- codex-rs/aws-auth/src/lib.rs
- codex-rs/aws-auth/src/config.rs
- codex-rs/aws-auth/src/signing.rs

## 相关

- `subsys.providers.overview`
- `subsys.providers.auth-layer`
- `subsys.providers.retry-errors`
- `config.model-provider`
