---
id: subsys.config-auth.features-system
title: Feature 系统
kind: subsystem
tier: T2
source: [codex-rs/features/src/lib.rs, codex-rs/features/src/feature_configs.rs, codex-rs/features/src/legacy.rs, codex-rs/features/src/feature_policy.rs, codex-rs/core/src/context/world_state/environment.rs, codex-rs/app-server/src/bespoke_event_handling.rs, codex-rs/app-server/src/notification_media.rs]
symbols: [Feature, Features, FeatureOverrides, FeatureConfigSource, FeaturesToml, FeatureSpec, MultiAgentV2ConfigToml, TokenBudgetConfigToml, RolloutBudgetConfigToml, Feature::TokenBudget, Feature::RolloutBudget, Feature::OmitAppServerNotificationMedia, Feature::PowerShellShellVersion, Feature::ApiKeyModelDiscovery, Feature::CodexAppsMcp20260728, Feature::UseXaa, Feature::SendMessageToUserAsync, Feature::DaemonAutoStart, Feature::SystemProxyFallback, Feature::AnalyticsPlanHistory, Feature::AgentMessageBoard]
related: [subsys.config-auth.config-loading, subsys.config-auth.profiles, subsys.core.tool-system, subsys.core.rollout-budget, subsys.core.token-budget, config.skills-plugins-features]
evidence: explicit
status: verified
updated: c38deaad74
---

> Codex feature 系统集中定义 `Feature` enum、`FEATURES` registry、structured `FeaturesToml`、legacy aliases 和 runtime `Features` enabled set；`Features::from_sources` 从 defaults 开始应用 base/profile sources、runtime overrides，再做 dependency normalization。[E: codex-rs/features/src/lib.rs:108][E: codex-rs/features/src/lib.rs:720][E: codex-rs/features/src/lib.rs:729][E: codex-rs/features/src/lib.rs:734][E: codex-rs/features/src/lib.rs:962][E: codex-rs/features/src/lib.rs:1292]

## 能回答的问题

- feature identity、key、stage 和 default 从哪里定义？
- `[features]` TOML、legacy toggles 和 runtime overrides 怎样合并？
- structured feature config 如何表示不只是 bool 的 feature？
- legacy feature key 如何映射到 canonical feature？
- `apps_enabled_for_auth` 为什么同时依赖 feature flag 与 auth state？
- dependency normalization 当前会自动打开哪些 feature？

## 职责边界

features-system 节点解释 feature registry、TOML parsing、合并、legacy compatibility、runtime query 与 warning/metrics。具体某个 feature 对工具或 UI 的影响由对应 subsystem 节点解释；当前工具 plan ground truth 由 `subsys.core.tool-system` 按 `spec_plan.rs` 覆盖，而不是本节点重复维护。

## 数据模型

`Stage` 有 `UnderDevelopment`、`Experimental`、`Stable`、`Deprecated` 和 `Removed`；helper 只对 experimental stage 暴露 menu name、description 和 announcement。[E: codex-rs/features/src/lib.rs:61][E: codex-rs/features/src/lib.rs:63][E: codex-rs/features/src/lib.rs:65][E: codex-rs/features/src/lib.rs:71][E: codex-rs/features/src/lib.rs:73][E: codex-rs/features/src/lib.rs:75][E: codex-rs/features/src/lib.rs:79]

`Feature` enum 是 feature identity；registry item `FeatureSpec` 保存 feature id、canonical key、stage 和 default_enabled，`FEATURES` 是单一可读 registry。[E: codex-rs/features/src/lib.rs:108][E: codex-rs/features/src/lib.rs:1289][E: codex-rs/features/src/lib.rs:1285][E: codex-rs/features/src/lib.rs:1286][E: codex-rs/features/src/lib.rs:1292][E: codex-rs/features/src/lib.rs:1289][E: codex-rs/features/src/lib.rs:1292]

`Features` 保存 enabled `BTreeSet<Feature>` 和 legacy usage set；`FeatureOverrides` 当前只包含 `web_search_request` override；`FeatureConfigSource` 包含 structured `FeaturesToml` 和 legacy `experimental_use_unified_exec_tool`。[E: codex-rs/features/src/lib.rs:720][E: codex-rs/features/src/lib.rs:721][E: codex-rs/features/src/lib.rs:729][E: codex-rs/features/src/lib.rs:729][E: codex-rs/features/src/lib.rs:734][E: codex-rs/features/src/lib.rs:734][E: codex-rs/features/src/lib.rs:735][E: codex-rs/features/src/lib.rs:736]

## TOML 与 structured config

`FeaturesToml` 同时保存 structured `code_mode`、`code_mode_host`、`non_prefixed_mcp_tool_names`、`guardianv2`、`multi_agent_v2`、`token_budget`、`context_management`、`rollout_budget`、`current_time_reminder`、`network_proxy`、`sleep_tool`、`tool_registry`、`guardianv3`、`async_compaction`、`send_message_to_user_async`、`runtime_agent_instances` 和 flatten bool entries。[E: codex-rs/features/src/lib.rs:1119][E: codex-rs/features/src/lib.rs:1125]`entries()` 把 structured config 的 enabled 状态物化为 canonical feature key（含 `network_proxy` insert）；`tool_registry` 留在 struct 上但不进入该 map，`is_known_feature_key` 仍认这个 key。[E: codex-rs/features/src/lib.rs:1099][E: codex-rs/features/src/lib.rs:1163][E: codex-rs/features/src/lib.rs:1225][E: codex-rs/features/src/lib.rs:1245][E: codex-rs/features/src/lib.rs:1093]

Structured feature config 由 untagged `FeatureToml<T>` 表达，可以是 `Enabled(bool)` 或 `Config(T)`；`FeatureConfig` trait 只要求 structured config 能读 enabled state。[E: codex-rs/features/src/lib.rs:1262][E: codex-rs/features/src/lib.rs:1263][E: codex-rs/features/src/lib.rs:1264][E: codex-rs/features/src/lib.rs:1278][E: codex-rs/features/src/lib.rs:1279]

`MultiAgentV2ConfigToml` 是 current structured feature config 之一，除 enabled、并发/等待 timeout、usage hint、tool namespace、metadata hiding 和 non-code-mode-only 外，还包含 `multi_agent_mode_hint_text` 与 `expose_spawn_agent_model_overrides`；后者控制 spawn tool 是否暴露 model/reasoning override。[E: codex-rs/features/src/feature_configs.rs:439][E: codex-rs/features/src/feature_configs.rs:441][E: codex-rs/features/src/feature_configs.rs:444][E: codex-rs/features/src/feature_configs.rs:471][E: codex-rs/features/src/feature_configs.rs:474][E: codex-rs/features/src/feature_configs.rs:485][E: codex-rs/features/src/feature_configs.rs:508]

`TokenBudgetConfigToml` 包含 enabled、reminder threshold/template、guidance、auto-compact fallback prompt 与 buffer；schema 要求 threshold/buffer 为正，三类 message 分别限制非空或 2,000 length 上限。[E: codex-rs/features/src/feature_configs.rs:533]

`RolloutBudgetConfigToml` 是独立 structured feature config：除 enabled 外要求/允许 root-tree limit、remaining-token reminder thresholds、sampling/prefill weights；它与 per-model context-window token budget 的来源和失败语义不同。[E: codex-rs/features/src/feature_configs.rs:573]

## 合并控制流

`Features::with_defaults()` 遍历 `FEATURES`,只插入 `default_enabled` 为 true 且 `audience == Audience::General` 的 feature;host permission 不代替显式请求。[E: codex-rs/features/src/lib.rs:754][E: codex-rs/features/src/lib.rs:756][E: codex-rs/features/src/lib.rs:758][E: codex-rs/features/src/lib.rs:759]

`Features::from_sources(base, profile, overrides)` 从 defaults 开始，对 base 和 profile 两个 source 依次应用 legacy toggles 和 `FeaturesToml`，再应用 runtime overrides 并调用 `normalize_dependencies()`。[E: codex-rs/features/src/lib.rs:962][E: codex-rs/features/src/lib.rs:967][E: codex-rs/features/src/lib.rs:980][E: codex-rs/features/src/lib.rs:981][E: codex-rs/features/src/lib.rs:990]

`apply_map` 对 `[features]` bool map 逐项处理；deprecated/removed compatibility keys 会被忽略或记录 legacy usage，unknown key 只 warn，不阻断 config 加载。[E: codex-rs/features/src/lib.rs:849][E: codex-rs/features/src/lib.rs:956]

`normalize_dependencies` 当前只做一个 enable dependency:`CodeModeOnly` 自动启用 `CodeMode`。`SpawnCsv` 已是 Removed，不再参与依赖归一化。[E: codex-rs/features/src/lib.rs:990][E: codex-rs/features/src/lib.rs:991][E: codex-rs/features/src/lib.rs:328]

## Runtime query、metrics 与 warning

`Features::enabled` 查询单个 feature；`apps_enabled_for_auth` 要求 `Feature::Apps` enabled 且 `has_chatgpt_auth` 为 true。[E: codex-rs/features/src/lib.rs:795][E: codex-rs/features/src/lib.rs:795][E: codex-rs/features/src/lib.rs:796]

`emit_metrics` 跳过 `Stage::Removed`，且只导出与 registry default 不同的 feature state。[E: codex-rs/features/src/lib.rs:827][E: codex-rs/features/src/lib.rs:827][E: codex-rs/features/src/lib.rs:830]

`unstable_features_warning_event` 在未 suppress 时扫描 effective `[features]` table，找出显式 enabled、仍 runtime-enabled、且 stage 为 `UnderDevelopment` 的 feature keys，生成 warning event。[E: codex-rs/features/src/lib.rs:3186][E: codex-rs/features/src/lib.rs:3192][E: codex-rs/features/src/lib.rs:3196]

当前 `Feature` enum 与 `FEATURES` registry 均为 **266** 项(按 `id: Feature::` 条目与 enum variant 计数)。[E: codex-rs/features/src/lib.rs:108][E: codex-rs/features/src/lib.rs:1292] 相对上一快照的 152 项新增 114 项,没有 id 被删除;部分项改了 stage/default。逐项 stage/default 见 `ref.feature-flags`。

`FeatureSpec` 现在带 `audience` 字段;`FeaturePolicy`(默认 `Production`)决定宿主是否允许某个 audience 的 feature,与 release stage 相互独立。当前 `Audience` 只有 `General`。[E: codex-rs/features/src/lib.rs:1284][E: codex-rs/features/src/lib.rs:1289][E: codex-rs/features/src/feature_policy.rs:8][E: codex-rs/features/src/feature_policy.rs:14][E: codex-rs/features/src/feature_policy.rs:20][E: codex-rs/features/src/feature_policy.rs:27]

`Feature::UseXaa`（key `use_xaa`）打开 enterprise refresh-token authorization（XAA），UnderDevelopment、默认关闭。[E: codex-rs/features/src/lib.rs:362][E: codex-rs/features/src/lib.rs:2249][E: codex-rs/features/src/lib.rs:2251][E: codex-rs/features/src/lib.rs:2252][E: codex-rs/features/src/lib.rs:2253]

`Feature::SendMessageToUserAsync`（key `send_message_to_user_async`）允许 root agent 在没有 model catalog 名的情况下发送 async user messages，UnderDevelopment、默认关闭。旧 key `send_async_message` 仍是 `Stage::Removed`。[E: codex-rs/features/src/lib.rs:522][E: codex-rs/features/src/lib.rs:2727][E: codex-rs/features/src/lib.rs:2732][E: codex-rs/features/src/lib.rs:2734][E: codex-rs/features/src/lib.rs:2735][E: codex-rs/features/src/lib.rs:2736]

`Feature::Worktrees`(key `worktrees`)现为 `Stage::Removed`,default 仍为 true。[E: codex-rs/features/src/lib.rs:2013][E: codex-rs/features/src/lib.rs:2016][E: codex-rs/features/src/lib.rs:2017]

`Feature::DaemonAutoStart`（key `daemon_auto_start`）是 Stable、默认开启。[E: codex-rs/features/src/lib.rs:142][E: codex-rs/features/src/lib.rs:1326][E: codex-rs/features/src/lib.rs:1328][E: codex-rs/features/src/lib.rs:1329][E: codex-rs/features/src/lib.rs:1330]

`Feature::SystemProxyFallback`（key `system_proxy_fallback`）是 Stable、默认开启：在未打开 `respect_system_proxy` 时允许 bootstrap 请求失败后经 system proxy 重试。[E: codex-rs/features/src/lib.rs:295][E: codex-rs/features/src/lib.rs:2032][E: codex-rs/features/src/lib.rs:2034][E: codex-rs/features/src/lib.rs:2035][E: codex-rs/features/src/lib.rs:2036]

`Feature::AnalyticsPlanHistory`(key `analytics_plan_history`)现为 `Stage::Removed`(default true)的兼容项。[E: codex-rs/features/src/lib.rs:1294][E: codex-rs/features/src/lib.rs:1296][E: codex-rs/features/src/lib.rs:1297][E: codex-rs/features/src/lib.rs:1298]

`Feature::AgentMessageBoard`（key `agent_message_board`）是 UnderDevelopment、默认关闭；打开后 extension 才产出 9 个 message-board 工具名，不新增独立 tool 节点。[E: codex-rs/features/src/lib.rs:322][E: codex-rs/features/src/lib.rs:2109][E: codex-rs/features/src/lib.rs:2111][E: codex-rs/features/src/lib.rs:2112][E: codex-rs/features/src/lib.rs:2113]

`Feature::ApiKeyModelDiscovery`(key `api_key_model_discovery`)现为 Stable、默认开启。[E: codex-rs/features/src/lib.rs:1956][E: codex-rs/features/src/lib.rs:1957][E: codex-rs/features/src/lib.rs:1958]

`Feature::CodexAppsMcp20260728`（key `codex_apps_mcp_2026_07_28`）给 host-owned Codex Apps server 打开 MCP protocol 2026-07-28，UnderDevelopment、默认关闭。[E: codex-rs/features/src/lib.rs:354][E: codex-rs/features/src/lib.rs:2230][E: codex-rs/features/src/lib.rs:2231][E: codex-rs/features/src/lib.rs:2232]

`Feature::PowerShellShellVersion`（key `powershell_shell_version`）是 UnderDevelopment、默认关闭。[E: codex-rs/features/src/lib.rs:241][E: codex-rs/features/src/lib.rs:1464][E: codex-rs/features/src/lib.rs:1466][E: codex-rs/features/src/lib.rs:1467][E: codex-rs/features/src/lib.rs:1468]

`Feature::OmitAppServerNotificationMedia`（key `omit_app_server_notification_media`）是 UnderDevelopment、默认关闭。[E: codex-rs/features/src/lib.rs:480][E: codex-rs/features/src/lib.rs:2578][E: codex-rs/features/src/lib.rs:2580][E: codex-rs/features/src/lib.rs:2581][E: codex-rs/features/src/lib.rs:2582]

## Legacy 兼容

`legacy.rs` 定义 legacy aliases，例如 `connectors -> Apps`、`experimental_use_unified_exec_tool -> UnifiedExec`、`web_search -> WebSearchRequest`、`imagegenext -> ImageGeneration`、`codex_hooks -> CodexHooks`；legacy toggles 会写 runtime feature 并记录 legacy usage。[E: codex-rs/features/src/legacy.rs:11][E: codex-rs/features/src/legacy.rs:21][E: codex-rs/features/src/legacy.rs:29][E: codex-rs/features/src/legacy.rs:33][E: codex-rs/features/src/legacy.rs:49][E: codex-rs/features/src/legacy.rs:69]

`feature_for_key` 先查 canonical registry，再 fallback 到 legacy alias；`canonical_feature_for_key` 只查 canonical registry；`is_known_feature_key` 额外接受 `tool_registry`，并因调用 `feature_for_key` 而接受 legacy aliases。[E: codex-rs/features/src/lib.rs:1068][E: codex-rs/features/src/lib.rs:1074][E: codex-rs/features/src/lib.rs:1077][E: codex-rs/features/src/lib.rs:1093]

`legacy_usage_notice` 把 alias/feature 生成 summary/details；web search 相关 legacy keys 会提示使用 top-level `web_search` 字段，而不是继续放在 `[features]`。[E: codex-rs/features/src/lib.rs:997][E: codex-rs/features/src/lib.rs:1016]

## Gotchas

- `FeatureOverrides` 不再包含旧文档里的 `include_apply_patch_tool`；当前只有 `web_search_request`。[E: codex-rs/features/src/lib.rs:729][E: codex-rs/features/src/lib.rs:734]
- `normalize_dependencies` 当前没有关闭 removed flags 的反向规则；只做 CodeModeOnly→CodeMode。[E: codex-rs/features/src/lib.rs:990][E: codex-rs/features/src/lib.rs:991]
- `FeaturesToml` 仍能反序列化旧 `apps_mcp_path_override` 输入，但字段是 private removed compatibility storage；它不是新的可用 feature config。[E: codex-rs/features/src/lib.rs:1141]
- feature default 以每个 `FeatureSpec::default_enabled` 为准，不能只按 stage 推断；例如 `ShellTool` default true，而 `AppsMcpPathOverride` removed 且 default false。[E: codex-rs/features/src/lib.rs:1376][E: codex-rs/features/src/lib.rs:1380][E: codex-rs/features/src/lib.rs:2256][E: codex-rs/features/src/lib.rs:2260]
- `imagegenext` 现在只是 `image_generation` 的 legacy alias；若两者同时出现，canonical key 胜出，不能再把它当成独立 registry feature。[E: codex-rs/features/src/legacy.rs:33]

## Sources

- `codex-rs/features/src/lib.rs`
- `codex-rs/features/src/feature_policy.rs`
- `codex-rs/features/src/feature_configs.rs`
- `codex-rs/features/src/legacy.rs`
- `codex-rs/core/src/context/world_state/environment.rs`
- `codex-rs/app-server/src/bespoke_event_handling.rs`
- `codex-rs/app-server/src/notification_media.rs`

## 相关

- `subsys.config-auth.config-loading`: feature TOML 如何进入 effective config。
- `subsys.config-auth.profiles`: profile-v2 layer 如何影响 effective `features`。
- `subsys.core.tool-system`: features 如何参与工具 plan/spec gating。
