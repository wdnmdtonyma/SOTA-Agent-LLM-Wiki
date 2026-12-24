---
id: tool.code-mode-wait
title: wait code-mode 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/core/src/tools/code_mode/wait_spec.rs, codex-rs/core/src/tools/code_mode/wait_handler.rs, codex-rs/core/src/tools/code_mode/mod.rs, codex-rs/core/src/guardian/tests.rs, codex-rs/code-mode-protocol/src/lib.rs, codex-rs/code-mode-protocol/src/runtime.rs, codex-rs/code-mode-runtime/src/service.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [create_wait_tool, CodeModeWaitHandler, WAIT_TOOL_NAME, WaitRequest, WaitOutcome]
related: [tool.code-mode-exec, subsys.core.tool-system]
evidence: explicit
status: verified
updated: c38deaad74
---

> code-mode `wait` 是 `exec` 的 companion function tool：它用 cell id poll yielded JavaScript cell，或终止 running cell，并把 runtime response 交给和 `exec` 相同的 formatter。

## Identity

| 项 | 当前源码事实 |
|---|---|
| wire name | `WAIT_TOOL_NAME` 是 `wait`；handler 返回 plain `wait`。[E: codex-rs/code-mode-protocol/src/lib.rs:71][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:54][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:55] |
| spec | `create_wait_tool` 返回 `ToolSpec::Function`，name 是 `wait`，`strict: false`，`output_schema: None`。[E: codex-rs/core/src/tools/code_mode/wait_spec.rs:6][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:35][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:81][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:87][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:122] |
| payload | handler 只接受 un-namespaced `wait` 的 function payload；否则返回 JSON arguments error。[E: codex-rs/core/src/tools/code_mode/wait_handler.rs:115][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:117][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:225] |

## 注册与门控

`wait` 不单独 gate；`finalize_tool_router` 在 code mode 生效时移除已有 plain `exec`/`wait`，`register_code_mode_executors` 再把 companion `wait` 与 `exec` 一起 prepend 到 registry。[E: codex-rs/core/src/tools/spec_plan.rs:570][E: codex-rs/core/src/tools/spec_plan.rs:571][E: codex-rs/core/src/tools/spec_plan.rs:576][E: codex-rs/core/src/tools/spec_plan.rs:682][E: codex-rs/core/src/tools/spec_plan.rs:1293][E: codex-rs/core/src/tools/spec_plan.rs:1303][E: codex-rs/core/src/tools/spec_plan.rs:1380][E: codex-rs/core/src/tools/spec_plan.rs:1384] description 与 parameters 可被模型 messages 覆盖。[E: codex-rs/core/src/tools/spec_plan.rs:1381][E: codex-rs/core/src/tools/spec_plan.rs:1382]

Guardian reviewer 不会单独注册非 code-mode 的 `wait`；其 tool policy 的 allowed 列表含 `exec` 与 `wait`，guardian 模型处于 CodeMode/CodeModeOnly 时经同一 router 安装 companion `wait`。集成测试断言 guardian 工具名为 `exec` 与 `wait`。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/ext/guardian-reviewer/src/settings.rs:51][E: codex-rs/ext/guardian-reviewer/src/settings.rs:52][E: codex-rs/core/src/tools/spec_plan.rs:271][E: codex-rs/core/src/guardian/tests.rs:1796]

handler 没有覆写 `supports_parallel_tool_calls`，所以按默认 trait 不是 parallel-safe。[E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:136]

## 输入

| 字段 | 必填 | 说明 |
|---|---:|---|
| `cell_id` | 是 | running `exec` cell id；schema required 只包含该字段。[E: codex-rs/core/src/tools/code_mode/wait_spec.rs:12][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:89][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:62][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:30][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:31] |
| `yield_time_ms` | 否 | 等待更多输出再 yield 的毫秒数；serde default 是 `DEFAULT_WAIT_YIELD_TIME_MS`，当前常量是 10000。[E: codex-rs/core/src/tools/code_mode/wait_spec.rs:16][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:18][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:32][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:33][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:40][E: codex-rs/code-mode-protocol/src/runtime.rs:17] |
| `max_tokens` | 否 | 传给 shared formatter 的 output budget。[E: codex-rs/core/src/tools/code_mode/wait_spec.rs:22][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:24][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:34][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:35][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:219] |
| `terminate` | 否 | default false；true 时 handler 调用 `code_mode_service.terminate`，否则调用 `wait`。[E: codex-rs/core/src/tools/code_mode/wait_spec.rs:28][E: codex-rs/core/src/tools/code_mode/wait_spec.rs:30][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:36][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:37][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:128][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:130][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:137] |

## Handler 流程

handler parse JSON arguments，构造 `CellId`，按 `terminate` 分支调用 service，并把 `max_tokens` 作为 `max_output_tokens` 一起传下去；两条路径对找不到或已关闭的 cell 都返回 `MissingCell`。[E: codex-rs/core/src/tools/code_mode/wait_handler.rs:119][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:125][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:128][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:130][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:132][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:137][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:141][E: codex-rs/code-mode-runtime/src/service.rs:281][E: codex-rs/code-mode-runtime/src/service.rs:282][E: codex-rs/code-mode-runtime/src/service.rs:283][E: codex-rs/code-mode-runtime/src/service.rs:291][E: codex-rs/code-mode-runtime/src/service.rs:298][E: codex-rs/code-mode-runtime/src/service.rs:310][E: codex-rs/code-mode-runtime/src/service.rs:311]

`WaitRequest` 包含 `cell_id`、`yield_time_ms` 和可选 `max_output_tokens`（只在 Server 截断模式生效）；`TerminateRequest` 同样带该预算。`WaitOutcome` 是 `LiveCell` 或 `MissingCell`，可转回 `RuntimeResponse`。[E: codex-rs/code-mode-protocol/src/runtime.rs:33][E: codex-rs/code-mode-protocol/src/runtime.rs:34][E: codex-rs/code-mode-protocol/src/runtime.rs:35][E: codex-rs/code-mode-protocol/src/runtime.rs:37][E: codex-rs/code-mode-protocol/src/runtime.rs:38][E: codex-rs/code-mode-protocol/src/runtime.rs:42][E: codex-rs/code-mode-protocol/src/runtime.rs:43][E: codex-rs/code-mode-protocol/src/runtime.rs:64][E: codex-rs/code-mode-protocol/src/runtime.rs:65][E: codex-rs/code-mode-protocol/src/runtime.rs:66][E: codex-rs/code-mode-protocol/src/runtime.rs:120][E: codex-rs/code-mode-protocol/src/runtime.rs:123]

如果 live-cell wait 返回非-yielded response，handler 记录 cell ended 并 finish dispatch；之后等待 elicitations 清空，再把 response 交给 `handle_runtime_response`。[E: codex-rs/core/src/tools/code_mode/wait_handler.rs:175][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:184][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:185][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:212][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:216]

shared formatter 与 `exec` 相同：response 转 function output items、sanitize image detail；`CodeModeOutputTruncation::Client` 模式下由 core 追加 `Script error` 文本并按预算截断，Server 模式下 core 不再重复处理。附带 script status，success 来自 `error_text.is_none()`。[E: codex-rs/core/src/tools/code_mode/mod.rs:283][E: codex-rs/core/src/tools/code_mode/mod.rs:291][E: codex-rs/core/src/tools/code_mode/mod.rs:306][E: codex-rs/core/src/tools/code_mode/mod.rs:307][E: codex-rs/core/src/tools/code_mode/mod.rs:308][E: codex-rs/core/src/tools/code_mode/mod.rs:309][E: codex-rs/core/src/tools/code_mode/mod.rs:312][E: codex-rs/core/src/tools/code_mode/mod.rs:315][E: codex-rs/core/src/tools/code_mode/mod.rs:317][E: codex-rs/core/src/tools/code_mode/mod.rs:319]

`CodeModeWaitHandler` 明确让 pre/post tool-use hook payload 返回 `None`，因为 wait 是已有 code cell 的 runtime control，不是独立用户动作。[E: codex-rs/core/src/tools/code_mode/wait_handler.rs:239][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:244][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:247][E: codex-rs/core/src/tools/code_mode/wait_handler.rs:254]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/ext/guardian-reviewer/src/settings.rs
- codex-rs/core/src/tools/code_mode/wait_spec.rs
- codex-rs/core/src/tools/code_mode/wait_handler.rs
- codex-rs/core/src/tools/code_mode/mod.rs
- codex-rs/core/src/guardian/tests.rs
- codex-rs/code-mode-protocol/src/lib.rs
- codex-rs/code-mode-protocol/src/runtime.rs
- codex-rs/code-mode-runtime/src/service.rs
- codex-rs/tools/src/tool_executor.rs

## 相关

- [exec code-mode 工具](code-mode-exec.md) — 启动 JavaScript cell；`wait` 是它的 companion。
