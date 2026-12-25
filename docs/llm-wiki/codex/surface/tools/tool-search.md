---
id: tool.tool-search
title: tool_search 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/tool_search_spec.rs, codex-rs/core/src/tools/handlers/tool_search.rs, codex-rs/core/src/tools/handlers/dynamic.rs, codex-rs/core/src/tools/handlers/extension_tools.rs, codex-rs/core/src/tools/handlers/mcp.rs, codex-rs/core/src/tools/handlers/multi_agents.rs, codex-rs/core/src/tools/handlers/multi_agents/spawn.rs, codex-rs/core/src/tools/context.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/context/world_state/tools.rs, codex-rs/core/src/context/recommended_plugins_instructions.rs, codex-rs/core/src/session/world_state.rs, codex-rs/core/src/session/turn.rs, codex-rs/tools/src/tool_discovery.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/tools/src/tool_payload.rs, codex-rs/tools/src/tool_search.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/tools/src/responses_api.rs, codex-rs/protocol/src/models.rs]
symbols: [append_tool_search_executor, create_tool_search_tool, ToolSearchHandler, ToolSearchHandlerCache, ToolSearchInfo, ToolSearchEntry, ToolSearchOutput, ToolPayload::ToolSearch, ToolSpec::ToolSearch]
related: [tool.list-available-plugins-to-install, tool.request-plugin-install, tool.mcp-namespace-tools, tool.dynamic-tools, subsys.core.tool-system, subsys.mcp.connectors]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `tool_search` 是 Codex 的 deferred tool discovery runtime。finalizer 在模型支持 search tool、tool policy 允许 `tool_search` 且 registry 存在可搜索 Deferred runtime 时，追加一个 BM25-backed `ToolSearchHandler`，让模型按查询找到匹配的 deferred tools。[E: codex-rs/core/src/tools/spec_plan.rs:595][E: codex-rs/core/src/tools/spec_plan.rs:600][E: codex-rs/core/src/tools/spec_plan.rs:670][E: codex-rs/core/src/tools/spec_plan.rs:1224][E: codex-rs/core/src/tools/spec_plan.rs:1225][E: codex-rs/core/src/tools/handlers/tool_search.rs:49][E: codex-rs/core/src/tools/handlers/tool_search.rs:423]

## 能回答的问题

- `tool_search` 为什么是 `ToolSpec::ToolSearch` 而不是普通 function？
- `query`、`limit` 的 schema、默认值和 runtime 校验是什么？
- 哪些 deferred runtime 会进入搜索索引？
- 搜索结果如何转换成 `LoadableToolSpec`，namespace 结果如何合并？
- 它何时出现在 model-visible tools 中，是否支持 parallel？

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | `TOOL_SEARCH_TOOL_NAME` 是 `tool_search`；`ToolSpec::name()` 对 `ToolSearch` 也返回 `tool_search`。[E: codex-rs/tools/src/tool_discovery.rs:5][E: codex-rs/tools/src/tool_spec.rs:62] |
| concrete handler | `ToolSearchHandler` 持有 `search_infos`、source listing、已构造的 `spec` 和惰性构建的 BM25 `index`（`ToolSearchIndex { embedder, scorer }`）。[E: codex-rs/core/src/tools/handlers/tool_search.rs:49][E: codex-rs/core/src/tools/handlers/tool_search.rs:50][E: codex-rs/core/src/tools/handlers/tool_search.rs:51][E: codex-rs/core/src/tools/handlers/tool_search.rs:52][E: codex-rs/core/src/tools/handlers/tool_search.rs:53][E: codex-rs/core/src/tools/handlers/tool_search.rs:56][E: codex-rs/core/src/tools/handlers/tool_search.rs:57][E: codex-rs/core/src/tools/handlers/tool_search.rs:58] |
| ToolSpec | `create_tool_search_tool` 返回 `ToolSpec::ToolSearch { execution: "client", description, parameters }`。[E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:97][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:98][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:99] |
| payload shape | router 只把 `execution == "client"` 且有 `call_id` 的 `ResponseItem::ToolSearchCall` 转成 `ToolPayload::ToolSearch`。[E: codex-rs/core/src/tools/router.rs:355][E: codex-rs/core/src/tools/router.rs:360][E: codex-rs/core/src/tools/router.rs:369] |

## 2 用途定位

工具描述写明它搜索 deferred tool metadata，并把匹配工具暴露给下一次模型调用；`ToolSearchSourceListing::Include` 时描述还会列出当前可搜索的 sources，空列表时显示 `None currently enabled.`。`DeferredToolWorldState` 开启时 source listing 改为 `Omit`。[E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:48][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:49][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:90][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:94][E: codex-rs/core/src/tools/spec_plan.rs:2172][E: codex-rs/core/src/tools/spec_plan.rs:2175][E: codex-rs/core/src/tools/spec_plan.rs:2177]

MCP、dynamic、extension adapter、multi-agent v1 handler 等 runtime 通过 `ToolExecutor::search_info()` 进入 search index；默认实现从 function/namespace spec 派生 metadata，具体 handler 也可以覆盖 source info 或 search text。[E: codex-rs/tools/src/tool_executor.rs:130][E: codex-rs/core/src/tools/handlers/dynamic.rs:109][E: codex-rs/core/src/tools/handlers/mcp.rs:209][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:41]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 | 校验/约束 |
|---|---|---:|---|---|---|
| `query` | string | 是 | 无 | deferred tools 的搜索查询。 | schema required 包含 `query`；handler trim 后拒绝空 query。[E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:24][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:102][E: codex-rs/core/src/tools/handlers/tool_search.rs:248][E: codex-rs/core/src/tools/handlers/tool_search.rs:250] |
| `limit` | number / usize | 否 | `8` | 最大返回工具数。 | 默认常量为 8；handler `unwrap_or` 到默认值，并拒绝 0。[E: codex-rs/tools/src/tool_discovery.rs:6][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:28][E: codex-rs/core/src/tools/handlers/tool_search.rs:254][E: codex-rs/core/src/tools/handlers/tool_search.rs:256] |

## 4 输出

成功输出是 `ToolSearchOutput { tools: Vec<LoadableToolSpec> }`；response item 是 `ResponseInputItem::ToolSearchOutput { status: "completed", execution: "client", tools }`。[E: codex-rs/core/src/tools/context.rs:329][E: codex-rs/core/src/tools/context.rs:330][E: codex-rs/core/src/tools/context.rs:352][E: codex-rs/core/src/tools/context.rs:354][E: codex-rs/core/src/tools/context.rs:355]

`LoadableToolSpec` 包含 Function 和 Namespace；handler 输出前调用 `coalesce_loadable_tool_specs` 合并同名 namespace。[E: codex-rs/core/src/tools/handlers/tool_search.rs:384][E: codex-rs/tools/src/responses_api.rs:111]

## 5 注册与门控

`finalize_tool_router` 只有在 `tool_search_enabled(model_info, registry)` 为 true 且 registry 存在可搜索的 Deferred runtime 时才调用 `append_tool_search_executor`；该 gate 要求模型 `supports_search_tool` 且 tool policy 允许 `tool_search`，不再检查 provider 的 namespace tools 能力。开启 `CodeModeToolSearch` 时 search 工具的 exposure 还会套用 namespace override，否则为 `Direct`。[E: codex-rs/core/src/tools/spec_plan.rs:595][E: codex-rs/core/src/tools/spec_plan.rs:598][E: codex-rs/core/src/tools/spec_plan.rs:600][E: codex-rs/core/src/tools/spec_plan.rs:606][E: codex-rs/core/src/tools/spec_plan.rs:608][E: codex-rs/core/src/tools/spec_plan.rs:614][E: codex-rs/core/src/tools/spec_plan.rs:669][E: codex-rs/core/src/tools/spec_plan.rs:670][E: codex-rs/core/src/tools/spec_plan.rs:1224][E: codex-rs/core/src/tools/spec_plan.rs:1225]

`append_tool_search_executor` 按 `DeferredToolWorldState` feature 选择 source listing，再通过 handler cache 构造并以 trusted runtime 注册。cache 对可缓存 runtime 按 `Weak` 指针复用，对其他 runtime 比较 `ToolSearchInfo`。[E: codex-rs/core/src/tools/spec_plan.rs:2166][E: codex-rs/core/src/tools/spec_plan.rs:2175][E: codex-rs/core/src/tools/spec_plan.rs:2181][E: codex-rs/core/src/tools/spec_plan.rs:2182][E: codex-rs/core/src/tools/handlers/tool_search.rs:78][E: codex-rs/core/src/tools/handlers/tool_search.rs:87][E: codex-rs/core/src/tools/handlers/tool_search.rs:101][E: codex-rs/core/src/tools/handlers/tool_search.rs:139][E: codex-rs/core/src/tools/handlers/tool_search.rs:142]

满足 gate 时，finalizer 会先移除 registry 中已有的 plain `tool_search` 以及同名 namespace 工具（记录 collision），再注册由 cache 构造的 trusted search handler。[E: codex-rs/core/src/tools/spec_plan.rs:636][E: codex-rs/core/src/tools/spec_plan.rs:637][E: codex-rs/core/src/tools/spec_plan.rs:658][E: codex-rs/core/src/tools/spec_plan.rs:670]

`DeferredToolWorldState` 是相邻但不同的提示面：开启时，每个 step 把当前 deferred namespace 快照进 `ToolsState`。description 上限与 diff 渲染在 `world_state/tools.rs`。[E: codex-rs/core/src/session/world_state.rs:568][E: codex-rs/core/src/session/world_state.rs:580][E: codex-rs/core/src/context/world_state/tools.rs:30][E: codex-rs/core/src/context/world_state/tools.rs:32][E: codex-rs/core/src/context/world_state/tools.rs:136]

Endpoint-recommended plugins 是相邻的 install-discovery 面，不进入 BM25 index 本身：turn preparation 把 endpoint candidates 变成 `RecommendationContext` presentation，并通过 `<recommended_plugins>` contextual section 告知模型；对应 `request_plugin_install` 描述仍要求先耗尽 `tool_search`。[E: codex-rs/core/src/session/turn.rs:2539][E: codex-rs/core/src/session/turn.rs:2593][E: codex-rs/core/src/tools/handlers/request_plugin_install_spec.rs:69]

## 6 搜索索引与结果

`ToolSearchHandler::new` 只生成 spec；BM25 index 在首次搜索时经 `spawn_blocking` 用每个 `search_info.entry.search_text` 构建并复用。source info 传给 `create_tool_search_tool` 生成描述，source description 总预算 512 KiB。[E: codex-rs/core/src/tools/handlers/tool_search.rs:164][E: codex-rs/core/src/tools/handlers/tool_search.rs:172][E: codex-rs/core/src/tools/handlers/tool_search.rs:194][E: codex-rs/core/src/tools/handlers/tool_search.rs:198][E: codex-rs/core/src/tools/handlers/tool_search.rs:401][E: codex-rs/core/src/tools/handlers/tool_search.rs:406][E: codex-rs/core/src/tools/handlers/tool_search_spec.rs:8]

`ToolSearchInfo::from_spec` 会把 Function、Freeform 和 Namespace 转成 loadable outputs，并为 deferred 结果设置 `defer_loading: Some(true)`、清空 function output schema；ToolSearch 与 WebSearch 不会生成 search info。[E: codex-rs/tools/src/tool_search.rs:59][E: codex-rs/tools/src/tool_search.rs:60][E: codex-rs/tools/src/tool_search.rs:68][E: codex-rs/tools/src/tool_search.rs:77][E: codex-rs/tools/src/tool_search.rs:126]

handle 时，handler 对 query 做 embed 后在 scorer 中匹配，按 result document id 回取 `search_infos`，按选择回调过滤、`take(limit)`，再 coalesce 成返回工具列表。顶层调用还受 `AgentPluginSearchBudget` 限制；code-mode-only 会话保留的顶层 search 只返回 `DeferredModelOnly` 工具。[E: codex-rs/core/src/tools/handlers/tool_search.rs:423][E: codex-rs/core/src/tools/handlers/tool_search.rs:427][E: codex-rs/core/src/tools/handlers/tool_search.rs:384][E: codex-rs/core/src/tools/handlers/tool_search.rs:388][E: codex-rs/core/src/tools/handlers/tool_search.rs:291][E: codex-rs/core/src/tools/handlers/tool_search.rs:295][E: codex-rs/core/src/tools/handlers/tool_search.rs:299][E: codex-rs/core/src/tools/handlers/tool_search.rs:304]

## 7 parallel support

`ToolSearchHandler::supports_parallel_tool_calls()` 显式返回 true。[E: codex-rs/core/src/tools/handlers/tool_search.rs:216][E: codex-rs/core/src/tools/handlers/tool_search.rs:217]

## 8 handler 走读

1. router 解析 Responses `ToolSearchCall`，将 JSON arguments 反序列化为 `SearchToolCallParams`。[E: codex-rs/core/src/tools/router.rs:360][E: codex-rs/core/src/tools/router.rs:361]
2. handler 接受 `ToolPayload::ToolSearch`；code mode 嵌套调用还接受 Function arguments，并返回 JSON `{ "tools": [...] }`（code mode 工具定义）。其它 payload 是 fatal unsupported payload。[E: codex-rs/core/src/tools/handlers/tool_search.rs:236][E: codex-rs/core/src/tools/handlers/tool_search.rs:239][E: codex-rs/core/src/tools/handlers/tool_search.rs:240][E: codex-rs/core/src/tools/handlers/tool_search.rs:242][E: codex-rs/core/src/tools/handlers/tool_search.rs:268][E: codex-rs/core/src/tools/handlers/tool_search.rs:270][E: codex-rs/core/src/tools/handlers/tool_search.rs:278]
3. 空 query 和 `limit == 0` 会返回给模型的错误；空 `search_infos` 会成功返回空 tools。[E: codex-rs/core/src/tools/handlers/tool_search.rs:249][E: codex-rs/core/src/tools/handlers/tool_search.rs:256][E: codex-rs/core/src/tools/handlers/tool_search.rs:396][E: codex-rs/core/src/tools/handlers/tool_search.rs:397]
4. 顶层调用执行 BM25 search 并返回 `ToolSearchOutput { tools }`。[E: codex-rs/core/src/tools/handlers/tool_search.rs:292][E: codex-rs/core/src/tools/handlers/tool_search.rs:307]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/tool_search_spec.rs`
- `codex-rs/core/src/tools/handlers/tool_search.rs`
- `codex-rs/core/src/tools/handlers/dynamic.rs`
- `codex-rs/core/src/tools/handlers/extension_tools.rs`
- `codex-rs/core/src/tools/handlers/mcp.rs`
- `codex-rs/core/src/tools/handlers/multi_agents.rs`
- `codex-rs/core/src/tools/handlers/multi_agents/spawn.rs`
- `codex-rs/core/src/tools/context.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/context/world_state/tools.rs`
- `codex-rs/core/src/context/recommended_plugins_instructions.rs`
- `codex-rs/core/src/session/world_state.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/tools/src/tool_discovery.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/tools/src/tool_payload.rs`
- `codex-rs/tools/src/tool_search.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/tools/src/responses_api.rs`
- `codex-rs/protocol/src/models.rs`

## 相关

- [list_available_plugins_to_install 工具](list-available-plugins-to-install.md)
- [request_plugin_install 工具](request-plugin-install.md)
- [MCP namespace 工具](mcp-namespace-tools.md)
- [dynamic 工具](dynamic-tools.md)
- [工具系统机制](../../subsystems/core/tool-system.md)
- [Connectors](../../subsystems/mcp/connectors.md)
