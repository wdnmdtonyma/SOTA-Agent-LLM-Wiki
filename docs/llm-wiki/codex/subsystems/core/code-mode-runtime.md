---
id: subsys.core.code-mode-runtime
title: Code Mode runtime 与 remote host
kind: subsystem
tier: T2
source: [codex-rs/app-server/src/lib.rs, codex-rs/core/src/thread_manager.rs, codex-rs/core/src/code_mode_host.rs, codex-rs/core/src/tools/code_mode/execute_handler.rs, codex-rs/core/src/tools/code_mode/wait_handler.rs, codex-rs/core/src/tools/code_mode/mod.rs, codex-rs/code-mode/src/lib.rs, codex-rs/code-mode-runtime/src/lib.rs, codex-rs/code-mode-runtime/src/service.rs, codex-rs/code-mode-host/src/lib.rs, codex-rs/code-mode-host/src/main.rs, codex-rs/code-mode-host/src/transport.rs, codex-rs/code-mode-host/src/grpc_transport.rs, codex-rs/code-mode-host/src/grpc/session.rs, codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto, codex-rs/analytics/src/facts.rs, codex-rs/analytics/src/reducer.rs]
symbols: [CodeModeSessionProvider, DisabledCodeModeSessionProvider, ProcessOwnedGrpcCodeModeSessionProvider, GrpcCodeModeSessionProvider, InProcessCodeModeSession]
related: [tool.code-mode-exec, tool.code-mode-wait, subsys.app-server.transport, subsys.platform.analytics, ref.feature-flags]
evidence: explicit
status: verified
updated: c38deaad74
---

> 本地 V8 runtime 在独立 `code-mode-runtime` crate；`code-mode` crate 只公开 protocol、disabled provider 与 gRPC session provider。进程内托管 host 的 `ProcessOwnedGrpcCodeModeSessionProvider` 已移到 `core/src/code_mode_host.rs`，它启动 `codex-code-mode-host` 子进程并经 `grpc+stdio://` 通信。旧的 framed `ProcessOwnedCodeModeSessionProvider` 与 `remote_session.rs` 已删除。core 不会回退到同进程 V8。[E: codex-rs/code-mode/src/lib.rs:6][E: codex-rs/code-mode/src/lib.rs:8][E: codex-rs/core/src/code_mode_host.rs:102][E: codex-rs/core/src/code_mode_host.rs:336]

## Crate 边界

| crate | 当前职责 |
|---|---|
| `code-mode-protocol` | cell/session/host wire types、runtime contract，以及 `codex.code_mode.v1` gRPC proto。[E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:3][E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:12] |
| `code-mode-runtime` | `cell_actor`、session runtime、V8 初始化与 `InProcessCodeModeSession`。[E: codex-rs/code-mode-runtime/src/lib.rs:1][E: codex-rs/code-mode-runtime/src/lib.rs:12] |
| `code-mode-host` | 把 in-process runtime 封装为 gRPC host（经 stdio 或 TCP），并施加 in-flight request（`MAX_PENDING_DELEGATE_CALLS * 2`）与 active-cell（2048）上限。可选的 WebSocket listener 只转发 OTLP trace，不是 session transport。[E: codex-rs/code-mode-host/src/lib.rs:25][E: codex-rs/code-mode-host/src/lib.rs:27][E: codex-rs/code-mode-host/src/lib.rs:66][E: codex-rs/code-mode-host/src/main.rs:32] |
| `code-mode` | gRPC session client（连接、重连、callback、deadline）与 disabled provider；不含 V8 实现。[E: codex-rs/code-mode/src/lib.rs:2][E: codex-rs/code-mode/src/lib.rs:1] |
| `code-mode` | 远程 session/provider、连接复用与 host process ownership；不再包含 V8 service implementation。[E: codex-rs/code-mode/src/lib.rs:2][E: codex-rs/code-mode/src/lib.rs:5] |
| core handlers | 构造 execute/wait/terminate request、关联 rollout/analytics，并把 runtime response 转为模型输出。 |

## Provider 选择

默认 `ThreadManager` 仅在 `Feature::CodeModeHost` 启用或 legacy `disable_in_process_fallback` 为 true 时用 process-owned gRPC provider；否则安装 `DisabledCodeModeSessionProvider`。变量名保留兼容语义，但没有 core 内的 in-process fallback。[E: codex-rs/core/src/thread_manager.rs:891][E: codex-rs/core/src/thread_manager.rs:892][E: codex-rs/core/src/thread_manager.rs:899]

app-server 按 `CodeModeHostTransport` 选择 provider：`Local` 不注入远程 provider（回落到 ThreadManager 分支），`Grpc` 构造 `GrpcCodeModeSessionProvider` 并要求 `Feature::CodeModeHost`。[E: codex-rs/app-server/src/lib.rs:636][E: codex-rs/app-server/src/lib.rs:639][E: codex-rs/app-server/src/lib.rs:646]

process-owned provider 启动 `codex-code-mode-host`；host 内部才创建 `InProcessCodeModeSession`。因此“本地 code mode”仍是独立 host process，而不是 core 进程内 V8。[E: codex-rs/core/src/code_mode_host.rs:342][E: codex-rs/code-mode-runtime/src/lib.rs:12]

## Cell 生命周期

`exec` handler 解析 JavaScript、收集 nested tool definitions，向 session provider 发送 `ExecuteRequest`。收到 cell id 后，它记录 `CellStarted` fact、开启 rollout trace，并在等待 initial response 前标记 cell ready for dispatch。[E: codex-rs/core/src/tools/code_mode/execute_handler.rs:77][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:107][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:155][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:170][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:178]

首个 response 若不是 `Yielded`，handler 立即记录 terminal lifecycle 并发送 `CellClosed`；yielded cell 则由后续 `wait`/terminate 完成同一生命周期。[E: codex-rs/core/src/tools/code_mode/execute_handler.rs:192][E: codex-rs/core/src/tools/code_mode/execute_handler.rs:200]

nested tool dispatch 会拒绝 `exec` 自调用。[E: codex-rs/core/src/tools/code_mode/mod.rs:393]

## Host transport

session listen URL 支持默认 `grpc+stdio://`（`stdio`/`stdio://` 为同义写法）与 `grpc://IP:PORT`；两者都是 gRPC。[E: codex-rs/code-mode-host/src/transport.rs:8][E: codex-rs/code-mode-host/src/transport.rs:26][E: codex-rs/code-mode-host/src/transport.rs:30][E: codex-rs/code-mode-host/src/transport.rs:40]

可选的 `--otel-trace-listen` WebSocket 只转发 raw OTLP trace batches，与 cell/session RPC 无关；也可用 `--otel-trace-exporter` 指定 OTLP/HTTP 导出端点（两者互斥）。[E: codex-rs/code-mode-host/src/main.rs:32][E: codex-rs/code-mode-host/src/main.rs:36]

gRPC TCP listener 把 `CodeModeHost` proto service 挂到 tonic/axum router，启用 Zstd 响应压缩并暴露 HTTP `/healthz`。除 `GET /healthz` 外，非 HTTP/2 请求会被拒绝。[E: codex-rs/code-mode-host/src/grpc_transport.rs:39][E: codex-rs/code-mode-host/src/grpc_transport.rs:45][E: codex-rs/code-mode-host/src/grpc_transport.rs:51]

proto `CodeModeHost` 把 session event stream、tool subscription、execute 和 tool completion 拆成独立 RPC，避免大 payload 阻塞控制面；另有 `GetProcessMetrics`、`CancelWait`、`Terminate` 等。[E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:12][E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:15][E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:19][E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:25][E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:31][E: codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto:38]

## Session / description 上限

gRPC `open_session` 每次生成新 UUID 并插入 session map，不设 open-session 数量或 tool-description 大小上限；`SessionOpened` 同时通告 tool catalog signature、namespace instructions、catalog revision 与 server 端 output truncation 能力。限制仍是 request/active-cell/control/delegate semaphore。[E: codex-rs/code-mode-host/src/grpc/session.rs:119][E: codex-rs/code-mode-host/src/grpc/session.rs:135][E: codex-rs/code-mode-host/src/grpc/session.rs:149][E: codex-rs/code-mode-host/src/grpc/session.rs:108][E: codex-rs/code-mode-host/src/lib.rs:25]


## Analytics 归并

analytics 接收 `CellStarted`、`ChildStarted`、`CellClosed`、`SamplingResponseCompleted` 和 terminal `Completed` facts。[E: codex-rs/analytics/src/facts.rs:75][E: codex-rs/analytics/src/facts.rs:82][E: codex-rs/analytics/src/facts.rs:88][E: codex-rs/analytics/src/facts.rs:93][E: codex-rs/analytics/src/facts.rs:99]

## Sources

- `codex-rs/app-server/src/lib.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/core/src/tools/code_mode/execute_handler.rs`
- `codex-rs/core/src/tools/code_mode/wait_handler.rs`
- `codex-rs/code-mode/src/lib.rs`
- `codex-rs/core/src/code_mode_host.rs`
- `codex-rs/core/src/tools/code_mode/mod.rs`
- `codex-rs/code-mode-runtime/src/lib.rs`
- `codex-rs/code-mode-runtime/src/service.rs`
- `codex-rs/code-mode-host/src/lib.rs`
- `codex-rs/code-mode-host/src/main.rs`
- `codex-rs/code-mode-host/src/transport.rs`
- `codex-rs/code-mode-host/src/grpc_transport.rs`
- `codex-rs/code-mode-host/src/grpc/session.rs`
- `codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto`
- `codex-rs/analytics/src/facts.rs`
- `codex-rs/analytics/src/reducer.rs`

## 相关

- [exec code-mode 工具](../../surface/tools/code-mode-exec.md)
- [wait code-mode 工具](../../surface/tools/code-mode-wait.md)
- [Analytics](../platform/analytics.md)
