---
id: ref.coding-agent.json-events
title: JSON 模式事件流目录
kind: catalog
tier: T3
pkg: coding-agent
batch: surface
source:
 - packages/coding-agent/docs/json.md
 - packages/coding-agent/docs/rpc.md
 - packages/coding-agent/src/modes/json-event.ts
 - packages/coding-agent/src/modes/print-mode.ts
 - packages/coding-agent/src/modes/rpc/rpc-mode.ts
 - packages/coding-agent/src/modes/rpc/rpc-types.ts
 - packages/coding-agent/src/modes/interactive/interactive-mode.ts
 - packages/coding-agent/src/core/agent-session.ts
 - packages/coding-agent/src/core/session-manager.ts
 - packages/agent/src/types.ts
 - packages/agent/src/agent-loop.ts
 - packages/ai/src/types.ts
 - packages/ai/src/utils/retry.ts
 - packages/coding-agent/src/core/tools/bash.ts
 - packages/coding-agent/test/suite/regressions/7925-toolcall-start-metadata.test.ts
symbols:
 - JsonAgentSessionEvent
 - toJsonEvent
 - AgentSessionEvent
 - AgentEvent
 - AssistantMessageEvent
 - SessionHeader
related:
 - surface.modes.print
 - surface.modes.rpc-protocol
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.coding-agent.json-events` 是 pi-coding-agent 无头 JSONL 输出中的 event catalog:覆盖 `--mode json` 的 `session` header、`AgentSessionEvent` 的每个顶层 `type`,以及 RPC mode 中同一事件流的承载边界。

## 能回答的问题

- `pi --mode json` 第一行为什么可能是 `type: "session"`?
- `AgentSessionEvent` 当前有哪些顶层 JSON event `type`?
- `message_update.assistantMessageEvent` 里可能出现哪些嵌套 assistant stream event?
- `agent_end` 在 coding-agent 层为什么比 core `AgentEvent` 多一个 `willRetry` 字段?
- `queue_update`、compaction、thinking level、auto retry 事件分别由哪里发出?
- RPC stdout 上哪些 JSON record 是 session events,哪些只是 RPC-only record?

## 输出边界

`--mode json` 由 `runPrintMode()` 负责写 stdout:进入 json 模式时先取 `session.sessionManager.getHeader()`,若存在就把 header JSON.stringify 成一行;随后 `session.subscribe()` 收到的每个 event 先经 `toJsonEvent()` 再以 JSON Lines 写出 [E: packages/coding-agent/src/modes/print-mode.ts:85][E: packages/coding-agent/src/modes/print-mode.ts:87][E: packages/coding-agent/src/modes/print-mode.ts:128][E: packages/coding-agent/src/modes/print-mode.ts:131][E: packages/coding-agent/src/modes/json-event.ts:48]. `SessionHeader` 的 discriminator 是 `type: "session"`,字段为 `version?`、`id`、`timestamp`、`cwd` 和可选 `parentSession` [E: packages/coding-agent/src/core/session-manager.ts:43][E: packages/coding-agent/src/core/session-manager.ts:49].

**BREAKING:** stdout 上的 `message_update` 不再携带 cumulative `message` 或 `assistantMessageEvent.partial`。wire 形状是 `JsonAgentSessionEvent`:除 `message_update` 外等于 `AgentSessionEvent`;`message_update` 只保留 top-level `usage` 与去掉 `partial` 的 `assistantMessageEvent` delta [E: packages/coding-agent/src/modes/json-event.ts:6][E: packages/coding-agent/src/modes/json-event.ts:18][E: packages/coding-agent/src/modes/json-event.ts:49][E: packages/coding-agent/src/modes/json-event.ts:36][E: packages/coding-agent/docs/json.md:203][E: packages/coding-agent/docs/json.md:87]。`toolcall_start` 是例外:内部 `AssistantMessageEvent` 仍只有 `contentIndex` + `partial`,但 `toJsonAssistantMessageEvent()` 从 `partial.content[contentIndex]` 抽出 constant-sized `id` 与 `toolName` 写到 wire(#7953) [E: packages/coding-agent/src/modes/json-event.ts:6][E: packages/coding-agent/src/modes/json-event.ts:7][E: packages/coding-agent/src/modes/json-event.ts:23][E: packages/coding-agent/src/modes/json-event.ts:29][E: packages/ai/src/types.ts:871][E: packages/coding-agent/docs/json.md:205][E: packages/coding-agent/docs/json.md:91]。client 必须用 `message_start` 加后续 delta 自行组装 live partial;`message_end.message` 才是权威终态 [E: packages/coding-agent/docs/json.md:87]。

RPC mode 不是 `--mode json`,但它同样把 `session.subscribe()` 得到的 event 经 `toJsonEvent()` 写到 stdout JSONL;`RpcCommand` 从 stdin 输入,`RpcResponse` 和 events 从 stdout 输出 [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:330][E: packages/coding-agent/src/modes/rpc/rpc-types.ts:20][E: packages/coding-agent/src/modes/rpc/rpc-types.ts:116]. RPC command response 的 `type: "response"` 和 extension UI 子协议不属于 `AgentSessionEvent` catalog;它们由 [surface.modes.rpc-protocol](../surface/modes/rpc-protocol.md) 覆盖 [I].

`AgentSessionEvent` 由 coding-agent 产品层定义:它包含除 core `agent_end` 之外的全部 `AgentEvent`（对 `tool_execution_*` 通过 `WithParentToolCallId` 附加可选 `parentToolCallId?`）,把 `agent_end` 扩展为带 `willRetry: boolean`,并额外加入 `agent_settled`（含 `aborted: boolean`）、queue、compaction、entry、session info、thinking level、agent/summarization retry 和 direct-bash streaming 事件 [E: packages/coding-agent/src/core/agent-session.ts:204] [E: packages/coding-agent/src/core/agent-session.ts:211] [E: packages/coding-agent/src/core/agent-session.ts:218] [E: packages/coding-agent/src/core/agent-session.ts:252]. core `AgentEvent` 的 lifecycle、turn、message、tool execution union 在 agent 包定义,其字段是这些 session events 的基础 [E: packages/agent/src/types.ts:535] [E: packages/agent/src/types.ts:537].

此外,内嵌消息/工具结果 payload 在 `cd9c7cd4bc` 包含三项增量字段:`AssistantMessage.responseModel?`（provider 实际回报的具体模型 id）、`Usage.cost.totalFromProvider?`（`cost.total` 是否直接来自 provider 计费）、以及 `BashToolDetails.fullOutputError?`（完整输出落盘失败时的错误说明）[E: packages/ai/src/types.ts:517] [E: packages/ai/src/types.ts:623] [E: packages/coding-agent/src/core/tools/bash.ts:74].

## 顶层 JSONL record catalog

| JSON `type` | 顶层 shape / 字段 | 何时出现 | 输出面 | 证据 |
| --- | --- | --- | --- | --- |
| `session` | `SessionHeader`: `type`, `version?`, `id`, `timestamp`, `cwd`, `parentSession?` | `--mode json` 开始时若当前 `SessionManager` 有 header,先于 session events 写出一行。 | print json prelude,不是 `AgentSessionEvent`。 | [E: packages/coding-agent/src/core/session-manager.ts:43][E: packages/coding-agent/src/core/session-manager.ts:49][E: packages/coding-agent/src/core/session-manager.ts:1555][E: packages/coding-agent/src/modes/print-mode.ts:128][E: packages/coding-agent/src/modes/print-mode.ts:131] |
| `agent_start` | `{ type: "agent_start" }` | 一次 agent run 开始;prompt run 和 continue run 都会先 emit。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:535][E: packages/agent/src/agent-loop.ts:126][E: packages/agent/src/agent-loop.ts:155] |
| `agent_end` | `{ type: "agent_end"; messages: AgentMessage[]; willRetry: boolean }` | 一次 agent run 结束;core event 携带 `messages`,coding-agent 在转发给 session listeners 时补 `willRetry`。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:537][E: packages/coding-agent/src/core/agent-session.ts:192][E: packages/coding-agent/src/core/agent-session.ts:216][E: packages/coding-agent/src/core/agent-session.ts:1264][E: packages/agent/src/agent-loop.ts:263][E: packages/agent/src/agent-loop.ts:263][E: packages/agent/src/agent-loop.ts:329] |
| `agent_settled` | `{ type: "agent_settled"; aborted: boolean }` | session-level run 完全稳定、不会再自动 retry/compaction/queue continuation 后发出；`aborted` 表示 run 是否因中止结束。 | `AgentSessionEvent` in print json and RPC event stream. | type [E: packages/coding-agent/src/core/agent-session.ts:218]; helper [E: packages/coding-agent/src/core/agent-session.ts:1194]; emit [E: packages/coding-agent/src/core/agent-session.ts:1199] [E: packages/coding-agent/src/core/agent-session.ts:1200] [E: packages/coding-agent/src/core/agent-session.ts:2080] |
| `turn_start` | `{ type: "turn_start" }` | agent run 内一个 assistant turn 开始;首 turn 在 run 启动后发,后续 turn 在内层 loop 继续时发。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:540][E: packages/agent/src/agent-loop.ts:127][E: packages/agent/src/agent-loop.ts:156][E: packages/agent/src/agent-loop.ts:216] |
| `turn_end` | `{ type: "turn_end"; message: AgentMessage; toolResults: ToolResultMessage[] }` | 一个 turn 的 assistant message 与该 turn tool results 完成后发。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:540][E: packages/agent/src/agent-loop.ts:262][E: packages/agent/src/agent-loop.ts:296] |
| `message_start` | `{ type: "message_start"; message: AgentMessage }` | user prompt、queued user message、assistant partial/final message、tool result message 开始时发。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:543][E: packages/agent/src/agent-loop.ts:123][E: packages/agent/src/agent-loop.ts:221][E: packages/agent/src/agent-loop.ts:430][E: packages/agent/src/agent-loop.ts:462][E: packages/agent/src/agent-loop.ts:950] |
| `message_update` | wire: `{ type: "message_update"; usage: Usage; assistantMessageEvent: WithoutPartial<AssistantMessageEvent> }`。内部 `AgentSessionEvent` 仍带 cumulative `message`,但 `toJsonEvent()` 只导出 `usage` 与去掉 `partial` 的 delta。 | assistant provider stream 产生 text/thinking/toolcall incremental event 时发。不再发送 cumulative `message` 或 `partial`。 | `JsonAgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/modes/json-event.ts:6][E: packages/coding-agent/src/modes/json-event.ts:48][E: packages/coding-agent/src/modes/json-event.ts:32][E: packages/coding-agent/src/modes/json-event.ts:36][E: packages/coding-agent/docs/json.md:212] |
| `message_end` | `{ type: "message_end"; message: AgentMessage }` | user message、assistant final message、tool result message 完成时发;coding-agent 在该事件上持久化普通 message/custom message。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:545][E: packages/agent/src/agent-loop.ts:126][E: packages/agent/src/agent-loop.ts:222][E: packages/agent/src/agent-loop.ts:464][E: packages/agent/src/agent-loop.ts:477][E: packages/agent/src/agent-loop.ts:951][E: packages/coding-agent/src/core/agent-session.ts:1270][E: packages/coding-agent/src/core/agent-session.ts:1009] |
| `tool_execution_start` | `{ type: "tool_execution_start"; toolCallId: string; toolName: string; args: any }` | tool call 通过 validation/preflight 前,串行与并行执行路径都会先 emit start。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:548][E: packages/agent/src/agent-loop.ts:552][E: packages/agent/src/agent-loop.ts:556][E: packages/agent/src/agent-loop.ts:603][E: packages/agent/src/agent-loop.ts:607] |
| `tool_execution_update` | `{ type: "tool_execution_update"; toolCallId: string; toolName: string; args: any; partialResult: any; parentToolCallId?: string }` | tool implementation 调用 update callback 时发;`partialResult` 静态类型是 `any`。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:549] [E: packages/agent/src/agent-loop.ts:784] [E: packages/coding-agent/src/core/agent-session.ts:204] |
| `tool_execution_end` | `{ type: "tool_execution_end"; toolCallId: string; toolName: string; result: any; isError: boolean; durationMs?: number; parentToolCallId?: string }` | tool call 被 finalize 后发;`isError` 表示最终 tool result 是否错误,`durationMs` 为单调时钟测量的执行耗时（毫秒）。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/agent/src/types.ts:551] [E: packages/agent/src/agent-loop.ts:924] [E: packages/agent/src/agent-loop.ts:929] [E: packages/coding-agent/src/core/agent-session.ts:204] |
| `bash_execution_update` | `{ type: "bash_execution_update"; id?: string; delta: string }` | direct bash helper 每产生一个 output chunk 就发；RPC `bash` path 把 command correlation id 注入 `options.id`，interactive path 不传 id。final response 即使截断也不影响 chunk stream。 | `AgentSessionEvent` in print json and RPC event stream. | type [E: packages/coding-agent/src/core/agent-session.ts:252]; emit [E: packages/coding-agent/src/core/agent-session.ts:4145] [E: packages/coding-agent/src/core/agent-session.ts:4145]; RPC id [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:579] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:596]; interactive call [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7493] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7501]; docs |
| `queue_update` | `{ type: "queue_update"; steering: readonly string[]; followUp: readonly string[] }` | steering/follow-up 队列入队、队列消息被 agent loop 消费、或 clearQueue 清空队列时发,并携带两个队列的字符串快照。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/core/agent-session.ts:220][E: packages/coding-agent/src/core/agent-session.ts:222][E: packages/coding-agent/src/core/agent-session.ts:1162][E: packages/coding-agent/src/core/agent-session.ts:1245][E: packages/coding-agent/src/core/agent-session.ts:1251][E: packages/coding-agent/src/core/agent-session.ts:2512][E: packages/coding-agent/src/core/agent-session.ts:2527][E: packages/coding-agent/src/core/agent-session.ts:2695] |
| `compaction_start` | `{ type: "compaction_start"; reason: "manual" \| "threshold" \| "overflow" }` | manual compact 或自动 compact 开始时发;`reason` 区分手动、阈值触发和 overflow recovery。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/core/agent-session.ts:224][E: packages/coding-agent/src/core/agent-session.ts:3046][E: packages/coding-agent/src/core/agent-session.ts:3394] |
| `entry_appended` | `{ type: "entry_appended"; entry: SessionEntry }` | 非 message 的 session entry 追加后转发,包括 extension `appendEntry`、extension `appendUsage`、boundary `context_edit`/`compaction`/`custom*` drafts、retry/overflow 省略,以及 cache-warm `usage` entry。普通 `message_end` 持久化不走这个事件。 | `AgentSessionEvent` in print json and RPC event stream. | type [E: packages/coding-agent/src/core/agent-session.ts:225]; extension [E: packages/coding-agent/src/core/agent-session.ts:3686]; appendUsage [E: packages/coding-agent/src/core/agent-session.ts:3689] [E: packages/coding-agent/src/core/agent-session.ts:3691]; boundary [E: packages/coding-agent/src/core/agent-session.ts:1143]; omit [E: packages/coding-agent/src/core/agent-session.ts:1389]; cache warm [E: packages/coding-agent/src/core/agent-session.ts:556] |
| `session_info_changed` | `{ type: "session_info_changed"; name: string \| undefined }` | `setSessionName()` 追加 session info 后发,`name` 来自 `sessionManager.getSessionName()`。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/core/agent-session.ts:226][E: packages/coding-agent/src/core/agent-session.ts:4227][E: packages/coding-agent/src/core/agent-session.ts:4228] |
| `thinking_level_changed` | `{ type: "thinking_level_changed"; level: ThinkingLevel }` | effective thinking level 与 previous level 不同时持久化 change entry 并发事件。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/core/agent-session.ts:227][E: packages/coding-agent/src/core/agent-session.ts:2907][E: packages/coding-agent/src/core/agent-session.ts:2907] |
| `compaction_end` | `{ type: "compaction_end"; reason; result: CompactionResult \| undefined; aborted: boolean; willRetry: boolean; errorMessage?: string }` | manual/auto compaction 结束、取消或失败时发;成功时 `result` 包含 summary、firstKeptEntryId、tokensBefore、estimatedTokensAfter、可选 provider `usage` 和 details。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/core/agent-session.ts:229][E: packages/coding-agent/src/core/agent-session.ts:234][E: packages/coding-agent/src/core/agent-session.ts:3157][E: packages/coding-agent/src/core/agent-session.ts:3170][E: packages/coding-agent/src/core/agent-session.ts:3299][E: packages/coding-agent/src/core/agent-session.ts:3480][E: packages/coding-agent/src/core/agent-session.ts:3497] |
| `auto_retry_start` | `{ type: "auto_retry_start"; attempt: number; maxAttempts: number; delayMs: number; errorMessage: string }` | retryable assistant error 准备自动重试时发,`delayMs` 使用指数退避计算。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/core/agent-session.ts:236][E: packages/coding-agent/src/core/agent-session.ts:4062] |
| `auto_retry_end` | `{ type: "auto_retry_end"; success: boolean; attempt: number; finalError?: string }` | retry 后收到非 error assistant response、最终失败、或 retry sleep 被取消时发。 | `AgentSessionEvent` in print json and RPC event stream. | [E: packages/coding-agent/src/core/agent-session.ts:237][E: packages/coding-agent/src/core/agent-session.ts:1301][E: packages/coding-agent/src/core/agent-session.ts:2164][E: packages/coding-agent/src/core/agent-session.ts:4034] |
| `summarization_retry_scheduled` | `{ type; attempt; maxAttempts; delayMs; errorMessage }` | compaction 或 branch-summary 的 transient stream error 已排入 retry delay；底层 callback 在 sleep 前触发。 | `AgentSessionEvent` in print json and RPC event stream. | type [E: packages/coding-agent/src/core/agent-session.ts:238] [E: packages/coding-agent/src/core/agent-session.ts:243]; emit [E: packages/coding-agent/src/core/agent-session.ts:4010] [E: packages/coding-agent/src/core/agent-session.ts:4010]; retry order [E: packages/ai/src/utils/retry.ts:306] [E: packages/ai/src/utils/retry.ts:311] |
| `summarization_retry_attempt_start` | branch summary 为 `{ type; source: "branchSummary" }`；compaction 再带 `reason` | retry delay 结束、下一次 summarization request 即将开始。 | `AgentSessionEvent` in print json and RPC event stream. | type [E: packages/coding-agent/src/core/agent-session.ts:245] [E: packages/coding-agent/src/core/agent-session.ts:247] [E: packages/coding-agent/src/core/agent-session.ts:249]; emit [E: packages/coding-agent/src/core/agent-session.ts:4019] [E: packages/coding-agent/src/core/agent-session.ts:4019]; retry order [E: packages/ai/src/utils/retry.ts:311] [E: packages/ai/src/utils/retry.ts:320] |
| `summarization_retry_finished` | `{ type: "summarization_retry_finished" }` | summarization retry loop 在成功、terminal failure 或 abort 后完成，用于清理 UI/host retry state；仅在至少安排过一次 retry 后触发。 | `AgentSessionEvent` in print json and RPC event stream. | type [E: packages/coding-agent/src/core/agent-session.ts:251]; emit [E: packages/coding-agent/src/core/agent-session.ts:4024] [E: packages/coding-agent/src/core/agent-session.ts:4024]; terminal callbacks [E: packages/ai/src/utils/retry.ts:287] [E: packages/ai/src/utils/retry.ts:293] [E: packages/ai/src/utils/retry.ts:299] [E: packages/ai/src/utils/retry.ts:313] |
| `extension_error` | `{ type: "extension_error"; extensionPath: string; event: string; error: string }` | RPC `bindExtensions()` 的 `onError` callback 写出的 RPC-only JSON record;它出现在 `docs/rpc.md` 的 Events 表,但不在 `AgentSessionEvent` union 中。 | RPC stdout only,not print json session event. | [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:370][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:371] |

## `message_update.assistantMessageEvent` 嵌套 catalog

`message_update` 的 `assistantMessageEvent` 字段来自 `AssistantMessageEvent` union,这些 nested event 不会作为顶层 JSONL record 单独写出;stdout 里它们被包在 `message_update` 的 payload 里,并且 `toJsonEvent()` 会删掉每个 delta 上的 `partial` [E: packages/coding-agent/src/modes/json-event.ts:4][E: packages/coding-agent/src/modes/json-event.ts:36][I].

| nested `assistantMessageEvent.type` | wire 字段/签名(无 `partial`) | 含义 | 证据 |
| --- | --- | --- | --- |
| `start` | `{ type: "start" }` | provider stream 的 assistant partial 开始事件;agent loop 把它转成顶层 `message_start`,不是顶层 `message_update`。内部类型仍带 `partial`。 | [E: packages/ai/src/types.ts:861] |
| `text_start` | `{ type: "text_start"; contentIndex: number }` | assistant text content block 开始。 | [E: packages/ai/src/types.ts:860] |
| `text_delta` | `{ type: "text_delta"; contentIndex: number; delta: string }` | assistant text delta。 | [E: packages/ai/src/types.ts:860] [E: packages/coding-agent/docs/json.md:81] |
| `text_end` | `{ type: "text_end"; contentIndex: number; content: string }` | assistant text content block 结束。 | [E: packages/ai/src/types.ts:860] |
| `thinking_start` | `{ type: "thinking_start"; contentIndex: number }` | assistant thinking content block 开始。 | [E: packages/ai/src/types.ts:860] |
| `thinking_delta` | `{ type: "thinking_delta"; contentIndex: number; delta: string }` | assistant thinking delta。 | [E: packages/ai/src/types.ts:860] |
| `thinking_end` | `{ type: "thinking_end"; contentIndex: number; content: string }` | assistant thinking content block 结束。 | [E: packages/ai/src/types.ts:860] |
| `toolcall_start` | wire: `{ type: "toolcall_start"; contentIndex: number; id: string; toolName: string }`。内部 `AssistantMessageEvent` 只有 `contentIndex` + `partial`;`toJsonAssistantMessageEvent()` 校验 `partial.content[contentIndex].type === "toolCall"` 后写入 `id`/`toolName`(#7953)。 | assistant tool call content block 开始。JSON/RPC stdout 在去掉 `partial` 的同时带上 constant-sized call id 与 tool name,便于 host 在 `toolcall_delta` 到达前关联调用。regression `#7925` 断言 wire 不含 cumulative snapshot 但含 `id`/`toolName`。 | [E: packages/coding-agent/src/modes/json-event.ts:6] [E: packages/coding-agent/src/modes/json-event.ts:7] [E: packages/coding-agent/src/modes/json-event.ts:23] [E: packages/coding-agent/src/modes/json-event.ts:24] [E: packages/coding-agent/src/modes/json-event.ts:29] [E: packages/ai/src/types.ts:860] [E: packages/coding-agent/docs/json.md:205] [E: packages/coding-agent/docs/json.md:91] [E: packages/coding-agent/test/suite/regressions/7925-toolcall-start-metadata.test.ts:32] |
| `toolcall_delta` | `{ type: "toolcall_delta"; contentIndex: number; delta: string }` | assistant tool call arguments/name 的 streaming delta。 | [E: packages/ai/src/types.ts:860] |
| `toolcall_end` | `{ type: "toolcall_end"; contentIndex: number; toolCall: ToolCall }` | assistant tool call content block 结束,携带最终 `ToolCall`。 | [E: packages/ai/src/types.ts:860] |
| `done` | `{ type: "done"; reason: "stop" \| "length" \| "toolUse" \| "deferred"; message: AssistantMessage }` | provider stream 正常结束;agent loop 取 `response.result()` 后发顶层 `message_end`。 | [E: packages/ai/src/types.ts:860] |
| `error` | `{ type: "error"; reason: "aborted" \| "error"; error: AssistantMessage }` | provider stream 异常/取消结束;agent loop 同样取 final message 后发顶层 `message_end`。 | [E: packages/ai/src/types.ts:876] |

## 跨包关系

[surface.modes.print](../surface/modes/print.md) 说明 `runPrintMode()` 如何进入 text/json 单次模式、绑定 extensions、订阅 session events 并写 raw stdout;本 catalog 只枚举 json/event record 的 payload shape 与来源 [E: packages/coding-agent/src/modes/print-mode.ts:34][E: packages/coding-agent/src/modes/print-mode.ts:85][I].

[surface.modes.rpc-protocol](../surface/modes/rpc-protocol.md) 说明 RPC JSONL framing、command response、extension UI request 和 typed client;本 catalog 只把 RPC 中直接转发的 `AgentSessionEvent` 与 RPC-only `extension_error` 区分出来 [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329][E: packages/coding-agent/src/modes/rpc/rpc-types.ts:116][I].

`reference/agent-events.md` 覆盖可复用 `agent` 包的 `AgentEvent` 静态 union;本节点覆盖 coding-agent 对该 union 的 JSONL surface 化,尤其是 `AgentSessionEvent.agent_end.willRetry` 和 session-owned extra events [E: packages/agent/src/types.ts:535][E: packages/coding-agent/src/core/agent-session.ts:211][I].

retry 事件的归因字段并不对称：`summarization_retry_scheduled` 与 `summarization_retry_finished` 没有 `source` / `reason`；只有 `summarization_retry_attempt_start` 区分 `branchSummary` 与 `compaction`，且 compaction variant 额外带 reason。host 不能仅凭 scheduled/finished 单条 record 判断来源。[E: packages/coding-agent/src/core/agent-session.ts:238] [E: packages/coding-agent/src/core/agent-session.ts:245] [E: packages/coding-agent/src/core/agent-session.ts:247] [E: packages/coding-agent/src/core/agent-session.ts:249] [E: packages/coding-agent/src/core/agent-session.ts:251]

## Sources

- packages/coding-agent/docs/json.md
- packages/coding-agent/docs/rpc.md
- packages/coding-agent/src/modes/json-event.ts
- packages/coding-agent/src/modes/print-mode.ts
- packages/coding-agent/src/modes/rpc/rpc-mode.ts
- packages/coding-agent/src/modes/rpc/rpc-types.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/agent/src/types.ts
- packages/agent/src/agent-loop.ts
- packages/ai/src/types.ts
- packages/ai/src/utils/retry.ts
- packages/coding-agent/test/suite/regressions/7925-toolcall-start-metadata.test.ts

## 相关

- [surface.modes.print](../surface/modes/print.md): print/json 单次模式的启动、session event subscription 和 stdout 写出。
- [surface.modes.rpc-protocol](../surface/modes/rpc-protocol.md): RPC JSONL framing、response/event 区分与 extension UI 子协议。
