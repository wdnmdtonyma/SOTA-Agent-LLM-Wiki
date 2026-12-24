---
id: tool.get-context-remaining
title: get_context_remaining 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/get_context_remaining.rs, codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [GetContextRemainingHandler, create_get_context_remaining_tool, GET_CONTEXT_REMAINING_TOOL_NAME]
related: [tool.new-context, subsys.core.tool-system, subsys.core.context-manager]
evidence: explicit
status: verified
updated: c38deaad74
---

> `get_context_remaining` 查询当前 context window 剩余 token 数,在 token-budget feature 下与 `new_context` 同时注册。

## 能回答的问题

- `get_context_remaining` 返回什么字段?
- context window 不可得时返回什么?
- `get_context_remaining` 的注册 gate 是什么?
- `get_context_remaining` 在 code-mode 中如何表达结果?

## 1 Identity

`GET_CONTEXT_REMAINING_TOOL_NAME` 的值是 `get_context_remaining`,handler 是 `GetContextRemainingHandler`。[E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:10][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:60]

handler 由 `new(messages)` 构造并缓存 spec；`tool_name` 返回 plain `get_context_remaining`。[E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:65][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:67][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:73][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:74][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:82]

## 2 用途定位

默认模型描述是获取当前 context window 剩余 token 数；model catalog 的 `context_management.get_context_remaining` 消息可经 `with_catalog_tool_message` 覆盖默认工具定义。[E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:15][E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:21][E: codex-rs/core/src/tools/spec_plan.rs:1798]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---:|---|---|
| 无 | object | 否 | 空对象 | spec 使用空 object 参数,无 required 字段,且 `additionalProperties=false`。[E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:18] |

## 4 输出 schema & 截断

`get_context_remaining` 的 output schema 是 object,包含必填 `tokens_left`;该字段可以是 integer 或 null。[E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:19][E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:26][E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:28][E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:30][E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:31][E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:36]

handler 调用 `context_window_token_status(session, turn)`,把 `base_window_tokens_remaining` 作为 `tokens_left` 输出；该值不可得时为 `null`。它表示基础 context window 剩余量，不是距 compaction 的 token 数。[E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:93][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:95][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:100]

## 5 ToolSpec 类型

`get_context_remaining` 是 `ToolSpec::Function(ResponsesApiTool)`。[E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:13][E: codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs:21]

## 6 注册与门控

`Feature::TokenBudget` 开启时注册 `NewContextWindowHandler`（`DirectModelOnly`）和 `GetContextRemainingHandler`（`registry.add`，默认 `Direct`）。[E: codex-rs/core/src/tools/spec_plan.rs:1789][E: codex-rs/core/src/tools/spec_plan.rs:1795][E: codex-rs/core/src/tools/spec_plan.rs:1797]

`add_core_tool_sources` 在 `require_managed_sandbox` 且（thread profile 不是 Managed，或任一 turn environment 不是 Managed）时 early return，跳过其后的 core sources。[E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1483][E: codex-rs/core/src/tools/spec_plan.rs:1490]

## 7 parallel-safe

`GetContextRemainingHandler` 覆写 `supports_parallel_tool_calls` 返回 `true`。[E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:77][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:78]

## 8 handler 走读

handler 只接受 function payload,随后读取 session 与 step turn 的 context-window token 状态,最后返回 `GetContextRemainingOutput`。[E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:87][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:93][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:99]

`GetContextRemainingOutput` 的普通 tool output 是 `TokenBudgetRemainingContext` 渲染出的内容项（未知时用 `unknown()`）,code-mode result 则是 JSON `{ "tokens_left": ... }`。[E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:32][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:34][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:49][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:54][E: codex-rs/core/src/tools/handlers/get_context_remaining.rs:55]

## 9 设计动机·edge·历史

`get_context_remaining` 与 `new_context` 同属 token-budget surface;前者只读剩余预算,后者请求切换新 context window。[I]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/tools/handlers/get_context_remaining.rs
- codex-rs/core/src/tools/handlers/get_context_remaining_spec.rs
- codex-rs/tools/src/tool_executor.rs

## 相关

- `tool.new-context`
- `subsys.core.tool-system`
- `subsys.core.context-manager`
