---
id: tool.request-user-input-async
title: request_user_input_async 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/handlers/request_user_input_async.rs, codex-rs/core/src/tools/handlers/send_message_to_user_async.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/prompts/src/model_messages.rs, codex-rs/core/tests/suite/request_user_input_async.rs, codex-rs/protocol/src/items.rs, codex-rs/protocol/src/protocol.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/core/src/session/world_state.rs, codex-rs/core/src/tools/handlers/request_user_input_spec.rs]
symbols: [RequestUserInputAsyncHandler, RequestUserInputAsyncArgs, AsyncUserInputQuestion]
related: [tool.send-user-message-async, tool.request-user-input, subsys.core.tool-system]
evidence: explicit
status: verified
updated: c38deaad74
---

> `request_user_input_async` 是 opt-in 的 model-only function tool:模型提交 `{questions: [{title, options?}]}` 后立即返回 `{"accepted":true}`,把问答渲染成 `AgentMessageDelivery::Async` turn item,**不结束当前 turn**,也不等待用户回复。模型 catalog 仍广告旧名 `"send_user_message_async"` 时,planner 注册的也是这个 handler。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:38][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:139][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:148][E: codex-rs/core/src/tools/spec_plan.rs:1694][E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/src/tools/spec_plan.rs:1707]

## 能回答的问题

- `request_user_input_async` 的 wire name、ToolSpec 类型和 handler 是什么?
- 旧 catalog 名 `send_user_message_async` 现在注册哪个 handler?
- 输入 schema 的 `title` / `options` 与阻塞版 `request_user_input` 有何不同?
- 成功输出是什么,turn item 怎样携带 `questions`?
- 它在什么门控下进入 `ToolRegistry`,subagent 看得到吗?
- 它会不会结束当前 turn,会不会等待用户回复?

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | function 名 `request_user_input_async`;默认 plain,当 `model_info.deferred_message_user_tools` 为 true 时放进 `message_user` namespace。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:12][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:14][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:24][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:26][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:38][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:81][E: codex-rs/core/src/tools/spec_plan.rs:1676][E: codex-rs/core/src/tools/spec_plan.rs:1677][E: codex-rs/core/src/tools/spec_plan.rs:1678] |
| 旧名 | 旧 catalog 字符串 `send_user_message_async` 只用于门控与 catalog 覆盖查找,工具面里没有该名称的 function。[E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/tests/suite/request_user_input_async.rs:936][E: codex-rs/core/tests/suite/request_user_input_async.rs:939] |
| concrete handler | `RequestUserInputAsyncHandler { namespace, description, parameters }`;description 与 parameters override 来自 catalog 的 `tools.send_user_message_async`。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:24][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:25][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:26][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:27][E: codex-rs/core/src/tools/spec_plan.rs:1707][E: codex-rs/core/src/tools/spec_plan.rs:1710][E: codex-rs/core/src/tools/spec_plan.rs:1712][E: codex-rs/prompts/src/model_messages.rs:205][E: codex-rs/prompts/src/model_messages.rs:208][E: codex-rs/prompts/src/model_messages.rs:214][E: codex-rs/prompts/src/model_messages.rs:218] |
| ToolSpec | 底层 `ResponsesApiTool`,`strict: false`,`output_schema: None`。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:80][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:83][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:86] |
| exposure | 默认 `DirectModelOnly`;catalog 使用 `message_user`、开启 `DeferAsyncUserMessaging` 且可 defer 时为 `DeferredModelOnly`。两者都不作为 code-mode nested tool 暴露。[E: codex-rs/core/src/tools/spec_plan.rs:1682][E: codex-rs/core/src/tools/spec_plan.rs:1685][E: codex-rs/core/src/tools/spec_plan.rs:1686][E: codex-rs/core/src/tools/spec_plan.rs:1688] |

## 2 用途定位

默认 description 要求只用于在进行中的工作里索取缺失信息、偏好、约束、澄清或批准;工具立即返回,回复(若有)作为新的 user message 异步到达;UI 始终允许自由文本,预选项不会自动提交。[E: codex-rs/prompts/src/model_messages.rs:62]

它和阻塞版 `request_user_input` 不同:本工具只 emit 带 `questions` 的异步 agent message。它和 `send_message_to_user_async` 也不同:后者的 turn item `questions` 为 `None`。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:139][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:140][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:114]

## 3 输入 schema 表

顶层只有必填字段 `questions`,additional properties 关闭;参数结构使用 `deny_unknown_fields`;`questions` 数组 `min_items = 1`。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:31][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:62][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:66][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:66]

| 字段 | 类型 | 必填 | 说明 | 校验/约束 |
|---|---|---:|---|---|
| `questions` | array | 是 | 按展示顺序的一组自包含问题。 | 空数组报 `questions must not be empty`。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:106][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:108][E: codex-rs/core/tests/suite/request_user_input_async.rs:956] |
| `questions[].title` | string | 是 | 展示给用户的完整问题。 | required 只含 `title`;trim 后为空报错。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:49][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:52][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:113][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:115] |
| `questions[].options` | array<string> | 否 | 建议答案,推荐项放第一(默认预选),不要放 Other 占位。 | schema `min_items = 1`;空数组或空白项报错。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:44][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:46][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:120][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:122] |

协议类型是 `AsyncUserInputQuestion { title, options }`。[E: codex-rs/protocol/src/items.rs:187][E: codex-rs/protocol/src/items.rs:188][E: codex-rs/protocol/src/items.rs:189] catalog 可整体替换参数 schema,解析失败则告警并用 bundled schema。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:69][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:70][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:72]

## 4 输出 schema & 截断

成功时正文是固定 JSON `{"accepted":true}`,success 为 true。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:147][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:148][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:148]

用户可见内容走 `TurnItem::AgentMessage`:`delivery: Some(Async)`、`phase: Some(FinalAnswer)`、`questions: Some(args.questions)`;文本把每个 title 与 `- option` 行拼接,问题间以空行分隔。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:118][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:125][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:130][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:135][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:137][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:139][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:140][E: codex-rs/protocol/src/items.rs:181]

无效参数只向模型返回错误,不 emit async agent message。[E: codex-rs/core/tests/suite/request_user_input_async.rs:960]

## 5 ToolSpec 类型

默认为 `ToolSpec::Function`;`message_user` 模式下包进 namespace。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:80][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:18][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:20]

## 6 注册与门控

`add_core_utility_tools` 同时要求:[E: codex-rs/core/src/tools/spec_plan.rs:1692][E: codex-rs/core/src/tools/spec_plan.rs:1693][E: codex-rs/core/src/tools/spec_plan.rs:1700]

1. `experimental_request_user_input_enabled` 为 true。
2. `turn_context.root_capabilities_restricted` 为 false。
3. `model_info.experimental_supported_tools` 含 `request_user_input_async` 或 `send_user_message_async`(源码注释写明旧 catalog 仍用后者)。

`add_core_tool_sources` 在 `require_managed_sandbox` 且 thread 或任一 environment 不是 Managed 时 early return,从而不注册。[E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1483][E: codex-rs/core/src/tools/spec_plan.rs:1490]

集成测试覆盖注册对用户输入开关与旧名 capability 的依赖。[E: codex-rs/core/tests/suite/request_user_input_async.rs:68][E: codex-rs/core/tests/suite/request_user_input_async.rs:69][E: codex-rs/core/tests/suite/request_user_input_async.rs:75]

## 7 parallel-safe

handler 没有覆写 `supports_parallel_tool_calls()`,默认 `false`。[E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:136]

## 8 handler 走读

1. 只接受 Function payload。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:100][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:102]
2. 反序列化参数,拒绝空 `questions`、空 title、空/含空白 option。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:105][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:106][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:113][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:120]
3. 拼接消息文本,构造 `TurnItem::AgentMessage`,依次 emit started/completed。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:127][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:130][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:144][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:145]
4. 立即返回 `{"accepted":true}`,不订阅回复,也不 abort turn。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:147][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:148]

`CoreToolRuntime::is_builtin_control_tool()` 返回 `true`。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:156][E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:157]

## 9 设计动机·edge·历史

- catalog description 与门控仍认旧名 `send_user_message_async`,live 工具名是 `request_user_input_async`。[E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/prompts/src/model_messages.rs:208]
- 消息形状的异步工具是 `send_message_to_user_async`,见 [send_message_to_user_async 工具](send-user-message-async.md);它另有 `Feature::SendMessageToUserAsync` 与 subagent 开关。[E: codex-rs/core/src/tools/spec_plan.rs:1719][E: codex-rs/core/src/tools/spec_plan.rs:1721][E: codex-rs/core/src/tools/spec_plan.rs:1727]
- persistent-mode 文案按 `deferred_message_user_tools` 在 `message_user.send_message_to_user_async` 与 `functions.send_user_message_async` 之间选择。[E: codex-rs/core/src/session/world_state.rs:440][E: codex-rs/core/src/session/world_state.rs:449][E: codex-rs/core/src/session/world_state.rs:454][E: codex-rs/core/src/session/world_state.rs:459]
- 受限 root capability 的 thread(典型为子 agent)看不到本工具,避免异步提问发到用户主会话。[E: codex-rs/core/src/tools/spec_plan.rs:1693][I]

## Sources

- codex-rs/core/src/tools/handlers/request_user_input_spec.rs
- `codex-rs/core/src/tools/handlers/request_user_input_async.rs`
- `codex-rs/core/src/tools/handlers/send_message_to_user_async.rs`
- `codex-rs/prompts/src/model_messages.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/tests/suite/request_user_input_async.rs`
- `codex-rs/protocol/src/items.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/core/src/session/world_state.rs`

## 相关

- [send_message_to_user_async 工具](send-user-message-async.md)
- [request_user_input 工具](request-user-input.md)
- [工具系统机制](../../subsystems/core/tool-system.md)
