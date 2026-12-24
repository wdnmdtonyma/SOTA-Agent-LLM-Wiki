---
id: spine.trace-mcp-call
title: trace: MCP call
kind: flow
tier: T0
source: [codex-rs/core/src/session/mcp.rs, codex-rs/core/src/session/mcp_runtime.rs, codex-rs/core/src/session/step_context.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/handlers/mcp.rs, codex-rs/core/src/mcp_tool_call.rs, codex-rs/codex-mcp/src/runtime.rs, codex-rs/codex-mcp/src/binding.rs, codex-rs/codex-mcp/src/rmcp_client.rs, codex-rs/codex-mcp/src/client_tool_catalog.rs]
symbols: [mcp_runtime_for_step, handle_mcp_tool_call, McpBinding::prepare_call, PreparedMcpCall::call_with_admission]
related: [spine.tool-call-anatomy, spine.turn-end-to-end, subsys.mcp.client, tool.list-mcp-resources, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: c38deaad74
---

> 一次 MCP tool call 有两个 binding 边界：sampling step 的 binding 决定模型看到的 tool spec；执行前 `Session::prepare_mcp_call` 会再次 refresh，再对广告时的 `ToolInfo` 调用 published runtime 的 `prepare_call`。catalog snapshot guard 只保护后一个 prepared call 到发送之间的窗口。

## 流程

```mermaid
flowchart TD
    STEP["sampling step"] --> REFRESH["refresh_mcp_if_dirty"]
    REFRESH --> BINDING["McpBinding: frozen catalog + clients"]
    BINDING --> PLAN["spec_plan / McpHandler (ToolInfo + spec)"]
    MODEL["FunctionCall(namespace, name)"] --> ROUTER["ToolRouter"]
    ROUTER --> HANDLER["McpHandler"]
    HANDLER --> PREP["Session::prepare_mcp_call(&ToolInfo)"]
    PREP --> REFRESH2["refresh_mcp_if_dirty"]
    REFRESH2 --> PREPARED["mcp_runtime.prepare_call(advertised_tool)"]
    PREPARED --> APPROVAL["policy / approval / metadata"]
    APPROVAL --> REVISION["catalog snapshot check"]
    REVISION --> RMCP["exact RmcpClient tools/call"]
```

## 端到端步骤

1. `mcp_runtime_for_step` 比较 ready 的 selected capability roots，不一致时以 `SelectedCapabilityRootsChanged` 标记 runtime dirty，随后捕获 `McpBinding`；这一步发生在 model-visible tools 被构建之前。[E: codex-rs/core/src/session/mcp.rs:517][E: codex-rs/core/src/session/mcp.rs:534]
2. binding 保存该 step 的冻结 catalog（按 `McpServerKey`/tool 索引的 `calls`）与 client 集合；planner 用 `tools()` 创建 model-visible specs，但后续普通 MCP handler 不携带这个 binding。server 身份现在是 `McpServerKey`，可按 environment 限定。[E: codex-rs/codex-mcp/src/binding.rs:54][E: codex-rs/codex-mcp/src/binding.rs:104][E: codex-rs/core/src/tools/handlers/mcp.rs:108][E: codex-rs/core/src/tools/handlers/mcp.rs:109]
3. `add_mcp_resource_tools` 在 `context.mcp.has_servers()` 或 tool mode 为 `CodeModeOnly` 时注册 list/read resource handlers；`build_tool_router` 通过 `mcp_handler_cache.append_mcp_tools` 把 binding 的 catalog 注册为 `McpHandler`。Guardian basic session（及 explicit isolation）在 `required_mcp_servers_for_input` 直接返回空，不把 mention 扩成 MCP 依赖。[E: codex-rs/core/src/tools/spec_plan.rs:1583][E: codex-rs/core/src/tools/spec_plan.rs:1584][E: codex-rs/core/src/tools/spec_plan.rs:239][E: codex-rs/core/src/session/turn.rs:1439][E: codex-rs/core/src/session/turn.rs:1440][E: codex-rs/core/src/session/turn.rs:1442]
4. 模型返回 namespaced `FunctionCall` 后，router 用 namespace/name 构造 `ToolName` 与 function payload；registry 通过 canonical MCP tool name 命中对应 handler。[E: codex-rs/core/src/tools/router.rs:303][E: codex-rs/core/src/tools/router.rs:316][E: codex-rs/core/src/tools/handlers/mcp.rs:187]
5. `McpHandler` 只保存共享的 `McpHandlerDefinition`（`ToolInfo` + spec）；`handle_call` 先调 `session.prepare_mcp_call(&self.definition.tool_info)`，再把 arguments 与 prepared 结果交给 `handle_mcp_tool_call`。[E: codex-rs/core/src/tools/handlers/mcp.rs:63][E: codex-rs/core/src/tools/handlers/mcp.rs:65][E: codex-rs/core/src/tools/handlers/mcp.rs:109][E: codex-rs/core/src/tools/handlers/mcp.rs:254][E: codex-rs/core/src/tools/handlers/mcp.rs:256][E: codex-rs/core/src/tools/handlers/mcp.rs:360]
6. `Session::prepare_mcp_call` 接受 `&ToolInfo`，先 `refresh_mcp_if_dirty()`，Apps server 还等待进行中的 tool refresh，再对 published runtime 调 `prepare_call`。返回的是 `anyhow::Result`；`handle_mcp_tool_call` 遇到错误在任何 started item 之前以 skip 结果返回。Apps 的 invocation context 若在 refresh 后改变，只允许发给广告它的同一连接。[E: codex-rs/core/src/session/mcp_runtime.rs:63][E: codex-rs/core/src/session/mcp_runtime.rs:67][E: codex-rs/core/src/session/mcp_runtime.rs:71][E: codex-rs/core/src/session/mcp_runtime.rs:75][E: codex-rs/core/src/mcp_tool_call.rs:214][E: codex-rs/core/src/mcp_tool_call.rs:219][E: codex-rs/core/src/mcp_tool_call.rs:220][E: codex-rs/core/src/mcp_tool_call.rs:240]
7. 若 call-time lookup 成功，core 计算 `mcp_tool_approval_policy`、登记 approval metadata、发 started 通知，再走 `maybe_request_mcp_tool_approval`。[E: codex-rs/core/src/mcp_tool_call.rs:260][E: codex-rs/core/src/mcp_tool_call.rs:291][E: codex-rs/core/src/mcp_tool_call.rs:301][E: codex-rs/core/src/mcp_tool_call.rs:310]
8. irreversible preparation 与发送进入 `PreparedMcpCall::call_with_admission`：它在 `tool_catalog.run_with_snapshot` 内执行；若 client 有更新的 refresh revision，或 revision 变化且工具定义不再匹配，就拒绝调用。[E: codex-rs/core/src/mcp_tool_call.rs:627][E: codex-rs/codex-mcp/src/binding.rs:491][E: codex-rs/codex-mcp/src/binding.rs:513][E: codex-rs/codex-mcp/src/client_tool_catalog.rs:330][E: codex-rs/codex-mcp/src/client_tool_catalog.rs:331][E: codex-rs/codex-mcp/src/client_tool_catalog.rs:332][E: codex-rs/codex-mcp/src/client_tool_catalog.rs:334]
9. RMCP result 转成 Codex `CallToolResult` 后，core 按模型能力 sanitize，并为 event copy 做大小截断，再发送 completed item。[E: codex-rs/core/src/mcp_tool_call.rs:846][E: codex-rs/core/src/mcp_tool_call.rs:890][E: codex-rs/core/src/mcp_tool_call.rs:897]

## 决策点

- approval authority、server metadata、plugin provenance 与 client identity 来自执行前 `prepare_mcp_call(&ToolInfo)` 生成的 prepared call，而不是广告时 binding。snapshot guard 避免的是 prepare 后的 catalog replacement 穿透，不是整个 sampling step 的 refresh。[E: codex-rs/core/src/session/mcp_runtime.rs:63][E: codex-rs/core/src/tools/handlers/mcp.rs:254][E: codex-rs/codex-mcp/src/client_tool_catalog.rs:318][I]
- MCP approval 仍在 `mcp_tool_call.rs` 内实现，没有复用 shell/apply-patch 的 `ToolOrchestrator`。[E: codex-rs/core/src/mcp_tool_call.rs:310][I]
- resource handlers 以 step binding 为入口，但这是“尽量固定”而非绝对快照：指定 server 若存在 captured client 就使用它，缺失时回退该 binding 持有的 live connection set；all-server 汇总只遍历 captured clients。普通 MCP call 则执行前 refresh 后取 current binding。[E: codex-rs/codex-mcp/src/binding.rs:150][E: codex-rs/codex-mcp/src/binding.rs:153][E: codex-rs/codex-mcp/src/binding.rs:162][I]

## Sources

- `codex-rs/core/src/session/mcp.rs`
- `codex-rs/core/src/session/mcp_runtime.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/handlers/mcp.rs`
- `codex-rs/core/src/mcp_tool_call.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/codex-mcp/src/runtime.rs`
- `codex-rs/codex-mcp/src/binding.rs`
- `codex-rs/codex-mcp/src/rmcp_client.rs`
- `codex-rs/codex-mcp/src/client_tool_catalog.rs`

## 相关

- [MCP client runtime](../subsystems/mcp/client.md)
- [工具调用解剖](tool-call-anatomy.md)
- [一次 turn 端到端](turn-end-to-end.md)
