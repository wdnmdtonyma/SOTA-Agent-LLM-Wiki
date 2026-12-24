---
id: tool.spawn-agent-v2
title: spawn_agent (V2) 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/multi_agent_tool.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents_v2.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs, codex-rs/core/src/thread_spawn.rs, codex-rs/core/src/agent/child_config.rs, codex-rs/core/src/session/multi_agents.rs, codex-rs/core/src/session/world_state.rs, codex-rs/core/src/config/mod.rs, codex-rs/protocol/src/agent_path.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/core/src/agent/role.rs]
symbols: [create_spawn_agent_tool_v2, SpawnAgentHandlerV2, multi_agents_v2::spawn::Handler, multi_agents_v2::SpawnAgentArgs, thread_spawn::spawn, SpawnAgentOptions, apply_spawn_agent_role, session_usage_hints]
related: [spine.trace-subagent, subsys.core.tool-system, subsys.core.collaboration-modes]
evidence: explicit
status: verified
updated: c38deaad74
---

> `spawn_agent` V2 是 MultiAgentV2（V3 runtime 共用）协作工具集中创建子 agent 的 function tool；它用 `task_name` 生成 canonical task path。handler 只做参数解析和上报，子 agent 的准备与启动在 `core/src/thread_spawn.rs`；角色文件由 `codex-rs/agent-roles` 加载，spawn 时经 `apply_spawn_agent_role` 应用到 child config。

## Identity

| 项 | 当前源码事实 |
|---|---|
| wire name | `spawn_agent`，由 V2 handler 的 `tool_name()` 返回。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:36] |
| spec builder | `create_spawn_agent_tool_v2` 返回 `ToolSpec::Function(ResponsesApiTool)`，工具名同样是 `spawn_agent`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:163][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:164] |
| handler | `multi_agents_v2.rs` re-export `spawn::Handler as SpawnAgentHandler`，`spec_plan.rs` 用别名 `SpawnAgentHandlerV2` 注册。[E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:31][E: codex-rs/core/src/tools/spec_plan.rs:61][E: codex-rs/core/src/tools/spec_plan.rs:1988] |
| payload kind | handler 只匹配 `ToolPayload::Function`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:204] |

## 注册与门控

`add_collaboration_tools` 在 `native_tools`（`collab_tools_enabled`）或 `can_spawn_v2`（V2 runtime 且 `model_allows_delegation`）时进入；只有两者都成立才注册 `spawn_agent`（hosted spawn 只共享 `list_agent_models`，随即返回）。`send_message` 在 `!disable_direct_message` 时加入，`followup_task` 还要求不是 V3。`wait_agent` 受 `wait_agent_enabled` 门控；V3 注册 `stop_agent`、V2 注册 `interrupt_agent`，`list_agents` 随 V2/V3 分支注册。开启 `ModelCatalogLookup`、暴露 model override 且 tool policy 允许 `spawn_agent` 时另注册 `list_agent_models`。[E: codex-rs/core/src/tools/spec_plan.rs:1888][E: codex-rs/core/src/tools/spec_plan.rs:1889][E: codex-rs/core/src/tools/spec_plan.rs:1891][E: codex-rs/core/src/tools/spec_plan.rs:1958][E: codex-rs/core/src/tools/spec_plan.rs:1977][E: codex-rs/core/src/tools/spec_plan.rs:1980][E: codex-rs/core/src/tools/spec_plan.rs:2023][E: codex-rs/core/src/tools/spec_plan.rs:2025][E: codex-rs/core/src/tools/spec_plan.rs:2040][E: codex-rs/core/src/tools/spec_plan.rs:2053][E: codex-rs/core/src/tools/spec_plan.rs:2064][E: codex-rs/core/src/tools/spec_plan.rs:2079]

V2 的 `collab_tools_enabled` 不是“有 agent path 就开”。它要求 `!disable_native_tools`；子 agent（`session_source.get_agent_path()` 有值）还要求当前 `model_info.multi_agent_version` 声明 `uses_v2_runtime()`，否则是 leaf worker。[E: codex-rs/core/src/tools/spec_plan.rs:1044][E: codex-rs/core/src/tools/spec_plan.rs:1045][E: codex-rs/core/src/tools/spec_plan.rs:1030][E: codex-rs/core/src/tools/spec_plan.rs:1031][E: codex-rs/core/src/tools/spec_plan.rs:1034]

V2 协作工具的 exposure 先看 `model_info.multi_agent_tools_in_code_mode`，缺省时取 `!multi_agent_v2.non_code_mode_only`；进 code mode 时是 `Direct`，否则 `DirectModelOnly`。默认 config 把 `non_code_mode_only` 设为 true。[E: codex-rs/core/src/tools/spec_plan.rs:1940][E: codex-rs/core/src/tools/spec_plan.rs:1943][E: codex-rs/core/src/tools/spec_plan.rs:1944][E: codex-rs/core/src/config/mod.rs:1600]

`multi_agent_v2_handler` 使用 `multi_agent_v2.tool_namespace`（默认 `collaboration`）给工具加 namespace，也接受 model catalog 提供的 description / parameters override。[E: codex-rs/core/src/tools/spec_plan.rs:1949][E: codex-rs/core/src/tools/spec_plan.rs:2017][E: codex-rs/core/src/tools/spec_plan.rs:2021][E: codex-rs/core/src/tools/multi_agent_tool.rs:22][E: codex-rs/core/src/config/mod.rs:301][E: codex-rs/core/src/config/mod.rs:1589]

## 输入与 schema

| 字段 | 必填 | 运行时语义 |
|---|---:|---|
| `task_name` | 是 | schema 描述要求小写字母、数字和 `_`；`thread_spawn::prepare` 把它 `join` 到父 agent path（缺省为 root）上做名称校验。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:158][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:135][E: codex-rs/core/src/thread_spawn.rs:191][E: codex-rs/core/src/thread_spawn.rs:195][E: codex-rs/protocol/src/agent_path.rs:54] |
| `message` | 是 | V2 spawn 不接受 V1 的 `items`，空消息被拒。namespace 为 `collaboration` 且 `encrypted_function_args` 为空的 direct model call 被 router 标为 plaintext source；该来源与 code mode 来源构造 `AgentMessage::Plaintext`，其余构造 `Encrypted`。[E: codex-rs/core/src/tools/router.rs:78][E: codex-rs/core/src/tools/router.rs:88][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:123][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:136][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:59][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:60][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:64] |
| `agent_type` | 否 | 空白会被 trim 后忽略。非 full-history fork **或**显式提供 role 时调用 `apply_spawn_agent_role`；full-history fork 应用 role 后若 child 还没有 developer instructions，会回填父 turn 的 developer instructions。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:127][E: codex-rs/core/src/agent/child_config.rs:95][E: codex-rs/core/src/agent/child_config.rs:98][E: codex-rs/core/src/agent/child_config.rs:101][E: codex-rs/core/src/agent/child_config.rs:104] |
| `fork_turns` | 否 | 默认 `all`；`none` 表示不 fork；`all` 与任意正整数字符串（兼容旧调用）都映射为 `FullHistory`，不再按轮数截断；`fork_context` 字段会被显式拒绝。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:233][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:244][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:246][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:250][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:251] |
| `model` / `reasoning_effort` / `service_tier` | 否 | model/reasoning override 经 `prepare_agent_spawn_config` 验证并应用；`service_tier` 仅在 `expose_spawn_agent_service_tier` 开启（默认关闭）时生效，schema 也只在该开关与 model override 暴露同时成立时包含它。[E: codex-rs/core/src/agent/child_config.rs:70][E: codex-rs/core/src/agent/child_config.rs:108][E: codex-rs/core/src/agent/child_config.rs:110][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:149][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:152][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:153][E: codex-rs/core/src/config/mod.rs:1593] |
| `environment_ids` | 否 | 仅 `expose_spawn_agent_environment_ids` 开启（默认关闭）时进入 schema，未开启时传入会报错；用于把子 agent 及其后代限制在指定 environment，空数组表示不授予任何执行环境。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:112][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:116][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:137][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:142][E: codex-rs/core/src/thread_spawn.rs:111][E: codex-rs/core/src/thread_spawn.rs:115][E: codex-rs/core/src/config/mod.rs:1591] |

`create_spawn_agent_tool_v2` 的 required 字段只有 `task_name` 和 `message`，additional properties 为 false；`SpawnAgentArgs` 也用 `#[serde(deny_unknown_fields)]` 收紧运行时解析。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:178][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:210]

schema 暴露是可配的：没有 agent roles 时 `expose_agent_type` 为 false；`expose_spawn_agent_model_overrides` 为 false 时移除 `model` / `reasoning_effort`；`hide_spawn_agent_metadata` 映射成 `hide_agent_type_model_reasoning`，用来简化输出 schema（只留 `task_name`）并在 `model_catalog_in_context` 为 false 时抑制 inherited-model guidance。默认 config 是 `hide_spawn_agent_metadata = true`、`expose_spawn_agent_model_overrides = true`。[E: codex-rs/core/src/tools/spec_plan.rs:1985][E: codex-rs/core/src/tools/spec_plan.rs:2003][E: codex-rs/core/src/tools/spec_plan.rs:2004][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:133][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:146][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:149][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:182][E: codex-rs/core/src/config/mod.rs:1590][E: codex-rs/core/src/config/mod.rs:1592]

`expose_spawn_agent_model_overrides` 为 true 且 `model_catalog_in_context` 为 false 时，tool description 会列出 picker-visible 且支持当前 multi-agent backend 的模型 override（最多 `MAX_SPAWN_AGENT_MODEL_OVERRIDES`）。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:123][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:126][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:872][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:873][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:874]

## 角色指令与 usage hint

V2/V3 的模型可见协作说明不只写在 tool description 里。`usage_hint_text()` 对所有 `uses_v2_runtime()` 版本生效；config 的 `root_agent_usage_hint_text` / `subagent_usage_hint_text` 优先（空字符串抑制 fallback），否则用按版本解析的 catalog/composed 消息。[E: codex-rs/core/src/session/multi_agents.rs:23][E: codex-rs/core/src/session/multi_agents.rs:27][E: codex-rs/core/src/session/multi_agents.rs:101][E: codex-rs/core/src/session/multi_agents.rs:132][E: codex-rs/core/src/session/multi_agents.rs:135]

configured 角色走 `MultiAgentRoleInstructions::Configured`；其余走 `Composed`，但 `disable_native_tools` 时只给 concurrency 说明。world-state 先 `with_usage_hint` 再 `add_section(multi_agent_mode)`。[E: codex-rs/core/src/session/multi_agents.rs:103][E: codex-rs/core/src/session/multi_agents.rs:110][E: codex-rs/core/src/session/multi_agents.rs:116][E: codex-rs/core/src/session/world_state.rs:622][E: codex-rs/core/src/session/world_state.rs:625][E: codex-rs/core/src/session/world_state.rs:628]

full-history fork 且当前 turn 使用 V2 runtime 时，`thread_spawn::prepare` 才按 child model 解析 usage hints 并放进 `SpawnAgentOptions.multi_agent_v2_usage_hints`。[E: codex-rs/core/src/thread_spawn.rs:204][E: codex-rs/core/src/thread_spawn.rs:205][E: codex-rs/core/src/thread_spawn.rs:221][E: codex-rs/core/src/thread_spawn.rs:247]

角色文件 discovery/loader 在 `codex-rs/agent-roles`，spawn 经 `apply_spawn_agent_role` 应用；角色可以覆盖 child 的 developer instructions、model、reasoning、verbosity、personality、service tier；features 与 skills 只能关闭不能开启，不能替换 parent 权威。[E: codex-rs/core/src/agent/role.rs:34][E: codex-rs/core/src/agent/role.rs:35][E: codex-rs/core/src/agent/role.rs:99][E: codex-rs/core/src/agent/role.rs:104]细节在 [Collaboration modes](../../subsystems/core/collaboration-modes.md)。[E: codex-rs/core/src/agent/child_config.rs:98][E: codex-rs/core/src/agent/child_config.rs:350]

## Handler 流程

`handle_spawn_agent` 解析 function arguments、计算 fork mode，然后调用 `crate::thread_spawn::spawn`；后者经 `prepare_agent_spawn_config` 从父 turn 构建子 agent config，并生成带 canonical path 的 `SubAgentSource::ThreadSpawn`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:90][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:122][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:130][E: codex-rs/core/src/thread_spawn.rs:102][E: codex-rs/core/src/thread_spawn.rs:176][E: codex-rs/core/src/thread_spawn.rs:197]

首次投递由 `agent_control.spawn(SpawnRequest { input: AgentInput::Message { mode: TriggerTurn, ... }, ... })` 完成；`SpawnAgentOptions` 带 fork call id/mode、parent/root turn、environment selections、disabled plugins、child usage hints，以及父 turn 的 `cyber_access_program`。成功后 handler 发出 `SubAgentActivityKind::Started` activity item。[E: codex-rs/core/src/thread_spawn.rs:127][E: codex-rs/core/src/thread_spawn.rs:129][E: codex-rs/core/src/thread_spawn.rs:140][E: codex-rs/core/src/thread_spawn.rs:238][E: codex-rs/core/src/thread_spawn.rs:241][E: codex-rs/core/src/thread_spawn.rs:245][E: codex-rs/core/src/thread_spawn.rs:246][E: codex-rs/core/src/thread_spawn.rs:248][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:170][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:179]

## 输出与 parallel

默认输出 schema 是 `{ task_name, nickname }`；如果 `hide_spawn_agent_metadata` 为 true，schema 和 handler 输出都只保留 `task_name`。默认 config 就是隐藏 nickname。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:182][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:191][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:193][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:195][E: codex-rs/core/src/config/mod.rs:1590]

`spawn_agent` handler 没有覆写 `supports_parallel_tool_calls`；按 `ToolExecutor` 默认实现，它不是 parallel-safe。[E: codex-rs/tools/src/tool_executor.rs:135]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/multi_agent_tool.rs
- codex-rs/core/src/tools/router.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs
- codex-rs/core/src/thread_spawn.rs
- codex-rs/core/src/agent/child_config.rs
- codex-rs/core/src/session/multi_agents.rs
- codex-rs/core/src/session/world_state.rs
- codex-rs/core/src/config/mod.rs
- codex-rs/protocol/src/agent_path.rs
- codex-rs/tools/src/tool_executor.rs
- codex-rs/core/src/agent/role.rs
