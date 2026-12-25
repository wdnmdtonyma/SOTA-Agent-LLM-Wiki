---
id: tool.read-mcp-resource
title: read_mcp_resource 工具
kind: tool
tier: T1
source: [codex-rs/core/src/session/step_context.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/mcp_resource_spec.rs, codex-rs/core/src/tools/handlers/mcp_resource.rs, codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs, codex-rs/codex-mcp/src/binding.rs, codex-rs/codex-mcp/src/binding_clients.rs, codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs, codex-rs/codex-mcp/src/resource_client.rs]
symbols: [create_read_mcp_resource_tool, ReadMcpResourceHandler, ReadResourceArgs, ReadResourcePayload]
related: [tool.list-mcp-resources, tool.list-mcp-resource-templates, subsys.mcp.server, subsys.mcp.client]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `read_mcp_resource` 是本地工具,用给定 server 名和 resource URI 读取单个 MCP resource。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:139][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:141][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:118]

## 能回答的问题

- `read_mcp_resource` 的必填参数是什么？
- server/uri 如何被 trim 和校验？
- 输出如何包装 server、uri 和 MCP read result？
- 它与 list resource tools 的注册 gate 是否一致？

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | 名称常量 `read_mcp_resource`;plain 或 `mcp_utils.read_mcp_resource`。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:15][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:32][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:26][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:27] |
| handler | `ReadMcpResourceHandler::new` 调用 `create_read_mcp_resource_tool`;`spec()` 返回缓存的 spec。[E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:49][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:58][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:36] |
| ToolSpec | 底层是 `ResponsesApiTool`:`strict: false`,`defer_loading: None`,`output_schema: None`。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:143][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:144][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:150] |

## 2 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---:|---|---|
| `server` | string | 是 | 无 | 配置的 MCP server name。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:121][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:126][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:147] |
| `uri` | string | 是 | 无 | 要读取的 resource URI。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:122][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:127][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:147] |
| `environment_id` | string | 否 | 无 | 仅 `EnvironmentQualified` exposure 下出现。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:167][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:174] |
| `origin_call_id` | string | 否 | 无 | 仅当 `Feature::AppsResourceLinks` 开启且 catalog 含 `codex_apps` 时出现,用于读取 `resource_link`。[E: codex-rs/core/src/tools/spec_plan.rs:1624][E: codex-rs/core/src/tools/spec_plan.rs:1630][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:153][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:155][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:156] |

schema required 是 `server` 和 `uri`,并关闭 additional properties。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:147][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:148]

## 3 注册与执行

### 注册

`add_mcp_resource_tools` 在当前 step binding `has_servers()` 为 true,或有效 tool mode 为 `CodeModeOnly` 时注册三件套。[E: codex-rs/core/src/tools/spec_plan.rs:1583][E: codex-rs/core/src/tools/spec_plan.rs:1584][E: codex-rs/core/src/tools/spec_plan.rs:1585][E: codex-rs/core/src/tools/spec_plan.rs:1606][E: codex-rs/core/src/tools/spec_plan.rs:1611][E: codex-rs/core/src/tools/spec_plan.rs:1616] 注册门控看的是 connection set,不是本步 ready client。[E: codex-rs/codex-mcp/src/binding.rs:136][E: codex-rs/codex-mcp/src/binding.rs:137]

默认三件套是 `functions` 下的 plain tool,exposure 为 `Direct`。当模型的 `experimental_supported_tools` 含 `deferred_mcp_resource_tools`,且没有 MCP tool 占用 `mcp_utils` namespace 时,它们改放进 `mcp_utils` namespace,并用 `exposure_when_discoverable` 决定 exposure。[E: codex-rs/core/src/tools/spec_plan.rs:1594][E: codex-rs/core/src/tools/spec_plan.rs:1599][E: codex-rs/core/src/tools/spec_plan.rs:1601][E: codex-rs/core/src/tools/spec_plan.rs:1635][E: codex-rs/core/src/tools/spec_plan.rs:1637][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:11][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:12][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:181][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:182] model catalog 消息可覆盖各工具定义。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:71][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:108][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:152]

当 MCP server catalog 的 exposure 为 `EnvironmentQualified` 时,schema 追加可选 `environment_id`。[E: codex-rs/core/src/tools/spec_plan.rs:1588][E: codex-rs/core/src/tools/spec_plan.rs:1589][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:167][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:174]

### 执行

`ReadResourceArgs::parse` 对 `server`、`uri`(及给出的 `origin_call_id`)做 trim,空串返回 `{field} must be provided`。[E: codex-rs/core/src/tools/handlers/mcp_resource.rs:218][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:220][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:222][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:472][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:476]

server 经 `resolve_resource_server` 按本步 catalog(及 environment)解析;`codex_apps` 在 `orchestrator_mcp_enabled` 为 false 时被拒绝。[E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:87][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:74][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:91][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:95][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:52][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:63]

带 `origin_call_id` 时只接受启用了该参数的 unscoped `codex_apps`,读取走 `mcp_runtime.read_resource_link`;否则走本步 `McpBinding::read_resource`,它优先用 ready client,缺失时回退 connection set。[E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:103][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:104][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:106][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:109][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:115][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:118][E: codex-rs/codex-mcp/src/binding.rs:194][E: codex-rs/codex-mcp/src/binding.rs:199][E: codex-rs/codex-mcp/src/binding.rs:202]

## 4 输出与事件

payload 包含 `server`、适用时的 `environment_id`、`uri`,并 flatten MCP `ReadResourceResult`。[E: codex-rs/core/src/tools/handlers/mcp_resource.rs:393][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:395][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:396][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:398][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:123][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:131]

`run_resource_operation` 发出开始与完成的 MCP tool-call turn item,经 JSON 序列化与截断后返回。[E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:100][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:421][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:430][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:433][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:448]

## 5 parallel support

`ReadMcpResourceHandler::supports_parallel_tool_calls()` 返回 true。[E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:39][E: codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs:40]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/core/src/tools/handlers/mcp_resource_spec.rs`
- `codex-rs/core/src/tools/handlers/mcp_resource.rs`
- `codex-rs/core/src/tools/handlers/mcp_resource/read_mcp_resource.rs`
- `codex-rs/codex-mcp/src/binding.rs`
- `codex-rs/codex-mcp/src/binding_clients.rs`
- `codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs`
- `codex-rs/codex-mcp/src/resource_client.rs`

## 相关

- [list_mcp_resources 工具](list-mcp-resources.md)
- [list_mcp_resource_templates 工具](list-mcp-resource-templates.md)
- [MCP server](../../subsystems/mcp/server.md)
