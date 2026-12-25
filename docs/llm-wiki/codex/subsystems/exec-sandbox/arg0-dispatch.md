---
id: subsys.exec-sandbox.arg0-dispatch
title: arg0 dispatch
kind: subsystem
tier: T2
source: [codex-rs/arg0/src/lib.rs, codex-rs/linux-sandbox/src/lib.rs, codex-rs/apply-patch/src/lib.rs]
symbols: [arg0_dispatch, arg0_dispatch_or_else, Arg0DispatchPaths, prepare_path_entry_for_codex_aliases, CODEX_LINUX_SANDBOX_ARG0]
related: [spine.process-lifecycle, subsys.exec-sandbox.sandbox-linux, subsys.exec-sandbox.apply-patch-engine, subsys.exec-sandbox.shell-escalation]
evidence: explicit
status: verified
updated: f8cc658d46
---

> arg0 dispatch 是 Codex 单二进制多入口机制:同一个 executable 可以根据 argv0/argv1 伪装成 `apply_patch`、`codex-linux-sandbox`、Windows MXC helper、Unix exec helper、exec-server fs helper、Windows sandbox wrapper 或 core apply-patch helper。旧的 `codex-execve-wrapper` 入口已随 `shell-escalation` crate 一起删除。[E: codex-rs/arg0/src/lib.rs:71][E: codex-rs/arg0/src/lib.rs:109][E: codex-rs/arg0/src/lib.rs:110][E: codex-rs/arg0/src/lib.rs:115][E: codex-rs/arg0/src/lib.rs:119][E: codex-rs/arg0/src/lib.rs:122][E: codex-rs/arg0/src/lib.rs:126][E: codex-rs/arg0/src/lib.rs:129]

## 能回答的问题

- Codex 怎样通过 argv0 进入 apply_patch 或 Linux sandbox？
- argv1 marker 怎样触发 exec-server helper 和 core apply-patch helper？
- PATH alias tempdir 怎样创建、锁定、清理和注入？
- `.env` loading 为什么在 tokio runtime 创建前执行？
- Linux sandbox helper path 怎样优先使用 alias？

## 职责边界

arg0 dispatch 节点覆盖 `codex-rs/arg0/src/lib.rs` 的 alias dispatch、PATH alias generation、dotenv loading 和 runtime wrapper。它不覆盖 apply_patch parser 或 Linux sandbox policy 的内部逻辑；这些由对应 subsystem 节点覆盖。[I]

## 关键 crate/文件

- `codex-rs/arg0/src/lib.rs`: 常量、dispatch path struct、argv0/argv1 branch、PATH alias tempdir、dotenv guard、runtime wrapper。[E: codex-rs/arg0/src/lib.rs:31][E: codex-rs/arg0/src/lib.rs:36][E: codex-rs/arg0/src/lib.rs:71][E: codex-rs/arg0/src/lib.rs:364]
- `codex-rs/linux-sandbox/src/lib.rs`: `codex_linux_sandbox::run_main()` 是 Linux sandbox branch 的目标函数。[E: codex-rs/linux-sandbox/src/lib.rs:65]
- `codex-rs/apply-patch/src/lib.rs`: `CODEX_CORE_APPLY_PATCH_ARG1` 是 argv1 branch 的 marker。[E: codex-rs/apply-patch/src/lib.rs:53]

## 数据模型

- `Arg0DispatchPaths`: `codex_self_exe`、`codex_linux_sandbox_exe` 和 `main_execve_wrapper_exe` 三个 optional paths；最后一个恒为 `None`，只为仍传入旧路径的 client 保留。[E: codex-rs/arg0/src/lib.rs:36][E: codex-rs/arg0/src/lib.rs:42][E: codex-rs/arg0/src/lib.rs:43][E: codex-rs/arg0/src/lib.rs:45][E: codex-rs/arg0/src/lib.rs:45][E: codex-rs/arg0/src/lib.rs:278]
- `Arg0PathEntryGuard`: 持有 lock file、temp dir 和 `Arg0DispatchPaths`；字段顺序保证先关闭 lock 再删目录（避免 NFS `.nfs*` 残留）。[E: codex-rs/arg0/src/lib.rs:49][E: codex-rs/arg0/src/lib.rs:53][E: codex-rs/arg0/src/lib.rs:52][E: codex-rs/arg0/src/lib.rs:53][E: codex-rs/arg0/src/lib.rs:54]
- constants: `APPLY_PATCH_ARG0` 是 `apply_patch`，兼容拼写是 `applypatch`，Linux sandbox alias 来自 `codex_sandboxing::linux::CODEX_LINUX_SANDBOX_ARG0`。[E: codex-rs/arg0/src/lib.rs:31][E: codex-rs/arg0/src/lib.rs:32][E: codex-rs/arg0/src/lib.rs:13]

## 控制流

1. `arg0_dispatch` 先从环境中抹掉 pane-scoped 的 terminal resume token（`OSC7577_TOKEN` 与旧的 `PROGRAM_RESUME_TOKEN`），Linux 上随后初始化 PTY spawn helper。[E: codex-rs/arg0/src/lib.rs:29][E: codex-rs/arg0/src/lib.rs:27][E: codex-rs/arg0/src/lib.rs:72][E: codex-rs/arg0/src/lib.rs:79][E: codex-rs/arg0/src/lib.rs:85]
2. 从 `argv[0]` 的 file name 取 `exe_name`（取不到用空串）。Linux 上若 argv0 位于 `/proc/self/fd` 且参数含匹配的 `--inner-exe-fd=`，直接进 Linux sandbox（兼容无法改 argv0 的旧 system bwrap）。[E: codex-rs/arg0/src/lib.rs:87][E: codex-rs/arg0/src/lib.rs:92][E: codex-rs/arg0/src/lib.rs:97][E: codex-rs/arg0/src/lib.rs:104]
3. `exe_name == CODEX_LINUX_SANDBOX_ARG0` 调 `codex_linux_sandbox::run_main()`；`apply_patch`/`applypatch` 调 `codex_apply_patch::main()`。[E: codex-rs/arg0/src/lib.rs:107][E: codex-rs/arg0/src/lib.rs:109][E: codex-rs/arg0/src/lib.rs:110][E: codex-rs/arg0/src/lib.rs:111]
4. `argv[1]` 依次匹配 `CODEX_WINDOWS_MXC_ARG1`、Unix 的 `CODEX_ARG0_EXEC_HELPER_ARG1`、`CODEX_FS_HELPER_ARG1`、Windows 的 `CODEX_WINDOWS_SANDBOX_ARG1`。[E: codex-rs/arg0/src/lib.rs:115][E: codex-rs/arg0/src/lib.rs:116][E: codex-rs/arg0/src/lib.rs:119][E: codex-rs/arg0/src/lib.rs:120][E: codex-rs/arg0/src/lib.rs:122][E: codex-rs/arg0/src/lib.rs:123][E: codex-rs/arg0/src/lib.rs:126][E: codex-rs/arg0/src/lib.rs:127]
5. 如果 `argv[1] == CODEX_CORE_APPLY_PATCH_ARG1`，要求 `argv[2]` 是 UTF-8 patch body，建 current-thread runtime，用 `codex_apply_patch::apply_patch` 和 `LOCAL_FS`（无 sandbox context）执行后按结果 exit。[E: codex-rs/arg0/src/lib.rs:129][E: codex-rs/arg0/src/lib.rs:130][E: codex-rs/arg0/src/lib.rs:140][E: codex-rs/arg0/src/lib.rs:147][E: codex-rs/arg0/src/lib.rs:152][E: codex-rs/arg0/src/lib.rs:164]
6. 没有命中特殊入口时先 `load_dotenv`，再创建 alias PATH entry（失败只告警，仍保留 package path）、更新 `PATH`，返回 optional guard。[E: codex-rs/arg0/src/lib.rs:169][E: codex-rs/arg0/src/lib.rs:171][E: codex-rs/arg0/src/lib.rs:180][E: codex-rs/arg0/src/lib.rs:183][E: codex-rs/arg0/src/lib.rs:199]
7. `arg0_dispatch_or_else` 在 Linux 上先 `prepare_bundled_bwrap` 并注册 self helper，然后在固定 stack size 的 `codex-main` 线程里建 tokio runtime，构造 `Arg0DispatchPaths` 传给 CLI main future。[E: codex-rs/arg0/src/lib.rs:229][E: codex-rs/arg0/src/lib.rs:237][E: codex-rs/arg0/src/lib.rs:242][E: codex-rs/arg0/src/lib.rs:244][E: codex-rs/arg0/src/lib.rs:250][E: codex-rs/arg0/src/lib.rs:252][E: codex-rs/arg0/src/lib.rs:254][E: codex-rs/arg0/src/lib.rs:277]

## PATH alias 生成

- `prepare_path_entry_for_codex_aliases` 使用 Codex home 下按 OS 区分的 `tmp/arg0-<os>` 作为 root（Windows 与 WSL 可能共享 CODEX_HOME 但不共享 lock namespace，且旧 client 会清理 `tmp/arg0`），Unix 上 chmod 0700，并清理陈旧 entries。[E: codex-rs/arg0/src/lib.rs:364][E: codex-rs/arg0/src/lib.rs:397][E: codex-rs/arg0/src/lib.rs:398][E: codex-rs/arg0/src/lib.rs:405][E: codex-rs/arg0/src/lib.rs:409]
- 每个 session 建 tempdir 与 `.lock`，写入 `apply_patch`、`applypatch`，Linux 额外有 `codex-linux-sandbox`。Unix 用 symlink，Windows 用经 `CODEX_CORE_APPLY_PATCH_ARG1` 转发的 `.bat`。[E: codex-rs/arg0/src/lib.rs:413][E: codex-rs/arg0/src/lib.rs:418][E: codex-rs/arg0/src/lib.rs:425][E: codex-rs/arg0/src/lib.rs:427][E: codex-rs/arg0/src/lib.rs:431][E: codex-rs/arg0/src/lib.rs:438][E: codex-rs/arg0/src/lib.rs:443][E: codex-rs/arg0/src/lib.rs:449]
- alias 目录会 prepend 到 `PATH`，由 `Arg0PathEntryGuard` 保活。[E: codex-rs/arg0/src/lib.rs:456][E: codex-rs/arg0/src/lib.rs:474]
- `linux_sandbox_exe_path` 优先返回 alias path，否则回退 current executable。[E: codex-rs/arg0/src/lib.rs:293][E: codex-rs/arg0/src/lib.rs:300][E: codex-rs/arg0/src/lib.rs:301]

## dotenv 与 runtime

- `.env` loading 在创建多线程 runtime 前执行；`set_filtered` 跳过大写后以 `CODEX_` 开头的 key。[E: codex-rs/arg0/src/lib.rs:169][E: codex-rs/arg0/src/lib.rs:312][E: codex-rs/arg0/src/lib.rs:318][E: codex-rs/arg0/src/lib.rs:329][E: codex-rs/arg0/src/lib.rs:340]
- 主线程 `.stack_size` 与 runtime `.thread_stack_size` 共用 `THREAD_STACK_SIZE_BYTES`。[E: codex-rs/arg0/src/lib.rs:8][E: codex-rs/arg0/src/lib.rs:252][E: codex-rs/arg0/src/lib.rs:308]

## 设计动机与权衡

- 一个 binary 承担 CLI、apply_patch、sandbox helper 等角色，减少分发多个 helper binary 的需要。[I]
- lock file 加 janitor 清理避免过期 symlink/bat 长期留在 Codex home；alias path 让 child process 可用普通命令名重新进入当前 binary。[I]

## gotcha

- core apply-patch argv1 branch 不走 shell command string parser；它直接读 `argv[2]` patch body，在当前 process 内调用 apply_patch engine。[E: codex-rs/arg0/src/lib.rs:129][E: codex-rs/arg0/src/lib.rs:130][E: codex-rs/arg0/src/lib.rs:147]
- `load_dotenv` 的 `CODEX_` 检查发生在 key 层面，匹配的 entry 被跳过而不写入 process env。[E: codex-rs/arg0/src/lib.rs:318][E: codex-rs/arg0/src/lib.rs:340]

## Sources

- `codex-rs/arg0/src/lib.rs`
- `codex-rs/linux-sandbox/src/lib.rs`
- `codex-rs/apply-patch/src/lib.rs`

## 相关

- `spine.process-lifecycle`
- `subsys.exec-sandbox.sandbox-linux`
- `subsys.exec-sandbox.apply-patch-engine`
- `subsys.exec-sandbox.shell-escalation`
