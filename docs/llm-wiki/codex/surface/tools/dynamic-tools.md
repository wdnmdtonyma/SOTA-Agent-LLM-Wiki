---
id: tool.dynamic-tools
title: Dynamic tools
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/dynamic.rs, codex-rs/tools/src/responses_api.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/tools/src/tool_search.rs, codex-rs/protocol/src/dynamic_tools.rs]
symbols: [DynamicToolSpec, DynamicToolFunctionSpec, DynamicToolNamespaceSpec, DynamicToolHandler, DynamicToolCallItem, DynamicToolResponse, DynamicToolCallResult, append_dynamic_tool_runtimes, request_dynamic_tool]
related: [tool.tool-search, tool.mcp-namespace-tools, subsys.core.tool-system]
evidence: explicit
status: verified
updated: c38deaad74
---

> Dynamic tools 是 planner 从 session/turn 的 dynamic specs 遍历出来的运行时工具定义。planner 把 `DynamicToolSpec::Function` 或 namespace 内 function 转成 `DynamicToolHandler`；handler 登记 pending response，通过 `DynamicToolCallItem` 发出 started/completed turn-item 生命周期，并在其间等待 response。[E: codex-rs/protocol/src/dynamic_tools.rs:14][E: codex-rs/core/src/tools/spec_plan.rs:263][E: codex-rs/core/src/tools/spec_plan.rs:2133][E: codex-rs/core/src/tools/spec_plan.rs:2136][E: codex-rs/core/src/tools/handlers/dynamic.rs:322][E: codex-rs/core/src/tools/handlers/dynamic.rs:332][E: codex-rs/core/src/tools/handlers/dynamic.rs:348][E: codex-rs/core/src/tools/handlers/dynamic.rs:393]

## 能回答的问题

- dynamic tool 的协议输入形态是什么？
- Function / Namespace dynamic spec 如何变成 runtime？
- `defer_loading` 如何映射到 `ToolExposure::Deferred` 和 `tool_search`？
- handler 如何发 request、等 response、再返回模型输出？

## 1 协议模型

`DynamicToolSpec` 有 `Function` 和 `Namespace` 两种；function spec 包含 `name`、`description`、`input_schema`、可选 `output_schema` 和 `defer_loading`。`output_schema` 描述成功时返回 `structuredContent`、失败时返回 `errorMessage` 的工具在 Code Mode 下的 payload。[E: codex-rs/protocol/src/dynamic_tools.rs:14][E: codex-rs/protocol/src/dynamic_tools.rs:15][E: codex-rs/protocol/src/dynamic_tools.rs:16][E: codex-rs/protocol/src/dynamic_tools.rs:22][E: codex-rs/protocol/src/dynamic_tools.rs:23][E: codex-rs/protocol/src/dynamic_tools.rs:24][E: codex-rs/protocol/src/dynamic_tools.rs:25][E: codex-rs/protocol/src/dynamic_tools.rs:29][E: codex-rs/protocol/src/dynamic_tools.rs:29][E: codex-rs/protocol/src/dynamic_tools.rs:31][E: codex-rs/tools/src/dynamic_tool.rs:16][E: codex-rs/tools/src/dynamic_tool.rs:19]

namespace spec 包含 namespace `name`、`description` 和 `tools: Vec<DynamicToolNamespaceTool>`；当前 namespace tool enum 只有 Function variant。[E: codex-rs/protocol/src/dynamic_tools.rs:37][E: codex-rs/protocol/src/dynamic_tools.rs:40][E: codex-rs/protocol/src/dynamic_tools.rs:46]

## 2 runtime 构造

`append_dynamic_tool_runtimes` 遍历 dynamic specs：Function 走 `DynamicToolHandler::new`，Namespace 遍历 `namespace.tools` 走 `new_in_namespace`，两者都经 `register_external` 注册，受 tool policy 过滤。[E: codex-rs/core/src/tools/spec_plan.rs:2133][E: codex-rs/core/src/tools/spec_plan.rs:2137][E: codex-rs/core/src/tools/spec_plan.rs:2144][E: codex-rs/core/src/tools/spec_plan.rs:2149][E: codex-rs/core/src/tools/spec_plan.rs:2158][E: codex-rs/core/src/tools/registry.rs:634][E: codex-rs/core/src/tools/registry.rs:645] tool policy 设了 `dynamic_tools_only` 时只注册 dynamic tools；该模式必须在启动时建立。[E: codex-rs/core/src/tools/spec_plan.rs:200][E: codex-rs/core/src/tools/spec_plan.rs:202][E: codex-rs/core/src/tools/spec_plan.rs:204][E: codex-rs/core/src/tools/spec_plan.rs:208]

handler construction 用 namespace/name 生成 `ToolName`，把 protocol spec 转成 `ResponsesApiTool`，再包装为 Function 或 Namespace `ToolSpec`；namespace 描述为空时用默认描述。[E: codex-rs/core/src/tools/handlers/dynamic.rs:61][E: codex-rs/core/src/tools/handlers/dynamic.rs:65][E: codex-rs/core/src/tools/handlers/dynamic.rs:68][E: codex-rs/core/src/tools/handlers/dynamic.rs:69][E: codex-rs/core/src/tools/handlers/dynamic.rs:71][E: codex-rs/core/src/tools/handlers/dynamic.rs:72][E: codex-rs/core/src/tools/handlers/dynamic.rs:76][E: codex-rs/core/src/tools/handlers/dynamic.rs:78]

## 3 deferral 与 search

`DynamicToolHandler` 将 `tool.defer_loading` 映射为 `ToolExposure::Deferred`，否则为 Direct；同时先把 Responses API tool 的 `defer_loading` 设为 `None`，tool search 规范化 namespace 时再写成 `Some(true)`。[E: codex-rs/core/src/tools/handlers/dynamic.rs:67][E: codex-rs/core/src/tools/handlers/dynamic.rs:83][E: codex-rs/core/src/tools/handlers/dynamic.rs:84][E: codex-rs/core/src/tools/handlers/dynamic.rs:86][E: codex-rs/tools/src/tool_search.rs:126]

`DynamicToolHandler::search_info()` 标记 source 为 “Dynamic tools”，描述为 “Tools provided by the current Codex thread.”。[E: codex-rs/core/src/tools/handlers/dynamic.rs:109][E: codex-rs/core/src/tools/handlers/dynamic.rs:113][E: codex-rs/core/src/tools/handlers/dynamic.rs:114]

## 4 handler 走读

handler 只接受 Function payload，arguments 解析为 JSON `Value`；然后调用 `request_dynamic_tool`。[E: codex-rs/core/src/tools/handlers/dynamic.rs:139][E: codex-rs/core/src/tools/handlers/dynamic.rs:140][E: codex-rs/core/src/tools/handlers/dynamic.rs:148][E: codex-rs/core/src/tools/handlers/dynamic.rs:149]

`request_dynamic_tool` 以 call id 登记 pending dynamic response，然后发出 `DynamicToolCallItem` started：其 `status` 为 `InProgress`，记录 call id、namespace、tool 和 arguments，结果字段暂为空。[E: codex-rs/core/src/tools/handlers/dynamic.rs:322][E: codex-rs/core/src/tools/handlers/dynamic.rs:335][E: codex-rs/core/src/tools/handlers/dynamic.rs:340]

response 到达后，completed item 按 `success` 标为 `Completed` 或 `Failed`，带 content items、success 与 duration；取消也会产生 `Failed` item 和错误文本。[E: codex-rs/core/src/tools/handlers/dynamic.rs:356][E: codex-rs/core/src/tools/handlers/dynamic.rs:364][E: codex-rs/core/src/tools/handlers/dynamic.rs:366][E: codex-rs/core/src/tools/handlers/dynamic.rs:371][E: codex-rs/core/src/tools/handlers/dynamic.rs:382][E: codex-rs/core/src/tools/handlers/dynamic.rs:386][E: codex-rs/core/src/tools/handlers/dynamic.rs:393]

返回结果是 untagged 的 `DynamicToolCallResult`：`ContentItems(DynamicToolResponse)`、`StructuredContent { structuredContent, success }` 或 `Error { errorMessage }`。content items 直接转成 function-call output；后两种被整理为 MCP 形状的值（一个 text block、`isError`、可选 `structuredContent`），供 observers 和 Code Mode 使用。[E: codex-rs/protocol/src/dynamic_tools.rs:66][E: codex-rs/protocol/src/dynamic_tools.rs:67][E: codex-rs/protocol/src/dynamic_tools.rs:73][E: codex-rs/protocol/src/dynamic_tools.rs:74][E: codex-rs/protocol/src/dynamic_tools.rs:75][E: codex-rs/protocol/src/dynamic_tools.rs:76][E: codex-rs/protocol/src/dynamic_tools.rs:81][E: codex-rs/protocol/src/dynamic_tools.rs:82][E: codex-rs/core/src/tools/handlers/dynamic.rs:179][E: codex-rs/core/src/tools/handlers/dynamic.rs:191][E: codex-rs/core/src/tools/handlers/dynamic.rs:198][E: codex-rs/core/src/tools/handlers/dynamic.rs:221][E: codex-rs/core/src/tools/handlers/dynamic.rs:222][E: codex-rs/core/src/tools/handlers/dynamic.rs:223][E: codex-rs/core/src/tools/handlers/dynamic.rs:226]

## 5 parallel support

`DynamicToolHandler` 覆写 `supports_parallel_tool_calls()` 返回 `true`，因此 dynamic tool 可并行调用（默认实现为 false）。[E: codex-rs/core/src/tools/handlers/dynamic.rs:93][E: codex-rs/core/src/tools/handlers/dynamic.rs:94][E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:136]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/dynamic.rs`
- `codex-rs/tools/src/responses_api.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/tools/src/tool_search.rs`
- `codex-rs/protocol/src/dynamic_tools.rs`

## 相关

- [tool_search 工具](tool-search.md)
- [MCP namespace tools](mcp-namespace-tools.md)
- [工具系统机制](../../subsystems/core/tool-system.md)
