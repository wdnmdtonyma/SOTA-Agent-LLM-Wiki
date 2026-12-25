---
id: tool.send-input-v1
title: send_input (V1) 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents.rs, codex-rs/core/src/tools/handlers/multi_agents/send_input.rs, codex-rs/core/src/tools/handlers/multi_agents_common.rs, codex-rs/core/src/agent/control.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [create_send_input_tool_v1, SendInputHandler, multi_agents::send_input::Handler, SendInputArgs]
related: [tool.spawn-agent-v1, tool.wait-agent-v1, tool.close-agent-v1]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `send_input` V1 是 `multi_agent_v1` namespace 下的消息投递工具；它按 thread id 寻址，支持 plain `message` 或 structured `items`，并可用 `interrupt` 先打断目标 agent。

## Identity

| 项 | 当前源码事实 |
|---|---|
| namespace / wire name | handler 返回 `ToolName::namespaced(MULTI_AGENT_V1_NAMESPACE, "send_input")`；namespace 常量是 `multi_agent_v1`。[E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:15][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:14] |
| spec builder | `create_send_input_tool_v1` 返回 namespace spec，内部 function name 是 `send_input`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:210][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:214] |
| handler | `multi_agents.rs` re-export `send_input::Handler as SendInputHandler`；handler 只匹配 function payload。[E: codex-rs/core/src/tools/handlers/multi_agents.rs:90][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:162] |

## 注册与门控

`send_input` 注册在 V1 collaboration 分支：`collab_tools_enabled` true 且 `multi_agent_v2_enabled` false。V1 exposure 在 `context.can_defer_tools` true 时为 `Deferred`，否则为 `Direct`；`can_defer_tools` 来自 `tool_search_enabled`（model `supports_search_tool` 且 tool policy 允许 `tool_search`），且 client dynamic tool 没有占用 `tool_search` 名称。[E: codex-rs/core/src/tools/spec_plan.rs:1886][E: codex-rs/core/src/tools/spec_plan.rs:2089][E: codex-rs/core/src/tools/spec_plan.rs:2091][E: codex-rs/core/src/tools/spec_plan.rs:220][E: codex-rs/core/src/tools/spec_plan.rs:1225][E: codex-rs/core/src/tools/spec_plan.rs:2123]

handler 提供 search metadata；未覆写 `supports_parallel_tool_calls`，所以默认不是 parallel-safe。[E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:22][E: codex-rs/tools/src/tool_executor.rs:135]

## 输入与运行流

| 字段 | 必填 | 说明 |
|---|---:|---|
| `target` | 是 | V1 只按 agent thread id 解析；`parse_agent_id_target` 调用 `ThreadId::from_string`，不是 V2 task path resolver。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:191][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:50][E: codex-rs/core/src/tools/handlers/multi_agents.rs:53] |
| `message` / `items` | 否，但二选一 | schema 同时允许 legacy text 和 structured items；runtime `parse_collab_input` 要求二选一且拒绝空文本/空 items。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:195][E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:205][E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:212] |
| `interrupt` | 否 | default false；true 时 handler 在加载目标后调用 `local_agent_control.interrupt_thread(&thread, Op::Interrupt)`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:202][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:173][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:86][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:88] |

每个 input item 先经 `ResolvedUserInput::resolve_in_executor` 解析。如果目标 agent 在 metadata registry 中存在，handler 调 `ensure_agent_in_session`，再用 resume config 调 `ensure_v2_agent_loaded` 并持有返回的 residency pin；随后取得 `owned_live_thread`，发出 `CollabAgentToolCall` started item、调用 `send_input_to_thread`、读取目标 status，再发出 completed item。[E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:55][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:69][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:75][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:83][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:93][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:110][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:129][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:132]

handler 把当前 `turn.sub_id` 作为 `parent_turn_id`（连同 `root_turn_id`、`turn_trigger`、`cyber_access_program`）放进 `TurnStartOptions`。control 走 `start_or_steer_resolved_turn`：新 turn 返回 turn id，steer 则生成一个新的 opaque `submission_id`。[E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:114][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:115][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:116][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:117][E: codex-rs/core/src/agent/control.rs:145][E: codex-rs/core/src/agent/control.rs:166][E: codex-rs/core/src/agent/control.rs:178]

## 输出

输出 schema 是 `{ submission_id }`；handler 成功时用 `agent_tool_output` 包装 `SendInputResult { submission_id }`，以 success true 写回 function output。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:508][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:154][E: codex-rs/core/src/tools/handlers/multi_agents/send_input.rs:156][E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:50]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents.rs
- codex-rs/core/src/tools/handlers/multi_agents/send_input.rs
- codex-rs/core/src/tools/handlers/multi_agents_common.rs
- codex-rs/core/src/agent/control.rs
- codex-rs/tools/src/tool_executor.rs
