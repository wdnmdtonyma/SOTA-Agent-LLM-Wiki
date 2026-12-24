---
id: tool.send-message
title: send_message 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs, codex-rs/core/src/tools/handlers/multi_agents_v2.rs, codex-rs/core/src/context/inter_agent_message.rs, codex-rs/core/src/agent/agent_resolver.rs, codex-rs/core/src/agent/control.rs, codex-rs/core/src/session/input_queue.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [create_send_message_tool, SendMessageHandlerV2, multi_agents_v2::send_message::Handler, MessageDeliveryMode::QueueOnly]
related: [tool.spawn-agent-v2, tool.followup-task, tool.wait-agent-v2]
evidence: explicit
status: verified
updated: c38deaad74
---

> `send_message` 是 MultiAgentV2/V3 的纯文本消息工具：V2 下 queue-only、不触发目标 agent 新 turn；V3 下以 `WakeWorker` 模式投递，空闲 worker 会在既有对话里开始新 turn。

## Identity

| 项 | 当前源码事实 |
|---|---|
| wire name | `send_message`，由 handler `tool_name()` 和 spec builder 同时定义。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs:13][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:243] |
| handler | V2 module re-export `send_message::Handler as SendMessageHandler`；`spec_plan.rs` 用 `SendMessageHandlerV2` 注册。[E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:30][E: codex-rs/core/src/tools/spec_plan.rs:60][E: codex-rs/core/src/tools/spec_plan.rs:2028] |
| spec | `create_send_message_tool` 返回 function tool，`strict: false`、`defer_loading: None`，无 output schema。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:242][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:246][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:253] |

## 注册与门控

`send_message` 与其他 V2/V3 协作工具一起注册在 `multi_agent_v2_enabled`（`uses_v2_runtime()`）分支，且仅当 `!multi_agent_v2.disable_direct_message`；exposure 与 namespace 继承同一层 `multi_agent_v2_handler` 包装。`collab_tools_enabled` 要求 `!disable_native_tools`；V2 下子 agent 还要求当前模型声明 V2 runtime 才能拿到这组工具，V3 worker 则只要模型没有声明 `Disabled` 就保留（需要回报结果和停止自己）。[E: codex-rs/core/src/tools/spec_plan.rs:1886][E: codex-rs/core/src/tools/spec_plan.rs:1904][E: codex-rs/core/src/tools/spec_plan.rs:1027][E: codex-rs/core/src/tools/spec_plan.rs:1044][E: codex-rs/core/src/tools/spec_plan.rs:1048][E: codex-rs/core/src/tools/spec_plan.rs:2025][E: codex-rs/core/src/tools/spec_plan.rs:2028]

handler 没有覆写 `supports_parallel_tool_calls`，所以按默认 trait 返回 false。[E: codex-rs/tools/src/tool_executor.rs:135]

## 输入与运行流

| 字段 | 必填 | 说明 |
|---|---:|---|
| `target` | 是 | 相对或 canonical task name，也兼容 thread id；`resolve_agent_target` 先尝试 `ThreadId::from_string`，失败后按当前 session source 解析 agent path。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:229][E: codex-rs/core/src/agent/agent_resolver.rs:15][E: codex-rs/core/src/agent/agent_resolver.rs:24] |
| `message` | 是 | 共享 handler 拒绝 trim 后为空的消息。namespace 为 `collaboration` 且 encrypted args 为空的 direct call 被 router 标为 plaintext source；该来源与 code mode 来源构造 `AgentMessage::Plaintext`，其余构造 `AgentMessage::Encrypted`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:31][E: codex-rs/core/src/tools/router.rs:78][E: codex-rs/core/src/tools/router.rs:88][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:59][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:60][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:64] |

schema required 为 `target` 和 `message`，additional properties 为 false；runtime args 也使用 `#[serde(deny_unknown_fields)]`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:250][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:15]

`send_message::Handler` 解析 arguments 后按当前 turn 版本选 mode（V3 为 `WakeWorker`，否则 `QueueOnly`），再调用共享 `handle_message_string_tool`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs:38][E: codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs:41][E: codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs:43][E: codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs:45]

共享 handler 解析目标后调用 `agent_control.send(SendRequest { input: AgentInput::Message { mode, ... }, ... })`。`QueueOnly` 把 `start_options.parent_turn_id` 留空；其他 mode 写入当前 turn id。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:63][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:67][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:78]

`QueueOnly` 不触发新 turn，因此底层 `send_inter_agent_communication` 不会为它做 `ensure_execution_capacity_for_turn_start`（该检查只在 `communication.trigger_turn` 时执行）。[E: codex-rs/core/src/agent/control.rs:197][E: codex-rs/core/src/agent/control.rs:198]

mailbox drain 先取**最后一个** trigger mail 的 `start_options` 作为基线，再把 parent turn id reduce 成“所有 trigger mail 都一致”的值，root turn id 取第一个 trigger mail；QueueOnly mail 不参与这条 lineage。[E: codex-rs/core/src/session/input_queue.rs:410][E: codex-rs/core/src/session/input_queue.rs:414][E: codex-rs/core/src/session/input_queue.rs:415][E: codex-rs/core/src/session/input_queue.rs:421]

plaintext envelope 以 assistant role 注入目标 context，而不是 user role。[E: codex-rs/core/src/context/inter_agent_message.rs:53]

## 输出与事件

成功投递后，handler 发出 `SubAgentActivityKind::Interacted` 的 sub-agent activity item，并返回空文本 function output，success 为 `Some(true)`；schema 层没有 JSON output schema。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:91][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:100][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:105][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:253]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/router.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2.rs
- codex-rs/core/src/context/inter_agent_message.rs
- codex-rs/core/src/agent/control.rs
- codex-rs/core/src/agent/agent_resolver.rs
- codex-rs/core/src/session/input_queue.rs
- codex-rs/tools/src/tool_executor.rs
