---
id: tool.list-available-plugins-to-install
title: list_available_plugins_to_install 工具
kind: tool
tier: T1
source: [codex-rs/core/src/session/turn.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs, codex-rs/core/src/tools/handlers/list_available_plugins_to_install_spec.rs, codex-rs/core/src/tools/spec_plan_tests.rs, codex-rs/tools/src/tool_discovery.rs, codex-rs/core/src/session/turn_context.rs]
symbols: [ListAvailablePluginsToInstallHandler, create_list_available_plugins_to_install_tool, ListAvailablePluginsToInstallResult, RequestPluginInstallEntry]
related: [tool.request-plugin-install, tool.tool-search, subsys.config-auth.plugins, subsys.mcp.connectors]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `list_available_plugins_to_install` 列出当前可安装的 plugin/connector 候选,供模型再用 `request_plugin_install` 发起安装请求。

## 能回答的问题

- `list_available_plugins_to_install` 什么时候出现?
- 输出候选项里有哪些字段?
- 这个工具是否支持 parallel tool calls?
- 这个工具和 `request_plugin_install` 的关系是什么?

## 1 Identity

wire name 常量是 `LIST_AVAILABLE_PLUGINS_TO_INSTALL_TOOL_NAME`,值为 `list_available_plugins_to_install`;handler 是 `ListAvailablePluginsToInstallHandler`。[E: codex-rs/tools/src/tool_discovery.rs:7] [E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:18]

handler 的 `tool_name()` 返回该常量,`spec()` 返回 `create_list_available_plugins_to_install_tool()`。[E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:59][E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:63]

## 2 用途定位

spec 描述要求仅在用户明确要求使用某个尚不可用的具体 plugin/connector,且 `tool_search` 不可用或已调用但没找到时使用;输出候选可传给 `request_plugin_install`,plugin 与 connector 同时匹配时优先 plugin。[E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install_spec.rs:9]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---:|---|---|
| 无 | object | 否 | 空对象 | spec 使用空 object 参数、空 required list、`additionalProperties=false`。[E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install_spec.rs:17] |

## 4 输出 schema & 截断

handler 把 `ListAvailablePluginsToInstallResult { tools }` 序列化为 JSON 文本输出。[E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:33][E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:90][E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:96]

每个 `RequestPluginInstallEntry` 包含 `id`、`name`、`description`、`tool_type`、`has_skills`、`mcp_server_names`、`app_connector_ids`;handler 会把 description 截到 240 个字符边界。[E: codex-rs/tools/src/tool_discovery.rs:114] [E: codex-rs/tools/src/tool_discovery.rs:115] [E: codex-rs/tools/src/tool_discovery.rs:116] [E: codex-rs/tools/src/tool_discovery.rs:117] [E: codex-rs/tools/src/tool_discovery.rs:118] [E: codex-rs/tools/src/tool_discovery.rs:119] [E: codex-rs/tools/src/tool_discovery.rs:120] [E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:16] [E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:40]

## 5 ToolSpec 类型

`list_available_plugins_to_install` 是 `ToolSpec::Function(ResponsesApiTool)`。[E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install_spec.rs:12]

## 6 注册与门控

`tool_suggest_enabled` 要求 `Feature::ToolSuggest`、`Feature::Apps`、`Feature::Plugins` 全部开启。[E: codex-rs/core/src/tools/spec_plan.rs:1019][E: codex-rs/core/src/tools/spec_plan.rs:1021][E: codex-rs/core/src/tools/spec_plan.rs:1022][E: codex-rs/core/src/tools/spec_plan.rs:1023]

`add_core_utility_tools` 还要求 `turn_context.supports_elicitation()`（client name 为 `codex_exec` 时为 false）和非空 `tool_suggest_candidates`;当 presentation 是 `ToolSuggestPresentation::ListTool` 时才注册 `ListAvailablePluginsToInstallHandler`,随后总是注册 `RequestPluginInstallHandler`。[E: codex-rs/core/src/tools/spec_plan.rs:1840][E: codex-rs/core/src/tools/spec_plan.rs:1844][E: codex-rs/core/src/tools/spec_plan.rs:1846][E: codex-rs/core/src/tools/spec_plan.rs:1847][E: codex-rs/core/src/tools/spec_plan.rs:1851][E: codex-rs/core/src/session/turn_context.rs:680]

endpoint recommendation path 不走本工具：endpoint 返回 candidates 时使用 `RecommendationContext`,只注册简化 schema 的 `request_plugin_install`;没有 endpoint candidates 且 apps 开启时才枚举传统候选并使用 `ListTool`。[E: codex-rs/core/src/session/turn.rs:2513][E: codex-rs/core/src/session/turn.rs:2514][E: codex-rs/core/src/session/turn.rs:2540][E: codex-rs/core/src/session/turn.rs:2542][E: codex-rs/core/src/session/turn.rs:2544][E: codex-rs/core/src/session/turn.rs:2571]

spec tests 覆盖任一 discovery feature 关闭、候选为空时两件套不可见,以及开启后两件套可见。[E: codex-rs/core/src/tools/spec_plan_tests.rs:2796] [E: codex-rs/core/src/tools/spec_plan_tests.rs:2812] [E: codex-rs/core/src/tools/spec_plan_tests.rs:2838] [E: codex-rs/core/src/tools/spec_plan_tests.rs:2857]

## 7 parallel-safe

`ListAvailablePluginsToInstallHandler` 显式返回 `supports_parallel_tool_calls() == true`。[E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:66][E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:67]

## 8 handler 走读

handler 构造时按 `name`、`id` 排序候选;调用时只接受 function payload,然后输出当前候选 JSON。[E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:23][E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:25][E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:82][E: codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs:90]

## 9 设计动机·edge·历史

`list_available_plugins_to_install` 是旧 `tool_suggest` 的拆分后半:先列出可安装候选,再由 `request_plugin_install` 执行用户可确认的安装请求。[I]

## Sources

- codex-rs/core/src/session/turn_context.rs
- codex-rs/core/src/tools/spec_plan.rs
- codex-rs/core/src/session/turn.rs
- codex-rs/core/src/tools/handlers/list_available_plugins_to_install.rs
- codex-rs/core/src/tools/handlers/list_available_plugins_to_install_spec.rs
- codex-rs/core/src/tools/spec_plan_tests.rs
- codex-rs/tools/src/tool_discovery.rs

## 相关

- `tool.request-plugin-install`
- `tool.tool-search`
- `subsys.config-auth.plugins`
- `subsys.mcp.connectors`
