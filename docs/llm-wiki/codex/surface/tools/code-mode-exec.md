---
id: tool.code-mode-exec
title: exec code-mode 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/core/src/tools/code_mode/execute_spec.rs, codex-rs/core/src/tools/code_mode/execute_handler.rs, codex-rs/core/src/tools/code_mode/mod.rs, codex-rs/core/src/guardian/tests.rs, codex-rs/code-mode-protocol/src/lib.rs, codex-rs/code-mode-protocol/src/runtime.rs, codex-rs/code-mode-protocol/src/description.rs, codex-rs/code-mode-runtime/src/service.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [create_code_mode_tool, CodeModeExecuteHandler, PUBLIC_TOOL_NAME, ExecuteRequest]
related: [tool.code-mode-wait, tool.exec-command, subsys.core.tool-system, subsys.core.tool-router]
evidence: explicit
status: verified
updated: c38deaad74
---

> code-mode `exec` 是 un-namespaced freeform JavaScript tool。`spec_plan.rs` 在 code mode 有效时 prepend `exec` 和 companion `wait`，并把当前可用于 code mode 的 nested tools 放进 `exec` description/runtime。

## Identity

| 项 | 当前源码事实 |
|---|---|
| wire name | `PUBLIC_TOOL_NAME` 是 `exec`；handler 返回 plain `exec`。[E: codex-rs/code-mode-protocol/src/lib.rs:70][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:222][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:223] |
| spec | `create_code_mode_tool` 返回 `ToolSpec::Freeform`，format 是 lark grammar，name 是 `exec`。[E: codex-rs/core/src/tools/code_mode/execute_spec.rs:5][E: codex-rs/core/src/tools/code_mode/execute_spec.rs:16][E: codex-rs/core/src/tools/code_mode/execute_spec.rs:17][E: codex-rs/core/src/tools/code_mode/execute_spec.rs:20] |
| payload | handler 只匹配 `ToolPayload::Custom`，并要求 tool name 是 un-namespaced `exec`。[E: codex-rs/core/src/tools/code_mode/execute_handler.rs:275][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:300][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:301] |

## 注册与门控

`finalize_tool_router` 在 code mode 生效时先移除旧 plain `exec`/`wait`，再调用 `register_code_mode_executors`。注册器遍历 `code_mode_tools()`，记录 nested tool 名称映射；Deferred 或已直接可见的工具有执行路由但不写进 prompt 描述；最后依次 prepend `wait` 与 `exec`。[E: codex-rs/core/src/tools/spec_plan.rs:570][E: codex-rs/core/src/tools/spec_plan.rs:571][E: codex-rs/core/src/tools/spec_plan.rs:576][E: codex-rs/core/src/tools/spec_plan.rs:682][E: codex-rs/core/src/tools/spec_plan.rs:1293][E: codex-rs/core/src/tools/spec_plan.rs:1310][E: codex-rs/core/src/tools/spec_plan.rs:1311][E: codex-rs/core/src/tools/spec_plan.rs:1314][E: codex-rs/core/src/tools/spec_plan.rs:1315][E: codex-rs/core/src/tools/spec_plan.rs:1317][E: codex-rs/core/src/tools/spec_plan.rs:1380][E: codex-rs/core/src/tools/spec_plan.rs:1384]

`exec` 的 description 由 `build_exec_tool_description_and_definitions` 生成后交给 `create_code_mode_tool`；`unified_image_budget_enabled` 为真时隐藏 image detail。当模型用 responses-lite、开启 `IncrementalTools` 与 `IncrementalExecTools` 且为 `CodeModeOnly` 时，还保留 exec definitions 供增量下发。[E: codex-rs/core/src/tools/spec_plan.rs:1340][E: codex-rs/core/src/tools/spec_plan.rs:1341][E: codex-rs/core/src/tools/spec_plan.rs:1342][E: codex-rs/core/src/tools/spec_plan.rs:1344][E: codex-rs/core/src/tools/spec_plan.rs:1347][E: codex-rs/core/src/tools/spec_plan.rs:1348][E: codex-rs/core/src/tools/spec_plan.rs:1349][E: codex-rs/core/src/tools/spec_plan.rs:1350][E: codex-rs/core/src/tools/spec_plan.rs:1360][E: codex-rs/core/src/tools/spec_plan.rs:1373][E: codex-rs/core/src/tools/spec_plan.rs:1375]

Guardian reviewer 用 `reviewer_tool_policy()`：allowed tools 含 `exec_command` / `write_stdin` / `environment_info` / `view_image` / `exec` / `wait`，并 `require_managed_sandbox`、`require_unified_exec`。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/ext/guardian-reviewer/src/settings.rs:47][E: codex-rs/ext/guardian-reviewer/src/settings.rs:49][E: codex-rs/ext/guardian-reviewer/src/settings.rs:51][E: codex-rs/ext/guardian-reviewer/src/settings.rs:52][E: codex-rs/ext/guardian-reviewer/src/settings.rs:58][E: codex-rs/ext/guardian-reviewer/src/settings.rs:60][E: codex-rs/core/src/tools/spec_plan.rs:1479] 这不阻止 code mode：guardian 模型处于 `CodeMode` / `CodeModeOnly` 时经同一 router prepend `exec`/`wait`。[E: codex-rs/core/src/tools/spec_plan.rs:271][E: codex-rs/core/src/tools/spec_plan.rs:570][E: codex-rs/core/src/tools/spec_plan.rs:1380][E: codex-rs/core/src/tools/spec_plan.rs:1384] 集成测试断言 guardian 可见 `exec`/`wait`，nested 名为 `exec_command` / `view_image` / `write_stdin`。[E: codex-rs/core/src/guardian/tests.rs:1796][E: codex-rs/core/src/guardian/tests.rs:1811]

## 输入与 pragma

`exec` 的 freeform grammar 接受纯 source，或第一行 `// @exec:...` 后跟 source；`SOURCE` 至少包含一个字符。[E: codex-rs/core/src/tools/code_mode/execute_spec.rs:7][E: codex-rs/core/src/tools/code_mode/execute_spec.rs:8][E: codex-rs/core/src/tools/code_mode/execute_spec.rs:9][E: codex-rs/core/src/tools/code_mode/execute_spec.rs:11][E: codex-rs/core/src/tools/code_mode/execute_spec.rs:13]

runtime parser `parse_exec_source` 拒绝空白 input；pragma 必须后接 JavaScript source，JSON object 只支持 `yield_time_ms` 和 `max_output_tokens` 字段。[E: codex-rs/code-mode-protocol/src/description.rs:208][E: codex-rs/code-mode-protocol/src/description.rs:209][E: codex-rs/code-mode-protocol/src/description.rs:228][E: codex-rs/code-mode-protocol/src/description.rs:236][E: codex-rs/code-mode-protocol/src/description.rs:252][E: codex-rs/code-mode-protocol/src/description.rs:253]

`ExecuteRequest` 包含 call id、enabled tools、`namespace_instructions`、source、optional yield time 和 optional max output tokens；默认 exec yield time 是 10000 ms。[E: codex-rs/code-mode-protocol/src/runtime.rs:16][E: codex-rs/code-mode-protocol/src/runtime.rs:21][E: codex-rs/code-mode-protocol/src/runtime.rs:22][E: codex-rs/code-mode-protocol/src/runtime.rs:23][E: codex-rs/code-mode-protocol/src/runtime.rs:26][E: codex-rs/code-mode-protocol/src/runtime.rs:27][E: codex-rs/code-mode-protocol/src/runtime.rs:28][E: codex-rs/code-mode-protocol/src/runtime.rs:29][E: codex-rs/code-mode-runtime/src/service.rs:182]

## Handler 流程

handler parse raw source，整理 nested tool definitions（按名称排序去重），向 session code-mode service 发送 `ExecuteRequest`；service 返回带 cell id 的 `StartedCell`。[E: codex-rs/core/src/tools/code_mode/execute_handler.rs:77][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:80][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:104][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:105][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:107][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:145][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:146][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:149][E: codex-rs/code-mode-runtime/src/service.rs:163][E: codex-rs/code-mode-runtime/src/service.rs:187][E: codex-rs/code-mode-runtime/src/service.rs:213]

core 记录 code-cell trace，标记 cell ready for dispatch，等待 initial response；`Yielded` 时记录 yield，否则记录 ended 并发出 `CellClosed` analytics。返回前等待 elicitations 清空。[E: codex-rs/core/src/tools/code_mode/execute_handler.rs:170][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:178][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:180][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:192][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:193][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:195][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:200][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:206]

`handle_runtime_response` 把 `Yielded`/`Terminated`/`Result` 转成 function output items 并 sanitize image detail；仅在 `CodeModeOutputTruncation::Client` 模式下由 core 追加错误文本和按 token budget 截断。附带 script status；`Result` 的 success 取决于 `error_text.is_none()`。[E: codex-rs/core/src/tools/code_mode/mod.rs:283][E: codex-rs/core/src/tools/code_mode/mod.rs:291][E: codex-rs/core/src/tools/code_mode/mod.rs:306][E: codex-rs/core/src/tools/code_mode/mod.rs:307][E: codex-rs/core/src/tools/code_mode/mod.rs:308][E: codex-rs/core/src/tools/code_mode/mod.rs:309][E: codex-rs/core/src/tools/code_mode/mod.rs:312][E: codex-rs/core/src/tools/code_mode/mod.rs:315][E: codex-rs/core/src/tools/code_mode/mod.rs:319][E: codex-rs/core/src/tools/code_mode/mod.rs:325]

`exec` cannot invoke itself from code-mode nested tool calls.[E: codex-rs/core/src/tools/code_mode/mod.rs:393]

handler 没有覆写 `supports_parallel_tool_calls`，所以按默认 trait 不是 parallel-safe。[E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:136]

## Sources

- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/ext/guardian-reviewer/src/settings.rs
- codex-rs/core/src/tools/code_mode/execute_spec.rs
- codex-rs/core/src/tools/code_mode/execute_handler.rs
- codex-rs/core/src/tools/code_mode/mod.rs
- codex-rs/core/src/guardian/tests.rs
- codex-rs/code-mode-protocol/src/lib.rs
- codex-rs/code-mode-protocol/src/runtime.rs
- codex-rs/code-mode-protocol/src/description.rs
- codex-rs/code-mode-runtime/src/service.rs
- codex-rs/tools/src/tool_executor.rs

## 相关

- [wait code-mode 工具](code-mode-wait.md) — companion `wait`，poll / terminate yielded cell。
- [exec_command 工具](exec-command.md) — guardian code-mode 下可嵌套的命令执行工具。
