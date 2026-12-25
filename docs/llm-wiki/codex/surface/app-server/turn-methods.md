---
id: rpc.turn-methods
title: turn/review/realtime 方法
kind: rpc
tier: T1
source: [codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/turn.rs, codex-rs/app-server-protocol/src/protocol/v2/review.rs, codex-rs/app-server-protocol/src/protocol/v2/realtime.rs, codex-rs/app-server-protocol/src/protocol/v2/realtime_history.rs]
symbols: [TurnStartParams, TurnStartResponse, TurnSteerParams, TurnInterruptParams, ReviewStartParams, ThreadRealtimeStartParams, ThreadRealtimeAppendSpeechParams]
related: [rpc.overview, rpc.thread-methods, rpc.notifications-thread, rpc.notifications-system, subsys.core.turn-engine, subsys.core.review-mode, subsys.core.realtime-conversation]
evidence: explicit
status: verified
updated: f8cc658d46
---

> turn/review/realtime 方法是 app-server 把用户输入送入已有 thread、追加 steering input、中断 active turn、启动 review，以及操作 experimental thread realtime session 的 client request catalog。

## 能回答的问题

- `turn/start`、`turn/steer`、`turn/interrupt` 的 wire name 和类型是什么？
- review/start 当前属于哪个 client request catalog？
- realtime 方法有哪些 append/start/stop/list/list voices 变体？
- 哪些 turn/realtime 方法使用 params inspection 或 experimental gate？

## 字段模型

`TurnStartParams`、`TurnStartResponse`、`TurnSteerParams` 和 `TurnInterruptParams` 定义在 `v2/turn.rs`；`ReviewStartParams` 和 `ReviewTarget` 定义在 `v2/review.rs`；`ThreadRealtimeListParams`/`ThreadRealtimeListResponse` 定义在 `v2/realtime_history.rs`。[E: codex-rs/app-server-protocol/src/protocol/v2/realtime_history.rs:12][E: codex-rs/app-server-protocol/src/protocol/v2/realtime_history.rs:75][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:187][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:331][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:340][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:384][E: codex-rs/app-server-protocol/src/protocol/v2/review.rs:17][E: codex-rs/app-server-protocol/src/protocol/v2/review.rs:40]

`turn/start` 和 `turn/steer` 在宏调用中使用 `inspect_params: true`；`turn/settings/update` 与 realtime family 全部带 `#[experimental(...)]`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1203][E: codex-rs/app-server-protocol/src/protocol/common.rs:1207][E: codex-rs/app-server-protocol/src/protocol/common.rs:1216][E: codex-rs/app-server-protocol/src/protocol/common.rs:1225]

本 catalog 是 **12** 个 turn/review/realtime client request（含 experimental `turn/settings/update`，对应 core `Op::TurnSettings`，以及读取 realtime 会话历史投影的 experimental `thread/realtime/list`）。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1262] `TurnStartParams` 的 field-level experimental gates 覆盖 `responsesapiClientMetadata`、`responsesapiClientMetadataPatch`、`additionalContext`、`environments`、`runtimeWorkspaceRoots`、`permissions`、`collaborationMode`、`multiAgentMode` 与 `cyberAccessProgram`。[E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:227][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:233][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:241][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:248][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:256][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:272][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:312][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:317][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:323]

`TurnStartParams` 还携带 `disabledPluginIds`（替换 thread 的禁用插件列表）、`turnTrigger`（调用方来源分类）、`parentTurnId`/`rootTurnId`（委派链归属）与 `toolOutput`（以 tool output 开启 turn）。[E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:192][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:199][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:206][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:214][E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:216] `turn/steer` 同样接受 `responsesapiClientMetadataPatch`。[E: codex-rs/app-server-protocol/src/protocol/v2/turn.rs:360]

`ThreadRealtimeStartParams` 继续扩展 V3-aware shape：`delegationAckFiller` 控制 delegation acknowledgement filler，`realtimeStartInstructions`/`realtimeEndInstructions` 分别给 session start/end 的 backing Codex model 注入 developer instructions；transcript-tail、handoff channel 和 role-bearing `initialItems` knobs 仍保留。[E: codex-rs/app-server-protocol/src/protocol/v2/realtime.rs:317][E: codex-rs/app-server-protocol/src/protocol/v2/realtime.rs:326][E: codex-rs/app-server-protocol/src/protocol/v2/realtime.rs:330][E: codex-rs/app-server-protocol/src/protocol/v2/realtime.rs:349][E: codex-rs/app-server-protocol/src/protocol/v2/realtime.rs:362][E: codex-rs/app-server-protocol/src/protocol/v2/realtime.rs:365][E: codex-rs/app-server-protocol/src/protocol/v2/realtime.rs:368]

## 方法 catalog

| Variant | Wire method | Params type | Response type | Gate | Evidence |
|---|---|---|---|---|---|
| `TurnStart` | `turn/start` | `v2::TurnStartParams` | `v2::TurnStartResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1201] |
| `TurnSettingsUpdate` | `turn/settings/update` | `v2::TurnSettingsUpdateParams` | `v2::TurnSettingsUpdateResponse` | experimental: turn/settings/update | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1208] |
| `TurnSteer` | `turn/steer` | `v2::TurnSteerParams` | `v2::TurnSteerResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1214] |
| `TurnInterrupt` | `turn/interrupt` | `v2::TurnInterruptParams` | `v2::TurnInterruptResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1220] |
| `ThreadRealtimeStart` | `thread/realtime/start` | `v2::ThreadRealtimeStartParams` | `v2::ThreadRealtimeStartResponse` | experimental: thread/realtime/start | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1226] |
| `ThreadRealtimeAppendAudio` | `thread/realtime/appendAudio` | `v2::ThreadRealtimeAppendAudioParams` | `v2::ThreadRealtimeAppendAudioResponse` | experimental: thread/realtime/appendAudio | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1232] |
| `ThreadRealtimeAppendText` | `thread/realtime/appendText` | `v2::ThreadRealtimeAppendTextParams` | `v2::ThreadRealtimeAppendTextResponse` | experimental: thread/realtime/appendText | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1238] |
| `ThreadRealtimeAppendSpeech` | `thread/realtime/appendSpeech` | `v2::ThreadRealtimeAppendSpeechParams` | `v2::ThreadRealtimeAppendSpeechResponse` | experimental: thread/realtime/appendSpeech | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1244] |
| `ThreadRealtimeStop` | `thread/realtime/stop` | `v2::ThreadRealtimeStopParams` | `v2::ThreadRealtimeStopResponse` | experimental: thread/realtime/stop | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1250] |
| `ThreadRealtimeList` | `thread/realtime/list` | `v2::ThreadRealtimeListParams` | `v2::ThreadRealtimeListResponse` | experimental: thread/realtime/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1262] |
| `ThreadRealtimeListVoices` | `thread/realtime/listVoices` | `v2::ThreadRealtimeListVoicesParams` | `v2::ThreadRealtimeListVoicesResponse` | experimental: thread/realtime/listVoices | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1268] |
| `ReviewStart` | `review/start` | `v2::ReviewStartParams` | `v2::ReviewStartResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1273] |

## Sources

- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/turn.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/review.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/realtime.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/realtime_history.rs`

## 相关

- `rpc.overview` -> [App-Server 协议总览](overview.md)
- `rpc.thread-methods` -> [thread 方法](thread-methods.md)
- `rpc.notifications-thread` -> [server notifications: thread/turn/item](notifications-thread.md)
- `rpc.notifications-system` -> [server notifications: system](notifications-system.md)
