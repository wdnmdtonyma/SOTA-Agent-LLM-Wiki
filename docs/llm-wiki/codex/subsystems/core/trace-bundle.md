---
id: subsys.core.trace-bundle
title: Trace bundle reducer
kind: subsystem
tier: T2
source: [codex-rs/rollout-trace/src/lib.rs, codex-rs/rollout-trace/src/bundle.rs, codex-rs/rollout-trace/src/shard.rs, codex-rs/rollout-trace/src/writer.rs, codex-rs/rollout-trace/src/payload.rs, codex-rs/rollout-trace/src/raw_event.rs, codex-rs/rollout-trace/src/model/mod.rs, codex-rs/rollout-trace/src/reducer/mod.rs, codex-rs/rollout-trace/src/reducer/thread.rs, codex-rs/rollout-trace/src/reducer/conversation.rs, codex-rs/rollout-trace/src/reducer/inference.rs, codex-rs/rollout-trace/src/reducer/tool.rs, codex-rs/rollout-trace/src/reducer/code_cell.rs, codex-rs/rollout-trace/src/reducer/compaction.rs]
symbols: [TraceWriter, RawTraceEvent, RawTraceEventPayload, RawTraceEventContext, RolloutTrace, replay_bundle, TraceReducer, reduce_inference_request, reduce_inference_response, start_inference_call, start_tool_call, start_or_queue_code_cell, reduce_compaction_installed_event]
related: [subsys.core.rollout-persistence, ref.protocol-op, ref.protocol-event-lifecycle]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `codex-rollout-trace` owns Codex trace-bundle schema, writer API, and deterministic replay. Hot-path Codex code depends on the small writer API, while reducer/viewer projections stay outside `codex-core`.[E: codex-rs/rollout-trace/src/lib.rs:63][E: codex-rs/rollout-trace/src/lib.rs:85]

## 能回答的问题

- trace bundle 的固定文件名和 manifest 字段是什么？
- raw event envelope 与 payload enum 覆盖哪些生命周期？
- `replay_bundle` 如何把 `trace.jsonl` replay 成 `RolloutTrace`？
- reducer 如何分离 model-visible conversation 和 runtime/debug objects？
- 哪些事件只保留 raw breadcrumb 或必须等待 later payload 才能 materialize？

## 职责边界

- `bundle.rs` fixes the local layout names: `manifest.json`, `trace.jsonl`, `payloads`, and reduced cache `state.json`.[E: codex-rs/rollout-trace/src/bundle.rs:8][E: codex-rs/rollout-trace/src/bundle.rs:9][E: codex-rs/rollout-trace/src/bundle.rs:10][E: codex-rs/rollout-trace/src/bundle.rs:12]
- `raw_event.rs` is append-only event schema: every event has schema version, seq, wall time, rollout id, optional thread/turn context, and typed payload.[E: codex-rs/rollout-trace/src/raw_event.rs:33][E: codex-rs/rollout-trace/src/raw_event.rs:34][E: codex-rs/rollout-trace/src/raw_event.rs:36][E: codex-rs/rollout-trace/src/raw_event.rs:39][E: codex-rs/rollout-trace/src/raw_event.rs:40][E: codex-rs/rollout-trace/src/raw_event.rs:41][E: codex-rs/rollout-trace/src/raw_event.rs:42]
- `model/mod.rs` is the reduced graph schema and intentionally separates model-visible conversation from runtime/debug objects.[E: codex-rs/rollout-trace/src/model/mod.rs:83]
- Schema versions are strict: manifest 3, raw event 3, reduced `state.json` 4. Replay rejects other versions and asks for the exact Codex executable that recorded the bundle.[E: codex-rs/rollout-trace/src/bundle.rs:14][E: codex-rs/rollout-trace/src/bundle.rs:16][E: codex-rs/rollout-trace/src/raw_event.rs:26][E: codex-rs/rollout-trace/src/reducer/mod.rs:65][E: codex-rs/rollout-trace/src/reducer/mod.rs:124]
- Payloads are retained in ordered Zstandard shards (`shard.rs`). The writer applies `TraceCaptureLimits` (default 64 MiB per body, 256 MiB on disk) and each payload ref records whether it was `Complete`, `Truncated` or `Omitted`.[E: codex-rs/rollout-trace/src/shard.rs:35][E: codex-rs/rollout-trace/src/writer.rs:49][E: codex-rs/rollout-trace/src/writer.rs:59][E: codex-rs/rollout-trace/src/writer.rs:60][E: codex-rs/rollout-trace/src/payload.rs:32][E: codex-rs/rollout-trace/src/payload.rs:35][E: codex-rs/rollout-trace/src/payload.rs:39]
- `reducer/mod.rs` replays stored raw events; it does not rerun a Codex turn or tool.[E: codex-rs/rollout-trace/src/reducer/mod.rs:59][E: codex-rs/rollout-trace/src/reducer/mod.rs:105]

## 关键文件

| 文件 | 角色 |
|---|---|
| `codex-rs/rollout-trace/src/lib.rs` | Public writer/reducer/model API exports.[E: codex-rs/rollout-trace/src/lib.rs:27][E: codex-rs/rollout-trace/src/lib.rs:44][E: codex-rs/rollout-trace/src/lib.rs:63][E: codex-rs/rollout-trace/src/lib.rs:85] |
| `codex-rs/rollout-trace/src/bundle.rs` | Manifest and fixed local bundle layout.[E: codex-rs/rollout-trace/src/bundle.rs:20][E: codex-rs/rollout-trace/src/bundle.rs:33] |
| `codex-rs/rollout-trace/src/raw_event.rs` | Raw event envelope, requester namespace, payload variant set.[E: codex-rs/rollout-trace/src/raw_event.rs:23][E: codex-rs/rollout-trace/src/raw_event.rs:47][E: codex-rs/rollout-trace/src/raw_event.rs:68][E: codex-rs/rollout-trace/src/raw_event.rs:79] |
| `codex-rs/rollout-trace/src/model/mod.rs` | Reduced graph and shared identity namespaces.[E: codex-rs/rollout-trace/src/model/mod.rs:24][E: codex-rs/rollout-trace/src/model/mod.rs:83] |
| `codex-rs/rollout-trace/src/reducer/*` | Deterministic replay dispatcher and domain reducers for thread, inference, conversation, tools, code cells, and compaction.[E: codex-rs/rollout-trace/src/reducer/mod.rs:33][E: codex-rs/rollout-trace/src/reducer/tool.rs:49] |

## 数据模型

| 实体 | 字段/状态 | 说明 |
|---|---|---|
| `TraceBundleManifest` | schema version, trace id, rollout id, root thread id, started time, raw log, payload dir | Manifest initializes root reduced trace identity.[E: codex-rs/rollout-trace/src/bundle.rs:20][E: codex-rs/rollout-trace/src/bundle.rs:21][E: codex-rs/rollout-trace/src/bundle.rs:22][E: codex-rs/rollout-trace/src/bundle.rs:23][E: codex-rs/rollout-trace/src/bundle.rs:27][E: codex-rs/rollout-trace/src/bundle.rs:28][E: codex-rs/rollout-trace/src/bundle.rs:29][E: codex-rs/rollout-trace/src/bundle.rs:30] |
| `RawTraceEventPayload` | rollout/thread/turn/inference/tool/code-cell/compaction/agent/protocol/other variants | Typed input event set for replay.[E: codex-rs/rollout-trace/src/raw_event.rs:79][E: codex-rs/rollout-trace/src/raw_event.rs:82][E: codex-rs/rollout-trace/src/raw_event.rs:89][E: codex-rs/rollout-trace/src/raw_event.rs:103][E: codex-rs/rollout-trace/src/raw_event.rs:127][E: codex-rs/rollout-trace/src/raw_event.rs:171][E: codex-rs/rollout-trace/src/raw_event.rs:216][E: codex-rs/rollout-trace/src/raw_event.rs:236][E: codex-rs/rollout-trace/src/raw_event.rs:262][E: codex-rs/rollout-trace/src/raw_event.rs:273][E: codex-rs/rollout-trace/src/raw_event.rs:278] |
| `RolloutTrace` | trace identity, threads, turns, conversation, inference calls, code cells, tools, terminal objects, compactions, interaction edges, raw payload refs | Reduced graph for one rollout.[E: codex-rs/rollout-trace/src/model/mod.rs:83][E: codex-rs/rollout-trace/src/model/mod.rs:90][E: codex-rs/rollout-trace/src/model/mod.rs:99][E: codex-rs/rollout-trace/src/model/mod.rs:101][E: codex-rs/rollout-trace/src/model/mod.rs:102][E: codex-rs/rollout-trace/src/model/mod.rs:104][E: codex-rs/rollout-trace/src/model/mod.rs:105][E: codex-rs/rollout-trace/src/model/mod.rs:111][E: codex-rs/rollout-trace/src/model/mod.rs:115][E: codex-rs/rollout-trace/src/model/mod.rs:117] |
| `TraceReducer` state | ordinals, payload shard reader, conversation snapshots, pending compaction replacement, runtime code-cell map, pending code-cell and agent queues | Internal bridge between raw order and semantic graph invariants.[E: codex-rs/rollout-trace/src/reducer/mod.rs:226][E: codex-rs/rollout-trace/src/reducer/mod.rs:251][E: codex-rs/rollout-trace/src/reducer/mod.rs:258][E: codex-rs/rollout-trace/src/reducer/mod.rs:267][E: codex-rs/rollout-trace/src/reducer/mod.rs:274][E: codex-rs/rollout-trace/src/reducer/mod.rs:284][E: codex-rs/rollout-trace/src/reducer/mod.rs:293] |

## 控制流：bundle replay

1. `replay_bundle` reads `manifest.json`, initializes `RolloutTrace::new`, and stores bundle path plus reducer working state.[E: codex-rs/rollout-trace/src/reducer/mod.rs:59][E: codex-rs/rollout-trace/src/reducer/mod.rs:61][E: codex-rs/rollout-trace/src/reducer/mod.rs:69][E: codex-rs/rollout-trace/src/reducer/mod.rs:88]
2. It reads `trace.jsonl` line by line, skips empty lines, and requires matching schema version, contiguous `seq` and the same rollout id before applying each event. A `RecordingCompleted` marker without its final newline is not treated as clean closure. After the loop it validates payload shards, then finishes native tool deliveries and resolves pending spawn-edge fallbacks.[E: codex-rs/rollout-trace/src/reducer/mod.rs:105][E: codex-rs/rollout-trace/src/reducer/mod.rs:117][E: codex-rs/rollout-trace/src/reducer/mod.rs:131][E: codex-rs/rollout-trace/src/reducer/mod.rs:133][E: codex-rs/rollout-trace/src/reducer/mod.rs:142][E: codex-rs/rollout-trace/src/reducer/mod.rs:147][E: codex-rs/rollout-trace/src/reducer/mod.rs:150][E: codex-rs/rollout-trace/src/reducer/mod.rs:156][E: codex-rs/rollout-trace/src/reducer/mod.rs:157]
3. Every event first inserts its raw payload refs into `rollout.raw_payloads`, keeping raw evidence independent of semantic reduction arms.[E: codex-rs/rollout-trace/src/reducer/mod.rs:299][E: codex-rs/rollout-trace/src/reducer/mod.rs:303][E: codex-rs/rollout-trace/src/reducer/mod.rs:306]
4. `ProtocolEventObserved` is retained only as raw breadcrumb; `Other` currently bails because it has no reducer implementation. Newer payloads cover recording completion, thread resume, accepted history items, and stdin/code-cell wait target resolution.[E: codex-rs/rollout-trace/src/reducer/mod.rs:457][E: codex-rs/rollout-trace/src/reducer/mod.rs:718][E: codex-rs/rollout-trace/src/raw_event.rs:81][E: codex-rs/rollout-trace/src/raw_event.rs:100][E: codex-rs/rollout-trace/src/raw_event.rs:113][E: codex-rs/rollout-trace/src/raw_event.rs:189][E: codex-rs/rollout-trace/src/raw_event.rs:194]
5. `RecordingCompleted` sets `recording_status` to `Complete` or `ClosedWithPartialPayloads`; without it the trace stays `Unclosed`.[E: codex-rs/rollout-trace/src/reducer/mod.rs:321][E: codex-rs/rollout-trace/src/reducer/mod.rs:322][E: codex-rs/rollout-trace/src/model/mod.rs:72]

## 控制流：domain reducers

1. Thread start rejects duplicate thread ids, optionally parses metadata payload, and treats v2 SessionSource metadata as authoritative for spawned-agent identity.[E: codex-rs/rollout-trace/src/reducer/thread.rs:31][E: codex-rs/rollout-trace/src/reducer/thread.rs:39][E: codex-rs/rollout-trace/src/reducer/thread.rs:43]
2. Codex turn end validates event thread ownership, marks the turn terminal, and terminates running code cells/inference calls for that turn.[E: codex-rs/rollout-trace/src/reducer/thread.rs:193][E: codex-rs/rollout-trace/src/reducer/thread.rs:201][E: codex-rs/rollout-trace/src/reducer/thread.rs:212][E: codex-rs/rollout-trace/src/reducer/thread.rs:218][E: codex-rs/rollout-trace/src/reducer/thread.rs:224]
3. Inference start validates duplicate id and turn/thread ownership, reduces request payload into conversation items, then inserts the `InferenceCall`.[E: codex-rs/rollout-trace/src/reducer/inference.rs:41][E: codex-rs/rollout-trace/src/reducer/inference.rs:47][E: codex-rs/rollout-trace/src/reducer/inference.rs:77][E: codex-rs/rollout-trace/src/reducer/inference.rs:90][E: codex-rs/rollout-trace/src/reducer/inference.rs:103]
4. Conversation request reduction reads `input`, normalizes model items, handles `previous_response_id` incremental requests, and reconciles snapshot vs append-only modes.[E: codex-rs/rollout-trace/src/reducer/conversation.rs:80][E: codex-rs/rollout-trace/src/reducer/conversation.rs:131][E: codex-rs/rollout-trace/src/reducer/conversation.rs:133][E: codex-rs/rollout-trace/src/reducer/conversation.rs:144][E: codex-rs/rollout-trace/src/reducer/conversation.rs:176][E: codex-rs/rollout-trace/src/reducer/conversation.rs:193]
5. Response reduction treats model output as conversation immediately and appends produced items to the thread snapshot.[E: codex-rs/rollout-trace/src/reducer/conversation.rs:210][E: codex-rs/rollout-trace/src/reducer/conversation.rs:239][E: codex-rs/rollout-trace/src/reducer/conversation.rs:279][E: codex-rs/rollout-trace/src/reducer/conversation.rs:289]
6. Tool start validates duplicate ids, resolves thread/turn and requester, links model-visible call/output items, and may create a terminal operation from invocation payload.[E: codex-rs/rollout-trace/src/reducer/tool.rs:54][E: codex-rs/rollout-trace/src/reducer/tool.rs:62][E: codex-rs/rollout-trace/src/reducer/tool.rs:72][E: codex-rs/rollout-trace/src/reducer/tool.rs:75][E: codex-rs/rollout-trace/src/reducer/tool.rs:77][E: codex-rs/rollout-trace/src/reducer/tool.rs:133]
7. Code-cell starts can arrive before their source `custom_tool_call`; `start_or_queue_code_cell` queues starts until the model-visible source item exists, then lifecycle events can replay against the materialized cell.[E: codex-rs/rollout-trace/src/reducer/code_cell.rs:92][E: codex-rs/rollout-trace/src/reducer/code_cell.rs:103][E: codex-rs/rollout-trace/src/reducer/code_cell.rs:135][E: codex-rs/rollout-trace/src/reducer/code_cell.rs:209][E: codex-rs/rollout-trace/src/reducer/code_cell.rs:236][E: codex-rs/rollout-trace/src/reducer/code_cell.rs:422]
8. Compaction request completion records remote call evidence only; installed compaction is the semantic boundary that creates checkpoint/replacement history.[E: codex-rs/rollout-trace/src/reducer/compaction.rs:82][E: codex-rs/rollout-trace/src/reducer/compaction.rs:117][E: codex-rs/rollout-trace/src/reducer/compaction.rs:155][E: codex-rs/rollout-trace/src/reducer/compaction.rs:157]

## Gotcha

- Reduced trace consumers should not expect every protocol event to have a semantic node; `ProtocolEventObserved` only keeps raw payload evidence.[E: codex-rs/rollout-trace/src/reducer/mod.rs:457]
- Replay is intentionally strict: duplicate ids, unknown turns, conversation mismatches, and unimplemented `Other` payloads surface as errors rather than placeholder graph nodes.[E: codex-rs/rollout-trace/src/reducer/thread.rs:39][E: codex-rs/rollout-trace/src/reducer/inference.rs:77][E: codex-rs/rollout-trace/src/reducer/conversation.rs:344][E: codex-rs/rollout-trace/src/reducer/mod.rs:718]
- Runtime code-cell/tool events can precede the model payload that proves their source; pending queues preserve raw timing while requiring eventual source-item ownership.[E: codex-rs/rollout-trace/src/reducer/mod.rs:284][E: codex-rs/rollout-trace/src/reducer/code_cell.rs:53][E: codex-rs/rollout-trace/src/reducer/code_cell.rs:66]

## Sources

- `codex-rs/rollout-trace/src/lib.rs`
- `codex-rs/rollout-trace/src/bundle.rs`
- `codex-rs/rollout-trace/src/shard.rs`
- `codex-rs/rollout-trace/src/writer.rs`
- `codex-rs/rollout-trace/src/payload.rs`
- `codex-rs/rollout-trace/src/raw_event.rs`
- `codex-rs/rollout-trace/src/model/mod.rs`
- `codex-rs/rollout-trace/src/reducer/mod.rs`
- `codex-rs/rollout-trace/src/reducer/thread.rs`
- `codex-rs/rollout-trace/src/reducer/conversation.rs`
- `codex-rs/rollout-trace/src/reducer/inference.rs`
- `codex-rs/rollout-trace/src/reducer/tool.rs`
- `codex-rs/rollout-trace/src/reducer/code_cell.rs`
- `codex-rs/rollout-trace/src/reducer/compaction.rs`

## 相关

- [Rollout persistence](rollout-persistence.md)
- 索引 id：`ref.protocol-op`
- 索引 id：`ref.protocol-event-lifecycle`
