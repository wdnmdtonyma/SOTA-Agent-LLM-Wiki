# UPDATE SCOPE — Codex Wiki（c38deaad74 → f8cc658d46）

> 日期：2026-12-25
>
> **旧 Wiki 基线**：`c38deaad741577294d6fc4769532ec6c3d07dc79`
> **点时快照 target**：`f8cc658d4616a071489aa0d2d67a04b57cb20412`（`Restrict new rollout logs and the session index to their owner on Unix (#70646)`）
> **跨度**：21 commits · 107 files changed（104 modified · 3 added · 0 deleted · 0 renamed）· +2,794 / -691
> 节点模板与证据分级仍以 `conventions.md` 为准。

复现：

```bash
git -C codex fetch origin main
git -C codex rev-list --count c38deaad741577294d6fc4769532ec6c3d07dc79..f8cc658d4616a071489aa0d2d67a04b57cb20412
git -C codex diff --shortstat c38deaad741577294d6fc4769532ec6c3d07dc79 f8cc658d4616a071489aa0d2d67a04b57cb20412
```

## 1. 影响分类与机械 rebase

以基线 185 个节点为总体，按各页 `source:` 与 `[E:]` 引用路径与 diff 相交统计：

| 分类 | 节点数 | 说明 |
|---|---:|---|
| 受影响 | 71 | 含 22 个语义修改节点与仅行号平移 / hunk 抽检节点 |
| 未受影响 | 114 | 引用路径无改动，仅将 frontmatter `updated:` 推进至 `f8cc658d46` |

机械 rebase（`tools/rebase-evidence.mjs c38deaad741577294d6fc4769532ec6c3d07dc79 f8cc658d4616a071489aa0d2d67a04b57cb20412 HEAD --write --safe-only`）：
53 files · 20,725 citations · 575 changed · 20,721 exact · 4 contextual skipped（均在 `subsystems/core/memory.md` 的 `codex-rs/ext/memories/src/extension.rs:86` 与 `:99`，已手工核对修正）· 0 fuzzy · 0 unresolved。

## 2. 计数变化

| 面 | c38deaad74 | f8cc658d46 |
|---|---:|---:|
| workspace members | 177 | 177 |
| `ext/` 目录 | 17 | 17 |
| Features | 266 | 266 |
| Core tools | 39 | 39 |
| `Op` | 34 | 34 |
| `EventMsg` | 88 | 88 |
| Slash 命令 | 68 | 68（顺带修正 `llms.txt` 旧文案 `59 → 68`） |
| ConfigToml 顶层字段 | 109 | 109 |
| CLI 顶层子命令 | 29 | 29 |
| client requests | 200 | 200 |
| server notifications | 90 | **91**（`rpc.notifications-system` 34 → 35；`rpc.notifications-thread` 保持 56） |
| server requests | 10 | 10 |
| RPC 合计 | 300 | **301** |

## 3. 主要代码变化

- **App-server 模型列表变更通知**：新增 `ModelListChanged => "model/list/changed" (v2::ModelListChangedNotification)`（wire 字段 `modelProvider`），由 `CatalogRequestProcessor::model_list` 挂载 `ModelCatalog::watch_model_list` 并监听 `ModelsManager::model_list_updates` / `OpenAiModelsManager.list_updates`；`CatalogState` 记录 `denied_identity`。
- **Plugin 与 MCP**：新增 `PluginSummary.installed_path`；`SelectedRootFileSystemLookup` 与 `ExecutorPluginProvider` / `FileSystems` / `bind_root` 绑定选中根文件系统；`ActivePluginInstallation.version` 与 `PluginsManager::matching_remote_installation`；`NonCuratedCacheRefreshState.pending_notification` / `EffectivePluginsChange.manual_refresh_pending` 与 `effective_plugin_change.rs` 提前返回逻辑；`with_selected_root_file_systems`、`CachedSelectedRoot` 与 `CloudCatalogPreparation` 单 permit `Semaphore`；`McpRuntimeContext::resolve_http_client` 拒绝保留句柄但处于 `Pending`/`Failed` 的禁用 server。
- **Remote MCP stdout 恢复**：新增 `codex-rs/rmcp-client/src/executor_process_transport/oversized_reply.rs`（`OversizedReply`），超过 8 MiB stdout 行时在 128 MiB 预算内折叠嵌套并恢复 top-level 响应信封，回填单请求 `JsonRpcError`。
- **Offline 环境保留、Session 启动持久化与 Rollout 权限**：`DelegatedBinding.inherited_offline`、`Lifecycle::Failed { captured }` 与 `TurnEnvironmentSnapshot::prepare_native_worker` / `LocalAgentControl::ensure_v2_agent_loaded` 保留不可用目标绑定；`SessionStartup::begin_persistence` / `StartupPersistence` 经容量 1 的 `async_channel` 交接 `LiveThreadInitGuard`；`FromThread` 恢复校验；Unix 下新建 rollout 目录 `0o700`、rollout JSONL 与 `session_index.jsonl` `0o600`。
- **Extensions、Skills、Memory、OTel 与 TUI**：`ext/skills` 改用 `codex_utils_string::serialized_json_bytes`、分页按需单次调用 `cursor_fingerprint()`、`SkillTurnMetrics` 从 `turn_store` 拷贝到 `step_store` 并移除 `ActiveSkillTurnMetrics`；`ext/web-search` 直接读取 `Config`（移除 `SearchMcpSettings`）；`ext/memories` V2 使用 `PromptFragment::from_fragment(PromptSlot::DeveloperPolicy, ...)` 且 `ensure_directory` 容忍 `AlreadyExists`；`MetricsClient::is_active()` / `SessionTelemetry::metrics_enabled()` 门控 `capture_step_context_inner` 的 `ExtensionMetrics`；TUI footer 区分 `has_persistent_indicator()`、`hint_area` 与 `has_infinity_prefix()`（`"left"` 替换）。
- 新增 3 个文件：`codex-rs/app-server-protocol/schema/json/v2/ModelListChangedNotification.json`、`codex-rs/app-server-protocol/schema/typescript/v2/ModelListChangedNotification.ts`、`codex-rs/rmcp-client/src/executor_process_transport/oversized_reply.rs`。

## 4. L2 证伪与 L3 修正

4 个独立只读 `research` 子代理对 **33 / 185** 页执行了 L2 源码证伪（全部 **22** 个语义修改节点 + **11** 个行号平移抽检节点：`external-agent-import.md`、`auth-flows.md`、`py-overview.md`、`sdk-architecture.md`、`message-processor.md`、`session-management.md`、`thread-store.md`、`process-lifecycle.md`、`resume-agent-v1.md`、`key-types.md`、`session-tasks.md`），并在 L3 阶段就地修正全部有效问题：

| 批次 | 节点数 | 查出并修正的代表性问题 |
|---|---:|---|
| RPC & Catalog + 6 个平移页 | 14 | `model-catalog.md` `manager.rs`/`catalog.rs` 描述错位、补充 `model_catalog_updates` 引用；`notifications-thread.md` 措辞歧义；`config-account-methods.md` 两处裸 receiver 行号；`notifications-system.md` 补全 `modelProvider` 与广播范围；RPC 计数 200+91+10=301 复核无误 |
| Plugins & MCP | 5 | `transports.md` 3 处收尾分隔符行号、嵌套折叠与 stdout/stderr 清理差异、`resolve_http_client` 漏写 `ready_environments.contains_key(id)`；`hooks.md` `session/mod.rs:2905 → 2901` 与 `effective_plugin_change.rs` 控制流；`client.md` `mcp_executors()` 范围与 `snapshot.rs` 引用；`file-system.md` `:544 → :539`；`plugins.md` 去掉单元测试行号并补全返回类型 |
| Core & Session + 5 个平移页 | 9 | `session-lifecycle.md` 修复 `session.rs`/`startup.rs` 串行条目、精确 `Session::initialize` 与 `FromThread` 条件、消除“见下”；`trace-subagent.md` 收窄 `spawn.rs:601,615` 到 `ensure_v2_agent_loaded`；`key-types.md` `session/mod.rs:681 → 832`；`wait-for-environment.md` 拆分 capture/propagation/preservation 并去重 |
| Ext, OTel & TUI | 5 | `bottom-pane.md` 拆清 `has_persistent_indicator()`、`hint_area` 与 `has_infinity_prefix()`；`skills.md` 修复 `mod.rs:526 → 525` 与“字节数计算”；`extension-system.md` 区分过滤与透传、`capture_step_context_inner` 与补全 `source:`；`memory.md` 与 `telemetry-otel.md` 补齐引用 |

## 5. 验证边界与遗留说明

- 本轮仅对变更处与 33 页抽检范围完成独立 L2 证伪；**未改动段落与未进入抽检的 152 页仍沿用上一轮基线（`1cc7e23612 → c38deaad74`）的验证强度**（该轮只对 30 页做过独立 L2，未改动段落可能仍包含早期同类偏差）。
- 本次未执行 L2b 二次复查；`node tools/reconcile.mjs`（连续两次幂等）与 `node tools/lint.mjs`（0 warning / 0 error）作为 L1 机械门禁通过。
- 未运行任何 Rust / SDK 运行时测试。
- 节点集合保持 185 个 verified，无新增、无退役。改动尚未提交（含父仓 `codex` gitlink）；工作区中与本任务无关的 `opencode` / `pi` 改动未触碰。
