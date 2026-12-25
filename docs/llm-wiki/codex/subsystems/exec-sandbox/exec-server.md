---
id: subsys.exec-sandbox.exec-server
title: exec-server 与 PTY runtime
kind: subsystem
tier: T2
source: [codex-rs/exec-server-protocol/src/lib.rs, codex-rs/exec-server-protocol/src/protocol.rs, codex-rs/exec-server-protocol/src/network_policy.rs, codex-rs/exec-server/src/server, codex-rs/exec-server/src/server/request_dispatcher.rs, codex-rs/exec-server/src/server/registry.rs, codex-rs/exec-server/src/local_process.rs, codex-rs/exec-server/src/process.rs, codex-rs/exec-server/src/remote_process.rs, codex-rs/exec-server/src/client.rs, codex-rs/exec-server/src/client_recovery.rs, codex-rs/exec-server/src/remote.rs, codex-rs/exec-server/src/remote_file_system.rs, codex-rs/exec-server/src/capability_discovery.rs, codex-rs/exec-server/src/environment.rs, codex-rs/exec-server/src/environment_config.rs, codex-rs/exec-server/src/sandboxed_file_open.rs, codex-rs/exec-server/src/network_policy_decisions.rs, codex-rs/exec-server/src/process_sandbox.rs, bazel/rules/testing/compat/exec_server_compat_test.rs, MODULE.bazel, codex-rs/exec-server/src/server/file_system_handler.rs, codex-rs/exec-server/src/runtime_options.rs, codex-rs/cli/src/main.rs, codex-rs/utils/pty/src, codex-rs/core/src/tools/runtimes/unified_exec.rs, codex-rs/core/src/unified_exec/process_manager.rs, codex-rs/core/src/unified_exec/process.rs, codex-rs/features/src/lib.rs]
symbols: [ExecServerHandler, ConnectionProcessor, RequestDispatcher, SessionRegistry, LocalProcess, RunningProcess, RemoteProcess, ExecBackend::start_with_network_policy_decider, NetworkPolicyRequestParams, ExecServerNetworkPolicyDecision, ProcessSandboxType, CapabilityRootDiscoverRequest, spawn_pty_process, spawn_pipe_process, ProcessHandle]
related: [tool.exec-command, tool.write-stdin, subsys.exec-sandbox.overview, spine.shell-exec-flow]
evidence: explicit
status: verified
updated: f8cc658d46
---

> exec-server 是 Codex 的 JSON-RPC process/file-system server：本地可监听 `ws://IP:PORT` 或 `stdio`，remote mode 则经 registry/Noise relay 暴露 executor；它管理可 attach/resume 的 sessions、PTY/pipe processes、sandboxed filesystem 与 controller-side network callbacks。version-skew 兼容测试已迁到 Bazel harness，不再使用已删除的 `run_version_skew.sh`。[E: codex-rs/exec-server/src/server/transport.rs:92][E: codex-rs/exec-server/src/server/transport.rs:98][E: codex-rs/exec-server/src/server/transport.rs:102][E: bazel/rules/testing/compat/exec_server_compat_test.rs:49]

## 能回答的问题

- exec-server connection 如何路由 JSON-RPC requests 与 notifications？
- session attach/resume/detach 的 TTL 语义是什么？
- `process/start`、`process/read`、`process/write`、`process/terminate` 在 handler 中怎样进入 process layer？
- `LocalProcess` 怎样保留输出 chunks、发送 notifications、处理 stdin 和 terminate？
- per-process managed network proxy 为什么要存活到所有继承的 output streams 关闭？
- `network/policyRequest` 如何在 exec-server 与 controller 间反向询问 allow/deny/ask？
- PTY 与 pipe spawn backend 的差异在哪里？
- remote exec 怎样把进程生命周期、network review 与父 stdin 绑定？
- capability discovery 和 remote filesystem 怎样保持 sandbox context？

## 职责边界

exec-server 节点覆盖 server/session lifecycle、local/remote process backend、remote filesystem/capability discovery 和 `codex_utils_pty` adapter。它不定义 shell tool approval 或 OS sandbox policy language；controller 只在 remote network callback path 注入 authoritative decider，executor 仍负责 local proxy enforcement。[I]

## 关键 crate/文件

- `codex-rs/exec-server/src/server/transport.rs`: 解析 `ws://IP:PORT` 和 `stdio` listen URL，再分发到 WebSocket listener 或 stdio connection processor。[E: codex-rs/exec-server/src/server/transport.rs:92][E: codex-rs/exec-server/src/server/transport.rs:116]
- `codex-rs/exec-server/src/server/processor.rs`: 建立 connection-local handler/outbound pump，并以 inbound loop 保持 initialize/initialized ordering；具体 message dispatch 委托给 `RequestDispatcher`。[E: codex-rs/exec-server/src/server/processor.rs:114][E: codex-rs/exec-server/src/server/processor.rs:170]
- `codex-rs/exec-server/src/server/request_dispatcher.rs`: 处理 request/notification/reverse response；可按 Inline 或 Concurrent lanes 调度。[E: codex-rs/exec-server/src/server/request_dispatcher.rs:50][E: codex-rs/exec-server/src/server/request_dispatcher.rs:203]
- `codex-rs/exec-server/src/server/handler.rs`: `ExecServerHandler` 持有 session registry、notification sender、current session、active body stream ids、background-task shutdown/tracker、filesystem handler、runtime paths、HTTP client、initialize requested flag 和 initialized flag。[E: codex-rs/exec-server/src/server/handler.rs:90]
- `codex-rs/exec-server/src/server/session_registry.rs`: session attach/resume/detach、detached TTL expiration 和 process shutdown。[E: codex-rs/exec-server/src/server/session_registry.rs:25][E: codex-rs/exec-server/src/server/session_registry.rs:97]
- `codex-rs/exec-server/src/local_process.rs`: process map、stream chunks、output retention、idempotent stdin write、terminate、exit watch、sandbox-denied detection。[E: codex-rs/exec-server/src/local_process.rs:103][E: codex-rs/exec-server/src/local_process.rs:298]
- `codex-rs/utils/pty/src`: portable PTY 和 pipe process drivers。[E: codex-rs/utils/pty/src/lib.rs:42][E: codex-rs/utils/pty/src/lib.rs:66]
- `bazel/rules/testing/compat/exec_server_compat_test.rs`: current/released app-server 与 exec-server 的 Noise version-skew 测试。[E: bazel/rules/testing/compat/exec_server_compat_test.rs:49]

## 数据模型

- `ExecServerHandler`: connection-local handler state 包含 `executor_registration`、`session_registry`、`notifications`、`session`、active body stream ids、background-task shutdown/tracker、`file_system`、字段名仍为 `runtime_paths` 但类型是 `ExecServerRuntimeOptions`（定义在 `runtime_options.rs`，旧 `runtime_paths.rs` 已删除）、`http_client`、`initialize_requested`、`initialized`。[E: codex-rs/exec-server/src/server/handler.rs:91][E: codex-rs/exec-server/src/server/handler.rs:104][E: codex-rs/exec-server/src/server/handler.rs:107][E: codex-rs/exec-server/src/runtime_options.rs:10]
- `SessionRegistry`: 用 `Mutex<HashMap<String, Arc<SessionEntry>>>` 保存可 resume 的 sessions；每个 entry 持有 session id 与 process handler。[E: codex-rs/exec-server/src/server/session_registry.rs:35][E: codex-rs/exec-server/src/server/session_registry.rs:35][E: codex-rs/exec-server/src/server/session_registry.rs:40][E: codex-rs/exec-server/src/server/session_registry.rs:41][E: codex-rs/exec-server/src/server/session_registry.rs:41]
- attachment state 分 `Attached` / `Detached { expires_at }`，另有 pending claim；`DirectNoiseAttachment` 携带 harness key，用于判断同一 harness 能否替换既有连接。[E: codex-rs/exec-server/src/server/session_registry.rs:234][E: codex-rs/exec-server/src/server/session_registry.rs:235][E: codex-rs/exec-server/src/server/session_registry.rs:246][E: codex-rs/exec-server/src/server/session_registry.rs:252][E: codex-rs/exec-server/src/server/session_registry.rs:258][E: codex-rs/exec-server/src/noise_relay/stream_handler.rs:33]
- `RunningProcess` 保存 process session、tty/pipe-stdin flags、accepted stdin write ids、retained output/bytes、sequence/exit/wake/event/open-stream state、metrics、sandbox-denied state，以及与该 process 同生命周期的 optional `NetworkProxyHandle`。[E: codex-rs/exec-server/src/local_process.rs:103][E: codex-rs/exec-server/src/local_process.rs:122]
- `ExecResponse.sandbox_type` 是 optional：新 peer 显式报告 none/Seatbelt/Linux/Windows backend，旧 peer 缺字段时 controller 不猜 backend。[E: codex-rs/exec-server-protocol/src/protocol.rs:564]

## 控制流

1. `run_transport` 调用 `parse_listen_url`：`stdio` / `stdio://` 走 stdio connection，`ws://` 走 WebSocket listener。[E: codex-rs/exec-server/src/server/transport.rs:92][E: codex-rs/exec-server/src/server/transport.rs:98][E: codex-rs/exec-server/src/server/transport.rs:102][E: codex-rs/exec-server/src/server/transport.rs:116][E: codex-rs/exec-server/src/server/transport.rs:124]
2. `run_connection` 建立 handler/outbound pump，并创建 `RequestDispatcher`。[E: codex-rs/exec-server/src/server/processor.rs:121][E: codex-rs/exec-server/src/server/processor.rs:170]
3. inbound loop 逐个处理 event；具体 request/notification/response 由 dispatcher 执行。[E: codex-rs/exec-server/src/server/processor.rs:180]
4. handler 的 `initialize` 只能执行一次；它调用 `SessionRegistry::attach` attach 或 resume session，并返回 `InitializeResponse { session_id, environment_info }`。客户端随后发送 `initialized` notification 时，`initialized()` 才把 initialized flag 置为 true。[E: codex-rs/exec-server/src/server/handler.rs:154][E: codex-rs/exec-server/src/server/handler.rs:158][E: codex-rs/exec-server/src/server/handler.rs:190][E: codex-rs/exec-server/src/server/handler.rs:202]
5. `SessionRegistry::attach` 对 unknown 或已过期 session id 返回 invalid request（过期的会 shutdown 其 process）；仍被其它连接占用时返回 session-already-attached，但同一 harness key 的新 Noise 请求可接管；被取消中的 attachment 会等待 detach 后 resume。没有 session id 时创建 UUID session。[E: codex-rs/exec-server/src/server/session_registry.rs:97][E: codex-rs/exec-server/src/server/session_registry.rs:103][E: codex-rs/exec-server/src/server/session_registry.rs:109][E: codex-rs/exec-server/src/server/session_registry.rs:119][E: codex-rs/exec-server/src/server/session_registry.rs:122][E: codex-rs/exec-server/src/server/session_registry.rs:125][E: codex-rs/exec-server/src/server/session_registry.rs:131][E: codex-rs/exec-server/src/server/session_registry.rs:137][E: codex-rs/exec-server/src/server/session_registry.rs:251][E: codex-rs/exec-server/src/server/session_registry.rs:258]
6. JSON-RPC `process/start` 路由到 `handler.exec`；`exec` 经 `require_initialized_for("exec")` 要求 connection 已 initialized，再把 `ExecParams` 交给 session process backend。[E: codex-rs/exec-server-protocol/src/protocol.rs:27][E: codex-rs/exec-server/src/server/registry.rs:87][E: codex-rs/exec-server/src/server/handler.rs:206][E: codex-rs/exec-server/src/server/handler.rs:211]
7. `LocalProcess::start_process` 校验 network policy timeout/process id，准备 sandboxed exec request，再选择 PTY/pipe backend。[E: codex-rs/exec-server/src/local_process.rs:298][E: codex-rs/exec-server/src/local_process.rs:324]
8. output retention 使用 1 MiB byte cap 和 50,000 chunk cap，让 `process/read` 可以补读历史输出，同时避免大量微小 chunks 超过共享 JSON value budget。[E: codex-rs/exec-server/src/local_process.rs:90][E: codex-rs/exec-server/src/local_process.rs:93][E: codex-rs/exec-server-protocol/src/protocol.rs:28]
9. `process/write` acceptance 按 `write_id` 幂等：已接受的 retry 只 acknowledge，不再把同一 stdin bytes 写两次。[E: codex-rs/exec-server-protocol/src/protocol.rs:29][E: codex-rs/exec-server/src/local_process.rs:132][E: codex-rs/exec-server/src/local_process.rs:138]

## Network policy callback

反向 server request `network/policyRequest` 的 params 包含 process id 与 `{protocol, host, port}`；protocol 可为 HTTP、HTTPS CONNECT、SOCKS5 TCP/UDP，response decision 是 `allow`、`deny {reason}` 或 `ask {reason}`。[E: codex-rs/exec-server-protocol/src/network_policy.rs:6][E: codex-rs/exec-server-protocol/src/network_policy.rs:14][E: codex-rs/exec-server-protocol/src/network_policy.rs:65]

executor-local `LocalProcess` 只有在 launch config 提供非零 `policy_decision_timeout_ms` 时才安装反向 decider。[E: codex-rs/exec-server/src/local_process.rs:320][E: codex-rs/exec-server/src/local_process.rs:324]

不支持 remote callback 的 backend 在 `start_with_options` 收到 decider 时返回 protocol error。[E: codex-rs/exec-server/src/process.rs:278][E: codex-rs/exec-server/src/process.rs:283][E: codex-rs/exec-server/src/process.rs:286]

`Ask` 是协议与 policy engine 的第三种决定，但仅凭 exec-server 层不能断言一定弹出 UI；是否提示、自动批准或拒绝由上层 controller 的 decider 决定。[U]

## Remote ownership、compatibility 与 filesystem

`ExecResponse.sandbox_type` 是 optional compatibility field：缺字段时 controller 不猜 backend，也就跳过本地 normalized violation attribution。[E: codex-rs/exec-server-protocol/src/protocol.rs:564]

`FileSystemHandler::read_file` 返回 base64 编码 bytes；`write_file` 接收 base64 并 decode，decode 失败映射 invalid request。[E: codex-rs/exec-server/src/server/file_system_handler.rs:202][E: codex-rs/exec-server/src/server/file_system_handler.rs:210]

`FileSystemHandler` 还暴露 `walk`。[E: codex-rs/exec-server/src/server/file_system_handler.rs:343]

Windows 上 `Feature::UnifiedExec` 现在默认 `true`，因此 Windows executor 默认也走 unified exec 路径。[E: codex-rs/features/src/lib.rs:1422]

protocol crate **不再**声明 0.145.0 runtime 兼容常量。Bazel 侧的 released archive 不再写死版本号，而是拉取 `latest` 与 `historical` 两个 stable release。[E: MODULE.bazel:561][E: MODULE.bazel:563][E: MODULE.bazel:566][E: MODULE.bazel:568][E: bazel/rules/testing/compat/exec_server_compat_test.rs:49][E: bazel/rules/testing/compat/exec_server_compat_test.rs:57]

## PTY 与 pipe backend

- `spawn_pty_process` 从 `codex_utils_pty` 导出，供交互式 PTY 使用。[E: codex-rs/utils/pty/src/lib.rs:66]
- `spawn_pipe_process` 用普通 pipes 做非交互进程。[E: codex-rs/utils/pty/src/lib.rs:42]
- `ProcessHandle` / `SpawnedProcess` / `spawn_from_driver` 是 exec-server 与底层 ConPTY/portable PTY/pipe 之间的适配层。[E: codex-rs/utils/pty/src/lib.rs:48][E: codex-rs/utils/pty/src/lib.rs:52][E: codex-rs/utils/pty/src/lib.rs:58]

## 设计动机与权衡

- session registry 允许 JSON-RPC connection 短暂 detach/resume，避免 transport churn 立刻丢掉 running process；TTL expiry 仍会 shutdown process backend。[E: codex-rs/exec-server/src/server/session_registry.rs:25][I]
- output retention 使用 sequence numbers、1 MiB byte cap 和 50,000 chunk cap，让 `process/read` 可以补读历史输出。[E: codex-rs/exec-server/src/local_process.rs:90]
- PTY 与 pipe backend 共享 `ProcessDriver`/`ProcessHandle` abstraction，exec-server 不需要知道底层是 ConPTY、portable PTY 还是 pipe process。[E: codex-rs/utils/pty/src/lib.rs:46]

## gotcha

- `DETACHED_SESSION_TTL` 在 test cfg 下是 200 ms，非 test cfg 下等于 `RECOVERY_RETENTION`（80 秒：50 秒 client 窗口、25 秒断线检测偏差、5 秒余量）；RPC output retention 非 test 下同样是 80 秒。[E: codex-rs/exec-server/src/server/session_registry.rs:23][E: codex-rs/exec-server/src/server/session_registry.rs:23][E: codex-rs/exec-server/src/server/session_registry.rs:23][E: codex-rs/exec-server/src/server/session_registry.rs:25][E: codex-rs/exec-server/src/server/session_registry.rs:27][E: codex-rs/exec-server/src/server/session_registry.rs:31]
- `process/write` acceptance 按 `write_id` 幂等；accepted retry 不是 child 已同步消费这些 bytes 的证明。[E: codex-rs/exec-server/src/local_process.rs:132]
- version-skew 测试依赖 `CODEX_TEST_RELEASED_CODEX` / `CODEX_TEST_CURRENT_CODEX`。缺少 `CODEX_TEST_RELEASED_CODEX` 时测试 skip；若 released 已设置但缺少 `CODEX_TEST_CURRENT_CODEX`，则返回 error 而不是 skip。[E: bazel/rules/testing/compat/exec_server_compat_test.rs:65][E: bazel/rules/testing/compat/exec_server_compat_test.rs:68]

## Sources

- `codex-rs/exec-server/src/server`
- `codex-rs/exec-server/src/server/request_dispatcher.rs`
- `codex-rs/exec-server/src/server/registry.rs`
- `codex-rs/exec-server/src/local_process.rs`
- `codex-rs/exec-server/src/process.rs`
- `codex-rs/exec-server/src/remote_process.rs`
- `codex-rs/exec-server/src/client.rs`
- `codex-rs/exec-server/src/remote.rs`
- `codex-rs/exec-server/src/remote_file_system.rs`
- `codex-rs/exec-server/src/capability_discovery.rs`
- `codex-rs/exec-server/src/environment.rs`
- `codex-rs/exec-server/src/environment_config.rs`
- `codex-rs/exec-server/src/sandboxed_file_open.rs`
- `codex-rs/exec-server-protocol/src/lib.rs`
- `codex-rs/exec-server-protocol/src/protocol.rs`
- `codex-rs/exec-server-protocol/src/network_policy.rs`
- `codex-rs/exec-server/src/network_policy_decisions.rs`
- `codex-rs/exec-server/src/client_recovery.rs`
- `codex-rs/exec-server/src/process_sandbox.rs`
- `bazel/rules/testing/compat/exec_server_compat_test.rs`
- `MODULE.bazel`
- `codex-rs/exec-server/src/server/file_system_handler.rs`
- `codex-rs/exec-server/src/runtime_options.rs`
- `codex-rs/cli/src/main.rs`
- `codex-rs/utils/pty/src`
- `codex-rs/core/src/tools/runtimes/unified_exec.rs`
- `codex-rs/core/src/unified_exec/process_manager.rs`
- `codex-rs/core/src/unified_exec/process.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- `tool.exec-command`
- `tool.write-stdin`
- `subsys.exec-sandbox.overview`
- `spine.shell-exec-flow`
