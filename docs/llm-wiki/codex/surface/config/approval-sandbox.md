---
id: config.approval-sandbox
title: 审批与沙箱设置
kind: config
tier: T1
source: [codex-rs/config/src/config_toml.rs, codex-rs/config/src/types.rs, codex-rs/config/src/permissions_toml.rs, codex-rs/protocol/src/config_types.rs, codex-rs/protocol/src/permissions.rs, codex-rs/protocol/src/protocol.rs, codex-rs/utils/cli/src/shared_options.rs, codex-rs/core/src/config/mod.rs]
symbols: [AutoReviewToml, ShellEnvironmentPolicyToml, SandboxWorkspaceWrite, PermissionsToml, PermissionProfileToml]
related: [cli.global-flags, cli.exec-mode, command.config-system, subsys.core.approval-policy, subsys.exec-sandbox.overview]
evidence: explicit
status: verified
updated: c38deaad74
---

> 审批与沙箱设置 catalog 覆盖 ConfigToml 中 command approval、approval reviewer、Guardian auto-review、browser/computer-use、shell environment、login shell、legacy sandbox 和 named permission profile 的顶层键。

## 能回答的问题

- approval policy、approvals reviewer 和 auto_review 分别对应哪些 schema 字段？
- shell environment、login shell、sandbox mode 和 workspace-write sandbox knobs 在哪里声明？
- named permission profiles 使用哪些 ConfigToml keys？
- PermissionsToml 的 profile map 和 PermissionProfileToml 的 section 形状是什么？

## Catalog 边界

当前 `ConfigToml` 有 **109** 个顶层 `pub` 字段；本节点覆盖其中 **12** 个字段。8 个 surface/config catalog 合计覆盖全部 109 个字段且不重复。[E: codex-rs/config/src/config_toml.rs:177][E: codex-rs/config/src/config_toml.rs:591]

`PermissionsToml` stores a flattened map of named permission profiles, and `PermissionProfileToml` has description, extends, workspace_roots, filesystem, network, and credentials sections.[E: codex-rs/config/src/permissions_toml.rs:118][E: codex-rs/config/src/permissions_toml.rs:24][E: codex-rs/config/src/permissions_toml.rs:25][E: codex-rs/config/src/permissions_toml.rs:112][E: codex-rs/config/src/permissions_toml.rs:113][E: codex-rs/config/src/permissions_toml.rs:114][E: codex-rs/config/src/permissions_toml.rs:115][E: codex-rs/config/src/permissions_toml.rs:116][E: codex-rs/config/src/permissions_toml.rs:117]

CLI `--approve-for-me` 不新增 ConfigToml key，而是一次性注入现有 `approvals_reviewer="auto_review"`、`approval_policy="on-request"` 和 `sandbox_mode="workspace-write"`；它与显式 sandbox/dangerous bypass 冲突。Shared CLI 另有 `--worktree`，不新增 ConfigToml key。[E: codex-rs/utils/cli/src/shared_options.rs:49][E: codex-rs/utils/cli/src/shared_options.rs:52][E: codex-rs/utils/cli/src/shared_options.rs:75][E: codex-rs/utils/cli/src/shared_options.rs:88][E: codex-rs/utils/cli/src/shared_options.rs:88]

runtime 以 canonical `PermissionProfile` 作为有效权限事实源，再从它投影 filesystem/network 与 legacy sandbox policy；因此 legacy sandbox fields 仍是兼容输入/投影面，不应被描述成独立于 permission profile 的第二套 runtime 权限。[E: codex-rs/core/src/config/mod.rs:552][E: codex-rs/core/src/config/mod.rs:4934][E: codex-rs/core/src/config/mod.rs:583][E: codex-rs/core/src/config/mod.rs:595]

## 字段 catalog

| key | Rust type | serde/schema attrs | 字段说明 | Evidence |
|---|---|---|---|---|
| `approval_policy` | `Option<AskForApproval>` | `#[schemars(with = "Option<crate::schema::ConfigAskForApproval>")]` | Command approval policy field. | [E: codex-rs/config/src/config_toml.rs:206] |
| `approvals_reviewer` | `Option<ApprovalsReviewer>` | none | Escalated approval reviewer field. | [E: codex-rs/config/src/config_toml.rs:211] |
| `auto_review` | `Option<AutoReviewToml>` | `#[serde(default)]` | Guardian auto-review configuration field. | [E: codex-rs/config/src/config_toml.rs:215] |
| `browser_use` | `Option<BrowserUseConfigToml>` | none | Browser-use connector configuration. | [E: codex-rs/config/src/config_toml.rs:217] |
| `computer_use` | `Option<ComputerUseConfigToml>` | none | Computer-use connector configuration. | [E: codex-rs/config/src/config_toml.rs:219] |
| `shell_environment_policy` | `ShellEnvironmentPolicyToml` | `#[serde(default)]` | Shell environment policy field. | [E: codex-rs/config/src/config_toml.rs:222] |
| `allow_login_shell` | `Option<bool>` | none | Login-shell permission toggle for shell-based tools. Comment says default `true` when unset; deserialize is plain `Option<bool>` with no serde default — later config load applies the default. | [E: codex-rs/config/src/config_toml.rs:232] |
| `sandbox_mode` | `Option<SandboxMode>` | none | Sandbox mode selector. | [E: codex-rs/config/src/config_toml.rs:235] |
| `allow_symlinked_codex_home` | `Option<bool>` | none | Allow macOS sandbox writable roots at or beneath CODEX_HOME to traverse symlinks. Host user-config only; defaults false; no effect on Linux/Windows. | [E: codex-rs/config/src/config_toml.rs:242] |
| `sandbox_workspace_write` | `Option<SandboxWorkspaceWrite>` | none | Workspace-write sandbox configuration. | [E: codex-rs/config/src/config_toml.rs:245] |
| `default_permissions` | `Option<String>` | none | Default named permissions profile. | [E: codex-rs/config/src/config_toml.rs:250] |
| `permissions` | `Option<PermissionsToml>` | `#[serde(default)]` | Named permissions profile map. | [E: codex-rs/config/src/config_toml.rs:254] |

## Sources

- `codex-rs/config/src/config_toml.rs`
- `codex-rs/config/src/types.rs`
- `codex-rs/config/src/permissions_toml.rs`
- `codex-rs/protocol/src/config_types.rs`
- `codex-rs/protocol/src/permissions.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/utils/cli/src/shared_options.rs`
- `codex-rs/core/src/config/mod.rs`

## 相关

- `cli.global-flags`
- `cli.exec-mode`
- `command.config-system`
- `subsys.core.approval-policy`
- `subsys.exec-sandbox.overview`
