---
id: subsys.app-server.client-libs
title: App-server 客户端库
kind: subsystem
tier: T2
source: [codex-rs/app-server/src/in_process.rs, codex-rs/app-server-client/src, codex-rs/app-server-remote-client/src, codex-rs/app-server-test-client/src]
symbols: [run_outbound_router, InProcessAppServerClient, RemoteAppServerClient, RemoteAppServerEndpoint, AppServerClient, CloudClient, app-server-client::CodexClient]
related: [subsys.app-server.transport, subsys.app-server.session-management, subsys.tui.architecture]
evidence: explicit
status: verified
updated: f8cc658d46
---

app-server client libraries 分三层：`codex-app-server-client` facade 用 `AppServerClient` 统一 `Cloud`、`InProcess`、`Remote` 三种后端；remote 传输已拆到独立 crate `codex-app-server-remote-client`（endpoint 为 WebSocket URL 或 Unix socket）；`app-server-test-client` 既可 spawn stdio app-server，也可连接现有 WebSocket server。[E: codex-rs/app-server-client/src/lib.rs:292][E: codex-rs/app-server-client/src/lib.rs:293][E: codex-rs/app-server-client/src/lib.rs:294][E: codex-rs/app-server-client/src/lib.rs:295][E: codex-rs/app-server-client/src/lib.rs:96][E: codex-rs/app-server-client/src/lib.rs:121][E: codex-rs/app-server-remote-client/src/remote.rs:75][E: codex-rs/app-server-remote-client/src/remote.rs:76][E: codex-rs/app-server-remote-client/src/remote.rs:80]

## 能回答的问题

- TUI/exec 这类嵌入客户端如何用 in-process app-server 而不直接碰 core runtime。
- remote endpoint 如何通过 WebSocket URL 或 Unix socket 完成 initialize、发送 request、接收 response/notification/server request。
- event backpressure 下哪些事件会被丢弃、哪些必须送达。
- Cloud 后端在 `AppServerClient` 里处于什么位置。
- test client 如何自动处理 command/file approval request。

## 职责边界

- `codex-app-server-client` 是 typed async facade；in-process `request()` 走 command channel，worker 把 request 等待放到 detached task，以免阻塞 event drain。[E: codex-rs/app-server-client/src/lib.rs:292][E: codex-rs/app-server-client/src/lib.rs:461][E: codex-rs/app-server-client/src/lib.rs:352]
- `codex-app-server-remote-client` 拥有 remote initialize/initialized 握手、JSON-RPC request/response 路由、server-request 处理和 event 投递；facade 以 `crate::remote` 别名 re-export 它的类型。[E: codex-rs/app-server-client/src/lib.rs:96][E: codex-rs/app-server-client/src/lib.rs:97][E: codex-rs/app-server-client/src/lib.rs:98][E: codex-rs/app-server-remote-client/src/remote.rs:208][E: codex-rs/app-server-remote-client/src/remote.rs:249][E: codex-rs/app-server-remote-client/src/remote.rs:880]
- `Cloud` 后端由 `cloud.rs` 的 channel-backed `CloudClient` 加 `cloud_backend/` 实现：请求与保留的回复归单一 owner，event 独立 drain，前台请求不会卡住自己的响应。[E: codex-rs/app-server-client/src/cloud.rs:268][I]
- `app-server-test-client` 的 `Endpoint` 在 `SpawnCodex(PathBuf)` 与 `ConnectWs(String)` 之间选择；`--codex-bin` 与 `--url` 互斥，都未传时默认连接 loopback WebSocket `ws://127.0.0.1:4222`。[E: codex-rs/app-server-test-client/src/lib.rs:529][E: codex-rs/app-server-test-client/src/lib.rs:530][E: codex-rs/app-server-test-client/src/lib.rs:531][E: codex-rs/app-server-test-client/src/lib.rs:540][E: codex-rs/app-server-test-client/src/lib.rs:544][E: codex-rs/app-server-test-client/src/lib.rs:547][E: codex-rs/app-server-test-client/src/lib.rs:549]
- stdio endpoint 以 `codex_bin app-server` 启动 child process 并接管 stdin/stdout；WebSocket endpoint 走 `tungstenite::connect`。[E: codex-rs/app-server-test-client/src/lib.rs:1487][E: codex-rs/app-server-test-client/src/lib.rs:1513][E: codex-rs/app-server-test-client/src/lib.rs:1514][E: codex-rs/app-server-test-client/src/lib.rs:1515][E: codex-rs/app-server-test-client/src/lib.rs:1549][E: codex-rs/app-server-test-client/src/lib.rs:1553]

## 关键 crate/文件

- `codex-rs/app-server/src/in_process.rs`: embedded runtime、outbound router shutdown、processor drain 与 timeout。
- `codex-rs/app-server-client/src/lib.rs`: in-process facade、unified client enum、typed request helpers；`remote_addr.rs` 解析 remote 地址。
- `codex-rs/app-server-client/src/cloud.rs` 与 `cloud_backend/`: Cloud 后端。
- `codex-rs/app-server-remote-client/src/remote.rs`: remote WebSocket-frame client；`lib.rs` 定义 `AppServerEvent`；`event_queue.rs` 是两类客户端共用的本地事件队列；`websocket_compression.rs` 提供 zstd WebSocket 压缩。
- `codex-rs/app-server-test-client/src/lib.rs`: manual/E2E CLI harness。

## 数据模型

- `AppServerEvent` 统一表示 `Lagged`、`ServerNotification`、`ServerRequest`、`CloudInventoryChanged`、`ThreadStreamDisconnected`、`ThreadStreamReconnected`、`Disconnected`。[E: codex-rs/app-server-remote-client/src/lib.rs:67][E: codex-rs/app-server-remote-client/src/lib.rs:68][E: codex-rs/app-server-remote-client/src/lib.rs:71][E: codex-rs/app-server-remote-client/src/lib.rs:72][E: codex-rs/app-server-remote-client/src/lib.rs:74][E: codex-rs/app-server-remote-client/src/lib.rs:76][E: codex-rs/app-server-remote-client/src/lib.rs:78][E: codex-rs/app-server-remote-client/src/lib.rs:79]
- `InProcessClientStartArgs` 携带 arg0 路径、config/loader overrides、cloud config bundle、network policy、feedback/log/state DB、environment manager、session source、client identity、experimental API、MCP form elicitation、通知 opt-out、`required_human_approval` 和 channel capacity。[E: codex-rs/app-server-client/src/lib.rs:127][E: codex-rs/app-server-client/src/lib.rs:169][E: codex-rs/app-server-client/src/lib.rs:199]
- `RemoteAppServerEndpoint` 是 `WebSocket { websocket_url, auth_token }` 或 `UnixSocket { socket_path }`；`RemoteAppServerConnectArgs` 另含 client name/version、experimental API、MCP elicitation、通知 opt-out、channel capacity 与 `required_human_approval`。[E: codex-rs/app-server-remote-client/src/remote.rs:75][E: codex-rs/app-server-remote-client/src/remote.rs:76][E: codex-rs/app-server-remote-client/src/remote.rs:80][E: codex-rs/app-server-remote-client/src/remote.rs:86][E: codex-rs/app-server-remote-client/src/remote.rs:88]

## 控制流

1. in-process start 把参数转成 `InProcessStartArgs`，调用 `codex_app_server::in_process::start`（或经 `EmbeddedStorage`），再建 bounded command channel 和本地 event queue。[E: codex-rs/app-server-client/src/lib.rs:199][E: codex-rs/app-server-client/src/lib.rs:315][E: codex-rs/app-server-client/src/lib.rs:329][E: codex-rs/app-server-client/src/lib.rs:336]
2. worker 把需要等待的 request 放到 detached task，自己继续 drain runtime events。[E: codex-rs/app-server-client/src/lib.rs:338][E: codex-rs/app-server-client/src/lib.rs:352]
3. 本地 event queue 底层是 unbounded channel，只有可选的 MCP progress 按容量限制并合并；embedded runtime 侧则对必须送达的 notification 暂存重试、其余用 `try_send` 满了即丢，server request 入队失败回写 overload/internal error。[E: codex-rs/app-server-remote-client/src/event_queue.rs:28][E: codex-rs/app-server-remote-client/src/event_queue.rs:29][E: codex-rs/app-server/src/in_process.rs:122][E: codex-rs/app-server/src/in_process.rs:876][E: codex-rs/app-server/src/in_process.rs:881][E: codex-rs/app-server/src/in_process.rs:911][E: codex-rs/app-server/src/in_process.rs:922]
4. embedded runtime 不能靠 channel 关闭推断 outbound 结束，因此显式发 shutdown 信号给 `run_outbound_router`，并对 processor/router task 做有界等待和 abort，再 ack。[E: codex-rs/app-server/src/in_process.rs:535][E: codex-rs/app-server/src/in_process.rs:643][E: codex-rs/app-server/src/in_process.rs:964][E: codex-rs/app-server/src/in_process.rs:965][E: codex-rs/app-server/src/in_process.rs:968][E: codex-rs/app-server/src/in_process.rs:969][E: codex-rs/app-server/src/in_process.rs:970]
5. remote connect 按 endpoint 分支：WebSocket 做 URL/auth-token 校验后建连；Unix socket 连接后做本地 WebSocket 握手；两路都进 `connect_with_stream`。Windows 另有 `connect_local_daemon`，握手前校验 peer 非提权。[E: codex-rs/app-server-remote-client/src/remote.rs:214][E: codex-rs/app-server-remote-client/src/remote.rs:215][E: codex-rs/app-server-remote-client/src/remote.rs:224][E: codex-rs/app-server-remote-client/src/remote.rs:249][E: codex-rs/app-server-remote-client/src/remote.rs:753][E: codex-rs/app-server-remote-client/src/remote.rs:763][E: codex-rs/app-server-remote-client/src/remote.rs:815][E: codex-rs/app-server-remote-client/src/remote.rs:842][E: codex-rs/app-server-remote-client/src/remote.rs:198]
6. remote initialize 发 `ClientRequest::Initialize`，循环等匹配 id 的 response/error，期间到达的 notification/server request 直接投进 event queue，最后发 `initialized`。[E: codex-rs/app-server-remote-client/src/remote.rs:895][E: codex-rs/app-server-remote-client/src/remote.rs:914][E: codex-rs/app-server-remote-client/src/remote.rs:935][E: codex-rs/app-server-remote-client/src/remote.rs:943][E: codex-rs/app-server-remote-client/src/remote.rs:951][E: codex-rs/app-server-remote-client/src/remote.rs:1018]
7. remote worker 维护 pending request map，拒绝重复 request id；无法识别的 server request 以 `-32601` 回错。[E: codex-rs/app-server-remote-client/src/remote.rs:274][E: codex-rs/app-server-remote-client/src/remote.rs:287][E: codex-rs/app-server-remote-client/src/remote.rs:382][E: codex-rs/app-server-remote-client/src/remote.rs:387][E: codex-rs/app-server-remote-client/src/remote.rs:406][E: codex-rs/app-server-remote-client/src/remote.rs:423]
8. test client initialize 发 `ClientRequest::Initialize`，等 `InitializeResponse` 后发 `initialized` notification。[E: codex-rs/app-server-test-client/src/lib.rs:1596][E: codex-rs/app-server-test-client/src/lib.rs:1605][E: codex-rs/app-server-test-client/src/lib.rs:1633][E: codex-rs/app-server-test-client/src/lib.rs:1634]
9. test client 的 login harness 支持 ChatGPT browser/device code 与 Amazon Bedrock API key + region；logout 命令等待 `account/updated`。[E: codex-rs/app-server-test-client/src/lib.rs:1043][E: codex-rs/app-server-test-client/src/lib.rs:1048][E: codex-rs/app-server-test-client/src/lib.rs:1131][E: codex-rs/app-server-test-client/src/lib.rs:1708]

## 设计动机与权衡

- 本地 event queue 不设上限，是为了让未读通知不堵住 request response；可丢的只有合并后的 MCP progress。[E: codex-rs/app-server-client/src/lib.rs:336][E: codex-rs/app-server-remote-client/src/event_queue.rs:28]
- WebSocket bearer token 只允许 `wss://` 或 loopback `ws://`，避免明文发往远端。[E: codex-rs/app-server-remote-client/src/remote.rs:126][E: codex-rs/app-server-remote-client/src/remote.rs:130][E: codex-rs/app-server-remote-client/src/remote.rs:131][E: codex-rs/app-server-remote-client/src/remote.rs:763]
- in-process shutdown 先 drop 面向调用方的 event receiver，再请求 worker shutdown。[E: codex-rs/app-server-client/src/lib.rs:557][E: codex-rs/app-server-client/src/lib.rs:566]

## gotcha

- in-process client 拒绝 `ChatgptAuthTokensRefresh` server request，因为不支持在嵌入模式刷新 token。[E: codex-rs/app-server-client/src/lib.rs:411][E: codex-rs/app-server-client/src/lib.rs:418]
- initialize 阶段收到的事件不会丢：它们与后续事件走同一个 queue，`next_event` 按序读出。[E: codex-rs/app-server-remote-client/src/remote.rs:263][E: codex-rs/app-server-remote-client/src/remote.rs:611][E: codex-rs/app-server-remote-client/src/remote.rs:612][E: codex-rs/app-server-remote-client/src/remote.rs:943]
- test client 处理 command/file approval 与 `ToolRequestUserInput`；command 与 file approval 现在都固定 `Accept`（按序号返回 `Cancel` 的行为已移除），其它 server request 直接报错。[E: codex-rs/app-server-test-client/src/lib.rs:2012][E: codex-rs/app-server-test-client/src/lib.rs:2015][E: codex-rs/app-server-test-client/src/lib.rs:2018][E: codex-rs/app-server-test-client/src/lib.rs:2092][E: codex-rs/app-server-test-client/src/lib.rs:2129]
- test client 只在打印用的 request 副本里把 `account/login/start` 的 `apiKey` 换成 `<redacted>`，发送的仍是原值。[E: codex-rs/app-server-test-client/src/lib.rs:1925]

## Sources

- `codex-rs/app-server/src/in_process.rs`
- `codex-rs/app-server-client/src`
- `codex-rs/app-server-remote-client/src`
- `codex-rs/app-server-test-client/src`

## 相关

- `subsys.app-server.transport`
- `subsys.app-server.session-management`
- `subsys.tui.architecture`
