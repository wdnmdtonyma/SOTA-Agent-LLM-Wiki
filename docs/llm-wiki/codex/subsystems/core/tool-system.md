---
id: subsys.core.tool-system
title: 工具系统机制
kind: subsystem
tier: T2
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/registry.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/handlers/wait_for_environment.rs, codex-rs/core/src/tools/handlers/send_message_to_user_async.rs, codex-rs/core/src/tools/handlers/request_user_input_async.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/state/migrations/0042_drop_agent_jobs.sql, codex-rs/code-mode-runtime/src/lib.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/agent-message-board-host/src/lib.rs, codex-rs/message-board/src/tools/selection.rs]
symbols: [add_core_tool_sources, add_core_utility_tools, CoreToolRuntime, ToolExposure]
related: [spine.tool-call-anatomy, subsys.core.tool-router, subsys.core.unified-exec, tool.exec-command, tool.wait-for-environment, tool.current-time, tool.tool-search, tool.web-search, tool.image-generation, tool.send-user-message-async, tool.request-user-input-async]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 当前工具系统以可变 `ToolRegistry` 为 runtime 装配中心；hosted specs 作为独立列表传入 `finalize_tool_router`，再与 registry 生成的 direct、deferred search 与 code-mode surfaces 汇合。旧的 `PlannedTools` 中间容器已经移除。[E: codex-rs/core/src/tools/spec_plan.rs:166][E: codex-rs/core/src/tools/spec_plan.rs:199][E: codex-rs/core/src/tools/spec_plan.rs:264][E: codex-rs/core/src/tools/spec_plan.rs:271][E: codex-rs/core/src/tools/spec_plan.rs:554]

## 核心对象

| 对象 | 当前职责 |
|---|---|
| `ToolSpec` | Responses API 的 schema union：Function、Namespace、ToolSearch、WebSearch、Freeform。[E: codex-rs/tools/src/tool_spec.rs:21][E: codex-rs/tools/src/tool_spec.rs:54] |
| `CoreToolRuntime` | core 执行 contract；除 `ToolExecutor` 的 spec/exposure/parallel/handle 外，还提供 readiness、payload、cancellation、hooks 与 telemetry。[E: codex-rs/tools/src/tool_executor.rs:119][E: codex-rs/core/src/tools/registry.rs:78] |
| `RegisteredTool` | 一个 runtime 加上最终 exposure 等 registry 元数据；model surface 使用其 effective exposure。[E: codex-rs/core/src/tools/registry.rs:444] |
| `ToolRegistry` | 用 `IndexMap` 保序保存 runtime registrations 与 effective exposure，并处理可信/外部名字冲突；它不保存 hosted specs。[E: codex-rs/core/src/tools/registry.rs:482][E: codex-rs/core/src/tools/registry.rs:646] |
| `ToolRouter` | 冻结后的 registry + model-visible specs；归一 model output 并执行 dispatch。[E: codex-rs/core/src/tools/router.rs:106][E: codex-rs/core/src/tools/parallel.rs:399][E: codex-rs/core/src/tools/router.rs:303] |

## 装配阶段

1. `build_tool_router` 创建 registry，调用 `add_core_tool_sources`，再注册 MCP、extension、dynamic runtimes；hosted specs 单独由 `hosted_model_tool_specs` 返回。[E: codex-rs/core/src/tools/spec_plan.rs:199][E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:239][E: codex-rs/core/src/tools/spec_plan.rs:256][E: codex-rs/core/src/tools/spec_plan.rs:264]
2. `finalize_tool_router` 应用 namespace exposure overrides，按需替换 plain code-mode executors，只在 deferred searchable runtime 存在时注册 `tool_search`，再安装 code-mode executors。[E: codex-rs/core/src/tools/spec_plan.rs:567][E: codex-rs/core/src/tools/spec_plan.rs:573][E: codex-rs/core/src/tools/spec_plan.rs:595][E: codex-rs/core/src/tools/spec_plan.rs:669][E: codex-rs/core/src/tools/spec_plan.rs:682]
3. `build_model_visible_specs` 从最终 registry exposure 生成 prompt surface，并追加 hosted specs；router 用同一 registry 执行隐藏与可见 runtime。[E: codex-rs/core/src/tools/spec_plan.rs:893][E: codex-rs/core/src/tools/spec_plan.rs:1193][E: codex-rs/core/src/tools/spec_plan.rs:941]

## Source families

| family | gate 与行为 |
|---|---|
| shell | `Feature::ShellTool` 关或模型 `shell_type=Disabled` 则不注册。`shell_command` **不再注册**。`Feature::UnifiedExec` 开则 `ExecCommandHandler` + `WriteStdinHandler`；关则 `ExecCommandHandler::one_shot`。`shell_command` 仍是 reserved name。[E: codex-rs/core/src/tools/spec_plan.rs:1545][E: codex-rs/core/src/tools/spec_plan.rs:1549][E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1578][E: codex-rs/core/src/tools/registry.rs:72] |
| core utility | `update_plan_enabled` opt-in 注册 `PlanHandler`；`request_user_input` 要 `experimental_request_user_input_enabled`；两个 async user 工具的门控见下节。DeferredExecutor、`ConfigTools`、TokenBudget helpers、clock/sleep、plugin、apply_patch、test 与 image tools 各自有独立 gate。[E: codex-rs/core/src/tools/spec_plan.rs:1656][E: codex-rs/core/src/tools/spec_plan.rs:1668][E: codex-rs/core/src/tools/spec_plan.rs:1660][E: codex-rs/core/src/tools/spec_plan.rs:1771][E: codex-rs/core/src/tools/spec_plan.rs:1789][E: codex-rs/core/src/tools/spec_plan.rs:1808][E: codex-rs/core/src/tools/spec_plan.rs:1821] |
| collaboration | native collab 工具开启或可 spawn V2 时进入；MultiAgent V2/V3 runtime 注册 V2 family（V3 共享参数 schema、按自己的投递规则选描述），否则注册 legacy V1 family。[E: codex-rs/core/src/tools/spec_plan.rs:1886][E: codex-rs/core/src/tools/spec_plan.rs:1890][E: codex-rs/core/src/tools/spec_plan.rs:1904][E: codex-rs/core/src/tools/spec_plan.rs:1906] Agent message board 不走 core `add_collaboration_tools`：由 app-server 侧的 `install_agent_message_board` 经 extension 暴露，自动启用要求 `Feature::AgentMessageBoard`（或 `AgentMessageBoardMcp`）且 `Feature::MultiAgentV2`（显式 host connection 例外）；讨论工具集 `MessageBoardTool::DISCUSSION` 有 9 个。[E: codex-rs/agent-message-board-host/src/lib.rs:46][E: codex-rs/agent-message-board-host/src/lib.rs:74][E: codex-rs/agent-message-board-host/src/lib.rs:75][E: codex-rs/agent-message-board-host/src/lib.rs:76][E: codex-rs/message-board/src/tools/selection.rs:37][E: codex-rs/features/src/lib.rs:2109] |
| MCP / extension / dynamic | runtime 直接注册进 registry；deferred MCP 保留 Deferred exposure，extension/dynamic 仍受名字冲突与 exposure 规则约束。[E: codex-rs/core/src/tools/spec_plan.rs:239][E: codex-rs/core/src/tools/spec_plan.rs:256][E: codex-rs/core/src/tools/spec_plan.rs:263] |
| hosted | `web_search` 等 hosted specs 进入 model surface，但没有本地 runtime dispatch。[E: codex-rs/core/src/tools/spec_plan.rs:264][E: codex-rs/core/src/tools/spec_plan.rs:941] |

Guardian reviewer **不再**走独立 `add_core_tool_sources` 早退分支。`reviewer_tool_policy()` 把 `allowed_tools` 限制为 `exec_command`/`write_stdin`/`view_image`/`exec`/`wait`，并设 `require_managed_sandbox` 与 `require_unified_exec`。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/ext/guardian-reviewer/src/settings.rs:58][E: codex-rs/ext/guardian-reviewer/src/settings.rs:60] `add_core_tool_sources` 在 `require_managed_sandbox` 且 thread/任一 environment 不是 Managed profile 时直接 return，不注册任何 core family。[E: codex-rs/core/src/tools/spec_plan.rs:1481][E: codex-rs/core/src/tools/spec_plan.rs:1490] `add_shell_tools` 在 `require_unified_exec` 且 `Feature::UnifiedExec` 关闭时 return，因此 reviewer 拿不到 `ExecCommandHandler::one_shot`。[E: codex-rs/core/src/tools/spec_plan.rs:1554][E: codex-rs/core/src/tools/spec_plan.rs:1545]

## 两个 async user 工具

`send_message_to_user_async` 的 handler 文件是 `send_message_to_user_async.rs`，args 是非空 `message: String`，立即返回，不结束 turn。对未受限 root 走 feature OR catalog 名；开启 `subagent_async_messages_enabled` 的子 agent 也可注册。[E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:32][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:45][E: codex-rs/core/src/tools/handlers/send_message_to_user_async.rs:46][E: codex-rs/core/src/tools/spec_plan.rs:1718][E: codex-rs/core/src/tools/spec_plan.rs:1719][E: codex-rs/core/src/tools/spec_plan.rs:1725]

`request_user_input_async` 的 args 是 `questions: Vec<AsyncUserInputQuestion>`。它要求 `experimental_request_user_input_enabled` 且 root 能力未受限。旧 catalog 名 `send_user_message_async` 只把 **这个** handler 注册进去，不是 message-shaped 工具的 live wire name。[E: codex-rs/core/src/tools/handlers/request_user_input_async.rs:33][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:14][E: codex-rs/core/src/tools/spec_plan.rs:1691][E: codex-rs/core/src/tools/spec_plan.rs:1692][E: codex-rs/core/src/tools/spec_plan.rs:1700]

## `wait_for_environment`

`Feature::DeferredExecutor` 打开时注册 `WaitForEnvironmentHandler`；宿主可从 extension data 提供描述，否则使用默认配置。tool 接收 `environment_id`，先在 step 选中的 environment 里查找（找不到返回 model error），再 `wait_for_readiness()`，失败同样返回 model error。[E: codex-rs/core/src/tools/spec_plan.rs:1660][E: codex-rs/core/src/tools/spec_plan.rs:1661][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:41][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:147][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:149][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:153]

宿主描述与序列化后的 spec 都有字节上限；超限配置会告警并整体回退默认文案。成功输出是 JSON `{"environment_id": ..., "status": ...}`。详见 [wait_for_environment 工具](../../surface/tools/wait-for-environment.md)。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:22][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:23][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:70][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:76][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:159]

## 本轮集合变化

- `shell_command` 不再是可注册 core handler；命令执行只走 `ExecCommandHandler`（unified 或 one-shot）。[E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1578]
- `update_plan` 改为 `update_plan_enabled` opt-in，不再默认始终开启。[E: codex-rs/core/src/tools/spec_plan.rs:1656]
- 拆分 async user tools：`send_message_to_user_async` 与 `request_user_input_async`；后者接受旧 catalog 名 `send_user_message_async`；前者走 `Feature::SendMessageToUserAsync` 或新 catalog 名。[E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/src/tools/spec_plan.rs:1719][E: codex-rs/core/src/tools/spec_plan.rs:1719]
- CSV agent-job 的 `spawn_agents_on_csv` / `report_agent_job_result` 已从工具组装移除；迁移 0042 删除对应 state tables。[E: codex-rs/state/migrations/0042_drop_agent_jobs.sql:1]
- code-mode local V8 实现已拆到独立 `code-mode-runtime` crate；tool planning 仍由 core `finalize_tool_router` 里的 `register_code_mode_executors` 决定其 direct/nested surface。[E: codex-rs/code-mode-runtime/src/lib.rs:1][E: codex-rs/core/src/tools/spec_plan.rs:682]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/registry.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/handlers/wait_for_environment.rs`
- `codex-rs/core/src/tools/handlers/send_message_to_user_async.rs`
- `codex-rs/core/src/tools/handlers/request_user_input_async.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/state/migrations/0042_drop_agent_jobs.sql`
- `codex-rs/code-mode-runtime/src/lib.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`
- `codex-rs/agent-message-board-host/src/lib.rs`
- `codex-rs/message-board/src/tools/selection.rs`

## 相关

- [工具调用解剖](../../spine/tool-call-anatomy.md)
- [Tool router 与并行执行](tool-router.md)
- [Unified Exec](unified-exec.md)
