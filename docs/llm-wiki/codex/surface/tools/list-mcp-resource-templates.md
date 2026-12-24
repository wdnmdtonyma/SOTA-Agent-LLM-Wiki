---
id: tool.list-mcp-resource-templates
title: list_mcp_resource_templates 工具
kind: tool
tier: T1
source: [codex-rs/core/src/session/step_context.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/mcp_resource_spec.rs, codex-rs/core/src/tools/handlers/mcp_resource.rs, codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs, codex-rs/codex-mcp/src/binding.rs, codex-rs/codex-mcp/src/binding_clients.rs, codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs, codex-rs/codex-mcp/src/pagination.rs]
symbols: [create_list_mcp_resource_templates_tool, ListMcpResourceTemplatesHandler, ListResourceTemplatesPayload]
related: [tool.list-mcp-resources, tool.read-mcp-resource, subsys.mcp.server, subsys.mcp.client]
evidence: explicit
status: verified
updated: c38deaad74
---

> `list_mcp_resource_templates` 是本地工具,用于列出 MCP server 暴露的 resource templates;可指定单个 server 与 cursor。wire description 把省略 server 描述为所有已配置 server,执行时只汇总本 model step 的 ready clients。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:99][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:85][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:107]

## 能回答的问题

- `list_mcp_resource_templates` 的 schema 字段是什么？
- 它和 `list_mcp_resources` 的注册 gate 是否相同？
- all-server 模式如何排序和展开模板？
- 输出如何走 MCP turn item 与 truncation？

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | 名称常量 `list_mcp_resource_templates`;plain 或 `mcp_utils.list_mcp_resource_templates`,取决于 namespace 选择。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:14][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:29][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:26][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:27] |
| handler | `ListMcpResourceTemplatesHandler::new` 调用 `create_list_mcp_resource_templates_tool`;`spec()` 返回缓存的 spec。[E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:46][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:53][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:33] |
| ToolSpec | 底层是 `ResponsesApiTool`:`strict: false`,`defer_loading: None`,`output_schema: None`。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:101][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:102][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:104] |

## 2 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---:|---|---|
| `server` | string | 否 | omitted | 指定时只列该 server;省略时 wire 文案称“所有已配置 server”,实际汇总本步 ready clients。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:85][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:107][E: codex-rs/codex-mcp/src/binding_clients.rs:135] |
| `cursor` | string | 否 | first page | 单 server 分页 cursor;无 server 时带 cursor 报错。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:92][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:185][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:186] |
| `environment_id` | string | 否 | omitted | 仅 `EnvironmentQualified` exposure 下出现;无 server 时传它报错,多环境下访问 environment-owned server 时必填。[E: codex-rs/core/src/tools/handlers/mcp_resource.rs:188][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:193][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:96][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:101] |

schema 没有 required 字段,并关闭 additional properties。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:103]

## 3 注册与执行

### 注册

`add_mcp_resource_tools` 在当前 step binding `has_servers()` 为 true,或有效 tool mode 为 `CodeModeOnly` 时注册三件套。[E: codex-rs/core/src/tools/spec_plan.rs:1583][E: codex-rs/core/src/tools/spec_plan.rs:1584][E: codex-rs/core/src/tools/spec_plan.rs:1585][E: codex-rs/core/src/tools/spec_plan.rs:1606][E: codex-rs/core/src/tools/spec_plan.rs:1611][E: codex-rs/core/src/tools/spec_plan.rs:1616] 注册门控看的是 connection set,不是本步 ready client。[E: codex-rs/codex-mcp/src/binding.rs:136][E: codex-rs/codex-mcp/src/binding.rs:137]

默认三件套是 `functions` 下的 plain tool,exposure 为 `Direct`。当模型的 `experimental_supported_tools` 含 `deferred_mcp_resource_tools`,且没有 MCP tool 占用 `mcp_utils` namespace 时,它们改放进 `mcp_utils` namespace,并用 `exposure_when_discoverable` 决定 exposure。[E: codex-rs/core/src/tools/spec_plan.rs:1594][E: codex-rs/core/src/tools/spec_plan.rs:1599][E: codex-rs/core/src/tools/spec_plan.rs:1601][E: codex-rs/core/src/tools/spec_plan.rs:1635][E: codex-rs/core/src/tools/spec_plan.rs:1637][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:11][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:12][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:181][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:182] model catalog 消息可覆盖各工具定义。[E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:71][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:108][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:152]

当 MCP server catalog 的 exposure 为 `EnvironmentQualified` 时,schema 追加可选 `environment_id`。[E: codex-rs/core/src/tools/spec_plan.rs:1588][E: codex-rs/core/src/tools/spec_plan.rs:1589][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:167][E: codex-rs/core/src/tools/handlers/mcp_resource_spec.rs:174]

### 执行

参数先解析成 optional JSON,空 arguments 用 default;`server`、`cursor`、`environment_id` 会 trim,空串变为 `None`。[E: codex-rs/core/src/tools/handlers/mcp_resource.rs:159][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:160][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:165][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:166][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:167][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:461][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:463]

指定 server 时,`resolve_resource_server` 在本步 catalog 中按(可选 environment 限定的)名称解析,未知 server 返回错误;`codex_apps` 在 `orchestrator_mcp_enabled` 为 false 时被拒绝。handler 的 `environments_for_input` 用同一解析结果确定归属 environment。[E: codex-rs/core/src/tools/handlers/mcp_resource.rs:74][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:91][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:95][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:52][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:63][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:125]

单 server 调用走 `McpBinding::list_mcp_resource_templates`:本步有 ready client 就用它,否则回退 binding 持有的 connection set。[E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:95][E: codex-rs/codex-mcp/src/binding.rs:165][E: codex-rs/codex-mcp/src/binding.rs:171][E: codex-rs/codex-mcp/src/binding.rs:176] 声明跳过 template listing 的 server 直接返回空列表。[E: codex-rs/codex-mcp/src/binding.rs:170][E: codex-rs/codex-mcp/src/binding.rs:171]

省略 server 时只遍历 ready clients,并按 `model_can_access_mcp_server` 过滤。[E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:107][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:108] 尚处 dormant 启动状态的 server 不会被唤起,而是列在 `deferred_servers` 里供模型按名定向请求。[E: codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs:788][E: codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs:792][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:273][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:304]

## 4 输出与事件

单 server 输出含 `server`、`resourceTemplates`、`nextCursor`(以及适用时的 `environment_id`);汇总输出按 server key 排序展开,每项带 `server`,`nextCursor` 为空,非空时附 `deferred_servers`。[E: codex-rs/core/src/tools/handlers/mcp_resource.rs:360][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:377][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:262][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:350]

汇总模式为每个 server 连续取完所有页,collector 限制最多 100 页、2,048 项、64 KiB cursor,拒绝重复 cursor,默认整体超时 30 秒。[E: codex-rs/codex-mcp/src/binding_clients.rs:149][E: codex-rs/codex-mcp/src/pagination.rs:9][E: codex-rs/codex-mcp/src/pagination.rs:10][E: codex-rs/codex-mcp/src/pagination.rs:12][E: codex-rs/codex-mcp/src/pagination.rs:13][E: codex-rs/codex-mcp/src/pagination.rs:44][E: codex-rs/codex-mcp/src/pagination.rs:54][E: codex-rs/codex-mcp/src/pagination.rs:64][E: codex-rs/codex-mcp/src/pagination.rs:69][E: codex-rs/codex-mcp/src/pagination.rs:77]

`run_resource_operation` 发出开始与完成的 MCP tool-call turn item,把 payload 序列化为 JSON 并按模型 truncation policy 截断。[E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:92][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:421][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:430][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:433][E: codex-rs/core/src/tools/handlers/mcp_resource.rs:448]

## 5 parallel support

`ListMcpResourceTemplatesHandler::supports_parallel_tool_calls()` 返回 true。[E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:36][E: codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs:37]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/core/src/tools/handlers/mcp_resource_spec.rs`
- `codex-rs/core/src/tools/handlers/mcp_resource.rs`
- `codex-rs/core/src/tools/handlers/mcp_resource/list_mcp_resource_templates.rs`
- `codex-rs/codex-mcp/src/binding.rs`
- `codex-rs/codex-mcp/src/binding_clients.rs`
- `codex-rs/codex-mcp/src/connection_manager/tool_catalog.rs`
- `codex-rs/codex-mcp/src/pagination.rs`

## 相关

- [list_mcp_resources 工具](list-mcp-resources.md)
- [read_mcp_resource 工具](read-mcp-resource.md)
- [MCP server](../../subsystems/mcp/server.md)
