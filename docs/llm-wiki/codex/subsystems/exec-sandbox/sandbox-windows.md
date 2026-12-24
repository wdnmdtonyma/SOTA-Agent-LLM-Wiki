---
id: subsys.exec-sandbox.sandbox-windows
title: Windows sandbox
kind: subsystem
tier: T2
source: [codex-rs/windows-sandbox-rs/src/lib.rs, codex-rs/windows-sandbox-rs/src/desktop.rs, codex-rs/windows-sandbox-rs/src/deny_read_resolver.rs, codex-rs/windows-sandbox-rs/src/resolved_permissions.rs, codex-rs/windows-sandbox-rs/src/setup_provisioning.rs, codex-rs/mxc-sandbox/src/lib.rs, codex-rs/windows-sandbox-service/src/lib.rs, codex-rs/windows-sandbox-service/src/main.rs, codex-rs/sandboxing/src/manager.rs, codex-rs/sandboxing/src/windows.rs, codex-rs/sandboxing/src/windows_mxc.rs, codex-rs/features/src/lib.rs, codex-rs/app-server/src/request_processors/windows_sandbox_processor.rs, codex-rs/tui/src/app/platform_actions.rs, codex-rs/exec-server/src/process_sandbox.rs, codex-rs/arg0/src/lib.rs, codex-rs/core/src/config/windows_sandbox_config.rs, codex-rs/protocol/src/permissions.rs, codex-rs/protocol/src/sandbox.rs, codex-rs/utils/pty/src/process.rs, codex-rs/core/src/context/world_state/environment.rs]
symbols: [run_windows_sandbox_capture, ResolvedWindowsSandboxPermissions, token_mode_for_permission_profile, Feature::WindowsSandboxService, create_command_args, is_available, SandboxType::WindowsMxc, setup_helper_main, RunMode]
related: [subsys.exec-sandbox.overview, subsys.exec-sandbox.exec-server, spine.shell-exec-flow]
evidence: explicit
status: verified
updated: c38deaad74
---

> Windows sandbox 有两条可执行 backend：`WindowsRestrictedToken`（restricted token / ACL / 可选 private desktop / elevated runner）和 `SandboxType::WindowsMxc`（把 argv 包成 MXC helper）。TUI setup 走 app-server `WindowsSandboxSetupStart`，elevated provisioning 实现在 `setup_provisioning.rs`。[E: codex-rs/protocol/src/sandbox.rs:33][E: codex-rs/protocol/src/sandbox.rs:34][E: codex-rs/sandboxing/src/manager.rs:668][E: codex-rs/tui/src/app/platform_actions.rs:202][E: codex-rs/windows-sandbox-rs/src/lib.rs:197]

## 能回答的问题

- Windows sandbox 支持哪些 policy preset，拒绝哪些 policy？
- legacy restricted-token path 与 elevated runner path 的 spawn 差异是什么？
- `codex-mxc-sandbox` 与 `windows-sandbox-service` 各自承担什么？
- `Feature::windows_sandbox_service` 何时参与 elevated provisioning？
- token、capability SID、workspace ACL、null device allow 是怎样组合的？
- Windows sandbox 在非 Windows target 上的行为是什么？

## 职责边界

`SandboxManager::select_initial` 在 Windows 上先 `windows_mxc::record_availability_once`；若传入 `windows_sandbox_type == SandboxType::WindowsMxc` 则选 MXC，否则才落到 `get_platform_sandbox` 的 `WindowsRestrictedToken` / `None`。[E: codex-rs/sandboxing/src/manager.rs:432][E: codex-rs/sandboxing/src/manager.rs:437][E: codex-rs/sandboxing/src/manager.rs:440] `transform` 对 `WindowsMxc` 走 `Mxc` backend，用 `codex_mxc_sandbox::create_command_args` 生成 helper argv，并把 policy/managed network 编进 launcher env；对 `WindowsRestrictedToken` 走 `WindowsToken` backend：filesystem helper 被包成 argv wrapper，配置了 token session 时生成 Windows session（`WrappedSandboxCommand` 需用 session launcher）。非 Windows 编译目标保持原始 argv。[E: codex-rs/sandboxing/src/manager.rs:668][E: codex-rs/sandboxing/src/manager.rs:685][E: codex-rs/sandboxing/src/manager.rs:693][E: codex-rs/sandboxing/src/windows.rs:52][E: codex-rs/sandboxing/src/windows.rs:58][E: codex-rs/sandboxing/src/windows_mxc.rs:17][E: codex-rs/mxc-sandbox/src/lib.rs:71] Restricted-token spawn 仍在 `codex-rs/windows-sandbox-rs`。[I]

Windows policy resolution starts from a managed `PermissionProfile`: `ResolvedWindowsSandboxPermissions::try_from_permission_profile` rejects non-managed profiles and non-restricted filesystem policies, `try_from_permission_profile_for_workspace_roots` materializes workspace-root entries, and `token_mode_for_permission_profile` rejects full-disk write access before choosing read-only or writable-root capability token mode.[E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:39][E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:50][E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:63][E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:70][E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:83]

Managed deny-read rules 不能走 unelevated restricted-token path：`resolve_windows_deny_read_paths` 得到非空路径时直接拒绝。deny-read 必须用 elevated backend。[E: codex-rs/sandboxing/src/windows.rs:159][E: codex-rs/sandboxing/src/windows.rs:173][E: codex-rs/sandboxing/src/windows.rs:175]

`codex-mxc-sandbox` 同时负责 native process-security 探测与 command wrapping：`is_available()` 在 Windows 上查 process-security 是否 usable，非 Windows 恒为 false；`create_command_args` 校验 managed network（需非空非零 proxy ports 且 `allow_local_binding`）后 `transport::encode` `MxcCommand`。[E: codex-rs/mxc-sandbox/src/lib.rs:116][E: codex-rs/mxc-sandbox/src/lib.rs:71][E: codex-rs/mxc-sandbox/src/lib.rs:83] argv1 `CODEX_WINDOWS_MXC_ARG1` 在 `arg0_dispatch` 里进 `run_windows_mxc_main`。[E: codex-rs/arg0/src/lib.rs:115][E: codex-rs/arg0/src/lib.rs:116] `record_availability_once` 上报 `codex.windows_mxc.available`。[E: codex-rs/sandboxing/src/windows_mxc.rs:81][E: codex-rs/sandboxing/src/windows_mxc.rs:89] exec-server 在 `windows_sandbox_selection == Mxc` 时先拒绝自定义 `arg0`、再要求 `windows_mxc_available()`；随后仍走 `prepare_managed_network`，并不硬拒 managed network / proxy。[E: codex-rs/exec-server/src/process_sandbox.rs:63][E: codex-rs/exec-server/src/process_sandbox.rs:68][E: codex-rs/exec-server/src/process_sandbox.rs:125]

`windows-sandbox-service` 是独立 Windows 服务 crate：`RunMode::Service`（debug 还有 `Foreground`）走 `codex_windows_sandbox_service::run`；非 Windows 直接 bail。[E: codex-rs/windows-sandbox-service/src/lib.rs:24][E: codex-rs/windows-sandbox-service/src/lib.rs:30][E: codex-rs/windows-sandbox-service/src/lib.rs:34][E: codex-rs/windows-sandbox-service/src/lib.rs:43][E: codex-rs/windows-sandbox-service/src/main.rs:5] `Feature::WindowsSandboxService` 的 key 是 `windows_sandbox_service`，UnderDevelopment，默认关闭。[E: codex-rs/features/src/lib.rs:653][E: codex-rs/features/src/lib.rs:1935][E: codex-rs/features/src/lib.rs:1936][E: codex-rs/features/src/lib.rs:1937] Elevated setup 在 Windows 上、`registered_core_requested()` 或该 feature 开启、且不是 workload identity 时才会尝试经安装服务做 provisioning。[E: codex-rs/app-server/src/request_processors/windows_sandbox_processor.rs:156][E: codex-rs/app-server/src/request_processors/windows_sandbox_processor.rs:158] TUI `begin_windows_sandbox_setup` 发 `ClientRequest::WindowsSandboxSetupStart`，不本地 spawn setup helper。[E: codex-rs/tui/src/app/platform_actions.rs:202] setup helper 入口从旧 `bin/setup_main/win.rs` 迁到 `setup_provisioning.rs`，由 `setup_helper_main` 重导出。[E: codex-rs/windows-sandbox-rs/src/lib.rs:193][E: codex-rs/windows-sandbox-rs/src/lib.rs:197]

## 关键 crate/文件

- `codex-rs/windows-sandbox-rs/src/lib.rs`: Windows sandbox APIs、`setup_helper_main`、non-Windows stub。[E: codex-rs/windows-sandbox-rs/src/lib.rs:197][E: codex-rs/windows-sandbox-rs/src/lib.rs:1075]
- `codex-rs/windows-sandbox-rs/src/setup_provisioning.rs`: elevated/unelevated setup helper（原 `bin/setup_main/win.rs`）。[E: codex-rs/windows-sandbox-rs/src/setup_provisioning.rs:530]
- `codex-rs/windows-sandbox-rs/src/resolved_permissions.rs`: managed profile → Windows token mode。[E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:39]
- `codex-rs/mxc-sandbox/src/lib.rs`: MXC wrap + availability。[E: codex-rs/mxc-sandbox/src/lib.rs:71][E: codex-rs/mxc-sandbox/src/lib.rs:116]
- `codex-rs/windows-sandbox-service/src/lib.rs`: 安装服务入口。[E: codex-rs/windows-sandbox-service/src/lib.rs:30]
- `codex-rs/sandboxing/src/manager.rs`: 按 `SandboxType` 分派到 `Mxc` / `WindowsToken` backend。[E: codex-rs/sandboxing/src/manager.rs:668][E: codex-rs/sandboxing/src/manager.rs:693]
- `codex-rs/sandboxing/src/windows.rs`: unelevated deny-read 拒绝。[E: codex-rs/sandboxing/src/windows.rs:173]
- `codex-rs/core/src/config/windows_sandbox_config.rs`: config mode → (`SandboxType`, `WindowsSandboxLevel`)；`mxc` mode 映射到 `WindowsMxc` + `Disabled` level。[E: codex-rs/core/src/config/windows_sandbox_config.rs:86][E: codex-rs/core/src/config/windows_sandbox_config.rs:116]

## 数据模型

- `ResolvedWindowsSandboxPermissions`: managed restricted filesystem + network 的 Windows 解析结果。[E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:62]
- `WindowsSandboxTokenMode`: `ReadOnlyCapability` 或 `WritableRootsCapability`。[E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:56][E: codex-rs/windows-sandbox-rs/src/resolved_permissions.rs:58]
- `MxcCommand`: helper payload（permissions、cwd、managed_network、command）。[E: codex-rs/mxc-sandbox/src/lib.rs:50]
- `RunMode`: 服务 `Service` / debug `Foreground`。[E: codex-rs/windows-sandbox-service/src/lib.rs:23]

## 控制流

1. `select_initial` 在 Windows 上先记录 MXC availability；已选 `WindowsMxc` 时返回 MXC，否则 `get_platform_sandbox`。[E: codex-rs/sandboxing/src/manager.rs:432][E: codex-rs/sandboxing/src/manager.rs:437][E: codex-rs/sandboxing/src/manager.rs:440]
2. `transform` 对 `WindowsMxc`：`is_available()` 为 false 或要求 managed network 却没有 executor-local proxy 时返回 `WindowsMxcPreparation`，否则由 `Mxc` backend 包装 argv。[E: codex-rs/sandboxing/src/manager.rs:669][E: codex-rs/sandboxing/src/manager.rs:675][E: codex-rs/sandboxing/src/windows_mxc.rs:28]
3. `WindowsRestrictedToken` 上的 managed network 要求 level 为 `Elevated`，否则报 preparation error。[E: codex-rs/sandboxing/src/manager.rs:585][E: codex-rs/sandboxing/src/manager.rs:588]
4. Legacy capture 用 restricted token + ACL；elevated path 经 runner IPC 在 sandbox user 下再建 token。[I]
5. Unelevated path 遇到 deny-read 或 split read restriction 直接拒绝。[E: codex-rs/sandboxing/src/windows.rs:151][E: codex-rs/sandboxing/src/windows.rs:173]
6. TUI setup 经 app-server；elevated 可选走 `windows-sandbox-service`。[E: codex-rs/tui/src/app/platform_actions.rs:202][E: codex-rs/app-server/src/request_processors/windows_sandbox_processor.rs:158]
7. `ProcessDriver::signal` 在 Windows 上成功后移除 killer，避免 Drop 重复 terminate。[E: codex-rs/utils/pty/src/process.rs:236][E: codex-rs/utils/pty/src/process.rs:246]

## 设计动机与权衡

- `WindowsMxc` 是独立 `SandboxType`，不是 restricted-token 的探测旁路；调用方必须把 `windows_sandbox_type` 设为 MXC。[E: codex-rs/protocol/src/sandbox.rs:34][E: codex-rs/sandboxing/src/manager.rs:437][I]
- 安装服务把 elevated provisioning 从调用进程拆出，feature 默认关闭。[E: codex-rs/features/src/lib.rs:1937][I]
- WRITE_RESTRICTED token 的 capability deny-read ACE 不参与 read check，所以 deny-read 必须 elevated。[E: codex-rs/sandboxing/src/windows.rs:151][E: codex-rs/sandboxing/src/windows.rs:173]

## MXC 选择与 requirements

`windows.require_mxc = true` 时若本机有效 backend 不是 `WindowsMxc` 则配置加载报错；`windows.allow_mxc = false` 排除 MXC。本机有效 backend 由 `resolve_windows_sandbox_type(configured, prefer_mxc)` 决定，`prefer_mxc` 优先选 MXC；remote executor 继承配置值而非本机偏好。[E: codex-rs/core/src/config/windows_sandbox_config.rs:46][E: codex-rs/core/src/config/windows_sandbox_config.rs:138][E: codex-rs/core/src/config/windows_sandbox_config.rs:63]

## Private desktop 与 deny-read resolver

`desktop.rs` 创建 `CodexSandboxDesktop-*` private desktop；这是窗口隔离，不是 restricted token 本身。[I]

`deny_read_resolver.rs` `expand_windows_deny_read_paths` 把 deny-read glob 展开成现有路径快照。[E: codex-rs/windows-sandbox-rs/src/deny_read_resolver.rs:44]legacy restricted-token 路径遇到非空 deny-read 仍直接拒绝。[E: codex-rs/sandboxing/src/windows.rs:173]

## Model-visible PowerShell version

Windows sandbox crate **不**探测 PowerShell 版本。`Feature::PowerShellShellVersion` 打开且当前单本地环境是 PowerShell 时，`EnvironmentsState` 才把版本写进 env context `<shell_version>`。[E: codex-rs/features/src/lib.rs:241][E: codex-rs/features/src/lib.rs:1464][E: codex-rs/core/src/context/world_state/environment.rs:123][E: codex-rs/core/src/context/world_state/environment.rs:573]

## Windows permission/path portability

Symbolic `FileSystemSpecialPath::SlashTmp` 是 protocol 层 special token，不是字面 `/tmp`。[E: codex-rs/protocol/src/permissions.rs:211] Writable project roots 下默认保护 `.git` / `.agents` / `.codex` / `.aws`。[E: codex-rs/protocol/src/permissions.rs:63][E: codex-rs/protocol/src/permissions.rs:66][E: codex-rs/protocol/src/permissions.rs:90]

## gotcha

- non-Windows target 上 capture/preflight stub 返回 “Windows sandbox is only available on Windows”。[E: codex-rs/windows-sandbox-rs/src/lib.rs:1075][E: codex-rs/windows-sandbox-rs/src/lib.rs:1085]
- `windows-sandbox-service` 非 Windows 同样 bail。[E: codex-rs/windows-sandbox-service/src/lib.rs:43]
- 不要把 `mxc-sandbox` 写成独立 wiki 节点；它折叠在本页。[I]
- MXC `transform` 可把 managed network 编进 launcher env；exec-server MXC 路径检查 argv0/availability 后仍 `prepare_managed_network`，不是 “not supported yet” 硬拒。[E: codex-rs/sandboxing/src/manager.rs:679][E: codex-rs/exec-server/src/process_sandbox.rs:63][E: codex-rs/exec-server/src/process_sandbox.rs:125]

## Sources

- `codex-rs/windows-sandbox-rs/src/lib.rs`
- `codex-rs/windows-sandbox-rs/src/desktop.rs`
- `codex-rs/windows-sandbox-rs/src/deny_read_resolver.rs`
- `codex-rs/windows-sandbox-rs/src/resolved_permissions.rs`
- `codex-rs/windows-sandbox-rs/src/setup_provisioning.rs`
- `codex-rs/mxc-sandbox/src/lib.rs`
- `codex-rs/windows-sandbox-service/src/lib.rs`
- `codex-rs/windows-sandbox-service/src/main.rs`
- `codex-rs/sandboxing/src/manager.rs`
- `codex-rs/sandboxing/src/windows.rs`
- `codex-rs/sandboxing/src/windows_mxc.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/app-server/src/request_processors/windows_sandbox_processor.rs`
- `codex-rs/tui/src/app/platform_actions.rs`
- `codex-rs/exec-server/src/process_sandbox.rs`
- `codex-rs/arg0/src/lib.rs`
- `codex-rs/core/src/config/windows_sandbox_config.rs`
- `codex-rs/protocol/src/permissions.rs`
- `codex-rs/protocol/src/sandbox.rs`
- `codex-rs/utils/pty/src/process.rs`
- `codex-rs/core/src/context/world_state/environment.rs`

## 相关

- `subsys.exec-sandbox.overview`
- `subsys.exec-sandbox.exec-server`
- `spine.shell-exec-flow`
