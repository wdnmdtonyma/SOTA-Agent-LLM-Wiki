---
id: sdk.sdk-architecture
title: SDK 架构对照
kind: sdk
tier: T1
source: [sdk/typescript/src/codex.ts, sdk/typescript/src/thread.ts, sdk/typescript/src/cli.ts, sdk/typescript/src/appServer.ts, sdk/typescript/src/appServerEvents.ts, sdk/typescript/src/events.ts, sdk/typescript/src/items.ts, sdk/python/src/openai_codex/api.py, sdk/python/src/openai_codex/client.py, sdk/python/src/openai_codex/async_client.py, sdk/python/src/openai_codex/_message_router.py, sdk/python/src/openai_codex/_run.py, sdk/python/src/openai_codex/models.py, sdk/python/src/openai_codex/generated/v2_all.py, sdk/python/scripts/update_sdk_artifacts.py]
symbols: []
related: [sdk.ts-overview, sdk.ts-events-items, sdk.ts-structured-output, sdk.py-overview, sdk.py-inputs-errors, rpc.overview]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 两套 SDK 现在都建立在 `codex app-server --listen stdio://` 的 JSON-RPC 之上：TypeScript 每个 turn 起一个进程并把通知适配成 exec 风格的 `ThreadEvent`；Python `openai_codex` 持有长连接，用 reader thread 加 message router 分发消息。TS 旧的 `codex exec --experimental-json` 路径已移除。[E: sdk/typescript/src/cli.ts:31][E: sdk/typescript/src/cli.ts:93][E: sdk/typescript/src/cli.ts:94][E: sdk/typescript/src/cli.ts:95][E: sdk/typescript/src/appServer.ts:77][E: sdk/python/src/openai_codex/client.py:257][E: sdk/python/src/openai_codex/client.py:282]

## 能回答的问题

- TS SDK 和 Python SDK 各自如何启动 app-server？
- 两边的进程生命周期与事件模型有何差异？
- 两边的 public thread/run API 为什么相似但底层模型不同？
- app-server protocol、generated models 和 Python router 的关系如何体现？

## TypeScript path

`Codex` 构造一个 `CodexCli`；`startThread()` / `resumeThread(id)` 只创建 `Thread`，执行时 `runStreamedInternal()` 调 `runAppServerTurn()`。[E: sdk/typescript/src/codex.ts:15][E: sdk/typescript/src/codex.ts:23][E: sdk/typescript/src/codex.ts:34][E: sdk/typescript/src/thread.ts:64][E: sdk/typescript/src/thread.ts:71]

`CodexCli.startAppServer()` 以 `app-server --listen stdio://` 加 `--config` 覆盖启动进程；turn 内依次完成 `initialize`、`thread/start` 或 `thread/resume`、`turn/start`。[E: sdk/typescript/src/cli.ts:93][E: sdk/typescript/src/cli.ts:94][E: sdk/typescript/src/cli.ts:95][E: sdk/typescript/src/cli.ts:96][E: sdk/typescript/src/appServer.ts:195][E: sdk/typescript/src/appServer.ts:232][E: sdk/typescript/src/appServer.ts:237][E: sdk/typescript/src/appServer.ts:255] 进程归该 turn 所有，结束即关闭 stdin。[E: sdk/typescript/src/appServer.ts:77][E: sdk/typescript/src/appServer.ts:186]

public schema 仍是 `ThreadEvent` / `ThreadItem`，由 `AppServerEvents` 从通知适配得到。[E: sdk/typescript/src/events.ts:76][E: sdk/typescript/src/items.ts:223][E: sdk/typescript/src/appServerEvents.ts:44]

`Thread.run()` 消费与 `runStreamed()` 相同的流：收集完成的 item，取最后一个 agent message 为 `finalResponse`，累加 usage；`turn.failed` 使 generator 以 error 结束。[E: sdk/typescript/src/thread.ts:91][E: sdk/typescript/src/thread.ts:101][E: sdk/typescript/src/thread.ts:103][E: sdk/typescript/src/thread.ts:108][E: sdk/typescript/src/appServer.ts:383]

## Python path

Python high-level `Codex` constructs `CodexClient`, starts the process, initializes app-server metadata, and exposes account/thread/model helpers; `AsyncCodex` wraps `AsyncCodexClient` and initializes lazily.[E: sdk/python/src/openai_codex/api.py:88][E: sdk/python/src/openai_codex/api.py:91][E: sdk/python/src/openai_codex/api.py:110][E: sdk/python/src/openai_codex/api.py:138][E: sdk/python/src/openai_codex/api.py:302][E: sdk/python/src/openai_codex/api.py:319][E: sdk/python/src/openai_codex/api.py:335]

`CodexClient.start()` defaults to `codex app-server --listen stdio://`, not `codex exec`, then opens stdio pipes and starts a stderr drain thread plus one stdout reader thread.[E: sdk/python/src/openai_codex/client.py:243][E: sdk/python/src/openai_codex/client.py:255][E: sdk/python/src/openai_codex/client.py:257][E: sdk/python/src/openai_codex/client.py:269][E: sdk/python/src/openai_codex/client.py:282][E: sdk/python/src/openai_codex/client.py:282]

Python request path is app-server JSON-RPC line protocol: `_request_raw()` writes a message with id/method/params, waits on a router response queue, and typed `request()` validates the result with a pydantic response model.[E: sdk/python/src/openai_codex/client.py:328][E: sdk/python/src/openai_codex/client.py:364][E: sdk/python/src/openai_codex/client.py:369][E: sdk/python/src/openai_codex/client.py:375][E: sdk/python/src/openai_codex/client.py:378][E: sdk/python/src/openai_codex/client.py:383]

Python typed helpers call app-server v2 methods directly: `thread_start` sends `thread/start`, `thread_resume` sends `thread/resume`, `turn_start` sends `turn/start`, `turn_steer` sends `turn/steer`, and `model_list` sends `model/list`; generated params models are serialized with `model_dump(by_alias=True, exclude_none=True, mode="json")`. The client does not wrap `thread/attachment/*` or `memory/status`.[E: sdk/python/src/openai_codex/client.py:103][E: sdk/python/src/openai_codex/client.py:479][E: sdk/python/src/openai_codex/client.py:492][E: sdk/python/src/openai_codex/client.py:651][E: sdk/python/src/openai_codex/client.py:709][E: sdk/python/src/openai_codex/client.py:725]

`_start_turn` attaches the turn subscription at the `turn/start` request: `pending_turn` buffers events from that write, then `prepare_turn` binds the handle or default consumer. `Thread.turn()` / `AsyncThread.turn()` pass that subscription into the handle instead of subscribing after the fact.[E: sdk/python/src/openai_codex/client.py:678][E: sdk/python/src/openai_codex/client.py:680][E: sdk/python/src/openai_codex/_message_router.py:146][E: sdk/python/src/openai_codex/_message_router.py:159][E: sdk/python/src/openai_codex/api.py:707][E: sdk/python/src/openai_codex/api.py:857]

Python 的 generated schema 还有一层手工 post-processing：`PlanType` 保留当前 known constants，同时以 `_missing_` 接受未来非空 string；这是 app-server runtime 与较旧 Python wheel 的版本偏斜防护。TypeScript SDK 不使用这套 Python generated enum。[E: sdk/python/scripts/update_sdk_artifacts.py:620][E: sdk/python/scripts/update_sdk_artifacts.py:747][E: sdk/python/src/openai_codex/generated/v2_all.py:3614][E: sdk/python/src/openai_codex/generated/v2_all.py:3640]

`MessageRouter` is the split point for Python transport ordering: the reader thread classifies server requests, notifications, and responses; the router routes errors through `map_jsonrpc_error`, turn-scoped notifications to turn event cursors, login notifications to login queues, goal notifications to goal state, and everything else to the global queue.[E: sdk/python/src/openai_codex/client.py:862][E: sdk/python/src/openai_codex/client.py:867][E: sdk/python/src/openai_codex/client.py:874][E: sdk/python/src/openai_codex/client.py:878][E: sdk/python/src/openai_codex/_message_router.py:258][E: sdk/python/src/openai_codex/_message_router.py:276][E: sdk/python/src/openai_codex/_message_router.py:285][E: sdk/python/src/openai_codex/_message_router.py:316]

## Async and streaming contrast

两边的底层都是 app-server 通知。TS 是单 turn 连接上的 async generator；Python 是长连接上、在 `turn/start` 时挂载的 turn-scoped cursor，由 `TurnHandle.stream()` / `AsyncTurnHandle.stream()` 读到匹配的 `turn/completed`。[E: sdk/typescript/src/thread.ts:60][E: sdk/typescript/src/thread.ts:64][E: sdk/typescript/src/thread.ts:79][E: sdk/typescript/src/appServer.ts:417][E: sdk/python/src/openai_codex/api.py:911][E: sdk/python/src/openai_codex/api.py:968][E: sdk/python/src/openai_codex/api.py:976]

Python async layer has no independent subprocess protocol; `AsyncCodexClient` owns a sync `CodexClient` and uses `asyncio.to_thread()` for blocking operations. `_start_turn` uses a dedicated executor so a cancelled waiter can still close the attached subscription.[E: sdk/python/src/openai_codex/async_client.py:61][E: sdk/python/src/openai_codex/async_client.py:72][E: sdk/python/src/openai_codex/async_client.py:80][E: sdk/python/src/openai_codex/async_client.py:290][E: sdk/python/src/openai_codex/async_client.py:53]

## Consequences

| 维度 | TypeScript SDK | Python SDK | Evidence |
|---|---|---|---|
| Runtime subcommand | `app-server --listen stdio://` | 同左 | [E: sdk/typescript/src/cli.ts:93][E: sdk/typescript/src/cli.ts:94][E: sdk/typescript/src/cli.ts:95][E: sdk/python/src/openai_codex/client.py:257] |
| 进程生命周期 | 每个 turn 一个进程 | client 启动后长连接 | [E: sdk/typescript/src/appServer.ts:77][E: sdk/python/src/openai_codex/api.py:91] |
| Public event model | exec 风格 `events.ts` / `items.ts` | generated models 包装成 `Notification` / `TurnResult` | [E: sdk/typescript/src/events.ts:76][E: sdk/typescript/src/items.ts:223][E: sdk/python/src/openai_codex/models.py:62][E: sdk/python/src/openai_codex/_run.py:22] |
| Server requests | 只处理 `item/tool/call`，elicitation 回 cancel，其余拒绝 | reader thread 交给 approval handler | [E: sdk/typescript/src/appServer.ts:318][E: sdk/typescript/src/appServer.ts:323][E: sdk/typescript/src/appServer.ts:342][E: sdk/python/src/openai_codex/client.py:868][E: sdk/python/src/openai_codex/client.py:885] |
| Structured output | `outputSchema` 放入 `turn/start` | `output_schema`，`run()` 另支持 Pydantic `output_type` | [E: sdk/typescript/src/appServerOptions.ts:100][E: sdk/python/src/openai_codex/api.py:646][E: sdk/python/src/openai_codex/api.py:662] |
| Host function tools | `TurnOptions.tools` -> `dynamicTools` | high-level API 未见对应项 [I] | [E: sdk/typescript/src/turnOptions.ts:17][E: sdk/typescript/src/appServer.ts:242] |
| Turn subscription | 进程级单 turn，无需路由 | `pending_turn` / `prepare_turn` | [E: sdk/python/src/openai_codex/client.py:678][E: sdk/python/src/openai_codex/_message_router.py:146][E: sdk/python/src/openai_codex/_message_router.py:159] |

## 设计动机

两者都暴露 “Codex -> Thread -> run/stream” 形状并走同一协议，但 TS 保留窄的 exec 风格事件 union，Python 暴露更完整的 app-server 控制面；因此 TS `ThreadEvent` 与 Python `Notification` 仍不是同一 schema。[I]

## Sources

- `sdk/typescript/src/codex.ts`
- `sdk/typescript/src/thread.ts`
- `sdk/typescript/src/cli.ts`
- `sdk/typescript/src/appServer.ts`
- `sdk/typescript/src/appServerEvents.ts`
- `sdk/typescript/src/events.ts`
- `sdk/typescript/src/items.ts`
- `sdk/python/src/openai_codex/api.py`
- `sdk/python/src/openai_codex/client.py`
- `sdk/python/src/openai_codex/async_client.py`
- `sdk/python/src/openai_codex/_message_router.py`
- `sdk/python/src/openai_codex/_run.py`
- `sdk/python/src/openai_codex/models.py`
- `sdk/python/src/openai_codex/generated/v2_all.py`
- `sdk/python/scripts/update_sdk_artifacts.py`

## 相关

- `sdk.ts-overview` -> [TypeScript SDK 总览](ts-overview.md)
- `sdk.py-overview` -> [Python SDK 总览](py-overview.md)
- `rpc.overview` -> [App-Server 协议总览](../app-server/overview.md)
