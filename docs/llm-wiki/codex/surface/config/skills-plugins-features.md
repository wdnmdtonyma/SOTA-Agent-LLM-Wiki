---
id: config.skills-plugins-features
title: skills/plugins/features 设置
kind: config
tier: T1
source: [codex-rs/config/src/config_toml.rs, codex-rs/config/src/types.rs, codex-rs/config/src/skills_config.rs, codex-rs/config/src/hook_config.rs, codex-rs/features/src/lib.rs, codex-rs/message-board/src/tools/selection.rs, codex-rs/ext/agent-message-board/src/extension.rs]
symbols: [SkillsConfig, HooksToml, PluginConfig, MarketplaceConfig, CloudToml]
related: [config.mcp-tools, config.agents-memory, subsys.config-auth.skills, subsys.config-auth.plugins, ref.feature-flags]
evidence: explicit
status: verified
updated: f8cc658d46
---

> skills/plugins/features 设置 catalog 覆盖 ConfigToml 中 user-level skills config、hooks、plugins、marketplaces、orchestrator-owned skills/MCP switches、centralized feature flags 和 unstable-feature warning suppression 的顶层键。

## 能回答的问题

- skills、hooks、plugins、marketplaces 在 ConfigToml 中是什么类型？
- features 使用哪个 schema helper？
- suppress_unstable_features_warning 的字段位置是什么？
- orchestrator-owned skills/MCP switches 使用什么嵌套结构？
- skills/plugins/features 与 app connector settings 的边界是什么？

## Catalog 边界

当前 `ConfigToml` 有 **109** 个顶层 `pub` 字段；本节点覆盖其中 **8** 个。8 个 surface/config catalog 节点合计覆盖全部 109 个字段且不重复。[E: codex-rs/config/src/config_toml.rs:177][E: codex-rs/config/src/config_toml.rs:591]

`features` 是带 `features_schema` helper 的 optional `FeaturesToml`；`plugins` 是 `PluginsConfigToml`（`_default` 安装默认值 + 按 `<plugin>@<marketplace>` 展开的 per-plugin map），`marketplaces` 是按名称索引的 map。[E: codex-rs/config/src/config_toml.rs:527][E: codex-rs/config/src/config_toml.rs:531][E: codex-rs/config/src/config_toml.rs:537][E: codex-rs/config/src/types.rs:1263][E: codex-rs/config/src/types.rs:1268][E: codex-rs/config/src/types.rs:1271][E: codex-rs/config/src/types.rs:1277]

每个 `PluginConfig` 含 `enabled`（省略则继承 `_default`）、`remote_plugin_id`、`release_id`、`auto_provision`、`mcp_servers` 和 `apps`。[E: codex-rs/config/src/types.rs:1288][E: codex-rs/config/src/types.rs:1297][E: codex-rs/config/src/types.rs:1303][E: codex-rs/config/src/types.rs:1311]

`cloud` 是独立顶层表 `CloudToml`，目前只有 `skills: Option<FeatureToggleToml>`（cloud skills 默认允许，host 必须提供 cloud provider）。`orchestrator.skills` 是兼容 no-op，应改用 `cloud.skills`。[E: codex-rs/config/src/config_toml.rs:152][E: codex-rs/config/src/config_toml.rs:154][E: codex-rs/config/src/config_toml.rs:145][E: codex-rs/config/src/config_toml.rs:451]

`Feature::AgentMessageBoard`（key `agent_message_board`）是 UnderDevelopment、默认关；`agent_message_board_mcp` 同样默认关，经 HTTP MCP 暴露 tree-scoped in-memory board。message board extension 用 `MessageBoardTool::DISCUSSION` 注册 9 个工具：`create_channel`、`get_channels`、`list_threads`、`search_posts`、`read_thread`、`read_post`、`subscribe`、`unsubscribe`、`post`。[E: codex-rs/features/src/lib.rs:2111][E: codex-rs/features/src/lib.rs:2118][E: codex-rs/message-board/src/tools/selection.rs:37][E: codex-rs/ext/agent-message-board/src/extension.rs:129]

相关 feature 状态：`plugins`、`remote_plugin`、`plugin_sharing` 是 stable 且 default-on；`skill_search` 已 removed；`recommended_plugins` stable 但 default-off；`mcp_2026_07_28` 仍 under-development/default-off；`external_migration` 已 removed。它们属于 `[features]`，不是 `plugins`/`marketplaces` map 的成员。[E: codex-rs/features/src/lib.rs:2370][E: codex-rs/features/src/lib.rs:2371][E: codex-rs/features/src/lib.rs:2372][E: codex-rs/features/src/lib.rs:2517][E: codex-rs/features/src/lib.rs:2518][E: codex-rs/features/src/lib.rs:2519][E: codex-rs/features/src/lib.rs:2531][E: codex-rs/features/src/lib.rs:2532][E: codex-rs/features/src/lib.rs:2533][E: codex-rs/features/src/lib.rs:2685][E: codex-rs/features/src/lib.rs:2686][E: codex-rs/features/src/lib.rs:2687][E: codex-rs/features/src/lib.rs:2363][E: codex-rs/features/src/lib.rs:2364][E: codex-rs/features/src/lib.rs:2365][E: codex-rs/features/src/lib.rs:2167][E: codex-rs/features/src/lib.rs:2168][E: codex-rs/features/src/lib.rs:2169][E: codex-rs/features/src/lib.rs:2538][E: codex-rs/features/src/lib.rs:2539][E: codex-rs/features/src/lib.rs:2540]

## 字段 catalog

| key | Rust type | serde/schema attrs | 字段说明 | Evidence |
|---|---|---|---|---|
| `skills` | `Option<SkillsConfig>` | none | User-level skill config entries keyed by SKILL.md path. | [E: codex-rs/config/src/config_toml.rs:520] |
| `hooks` | `Option<HooksToml>` | none | Lifecycle hooks configured inline in TOML plus user-level overrides. | [E: codex-rs/config/src/config_toml.rs:523] |
| `plugins` | `PluginsConfigToml` | `#[serde(default)]` | 默认与按 plugin 的设置，key 为 `<plugin>@<marketplace>`。 | [E: codex-rs/config/src/config_toml.rs:527] |
| `marketplaces` | `HashMap<String, MarketplaceConfig>` | `#[serde(default)]` | User-level marketplace entries keyed by marketplace name. | [E: codex-rs/config/src/config_toml.rs:531] |
| `orchestrator` | `Option<OrchestratorToml>` | none | Orchestrator-owned switches。`mcp` 仍是 optional `FeatureToggleToml`；`skills` 是兼容 no-op，请用 `cloud.skills`。 | [E: codex-rs/config/src/config_toml.rs:448][E: codex-rs/config/src/config_toml.rs:145] |
| `cloud` | `Option<CloudToml>` | none | Cloud-owned feature settings；当前字段只有 `skills`。 | [E: codex-rs/config/src/config_toml.rs:451] |
| `features` | `Option<FeaturesToml>` | `#[serde(default)]`<br>`#[schemars(schema_with = "crate::schema::features_schema")]` | Centralized feature flags (new). Prefer this over individual toggles. | [E: codex-rs/config/src/config_toml.rs:537] |
| `suppress_unstable_features_warning` | `Option<bool>` | none | Suppress warnings about unstable (under development) features. | [E: codex-rs/config/src/config_toml.rs:540] |

## Sources

- `codex-rs/config/src/config_toml.rs`
- `codex-rs/config/src/types.rs`
- `codex-rs/config/src/skills_config.rs`
- `codex-rs/config/src/hook_config.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/message-board/src/tools/selection.rs`
- `codex-rs/ext/agent-message-board/src/extension.rs`

## 相关

- `config.mcp-tools`
- `config.agents-memory`
- `subsys.config-auth.skills`
- `subsys.config-auth.plugins`
- `ref.feature-flags`
