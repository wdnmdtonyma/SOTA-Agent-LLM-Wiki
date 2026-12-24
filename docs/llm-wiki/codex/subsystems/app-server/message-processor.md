---
id: subsys.app-server.message-processor
title: Message processor
kind: subsystem
tier: T2
source: [codex-rs/app-server/src/message_processor.rs, codex-rs/app-server/src/external_agent_migration/processor.rs, codex-rs/app-server/src/request_processors/thread_processor.rs, codex-rs/app-server/src/request_processors/turn_processor.rs, codex-rs/app-server/src/request_processors/account_processor.rs, codex-rs/app-server/src/request_processors/diagnostics.rs, codex-rs/app-server/src/lib.rs]
symbols: [MessageProcessor, MessageProcessor::process_request, MessageProcessor::process_client_request, MessageProcessor::handle_initialized_client_request, MessageProcessor::connection_closed, ThreadRequestProcessor, TurnRequestProcessor]
related: [subsys.app-server.session-management, subsys.app-server.transport, subsys.app-server.client-libs, tool.dynamic-tools, subsys.core.thread-queue, subsys.platform.diagnostics, rpc.thread-methods]
evidence: explicit
status: verified
updated: c38deaad74
---

`MessageProcessor` 是当前 app-server 的 typed request dispatcher。它持有 account/apps/catalog/config/fs/mcp/plugin/thread/thread-queue/turn 等 specialized processors，并把 JSON-RPC request 或 in-process typed request 统一送进 `handle_client_request`/`handle_initialized_client_request` 分派表。[E: codex-rs/app-server/src/message_processor.rs:160][E: codex-rs/app-server/src/message_processor.rs:168][E: codex-rs/app-server/src/message_processor.rs:188][E: codex-rs/app-server/src/message_processor.rs:189][E: codex-rs/app-server/src/message_processor.rs:729][E: codex-rs/app-server/src/message_processor.rs:774][E: codex-rs/app-server/src/message_processor.rs:1026][E: codex-rs/app-server/src/message_processor.rs:1213]

## 能回答的问题

- app-server JSON-RPC request 与 in-process typed request 如何进入同一个分派语义。
- `initialize` 与 initialized-only requests 的边界在哪里。
- `server/diagnostics` 以及 thread/turn/config/fs/account 等 request families 分别由哪些 processor 接管。
- dynamic tools 和 turn input 在进入 core 之前做哪些 app-server 层校验。

## 职责边界

- `process_request` 是 WebSocket/stdio JSON-RPC 路径：它构造 request trace/context，反序列化 `ClientRequest`，再调用 `handle_client_request`，并返回可选的 `ConnectionActivation` 交给调用方完成握手后续。[E: codex-rs/app-server/src/message_processor.rs:729][E: codex-rs/app-server/src/message_processor.rs:735][E: codex-rs/app-server/src/message_processor.rs:752][E: codex-rs/app-server/src/message_processor.rs:761][E: codex-rs/app-server/src/message_processor.rs:761]
- `process_client_request` 是 in-process embedder 的 typed path；它跳过 JSON deserialization，但仍委托 `handle_client_request`。拿到 activation 后它自己打开 broadcasts 并调用 `connection_initialized`，因为 in-process 没有 transport loop 做 post-initialize bookkeeping。[E: codex-rs/app-server/src/message_processor.rs:774][E: codex-rs/app-server/src/message_processor.rs:802][E: codex-rs/app-server/src/message_processor.rs:808][E: codex-rs/app-server/src/message_processor.rs:809]
- `handle_client_request` 先截获 `ClientRequest::Initialize`，调用 initialize processor 并 `activate` session；其它 request 走 `dispatch_initialized_client_request`：未 initialized 返回 `Not initialized`，再检查 experimental API gate、turn admission（server draining）和 serialization scope。[E: codex-rs/app-server/src/message_processor.rs:1034][E: codex-rs/app-server/src/message_processor.rs:1036][E: codex-rs/app-server/src/message_processor.rs:1038][E: codex-rs/app-server/src/message_processor.rs:1061][E: codex-rs/app-server/src/message_processor.rs:1065][E: codex-rs/app-server/src/message_processor.rs:1077][E: codex-rs/app-server/src/message_processor.rs:1135]
- initialized dispatcher 直接 match `ClientRequest` 到 specialized processors：`server/diagnostics` 走 `read_server_diagnostics()`，config/external-agent/fs/remote-control 在前半段处理，`modelProvider/capabilities/read` 走 config processor，thread lifecycle 与 `threadSection/*` / `thread/section/move` 在 `ThreadRequestProcessor`，experimental `rollout/compress` 也交给 `thread_processor.rollout_compress()`，queue 方法在 `ThreadQueueRequestProcessor`，turn/realtime/review 在 `TurnRequestProcessor`，project 方法走 `ProjectRequestProcessor`。account 系（含 Bedrock/GCP setup 与 Gateway OAuth `read/login/cancel`）走 `account_processor`；Gateway `login` 若连接 opted out `account/gatewayOAuth/changed` 则 invalid request。逐方法 catalog 见 [`rpc.thread-methods`](../../surface/app-server/thread-methods.md)，本节点只记分派边界。[E: codex-rs/app-server/src/message_processor.rs:1281][E: codex-rs/app-server/src/message_processor.rs:1449][E: codex-rs/app-server/src/message_processor.rs:1556][E: codex-rs/app-server/src/message_processor.rs:1607][E: codex-rs/app-server/src/message_processor.rs:1634][E: codex-rs/app-server/src/message_processor.rs:1649][E: codex-rs/app-server/src/message_processor.rs:1691][E: codex-rs/app-server/src/message_processor.rs:2029][E: codex-rs/app-server/src/message_processor.rs:2035][E: codex-rs/app-server/src/message_processor.rs:2043][E: codex-rs/app-server/src/message_processor.rs:2049][E: codex-rs/app-server/src/message_processor.rs:2050][E: codex-rs/app-server/src/message_processor.rs:2064]
- `connection_closed` is the domain cleanup boundary after transport state has been removed: it cancels the connection token, closes the RPC gate, discards closed queued requests, waits for in-flight RPCs with a bounded timeout, then clears pending outgoing requests, fs watches, command/process exec state, and thread subscriptions。[E: codex-rs/app-server/src/message_processor.rs:963][E: codex-rs/app-server/src/message_processor.rs:968][E: codex-rs/app-server/src/message_processor.rs:970][E: codex-rs/app-server/src/message_processor.rs:973][E: codex-rs/app-server/src/message_processor.rs:979][E: codex-rs/app-server/src/message_processor.rs:991][E: codex-rs/app-server/src/message_processor.rs:992][E: codex-rs/app-server/src/message_processor.rs:999]

## 关键 crate/文件

- `codex-rs/app-server/src/message_processor.rs`: top-level request dispatcher, initialize boundary, request serialization, processor wiring。
- `codex-rs/app-server/src/request_processors/diagnostics.rs`: process-local `server/diagnostics` snapshot。
- `codex-rs/app-server/src/external_agent_migration/processor.rs`: 已从 `request_processors/` 移出的 external-agent config/migration request processor。
- `codex-rs/app-server/src/request_processors/thread_processor.rs`: thread start/resume/fork/archive/list/read and dynamic tool validation。
- `codex-rs/app-server/src/request_processors/turn_processor.rs`: turn/start, turn/steer, turn/interrupt, thread/settings/update, realtime/review turn operations。
- `codex-rs/app-server/src/request_processors/account_processor.rs`: account/login/logout/auth status and the debug-only login issuer override。

## 数据模型

- `ConnectionSessionState` contains a disconnect token, the per-connection RPC gate (carrying optional connection auth), transport origin, MCP event streams, routing, and an `OnceLock<InitializedConnectionSessionState>`；initialized state stores a `DeliveryPolicy`, client name/version, request-attestation capability, and MCP extension flags。[E: codex-rs/app-server/src/message_processor.rs:195][E: codex-rs/app-server/src/message_processor.rs:196][E: codex-rs/app-server/src/message_processor.rs:197][E: codex-rs/app-server/src/message_processor.rs:198][E: codex-rs/app-server/src/message_processor.rs:199][E: codex-rs/app-server/src/message_processor.rs:200][E: codex-rs/app-server/src/message_processor.rs:205][E: codex-rs/app-server/src/message_processor.rs:206][E: codex-rs/app-server/src/message_processor.rs:207][E: codex-rs/app-server/src/message_processor.rs:208][E: codex-rs/app-server/src/message_processor.rs:209][E: codex-rs/app-server/src/message_processor.rs:210][E: codex-rs/app-server/src/message_processor.rs:224]
- `MessageProcessor::new` builds request processors once around process-scoped managers: it creates a process-scoped thread store (`ThreadStoreBuilder`), an optional SQLite-backed `QueueStore`, a `TurnAdmission` gate and the specialized processors, then stores them on `Self`。[E: codex-rs/app-server/src/message_processor.rs:328][E: codex-rs/app-server/src/message_processor.rs:364][E: codex-rs/app-server/src/message_processor.rs:385][E: codex-rs/app-server/src/message_processor.rs:400][E: codex-rs/app-server/src/message_processor.rs:718]
- `ThreadRequestProcessor` owns the thread manager/store, `pending_thread_unloads`, thread state/watch managers, background tasks, and skills watcher; its public entrypoints include `thread_start`。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:570][E: codex-rs/app-server/src/request_processors/thread_processor.rs:578][E: codex-rs/app-server/src/request_processors/thread_processor.rs:579][E: codex-rs/app-server/src/request_processors/thread_processor.rs:580][E: codex-rs/app-server/src/request_processors/thread_processor.rs:581][E: codex-rs/app-server/src/request_processors/thread_processor.rs:585][E: codex-rs/app-server/src/request_processors/thread_processor.rs:588][E: codex-rs/app-server/src/request_processors/thread_processor.rs:658]
- `thread/settings/update` 不走 thread processor，而是 `TurnRequestProcessor::thread_settings_update`。[E: codex-rs/app-server/src/message_processor.rs:1634][E: codex-rs/app-server/src/message_processor.rs:1635]

## 控制流

1. Client sends JSON-RPC request; app-server transport loop calls `MessageProcessor::process_request`, which deserializes `ClientRequest` and registers request context before running handler code。[E: codex-rs/app-server/src/lib.rs:1270][E: codex-rs/app-server/src/message_processor.rs:729][E: codex-rs/app-server/src/message_processor.rs:761][E: codex-rs/app-server/src/message_processor.rs:761]
2. `initialize` runs before initialized dispatch; the JSON path then calls `finish_json_initialize`, which queues startup warnings and remote-control status for the joining client, records connection capabilities via `connection_initialized`, and only then opens broadcasts。[E: codex-rs/app-server/src/lib.rs:1279][E: codex-rs/app-server/src/message_processor.rs:888][E: codex-rs/app-server/src/message_processor.rs:895][E: codex-rs/app-server/src/message_processor.rs:899][E: codex-rs/app-server/src/message_processor.rs:905][E: codex-rs/app-server/src/message_processor.rs:906][E: codex-rs/app-server/src/message_processor.rs:908][E: codex-rs/app-server/src/message_processor.rs:916]
3. Non-initialize requests become queued initialized requests; requests with a serialization scope enter `request_serialization_queues`，otherwise they spawn immediately。Turn work that waited in the queue re-checks turn admission before running。[E: codex-rs/app-server/src/message_processor.rs:1135][E: codex-rs/app-server/src/message_processor.rs:1146][E: codex-rs/app-server/src/message_processor.rs:1174][E: codex-rs/app-server/src/message_processor.rs:1176][E: codex-rs/app-server/src/message_processor.rs:1181]
4. queue 方法走 `ThreadQueueRequestProcessor`；其余 thread methods（含 `thread/revert`、`thread/approveGuardianDeniedAction`、`thread/timeline/list`，以及 `threadSection/{list,create,update,delete}` 与 `thread/section/move`）交给 `ThreadRequestProcessor`。`ClientRequest::RolloutCompress`（wire `rollout/compress`）同样走 `thread_processor.rollout_compress()`。`thread/rollback` RPC 已删除。[E: codex-rs/app-server/src/message_processor.rs:1556][E: codex-rs/app-server/src/message_processor.rs:1607][E: codex-rs/app-server/src/message_processor.rs:1612][E: codex-rs/app-server/src/message_processor.rs:1649][E: codex-rs/app-server/src/message_processor.rs:1678][E: codex-rs/app-server/src/message_processor.rs:1784][E: codex-rs/app-server/src/message_processor.rs:1963]
5. turn methods are handed to `TurnRequestProcessor`；`TurnStart`、injected items、steer/interrupt、`turn/settings/update`、realtime operations 和 review start 都在 turn branch。[E: codex-rs/app-server/src/message_processor.rs:1634][E: codex-rs/app-server/src/message_processor.rs:1889][E: codex-rs/app-server/src/message_processor.rs:1928][E: codex-rs/app-server/src/message_processor.rs:1972]
6. `project/{list,read,create,import,update,move,delete}` 交给 `ProjectRequestProcessor`，与 thread store 分离。[E: codex-rs/app-server/src/message_processor.rs:183][E: codex-rs/app-server/src/message_processor.rs:1691][E: codex-rs/app-server/src/message_processor.rs:1709]
7. When transport reports a closed connection, the outer loop first closes admission through the RPC gate and then invokes `MessageProcessor::connection_closed`；the method drains in-flight RPCs before fan-out cleanup。[E: codex-rs/app-server/src/lib.rs:1239][E: codex-rs/app-server/src/lib.rs:1247][E: codex-rs/app-server/src/message_processor.rs:963][E: codex-rs/app-server/src/message_processor.rs:979][I]

## 设计动机与权衡

- JSON-RPC and in-process requests share the same typed dispatch path, but differ in readiness handoff: the JSON transport loop calls `finish_json_initialize`, while the in-process path opens broadcasts inline。[E: codex-rs/app-server/src/lib.rs:1279][E: codex-rs/app-server/src/message_processor.rs:808][E: codex-rs/app-server/src/message_processor.rs:809][E: codex-rs/app-server/src/message_processor.rs:888][I]
- dynamic tools validation lives with thread request handling. The validator enforces identifier shape/length, rejects `mcp`/`mcp__` names, rejects reserved Responses API namespaces, requires namespaced deferred tools, and parses tool input schema through `codex_tools::parse_tool_input_schema`。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:422][E: codex-rs/app-server/src/request_processors/thread_processor.rs:487][E: codex-rs/app-server/src/request_processors/thread_processor.rs:504][E: codex-rs/app-server/src/request_processors/thread_processor.rs:542]
- `server/diagnostics` 故意不经过 thread/account processors：它只读 `codex_diagnostics::snapshot()` 的 process/gauge 快照。[E: codex-rs/app-server/src/message_processor.rs:1281][E: codex-rs/app-server/src/request_processors/diagnostics.rs:5][E: codex-rs/app-server/src/request_processors/diagnostics.rs:6]

## gotcha

- `ClientRequest::Initialize` inside `handle_initialized_client_request` is a panic path; initialize must be handled by `handle_client_request` before initialized dispatch。[E: codex-rs/app-server/src/message_processor.rs:1034][E: codex-rs/app-server/src/message_processor.rs:1231][E: codex-rs/app-server/src/message_processor.rs:1232]
- Client notifications are currently logged only; there is no notification-side domain dispatch in `MessageProcessor`。[E: codex-rs/app-server/src/message_processor.rs:821][E: codex-rs/app-server/src/message_processor.rs:824]
- current dispatcher additionally routes `environment/status`、`app/read`、`app/installed`，而不是把它们折叠到旧的 info/list handlers。[E: codex-rs/app-server/src/message_processor.rs:1374][E: codex-rs/app-server/src/message_processor.rs:1851][E: codex-rs/app-server/src/message_processor.rs:1855]
- `CODEX_APP_SERVER_LOGIN_ISSUER` is a debug-only account login hook in `request_processors/account_processor.rs`，不是 message processor 文件内的常量。[E: codex-rs/app-server/src/request_processors/account_processor.rs:51]

## Sources

- `codex-rs/app-server/src/message_processor.rs`
- `codex-rs/app-server/src/external_agent_migration/processor.rs`
- `codex-rs/app-server/src/request_processors/thread_processor.rs`
- `codex-rs/app-server/src/request_processors/turn_processor.rs`
- `codex-rs/app-server/src/request_processors/account_processor.rs`
- `codex-rs/app-server/src/request_processors/diagnostics.rs`
- `codex-rs/app-server/src/lib.rs`

## 相关

- `subsys.app-server.session-management`
- `subsys.app-server.transport`
- `subsys.app-server.client-libs`
- `tool.dynamic-tools`
- `subsys.core.thread-queue`
- `subsys.platform.diagnostics`
- `rpc.thread-methods`: thread / threadSection client RPC catalog。
