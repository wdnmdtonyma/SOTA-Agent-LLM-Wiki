---
id: tool.resume-agent-v1
title: resume_agent (V1) 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents.rs, codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs, codex-rs/core/src/agent/control/resume.rs, codex-rs/core/src/agent/control/spawn.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/core/src/agent/control/runtime_context.rs]
symbols: [create_resume_agent_tool, ResumeAgentHandler, multi_agents::resume_agent::Handler, LocalAgentControl::resume_agent, resume_agent_tree_from_rollout]
related: [tool.spawn-agent-v1, tool.close-agent-v1, tool.send-input-v1]
evidence: explicit
status: verified
updated: c38deaad74
---

> `resume_agent` V1 是 `multi_agent_v1` namespace 下的恢复工具；它按 agent id 尝试从 recorded rollout 重新加载当前 not-live/missing 的 agent，并返回恢复后的 status。

## Identity

| 项 | 当前源码事实 |
|---|---|
| namespace / wire name | `ToolName::namespaced(MULTI_AGENT_V1_NAMESPACE, "resume_agent")`;namespace 常量是 `multi_agent_v1`。[E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:11][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:14] |
| spec builder | `create_resume_agent_tool` 返回 namespace spec,内部 function name 是 `resume_agent`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:286][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:292][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:296] |
| handler | `multi_agents.rs` re-export 为 `ResumeAgentHandler`;只匹配 function payload。[E: codex-rs/core/src/tools/handlers/multi_agents.rs:89][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:151][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:152] |

## 注册与门控

`resume_agent` 注册在 V1 collaboration 分支(`multi_agent_v2_enabled` 为 false 且 collab tools 可用);exposure 在 `can_defer_tools` 时为 `Deferred`,否则 `Direct`。[E: codex-rs/core/src/tools/spec_plan.rs:1891][E: codex-rs/core/src/tools/spec_plan.rs:1904][E: codex-rs/core/src/tools/spec_plan.rs:2091][E: codex-rs/core/src/tools/spec_plan.rs:2092][E: codex-rs/core/src/tools/spec_plan.rs:2094][E: codex-rs/core/src/tools/spec_plan.rs:2124]

handler 提供 search metadata;未覆写 `supports_parallel_tool_calls`,默认不是 parallel-safe。[E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:18][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:20][E: codex-rs/tools/src/tool_executor.rs:135]

## 输入与 handler

schema 只有 required `id`(agent id);handler 用 `ThreadId::from_string` 解析。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:288][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:289][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:302][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:46]

handler 读取目标 metadata,child depth 超过 `agent_max_depth` 时拒绝,再用 `ensure_agent_in_session` 确认目标属于当前 session(否则按 thread not found 处理),然后发出 `CollabAgentToolCall` started item。[E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:53][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:58][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:64][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:65][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:70][E: codex-rs/core/src/agent/control/runtime_context.rs:24][E: codex-rs/core/src/agent/control/runtime_context.rs:28][E: codex-rs/core/src/agent/control/runtime_context.rs:31]

随后用 `build_agent_resume_config` 构造 config,调用 `local_agent_control.resume_agent`。该方法复用本 session 的已加载 thread;其他 session 的同 id thread 视为 not found;thread 不存在时才走 `resume_agent_tree_from_rollout`。[E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:92][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:101][E: codex-rs/core/src/agent/control/resume.rs:105][E: codex-rs/core/src/agent/control/resume.rs:113][E: codex-rs/core/src/agent/control/resume.rs:114][E: codex-rs/core/src/agent/control/resume.rs:115][E: codex-rs/core/src/agent/control/resume.rs:116]

`resume_agent_tree_from_rollout` 先恢复目标 rollout;当前配置或恢复出的版本使用 V2 runtime 时直接返回,否则按 agent graph store 中 open 的 spawn edges 广度遍历恢复 descendants。[E: codex-rs/core/src/agent/control/spawn.rs:1106][E: codex-rs/core/src/agent/control/spawn.rs:1115][E: codex-rs/core/src/agent/control/spawn.rs:1124][E: codex-rs/core/src/agent/control/spawn.rs:1125][E: codex-rs/core/src/agent/control/spawn.rs:1140][E: codex-rs/core/src/agent/control/spawn.rs:1142]

## 输出

无论恢复是否成功,handler 都发出带最终 status 与 receiver metadata 的 completed item;出错时向模型返回错误,否则记录 `codex.multi_agent.resume` 并返回 `{ status }`。[E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:119][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:141][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:145][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:147]

输出 schema 是 `{ status }`,复用通用 agent status schema;结果经 `agent_tool_output` 写回。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:547][E: codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs:28]

## Sources

- codex-rs/core/src/agent/control/runtime_context.rs
- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents.rs
- codex-rs/core/src/tools/handlers/multi_agents/resume_agent.rs
- codex-rs/core/src/agent/control/resume.rs
- codex-rs/core/src/agent/control/spawn.rs
- codex-rs/tools/src/tool_executor.rs
