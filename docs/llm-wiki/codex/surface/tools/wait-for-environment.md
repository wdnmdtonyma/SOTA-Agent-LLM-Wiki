---
id: tool.wait-for-environment
title: wait_for_environment 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/wait_for_environment.rs, codex-rs/core/src/environment_selection.rs, codex-rs/core/src/environment_selection/state.rs, codex-rs/core/src/environment_selection/state/snapshot.rs, codex-rs/core/src/session/step_context.rs, codex-rs/features/src/lib.rs, codex-rs/tools/src/tool_executor.rs]
symbols: [WaitForEnvironmentHandler, WaitForEnvironmentToolConfig, WaitForEnvironmentArgs, TurnEnvironmentState::wait_for_readiness, EnvironmentStatus, Feature::DeferredExecutor]
related: [subsys.core.tool-system, subsys.core.tool-router, tool.exec-command, tool.write-stdin]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `wait_for_environment` 让模型等待一个已选中、仍在 `starting` 的 execution environment。它不会启动新环境；已 attach 时立即返回其状态，starting 时阻塞到启动完成，未选中或启动失败时返回可供模型继续处理的错误。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:21][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:147][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:153][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:155]

## 注册与 exposure

只有 `Feature::DeferredExecutor` 启用时，`add_core_utility_tools` 才注册 handler；该 feature 当前是 UnderDevelopment 且默认关闭。宿主可在 thread extension data 中提供 `WaitForEnvironmentToolConfig`，否则使用 core 默认描述；注册时还传入 `id_only_context` 和 environment `status_mode`。[E: codex-rs/core/src/tools/spec_plan.rs:1660][E: codex-rs/core/src/tools/spec_plan.rs:1661][E: codex-rs/core/src/tools/spec_plan.rs:1662][E: codex-rs/core/src/tools/spec_plan.rs:1663][E: codex-rs/core/src/tools/spec_plan.rs:1664][E: codex-rs/core/src/tools/spec_plan.rs:180][E: codex-rs/features/src/lib.rs:1478][E: codex-rs/features/src/lib.rs:1481][E: codex-rs/features/src/lib.rs:1482]

`add_core_tool_sources` 在 `require_managed_sandbox` 且（thread profile 不是 Managed，或任一 turn environment 不是 Managed）时 early return，跳过 `add_shell_tools` / `add_mcp_resource_tools` / `add_core_utility_tools` / `add_collaboration_tools`；`WaitForEnvironmentHandler` 在 `add_core_utility_tools` 里注册。[E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1483][E: codex-rs/core/src/tools/spec_plan.rs:1493][E: codex-rs/core/src/tools/spec_plan.rs:1495][E: codex-rs/core/src/tools/spec_plan.rs:1496][E: codex-rs/core/src/tools/spec_plan.rs:1661]

handler 没有覆写 exposure 或 parallel contract（`CoreToolRuntime` 空 impl），因此继承 `Direct` exposure 与 `supports_parallel_tool_calls = false`：模型可直接看到它，等待期间该调用按非并行工具占用 tool gate。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:165][E: codex-rs/tools/src/tool_executor.rs:126][E: codex-rs/tools/src/tool_executor.rs:135]

## Schema

wire name 是 plain `wait_for_environment`，类型是 non-strict Function tool，唯一字段如下：[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:108][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:113]

| 字段 | 类型 | 必填 | 说明 |
|---|---|---:|---|
| `environment_id` | string | 是 | 处于 `starting` 的精确 environment 名称。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:41][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:121] |

schema 禁止额外字段，且没有声明 output schema；runtime 成功输出仍是 JSON tool output。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:39][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:118][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:126][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:157]

## Host config 与 fallback

host 可定制 tool description 和 `environment_id` description（ID-only context 下 id description 被固定文案覆盖）。两段描述合计不得超过 1,024 UTF-8 bytes，完整序列化 spec 还不得超过 1,000 bytes；任一约束不满足会告警并整体回退 core 默认文案，不会部分采用超限配置。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:22][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:23][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:56][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:57][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:64][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:70][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:72][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:76][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:80]

默认描述按 `EnvironmentStatusMode`（`Inline` / `OnUse`）选首句，并附共同的 guidance：只在需要该环境的 files/commands/capabilities 时等待；connectors 等现有工具已足够就不要等待；等待可能持续数分钟并阻塞其他工具调用；启动失败后继续任务。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:21][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:80][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:81][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:85][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:91]

## 状态与输出

1. handler 只接受 Function payload，解析并拒绝未知参数。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:137][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:138][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:145][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:39]
2. 按模型可见名称在当前 step 的选中环境里查找 `selected_environment(id)`；找不到时返回 `environment ... is neither ready nor starting`。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:147][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:149][E: codex-rs/core/src/session/step_context.rs:97][E: codex-rs/core/src/session/step_context.rs:98]
3. 命中后调用 `wait_for_readiness()`：`Starting` 状态 await 启动完成，其他状态直接返回当前 readiness；失败经截断后返回 `Environment ... failed to start`。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:153][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:155][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:168][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:170][E: codex-rs/core/src/environment_selection/state.rs:200][E: codex-rs/core/src/environment_selection/state.rs:201][E: codex-rs/core/src/environment_selection/state.rs:202][E: codex-rs/core/src/environment_selection/state.rs:205][E: codex-rs/core/src/environment_selection.rs:385]
4. 成功输出为 `{"environment_id":"<id>","status":"<status>"}`，status 取 `ready`，已 attach 但连接异常时可为 `reconnecting` 或 `offline`。[E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:157][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:158][E: codex-rs/core/src/tools/handlers/wait_for_environment.rs:159][E: codex-rs/core/src/environment_selection/state.rs:51][E: codex-rs/core/src/environment_selection/state.rs:52][E: codex-rs/core/src/environment_selection/state.rs:53][E: codex-rs/core/src/environment_selection/state.rs:60][E: codex-rs/core/src/environment_selection/state.rs:62][E: codex-rs/core/src/environment_selection/state.rs:63]

## Offline 远端环境保留

`TurnEnvironmentState::from_resolution` 把失败的启动句柄保存在 `Lifecycle::Failed { selection, captured: Option<Arc<StartingTurnEnvironment>>, error }` 中，`DelegatedBinding { inherited_offline: bool }` 在 delegated binding 间传播该标记；当存在 `inherited_offline` 或失败的远端 captured handle 时，`TurnEnvironmentSnapshot::prepare_native_worker` 把 `Lifecycle::Failed` 条目的 `captured.inherited_offline` 置为 `true` 并输出完整目标列表（否则回退 `inheritable_requests()`），并在 `resume_without_eviction && state.inherited_offline()` 时通过 `resume_config(&selection, None)` 重写配置（无 owner 时校验失败），避免恢复时回退创建默认环境。该机制不改变 `wait_for_environment` 的 `wait_for_readiness()` 输出契约。[E: codex-rs/core/src/environment_selection.rs:235][E: codex-rs/core/src/environment_selection/state.rs:81][E: codex-rs/core/src/environment_selection/state.rs:85][E: codex-rs/core/src/environment_selection/state/snapshot.rs:392][E: codex-rs/core/src/environment_selection/state/snapshot.rs:407][E: codex-rs/core/src/environment_selection/state/snapshot.rs:415]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/wait_for_environment.rs`
- `codex-rs/core/src/environment_selection.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/core/src/environment_selection/state.rs`
- `codex-rs/core/src/environment_selection/state/snapshot.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/tools/src/tool_executor.rs`

## 相关

- [工具系统机制](../../subsystems/core/tool-system.md)
- [Tool router 与并行执行](../../subsystems/core/tool-router.md)
- [exec_command](exec-command.md)
