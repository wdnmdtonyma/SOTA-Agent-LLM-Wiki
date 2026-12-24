---
id: subsys.core.approval-guardian-v2
title: Guardian V2 风险分类与预审
kind: subsystem
tier: T2
source: [codex-rs/ext/guardian-v2/src/async_scorer/sampler/connection_pool.rs, codex-rs/ext/guardian-v2/src/async_scorer/sampler/execution.rs, codex-rs/ext/guardian-v2/src/async_scorer/score.rs, codex-rs/ext/guardian-v2/src/async_scorer/classification.rs, codex-rs/ext/guardian-v2/src/lib.rs, codex-rs/ext/guardian-v2/Cargo.toml, codex-rs/ext/guardian-v2/src/async_scorer/mod.rs, codex-rs/ext/guardian-v2/src/async_scorer/config.rs, codex-rs/ext/guardian-v2/src/async_scorer/extension.rs, codex-rs/ext/guardian-v2/src/async_scorer/approval.rs, codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs, codex-rs/ext/guardian-v2/src/async_scorer/transcript.rs, codex-rs/ext/guardian-v2/src/async_scorer/coverage.rs, codex-rs/ext/guardian-v2/src/async_scorer/parent_compaction.rs, codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs, codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs, codex-rs/ext/guardian-reviewer/src/lib.rs, codex-rs/ext/guardian-reviewer/src/review.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/guardian-context/src/lib.rs, codex-rs/features/src/lib.rs, codex-rs/features/src/feature_configs.rs, codex-rs/app-server/src/extensions.rs, codex-rs/protocol/src/security_risk.rs, codex-rs/core/src/guardian/decision.rs, codex-rs/core/src/guardian/review.rs, codex-rs/core/src/guardian/review_session.rs, codex-rs/core/src/guardian/review_session_context.rs, codex-rs/core/src/guardian/reviewer_config.rs, codex-rs/core/src/codex_delegate.rs, codex-rs/ext/extension-api/src/registry.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/config/src/guardian.rs, codex-rs/protocol/src/openai_models/guardian.rs, codex-rs/ext/guardian-reviewer/src/session.rs, codex-rs/ext/guardian-reviewer/src/routing.rs]
symbols: [codex_guardian_v2::install, GuardianV2Extension, GuardianV2Config, LunaSampler, LunaSamplingRequest, GuardianReviewerExtension, GuardianApprovalReviewer, GuardianModelPolicy, GuardianPolicyLoader, SectionRegistry, ContextTarget]
related: [subsys.core.approval-guardian, subsys.core.approval-policy, tool.request-permissions, subsys.core.tool-router]
evidence: explicit
status: verified
updated: c38deaad74
---

> Guardian V2 crate `codex-guardian-v2` 拆成 `async_scorer`（Luna 异步风险分类）和 `sync_reviewer`。crate 根 `install` **先** `async_scorer::install`，再 `install_reviewer`（`sync_reviewer::install`）。`GuardianExtension` 定义在 `sync_reviewer/mod.rs`：非 internal session 的 `on_thread_start` 把 `ReviewerConfig` 与 `ReviewerPool<GuardianReviewSession>` 放进 thread store。同步 review policy 在 `ext/guardian-reviewer`。`sync_reviewer/reviewer_config.rs` 仍存在（给 reviewer spawn 收紧 config，例如把 `model_post_turn_compact_threshold_percent` 置 0）。共享 transcript crate 是 `codex-guardian-context`。[E: codex-rs/ext/guardian-v2/src/lib.rs:16][E: codex-rs/ext/guardian-v2/src/lib.rs:21][E: codex-rs/ext/guardian-v2/src/lib.rs:22][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:41][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:51][E: codex-rs/ext/guardian-reviewer/src/lib.rs:94]

V1 自动审批审查（child Codex、`GuardianAssessment`、circuit breaker）仍在 [approval-guardian](approval-guardian.md)。本节点覆盖 V2 crate 拆分、Luna 短路径，以及它如何挂进 app-server / host `decide_approval`。

## 能回答的问题

- `async_scorer` 和 `sync_reviewer` 各自做什么，谁先谁后？
- `features.guardianv2` 哪些字段可配置，默认阈值和 transcript 来源是什么？
- Luna 如何采样、分数如何落成 `SecurityRiskScore`，fast path 何时 `Allow`？
- 共享 transcript 现在在哪个 crate，Guardian reviewer turn 暴露哪些工具？
- app-server 如何 install V2，V1 reviewer session 为什么看不到它？

## 职责边界

| 层 | 职责 | 不是 |
|---|---|---|
| `async_scorer` | Luna 异步打分、在模型策略允许时返回 `ApprovalDecision::Allow`、把 `action_risk` 写入 `SecurityRiskScore`；另含默认关闭的 Decisions 对照采样（`GuardianV2DecisionsComparison`，只做度量，不改变审批） | 不 spawn child Codex，不产出 `GuardianAssessment` [E: codex-rs/features/src/lib.rs:559] |
| `sync_reviewer` | `GuardianExtension` + `ReviewerPool` 生命周期；`reviewer_config.rs` 收紧 child Config | 同步评估政策在 `guardian-reviewer` [E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:41] |
| `guardian-reviewer` | owns synchronous Guardian review policy：`ReviewHost`、`ReviewerPool`、`ReviewerConfig`、`GuardianAssessment`、`MAX_REVIEW_ATTEMPTS=3`、`REVIEW_TIMEOUT=90s` | 不拥有 host session runtime；attempt / 执行决策由 host 提供 [E: codex-rs/ext/guardian-reviewer/src/lib.rs:94][E: codex-rs/ext/guardian-reviewer/src/lib.rs:113][E: codex-rs/ext/guardian-reviewer/src/lib.rs:105][E: codex-rs/ext/guardian-reviewer/src/lib.rs:96][E: codex-rs/ext/guardian-reviewer/src/settings.rs:28] |
| `guardian-context` | 声明 Sync/Async 共享的 `SectionRegistry`、`collect_transcript`、truncation | 不是独立 runtime；`codex-guardian-v2` 已声明依赖并由 async scorer transcript 调用 [E: codex-rs/ext/guardian-v2/Cargo.toml:27][E: codex-rs/ext/guardian-v2/src/async_scorer/transcript.rs:29] |
| `core/src/guardian` | host：`decide_approval`、child session、fail-closed；session 配置走 `reviewer_config.rs` 的 `build_guardian_review_session_config` | 不实现 Luna classifier |
| `sync_reviewer::GuardianExtension` | 在 parent thread store 安装 reviewer pool / config builder | 不是旧独立 crate `ext/guardian`（已删除） |
| app-server `thread_extensions` | 先装 Guardian V3（未开 `Feature::GuardianV3` 时装 shadow 版），再调 `codex_guardian_v2::install` 与 `install_local_skill_trust` | 不再单独 `codex_guardian::install` [E: codex-rs/app-server/src/extensions.rs:123][E: codex-rs/app-server/src/extensions.rs:128] |

`Feature::GuardianV2` key 是 `guardianv2`，stage `UnderDevelopment`，默认关闭；`Feature::GuardianApproval` key 是 `guardian_approval`，默认开启。async scorer `on_thread_start` 在 `GuardianApproval` 关闭时直接 return；未启用 `guardianv2` 且模型目录不带 `guardian` 策略时打分被禁用。scoring 开启时才 `insert(GuardianV2Enabled)`。[E: codex-rs/features/src/lib.rs:2858][E: codex-rs/features/src/lib.rs:2753][E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:48][E: codex-rs/config/src/guardian.rs:79][E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:139]

## 关键 crate / 文件

| 文件 | 角色 |
|---|---|
| `codex-rs/ext/guardian-v2/src/lib.rs` | 公开 `install`：`async_scorer::install` 然后 `install_reviewer`。[E: codex-rs/ext/guardian-v2/src/lib.rs:21][E: codex-rs/ext/guardian-v2/src/lib.rs:22] |
| `codex-rs/ext/guardian-v2/src/async_scorer/config.rs` | 从 `features.guardianv2` 解析 `GuardianV2Config`：阈值、lag、transcript、legacy review scope。[E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:61] |
| `codex-rs/ext/guardian-v2/src/async_scorer/extension.rs` | thread start、`on_tool_start` → `score_tool`、异步分类。[E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:43][E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:201] |
| `codex-rs/ext/guardian-v2/src/async_scorer/approval.rs` | `GuardianApprovalReviewer`：读 `action_risk`，低风险返回 `ApprovalDecision::Allow`。[E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:36][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:380] |
| `codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs` | Luna WebSocket 连接池、tool-less sample。[E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:42] |
| `codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs` | `GuardianExtension`：`insert(ReviewerConfig)` 再 `ReviewerPool::<GuardianReviewSession>::new`。[E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:41][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:54][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:56][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:64] |
| `codex-rs/ext/guardian-reviewer/src/lib.rs` | 同步 review policy crate 入口与常量。[E: codex-rs/ext/guardian-reviewer/src/lib.rs:94] |
| `codex-rs/guardian-context/src/lib.rs` | `ContextTarget::{Sync,Async}`、`SectionRegistry`、`default_registry()`。[E: codex-rs/guardian-context/src/lib.rs:168][E: codex-rs/guardian-context/src/lib.rs:382][E: codex-rs/guardian-context/src/lib.rs:391] |
| `codex-rs/features/src/feature_configs.rs` | `GuardianV2ConfigToml` / transcript / review-scope 用户配置 schema。[E: codex-rs/features/src/feature_configs.rs:189] |
| `codex-rs/app-server/src/extensions.rs` | 生产路径 `codex_guardian_v2::install`。[E: codex-rs/app-server/src/extensions.rs:127] |
| `codex-rs/protocol/src/security_risk.rs` | `SecurityRiskScore` rollout/thread snapshot。[E: codex-rs/protocol/src/security_risk.rs:13] |

## 数据模型

| 实体 | 当前形态 |
|---|---|
| `GuardianV2ConfigToml` | 主要字段：`enabled`、`persist_scores`、`classifier_instructions`、`review_threshold` (0.0–1.0)、`max_tool_call_lag`、`reasoning_effort`、token 上限、`transcript`、`review_scope`，另有 elastic budgeting 与 `transcript_mode` 等。`free_guardian`、`thread_context`、`async_classifier_mode` 仅为兼容保留，已忽略。[E: codex-rs/features/src/feature_configs.rs:189][E: codex-rs/features/src/feature_configs.rs:231] |
| `GuardianV2TranscriptSource` | `tool_calls` / `tool_outputs` / `reasoning`。[E: codex-rs/features/src/feature_configs.rs:128] |
| `GuardianV2Config` | runtime 解析结果，本地配置缺省字段再由模型目录的 `guardian_v2` defaults 补齐。无自定义 classifier 时默认 `review_threshold=0.5`；有自定义 instructions 且未写阈值则用 legacy `0.8`。`reasoning_effort=Low`，action token 默认 10_000（夹在 100–100_000），`max_tool_call_lag` 默认 2，`persist_scores` 默认 false，`reuse_parent_compaction` 默认 true，transcript 默认 sources=`[ToolCalls, ToolOutputs]`，`include_images` 默认 true。[E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:33][E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:34][E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:32][E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:35][E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:253][E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:337] |
| `GuardianModelPolicy` | 按类别（computer use、shell、file changes、mcp、network、permissions、other tools）给出 `Disabled`/`Synchronous`/`Adaptive`，优先取模型目录的 `guardian` 策略；目录缺省时由 `GuardianPolicyLoader` 从 legacy `review_scope` 构造：`computer_use_only` 默认 true，只有 computer use 为 `Adaptive`，其余为 `Synchronous`。但若模型元数据可用且 `node_repl_auto_review_required` 为 false，缺省策略的 computer use 也降为 `Synchronous`。requirements 可进一步收紧。[E: codex-rs/protocol/src/openai_models/guardian.rs:41][E: codex-rs/config/src/guardian.rs:68][E: codex-rs/config/src/guardian.rs:29][E: codex-rs/config/src/guardian.rs:71][E: codex-rs/config/src/guardian.rs:73][E: codex-rs/config/src/guardian.rs:82] |
| `LunaSamplerConfig` | provider、HTTP factory、agent-identity policy、session/thread id、originator、service tier、`luna_compaction_hash`、`max_input_tokens`、metrics 等。[E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:50] |
| `LunaSamplingRequest` | trusted `instructions`、optional parent compaction、`reasoning_effort`、parent/root turn id、parent response id 等；evidence `input` 字段只在 `cfg(test)` 下存在。[E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:92][E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:102][E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:103] |
| `SecurityRiskScore` | `BTreeMap<String, f64>` + optional `call_id` / `action` / `sampled_at`。doc comment 要求它不进 model-visible context。[E: codex-rs/protocol/src/security_risk.rs:13][I] |
| `ToolPolicy`（reviewer） | `reviewer_tool_policy()` 只放行 `exec_command`、`write_stdin`、`environment_info`、`view_image`、`exec`、`wait`，并要求 managed sandbox 与 unified exec。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/ext/guardian-reviewer/src/settings.rs:58] |

## 控制流

1. app-server `thread_extensions()` 调用 `codex_guardian_v2::install(...)`：`async_scorer::install` 然后 `install_reviewer`。[E: codex-rs/app-server/src/extensions.rs:127][E: codex-rs/ext/guardian-v2/src/lib.rs:21][E: codex-rs/ext/guardian-v2/src/lib.rs:22]
2. async scorer `on_thread_start` 在 `Feature::GuardianApproval` 关闭时 early-return。`policy.scoring_enabled()`（任一类别为 `Adaptive`）为真时才 `insert(GuardianV2Enabled)`。推理配置建立失败只 emit warning 并返回；成功后 thread store 放入 `LunaSampler`、`GuardianV2Config`，仅在应启动后台打分时 `prewarm`（User 审批或 Full Access 下不预热）。[E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:48][E: codex-rs/protocol/src/openai_models/guardian.rs:81][E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:139][E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:92][E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:146]
3. sampler 模型固定 `gpt-5.6-luna`。非 test 初始打开 8 条 Responses WebSocket，并发分类与 socket 上限均为 16，输出上限 8KiB。[E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:42][E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:45][E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:46][E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:47][E: codex-rs/ext/guardian-v2/src/async_scorer/sampler/connection_pool.rs:132]
4. `on_tool_start` 调用 `score_tool`：按 policy 决定是否分类（`scores_tool` 只接受 `Adaptive` 类别），异步采样不阻塞 tool 执行。[E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:201][E: codex-rs/ext/guardian-v2/src/async_scorer/coverage.rs:18][I]
5. 首个非空文本增量即作为完整分类结果，必须恰为 `"high"` 或 `"low"`，映射为 `action_risk` `1.0` / `0.0`。`publish` 只接受更新的 `sampled_at`；`persist_scores` 且非 ephemeral 才 `append_rollout_items`。[E: codex-rs/ext/guardian-v2/src/async_scorer/sampler/execution.rs:366][E: codex-rs/ext/guardian-v2/src/async_scorer/classification.rs:418][E: codex-rs/ext/guardian-v2/src/async_scorer/score.rs:164][E: codex-rs/ext/guardian-v2/src/async_scorer/classification.rs:458]
6. Host `decide_approval` 把 `ReviewRequest` 交给 `.decide(&session.services.extensions)`；cancel 后强制 `Abort`。[E: codex-rs/core/src/guardian/decision.rs:259][E: codex-rs/core/src/guardian/decision.rs:263]
7. V2 `GuardianApprovalReviewer` 在 full access 时直接 `Allow`；不强制 Guardian 且 reviewer 为 User 或 approval policy 不是 `OnRequest`/`Granular` 时返回 `AskUser`。否则按 `policy.review_mode(category)` 处理：`Disabled` 且不强制 Guardian 时返回 `AskUser`；非 `Adaptive` 记 `out_of_scope` 并走同步审查。`Adaptive` 且不要求 fresh review 时，若有 `serving_assessment` 则按其结论放行或升级；否则检查缓存分数，要求 `score < review_threshold`、authorization 未变、lag 未超限等条件才 `Allow`（node REPL 的首个 computer-use 调用可无分数放行）。缺分、分数 ≥ 阈值、stale score 等作为 reason 交给 `synchronous_reviewer`；同步审查进行中迟到的低风险分数仍可通过 `async_approval` 送达。[E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:62][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:65][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:72][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:122][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:136][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:380][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:210][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:216]

`auto_review_required_for_model` 使 `model_requires_review` 与 `require_guardian` 为真；`require_synchronous_review` 则来自调用方选项、hook 改写输入、`AttachedReviewer` 以及 serving assessment 的授权校验。reviewer routing 把 `require_synchronous_review`、`model_requires_review && !async_enabled`、cancel、retry、escalated exec 映射为 `require_fresh_review`。[E: codex-rs/core/src/guardian/decision.rs:141][E: codex-rs/core/src/guardian/decision.rs:167][E: codex-rs/core/src/guardian/decision.rs:243][E: codex-rs/ext/guardian-reviewer/src/routing.rs:125]

`sync_reviewer::GuardianExtension::on_thread_start` 对 internal session 直接 return；non-internal 才 `insert(ReviewerConfig)`（`build_reviewer_config`）并 `get_or_init(ReviewerPool::<GuardianReviewSession>::new)`。[E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:51][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:54][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:56][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:63][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:64]

## Luna 采样与 compaction

`select_parent_compaction` 按 `GuardianContextMode` 选 checkpoint。分类失败时作废该 action 的分数并发布 fail-closed `action_risk=1.0`。[E: codex-rs/ext/guardian-v2/src/async_scorer/parent_compaction.rs:25][E: codex-rs/ext/guardian-v2/src/async_scorer/score.rs:189][E: codex-rs/ext/guardian-v2/src/async_scorer/classification.rs:476]

被 supersede 的请求返回 `LunaSamplerError::Superseded`，不覆盖已有分数。[E: codex-rs/ext/guardian-v2/src/async_scorer/classification.rs:409]

V1 reviewer 另有 `Feature::GuardianReuseParentCompaction`（Stable，默认开），那是 child Codex session 的 compaction 复用，不是 Luna hash 比较。[E: codex-rs/features/src/lib.rs:2788][E: codex-rs/features/src/lib.rs:2791][E: codex-rs/features/src/lib.rs:2792]

## 与 V1 reviewer 的隔离

Isolated delegate 使用 `empty_extension_registry()`，不继承 parent 上的 V2 / MCP / skills 等 extensions。[E: codex-rs/core/src/codex_delegate.rs:99]

`is_basic_session_source` 现由 `guardian-reviewer` 提供、core 再导出，用于识别 guardian reviewer session。[E: codex-rs/ext/guardian-reviewer/src/session.rs:10][E: codex-rs/core/src/guardian/mod.rs:68]

`sync_reviewer::build_reviewer_config` 把 `model_post_turn_compact_threshold_percent` 置 0、approval `Never`，并 disable Collab / MultiAgentV2 / GuardianV2 / Apps / Plugins / hooks 等（`GuardianConversationHistoryTools` 开启时保留 Apps）。[E: codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs:17][E: codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs:27][E: codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs:43]

Guardian reviewer 工具面由 `reviewer_tool_policy()` 限定 allowlist 并设 `require_managed_sandbox: true`。planner `add_core_tool_sources` 在该 flag 下要求 thread 与所有 selected environment 的 permission profile 都是 `Managed`，否则跳过其余 core tools（检查之前按条件注册的 `environment_info` 除外）；MCP 仍在其后经 `append_mcp_tools` 处理。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:58][E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:239]

## 设计动机与权衡

- V2 把“便宜的 Luna 打分”和“贵的 child Codex 审查”拆开：低风险动作可以跳过 V1 session，高风险仍走 fail-closed 的 V1 assessment。[E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:380][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:210][I]
- 分类在 `on_tool_start` 异步进行，是为了不把 Luna 延迟加到每条 tool 的关键路径；代价是 approval 可能先于分数到达，此时 V2 先进入同步审查，迟到的低风险分数可经 `async_approval` 送达。[E: codex-rs/ext/guardian-v2/src/async_scorer/extension.rs:201][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:216][I]
- 模型目录缺省策略下最多只有 computer use 走 `Adaptive`，避免普通 shell 被低分自动放行。[E: codex-rs/config/src/guardian.rs:36][I]
- `guardian-reviewer` 把同步审查政策从 host runtime 拆出，v2 `sync_reviewer` 只负责把 host 放进 thread store。[E: codex-rs/ext/guardian-reviewer/src/lib.rs:113][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:264][I]
- `guardian-context` 把 Sync/Async 的 section 收集做成可复用 registry，避免两套 truncation 继续分叉；async scorer transcript 已接入 `default_registry`。[E: codex-rs/guardian-context/src/lib.rs:391][E: codex-rs/ext/guardian-v2/src/async_scorer/transcript.rs:29][I]

## Gotcha

- 生产 `codex_guardian_v2::install` 只有 app-server `thread_extensions`。`empty_extension_registry()` isolated delegate 不会 install V2。`codex-rs/mcp-server` 已删除。[E: codex-rs/app-server/src/extensions.rs:127][E: codex-rs/core/src/codex_delegate.rs:99]
- V2 短路径返回 `ApprovalDecision::Allow`（含 full access），`Disabled` 类别在不强制 Guardian 时返回 `AskUser`。高风险是 deferred / 交给 synchronous reviewer，不是 V2 deny。[E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:62][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:72]
- Luna 输出不再是 structured `{ scores: { action_risk } }`，而是第一个输出 token `high` / `low`。[E: codex-rs/ext/guardian-v2/src/async_scorer/classification.rs:418][E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:37]
- 默认 transcript 含 tool calls/outputs，并可带 images；要加 reasoning 必须配置 `features.guardianv2.transcript.sources`。[E: codex-rs/ext/guardian-v2/src/async_scorer/config.rs:356]
- Luna 输出超过 8KiB 或缺少 assistant text 会失败；分类失败写 fail-closed 高分，后续 `Adaptive` approval 因此转同步审查。[E: codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs:45][E: codex-rs/ext/guardian-v2/src/async_scorer/score.rs:189]
- `sync_reviewer/reviewer_config.rs` 仍负责 child Config 覆写；同步评估政策在 `ext/guardian-reviewer`。`prompt.rs` 不在 v2 crate。
- `core/src/guardian/{coverage,decision,input_budget,request_budget,review_request,review_session_*}.rs` 仍属 host / V1 节点，不要另建 wiki 文件。

## Sources

- `codex-rs/ext/guardian-v2/src/async_scorer/sampler/connection_pool.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/sampler/execution.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/score.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/classification.rs`
- `codex-rs/ext/guardian-v2/src/lib.rs`
- `codex-rs/ext/guardian-v2/Cargo.toml`
- `codex-rs/ext/guardian-v2/src/async_scorer/mod.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/config.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/extension.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/approval.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/sampler.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/transcript.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/coverage.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/parent_compaction.rs`
- `codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs`
- `codex-rs/ext/guardian-v2/src/sync_reviewer/reviewer_config.rs`
- `codex-rs/ext/guardian-reviewer/src/lib.rs`
- `codex-rs/ext/guardian-reviewer/src/review.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`
- `codex-rs/guardian-context/src/lib.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/features/src/feature_configs.rs`
- `codex-rs/app-server/src/extensions.rs`
- `codex-rs/protocol/src/security_risk.rs`
- `codex-rs/core/src/guardian/decision.rs`
- `codex-rs/core/src/guardian/review.rs`
- `codex-rs/core/src/guardian/review_session.rs`
- `codex-rs/core/src/guardian/review_session_context.rs`
- `codex-rs/core/src/guardian/reviewer_config.rs`
- `codex-rs/core/src/codex_delegate.rs`
- `codex-rs/ext/extension-api/src/registry.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/config/src/guardian.rs`
- `codex-rs/protocol/src/openai_models/guardian.rs`
- `codex-rs/ext/guardian-reviewer/src/session.rs`
- `codex-rs/ext/guardian-reviewer/src/routing.rs`

## 相关

- [Guardian V1 自动审批审查](approval-guardian.md)
- [Approval policy](approval-policy.md)
- [request_permissions 工具](../../surface/tools/request-permissions.md)
- [Tool router](tool-router.md)
