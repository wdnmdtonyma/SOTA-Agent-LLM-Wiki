---
id: subsys.exec-sandbox.sandbox-seatbelt
title: macOS Seatbelt sandbox
kind: subsystem
tier: T2
source: [codex-rs/sandboxing/src/seatbelt.rs, codex-rs/sandboxing/src/seatbelt_scratch.rs, codex-rs/sandboxing/src/seatbelt_daemon.rs, codex-rs/sandboxing/src/seatbelt_credential_files.rs, codex-rs/sandboxing/src/seatbelt_base_policy.sbpl]
symbols: [create_seatbelt_command_args_with_profile, CreateSeatbeltCommandArgsParams, MacosSeatbeltProfile, build_seatbelt_access_policy, build_seatbelt_network_policy, UnixDomainSocketPolicy, protect_credential_files]
related: [subsys.exec-sandbox.overview, spine.shell-exec-flow]
evidence: explicit
status: verified
updated: f8cc658d46
---

> macOS Seatbelt backend 把 filesystem/network policy 编译成 SBPL profile，并用 `/usr/bin/sandbox-exec -p <profile> -D... -- <command>` 启动目标命令；生成函数返回 `Result<Vec<String>, SeatbeltPreparationError>`。[E: codex-rs/sandboxing/src/seatbelt.rs:107][E: codex-rs/sandboxing/src/seatbelt.rs:728][E: codex-rs/sandboxing/src/seatbelt.rs:1007][E: codex-rs/sandboxing/src/seatbelt.rs:1011]

## 能回答的问题

- Seatbelt profile 怎样表达 writable roots、read-only carveouts、unreadable roots 和 deny globs？
- managed network 的 loopback proxy 端口和 Unix socket allowlist 在 SBPL 中怎样影响规则？
- `/usr/bin/sandbox-exec` argv 是怎样拼出来的？
- 哪些 deny 规则被强制放在所有 allow 之后？
- `MacosSeatbeltProfile` 三种形态有什么区别？

## 职责边界

本节点负责 SBPL 字符串和 `sandbox-exec` 参数生成。backend 选择由 `SandboxManager::select_initial` 做，spawn 由上层做；`Seatbelt::prepare` 把 `/usr/bin/sandbox-exec` 插到 argv 前面。[E: codex-rs/sandboxing/src/seatbelt.rs:23][E: codex-rs/sandboxing/src/seatbelt.rs:57]

## 关键 crate/文件

- `codex-rs/sandboxing/src/seatbelt.rs`: access policy、network policy、glob deny 与 argv 生成。[E: codex-rs/sandboxing/src/seatbelt.rs:254][E: codex-rs/sandboxing/src/seatbelt.rs:409][E: codex-rs/sandboxing/src/seatbelt.rs:504][E: codex-rs/sandboxing/src/seatbelt.rs:728]
- `codex-rs/sandboxing/src/seatbelt_scratch.rs`: process profile 下的 `/private/tmp`、`/private/var/tmp` scratch 路径。[E: codex-rs/sandboxing/src/seatbelt_scratch.rs:9][E: codex-rs/sandboxing/src/seatbelt_scratch.rs:12]
- `codex-rs/sandboxing/src/seatbelt_daemon.rs`: 保护 app-server shared daemon socket 目录。[E: codex-rs/sandboxing/src/seatbelt_daemon.rs:7]
- `codex-rs/sandboxing/src/seatbelt_credential_files.rs`: 导出的 `protect_credential_files`，对配置的 credential 路径追加晚置限制；本身不关闭继承的 fd。[E: codex-rs/sandboxing/src/seatbelt_credential_files.rs:26][E: codex-rs/sandboxing/src/seatbelt.rs:77]
- base、network、preferences、platform defaults 等 `.sbpl` 模板由 `include_str!` 嵌入。[E: codex-rs/sandboxing/src/seatbelt.rs:64][E: codex-rs/sandboxing/src/seatbelt.rs:65][E: codex-rs/sandboxing/src/seatbelt.rs:69][E: codex-rs/sandboxing/src/seatbelt.rs:70]

## 数据模型

- `MacosSeatbeltProfile`: `Process`、`ProcessWithInheritedTerminal`、`FileSystemHelper`。[E: codex-rs/sandboxing/src/seatbelt.rs:83][E: codex-rs/sandboxing/src/seatbelt.rs:87]
- `CreateSeatbeltCommandArgsParams`: `command`、filesystem policy、network policy、`sandbox_policy_cwd`、`enforce_managed_network`、`managed_network: Option<&ManagedNetworkSandboxContext>`、`extra_allow_unix_sockets`。不再接收 `NetworkProxy` 或 environment id。[E: codex-rs/sandboxing/src/seatbelt.rs:706][E: codex-rs/sandboxing/src/seatbelt.rs:712][E: codex-rs/sandboxing/src/seatbelt.rs:713]
- `UnixDomainSocketPolicy`: `AllowAll` 或 `Restricted { allowed }`，默认是空 allowlist。[E: codex-rs/sandboxing/src/seatbelt.rs:131][E: codex-rs/sandboxing/src/seatbelt.rs:136]
- `ProxyPolicyInputs`: loopback ports、`has_proxy_config`、`allow_local_binding`、socket policy。[E: codex-rs/sandboxing/src/seatbelt.rs:122]

## 控制流

1. 仅当 policy 要 platform defaults 且 profile 是两种 process 形态时加入 scratch 路径与 `/Applications` 读权限。[E: codex-rs/sandboxing/src/seatbelt.rs:743][E: codex-rs/sandboxing/src/seatbelt.rs:749]
2. `resolve_for_seatbelt` 得到 roots 和 protected entries；每个 writable root 经归一化校验，被 denial 覆盖的 grant 被丢弃。[E: codex-rs/sandboxing/src/seatbelt.rs:754][E: codex-rs/sandboxing/src/seatbelt.rs:777]
3. write policy：full disk write 且无 unreadable roots 时用 `(allow file-write* (regex #"^/"))`，否则用 `build_seatbelt_access_policy` 做排除。[E: codex-rs/sandboxing/src/seatbelt.rs:812][E: codex-rs/sandboxing/src/seatbelt.rs:817]
4. read policy：full read 允许 `file-read*`（有 unreadable roots 时做排除），restricted read 按 readable roots 生成。[E: codex-rs/sandboxing/src/seatbelt.rs:881]
5. `proxy_policy_inputs` 只从 `ManagedNetworkSandboxContext` 取端口和 socket 设置；没有 context 时只保留 `extra_allow_unix_sockets`。[E: codex-rs/sandboxing/src/seatbelt.rs:163][E: codex-rs/sandboxing/src/seatbelt.rs:171][E: codex-rs/sandboxing/src/seatbelt.rs:185]
6. profile 按 base、read、write、network、preferences（full read）、platform defaults 拼接。[E: codex-rs/sandboxing/src/seatbelt.rs:942][E: codex-rs/sandboxing/src/seatbelt.rs:948]
7. 之后追加 deny：受限写时保护 daemon socket 目录；禁止 XPC service lookup；unreadable glob；protected ancestors/entries 的 `file-write-unlink`；受限写时禁两个写类 fcntl；继承终端时禁 `TIOCSTI`。[E: codex-rs/sandboxing/src/seatbelt.rs:959][E: codex-rs/sandboxing/src/seatbelt.rs:961][E: codex-rs/sandboxing/src/seatbelt.rs:963][E: codex-rs/sandboxing/src/seatbelt.rs:964][E: codex-rs/sandboxing/src/seatbelt.rs:971][E: codex-rs/sandboxing/src/seatbelt.rs:979][E: codex-rs/sandboxing/src/seatbelt.rs:988][E: codex-rs/sandboxing/src/seatbelt.rs:995]
8. argv 是 `-p <policy>`、各 `-Dkey=path`、`--`、command。[E: codex-rs/sandboxing/src/seatbelt.rs:1007][E: codex-rs/sandboxing/src/seatbelt.rs:1009][E: codex-rs/sandboxing/src/seatbelt.rs:1011]

## 网络策略

- 存在 proxy ports、proxy config、managed-network enforcement，或网络关闭但有 socket allowlist 时走 restricted 分支：按需放开 local binding/loopback 和指定 `localhost:<port>`。[E: codex-rs/sandboxing/src/seatbelt.rs:260][E: codex-rs/sandboxing/src/seatbelt.rs:266][E: codex-rs/sandboxing/src/seatbelt.rs:272]
- 否则网络开启时放开 outbound/inbound；关闭时返回空片段。[E: codex-rs/sandboxing/src/seatbelt.rs:280][E: codex-rs/sandboxing/src/seatbelt.rs:284]

## 设计动机与权衡

- 静态模板加动态片段：base 规则稳定，roots、globs、proxy 端口每次 exec 不同。[I]
- base profile 以 `(deny default)` 起步，禁网不需要显式 deny。[E: codex-rs/sandboxing/src/seatbelt_base_policy.sbpl:8][E: codex-rs/sandboxing/src/seatbelt.rs:284]
- deny 放在 allow 之后，避免更宽的授权或 rename ancestor 重新打开受保护路径。[E: codex-rs/sandboxing/src/seatbelt.rs:963][E: codex-rs/sandboxing/src/seatbelt.rs:964][E: codex-rs/sandboxing/src/seatbelt.rs:971]

## gotcha

- `sandbox-exec` 路径硬编码，不走 PATH。[E: codex-rs/sandboxing/src/seatbelt.rs:107]
- unreadable glob 转成 regex deny，并对 ancestor 追加 `file-write-unlink` deny，避免 rename 绕过。[E: codex-rs/sandboxing/src/seatbelt.rs:504][E: codex-rs/sandboxing/src/seatbelt.rs:543][E: codex-rs/sandboxing/src/seatbelt.rs:592]
- 网络授权和 Unix socket allowlist 不能重新打开 shared daemon RPC socket（仅对非 full-disk-write 命令）。[E: codex-rs/sandboxing/src/seatbelt.rs:959][E: codex-rs/sandboxing/src/seatbelt.rs:961]

## Sources

- `codex-rs/sandboxing/src/seatbelt.rs`
- `codex-rs/sandboxing/src/seatbelt_scratch.rs`
- `codex-rs/sandboxing/src/seatbelt_daemon.rs`
- `codex-rs/sandboxing/src/seatbelt_credential_files.rs`
- `codex-rs/sandboxing/src/seatbelt_base_policy.sbpl`

## 相关

- `subsys.exec-sandbox.overview`
- `spine.shell-exec-flow`
