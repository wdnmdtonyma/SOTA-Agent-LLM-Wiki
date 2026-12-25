---
id: spine.shell-exec-flow
title: shell exec flow
kind: flow
tier: T0
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/registry.rs, codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs, codex-rs/core/src/unified_exec/oneshot.rs, codex-rs/core/src/unified_exec/process_manager.rs, codex-rs/core/src/tools/runtimes/unified_exec.rs, codex-rs/core/src/tools/handlers/unified_exec/preparation.rs, codex-rs/core/src/tools/handlers/apply_patch.rs, codex-rs/core/src/tools/orchestrator.rs, codex-rs/core/src/tools/events.rs, codex-rs/features/src/lib.rs]
symbols: [ToolOrchestrator]
related: [spine.tool-call-anatomy, spine.trace-apply-patch, tool.exec-command, tool.shell-command, tool.write-stdin, subsys.core.unified-exec, subsys.exec-sandbox.overview, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: f8cc658d46
---

> shell exec flow 是当前命令执行面：`add_shell_tools` 只注册 `ExecCommandHandler`（UnifiedExec 开则加 `WriteStdinHandler`，关则 `ExecCommandHandler::one_shot`）。handler 解析参数、拦截 apply_patch、再经 `UnifiedExecProcessManager` → `ToolOrchestrator` → `UnifiedExecRuntime` 做 approval/sandbox 并 spawn。`shell_command` 不再注册 handler，只是 reserved name。[E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1572][E: codex-rs/core/src/tools/spec_plan.rs:1578][E: codex-rs/core/src/tools/registry.rs:72][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:234]

## 能回答的问题

- `add_shell_tools` 现在注册哪些 handler？
- `Feature::UnifiedExec` 关时为什么仍有 `exec_command`，却没有 `write_stdin`？
- apply_patch interception、approval、sandbox 的顺序是什么？
- exec begin/end events 在哪里发？
- zsh-fork 是否还在？

```mermaid
flowchart TD
    SPEC["add_shell_tools"] --> HANDLER["ExecCommandHandler new / one_shot"]
    HANDLER --> PARAMS["ParsedExecCommand::parse / prepare"]
    PARAMS --> PATCH{"intercept_apply_patch"}
    PATCH -->|patch| APPLY["ApplyPatchRuntime"]
    PATCH -->|normal| PID["reserve_process_id"]
    PID --> MGR["UnifiedExecProcessManager"]
    MGR --> ORCH["ToolOrchestrator::run"]
    ORCH --> RT["UnifiedExecRuntime"]
    RT --> SPAWN["PTY / pipe spawn"]
    SPAWN --> BEGIN["ToolEmitter::unified_exec Begin"]
    BEGIN --> STORE["store live process"]
    STORE --> OUT["stdout deltas / ExecCommandToolOutput"]
```

## 端到端步骤

1. `add_shell_tools` 在 `Feature::ShellTool` 关闭或 `model_info.shell_type == ConfigShellToolType::Disabled` 时直接返回；tool policy 要求 `require_unified_exec` 而 `UnifiedExec` 关闭时也返回。[E: codex-rs/core/src/tools/spec_plan.rs:1545][E: codex-rs/core/src/tools/spec_plan.rs:1548][E: codex-rs/core/src/tools/spec_plan.rs:1549][E: codex-rs/core/src/tools/spec_plan.rs:1554][E: codex-rs/core/src/tools/spec_plan.rs:1555]
2. 否则构造 `ExecCommandHandlerOptions`。`Feature::UnifiedExec` 开启时 `registry.add(ExecCommandHandler::new)` 再 `registry.add(WriteStdinHandler)`；关闭时只 `registry.add(ExecCommandHandler::one_shot)`，注释写明这是为了在 managed requirements 禁用 unified exec 时仍能执行命令，但不暴露 resumable process / `write_stdin`。[E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1572][E: codex-rs/core/src/tools/spec_plan.rs:1578]
3. `add_core_tool_sources` 在 `require_managed_sandbox` 且（turn 的 permission profile 非 Managed，**或**任一 selected environment 的 profile 非 Managed）时直接 return，因此不会调用 `add_shell_tools`。[E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1483][E: codex-rs/core/src/tools/spec_plan.rs:1493]
4. `shell_command` 不再有 handler。`"exec_command"` 与 `"shell_command"` 列在 `RESERVED_EXTERNAL_TOOL_NAMES`，默认 namespace 下的同名外部 runtime 会被跳过。[E: codex-rs/core/src/tools/registry.rs:72][E: codex-rs/core/src/tools/registry.rs:648][E: codex-rs/core/src/tools/registry.rs:649][E: codex-rs/core/src/tools/registry.rs:651][E: codex-rs/core/src/tools/registry.rs:655]
5. `ExecCommandHandler` 只接受 `ToolPayload::Function`，选定 environment 后 `ParsedExecCommand::parse` 解析 workdir、`prepare` 派生 argv，再调用 `intercept_apply_patch`。命中时返回 `InterceptedApplyPatchOutput`（`process_id: None`），不预留 process id；未命中才 `reserve_process_id` 并执行。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:198][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:199][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:214][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:216][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:226][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:234][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:252][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:253][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:265][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:288][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:172][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:272]
6. Interactive lifetime 调 `manager.exec_command`；OneShot lifetime 强制 `tty = false`，用 `timeout_ms`（默认 `DEFAULT_EXEC_COMMAND_TIMEOUT_MS = 10_000`）走 `exec_command_to_completion`，取消时 terminate 进程。[E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:275][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:278][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:280][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:301][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:303][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:306][E: codex-rs/core/src/unified_exec/oneshot.rs:49][E: codex-rs/core/src/unified_exec/oneshot.rs:83][E: codex-rs/core/src/unified_exec/oneshot.rs:86][E: codex-rs/core/src/exec.rs:61]
7. `UnifiedExecProcessManager::exec_command_inner` 先 `open_session_with_sandbox`，再发 `ToolEmitter::unified_exec` Begin 并启动 output streaming；进程仍活着（或远端输出仍可 poll）时在 initial yield wait **之前** 交给 process store / exit watcher。[E: codex-rs/core/src/unified_exec/process_manager.rs:539][E: codex-rs/core/src/unified_exec/process_manager.rs:554][E: codex-rs/core/src/unified_exec/process_manager.rs:621][E: codex-rs/core/src/unified_exec/process_manager.rs:660][E: codex-rs/core/src/unified_exec/process_manager.rs:669][E: codex-rs/core/src/unified_exec/process_manager.rs:682][E: codex-rs/core/src/unified_exec/process_manager.rs:705][E: codex-rs/core/src/unified_exec/process_manager.rs:745]
8. `open_session_with_sandbox` 组装 env（含 `CODEX_THREAD_ID`）、`ExecServerEnvConfig`、shell snapshot 请求和 exec approval requirement，创建 `UnifiedExecRuntime`，交给 `ToolOrchestrator::run`。[E: codex-rs/core/src/unified_exec/process_manager.rs:1592][E: codex-rs/core/src/unified_exec/process_manager.rs:1604][E: codex-rs/core/src/unified_exec/process_manager.rs:1608][E: codex-rs/core/src/unified_exec/process_manager.rs:1610][E: codex-rs/core/src/unified_exec/process_manager.rs:1611][E: codex-rs/core/src/unified_exec/process_manager.rs:1631][E: codex-rs/core/src/unified_exec/process_manager.rs:1632]
9. orchestrator 先处理 approval：`Forbidden` 直接 rejected，`NeedsApproval` 走 `request_approval`；通过后再选 sandbox attempt 并跑 runtime。[E: codex-rs/core/src/tools/orchestrator.rs:113][E: codex-rs/core/src/tools/orchestrator.rs:196][E: codex-rs/core/src/tools/orchestrator.rs:200][E: codex-rs/core/src/tools/orchestrator.rs:207]
10. `UnifiedExecRuntime::run` 选定 shell（credential broker 可用时用请求的 shell，否则用 environment shell），本地环境下可套用 shell snapshot。旧的 zsh-fork 路径已移除：`UnifiedExecZshFork` 处于 `Removed` stage，managed features 仍识别 `unified_exec_zsh_fork` key。[E: codex-rs/core/src/tools/runtimes/unified_exec.rs:218][E: codex-rs/core/src/tools/runtimes/unified_exec.rs:247][E: codex-rs/core/src/tools/runtimes/unified_exec.rs:257][E: codex-rs/core/src/tools/runtimes/unified_exec.rs:264][E: codex-rs/core/src/tools/runtimes/unified_exec.rs:277][E: codex-rs/features/src/lib.rs:1439][E: codex-rs/features/src/lib.rs:1442][E: codex-rs/core/src/config/managed_features.rs:330]
11. `Feature::UnifiedExec` 是 Stable、`default_enabled: true`（含 Windows）。[E: codex-rs/features/src/lib.rs:1418][E: codex-rs/features/src/lib.rs:1421][E: codex-rs/features/src/lib.rs:1422]

## 关键决策点

- apply_patch interception 发生在 `manager.exec_command` 之前；被重路由的 patch 不进入 process store，也不带 live session id。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:234][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:265][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:306][E: codex-rs/core/src/tools/handlers/apply_patch.rs:740]
- approval 先于 sandbox attempt；sandbox failure escalation 是 orchestrator 的后续阶段，不是 handler 自己 retry。[E: codex-rs/core/src/tools/orchestrator.rs:196][E: codex-rs/core/src/tools/orchestrator.rs:501]
- `shell_command` 已退役：不要再写 `ShellCommandHandler` 还活着。UnifiedExec=off 时的兼容面是 `ExecCommandHandler::one_shot`，wire name 仍是 `exec_command`。[E: codex-rs/core/src/tools/spec_plan.rs:1578][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:165]

## 深挖入口

- `spine.trace-apply-patch` 走读 direct apply_patch 与 exec interception 的共用 patch runtime。
- `subsys.core.unified-exec` 展开 process manager、one-shot、PTY 与 stdin 续写。
- `subsys.exec-sandbox.overview` 展开 sandbox selection 与 filesystem policy。

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/registry.rs`
- `codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs`
- `codex-rs/core/src/unified_exec/oneshot.rs`
- `codex-rs/core/src/unified_exec/process_manager.rs`
- `codex-rs/core/src/tools/runtimes/unified_exec.rs`
- `codex-rs/core/src/tools/handlers/unified_exec/preparation.rs`
- `codex-rs/core/src/tools/handlers/apply_patch.rs`
- `codex-rs/core/src/tools/orchestrator.rs`
- `codex-rs/core/src/tools/events.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- [工具调用解剖](tool-call-anatomy.md)
- [trace: apply_patch](trace-apply-patch.md)
- [exec_command 工具](../surface/tools/exec-command.md)
- [shell_command（已退役）](../surface/tools/shell-command.md)
- [write_stdin 工具](../surface/tools/write-stdin.md)
- [Unified Exec](../subsystems/core/unified-exec.md)
- [exec sandbox](../subsystems/exec-sandbox/overview.md)
- 索引 id：`ref.protocol-event-lifecycle`
