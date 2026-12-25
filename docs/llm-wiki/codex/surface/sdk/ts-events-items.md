---
id: sdk.ts-events-items
title: TypeScript events/items
kind: sdk
tier: T1
source: [sdk/typescript/src/events.ts, sdk/typescript/src/items.ts, sdk/typescript/src/thread.ts, sdk/typescript/src/appServerEvents.ts, sdk/typescript/src/appServer.ts, codex-rs/app-server/src/request_processors/thread_lifecycle.rs]
symbols: [ThreadEvent, ThreadStartedEvent, TurnCompletedEvent, typescript::ItemCompletedEvent, ThreadItem, typescript::AgentMessageItem, CommandExecutionItem, typescript::FileChangeItem, typescript::McpToolCallItem, ToolCallItem, CollabToolCallItem, TodoListItem, AppServerEvents]
related: [sdk.ts-overview, sdk.ts-structured-output]
evidence: explicit
status: verified
updated: f8cc658d46
---

> TypeScript SDK 的 events/items 是沿用 `codex exec` JSONL 形状的 public surface：SDK 现在从 app-server v2 通知出发，由 `AppServerEvents` 适配出这套事件。[E: sdk/typescript/src/events.ts:76][E: sdk/typescript/src/items.ts:223][E: sdk/typescript/src/appServerEvents.ts:44][E: sdk/typescript/src/appServerEvents.ts:56]

## 能回答的问题

- `ThreadEvent` union 包含哪些 event type？
- `ThreadItem` union 包含哪些 item type？
- app-server 通知如何映射到事件和 item？
- `Thread.run()` 如何提取 final response 和 usage？

## Event union（8 种）

`ThreadEvent` 是下表 8 个类型的 union。[E: sdk/typescript/src/events.ts:76][E: sdk/typescript/src/events.ts:77][E: sdk/typescript/src/events.ts:78][E: sdk/typescript/src/events.ts:79][E: sdk/typescript/src/events.ts:80][E: sdk/typescript/src/events.ts:81][E: sdk/typescript/src/events.ts:82][E: sdk/typescript/src/events.ts:83][E: sdk/typescript/src/events.ts:84]

| Event type | Payload | 说明 | Evidence |
|---|---|---|---|
| `thread.started` | `thread_id` | 首个事件，填充 `Thread.id` | [E: sdk/typescript/src/events.ts:7][E: sdk/typescript/src/events.ts:9][E: sdk/typescript/src/thread.ts:84] |
| `turn.started` | none | 由 `turn/started` 产生 | [E: sdk/typescript/src/events.ts:17][E: sdk/typescript/src/appServerEvents.ts:58] |
| `turn.completed` | `usage` | input、cached input、cache write input、output、reasoning output tokens | [E: sdk/typescript/src/events.ts:23][E: sdk/typescript/src/events.ts:25][E: sdk/typescript/src/events.ts:27][E: sdk/typescript/src/events.ts:29][E: sdk/typescript/src/events.ts:31][E: sdk/typescript/src/events.ts:36][E: sdk/typescript/src/events.ts:37] |
| `turn.failed` | `error` | 含 `message` | [E: sdk/typescript/src/events.ts:42][E: sdk/typescript/src/events.ts:43][E: sdk/typescript/src/events.ts:66] |
| `item.started` | `item` | item 加入 thread | [E: sdk/typescript/src/events.ts:48][E: sdk/typescript/src/events.ts:49] |
| `item.updated` | `item` | plan 更新、MCP 进度 | [E: sdk/typescript/src/events.ts:54][E: sdk/typescript/src/appServerEvents.ts:69][E: sdk/typescript/src/appServerEvents.ts:80] |
| `item.completed` | `item` | terminal state | [E: sdk/typescript/src/events.ts:60][E: sdk/typescript/src/events.ts:61] |
| `error` | `message` | stream 级错误，由 `error` 通知产生 | [E: sdk/typescript/src/events.ts:71][E: sdk/typescript/src/events.ts:72][E: sdk/typescript/src/appServerEvents.ts:119] |

## Item union（13 种）

| Item type | TypeScript type | 核心字段 | Evidence |
|---|---|---|---|
| `agent_message` | `AgentMessageItem` | `text`、可选 `phase`（commentary / partial_answer / final_answer） | [E: sdk/typescript/src/items.ts:166][E: sdk/typescript/src/items.ts:171][E: sdk/typescript/src/items.ts:173][E: sdk/typescript/src/items.ts:175] |
| `reasoning` | `ReasoningItem` | `text` | [E: sdk/typescript/src/items.ts:181][E: sdk/typescript/src/items.ts:182] |
| `command_execution` | `CommandExecutionItem` | `command`、`aggregated_output`、可选 `exit_code`、`status` | [E: sdk/typescript/src/items.ts:9][E: sdk/typescript/src/items.ts:11][E: sdk/typescript/src/items.ts:13][E: sdk/typescript/src/items.ts:15][E: sdk/typescript/src/items.ts:17] |
| `file_change` | `FileChangeItem` | `changes`（含可选 `path_uri` / `move_path_uri`）、`status` | [E: sdk/typescript/src/items.ts:27][E: sdk/typescript/src/items.ts:28][E: sdk/typescript/src/items.ts:38][E: sdk/typescript/src/items.ts:40][E: sdk/typescript/src/items.ts:42] |
| `mcp_tool_call` | `McpToolCallItem` | server、tool、arguments、`progress`、result / error、status | [E: sdk/typescript/src/items.ts:96][E: sdk/typescript/src/items.ts:98][E: sdk/typescript/src/items.ts:100][E: sdk/typescript/src/items.ts:102][E: sdk/typescript/src/items.ts:104][E: sdk/typescript/src/items.ts:106][E: sdk/typescript/src/items.ts:112][E: sdk/typescript/src/items.ts:116] |
| `tool_call` | `ToolCallItem` | 只有 `tool` 名，不带输入输出 | [E: sdk/typescript/src/items.ts:120][E: sdk/typescript/src/items.ts:122][E: sdk/typescript/src/items.ts:123] |
| `collab_tool_call` | `CollabToolCallItem` | 8 种多 agent 操作、sender / receiver thread、`agents_states`、status | [E: sdk/typescript/src/items.ts:128][E: sdk/typescript/src/items.ts:130][E: sdk/typescript/src/items.ts:139][E: sdk/typescript/src/items.ts:140][E: sdk/typescript/src/items.ts:142][E: sdk/typescript/src/items.ts:156] |
| `function_call_output` | `FunctionCallOutputItem` | `name` | [E: sdk/typescript/src/items.ts:162][E: sdk/typescript/src/items.ts:163] |
| `hook_prompt` | 匿名成员 | 仅 `id` | [E: sdk/typescript/src/items.ts:232] |
| `sub_agent_activity` | 匿名成员 | `kind`：interacted / interrupted / completed | [E: sdk/typescript/src/items.ts:235][E: sdk/typescript/src/items.ts:237] |
| `web_search` | `WebSearchItem` | `call_id`、`query` | [E: sdk/typescript/src/items.ts:189][E: sdk/typescript/src/items.ts:194][E: sdk/typescript/src/items.ts:195] |
| `todo_list` | `TodoListItem` | `items`，每项 `text` / `completed` | [E: sdk/typescript/src/items.ts:208][E: sdk/typescript/src/items.ts:209][E: sdk/typescript/src/items.ts:218][E: sdk/typescript/src/items.ts:219] |
| `error` | `ErrorItem` | `message`、可选 `severity: "warning"` | [E: sdk/typescript/src/items.ts:201][E: sdk/typescript/src/items.ts:202][E: sdk/typescript/src/items.ts:203] |

## 适配规则

- Item id 由 SDK 按 `item_N` 顺序重新编号。[E: sdk/typescript/src/appServerEvents.ts:130]
- `turn/plan/updated` 映射为 `todo_list`；`warning` / `configWarning` / `deprecationNotice` 映射为 warning 级 `error` item，`model/rerouted` 也映射为 `error` item。[E: sdk/typescript/src/appServerEvents.ts:68][E: sdk/typescript/src/appServerEvents.ts:71][E: sdk/typescript/src/appServerEvents.ts:102][E: sdk/typescript/src/appServerEvents.ts:103][E: sdk/typescript/src/appServerEvents.ts:104][E: sdk/typescript/src/appServerEvents.ts:109][E: sdk/typescript/src/appServerEvents.ts:114]
- `rawResponseItem/completed` 用于补出没有 typed item 的工具调用（如 Code Mode 的外层 `exec`），不暴露原始参数和结果。SDK 只在 `thread/start` 上设 `experimentalRawEvents`，`thread/resume` 不带该参数，因此 resume 出来的后续 turn 不会有这类补出的 item。[E: sdk/typescript/src/appServer.ts:233][E: sdk/typescript/src/appServer.ts:241][E: codex-rs/app-server/src/request_processors/thread_lifecycle.rs:477][I][E: sdk/typescript/src/appServerEvents.ts:93][E: sdk/typescript/src/appServerEvents.ts:196]
- `dynamicToolCall`、`imageView`、`imageGeneration`、`sleep` 都映射为 `tool_call`。[E: sdk/typescript/src/appServerEvents.ts:420][E: sdk/typescript/src/appServerEvents.ts:422][E: sdk/typescript/src/appServerEvents.ts:424][E: sdk/typescript/src/appServerEvents.ts:426]
- usage 按累计 total 的增量计算。[E: sdk/typescript/src/appServerEvents.ts:143]

## Run extraction

`Thread.run()` 只收集 `item.completed`，用最后一个 `agent_message` 的 `text` 作为 `finalResponse`，并累加各 `turn.completed` 的 usage。[E: sdk/typescript/src/thread.ts:99][E: sdk/typescript/src/thread.ts:100][E: sdk/typescript/src/thread.ts:101][E: sdk/typescript/src/thread.ts:103][E: sdk/typescript/src/thread.ts:104][E: sdk/typescript/src/thread.ts:108] `turn.failed` 事件交付后，底层 generator 以 error 结束，`run()` 因此 reject。[E: sdk/typescript/src/appServer.ts:383]

## 设计动机

保持 exec 时代的窄 union，让调用方按 item type 渲染 UI，而不必理解 app-server 的 method catalog。[I]

## Sources

- `sdk/typescript/src/events.ts`
- `sdk/typescript/src/items.ts`
- `sdk/typescript/src/thread.ts`
- `sdk/typescript/src/appServerEvents.ts`
- `sdk/typescript/src/appServer.ts`
- `codex-rs/app-server/src/request_processors/thread_lifecycle.rs`

## 相关

- `sdk.ts-overview` -> [TypeScript SDK 总览](ts-overview.md)
- `sdk.ts-structured-output` -> [TypeScript structured output](ts-structured-output.md)
