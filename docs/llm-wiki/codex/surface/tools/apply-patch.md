---
id: tool.apply-patch
title: apply_patch 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/core/src/tools/handlers/apply_patch_spec.rs, codex-rs/core/assets/tools/apply_patch.lark, codex-rs/core/src/tools/handlers/apply_patch.rs, codex-rs/core/src/apply_patch.rs, codex-rs/core/src/tools/runtimes/apply_patch.rs, codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs, codex-rs/core/src/tools/router.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/apply-patch/src/invocation.rs, codex-rs/apply-patch/src/parser.rs, codex-rs/apply-patch/src/streaming_parser.rs, codex-rs/apply-patch/src/lib.rs, codex-rs/core/src/tools/approvals.rs]
symbols: [ApplyPatchHandler, create_apply_patch_freeform_tool, APPLY_PATCH_LARK_GRAMMAR, verify_apply_patch_args, prepare_intercepted_patch, prepare_patch_request, execute_prepared_patch, patch_approval_requirement]
related: [tool.exec-command, tool.shell-command, subsys.core.tool-system, subsys.core.tool-router, subsys.exec-sandbox.apply-patch-engine]
evidence: explicit
status: verified
updated: c38deaad74
---

> `apply_patch` 是 Codex 的 freeform custom tool 文件编辑 surface：模型提交完整 patch envelope，handler 只接受 `ToolPayload::Custom`，解析后按 patch 指定的 environment 校验文件系统与 sandbox，得出审批要求，再经 `ToolOrchestrator` 交给 `ApplyPatchRuntime` 写入。Lark grammar 位于 `core/assets/tools/apply_patch.lark`。[E: codex-rs/core/src/tools/handlers/apply_patch_spec.rs:5][E: codex-rs/core/src/tools/handlers/apply_patch.rs:338][E: codex-rs/core/src/tools/handlers/apply_patch.rs:344][E: codex-rs/core/src/tools/handlers/apply_patch.rs:352][E: codex-rs/core/src/tools/handlers/apply_patch.rs:741][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:186]

## 能回答的问题

- `apply_patch` 的 wire name、ToolSpec 类型、grammar 和 handler 是什么？
- 它何时由 `spec_plan.rs` 暴露，如何支持 multiple environment？
- patch envelope grammar、environment id preamble、解析与验证路径在哪里？
- 行结尾如何处理，`ApplyPatchPreserveLineEndings` 现在是什么状态？
- handler 如何计算涉及路径、合并 turn/session permissions 并触发 approval runtime？
- `exec_command` 为什么仍会拦截 `apply_patch` 命令？
- 它是否支持 parallel tool calls？

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | `ApplyPatchHandler::tool_name()` 返回 plain `"apply_patch"`；schema constructor 也把 `FreeformTool.name` 设为 `"apply_patch"`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:309][E: codex-rs/core/src/tools/handlers/apply_patch_spec.rs:19] |
| concrete handler | `ApplyPatchHandler` 保存 `multi_environment`，`spec()` 调用 `create_apply_patch_freeform_tool(self.multi_environment)`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:70][E: codex-rs/core/src/tools/handlers/apply_patch.rs:313] |
| ToolSpec | 当前 constructor 返回 `ToolSpec::Freeform(FreeformTool { ... })`；`ToolSpec` 的 freeform variant 序列化为 Responses API custom tool。[E: codex-rs/core/src/tools/handlers/apply_patch_spec.rs:18] |
| handler exposure | `ApplyPatchHandler` 没有覆盖 `exposure()`，因此使用 `ToolExecutor` 默认 `Direct`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:307][E: codex-rs/tools/src/tool_executor.rs:127] |

## 2 用途定位

`apply_patch` 把模型的文件编辑意图限制在显式 patch grammar 内。handler 经 `prepare_patch_request` 调 `parse_patch`，再用 `verify_apply_patch_args` 在选中 environment 的 cwd、filesystem 和 sandbox context 上验证 add/delete/update/move 所需内容。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:344][E: codex-rs/core/src/tools/handlers/apply_patch.rs:622][E: codex-rs/core/src/tools/handlers/apply_patch.rs:632][E: codex-rs/core/src/tools/handlers/apply_patch.rs:633][E: codex-rs/core/src/tools/handlers/apply_patch.rs:634]

验证通过后 `prepare_verified_patch` 计算变更路径、额外写权限和审批要求，组成 `ApplyPatchRequest`；direct 与 intercepted 两条路径都由 `execute_prepared_patch` 执行。runtime 最终通过 turn environment filesystem 调用 `codex_apply_patch::apply_patch_with_options`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:352][E: codex-rs/core/src/tools/handlers/apply_patch.rs:497][E: codex-rs/core/src/tools/handlers/apply_patch.rs:656][E: codex-rs/core/src/tools/handlers/apply_patch.rs:672][E: codex-rs/core/src/tools/handlers/apply_patch.rs:683][E: codex-rs/core/src/tools/handlers/apply_patch.rs:690][E: codex-rs/core/src/tools/handlers/apply_patch.rs:700][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:182][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:186]

## 3 输入 grammar

`create_apply_patch_freeform_tool` 把 `core/assets/tools/apply_patch.lark` 作为 grammar definition 暴露给模型，并在 description 中明确要求不要用 JSON 包裹 patch。[E: codex-rs/core/src/tools/handlers/apply_patch_spec.rs:5][E: codex-rs/core/src/tools/handlers/apply_patch_spec.rs:9][E: codex-rs/core/src/tools/handlers/apply_patch_spec.rs:20]

基础 grammar 要求 `start: begin_patch hunk+ end_patch`；begin/end marker 分别是 `*** Begin Patch` 和 `*** End Patch`，end 允许可选 LF。[E: codex-rs/core/assets/tools/apply_patch.lark:1][E: codex-rs/core/assets/tools/apply_patch.lark:2][E: codex-rs/core/assets/tools/apply_patch.lark:3] hunk 可以是 add、delete 或 update；add 要求至少一行 `+` 内容，update 允许可选 `*** Move to:` 和 change block。[E: codex-rs/core/assets/tools/apply_patch.lark:5][E: codex-rs/core/assets/tools/apply_patch.lark:6][E: codex-rs/core/assets/tools/apply_patch.lark:8][E: codex-rs/core/assets/tools/apply_patch.lark:13]

当 `ToolEnvironmentMode::Multiple` 生效时，spec constructor 会把 start rule 改写为允许 `*** Environment ID: ...` preamble；资产文件本身不含 `environment_id` 规则。parser/streaming parser 会保存该 environment id，并拒绝重复或空 id。[E: codex-rs/core/src/tools/spec_plan.rs:1858][E: codex-rs/core/src/tools/handlers/apply_patch_spec.rs:11][E: codex-rs/apply-patch/src/parser.rs:200][E: codex-rs/apply-patch/src/streaming_parser.rs:88][E: codex-rs/apply-patch/src/streaming_parser.rs:94]

## 4 输出与错误

freeform tool 没有单独的 JSON output schema。`patch_approval_requirement` 把 safety 结果映射为 `Skip`（AutoApprove）、`NeedsApproval`（AskUser）或直接返回 `patch rejected: ...`。orchestrator 完成后 emitter 把 runtime output 转成模型文本，失败时保留已 committed 的 delta。[E: codex-rs/core/src/apply_patch.rs:22][E: codex-rs/core/src/apply_patch.rs:31][E: codex-rs/core/src/apply_patch.rs:35][E: codex-rs/core/src/apply_patch.rs:39][E: codex-rs/core/src/apply_patch.rs:44][E: codex-rs/core/src/apply_patch.rs:45][E: codex-rs/core/src/tools/handlers/apply_patch.rs:745][E: codex-rs/core/src/tools/handlers/apply_patch.rs:747][E: codex-rs/core/src/tools/handlers/apply_patch.rs:749]

parse/verification 错误统一带 `apply_patch verification failed: ...` 前缀。隐式调用（只给 patch 正文、没有 `apply_patch` 命令）按错误返回；shell parse error 或非 apply_patch 命令则返回 `None`，交回 `exec_command` 正常执行。拦截路径在执行 patch 之前（准备阶段）的 model error 会改记为 `FailedBeforeExecution`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:519][E: codex-rs/core/src/tools/handlers/apply_patch.rs:520][E: codex-rs/core/src/tools/handlers/apply_patch.rs:532][E: codex-rs/core/src/tools/handlers/apply_patch.rs:533][E: codex-rs/core/src/tools/handlers/apply_patch.rs:540][E: codex-rs/core/src/tools/handlers/apply_patch.rs:542][E: codex-rs/core/src/tools/handlers/apply_patch.rs:544][E: codex-rs/core/src/tools/handlers/apply_patch.rs:483][E: codex-rs/core/src/tools/handlers/apply_patch.rs:484]

## 5 注册与门控

`add_core_tool_sources` 调用 `add_core_utility_tools`；后者在 model info 指定 `apply_patch_tool_type` 时注册 `ApplyPatchHandler`。[E: codex-rs/core/src/tools/spec_plan.rs:1495][E: codex-rs/core/src/tools/spec_plan.rs:1857][E: codex-rs/core/src/tools/spec_plan.rs:1859]

Guardian reviewer 的 `reviewer_tool_policy().allowed_tools` 不含 `apply_patch`，因此 reviewer turn 不会把它暴露给模型。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/ext/guardian-reviewer/src/settings.rs:45][E: codex-rs/ext/guardian-reviewer/src/settings.rs:47][E: codex-rs/ext/guardian-reviewer/src/settings.rs:49][E: codex-rs/ext/guardian-reviewer/src/settings.rs:58]

补丁应用现在总是保留文件原有行结尾：`Feature::ApplyPatchPreserveLineEndings` 是 `Stage::Removed` 的兼容标记，`apply_patch_file_update_mode` 与 LF 归一化模式已移除。环境变量 `CODEX_APPLY_PATCH_PRESERVE_LINE_ENDINGS` 只为旧版 standalone 可执行文件保留。[E: codex-rs/features/src/lib.rs:214][E: codex-rs/features/src/lib.rs:1856][E: codex-rs/features/src/lib.rs:1859][E: codex-rs/apply-patch/src/lib.rs:57][E: codex-rs/apply-patch/src/lib.rs:58]

`ApplyPatchHandler` 默认 Direct exposure，因此除非被 code-mode-only surface 隐藏，否则进入模型可见 specs。[E: codex-rs/tools/src/tool_executor.rs:127]

## 6 parallel support

`ApplyPatchHandler` 的 `ToolExecutor` impl 只定义 `tool_name`、`spec`、`handle`，没有 `supports_parallel_tool_calls()` override，因此使用 trait 默认 false。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:307][E: codex-rs/core/src/tools/handlers/apply_patch.rs:308][E: codex-rs/core/src/tools/handlers/apply_patch.rs:312][E: codex-rs/core/src/tools/handlers/apply_patch.rs:316][E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/core/src/tools/router.rs:292][E: codex-rs/core/src/tools/router.rs:294]

## 7 handler 走读

1. handler 只接受 `ToolPayload::Custom { input }`；其它 payload 返回 unsupported payload。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:338][E: codex-rs/core/src/tools/handlers/apply_patch.rs:339][E: codex-rs/core/src/tools/handlers/apply_patch.rs:340]
2. `environments_for_input` 预解析 patch，用其中的 environment id 解析目标 environment；多 environment 下缺少 id 时返回带示例格式的提示。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:358][E: codex-rs/core/src/tools/handlers/apply_patch.rs:367][E: codex-rs/core/src/tools/handlers/apply_patch.rs:370][E: codex-rs/core/src/tools/handlers/apply_patch.rs:372][E: codex-rs/core/src/tools/handlers/apply_patch.rs:375][E: codex-rs/core/src/tools/handlers/apply_patch.rs:379]
3. `prepare_patch_request` 解析并验证：从 selected environment 取 filesystem 和 sandbox context，按 environment cwd 解析 hunk 路径。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:343][E: codex-rs/core/src/tools/handlers/apply_patch.rs:344][E: codex-rs/core/src/tools/handlers/apply_patch.rs:617][E: codex-rs/core/src/tools/handlers/apply_patch.rs:622][E: codex-rs/core/src/tools/handlers/apply_patch.rs:632][E: codex-rs/core/src/tools/handlers/apply_patch.rs:633][E: codex-rs/core/src/tools/handlers/apply_patch.rs:634]
4. `prepare_verified_patch` 读取该 environment 的 granted permissions，计算 effective filesystem policy，为 sandbox 未允许的写路径生成 additional permissions。remote environment 走 `ExecutorManaged` 路由。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:647][E: codex-rs/core/src/tools/handlers/apply_patch.rs:648][E: codex-rs/core/src/tools/handlers/apply_patch.rs:657][E: codex-rs/core/src/tools/handlers/apply_patch.rs:661][E: codex-rs/core/src/tools/handlers/apply_patch.rs:672][E: codex-rs/core/src/tools/handlers/apply_patch.rs:676]
5. `patch_approval_requirement` 决定 auto approve、ask user 或 reject；协议变更中路径无法无歧义表示时拒绝。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:683][E: codex-rs/core/src/tools/handlers/apply_patch.rs:689][E: codex-rs/core/src/apply_patch.rs:22][E: codex-rs/core/src/apply_patch.rs:53][E: codex-rs/core/src/apply_patch.rs:59][E: codex-rs/core/src/apply_patch.rs:92][E: codex-rs/core/src/apply_patch.rs:93]
6. `execute_prepared_patch` 发出 begin 事件，用 `ToolOrchestrator` 运行 `ApplyPatchRuntime`，再由 emitter finish 产出最终文本。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:737][E: codex-rs/core/src/tools/handlers/apply_patch.rs:739][E: codex-rs/core/src/tools/handlers/apply_patch.rs:740][E: codex-rs/core/src/tools/handlers/apply_patch.rs:741][E: codex-rs/core/src/tools/handlers/apply_patch.rs:749]
7. runtime 的 `ApplyPatchApprovalKey` 包含 environment id 与路径，由 `core/src/tools/approvals.rs` 按文件路径逐个生成审批缓存键。[E: codex-rs/core/src/tools/runtimes/apply_patch.rs:38][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:39][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:40][E: codex-rs/core/src/tools/approvals.rs:338][E: codex-rs/core/src/tools/approvals.rs:339]
8. PreToolUse hook 可改写 patch 内容，但不能改变目标 environment。开启 `Feature::ApplyPatchStreamingEvents` 时，参数流式到达期间发 `PatchApplyUpdated` 事件。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:397][E: codex-rs/core/src/tools/handlers/apply_patch.rs:406][E: codex-rs/core/src/tools/handlers/apply_patch.rs:412][E: codex-rs/core/src/tools/handlers/apply_patch.rs:98][E: codex-rs/core/src/tools/handlers/apply_patch.rs:104]

## 8 shell / unified-exec 拦截

虽然模型侧 `apply_patch` 已是 custom tool，`exec_command` 仍会识别命令形式的 `apply_patch`：`intercept_apply_patch` 在 `reserve_process_id` 之前运行，命中时直接返回 `InterceptedApplyPatchOutput`，不占用 process id。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:234][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:252][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:253][E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:288]

命令解析由 `codex-apply-patch` 的 `maybe_parse_apply_patch` 完成，支持直接 `apply_patch <patch>` 与 shell heredoc，命令名包含 `"apply_patch"` 和 `"applypatch"`。拦截路径对内层 patch 单独运行 `apply_patch` 的 PreToolUse hooks（外层命令已过 Bash hooks），之后与 custom handler 共用验证、权限和执行逻辑。[E: codex-rs/apply-patch/src/invocation.rs:31][E: codex-rs/apply-patch/src/invocation.rs:108][E: codex-rs/apply-patch/src/invocation.rs:111][E: codex-rs/core/src/tools/handlers/apply_patch.rs:530][E: codex-rs/core/src/tools/handlers/apply_patch.rs:566][E: codex-rs/core/src/tools/handlers/apply_patch.rs:572][E: codex-rs/core/src/tools/handlers/apply_patch.rs:606][E: codex-rs/core/src/tools/handlers/apply_patch.rs:609][E: codex-rs/core/src/tools/handlers/apply_patch.rs:610]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`
- `codex-rs/core/src/tools/handlers/apply_patch_spec.rs`
- `codex-rs/core/assets/tools/apply_patch.lark`
- `codex-rs/core/src/tools/handlers/apply_patch.rs`
- `codex-rs/core/src/apply_patch.rs`
- `codex-rs/core/src/tools/runtimes/apply_patch.rs`
- `codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/apply-patch/src/invocation.rs`
- `codex-rs/apply-patch/src/parser.rs`
- `codex-rs/apply-patch/src/streaming_parser.rs`
- `codex-rs/apply-patch/src/lib.rs`
- `codex-rs/core/src/tools/approvals.rs`

## 相关

- [exec_command 工具](exec-command.md) — unified-exec command path 仍会拦截 shell 形式的 apply_patch。
- [shell_command（已退役）](shell-command.md) — 已不再注册 handler，也不再承担 apply_patch 拦截。
