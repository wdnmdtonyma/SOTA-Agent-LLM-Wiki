---
id: tool.spawn-agent-v1
title: spawn_agent (V1) 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents.rs, codex-rs/core/src/tools/handlers/multi_agents/spawn.rs, codex-rs/core/src/tools/handlers/multi_agents_common.rs, codex-rs/core/src/agent/child_config.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [create_spawn_agent_tool_v1, SpawnAgentHandler, multi_agents::spawn::Handler, multi_agents::SpawnAgentArgs]
related: [tool.spawn-agent-v2, tool.send-input-v1, tool.wait-agent-v1, subsys.core.collaboration-modes]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `spawn_agent` V1 是 `multi_agent_v1` namespace 下的子 agent 创建工具；当 collaboration tools 开启但 MultiAgentV2 分支未启用时注册。

## Identity

| 项 | 当前源码事实 |
|---|---|
| namespace / wire name | handler 返回 `ToolName::namespaced(MULTI_AGENT_V1_NAMESPACE, "spawn_agent")`，其中 namespace 常量是 `multi_agent_v1`。[E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:34][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:14] |
| spec builder | `create_spawn_agent_tool_v1` 返回 `ToolSpec::Namespace`，namespace 内的 function name 是 `spawn_agent`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:96][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:100] |
| handler | `multi_agents.rs` re-export `spawn::Handler as SpawnAgentHandler`；handler 只匹配 function payload。[E: codex-rs/core/src/tools/handlers/multi_agents.rs:91][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:240] |

## 注册与门控

`add_collaboration_tools` 在 `collab_tools_enabled` 为 true 后分流：`multi_agent_v2_enabled` 为 false 时进入 V1 注册路径，注册 `SpawnAgentHandler`、`SendInputHandler`、`ResumeAgentHandler`、`WaitAgentHandler` 和 `CloseAgentHandler`。[E: codex-rs/core/src/tools/spec_plan.rs:1886][E: codex-rs/core/src/tools/spec_plan.rs:2089][E: codex-rs/core/src/tools/spec_plan.rs:2104][E: codex-rs/core/src/tools/spec_plan.rs:2127]

V1 exposure 在 `context.can_defer_tools` 为 true 时是 `Deferred`，否则是 `Direct`；`can_defer_tools` 来自 `tool_search_enabled`（model `supports_search_tool` 且 tool policy 允许 `tool_search`），且 client dynamic tool 没有占用该名称。开启 `ModelCatalogLookup` 且 policy 允许 spawn 时，V1 分支还额外注册 `list_agent_models` handler。[E: codex-rs/core/src/tools/spec_plan.rs:2091][E: codex-rs/core/src/tools/spec_plan.rs:220][E: codex-rs/core/src/tools/spec_plan.rs:1225][E: codex-rs/core/src/tools/spec_plan.rs:2096][E: codex-rs/core/src/tools/spec_plan.rs:2102]

V1 spawn options 硬编码 `hide_agent_type_model_reasoning: false`、`expose_spawn_agent_model_overrides: true`、`expose_environment_ids: false`，并仍会把 `multi_agent_v2.usage_hint_text` 写进 V1 tool description。[E: codex-rs/core/src/tools/spec_plan.rs:2115][E: codex-rs/core/src/tools/spec_plan.rs:2116][E: codex-rs/core/src/tools/spec_plan.rs:2117][E: codex-rs/core/src/tools/spec_plan.rs:2119]

handler 提供 `search_info()`，其 source name/description 来自 `multi_agent_tool_search_info`。[E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:41][E: codex-rs/core/src/tools/handlers/multi_agents.rs:81]

## 输入

| 字段 | 必填 | 说明 |
|---|---:|---|
| `message` / `items` | 否，但二选一 | schema 同时提供 legacy plain-text `message` 和 structured `items`；runtime `parse_collab_input` 要求两者二选一，不能都传，也不能都缺。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:655][E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:205] |
| `agent_type` | 否 | 非空白 agent type 会传给 `prepare_agent_spawn_config`；当配置没有 agent roles 时 spec 会隐藏该字段。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:87][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:100][E: codex-rs/core/src/agent/child_config.rs:59] |
| `fork_context` | 否 | 默认 false；true 表示 full-history fork。schema 仍暴露该字段。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:672][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:253][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:126] |
| `model` / `reasoning_effort` / `service_tier` | 否 | 经 `prepare_agent_spawn_config` 验证并应用；V1 schema 仅在 `expose_service_tier` 开启时暴露 `service_tier` 字段。[E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:101][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:102][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:103][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:92][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:93][E: codex-rs/core/src/tools/spec_plan.rs:2118] |

V1 schema 没有 required 字段，additional properties 为 false；这是因为 required 约束由 `parse_collab_input` 的二选一逻辑在 runtime 实现。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:113]

## Handler 流程与输出

handler 解析 arguments、生成 input preview、检查 agent depth limit、解析 input items，准备 spawn config 后发出 `CollabAgentToolCall` started item。[E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:75][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:80][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:87][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:109]

spawn config 来自 `prepare_agent_spawn_config`，version 固定 `SpawnConfigVersion::V1`。[E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:94][E: codex-rs/core/src/agent/child_config.rs:59]

V1 spawn 调用 `agent_control.spawn(SpawnRequest { ... })`，传给 `thread_spawn_source` 的 `task_name` 是 `None`，所以它返回 thread id 风格的 `agent_id`，不是 V2 canonical task path。[E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:130][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:134][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:130][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:233]

输出 schema 是 `{ agent_id, nickname }`；handler 用 `agent_tool_output` 以 success true 写回 function output。handler 没有覆写 `supports_parallel_tool_calls`，按默认 trait 不是 parallel-safe。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:454][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:51][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:232][E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:50][E: codex-rs/tools/src/tool_executor.rs:135]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents.rs
- codex-rs/core/src/tools/handlers/multi_agents/spawn.rs
- codex-rs/core/src/tools/handlers/multi_agents_common.rs
- codex-rs/core/src/agent/child_config.rs
- codex-rs/tools/src/tool_executor.rs
