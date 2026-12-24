---
id: tool.interrupt-agent-v2
title: interrupt_agent (V2) 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/multi_agents_v2.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs, codex-rs/core/src/tools/handlers/multi_agents_spec.rs, codex-rs/core/src/tools/handlers/multi_agents_common.rs, codex-rs/core/src/tools/handlers/multi_agents_tests.rs, codex-rs/core/src/tools/multi_agent_tool.rs, codex-rs/core/src/tools/spec_plan_tests.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/core/src/agent/control/api.rs, codex-rs/core/src/agent/control/interrupt.rs, codex-rs/core/src/session/worker_stop.rs]
symbols: [InterruptAgentHandler, StopAgentHandler, create_stop_agent_tool, create_interrupt_agent_tool_v2, InterruptAgentArgs, InterruptAgentResult, MultiAgentVersion::V2]
related: [tool.spawn-agent-v2, tool.followup-task, tool.wait-agent-v2, tool.list-agents, spine.trace-subagent]
evidence: explicit
status: verified
updated: c38deaad74
---

> `interrupt_agent` 是 MultiAgent V2 工具族的中断工具,用于打断已 spawn 子 agent 的当前 turn,但不关闭该 agent。MultiAgent V3 在同一 handler 上注册的是 `stop_agent`。

## 能回答的问题

- `interrupt_agent` 是否替代了 V2 `close_agent`?
- `interrupt_agent.target` 接受什么?
- `interrupt_agent` 如何防止打断 root 或自己?
- MultiAgent V2 工具族包含哪些工具?

## 1 Identity

`multi_agents_v2::interrupt_agent::Handler` 现在是两个变体的枚举：`Interrupt`（wire name `interrupt_agent`）与 `Stop`（`stop_agent`），分别 re-export 为 `InterruptAgentHandler` 和 `StopAgentHandler`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:11][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:19][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:20][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:27][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:28]

`spec()` 按变体调用 `create_interrupt_agent_tool_v2()` 或 `create_stop_agent_tool()`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:32][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:33]

## 2 用途定位

模型描述说 `interrupt_agent` 会 interrupt agent 当前 turn,返回 previous status,并让 agent 继续可接收 messages 和 follow-up tasks。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:410] `stop_agent` 的默认描述则是停止 worker 当前 turn 并释放其 slot,之后消息可恢复该 worker。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:392]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---:|---|---|
| `target` | string | 是 | 无 | 要中断的 agent id 或 canonical task name,来源于 `spawn_agent`。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:404][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:413] |

handler 的 `InterruptAgentArgs` 只有 `target: String`,且 `serde(deny_unknown_fields)` 禁止额外字段。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:139][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:141]

## 4 输出 schema & 截断

`create_interrupt_agent_tool_v2` 的 output schema 是 `agent_previous_status_output_schema`,说明返回中断请求处理前观察到的 agent status。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:415][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:416]

`Interrupt` 变体的 runtime result 是 `InterruptAgentResult { previous_status }`,经 `agent_tool_output` 包装；`Stop` 变体没有 output schema,返回空文本且 success 为 true。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:80][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:82][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:87][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:145][E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:396]

## 5 ToolSpec 类型

两个 builder 都生成 `ToolSpec::Function`；注册时经 `multi_agent_v2_handler`,namespace 非空时把 function 包进 `ToolSpec::Namespace`,catalog 还可覆盖 description 与参数。[E: codex-rs/core/src/tools/handlers/multi_agents_spec.rs:408][E: codex-rs/core/src/tools/spec_plan.rs:2070][E: codex-rs/core/src/tools/spec_plan.rs:2072][E: codex-rs/core/src/tools/spec_plan.rs:2073][E: codex-rs/core/src/tools/spec_plan.rs:2074][E: codex-rs/core/src/tools/multi_agent_tool.rs:22][E: codex-rs/core/src/tools/multi_agent_tool.rs:114]

## 6 注册与门控

`add_collaboration_tools` 在 V2 runtime 分支（V2 与 V3）里按版本二选一：V3 注册 `StopAgentHandler`,否则注册 `InterruptAgentHandler`。该注册不受 `disable_direct_message` 或 `wait_agent_enabled` 影响。[E: codex-rs/core/src/tools/spec_plan.rs:1906][E: codex-rs/core/src/tools/spec_plan.rs:2064][E: codex-rs/core/src/tools/spec_plan.rs:2065][E: codex-rs/core/src/tools/spec_plan.rs:2067][E: codex-rs/core/src/tools/spec_plan.rs:2069] V1 分支注册 `SpawnAgentHandler`、`SendInputHandler`、`ResumeAgentHandler`、`WaitAgentHandler`、`CloseAgentHandler`,不含本工具。[E: codex-rs/core/src/tools/spec_plan.rs:2105][E: codex-rs/core/src/tools/spec_plan.rs:2123][E: codex-rs/core/src/tools/spec_plan.rs:2124][E: codex-rs/core/src/tools/spec_plan.rs:2126][E: codex-rs/core/src/tools/spec_plan.rs:2127]

`spec_plan_tests::multi_agent_feature_selects_one_agent_tool_family` 覆盖 V1 的 `close_agent` 与 V2 的 `interrupt_agent` 分流。[E: codex-rs/core/src/tools/spec_plan_tests.rs:3219][E: codex-rs/core/src/tools/spec_plan_tests.rs:3242][E: codex-rs/core/src/tools/spec_plan_tests.rs:3295][E: codex-rs/core/src/tools/spec_plan_tests.rs:3302]

## 7 parallel-safe

handler 没有覆写 `supports_parallel_tool_calls`;它继承默认 `false`。[E: codex-rs/tools/src/tool_executor.rs:135]

## 8 handler 走读

handler 从 function arguments 解析 `target`,`resolve_agent_target` 得到 agent id。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:65][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:66] 随后调用 `agent_control.interrupt(session.thread_id, AgentTarget::Id, turn.multi_agent_version)`,从返回 snapshot 取 `agent_path` 与 previous status,并发出 `SubAgentActivityKind::Interrupted`。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:104][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:107][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:111][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:114][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:124]

例外是 `Stop` 且目标是自己、当前 step 带 `worker_self_stop` 时：确认是 V3 worker 后只设置 stop 请求标记并立即返回,不走上面的 interrupt。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:91][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:93][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:96][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:98][E: codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs:99][E: codex-rs/core/src/session/worker_stop.rs:59]

控制层对 root target 返回 `root is not a spawned agent`,对 self target 返回拒绝自我中断的错误；V3 走 `stop_spawned_worker`,V2 发送 `Op::InterruptAgent`。[E: codex-rs/core/src/agent/control/interrupt.rs:30][E: codex-rs/core/src/agent/control/interrupt.rs:35][E: codex-rs/core/src/agent/control/interrupt.rs:43][E: codex-rs/core/src/agent/control/interrupt.rs:44][E: codex-rs/core/src/agent/control/interrupt.rs:46][E: codex-rs/core/src/tools/handlers/multi_agents_tests.rs:4246][E: codex-rs/core/src/tools/handlers/multi_agents_tests.rs:4276] 错误经 `collab_v2_agent_error` 映射：非 “thread manager dropped” 的 `UnsupportedOperation` 直接 `RespondToModel`。[E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:165][E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:167][E: codex-rs/core/src/tools/handlers/multi_agents_common.rs:168]

## 9 设计动机·edge·历史

当前测试证明 V2 工具面包含 `interrupt_agent` 且不包含 `close_agent`,而 V1 namespace 仍包含 `close_agent`;把这理解为 V2 从“关闭 agent”转向“打断当前 turn 但保留 agent”的控制面是迁移判断。[E: codex-rs/core/src/tools/spec_plan_tests.rs:3295][E: codex-rs/core/src/tools/spec_plan_tests.rs:3302] [I]

## Sources

- codex-rs/core/src/session/worker_stop.rs
- codex-rs/core/src/agent/control/interrupt.rs
- codex-rs/core/src/agent/control/api.rs
- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2.rs
- codex-rs/core/src/tools/handlers/multi_agents_v2/interrupt_agent.rs
- codex-rs/core/src/tools/handlers/multi_agents_spec.rs
- codex-rs/core/src/tools/handlers/multi_agents_common.rs
- codex-rs/core/src/tools/handlers/multi_agents_tests.rs
- codex-rs/core/src/tools/multi_agent_tool.rs
- codex-rs/core/src/tools/spec_plan_tests.rs
- codex-rs/tools/src/tool_executor.rs

## 相关

- `tool.spawn-agent-v2`
- `tool.followup-task`
- `tool.wait-agent-v2`
- `tool.list-agents`
- `spine.trace-subagent`
