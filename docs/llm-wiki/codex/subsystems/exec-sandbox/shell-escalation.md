---
id: subsys.exec-sandbox.shell-escalation
title: Unix shell escalation（已移除）
kind: subsystem
tier: T2
source: [codex-rs/features/src/lib.rs, codex-rs/core/src/config/managed_features.rs]
symbols: [Feature::ShellZshFork, Feature::UnifiedExecZshFork]
related: [subsys.exec-sandbox.shell-parsing, subsys.exec-sandbox.execpolicy-dsl, subsys.exec-sandbox.arg0-dispatch, spine.shell-exec-flow]
evidence: explicit
status: verified
updated: f8cc658d46
---

> patched zsh 的 execve 拦截后端（`codex-shell-escalation` crate、`codex-execve-wrapper`、`EXEC_WRAPPER` / `CODEX_ESCALATE_SOCKET` 协议、core 的 zsh-fork runtime）已从 Codex 移除；shell 命令现在走标准 shell executor。仅剩被忽略的兼容 feature flag。[E: codex-rs/features/src/lib.rs:204][E: codex-rs/features/src/lib.rs:1000][E: codex-rs/features/src/lib.rs:1002]

## 能回答的问题

- Codex 还有 `Run` / `Escalate` / `Deny` 的 execve 拦截吗？
- `shell_zsh_fork`、`unified_exec_zsh_fork` 配置现在会怎样？
- 命令级 sandbox/approval 逻辑现在看哪里？

## 现状

- `Feature::ShellZshFork` 与 `Feature::UnifiedExecZshFork` 的 stage 是 `Removed`，默认关闭。[E: codex-rs/features/src/lib.rs:1434][E: codex-rs/features/src/lib.rs:1435][E: codex-rs/features/src/lib.rs:1441][E: codex-rs/features/src/lib.rs:1442]
- config 里写这两个 key 只记录 legacy usage 并跳过，提示信息要求从 `[features]` 删除。[E: codex-rs/features/src/lib.rs:864][E: codex-rs/features/src/lib.rs:868][E: codex-rs/features/src/lib.rs:1001][E: codex-rs/features/src/lib.rs:1002]
- managed requirements 中的这两个 key 同样被忽略并给出警告。[E: codex-rs/core/src/config/managed_features.rs:330]
- 命令级策略判定见 `subsys.exec-sandbox.execpolicy-dsl`，sandbox 转换见 `subsys.exec-sandbox.overview`。[I]

## Sources

- `codex-rs/features/src/lib.rs`
- `codex-rs/core/src/config/managed_features.rs`

## 相关

- `subsys.exec-sandbox.shell-parsing`
- `subsys.exec-sandbox.execpolicy-dsl`
- `subsys.exec-sandbox.arg0-dispatch`
- `spine.shell-exec-flow`
