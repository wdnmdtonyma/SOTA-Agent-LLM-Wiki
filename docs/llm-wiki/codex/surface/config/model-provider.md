---
id: config.model-provider
title: 模型与 provider 设置
kind: config
tier: T1
source: [codex-rs/config/src/config_toml.rs, codex-rs/config/src/profile_toml.rs, codex-rs/config/src/types.rs, codex-rs/model-provider-info/src/lib.rs, codex-rs/protocol/src/config_types.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/core/src/session/token_budget.rs, codex-rs/core/src/session/turn_context.rs, codex-rs/features/src/lib.rs, codex-rs/models-manager/src/model_info.rs]
symbols: [AutoCompactTokenLimitScope, ReasoningEffort, ReasoningSummary, Verbosity, Personality, model_post_turn_compact_threshold_percent]
related: [command.model-mode, config.auth-account, subsys.providers.model-catalog, subsys.core.token-budget, config.storage-telemetry-misc]
evidence: explicit
status: verified
updated: c38deaad74
---

> 模型与 provider 设置 catalog 覆盖 ConfigToml 中选择模型、provider、context/compaction limits、reasoning/verbosity、model catalog、personality、service tier、OpenAI/ChatGPT endpoint 和 OSS provider 的顶层键。`personality` 仍是 config 键，不是 TUI `/personality` slash。[E: codex-rs/config/src/config_toml.rs:177][E: codex-rs/config/src/config_toml.rs:429]

## 能回答的问题

- 模型选择、review model、provider id 和 custom provider map 分别是哪几个 key？
- model context window、auto compact token limit 和 limit scope 的 schema 字段是什么？
- reasoning effort、summary、verbosity、service tier 和 personality 如何在 ConfigToml 中声明？
- 哪些 endpoint/provider override 属于模型 provider catalog？
- config `personality` 和 `Feature::Personality` 现在有什么作用？

## Catalog 边界

当前 `ConfigToml` 有 **109** 个顶层 `pub` 字段（从 `model` 到 `oss_provider`）；本节点覆盖其中 **21** 个字段。8 个 surface/config catalog 合计覆盖全部 109 个字段且不重复。[E: codex-rs/config/src/config_toml.rs:177][E: codex-rs/config/src/config_toml.rs:179][E: codex-rs/config/src/config_toml.rs:591]

`ConfigProfile` repeats model/provider/reasoning fields that can be scoped to named profiles, while `ConfigToml` is the top-level schema loaded from config.toml.[E: codex-rs/config/src/profile_toml.rs:24][E: codex-rs/config/src/profile_toml.rs:25][E: codex-rs/config/src/profile_toml.rs:31][E: codex-rs/config/src/profile_toml.rs:35][E: codex-rs/config/src/profile_toml.rs:38][E: codex-rs/config/src/config_toml.rs:177]

## 字段 catalog

| key | Rust type | serde/schema attrs | 字段说明 | Evidence |
|---|---|---|---|---|
| `model` | `Option<String>` | none | Model selection override. | [E: codex-rs/config/src/config_toml.rs:179] |
| `review_model` | `Option<String>` | none | Review model override used by `/review`. | [E: codex-rs/config/src/config_toml.rs:183] |
| `daybreak` | `Option<bool>` | none | 新 thread 与 non-interactive turn 的默认 Daybreak preference。 | [E: codex-rs/config/src/config_toml.rs:181] |
| `model_provider` | `Option<String>` | none | Provider id selected from `model_providers`. | [E: codex-rs/config/src/config_toml.rs:186] |
| `model_context_window` | `Option<i64>` | none | Model context-window size. | [E: codex-rs/config/src/config_toml.rs:189] |
| `model_auto_compact_token_limit` | `Option<i64>` | none | Auto-compaction token threshold. | [E: codex-rs/config/src/config_toml.rs:192] |
| `model_auto_compact_token_limit_scope` | `Option<AutoCompactTokenLimitScope>` | none | Auto-compaction limit scope. | [E: codex-rs/config/src/config_toml.rs:196] |
| `model_post_turn_compact_threshold_percent` | `Option<u8>` | `#[schemars(range(min = 0, max = 100))]` | 最终回复后按可用 context window 百分比触发 turn-end compaction。omit 或 `0` 关掉；合法值 0–100。既有 auto-compact 阈值仍生效。 | [E: codex-rs/config/src/config_toml.rs:202] |
| `model_providers` | `HashMap<String, ModelProviderInfo>` | `#[serde(default, deserialize_with = "deserialize_model_providers")]` | User-defined provider entries map. | [E: codex-rs/config/src/config_toml.rs:344] |
| `model_reasoning_effort` | `Option<ReasoningEffort>` | none | Reasoning effort override. | [E: codex-rs/config/src/config_toml.rs:418] |
| `plan_mode_reasoning_effort` | `Option<ReasoningEffort>` | none | Plan-mode reasoning effort override. | [E: codex-rs/config/src/config_toml.rs:419] |
| `model_reasoning_summary` | `Option<ReasoningSummary>` | none | Reasoning summary mode override. | [E: codex-rs/config/src/config_toml.rs:420] |
| `model_verbosity` | `Option<Verbosity>` | none | GPT-5 Responses API text verbosity override. | [E: codex-rs/config/src/config_toml.rs:422] |
| `model_catalog_json` | `Option<AbsolutePathBuf>` | none | Model catalog JSON path. | [E: codex-rs/config/src/config_toml.rs:426] |
| `personality` | `Option<Personality>` | none | Config/profile 级 personality。变体是 `None` / `Friendly` / `Pragmatic`。TUI 已无 `/personality` slash；`Feature::Personality` 现为 `Removed` no-op、`default_enabled: false`。`None` 会让 models-manager 剥掉 catalog `# Personality` H1，不是 picker。 | [E: codex-rs/config/src/config_toml.rs:429][E: codex-rs/protocol/src/config_types.rs:345][E: codex-rs/protocol/src/config_types.rs:346][E: codex-rs/protocol/src/config_types.rs:347][E: codex-rs/protocol/src/config_types.rs:348][E: codex-rs/features/src/lib.rs:599][E: codex-rs/features/src/lib.rs:3012][E: codex-rs/features/src/lib.rs:3015][E: codex-rs/features/src/lib.rs:3016] |
| `service_tier` | `Option<String>` | none | Explicit service tier request id. | [E: codex-rs/config/src/config_toml.rs:433] |
| `chatgpt_base_url` | `Option<String>` | none | ChatGPT request base URL. | [E: codex-rs/config/src/config_toml.rs:436] |
| `openai_base_url` | `Option<String>` | none | Built-in OpenAI provider base URL override. | [E: codex-rs/config/src/config_toml.rs:454] |
| `oss_provider` | `Option<String>` | none | Preferred OSS provider for local models. | [E: codex-rs/config/src/config_toml.rs:591] |
| `responses_api_metadata` | `Option<BTreeMap<String, String>>` | none | Bounded, product-owned metadata attached to every Responses API request. | [E: codex-rs/config/src/config_toml.rs:445] |
| `responses` | `Option<ResponsesToml>` | none | 控制如何处理 model response；`process_mode` 为 `streaming`（默认）或 `after_complete_response`。 | [E: codex-rs/config/src/config_toml.rs:442][E: codex-rs/config/src/config_toml.rs:771][E: codex-rs/config/src/config_toml.rs:778][E: codex-rs/config/src/config_toml.rs:784] |

`model_supports_reasoning_summaries` has been removed from the target schema; reasoning-summary capability now comes from the selected model metadata, while `model_reasoning_summary` remains the request-mode override。[E: codex-rs/config/src/config_toml.rs:420][I]

`ConfigProfile.personality` 与顶层 `ConfigToml.personality` 同型，可按 named profile 覆盖。[E: codex-rs/config/src/profile_toml.rs:43]

TUI 不提供 `/personality` 选择器。`personality = "none"` 在 models-manager 中剥掉 catalog `instructions_template` 的 personality section（显式 `base_instructions` 优先）。[E: codex-rs/models-manager/src/model_info.rs:50][E: codex-rs/models-manager/src/model_info.rs:56]

## Model-owned token-budget defaults

Remote/static model metadata can attach a `ModelTokenBudgetConfig` under `ModelMessages.token_budget`，包含 reminder threshold/template、context-window guidance、auto-compact fallback prompt 与 buffer。这些不是新的 top-level `ConfigToml` keys，而是选中模型的 defaults。[E: codex-rs/protocol/src/openai_models.rs:947][E: codex-rs/protocol/src/openai_models.rs:958][E: codex-rs/protocol/src/openai_models.rs:959][E: codex-rs/protocol/src/openai_models.rs:960][E: codex-rs/protocol/src/openai_models.rs:961][E: codex-rs/protocol/src/openai_models.rs:962]

Core 只在 `TokenBudget` feature 开启且用户没有显式 `token_budget` 配置或 `features.token_budget` 时应用模型 defaults。该逻辑在每次选定 turn model 后执行，model switch 会切换对应 defaults，显式配置优先。[E: codex-rs/core/src/session/turn_context.rs:532][E: codex-rs/core/src/session/turn_context.rs:1237][E: codex-rs/core/src/session/token_budget.rs:143][E: codex-rs/core/src/session/token_budget.rs:152][E: codex-rs/core/src/session/token_budget.rs:162] 另外，`context_management` feature 在模型支持 experimental context 且为符合条件的 ChatGPT 账户时会自动开启 `TokenBudget` 和 history/notes extension。[E: codex-rs/core/src/session/token_budget.rs:23][E: codex-rs/core/src/session/token_budget.rs:29][E: codex-rs/core/src/session/token_budget.rs:61]

## Sources

- `codex-rs/models-manager/src/model_info.rs`
- `codex-rs/config/src/config_toml.rs`
- `codex-rs/config/src/profile_toml.rs`
- `codex-rs/config/src/types.rs`
- `codex-rs/model-provider-info/src/lib.rs`
- `codex-rs/protocol/src/config_types.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/core/src/session/token_budget.rs`
- `codex-rs/core/src/session/turn_context.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- `command.model-mode`
- `config.auth-account`
- `config.storage-telemetry-misc`
