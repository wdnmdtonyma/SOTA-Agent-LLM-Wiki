---
id: tool.wait-agent-v1
title: wait_agent (V1) 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents.rs, codex-rs/core/src/tools/handlers/multi_agents/wait.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [create_wait_agent_tool_v1, WaitAgentHandler, multi_agents::wait::Handler, multi_agents::WaitAgentResult]
related: [tool.spawn-agent-v1, tool.send-input-v1, tool.wait-agent-v2]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `wait_agent` V1 是 `multi_agent_v1` namespace 下的 target-list wait 工具；它等待指定 agent thread id 达到 final status，并返回 status map，runtime key 优先使用 agent path、缺失时回退 thread id。

## Identity

| 项 | 当前源码事实 |
|---|---|
| namespace / wire name | handler 返回 `ToolName::namespaced(MULTI_AGENT_V1_NAMESPACE, "wait_agent")`；namespace 常量是 `multi_agent_v1`。[E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:31][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:14] |
| spec builder | `create_wait_agent_tool_v1` 返回 namespace spec，内部 function name 是 `wait_agent`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:309][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:313] |
| handler | `multi_agents.rs` re-export `wait::Handler as WaitAgentHandler`；handler 只匹配 function payload。[E: codex-rs/core/src/tools/handlers/multi_agents.rs:92][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:293] |

## 注册与门控

`wait_agent` V1 注册在 `collab_tools_enabled` true 且 `multi_agent_v2_enabled` false 的分支；V1 exposure 在 `context.can_defer_tools`（model `supports_search_tool` 且 tool policy 允许 `tool_search`，且无同名 client dynamic tool）时是 deferred，否则 direct。V1 timeout 走 `DEFAULT_WAIT_TIMEOUT_MS` / `MIN_WAIT_TIMEOUT_MS` / `MAX_WAIT_TIMEOUT_MS`，不是 `multi_agent_v2.*` 配置。[E: codex-rs/core/src/tools/spec_plan.rs:220][E: codex-rs/core/src/tools/spec_plan.rs:1225][E: codex-rs/core/src/tools/spec_plan.rs:1162][E: codex-rs/core/src/tools/spec_plan.rs:1886][E: codex-rs/core/src/tools/spec_plan.rs:2089][E: codex-rs/core/src/tools/spec_plan.rs:2091][E: codex-rs/core/src/tools/spec_plan.rs:2125]

handler 提供 search metadata；未覆写 `supports_parallel_tool_calls`，所以默认不是 parallel-safe。[E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:38][E: codex-rs/tools/src/tool_executor.rs:135]

## 输入与 timeout

| 字段 | 必填 | 说明 |
|---|---:|---|
| `targets` | 是 | agent id array；schema required 包含 `targets`，runtime 也要求非空并逐项解析成 `ThreadId`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:956][E: codex-rs/core/src/tools/handlers/multi_agents.rs:62][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:65] |
| `timeout_ms` | 否 | 缺省使用 `DEFAULT_WAIT_TIMEOUT_MS`；runtime 要求大于 0，并 clamp 到 min/max。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:946][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:100][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:107] |

## Handler 流程

handler 解析 targets 后，为每个目标收集 metadata、建立 target display key，并发出 `CollabAgentToolCall` started item。[E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:65][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:85][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:110]

对每个目标，handler 先用 `owned_live_thread` 做归属检查，再订阅 thread status；如果初始状态已 final 或 thread not found，会直接纳入结果。否则并发等待任一目标达到 final status，超时则返回空 status map。[E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:75][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:135][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:147][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:152][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:188][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:211]

结果 status key 优先用 agent path，缺失时回退 thread id；completed item 则用 thread id keyed 的 `agents_states`，并只保留返回状态所对应的 receiver entries。[E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:88][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:221][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:214][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:241]

## 输出

V1 output schema 是 `{ status, timed_out }`；schema description 仍写着 final statuses keyed by agent id，但 runtime 构造结果时使用 target display key。`timed_out` 等于 `statuses.is_empty()`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:564][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:211][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:225]

`wait_for_final_status` 读取订阅推送的 status snapshot，遇到 final status 即返回；订阅流结束（授权的 runtime 已消失）时返回 `NotFound`。[E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:311][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:315][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:318][E: codex-rs/core/src/tools/handlers/multi_agents/wait.rs:323]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents.rs
- codex-rs/core/src/tools/handlers/multi_agents/wait.rs
- codex-rs/tools/src/tool_executor.rs
