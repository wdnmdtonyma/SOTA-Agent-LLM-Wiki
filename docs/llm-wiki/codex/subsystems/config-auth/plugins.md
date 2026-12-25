---
id: subsys.config-auth.plugins
title: Plugins 系统
kind: subsystem
tier: T2
source: [codex-rs/plugin-materialization/src/agent_plugin_manifest.rs, codex-rs/plugin-materialization/src/manifest.rs, codex-rs/core-plugins/src/loader.rs, codex-rs/core-plugins/src/manager.rs, codex-rs/core-plugins/src/provider/mod.rs, codex-rs/plugin-materialization/src/store.rs, codex-rs/core-plugins/src/remote/search.rs, codex-rs/plugin-materialization/src/remote_bundle.rs, codex-rs/plugin/src/lib.rs, codex-rs/core-plugin-common/src/plugin_id.rs, codex-rs/plugin/src/load_outcome.rs, codex-rs/utils/plugins/src/plugin_namespace.rs, codex-rs/exec-server-protocol/src/protocol.rs, codex-rs/features/src/lib.rs, codex-rs/ext/skills/src/loader/namespace.rs, codex-rs/hooks/src/engine/discovery.rs, codex-rs/core-plugins/src/executor_provider.rs, codex-rs/core-plugins/src/lib.rs, codex-rs/core-plugins/src/provider/local.rs, codex-rs/core-plugins/src/provider/remote.rs, codex-rs/core-plugins/src/provider/composite.rs, codex-rs/plugin-materialization/src/reconcile.rs, codex-rs/plugin-materialization/src/manifest/manifest_cache.rs]
symbols: [PluginManifest, UriPluginManifest, parse_agent_plugin_manifest_uri, load_plugin_manifest, load_plugin_command_paths, parse_plugin_manifest_uri, PluginId, plugin_namespace_for_skill_path, PluginsManager, search_remote_plugins, validate_remote_plugin_bundle, LoadedPlugin, PluginLoadOutcome, PluginCapabilitySummary]
related: [subsys.config-auth.skills, subsys.config-auth.hooks, subsys.mcp.connectors, config.skills-plugins-features]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Codex plugins 系统用 discoverable plugin manifests 描述 plugin metadata、skills、MCP servers、apps、hooks 和 interface metadata；loader 把 active plugins 汇总为 capability summaries、effective skill roots、MCP servers、apps 与 hook sources。[E: codex-rs/utils/plugins/src/plugin_namespace.rs:38][E: codex-rs/plugin-materialization/src/manifest.rs:39][E: codex-rs/plugin-materialization/src/manifest.rs:51][E: codex-rs/plugin-materialization/src/manifest.rs:53][E: codex-rs/plugin-materialization/src/manifest.rs:55][E: codex-rs/plugin-materialization/src/manifest.rs:57][E: codex-rs/plugin/src/load_outcome.rs:22][E: codex-rs/plugin/src/load_outcome.rs:110][E: codex-rs/plugin/src/load_outcome.rs:121][E: codex-rs/plugin/src/load_outcome.rs:187][E: codex-rs/plugin/src/load_outcome.rs:198][E: codex-rs/plugin/src/load_outcome.rs:216]

## 能回答的问题

- plugin manifest 支持哪些 top-level 和 interface 字段？
- manifest path 为什么必须是 `./...` 且不能包含 `..`？
- plugin id `<plugin>@<marketplace>` 如何解析和校验？
- active/inactive plugin 对 capability summary、skills/MCP/apps/hooks 有什么影响？
- plugin namespace 如何给 plugin skills 加前缀？

## 职责边界

plugins 节点覆盖 manifest parsing、plugin id/namespace、load outcome 和 capability summary。MCP runtime 连接与 connector auth 由 `subsys.mcp.*` 节点覆盖；skills discovery/injection 由 `subsys.config-auth.skills` 覆盖；hooks runtime 由 `subsys.config-auth.hooks` 覆盖。

## Manifest schema

### Agent Plugins root manifest

本地主机 discovery 会先检查 plugin root 的 `plugin.json`；只要 `$schema` 属于 Agent Plugins schema family，它就优先于 nested legacy manifests，随后 supported 1.0 schema 走 Agent Plugins parser。若 regular root file 与 Agent Plugins 无关，才回退 `.codex-plugin/.claude-plugin/.cursor-plugin`；若 root `plugin.json` 是 symlink 或非 regular file，host discovery 直接返回无 manifest。executor provider 与 `PathUri` namespace helper 只遍历 nested legacy paths，不检查 root `plugin.json`。[E: codex-rs/utils/plugins/src/plugin_namespace.rs:7][E: codex-rs/utils/plugins/src/plugin_namespace.rs:22][E: codex-rs/utils/plugins/src/plugin_namespace.rs:38][E: codex-rs/utils/plugins/src/plugin_namespace.rs:41][E: codex-rs/utils/plugins/src/plugin_namespace.rs:48][E: codex-rs/utils/plugins/src/plugin_namespace.rs:58][E: codex-rs/core-plugins/src/executor_provider.rs:350][E: codex-rs/core-plugins/src/executor_provider.rs:359][E: codex-rs/plugin-materialization/src/manifest.rs:150][E: codex-rs/plugin-materialization/src/manifest.rs:153]

root manifest 必须是 JSON object，并声明受支持的 `$schema`；当前 canonical schema 是 `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`。parser 识别 `$schema`、name/version/description/author/homepage/repository/license/keywords/extensions，未知字段只 warning 后忽略。[E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:17][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:28][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:64][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:81][E: codex-rs/utils/plugins/src/plugin_namespace.rs:12]

name 只允许小写 ASCII letters、digits、dot、hyphen，长度不超过 64，首尾必须是 ASCII alphanumeric，且不能出现连续 `--`/`..`；schema 或 name 不合法会使 manifest parse 失败。[E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:221][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:223][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:224][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:225][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:228][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:232][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:236]

兼容映射默认把 Agent Plugin 的 skills 指向 `./skills`、MCP config 指向 `./mcp.json`，并用基础 metadata 构造 Codex interface。`extensions.com.openai` object 可覆盖 apps/hooks/interface；若 manifest 内没有该 extension，则可应用外部 Codex overlay。[E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:161][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:182][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:182][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:197]

这是一条格式兼容入口，不代表 Agent Plugins schema 的所有潜在字段都映射为 Codex capability；parser 的 allow-list 和 `com.openai` overlay 才是当前实现边界。[I]

### Legacy Codex manifest

`RawPluginManifest` 使用 camelCase 反序列化，top-level fields 包含 name、version、description、keywords、skills、mcpServers、apps、hooks 和 interface。[E: codex-rs/plugin-materialization/src/manifest.rs:37][E: codex-rs/plugin-materialization/src/manifest.rs:39][E: codex-rs/plugin-materialization/src/manifest.rs:40][E: codex-rs/plugin-materialization/src/manifest.rs:45][E: codex-rs/plugin-materialization/src/manifest.rs:45][E: codex-rs/plugin-materialization/src/manifest.rs:51][E: codex-rs/plugin-materialization/src/manifest.rs:53][E: codex-rs/plugin-materialization/src/manifest.rs:55][E: codex-rs/plugin-materialization/src/manifest.rs:57]

Interface metadata 包含 display/description/developer/category/capabilities/URLs/defaultPrompt/brand assets/screenshots；defaultPrompt 可以是 string 或 string list，最终最多保留 3 条，每条会 whitespace-normalize 且最多 128 字符。[E: codex-rs/plugin-materialization/src/manifest.rs:68][E: codex-rs/plugin-materialization/src/manifest.rs:70][E: codex-rs/plugin-materialization/src/manifest.rs:70][E: codex-rs/plugin-materialization/src/manifest.rs:78][E: codex-rs/plugin-materialization/src/manifest.rs:84][E: codex-rs/plugin-materialization/src/manifest.rs:95][E: codex-rs/plugin-materialization/src/manifest.rs:110][E: codex-rs/plugin-materialization/src/manifest.rs:461][E: codex-rs/plugin-materialization/src/manifest.rs:506][E: codex-rs/plugin-materialization/src/manifest.rs:511]

`load_plugin_manifest` 通过 `find_plugin_manifest_path` 查找 manifest，读取 JSON 后调用 parser；parse 失败只 warning 并返回 None。[E: codex-rs/plugin-materialization/src/manifest.rs:161][E: codex-rs/plugin-materialization/src/manifest.rs:162][E: codex-rs/plugin-materialization/src/manifest.rs:170][E: codex-rs/plugin-materialization/src/manifest.rs:172][E: codex-rs/plugin-materialization/src/manifest/manifest_cache.rs:59][E: codex-rs/plugin-materialization/src/manifest/manifest_cache.rs:98]

同一 parser 现在公开 `parse_plugin_manifest_uri`，可直接在 `PathUri`/executor filesystem 语境生成 `UriPluginManifest`，host loader 再把 resources map 回 `AbsolutePathBuf`。另有 `load_plugin_command_paths` 的窄读取路径：它只反序列化 top-level `commands`，复用同一 `./...` path validation，而不要求先解析完整 manifest capability surface。[E: codex-rs/plugin-materialization/src/manifest.rs:35][E: codex-rs/plugin-materialization/src/manifest.rs:175][E: codex-rs/plugin-materialization/src/manifest.rs:186][E: codex-rs/plugin-materialization/src/manifest.rs:244][E: codex-rs/plugin-materialization/src/manifest.rs:249]

Parser 会在 manifest name 为空时使用 plugin root 目录名，并把 skills、mcpServers、apps、hooks 解析为 public `PluginManifestPaths`。[E: codex-rs/plugin-materialization/src/manifest.rs:459][E: codex-rs/plugin-materialization/src/manifest.rs:268][E: codex-rs/plugin-materialization/src/manifest.rs:270][E: codex-rs/plugin-materialization/src/manifest.rs:353][E: codex-rs/plugin-materialization/src/manifest.rs:356][E: codex-rs/plugin-materialization/src/manifest.rs:359][E: codex-rs/plugin-materialization/src/manifest.rs:359][E: codex-rs/plugin-materialization/src/manifest.rs:359][E: codex-rs/plugin-materialization/src/manifest.rs:362]

## Path safety

Manifest path fields are resolved by `resolve_manifest_path`: path must be non-empty, start with `./`, not be exactly `./`, must not contain `..`, and must not be absolute/rooted before it is joined with plugin root; the joined path must still start with the plugin root.[E: codex-rs/plugin-materialization/src/manifest.rs:577][E: codex-rs/plugin-materialization/src/manifest.rs:585][E: codex-rs/plugin-materialization/src/manifest.rs:589][E: codex-rs/plugin-materialization/src/manifest.rs:593][E: codex-rs/plugin-materialization/src/manifest.rs:598][E: codex-rs/plugin-materialization/src/manifest.rs:607][E: codex-rs/plugin-materialization/src/manifest.rs:612][E: codex-rs/plugin-materialization/src/manifest.rs:620][E: codex-rs/plugin-materialization/src/manifest.rs:627]

这条规则是相对路径校验和 `PathUri::join`，不是 canonical symlink sandbox；函数最后返回的是 joined `PathUri`。[E: codex-rs/plugin-materialization/src/manifest.rs:620][E: codex-rs/plugin-materialization/src/manifest.rs:627][E: codex-rs/plugin-materialization/src/manifest.rs:631]

`hooks` manifest field 可声明单路径、路径列表、inline `HooksFile` 或 inline list；path 形态仍走同一 `resolve_manifest_path`。[E: codex-rs/plugin-materialization/src/manifest.rs:131][E: codex-rs/plugin-materialization/src/manifest.rs:139][E: codex-rs/plugin-materialization/src/manifest.rs:134][E: codex-rs/plugin-materialization/src/manifest.rs:136][E: codex-rs/plugin-materialization/src/manifest.rs:376][E: codex-rs/plugin-materialization/src/manifest.rs:381][E: codex-rs/plugin-materialization/src/manifest.rs:395]

## Identity 与 namespace

`PluginId` 定义在 `core-plugin-common`；`codex-rs/plugin/src/lib.rs` 再 `pub use`。它保存 plugin_name 和 marketplace_name；`parse` 只接受 `<plugin>@<marketplace>`，`as_key` 输出相同 key 形态。[E: codex-rs/core-plugin-common/src/plugin_id.rs:10][E: codex-rs/core-plugin-common/src/plugin_id.rs:11][E: codex-rs/core-plugin-common/src/plugin_id.rs:12][E: codex-rs/core-plugin-common/src/plugin_id.rs:26][E: codex-rs/core-plugin-common/src/plugin_id.rs:45][E: codex-rs/plugin/src/lib.rs:10][E: codex-rs/plugin/src/lib.rs:21]

`PluginId::new` 对两个 segment 使用同一 validator，但允许集按 `kind` 分叉：plugin name 可用 ASCII letters/digits、dot、underscore、hyphen，dot 不能位于首尾、不能连续，`.`/`..` 也被拒绝；marketplace name 不允许 dot，只接受 letters/digits、underscore、hyphen。两个 segment 都不能为空。[E: codex-rs/core-plugin-common/src/plugin_id.rs:16][E: codex-rs/core-plugin-common/src/plugin_id.rs:17][E: codex-rs/core-plugin-common/src/plugin_id.rs:18][E: codex-rs/core-plugin-common/src/plugin_id.rs:52][E: codex-rs/core-plugin-common/src/plugin_id.rs:55][E: codex-rs/core-plugin-common/src/plugin_id.rs:56][E: codex-rs/core-plugin-common/src/plugin_id.rs:59][E: codex-rs/core-plugin-common/src/plugin_id.rs:67][E: codex-rs/core-plugin-common/src/plugin_id.rs:69][E: codex-rs/core-plugin-common/src/plugin_id.rs:72]

legacy manifest path 列表仍按 `.codex-plugin/plugin.json`、`.claude-plugin/plugin.json`、`.cursor-plugin/plugin.json` 排序；但本地 `find_plugin_manifest_path` 先执行上述 root portable-manifest 检查。namespace helper 仍可沿 ancestor manifests 读取 name。[E: codex-rs/exec-server-protocol/src/protocol.rs:70][E: codex-rs/exec-server-protocol/src/protocol.rs:73][E: codex-rs/utils/plugins/src/plugin_namespace.rs:38][E: codex-rs/utils/plugins/src/plugin_namespace.rs:58]

## Load outcome 与 capabilities

`LoadedPlugin` 记录 config_name、manifest_name、plugin_namespace、description、root、enabled、skill roots、disabled skill paths、MCP servers、apps、hook sources、hook load warnings 和 error；`is_active()` 要求 enabled 且 error 为 None。[E: codex-rs/plugin/src/load_outcome.rs:22][E: codex-rs/plugin/src/load_outcome.rs:23][E: codex-rs/plugin/src/load_outcome.rs:26][E: codex-rs/plugin/src/load_outcome.rs:29][E: codex-rs/plugin/src/load_outcome.rs:30][E: codex-rs/plugin/src/load_outcome.rs:33][E: codex-rs/plugin/src/load_outcome.rs:34][E: codex-rs/plugin/src/load_outcome.rs:35][E: codex-rs/plugin/src/load_outcome.rs:36][E: codex-rs/plugin/src/load_outcome.rs:41]

Capability summary 只为 active plugin 生成；summary 包含 config_name、display name、prompt-safe description、has_skills、sorted MCP server names 和 app connector ids。没有 skills/MCP/apps 的 active plugin 也不会生成 summary。[E: codex-rs/plugin/src/load_outcome.rs:50][E: codex-rs/plugin/src/load_outcome.rs:51][E: codex-rs/plugin/src/load_outcome.rs:57][E: codex-rs/plugin/src/load_outcome.rs:59][E: codex-rs/plugin/src/load_outcome.rs:63][E: codex-rs/plugin/src/load_outcome.rs:63][E: codex-rs/plugin/src/load_outcome.rs:65][E: codex-rs/plugin/src/load_outcome.rs:66][E: codex-rs/plugin/src/load_outcome.rs:69]

`PluginLoadOutcome::from_plugins` 保存原始 plugins list 并派生 capability summaries；effective skill roots、plugin skill roots、MCP servers、apps 和 plugin hook sources 都只来自 active plugins。[E: codex-rs/plugin/src/load_outcome.rs:95][E: codex-rs/plugin/src/load_outcome.rs:110][E: codex-rs/plugin/src/load_outcome.rs:111][E: codex-rs/plugin/src/load_outcome.rs:121][E: codex-rs/plugin/src/load_outcome.rs:123][E: codex-rs/plugin/src/load_outcome.rs:159][E: codex-rs/plugin/src/load_outcome.rs:163][E: codex-rs/plugin/src/load_outcome.rs:187][E: codex-rs/plugin/src/load_outcome.rs:187][E: codex-rs/plugin/src/load_outcome.rs:198][E: codex-rs/plugin/src/load_outcome.rs:207][E: codex-rs/plugin/src/load_outcome.rs:216][E: codex-rs/plugin/src/load_outcome.rs:220]

Plugin description 会 whitespace-normalize 并截断到 1024 chars，以适合 model-facing capability summary。[E: codex-rs/plugin/src/load_outcome.rs:18][E: codex-rs/plugin/src/load_outcome.rs:76][E: codex-rs/plugin/src/load_outcome.rs:78][E: codex-rs/plugin/src/load_outcome.rs:86]

## Crate 边界与 provider

Manifest 解析、plugin store 和远程 bundle 处理已抽到 `codex-plugin-materialization` crate,`codex-core-plugins` 只 re-export `manifest`、`remote_bundle`、`store`。[E: codex-rs/core-plugins/src/lib.rs:16][E: codex-rs/core-plugins/src/lib.rs:31][E: codex-rs/core-plugins/src/lib.rs:38]

插件发现经可注入的 `PluginProvider` trait,实现包括 local marketplace、remote marketplace 和组合二者的 composite provider。[E: codex-rs/core-plugins/src/provider/mod.rs:71][E: codex-rs/core-plugins/src/provider/local.rs:36][E: codex-rs/core-plugins/src/provider/remote.rs:20][E: codex-rs/core-plugins/src/provider/composite.rs:60] `ExecutorPluginProvider<'a>` 封装 `FileSystems<'a>`（`Registry(Arc<EnvironmentManager>)`、`Selected(SelectedRootFileSystemLookup<'a>)`、`Bound(&'a SelectedCapabilityRoot, Arc<dyn ExecutorFileSystem>)`），提供 `for_selected_roots` 与 `bind_root` 返回 `Result<(ExecutorPluginProvider<'r>, EnvironmentAccessKey), ExecutorPluginProviderError>`，确保读取和缓存键绑定同一 filesystem。[E: codex-rs/core-plugins/src/executor_provider.rs:94][E: codex-rs/core-plugins/src/executor_provider.rs:97][E: codex-rs/core-plugins/src/executor_provider.rs:143][E: codex-rs/core-plugins/src/executor_provider.rs:148] 远程安装插件另有两阶段的 reconcile 流程(`PreparedReconcile`)；`ActivePluginInstallation` 显式携带 `version`，`PluginsManager::matching_remote_installation`（替代旧 `local_remote_plugin_version`）返回校验过 remote identity 与 manifest 路径存在的安装信息。[E: codex-rs/plugin-materialization/src/reconcile.rs:92][E: codex-rs/plugin-materialization/src/reconcile.rs:213][E: codex-rs/plugin-materialization/src/store.rs:61][E: codex-rs/core-plugins/src/manager.rs:902]

后台 non-curated plugin cache 刷新现在在 `NonCuratedCacheRefreshState` 里保留 `pending_notification`：仅在 `outcome.cache_changed` 时发出 `EffectivePluginsChange`，并设置 `manual_refresh_pending = !self.non_curated_cache_refresh_completion.is_closed()`，避免和正在等待手动刷新完成并统一刷 runtime 的调用方重复触发。[E: codex-rs/core-plugins/src/manager.rs:301][E: codex-rs/core-plugins/src/manager.rs:539][E: codex-rs/core-plugins/src/manager.rs:4128][E: codex-rs/core-plugins/src/manager.rs:4133][E: codex-rs/core-plugins/src/manager.rs:4136]

## Remote catalog 与 portable bundle

`remote_plugin` 已是 stable、default-on feature；ChatGPT backend auth 可启用 PS-backed global catalog，而其它 auth/provider 继续使用 local curated repository。`target_curated_marketplace` 用 auth mode 选择 `OpenAiWithRemote` 或 `OpenAiApi`；`PluginLoadCacheKey` 另含 `remote_global_catalog_active` 与可选 `auth_identity`。[E: codex-rs/features/src/lib.rs:2515][E: codex-rs/features/src/lib.rs:2519][E: codex-rs/core-plugins/src/manager.rs:830][E: codex-rs/core-plugins/src/manager.rs:831][E: codex-rs/core-plugins/src/manager.rs:862][E: codex-rs/core-plugins/src/manager.rs:864]

`search_remote_plugins` 直接请求 `/ps/plugins/search`，支持 query/scope/limit/page token，并刻意不读写 remote catalog cache；错误/telemetry 使用不含 query 与 page token 的 URL，搜索结果因不 join installed endpoint而统一标为未安装。[E: codex-rs/core-plugins/src/remote/search.rs:37][E: codex-rs/core-plugins/src/remote/search.rs:44][E: codex-rs/core-plugins/src/remote/search.rs:48][E: codex-rs/core-plugins/src/remote/search.rs:52]

远程 bundle 安装代码位于 `codex-plugin-materialization` crate:先校验 remote plugin id 长度、plugin id、release version 与下载 URL(只接受 HTTPS,测试开关下另允许 loopback HTTP);download 最大 100 MiB、解压最大 512 MiB。解压到 staging 后用同一 manifest parser 验证 name,再 rename 到目标目录。只有 remote global marketplace 的 bundle 会改写 manifest version / app manifest。[E: codex-rs/plugin-materialization/src/remote_bundle.rs:251][E: codex-rs/plugin-materialization/src/remote_bundle.rs:260][E: codex-rs/plugin-materialization/src/remote_bundle.rs:265][E: codex-rs/plugin-materialization/src/remote_bundle.rs:277][E: codex-rs/plugin-materialization/src/remote_bundle.rs:338][E: codex-rs/plugin-materialization/src/remote_bundle.rs:339][E: codex-rs/plugin-materialization/src/remote_bundle.rs:54][E: codex-rs/plugin-materialization/src/remote_bundle.rs:56][E: codex-rs/plugin-materialization/src/remote_bundle.rs:693][E: codex-rs/plugin-materialization/src/remote_bundle.rs:698][E: codex-rs/plugin-materialization/src/remote_bundle.rs:706][E: codex-rs/plugin-materialization/src/remote_bundle.rs:720][E: codex-rs/plugin-materialization/src/remote_bundle.rs:724]

Auth-selected marketplace eligibility applies to hooks-only loading too：loader removes curated variants that do not match the selected target before it exports active hook sources/warnings, preventing an API-auth runtime from accidentally executing ChatGPT/remote curated hooks and vice versa。[E: codex-rs/core-plugins/src/loader.rs:226][E: codex-rs/core-plugins/src/loader.rs:231][E: codex-rs/core-plugins/src/loader.rs:243][E: codex-rs/core-plugins/src/loader.rs:321][E: codex-rs/core-plugins/src/loader.rs:328]

## Gotchas

- inactive plugin 仍保留在 `PluginLoadOutcome::plugins()` 中，但不会贡献 capability summary、effective skill roots、MCP servers、apps 或 hook sources。[E: codex-rs/plugin/src/load_outcome.rs:95][E: codex-rs/plugin/src/load_outcome.rs:231][E: codex-rs/plugin/src/load_outcome.rs:236][E: codex-rs/plugin/src/load_outcome.rs:51][E: codex-rs/plugin/src/load_outcome.rs:123][E: codex-rs/plugin/src/load_outcome.rs:198][E: codex-rs/plugin/src/load_outcome.rs:216]
- root `plugin.json` 只有声明 Agent Plugins schema family 才会优先；普通无关 `plugin.json` 不会遮蔽 legacy manifest。声明未来 Agent Plugins schema 会被选中但随后因 unsupported schema parse 失败，这是显式 fail-closed 行为。[E: codex-rs/utils/plugins/src/plugin_namespace.rs:22][E: codex-rs/utils/plugins/src/plugin_namespace.rs:29][E: codex-rs/utils/plugins/src/plugin_namespace.rs:31][E: codex-rs/utils/plugins/src/plugin_namespace.rs:48][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:64][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:81]
- Manifest paths 的 `./...` 规则不能被解释为 symlink-resolved sandbox；它只是相对路径校验、`PathUri::join` 和 prefix check。[E: codex-rs/plugin-materialization/src/manifest.rs:585][E: codex-rs/plugin-materialization/src/manifest.rs:620][E: codex-rs/plugin-materialization/src/manifest.rs:627]
- Plugin hooks 是 manifest surface 与 `PluginHookSource` load outcome surface；真正是否运行还受 hooks engine trust/policy 控制。[E: codex-rs/plugin-materialization/src/manifest.rs:57][E: codex-rs/plugin/src/load_outcome.rs:35][E: codex-rs/hooks/src/engine/discovery.rs:211]

## Sources

- `codex-rs/plugin-materialization/src/agent_plugin_manifest.rs`
- `codex-rs/plugin-materialization/src/manifest.rs`
- `codex-rs/core-plugins/src/loader.rs`
- `codex-rs/core-plugins/src/manager.rs`
- `codex-rs/core-plugins/src/provider/mod.rs`
- `codex-rs/plugin-materialization/src/store.rs`
- `codex-rs/core-plugins/src/remote/search.rs`
- `codex-rs/plugin-materialization/src/remote_bundle.rs`
- `codex-rs/plugin/src/lib.rs`
- `codex-rs/core-plugin-common/src/plugin_id.rs`
- `codex-rs/plugin/src/load_outcome.rs`
- `codex-rs/utils/plugins/src/plugin_namespace.rs`
- `codex-rs/exec-server-protocol/src/protocol.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/ext/skills/src/loader/namespace.rs`
- `codex-rs/hooks/src/engine/discovery.rs`
- `codex-rs/core-plugins/src/executor_provider.rs`
- `codex-rs/core-plugins/src/lib.rs`
- `codex-rs/core-plugins/src/provider/local.rs`
- `codex-rs/core-plugins/src/provider/remote.rs`
- `codex-rs/core-plugins/src/provider/composite.rs`
- `codex-rs/plugin-materialization/src/reconcile.rs`
- `codex-rs/plugin-materialization/src/manifest/manifest_cache.rs`

## 相关

- `subsys.config-auth.skills`: plugins 贡献的 skill roots 如何被发现与 namespace 化。
- `subsys.config-auth.hooks`: plugin hook sources 如何进入 hooks engine。
- `subsys.mcp.connectors`: plugin apps/connectors 和 MCP runtime 连接面。
