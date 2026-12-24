---
id: tool.followup-task
title: followup_task 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs, codex-rs/core/src/tools/handlers/multi_agents_v2.rs, codex-rs/core/src/context/inter_agent_message.rs, codex-rs/core/src/agent/agent_resolver.rs, codex-rs/core/src/agent/control.rs, codex-rs/core/src/agent/control/api.rs, codex-rs/core/src/agent/types.rs, codex-rs/core/src/session/input_queue.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/protocol/src/protocol.rs]
symbols: [create_followup_task_tool, FollowupTaskHandlerV2, multi_agents_v2::followup_task::Handler, MessageDeliveryMode::TriggerTurn]
related: [tool.spawn-agent-v2, tool.send-message, tool.wait-agent-v2]
evidence: explicit
status: verified
updated: c38deaad74
---

> `followup_task` 是 MultiAgent V2 的 trigger-turn 消息工具：它给现有非 root agent 投递纯文本任务，并让目标 agent 处理该任务。V3 虽复用 V2 runtime，但不注册本工具。

## 能回答的问题

- `followup_task` 的 wire name 和 handler 是什么？
- 何时注册，leaf worker 会不会看到它？
- `target` / `message` 如何解析？
- 它和 `send_message` 共用哪条 submission 路径？
- 为什么不能指向 root agent？

## Identity

| 项 | 当前源码事实 |
|---|---|
| wire name | `followup_task`，由 handler 和 spec builder 定义。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs:13][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:276] |
| handler | V2 module re-export `followup_task::Handler as FollowupTaskHandler`；`spec_plan.rs` 以别名 `FollowupTaskHandlerV2` 注册。[E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:26][E: codex-rs/core/src/tools/spec_plan.rs:57][E: codex-rs/core/src/tools/spec_plan.rs:2043] |
| spec | function tool，`strict: false`、`defer_loading: None`，无 output schema。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:275][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:279][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:282] |

## 注册与门控

V2 分支以 `multi_agent_v2_enabled` 判定，它等价于 `uses_v2_runtime()`，即 V2 与 V3 都走这一分支。[E: codex-rs/core/src/tools/spec_plan.rs:1026][E: codex-rs/core/src/tools/spec_plan.rs:1904][E: codex-rs/protocol/src/protocol.rs:3615] `followup_task` 在其中还要同时满足 `!multi_agent_v2.disable_direct_message`（与 `send_message` 共用）和 `!v3`。[E: codex-rs/core/src/tools/spec_plan.rs:2025][E: codex-rs/core/src/tools/spec_plan.rs:2040][E: codex-rs/core/src/tools/spec_plan.rs:2043]

外层条件是 `collab_tools_enabled || can_spawn_v2`；只有宿主 spawn（`can_spawn_v2` 但没有 native tools）时函数提前返回，不注册 `followup_task`。[E: codex-rs/core/src/tools/spec_plan.rs:1888][E: codex-rs/core/src/tools/spec_plan.rs:1889][E: codex-rs/core/src/tools/spec_plan.rs:1891][E: codex-rs/core/src/tools/spec_plan.rs:1980] V2 下 `collab_tools_enabled` 要求未设 `disable_native_tools`，且当前是 root（无 agent path）或模型的 `multi_agent_version` 使用 V2 runtime。[E: codex-rs/core/src/tools/spec_plan.rs:1044][E: codex-rs/core/src/tools/spec_plan.rs:1046][E: codex-rs/core/src/tools/spec_plan.rs:1031]

`disable_direct_message` 不影响 wait / stop 类工具与 `list_agents`；`wait_agent_enabled` 只控制 wait。[E: codex-rs/core/src/tools/spec_plan.rs:2053][E: codex-rs/core/src/tools/spec_plan.rs:2069][E: codex-rs/core/src/tools/spec_plan.rs:2081] 默认 exposure 由模型的 `multi_agent_tools_in_code_mode`（缺省取 `!non_code_mode_only`）决定是 `Direct` 还是 `DirectModelOnly`；catalog 还可覆盖 description 和参数 schema。[E: codex-rs/core/src/tools/spec_plan.rs:1942][E: codex-rs/core/src/tools/spec_plan.rs:1944][E: codex-rs/core/src/tools/spec_plan.rs:2045][E: codex-rs/core/src/tools/spec_plan.rs:2046]

handler 没有覆写 `supports_parallel_tool_calls`，所以按默认 trait 返回 false。[E: codex-rs/tools/src/tool_executor.rs:135]

## 输入与运行流

| 字段 | 必填 | 说明 |
|---|---:|---|
| `target` | 是 | agent id 或 canonical task name；运行时走 `resolve_agent_target`，先尝试 thread id，失败再按 session source resolve。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:262][E: codex-rs/core/src/agent/agent_resolver.rs:17][E: codex-rs/core/src/agent/control/api.rs:55] |
| `message` | 是 | 共享 handler 拒绝 trim 后为空的消息。direct plaintext call 与 code mode 来源产生 `Plaintext`，其它来源为 `Encrypted`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:31][E: codex-rs/core/src/tools/router.rs:78][E: codex-rs/core/src/tools/router.rs:88][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:57][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:64] |

schema required 为 `target` 和 `message`，additional properties 为 false；runtime args 使用 `#[serde(deny_unknown_fields)]`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:281][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:23]

`followup_task::Handler` 解析 arguments 后调用共享 `handle_message_string_tool`，传入 `MessageDeliveryMode::TriggerTurn`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs:38][E: codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs:40]

共享 handler 构造 `SendRequest`；`parent_turn_id` 在模式不是 `QueueOnly` 时带上当前 `turn.sub_id`，同时传入 root turn id 与 turn trigger。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:63][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:78][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:80][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:81]

`AgentControl::send` 在 `TriggerTurn` 且目标 path 是 root 时返回 `Follow-up tasks can't target the root agent`。[E: codex-rs/core/src/agent/control/api.rs:146][E: codex-rs/core/src/agent/control/api.rs:150]

`TriggerTurn` 映射为 `AgentCommunicationKind::Followup`，投递走 `send_inter_agent_communication`；若 `communication.trigger_turn`，control 会先 `ensure_execution_capacity_for_turn_start`。[E: codex-rs/core/src/agent/control/api.rs:195][E: codex-rs/core/src/agent/control.rs:200][E: codex-rs/core/src/agent/control.rs:203]

mailbox drain 先取最后一个 trigger mail 的 `start_options`，再把 parent 收成“所有 trigger mail 都一致”的值。[E: codex-rs/core/src/session/input_queue.rs:410][E: codex-rs/core/src/session/input_queue.rs:415]

## 输出与边界

成功投递后会发出 `SubAgentActivityKind::Interacted` completed turn item，再返回空文本 function output，success 为 `Some(true)`；schema 层没有 JSON output schema。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:100][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:105][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:282]

`send_message` 和 `followup_task` 共用 `handle_message_string_tool`；差异由 `MessageDeliveryMode` 决定。该枚举现有三种：`QueueOnly` 只进 mailbox、不启动 idle agent；`WakeWorker` 发普通消息并为 idle worker 启动 turn；`TriggerTurn` 投递到活动 turn，idle 时启动工作。[E: codex-rs/core/src/agent/types.rs:76][E: codex-rs/core/src/agent/types.rs:78][E: codex-rs/core/src/agent/types.rs:80]

## Sources

- codex-rs/protocol/src/protocol.rs
- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/router.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2.rs
- codex-rs/core/src/context/inter_agent_message.rs
- codex-rs/core/src/agent/control.rs
- codex-rs/core/src/agent/control/api.rs
- codex-rs/core/src/agent/types.rs
- codex-rs/core/src/session/input_queue.rs
- codex-rs/core/src/agent/agent_resolver.rs
- codex-rs/tools/src/tool_executor.rs
