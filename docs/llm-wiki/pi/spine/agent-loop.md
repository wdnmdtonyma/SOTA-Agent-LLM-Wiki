---
id: spine.agent-loop
title: agent 回合循环(一次 turn)
kind: flow
tier: T0
pkg: agent
source:
  - packages/agent/src/agent-loop.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/types.ts
  - packages/agent/src/stream-fn.ts
  - packages/agent/src/index.ts
  - packages/agent/package.json
  - packages/agent/CHANGELOG.md
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/agent-session.ts
symbols: [runAgentLoop, runAgentLoopContinue, runLoop, streamAssistantResponse, executeToolCalls, setDefaultStreamFn, getDefaultStreamFn, prepareNextTurn, prepareNextTurnWithContext, finishTurn, prepareRequest, DEFAULT_AGENT_IDENTITY, AgentEvent, Agent]
related: [spine.tool-call-anatomy, spine.provider-stream, spine.compaction-flow, spine.layered-architecture, subsys.agent-core.turn-control, subsys.agent-core.hooks, subsys.agent-core.message-queue, subsys.coding-agent.agent-session, ref.agent.agent-events, subsys.durable.runtime]
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `spine.agent-loop` 说明 `@earendil-works/pi-agent-core` **1.11.0** 如何把一次用户输入或 continuation 变成 provider streaming、assistant message、tool calls、tool results，以及现行 hook `prepareRequest` / `finishTurn` / `prepareNextTurn` / `missingToolError` 如何插入每次请求、工具查找失败与每轮收尾。agent-core 只导出 `Agent`、agent loop、proxy stream 与 types；可复用 durable session 在 `pi-durable`。

## 能回答的问题

- `runAgentLoop` 和 `runAgentLoopContinue` 在进入同一个 `runLoop` 前有什么差别？
- 一次 turn 的 `AgentEvent` 有哪 10 个 variant，哪些事件带 `durationMs`？
- `prepareRequest` / `finishTurn` / `prepareNextTurn` 与 `missingToolError` 各自在何时运行？
- 批次中出现 abort 时，为什么后续未执行的 tool calls 仍然会产生 `"Operation aborted"` error result（`#9986`）？
- assistant message 上的 `thinkingLevel` 与请求 `DEFAULT_AGENT_IDENTITY` 是谁写入的？
- `pi-agent-core`、`pi-coding-agent` 产品会话、`pi-durable` 可复用 session 在 loop 上的边界在哪里？

```mermaid
flowchart TD
 A["Agent.prompt(input)"] --> B["normalizePromptInput -> user AgentMessage[]"]
 B --> C["runAgentLoop(prompts, context snapshot, config)"]
 A2["Agent.continue()"] --> C2["runAgentLoopContinue(context snapshot, config)"]
 C --> D["emit agent_start + turn_start + prompt message events"]
 C2 --> D2["emit agent_start + turn_start"]
 D --> E["runLoop(currentContext, newMessages, config)"]
 D2 --> E
 E --> F{"lastCompletedTurn set?"}
 F -- "yes: another assistant turn will start" --> PNT["prepareNextTurn / prepareNextTurnWithContext"]
 PNT --> STEER2["optional re-poll steering if pending empty"]
 STEER2 --> TS["turn_start"]
 F -- "no: first assistant of this run" --> G
 TS --> G["drain prepared + pending messages into context"]
 G --> PR["prepareRequest including first request"]
 PR --> H["streamAssistantResponse"]
 H --> I["transformContext -> convertToLlm -> normalizeContext -> streamFn (+ identity)"]
 I --> TL["stamp thinkingLevel on final assistant message"]
 TL --> J{"assistant stopReason error/aborted?"}
 J -- "yes" --> FT1["finishTurn then turn_end + agent_end"]
 J -- "no" --> K{"assistant content has toolCall blocks?"}
 K -- "yes" --> L{"stopReason length?"}
 L -- "yes" --> FAIL["failToolCallsFromTruncatedMessage"]
 L -- "no" --> EX["executeToolCalls sequential or parallel (aborted calls get error result)"]
 FAIL --> Q
 EX --> Q["append toolResult messages"]
 K -- "no" --> R
 Q --> R["finishTurn after assistant+tools finalize"]
 R --> TE["turn_end"]
 TE --> STOP{"decision.action end?"}
 STOP -- "yes" --> Z["agent_end"]
 STOP -- "no" --> STEER["poll steering messages"]
 STEER --> MORE{"hasMoreToolCalls OR pending steering?"}
 MORE -- "yes" --> E
 MORE -- "no" --> FU["poll follow-up messages"]
 FU -- "follow-up exists" --> E
 FU -- "empty" --> CONT{"explicitContinuation?"}
 CONT -- "yes: one context-only request" --> E
 CONT -- "no" --> Z
```

## 包边界

`@earendil-works/pi-agent-core` 版本 **1.11.0**，运行依赖为 `pi-ai` 与 `@earendil-works/pi-schema`（参数静态类型改由 `pi-schema` 的 `Static` 推导）。[E: packages/agent/package.json:3] [E: packages/agent/package.json:26] [E: packages/agent/package.json:27] [E: packages/agent/src/types.ts:17] 1.0.0 起删除了旧 experimental harness、sessions/storage、pico3 与 compaction；可复用 durable session 在 `@earendil-works/pi-durable`。[E: packages/agent/CHANGELOG.md:84] 公开入口只导出 `agent.ts`、`agent-loop.ts`、`proxy.ts`、`setDefaultStreamFn` 与 `types.ts`，`exports` 只有 `"."` 与 `"./package.json"`。[E: packages/agent/src/index.ts:1] [E: packages/agent/src/index.ts:2] [E: packages/agent/src/index.ts:3] [E: packages/agent/src/index.ts:4] [E: packages/agent/src/index.ts:5] [E: packages/agent/package.json:9] [E: packages/agent/package.json:13]

`Agent.createContextSnapshot` 只交给 `runLoop` 一份 messages + executable tools 快照；`Agent.createLoopConfig` 注入 model、stream options、hooks（含 `missingToolError`）、queues 与 tool execution mode。[E: packages/agent/src/agent.ts:474] [E: packages/agent/src/agent.ts:476] [E: packages/agent/src/agent.ts:481] [E: packages/agent/src/agent.ts:485] [E: packages/agent/src/agent.ts:494] [E: packages/agent/src/agent.ts:497] [E: packages/agent/src/agent.ts:498] [E: packages/agent/src/agent.ts:499] [E: packages/agent/src/agent.ts:519] `pi-coding-agent` 通过全局 stream seam 与 `AgentSession` 装配产品会话（`SessionManager` JSONL 投影、threshold compaction）。[E: packages/agent/src/stream-fn.ts:11] [E: packages/coding-agent/src/core/sdk.ts:47] [E: packages/coding-agent/src/core/agent-session.ts:909] [E: packages/coding-agent/src/core/agent-session.ts:1020]

## 端到端步骤

1. `Agent.prompt@packages/agent/src/agent.ts` 是新 prompt 的有状态入口：拒绝并发 active run，把字符串或消息归一成 `AgentMessage[]`，再调用 `runPromptMessages` → `runAgentLoop`。[E: packages/agent/src/agent.ts:387] [E: packages/agent/src/agent.ts:394] [E: packages/agent/src/agent.ts:446] [E: packages/agent/src/agent.ts:453] [E: packages/agent/src/agent.ts:454] [E: packages/agent/src/agent.ts:455] [E: packages/agent/src/agent.ts:457]
2. `Agent.continue@packages/agent/src/agent.ts` 在最后一条消息是 assistant 时优先将 steering 或 follow-up 作为新 prompt 跑；否则走 `runContinuation` → `runAgentLoopContinue`。[E: packages/agent/src/agent.ts:398] [E: packages/agent/src/agent.ts:403] [E: packages/agent/src/agent.ts:411] [E: packages/agent/src/agent.ts:417] [E: packages/agent/src/agent.ts:424] [E: packages/agent/src/agent.ts:462] [E: packages/agent/src/agent.ts:465]
3. `runAgentLoop@packages/agent/src/agent-loop.ts` 先用 `declareToolChanges` 把 prompts 转成 `initialMessages`，放进 `newMessages` 和 `currentContext.messages`，发 `agent_start`、`turn_start` 和每条 initial message 事件；`runAgentLoopContinue` 要求 context 非空且末条不是 assistant，以空 `newMessages` 进入 `runLoop`。[E: packages/agent/src/agent-loop.ts:111] [E: packages/agent/src/agent-loop.ts:119] [E: packages/agent/src/agent-loop.ts:120] [E: packages/agent/src/agent-loop.ts:126] [E: packages/agent/src/agent-loop.ts:127] [E: packages/agent/src/agent-loop.ts:128] [E: packages/agent/src/agent-loop.ts:137] [E: packages/agent/src/agent-loop.ts:144] [E: packages/agent/src/agent-loop.ts:148] [E: packages/agent/src/agent-loop.ts:152] [E: packages/agent/src/agent-loop.ts:158]
4. `runLoop@packages/agent/src/agent-loop.ts` 采用外层 follow-up 循环 + 内层 turn 循环：开始时 poll steering queue；`lastCompletedTurn` 已设置且还会继续时运行 `prepareNextTurn` 并可选重查 steering 后发 `turn_start`；pending 或 prepared messages 经 `declareToolChanges` 追加到 context 与 `newMessages`。[E: packages/agent/src/agent-loop.ts:172] [E: packages/agent/src/agent-loop.ts:185] [E: packages/agent/src/agent-loop.ts:188] [E: packages/agent/src/agent-loop.ts:192] [E: packages/agent/src/agent-loop.ts:194] [E: packages/agent/src/agent-loop.ts:195] [E: packages/agent/src/agent-loop.ts:198] [E: packages/agent/src/agent-loop.ts:213] [E: packages/agent/src/agent-loop.ts:216] [E: packages/agent/src/agent-loop.ts:220] [E: packages/agent/src/agent-loop.ts:223] [E: packages/agent/src/agent-loop.ts:224]
5. 每次 provider 请求前（含首次）调用 `prepareRequest`（可替换 `context` / `model` / `thinkingLevel`）。`shouldStopAfterTurn` 已在旧版删除，停轮用 `finishTurn` 返回 `{ action: "end" }`。[E: packages/agent/src/agent-loop.ts:228] [E: packages/agent/src/agent-loop.ts:236] [E: packages/agent/src/types.ts:186] [E: packages/agent/src/types.ts:264] [E: packages/agent/src/types.ts:271] [E: packages/agent/CHANGELOG.md:103] [E: packages/agent/CHANGELOG.md:121] `streamAssistantResponse` 执行 `transformContext` → `convertToLlm` → `normalizeContext({ messages: llmMessages })`，解析 API key，并用 `mergeClientIdentity(DEFAULT_AGENT_IDENTITY, config.identity)` 合并默认身份（`{ attribution: PI_ATTRIBUTION, client: "pi-agent-core" }`）后调用 `streamFunction`。[E: packages/agent/src/agent-loop.ts:41] [E: packages/agent/src/agent-loop.ts:398] [E: packages/agent/src/agent-loop.ts:400] [E: packages/agent/src/agent-loop.ts:404] [E: packages/agent/src/agent-loop.ts:406] [E: packages/agent/src/agent-loop.ts:409] [E: packages/agent/src/agent-loop.ts:412] [E: packages/agent/src/agent-loop.ts:415] 未传 `streamFn` 时走 `getDefaultStreamFn()`。[E: packages/agent/src/agent-loop.ts:133] [E: packages/agent/src/agent-loop.ts:158] [E: packages/agent/src/agent.ts:248] [E: packages/coding-agent/src/core/sdk.ts:47]
6. provider stream 事件通过 `partialMessage = event.partial` 并重新写入 `context.messages[context.messages.length - 1] = partialMessage` 逐事件更新当前 assistant message，收尾时通过 `Object.assign(await response.result(), { thinkingLevel: config.reasoning ?? "off" })` 把本轮 requested reasoning 写入最终 assistant message。[E: packages/agent/src/agent-loop.ts:419] [E: packages/agent/src/agent-loop.ts:424] [E: packages/agent/src/agent-loop.ts:427] [E: packages/agent/src/agent-loop.ts:428] [E: packages/agent/src/agent-loop.ts:430] [E: packages/agent/src/agent-loop.ts:442] [E: packages/agent/src/agent-loop.ts:443] [E: packages/agent/src/agent-loop.ts:444] [E: packages/agent/src/agent-loop.ts:445] [E: packages/agent/src/agent-loop.ts:453] [E: packages/agent/src/agent-loop.ts:455] [E: packages/agent/src/agent-loop.ts:464] [E: packages/agent/CHANGELOG.md:95]
7. `stopReason` 为 `"error"` 或 `"aborted"` 时走 hard exit：不执行工具，仍调 `finishTurn`（忽略其返回值），发 `turn_end` + `agent_end` 后返回。[E: packages/agent/src/agent-loop.ts:251] [E: packages/agent/src/agent-loop.ts:254] [E: packages/agent/src/agent-loop.ts:261] [E: packages/agent/src/agent-loop.ts:262] [E: packages/agent/src/agent-loop.ts:263] [E: packages/agent/src/agent-loop.ts:264] [E: packages/agent/CHANGELOG.md:122]
8. 正常 assistant message 筛出 `toolCall` blocks；`stopReason === "length"` 时整批走 `failToolCallsFromTruncatedMessage`，否则走 `executeToolCalls`。[E: packages/agent/src/agent-loop.ts:268] [E: packages/agent/src/agent-loop.ts:276] [E: packages/agent/src/agent-loop.ts:277] [E: packages/agent/src/agent-loop.ts:278] [E: packages/agent/src/agent-loop.ts:279] [E: packages/agent/src/agent-loop.ts:283] 若 `config.toolExecution === "sequential"` 或本批**被调用**的任一工具（`toolCalls.some(...)`）声明了 `executionMode === "sequential"` 则整批串行，否则并行（`Agent` 默认 `"parallel"`）。[E: packages/agent/src/agent-loop.ts:526] [E: packages/agent/src/agent-loop.ts:527] [E: packages/agent/src/agent-loop.ts:529] [E: packages/agent/src/agent.ts:266]
9. `prepareToolCall` **最先检查 `signal?.aborted`**（`#9986`）：一旦 abort 就跳过查找和 hooks 并返回 `"Operation aborted"` error result；sequential 与 parallel 循环都不再提前 `break`，因此被 abort 跳过的所有 tool call 都会写入对应的 toolResult。[E: packages/agent/src/agent-loop.ts:718] [E: packages/agent/src/agent-loop.ts:540] [E: packages/agent/src/agent-loop.ts:592] 工具不在 `tools` 中时，错误文案优先取 `config.missingToolError?.(toolCall)`，否则回退 `Tool <name> not found`（不触发 hooks）。[E: packages/agent/src/agent-loop.ts:729] [E: packages/agent/src/types.ts:348]
10. sequential（`:552`）按源顺序逐个 prepare → execute → finalize → emit；parallel（`:602`）先按源顺序串行 prepare，再用 `Promise.all` 并发执行 `execute()`，最后按 `orderedFinalizedCalls` 顺序发射 `ToolResultMessage`。[E: packages/agent/src/agent-loop.ts:552] [E: packages/agent/src/agent-loop.ts:602] [E: packages/agent/src/agent-loop.ts:646] [E: packages/agent/src/agent-loop.ts:650] `executePreparedToolCall` 用单调时钟记录 `durationMs`，并通过 `afterToolCall` 可覆写 `content` / `details` / `structuredContent` / `usage` / `terminate` / `isError`（替换 `content` 且未提供新 `structuredContent` 时删除旧 `structuredContent`，否则保留或覆写）；`durationMs` 随 `tool_execution_end` 与 `ToolResultMessage` 发出（工具未实际执行时省略）。[E: packages/agent/src/agent-loop.ts:835] [E: packages/agent/src/agent-loop.ts:844] [E: packages/agent/src/agent-loop.ts:846] [E: packages/agent/src/agent-loop.ts:873] [E: packages/agent/src/agent-loop.ts:888] [E: packages/agent/src/agent-loop.ts:889] [E: packages/agent/src/agent-loop.ts:897] [E: packages/agent/src/agent-loop.ts:898] [E: packages/agent/src/agent-loop.ts:899] [E: packages/agent/src/agent-loop.ts:929] [E: packages/agent/src/agent-loop.ts:944]
11. `shouldTerminateToolBatch` 在整批非空且全部 `result.terminate === true` 时返回 true，令 `hasMoreToolCalls = false`。[E: packages/agent/src/agent-loop.ts:281] [E: packages/agent/src/agent-loop.ts:690] [E: packages/agent/src/agent-loop.ts:691]
12. `finishTurn` 在本轮 assistant 与全部 toolResult finalize 后、`turn_end` 前调用，决策在 `turn_end` 后生效：`{ action: "end" }` 直接发 `agent_end` 退出；`{ action: "continue" }` 确保至少再发一次 provider 请求（若 tool results、steering 或 follow-up 已会触发则不额外加轮，否则置 `explicitContinuation` 跑一次 context-only turn）。[E: packages/agent/src/agent-loop.ts:289] [E: packages/agent/src/agent-loop.ts:295] [E: packages/agent/src/agent-loop.ts:296] [E: packages/agent/src/agent-loop.ts:298] [E: packages/agent/src/agent-loop.ts:299] [E: packages/agent/src/agent-loop.ts:303] [E: packages/agent/src/agent-loop.ts:305] [E: packages/agent/src/agent-loop.ts:311] [E: packages/agent/src/agent-loop.ts:320] [E: packages/agent/src/types.ts:147] [E: packages/agent/src/types.ts:155]
13. `Agent.createLoopConfig` 把 `prepareNextTurnWithContext` 优先于无 context 的 `prepareNextTurn` 注入 `AgentLoopConfig`；coding-agent `AgentSession` 把 `SessionManager.buildSessionProjection()` 挂在 `prepareRequest`，把 `_compactBeforeNextAssistantResponse` 挂在 `prepareNextTurnWithContext`，因此 threshold auto-compaction 插入在 tool 执行与下一轮模型请求之间。[E: packages/agent/src/agent.ts:501] [E: packages/agent/src/agent.ts:503] [E: packages/agent/src/agent.ts:504] [E: packages/coding-agent/src/core/agent-session.ts:903] [E: packages/coding-agent/src/core/agent-session.ts:909] [E: packages/coding-agent/src/core/agent-session.ts:1020] [E: packages/coding-agent/src/core/agent-session.ts:1021]

## 关键决策点

### AgentEvent 10 个 variant

`AgentEvent` 是 `types.ts` 中的 10-arm discriminated union：`agent_start`、`agent_end`、`turn_start`、`turn_end`、`message_start`、`message_update`、`message_end`、`tool_execution_start`、`tool_execution_update`、`tool_execution_end`（新增可选 `durationMs?: number`）。[E: packages/agent/src/types.ts:535] [E: packages/agent/src/types.ts:537] [E: packages/agent/src/types.ts:551] [E: packages/agent/src/types.ts:557] `Agent.processEvents` 把状态变化归约进 `_state`（`message_end` 时 push 到 `_state.messages`）后同步通知订阅者。[E: packages/agent/src/agent.ts:581] [E: packages/agent/src/agent.ts:593]

### Mid-batch abort 保证 transcript 完整性

早期在 `executeToolCallsSequential` / `executeToolCallsParallel` 中 `signal?.aborted` 会直接 `break`，留下没有 toolResult 的 dangling toolCall。现改为不在循环里 `break`，由 `prepareToolCall` 在最前面返回 `"Operation aborted"` error result，确保每个 tool call 都有对应结果。[E: packages/agent/src/agent-loop.ts:718]

### `missingToolError` 扩展点

`AgentLoopConfig.missingToolError`（也挂在 `Agent` 与 `runToolCall()` 选项上）让宿主在模型直接调用未注入当前 turn 的工具时返回更有指引性的错误（例如 coding-agent 的 `ToolDefinition.directCallError` 提示经 `codemode` 调用）。[E: packages/agent/src/types.ts:348] [E: packages/agent/src/agent.ts:218] [E: packages/agent/src/agent-loop.ts:684] [E: packages/agent/src/agent-loop.ts:729]

### `DEFAULT_AGENT_IDENTITY` 与 `thinkingLevel`

每次请求经 `mergeClientIdentity(DEFAULT_AGENT_IDENTITY, config.identity)` 写入默认身份；每次 assistant response 结束时写入 `thinkingLevel: config.reasoning ?? "off"`（`state.thinkingLevel === "off"` 在 `createLoopConfig` 中编码为 `reasoning: undefined`）。[E: packages/agent/src/agent-loop.ts:41] [E: packages/agent/src/agent-loop.ts:415] [E: packages/agent/src/agent-loop.ts:419] [E: packages/agent/src/agent.ts:485]

### stream function 默认值是 host 安装的全局 seam

`setDefaultStreamFn()` 写入 module-global fallback；`getDefaultStreamFn()` 未安装时抛错。coding-agent SDK 在模块顶层安装 `streamSimple`，使 agent-core 不耦合 provider compatibility layer。[E: packages/agent/src/stream-fn.ts:11] [E: packages/agent/src/stream-fn.ts:15] [E: packages/agent/src/stream-fn.ts:17] [E: packages/coding-agent/src/core/sdk.ts:47]

## 跨包关系

- `spine.provider-stream`：从 `streamAssistantResponse` 产出的 `TranscriptContext` 进入 `pi-ai` provider dispatch 与 wire API。
- `spine.tool-call-anatomy`：工具 schema、`missingToolError` ↔ `directCallError`、`prepareToolCall`、`executePreparedToolCall`、`durationMs` 与 nested calls。
- `spine.compaction-flow`：compaction 不在 agent-core，而是由 `AgentSession` 挂在 `prepareNextTurnWithContext`。
- `subsys.agent-core.turn-control` / `subsys.agent-core.hooks` / `subsys.agent-core.message-queue`：细化 `runLoop` 调度、hooks 合同与 `peekQueuedMessages()` / queue drain。
- `subsys.durable.runtime`：可复用 durable session 在 `pi-durable`，不是 agent-core loop。

## Sources

- packages/agent/src/agent-loop.ts
- packages/agent/src/agent.ts
- packages/agent/src/types.ts
- packages/agent/src/stream-fn.ts
- packages/agent/src/index.ts
- packages/agent/package.json
- packages/agent/CHANGELOG.md
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/agent-session.ts

## 相关

- [spine.tool-call-anatomy](tool-call-anatomy.md)
- [spine.provider-stream](provider-stream.md)
- [spine.compaction-flow](compaction-flow.md)
- [spine.layered-architecture](layered-architecture.md)
- [subsys.agent-core.turn-control](../subsystems/agent-core/turn-control.md)
- [subsys.agent-core.hooks](../subsystems/agent-core/hooks.md)
- [subsys.agent-core.message-queue](../subsystems/agent-core/message-queue.md)
- [subsys.coding-agent.agent-session](../subsystems/coding-agent/agent-session.md)
- [ref.agent.agent-events](../reference/agent-events.md)
- [subsys.durable.runtime](../subsystems/durable/runtime.md)
