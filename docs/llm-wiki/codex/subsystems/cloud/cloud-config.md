---
id: subsys.cloud.cloud-config
title: Cloud config
kind: subsystem
tier: T2
source: [codex-rs/cloud-config/src/lib.rs, codex-rs/cloud-config/src/backend.rs, codex-rs/cloud-config/src/service.rs, codex-rs/cloud-config/src/cache.rs, codex-rs/cloud-config/src/bundle_loader.rs, codex-rs/cloud-config/src/validation.rs, codex-rs/cloud-config/src/metrics.rs, codex-rs/config/src/cloud_config_bundle.rs, codex-rs/config/src/cloud_config_layers.rs, codex-rs/config/src/loader/mod.rs, codex-rs/cli/src/debug_sandbox/cloud_config.rs, codex-rs/cli/src/cloud_config.rs, codex-rs/cli/src/mcp_cmd.rs, codex-rs/cloud-config/src/chatgpt.rs, codex-rs/cloud-config/src/config_server.rs, codex-rs/cloud-config/src/config_source.rs, codex-rs/cloud-config/src/discovery.rs, codex-rs/config/src/config_requirements.rs]
symbols: [managed_config_bundle_loader, chatgpt_config_bundle_loader, config_server_bundle_loader, BundleSource, CloudConfigBundleService, BundleClient, BackendBundleClient, CloudConfigBundleCache, CloudConfigBundle, CloudConfigBundleLayers, CloudConfigFragment, CloudRequirementsFragment, CloudConfigBundleLoader, bootstrap_cloud_config_bundle, load_config]
related: [subsys.config-auth.config-loading, subsys.config-auth.auth-flows, subsys.cloud.cloud-tasks, cli.subcommands]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `cloud-config` 是当前 cloud-delivered managed config bundle 的 transport/cache/refresh 层：它从 ChatGPT backend 或自定义 config server 拉取 config + requirements fragments，验证后写入签名 cache，并把共享 loader 交给 `codex-config` 插入 config layer stack。[E: codex-rs/cloud-config/src/lib.rs:7][E: codex-rs/cloud-config/src/lib.rs:8][E: codex-rs/cloud-config/src/lib.rs:15][E: codex-rs/cloud-config/src/lib.rs:19][E: codex-rs/cloud-config/src/lib.rs:23][E: codex-rs/cloud-config/src/lib.rs:31][E: codex-rs/cloud-config/src/backend.rs:161][E: codex-rs/cloud-config/src/service.rs:390][E: codex-rs/cloud-config/src/cache.rs:29][E: codex-rs/cloud-config/src/cache.rs:192][E: codex-rs/config/src/loader/mod.rs:289]

## 能回答的问题

- cloud config bundle 的 backend response 如何变成 config/requirements fragments？
- fetch 什么时候跳过、重试、做 auth recovery 或 fail closed？config server 与 ChatGPT backend 如何选择？
- cache 文件如何绑定 auth identity、TTL 和 HMAC signature？
- loader 如何启动 startup fetch 与 background refresh？
- bundle 如何在 `codex-config` 中变成 config/requirements layer？

## 职责边界

`cloud-config` crate 负责 transport、cache、refresh 和 validation；TOML fragments 如何转成 `ConfigLayerEntry` / `RequirementsLayerEntry` 在 `codex-config` 中实现。[E: codex-rs/cloud-config/src/lib.rs:8][E: codex-rs/cloud-config/src/lib.rs:15][E: codex-rs/config/src/cloud_config_bundle.rs:107][E: codex-rs/config/src/cloud_config_layers.rs:66] 旧独立 requirements crate 已不在当前 source tree；requirements fragments 现在是 `CloudConfigBundle.requirements_toml.enterprise_managed` 的一部分。[E: codex-rs/config/src/cloud_config_bundle.rs:26][E: codex-rs/config/src/cloud_config_bundle.rs:28][E: codex-rs/config/src/cloud_config_bundle.rs:54][E: codex-rs/config/src/cloud_config_bundle.rs:55][I]

## Backend bundle shape

`BundleClient::get_bundle` 抽象一次 backend fetch；`BackendBundleClient` 用 `BackendClient::from_auth`（FedRAMP 账号走对应 policy base URL）构造 client，然后调用 `get_config_bundle()`。[E: codex-rs/cloud-config/src/backend.rs:64][E: codex-rs/cloud-config/src/backend.rs:65][E: codex-rs/cloud-config/src/backend.rs:71][E: codex-rs/cloud-config/src/backend.rs:123][E: codex-rs/cloud-config/src/backend.rs:124][E: codex-rs/cloud-config/src/backend.rs:125][E: codex-rs/cloud-config/src/backend.rs:126][E: codex-rs/cloud-config/src/backend.rs:140]

`bundle_from_response` 从 response 的 `config_toml.enterprise_managed` 与 `requirements_toml.enterprise_managed` 提取 delivered fragments，并映射为 `CloudConfigBundle` 的 config/requirements buckets。[E: codex-rs/cloud-config/src/backend.rs:161][E: codex-rs/cloud-config/src/backend.rs:162][E: codex-rs/cloud-config/src/backend.rs:166][E: codex-rs/cloud-config/src/backend.rs:171][E: codex-rs/cloud-config/src/backend.rs:175][E: codex-rs/cloud-config/src/backend.rs:181][E: codex-rs/cloud-config/src/backend.rs:182][E: codex-rs/cloud-config/src/backend.rs:185][E: codex-rs/cloud-config/src/backend.rs:191][E: codex-rs/cloud-config/src/backend.rs:199]

## Config server 作为替代来源

managed requirements 可以配置 `config_server`。此时 `managed_config_bundle_loader` 走 `config_server_bundle_loader`，否则走 ChatGPT backend 的 `chatgpt_config_bundle_loader`。[E: codex-rs/config/src/config_requirements.rs:1336][E: codex-rs/cloud-config/src/bundle_loader.rs:104][E: codex-rs/cloud-config/src/bundle_loader.rs:112][E: codex-rs/cloud-config/src/bundle_loader.rs:113][E: codex-rs/cloud-config/src/bundle_loader.rs:121]

config server 是自定义服务端：cache 按 endpoint 与当前 OAuth 登录隔离，失败的 discovery 在后续读取时重试。[E: codex-rs/cloud-config/src/config_server.rs:37] OAuth endpoint 未显式配置时通过 RMCP 发现（5 秒超时），显式设置优先，发现结果只留在内存。[E: codex-rs/cloud-config/src/discovery.rs:16] 两类来源实现同一个 `BundleSource` trait（`auth` / `identity` / `get_bundle` / `recover_auth` / `cache_namespace`），共用同一套 cache、retry 与 refresh 逻辑。[E: codex-rs/cloud-config/src/config_source.rs:10][E: codex-rs/cloud-config/src/config_source.rs:18][E: codex-rs/cloud-config/src/config_source.rs:22][E: codex-rs/cloud-config/src/config_source.rs:24][E: codex-rs/cloud-config/src/config_source.rs:31][E: codex-rs/cloud-config/src/config_source.rs:40]

## Eligibility / fetch lifecycle

ChatGPT 来源的 `managed_config_eligible` 要求 `uses_codex_backend()` 为 true，且 plan 是 business-like、education-like、`Enterprise`、`Sci` 或 `SciPlus`；没有 auth 或不 eligible 时 startup load 返回 `None`。[E: codex-rs/cloud-config/src/chatgpt.rs:21][E: codex-rs/cloud-config/src/chatgpt.rs:22][E: codex-rs/cloud-config/src/chatgpt.rs:25][E: codex-rs/cloud-config/src/chatgpt.rs:29][E: codex-rs/cloud-config/src/chatgpt.rs:30][E: codex-rs/cloud-config/src/chatgpt.rs:33][E: codex-rs/cloud-config/src/service.rs:219]

startup load 先按当前 auth identity 查 cache，命中有效 bundle 就返回；miss 后进入 remote fetch + retry。[E: codex-rs/cloud-config/src/service.rs:216][E: codex-rs/cloud-config/src/service.rs:226][E: codex-rs/cloud-config/src/service.rs:229][E: codex-rs/cloud-config/src/service.rs:236] remote fetch 最多 5 次；retryable failure 会记录 attempt metric 并按 backoff retry，unauthorized 走 source 的 `recover_auth`。[E: codex-rs/cloud-config/src/service.rs:36][E: codex-rs/cloud-config/src/service.rs:280][E: codex-rs/cloud-config/src/config_source.rs:31]

成功 fetch 后，service 先 `validate_bundle`，再按 auth identity 暂存并以 policy revision 条件发布 cache，空 bundle 返回 `None`。[E: codex-rs/cloud-config/src/service.rs:390][E: codex-rs/cloud-config/src/service.rs:400][E: codex-rs/cloud-config/src/service.rs:401][E: codex-rs/cloud-config/src/service.rs:428][E: codex-rs/cloud-config/src/service.rs:41][E: codex-rs/cloud-config/src/service.rs:42]

## Cache 与 metrics

cache 文件名是 `cloud-config-bundle-cache.json`，TTL 是 1 小时；读取 cache 要求提供完整 chatgpt_user_id/account_id、signature 有效、version 支持、identity match 且未过期。[E: codex-rs/cloud-config/src/cache.rs:27][E: codex-rs/cloud-config/src/cache.rs:28][E: codex-rs/cloud-config/src/cache.rs:29][E: codex-rs/cloud-config/src/cache.rs:59][E: codex-rs/cloud-config/src/cache.rs:64][E: codex-rs/cloud-config/src/cache.rs:95][E: codex-rs/cloud-config/src/cache.rs:108][E: codex-rs/cloud-config/src/cache.rs:112]

cache 写入先 `prepare`（version、cached_at、expires_at、chatgpt_user_id、account_id 和 bundle，HMAC-SHA256 签名），再 `publish_if_current`。[E: codex-rs/cloud-config/src/cache.rs:138][E: codex-rs/cloud-config/src/cache.rs:145][E: codex-rs/cloud-config/src/cache.rs:152][E: codex-rs/cloud-config/src/cache.rs:154][E: codex-rs/cloud-config/src/cache.rs:155][E: codex-rs/cloud-config/src/cache.rs:156][E: codex-rs/cloud-config/src/cache.rs:192][E: codex-rs/cloud-config/src/cache.rs:260]

metrics 覆盖 fetch attempt、fetch final 和 load，并用 `bundle_shape_tag` 区分 none/empty/enterprise_config/enterprise_requirements。[E: codex-rs/cloud-config/src/metrics.rs:3][E: codex-rs/cloud-config/src/metrics.rs:4][E: codex-rs/cloud-config/src/metrics.rs:5][E: codex-rs/cloud-config/src/metrics.rs:7][E: codex-rs/cloud-config/src/metrics.rs:26][E: codex-rs/cloud-config/src/metrics.rs:49][E: codex-rs/cloud-config/src/metrics.rs:60][E: codex-rs/cloud-config/src/metrics.rs:66][E: codex-rs/cloud-config/src/metrics.rs:69][E: codex-rs/cloud-config/src/metrics.rs:73][E: codex-rs/cloud-config/src/metrics.rs:77]

## Loader 与 background refresh

`chatgpt_config_bundle_loader` 构造 `CloudConfigBundleService`，经 `managed_config_bundle_loader_for_service` spawn 一条 task：先 `get_latest()` 再 `refresh_cache_in_background()`；loader lifetime drop 时 abort 该 task。[E: codex-rs/cloud-config/src/bundle_loader.rs:190][E: codex-rs/cloud-config/src/bundle_loader.rs:196][E: codex-rs/cloud-config/src/bundle_loader.rs:209][E: codex-rs/cloud-config/src/bundle_loader.rs:217][E: codex-rs/cloud-config/src/bundle_loader.rs:218][E: codex-rs/cloud-config/src/bundle_loader.rs:219][E: codex-rs/cloud-config/src/bundle_loader.rs:186] `*_for_storage` 变体先用 storage/auth 参数建 `AuthManager`。[E: codex-rs/cloud-config/src/bundle_loader.rs:159][E: codex-rs/cloud-config/src/bundle_loader.rs:240]

background refresh 每 15 分钟执行一次（startup 超时后改为 5 秒重试）；source 返回无 auth 时停止 loop，timeout/error 保留 existing cache 并发布到 snapshot。[E: codex-rs/cloud-config/src/service.rs:37][E: codex-rs/cloud-config/src/service.rs:38][E: codex-rs/cloud-config/src/service.rs:472][E: codex-rs/cloud-config/src/service.rs:474][E: codex-rs/cloud-config/src/service.rs:483][E: codex-rs/cloud-config/src/service.rs:491][E: codex-rs/cloud-config/src/service.rs:505][E: codex-rs/cloud-config/src/service.rs:509]

## Config integration

`CloudConfigBundle` 包含 `config_toml` 与 `requirements_toml` 两个 buckets；`CloudConfigBundleLayers::from_bundle` 把它们转换为 enterprise-managed config layers 和 requirements layers。[E: codex-rs/config/src/cloud_config_bundle.rs:26][E: codex-rs/config/src/cloud_config_bundle.rs:27][E: codex-rs/config/src/cloud_config_bundle.rs:28][E: codex-rs/config/src/cloud_config_bundle.rs:107][E: codex-rs/config/src/cloud_config_bundle.rs:115][E: codex-rs/config/src/cloud_config_bundle.rs:122][E: codex-rs/config/src/cloud_config_bundle.rs:136]

config fragments 被解析为 TOML、解析相对路径，并以 `ConfigLayerSource::EnterpriseManaged` 变成 `ConfigLayerEntry`；因为 backend fragments 是高优先级到低优先级，返回前会 reverse 成 config stack 顺序。[E: codex-rs/config/src/cloud_config_layers.rs:73][E: codex-rs/config/src/cloud_config_layers.rs:83][E: codex-rs/config/src/cloud_config_layers.rs:98][E: codex-rs/config/src/cloud_config_layers.rs:104][E: codex-rs/config/src/cloud_config_layers.rs:116]

`load_config_layers_state` 在未忽略 managed requirements 时读取 loader snapshot（含已应用的 config server），把 enterprise-managed requirements 与 config layers 分别放入 requirements 与 config 层栈。[E: codex-rs/config/src/loader/mod.rs:218][E: codex-rs/config/src/loader/mod.rs:288][E: codex-rs/config/src/loader/mod.rs:289][E: codex-rs/config/src/loader/mod.rs:291][E: codex-rs/config/src/loader/mod.rs:293][E: codex-rs/config/src/loader/mod.rs:301][E: codex-rs/config/src/loader/mod.rs:302]

## CLI consumers

`codex sandbox` 的 cloud bootstrap 只在没有 sandbox state JSON 且 managed requirements mode 为 `Include` 时加载；否则返回空 loader。[E: codex-rs/cli/src/debug_sandbox/cloud_config.rs:19][E: codex-rs/cli/src/debug_sandbox/cloud_config.rs:20][E: codex-rs/cli/src/debug_sandbox/cloud_config.rs:22][E: codex-rs/cli/src/debug_sandbox/cloud_config.rs:25]

MCP CLI 的 `load_config` 先用无 cloud bundle 的 bootstrap config 解析 auth 与 requirements，再按 `managed_config_bundle_loader_for_storage` 加载 bundle 并构造完整 `Config`。[E: codex-rs/cli/src/cloud_config.rs:17][E: codex-rs/cli/src/cloud_config.rs:61][E: codex-rs/cli/src/cloud_config.rs:72][E: codex-rs/cli/src/cloud_config.rs:79][E: codex-rs/cli/src/cloud_config.rs:79]

该 full-config path 用于 `mcp list/get/add/login/logout`；只有 `remove` 仍直接用 config overrides。[E: codex-rs/cli/src/mcp_cmd.rs:254][E: codex-rs/cli/src/mcp_cmd.rs:258][E: codex-rs/cli/src/mcp_cmd.rs:262][E: codex-rs/cli/src/mcp_cmd.rs:266][E: codex-rs/cli/src/mcp_cmd.rs:269][E: codex-rs/cli/src/mcp_cmd.rs:273]

## Gotchas

- Cloud bundle load failure is fail-closed for config loading: `snapshot.bundle.map_err(io::Error::other)?` propagates loader errors.[E: codex-rs/config/src/loader/mod.rs:293]
- cloud config fragment 解析或校验失败时返回带 fragment 来源的 `Invalid` / `Parse` 错误，而不是静默忽略。[E: codex-rs/config/src/cloud_config_layers.rs:83][E: codex-rs/config/src/cloud_config_layers.rs:86][E: codex-rs/config/src/cloud_config_layers.rs:90][E: codex-rs/config/src/cloud_config_layers.rs:95]
- cache identity mismatch or expiration is treated as cache miss, not as a usable stale policy source.[E: codex-rs/cloud-config/src/cache.rs:108][E: codex-rs/cloud-config/src/cache.rs:109][E: codex-rs/cloud-config/src/cache.rs:112][E: codex-rs/cloud-config/src/cache.rs:113]

## Sources

- `codex-rs/cloud-config/src/lib.rs`
- `codex-rs/cloud-config/src/backend.rs`
- `codex-rs/cloud-config/src/service.rs`
- `codex-rs/cloud-config/src/cache.rs`
- `codex-rs/cloud-config/src/bundle_loader.rs`
- `codex-rs/cloud-config/src/validation.rs`
- `codex-rs/cloud-config/src/metrics.rs`
- `codex-rs/config/src/cloud_config_bundle.rs`
- `codex-rs/config/src/cloud_config_layers.rs`
- `codex-rs/config/src/loader/mod.rs`
- `codex-rs/cli/src/debug_sandbox/cloud_config.rs`
- `codex-rs/cli/src/cloud_config.rs`
- `codex-rs/cli/src/mcp_cmd.rs`
- `codex-rs/cloud-config/src/chatgpt.rs`
- `codex-rs/cloud-config/src/config_server.rs`
- `codex-rs/cloud-config/src/config_source.rs`
- `codex-rs/cloud-config/src/discovery.rs`
- `codex-rs/config/src/config_requirements.rs`

## 相关

- `subsys.config-auth.config-loading`: config layer stack 与 requirements composition。
- `subsys.config-auth.auth-flows`: cloud bundle fetch 依赖 ChatGPT/Codex backend auth。
- `subsys.cloud.cloud-tasks`: Cloud task CLI/TUI 也依赖 ChatGPT backend account context。
