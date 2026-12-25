---
id: spine.trace-apply-patch
title: trace: apply_patch
kind: flow
tier: T0
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/apply_patch.rs, codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs, codex-rs/core/src/apply_patch.rs, codex-rs/core/src/tools/runtimes/apply_patch.rs, codex-rs/core/src/tools/orchestrator.rs, codex-rs/core/src/tools/events.rs, codex-rs/apply-patch/src/lib.rs, codex-rs/apply-patch/src/file_update.rs, codex-rs/apply-patch/src/invocation.rs, codex-rs/features/src/lib.rs, codex-rs/core/src/exec_env.rs]
symbols: [ApplyPatchRequest, intercept_apply_patch, ApplyPatchRuntime::run]
related: [spine.tool-call-anatomy, spine.shell-exec-flow, tool.apply-patch, tool.exec-command, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: f8cc658d46
---

> direct custom tool 与 `exec_command` interception 都先得到一个已验证、已带审批要求的 `ApplyPatchRequest`，随后汇合到 `execute_prepared_patch`，交给 orchestrator/runtime；底层 crate 用 `apply_patch_with_options` 写文件。现有换行符总是被保留，旧的 LF 归一化模式已移除。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:352][E: codex-rs/core/src/tools/handlers/apply_patch.rs:497][E: codex-rs/core/src/tools/handlers/apply_patch.rs:700][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:186][E: codex-rs/features/src/lib.rs:214]

```mermaid
flowchart TD
    DIRECT["custom apply_patch"] --> VERIFY1["parse + verify"]
    EXEC["exec_command interception"] --> VERIFY2["maybe_parse_apply_patch + PreToolUse hook"]
    VERIFY1 --> PREP["prepare_verified_patch"]
    VERIFY2 --> PREP
    PREP -->|Reject| MODEL["model error"]
    PREP -->|ApplyPatchRequest| SHARED["execute_prepared_patch"]
    SHARED --> BEGIN["PatchApplyBegin"]
    BEGIN --> ORCH["ToolOrchestrator::run"]
    ORCH --> RUNTIME["ApplyPatchRuntime::run"]
    RUNTIME --> LIB["apply_patch_with_options"]
    LIB --> UPDATE["file_update.rs"]
    UPDATE --> FS["filesystem delta"]
```

## 端到端步骤

1. direct handler 只接受 custom payload，选择 environment，调用 `prepare_patch_request`（`parse_patch` 后经 `verify_apply_patch_args` 按 cwd/sandbox 验证），再调用 `execute_prepared_patch`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:338][E: codex-rs/core/src/tools/handlers/apply_patch.rs:343][E: codex-rs/core/src/tools/handlers/apply_patch.rs:344][E: codex-rs/core/src/tools/handlers/apply_patch.rs:617][E: codex-rs/core/src/tools/handlers/apply_patch.rs:622][E: codex-rs/core/src/tools/handlers/apply_patch.rs:634][E: codex-rs/core/src/tools/handlers/apply_patch.rs:352]
2. `Feature::ApplyPatchPreserveLineEndings` 现为 `Stage::Removed` 的兼容 flag，补丁总是保留原换行。core 仍向 exec 环境强制写入 `CODEX_APPLY_PATCH_PRESERVE_LINE_ENDINGS=1`，只为让旧版 standalone patch 可执行文件（含远端 executor 提供的）保持同一行为。[E: codex-rs/features/src/lib.rs:214][E: codex-rs/features/src/lib.rs:1856][E: codex-rs/features/src/lib.rs:1859][E: codex-rs/core/src/exec_env.rs:76][E: codex-rs/core/src/exec_env.rs:80]
3. `exec_command` 在启动 process 前调用 `intercept_apply_patch`；`prepare_intercepted_patch` 用 `maybe_parse_apply_patch` 识别命令，非 patch 返回 `None` 继续普通执行，是 patch 时单独跑一次 `apply_patch` 的 PreToolUse hook（可改写 patch，但不能换 environment）。[E: codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs:234][E: codex-rs/core/src/tools/handlers/apply_patch.rs:456][E: codex-rs/core/src/tools/handlers/apply_patch.rs:523][E: codex-rs/core/src/tools/handlers/apply_patch.rs:530][E: codex-rs/core/src/tools/handlers/apply_patch.rs:566]
4. 两条路径共用 `prepare_verified_patch`：按 environment 的 permission profile 与已授予权限计算 changed paths 与额外写权限，`patch_approval_requirement` 得出 `Skip` / `NeedsApproval` / 拒绝，并把 action 转成 protocol file changes 装进 `ApplyPatchRequest`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:640][E: codex-rs/core/src/tools/handlers/apply_patch.rs:673][E: codex-rs/core/src/tools/handlers/apply_patch.rs:683][E: codex-rs/core/src/tools/handlers/apply_patch.rs:689][E: codex-rs/core/src/apply_patch.rs:22][E: codex-rs/core/src/apply_patch.rs:31][E: codex-rs/core/src/apply_patch.rs:44]
5. `execute_prepared_patch` 按需记录 turn diff 的 display root，创建 environment-aware emitter 发送 begin event，然后把 request 交给 `ToolOrchestrator::run`。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:700][E: codex-rs/core/src/tools/handlers/apply_patch.rs:737][E: codex-rs/core/src/tools/handlers/apply_patch.rs:742]
6. runtime 的 approval key 由 environment id 与变更路径组成，并向 orchestrator 暴露 request 自带的 approval requirement。[E: codex-rs/core/src/tools/runtimes/apply_patch.rs:38][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:140]
7. runtime 从 turn environment 取得 filesystem 和 sandbox attempt；本地且需要时先确认原生 sandbox 可用，再调用 `codex_apply_patch::apply_patch_with_options`（只有未提权时才 `follow_symlinks`）；成功或部分失败的 committed delta 都追加到 runtime。[E: codex-rs/core/src/tools/runtimes/apply_patch.rs:182][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:186][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:190][E: codex-rs/core/src/tools/runtimes/apply_patch.rs:227]
8. `apply_patch_with_options` 的 update 路径在 `file_update.rs` 用 `SourceFile` 解析原内容、应用 replacements 并写回，原文件换行得以保留。[E: codex-rs/apply-patch/src/lib.rs:329][E: codex-rs/apply-patch/src/file_update.rs:46][E: codex-rs/apply-patch/src/file_update.rs:49][E: codex-rs/apply-patch/src/file_update.rs:50]
9. sandbox denial 被规范化后返回；无论 orchestrator 成功或失败，helper 都保留 committed delta 并由 emitter 发送 finish。[E: codex-rs/core/src/tools/runtimes/apply_patch.rs:246][E: codex-rs/core/src/tools/handlers/apply_patch.rs:747][E: codex-rs/core/src/tools/handlers/apply_patch.rs:749]

## 关键边界

- `core/src/apply_patch.rs` 只给出审批要求（`patch_approval_requirement`）；真正写文件的是 `codex-rs/apply-patch`。[E: codex-rs/core/src/apply_patch.rs:16][E: codex-rs/core/src/apply_patch.rs:31][E: codex-rs/core/src/apply_patch.rs:44][E: codex-rs/apply-patch/src/lib.rs:329]
- direct 与 intercepted path 共享同一套 permission、approval、events、sandbox 和 committed-delta 实现，不存在两套写文件逻辑。[E: codex-rs/core/src/tools/handlers/apply_patch.rs:352][E: codex-rs/core/src/tools/handlers/apply_patch.rs:497][E: codex-rs/core/src/tools/handlers/apply_patch.rs:640][E: codex-rs/core/src/tools/handlers/apply_patch.rs:700]
- 换行保留现在是唯一的 file-update 语义，不再按 feature 切换。[E: codex-rs/features/src/lib.rs:1859][E: codex-rs/apply-patch/src/file_update.rs:46]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/apply_patch.rs`
- `codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs`
- `codex-rs/core/src/apply_patch.rs`
- `codex-rs/core/src/tools/runtimes/apply_patch.rs`
- `codex-rs/core/src/tools/orchestrator.rs`
- `codex-rs/core/src/tools/events.rs`
- `codex-rs/apply-patch/src/lib.rs`
- `codex-rs/apply-patch/src/file_update.rs`
- `codex-rs/apply-patch/src/invocation.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/core/src/exec_env.rs`

## 相关

- [工具调用解剖](tool-call-anatomy.md)
- [shell exec flow](shell-exec-flow.md)
- [apply_patch 工具](../surface/tools/apply-patch.md)
- [exec_command 工具](../surface/tools/exec-command.md)
