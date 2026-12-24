---
id: subsys.mcp.name-qualification
title: MCP name qualification
kind: subsystem
tier: T2
source: [codex-rs/codex-mcp/src/tools.rs, codex-rs/codex-mcp/src/rmcp_client.rs, codex-rs/codex-mcp/src/mcp/mod.rs, codex-rs/codex-mcp/src/connection_manager.rs]
symbols: [normalize_tools_for_model_with_prefix, CallableToolCandidate, unique_callable_parts, fit_callable_parts_with_hash, append_hash_suffix, append_namespace_hash_suffix, sanitize_responses_api_tool_name]
related: [subsys.mcp.client, subsys.mcp.connectors, tool.mcp-namespace-tools, spine.trace-mcp-call]
evidence: explicit
status: verified
updated: c38deaad74
---

> MCP name qualification now lives in `codex-mcp/src/tools.rs`: raw MCP server/tool identities remain available for protocol routing, while `callable_namespace` and `callable_name` are sanitized, deduplicated, optionally legacy-prefixed, and bounded to the 128-byte model-visible name limit.[E: codex-rs/codex-mcp/src/tools.rs:29][E: codex-rs/codex-mcp/src/tools.rs:305]

## 能回答的问题

- 旧的 `mcp__` prefix 现在何时出现？
- raw server/tool name 与 model-visible namespace/name 怎样分离？
- sanitized namespace 冲突、tool name 冲突、最终 128-byte 限制分别怎样处理？
- duplicate raw tool identity 会怎样处理？
- Codex Apps connector metadata 怎样影响 callable seed？
- MCP *server* name 的 package-style 字符集与 *tool* name 的 Responses sanitize 有何不同？

## 职责边界

本节点只覆盖 MCP tool names 从 raw identity 到 model-visible `ToolName(namespace, name)` 的转换；tool 是否启用由 `ToolFilter` 处理，tool 执行由 `McpConnectionSet::call_tool` 调用 raw server/tool name，Responses API tool router 由 core tool spec 层负责。[E: codex-rs/codex-mcp/src/tools.rs:126][E: codex-rs/codex-mcp/src/tools.rs:157][E: codex-rs/codex-mcp/src/connection_manager.rs:1643][I]

当前 canonical implementation 在 `codex-rs/codex-mcp/src/tools.rs`：这里定义 `ToolInfo` 并由 `canonical_tool_name` 组合 callable namespace/name。[E: codex-rs/codex-mcp/src/tools.rs:29][E: codex-rs/codex-mcp/src/tools.rs:117][E: codex-rs/codex-mcp/src/tools.rs:118]

MCP *server* 配置名与 model-visible *tool* 名是两层校验。startup 用 `validate_mcp_server_name` 接受 `a-zA-Z0-9_:@/.-`（package-style，例如 `@scope/server`）；tool/namespace 种子仍走 `sanitize_responses_api_tool_name`，再做 collision hash 与 128-byte fitting。不要把 server 名里的 `/` `@` 当成已经合法的 Responses tool 名。[E: codex-rs/codex-mcp/src/rmcp_client.rs:1242][E: codex-rs/codex-mcp/src/rmcp_client.rs:396][E: codex-rs/codex-mcp/src/rmcp_client.rs:1243][E: codex-rs/codex-mcp/src/tools.rs:215][E: codex-rs/codex-mcp/src/mcp/mod.rs:663]

## 关键文件

- `codex-rs/codex-mcp/src/tools.rs`: `ToolInfo`、legacy prefix、name normalization、collision hashing、128-byte fitting；file-schema shaping no longer belongs to this name-only module。[E: codex-rs/codex-mcp/src/tools.rs:29][E: codex-rs/codex-mcp/src/tools.rs:304][E: codex-rs/codex-mcp/src/tools.rs:305]
- `codex-rs/codex-mcp/src/rmcp_client.rs`: uncached listing creates initial `callable_name` and `callable_namespace` seeds before global normalization.[E: codex-rs/codex-mcp/src/rmcp_client.rs:951][E: codex-rs/codex-mcp/src/rmcp_client.rs:1131][E: codex-rs/codex-mcp/src/rmcp_client.rs:1177][E: codex-rs/codex-mcp/src/rmcp_client.rs:1187][E: codex-rs/codex-mcp/src/rmcp_client.rs:1188]
- `codex-rs/codex-mcp/src/mcp/mod.rs`: defines `sanitize_responses_api_tool_name`; `tools.rs` imports and uses it before collision handling.[E: codex-rs/codex-mcp/src/mcp/mod.rs:663][E: codex-rs/codex-mcp/src/tools.rs:24][E: codex-rs/codex-mcp/src/tools.rs:215][E: codex-rs/codex-mcp/src/tools.rs:225]

## 数据模型

- `ToolInfo.tool.name` is the raw MCP tool name sent back to the MCP server; `ToolInfo.callable_namespace` and `ToolInfo.callable_name` are the model-visible values after qualification。[E: codex-rs/codex-mcp/src/tools.rs:41][E: codex-rs/codex-mcp/src/tools.rs:44][E: codex-rs/codex-mcp/src/tools.rs:50]
- `ToolInfo.namespace_description` 是 model-visible namespace 说明；serde 用 `alias = "connector_description"` 读取旧 cache，因此磁盘/内存 cache 里的旧字段不会丢描述。[E: codex-rs/codex-mcp/src/tools.rs:47][E: codex-rs/codex-mcp/src/tools.rs:48]
- `canonical_tool_name` creates a namespaced protocol `ToolName` from `callable_namespace` and `callable_name`, not from the raw MCP `tool.name`.[E: codex-rs/codex-mcp/src/tools.rs:117][E: codex-rs/codex-mcp/src/tools.rs:118]
- `LEGACY_MCP_TOOL_NAME_PREFIX` is the literal `mcp__`; when `prefix_mcp_tool_names` is true, it is added to the namespace unless the namespace already starts with that prefix.[E: codex-rs/codex-mcp/src/tools.rs:26][E: codex-rs/codex-mcp/src/tools.rs:307]
- The final model-visible concatenation is constrained by `MCP_TOOL_NAME_DELIMITER` (`__`) and `MAX_TOOL_NAME_LENGTH` (`128`); hash suffixes use 12 hex chars plus a leading underscore.[E: codex-rs/codex-mcp/src/tools.rs:304][E: codex-rs/codex-mcp/src/tools.rs:305][E: codex-rs/codex-mcp/src/tools.rs:306][E: codex-rs/codex-mcp/src/tools.rs:322]

## Normalization pipeline

1. `normalize_tools_for_model_with_prefix` builds a raw namespace identity from server name, callable namespace seed, and connector id; it builds a raw tool identity by adding callable name seed and raw MCP tool name.[E: codex-rs/codex-mcp/src/tools.rs:173][E: codex-rs/codex-mcp/src/tools.rs:190][E: codex-rs/codex-mcp/src/tools.rs:196]
2. Exact duplicate raw tool identities are skipped with a warning before collision handling.[E: codex-rs/codex-mcp/src/tools.rs:200]
3. Namespace and tool seed strings are sanitized with `sanitize_responses_api_tool_name`, and optional legacy prefixing is applied to namespace seeds.[E: codex-rs/codex-mcp/src/tools.rs:215][E: codex-rs/codex-mcp/src/tools.rs:225][E: codex-rs/codex-mcp/src/tools.rs:307]
4. If multiple raw namespace identities collapse to the same model namespace, the namespace gets a hash suffix based on raw namespace identity.[E: codex-rs/codex-mcp/src/tools.rs:232][E: codex-rs/codex-mcp/src/tools.rs:239][E: codex-rs/codex-mcp/src/tools.rs:243][E: codex-rs/codex-mcp/src/tools.rs:331]
5. If multiple raw tool identities collapse to the same `(namespace, tool)` pair, the callable tool name gets a hash suffix based on raw tool identity.[E: codex-rs/codex-mcp/src/tools.rs:252][E: codex-rs/codex-mcp/src/tools.rs:262][E: codex-rs/codex-mcp/src/tools.rs:266][E: codex-rs/codex-mcp/src/tools.rs:327]
6. Candidates are sorted by raw identity, then `unique_callable_parts` enforces final uniqueness and the 128-byte budget, retrying with attempt-numbered hash input if a fitted result is still taken.[E: codex-rs/codex-mcp/src/tools.rs:276][E: codex-rs/codex-mcp/src/tools.rs:281][E: codex-rs/codex-mcp/src/tools.rs:368][E: codex-rs/codex-mcp/src/tools.rs:376]

## Environment-qualified server identity

- `ToolInfo` 不再携带裸 `server_name: String`，而是 flatten 序列化的 `server_key: McpServerKey`（server name 加可选 environment scope）；该 key 是运行时身份，不是 model-facing name。[E: codex-rs/codex-mcp/src/tools.rs:32][E: codex-rs/codex-mcp/src/server_key.rs:15]
- `normalize_tools_for_model_with_prefix` 接收 `McpServerExposure`。`Legacy`（默认）不改名；`EnvironmentQualified` 下，带 environment scope 的 server 会在 namespace 前拼上 environment 的 12-hex SHA-1 与 `__`，environment 也进入 raw namespace identity，因此新增另一个 executor 不会改变已有 tool 名。[E: codex-rs/codex-mcp/src/catalog.rs:26][E: codex-rs/codex-mcp/src/tools.rs:177][E: codex-rs/codex-mcp/src/tools.rs:186][E: codex-rs/codex-mcp/src/tools.rs:207][E: codex-rs/codex-mcp/src/tools.rs:210]

## Codex Apps seeds

- `list_tools_for_client_uncached` pages through `tools/list` and, per page, converts results with `codex_apps_tool_info_from_listed_tool` (the Codex Apps server, with connector metadata) or `regular_mcp_tool_info_from_listed_tool` (every other server), before global normalization.[E: codex-rs/codex-mcp/src/rmcp_client.rs:951][E: codex-rs/codex-mcp/src/rmcp_client.rs:978][E: codex-rs/codex-mcp/src/rmcp_client.rs:984][E: codex-rs/codex-mcp/src/rmcp_client.rs:998][E: codex-rs/codex-mcp/src/rmcp_client.rs:1131][E: codex-rs/codex-mcp/src/rmcp_client.rs:1177]
- Non-Codex-Apps servers cannot smuggle connector metadata into model-visible qualification: the regular MCP conversion strips untrusted connector meta and sets connector id/name to `None`, while preserving raw tool names and server-name namespaces.[E: codex-rs/codex-mcp/src/rmcp_client.rs:1182][E: codex-rs/codex-mcp/src/rmcp_client.rs:1187][E: codex-rs/codex-mcp/src/rmcp_client.rs:1188][E: codex-rs/codex-mcp/src/rmcp_client.rs:1192][E: codex-rs/codex-mcp/src/rmcp_client.rs:1193][E: codex-rs/codex-mcp/src/rmcp_client.rs:1198]

## Sources

- codex-rs/codex-mcp/src/tools.rs
- codex-rs/codex-mcp/src/rmcp_client.rs
- codex-rs/codex-mcp/src/mcp/mod.rs
- codex-rs/codex-mcp/src/connection_manager.rs

## 相关

- [MCP client runtime](client.md)
- [MCP connectors](connectors.md)
- [MCP namespace tools](../../surface/tools/mcp-namespace-tools.md)
- [trace:MCP 工具调用](../../spine/trace-mcp-call.md)
