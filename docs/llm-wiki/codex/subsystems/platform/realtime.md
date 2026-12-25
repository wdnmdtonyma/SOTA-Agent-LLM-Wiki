---
id: subsys.platform.realtime
title: Realtime 传输(WebRTC call + WebSocket sideband)
kind: subsystem
tier: T2
source: [codex-rs/codex-api/src/endpoint/realtime_call.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/methods/sideband.rs, codex-rs/core/src/realtime_conversation/existing_call.rs, codex-rs/core/src/realtime_conversation/sideband.rs, codex-rs/tui/src/realtime_call.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/mod.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/methods_common.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs, codex-rs/core/src/realtime_conversation.rs, codex-rs/realtime-webrtc/src/lib.rs, codex-rs/realtime-webrtc/src/client.rs, codex-rs/voice-host/src/main.rs]
symbols: [RealtimeCallClient, RealtimeCallResponse, RealtimeWebsocketClient, RealtimeWebsocketConnection, RealtimeWebsocketWriter, RealtimeWebsocketEvents, RealtimeSessionConfig, RealtimeEventParser, RealtimeWireAdapter, RealtimeOutboundMessage, websocket_url_from_api_url_for_call, VoiceHost, RealtimeWebrtcSession]
related: [subsys.core.realtime-conversation, rpc.turn-methods, rpc.notifications-system]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Codex 的 realtime platform control plane 集中在 `codex-api`：`RealtimeCallClient` 以 HTTP POST 交换 WebRTC SDP 并从响应取得 `call_id`，[E: codex-rs/codex-api/src/endpoint/realtime_call.rs:30][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:99][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:132] `RealtimeWebsocketClient` 则负责独立 realtime WebSocket 或加入既有 WebRTC call 的 sideband。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:891][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:932][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:956] 本地媒体由 `codex-realtime-webrtc` + `codex-voice-host` 提供，不替代 HTTP/WS control plane。[E: codex-rs/realtime-webrtc/src/lib.rs:11][E: codex-rs/voice-host/src/main.rs:50]

## 能回答的问题

- WebRTC SDP、session payload 与 sideband WebSocket 怎样衔接？
- `V1`、`FramelessBidi`、`RealtimeV2` 三种 wire adapter 的差异是什么？
- `RealtimeSessionConfig` 和 outbound message 的当前字段/变体有哪些？
- standalone 与 WebRTC sideband 何时发送 `session.update`？
- Frameless Bidi 如何追加上下文、分块文本并解析 delegation？

## 职责边界

`RealtimeCallClient` 处理 signaling/control-plane HTTP：请求用 `application/sdp` body，`RealtimeCallResponse` 返回远端 SDP 和从 `Location` header 解出的 `call_id`。[E: codex-rs/codex-api/src/endpoint/realtime_call.rs:39][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:126][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:132] peer connection、麦克风采集和音频播放由 `codex-realtime-webrtc`/`codex-voice-host` 实现，不由这些 HTTP 类型实现。[E: codex-rs/realtime-webrtc/src/client.rs:203][E: codex-rs/voice-host/src/main.rs:6]

`RealtimeWebsocketConnection` 组合 `RealtimeWebsocketWriter` 和 `RealtimeWebsocketEvents`，提供 audio frame、conversation item、function output、close 与 `next_event` surface；writer 还持有 wire adapter 与可选 `RealtimeContextAppendChannel`。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:248][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:253][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:258][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:309]

## 数据模型与 wire adapter

`RealtimeEventParser` 同时充当 `RealtimeWireAdapter`，当前变体是 `V1`、`FramelessBidi`、`RealtimeV2`；session mode 仍是 `Conversational` 或 `Transcription`，Frameless context channel 可选 `Speakable` 或 `Commentary`。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:15][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:16][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:17][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:18][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:21][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:24][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:25][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:26][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:32][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:33][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:34]

`RealtimeSessionConfig` 包含 `instructions`、`initial_items`、optional `delegation_ack_filler`、可选 `model`/`session_id`、adapter、session mode 和 output modality；它不再携带 voice 字段，需要 voice 的 adapter 在内部固定取值（V1 用 `Cove`，V2 用 `Marin`）。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:38][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:39][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:40][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:41][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:42][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:43][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:44][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:45][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:46][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs:70][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:111]

`RealtimeOutboundMessage` 除 legacy audio/handoff/response/session/conversation item 外，也覆盖 Frameless 的 `input_audio.append`、`delegation.context.append`、`session.context.append`、`session.close` 和专用 session update payload。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:51][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:52][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:54][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:59][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:61][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:68][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:74][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:76][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:78][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:80][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs:82]

## 建联控制流

1. `RealtimeCallClient::create_with_session_and_headers` 校验 config，根据 adapter 选择 `realtime/calls` 或 `live`，并把 SDP 与 session 作为 backend JSON 或 API multipart request 发出。[E: codex-rs/codex-api/src/endpoint/realtime_call.rs:75][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:80][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:175][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:184][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:192][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:213][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:229]
2. standalone `RealtimeWebsocketClient::connect` 从 provider URL 建 realtime URL，并以 `NewSession` 进入统一连接函数。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:932][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:950]
3. `connect_webrtc_sideband` 用 `call_id` 生成 join URL。sideband base URL 默认固定为 direct OpenAI Realtime API `https://api.openai.com/v1`，不继承 provider base URL；只有显式 `with_webrtc_sideband_base_url` 才覆盖。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:66][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:910][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:927][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:956]
4. sideband URL shaping 随 adapter 不同：Frameless Bidi 把 `call_id` 追加到 path，V1/RealtimeV2 则追加 `call_id` query parameter。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1296][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1311][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1327]
5. 统一连接函数合并 provider/extra/default headers、注入可选 `x-session-id`、应用 custom CA TLS；是否发送初始 `session.update` 由 `RealtimeSessionInitialization` 决定：`NewSession` 总发送，legacy WebRTC sideband 只有非 Frameless adapter 发送，`ExistingCall` 从不发送；standalone Frameless 还等待 `session.started`。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1108][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1158][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1159][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1162][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1182][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:1232]

## 其它接入路径

- 本地 Live 语音：`RealtimeCallClient::create_local_voice` 以一次 `POST voice/connections` 交换 WebRTC SDP（请求体不进日志），由 TUI 调用。[E: codex-rs/codex-api/src/endpoint/realtime_call.rs:139][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:157][E: codex-rs/codex-api/src/endpoint/realtime_call.rs:152][E: codex-rs/tui/src/realtime_call.rs:172]
- 加入既有 call：`connect_existing_call_sideband` 以 `ExistingCall` 初始化接入，凭据来自 model provider 或外部 headers。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:976][E: codex-rs/core/src/realtime_conversation/existing_call.rs:74][E: codex-rs/core/src/realtime_conversation/existing_call.rs:85]
- 调用方自持 sideband：`RealtimeWebsocketConnection::from_sideband` 把调用方提供的有界 JSON channel（单消息上限 1 MiB）接到现有 parser/writer，不自行打开或重连 socket。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods/sideband.rs:20][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods/sideband.rs:16][E: codex-rs/core/src/realtime_conversation.rs:1009]
- core 的 WebRTC sideband task 带指数退避重连（200 ms 起，上限 5 s），handshake 时重新解析 auth。[E: codex-rs/core/src/realtime_conversation/sideband.rs:25][E: codex-rs/core/src/realtime_conversation/sideband.rs:26][E: codex-rs/core/src/realtime_conversation/sideband.rs:30][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:921]

## Frameless Bidi

Frameless session JSON 包含 instructions、client delegation、可选 model，并把非空 `initial_items` 按 role 转成 `input_text` 或 `output_text`；只有 caller 提供 `delegation_ack_filler` 时才写 `delegation.ack_filler`，V1/RealtimeV2 adapters 不消费该字段。context append channel 可区分 speakable/commentary stream。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:49][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:57][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:60][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:63][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:65][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:72][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:74]

`context_append_chunks` 以 500 bytes 为上限切块，并回退到 UTF-8 character boundary；Frameless parser 识别 session、audio、input/output transcript、turn done、delegation 和 error events，delegation 只有 `type=delegation,target=client` 才转为 `RealtimeEvent::HandoffRequested`。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:10][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:98][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:105][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:107][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs:15][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs:18][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs:27][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs:71][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs:73][E: codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs:87]

## Legacy V1 与 Realtime V2

V1 构造 `SessionType::Quicksilver`、24 kHz PCM input、voice output，不注册 tools，并为 websocket URL 返回 `intent=quicksilver`。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs:51][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs:54][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs:60][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs:68][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs:73][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs:78]

Realtime V2 conversational mode 配置 near-field noise reduction、input transcription、server VAD、output PCM 以及 `background_agent`/`remain_silent` tools；transcription mode 没有 output、tools 或 tool choice。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:81][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:93][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:96][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:99][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:114][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:144][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:162][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs:164]

## Gotcha

- audio wire name 随 adapter 改变：V1/V2 发送 `input_audio_buffer.append`，Frameless 发送 `input_audio.append`。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:381][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs:385]
- `normalized_session_mode` 强制 V1 与 Frameless 使用 conversational；只有 Realtime V2 保留调用方的 transcription mode。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_common.rs:28][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_common.rs:32][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_common.rs:36]
- `experimental_realtime_ws_base_url` 会由 core 覆盖 standalone websocket provider URL 和 ExistingCall/WebRTC sideband base URL；WebRTC call creation 仍由独立 `experimental_realtime_webrtc_call_base_url` 控制。[E: codex-rs/core/src/realtime_conversation.rs:1785][E: codex-rs/core/src/realtime_conversation.rs:1790][E: codex-rs/core/src/realtime_conversation.rs:1852][E: codex-rs/core/src/realtime_conversation.rs:1856]
- 不要把 `realtime-webrtc` / `voice-host` 写成独立 wiki 节点。[I]

## Sources

- `codex-rs/codex-api/src/endpoint/realtime_call.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/methods/sideband.rs`
- `codex-rs/core/src/realtime_conversation/existing_call.rs`
- `codex-rs/core/src/realtime_conversation/sideband.rs`
- `codex-rs/tui/src/realtime_call.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/mod.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/methods.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/methods_common.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/protocol_frameless_bidi.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v1.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/methods_v2.rs`
- `codex-rs/core/src/realtime_conversation.rs`
- `codex-rs/realtime-webrtc/src/lib.rs`
- `codex-rs/realtime-webrtc/src/client.rs`
- `codex-rs/voice-host/src/main.rs`

## 相关

- [Realtime 对话状态机](../core/realtime-conversation.md)
- [App-server system notifications](../../surface/app-server/notifications-system.md)
