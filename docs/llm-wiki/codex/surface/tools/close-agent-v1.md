---
id: tool.close-agent-v1
title: close_agent (V1) 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents.rs, codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs, codex-rs/core/src/agent/control/legacy.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [create_close_agent_tool_v1, CloseAgentHandler, multi_agents::close_agent::Handler, AgentControl::close_agent]
related: [tool.spawn-agent-v1, tool.send-input-v1, tool.resume-agent-v1]
evidence: explicit
status: verified
updated: c38deaad74
---

> `close_agent` V1 是 `multi_agent_v1` namespace 下的关闭工具；它按 agent thread id 关闭目标 agent 及其 live descendants，并返回关闭前观察到的 status。

## Identity

| 项 | 当前源码事实 |
|---|---|
| namespace / wire name | handler 返回 `ToolName::namespaced(MULTI_AGENT_V1_NAMESPACE, "close_agent")`；namespace 常量是 `multi_agent_v1`。[E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:11][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:14] |
| spec builder | `create_close_agent_tool_v1` 返回 namespace spec，内部 function name 是 `close_agent`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:363][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:367] |
| handler | `multi_agents.rs` re-export `close_agent::Handler as CloseAgentHandler`；handler 只匹配 function payload。[E: codex-rs/core/src/tools/handlers/multi_agents.rs:88][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:147] |

## 注册与门控

`close_agent` 注册在 `add_collaboration_tools` 的 V1 分支（collaboration tools 可用且 `multi_agent_v2_enabled` 为 false）；`context.can_defer_tools` 为真时 exposure 是 `Deferred`，否则是 `Direct`。[E: codex-rs/core/src/tools/spec_plan.rs:1886][E: codex-rs/core/src/tools/spec_plan.rs:1891][E: codex-rs/core/src/tools/spec_plan.rs:1904][E: codex-rs/core/src/tools/spec_plan.rs:2088][E: codex-rs/core/src/tools/spec_plan.rs:2091][E: codex-rs/core/src/tools/spec_plan.rs:2092][E: codex-rs/core/src/tools/spec_plan.rs:2094][E: codex-rs/core/src/tools/spec_plan.rs:2127]

handler 提供 search metadata；未覆写 `supports_parallel_tool_calls`，所以默认不是 parallel-safe。[E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:18][E: codex-rs/tools/src/tool_executor.rs:135]

## 输入与 handler

schema 只有 required `target`，描述为来自 `spawn_agent` 的 agent id；handler 用 `parse_agent_id_target` 把它解析为 `ThreadId`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:360][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:371][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:46]

handler 先确认目标属于当前 session（或是本 session 已知但未加载的 agent），否则返回 `ThreadNotFound`；随后发出 `CollabAgentToolCall` started item。已加载目标先读关闭前 status 再调 `close_agent`；未加载目标调 `close_unloaded_agent`，关闭前状态记为 `NotFound`。[E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:66][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:66][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:68][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:73][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:88][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:91][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:95][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:96]

completed item 带 receiver metadata 与状态映射；状态取自关闭返回的 snapshot，失败时回退到关闭前状态。成功时返回 `CloseAgentResult { previous_status }`。[E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:118][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:118][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:121][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:139][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:141]

`LocalAgentControl::close_agent` 把非 ephemeral 目标的 persisted spawn-edge status 标为 `Closed`：live thread 写入失败只 warn，stale known-agent 写入失败返回 fatal；随后关闭目标并经 `shutdown_descendants` 处理 live descendants。`shutdown_agent_tree` 现在仅用于测试。[E: codex-rs/core/src/agent/control/legacy.rs:75][E: codex-rs/core/src/agent/control/legacy.rs:91][E: codex-rs/core/src/agent/control/legacy.rs:95][E: codex-rs/core/src/agent/control/legacy.rs:101][E: codex-rs/core/src/agent/control/legacy.rs:110][E: codex-rs/core/src/agent/control/legacy.rs:113][E: codex-rs/core/src/agent/control/legacy.rs:114][E: codex-rs/core/src/agent/control/legacy.rs:159][E: codex-rs/core/src/agent/control/legacy.rs:164][E: codex-rs/core/src/agent/control/legacy.rs:165]

## 输出

输出 schema 是 `{ previous_status }`，其 status 形态复用通用 `agent_status_output_schema`；handler 以 success true 写回 function output。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:372][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:604][E: codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs:153]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents.rs
- codex-rs/core/src/tools/handlers/multi_agents/close_agent.rs
- codex-rs/core/src/agent/control/legacy.rs
- codex-rs/tools/src/tool_executor.rs
