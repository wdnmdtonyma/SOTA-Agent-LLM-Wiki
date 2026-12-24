---
id: tool.exec-command
title: exec_command 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/shell_spec.rs, codex-rs/core/src/tools/handlers/unified_exec.rs, codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs, codex-rs/core/src/tools/handlers/unified_exec/preparation.rs, codex-rs/core/src/unified_exec/oneshot.rs, codex-rs/core/src/tools/context.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/unified_exec/mod.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/features/src/lib.rs, codex-rs/ext/guardian-reviewer/src/settings.rs]
symbols: [ExecCommandHandler, ExecCommandHandlerOptions, ExecCommandArgs, ExecCommandLifetime, create_exec_command_tool, ParsedExecCommand, PreparedExecCommand, resolve_max_tokens, ConfigShellToolType::UnifiedExec]
related: [tool.write-stdin, tool.shell-command, subsys.core.unified-exec, subsys.core.tool-system, subsys.core.tool-router]
evidence: explicit
status: verified
updated: c38deaad74
---

> `exec_command` 是当前唯一注册的命令执行 handler：模型提交 `cmd`，handler 解析环境、工作目录、shell/login/TTY/权限字段，reserve process id 后交给 `UnifiedExecProcessManager`。UnifiedExec=on 时未结束的命令带 `session_id` 供 `write_stdin` 续写；UnifiedExec=off 时走 `ExecCommandHandler::one_shot`，跑到 completion 且不可 resume。`tty` 受 `Feature::UnifiedExecTty` 门控。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:93][E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1578][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:138][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:288][E: codex-rs/features/src/lib.rs:1425]

## 能回答的问题

- `exec_command` 的 wire name、ToolSpec 类型、具体 handler 是什么？
- `exec_command` 的 schema 字段和 runtime 默认值在哪里定义？
- `add_shell_tools` 何时注册 interactive handler，何时 `one_shot`？
- Guardian reviewer turn 为什么仍能看到它？
- 它怎样解析 environment/workdir/shell/login/权限，并交给 unified-exec manager？
- 它的输出 schema、文本输出和 code-mode JSON 如何对应？
- 它是否支持 parallel tool calls？

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | `ExecCommandHandler::tool_name()` 返回 plain `"exec_command"`；schema constructor 也把 `ResponsesApiTool.name` 设为 `"exec_command"`。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:164][E: codex-rs/core/src/tools/handlers/shell_spec.rs:93] |
| concrete handler | `ExecCommandHandler` 保存 `ExecCommandHandlerOptions`（`allow_tty`、permission approvals、environment id 描述、Windows/PowerShell 提示）与 `ExecCommandLifetime`。`new` 设 Interactive，`one_shot` 设 OneShot。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:59][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:67][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:131][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:138][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:44] |
| ToolSpec | `create_exec_command_tool` 返回 `ToolSpec::Function`；OneShot 再经 `one_shot_exec_command_spec` 删 `tty`/`yield_time_ms`、加 `timeout_ms`、删 output `session_id`。`allow_tty=false` 时也删除 `tty`。code mode 下用 `ShellToolContext::CodeMode` 改变 `max_output_tokens` 描述。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:32][E: codex-rs/core/src/tools/handlers/shell_spec.rs:92][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:149][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:151][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:157][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:363][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:373][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:374][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:376][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:387][E: codex-rs/core/src/tools/handlers/shell_spec.rs:18][E: codex-rs/core/src/tools/handlers/shell_spec.rs:25] |
| handler contract | 实现 `ToolExecutor<ToolInvocation>`，`supports_parallel_tool_calls()` 返回 `true`。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:172] |

## 2 用途定位

`exec_command` 负责启动或等待一条 shell 命令。Interactive 模式与 `write_stdin` 通过 `session_id` 衔接：`exec_command` required 只有 `cmd`，`write_stdin` required 是 `session_id`。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:107][E: codex-rs/core/src/tools/handlers/shell_spec.rs:146]

运行时用已选定的 turn environment 解析 `workdir`，再由 `get_command` 从 shell 派生命令 argv。旧的 `UnifiedExecShellMode`（Direct / ZshFork）分支已移除。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:214][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:216][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:172][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:248][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:272][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:273][E: codex-rs/core/src/tools/handlers/unified_exec.rs:161][E: codex-rs/core/src/tools/handlers/unified_exec.rs:183]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 | 校验/运行时 |
|---|---|---:|---|---|---|
| `cmd` | `string` | 是 | 无 | required 只要求 `cmd`。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:43][E: codex-rs/core/src/tools/handlers/shell_spec.rs:107] | 作为 hook command，并由 `get_command` 派生 argv。[E: codex-rs/core/src/tools/handlers/unified_exec.rs:72][E: codex-rs/core/src/tools/handlers/unified_exec.rs:183][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:337] |
| `workdir` | `string` | 否 | selected environment cwd | schema 描述默认 turn cwd。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:47][E: codex-rs/core/src/tools/handlers/shell_spec.rs:49] | 非空值 join 到所选环境的 cwd。[E: codex-rs/core/src/tools/handlers/unified_exec.rs:105][E: codex-rs/core/src/tools/handlers/unified_exec.rs:110][E: codex-rs/core/src/tools/handlers/unified_exec.rs:111] |
| `shell` | `string` | 否 | environment / session shell | 总是出现在 schema。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:65][E: codex-rs/core/src/tools/handlers/shell_spec.rs:68] | remote 只接受与 reported shell type 匹配的 `shell`；否则类型不同时按模型给的路径取 shell。[E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:255][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:256][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:264][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:266][E: codex-rs/core/src/tools/handlers/unified_exec.rs:176][E: codex-rs/core/src/tools/handlers/unified_exec.rs:178][E: codex-rs/core/src/tools/handlers/unified_exec.rs:180] |
| `login` | `boolean` | 否 | `allow_login_shell` | 总是出现在 schema；有 PowerShell 环境时描述不同。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:71][E: codex-rs/core/src/tools/handlers/shell_spec.rs:74] | config 禁止 login shell 但传 `true` 时返回错误。[E: codex-rs/core/src/tools/handlers/unified_exec.rs:166][E: codex-rs/core/src/tools/handlers/unified_exec.rs:167][E: codex-rs/core/src/tools/handlers/unified_exec.rs:173] |
| `environment_id` | `string` | 否 | primary environment | multiple-environment 或 `PerEnvironmentContext` 开启时插入。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:82][E: codex-rs/core/src/tools/spec_plan.rs:152][E: codex-rs/core/src/tools/spec_plan.rs:158][E: codex-rs/core/src/tools/spec_plan.rs:160] | handler 经 `selected_executor` 选环境。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:214] |
| `tty` | `boolean` | 否 | `false` | 是否分配 PTY。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:53][E: codex-rs/core/src/tools/spec_plan.rs:1560] | flag 关闭时拒绝 `tty=true`；OneShot 强制 false。[E: codex-rs/core/src/tools/handlers/unified_exec.rs:125][E: codex-rs/core/src/tools/handlers/unified_exec.rs:126][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:215][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:217][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:278] |
| `yield_time_ms` | `number` | 否 | `10000` | 有效范围 250-30000ms；Windows 下限 10000ms。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:37][E: codex-rs/core/src/tools/handlers/shell_spec.rs:39][E: codex-rs/core/src/unified_exec/mod.rs:70][E: codex-rs/core/src/unified_exec/mod.rs:71][E: codex-rs/core/src/unified_exec/mod.rs:74] | OneShot spec 删除该字段。`clamp_yield_time` 使用相同边界。[E: codex-rs/core/src/unified_exec/mod.rs:245][E: codex-rs/core/src/unified_exec/mod.rs:247][E: codex-rs/core/src/unified_exec/mod.rs:251] |
| `timeout_ms` | `number` | 否 | `DEFAULT_EXEC_COMMAND_TIMEOUT_MS` | 仅 OneShot spec 插入。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:376] | OneShot 用它构造 completion timeout。[E: codex-rs/core/src/tools/handlers/unified_exec.rs:82][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:277][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:280] |
| `max_output_tokens` | `number` | 否 | direct 为 `10000 tokens` | code mode 下省略则返回策略上限内的全部输出。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:22][E: codex-rs/core/src/tools/handlers/shell_spec.rs:25] | 默认常量 `10_000`。[E: codex-rs/core/src/unified_exec/mod.rs:76][E: codex-rs/core/src/unified_exec/mod.rs:254] |
| `sandbox_permissions` | enum string | 否 | `use_default` | `use_default` / `require_escalated`；ExecPermissionApprovals 开启且 tool policy 允许时还有 `with_additional_permissions`。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:240][E: codex-rs/core/src/tools/handlers/shell_spec.rs:242][E: codex-rs/core/src/tools/handlers/shell_spec.rs:244][E: codex-rs/core/src/tools/spec_plan.rs:1557][E: codex-rs/core/src/tools/spec_plan.rs:1558] | 经 `resolve_sandbox_permissions` 与 `justification` 一起校验。[E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:220][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:221] |
| `additional_permissions` | object | 否 | 无 | 只在 permission approvals 开启时插入。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:273][E: codex-rs/core/src/tools/handlers/shell_spec.rs:279] | 仅 feature 开启或已预批准时允许。[E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:298][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:299][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:300][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:322] |
| `justification` | `string` | 否 | 无 | `require_escalated` 时的用户可见审批问题。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:260][E: codex-rs/core/src/tools/handlers/shell_spec.rs:262] | 与 `sandbox_permissions` 一起校验。[E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:221] |
| `prefix_rule` | `array<string>` | 否 | 无 | 可复用 approval prefix。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:266][E: codex-rs/core/src/tools/handlers/shell_spec.rs:268] | 进入 `PreparedExecCommand` 与 exec policy 请求。[E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:102][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:345] |

`parameters` 使用 `JsonSchema::object(..., Some(vec!["cmd"]), Some(false))`，required 只有 `cmd`，并关闭 additional properties。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:105][E: codex-rs/core/src/tools/handlers/shell_spec.rs:107][E: codex-rs/core/src/tools/handlers/shell_spec.rs:108]

## 4 输出 schema & 截断

`exec_command` 声明 `output_schema: Some(unified_exec_output_schema())`。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:110] 该 schema 是 object，properties 包含 `chunk_id`、`wall_time_seconds`、`exit_code`、`session_id`、`original_token_count`、`output`，required 是 `wall_time_seconds` 和 `output`。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:203][E: codex-rs/core/src/tools/handlers/shell_spec.rs:232]

普通 function-call 输出由 `ExecCommandToolOutput::response_text()` 生成文本：可含 chunk id、wall time、exit code、running session id、original token count 和截断后的 `Output:`。[E: codex-rs/core/src/tools/context.rs:512][E: codex-rs/core/src/tools/context.rs:637][E: codex-rs/core/src/tools/context.rs:660]

code-mode nested result 是结构化 JSON，字段对齐 `chunk_id`、`wall_time_seconds`、`exit_code`、`session_id`、`original_token_count` 和 `output`。[E: codex-rs/core/src/tools/context.rs:581][E: codex-rs/core/src/tools/context.rs:583][E: codex-rs/core/src/tools/context.rs:596][E: codex-rs/core/src/tools/context.rs:602]

## 5 注册与门控

`add_core_tool_sources` 在 `tool_policy.require_managed_sandbox` 为真且 thread/任一 environment 不是 `PermissionProfile::Managed` 时直接返回。Guardian reviewer 的 `reviewer_tool_policy()` 设此标志和 `require_unified_exec`，allowed tools 含 `exec_command`/`write_stdin`/`environment_info`/`view_image`/`exec`/`wait`。通过后走 `add_shell_tools`。[E: codex-rs/core/src/tools/spec_plan.rs:1467][E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1493][E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/ext/guardian-reviewer/src/settings.rs:47][E: codex-rs/ext/guardian-reviewer/src/settings.rs:48][E: codex-rs/ext/guardian-reviewer/src/settings.rs:49][E: codex-rs/ext/guardian-reviewer/src/settings.rs:58][E: codex-rs/ext/guardian-reviewer/src/settings.rs:60]

`add_shell_tools` 在 `ShellTool` 关闭、模型 shell type 为 `Disabled`，或 policy 要求 unified exec 但其关闭时不注册。[E: codex-rs/core/src/tools/spec_plan.rs:1545][E: codex-rs/core/src/tools/spec_plan.rs:1548][E: codex-rs/core/src/tools/spec_plan.rs:1549][E: codex-rs/core/src/tools/spec_plan.rs:1554][E: codex-rs/core/src/tools/spec_plan.rs:1555]

`Feature::UnifiedExec` 默认 `true`。[E: codex-rs/features/src/lib.rs:1418][E: codex-rs/features/src/lib.rs:1422] 开启时注册 `ExecCommandHandler::new` + `WriteStdinHandler`；关闭时（注释写明只有 managed requirements 能保持关闭）只注册 `ExecCommandHandler::one_shot`。[E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1572][E: codex-rs/core/src/tools/spec_plan.rs:1573][E: codex-rs/core/src/tools/spec_plan.rs:1574][E: codex-rs/core/src/tools/spec_plan.rs:1578] `Feature::UnifiedExecTty` 默认 true。[E: codex-rs/features/src/lib.rs:1425][E: codex-rs/features/src/lib.rs:1429]

`ConfigShellToolType` 只剩 `UnifiedExec` 与 `Disabled`；legacy `"shell_command"` alias 反序列化为 `UnifiedExec`。[E: codex-rs/protocol/src/openai_models.rs:336][E: codex-rs/protocol/src/openai_models.rs:337][E: codex-rs/protocol/src/openai_models.rs:338]

shell-escalation / zsh-fork 路径已移除，不再有 session 级 shell mode 选择。[I]

## 6 parallel support

`ExecCommandHandler::supports_parallel_tool_calls()` 返回 `true`。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:172]

## 7 handler 走读

1. handler 只接受 `ToolPayload::Function { arguments }`，否则返回 unsupported payload。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:198][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:199][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:200]
2. 建立 `UnifiedExecContext` 并用 `selected_executor` 选 turn environment。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:208][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:214]
3. `ParsedExecCommand::parse` 解析 `workdir`、检查 native path convention 与 sandbox 要求、解析完整参数、校验 TTY 和 sandbox 权限字段。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:216][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:171][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:172][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:177][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:193][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:204][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:215][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:221]
4. 发出可能的 implicit skill invocation 事件后，`prepare` 处理 remote shell override、派生命令、设置 OneShot timeout，并合并 turn grants、校验 additional permissions 与 escalation。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:217][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:226][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:255][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:273][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:277][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:291][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:305][E: codex-rs/core/src/tools/handlers/unified_exec/preparation.rs:321]
5. `intercept_apply_patch` 在 `reserve_process_id` 之前运行；命中时直接返回 `InterceptedApplyPatchOutput`，不占用 process id。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:234][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:252][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:253][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:288]
6. 通知 command start，reserve process id，再按 `completion_timeout` 分支：OneShot 走 `exec_command_to_completion`，Interactive 走 `manager.exec_command`。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:275][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:288][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:301][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:303][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:306]
7. 取消返回 aborted 输出；sandbox denial 转成 terminal `ExecCommandToolOutput`。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:323][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:324][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:333]

## 8 hooks / edge

pre hook 以 Bash hook name 暴露原始 `cmd`，hook rewrite 把更新后的 command 写回 `cmd` 字段。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:415][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:443][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:457][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:458]

post hook 复用 unified-exec helper；默认使用 Bash hook name，若 output 声明 committed tool 为 `apply_patch`（拦截路径）则改用 apply_patch 名称并记录 parent tool use id。[E: codex-rs/core/src/tools/handlers/unified_exec.rs:135][E: codex-rs/core/src/tools/handlers/unified_exec.rs:146][E: codex-rs/core/src/tools/handlers/unified_exec.rs:149][E: codex-rs/core/src/tools/handlers/unified_exec.rs:150][E: codex-rs/core/src/tools/handlers/unified_exec.rs:152][E: codex-rs/core/src/tools/handlers/unified_exec.rs:155][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:94][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:95]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/shell_spec.rs`
- `codex-rs/core/src/tools/handlers/unified_exec.rs`
- `codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs`
- `codex-rs/core/src/tools/handlers/unified_exec/preparation.rs`
- `codex-rs/core/src/unified_exec/oneshot.rs`
- `codex-rs/core/src/tools/context.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/unified_exec/mod.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`

## 相关

- [write_stdin 工具](write-stdin.md) — 对 interactive `exec_command` 返回的 live session 写 stdin 或轮询输出。
- [shell_command（已退役）](shell-command.md) — reserved name；不再注册 handler。
- [Unified-exec 运行时](../../subsystems/core/unified-exec.md) — process manager、PTY、output chunk 与 stdin 续写机制。
