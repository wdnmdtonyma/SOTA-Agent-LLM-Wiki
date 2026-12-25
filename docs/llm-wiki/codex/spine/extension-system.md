---
id: spine.extension-system
title: Ext 扩展插件系统
kind: flow
tier: T0
source: [codex-rs/Cargo.toml, codex-rs/ext/multi-env-copy-file/src/tool.rs, codex-rs/ext/multi-env-copy-file/src/extension.rs, codex-rs/features/src/lib.rs, codex-rs/ext/guardian-v3/src/lib.rs, codex-rs/message-board/src/tools/selection.rs, codex-rs/agent-message-board-host/src/lib.rs, codex-rs/plugin-materialization/src/manifest.rs, codex-rs/ext/connectors/src/lib.rs, codex-rs/ext/extension-api/src/lib.rs, codex-rs/ext/extension-api/src/capabilities/metrics.rs, codex-rs/ext/extension-api/src/contributors.rs, codex-rs/ext/extension-api/src/contributors/mcp.rs, codex-rs/ext/extension-api/src/contributors/prompt.rs, codex-rs/ext/extension-api/src/registry.rs, codex-rs/ext/extension-api/src/user_instructions.rs, codex-rs/ext/git-attribution/src/lib.rs, codex-rs/ext/git-attribution/src/policy.rs, codex-rs/ext/git-attribution/src/world_state.rs, codex-rs/ext/items/src/lib.rs, codex-rs/core/src/session/extension_metrics.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/session/turn.rs, codex-rs/core/src/tools/handlers/extension_tools.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/utils/plugins/src/plugin_namespace.rs, codex-rs/app-server/src/extensions.rs, codex-rs/ext/goal/src/lib.rs, codex-rs/ext/goal/src/extension.rs, codex-rs/ext/guardian-reviewer/src/lib.rs, codex-rs/ext/guardian-v2/src/lib.rs, codex-rs/ext/guardian-v2/src/async_scorer/approval.rs, codex-rs/ext/guardian-v2/src/async_scorer/extension.rs, codex-rs/ext/guardian-v2/src/async_scorer/transcript.rs, codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs, codex-rs/guardian-context/src/lib.rs, codex-rs/ext/history-notes/src/lib.rs, codex-rs/ext/history-notes/src/extension.rs, codex-rs/ext/history-notes/src/tools.rs, codex-rs/ext/guardian-v2/Cargo.toml, codex-rs/exec-server-protocol/src/protocol.rs, codex-rs/ext/image-generation/src/lib.rs, codex-rs/ext/image-generation/src/extension.rs, codex-rs/ext/mcp/src/lib.rs, codex-rs/ext/memories/src/lib.rs, codex-rs/ext/memories/src/extension.rs, codex-rs/ext/queue/src/lib.rs, codex-rs/ext/skills/src/lib.rs, codex-rs/ext/skills/src/extension.rs, codex-rs/ext/skills/src/render.rs, codex-rs/ext/skills/src/render_observability.rs, codex-rs/ext/skills/src/tools/mod.rs, codex-rs/ext/skills/src/tools/list.rs, codex-rs/ext/skills/src/tools/read.rs, codex-rs/ext/skills/src/provider/executor.rs, codex-rs/ext/skills/src/provider/host.rs, codex-rs/ext/agent-message-board/src/lib.rs, codex-rs/ext/web-search/src/lib.rs, codex-rs/ext/web-search/src/extension.rs, codex-rs/ext/web-search/src/history.rs, codex-rs/cli/src/main.rs, codex-rs/ext/connectors/src/plugin_app.rs, codex-rs/ext/mcp/src/plugin_contributor.rs]
symbols: [ExtensionRegistry, ExtensionRegistryBuilder, McpServerContributor, ThreadLifecycleContributor, TurnInputContributor, ToolContributor, PromptFragment, UserInstructionsProvider, extension_tool_executors, ExtensionToolAdapter, append_extension_tool_executors, thread_extensions]
related: [spine.tool-call-anatomy, subsys.core.tool-router, tool.web-search, tool.image-generation, subsys.core.memory, subsys.mcp.client, subsys.config-auth.skills, command.session-thread]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `ext/` 扩展插件系统用 `ExtensionRegistry<C>` 收集 typed contributor，host 安装扩展后，contributor 可以向 Codex core 注入 MCP server、线程/turn 生命周期钩子、turn 输入、prompt 片段、approval review 和 model-visible native tools；用户指令另由 `UserInstructionsProvider` trait 表示，不是 registry 字段。[E: codex-rs/ext/extension-api/src/registry.rs:178][E: codex-rs/ext/extension-api/src/registry.rs:189][E: codex-rs/ext/extension-api/src/contributors.rs:95][E: codex-rs/ext/extension-api/src/contributors.rs:182][E: codex-rs/ext/extension-api/src/contributors.rs:347][E: codex-rs/ext/extension-api/src/contributors.rs:449][E: codex-rs/ext/extension-api/src/contributors.rs:566][E: codex-rs/ext/extension-api/src/contributors/prompt.rs:19][E: codex-rs/ext/extension-api/src/user_instructions.rs:67]

这里的 Rust `ext/` contributor registry 与用户可安装 plugin manifest 是两个层次。本地主机的 `find_plugin_manifest_path` 才会先检查 plugin root `plugin.json`：regular file 且 schema 不是 `Unrelated` 时选 root；root `plugin.json` 是 symlink 或非 regular file 时直接返回无 manifest；否则回退 `.codex-plugin/.claude-plugin/.cursor-plugin`。executor/`PathUri` discovery 则只遍历这三条 nested legacy paths，不检查 root manifest。portable manifest 能贡献 skills/MCP/apps/hooks 等资源，但不会动态装载新的 Rust contributor crate。[E: codex-rs/utils/plugins/src/plugin_namespace.rs:38][E: codex-rs/utils/plugins/src/plugin_namespace.rs:41][E: codex-rs/utils/plugins/src/plugin_namespace.rs:48][E: codex-rs/utils/plugins/src/plugin_namespace.rs:58][E: codex-rs/exec-server-protocol/src/protocol.rs:70][E: codex-rs/plugin-materialization/src/manifest.rs:176]

## 能回答的问题

- `ExtensionRegistry<C>` 和 `ExtensionRegistryBuilder<C>` 当前保存哪些 contributor？
- 扩展怎样把 native tools 汇入 core `ToolRegistry`？
- 哪些 contributor trait 对应 MCP server、thread lifecycle、turn input、tools、prompt fragments，用户指令 provider 又是什么？
- app-server 当前安装了哪些 ext 子 crate？
- 17 个 `ext/` workspace crate 分别负责什么？

```mermaid
flowchart TD
    HOST["app-server::thread_extensions"] --> BUILDER["ExtensionRegistryBuilder<Config>"]
    BUILDER --> INSTALL["ext crate install functions"]
    INSTALL --> REGISTRY["ExtensionRegistry<Config>"]
    REGISTRY --> MCP["McpServerContributor"]
    REGISTRY --> LIFE["ThreadLifecycleContributor"]
    REGISTRY --> TURNINPUT["TurnInputContributor"]
    REGISTRY --> PROMPT["ContextContributor -> PromptFragment"]
    REGISTRY --> TOOLS["ToolContributor"]
    REGISTRY --> REVIEW["ApprovalReviewContributor"]
    TOOLS --> EXECUTORS["spec_plan::extension_tool_executors"]
    EXECUTORS --> PLAN["spec_plan::append_extension_tool_executors"]
    PLAN --> ADAPTER["ExtensionToolAdapter"]
    ADAPTER --> CORE["PlannedTools / ToolRegistry"]
```

## Registry 与 contributor 面

`ExtensionRegistryBuilder<C>` 是安装期容器，内部直接持有一个 `ExtensionRegistry<C>`。registry 保存 event sink、turn-start admission、context-only input source、host tool policy，以及 thread/turn lifecycle、config、token usage、skill invocation、approval review、context、MCP server、turn input、tool、tool lifecycle、model request、message observer、turn item contributors。[E: codex-rs/ext/extension-api/src/registry.rs:23][E: codex-rs/ext/extension-api/src/registry.rs:24][E: codex-rs/ext/extension-api/src/registry.rs:178][E: codex-rs/ext/extension-api/src/registry.rs:180][E: codex-rs/ext/extension-api/src/registry.rs:181][E: codex-rs/ext/extension-api/src/registry.rs:182][E: codex-rs/ext/extension-api/src/registry.rs:183][E: codex-rs/ext/extension-api/src/registry.rs:184][E: codex-rs/ext/extension-api/src/registry.rs:185][E: codex-rs/ext/extension-api/src/registry.rs:186][E: codex-rs/ext/extension-api/src/registry.rs:187][E: codex-rs/ext/extension-api/src/registry.rs:188][E: codex-rs/ext/extension-api/src/registry.rs:189][E: codex-rs/ext/extension-api/src/registry.rs:190][E: codex-rs/ext/extension-api/src/registry.rs:191][E: codex-rs/ext/extension-api/src/registry.rs:192][E: codex-rs/ext/extension-api/src/registry.rs:193][E: codex-rs/ext/extension-api/src/registry.rs:194][E: codex-rs/ext/extension-api/src/registry.rs:195][E: codex-rs/ext/extension-api/src/registry.rs:196]

`ExtensionRegistry<C>` 是 runtime 读取面，提供 `mcp_server_contributors()`、`turn_input_contributors()`、`tool_contributors()` 等 slice getters；core 不需要知道具体扩展类型，只消费这些 trait object。[E: codex-rs/ext/extension-api/src/registry.rs:308][E: codex-rs/ext/extension-api/src/registry.rs:313][E: codex-rs/ext/extension-api/src/registry.rs:318]

| Contributor / 类型 | 定义处 | 注入语义 |
|---|---|---|
| `McpServerContributor<C>` | `contributors.rs` | contributor 提供 stable `id()` 并基于 `McpServerContributionContext`（可经 `with_selected_root_file_systems` 绑定已选中根的 filesystem lookup）返回 `Vec<McpServerContribution>`，用于由 host config 解析 runtime MCP server。[E: codex-rs/ext/extension-api/src/contributors.rs:95][E: codex-rs/ext/extension-api/src/contributors.rs:97][E: codex-rs/ext/extension-api/src/contributors.rs:99][E: codex-rs/ext/extension-api/src/contributors/mcp.rs:190] |
| `ThreadLifecycleContributor<C>` | `contributors.rs` | contributor 可实现 `on_thread_start/ready/resume/idle/stop`，host 在 thread-scoped store 建好或 runtime 复原/空闲/停止时调用。[E: codex-rs/ext/extension-api/src/contributors.rs:182][E: codex-rs/ext/extension-api/src/contributors.rs:184][E: codex-rs/ext/extension-api/src/contributors.rs:192][E: codex-rs/ext/extension-api/src/contributors.rs:200][E: codex-rs/ext/extension-api/src/contributors.rs:225][E: codex-rs/ext/extension-api/src/contributors.rs:234] |
| `TurnInputContributor` | `contributors.rs` | contributor 为一次 submitted turn 返回 `Vec<Box<dyn ContextualUserFragment + Send>>`，并接收 session/thread/turn extension stores。[E: codex-rs/ext/extension-api/src/contributors.rs:347][E: codex-rs/ext/extension-api/src/contributors.rs:350] |
| `ToolContributor` | `contributors.rs` | contributor 从 session/thread stores 生成 `Vec<Arc<dyn ToolExecutor<ToolCall>>>`，并可提供 step-scoped `tools_for_step`；这是扩展 native tools 进入 core 的入口。[E: codex-rs/ext/extension-api/src/contributors.rs:449][E: codex-rs/ext/extension-api/src/contributors.rs:463][E: codex-rs/ext/extension-api/src/contributors.rs:472] |
| `ApprovalReviewContributor` | `contributors.rs` | contributor 实现 `decide`；registry 按安装顺序取第一个 `Some(...)`。Guardian V2 的 `async_scorer` `GuardianApprovalReviewer` 是当前实现。[E: codex-rs/ext/extension-api/src/contributors.rs:566][E: codex-rs/ext/extension-api/src/registry.rs:290][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:36] |
| `PromptFragment` | `contributors/prompt.rs` | prompt fragment 保存 `PromptSlot`（developer policy、developer capabilities、context window）和 model-visible content；另有 developer policy / capability 两个便捷 factory。[E: codex-rs/ext/extension-api/src/contributors/prompt.rs:11][E: codex-rs/ext/extension-api/src/contributors/prompt.rs:19][E: codex-rs/ext/extension-api/src/contributors/prompt.rs:60][E: codex-rs/ext/extension-api/src/contributors/prompt.rs:65] |
| `UserInstructionsProvider` | `user_instructions.rs` | provider 加载跨 root thread 共享的 global user instructions（core 在启动时以及捕获 model-request context 时读取），返回 instructions 或 recoverable warnings。[E: codex-rs/ext/extension-api/src/user_instructions.rs:23][E: codex-rs/ext/extension-api/src/user_instructions.rs:67][E: codex-rs/ext/extension-api/src/user_instructions.rs:69] |

## ToolContributor 到 core registry

扩展工具不是在 planner 里直接构造具体工具；`spec_plan::extension_tool_executors(session, step_store)` 从 `session.services.extensions.tool_contributors()` 读取所有 `ToolContributor`，对每个 contributor 调 step-scoped `tools_for_step(...)`，产出 extension executors。[E: codex-rs/core/src/tools/spec_plan.rs:542][E: codex-rs/core/src/tools/spec_plan.rs:545][E: codex-rs/core/src/tools/spec_plan.rs:535]

planner 在同一个 registry 上依次注册 core tool sources、MCP tools、extension tools、dynamic tools。`dynamic_tools_only` 策略下只注册 dynamic tools 就返回。`add_core_tool_sources` 在 `require_managed_sandbox` 与 permission profile 冲突时提前返回。[E: codex-rs/core/src/tools/spec_plan.rs:200][E: codex-rs/core/src/tools/spec_plan.rs:208][E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:239][E: codex-rs/core/src/tools/spec_plan.rs:256][E: codex-rs/core/src/tools/spec_plan.rs:260][E: codex-rs/core/src/tools/spec_plan.rs:263][E: codex-rs/core/src/tools/spec_plan.rs:1479]

`append_extension_tool_executors` 对 standalone `web.run` 和 `image_gen.imagegen` 应用 core gate，再用 `ExtensionToolAdapter::new(executor)` 注册外部 runtime；standalone web tool 仅在注册成功时记入 hosted-spec 选择。[E: codex-rs/core/src/tools/spec_plan.rs:2185][E: codex-rs/core/src/tools/spec_plan.rs:2199][E: codex-rs/core/src/tools/spec_plan.rs:2200][E: codex-rs/core/src/tools/spec_plan.rs:2203][E: codex-rs/core/src/tools/spec_plan.rs:2208][E: codex-rs/core/src/tools/spec_plan.rs:2209][E: codex-rs/core/src/tools/spec_plan.rs:2210]

`ExtensionToolAdapter` 是 core runtime shim：持有 `Arc<dyn ToolExecutor>`，透传 `tool_name/spec/exposure/supports_parallel_tool_calls/search_info`，`handle()` 按调用选定的 environments 构造 accessor 后转给 extension executor。[E: codex-rs/core/src/tools/handlers/extension_tools.rs:31][E: codex-rs/core/src/tools/handlers/extension_tools.rs:40][E: codex-rs/core/src/tools/handlers/extension_tools.rs:44][E: codex-rs/core/src/tools/handlers/extension_tools.rs:48][E: codex-rs/core/src/tools/handlers/extension_tools.rs:52][E: codex-rs/core/src/tools/handlers/extension_tools.rs:56][E: codex-rs/core/src/tools/handlers/extension_tools.rs:60][E: codex-rs/core/src/tools/handlers/extension_tools.rs:64] adapter 的 `matches_kind` 处理 `Function` 与 `Custom` payload。[E: codex-rs/core/src/tools/handlers/extension_tools.rs:151][E: codex-rs/core/src/tools/handlers/extension_tools.rs:154]

## Host capabilities 与 skills observability

`ExtensionMetrics` 是 host-provided histogram capability；core 将 session telemetry 包装成该 trait，而 skills extension 用它记录 catalog render 指标。这让 extension 不需要依赖 core 的具体 telemetry 类型。`Session::capture_step_context_inner`（由 `capture_step_context` / `capture_step_context_with_required_mcp_servers` 调用）仅在 `session_telemetry.metrics_enabled()` 为 true 时才向 `step.extension_data` 写入 `ExtensionMetrics`。[E: codex-rs/ext/extension-api/src/capabilities/metrics.rs:5][E: codex-rs/core/src/session/extension_metrics.rs:6][E: codex-rs/core/src/session/extension_metrics.rs:10][E: codex-rs/core/src/session/mod.rs:5195][E: codex-rs/core/src/session/mod.rs:5196][E: codex-rs/ext/skills/src/render_observability.rs:41]

## Host 安装点

app-server 的 `thread_extensions` 用 host dependencies 建 builder。安装顺序：thread state 与 local audio transcript lifecycle contributor；`Feature::MultiEnvCopyFile` 打开时装 `multi-env-copy-file`；可选 turn-start admission 与 queue；history-notes；agent message board；state DB 可用时装 goal；Git attribution；**Guardian V3**（`Feature::GuardianV3` 开则 `install`，否则 `install_shadow`）；Guardian V2 及其 local skill trust；memories、MCP 与 MCP plugins、web search、image generation、skills；最后注册 model request contributor。[E: codex-rs/app-server/src/extensions.rs:79][E: codex-rs/app-server/src/extensions.rs:81][E: codex-rs/app-server/src/extensions.rs:84][E: codex-rs/app-server/src/extensions.rs:86][E: codex-rs/app-server/src/extensions.rs:89][E: codex-rs/app-server/src/extensions.rs:92][E: codex-rs/app-server/src/extensions.rs:94][E: codex-rs/app-server/src/extensions.rs:95][E: codex-rs/app-server/src/extensions.rs:96][E: codex-rs/app-server/src/extensions.rs:113][E: codex-rs/app-server/src/extensions.rs:122][E: codex-rs/app-server/src/extensions.rs:123][E: codex-rs/app-server/src/extensions.rs:125][E: codex-rs/app-server/src/extensions.rs:127][E: codex-rs/app-server/src/extensions.rs:128][E: codex-rs/app-server/src/extensions.rs:129][E: codex-rs/app-server/src/extensions.rs:130][E: codex-rs/app-server/src/extensions.rs:131][E: codex-rs/app-server/src/extensions.rs:132][E: codex-rs/app-server/src/extensions.rs:133][E: codex-rs/app-server/src/extensions.rs:145][E: codex-rs/app-server/src/extensions.rs:162]

`codex_guardian_v2::install` 先 `async_scorer::install`，再 `sync_reviewer::install`（crate 根 re-export 为 `install_reviewer`）。`GuardianExtension` 只在 `sync_reviewer` 里：持有 `Weak<ThreadManager>`，注册 thread/turn lifecycle，thread start 时写入 reviewer config 与 `ReviewerPool`。[E: codex-rs/ext/guardian-v2/src/lib.rs:21][E: codex-rs/ext/guardian-v2/src/lib.rs:22][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:264][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:268]

`codex-rs/mcp-server` 已删除，不再有 MCP-server host 的 extension install 路径。服务线程的安装点是 app-server `thread_extensions`；此外 CLI 的 debug prompt 构造绕过 app-server，自建一个 registry（multi-env-copy-file、git attribution、skills 等）。[E: codex-rs/app-server/src/extensions.rs:56][E: codex-rs/cli/src/main.rs:2288]

## 17 个 ext 子 crate

| crate | 定位 |
|---|---|
| `ext/agent-message-board` | 按配置构造 board（local / in-memory / remote / MCP / host connection）并在共享接口上安装工具；存储与工具实现在 `codex-message-board` crate，host 接线在 `codex-agent-message-board-host`。讨论工具组固定 **9** 个（`create_channel` / `get_channels` / `list_threads` / `search_posts` / `read_thread` / `read_post` / `subscribe` / `unsubscribe` / `post`）。自动 board 需要 `Feature::MultiAgentV2` 且开启 `AgentMessageBoard` 或其 MCP 变体；显式 host connection 不走该 gate。[E: codex-rs/Cargo.toml:67][E: codex-rs/ext/agent-message-board/src/lib.rs:9][E: codex-rs/message-board/src/tools/selection.rs:37][E: codex-rs/message-board/src/tools/selection.rs:60][E: codex-rs/message-board/src/tools/selection.rs:62][E: codex-rs/message-board/src/tools/selection.rs:69][E: codex-rs/agent-message-board-host/src/lib.rs:46][E: codex-rs/agent-message-board-host/src/lib.rs:61][E: codex-rs/agent-message-board-host/src/lib.rs:73][E: codex-rs/agent-message-board-host/src/lib.rs:74][E: codex-rs/agent-message-board-host/src/lib.rs:75][E: codex-rs/agent-message-board-host/src/lib.rs:85] |
| `ext/connectors` | workspace member；crate doc 标明是 plugin app declaration loading，导出 `PluginAppProvider`（从 resolved plugin 读取 app 声明）及其 error 类型。[E: codex-rs/Cargo.toml:68][E: codex-rs/ext/connectors/src/lib.rs:5][E: codex-rs/ext/connectors/src/lib.rs:6][E: codex-rs/ext/connectors/src/plugin_app.rs:36] |
| `ext/multi-env-copy-file` | 新增：在两个 selected environment 之间复制文件的工具 `multi_env_copy_file`，由 `Feature::MultiEnvCopyFile`（默认关）gate。[E: codex-rs/Cargo.toml:70][E: codex-rs/ext/multi-env-copy-file/src/tool.rs:20][E: codex-rs/ext/multi-env-copy-file/src/tool.rs:43][E: codex-rs/ext/multi-env-copy-file/src/extension.rs:26][E: codex-rs/features/src/lib.rs:1390][E: codex-rs/features/src/lib.rs:1394] |
| `ext/extension-api` | workspace member；公开 `ExtensionRegistry`、`ExtensionRegistryBuilder` 和 contributor traits，是扩展系统 API 本体。[E: codex-rs/Cargo.toml:69][E: codex-rs/ext/extension-api/src/lib.rs:129] |
| `ext/goal` | workspace member；crate doc 标明是 `/goal` feature extension，导出 `GoalService`、`install_with_backend` 和 `create/get/update` goal tool names；extension 注册 thread/config/turn/token/tool lifecycle 和 tool contributors。[E: codex-rs/Cargo.toml:71][E: codex-rs/ext/goal/src/lib.rs:14][E: codex-rs/ext/goal/src/lib.rs:19][E: codex-rs/ext/goal/src/lib.rs:20][E: codex-rs/ext/goal/src/lib.rs:21][E: codex-rs/ext/goal/src/lib.rs:24][E: codex-rs/ext/goal/src/extension.rs:637][E: codex-rs/ext/goal/src/extension.rs:657] |
| `ext/git-attribution` | prompt/context contributor；从 backend user settings 解析 commit attribution policy，并向 world state 注入 commit trailer 与 PR marker 指令或显式 disabled transition。[E: codex-rs/Cargo.toml:72][E: codex-rs/ext/git-attribution/src/lib.rs:167][E: codex-rs/ext/git-attribution/src/world_state.rs:18] |
| `ext/guardian-reviewer` | workspace member；crate 导出 `ReviewerPool` / `MAX_REVIEW_ATTEMPTS` 等同步 review 策略符号，独立于 host session runtime。host 侧由 `guardian-v2` 的 `sync_reviewer::install` 接线，不在本页展开 reviewer 符号。[E: codex-rs/Cargo.toml:73][E: codex-rs/ext/guardian-reviewer/src/lib.rs:94][E: codex-rs/ext/guardian-reviewer/src/lib.rs:103][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:264] |
| `ext/guardian-v2` | 拆成 `async_scorer`（Luna 风险分类 + `decide`）和 `sync_reviewer`（同步 reviewer 接线）。crate 根 `install` 只调这两个 `install`；`GuardianExtension` 是 `sync_reviewer` 的 lifecycle contributor，不是 crate 根类型。旧独立 crate `ext/guardian` 已删除。[E: codex-rs/Cargo.toml:74][E: codex-rs/ext/guardian-v2/src/lib.rs:9][E: codex-rs/ext/guardian-v2/src/lib.rs:10][E: codex-rs/ext/guardian-v2/src/lib.rs:21][E: codex-rs/ext/guardian-v2/src/lib.rs:22][E: codex-rs/ext/guardian-v2/src/async_scorer/approval.rs:36][E: codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs:41] |
| `ext/guardian-v3` | 新增：main thread 拥有 Guardian evidence board，housekeeper 把原始证据路由到 topic channels，各 live reviewer 持有自己的订阅与 inbox。`Feature::GuardianV3` 默认关，关闭时 host 装 shadow 版本。[E: codex-rs/Cargo.toml:75][E: codex-rs/ext/guardian-v3/src/lib.rs:21][E: codex-rs/ext/guardian-v3/src/lib.rs:22][E: codex-rs/ext/guardian-v3/src/lib.rs:25][E: codex-rs/ext/guardian-v3/src/lib.rs:32][E: codex-rs/ext/guardian-v3/src/lib.rs:33][E: codex-rs/app-server/src/extensions.rs:122][E: codex-rs/app-server/src/extensions.rs:125][E: codex-rs/features/src/lib.rs:2872][E: codex-rs/features/src/lib.rs:2876] |
| `ext/history-notes` | history / notes 工具：`history.{list_windows,list_items,read_item,search_contents}` 与 `notes.{list_files_by_prefix,read_file,search_contents,append_to_file,write_file}`，`install` 注册 thread/config/tool 等 contributors。[E: codex-rs/Cargo.toml:76][E: codex-rs/ext/history-notes/src/extension.rs:182][E: codex-rs/ext/history-notes/src/extension.rs:195][E: codex-rs/ext/history-notes/src/extension.rs:196][E: codex-rs/ext/history-notes/src/extension.rs:198][E: codex-rs/ext/history-notes/src/tools.rs:94][E: codex-rs/ext/history-notes/src/tools.rs:95][E: codex-rs/ext/history-notes/src/tools.rs:96][E: codex-rs/ext/history-notes/src/tools.rs:97][E: codex-rs/ext/history-notes/src/tools.rs:100][E: codex-rs/ext/history-notes/src/tools.rs:101][E: codex-rs/ext/history-notes/src/tools.rs:102][E: codex-rs/ext/history-notes/src/tools.rs:103][E: codex-rs/ext/history-notes/src/tools.rs:104] |
| `ext/image-generation` | workspace member；定义 `image_gen` namespace 和 `imagegen` tool name，extension 在 thread config 存在且 provider 为 OpenAI、要求 OpenAI auth 或使用 actor authorization 时创建 `ImageGenerationTool`，并注册 thread lifecycle、config 和 tool contributors。[E: codex-rs/ext/image-generation/src/extension.rs:67][E: codex-rs/Cargo.toml:77][E: codex-rs/ext/image-generation/src/lib.rs:8][E: codex-rs/ext/image-generation/src/lib.rs:10][E: codex-rs/ext/image-generation/src/extension.rs:108][E: codex-rs/ext/image-generation/src/extension.rs:122][E: codex-rs/ext/image-generation/src/extension.rs:124] |
| `ext/items` | extension-owned typed turn-item envelope；当前 namespaced `kind` 覆盖 standalone image generation、sleep、web search，core 只依赖 stable `id()`。[E: codex-rs/ext/items/src/lib.rs:39][E: codex-rs/ext/items/src/lib.rs:54] |
| `ext/mcp` | workspace member；`HostedPluginRuntimeExtension` 实现 `McpServerContributor<Config>`，按 Apps feature set/remove hosted plugin runtime MCP server；`install_plugins` 还为 selected environment roots 上的 executor plugin 注册 MCP contributor。[E: codex-rs/Cargo.toml:80][E: codex-rs/ext/mcp/src/lib.rs:32][E: codex-rs/ext/mcp/src/lib.rs:62][E: codex-rs/ext/mcp/src/lib.rs:51][E: codex-rs/ext/mcp/src/plugin_contributor.rs:32][E: codex-rs/ext/mcp/src/plugin_contributor.rs:28] |
| `ext/memories` | workspace member；定义 dedicated memory tools namespace 和 `add_ad_hoc_note/list/read/search` tool names，extension 安装 thread/config/prompt/tool contributors。[E: codex-rs/Cargo.toml:79][E: codex-rs/ext/memories/src/lib.rs:18][E: codex-rs/ext/memories/src/extension.rs:157] |
| `ext/queue` | durable、storage-neutral per-thread user-message queue 与 idle dispatch；`install` 把 caller-owned `QueuedItemService` 注册为 thread lifecycle contributor，排在较低优先级 idle contributor 之前。[E: codex-rs/Cargo.toml:81][E: codex-rs/ext/queue/src/lib.rs:15][E: codex-rs/ext/queue/src/lib.rs:20] |
| `ext/skills` | catalog/provider/config 与 `skills.list` / `skills.read` 工具，注册 thread/turn lifecycle、config、prompt、turn input、skill invocation、tool 等 contributors。旧的 shadow-selection experiment 已删除。[E: codex-rs/Cargo.toml:82][E: codex-rs/ext/skills/src/tools/mod.rs:59][E: codex-rs/ext/skills/src/tools/list.rs:34][E: codex-rs/ext/skills/src/tools/read.rs:44][E: codex-rs/ext/skills/src/extension.rs:634][E: codex-rs/ext/skills/src/extension.rs:637][E: codex-rs/ext/skills/src/extension.rs:639][E: codex-rs/ext/skills/src/extension.rs:642] |
| `ext/web-search` | workspace member；extension 注册 thread lifecycle/config/tool contributors 并创建 `WebSearchTool`，`history::recent_input` 为 standalone web search 构造最近用户/assistant conversation tail；Search MCP context 回调直接从 `step_store` 读取 `WebSearchMode` 与 `Config`，仅在 `config.use_search_mcp == Some(true)` 时放行，并把 `config.ephemeral` 与 `config.web_search_config.filters.allowed_domains` 转发给 `search_mcp_context`（旧 `codex-api` 的 `SearchMcpSettings` 已移除）。[E: codex-rs/Cargo.toml:83][E: codex-rs/ext/web-search/src/lib.rs:8][E: codex-rs/ext/web-search/src/extension.rs:165][E: codex-rs/ext/web-search/src/extension.rs:215][E: codex-rs/ext/web-search/src/extension.rs:218][E: codex-rs/ext/web-search/src/extension.rs:220][E: codex-rs/ext/web-search/src/extension.rs:222][E: codex-rs/ext/web-search/src/extension.rs:227][E: codex-rs/ext/web-search/src/extension.rs:280][E: codex-rs/ext/web-search/src/extension.rs:284][E: codex-rs/ext/web-search/src/history.rs:18] |

另有 workspace crate `codex-guardian-context`（路径 `codex-rs/guardian-context/`，**不是** `ext/` 成员）：提供 `ContextTarget`、`SectionRegistry`、`collect_transcript` 与 truncation。`codex-guardian-v2` 已依赖该 crate；async scorer transcript 通过 `default_registry` 收集。[E: codex-rs/Cargo.toml:52][E: codex-rs/ext/guardian-v2/Cargo.toml:27][E: codex-rs/ext/guardian-v2/src/async_scorer/transcript.rs:29][E: codex-rs/guardian-context/src/lib.rs:168][E: codex-rs/guardian-context/src/lib.rs:382]

## 深挖入口

- `tool.web-search` 和 `tool.image-generation` 展开 hosted fallback、standalone extension gate 和 provider response item 映射。
- `subsys.core.memory` 展开 `ext/memories` 的 prompt contributor、dedicated memory tools 和 memories read/write split。
- `subsys.mcp.client` 展开 MCP manager、resource client 和 tool/resource aggregation；`ext/mcp` 只说明 hosted plugin runtime contributor 怎样把 server 注入 MCP layer。
- `subsys.config-auth.skills` 展开 skill loader；本页只说明 extension contributor 怎样把 skills turn input 和 skills tools 挂到 runtime。
- `subsys.core.approval-guardian-v2` 展开 Luna 短路径、`async_scorer` / `sync_reviewer` 拆分，以及 `codex-guardian-context` 接线。

## Sources

- `codex-rs/Cargo.toml`
- `codex-rs/ext/connectors/src/lib.rs`
- `codex-rs/ext/extension-api/src/lib.rs`
- `codex-rs/ext/extension-api/src/capabilities/metrics.rs`
- `codex-rs/ext/extension-api/src/contributors.rs`
- `codex-rs/ext/extension-api/src/contributors/mcp.rs`
- `codex-rs/ext/extension-api/src/contributors/prompt.rs`
- `codex-rs/ext/extension-api/src/registry.rs`
- `codex-rs/ext/extension-api/src/user_instructions.rs`
- `codex-rs/ext/git-attribution/src/lib.rs`
- `codex-rs/ext/git-attribution/src/policy.rs`
- `codex-rs/ext/git-attribution/src/world_state.rs`
- `codex-rs/ext/items/src/lib.rs`
- `codex-rs/core/src/session/extension_metrics.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/tools/handlers/extension_tools.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/utils/plugins/src/plugin_namespace.rs`
- `codex-rs/app-server/src/extensions.rs`
- `codex-rs/ext/goal/src/lib.rs`
- `codex-rs/ext/goal/src/extension.rs`
- `codex-rs/ext/guardian-reviewer/src/lib.rs`
- `codex-rs/ext/guardian-v2/src/lib.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/approval.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/extension.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/transcript.rs`
- `codex-rs/ext/guardian-v2/src/sync_reviewer/mod.rs`
- `codex-rs/guardian-context/src/lib.rs`
- `codex-rs/ext/history-notes/src/lib.rs`
- `codex-rs/ext/history-notes/src/extension.rs`
- `codex-rs/ext/history-notes/src/tools.rs`
- `codex-rs/ext/guardian-v2/Cargo.toml`
- `codex-rs/exec-server-protocol/src/protocol.rs`
- `codex-rs/ext/image-generation/src/lib.rs`
- `codex-rs/ext/image-generation/src/extension.rs`
- `codex-rs/ext/mcp/src/lib.rs`
- `codex-rs/ext/memories/src/lib.rs`
- `codex-rs/ext/memories/src/extension.rs`
- `codex-rs/ext/queue/src/lib.rs`
- `codex-rs/ext/skills/src/lib.rs`
- `codex-rs/ext/skills/src/extension.rs`
- `codex-rs/ext/skills/src/render.rs`
- `codex-rs/ext/skills/src/render_observability.rs`
- `codex-rs/ext/skills/src/tools/mod.rs`
- `codex-rs/ext/skills/src/tools/list.rs`
- `codex-rs/ext/skills/src/tools/read.rs`
- `codex-rs/ext/skills/src/provider/executor.rs`
- `codex-rs/ext/skills/src/provider/host.rs`
- `codex-rs/ext/agent-message-board/src/lib.rs`
- `codex-rs/ext/web-search/src/lib.rs`
- `codex-rs/ext/web-search/src/extension.rs`
- `codex-rs/ext/web-search/src/history.rs`
- `codex-rs/ext/multi-env-copy-file/src/tool.rs`
- `codex-rs/ext/multi-env-copy-file/src/extension.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/ext/guardian-v3/src/lib.rs`
- `codex-rs/message-board/src/tools/selection.rs`
- `codex-rs/agent-message-board-host/src/lib.rs`
- `codex-rs/plugin-materialization/src/manifest.rs`
- `codex-rs/cli/src/main.rs`
- `codex-rs/ext/connectors/src/plugin_app.rs`
- `codex-rs/ext/mcp/src/plugin_contributor.rs`

## 相关

- [工具调用解剖](tool-call-anatomy.md)
- [Tool router 与并行执行](../subsystems/core/tool-router.md)
- [web_search 工具](../surface/tools/web-search.md)
- [image_generation 工具](../surface/tools/image-generation.md)
- [长期 Memory](../subsystems/core/memory.md)
- [MCP client](../subsystems/mcp/client.md)
- [Skills 系统](../subsystems/config-auth/skills.md)
- [会话与线程命令](../surface/slash-commands/session-thread.md)
