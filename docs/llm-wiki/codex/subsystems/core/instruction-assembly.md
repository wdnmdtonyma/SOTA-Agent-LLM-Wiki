---
id: subsys.core.instruction-assembly
title: 指令/prompt 装配
kind: subsystem
tier: T2
source: [codex-rs/core/src/context/agent_message_board_notification.rs, codex-rs/context-fragments/src/fragment.rs, codex-rs/ext/extension-api/src/contributors/prompt.rs, codex-rs/core/src/context/mod.rs, codex-rs/core/src/context/environment_context.rs, codex-rs/core/src/context/environments_instructions.rs, codex-rs/core/src/context/world_state/mod.rs, codex-rs/core/src/context/world_state/environment.rs, codex-rs/core/src/context/world_state/environments_instructions.rs, codex-rs/core/src/context/world_state/permissions.rs, codex-rs/core/src/context/world_state/collaboration_mode.rs, codex-rs/core/src/context/world_state/realtime.rs, codex-rs/core/src/context/world_state/apps_instructions.rs, codex-rs/core/src/context/world_state/plugins_instructions.rs, codex-rs/core/src/context/world_state/model.rs, codex-rs/core/src/session/world_state.rs, codex-rs/core/src/session/step_settings.rs, codex-rs/core/src/context/apps_instructions.rs, codex-rs/ext/skills/src/fragments.rs, codex-rs/ext/skills/src/extension.rs, codex-rs/ext/skills/src/host_prompt.rs, codex-rs/core/src/context/available_plugins_instructions.rs, codex-rs/core/src/context/plugin_instructions.rs, codex-rs/core/src/context/recommended_plugins_instructions.rs, codex-rs/core/src/context/user_instructions.rs, codex-rs/core/src/context_manager/updates.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/agents_md.rs, codex-rs/core/src/event_mapping.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/models-manager/src/model_info.rs, codex-rs/features/src/lib.rs]
symbols: [ContextualUserFragment, RenderedFragment, PromptSlot, WorldState, WorldStateSection, EnvironmentsState, EnvironmentsInstructionsState, PermissionsState, AppsInstructionsState, PluginsInstructionsState, UserInstructions, ModelInstructionsState, AgentMessageBoardNotification, Session::prepare_initial_context, Session::build_initial_context_with_world_state, Session::build_world_state_for_step, LoadedAgentsMd, SkillInstructions, AvailableSkillsInstructions]
related: [subsys.core.context-manager, subsys.core.turn-engine, subsys.core.memory, subsys.core.approval-guardian]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 指令/prompt 装配是 Codex 把模型切换说明、权限、developer instructions、apps/skills/plugins、extension prompt fragments、AGENTS.md/world-state user context、token budget 和 environment context 聚合成 model-visible `ResponseItem` 的过程；`ContextualUserFragment` trait 位于 `codex-rs/context-fragments/src/fragment.rs`，由 `core/src/context/mod.rs` re-export。skills 的 catalog 与 explicit injection fragment 在 `ext/skills`。[E: codex-rs/core/src/session/mod.rs:6015][E: codex-rs/context-fragments/src/fragment.rs:56][E: codex-rs/ext/skills/src/fragments.rs:14]

## 能回答的问题

- `ContextualUserFragment` 如何渲染 role、marker 和 `ResponseItem::Message`？
- `Session::prepare_initial_context` 当前按什么顺序构造 developer / standalone / contextual user items？
- steady-state settings diff 覆盖哪些 fragment，哪些仍只在 initial context 路径出现？
- AGENTS.md / configured user instructions 为什么是 user-role contextual fragment？
- apps、skills、plugins、recommended plugins 与 extension prompt contributors 分别进入哪个 prompt slot？
- personality 还是独立 world-state section 吗？`# Personality` 段何时被剥掉？

## 职责边界

`codex-rs/context-fragments` 定义通用 fragment trait；`codex-rs/core/src/context/` 提供内置 fragment 类型；skills 在 `ext/skills`；full-context 装配由 `Session::prepare_initial_context`（返回 `PreparedInitialContext`，之后按 window ids `render`）决定，`build_initial_context_with_world_state` 是其包装；steady-state diff 由 `record_step_context` 经 `render_step_world_state` 生成。[E: codex-rs/core/src/session/mod.rs:6015][E: codex-rs/core/src/session/mod.rs:5997][E: codex-rs/core/src/session/mod.rs:555][E: codex-rs/core/src/session/mod.rs:6444] model sampling 和 tool dispatch 属于 turn engine。[I]

## 关键 crate/文件

- `codex-rs/context-fragments/src/fragment.rs`: `RenderedFragment` 保存 role 与 annotated content；`ContextualUserFragment` 规定 `role()`、`content_kind()`、`markers()`、`body()`、`type_markers()`、`render()` 和 `into()`；有 marker 时 `render()` 拼接 start/body/end，无 marker 时只返回 body。[E: codex-rs/context-fragments/src/fragment.rs:11][E: codex-rs/context-fragments/src/fragment.rs:56][E: codex-rs/context-fragments/src/fragment.rs:78][E: codex-rs/context-fragments/src/fragment.rs:94][E: codex-rs/context-fragments/src/fragment.rs:121]
- `codex-rs/ext/extension-api/src/contributors/prompt.rs`: `PromptSlot` 现为 `DeveloperPolicy`、`DeveloperCapabilities`、`ContextWindow`。旧的 ContextualUser / SeparateDeveloper slot 已删除。[E: codex-rs/ext/extension-api/src/contributors/prompt.rs:11]
- `codex-rs/core/src/context/mod.rs`: 内置 context fragments 的 module/re-export 表；这里把 `ContextualUserFragment` 从 `codex_context_fragments` 暴露给 core。[E: codex-rs/core/src/context/mod.rs:4][E: codex-rs/core/src/context/mod.rs:14][E: codex-rs/core/src/context/mod.rs:67]
- `codex-rs/core/src/session/mod.rs`: `prepare_initial_context` 汇总 developer / contextual user / standalone items 并构造 `ResponseItem` 列表。[E: codex-rs/core/src/session/mod.rs:6015][E: codex-rs/core/src/session/mod.rs:6022][E: codex-rs/core/src/session/mod.rs:6024]
- `codex-rs/core/src/context_manager/updates.rs`: 把 `RenderedFragment` 组装成消息，并按 role 与 `Placement` 合并 world-state updates。[E: codex-rs/core/src/context_manager/updates.rs:9][E: codex-rs/core/src/context_manager/updates.rs:20]
- `codex-rs/ext/skills/src/fragments.rs` 与 `extension.rs` / `host_prompt.rs`: available-skills developer fragment、host/executor catalog rendering，以及 explicit skill injection 的 user-role `<skill>` fragment。旧的 `core-skills/src/skill_instructions.rs` 已不存在。[E: codex-rs/ext/skills/src/fragments.rs:14][E: codex-rs/ext/skills/src/fragments.rs:42][E: codex-rs/ext/skills/src/fragments.rs:87][E: codex-rs/ext/skills/src/host_prompt.rs:95]
- `codex-rs/core/src/session/world_state.rs`: `build_world_state_for_step` 按固定顺序添加 typed sections（command sessions、top-level tools、model、token budget、context-window guidance、realtime、AGENTS.md、permissions、collaboration、persistent mode、environment、apps/plugins、deferred tools、extension sections、multi-agent mode、model catalog、managed developer instructions 等）。[E: codex-rs/core/src/session/world_state.rs:149][E: codex-rs/core/src/session/world_state.rs:312][E: codex-rs/core/src/session/world_state.rs:344][E: codex-rs/core/src/session/world_state.rs:416][E: codex-rs/core/src/session/world_state.rs:628][E: codex-rs/core/src/session/world_state.rs:678]
- `codex-rs/core/src/session/step_settings.rs`: `StepSettings.personality` 是 step 级 personality 权威值；`ResolvedStepSettings::personality()` 读它。[E: codex-rs/core/src/session/step_settings.rs:43][E: codex-rs/core/src/session/step_settings.rs:150]
- `codex-rs/core/src/context/world_state/model.rs`: `ModelInstructionsState` 在 model slug 变化时注入 developer model-switch fragment。[E: codex-rs/core/src/context/world_state/model.rs:29][E: codex-rs/core/src/context/world_state/model.rs:87]
- `codex-rs/prompts/src/model_instructions.rs` / `codex-rs/models-manager/src/model_info.rs`: `render_model_instructions` 返回 catalog template；`Personality::None` 的 `# Personality` H1 剥离发生在 models-manager `strip_personality_section`。[E: codex-rs/prompts/src/model_instructions.rs:8][E: codex-rs/models-manager/src/model_info.rs:55][E: codex-rs/models-manager/src/model_info.rs:62]
- `codex-rs/core/src/agents_md.rs`: AGENTS.md discovery 从 project root 到 cwd 收集候选文件，`LoadedAgentsMd::legacy_text` 在 user/internal instructions 到 project instructions 的边界插入 `AGENTS_MD_SEPARATOR`。[E: codex-rs/core/src/agents_md.rs:218][E: codex-rs/core/src/agents_md.rs:248][E: codex-rs/core/src/agents_md.rs:259][E: codex-rs/core/src/agents_md.rs:496][E: codex-rs/core/src/agents_md.rs:518]

## 数据模型

`ContextualUserFragment::into` 经 `render_fragment()` 生成 `RenderedFragment`，再 `From` 成 `ResponseItem::Message`：role 来自 concrete fragment 的 `role()`，content 是 annotated input text。旧的 `into_response_input_item` 已删除。[E: codex-rs/context-fragments/src/fragment.rs:110][E: codex-rs/context-fragments/src/fragment.rs:121][E: codex-rs/context-fragments/src/fragment.rs:38]

`EnvironmentsState` 当前可以表达 multiple environments、date/timezone、network、filesystem permission profile 和 subagents；`from_turn_context_with_environments` 从 `TurnContext` 和 `TurnEnvironmentSnapshot` 构造环境，再附加 workspace roots / permission profile 文件系统上下文，session world-state builder 负责附加 subagents。[E: codex-rs/core/src/context/world_state/environment.rs:65][E: codex-rs/core/src/context/world_state/environment.rs:93][E: codex-rs/core/src/context/world_state/environment.rs:172][E: codex-rs/core/src/session/world_state.rs:500]

Deferred executor 开启时，`EnvironmentsInstructionsState` 额外注入 generic execution-environment guidance，说明 starting environment 尚不可用且只应在任务确实依赖它时等待。Apps/plugins availability 也已变成 typed world-state sections，状态从 unavailable → available 时可通过 deterministic diff 补发，而不是只在首轮 hard-code。[E: codex-rs/core/src/context/environments_instructions.rs:36][E: codex-rs/core/src/context/world_state/environments_instructions.rs:11][E: codex-rs/core/src/session/world_state.rs:515][E: codex-rs/core/src/session/world_state.rs:550][E: codex-rs/core/src/session/world_state.rs:564]

AGENTS.md/configured instructions 使用 `UserInstructions` fragment，role 固定是 `user`，marker 是 `# AGENTS.md instructions` / `</INSTRUCTIONS>`；`body()` 把可选 directory 和 `<INSTRUCTIONS>` 包进正文。[E: codex-rs/core/src/context/user_instructions.rs:13][E: codex-rs/core/src/context/user_instructions.rs:22][E: codex-rs/core/src/context/user_instructions.rs:30][E: codex-rs/core/src/context/user_instructions.rs:34]

`AgentMessageBoardNotification` 现在只用于识别旧 rollout 里保存的 board notice（新通知走 agent mail）：unit struct、role `assistant`、空 body，`type_markers()` 识别 `<agent_message_board_notification>`。[E: codex-rs/core/src/context/agent_message_board_notification.rs:8][E: codex-rs/core/src/context/agent_message_board_notification.rs:23][E: codex-rs/core/src/context/contextual_user_message.rs:27]

## Initial context 控制流

1. `prepare_initial_context` 先取 `world_state.render_full_with_host_roster()` 的 snapshot 与 updates，再建立 `developer_sections`、`contextual_user_sections`、`standalone_items` 与 `context_window_hints`；window ids 在 `render` 时才填入 token-budget hint。[E: codex-rs/core/src/session/mod.rs:6020][E: codex-rs/core/src/session/mod.rs:6015][E: codex-rs/core/src/session/mod.rs:573]
2. model 身份与 instructions 由 world-state model section 提供，`render_model_instructions(model_info)` 生成文本；model-switch fragment 插到 developer bundle 最前。personality 不是独立 section，`# Personality` 段由 models-manager `strip_personality_section` 剥离。[E: codex-rs/core/src/session/world_state.rs:172][E: codex-rs/core/src/session/mod.rs:6170][E: codex-rs/models-manager/src/model_info.rs:62]
3. 普通 developer instructions 进入聚合 developer bundle；guardian reviewer source 跳过该分支，在最后一个 fragment run 里作为单独的 `GuardianPolicy` developer item 追加。[E: codex-rs/core/src/session/mod.rs:6026][E: codex-rs/core/src/session/mod.rs:6247]
4. Skills catalog 由 skills extension 提供；collaboration、realtime、execution-environment guidance、apps/plugin availability 等来自 world-state sections 或 extension contributors。[E: codex-rs/core/src/session/world_state.rs:329][E: codex-rs/core/src/session/world_state.rs:515][E: codex-rs/core/src/session/world_state.rs:550][E: codex-rs/core/src/session/world_state.rs:429]
5. recommended plugins 是 developer section，候选来自 step 的 `ToolSuggestCandidates` 或 prompt-only 推荐加载；available plugins 是 world-state section。[E: codex-rs/core/src/session/mod.rs:6061][E: codex-rs/core/src/session/mod.rs:6208][E: codex-rs/core/src/session/world_state.rs:564]
6. `contribute_thread_context` 按 `PromptSlot` 分流：`ContextWindow` 进入 window hints，`DeveloperPolicy` / `DeveloperCapabilities` 进入 developer sections；`contribute_turn_context` 全部进入 developer sections。[E: codex-rs/core/src/session/mod.rs:6068][E: codex-rs/core/src/session/mod.rs:6076][E: codex-rs/core/src/session/mod.rs:6079][E: codex-rs/core/src/session/mod.rs:5975]
7. 需要 window identity 时才带 context-window hints；仅当 token budget 开启、未启用 history notes 且无 notes 配置时，回退调用 MCP `notes.thread_hint`。world-state 的 developer fragments 进入 developer sections（multi-agent mode、role instructions、managed instructions、standalone 单独处理），user fragments 进入 contextual user sections。[E: codex-rs/core/src/session/mod.rs:6101][E: codex-rs/core/src/session/mod.rs:6105][E: codex-rs/core/src/session/mod.rs:6173]
8. 每个 fragment run 依次产出：聚合 developer message、standalone items（window hint 在首段最前）、initial multi-agent-mode、聚合 contextual user message、guardian developer message（仅最后一段）、managed developer instructions（所在段）；遇到非 fragment 的 item 会切段。返回值分为 prefix 与其余 items。[E: codex-rs/core/src/session/mod.rs:6223][E: codex-rs/core/src/session/mod.rs:6224][E: codex-rs/core/src/session/mod.rs:6237][E: codex-rs/core/src/session/mod.rs:6250][E: codex-rs/core/src/session/mod.rs:6148]

## Steady-state update 控制流

world-state sections 各自实现 diff，`record_step_context` 经 `render_step_world_state` 取得 fragments，用 `merge_world_state_updates` 合并，发布 model-visible items 之后再持久化 world-state。首次发布走 `try_publish_initial_context`。[E: codex-rs/core/src/session/mod.rs:6470][E: codex-rs/core/src/session/mod.rs:6473][E: codex-rs/core/src/session/mod.rs:6571][E: codex-rs/core/src/session/mod.rs:6487]

当 `TurnContextItem` 变化时，session 另外调用 `build_turn_context_contribution_items`（extension `contribute_turn_context`）。[E: codex-rs/core/src/session/mod.rs:5965][E: codex-rs/core/src/session/mod.rs:6551]

## 设计动机与权衡

初始装配把 developer sections 与 contextual user sections 分开聚合，说明 Codex 有意把 policy/capability 指令与 workspace/user-context scaffold 分 role 发送；standalone items 与单独追加的 guardian policy 让 token-budget metadata、multi-agent hint、guardian policy 各自成为独立 item。[E: codex-rs/core/src/session/mod.rs:6015][E: codex-rs/core/src/session/mod.rs:6223][I]

marker-based matching 只对有 start/end marker 的 fragment 生效；空 marker fragment 不会匹配任意 text，这降低了 context filtering 误删普通正文的风险。[E: codex-rs/context-fragments/src/fragment.rs:163][E: codex-rs/context-fragments/src/fragment.rs:164][I]

## gotcha

- Memory developer instructions 通过 extension `contribute_thread_context` 注入，core 没有硬编码 memory 分支。[E: codex-rs/core/src/session/mod.rs:6068][I]
- Available skills catalog 由 `codex-rs/ext/skills` 渲染成 developer fragment；host explicit skill injection 也由同 crate 的 `SkillInstructions` 渲染成 user-role `<skill>` fragment，不再经过已删除的 `codex_core_skills`。[E: codex-rs/ext/skills/src/fragments.rs:42][E: codex-rs/ext/skills/src/fragments.rs:87][E: codex-rs/ext/skills/src/fragments.rs:105][E: codex-rs/ext/skills/src/host_prompt.rs:95]
- `host_skills` world-state section 有特殊排序处理。[E: codex-rs/core/src/context/world_state/mod.rs:940]
- steady-state path 统一走 world-state diff，只有 extension turn-context contributors 在 `TurnContextItem` 变化时额外运行。[E: codex-rs/core/src/session/mod.rs:6470][E: codex-rs/core/src/session/mod.rs:6551]
- `personality_spec_instructions.rs` 与 `world_state/personality.rs` 已删除，不要再按独立 `<personality_spec>` fragment 装配。`event_mapping` 仍识别历史消息里的 `<personality_spec>` marker，只为兼容旧 transcript。[E: codex-rs/core/src/event_mapping.rs:53][E: codex-rs/core/src/context/world_state/mod.rs:12]
- 配置 `personality` 为 `Personality::None` 且没有自定义 `base_instructions` 时，models-manager 会从 `instructions_template` 剥掉 `# Personality` H1 段；自定义 `base_instructions` 则整段替换 template。`Feature::Personality` 已是 `Removed`，不参与门控。这不是 TUI `/personality` picker。[E: codex-rs/models-manager/src/model_info.rs:52][E: codex-rs/features/src/lib.rs:3015][E: codex-rs/models-manager/src/model_info.rs:47][E: codex-rs/models-manager/src/model_info.rs:63][E: codex-rs/models-manager/src/model_info.rs:62]

## Sources

- `codex-rs/core/src/context/agent_message_board_notification.rs`
- `codex-rs/context-fragments/src/fragment.rs`
- `codex-rs/ext/extension-api/src/contributors/prompt.rs`
- `codex-rs/core/src/context/mod.rs`
- `codex-rs/core/src/context/environment_context.rs`
- `codex-rs/core/src/context/environments_instructions.rs`
- `codex-rs/core/src/context/world_state/mod.rs`
- `codex-rs/core/src/context/world_state/environment.rs`
- `codex-rs/core/src/context/world_state/environments_instructions.rs`
- `codex-rs/core/src/context/world_state/permissions.rs`
- `codex-rs/core/src/context/world_state/collaboration_mode.rs`
- `codex-rs/core/src/context/world_state/realtime.rs`
- `codex-rs/core/src/context/world_state/apps_instructions.rs`
- `codex-rs/core/src/context/world_state/plugins_instructions.rs`
- `codex-rs/core/src/context/world_state/model.rs`
- `codex-rs/core/src/session/world_state.rs`
- `codex-rs/core/src/session/step_settings.rs`
- `codex-rs/core/src/event_mapping.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/models-manager/src/model_info.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/core/src/context/apps_instructions.rs`
- `codex-rs/ext/skills/src/fragments.rs`
- `codex-rs/ext/skills/src/extension.rs`
- `codex-rs/ext/skills/src/host_prompt.rs`
- `codex-rs/core/src/context/available_plugins_instructions.rs`
- `codex-rs/core/src/context/plugin_instructions.rs`
- `codex-rs/core/src/context/recommended_plugins_instructions.rs`
- `codex-rs/core/src/context/user_instructions.rs`
- `codex-rs/core/src/context_manager/updates.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/agents_md.rs`

## 相关

- [Context manager](context-manager.md) — `reference_context_item` 与 settings diff baseline。
- [Turn 引擎](turn-engine.md) — initial context、skills/plugins 和 user input 何时进入 turn history。
- [长期 Memory](memory.md) — memory prompt contributor 和 memory tools 如何接入 extension surface。
- [Guardian 审批流](approval-guardian.md) — guardian policy prompt 的 separate developer item。
