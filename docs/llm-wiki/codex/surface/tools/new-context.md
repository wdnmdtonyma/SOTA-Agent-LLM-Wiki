---
id: tool.new-context
title: new_context 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/new_context_window.rs, codex-rs/core/src/tools/handlers/new_context_window_spec.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/core/src/session/context_window.rs, codex-rs/core/src/session/turn.rs]
symbols: [NewContextWindowHandler, create_new_context_window_tool, NEW_CONTEXT_WINDOW_TOOL_NAME]
related: [tool.get-context-remaining, subsys.core.tool-system, subsys.core.context-manager]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `new_context` 是 token-budget 工具族的一员,用于请求开启新的 context window;tool description 声明不会清除、重置或影响 environment state,成功文本声明不会总结会话历史,且禁用 auto compaction 的 thread 会拒绝调用。[E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:13][E: codex-rs/core/src/tools/handlers/new_context_window.rs:14][E: codex-rs/core/src/tools/handlers/new_context_window.rs:45][E: codex-rs/core/src/tools/handlers/new_context_window.rs:47]

## 能回答的问题

- `new_context` 的 wire name 和 handler 是什么?
- `new_context` 在什么 gate 下注册?
- `new_context` 的输入和输出是什么?
- 为什么 `new_context` 是 DirectModelOnly?

## 1 Identity

`NEW_CONTEXT_WINDOW_TOOL_NAME` 的值是 `new_context`,handler 是 `NewContextWindowHandler`。[E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:8][E: codex-rs/core/src/tools/handlers/new_context_window.rs:16]

handler 由 `new(messages)` 构造并缓存 spec,`tool_name` 返回 plain `new_context`。[E: codex-rs/core/src/tools/handlers/new_context_window.rs:21][E: codex-rs/core/src/tools/handlers/new_context_window.rs:23][E: codex-rs/core/src/tools/handlers/new_context_window.rs:29][E: codex-rs/core/src/tools/handlers/new_context_window.rs:30][E: codex-rs/core/src/tools/handlers/new_context_window.rs:34]

## 2 用途定位

默认模型描述是 `Start a new context window. Does not clear, reset, or otherwise affect environment state.`;model catalog 的 `context_management.new_context` 消息可经 `with_catalog_tool_message` 覆盖工具定义。成功返回固定消息 `A new context window will start without summarizing conversation history.`[E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:13][E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:19][E: codex-rs/core/src/tools/handlers/new_context_window.rs:14][E: codex-rs/core/src/tools/spec_plan.rs:1793]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---:|---|---|
| 无 | object | 否 | 空对象 | 空参数表,无 required 字段,且 `additionalProperties=false`。[E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:16] |

## 4 输出 schema & 截断

`new_context` 没有 structured `output_schema`;成功时返回固定文本并标记 success。[E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:17][E: codex-rs/core/src/tools/handlers/new_context_window.rs:56][E: codex-rs/core/src/tools/handlers/new_context_window.rs:57][E: codex-rs/core/src/tools/handlers/new_context_window.rs:58]

## 5 ToolSpec 类型

`new_context` 是 `ToolSpec::Function(ResponsesApiTool)`。[E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:11][E: codex-rs/core/src/tools/handlers/new_context_window_spec.rs:19]

## 6 注册与门控

`Feature::TokenBudget` 开启时注册 `NewContextWindowHandler`(`ToolExposure::DirectModelOnly`);同一 gate 也注册 `GetContextRemainingHandler`(默认 `Direct`)。[E: codex-rs/core/src/tools/spec_plan.rs:1789][E: codex-rs/core/src/tools/spec_plan.rs:1791][E: codex-rs/core/src/tools/spec_plan.rs:1795][E: codex-rs/core/src/tools/spec_plan.rs:1797]

`add_core_tool_sources` 在 `require_managed_sandbox` 且(thread profile 不是 Managed,或任一 turn environment 不是 Managed)时 early return,跳过其后的 core sources。[E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1483][E: codex-rs/core/src/tools/spec_plan.rs:1490]

## 7 parallel-safe

`NewContextWindowHandler` 没有覆写 `supports_parallel_tool_calls`,因此使用默认值 `false`。[E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:136]

## 8 handler 走读

handler 只接受 function payload;其他 payload 返回 `new_context handler received unsupported payload`。随后检查 `session.allows_auto_compaction()`,不允许时返回 `Context resets are disabled for this thread.`。[E: codex-rs/core/src/tools/handlers/new_context_window.rs:39][E: codex-rs/core/src/tools/handlers/new_context_window.rs:41][E: codex-rs/core/src/tools/handlers/new_context_window.rs:45][E: codex-rs/core/src/tools/handlers/new_context_window.rs:47]

通过后调用 `request_new_context_window(turn)` 登记请求,turn loop 用 `take_new_context_window_request` 按 turn 取走。[E: codex-rs/core/src/tools/handlers/new_context_window.rs:51][E: codex-rs/core/src/tools/handlers/new_context_window.rs:53][E: codex-rs/core/src/session/context_window.rs:15][E: codex-rs/core/src/session/context_window.rs:21][E: codex-rs/core/src/session/turn.rs:985]

## 9 设计动机·edge·历史

`new_context` 通过 `DirectModelOnly` 暴露,表示它在模型工具面可见,但不作为 code-mode nested tool 暴露。[E: codex-rs/core/src/tools/spec_plan.rs:1795][I]

## Sources

- codex-rs/core/src/session/turn.rs
- codex-rs/core/src/session/context_window.rs
- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/new_context_window.rs
- codex-rs/core/src/tools/handlers/new_context_window_spec.rs
- codex-rs/tools/src/tool_executor.rs

## 相关

- `tool.get-context-remaining`
- `subsys.core.tool-system`
- `subsys.core.context-manager`
