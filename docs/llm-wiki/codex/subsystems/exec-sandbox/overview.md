---
id: subsys.exec-sandbox.overview
title: exec sandbox 总览
kind: subsystem
tier: T2
source: [codex-rs/sandboxing/src/manager.rs, codex-rs/sandboxing/src/launch.rs, codex-rs/sandboxing/src/linux.rs, codex-rs/sandboxing/src/seatbelt.rs, codex-rs/sandboxing/src/windows.rs, codex-rs/sandboxing/src/windows_mxc.rs, codex-rs/sandboxing/src/sandbox_integrity/contents.rs, codex-rs/sandboxing/src/policy_transforms.rs, codex-rs/sandboxing/src/violation.rs, codex-rs/sandboxing/src/lib.rs, codex-rs/protocol/src/sandbox.rs]
symbols: [SandboxManager, SandboxType, SandboxCommand, SandboxExecRequest, SandboxTransformRequest, SandboxSelection, SandboxExecutables, SandboxNetwork, SandboxBackend, WrappedSandboxCommand, SandboxablePreference, SandboxDenial, FileContentsChecker]
related: [spine.shell-exec-flow, tool.exec-command, tool.write-stdin]
evidence: explicit
status: verified
updated: f8cc658d46
---

> exec sandbox 是 Codex 在真正 spawn 进程前，把 permission profile、per-OS sandbox backend、managed network 和 argv wrapper 收敛成 `WrappedSandboxCommand`（内含 `SandboxExecRequest`）的转换层。[E: codex-rs/sandboxing/src/manager.rs:108][E: codex-rs/sandboxing/src/manager.rs:203][E: codex-rs/sandboxing/src/manager.rs:469][E: codex-rs/sandboxing/src/launch.rs:47]

## 能回答的问题

- Codex 怎样在 macOS、Linux、Windows 和 no sandbox 之间选择 backend？
- `SandboxCommand`、`SandboxTransformRequest`、`SandboxExecRequest`、`WrappedSandboxCommand` 各自承载什么？
- 为什么 managed network、network disabled、restricted filesystem 会影响是否需要平台 sandbox？
- `transform` 怎样把原始命令改写成 `sandbox-exec`、`codex-linux-sandbox` 或原始 argv？
- additional permissions 怎样在进入 backend 前被归一化并合并？
- sandbox denial 怎样从输出推断并记录？

## 职责边界

本节点覆盖 `codex_sandboxing` crate 的 platform selection 与 launch 准备。`SandboxType` 定义在 protocol crate，五个值是 `None`、`MacosSeatbelt`、`LinuxSeccomp`、`WindowsRestrictedToken`、`WindowsMxc`；`sandboxing` 再 `pub use`。[E: codex-rs/protocol/src/sandbox.rs:29][E: codex-rs/protocol/src/sandbox.rs:34][E: codex-rs/sandboxing/src/manager.rs:19][E: codex-rs/sandboxing/src/lib.rs:42] `get_platform_sandbox` 在 macOS 返回 `MacosSeatbelt`，Linux 返回 `LinuxSeccomp`，Windows 且 `windows_sandbox_enabled` 时返回 `WindowsRestrictedToken`，否则返回 `None`。[E: codex-rs/sandboxing/src/manager.rs:53][E: codex-rs/sandboxing/src/manager.rs:55][E: codex-rs/sandboxing/src/manager.rs:57][E: codex-rs/sandboxing/src/manager.rs:60]

`select_initial` 先用 `should_sandbox` 决定要不要 sandbox；Windows 上若传入的 `windows_sandbox_type` 是 `WindowsMxc` 则返回 MXC，否则走 `get_platform_sandbox`，拿不到平台 backend 时回落到 `None`。[E: codex-rs/sandboxing/src/manager.rs:424][E: codex-rs/sandboxing/src/manager.rs:434][E: codex-rs/sandboxing/src/manager.rs:437][E: codex-rs/sandboxing/src/manager.rs:440] `should_sandbox` 对 `Forbid` 返回 false、`Require` 返回 true、`Auto` 走 platform 判定（可指定 executor 的 `PathConvention`）。[E: codex-rs/sandboxing/src/manager.rs:445][E: codex-rs/sandboxing/src/manager.rs:452][E: codex-rs/sandboxing/src/manager.rs:454][E: codex-rs/sandboxing/src/manager.rs:458][E: codex-rs/sandboxing/src/manager.rs:361]

`Auto` 判定：managed network 生效返回 true；网络关闭且 filesystem 不是 `ExternalSandbox` 返回 true；网络开启时只有 restricted filesystem 且没有 full disk write 才返回 true。[E: codex-rs/sandboxing/src/policy_transforms.rs:660][E: codex-rs/sandboxing/src/policy_transforms.rs:666][E: codex-rs/sandboxing/src/policy_transforms.rs:670][E: codex-rs/sandboxing/src/policy_transforms.rs:679]

本节点不覆盖 tool schema、approval UI、exec-server 协议或各 OS backend 的完整策略语言；Seatbelt、Linux、Windows backend 分别见 `subsys.exec-sandbox.sandbox-seatbelt`、`subsys.exec-sandbox.sandbox-linux`、`subsys.exec-sandbox.sandbox-windows`。[I]

## 关键 crate/文件

- `codex-rs/sandboxing/src/manager.rs`: `SandboxManager`、请求类型、backend selection、`transform`、`SandboxBackend` trait。[E: codex-rs/sandboxing/src/manager.rs:91][E: codex-rs/sandboxing/src/manager.rs:203][E: codex-rs/sandboxing/src/manager.rs:334][E: codex-rs/sandboxing/src/manager.rs:344][E: codex-rs/sandboxing/src/manager.rs:469]
- `codex-rs/sandboxing/src/launch.rs`: `WrappedSandboxCommand` 与 policy 预处理（`PreparedLaunchPolicy`）。[E: codex-rs/sandboxing/src/launch.rs:47][E: codex-rs/sandboxing/src/launch.rs:314]
- `codex-rs/sandboxing/src/linux.rs` / `seatbelt.rs` / `windows.rs` / `windows_mxc.rs`: 各自实现 `SandboxBackend::prepare`。[E: codex-rs/sandboxing/src/linux.rs:205][E: codex-rs/sandboxing/src/seatbelt.rs:23][E: codex-rs/sandboxing/src/windows.rs:52][E: codex-rs/sandboxing/src/windows_mxc.rs:17]
- `codex-rs/sandboxing/src/policy_transforms.rs`: additional permissions 合并与 platform 判定。[E: codex-rs/sandboxing/src/policy_transforms.rs:631][E: codex-rs/sandboxing/src/policy_transforms.rs:647]
- `codex-rs/sandboxing/src/violation.rs`: `SandboxDenial` 推断与记录。[E: codex-rs/sandboxing/src/violation.rs:20][E: codex-rs/sandboxing/src/violation.rs:29][E: codex-rs/sandboxing/src/violation.rs:60]
- `codex-rs/sandboxing/src/sandbox_integrity/`: `FileContentsChecker` 检查声明的 policy 对 containment 依赖文件内容的访问权；exec-server 是调用方。[E: codex-rs/sandboxing/src/sandbox_integrity/contents.rs:15][E: codex-rs/sandboxing/src/lib.rs:47]

## 数据模型

- `SandboxCommand`: `program`、`args`、`cwd`、`env`、`managed_network`、`additional_permissions`。[E: codex-rs/sandboxing/src/manager.rs:91][E: codex-rs/sandboxing/src/manager.rs:92][E: codex-rs/sandboxing/src/manager.rs:97]
- `SandboxTransformRequest`: `command`、`permissions`、`workspace_roots`、`selection`、`network`、`sandbox_policy_cwd`、`executables`、`use_legacy_landlock`、`windows_sandbox_level`。[E: codex-rs/sandboxing/src/manager.rs:203][E: codex-rs/sandboxing/src/manager.rs:204][E: codex-rs/sandboxing/src/manager.rs:214][E: codex-rs/sandboxing/src/manager.rs:215]
- `SandboxSelection`: `Explicit(SandboxType)` 或 `Platform { preference, windows_sandbox }`，后者让执行主机按 policy 选 backend。[E: codex-rs/sandboxing/src/manager.rs:154]
- `SandboxNetwork` 携带 managed-network 开关、proxy 与 environment id；`SandboxExecutables` 区分调用方自带 launcher 与 executor 提供的 helper（只有后者获得 runtime read 授权）。[E: codex-rs/sandboxing/src/manager.rs:166][E: codex-rs/sandboxing/src/manager.rs:189][E: codex-rs/sandboxing/src/manager.rs:203]
- `SandboxExecRequest`: `sandbox_override`、argv `command`、`native_program`、`attached_fds`、cwd/policy cwd、env、network、`sandbox`、`windows_sandbox_level`、effective `permission_profile`、`arg0`。[E: codex-rs/sandboxing/src/manager.rs:108][E: codex-rs/sandboxing/src/manager.rs:126]
- `WrappedSandboxCommand`: 包住 request 与可选 Windows session；`into_command_request` 和 `into_direct_command` 拒绝需要 Windows 原生 session launcher 的请求。[E: codex-rs/sandboxing/src/launch.rs:47][E: codex-rs/sandboxing/src/launch.rs:207][E: codex-rs/sandboxing/src/launch.rs:218]
- `SandboxDenial`: 从 exit code 与输出关键字推断 filesystem denial（`backend`、`reason`、`output`）；network denial 由 `record_network_sandbox_violation` 记录。两者都是 `warn!` 日志，不是 protocol `EventMsg`。[E: codex-rs/sandboxing/src/violation.rs:20][E: codex-rs/sandboxing/src/violation.rs:29][E: codex-rs/sandboxing/src/violation.rs:60][E: codex-rs/sandboxing/src/violation.rs:80]

## 控制流

1. `transform` 根据 `SandboxExecutables` 收集 runtime readable paths；filesystem helper 禁止使用 managed networking。[E: codex-rs/sandboxing/src/manager.rs:469][E: codex-rs/sandboxing/src/manager.rs:505]
2. 调用方未给出已准备的 route 而有 proxy 时，`transform` 用 `prepare_for_optional_environment` 改写 env。[E: codex-rs/sandboxing/src/manager.rs:514]
3. `effective_permission_profile` 合并 additional permissions，再由 `PreparedLaunchPolicy::resolve` 解析为本次 launch 的 policy。[E: codex-rs/sandboxing/src/manager.rs:528][E: codex-rs/sandboxing/src/manager.rs:530][E: codex-rs/sandboxing/src/policy_transforms.rs:631]
4. 按 `selection` 定 backend；`Require` 但拿到 `None` 返回 `SandboxUnavailable`。带 inherited metadata 边界的 policy 只接受 Seatbelt 或非 legacy 的 Linux backend。[E: codex-rs/sandboxing/src/manager.rs:562][E: codex-rs/sandboxing/src/manager.rs:563][E: codex-rs/sandboxing/src/manager.rs:576]
5. 构造 `argv = [program] + args` 的 `SandboxExecRequest`；backend 为 `None` 时直接返回。[E: codex-rs/sandboxing/src/manager.rs:616][E: codex-rs/sandboxing/src/manager.rs:633]
6. Seatbelt backend 把 argv 包到 `/usr/bin/sandbox-exec` 之后。[E: codex-rs/sandboxing/src/manager.rs:660][E: codex-rs/sandboxing/src/seatbelt.rs:41][E: codex-rs/sandboxing/src/seatbelt.rs:57][E: codex-rs/sandboxing/src/seatbelt.rs:107]
7. Linux backend 要求 helper exe，生成 helper args（permission profile JSON）并设置 `arg0`。[E: codex-rs/sandboxing/src/linux.rs:213][E: codex-rs/sandboxing/src/linux.rs:265][E: codex-rs/sandboxing/src/linux.rs:288]
8. MXC backend 要求本机可用，且 managed network 必须有 executor-local proxy，用 Codex exe 包装 argv。[E: codex-rs/sandboxing/src/manager.rs:668][E: codex-rs/sandboxing/src/manager.rs:669][E: codex-rs/sandboxing/src/windows_mxc.rs:28]
9. `WindowsRestrictedToken`：非 Windows 编译目标保持原始 argv；Windows 上由 `WindowsToken` backend 处理（filesystem helper 走 argv wrapper，其余可生成 token session）。managed network 要求 `Elevated` level。[E: codex-rs/sandboxing/src/manager.rs:588][E: codex-rs/sandboxing/src/manager.rs:685][E: codex-rs/sandboxing/src/manager.rs:693][E: codex-rs/sandboxing/src/windows.rs:58]
10. 非 `None` backend 在 `prepare` 之前经 `prepare_native_sandbox` 把 URI cwd 转为本机路径，并加入 MITM CA readable root。[E: codex-rs/sandboxing/src/manager.rs:218][E: codex-rs/sandboxing/src/manager.rs:705][E: codex-rs/sandboxing/src/manager.rs:706]

## 设计动机与权衡

- selection 与各平台参数合成都经过同一个 `SandboxManager`，shell、unified exec、exec-server 复用同一条路径。[I]
- `sandboxing` 返回 `WrappedSandboxCommand` 而非裸 argv，避免需要原生 Windows session 的请求被当成普通进程启动。[E: codex-rs/sandboxing/src/launch.rs:207][E: codex-rs/sandboxing/src/launch.rs:208][E: codex-rs/sandboxing/src/launch.rs:220]
- additional permissions 先合成一个 effective `PermissionProfile`，backend 只在消费时展开 runtime permissions。[E: codex-rs/sandboxing/src/manager.rs:528][E: codex-rs/sandboxing/src/seatbelt.rs:30]

## gotcha

- denial 判定是启发式：exit code 0 永不判定；除输出关键字外，只有 Linux `SIGSYS` 单独足够。shell 启动文件也可能产生 permission 错误。[E: codex-rs/sandboxing/src/violation.rs:29][E: codex-rs/sandboxing/src/violation.rs:47][E: codex-rs/sandboxing/src/violation.rs:48][E: codex-rs/sandboxing/src/violation.rs:96]
- `SensitiveFullBuffer` capture policy 下 `core` 不记录 denial 诊断。[E: codex-rs/sandboxing/src/violation.rs:60][E: codex-rs/core/src/exec.rs:803]
- 非 macOS 目标选 `MacosSeatbelt` 返回 `SeatbeltUnavailable`；Linux backend 缺 helper exe 返回 `MissingLinuxSandboxExecutable`。[E: codex-rs/sandboxing/src/manager.rs:667][E: codex-rs/sandboxing/src/linux.rs:213]
- Linux helper 的 `arg0` 被设为 `codex-linux-sandbox`，用于触发 arg0 dispatch。[E: codex-rs/sandboxing/src/linux.rs:281][E: codex-rs/sandboxing/src/linux.rs:286][E: codex-rs/sandboxing/src/linux.rs:288]

## Sources

- `codex-rs/sandboxing/src/manager.rs`
- `codex-rs/sandboxing/src/launch.rs`
- `codex-rs/sandboxing/src/policy_transforms.rs`
- `codex-rs/sandboxing/src/violation.rs`
- `codex-rs/sandboxing/src/lib.rs`
- `codex-rs/sandboxing/src/linux.rs`
- `codex-rs/sandboxing/src/seatbelt.rs`
- `codex-rs/sandboxing/src/windows.rs`
- `codex-rs/sandboxing/src/windows_mxc.rs`
- `codex-rs/sandboxing/src/sandbox_integrity/contents.rs`
- `codex-rs/protocol/src/sandbox.rs`

## 相关

- `spine.shell-exec-flow`
- `tool.exec-command`
- `tool.write-stdin`
