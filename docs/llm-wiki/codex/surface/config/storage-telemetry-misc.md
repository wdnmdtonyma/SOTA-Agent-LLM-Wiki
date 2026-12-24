---
id: config.storage-telemetry-misc
title: 存储/遥测/杂项设置
kind: config
tier: T1
source: [codex-rs/config/src/config_toml.rs, codex-rs/config/src/types.rs, codex-rs/config/src/project_root_markers.rs]
symbols: [History, UriBasedFileOpener, AnalyticsConfigToml, FeedbackConfigToml, AppsConfigToml, OtelConfigToml, WindowsToml, Notice]
related: [command.config-system, config.ui-tui, config.approval-sandbox, subsys.platform.telemetry-otel, subsys.core.ghost-undo]
evidence: explicit
status: verified
updated: c38deaad74
---

> 存储/遥测/杂项设置 catalog 覆盖 ConfigToml 中 notifications, deprecated js_repl placeholders, history/sqlite/log, file opener, ghost snapshot, project root markers, update checks, analytics/feedback, apps, desktop, OTEL, Windows and notice state。

## 能回答的问题

- history/sqlite/log/debug/file opener 的 top-level fields 是什么？
- 哪些 deprecated js_repl placeholders 仍保留为 schemars skip？
- analytics、feedback、apps、desktop、otel、windows、notice 当前如何声明？
- project_root_markers、ghost_snapshot、update check 和 notify 落在哪个 catalog？

## Catalog 边界

当前 `ConfigToml` 有 **109** 个顶层 `pub` 字段；本节点覆盖其中 **19** 个。8 个 surface/config catalog 节点合计覆盖全部 109 个字段且不重复。[E: codex-rs/config/src/config_toml.rs:177][E: codex-rs/config/src/config_toml.rs:591]

`js_repl_node_path` and `js_repl_node_module_dirs` remain only as deprecated ignored fields with `schemars(skip)`, which keeps config loading explicit without exposing them in schema.[E: codex-rs/config/src/config_toml.rs:370][E: codex-rs/config/src/config_toml.rs:371][E: codex-rs/config/src/config_toml.rs:374][E: codex-rs/config/src/config_toml.rs:375]

## 字段 catalog

| key | Rust type | serde/schema attrs | 字段说明 | Evidence |
|---|---|---|---|---|
| `notify` | `Option<Vec<String>>` | `#[serde(default)]` | Optional external command to spawn for end-user notifications. | [E: codex-rs/config/src/config_toml.rs:258] |
| `thread_unload_delay_secs` | `Option<u64>` | none | app-server 在最后一个 subscriber 离开后等待多少秒卸载 idle thread；默认 60，0 立即卸载，按 thread 在 load 时解析。 | [E: codex-rs/config/src/config_toml.rs:367] |
| `js_repl_node_path` | `Option<AbsolutePathBuf>` | `#[schemars(skip)]` | Deprecated: ignored. | [E: codex-rs/config/src/config_toml.rs:371] |
| `js_repl_node_module_dirs` | `Option<Vec<AbsolutePathBuf>>` | `#[schemars(skip)]` | Deprecated: ignored. | [E: codex-rs/config/src/config_toml.rs:375] |
| `history` | `Option<History>` | `#[serde(default = "default_history")]` | Settings that govern if and what will be written to `~/.codex/history.jsonl`. | [E: codex-rs/config/src/config_toml.rs:386] |
| `rollout_trace` | `Option<RolloutTraceToml>` | none | 本地 rollout trace 的捕获上限：`max_payload_bytes`（默认 64 MiB）与 `max_bytes`（默认 256 MiB）。 | [E: codex-rs/config/src/config_toml.rs:389][E: codex-rs/config/src/config_toml.rs:167][E: codex-rs/config/src/config_toml.rs:169][E: codex-rs/config/src/config_toml.rs:171] |
| `sqlite_home` | `Option<AbsolutePathBuf>` | none | Directory where Codex stores the SQLite state DB. Defaults to `$CODEX_SQLITE_HOME` when set. Otherwise uses `$CODEX_HOME`. | [E: codex-rs/config/src/config_toml.rs:393] |
| `log_dir` | `Option<AbsolutePathBuf>` | none | 日志目录。显式设置时 SQLite logs database 也放到这里并启用 TUI text log；未设置时日志文件用 `$CODEX_HOME/log`，SQLite logs 用 `sqlite_home`。 | [E: codex-rs/config/src/config_toml.rs:400] |
| `file_opener` | `Option<UriBasedFileOpener>` | none | Optional URI-based file opener. If set, citations to files in the model output will be hyperlinked using the specified URI scheme. | [E: codex-rs/config/src/config_toml.rs:404] |
| `ghost_snapshot` | `Option<GhostSnapshotToml>` | `#[serde(default)]` | Compatibility-only settings retained so legacy `ghost_snapshot` config still loads. | [E: codex-rs/config/src/config_toml.rs:545] |
| `project_root_markers` | `Option<Vec<String>>` | `#[serde(default)]` | Markers used to detect the project root when searching parent directories for `.codex` folders. Defaults to [".git"] when unset. | [E: codex-rs/config/src/config_toml.rs:550] |
| `check_for_update_on_startup` | `Option<bool>` | none | When `true`, checks for Codex updates on startup and surfaces update prompts. Set to `false` only if your Codex updates are centrally managed. Defaults to `true`. | [E: codex-rs/config/src/config_toml.rs:555] |
| `analytics` | `Option<AnalyticsConfigToml>` | none | `enabled = false` 时在本机关闭 OpenAI analytics；自定义 OTLP metrics exporter 由 `otel.metrics_exporter` 控制；未设置时默认值取决于 client。 | [E: codex-rs/config/src/config_toml.rs:563] |
| `feedback` | `Option<FeedbackConfigToml>` | none | When `false`, disables feedback collection across Codex product surfaces. Defaults to `true`. | [E: codex-rs/config/src/config_toml.rs:567] |
| `apps` | `Option<AppsConfigToml>` | `#[serde(default)]` | Settings for app-specific controls. | [E: codex-rs/config/src/config_toml.rs:571] |
| `desktop` | `Option<HashMap<String, JsonValue>>` | `#[serde(default)]` | Opaque desktop settings stored alongside the rest of config.toml. | [E: codex-rs/config/src/config_toml.rs:575] |
| `otel` | `Option<OtelConfigToml>` | none | OTEL configuration. | [E: codex-rs/config/src/config_toml.rs:578] |
| `windows` | `Option<WindowsToml>` | `#[serde(default)]` | Windows-specific configuration. | [E: codex-rs/config/src/config_toml.rs:582] |
| `notice` | `Option<Notice>` | none | Collection of in-product notices (different from notifications) See [`crate::types::Notice`] for more details | [E: codex-rs/config/src/config_toml.rs:586] |

## Sources

- `codex-rs/config/src/config_toml.rs`
- `codex-rs/config/src/types.rs`
- `codex-rs/config/src/project_root_markers.rs`

## 相关

- `command.config-system`
- `config.ui-tui`
- `config.approval-sandbox`
- `subsys.platform.telemetry-otel`
- `subsys.core.ghost-undo`
