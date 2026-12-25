---
id: subsys.config-auth.hooks
title: Hooks 系统
kind: subsystem
tier: T2
source: [codex-rs/config/src/hook_config.rs, codex-rs/protocol/src/hooks.rs, codex-rs/hooks/src/events/model_request.rs, codex-rs/hooks/src/types.rs, codex-rs/hooks/src/engine/discovery.rs, codex-rs/hooks/src/engine/dispatcher.rs, codex-rs/hooks/src/engine/mod.rs, codex-rs/hooks/src/engine/command_runner.rs, codex-rs/hooks/src/engine/mcp_runner.rs, codex-rs/hooks/src/events/session_end.rs, codex-rs/core-plugins/src/manager.rs, codex-rs/core-plugins/src/loader.rs, codex-rs/core/src/hook_runtime.rs, codex-rs/core/src/tools/registry.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/thread_manager.rs, codex-rs/app-server/src/effective_plugin_change.rs]
symbols: [HooksFile, HookEventsToml, HookHandlerConfig, ClaudeHooksEngine, discover_handlers, PluginsManager::plugin_hooks_for_layer_stack, TargetCuratedMarketplace, run_pre_tool_use_hooks, run_post_tool_use_hooks, run_permission_request_hooks, run_session_end_hooks, run_turn_interrupt_hooks, inspect_pending_input, run_mcp_tool, ThreadManager::refresh_hook_runtimes]
related: [subsys.config-auth.config-loading, subsys.core.tool-system, subsys.core.tool-router, subsys.platform.analytics]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Codex hooks 系统把 hook event/handler schema 放在 `codex_protocol::hooks`(`codex_config::hook_config` 负责文件与 managed requirements 包装并 re-export),由 `codex_hooks::engine` 从 config layers、managed requirements 和 plugin hook sources 发现 command 与 MCP tool handlers,再由 core session/tool runtime 发起 preview/start/completed flow。plugin 生效后 app-server 会 `refresh_hook_runtimes()`。[E: codex-rs/protocol/src/hooks.rs:12][E: codex-rs/config/src/hook_config.rs:5][E: codex-rs/config/src/hook_config.rs:7][E: codex-rs/config/src/hook_config.rs:19][E: codex-rs/hooks/src/engine/discovery.rs:123][E: codex-rs/hooks/src/engine/mod.rs:381][E: codex-rs/hooks/src/engine/mcp_runner.rs:37][E: codex-rs/core/src/hook_runtime.rs:218][E: codex-rs/core/src/thread_manager.rs:1332]

## 能回答的问题

- hooks JSON/TOML 支持哪些 event key 和 handler 类型？
- discovery 如何从 config layer、managed requirements 和 plugin hook sources 收集 hooks？
- hook trust、managed-only policy、disabled states 如何影响 runnable handlers？
- `PreToolUse`、`UserPromptSubmit`、`PermissionRequest`、`PostToolUse`、compact、session/subagent stop、`Interrupt` hooks 在 core 哪里触发？
- command hook 怎样设置 stdin、cwd、shell、timeout 和 env？

## 职责边界

本节点覆盖 hooks config/discovery/dispatch/runtime integration。`codex-rs/hooks/src/types.rs` 中的 `Hook`/`HookPayload`/`HookEvent::AfterAgent` 是 legacy after-agent hook contract；Claude-style lifecycle hooks 的 schema 来自 `codex-rs/protocol/src/hooks.rs`。[E: codex-rs/hooks/src/types.rs:39][E: codex-rs/hooks/src/types.rs:64][E: codex-rs/hooks/src/types.rs:92][E: codex-rs/protocol/src/hooks.rs:12]

工具 plan/spec 门控不在本节点展开；当前工具 ground truth 是 `codex-rs/core/src/tools/spec_plan.rs`，handler dispatch 在 `codex-rs/core/src/tools/registry.rs`。[E: codex-rs/core/src/tools/registry.rs:806]

## 数据模型

`HooksFile` 顶层字段为 optional `description` 和 `hooks: HookEventsToml`；`HooksToml` 则把 hook events flatten 到 TOML 并额外保存 `state` map，用于 per-hook enable/trust state。[E: codex-rs/config/src/hook_config.rs:15][E: codex-rs/config/src/hook_config.rs:17][E: codex-rs/config/src/hook_config.rs:19][E: codex-rs/config/src/hook_config.rs:23][E: codex-rs/config/src/hook_config.rs:25][E: codex-rs/config/src/hook_config.rs:27]

`HookEventsToml` 当前支持 **14** 个 event keys:`PreModelRequest`、`PostModelRequest`、`PreToolUse`、`PermissionRequest`、`PostToolUse`、`PreCompact`、`PostCompact`、`SessionStart`、`SessionEnd`、`UserPromptSubmit`、`SubagentStart`、`SubagentStop`、`Stop`、`Interrupt`。`matcher_groups_mut()` 返回这 14 对。[E: codex-rs/protocol/src/hooks.rs:13][E: codex-rs/protocol/src/hooks.rs:15][E: codex-rs/protocol/src/hooks.rs:17][E: codex-rs/protocol/src/hooks.rs:19][E: codex-rs/protocol/src/hooks.rs:21][E: codex-rs/protocol/src/hooks.rs:23][E: codex-rs/protocol/src/hooks.rs:25][E: codex-rs/protocol/src/hooks.rs:27][E: codex-rs/protocol/src/hooks.rs:29][E: codex-rs/protocol/src/hooks.rs:31][E: codex-rs/protocol/src/hooks.rs:33][E: codex-rs/protocol/src/hooks.rs:35][E: codex-rs/protocol/src/hooks.rs:37][E: codex-rs/protocol/src/hooks.rs:39][E: codex-rs/protocol/src/hooks.rs:121]

每个 `MatcherGroup` 有 optional matcher 和 handler list;`HookHandlerConfig` 可反序列化 `command`、`mcp_tool`、`prompt`、`agent` 四类。discovery 把 command 与 MCP tool 加入 runnable set;prompt/agent handler 产生 unsupported warning。MCP tool 要求非空 `server`/`tool`,且不能用于 `SessionEnd`。[E: codex-rs/protocol/src/hooks.rs:144][E: codex-rs/protocol/src/hooks.rs:155][E: codex-rs/protocol/src/hooks.rs:157][E: codex-rs/protocol/src/hooks.rs:192][E: codex-rs/protocol/src/hooks.rs:229][E: codex-rs/protocol/src/hooks.rs:231][E: codex-rs/hooks/src/engine/discovery.rs:804][E: codex-rs/hooks/src/engine/discovery.rs:815][E: codex-rs/hooks/src/engine/discovery.rs:862]

command 与 MCP handler 支持 `onFailure`(`continue` 默认,或 `block`)、`includeWorkspaceRoots` 和 `additionalContextLimit`。`onFailure: block` 用在 `SessionEnd`、`PreModelRequest`、`PostModelRequest` 或 async command 上会记为加载失败。[E: codex-rs/protocol/src/hooks.rs:170][E: codex-rs/protocol/src/hooks.rs:179][E: codex-rs/protocol/src/hooks.rs:189][E: codex-rs/protocol/src/hooks.rs:237][E: codex-rs/protocol/src/hooks.rs:239][E: codex-rs/hooks/src/engine/discovery.rs:699][E: codex-rs/hooks/src/engine/discovery.rs:702][E: codex-rs/hooks/src/engine/discovery.rs:703][E: codex-rs/hooks/src/engine/discovery.rs:704][E: codex-rs/hooks/src/engine/discovery.rs:705]

## Discovery

1. `ClaudeHooksEngine::new` 在 hooks disabled 且(managed-only 或没有 plugin source)时返回空 handler set;否则加载 generated schemas 并调用 `discover_handlers`。disabled 时只保留 builtin handlers,并清掉普通 hook 的 entries、warnings 和 errors。[E: codex-rs/hooks/src/engine/mod.rs:366][E: codex-rs/hooks/src/engine/mod.rs:367][E: codex-rs/hooks/src/engine/mod.rs:380][E: codex-rs/hooks/src/engine/mod.rs:381][E: codex-rs/hooks/src/engine/mod.rs:392][E: codex-rs/hooks/src/engine/mod.rs:393]
2. `discover_handlers` 先从 `ConfigLayerStack::requirements().managed_hooks` append managed requirement hooks，再遍历 config layers，最后 append plugin hook sources。[E: codex-rs/hooks/src/engine/discovery.rs:123][E: codex-rs/hooks/src/engine/discovery.rs:157][E: codex-rs/hooks/src/engine/discovery.rs:167][E: codex-rs/hooks/src/engine/discovery.rs:242]
3. Config layer traversal 使用 `layers_low_to_high()`；每个 layer 可同时加载 `hooks.json` 和 TOML `[hooks]`，两者同时非空时会记录 warning。[E: codex-rs/hooks/src/engine/discovery.rs:167][E: codex-rs/hooks/src/engine/discovery.rs:188][E: codex-rs/hooks/src/engine/discovery.rs:194][E: codex-rs/hooks/src/engine/discovery.rs:204]
4. `allow_managed_hooks_only` 来自 requirements；policy 不允许的 source 会被跳过，managed hooks 仍可运行。[E: codex-rs/hooks/src/engine/discovery.rs:112][E: codex-rs/hooks/src/engine/discovery.rs:118][E: codex-rs/hooks/src/engine/discovery.rs:148][E: codex-rs/hooks/src/engine/discovery.rs:184]
5. Plugin hook sources 会注入 `PLUGIN_ROOT`/`PLUGIN_DATA` 以及 Claude 兼容 env，然后以 plugin source append。[E: codex-rs/hooks/src/engine/discovery.rs:300][E: codex-rs/hooks/src/engine/discovery.rs:334][E: codex-rs/hooks/src/engine/discovery.rs:336]

Plugin hook discovery 在进入 hooks engine 前还经过 auth-aware marketplace 路由：`PluginsManager::plugin_hooks_for_layer_stack` 调用 `target_curated_marketplace` 按 auth mode 选择 curated target，再以 hooks-only scope 载入并过滤 plugin。`uses_codex_backend` 选 `OpenAiWithRemote`（排除 API curated）；否则选 `OpenAiApi`（排除 OpenAI curated 与 remote global）。`OpenAi` 变体仍排除 API curated 与 remote global。[E: codex-rs/core-plugins/src/manager.rs:1390][E: codex-rs/core-plugins/src/manager.rs:1398][E: codex-rs/core-plugins/src/manager.rs:862][E: codex-rs/core-plugins/src/loader.rs:89][E: codex-rs/core-plugins/src/loader.rs:225][E: codex-rs/core-plugins/src/loader.rs:320][E: codex-rs/core-plugins/src/loader.rs:328]

## Handler 校验与 trust

`load_hooks_json` 只读取存在的 `hooks.json`，parse 失败记录 warning 并返回 None；`load_toml_hooks_from_layer` 从 layer config 的 `hooks` 字段反序列化 `HookEventsToml`，空 hooks 不产生 source。[E: codex-rs/hooks/src/engine/discovery.rs:410][E: codex-rs/hooks/src/engine/discovery.rs:474]

Discovery 会按 event 计算 matcher pattern、validate matcher 并拒绝空 command。普通 event timeout 缺省 600 秒且最小 1 秒；`SessionEnd` 与 `Interrupt` 默认 1 秒、上限 3 秒。`SessionEnd` 可接受 async 配置但当前会 warning 后同步运行；`Interrupt` 不在这条强制同步名单里，配置 `async` 时可以异步跑。[E: codex-rs/hooks/src/engine/discovery.rs:740][E: codex-rs/hooks/src/engine/discovery.rs:753][E: codex-rs/hooks/src/engine/discovery.rs:1082][E: codex-rs/hooks/src/engine/discovery.rs:1095][E: codex-rs/hooks/src/events/session_end.rs:20][E: codex-rs/hooks/src/events/session_end.rs:23]

每个 command 或 MCP tool handler 都会生成 `HookListEntry`；只有 enabled 且 trust status 是 Managed/Trusted，或 source 启用了 bypass hook trust，才会 push 到 runnable `ConfiguredHandler` list。[E: codex-rs/hooks/src/engine/discovery.rs:979][E: codex-rs/hooks/src/engine/discovery.rs:998]

## Core runtime 触发点

`run_pending_session_start_hooks` 对带 subagent hook context 且来源为 `Startup` 或 `Fork` 的会话发 `SubagentStart`;其他 subagent 会话(包括内部 subagent)跳过 start hooks;root 会话发 `SessionStart`。[E: codex-rs/core/src/hook_runtime.rs:139][E: codex-rs/core/src/hook_runtime.rs:149][E: codex-rs/core/src/hook_runtime.rs:152][E: codex-rs/core/src/hook_runtime.rs:153][E: codex-rs/core/src/hook_runtime.rs:156][E: codex-rs/core/src/hook_runtime.rs:162][E: codex-rs/core/src/hook_runtime.rs:166]

`PreModelRequest`/`PostModelRequest` 是观察模型采样尝试的 hooks;同步 MCP post-hook 成功时可以给完成或不完整的响应附加价格。core 经 `run_model_request_hooks` 发出事件并运行。[E: codex-rs/hooks/src/events/model_request.rs:3][E: codex-rs/hooks/src/events/model_request.rs:3][E: codex-rs/hooks/src/events/model_request.rs:22][E: codex-rs/core/src/hook_runtime.rs:1193][E: codex-rs/core/src/hook_runtime.rs:1199][E: codex-rs/core/src/hook_runtime.rs:1200]

`run_pre_tool_use_hooks` 构造 stable `PreToolUseRequest`，发出 started/completed events，记录 additional contexts；如果 outcome 要 block，则返回面向模型的 blocked message。[E: codex-rs/core/src/hook_runtime.rs:218][E: codex-rs/core/src/hook_runtime.rs:243][E: codex-rs/core/src/hook_runtime.rs:260][E: codex-rs/core/src/hook_runtime.rs:263]

`inspect_pending_input` 只对 `TurnInput::UserInput` 构造 `UserPromptSubmitRequest`，先 preview 再运行 `run_user_prompt_submit`，并复用 context-injecting outcome；非用户输入不会触发该 hook。[E: codex-rs/core/src/hook_runtime.rs:776][E: codex-rs/core/src/hook_runtime.rs:783][E: codex-rs/core/src/hook_runtime.rs:815][E: codex-rs/core/src/hook_runtime.rs:820]

`ToolRegistry::dispatch_any_with_state` 所在的 dispatch 路径在 handler 提供 pre payload 时运行 pre hook;被 block 时返回 `PreToolUseError::Blocked`。[E: codex-rs/core/src/tools/registry.rs:806][E: codex-rs/core/src/tools/registry.rs:1270][E: codex-rs/core/src/tools/registry.rs:1275][E: codex-rs/core/src/tools/registry.rs:1291]

`PostToolUse` 只在 tool handler 成功且产生 post payload 时运行；它拿到 handler 已适配过的 stable tool input/response，而不是内部 raw payload。[E: codex-rs/core/src/tools/registry.rs:1232][E: codex-rs/core/src/hook_runtime.rs:374]

Permission request、Stop/SubagentStop、PreCompact/PostCompact hooks 分别有独立 request builders；PermissionRequest 返回 optional decision，compact hooks 可返回 stopped/continue，Stop 会按 root/subagent source 选择 target。[E: codex-rs/core/src/hook_runtime.rs:328][E: codex-rs/core/src/hook_runtime.rs:438][E: codex-rs/core/src/hook_runtime.rs:616][E: codex-rs/core/src/hook_runtime.rs:658]

`run_session_end_hooks` 只运行 root session 的 `SessionEnd`。Thread-spawn 子会话仍由 SubagentStart/SubagentStop 覆盖。[E: codex-rs/core/src/hook_runtime.rs:519][E: codex-rs/core/src/hook_runtime.rs:548]

`run_turn_interrupt_hooks` 同样是 root-only：subagent 直接 return。它在 active turn 已 detach 后复用 last executing step 的 executor hook sources，flush rollout，再跑 `Interrupt`。[E: codex-rs/core/src/hook_runtime.rs:568][E: codex-rs/core/src/hook_runtime.rs:573][E: codex-rs/core/src/hook_runtime.rs:591][E: codex-rs/core/src/hook_runtime.rs:612]

plugin / marketplace / user-config 变更后，当 `!change.hook_trust_only` 时，app-server 先清理 plugins/skills cache 并 `tokio::spawn` 广播 `SkillsChanged`；若 `change.manual_refresh_pending` 为 true，则立刻 `return` 退出整个回调（跳过后台 `invalidate_mcp_runtimes_for`、`refresh_hook_runtimes()` 以及后续 `trust_materialized_plugin_hooks`）；否则异步刷新 MCP 与 hook runtimes。session 用当前 config 重建 `ClaudeHooksEngine`，若 refresh 期间 config 或 disabled plugin 集合已变化,则按当前输入重建;`SessionIsolation::Explicit` 会话不刷新。[E: codex-rs/app-server/src/effective_plugin_change.rs:36][E: codex-rs/app-server/src/effective_plugin_change.rs:37][E: codex-rs/app-server/src/effective_plugin_change.rs:38][E: codex-rs/app-server/src/effective_plugin_change.rs:42][E: codex-rs/app-server/src/effective_plugin_change.rs:44][E: codex-rs/app-server/src/effective_plugin_change.rs:50][E: codex-rs/app-server/src/effective_plugin_change.rs:51][E: codex-rs/app-server/src/effective_plugin_change.rs:62][E: codex-rs/app-server/src/effective_plugin_change.rs:81][E: codex-rs/core/src/thread_manager.rs:1332][E: codex-rs/core/src/session/mod.rs:2872][E: codex-rs/core/src/session/mod.rs:2875][E: codex-rs/core/src/session/mod.rs:2893][E: codex-rs/core/src/session/mod.rs:2901]

## Command 执行

Dispatcher 按 event name 和 matcher input 筛选 handlers；同一个 configured handler 只检查一次，避免 compatibility aliases 对同一 tool call 重复运行同一 hook。command handler 走 `run_command`，MCP tool handler 走 `run_mcp_tool` 并把 `${field.path}` 模板展开成 hook event JSON。[E: codex-rs/hooks/src/engine/dispatcher.rs:36][E: codex-rs/hooks/src/engine/dispatcher.rs:63][E: codex-rs/hooks/src/engine/dispatcher.rs:305][E: codex-rs/hooks/src/engine/dispatcher.rs:321][E: codex-rs/hooks/src/engine/mcp_runner.rs:37][E: codex-rs/hooks/src/engine/mcp_runner.rs:56]

Command runner 使用 configured shell 或默认 shell，设置 cwd、stdin、stdout/stderr pipe、kill_on_drop，并将 hook request JSON 写入 stdin；timeout 会被映射成 `"hook timed out after ..."` error。[E: codex-rs/hooks/src/engine/command_runner.rs:529][E: codex-rs/hooks/src/engine/command_runner.rs:534][E: codex-rs/hooks/src/engine/command_runner.rs:389]

## Gotchas

- `allow_managed_hooks_only` 意味着非 managed source 不会贡献 layer-local hooks；managed requirements 和 plugin sources 走单独路径。[E: codex-rs/hooks/src/engine/discovery.rs:118][E: codex-rs/hooks/src/engine/discovery.rs:157][E: codex-rs/hooks/src/engine/discovery.rs:300]
- `HookHandlerConfig::Prompt` 和 `HookHandlerConfig::Agent` 是 schema 可读类型，但当前 discovery 会跳过并 warning；不能把它们当作 runnable handlers。[E: codex-rs/protocol/src/hooks.rs:229][E: codex-rs/protocol/src/hooks.rs:231][E: codex-rs/hooks/src/engine/discovery.rs:862][E: codex-rs/hooks/src/engine/discovery.rs:872]
- `HookHandlerConfig::McpTool` 是 runnable，但 `SessionEnd` 以及缺少非空 `server`/`tool` 时会被跳过。managed-required source 上的这些失败会记入 `required_load_errors`，足以拒绝 startup。[E: codex-rs/hooks/src/engine/discovery.rs:804][E: codex-rs/hooks/src/engine/discovery.rs:815][E: codex-rs/hooks/src/engine/discovery.rs:87]
- legacy `AfterAgent` hook contract 仍在 `types.rs` 和 `run_legacy_after_agent_hook` 中存在，和 Claude-style lifecycle hook engine 是两条不同路径。[E: codex-rs/hooks/src/types.rs:92][E: codex-rs/hooks/src/types.rs:93][E: codex-rs/core/src/hook_runtime.rs:715]
- 配置里把 `SessionEnd` 标成 async 不会让进程 fire-and-forget；当前实现会 warning 后同步等待。`Interrupt` 不走这条强制同步。[E: codex-rs/hooks/src/engine/discovery.rs:753][E: codex-rs/hooks/src/engine/discovery.rs:1082]

## Sources

- `codex-rs/config/src/hook_config.rs`
- `codex-rs/protocol/src/hooks.rs`
- `codex-rs/hooks/src/events/model_request.rs`
- `codex-rs/hooks/src/types.rs`
- `codex-rs/hooks/src/engine/discovery.rs`
- `codex-rs/hooks/src/engine/dispatcher.rs`
- `codex-rs/hooks/src/engine/mod.rs`
- `codex-rs/hooks/src/engine/command_runner.rs`
- `codex-rs/hooks/src/engine/mcp_runner.rs`
- `codex-rs/hooks/src/events/session_end.rs`
- `codex-rs/core-plugins/src/manager.rs`
- `codex-rs/core-plugins/src/loader.rs`
- `codex-rs/core/src/hook_runtime.rs`
- `codex-rs/core/src/tools/registry.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/app-server/src/effective_plugin_change.rs`

## 相关

- `subsys.config-auth.config-loading`: hooks discovery 依赖 config layer folder 和 disabled layer 语义。
- `subsys.core.tool-system`: tool handler 如何提供 pre/post hook payload。
- `subsys.platform.analytics`: hook runs 产生 events/metrics。
