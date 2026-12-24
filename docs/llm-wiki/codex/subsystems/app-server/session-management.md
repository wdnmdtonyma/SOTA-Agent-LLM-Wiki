---
id: subsys.app-server.session-management
title: 会话管理
kind: subsystem
tier: T2
source: [codex-rs/app-server/src/lib.rs, codex-rs/app-server/src/message_processor.rs, codex-rs/app-server/src/transport.rs, codex-rs/app-server/src/thread_state.rs, codex-rs/app-server/src/thread_status.rs, codex-rs/app-server/src/request_processors/thread_processor.rs, codex-rs/app-server/src/request_processors/thread_lifecycle.rs, codex-rs/app-server/src/request_processors/thread_sections.rs, codex-rs/app-server/src/outgoing_message.rs, codex-rs/app-server/src/bespoke_event_handling.rs, codex-rs/app-server/src/notification_media.rs, codex-rs/features/src/lib.rs, codex-rs/tui/src/app/agents_overview_actions.rs]
symbols: [ConnectionSessionState, OutboundConnectionState, DeliveryPolicy, ThreadStateManager, ThreadWatchManager, without_notification_media]
related: [subsys.app-server.message-processor, subsys.app-server.transport, subsys.app-server.client-libs, subsys.core.thread-queue, rpc.thread-methods]
evidence: explicit
status: verified
updated: c38deaad74
---

app-server 会话管理分成三层：`lib.rs` 启动 transport、remote-control、outbound router 和 processor loop；`MessageProcessor` 维护 per-connection initialize/session state；`ThreadRequestProcessor`、`ThreadQueueRequestProcessor`、`ThreadStateManager` 与 `ThreadWatchManager` 管 subscription、listener、状态、idle unload 和 durable queue，并把 paginated history 的 turns/items/search-occurrences 与 resume bootstrap 接到 `ThreadStore`。[E: codex-rs/app-server/src/lib.rs:520][E: codex-rs/app-server/src/lib.rs:1005][E: codex-rs/app-server/src/message_processor.rs:188][E: codex-rs/app-server/src/message_processor.rs:195][E: codex-rs/app-server/src/message_processor.rs:1556][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3662][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3750][E: codex-rs/app-server/src/thread_state.rs:68][E: codex-rs/app-server/src/thread_status.rs:19]。

## 能回答的问题

- stdio / unix socket / WebSocket / remote-control transport 如何进入同一个 processor loop。
- `initialize` 如何更新 per-connection session，并何时把 outbound connection 标为 ready。
- app-server 如何维护 live connections、thread subscriptions、thread status watchers 和 pending unloads。
- paginated thread history 如何列 turns/items、搜索 occurrence，并兼容旧客户端的 full hydration。
- paginated thread resume 如何生成 initial page、合并 active turn 并返回 backwards cursors。
- thread section CRUD 由谁处理，TUI 有没有对应 UI。
- connection close、graceful shutdown、thread-created auto attach 分别走哪些 cleanup/attach paths。
- `omit_app_server_notification_media` 剥离哪些 notification 里的 image/audio。

## 职责边界

- `run_main_with_transport_options` 根据 transport 启动 stdio、Unix socket、WebSocket 或 `Off`；随后按 policy/state-db/explicit request 启动 remote control [E: codex-rs/app-server/src/lib.rs:520][E: codex-rs/app-server/src/lib.rs:867][E: codex-rs/app-server/src/lib.rs:878][E: codex-rs/app-server/src/lib.rs:896][E: codex-rs/app-server/src/lib.rs:907][E: codex-rs/app-server/src/lib.rs:928]。
- outbound router task owns `HashMap<ConnectionId, OutboundConnectionState>`; it handles opened/closed/disconnect-all control events and routes `OutgoingEnvelope` to connection writers [E: codex-rs/app-server/src/lib.rs:1005][E: codex-rs/app-server/src/lib.rs:1006][E: codex-rs/app-server/src/lib.rs:1015][E: codex-rs/app-server/src/lib.rs:1018][E: codex-rs/app-server/src/lib.rs:1021]。
- processor loop owns a `HashMap<ConnectionId, Arc<ConnectionSessionState>>` and `MessageProcessor`; it reacts to `TransportEvent::ConnectionOpened`, `ConnectionClosed`, and `IncomingMessage`, then separately listens for remote-control status and thread-created broadcasts [E: codex-rs/app-server/src/lib.rs:1091][E: codex-rs/app-server/src/lib.rs:1208][E: codex-rs/app-server/src/lib.rs:1233][E: codex-rs/app-server/src/lib.rs:1336]。
- app-server-local transport is a single `transport.rs` glue file; it re-exports `codex_app_server_transport` and defines connection routing, delivery policy, outbound state plus outbound filtering/routing glue [E: codex-rs/app-server/src/transport.rs:15][E: codex-rs/app-server/src/transport.rs:28][E: codex-rs/app-server/src/transport.rs:45][E: codex-rs/app-server/src/transport.rs:55][E: codex-rs/app-server/src/transport.rs:85][E: codex-rs/app-server/src/transport.rs:224]。

## 关键 crate/文件

- `codex-rs/app-server/src/lib.rs`: runtime startup, transport acceptor wiring, outbound loop, processor loop, graceful drain。
- `codex-rs/app-server/src/message_processor.rs`: connection session state, initialize boundary, cleanup hooks。
- `codex-rs/app-server/src/transport.rs`: re-exports current transport crate and stores outbound connection state。
- `codex-rs/app-server/src/thread_state.rs`: live connection to subscribed thread mapping and listener state。
- `codex-rs/app-server/src/thread_status.rs`: loaded/running/waiting status derivation。
- `codex-rs/app-server/src/request_processors/thread_lifecycle.rs`: listener attach, idle unload, shutdown/remove/ThreadClosed path。
- `codex-rs/app-server/src/request_processors/thread_sections.rs`: thread section list/create/update/delete/move。
- `codex-rs/features/src/lib.rs`: `omit_app_server_notification_media` feature key。

## 数据模型

- per-connection state is split: `ConnectionSessionState` retains `ConnectionOrigin`, a disconnect token, RPC gate, MCP event streams and `ConnectionRouting`; `OutboundConnectionState` holds only routing, writer and disconnect sender. Filtering policy (experimental API, opt-outs, broadcasts-open flag) is published once as a `DeliveryPolicy` through `ConnectionRouting` [E: codex-rs/app-server/src/message_processor.rs:195][E: codex-rs/app-server/src/message_processor.rs:196][E: codex-rs/app-server/src/message_processor.rs:197][E: codex-rs/app-server/src/message_processor.rs:198][E: codex-rs/app-server/src/message_processor.rs:200][E: codex-rs/app-server/src/transport.rs:45][E: codex-rs/app-server/src/transport.rs:48][E: codex-rs/app-server/src/transport.rs:55][E: codex-rs/app-server/src/transport.rs:62][E: codex-rs/app-server/src/transport.rs:85][E: codex-rs/app-server/src/transport.rs:86]。
- `ConnectionSessionState` gates initialized requests with an RPC gate and `OnceLock`; initialized state includes the delivery policy, client name/version, request-attestation 与 MCP extension flags [E: codex-rs/app-server/src/message_processor.rs:197][E: codex-rs/app-server/src/message_processor.rs:205][E: codex-rs/app-server/src/message_processor.rs:206][E: codex-rs/app-server/src/message_processor.rs:207][E: codex-rs/app-server/src/message_processor.rs:208][E: codex-rs/app-server/src/message_processor.rs:209][E: codex-rs/app-server/src/message_processor.rs:210]。
- `ThreadState` stores pending interrupt state, turn summary/history, listener cancel/command channel, raw-events opt-in, listener generation, listener thread weak handle, and watch registration [E: codex-rs/app-server/src/thread_state.rs:123][E: codex-rs/app-server/src/thread_state.rs:125][E: codex-rs/app-server/src/thread_state.rs:139][E: codex-rs/app-server/src/thread_state.rs:141][E: codex-rs/app-server/src/thread_state.rs:146][E: codex-rs/app-server/src/thread_state.rs:148][E: codex-rs/app-server/src/thread_state.rs:149]。
- running thread 的 pending resume 另存 paginated turns、普通/预留 active slot 的 initial page，以及用于临发送时刷新 backwards cursors 的 `ThreadStore` handle。[E: codex-rs/app-server/src/thread_state.rs:68][E: codex-rs/app-server/src/thread_state.rs:69][E: codex-rs/app-server/src/thread_state.rs:70][E: codex-rs/app-server/src/thread_state.rs:71]
- `ThreadStateManagerInner` maps live connections, thread entries, and reverse connection-to-thread subscriptions; `ConnectionCapabilities` currently carries request attestation into thread listener state [E: codex-rs/app-server/src/thread_state.rs:626][E: codex-rs/app-server/src/thread_state.rs:627][E: codex-rs/app-server/src/thread_state.rs:629][E: codex-rs/app-server/src/thread_state.rs:663]。
- `ThreadWatchManager` tracks runtime facts and exposes status/running-turn watchers; `RuntimeFacts` records loaded/running/waiting/error inputs and `loaded_thread_status` maps those facts to protocol `ThreadStatus` [E: codex-rs/app-server/src/thread_status.rs:19][E: codex-rs/app-server/src/thread_status.rs:20][E: codex-rs/app-server/src/thread_status.rs:22][E: codex-rs/app-server/src/thread_status.rs:433][E: codex-rs/app-server/src/thread_status.rs:434][E: codex-rs/app-server/src/thread_status.rs:435][E: codex-rs/app-server/src/thread_status.rs:438][E: codex-rs/app-server/src/thread_status.rs:441]。

## Paginated history 与搜索

- 创建 `historyMode=paginated` thread 时，底层 store 必须支持分页列表，否则返回 invalid request。paginated `thread/read(includeTurns=true)` 不再读完整 rollout，而是走 `paginated_thread_full_turns` 兼容 hydration。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:1470][E: codex-rs/app-server/src/request_processors/thread_processor.rs:1471][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3618][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3621][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3930]
- `thread/turns/list` 识别 paginated history 后走分页路径，内部调用 `ThreadStore::list_turns`。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:3662][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3809][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3830]
- `thread/searchOccurrences` 校验非空 search term，把 cursor/limit 交给 store，并返回 turn/item id、snippet、匹配范围和 turn cursor。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:3750][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3762][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3773]
- resume 的兼容层可把所有 turn 分页 materialize 给旧客户端，也可只构造 initial turns page；running resume 会给 active turn 预留一个 page slot。最终 listener 合并 durable page 与 active turn、规范化状态，并从 store 读取 history head 填入 turns/items backwards cursors 与 `items_revision`。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:3621][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3960][E: codex-rs/app-server/src/request_processors/thread_processor.rs:3977][E: codex-rs/app-server/src/request_processors/thread_processor.rs:4003][E: codex-rs/app-server/src/request_processors/thread_processor.rs:4847][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1093][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1197][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1374][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1375][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1376]

## Thread sections

app-server 侧 thread section CRUD 由 `ThreadRequestProcessor` 实现：`threadSection/{list,create,update,delete}` 与 `thread/section/move`。逐方法 schema 与 wire name 见 [`rpc.thread-methods`](../../surface/app-server/thread-methods.md)；本节点不重复 catalog。TUI 的 agents overview 现在会发 `ThreadSectionMove`。[E: codex-rs/app-server/src/message_processor.rs:1607][E: codex-rs/app-server/src/message_processor.rs:1612][E: codex-rs/app-server/src/request_processors/thread_sections.rs:30][E: codex-rs/app-server/src/request_processors/thread_sections.rs:59][E: codex-rs/app-server/src/request_processors/thread_sections.rs:89][E: codex-rs/app-server/src/request_processors/thread_sections.rs:133][E: codex-rs/app-server/src/request_processors/thread_processor.rs:867][E: codex-rs/tui/src/app/agents_overview_actions.rs:211]

## 控制流

1. On `ConnectionOpened`, processor loop creates a `ConnectionSessionState` (with transport auth) and an `OutboundConnectionState` sharing its routing cell, sends `OutboundControlEvent::Opened`, and inserts the session keyed by connection id [E: codex-rs/app-server/src/lib.rs:1208][E: codex-rs/app-server/src/lib.rs:1215][E: codex-rs/app-server/src/lib.rs:1216][E: codex-rs/app-server/src/lib.rs:1222][E: codex-rs/app-server/src/lib.rs:1231]。
2. On incoming request, processor calls `MessageProcessor::process_request`; if it returns an activation (initialize just completed), the loop calls `finish_json_initialize`, which queues startup warnings and remote-control status, calls `connection_initialized`, and finally opens broadcasts [E: codex-rs/app-server/src/lib.rs:1270][E: codex-rs/app-server/src/lib.rs:1279][E: codex-rs/app-server/src/message_processor.rs:888][E: codex-rs/app-server/src/message_processor.rs:899][E: codex-rs/app-server/src/message_processor.rs:906][E: codex-rs/app-server/src/message_processor.rs:908]。
3. On `ConnectionClosed`, processor removes local connection state, cancels its disconnect token, closes the RPC gate, notifies outbound loop, spawns processor cleanup, and exits in stdio single-client mode [E: codex-rs/app-server/src/lib.rs:1233][E: codex-rs/app-server/src/lib.rs:1237][E: codex-rs/app-server/src/lib.rs:1238][E: codex-rs/app-server/src/lib.rs:1239][E: codex-rs/app-server/src/lib.rs:1241][E: codex-rs/app-server/src/lib.rs:1245][E: codex-rs/app-server/src/lib.rs:1253]。
4. `MessageProcessor::connection_closed` drains the per-connection RPC gate with timeout, then cleans outgoing requests, fs watches, command/process exec state, and thread subscriptions [E: codex-rs/app-server/src/message_processor.rs:963][E: codex-rs/app-server/src/message_processor.rs:979][E: codex-rs/app-server/src/message_processor.rs:991][E: codex-rs/app-server/src/message_processor.rs:992][E: codex-rs/app-server/src/message_processor.rs:999]。
5. When a core thread is created, the processor gathers initialized connection ids and, in a tracked task, calls `try_attach_thread_listener`, which delegates to `attach_created_thread_listener` [E: codex-rs/app-server/src/lib.rs:1334][E: codex-rs/app-server/src/lib.rs:1336][E: codex-rs/app-server/src/request_processors/thread_processor.rs:4246][E: codex-rs/app-server/src/request_processors/thread_processor.rs:4252][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:200]。
6. Idle unload watches both subscriber presence and thread active status after a configured delay；`UnloadingState` 按订阅状态选择 eviction policy：`Owned` 不卸载，`Observed` 保留 session state，`Unsubscribed` 走标准卸载。[E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:49][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:50][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:76][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:86][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:87][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:89]

## Notification media omission

`Feature::OmitAppServerNotificationMedia`（key `omit_app_server_notification_media`，UnderDevelopment，默认关）打开时，thread listener 与 resume 回放在发出 item notification 前调用 `without_notification_media`。该函数丢掉 inline `InputImage`/`InputAudio`、function/dynamic/MCP 结果里的 image/audio/blob，并清空 image-generation `result`；`LocalImage`/`LocalAudio` 路径引用保留。MCP 已被 core 折叠成 truncated text preview 的 oversized 结果仍可能含 inline media（代码里有 TODO）。其它 notification 原样转发。[E: codex-rs/features/src/lib.rs:480][E: codex-rs/features/src/lib.rs:2580][E: codex-rs/features/src/lib.rs:2581][E: codex-rs/features/src/lib.rs:2582][E: codex-rs/app-server/src/bespoke_event_handling.rs:1205][E: codex-rs/app-server/src/bespoke_event_handling.rs:1240][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1275][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1279][E: codex-rs/app-server/src/notification_media.rs:12][E: codex-rs/app-server/src/notification_media.rs:26][E: codex-rs/app-server/src/notification_media.rs:149][E: codex-rs/app-server/src/notification_media.rs:182]

## 设计动机与权衡

- `lib.rs` keeps outbound writing in a separate router task; this isolates slow writes from request dispatch while still allowing per-connection disconnect for transports that provide a disconnect token [E: codex-rs/app-server/src/lib.rs:1005][E: codex-rs/app-server/src/transport.rs:150][E: codex-rs/app-server/src/transport.rs:157][E: codex-rs/app-server/src/transport.rs:224][I]。
- WebSocket JSON-RPC initialize readiness is finalized outside the shared handler: the transport loop calls `finish_json_initialize` with the returned activation, and broadcasts are opened only after connection-scoped startup messages are queued [E: codex-rs/app-server/src/lib.rs:1279][E: codex-rs/app-server/src/message_processor.rs:888][E: codex-rs/app-server/src/message_processor.rs:908][E: codex-rs/app-server/src/transport.rs:80][I]。
- `resolve_thread_status` 在已知 live in-progress turn 时会升级 Idle/NotLoaded 到 Active。[E: codex-rs/app-server/src/thread_status.rs:287]
- paginated JSONL 是 canonical history；paginated resume 在发送前会读取 history head 得到 backwards cursors。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:4846][E: codex-rs/app-server/src/request_processors/thread_processor.rs:4847][I]

## gotcha

- `ConnectionOrigin` is consumed for stdio close lifecycle, not a general per-origin authorization policy; request authorization must still be inferred from the explicit auth/session gates rather than this field alone [E: codex-rs/app-server/src/message_processor.rs:198][E: codex-rs/app-server/src/lib.rs:1238][E: codex-rs/app-server/src/lib.rs:1253][I]。
- 订阅正在关闭的 thread 时，listener 路径检查 `pending_thread_unloads` 与 shutdown 状态，返回要求在 close 之后重试的 invalid request。[E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:274][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1286][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1287][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:1292]
- `ThreadWatchActiveGuard` 在 `Drop` 里异步释放 pending permission/user-input counters；leaked guards 会让 waiting flags 残留。[E: codex-rs/app-server/src/thread_status.rs:25][E: codex-rs/app-server/src/thread_status.rs:47][E: codex-rs/app-server/src/thread_status.rs:52][I]。
- `itemsView=full` 和 resume/`thread/read(includeTurns=true)` 仍会分页读完整历史，是明确的旧客户端 slow path；新客户端应使用 turns/items 分页与 initial page bootstrap。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:3930]

## Sources

- `codex-rs/app-server/src/lib.rs`
- `codex-rs/app-server/src/message_processor.rs`
- `codex-rs/app-server/src/transport.rs`
- `codex-rs/app-server/src/thread_state.rs`
- `codex-rs/app-server/src/thread_status.rs`
- `codex-rs/app-server/src/request_processors/thread_processor.rs`
- `codex-rs/app-server/src/request_processors/thread_lifecycle.rs`
- `codex-rs/app-server/src/request_processors/thread_sections.rs`
- `codex-rs/app-server/src/outgoing_message.rs`
- `codex-rs/app-server/src/bespoke_event_handling.rs`
- `codex-rs/app-server/src/notification_media.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/tui/src/app/agents_overview_actions.rs`

## 相关

- `subsys.app-server.message-processor`
- `subsys.app-server.transport`
- `subsys.app-server.client-libs`
- `subsys.core.thread-queue`
- `rpc.thread-methods`: thread / threadSection client RPC catalog。
