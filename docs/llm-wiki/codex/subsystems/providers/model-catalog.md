---
id: subsys.providers.model-catalog
title: Model catalog
kind: subsystem
tier: T2
source: [codex-rs/models-manager/src/manager.rs, codex-rs/models-manager/src/catalog.rs, codex-rs/models-manager/src/cache.rs, codex-rs/models-manager/src/model_info.rs, codex-rs/models-manager/src/config.rs, codex-rs/models-manager/src/lib.rs, codex-rs/models-manager/models.json, codex-rs/model-provider/src/provider.rs, codex-rs/model-provider/src/amazon_bedrock/mod.rs, codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs, codex-rs/model-provider/src/models_endpoint.rs, codex-rs/codex-api/src/endpoint/models.rs, codex-rs/core/src/config/mod.rs, codex-rs/core/src/thread_manager.rs, codex-rs/features/src/lib.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/config/src/config_toml.rs, codex-rs/model-provider/src/catalog_factory.rs]
symbols: [ModelsManager, ModelsEndpointClient, OpenAiModelsManager, StaticModelsManager, RefreshStrategy, ModelsCacheManager, ModelsCache, ModelsManagerConfig, ModelMessages, ModelTokenBudgetConfig, CollaborationModeMessages, bundled_models_response, model_info_from_slug, with_config_overrides, strip_personality_section, ModelsClient, OpenAiModelsEndpoint]
related: [subsys.providers.overview, subsys.providers.provider-openai, subsys.providers.responses-api, subsys.providers.auth-layer, subsys.core.token-budget, command.model-mode, config.model-provider]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Model catalog subsystem is split between an in-process manager and a provider-owned `/models` endpoint: `OpenAiModelsManager` seeds from bundled `models.json`，may refresh/cache remote models, and builds picker-ready `ModelPreset`s;`StaticModelsManager` serves an authoritative catalog supplied by config or by a provider override such as Bedrock。[E: codex-rs/models-manager/src/manager.rs:60][E: codex-rs/models-manager/src/manager.rs:140][E: codex-rs/models-manager/src/manager.rs:316][E: codex-rs/models-manager/src/manager.rs:463][E: codex-rs/models-manager/src/manager.rs:476][E: codex-rs/model-provider/src/provider.rs:765][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:428]

## 能回答的问题

- bundled `models.json`、`model_catalog_json` 和 provider-specific static catalogs 分别如何进入 `ModelsManager`?
- refresh strategies InMemory/Online/Offline/OnlineIfUncached 分别做什么?
- `/models` refresh 何时被允许，何时只读 cache?
- models cache 文件路径、TTL、client version 和 ETag 如何工作?
- model picker presets、默认模型和 unknown slug fallback metadata 如何生成?

## 职责边界

`models-manager` owns refresh policy, cache behavior, picker filtering, default selection, and model metadata overrides。Provider/auth/transport details are behind `ModelsEndpointClient`；the OpenAI-compatible implementation in `model-provider/src/models_endpoint.rs` uses `codex-api::ModelsClient`。`catalog_factory.rs` 让 host 按 thread 所选 provider 和凭据构造 catalog,同时保留 host 的 cache 策略。[E: codex-rs/models-manager/src/manager.rs:60][E: codex-rs/model-provider/src/models_endpoint.rs:192][E: codex-rs/model-provider/src/models_endpoint.rs:295][E: codex-rs/model-provider/src/catalog_factory.rs:12]

## 关键 crate/文件

- `codex-rs/models-manager/src/manager.rs`: `ModelsEndpointClient`，`ModelsManager`，refresh strategies, cache application, static/openai manager implementations, model lookup, preset build。[E: codex-rs/models-manager/src/manager.rs:60][E: codex-rs/models-manager/src/manager.rs:186][E: codex-rs/models-manager/src/manager.rs:423][E: codex-rs/models-manager/src/manager.rs:1496]
- `codex-rs/models-manager/src/catalog.rs`: `CatalogSelection`、`SelectedCatalog`、`CatalogState`（含 `denied_identity`、`initialized`、`generation`）与 `CatalogModel`/`ModelOrigin` re-export。[E: codex-rs/models-manager/src/catalog.rs:14][E: codex-rs/models-manager/src/catalog.rs:21][E: codex-rs/models-manager/src/catalog.rs:28][E: codex-rs/models-manager/src/catalog.rs:33]
- `codex-rs/model-provider/src/provider.rs`: `ConfiguredModelProvider::models_manager_with_settings` chooses `StaticModelsManager` when config supplies a catalog and an endpoint-backed `OpenAiModelsManager` otherwise。[E: codex-rs/model-provider/src/provider.rs:765][E: codex-rs/model-provider/src/provider.rs:770][E: codex-rs/model-provider/src/provider.rs:774][E: codex-rs/model-provider/src/provider.rs:778]
- `codex-rs/model-provider/src/amazon_bedrock/mod.rs`: Bedrock 返回 `StaticModelsManager`；config catalog 优先，否则 Mantle 用 `static_model_catalog`，Runtime 用 `static_runtime_model_catalog`。[E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:249][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:267][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:270][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:438]
- `codex-rs/model-provider/src/models_endpoint.rs`: `OpenAiModelsEndpoint` resolves auth, builds `ModelsClient`，and bounds the refresh with a 5s timeout。[E: codex-rs/model-provider/src/models_endpoint.rs:52][E: codex-rs/model-provider/src/models_endpoint.rs:192][E: codex-rs/model-provider/src/models_endpoint.rs:295]
- `codex-rs/models-manager/src/cache.rs`: 可替换的 `ModelsCache` trait 与默认磁盘实现:load、freshness、store、TTL renewal、schema。[E: codex-rs/models-manager/src/cache.rs:32][E: codex-rs/models-manager/src/cache.rs:88][E: codex-rs/models-manager/src/cache.rs:200][E: codex-rs/models-manager/src/cache.rs:224]
- `codex-rs/models-manager/src/model_info.rs`: config overrides and fallback model metadata for unknown slugs。[E: codex-rs/models-manager/src/model_info.rs:20][E: codex-rs/models-manager/src/model_info.rs:100]

## 数据模型

- `ModelsEndpointClient` exposes identity、command-auth / Codex-backend 判断、API-key 与 gateway catalog 支持、originator 变体，以及 `list_models(client_version, HttpClientFactory)`；caller-provided factory 携带 outbound-proxy policy 穿过 refresh 边界。[E: codex-rs/models-manager/src/manager.rs:62][E: codex-rs/models-manager/src/manager.rs:74][E: codex-rs/models-manager/src/manager.rs:82][E: codex-rs/models-manager/src/manager.rs:85][E: codex-rs/models-manager/src/manager.rs:98][E: codex-rs/models-manager/src/manager.rs:109][E: codex-rs/models-manager/src/manager.rs:119]
- `RefreshStrategy` has `InMemory`、`Online`、`Offline` 和 `OnlineIfUncached`。[E: codex-rs/models-manager/src/manager.rs:140][E: codex-rs/models-manager/src/manager.rs:142][E: codex-rs/models-manager/src/manager.rs:144][E: codex-rs/models-manager/src/manager.rs:146][E: codex-rs/models-manager/src/manager.rs:148]
- `OpenAiModelsManager` 持有 catalog state、`catalog_updates` 与 `list_updates` 两个 watch channel、`ModelCatalogSettings`(cache 与 live feature 开关)、endpoint client、catalog source、optional `AuthManager` 以及按 originator 划分的子 manager;`new` 用磁盘 cache,`new_without_cache` 关闭持久化，`new_with_cache` 接受调用方 cache,`with_provider_catalog` 清掉 bundled seed、只用 provider 显式 catalog。`ModelsManager::model_list_updates(&self) -> Option<watch::Receiver<bool>>` 在 provider 响应、cache 加载、访问被拒或 `api_key_discovery_disabled()` 时置为 `true`（唤醒 picker/watcher），而 `model_catalog_updates` 只在确认过的 provider 响应或失效时触发。[E: codex-rs/models-manager/src/manager.rs:202][E: codex-rs/models-manager/src/manager.rs:209][E: codex-rs/models-manager/src/manager.rs:463][E: codex-rs/models-manager/src/manager.rs:464][E: codex-rs/models-manager/src/manager.rs:466][E: codex-rs/models-manager/src/manager.rs:467][E: codex-rs/models-manager/src/manager.rs:471][E: codex-rs/models-manager/src/manager.rs:497][E: codex-rs/models-manager/src/manager.rs:512][E: codex-rs/models-manager/src/manager.rs:553][E: codex-rs/models-manager/src/manager.rs:1007][E: codex-rs/models-manager/src/manager.rs:1111][E: codex-rs/models-manager/src/manager.rs:1112][E: codex-rs/models-manager/src/manager.rs:1171][E: codex-rs/models-manager/src/manager.rs:1254]
- `StaticModelsManager` stores a fixed `Vec<ModelInfo>` from a supplied `ModelsResponse` 及其 `ModelOrigin`，never refreshes remotely。[E: codex-rs/models-manager/src/manager.rs:476][E: codex-rs/models-manager/src/manager.rs:479]
- `ModelsCacheEntry` stores `fetched_at`，optional `etag`、`client_version`、`identity` 和 `models`；没有 identity 的 legacy entry 视为 cache miss,过期按 TTL 判断。[E: codex-rs/models-manager/src/cache.rs:88][E: codex-rs/models-manager/src/cache.rs:104][E: codex-rs/models-manager/src/cache.rs:114]
- `ModelsManagerConfig` carries context window、auto-compact、tool-output limit、base instructions、optional `Personality` 与 optional full model catalog。`Config::to_models_manager_config` 直接拷贝 `self.personality`；`Feature::Personality` 现在是 `Removed`，不是这个 struct 的开关。[E: codex-rs/models-manager/src/config.rs:5][E: codex-rs/models-manager/src/config.rs:10][E: codex-rs/core/src/config/mod.rs:2038][E: codex-rs/core/src/config/mod.rs:2049][E: codex-rs/features/src/lib.rs:3012]
- `ModelMessages` 除 instruction template 外携带多种 model-owned messages(async compaction 框架、persistent turn/cost budget、apps/plugins 措辞、content-filter guidance、permission 与 token-budget 等)。[E: codex-rs/protocol/src/openai_models.rs:647][E: codex-rs/protocol/src/openai_models.rs:651][E: codex-rs/protocol/src/openai_models.rs:654][E: codex-rs/protocol/src/openai_models.rs:660][E: codex-rs/protocol/src/openai_models.rs:667][E: codex-rs/protocol/src/openai_models.rs:674]
- `Feature::ApiKeyModelDiscovery`(key `api_key_model_discovery`)现在是 **Stable、默认开**,控制 OpenAI API key 会话的 remote `/models` discovery;static catalog 忽略该设置。[E: codex-rs/features/src/lib.rs:1954][E: codex-rs/features/src/lib.rs:1956][E: codex-rs/core/src/thread_manager.rs:1465][E: codex-rs/models-manager/src/manager.rs:1185]

## 控制流

1. Core config loads `model_catalog_json` into a `ModelsResponse` and passes it through `Config::to_models_manager_config`。[E: codex-rs/core/src/config/mod.rs:1191][E: codex-rs/core/src/config/mod.rs:2038]
2. `ConfiguredModelProvider` returns `StaticModelsManager` for a supplied config catalog; otherwise it constructs `OpenAiModelsEndpoint` and wraps it in `OpenAiModelsManager`。[E: codex-rs/model-provider/src/provider.rs:765][E: codex-rs/model-provider/src/provider.rs:770][E: codex-rs/model-provider/src/provider.rs:778]
3. `AmazonBedrockModelProvider::models_manager` bypasses `/models` refresh and returns `StaticModelsManager` for either a config-supplied catalog or `default_model_catalog()`。[E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:249][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:428][E: codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs:21]
4. `ModelsManager::list_models` 取 raw catalog 后调用 `build_available_models`，按 priority 排序、转 preset、按 auth mode 过滤并按 picker visibility 标记默认值。[E: codex-rs/models-manager/src/manager.rs:250][E: codex-rs/models-manager/src/manager.rs:270][E: codex-rs/models-manager/src/manager.rs:316]
5. refresh 经 `load_catalog` 进行；`Initialize` 模式在 snapshot 已就绪时直接保留，显式 `Refresh` 按各自策略执行。[E: codex-rs/models-manager/src/manager.rs:170][E: codex-rs/models-manager/src/manager.rs:982][E: codex-rs/models-manager/src/manager.rs:996][E: codex-rs/models-manager/src/manager.rs:1014]
6. 只有 gateway catalog、Codex backend、command auth 或 API-key discovery session 之一成立时才会联网刷新；`supports_api_key_discovery()` 要求 endpoint `supports_api_key_models()`、没有 command auth、且使用 API key auth。[E: codex-rs/models-manager/src/manager.rs:1200][E: codex-rs/models-manager/src/manager.rs:1201][E: codex-rs/models-manager/src/manager.rs:1178][E: codex-rs/model-provider/src/models_endpoint.rs:403]
7. API-key auth 下若 endpoint 不支持或 feature 关闭，`load_catalog` 返回 `Disabled`，连 cache load 也不做。[E: codex-rs/models-manager/src/manager.rs:1185][E: codex-rs/models-manager/src/manager.rs:1008]
8. InMemory 只返回当前 snapshot;Offline 只读 cache;Initialize/OnlineIfUncached 先读 cache,miss 再拉取；Online 总是拉取。不满足刷新条件时 Initialize/Offline/OnlineIfUncached 仍尝试读 cache。[E: codex-rs/models-manager/src/manager.rs:1032][E: codex-rs/models-manager/src/manager.rs:1033][E: codex-rs/models-manager/src/manager.rs:1045][E: codex-rs/models-manager/src/manager.rs:1016]
9. Remote fetch 用 whole client version 和 factory 调 endpoint;失败时，对 provider-scoped catalog 的 401/403 或凭据被拒会记录 `CatalogState.denied_identity`（可选 gateway discovery 被拒时清掉 `entry.identity` 以回退 bundled 模型，同时靠 `denied_identity` 跳过该身份的陈旧磁盘 cache）、清空 catalog 并失效 cache entry;成功且 identity 未变才应用并持久化。[E: codex-rs/models-manager/src/catalog.rs:33][E: codex-rs/models-manager/src/manager.rs:1052][E: codex-rs/models-manager/src/manager.rs:1077][E: codex-rs/models-manager/src/manager.rs:1084][E: codex-rs/models-manager/src/manager.rs:1090][E: codex-rs/models-manager/src/manager.rs:1098][E: codex-rs/models-manager/src/manager.rs:1105][E: codex-rs/models-manager/src/manager.rs:1267][E: codex-rs/models-manager/src/manager.rs:1300]
10. `OpenAiModelsEndpoint::list_models` resolves provider auth, creates `ModelsClient`，and applies a 5s refresh timeout。[E: codex-rs/model-provider/src/models_endpoint.rs:192][E: codex-rs/model-provider/src/models_endpoint.rs:295][E: codex-rs/model-provider/src/models_endpoint.rs:52]
11. `ModelsClient::list_models` executes `GET models` with a `client_version` query parameter and reads the ETag header。[E: codex-rs/codex-api/src/endpoint/models.rs:34][E: codex-rs/codex-api/src/endpoint/models.rs:37][E: codex-rs/codex-api/src/endpoint/models.rs:70][E: codex-rs/codex-api/src/endpoint/models.rs:12]
12. Remote list 只有在含至少一个 listed model,且当前是 ChatGPT account auth 或 API-key discovery session 时才作为唯一来源；否则与 fallback(bundled)models 合并。[E: codex-rs/models-manager/src/manager.rs:1208][E: codex-rs/models-manager/src/manager.rs:1223][E: codex-rs/models-manager/src/manager.rs:1231][E: codex-rs/models-manager/src/manager.rs:406]
13. Model metadata lookup 先 longest-prefix,再一层 namespaced suffix,否则 `model_info_from_slug`，随后应用 config overrides。[E: codex-rs/models-manager/src/manager.rs:1451][E: codex-rs/models-manager/src/manager.rs:1469][E: codex-rs/models-manager/src/manager.rs:1496][E: codex-rs/models-manager/src/model_info.rs:100]

## 设计动机与权衡

- 模型发现策略放在 `models-manager`，auth 与 transport 通过 `ModelsEndpointClient` 交给 provider。[E: codex-rs/models-manager/src/manager.rs:60][I]
- Config-supplied catalogs are authoritative;Bedrock 即使没有 config catalog 也返回 static manager。[E: codex-rs/model-provider/src/provider.rs:770][E: codex-rs/model-provider/src/amazon_bedrock/mod.rs:428][I]
- `with_config_overrides` 应用 context window、auto compact、tool-output 与 base instructions override;显式 `base_instructions` 写入 `instructions_template`，否则仅当 `personality == Some(Personality::None)` 时用 `strip_personality_section` 删除 `# Personality` 段。[E: codex-rs/models-manager/src/model_info.rs:20][E: codex-rs/models-manager/src/model_info.rs:47][E: codex-rs/models-manager/src/model_info.rs:50][E: codex-rs/models-manager/src/model_info.rs:62]
- 指令文本现在是 literal `instructions_template`(旧 personality 模板机制的名字保留)；旧 catalog 里的 `instructions_variables` 只在解码兼容测试中出现。[E: codex-rs/protocol/src/openai_models.rs:647][E: codex-rs/protocol/src/openai_models.rs:1786]
- bundled `models.json` 现含 `gpt-6.x`、`gpt-5.6-*`、`gpt-daybreak-*`、`gpt-5.5` 与 `codex-auto-review` 等条目(`gpt-5.4` 不再在 bundled 列表中)。[E: codex-rs/models-manager/models.json:4][E: codex-rs/models-manager/models.json:1390][E: codex-rs/models-manager/models.json:1813][E: codex-rs/models-manager/models.json:2039][E: codex-rs/models-manager/models.json:2164]

## gotcha

- A fresh cache is version-scoped: `client_version_to_whole` strips prerelease suffixes,版本不同的 cache entry 不复用。[E: codex-rs/models-manager/src/lib.rs:28][E: codex-rs/models-manager/src/cache.rs:224]
- ETag 命中时只做 TTL 续期：磁盘实现要求 version、identity、ETag 匹配，且 entry 已超过半个 TTL 才重写 `fetched_at`。[E: codex-rs/models-manager/src/manager.rs:915][E: codex-rs/models-manager/src/cache.rs:200][E: codex-rs/models-manager/src/cache.rs:214]
- Fallback model metadata sets `supported_in_api = true` and `supports_reasoning_summary_parameter = true`，uses a 272000-token context window, and defaults truncation to 10000 bytes。[E: codex-rs/models-manager/src/model_info.rs:100][E: codex-rs/models-manager/src/model_info.rs:110][E: codex-rs/models-manager/src/model_info.rs:125][E: codex-rs/models-manager/src/model_info.rs:131][E: codex-rs/models-manager/src/model_info.rs:133]
- `api_key_model_discovery` 默认开；要让 API key 会话只用 bundled catalog 需显式关闭。[E: codex-rs/features/src/lib.rs:1954][E: codex-rs/models-manager/src/manager.rs:1185]
- `Feature::Personality` 已是 `Removed`，但 `ConfigToml.personality` 仍驱动 catalog override,不要写成 personality 整段删除。[E: codex-rs/features/src/lib.rs:3012][E: codex-rs/config/src/config_toml.rs:429]

## Sources

- `codex-rs/models-manager/src/manager.rs`
- `codex-rs/models-manager/src/catalog.rs`
- `codex-rs/models-manager/src/cache.rs`
- `codex-rs/models-manager/src/model_info.rs`
- `codex-rs/models-manager/src/config.rs`
- `codex-rs/models-manager/src/lib.rs`
- `codex-rs/models-manager/models.json`
- `codex-rs/model-provider/src/provider.rs`
- `codex-rs/model-provider/src/amazon_bedrock/mod.rs`
- `codex-rs/model-provider/src/amazon_bedrock/runtime_catalog.rs`
- `codex-rs/model-provider/src/models_endpoint.rs`
- `codex-rs/codex-api/src/endpoint/models.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/config/src/config_toml.rs`
- `codex-rs/model-provider/src/catalog_factory.rs`

## 相关

- `subsys.providers.overview`
- `subsys.providers.provider-openai`
- `subsys.providers.responses-api`
- `subsys.providers.auth-layer`
- `command.model-mode`
- `config.model-provider`
