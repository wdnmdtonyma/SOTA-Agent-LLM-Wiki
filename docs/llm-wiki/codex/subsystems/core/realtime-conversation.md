---
id: subsys.core.realtime-conversation
title: Realtime conversation
kind: subsystem
tier: T2
source: [codex-rs/core/src/realtime_conversation.rs, codex-rs/core/src/realtime_conversation/bem.rs, codex-rs/core/src/context/realtime_delegation.rs, codex-rs/core/src/context/realtime_start_with_instructions.rs, codex-rs/core/src/context/realtime_end_instructions.rs, codex-rs/core/src/context/world_state/realtime.rs, codex-rs/core/src/realtime_context.rs, codex-rs/prompts/src/realtime.rs, codex-rs/core/src/realtime_conversation/sideband.rs, codex-rs/core/src/realtime_conversation/existing_call.rs, codex-rs/core/src/realtime_conversation/caller_sideband.rs, codex-rs/core/src/realtime_conversation/transcript_tail.rs, codex-rs/core/src/session/handlers.rs, codex-rs/protocol/src/protocol.rs, codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs, codex-rs/realtime-webrtc/src/lib.rs, codex-rs/realtime-webrtc/src/client.rs, codex-rs/voice-host/src/main.rs]
symbols: [RealtimeConversationManager, RealtimeModeInstructions, ConversationStartParams, ConversationStartTransport, CodexResponseHandoffMode, RealtimeSessionKind, RealtimeHandoffState, RealtimeDelegation]
related: [ref.protocol-op, ref.protocol-event-lifecycle, subsys.platform.realtime, subsys.core.session-lifecycle, rpc.turn-methods]
evidence: explicit
status: verified
updated: c38deaad74
---

> Realtime conversation is a side-channel beside normal turns: protocol `Op` variants start, attach, feed, end, detach, close and list voices; `session/handlers.rs` dispatches those variants without spawning a regular task; `RealtimeConversationManager` owns the active realtime state. Native WebRTC media lives in `codex-realtime-webrtc` plus the `codex-voice-host` helper, not in the protocol manager.[E: codex-rs/protocol/src/protocol.rs:726][E: codex-rs/protocol/src/protocol.rs:745][E: codex-rs/protocol/src/protocol.rs:749][E: codex-rs/protocol/src/protocol.rs:753][E: codex-rs/protocol/src/protocol.rs:756][E: codex-rs/protocol/src/protocol.rs:771][E: codex-rs/core/src/session/handlers.rs:881][E: codex-rs/core/src/session/handlers.rs:895][E: codex-rs/core/src/realtime_conversation.rs:269][E: codex-rs/realtime-webrtc/src/lib.rs:11][E: codex-rs/voice-host/src/main.rs:50]

## 能回答的问题

- Realtime start/audio/text/speech/close/list voices 分别走哪个 handler?
- websocket 与 WebRTC transport 在 start path 中如何分支?
- `realtime-webrtc` 与 `voice-host` crates 承担什么?
- Codex backend output 如何回灌到 realtime conversation?
- startup context 与 backend prompt 如何构造?

## Protocol surface

`ConversationStartParams` carries realtime handoff behavior、optional Frameless delegation ack filler、model/output modality/startup context、initial items、request-level start/end developer instructions、prompt/session id/transport/version/voice overrides。[E: codex-rs/protocol/src/protocol.rs:192][E: codex-rs/protocol/src/protocol.rs:195][E: codex-rs/protocol/src/protocol.rs:205][E: codex-rs/protocol/src/protocol.rs:219][E: codex-rs/protocol/src/protocol.rs:227]

`ConversationStartTransport` is `Websocket`、`Webrtc { sdp }` or `ExistingCall { call_id, ... }`。[E: codex-rs/protocol/src/protocol.rs:281][E: codex-rs/protocol/src/protocol.rs:282][E: codex-rs/protocol/src/protocol.rs:286]

Realtime outputs use dedicated `EventMsg` variants for lifecycle start, streaming payload, close, SDP and list-voices。[E: codex-rs/protocol/src/protocol.rs:1563][E: codex-rs/protocol/src/protocol.rs:1566][E: codex-rs/protocol/src/protocol.rs:1569][E: codex-rs/protocol/src/protocol.rs:1572][E: codex-rs/protocol/src/protocol.rs:1733]

新增的生命周期 op：`RealtimeConversationAttach`（带 oneshot 回执地建立连接）、`RealtimeConversationAttachStream`（用调用方提供的 I/O 接管已有 call，不开 socket）、`RealtimeConversationEnd`（按 session id 结束逻辑通话，即使 transport owner 已丢失）、`RealtimeConversationDetach`（只断开匹配的 transport）。[E: codex-rs/protocol/src/protocol.rs:730][E: codex-rs/protocol/src/protocol.rs:737][E: codex-rs/protocol/src/protocol.rs:759][E: codex-rs/protocol/src/protocol.rs:765][E: codex-rs/core/src/session/handlers.rs:897][E: codex-rs/core/src/session/handlers.rs:908][E: codex-rs/core/src/session/handlers.rs:920][E: codex-rs/core/src/session/handlers.rs:924]

## Start path

The dispatch loop routes realtime start/audio/text/speech/close/list-voices ops to realtime handlers and each branch returns `false`, so these ops do not start a normal `RegularTask`.[E: codex-rs/core/src/session/handlers.rs:881][E: codex-rs/core/src/session/handlers.rs:895][E: codex-rs/core/src/session/handlers.rs:932][E: codex-rs/core/src/session/handlers.rs:936][E: codex-rs/core/src/session/handlers.rs:940][E: codex-rs/core/src/session/handlers.rs:944][E: codex-rs/core/src/session/handlers.rs:948]

`ExistingCall` sideband 指向 voice backend URL 时，鉴权改用 OpenAI provider 与 session 自身的 `AuthManager`，与 inference provider 分离；explicit-isolation session 直接拒绝 realtime。[E: codex-rs/core/src/realtime_conversation.rs:1766][E: codex-rs/core/src/realtime_conversation.rs:1801]

`prepare_realtime_start()` defaults absent transport to websocket and applies experimental realtime WS / WebRTC call base URL overrides。[E: codex-rs/core/src/realtime_conversation.rs:1762][E: codex-rs/core/src/realtime_conversation.rs:1784][E: codex-rs/core/src/realtime_conversation.rs:1785]

request-level `realtime_start_instructions` 与 `realtime_end_instructions` 分别有 8,192 estimated-token 上限。[E: codex-rs/core/src/realtime_conversation.rs:112][E: codex-rs/core/src/realtime_conversation.rs:2021][E: codex-rs/core/src/realtime_conversation.rs:2035] Manager 在 start 成功后保存 `RealtimeModeInstructions`。[E: codex-rs/core/src/realtime_conversation.rs:269][E: codex-rs/core/src/realtime_conversation.rs:794]

`RealtimeConversationManager::start()` aborts previous state before `start_inner()`; `start_inner()` maps parser to V1/V2 session kind, creates bounded channels, then either creates a WebRTC realtime call plus sideband task or opens a websocket。[E: codex-rs/core/src/realtime_conversation.rs:807][E: codex-rs/core/src/realtime_conversation.rs:912][E: codex-rs/core/src/realtime_conversation.rs:915][E: codex-rs/core/src/realtime_conversation.rs:949]

After start, `handle_start_inner()` sends `RealtimeConversationStarted` then fans out events。[E: codex-rs/core/src/realtime_conversation.rs:2245][E: codex-rs/core/src/realtime_conversation.rs:1717]

realtime 历史写入出现不可重试或结果不确定的失败时，manager 置 `history_recovery_required`，后续操作被拒绝直到 thread reload。[E: codex-rs/core/src/realtime_conversation.rs:750][E: codex-rs/core/src/realtime_conversation.rs:757]

WebRTC sideband 由 `sideband.rs` 负责并带退避重连（200ms 起，上限 5s）；`caller_sideband.rs` 驱动调用方持有的 call，且不重放 pending 写；`transcript_tail.rs` 不经推理就把转写记入历史。[E: codex-rs/core/src/realtime_conversation/sideband.rs:30][E: codex-rs/core/src/realtime_conversation/caller_sideband.rs:23][E: codex-rs/core/src/realtime_conversation/transcript_tail.rs:25]

## Native WebRTC crates

`codex-realtime-webrtc` exports `VoiceHost` and `RealtimeWebrtcSession` for talking to the packaged helper.[E: codex-rs/realtime-webrtc/src/lib.rs:11][E: codex-rs/realtime-webrtc/src/lib.rs:26] `VoiceHost::connect` spawns `codex-voice-host` from the package `codex-resources/voice/bin` tree.[E: codex-rs/realtime-webrtc/src/client.rs:203][E: codex-rs/realtime-webrtc/src/client.rs:206]

`codex-voice-host` is the same-build helper: `main` hardens the process, answers `--build-commit`, and otherwise runs capture/playback/transport.[E: codex-rs/voice-host/src/main.rs:50][E: codex-rs/voice-host/src/main.rs:54] Core conversation manager still uses HTTP SDP + sideband websocket in `codex-api`; these crates own local media, not protocol `Op` dispatch.[I]

## Input and handoff path

`audio_in()` writes audio frames and drops full-queue frames; `text_in()` requires a running conversation and prefixes user text.[E: codex-rs/core/src/realtime_conversation.rs:1248][E: codex-rs/core/src/realtime_conversation.rs:1263][E: codex-rs/core/src/realtime_conversation.rs:1275][E: codex-rs/core/src/realtime_conversation.rs:1290]

`handoff_out()` no-ops for client-managed handoffs.[E: codex-rs/core/src/realtime_conversation.rs:1330][E: codex-rs/core/src/realtime_conversation.rs:1345] BemTags 模式由 `bem.rs` 按 channel prefix 判定 commentary/final。[E: codex-rs/core/src/realtime_conversation/bem.rs:5]

`RealtimeDelegation` wraps handoff input (and optional transcript delta) in XML; `TranscriptTailFlush` writes a source tag。[E: codex-rs/core/src/context/realtime_delegation.rs:10][E: codex-rs/core/src/context/realtime_delegation.rs:114][E: codex-rs/core/src/context/realtime_delegation.rs:122]

## Prompt and startup context

`prepare_realtime_backend_prompt()`（现位于 `codex-prompts` crate）优先取非空 config override；否则请求显式 null（`Some(None)`）清空 prompt、字符串原样使用、省略（`None`）时用内置 prompt。[E: codex-rs/prompts/src/realtime.rs:13][E: codex-rs/prompts/src/realtime.rs:29][E: codex-rs/prompts/src/realtime.rs:31]

`build_realtime_startup_context()` returns `None` when thread/recent-work/workspace sections are all absent.[E: codex-rs/core/src/realtime_context.rs:73]

inactive→active 渲染 custom start fragment；active→inactive 渲染 custom end fragment；snapshot 完全相同时不发 diff；仍为 active 但 `call_start_hash`（本次通话的 start instructions）变化时会重新渲染 start fragment。[E: codex-rs/core/src/context/world_state/realtime.rs:58][E: codex-rs/core/src/context/world_state/realtime.rs:95][E: codex-rs/core/src/context/realtime_start_with_instructions.rs:21][E: codex-rs/core/src/context/realtime_end_instructions.rs:26]

## Gotchas

- Text output modality requires realtime V2.[E: codex-rs/core/src/realtime_conversation.rs:2103]
- AVAS WebRTC starts require v1 or v3 (not V2) and conversational mode.[E: codex-rs/core/src/realtime_conversation.rs:2003][E: codex-rs/core/src/realtime_conversation.rs:2008]
- `delegation_ack_filler` 只有 Frameless session JSON 写到 wire。[E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_common.rs:127][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_common.rs:151][E: codex-rs/codex-api/src/endpoint/realtime_websocket/methods_frameless_bidi.rs:62]
- 不要把 `realtime-webrtc` / `voice-host` 写成独立 wiki 节点。[I]

## Sources

- `codex-rs/core/src/realtime_conversation.rs`
- `codex-rs/core/src/realtime_conversation/bem.rs`
- `codex-rs/core/src/context/realtime_delegation.rs`
- `codex-rs/core/src/context/realtime_start_with_instructions.rs`
- `codex-rs/core/src/context/realtime_end_instructions.rs`
- `codex-rs/core/src/context/world_state/realtime.rs`
- `codex-rs/core/src/realtime_context.rs`
- `codex-rs/prompts/src/realtime.rs`
- `codex-rs/core/src/realtime_conversation/sideband.rs`
- `codex-rs/core/src/realtime_conversation/existing_call.rs`
- `codex-rs/core/src/realtime_conversation/caller_sideband.rs`
- `codex-rs/core/src/realtime_conversation/transcript_tail.rs`
- `codex-rs/core/src/session/handlers.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/codex-api/src/endpoint/realtime_websocket/protocol.rs`
- `codex-rs/realtime-webrtc/src/lib.rs`
- `codex-rs/realtime-webrtc/src/client.rs`
- `codex-rs/voice-host/src/main.rs`

## 相关

- [ref.protocol-op](../../reference/protocol-op.md)
- [ref.protocol-event-lifecycle](../../reference/protocol-event-lifecycle.md)
- [subsys.core.session-lifecycle](session-lifecycle.md)
- [subsys.platform.realtime](../platform/realtime.md)
