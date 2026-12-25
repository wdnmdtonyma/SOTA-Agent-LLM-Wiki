---
id: spine.process-lifecycle
title: 进程生命周期
kind: flow
tier: T0
source: [codex-rs/cli/src/main.rs, codex-rs/cli/src/config_override_args.rs, codex-rs/exec-server-cli/src/command.rs, codex-rs/arg0/src/lib.rs, codex-rs/exec-server/src/lib.rs, codex-rs/core/src/thread_manager.rs, codex-rs/core/src/session/mod.rs, codex-rs/tui/src/lib.rs, codex-rs/tui/src/onboarding/directory_trust.rs]
symbols: [main, dispatch_cli, ExecServerCommand::run, ThreadManagerState::spawn_thread, finalize_thread_spawn]
related: [spine.overview, spine.sq-eq-architecture, spine.turn-end-to-end, cli.subcommands, subsys.core.session-lifecycle, subsys.tui.onboarding]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Codex 进程生命周期先由 CLI `main` 进入 arg0/argv1 helper dispatch，再由 `dispatch_cli` 选择各 surface；standalone `exec-server` surface 经 `ExecServerCommand::run` 可运行 local listener 或注册 remote environment，`codex doctor` 走独立 diagnostics crate。agent runtime 边界仍是 `ThreadManagerState::spawn_thread` 调用 `Session::spawn`，返回 `Session` state 与 `SessionIo` endpoints。[E: codex-rs/cli/src/main.rs:1091][E: codex-rs/cli/src/main.rs:2045][E: codex-rs/exec-server-cli/src/command.rs:190][E: codex-rs/cli/src/main.rs:1894][E: codex-rs/core/src/thread_manager.rs:2822][E: codex-rs/core/src/session/mod.rs:832]

## 能回答的问题

- `codex` 可执行文件如何复用 argv0/argv1 helper 身份？
- TUI、exec、app-server、standalone exec-server、doctor、tcp-tunnel 在 CLI 入口如何分流？`codex mcp-server` 是否还存在？
- 创建或 resume TUI task 时 folder consent 在 picker 之后的哪一步？
- 一个 agent thread 何时从 process lifecycle 进入 session lifecycle？
- 为什么 `SessionConfigured` 必须作为新 thread 第一条事件？

```mermaid
flowchart TD
    OS["start codex binary"] --> MAIN["cli::main"]
    MAIN --> ARG0["arg0_dispatch_or_else"]
    ARG0 --> ALIAS["argv0/argv1 helper dispatch"]
    ARG0 --> CLI["dispatch_cli"]
    CLI --> TUI["run_interactive_tui"]
    CLI --> EXEC["codex_exec::run_main"]
    CLI --> APP["codex_app_server::run_main_with_transport_options"]
    CLI --> EXECSERVER["ExecServerCommand::run"]
    CLI --> DOCTOR["doctor::run_doctor"]
    CLI --> TCP["codex_tcp_tunnel::run"]
    TUI --> PICKER["picker resolves destination"]
    PICKER --> CONSENT["check_directory_trust"]
    TM["agent runtime entry: ThreadManagerState::spawn_thread"]
    CONSENT -. "create/resume TUI task" .-> TM
    EXEC -. "surface-specific thread start/resume" .-> TM
    APP -. "surface-specific thread start/resume" .-> TM
    TM --> SPAWN["Session::spawn"]
    SPAWN --> SESSION["Session + SessionIo + submission_loop"]
    SESSION --> FINALIZE["finalize_thread_spawn"]
    FINALIZE --> THREAD["registered CodexThread"]
```

## 端到端步骤

1. CLI binary 的 `main` 读取 resume token 与 remote-control env，在 `arg0_dispatch_or_else` closure 里调用 `dispatch_cli`；TUI future 在 dispatcher 返回后再 await。[E: codex-rs/cli/src/main.rs:1091][E: codex-rs/cli/src/main.rs:1094][E: codex-rs/cli/src/main.rs:1095][E: codex-rs/cli/src/main.rs:1096][E: codex-rs/cli/src/main.rs:1109][E: codex-rs/cli/src/main.rs:1110][E: codex-rs/cli/src/main.rs:1111] Linux/macOS 上隐藏的 `--codex-run-as-sandbox-launcher` 会先走 shared sandbox launcher。[E: codex-rs/cli/src/main.rs:1099][E: codex-rs/cli/src/main.rs:1105]
2. `arg0_dispatch` 先检查 argv0：`codex-linux-sandbox` 走 linux sandbox main，`apply_patch`/`applypatch` 走 standalone apply-patch main；旧的 `codex-execve-wrapper` 分支已移除。[E: codex-rs/arg0/src/lib.rs:71][E: codex-rs/arg0/src/lib.rs:88][E: codex-rs/arg0/src/lib.rs:89][E: codex-rs/arg0/src/lib.rs:107][E: codex-rs/arg0/src/lib.rs:110]
3. `arg0_dispatch` 还检查 argv1：Windows MXC helper（`CODEX_WINDOWS_MXC_ARG1` → `run_windows_mxc_main`）、unix exec helper、filesystem helper、Windows restricted-token sandbox wrapper 和 `CODEX_CORE_APPLY_PATCH_ARG1` 都可以在进入普通 CLI 前被处理。[E: codex-rs/arg0/src/lib.rs:115][E: codex-rs/arg0/src/lib.rs:116][E: codex-rs/arg0/src/lib.rs:119][E: codex-rs/arg0/src/lib.rs:122][E: codex-rs/arg0/src/lib.rs:126][E: codex-rs/arg0/src/lib.rs:129]
4. 普通路径下，`arg0_dispatch_or_else` 创建 `codex-main` thread，在线程内构建 Tokio runtime 并运行 async main closure；`run_main_with_arg0_guard` 给 main_fn 传入 helper executable paths。[E: codex-rs/arg0/src/lib.rs:229][E: codex-rs/arg0/src/lib.rs:250][E: codex-rs/arg0/src/lib.rs:255][E: codex-rs/arg0/src/lib.rs:267][E: codex-rs/arg0/src/lib.rs:286]
5. `dispatch_cli` 解析 `MultitoolCli`，由 `expand_flags` 把 `--enable/--disable` 折叠为 config overrides，然后按 subcommand 分流。`Subcommand` 共 **29** 个变体（含隐藏 `TcpTunnel`），没有 `McpServer`。[E: codex-rs/cli/src/main.rs:1158][E: codex-rs/cli/src/main.rs:1159][E: codex-rs/cli/src/main.rs:142][E: codex-rs/cli/src/main.rs:148][E: codex-rs/cli/src/config_override_args.rs:93][E: codex-rs/cli/src/config_override_args.rs:96]
6. 没有 subcommand（以及 `codex agents`）时进入 interactive TUI；`exec` 分支调用 `codex_exec::run_main`；VS Code app-server 分支调用 `codex_app_server`；`TcpTunnel` 调用 `codex_tcp_tunnel::run`；`doctor` 分支调用 doctor crate。stdio MCP **server** 入口已下线；`codex mcp` 只管理外部 MCP servers。[E: codex-rs/cli/src/main.rs:1214][E: codex-rs/cli/src/main.rs:1219][E: codex-rs/cli/src/main.rs:1259][E: codex-rs/cli/src/main.rs:1289][E: codex-rs/cli/src/main.rs:1346][E: codex-rs/cli/src/main.rs:1385][E: codex-rs/cli/src/main.rs:1470][E: codex-rs/cli/src/main.rs:1894]
7. `Subcommand::ExecServer` 调用 `ExecServerCommand::run`（现位于独立 crate `exec-server-cli`）：remote 模式要求 `--environment-id`，加载完整 config/auth 后注册 remote environment；`--exit-on-stdin-close` 要求 remote 模式，通常把 parent lifetime 设为 `StdinPipe`，token 来自 stdin 时改为 `MonitoredStdin`。[E: codex-rs/cli/src/main.rs:234][E: codex-rs/cli/src/main.rs:2038][E: codex-rs/cli/src/main.rs:2045][E: codex-rs/exec-server-cli/src/command.rs:182][E: codex-rs/exec-server-cli/src/command.rs:190][E: codex-rs/exec-server-cli/src/command.rs:223][E: codex-rs/exec-server-cli/src/command.rs:225][E: codex-rs/exec-server-cli/src/command.rs:238][E: codex-rs/exec-server-cli/src/command.rs:244][E: codex-rs/exec-server-cli/src/command.rs:245][E: codex-rs/exec-server-cli/src/command.rs:247]
8. Interactive TUI 的入口是 `run_interactive_tui`，内部再调 `codex_tui::run_main`。[E: codex-rs/cli/src/main.rs:2626][E: codex-rs/cli/src/main.rs:2673]
9. 创建或 resume TUI task 时，folder consent 不是“只在首次 onboarding 问一次”。picker 先解析 destination（resume/fork 选中的 thread 与 cwd），然后 `run_main` 调用 `onboarding::check_directory_trust`；local daemon resume 还会在 consent 期间再检查 folder 是否被其它 client 改掉。[E: codex-rs/tui/src/lib.rs:1943][E: codex-rs/tui/src/lib.rs:2110][E: codex-rs/tui/src/onboarding/directory_trust.rs:38][E: codex-rs/tui/src/onboarding/directory_trust.rs:55]
10. `spawn_thread` 处理 reserved-thread-id 约束、resumed-thread 去重，加载 user instructions/parent trace，再调用 `Session::spawn(SessionSpawnArgs { ... })`。[E: codex-rs/core/src/thread_manager.rs:2822][E: codex-rs/core/src/thread_manager.rs:3012][E: codex-rs/core/src/thread_manager.rs:3017][E: codex-rs/core/src/thread_manager.rs:3145][E: codex-rs/core/src/thread_manager.rs:3358]
11. `Session::spawn` 校验并挂上 parent trace，可被 agent tree shutdown 取消；`spawn_internal` 进入 `Session::initialize`，创建 channels、session state/services 和 background submission loop，返回 `(Arc<Session>, SessionIo)`。[E: codex-rs/core/src/session/mod.rs:832][E: codex-rs/core/src/session/mod.rs:849][E: codex-rs/core/src/session/mod.rs:859][E: codex-rs/core/src/session/mod.rs:867][E: codex-rs/core/src/session/mod.rs:870][E: codex-rs/core/src/session/mod.rs:873][E: codex-rs/core/src/session/mod.rs:1408][E: codex-rs/core/src/session/mod.rs:1415][E: codex-rs/core/src/session/mod.rs:1430]
12. `finalize_thread_spawn` 先通过 `io.next_event()` 读取启动握手，要求第一条是 `SessionConfigured`/`INITIAL_SUBMIT_ID`，然后才把 session+io 组装成 `CodexThread` 插入 map。[E: codex-rs/core/src/thread_manager.rs:3498][E: codex-rs/core/src/thread_manager.rs:3506][E: codex-rs/core/src/thread_manager.rs:3510][E: codex-rs/core/src/thread_manager.rs:3513]

## 关键决策点

- argv0/argv1 helper dispatch 让一个 binary 承担 helper 和普通 CLI 多种身份；普通 Codex runtime 只在 helper dispatch 未接管时启动。[E: codex-rs/arg0/src/lib.rs:71][E: codex-rs/arg0/src/lib.rs:110][E: codex-rs/arg0/src/lib.rs:129][E: codex-rs/arg0/src/lib.rs:229]
- standalone exec-server 的 remote 与 local 生命周期不同：remote 模式可绑定 parent stdin 并优雅 shutdown；该 stdin 绑定是显式 opt-in。[E: codex-rs/exec-server-cli/src/command.rs:244][E: codex-rs/exec-server-cli/src/command.rs:247]
- TUI folder consent 发生在 destination 已解析之后、thread spawn 之前；local daemon resume 会把 saved cwd 与当前 cwd 都排进 pending 队列。[E: codex-rs/tui/src/onboarding/directory_trust.rs:38][E: codex-rs/tui/src/onboarding/directory_trust.rs:55]
- `SessionConfigured` first-event gate 是 thread 注册前的启动握手；不满足该约束时 `finalize_thread_spawn` 返回 `SessionConfiguredNotFirstEvent`。[E: codex-rs/core/src/thread_manager.rs:3510][E: codex-rs/core/src/thread_manager.rs:3513]
- process lifecycle 到 turn lifecycle 的边界是 `Session` 已创建、`SessionIo` 开始接收 submissions；一次 user turn 的细节属于 `spine.turn-end-to-end`。[I]

## 深挖入口

- `cli.subcommands` 应列出 `Subcommand` enum 与每个 CLI surface。
- `subsys.tui.onboarding` 应展开 `check_directory_trust` 与 first-login onboarding screen。
- `subsys.core.session-lifecycle` 应展开 `Session::initialize`、resume/fork、rollout replay。
- `spine.sq-eq-architecture` 解释 thread 创建后 SQ/EQ 如何承载请求和事件。

## Sources

- codex-rs/cli/src/main.rs
- codex-rs/cli/src/config_override_args.rs
- codex-rs/exec-server-cli/src/command.rs
- codex-rs/arg0/src/lib.rs
- codex-rs/exec-server/src/lib.rs
- codex-rs/core/src/thread_manager.rs
- codex-rs/core/src/session/mod.rs
- codex-rs/tui/src/lib.rs
- codex-rs/tui/src/onboarding/directory_trust.rs

## 相关

- [Codex 源码总览](overview.md)
- [SQ/EQ 双队列架构](sq-eq-architecture.md)
- [一次 turn 端到端](turn-end-to-end.md)
- 索引 id：`cli.subcommands`
- [core session lifecycle](../subsystems/core/session-lifecycle.md)
- [TUI Onboarding](../subsystems/tui/onboarding.md)
