---
id: tool.send-user-message-async
title: send_message_to_user_async 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/handlers/send_message_to_user_async.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/tests/suite/request_user_input_async.rs, codex-rs/protocol/src/items.rs, codex-rs/protocol/src/protocol.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/features/src/lib.rs, codex-rs/features/src/feature_configs.rs, codex-rs/core/src/tools/handlers/request_user_input_spec.rs, codex-rs/core/src/session/mod.rs]
symbols: [SendMessageToUserAsyncHandler, SendMessageToUserAsyncArgs, AgentMessageDelivery]
related: [tool.request-user-input, tool.request-user-input-async, subsys.core.tool-system]
evidence: explicit
status: verified
updated: c38deaad74
---

> `send_message_to_user_async` 是 opt-in 的工具：模型提交一条非空 `message` 后立即返回 `{"accepted":true}`，把文本作为 `AgentMessageDelivery::Async` turn item 发给客户端，**不结束当前 turn**，也不等待用户回复。root agent 经 feature 或 catalog 开启；spawned subagent 需要单独的 `subagents` opt-in。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:15][E: codex-rs/core/src/tools/spec_plan.rs:1718][E: codex-rs/core/src/tools/spec_plan.rs:1725][E: codex-rs/core/src/tools/spec_plan.rs:1727][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:113][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:122]

## 能回答的问题

- `send_message_to_user_async` 的 wire name、ToolSpec 类型和 handler 是什么？
- 它在什么门控下才会进入 `ToolRegistry`（root 与 subagent 两条路径）？
- 输入 schema 只接受哪些字段，空 message 会怎样？
- 成功输出是什么，turn item 的 `delivery` / `phase` / `questions` 是什么？
- 它会不会结束当前 turn，会不会等待用户回复？
- 旧 catalog 名 `send_user_message_async` 现在还会注册这个 handler 吗？

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | `send_message_to_user_async`（常量 `SEND_MESSAGE_TO_USER_ASYNC_TOOL_NAME`）。默认是 plain name；model catalog 设了 `deferred_message_user_tools` 时放进 `message_user` namespace。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:12][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:15][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:26][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:27][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:66][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:87][E: codex-rs/core/src/tools/spec_plan.rs:1676][E: codex-rs/core/src/tools/spec_plan.rs:1677][E: codex-rs/core/src/tools/spec_plan.rs:1678] |
| concrete handler | `SendMessageToUserAsyncHandler { namespace, spec }` 实现 `ToolExecutor<ToolInvocation>`。内置 description 可被 model catalog 的 `send_message_to_user_async` tool message 覆盖（description / parameters）。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:24][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:25][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:26][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:80][E: codex-rs/core/src/tools/spec_plan.rs:1739] |
| ToolSpec | `ResponsesApiTool { strict: false, output_schema: None }`，按 namespace 包装为 function 或 `message_user` namespace tool。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:65][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:69][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:76][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:80][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:31][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:33][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:34] |
| handler exposure | 可 defer（catalog `deferred_message_user_tools` + `DeferAsyncUserMessaging` + `can_defer_tools`）时基础 exposure 是 `DeferredModelOnly`，否则 `DirectModelOnly`；配置 `direct_only = false` 使 `async_messages_in_code_mode` 为 true 时改为 `Deferred` / `Direct`，让 code mode 也能调用。[E: codex-rs/core/src/tools/spec_plan.rs:1682][E: codex-rs/core/src/tools/spec_plan.rs:1685][E: codex-rs/core/src/tools/spec_plan.rs:1728][E: codex-rs/core/src/tools/spec_plan.rs:1732][E: codex-rs/core/src/tools/spec_plan.rs:1733][E: codex-rs/core/src/tools/spec_plan.rs:1734][E: codex-rs/features/src/lib.rs:1153][E: codex-rs/features/src/lib.rs:1154] |

旧名 `send_user_message_async` **不是**本 handler 的 wire name。模型 catalog 仍广告该旧名时，planner 注册的是 `RequestUserInputAsyncHandler`（questions schema），见 [request_user_input_async 工具](request-user-input-async.md)。[E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/src/tools/spec_plan.rs:1705]

## 2 用途定位

内置 description 要求：向用户发送需要注意的简短消息（关键 blocker、可能改方向的发现、进行中工作里收到的提问/状态请求）。工具立即返回，不结束 turn，也不等待回复；日常进度用 commentary。用户若回复，会作为新的 user message 异步到达。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:67]

它和阻塞版 `request_user_input`、异步问答 `request_user_input_async` 都不同：本工具只投递一条 `message` 文本，turn item 的 `questions` 为 `None`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:114] 集成测试确认 user-visible item 不会把这段文本再注入成模型 context 里的合成 assistant message。[E: codex-rs/core/tests/suite/request_user_input_async.rs:727][E: codex-rs/core/tests/suite/request_user_input_async.rs:733]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 | 校验/约束 |
|---|---|---:|---|---|---|
| `message` | string | 是 | 无 | 发给用户的简短问题/说明。 | schema required 只含 `message`；`additional_properties` 关闭；`SendMessageToUserAsyncArgs` 使用 `#[serde(deny_unknown_fields)]`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:30][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:31][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:73][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:73] |

handler 对 `message` 做 `trim()`；空字符串返回 `message must not be empty`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:45][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:48][E: codex-rs/core/tests/suite/request_user_input_async.rs:724]

## 4 输出 schema & 截断

`output_schema` 为 `None`。成功时 `FunctionToolOutput` 正文是固定 JSON `{"accepted":true}`，`success` 为 `Some(true)`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:76][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:122][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:122][E: codex-rs/core/tests/suite/request_user_input_async.rs:721]

真实用户可见内容走 turn item，不在 tool output 里：`TurnItem::AgentMessage`，`delivery: Some(AgentMessageDelivery::Async)`，`phase: Some(MessagePhase::FinalAnswer)`，`questions: None`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:106][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:111][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:113][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:114][E: codex-rs/protocol/src/items.rs:180]

## 5 ToolSpec 类型

默认 `ToolSpec::Function`；`message_user` namespace 下是 namespace tool。两者都不是 freeform / hosted search。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:31][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:33][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:34]

## 6 注册与门控

`add_core_utility_tools` 在下面两条任一成立时注册：

1. root 路径：`!turn_context.root_capabilities_restricted`，且 `features.enabled(Feature::SendMessageToUserAsync)` **或** `model_info.experimental_supported_tools` 含精确字符串 `"send_message_to_user_async"`。`root_capabilities_restricted` 在 `is_non_root_agent()`（`Internal` / `SubAgent`）或 host 插入 `RestrictRootCapabilities` 时为 true。[E: codex-rs/core/src/tools/spec_plan.rs:1718][E: codex-rs/core/src/tools/spec_plan.rs:1719][E: codex-rs/core/src/tools/spec_plan.rs:1724][E: codex-rs/core/src/session/mod.rs:1236][E: codex-rs/core/src/session/mod.rs:1238][E: codex-rs/protocol/src/protocol.rs:3484][E: codex-rs/protocol/src/protocol.rs:3487]
2. subagent 路径：`features.subagent_async_messages_enabled` 且 session source 有 `parent_thread_id()`。该开关来自 `[features.send_message_to_user_async]` 的 `subagents`，默认关闭，与 root flag 和 catalog 独立。[E: codex-rs/core/src/tools/spec_plan.rs:1725][E: codex-rs/core/src/tools/spec_plan.rs:1726][E: codex-rs/core/src/tools/spec_plan.rs:1727][E: codex-rs/features/src/lib.rs:724][E: codex-rs/features/src/lib.rs:724][E: codex-rs/features/src/lib.rs:1150][E: codex-rs/features/src/lib.rs:1151][E: codex-rs/features/src/feature_configs.rs:48][E: codex-rs/features/src/feature_configs.rs:48]

`Feature::SendMessageToUserAsync` key `send_message_to_user_async`，`Stage::UnderDevelopment`，`default_enabled: false`。旧 key `send_async_message`（`Feature::SendAsyncMessage`）是 `Stage::Removed`，单独打开它不会注册本工具。[E: codex-rs/features/src/lib.rs:2732][E: codex-rs/features/src/lib.rs:2734][E: codex-rs/features/src/lib.rs:2735][E: codex-rs/features/src/lib.rs:2736][E: codex-rs/features/src/lib.rs:2725][E: codex-rs/features/src/lib.rs:2727][E: codex-rs/features/src/lib.rs:2728][E: codex-rs/core/tests/suite/request_user_input_async.rs:239]

仅广告旧名 `"send_user_message_async"` 或问答名 `"request_user_input_async"` **不会**注册本工具。[E: codex-rs/core/tests/suite/request_user_input_async.rs:240][E: codex-rs/core/tests/suite/request_user_input_async.rs:241]

`add_core_tool_sources` 在 `require_managed_sandbox` 且（thread profile 不是 Managed，或任一 turn environment 不是 Managed）时 early return，从而跳过 `add_core_utility_tools`。[E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1483][E: codex-rs/core/src/tools/spec_plan.rs:1495]

集成测试覆盖：root 经 catalog、feature 或两者 opt-in 可见；child 的 `subagents` opt-in 不会打开 root；subagent 仅靠 root feature 或 catalog 不可见，开 `subagents` 的 spawned child 可见。[E: codex-rs/core/tests/suite/request_user_input_async.rs:242][E: codex-rs/core/tests/suite/request_user_input_async.rs:243][E: codex-rs/core/tests/suite/request_user_input_async.rs:245][E: codex-rs/core/tests/suite/request_user_input_async.rs:246][E: codex-rs/core/tests/suite/request_user_input_async.rs:249][E: codex-rs/core/tests/suite/request_user_input_async.rs:262][E: codex-rs/core/tests/suite/request_user_input_async.rs:264]

`finalize_tool_router` 还会在没有 `tool_search` 可用且 search 名称被占用时，把这类工具的 deferred exposure 降回 direct。[E: codex-rs/core/src/tools/spec_plan.rs:620][E: codex-rs/core/src/tools/spec_plan.rs:624][E: codex-rs/core/src/tools/spec_plan.rs:625][E: codex-rs/core/src/tools/spec_plan.rs:627]

## 7 parallel-safe

`SendMessageToUserAsyncHandler` 没有覆写 `supports_parallel_tool_calls()`，因此使用 `ToolExecutor` 默认 `false`。[E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:136]

## 8 handler 走读

1. `parse_message` 只接受 `ToolPayload::Function { arguments }`，否则返回 `send_message_to_user_async handler received unsupported payload`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:36][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:39][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:41]
2. 反序列化 `SendMessageToUserAsyncArgs`，trim 后拒绝空 `message`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:44][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:45][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:46]
3. 构造 `TurnItem::AgentMessage`，`id` 用当前 `call_id`，然后 `emit_turn_item_started` / `emit_turn_item_completed`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:106][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:109][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:118][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:119]
4. 立即返回 `{"accepted":true}`。handler 不订阅用户回复，也不 abort turn；后续模型采样会继续，测试看到后续 `/responses` 请求。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:121][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:122][E: codex-rs/core/tests/suite/request_user_input_async.rs:687]

`CoreToolRuntime::is_builtin_control_tool()` 返回 `true`。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:130][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:131]

## 9 设计动机·edge·历史

- 本工具从旧 `send_user_message_async` **拆出**：wire name 为 `send_message_to_user_async`，schema 是 `{message: string}`。旧 catalog 名留给 questions-shaped 的 `request_user_input_async`。[E: codex-rs/core/src/tools/spec_plan.rs:1697][E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/src/tools/spec_plan.rs:1724]
- subagent 默认不能用，避免子线程未经 opt-in 把异步消息发给用户。[E: codex-rs/features/src/lib.rs:724][E: codex-rs/features/src/lib.rs:724][I]
- catalog 的 `send_message_to_user_async` override 作用于本工具，`send_user_message_async` override 作用于 `request_user_input_async`。[E: codex-rs/core/src/tools/spec_plan.rs:1739][E: codex-rs/core/src/tools/spec_plan.rs:1709][E: codex-rs/core/tests/suite/request_user_input_async.rs:693][E: codex-rs/core/tests/suite/request_user_input_async.rs:718]

## Sources

- `codex-rs/core/src/tools/handlers/send_message_to_user_async.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/tests/suite/request_user_input_async.rs`
- `codex-rs/protocol/src/items.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/features/src/feature_configs.rs`
- `codex-rs/core/src/tools/handlers/request_user_input_spec.rs`
- `codex-rs/core/src/session/mod.rs`

## 相关

- [request_user_input 工具](request-user-input.md)
- [request_user_input_async 工具](request-user-input-async.md)
- [工具系统机制](../../subsystems/core/tool-system.md)
