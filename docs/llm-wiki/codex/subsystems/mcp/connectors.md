---
id: subsys.mcp.connectors
title: MCP connectors
kind: subsystem
tier: T2
source: [codex-rs/connectors/src/lib.rs, codex-rs/connectors/src/accessible.rs, codex-rs/connectors/src/merge.rs, codex-rs/connectors/src/filter.rs, codex-rs/connectors/src/metadata.rs, codex-rs/connectors/src/connector_runtime/mod.rs, codex-rs/connectors/src/metadata_store.rs, codex-rs/connectors/src/connector_runtime/catalog_persistence.rs, codex-rs/connectors/src/runtime_projection.rs, codex-rs/codex-mcp/src/rmcp_client.rs, codex-rs/rmcp-client/src/rmcp_client.rs]
symbols: [list_all_connectors_with_options, ConnectorDirectoryCacheKey, DirectoryApp, ConnectorRuntimeManager, ConnectorRuntimeSnapshot, AppsCatalogPersistence, ConnectorMetadataStore, installed_connector_runtime, collect_accessible_connectors, merge_connectors, filter_tool_suggest_discoverable_connectors, list_tools_with_connector_ids]
related: [subsys.mcp.client, subsys.mcp.name-qualification, tool.mcp-namespace-tools]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Connectors now split across a small `connectors` crate and MCP tool metadata plumbing: `list_all_connectors_with_options` builds a catalog of discoverable `AppInfo`s, `collect_accessible_connectors` infers accessible connectors from Codex Apps tool metadata, and only the reserved Codex Apps MCP server path preserves connector metadata for model-visible tool grouping.[E: codex-rs/connectors/src/lib.rs:178][E: codex-rs/connectors/src/accessible.rs:15][E: codex-rs/codex-mcp/src/rmcp_client.rs:1021]

## 能回答的问题

- connector directory 与 workspace connectors 怎样列出、缓存、合并？
- accessible connectors 怎样从 Codex Apps tools 反推？
- plugin connector placeholders 怎样与 accessible connector metadata 合并？
- tool-suggest discoverable connectors 怎样过滤已可访问 connector 并按 discoverable id 限定？
- 为什么普通 MCP server 的 connector `_meta` 不可信？

## 职责边界

`codex-rs/connectors` 管 catalog、accessible aggregation、merge、filter、display metadata；`rmcp-client` 只从 raw tool `_meta` 提取 connector id/name/description；`codex-mcp` 的 Codex Apps tool path 保留这些 metadata，regular MCP tool path 会去掉不可信 connector meta。[E: codex-rs/connectors/src/lib.rs:12][E: codex-rs/connectors/src/lib.rs:17][E: codex-rs/connectors/src/lib.rs:18][E: codex-rs/connectors/src/lib.rs:19][E: codex-rs/rmcp-client/src/rmcp_client.rs:1026][E: codex-rs/codex-mcp/src/rmcp_client.rs:968][E: codex-rs/codex-mcp/src/rmcp_client.rs:998]

## 关键文件

- `codex-rs/connectors/src/lib.rs`: directory cache key/TTL, overlapped directory/workspace listing, app normalization, cache writes, and exports for the connector runtime/metadata projections.[E: codex-rs/connectors/src/lib.rs:32][E: codex-rs/connectors/src/lib.rs:49][E: codex-rs/connectors/src/lib.rs:183][E: codex-rs/connectors/src/lib.rs:200][E: codex-rs/connectors/src/lib.rs:210]
- `codex-rs/connectors/src/connector_runtime/mod.rs`: account/workspace-scoped live tool snapshots、generation-guarded publication；持久化经可插拔的 `AppsCatalogPersistence`（默认 `DiskPersistence`，也可无缓存）。[E: codex-rs/connectors/src/connector_runtime/mod.rs:164][E: codex-rs/connectors/src/connector_runtime/mod.rs:166][E: codex-rs/connectors/src/connector_runtime/mod.rs:173][E: codex-rs/connectors/src/connector_runtime/mod.rs:180][E: codex-rs/connectors/src/connector_runtime/mod.rs:425][E: codex-rs/connectors/src/connector_runtime/mod.rs:453][E: codex-rs/connectors/src/connector_runtime/catalog_persistence.rs:29]
- `codex-rs/connectors/src/metadata_store.rs` and `runtime_projection.rs`: app/read display metadata cache and local-policy projection of a committed tool snapshot into installed/enabled/callable connector rows。[E: codex-rs/connectors/src/metadata_store.rs:10][E: codex-rs/connectors/src/metadata_store.rs:25][E: codex-rs/connectors/src/metadata_store.rs:65][E: codex-rs/connectors/src/runtime_projection.rs:15][E: codex-rs/connectors/src/runtime_projection.rs:31][E: codex-rs/connectors/src/runtime_projection.rs:39][E: codex-rs/connectors/src/runtime_projection.rs:43][E: codex-rs/connectors/src/runtime_projection.rs:69][E: codex-rs/connectors/src/runtime_projection.rs:79][E: codex-rs/connectors/src/runtime_projection.rs:83][E: codex-rs/connectors/src/runtime_projection.rs:84]
- `codex-rs/connectors/src/accessible.rs`: `AccessibleConnectorTool` input and `collect_accessible_connectors` aggregation into `AppInfo`.[E: codex-rs/connectors/src/accessible.rs:8][E: codex-rs/connectors/src/accessible.rs:15][E: codex-rs/connectors/src/accessible.rs:38][E: codex-rs/connectors/src/accessible.rs:62]
- `codex-rs/connectors/src/merge.rs`: merge directory/plugin placeholders with accessible connector metadata and plugin display names.[E: codex-rs/connectors/src/merge.rs:8][E: codex-rs/connectors/src/merge.rs:20][E: codex-rs/connectors/src/merge.rs:54][E: codex-rs/connectors/src/merge.rs:66][E: codex-rs/connectors/src/merge.rs:86][E: codex-rs/connectors/src/merge.rs:105]
- `codex-rs/connectors/src/filter.rs`: tool-suggest discoverable filtering（异步，按需加载 directory）。[E: codex-rs/connectors/src/filter.rs:8][E: codex-rs/connectors/src/filter.rs:18]
- `codex-rs/connectors/src/metadata.rs`: display label, mention slug, install URL, sanitized name, and accessibility-first sorting.[E: codex-rs/connectors/src/metadata.rs:3][E: codex-rs/connectors/src/metadata.rs:7][E: codex-rs/connectors/src/metadata.rs:15][E: codex-rs/connectors/src/metadata.rs:19][E: codex-rs/connectors/src/metadata.rs:23]

## Catalog flow

1. `list_all_connectors_with_options` returns unexpired in-memory cache unless `force_refetch` is true；workspace accounts start the paginated public directory and independent workspace request before awaiting either, then tolerate a failed workspace response while keeping the directory result。[E: codex-rs/connectors/src/lib.rs:183][E: codex-rs/connectors/src/lib.rs:200][E: codex-rs/connectors/src/lib.rs:204][E: codex-rs/connectors/src/lib.rs:207][E: codex-rs/connectors/src/lib.rs:210]
2. Directory/workspace apps are merged, converted to `AppInfo`, assigned install URLs, normalized names/descriptions, marked inaccessible by default, sorted by name/id, and written to cache.[E: codex-rs/connectors/src/lib.rs:218][E: codex-rs/connectors/src/lib.rs:222][E: codex-rs/connectors/src/lib.rs:227][E: codex-rs/connectors/src/lib.rs:228][E: codex-rs/connectors/src/lib.rs:230][E: codex-rs/connectors/src/lib.rs:232][E: codex-rs/connectors/src/lib.rs:237]
3. Cache has both memory and disk paths: memory uses `ConnectorDirectoryCacheKey` plus TTL, while disk load/write is delegated to `directory_cache`.[E: codex-rs/connectors/src/lib.rs:69][E: codex-rs/connectors/src/lib.rs:93][E: codex-rs/connectors/src/lib.rs:131][E: codex-rs/connectors/src/lib.rs:241]

## Accessible connector flow

- `collect_accessible_connectors` groups tools by connector id, prefers real connector names over id placeholders, fills missing descriptions, unions plugin display names, sets `is_accessible`/`is_enabled`, creates install URLs, and sorts accessibility-first.[E: codex-rs/connectors/src/accessible.rs:15][E: codex-rs/connectors/src/accessible.rs:19][E: codex-rs/connectors/src/accessible.rs:26][E: codex-rs/connectors/src/accessible.rs:38][E: codex-rs/connectors/src/accessible.rs:51][E: codex-rs/connectors/src/accessible.rs:65][E: codex-rs/connectors/src/accessible.rs:66][E: codex-rs/connectors/src/accessible.rs:70]
- `merge_connectors` overlays accessible metadata onto catalog entries, preserving accessible name/description/logo/distribution values when the catalog has placeholders or gaps, then deduplicates plugin display names.[E: codex-rs/connectors/src/merge.rs:8][E: codex-rs/connectors/src/merge.rs:20][E: codex-rs/connectors/src/merge.rs:23][E: codex-rs/connectors/src/merge.rs:25][E: codex-rs/connectors/src/merge.rs:28][E: codex-rs/connectors/src/merge.rs:31][E: codex-rs/connectors/src/merge.rs:43][E: codex-rs/connectors/src/merge.rs:59]
- Plugin connector placeholders intentionally use connector id as name so later directory or accessible metadata can replace it.[E: codex-rs/connectors/src/merge.rs:109]

## Runtime 与 metadata snapshots

- `ConnectorRuntimeManager` 按 `ConnectorRuntimeIdentity` 分区；默认构造开启共享账号 entry 和 `DiskPersistence`，`new_without_cache` / `without_shared_snapshot` / `with_persistence` 提供其它组合。[E: codex-rs/connectors/src/connector_runtime/mod.rs:171][E: codex-rs/connectors/src/connector_runtime/mod.rs:173][E: codex-rs/connectors/src/connector_runtime/mod.rs:180][E: codex-rs/connectors/src/connector_runtime/mod.rs:188][E: codex-rs/connectors/src/connector_runtime/mod.rs:196]
- Fetch tickets 单调增加 generation；过期的 startup/hard-refresh 完成不能覆盖更新的 accepted snapshot 或乱序持久化。[E: codex-rs/connectors/src/connector_runtime/mod.rs:425][E: codex-rs/connectors/src/connector_runtime/mod.rs:433][E: codex-rs/connectors/src/connector_runtime/mod.rs:453][E: codex-rs/connectors/src/connector_runtime/mod.rs:492][E: codex-rs/connectors/src/connector_runtime/mod.rs:530]
- `AppsCatalogPersistence` 提供 `discovery_revision`、`prefetch`、`load`、`store`；`load` 返回初始快照，prefetch 可在 MCP 启动前发起。[E: codex-rs/connectors/src/connector_runtime/catalog_persistence.rs:29][E: codex-rs/connectors/src/connector_runtime/catalog_persistence.rs:43][E: codex-rs/connectors/src/connector_runtime/catalog_persistence.rs:54][E: codex-rs/connectors/src/connector_runtime/catalog_persistence.rs:73]
- `ConnectorMetadataStore` is a process-wide TTL cache scoped by backend plus auth identity；when tool summaries were requested, metadata-only late responses cannot replace still-fresh tool summaries。[E: codex-rs/connectors/src/metadata_store.rs:82][E: codex-rs/connectors/src/metadata_store.rs:104]
- `installed_connector_runtime` drops synthetic helpers, groups tools by connector id, then derives `enabled` from app policy and `callable` from model visibility plus per-tool policy。[E: codex-rs/connectors/src/runtime_projection.rs:43][E: codex-rs/connectors/src/runtime_projection.rs:47][E: codex-rs/connectors/src/runtime_projection.rs:69][E: codex-rs/connectors/src/runtime_projection.rs:79][E: codex-rs/connectors/src/runtime_projection.rs:82]

## MCP metadata trust boundary

- `RmcpClient::list_tools_with_connector_ids` extracts connector metadata from raw MCP tool `_meta` keys `connector_id`, `connector_name`/`connector_display_name`, and `connector_description`/`connectorDescription`.[E: codex-rs/rmcp-client/src/rmcp_client.rs:1026][E: codex-rs/rmcp-client/src/rmcp_client.rs:1045][E: codex-rs/rmcp-client/src/rmcp_client.rs:1063][E: codex-rs/rmcp-client/src/rmcp_client.rs:1065]
- `codex-mcp` 仅对 `CODEX_APPS_MCP_SERVER_NAME` 走 Codex Apps conversion（保留 connector id/name/description 并归一化 callable name/namespace）；regular MCP conversion 调 `strip_untrusted_connector_meta` 并清空 connector 字段。[E: codex-rs/codex-mcp/src/rmcp_client.rs:960][E: codex-rs/codex-mcp/src/rmcp_client.rs:968][E: codex-rs/codex-mcp/src/rmcp_client.rs:998][E: codex-rs/codex-mcp/src/rmcp_client.rs:1131][E: codex-rs/codex-mcp/src/rmcp_client.rs:1141][E: codex-rs/codex-mcp/src/rmcp_client.rs:1177][E: codex-rs/codex-mcp/src/rmcp_client.rs:1183][E: codex-rs/codex-mcp/src/rmcp_client.rs:1192][E: codex-rs/codex-mcp/src/rmcp_client.rs:1198]
- `list_tools_for_client_uncached` obtains tools plus optional connector metadata, then Codex Apps tools use connector metadata to choose `namespace_description`; regular MCP tools fall back to server instructions。该字段会随 `ToolInfo` 写入 connector/tool catalog cache，旧 cache 仍可通过 `connector_description` alias 读回。[E: codex-rs/codex-mcp/src/rmcp_client.rs:951][E: codex-rs/codex-mcp/src/rmcp_client.rs:1155][E: codex-rs/codex-mcp/src/rmcp_client.rs:1189][E: codex-rs/codex-mcp/src/tools.rs:47][E: codex-rs/codex-mcp/src/tools.rs:48]

## Discoverability filters

- `filter_tool_suggest_discoverable_connectors` 先从 discoverable id 集合去掉已 accessible 的 connector；集合为空直接返回，不加载 directory。[E: codex-rs/connectors/src/filter.rs:8][E: codex-rs/connectors/src/filter.rs:12][E: codex-rs/connectors/src/filter.rs:15][E: codex-rs/connectors/src/filter.rs:18]
- 否则取 directory 中命中的 entry，directory 里缺失的 id 用 `plugin_connector_to_app_info` 生成 placeholder，最后按 name/id 排序。[E: codex-rs/connectors/src/filter.rs:24][E: codex-rs/connectors/src/filter.rs:31][E: codex-rs/connectors/src/filter.rs:38][E: codex-rs/connectors/src/filter.rs:39]
- global/workspace app policy 由调用方和 runtime projection 施加。[I]

## Sources

- codex-rs/connectors/src/lib.rs
- codex-rs/connectors/src/accessible.rs
- codex-rs/connectors/src/merge.rs
- codex-rs/connectors/src/filter.rs
- codex-rs/connectors/src/metadata.rs
- codex-rs/connectors/src/connector_runtime/mod.rs
- codex-rs/connectors/src/metadata_store.rs
- codex-rs/connectors/src/connector_runtime/catalog_persistence.rs
- codex-rs/connectors/src/runtime_projection.rs
- codex-rs/codex-mcp/src/rmcp_client.rs
- codex-rs/rmcp-client/src/rmcp_client.rs

## 相关

- [MCP client runtime](client.md)
- [MCP name qualification](name-qualification.md)
- [MCP namespace tools](../../surface/tools/mcp-namespace-tools.md)
