---
id: subsys.exec-sandbox.sandbox-linux
title: Linux sandbox
kind: subsystem
tier: T2
source: [codex-rs/linux-sandbox/src, codex-rs/sandboxing/src/linux.rs, codex-rs/bwrap/src/main.rs, codex-rs/bwrap/build.rs]
symbols: [LinuxSandboxCommand, linux_sandbox::run_main, apply_seccomp_to_current_thread, resolve_permission_profile, create_bwrap_command_args, BwrapNetworkMode, prepare_host_proxy_route_spec, activate_proxy_routes_in_netns, BundledBwrapLauncher, bwrap_main]
related: [subsys.exec-sandbox.overview, subsys.exec-sandbox.arg0-dispatch, subsys.exec-sandbox.file-system, spine.shell-exec-flow]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Linux sandbox backend 接收序列化的 `PermissionProfile`，解析为 filesystem/network policy，用两阶段 bubblewrap helper 执行：outer stage 构造 mount/user/pid/ipc/network namespace，inner stage 安装 seccomp 后 fork 并 exec 用户命令。Landlock filesystem enforcement 已移除。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:379][E: codex-rs/linux-sandbox/src/linux_run_main.rs:557][E: codex-rs/linux-sandbox/src/linux_run_main.rs:621][E: codex-rs/linux-sandbox/src/linux_run_main.rs:641][E: codex-rs/linux-sandbox/src/linux_run_main.rs:345]

## 能回答的问题

- `codex-linux-sandbox` CLI 接收哪些 policy 参数和 command 参数？
- bubblewrap 与 seccomp 分别负责哪部分隔离？
- managed network proxy 与 transparent TCP 如何在 namespace 之间桥接？
- full disk write、restricted read/write、unreadable globs 在 bwrap 中如何表现？
- `--use-legacy-landlock` 现在还能做什么？

## 职责边界

本节点覆盖 `codex-rs/linux-sandbox/src/` helper 的 CLI、bwrap mount plan、seccomp、proxy route 和 launcher。父进程侧由 `codex_sandboxing` 的 `Linux` backend 生成 helper argv 并把 `arg0` 设为 `codex-linux-sandbox`。[E: codex-rs/sandboxing/src/linux.rs:205][E: codex-rs/sandboxing/src/linux.rs:265][E: codex-rs/sandboxing/src/linux.rs:288][E: codex-rs/linux-sandbox/src/lib.rs:65]

## 关键 crate/文件

- `codex-rs/linux-sandbox/src/linux_run_main.rs`: CLI、outer/inner 两阶段流程、bwrap `/proc` preflight、信号转发。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:98][E: codex-rs/linux-sandbox/src/linux_run_main.rs:247][E: codex-rs/linux-sandbox/src/linux_run_main.rs:719][E: codex-rs/linux-sandbox/src/linux_run_main.rs:956]
- `codex-rs/linux-sandbox/src/bwrap.rs`: filesystem namespace 与 bubblewrap mount plan。[E: codex-rs/linux-sandbox/src/bwrap.rs:277][E: codex-rs/linux-sandbox/src/bwrap.rs:367]
- `codex-rs/linux-sandbox/src/seccomp.rs`: `no_new_privs` 与 seccomp 过滤。[E: codex-rs/linux-sandbox/src/seccomp.rs:23][E: codex-rs/linux-sandbox/src/seccomp.rs:89]
- `codex-rs/linux-sandbox/src/proxy_routing.rs`: managed proxy route spec、host/sandbox bridge、proxy env 改写。[E: codex-rs/linux-sandbox/src/proxy_routing.rs:133][E: codex-rs/linux-sandbox/src/proxy_routing.rs:197][E: codex-rs/linux-sandbox/src/proxy_routing.rs:382]
- `codex-rs/linux-sandbox/src/tcp_namespace.rs`、`tcp_net_setup.rs`、`managed_tcp.rs`: transparent TCP 模式的私有 netns、TUN/resolver 设置和用户态 TCP relay。[E: codex-rs/linux-sandbox/src/tcp_net_setup.rs:19][E: codex-rs/linux-sandbox/src/tcp_net_setup.rs:34][E: codex-rs/linux-sandbox/src/managed_tcp.rs:32][E: codex-rs/linux-sandbox/src/tcp_namespace.rs:36]
- `codex-rs/linux-sandbox/src/credential_file.rs`: 把配置的 credential 文件名固定在只读目录树上。[E: codex-rs/linux-sandbox/src/credential_file.rs:42]
- `codex-rs/linux-sandbox/src/daemon_mounts.rs`、`wslg.rs`: 识别并屏蔽 daemon socket 的 mount alias 与 WSLg 重复根。[E: codex-rs/linux-sandbox/src/daemon_mounts.rs:37][E: codex-rs/linux-sandbox/src/wslg.rs:10]
- `codex-rs/linux-sandbox/src/launcher.rs`、`bundled_bwrap.rs`: system/bundled/sealed bubblewrap 选择与 digest 校验。[E: codex-rs/linux-sandbox/src/launcher.rs:107][E: codex-rs/linux-sandbox/src/bundled_bwrap.rs:122][E: codex-rs/linux-sandbox/src/bundled_bwrap.rs:241]
- `codex-rs/bwrap`: 在 Linux 上编译 vendored bubblewrap C 源码并调用重命名的 `bwrap_main`。[E: codex-rs/bwrap/build.rs:6][E: codex-rs/bwrap/src/main.rs:8]

## 数据模型

- `LinuxSandboxCommand`: `--sandbox-policy-cwd`、`--command-cwd`、`--permission-profile`、`--use-legacy-landlock`、`--apply-seccomp-then-exec`、managed network 与 proxy route spec、`--transparent-tcp`、credential file 参数、`--no-proc`、`--inherit-pid-namespace` 和 trailing command。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:98][E: codex-rs/linux-sandbox/src/linux_run_main.rs:102][E: codex-rs/linux-sandbox/src/linux_run_main.rs:111][E: codex-rs/linux-sandbox/src/linux_run_main.rs:123][E: codex-rs/linux-sandbox/src/linux_run_main.rs:131][E: codex-rs/linux-sandbox/src/linux_run_main.rs:139][E: codex-rs/linux-sandbox/src/linux_run_main.rs:188][E: codex-rs/linux-sandbox/src/linux_run_main.rs:192][E: codex-rs/linux-sandbox/src/linux_run_main.rs:196][E: codex-rs/linux-sandbox/src/linux_run_main.rs:218][E: codex-rs/linux-sandbox/src/linux_run_main.rs:228][E: codex-rs/linux-sandbox/src/linux_run_main.rs:233][E: codex-rs/linux-sandbox/src/linux_run_main.rs:237]
- `BwrapOptions`: `mount_proc`、`inherit_pid_namespace`、`network_mode`、`implicit_tmpdir_root`、`mask_wsl_interop`、`mask_wslg_distro`、`glob_scan_max_depth`、`expected_helper_mounts` 等。[E: codex-rs/linux-sandbox/src/bwrap.rs:73]
- `BwrapNetworkMode`: `FullAccess`、`Isolated`、`ProxyOnly`、`PreparedProxy`；只有 `Isolated` 与 `ProxyOnly` 让 bwrap `--unshare-net`，`PreparedProxy` 的 netns 已由 transparent TCP setup 隔离。[E: codex-rs/linux-sandbox/src/bwrap.rs:125][E: codex-rs/linux-sandbox/src/bwrap.rs:142]
- seccomp 模式：`Restricted`、`ProxyRouted(Explicit|TransparentTcp)`、`VmSocketRestricted`。[E: codex-rs/linux-sandbox/src/seccomp.rs:56][E: codex-rs/linux-sandbox/src/seccomp.rs:40]

## 控制流

1. `run_main` 先处理 transparent TCP setup 的 dispatch，再解析 `LinuxSandboxCommand`；空 command 直接 panic。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:247][E: codex-rs/linux-sandbox/src/linux_run_main.rs:325][E: codex-rs/linux-sandbox/src/tcp_net_setup.rs:34]
2. `resolve_permission_profile` 要求有 `--permission-profile`，再用 `to_runtime_permissions` 派生 policy。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:689][E: codex-rs/linux-sandbox/src/linux_run_main.rs:693][E: codex-rs/linux-sandbox/src/linux_run_main.rs:695]
3. `use_legacy_landlock` 且 filesystem 没有 full-disk write 时 panic：受限 filesystem 必须用 bubblewrap。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:345]
4. inner stage（`--apply-seccomp-then-exec`）先检查没有残留 capabilities，managed proxy 时 `activate_proxy_routes_in_netns`，应用 seccomp，然后 fork：child exec 用户命令，parent 回收并转发信号。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:379][E: codex-rs/linux-sandbox/src/linux_run_main.rs:411][E: codex-rs/linux-sandbox/src/linux_run_main.rs:423][E: codex-rs/linux-sandbox/src/linux_run_main.rs:434][E: codex-rs/linux-sandbox/src/linux_run_main.rs:456][E: codex-rs/linux-sandbox/src/linux_run_main.rs:477]
5. full disk write 且没有 managed network 时跳过 bwrap，只应用 seccomp 后 exec。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:545][E: codex-rs/linux-sandbox/src/linux_run_main.rs:554]
6. 否则非 legacy outer path 准备 host proxy route spec、构造 inner 命令并调用 `run_bwrap_with_proc_fallback`。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:557][E: codex-rs/linux-sandbox/src/linux_run_main.rs:561][E: codex-rs/linux-sandbox/src/linux_run_main.rs:606][E: codex-rs/linux-sandbox/src/linux_run_main.rs:621]
7. `run_bwrap_with_proc_fallback` 在需要时做 `/proc` preflight，挂不上时不挂新 `/proc`。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:719][E: codex-rs/linux-sandbox/src/linux_run_main.rs:767][E: codex-rs/linux-sandbox/src/linux_run_main.rs:956]
8. legacy 模式只在 full filesystem write access 下到达，直接应用 seccomp 后 exec。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:641][E: codex-rs/linux-sandbox/src/linux_run_main.rs:641][E: codex-rs/linux-sandbox/src/linux_run_main.rs:649]

## 策略生成细节

- full disk write 且没有 unreadable globs、network mode 为 `FullAccess` 时，`create_bwrap_command_args` 原样返回 command。[E: codex-rs/linux-sandbox/src/bwrap.rs:277][E: codex-rs/linux-sandbox/src/bwrap.rs:291]
- full filesystem 视图挂载 `/`（可写）、`/dev`、`/dev/shm`，可选 `/proc`。[E: codex-rs/linux-sandbox/src/bwrap.rs:367][E: codex-rs/linux-sandbox/src/bwrap.rs:371][E: codex-rs/linux-sandbox/src/bwrap.rs:374]
- 通用 argv 含 `--new-session`、`--die-with-parent`、`--unshare-user`、`--unshare-ipc`、按需 `--unshare-pid`/`--unshare-net`、`--cap-drop ALL`；unshare PID 时 launcher 插入 `--as-pid-1`。[E: codex-rs/linux-sandbox/src/bwrap.rs:327][E: codex-rs/linux-sandbox/src/bwrap.rs:333][E: codex-rs/linux-sandbox/src/bwrap.rs:337][E: codex-rs/linux-sandbox/src/bwrap.rs:340][E: codex-rs/linux-sandbox/src/bwrap.rs:360][E: codex-rs/linux-sandbox/src/launcher.rs:55]
- restricted filesystem 由 policy 解析出 writable roots 与 read-only/unreadable 部分后生成 mount plan；unreadable glob 展开上限 8192。[E: codex-rs/linux-sandbox/src/bwrap.rs:464][E: codex-rs/linux-sandbox/src/bwrap.rs:1969][E: codex-rs/linux-sandbox/src/bwrap.rs:2051][E: codex-rs/linux-sandbox/src/bwrap.rs:67]
- seccomp 只在需要时安装：network 关闭或有 managed network；否则若 filesystem 写受限，安装只拒绝 `AF_VSOCK` 与 `io_uring_*` 的 `VmSocketRestricted`。full disk write 加开放网络时不装过滤器。[E: codex-rs/linux-sandbox/src/seccomp.rs:65][E: codex-rs/linux-sandbox/src/seccomp.rs:40][E: codex-rs/linux-sandbox/src/seccomp.rs:258][E: codex-rs/linux-sandbox/src/seccomp.rs:263][E: codex-rs/linux-sandbox/src/seccomp.rs:155]
- `Restricted`/`ProxyRouted` 拒绝 `ptrace`、process_vm 和 `request_key`；`Restricted` 还拒绝 `connect`/`bind`/`listen` 等并只允许 `AF_UNIX` socket。[E: codex-rs/linux-sandbox/src/seccomp.rs:145][E: codex-rs/linux-sandbox/src/seccomp.rs:146][E: codex-rs/linux-sandbox/src/seccomp.rs:151][E: codex-rs/linux-sandbox/src/seccomp.rs:161][E: codex-rs/linux-sandbox/src/seccomp.rs:185]
- managed network：host namespace 侧为 loopback proxy endpoint 建 route spec，sandbox netns 内启动本地 listener 并改写 proxy env。[E: codex-rs/linux-sandbox/src/proxy_routing.rs:133][E: codex-rs/linux-sandbox/src/proxy_routing.rs:197][E: codex-rs/linux-sandbox/src/proxy_routing.rs:382]

## 设计动机与权衡

- bwrap 拥有 filesystem namespace，seccomp 拥有 network/syscall 面，删掉 Landlock 后受限 filesystem 只有一条 enforcement 路径。[I]
- system bwrap 优先；需要 transparent TCP 时必须是受支持的 system bwrap，只有要求 sealed bundle 时才使用校验过的副本。[E: codex-rs/linux-sandbox/src/launcher.rs:117][E: codex-rs/linux-sandbox/src/launcher.rs:124]
- bundled bwrap 按编译期 `CODEX_BWRAP_SHA256` 校验。[E: codex-rs/linux-sandbox/src/bundled_bwrap.rs:166][E: codex-rs/linux-sandbox/src/bundled_bwrap.rs:241][E: codex-rs/linux-sandbox/src/bundled_bwrap.rs:244]

## gotcha

- `--use-legacy-landlock` 名称仍在，但不再安装任何 Landlock 规则。[E: codex-rs/linux-sandbox/src/linux_run_main.rs:641][E: codex-rs/linux-sandbox/src/linux_run_main.rs:641]
- managed network 即使 network policy enabled 也会安装网络 seccomp（fail-closed）。[E: codex-rs/linux-sandbox/src/seccomp.rs:65]
- `codex-linux-sandbox` 这个 argv0 用于 arg0 dispatch 识别 helper re-entry，不是 shell 命令。[E: codex-rs/sandboxing/src/linux.rs:281][E: codex-rs/sandboxing/src/linux.rs:286]

## Sources

- `codex-rs/linux-sandbox/src/linux_run_main.rs`
- `codex-rs/linux-sandbox/src/bwrap.rs`
- `codex-rs/linux-sandbox/src/seccomp.rs`
- `codex-rs/linux-sandbox/src/proxy_routing.rs`
- `codex-rs/linux-sandbox/src/tcp_net_setup.rs`
- `codex-rs/linux-sandbox/src/managed_tcp.rs`
- `codex-rs/linux-sandbox/src/credential_file.rs`
- `codex-rs/linux-sandbox/src/daemon_mounts.rs`
- `codex-rs/linux-sandbox/src/launcher.rs`
- `codex-rs/linux-sandbox/src/bundled_bwrap.rs`
- `codex-rs/linux-sandbox/src/lib.rs`
- `codex-rs/sandboxing/src/linux.rs`
- `codex-rs/bwrap/src/main.rs`
- `codex-rs/bwrap/build.rs`

## 相关

- `subsys.exec-sandbox.overview`
- `subsys.exec-sandbox.arg0-dispatch`
- `subsys.exec-sandbox.file-system`
- `spine.shell-exec-flow`
