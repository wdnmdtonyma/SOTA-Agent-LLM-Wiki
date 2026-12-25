---
id: subsys.app-server.transport
title: 传输层
kind: subsystem
tier: T2
source: [codex-rs/app-server-transport/src/outgoing_message.rs, codex-rs/app-server-transport/src/transport/mod.rs, codex-rs/app-server-transport/src/transport/stdio.rs, codex-rs/app-server-transport/src/transport/websocket.rs, codex-rs/websocket-auth/src/lib.rs, codex-rs/app-server/src/lib.rs, codex-rs/app-server/src/transport.rs, codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/uds/src/lib.rs, codex-rs/app-server-transport/src/transport/remote_control/host_device.rs, codex-rs/app-server-transport/src/transport/remote_control/websocket.rs, codex-rs/cli/src/main.rs, codex-rs/app-server/src/code_mode_host.rs]
symbols: [AppServerTransport, TransportEvent, ConnectionOrigin, run_main_with_transport_options, start_stdio_connection, start_websocket_acceptor, start_control_socket_acceptor, host_device_kind]
related: [subsys.app-server.session-management, subsys.app-server.client-libs, subsys.app-server.message-processor, subsys.core.code-mode-runtime]
evidence: explicit
status: verified
updated: f8cc658d46
---

app-server transport implementation moved to `codex-app-server-transport`; `codex-rs/app-server/src/transport.rs` now re-exports transport types/functions and keeps only app-server-local connection/outbound filtering glue. The transport surface feeds processor-facing `TransportEvent` values and writer channels for stdio, Unix socket, WebSocket, and remote-control origins [E: codex-rs/app-server/src/transport.rs:15][E: codex-rs/app-server/src/transport.rs:28][E: codex-rs/app-server/src/transport.rs:32][E: codex-rs/app-server/src/transport.rs:34][E: codex-rs/app-server/src/transport.rs:35][E: codex-rs/app-server-transport/src/transport/mod.rs:84][E: codex-rs/app-server-transport/src/transport/mod.rs:181][E: codex-rs/app-server-transport/src/transport/mod.rs:201]。

这里的 `--listen` 是客户端到 app-server 的 JSON-RPC transport；`app-server --code-mode-host WS_URL` 是 app-server 到远端 Code Mode host 的另一条进程级 transport，二者不可混为同一个 WebSocket listener。[E: codex-rs/cli/src/main.rs:593][E: codex-rs/cli/src/main.rs:606][E: codex-rs/app-server/src/code_mode_host.rs:10][E: codex-rs/app-server/src/code_mode_host.rs:17][I]

## 能回答的问题

- `--listen` 现在支持哪些 URL 形态，以及默认 transport 是什么。
- stdio、Unix socket、WebSocket 如何变成 `TransportEvent`。
- inbound queue 满时 request 与 response/notification 为什么表现不同。
- outbound broadcast、experimental field filtering、slow connection disconnect 在哪里做。
- WebSocket auth 支持 capability token / signed bearer token 的哪些参数。
- remote-control 连接如何识别 host 是 Mac mini。

## 职责边界

- `AppServerTransport` 表示 configured listener：`Stdio`、`UnixSocket { socket_path }`、`WebSocket { bind_address }`、`Off`；`DEFAULT_LISTEN_URL` 是 `stdio://` [E: codex-rs/app-server-transport/src/transport/mod.rs:84][E: codex-rs/app-server-transport/src/transport/mod.rs:85][E: codex-rs/app-server-transport/src/transport/mod.rs:86][E: codex-rs/app-server-transport/src/transport/mod.rs:87][E: codex-rs/app-server-transport/src/transport/mod.rs:88][E: codex-rs/app-server-transport/src/transport/mod.rs:123]。
- `from_listen_url` accepts `stdio://`, `unix://`, `unix://PATH`, `off`, and `ws://IP:PORT`; unsupported forms produce an error whose message lists those expected schemes [E: codex-rs/app-server-transport/src/transport/mod.rs:101][E: codex-rs/app-server-transport/src/transport/mod.rs:103][E: codex-rs/app-server-transport/src/transport/mod.rs:125][E: codex-rs/app-server-transport/src/transport/mod.rs:130][E: codex-rs/app-server-transport/src/transport/mod.rs:152][E: codex-rs/app-server-transport/src/transport/mod.rs:155][E: codex-rs/app-server-transport/src/transport/mod.rs:159][E: codex-rs/app-server-transport/src/transport/mod.rs:163][E: codex-rs/app-server-transport/src/transport/mod.rs:166]。
- `TransportEvent` carries `DaemonShutdown`（managed control socket 上、JSON-RPC 之外的关停信号）、connection opened/closed 和 incoming JSON-RPC messages；`ConnectionOpened` 带 origin、可选 `ConnectionAuth`、writer 和 disconnect token；`ConnectionOrigin` distinguishes Stdio, InProcess, WebSocket, and RemoteControl [E: codex-rs/app-server-transport/src/transport/mod.rs:181][E: codex-rs/app-server-transport/src/transport/mod.rs:183][E: codex-rs/app-server-transport/src/transport/mod.rs:184][E: codex-rs/app-server-transport/src/transport/mod.rs:185][E: codex-rs/app-server-transport/src/transport/mod.rs:186][E: codex-rs/app-server-transport/src/transport/mod.rs:187][E: codex-rs/app-server-transport/src/transport/mod.rs:188][E: codex-rs/app-server-transport/src/transport/mod.rs:189][E: codex-rs/app-server-transport/src/transport/mod.rs:201][E: codex-rs/app-server-transport/src/transport/mod.rs:202][E: codex-rs/app-server-transport/src/transport/mod.rs:203][E: codex-rs/app-server-transport/src/transport/mod.rs:204][E: codex-rs/app-server-transport/src/transport/mod.rs:205]。
- `ConnectionSessionState` retains each connection's origin. On close the main loop removes that state, cancels its disconnect token, closes the RPC gate, notifies the outbound router, and starts processor cleanup; a stdio close terminates single-client mode, whereas closing other origins does not by itself terminate the process [E: codex-rs/app-server/src/message_processor.rs:195][E: codex-rs/app-server/src/message_processor.rs:198][E: codex-rs/app-server/src/lib.rs:1233][E: codex-rs/app-server/src/lib.rs:1237][E: codex-rs/app-server/src/lib.rs:1238][E: codex-rs/app-server/src/lib.rs:1239][E: codex-rs/app-server/src/lib.rs:1241][E: codex-rs/app-server/src/lib.rs:1245][E: codex-rs/app-server/src/lib.rs:1253]。
- 旧的 `stdio-to-uds` relay crate 已从源码树删除。

## 关键 crate/文件

- `codex-rs/app-server-transport/src/transport/mod.rs`: transport enum/parser, connection ids, event type, inbound enqueue/backpressure。
- `codex-rs/app-server-transport/src/outgoing_message.rs`: transport-facing outgoing request/response/error 与 server-notification envelope。
- `codex-rs/app-server-transport/src/transport/stdio.rs`: JSONL stdin/stdout transport。
- `codex-rs/app-server-transport/src/transport/websocket.rs`: axum WebSocket listener, health endpoints, websocket inbound/outbound loops。
- `codex-rs/websocket-auth/src/lib.rs`: WebSocket auth policy and bearer/JWT validation（原 `app-server-transport/.../auth.rs` 已迁出）。
- `codex-rs/app-server/src/lib.rs`: transport-event consumer, outbound-router control, connection close lifecycle。
- `codex-rs/app-server/src/transport.rs`: app-server outbound filtering/routing and re-export glue。
- `codex-rs/uds/src/lib.rs`: local UDS support。

## 数据模型

- Transport channels use bounded capacity `CHANNEL_CAPACITY = 128`; inbound JSON payloads parse to `JSONRPCMessage` and are wrapped as `TransportEvent::IncomingMessage` [E: codex-rs/app-server-transport/src/transport/mod.rs:24][E: codex-rs/app-server-transport/src/transport/mod.rs:214][E: codex-rs/app-server-transport/src/transport/mod.rs:215][E: codex-rs/app-server-transport/src/transport/mod.rs:220][E: codex-rs/app-server-transport/src/transport/mod.rs:226]。
- `OutboundConnectionState` lives in app-server local glue and holds the shared `ConnectionRouting`, writer channel, and optional disconnect token; experimental flag, opt-outs and broadcasts-open state live in a `DeliveryPolicy` published once through that routing cell [E: codex-rs/app-server/src/transport.rs:45][E: codex-rs/app-server/src/transport.rs:55][E: codex-rs/app-server/src/transport.rs:62][E: codex-rs/app-server/src/transport.rs:85][E: codex-rs/app-server/src/transport.rs:86][E: codex-rs/app-server/src/transport.rs:87][E: codex-rs/app-server/src/transport.rs:88]。
- `OutgoingMessage::AppServerNotification` 现在承载扁平化的 `ServerNotificationEnvelope`；envelope 除具体 notification 外还带 optional `emitted_at_ms`，当前 server 在 fan-out 前写入该 Unix 毫秒时间，而 optional 形态让客户端仍可解码旧 server 消息。[E: codex-rs/app-server-transport/src/outgoing_message.rs:15][E: codex-rs/app-server-transport/src/outgoing_message.rs:19][E: codex-rs/app-server-protocol/src/protocol/common.rs:2312][E: codex-rs/app-server-protocol/src/protocol/common.rs:2314][E: codex-rs/app-server-protocol/src/protocol/common.rs:2322]
- WebSocket auth settings support capability-token sources (`TokenFile` or `TokenSha256`) and signed bearer-token settings (`shared_secret_file`, optional issuer/audience, max clock skew) [E: codex-rs/websocket-auth/src/lib.rs:69][E: codex-rs/websocket-auth/src/lib.rs:74][E: codex-rs/websocket-auth/src/lib.rs:77][E: codex-rs/websocket-auth/src/lib.rs:78][E: codex-rs/websocket-auth/src/lib.rs:79][E: codex-rs/websocket-auth/src/lib.rs:80][E: codex-rs/websocket-auth/src/lib.rs:81][E: codex-rs/websocket-auth/src/lib.rs:87][E: codex-rs/websocket-auth/src/lib.rs:88]。

## 控制流

1. stdio transport allocates a connection id and writer channel, sends `ConnectionOpened { origin: Stdio }`, reads stdin on a process-owned thread and parses each JSON line once; the first `initialize` yields the client name before the message is enqueued [E: codex-rs/app-server-transport/src/transport/stdio.rs:105][E: codex-rs/app-server-transport/src/transport/stdio.rs:108][E: codex-rs/app-server-transport/src/transport/stdio.rs:119][E: codex-rs/app-server-transport/src/transport/stdio.rs:160][E: codex-rs/app-server-transport/src/transport/stdio.rs:164][E: codex-rs/app-server-transport/src/transport/stdio.rs:169][E: codex-rs/app-server-transport/src/transport/stdio.rs:239]。
2. WebSocket acceptor rejects requests with an `Origin` header, authorizes upgrades, exposes `/readyz` and `/healthz`, and refuses non-loopback listeners without auth [E: codex-rs/app-server-transport/src/transport/websocket.rs:100][E: codex-rs/app-server-transport/src/transport/websocket.rs:104][E: codex-rs/app-server-transport/src/transport/websocket.rs:116][E: codex-rs/app-server-transport/src/transport/websocket.rs:122][E: codex-rs/app-server-transport/src/transport/websocket.rs:161][E: codex-rs/app-server-transport/src/transport/websocket.rs:168][E: codex-rs/app-server-transport/src/transport/websocket.rs:172][E: codex-rs/app-server-transport/src/transport/websocket.rs:181][E: codex-rs/app-server-transport/src/transport/websocket.rs:182][E: codex-rs/app-server-transport/src/transport/websocket.rs:183]。
3. A WebSocket connection sends `ConnectionOpened { origin: WebSocket, disconnect_sender: Some(...) }`, runs inbound/outbound tasks, and sends `ConnectionClosed` when either side finishes；监听器可启用 zstd 压缩（`WebSocketCompression::Zstd`）。[E: codex-rs/app-server-transport/src/transport/websocket.rs:131][E: codex-rs/app-server-transport/src/transport/websocket.rs:152][E: codex-rs/app-server-transport/src/transport/websocket.rs:206][E: codex-rs/app-server-transport/src/transport/websocket.rs:237][E: codex-rs/app-server-transport/src/transport/websocket.rs:239][E: codex-rs/app-server-transport/src/transport/websocket.rs:242][E: codex-rs/app-server-transport/src/transport/websocket.rs:280]
4. inbound enqueue uses `try_send`; when the queue is full for a request, it attempts to send an overload JSON-RPC error to that request's writer, while full non-request events await `transport_event_tx.send(event)` [E: codex-rs/app-server-transport/src/transport/mod.rs:220][E: codex-rs/app-server-transport/src/transport/mod.rs:230][E: codex-rs/app-server-transport/src/transport/mod.rs:240][E: codex-rs/app-server-transport/src/transport/mod.rs:257]。
5. app-server outbound routing sends targeted messages directly and broadcasts only to connections whose policy opened broadcasts; notifications with experimental reasons or opted-out methods are skipped per connection [E: codex-rs/app-server/src/transport.rs:116][E: codex-rs/app-server/src/transport.rs:125][E: codex-rs/app-server/src/transport.rs:132][E: codex-rs/app-server/src/transport.rs:137][E: codex-rs/app-server/src/transport.rs:224]。
6. outbound write to disconnect-capable connections uses `try_send` and disconnects on a full writer queue; non-disconnectable connections await send and disconnect only if the writer closes. `ThreadSearchPartial` 与 MCP progress 在 writer 剩余容量不足时直接丢弃。[E: codex-rs/app-server/src/transport.rs:187][E: codex-rs/app-server/src/transport.rs:199][E: codex-rs/app-server/src/transport.rs:206][E: codex-rs/app-server/src/transport.rs:207][E: codex-rs/app-server/src/transport.rs:219]
7. `ConnectionClosed` removes the retained connection state, closes new RPC admission, sends `OutboundControlEvent::Closed`, and runs domain cleanup asynchronously; if the outbound router is gone the server stops, and in single-client mode a closed stdio origin also stops the server [E: codex-rs/app-server/src/lib.rs:1233][E: codex-rs/app-server/src/lib.rs:1239][E: codex-rs/app-server/src/lib.rs:1241][E: codex-rs/app-server/src/lib.rs:1245][E: codex-rs/app-server/src/lib.rs:1253]。

## Remote-control host device

remote-control WebSocket handshake 会附加 `x-codex-host-device-kind` header。macOS 上 `host_device_kind()` 用 2 秒 timeout 调用 `/usr/sbin/system_profiler -detailLevel mini SPHardwareDataType -json`，只在 `SPHardwareDataType[0].machine_name == "Mac mini"` 时返回 `"mac_mini"`；非 macOS 恒为 `None`，识别结果按进程缓存。[E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:4][E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:6][E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:22][E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:27][E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:32][E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:42][E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:68][E: codex-rs/app-server-transport/src/transport/remote_control/host_device.rs:69][E: codex-rs/app-server-transport/src/transport/remote_control/websocket.rs:1404][E: codex-rs/app-server-transport/src/transport/remote_control/websocket.rs:1407]

这不是新的 client RPC method：它只影响 remote-control 出站 handshake 身份，客户端仍用现有 `remoteControl/*` methods 管理 pairing/status。

## 设计动机与权衡

- inbound overload behavior gives request callers a concrete retryable error while preserving response/notification delivery by awaiting the bounded queue on non-request messages [E: codex-rs/app-server-transport/src/transport/mod.rs:230][E: codex-rs/app-server-transport/src/transport/mod.rs:240][E: codex-rs/app-server-transport/src/transport/mod.rs:257][I]。
- WebSocket auth is optional only for loopback/local use: non-loopback listener without auth is rejected at startup, and the startup banner notes auth is required for non-localhost listeners [E: codex-rs/websocket-auth/src/lib.rs:279][E: codex-rs/websocket-auth/src/lib.rs:283][E: codex-rs/app-server-transport/src/transport/websocket.rs:80][E: codex-rs/app-server-transport/src/transport/websocket.rs:85][E: codex-rs/app-server-transport/src/transport/websocket.rs:168][E: codex-rs/app-server-transport/src/transport/websocket.rs:172]。
- signed bearer token validation clears jsonwebtoken's default required claims and performs exp/nbf/issuer/audience checks manually, which lets app-server apply its configured clock skew and optional issuer/audience policy [E: codex-rs/websocket-auth/src/lib.rs:333][E: codex-rs/websocket-auth/src/lib.rs:334][E: codex-rs/websocket-auth/src/lib.rs:335][E: codex-rs/websocket-auth/src/lib.rs:336][E: codex-rs/websocket-auth/src/lib.rs:337][E: codex-rs/websocket-auth/src/lib.rs:344][E: codex-rs/websocket-auth/src/lib.rs:350][E: codex-rs/websocket-auth/src/lib.rs:351][E: codex-rs/websocket-auth/src/lib.rs:354][E: codex-rs/websocket-auth/src/lib.rs:359][E: codex-rs/websocket-auth/src/lib.rs:364][I]。
- UDS helper repairs the control socket directory to exact `0700` because the socket is reachable by path and the rendezvous directory must be owner-traversable while denying group/other access [E: codex-rs/uds/src/lib.rs:116][E: codex-rs/uds/src/lib.rs:149]。

## gotcha

- WebSocket auth token is accepted only from `Authorization: Bearer ...`; missing header, malformed header, non-Bearer scheme, or empty token all fail before auth mode checks [E: codex-rs/websocket-auth/src/lib.rs:288][E: codex-rs/websocket-auth/src/lib.rs:296][E: codex-rs/websocket-auth/src/lib.rs:383][E: codex-rs/websocket-auth/src/lib.rs:384][E: codex-rs/websocket-auth/src/lib.rs:390][E: codex-rs/websocket-auth/src/lib.rs:393][E: codex-rs/websocket-auth/src/lib.rs:396]。
- Binary WebSocket messages 只在协商了压缩（有 decoder）时解压处理，否则记录并丢弃；压缩连接上收到 text 会直接断开。[E: codex-rs/app-server-transport/src/transport/websocket.rs:430][E: codex-rs/app-server-transport/src/transport/websocket.rs:432][E: codex-rs/app-server-transport/src/transport/websocket.rs:433][E: codex-rs/app-server-transport/src/transport/websocket.rs:438][E: codex-rs/app-server-transport/src/transport/websocket.rs:439][E: codex-rs/app-server-transport/src/transport/websocket.rs:440][E: codex-rs/app-server-transport/src/transport/websocket.rs:443]

## Sources

- `codex-rs/app-server-transport/src/transport/mod.rs`
- `codex-rs/app-server-transport/src/outgoing_message.rs`
- `codex-rs/app-server-transport/src/transport/stdio.rs`
- `codex-rs/app-server-transport/src/transport/websocket.rs`
- `codex-rs/websocket-auth/src/lib.rs`
- `codex-rs/app-server/src/lib.rs`
- `codex-rs/app-server/src/transport.rs`
- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/uds/src/lib.rs`
- `codex-rs/app-server-transport/src/transport/remote_control/host_device.rs`
- `codex-rs/app-server-transport/src/transport/remote_control/websocket.rs`
- `codex-rs/cli/src/main.rs`
- `codex-rs/app-server/src/code_mode_host.rs`

## 相关

- `subsys.app-server.session-management`
- `subsys.app-server.client-libs`
- `subsys.app-server.message-processor`
- [Code Mode runtime](../core/code-mode-runtime.md)
