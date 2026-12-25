---
id: surface.cli.external-agent-import
title: 从外部 agent 导入
kind: flow
tier: T1
source: [codex-rs/Cargo.toml, codex-rs/external-agent-migration/src/lib.rs, codex-rs/external-agent-migration/src/model.rs, codex-rs/external-agent-migration/src/migration_source.rs, codex-rs/external-agent-migration/src/detect/mod.rs, codex-rs/external-agent-migration/src/detect/sessions/common.rs, codex-rs/external-agent-migration/src/detect/sessions/cla.rs, codex-rs/external-agent-migration/src/detect/sessions/cur.rs, codex-rs/external-agent-migration/src/mcp.rs, codex-rs/external-agent-migration/src/service.rs, codex-rs/external-agent-migration/src/subagents.rs, codex-rs/external-agent-migration/src/memory.rs, codex-rs/external-agent-migration/src/memory_import.rs, codex-rs/external-agent-migration/src/sessions/mod.rs, codex-rs/external-agent-migration/src/sessions/export.rs, codex-rs/external-agent-migration/src/sessions/ledger.rs, codex-rs/external-agent-migration/src/sessions/records_cla.rs, codex-rs/external-agent-migration/src/sessions/records_cur.rs, codex-rs/external-agent-migration/src/sessions/records_common.rs, codex-rs/external-agent-migration/src/sessions/append.rs, codex-rs/app-server/src/external_agent_migration/processor.rs, codex-rs/app-server/src/external_agent_migration/protocol.rs, codex-rs/app-server/src/external_agent_migration/session_importer.rs, codex-rs/tui/src/slash_command.rs, codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/config.rs]
symbols: [ExternalAgentConfigService, ExternalAgentSource, ExternalAgentConfigMigrationItemType, ExternalAgentConfigRequestProcessor, ExternalAgentSessionImporter, detect_recent_cla_sessions, detect_recent_cur_sessions, prepare_validated_session_import_with_metadata_mode, record_completed_session_imports]
related: [cli.subcommands, command.tools-integrations, rpc.config-account-methods, rpc.notifications-system, subsys.config-auth.config-loading, subsys.config-auth.skills, subsys.config-auth.plugins, subsys.mcp.client]
evidence: explicit
status: verified
updated: f8cc658d46
---

> external-agent migration 把 Claude Code 或 Cursor 的配置、instructions、skills、commands、subagents、hooks、plugins、MCP servers 和 recent JSONL sessions 导入 Codex；Claude Code 还可迁移 memory。TUI 入口是 `/import`（`SlashCommand` 当前 **68** 个变体之一），app-server 入口是 `externalAgentConfig/*`。[E: codex-rs/external-agent-migration/src/migration_source.rs:52][E: codex-rs/external-agent-migration/src/migration_source.rs:55][E: codex-rs/tui/src/slash_command.rs:12][E: codex-rs/tui/src/slash_command.rs:29][E: codex-rs/app-server-protocol/src/protocol/common.rs:1665]

## 能回答的问题

- `/import` 和四个 `externalAgentConfig/*` RPC 怎样连接到 migration service？
- `migrationSource` 怎样在 Claude Code 与 Cursor 两套 source adapter 之间切换？
- home/repository scope 各把 config、skills、agents、hooks 与 instructions 写到哪里？
- Claude/Cursor JSONL 怎样转成 Codex `ThreadStore` history，并如何防重复导入？
- memory、plugin 后台导入和 progress/completed notification 怎样门控与收尾？

```mermaid
flowchart TD
    TUI["TUI /import"] --> RPC["externalAgentConfig detect/import/readHistories/recordHistory"]
    RPC --> PROCESSOR["app-server ExternalAgentConfigRequestProcessor"]
    PROCESSOR --> SERVICE["external-agent-migration ExternalAgentConfigService"]
    SERVICE --> SOURCE{"ExternalAgentSource"}
    SOURCE --> CLA["Claude Code adapter"]
    SOURCE --> CUR["Cursor adapter"]
    SERVICE --> FILES["config / AGENTS.md / skills / agents / hooks / plugins / MCP / memory"]
    PROCESSOR --> IMPORTER["ExternalAgentSessionImporter"]
    IMPORTER --> THREADSTORE["ThreadStore"]
    IMPORTER --> LEDGER["external_agent_session_imports.json"]
    PROCESSOR --> NOTIFY["progress / completed notifications"]
```

## 入口与协议

`SlashCommand::Import` 的 wire name 是 `import`，popup description 仍写作从 Claude Code 导入；该命令不能在 task 运行期间执行。[E: codex-rs/tui/src/slash_command.rs:11][E: codex-rs/tui/src/slash_command.rs:29][E: codex-rs/tui/src/slash_command.rs:128][E: codex-rs/tui/src/slash_command.rs:302]

app-server 暴露 `externalAgentConfig/detect`、`externalAgentConfig/import`、`externalAgentConfig/import/recordHistory`、`externalAgentConfig/import/readHistories`；detect 用 `external-agent-detect` 串行，import/recordHistory 按 global `config` 串行，history read 使用 shared-read serialization。服务器发送 `externalAgentConfig/import/progress` 与 `externalAgentConfig/import/completed` 两种 notification。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1665][E: codex-rs/app-server-protocol/src/protocol/common.rs:1670][E: codex-rs/app-server-protocol/src/protocol/common.rs:1675][E: codex-rs/app-server-protocol/src/protocol/common.rs:1680][E: codex-rs/app-server-protocol/src/protocol/common.rs:2251][E: codex-rs/app-server-protocol/src/protocol/common.rs:2252]

migration item 有 `AGENTS_MD`、`CONFIG`、`SKILLS`、`PLUGINS`、`MCP_SERVER_CONFIG`、`SUBAGENTS`、`HOOKS`、`COMMANDS`、`MEMORY`、`SESSIONS` 十类。[E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:919][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:949] detect 接受 `includeHome`、repo `cwds`、session age/count limits 和 `migrationSource`；协议仍保留但忽略旧 `source` 字段。[E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1056][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1059][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1062][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1065][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1069][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1072] processor 把新 limits 写入 session import limits，并用 `migrationSource`、`includeHome` 和 `cwds` 构造 service/options。[E: codex-rs/app-server/src/external_agent_migration/processor.rs:135][E: codex-rs/app-server/src/external_agent_migration/processor.rs:133][E: codex-rs/app-server/src/external_agent_migration/processor.rs:147] import 同样用 `migrationSource` 选择 service，并返回新建的 `importId`。[E: codex-rs/app-server/src/external_agent_migration/processor.rs:206][E: codex-rs/app-server/src/external_agent_migration/processor.rs:201]

detect response 的协议含 `connectors`。processor 现在从 detected sessions 计算 connector candidates，再交给 `detect_response()` 映射进 response，不再固定返回空列表。[E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1044][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1047][E: codex-rs/app-server/src/external_agent_migration/processor.rs:162][E: codex-rs/app-server/src/external_agent_migration/processor.rs:173][E: codex-rs/app-server/src/external_agent_migration/protocol.rs:34]

## Crate 重组后的职责边界

旧 `external-agent-sessions` 已并入 `external-agent-migration::sessions`；crate 根现在只组织 source adapters、detect、service、memory、plugins、rewrite 与 sessions，并从 `service`/`sessions` 重导出公共 API。[E: codex-rs/external-agent-migration/src/lib.rs:3][E: codex-rs/external-agent-migration/src/lib.rs:18][E: codex-rs/external-agent-migration/src/lib.rs:50][E: codex-rs/external-agent-migration/src/lib.rs:61][E: codex-rs/external-agent-migration/src/lib.rs:69]

app-server 旧 `config/external_agent_config.rs` 和 `request_processors/external_agent_config_processor.rs` 的职责重定位为 `external_agent_migration/processor.rs`：processor 构造 `ExternalAgentConfigService` 与 `ExternalAgentSessionImporter`，负责 RPC 参数校验、响应、后台任务和通知；core/protocol 类型转换独立在 `protocol.rs`，session persistence 独立在 `session_importer.rs`。[E: codex-rs/app-server/src/external_agent_migration/processor.rs:87][E: codex-rs/app-server/src/external_agent_migration/processor.rs:100][E: codex-rs/app-server/src/external_agent_migration/processor.rs:106][E: codex-rs/app-server/src/external_agent_migration/protocol.rs:34][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:82]

## Source adapter 与 scope

`ExternalAgentSource::from_migration_source` 返回 `(source, SkillImportMode)`：大小写不敏感的 `cursor` 选 Cursor + `All`；精确值 `claude-code-local-skills` 选 Claude Code + `LocalOnly`（home scope 额外跳过 `synced` skill 目录）；其余值回落到 Claude Code + `All`。home scope 的 Claude skills 总是跳过 `.trash`。Claude source 用 `.claude/settings.json`，Cursor source 用 home `~/.cursor/cli-config.json` 或 repo `.cursor/cli.json`；memory 只支持 Claude，recent sessions 两者都支持。[E: codex-rs/external-agent-migration/src/migration_source.rs:65][E: codex-rs/external-agent-migration/src/migration_source.rs:70][E: codex-rs/external-agent-migration/src/migration_source.rs:92][E: codex-rs/external-agent-migration/src/migration_source.rs:103][E: codex-rs/external-agent-migration/src/migration_source.rs:112]

`ExternalAgentConfigService::detect` 可扫描 home 与多个 repo scope；memory 额外要求 `include_home`、`include_memory` 且 source 支持 memory。每个 scope 都只为目标中尚缺的内容生成 migration item。[E: codex-rs/external-agent-migration/src/detect/mod.rs:39][E: codex-rs/external-agent-migration/src/detect/mod.rs:44][E: codex-rs/external-agent-migration/src/detect/mod.rs:49][E: codex-rs/external-agent-migration/src/detect/mod.rs:56][E: codex-rs/external-agent-migration/src/detect/mod.rs:59][E: codex-rs/external-agent-migration/src/detect/mod.rs:110]

home scope 把 config/MCP 写入 `CODEX_HOME/config.toml`、hooks 写入 `CODEX_HOME/hooks.json`、subagents 写入 `CODEX_HOME/agents`、instructions 写入 `CODEX_HOME/AGENTS.md`；skills 与 migrated commands 写入 `CODEX_HOME` 的 parent 下 `.agents/skills`。repo scope 对应写入 `<repo>/.codex/config.toml`、`.codex/hooks.json`、`.codex/agents`、`<repo>/AGENTS.md` 与 `<repo>/.agents/skills`。[E: codex-rs/external-agent-migration/src/service.rs:579][E: codex-rs/external-agent-migration/src/service.rs:580][E: codex-rs/external-agent-migration/src/service.rs:667][E: codex-rs/external-agent-migration/src/service.rs:671][E: codex-rs/external-agent-migration/src/service.rs:683][E: codex-rs/external-agent-migration/src/service.rs:684][E: codex-rs/external-agent-migration/src/service.rs:487][E: codex-rs/external-agent-migration/src/service.rs:732][E: codex-rs/external-agent-migration/src/service.rs:801]

Claude MCP import 合并 repo `.mcp.json`、`.claude.json` 及 home-side `.claude.json` project entry，再应用 enabled/disabled server filters；Cursor 直接解析 `.cursor/mcp.json`。转换结果是 `mcp_servers` TOML，只接收兼容的 stdio 或 HTTP 配置，并拒绝 command/args 中的环境 placeholder。[E: codex-rs/external-agent-migration/src/mcp.rs:13][E: codex-rs/external-agent-migration/src/mcp.rs:22][E: codex-rs/external-agent-migration/src/mcp.rs:42][E: codex-rs/external-agent-migration/src/mcp.rs:74][E: codex-rs/external-agent-migration/src/mcp.rs:186][E: codex-rs/external-agent-migration/src/mcp.rs:204][E: codex-rs/external-agent-migration/src/mcp.rs:214]

subagent importer 只枚举非 README 的 `*.md`，跳过缺有效 metadata 或目标已存在的文件，并输出同 stem 的 `.toml`；service 对 skills 也采用“只复制目标不存在的目录”语义。[E: codex-rs/external-agent-migration/src/subagents.rs:54][E: codex-rs/external-agent-migration/src/subagents.rs:70][E: codex-rs/external-agent-migration/src/subagents.rs:86][E: codex-rs/external-agent-migration/src/subagents.rs:101][E: codex-rs/external-agent-migration/src/subagents.rs:109][E: codex-rs/external-agent-migration/src/service.rs:720][E: codex-rs/external-agent-migration/src/service.rs:736]

## Memory migration

Claude memory discovery 递归扫描 `.claude/projects/<project>/memory/**/*.md` 并拒绝 symlink。[E: codex-rs/external-agent-migration/src/memory.rs:27][E: codex-rs/external-agent-migration/src/memory.rs:152] 每个 project 的 cwd 只从最近 4 个 session JSONL 的前 64 KiB 中解析；解析失败的文件仍保留为 unscoped，不会被当作已删除项目。[E: codex-rs/external-agent-migration/src/memory.rs:15][E: codex-rs/external-agent-migration/src/memory.rs:16][E: codex-rs/external-agent-migration/src/memory.rs:86] memory import 要求非空且合法的 project key 选择集和可用 state DB。它按 `config.memories.version` 决定写哪些 workspace：已有 v1 workspace 或选择 v1 时同步 v1 与 v2，否则只写 v2；先拿到全部 workspace lock 再改动，实际有同步时 enqueue global consolidation。[E: codex-rs/external-agent-migration/src/memory_import.rs:57][E: codex-rs/external-agent-migration/src/memory_import.rs:68][E: codex-rs/external-agent-migration/src/memory_import.rs:85][E: codex-rs/external-agent-migration/src/memory_import.rs:89][E: codex-rs/external-agent-migration/src/memory_import.rs:94][E: codex-rs/external-agent-migration/src/memory_import.rs:122][E: codex-rs/external-agent-migration/src/memory_import.rs:157]

app-server 只有在 `Feature::ExternalAgentMemoryImport` 启用时才检测/接受 `MEMORY`；`memory_import_settings()` 同时返回该开关和 `memories.version`，后者通过 `with_memory_version` 传给 service。[E: codex-rs/app-server/src/external_agent_migration/processor.rs:130][E: codex-rs/app-server/src/external_agent_migration/processor.rs:134][E: codex-rs/app-server/src/external_agent_migration/processor.rs:130][E: codex-rs/app-server/src/external_agent_migration/processor.rs:186][E: codex-rs/app-server/src/external_agent_migration/processor.rs:363][E: codex-rs/app-server/src/external_agent_migration/processor.rs:379][E: codex-rs/app-server/src/external_agent_migration/processor.rs:380]

## JSONL session migration

Claude detector 扫描 `.claude/projects/*/*.jsonl` 并要求解析出的 cwd 仍是目录；Cursor detector 扫描 `.cursor/projects/*/agent-transcripts`，排除 `subagents` 子树，并允许用 encoded project path 作为 fallback cwd。[E: codex-rs/external-agent-migration/src/detect/sessions/cla.rs:10][E: codex-rs/external-agent-migration/src/detect/sessions/cla.rs:32][E: codex-rs/external-agent-migration/src/detect/sessions/cla.rs:45][E: codex-rs/external-agent-migration/src/detect/sessions/cur.rs:11][E: codex-rs/external-agent-migration/src/detect/sessions/cur.rs:41][E: codex-rs/external-agent-migration/src/detect/sessions/cur.rs:38][E: codex-rs/external-agent-migration/src/detect/sessions/cur.rs:68]

共享 detector 默认只收最近 30 天、最多 50 条候选；RPC 可用 `maxSessionAgeDays` / `maxSessions` 覆盖这两个上限。它用 ledger 的 modified time/content state 跳过未变化的已导入文件。session parser 已拆为 Claude/Cursor record adapters 与共享 content-block helpers：两者都逐行容忍空行和坏 JSON，提取 cwd/messages/content hash；Claude 还提取 custom/AI title 和 MCP attribution ids，Cursor 允许 detector cwd/timestamp fallback。[E: codex-rs/external-agent-migration/src/model.rs:5][E: codex-rs/external-agent-migration/src/model.rs:6][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:940][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:943][E: codex-rs/external-agent-migration/src/detect/sessions/common.rs:16][E: codex-rs/external-agent-migration/src/detect/sessions/common.rs:22][E: codex-rs/external-agent-migration/src/detect/sessions/common.rs:44][E: codex-rs/external-agent-migration/src/detect/sessions/common.rs:52][E: codex-rs/external-agent-migration/src/detect/sessions/common.rs:70][E: codex-rs/external-agent-migration/src/sessions/records_cla.rs:23][E: codex-rs/external-agent-migration/src/sessions/records_cla.rs:46][E: codex-rs/external-agent-migration/src/sessions/records_cla.rs:112][E: codex-rs/external-agent-migration/src/sessions/records_cla.rs:46][E: codex-rs/external-agent-migration/src/sessions/records_cla.rs:145][E: codex-rs/external-agent-migration/src/sessions/records_cla.rs:183][E: codex-rs/external-agent-migration/src/sessions/records_cur.rs:23][E: codex-rs/external-agent-migration/src/sessions/records_cur.rs:42][E: codex-rs/external-agent-migration/src/sessions/records_cur.rs:94][E: codex-rs/external-agent-migration/src/sessions/records_cur.rs:115][E: codex-rs/external-agent-migration/src/sessions/records_cur.rs:131][E: codex-rs/external-agent-migration/src/sessions/records_common.rs:14][E: codex-rs/external-agent-migration/src/sessions/records_common.rs:30][E: codex-rs/app-server/src/external_agent_migration/processor.rs:135][E: codex-rs/app-server/src/external_agent_migration/processor.rs:139][E: codex-rs/app-server/src/external_agent_migration/processor.rs:143]

`prepare_validated_session_import_with_metadata_mode` 先按 `metadata_mode` 加载/解析 session（`Embedded` → Cla 且无 fallback cwd，`MigrationFallback` → Cur 且带 detector cwd），成功后再 `ledger::find_existing_session_import` 去重；cwd 存在性在 loader 末尾用 `cwd.is_dir()` 过滤。[E: codex-rs/external-agent-migration/src/sessions/mod.rs:121][E: codex-rs/external-agent-migration/src/sessions/mod.rs:125][E: codex-rs/external-agent-migration/src/sessions/mod.rs:150][E: codex-rs/external-agent-migration/src/sessions/mod.rs:151][E: codex-rs/external-agent-migration/src/sessions/mod.rs:161]

exporter 把每条 user message 变成 synthetic turn start/user event/response item，assistant message 只在已有 turn 时加入；Claude 的 compact summary（`MessageRole::CompactSummary`）除保留原 user turn 外，还写一个 `RolloutItem::Compacted` checkpoint。末尾追加 `<EXTERNAL SESSION IMPORTED>`、估算 token count 和 turn complete。[E: codex-rs/external-agent-migration/src/sessions/export.rs:96][E: codex-rs/external-agent-migration/src/sessions/export.rs:105][E: codex-rs/external-agent-migration/src/sessions/export.rs:163][E: codex-rs/external-agent-migration/src/sessions/export.rs:140][E: codex-rs/external-agent-migration/src/sessions/export.rs:180][E: codex-rs/external-agent-migration/src/sessions/export.rs:181][E: codex-rs/external-agent-migration/src/sessions/records_cla.rs:178]

`ExternalAgentSessionImporter` 串行化整个 import batch，但 batch 内最多并发 5 个 session；成功后把 source path/hash、thread id、modified time 与 detected connector names 写入 `external_agent_session_imports.json`。单个 session 通过 `ThreadStore::create_thread`、`append_items`、`update_thread_metadata`、`persist_thread`、`shutdown_thread` 落盘，append 失败会 discard 新 thread。[E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:51][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:93][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:131][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:568][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:579][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:585][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:593][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:606][E: codex-rs/app-server/src/external_agent_migration/session_importer.rs:615][E: codex-rs/external-agent-migration/src/sessions/ledger.rs:16]

## 同步、后台任务与 history

processor 先验证 sessions、同步执行普通迁移、必要时刷新 config runtime，然后立即回 `importId`。remote plugins 与 sessions 放进同一个 spawned background task 并并行等待；每类结果发送 progress，最终合并成 completed notification，plugin import 后清 plugins/skills cache。[E: codex-rs/app-server/src/external_agent_migration/processor.rs:216][E: codex-rs/app-server/src/external_agent_migration/processor.rs:219][E: codex-rs/app-server/src/external_agent_migration/processor.rs:222][E: codex-rs/app-server/src/external_agent_migration/processor.rs:227][E: codex-rs/app-server/src/external_agent_migration/processor.rs:278][E: codex-rs/app-server/src/external_agent_migration/processor.rs:337][E: codex-rs/app-server/src/external_agent_migration/processor.rs:345][E: codex-rs/app-server/src/external_agent_migration/processor.rs:346][E: codex-rs/app-server/src/external_agent_migration/processor.rs:348]

`readHistories` 从 state DB 读取 import success/failure records，同时从 session ledger 聚合 connector candidate 与 session count；response 的 `connectors` source 固定为 `RemoteMcpServersConfig`。[E: codex-rs/app-server/src/external_agent_migration/processor.rs:384][E: codex-rs/app-server/src/external_agent_migration/processor.rs:392][E: codex-rs/app-server/src/external_agent_migration/processor.rs:399][E: codex-rs/app-server/src/external_agent_migration/processor.rs:409]

`recordHistory` 不执行 migration，而是记录外部已完成结果；其 payload 已与 runtime import progress result 拆开，使用专门的 history-record type，success 还可附原 session `title`。普通 import 的 success response 同样保留 nullable title，供 histories 展示。[E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1138][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1146][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1161][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1122][E: codex-rs/app-server/src/external_agent_migration/processor.rs:416]

## 拆分判断

当前单节点虽已不只是 CLI 小入口，但它从 `/import`/RPC 一直贯穿 source adapters、file/config migration、memory、session conversion/persistence 与 app-server orchestration，并已完整登记新 crate 的关键 source，因此本轮无需为“未覆盖新增面”再建节点。[I] 若后续 migration source 或独立消费方继续增加，可再拆出 `subsys.config-auth.external-agent-migration`，让本页只保留入口 flow。

## Sources

- `codex-rs/Cargo.toml`
- `codex-rs/external-agent-migration/src/lib.rs`
- `codex-rs/external-agent-migration/src/model.rs`
- `codex-rs/external-agent-migration/src/migration_source.rs`
- `codex-rs/external-agent-migration/src/detect/mod.rs`
- `codex-rs/external-agent-migration/src/detect/sessions/common.rs`
- `codex-rs/external-agent-migration/src/detect/sessions/cla.rs`
- `codex-rs/external-agent-migration/src/detect/sessions/cur.rs`
- `codex-rs/external-agent-migration/src/mcp.rs`
- `codex-rs/external-agent-migration/src/service.rs`
- `codex-rs/external-agent-migration/src/subagents.rs`
- `codex-rs/external-agent-migration/src/memory.rs`
- `codex-rs/external-agent-migration/src/memory_import.rs`
- `codex-rs/external-agent-migration/src/sessions/mod.rs`
- `codex-rs/external-agent-migration/src/sessions/export.rs`
- `codex-rs/external-agent-migration/src/sessions/ledger.rs`
- `codex-rs/external-agent-migration/src/sessions/records_cla.rs`
- `codex-rs/external-agent-migration/src/sessions/records_cur.rs`
- `codex-rs/external-agent-migration/src/sessions/records_common.rs`
- `codex-rs/external-agent-migration/src/sessions/append.rs`
- `codex-rs/app-server/src/external_agent_migration/processor.rs`
- `codex-rs/app-server/src/external_agent_migration/protocol.rs`
- `codex-rs/app-server/src/external_agent_migration/session_importer.rs`
- `codex-rs/tui/src/slash_command.rs`
- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/config.rs`

## 相关

- [CLI 子命令 catalog](subcommands.md)
- [工具与集成命令](../slash-commands/tools-integrations.md)
- [config/account/model/system 方法](../app-server/config-account-methods.md)
- [server notifications: system](../app-server/notifications-system.md)
- [配置加载](../../subsystems/config-auth/config-loading.md)
- [Skills 系统](../../subsystems/config-auth/skills.md)
- [Plugins 系统](../../subsystems/config-auth/plugins.md)
- [MCP client](../../subsystems/mcp/client.md)
