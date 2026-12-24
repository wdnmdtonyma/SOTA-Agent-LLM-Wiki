---
id: tool.mcp-namespace-tools
title: MCP namespace tools
kind: tool
tier: T1
source: [codex-rs/core/src/mcp_tool_exposure.rs, codex-rs/core/src/session/step_context.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/mcp.rs, codex-rs/core/src/mcp_tool_call.rs, codex-rs/core/src/config/mod.rs, codex-rs/codex-mcp/src/binding.rs, codex-rs/codex-mcp/src/rmcp_client.rs, codex-rs/codex-mcp/src/pagination.rs, codex-rs/codex-mcp/src/tool_catalog_cache.rs, codex-rs/rmcp-client/src/protocol_mode.rs, codex-rs/rmcp-client/src/rmcp_client.rs, codex-rs/tools/src/responses_api.rs, codex-rs/tools/src/tool_search.rs, codex-rs/features/src/lib.rs]
symbols: [append_mcp_tools, McpHandler, McpHandlerDefinition, McpHandlerCache, SharedMcpDefinitions, apply_mcp_tool_exposure_policy, create_tool_spec, mcp_tool_to_responses_api_tool, build_mcp_search_text]
related: [tool.tool-search, tool.list-mcp-resources, tool.dynamic-tools, subsys.mcp.connectors]
evidence: explicit
status: verified
updated: c38deaad74
---

> MCP namespace tools 是 Codex 把 MCP server tools 适配为 Responses API namespace tools 的 runtime：`McpHandler` 持有按 `ToolInfo` 构造的 namespace `ToolSpec`，function call 再转发给 MCP tool call path。[E: codex-rs/core/src/tools/handlers/mcp.rs:108][E: codex-rs/core/src/tools/handlers/mcp.rs:720][E: codex-rs/core/src/tools/handlers/mcp.rs:746][E: codex-rs/core/src/tools/handlers/mcp.rs:360]

## 能回答的问题

- MCP tool 如何变成 Responses namespace tool？
- direct 与 deferred MCP tools 在 planner 中怎么注册？
- namespace description 如何进 handler cache，又如何被 bound？
- MCP 2026 protocol mode 默认开不开？
- MCP handler 如何处理 parallel、approval 和 tool output？

## 1 Identity

| 项 | 值 |
|---|---|
| runtime | `McpHandler` 包装共享的 `McpHandlerDefinition`（exposure、`tool_info`、agent-plugin spec 大小、schema 上限、spec）;`tool_name()` 来自 `ToolInfo` 的 canonical name。[E: codex-rs/core/src/tools/handlers/mcp.rs:63][E: codex-rs/core/src/tools/handlers/mcp.rs:64][E: codex-rs/core/src/tools/handlers/mcp.rs:65][E: codex-rs/core/src/tools/handlers/mcp.rs:68][E: codex-rs/core/src/tools/handlers/mcp.rs:108][E: codex-rs/core/src/tools/handlers/mcp.rs:187] |
| spec shape | `create_tool_spec` 返回 `ToolSpec::Namespace`,namespace 名是 `callable_namespace`,内含一个 function。[E: codex-rs/core/src/tools/handlers/mcp.rs:720][E: codex-rs/core/src/tools/handlers/mcp.rs:746][E: codex-rs/core/src/tools/handlers/mcp.rs:747][E: codex-rs/core/src/tools/handlers/mcp.rs:749] |
| function conversion | 普通 tool 由 `mcp_tool_to_responses_api_tool` 生成(可带 server 级 schema 字节上限),agent-plugin tool 走单独转换;function 名改为 canonical tool name。[E: codex-rs/core/src/tools/handlers/mcp.rs:726][E: codex-rs/core/src/tools/handlers/mcp.rs:728][E: codex-rs/core/src/tools/handlers/mcp.rs:729][E: codex-rs/tools/src/responses_api.rs:121][E: codex-rs/tools/src/responses_api.rs:127][E: codex-rs/tools/src/responses_api.rs:131] |

## 2 注册与门控

planner 在 core sources 之后调用 `mcp_handler_cache.append_mcp_tools(...)`,再用 `apply_mcp_tool_exposure_policy` 调整已注册 tool 的 exposure,随后追加 extension 与 dynamic runtimes,最后交给 `finalize_tool_router`。[E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:239][E: codex-rs/core/src/tools/spec_plan.rs:248][E: codex-rs/core/src/tools/spec_plan.rs:256][E: codex-rs/core/src/tools/spec_plan.rs:263][E: codex-rs/core/src/tools/spec_plan.rs:271]

handler 有两层复用。`McpHandlerCache` 按 `ToolName` 保存 `Arc<McpHandler>`,当缓存的 definition 仍与当前 `ToolInfo`、agent-plugin 标志、schema 上限和 catalog exposure 匹配时直接复用;未命中时经 `SharedMcpDefinitions` 取得或构造 definition,后者以 `Weak` 引用共享,不让已结束 session 的定义存活。spec 构造失败的 tool 会被跳过。[E: codex-rs/core/src/mcp_tool_exposure.rs:36][E: codex-rs/core/src/mcp_tool_exposure.rs:37][E: codex-rs/core/src/mcp_tool_exposure.rs:42][E: codex-rs/core/src/mcp_tool_exposure.rs:43][E: codex-rs/core/src/mcp_tool_exposure.rs:178][E: codex-rs/core/src/mcp_tool_exposure.rs:183][E: codex-rs/core/src/mcp_tool_exposure.rs:199][E: codex-rs/core/src/mcp_tool_exposure.rs:212]

`append_mcp_tools` 先放普通 MCP tools,apps 开启时再追加经 connector/policy 过滤的 Codex Apps tools。search 可用时 exposure 为 `Deferred`,否则 `Direct`。agent-plugin tool 单个 spec 超过 8,000 bytes 时为 `Hidden`;累计超过 64,000 bytes 的部分在 search 可用时为 `DeferredModelOnly`,否则 `Hidden`。[E: codex-rs/core/src/mcp_tool_exposure.rs:24][E: codex-rs/core/src/mcp_tool_exposure.rs:25][E: codex-rs/core/src/mcp_tool_exposure.rs:157][E: codex-rs/core/src/mcp_tool_exposure.rs:158][E: codex-rs/core/src/mcp_tool_exposure.rs:162][E: codex-rs/core/src/mcp_tool_exposure.rs:170][E: codex-rs/core/src/mcp_tool_exposure.rs:223][E: codex-rs/core/src/mcp_tool_exposure.rs:224][E: codex-rs/core/src/mcp_tool_exposure.rs:228][E: codex-rs/core/src/mcp_tool_exposure.rs:229]

这里的 search 开关是 `can_defer_tools`:要求 `tool_search_enabled`,且没有 dynamic tool 占用 `tool_search` 名称。[E: codex-rs/core/src/tools/spec_plan.rs:220][E: codex-rs/core/src/tools/spec_plan.rs:221][E: codex-rs/core/src/tools/spec_plan.rs:222][E: codex-rs/core/src/tools/spec_plan.rs:244]

exposure policy 会合并 server 与 connector 的 `omit_tools_from`;带加密参数的 tool 只在 OpenAI provider、非 strict、非 basic session 且 connector 支持时保留原生声明。[E: codex-rs/core/src/tools/spec_plan.rs:319][E: codex-rs/core/src/tools/spec_plan.rs:320][E: codex-rs/core/src/tools/spec_plan.rs:344][E: codex-rs/core/src/tools/spec_plan.rs:357][E: codex-rs/core/src/tools/spec_plan.rs:361][E: codex-rs/core/src/tools/spec_plan.rs:369]

runtime 只保存 tool metadata,不保存连接或授权快照。调用时 `McpHandler::handle_call` 先 `session.prepare_mcp_call`,再把结果交给 `handle_mcp_tool_call`。[E: codex-rs/core/src/mcp_tool_exposure.rs:175][E: codex-rs/core/src/tools/handlers/mcp.rs:250][E: codex-rs/core/src/tools/handlers/mcp.rs:256][E: codex-rs/core/src/tools/handlers/mcp.rs:360]

server 初始 tool catalog 经公共 collector 跟随 `nextCursor` 分页,受 100 页、item 上限(默认常量 2,048,codex_apps 常量 8,192)、64 KiB cursor、重复 cursor 与超时保护。[E: codex-rs/codex-mcp/src/rmcp_client.rs:963][E: codex-rs/codex-mcp/src/pagination.rs:9][E: codex-rs/codex-mcp/src/pagination.rs:10][E: codex-rs/codex-mcp/src/pagination.rs:11][E: codex-rs/codex-mcp/src/pagination.rs:12][E: codex-rs/codex-mcp/src/pagination.rs:69] `Feature::Mcp20260728`(key `mcp_2026_07_28`)仍是 UnderDevelopment、默认关闭,因此 `Config::mcp_protocol_mode()` 默认返回 `Legacy`。[E: codex-rs/features/src/lib.rs:2165][E: codex-rs/features/src/lib.rs:2167][E: codex-rs/features/src/lib.rs:2168][E: codex-rs/features/src/lib.rs:2169][E: codex-rs/core/src/config/mod.rs:2336][E: codex-rs/core/src/config/mod.rs:2338][E: codex-rs/core/src/config/mod.rs:2340]

进程级 tool catalog cache 容量 32、TTL 30 分钟;server 可通过 experimental capability 声明不可缓存。[E: codex-rs/codex-mcp/src/tool_catalog_cache.rs:34][E: codex-rs/codex-mcp/src/tool_catalog_cache.rs:35][E: codex-rs/codex-mcp/src/rmcp_client.rs:1347][E: codex-rs/codex-mcp/src/rmcp_client.rs:1355][E: codex-rs/codex-mcp/src/rmcp_client.rs:1358]

## 3 search metadata 与 namespace description

`McpHandler::search_info()` 的 source name 优先取 connector name,否则 server name;environment-qualified 的 tool 改用 `callable_namespace`。source description 是有效的 namespace description。[E: codex-rs/core/src/tools/handlers/mcp.rs:209][E: codex-rs/core/src/tools/handlers/mcp.rs:211][E: codex-rs/core/src/tools/handlers/mcp.rs:217][E: codex-rs/core/src/tools/handlers/mcp.rs:222][E: codex-rs/core/src/tools/handlers/mcp.rs:226][E: codex-rs/core/src/tools/handlers/mcp.rs:231]

`create_tool_spec` 的 namespace description 优先用 `ToolInfo.namespace_description`,否则回退 “Tools for working with {connector}.”,最后截到 512 KiB;agent-plugin 路径先把原 description 截到 1,000 bytes。[E: codex-rs/core/src/tools/handlers/mcp.rs:731][E: codex-rs/core/src/tools/handlers/mcp.rs:741][E: codex-rs/core/src/tools/handlers/mcp.rs:747][E: codex-rs/core/src/tools/handlers/mcp.rs:59][E: codex-rs/core/src/tools/handlers/mcp.rs:60][E: codex-rs/core/src/tools/handlers/mcp.rs:756][E: codex-rs/core/src/tools/handlers/mcp.rs:758][E: codex-rs/core/src/tools/handlers/mcp_search_tests.rs:62][E: codex-rs/core/src/tools/handlers/mcp_search_tests.rs:87]

`build_mcp_search_text` 拼入 flat/callable/original tool name、server name、title、description、connector name、namespace description、plugin display names 等。[E: codex-rs/core/src/tools/handlers/mcp.rs:773][E: codex-rs/core/src/tools/handlers/mcp.rs:783][E: codex-rs/core/src/tools/handlers/mcp.rs:785][E: codex-rs/core/src/tools/handlers/mcp.rs:786][E: codex-rs/core/src/tools/handlers/mcp.rs:787][E: codex-rs/core/src/tools/handlers/mcp.rs:800][E: codex-rs/core/src/tools/handlers/mcp.rs:804][E: codex-rs/core/src/tools/handlers/mcp.rs:810]

search 结果转成 loadable output 时,function 会带 `defer_loading: Some(true)` 且清空 output schema。[E: codex-rs/tools/src/tool_search.rs:126][E: codex-rs/tools/src/tool_search.rs:127]

## 4 handler 走读

handler 只接受 Function payload,并把 session、step context、cancellation token、call id、完整 `ToolInfo`、prepared call、hook tool name 和原始 payload 传给 `handle_mcp_tool_call`。[E: codex-rs/core/src/tools/handlers/mcp.rs:294][E: codex-rs/core/src/tools/handlers/mcp.rs:360][E: codex-rs/core/src/tools/handlers/mcp.rs:365][E: codex-rs/core/src/tools/handlers/mcp.rs:366][E: codex-rs/core/src/tools/handlers/mcp.rs:369]

输出是 `McpToolOutput`,携带 result、tool input、wall time、original-image-detail 支持情况和 truncation policy。[E: codex-rs/core/src/tools/handlers/mcp.rs:390][E: codex-rs/core/src/tools/handlers/mcp.rs:396][E: codex-rs/core/src/tools/handlers/mcp.rs:397][E: codex-rs/core/src/tools/handlers/mcp.rs:400]

`resources/read` 在请求且建立了 modern session 时走 typed 路径。[E: codex-rs/rmcp-client/src/rmcp_client.rs:1205][E: codex-rs/rmcp-client/src/rmcp_client.rs:1209][E: codex-rs/rmcp-client/src/rmcp_client.rs:1210][E: codex-rs/rmcp-client/src/rmcp_client.rs:1212]

## 5 Approval 语义

`codex_apps` server 的 mode 由 app approval 解析(受 model 约束),其他 server 用 prepared call 的 `tool_approval_mode`。selected-plugin server、environment-qualified 的 tool,以及被 `app_tool_preapproval_disabled` 约束的 app 不允许持久化批准。[E: codex-rs/core/src/mcp_tool_call.rs:2449][E: codex-rs/core/src/mcp_tool_call.rs:2451][E: codex-rs/core/src/mcp_tool_call.rs:2453][E: codex-rs/core/src/mcp_tool_call.rs:2482][E: codex-rs/core/src/mcp_tool_call.rs:2486][E: codex-rs/core/src/mcp_tool_call.rs:2491]

四种 mode 的 prompt 判定:`Auto` 按 annotations;`Prompt` 总是 prompt;`Writes` 仅 read-only 跳过;`Approve` 从不 prompt。[E: codex-rs/core/src/mcp_tool_call.rs:3228][E: codex-rs/core/src/mcp_tool_call.rs:3229][E: codex-rs/core/src/mcp_tool_call.rs:3230][E: codex-rs/core/src/mcp_tool_call.rs:3233]

需要询问时,`ToolCallMcpElicitation` feature 决定是否走 MCP elicitation。[E: codex-rs/core/src/mcp_tool_call.rs:2134][E: codex-rs/core/src/mcp_tool_call.rs:2137][E: codex-rs/core/src/mcp_tool_call.rs:2141]

## 6 parallel support

MCP handler 的 parallel 支持来自 server-level opt-in 或 MCP annotations 的 `read_only_hint`。[E: codex-rs/core/src/tools/handlers/mcp.rs:195][E: codex-rs/core/src/tools/handlers/mcp.rs:198][E: codex-rs/core/src/tools/handlers/mcp.rs:205]

## Sources

- `codex-rs/core/src/mcp_tool_exposure.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/mcp.rs`
- `codex-rs/core/src/mcp_tool_call.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/codex-mcp/src/binding.rs`
- `codex-rs/codex-mcp/src/rmcp_client.rs`
- `codex-rs/codex-mcp/src/pagination.rs`
- `codex-rs/codex-mcp/src/tool_catalog_cache.rs`
- `codex-rs/rmcp-client/src/protocol_mode.rs`
- `codex-rs/core/src/tools/handlers/mcp_search_tests.rs`
- `codex-rs/rmcp-client/src/rmcp_client.rs`
- `codex-rs/tools/src/responses_api.rs`
- `codex-rs/tools/src/tool_search.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- [tool_search 工具](tool-search.md)
- [dynamic tools](dynamic-tools.md)
- [MCP connectors](../../subsystems/mcp/connectors.md)
