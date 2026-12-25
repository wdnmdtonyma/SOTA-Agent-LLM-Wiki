---
id: spine.tool-call-anatomy
title: 工具调用解剖
kind: flow
tier: T0
pkg: agent
source:
  - packages/agent/src/agent-loop.ts
  - packages/agent/src/types.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/core/tools/edit.ts
  - packages/coding-agent/src/core/tools/write.ts
  - packages/coding-agent/src/core/tools/powershell.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/extensions/wrapper.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/nested-tool-calls.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/extensions/codemode/tool.ts
  - packages/coding-agent/src/extensions/mcp/tools.ts
  - packages/coding-agent/test/builtin-tool-strict-mode.test.ts
  - packages/ai/src/types.ts
symbols:
  - executeToolCalls
  - prepareToolCall
  - executePreparedToolCall
  - runToolCall
  - NestedToolCallRunner
  - wrapToolDefinition
  - TypeBoxAgentTool
  - AgentTool
  - AgentToolParams
  - ToolDefinition
related:
  - spine.agent-loop
  - subsys.agent-core.tool-invocation
  - subsys.coding-agent.agent-session
  - subsys.coding-agent.tool-wrapper
  - surface.tools.bash
  - subsys.durable.harness
  - subsys.ai.constrained-sampling
  - subsys.schema.validator
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 工具调用在 Pi 里分两层：`pi-agent-core` 把 assistant `toolCall` 变成 `toolResult`（abort 检查 / lookup / `missingToolError` / `prepareArguments` / validate / `beforeToolCall` / execute / `afterToolCall`），`pi-coding-agent` 把产品 `ToolDefinition`（含 `reachesTools`、`directCallError`）经 `wrapToolDefinition` 装成 `AgentTool`。模型可见参数为 `JsonObject`；`AgentTool` 的静态参数类型现由 `@earendil-works/pi-schema` 的 `AgentToolParams<TParameters>` 推导。会话内 `ctx.executeTool()` 走 `runToolCall` 但不进独立 transcript。可复用 durable `Harness` 的工具不走这条 `ToolDefinition` 路径，见 [subsys.durable.harness](../subsystems/durable/harness.md)。

## 能回答的问题

- 模型产出的 `toolCall` 怎样变成 `toolResult` message，`stopReason === "length"` 或批次中途 abort 时如何处理？
- `AgentTool`（`pi-schema` 类型）与 `ToolDefinition`（TypeBox + `TypeBoxAgentTool`）的边界在哪里？
- `missingToolError` 与 `ToolDefinition.directCallError`、`reachesTools` 分别解决什么问题？
- `durationMs` 在哪里测量，哪些路径会带上它？
- `ctx.executeTool()` 的 nested call 如何复用 pipeline，却不进入模型可见 transcript？
- coding-agent 内置 8 工具、coding / read-only preset、默认激活集与 strict-prefer sampling 如何配置？

```mermaid
flowchart TD
  A["AssistantMessage content: toolCall[]"] --> L{"stopReason == length?"}
  L -->|yes| FAIL["failToolCallsFromTruncatedMessage"]
  L -->|no| B["agent-core executeToolCalls"]
  B --> C{"config.toolExecution == sequential<br/>or any AgentTool.executionMode == sequential?"}
  C -->|yes| D["executeToolCallsSequential (no break on abort)"]
  C -->|no| E["executeToolCallsParallel (no break on abort)"]
  D --> P["prepareToolCall: abort first, find/missingToolError, prepareArguments, validate, beforeToolCall"]
  E --> P
  P -->|aborted / unknown / invalid / blocked| G["Immediate AgentToolResult error"]
  P -->|prepared| H["executePreparedToolCall: AgentTool.execute + monotonic durationMs"]
  H --> I["tool_execution_update from onUpdate"]
  H --> J["finalizeExecutedToolCall: afterToolCall"]
  G --> K["tool_execution_end (+ durationMs if executed)"]
  J --> K
  FAIL --> R
  K --> R["createToolResultMessage (+ durationMs if executed)"]
  R --> M["ToolResultMessage appended before next turn"]
  N["coding-agent ToolDefinition (+ directCallError, reachesTools)"] --> O["wrapToolDefinition / wrapRegisteredTools"]
  O --> Q["AgentTool in AgentContext.tools"]
  Q --> B
  H -.->|"ctx.executeTool()"| NT["NestedToolCallRunner + runToolCall"]
  NT --> NC["parentToolCallId events; nestedCalls on parent result"]
```

## 端到端步骤

1. `streamAssistantResponse` 把 `AgentMessage[]` 经 `convertToLlm` 与 `normalizeContext({ messages })` 交给 provider；`declareToolChanges` 在请求前把 transcript 已声明集合与 `context.tools` 的差值写成 `toolsAdded` / `toolsRemoved`。[E: packages/agent/src/agent-loop.ts:406] [E: packages/agent/src/agent-loop.ts:342] [E: packages/agent/src/agent-loop.ts:360] [E: packages/agent/src/types.ts:521] [E: packages/agent/src/types.ts:525]
2. 主循环筛 `message.content` 的 `toolCall`。`stopReason === "length"` 时整批走 `failToolCallsFromTruncatedMessage`（返回 `terminate: false`），否则走 `executeToolCalls`。[E: packages/agent/src/agent-loop.ts:268] [E: packages/agent/src/agent-loop.ts:276] [E: packages/agent/src/agent-loop.ts:277] [E: packages/agent/src/agent-loop.ts:278] [E: packages/agent/src/agent-loop.ts:279] [E: packages/agent/src/agent-loop.ts:488] [E: packages/agent/src/agent-loop.ts:512]
3. 每个 finalized result 追加到 `currentContext.messages` 与 `newMessages`；`hasMoreToolCalls = !executedToolBatch.terminate`。[E: packages/agent/src/agent-loop.ts:280] [E: packages/agent/src/agent-loop.ts:281] [E: packages/agent/src/agent-loop.ts:283]
4. `executeToolCalls` 在全局 `config.toolExecution === "sequential"` 或任一目标工具 `executionMode === "sequential"` 时整批串行，否则并行。[E: packages/agent/src/agent-loop.ts:518] [E: packages/agent/src/agent-loop.ts:527] [E: packages/agent/src/agent-loop.ts:529] [E: packages/agent/src/types.ts:317]
5. Sequential 与 Parallel 都不再因 `signal?.aborted` 提前 `break`（`#9986`）：Sequential 逐个 prepare → execute → finalize → emit；Parallel 先按源顺序串行 prepare，再把 prepared 项放进 `Promise.all` 并发执行，最后按 `orderedFinalizedCalls` 顺序发射 `ToolResultMessage`。[E: packages/agent/src/agent-loop.ts:540] [E: packages/agent/src/agent-loop.ts:592] [E: packages/agent/src/agent-loop.ts:623] [E: packages/agent/src/agent-loop.ts:646] [E: packages/agent/src/agent-loop.ts:650]
6. `prepareToolCall` **最先**检查 `signal?.aborted`，若已 abort 立即返回 `"Operation aborted"` 且跳过查找与 hooks；再按 `toolCall.name` 查找工具，缺失时用 `config.missingToolError?.(toolCall)` 或默认 `Tool <name> not found`（不运行 hooks）；随后执行 `prepareArguments`、`validateToolArguments`、`beforeToolCall`（含 `{ block: true, reason?, terminate? }`）。[E: packages/agent/src/agent-loop.ts:708] [E: packages/agent/src/agent-loop.ts:718] [E: packages/agent/src/agent-loop.ts:729] [E: packages/agent/src/agent-loop.ts:694] [E: packages/agent/src/agent-loop.ts:698] [E: packages/agent/src/agent-loop.ts:747] [E: packages/agent/src/types.ts:66] [E: packages/agent/src/types.ts:73] [E: packages/agent/src/types.ts:326] [E: packages/agent/src/types.ts:348]
7. `executePreparedToolCall` 用单调时钟计时，调用 `prepared.tool.execute(toolCallId, params, signal, onUpdate)`；`onUpdate` 在 `acceptingUpdates` 为 true 时入队 `tool_execution_update`，返回或抛错后关闭更新、等完所有 update 并记录 `durationMs`。[E: packages/agent/src/agent-loop.ts:824] [E: packages/agent/src/agent-loop.ts:830] [E: packages/agent/src/agent-loop.ts:835] [E: packages/agent/src/agent-loop.ts:838] [E: packages/agent/src/agent-loop.ts:839] [E: packages/agent/src/agent-loop.ts:844] [E: packages/agent/src/agent-loop.ts:845] [E: packages/agent/src/agent-loop.ts:846] [E: packages/agent/src/agent-loop.ts:848] [E: packages/agent/src/agent-loop.ts:853]
8. `finalizeExecutedToolCall` 运行 `afterToolCall`，可覆写 `content`、`details`、`usage`、`terminate`、`isError`（提供 `content` 而不提供 `structuredContent` 时清掉旧 `structuredContent`），并透传 `durationMs`。[E: packages/agent/src/agent-loop.ts:862] [E: packages/agent/src/agent-loop.ts:873] [E: packages/agent/src/agent-loop.ts:888] [E: packages/agent/src/agent-loop.ts:892] [E: packages/agent/src/agent-loop.ts:893] [E: packages/agent/src/agent-loop.ts:894] [E: packages/agent/src/agent-loop.ts:895] [E: packages/agent/src/agent-loop.ts:899] [E: packages/agent/src/agent-loop.ts:911]
9. `emitToolExecutionEnd` 与 `createToolResultMessage` 在 `durationMs !== undefined` 时附带 `durationMs`；`createToolResultMessage` 把 `content` 缺省归一为 `[]`，不拷贝 `structuredContent` 也不填 `nestedCalls`。[E: packages/agent/src/agent-loop.ts:929] [E: packages/agent/src/agent-loop.ts:933] [E: packages/agent/src/agent-loop.ts:935] [E: packages/agent/src/agent-loop.ts:940] [E: packages/agent/src/agent-loop.ts:941] [E: packages/agent/src/agent-loop.ts:943] [E: packages/agent/src/agent-loop.ts:944]
10. `shouldTerminateToolBatch` 在批次非空且每个 finalized `result.terminate === true` 时返回 true；truncated-length 失败批次固定 `terminate: false`。[E: packages/agent/src/agent-loop.ts:690] [E: packages/agent/src/agent-loop.ts:691] [E: packages/agent/src/agent-loop.ts:512]

## `AgentTool` 是 agent-core 的运行时合约

provider 消息里的 `ToolCall.arguments` 为 `JsonObject`（`JsonValue` 为 `null | boolean | number | string | readonly JsonValue[] | JsonObject`）；`AgentToolCall` 从 `AssistantMessage.content` 抽取 `type === "toolCall"`。[E: packages/ai/src/types.ts:470] [E: packages/ai/src/types.ts:474] [E: packages/ai/src/types.ts:523] [E: packages/ai/src/types.ts:524] [E: packages/agent/src/types.ts:58]

`AgentTool` 扩展 provider-facing `Tool`（`name` / `description` / `parameters` / 可选 `constrainedSampling`），参数类型改为 `AgentToolParams<TParameters>`（基于 `@earendil-works/pi-schema` 的 `Static<TParameters>`），`outputSchema` 为 `object`，并带 `label`、`prepareArguments`、`execute`（四参）、可选 `replay` 与 `executionMode`。[E: packages/ai/src/types.ts:808] [E: packages/ai/src/types.ts:812] [E: packages/agent/src/types.ts:476] [E: packages/agent/src/types.ts:485] [E: packages/agent/src/types.ts:492] [E: packages/agent/src/types.ts:497] [E: packages/agent/src/types.ts:502] [E: packages/agent/src/types.ts:509] [E: packages/agent/src/types.ts:517]

`AgentToolResult` 含 `content`、`details`、可选 `structuredContent`、`usage`、`isError`、`terminate`；`AgentToolCallOutcome` 新增可选 `durationMs?: number`（仅实际执行 `execute()` 时存在）。[E: packages/agent/src/types.ts:431] [E: packages/agent/src/types.ts:440] [E: packages/agent/src/types.ts:442] [E: packages/agent/src/types.ts:447] [E: packages/agent/src/types.ts:452] [E: packages/agent/src/types.ts:456] [E: packages/agent/src/types.ts:461] `ToolResultMessage.nestedCalls` 由宿主层填充。[E: packages/ai/src/types.ts:666] [E: packages/ai/src/types.ts:682]

## `ToolDefinition` 是 coding-agent 的产品装配合约

`ToolDefinition` 在 LLM-facing 字段外携带 `promptSnippet`、`promptGuidelines`、`renderShell`、`renderCall` / `renderResult`、`exposure`、`namespace`、`annotations`、`defaultActive`、`prepareLoadout`，以及 1.2.0 / 1.11.0 新增的 **`reachesTools`** 与 **`directCallError`**，以及接收第五参 `ExtensionToolContext` 的 `execute`。[E: packages/coding-agent/src/core/extensions/types.ts:623] [E: packages/coding-agent/src/core/extensions/types.ts:631] [E: packages/coding-agent/src/core/extensions/types.ts:633] [E: packages/coding-agent/src/core/extensions/types.ts:639] [E: packages/coding-agent/src/core/extensions/types.ts:653] [E: packages/coding-agent/src/core/extensions/types.ts:656] [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:670] [E: packages/coding-agent/src/core/extensions/types.ts:677] [E: packages/coding-agent/src/core/extensions/types.ts:684] [E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/extensions/types.ts:705] [E: packages/coding-agent/src/core/extensions/types.ts:714] [E: packages/coding-agent/src/core/extensions/types.ts:717]

- **`reachesTools(input)`**：返回 `"all"` 或可能命中的工具/命名空间关键词列表，让 MCP 等延迟注册扩展在 `tool_call` handler 里先等待目标 server；`codemode` 自己等待 pending namespaces，故返回 `[]`。[E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/agent-session.ts:1663] [E: packages/coding-agent/src/extensions/codemode/tool.ts:271]
- **`directCallError(toolName, loadout)`**：当模型直接调用当前 turn 未声明的工具时，`AgentSession` 通过 `this.agent.missingToolError` 询问 active 工具；`codemode` 会提示改用 `await tools.<name>(args)`（对已在 `loadout.declared` 里的工具返回 `undefined`）。[E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/core/agent-session.ts:759] [E: packages/coding-agent/src/extensions/codemode/tool.ts:249] [E: packages/coding-agent/src/extensions/codemode/tool.ts:268]

`ExtensionToolContext` 在 `ExtensionContext` 上增加 `tools` 与 `executeTool(name, args, options?)`。[E: packages/coding-agent/src/core/extensions/types.ts:414] [E: packages/coding-agent/src/core/extensions/types.ts:425]

## `wrapToolDefinition` 与 `TypeBoxAgentTool`

因 `pi-agent-core` 改为经 `pi-schema` 推导参数类型，`coding-agent` 在 `tool-definition-wrapper.ts` 定义了 **`TypeBoxAgentTool<TParams, TDetails>`** 以保持内置工具工厂的 TypeBox `Static<TParams>` 类型体验。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:10]

`wrapToolDefinition` 拷贝 `name`、`label`、`description`、`parameters`、`outputSchema`、`constrainedSampling`、`prepareArguments`、`executionMode` 到 `AgentTool`，不拷贝 `promptSnippet`、renderers、`exposure`、`replay`、`reachesTools` 或 `directCallError`；`execute` 通过 `ctx ?? ctxFactory?.(toolCallId, signal)` 注入第五参。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:36] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:37] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:38] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:41] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:46] `wrapRegisteredTool` 把 `runner.createToolContext(toolCallId, signal)` 作为 `ctxFactory`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:17] [E: packages/coding-agent/src/core/extensions/wrapper.ts:19] [E: packages/coding-agent/src/core/extensions/wrapper.ts:27]

反向 adapter `createToolDefinitionFromAgentTool` 保留 `outputSchema` / `constrainedSampling` / `prepareArguments` / `executionMode`，供 `baseToolsOverride` 合成 `ToolDefinition`。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:65] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:71] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:72] [E: packages/coding-agent/src/core/agent-session.ts:3894] [E: packages/coding-agent/src/core/agent-session.ts:3898]

## 内置八工具与 coding / read-only preset

`ToolName = "read" | "bash" | "powershell" | "edit" | "write" | "grep" | "find" | "ls"`，`allToolNames` 为同一组 8 个名字。[E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:96] `createAllToolDefinitions` 含 `powershell`；`createCodingToolDefinitions`（`read` / `bash` / `edit` / `write`）与 `createReadOnlyToolDefinitions`（`read` / `grep` / `find` / `ls`）均不含 `powershell`。[E: packages/coding-agent/src/core/tools/index.ts:164] [E: packages/coding-agent/src/core/tools/index.ts:173] [E: packages/coding-agent/src/core/tools/index.ts:182] [E: packages/coding-agent/src/core/tools/index.ts:186]

`AgentSession._buildRuntime` 默认调用 `createAllToolDefinitions`，默认 active tools 为 `read`、`bash`、`edit`、`write`；`_refreshToolRegistry` 合并内置、扩展与 SDK custom tools 并用 `wrapRegisteredTools` 封装；`ctx.executeTool()` 的 callable 集合为 active `direct` 工具加上所有已注册 `codemode` / `deferred` 工具。[E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3930] [E: packages/coding-agent/src/core/agent-session.ts:3932] [E: packages/coding-agent/src/core/agent-session.ts:3775] [E: packages/coding-agent/src/core/agent-session.ts:3827] [E: packages/coding-agent/src/core/agent-session.ts:3828] [E: packages/coding-agent/src/core/agent-session.ts:1726]

## Nested 调用：`runToolCall` 与 `NestedToolCallRunner`

`runToolCall` 跑单次 tool pipeline（abort 检查、lookup/`missingToolError`、`prepareArguments`、validation、`beforeToolCall`、execute、`afterToolCall`），不发射事件也不追加 transcript。[E: packages/agent/src/agent-loop.ts:814] [E: packages/agent/src/agent-loop.ts:816] [E: packages/agent/src/agent-loop.ts:820] [E: packages/agent/src/agent-loop.ts:821]

`NestedToolCallRunner.execute()` 为 `ctx.executeTool()` 生成 `` `${callerId}/${n}` ``，事件带 `parentToolCallId` 与 `durationMs`；命中 sequential 时通过 exclusive queue 串行（已持锁作用域可重入）。[E: packages/coding-agent/src/core/nested-tool-calls.ts:82] [E: packages/coding-agent/src/core/nested-tool-calls.ts:127] [E: packages/coding-agent/src/core/nested-tool-calls.ts:176] [E: packages/coding-agent/src/core/nested-tool-calls.ts:199] [E: packages/coding-agent/src/core/nested-tool-calls.ts:202] [E: packages/coding-agent/src/core/nested-tool-calls.ts:205] [E: packages/coding-agent/src/core/nested-tool-calls.ts:207] [E: packages/coding-agent/src/core/nested-tool-calls.ts:246] 记录上限：256 条、单条参数 8KiB、总计 32KiB、error 文本 500 字符。[E: packages/coding-agent/src/core/nested-tool-calls.ts:27] [E: packages/coding-agent/src/core/nested-tool-calls.ts:28] [E: packages/coding-agent/src/core/nested-tool-calls.ts:29] [E: packages/coding-agent/src/core/nested-tool-calls.ts:30] `AgentSession` 在 parent `toolResult` 的 `message_start` 上调用 `takeRecord` 写入 `message.nestedCalls` 并合并 `usage`。[E: packages/coding-agent/src/core/agent-session.ts:1227] [E: packages/coding-agent/src/core/agent-session.ts:1228]

`createCodemodeToolDefinition` 配置 `directCallError`、`reachesTools: () => []` 与语法约束 `constrainedSampling`，经 `wrapToolDefinition` 包装；`createMcpToolDefinition` 把 MCP server 工具编成 `ToolDefinition`（工具名构建函数 `createMcpToolName` 已下沉到 `@earendil-works/pi-mcp`），`outputSchema` 由 `createMcpResultSchema()` 生成。[E: packages/coding-agent/src/extensions/codemode/tool.ts:255] [E: packages/coding-agent/src/extensions/codemode/tool.ts:268] [E: packages/coding-agent/src/extensions/codemode/tool.ts:271] [E: packages/coding-agent/src/extensions/codemode/tool.ts:284] [E: packages/coding-agent/src/extensions/mcp/tools.ts:122] [E: packages/coding-agent/src/extensions/mcp/tools.ts:144] [E: packages/coding-agent/src/extensions/mcp/tools.ts:166]

## 默认 strict-prefer JSON-schema sampling

`read`、`edit`、`write` 与共用的 `createShellToolDefinition()`（`bash` 与 `powershell`；`powershell` 另默认设置 `POWERSHELL_TELEMETRY_OPTOUT=1`）声明 `constrainedSampling: { type: "json_schema", strict: "prefer" }`，不依赖 `PI_EXPERIMENTAL`；`grep` / `find` / `ls` 保持 `undefined`。[E: packages/coding-agent/src/core/tools/read.ts:247] [E: packages/coding-agent/src/core/tools/edit.ts:155] [E: packages/coding-agent/src/core/tools/write.ts:56] [E: packages/coding-agent/src/core/tools/bash.ts:309] [E: packages/coding-agent/src/core/tools/powershell.ts:58] [E: packages/coding-agent/src/core/tools/powershell.ts:78] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:13] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:18] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:23] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:27] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:30] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:31]

## 关键决策点

- 单个 sequential 工具会让整批 assistant tool calls 走 sequential，避免与 parallel 工具交错。[E: packages/agent/src/agent-loop.ts:527] [E: packages/agent/src/agent-loop.ts:529]
- mid-batch abort 不跳过写入 `ToolResultMessage`，由 `prepareToolCall` 统一产出 `"Operation aborted"` error result。[E: packages/agent/src/agent-loop.ts:718]
- `stopReason === "length"` 整批失败，防止截断 JSON salvage 造成误执行。[E: packages/agent/src/agent-loop.ts:276] [E: packages/agent/src/agent-loop.ts:488]
- `directCallError` 在运行时以当前 loadout 求值，对刚被 `tool_search` 激活、已在 `loadout.declared` 内的工具返回 `undefined`。[E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/extensions/codemode/tool.ts:249]
- `durationMs` 仅在真正调用 `execute()` 后记录，校验失败、abort、blocked 与 missing tool 均不带该字段。[E: packages/agent/src/agent-loop.ts:844] [E: packages/agent/src/agent-loop.ts:929] [E: packages/agent/src/agent-loop.ts:944]

## 指向 T1/T2 深挖

- [spine.agent-loop](agent-loop.md)：回合生命周期与 queue draining。
- [subsys.agent-core.tool-invocation](../subsystems/agent-core/tool-invocation.md)：`prepareToolCall` / `executePreparedToolCall` 子系统走读。
- [subsys.coding-agent.tool-wrapper](../subsystems/coding-agent/tool-wrapper.md)：`wrapToolDefinition`、`TypeBoxAgentTool` 与 `createToolDefinitionFromAgentTool`。
- [subsys.schema.validator](../subsystems/schema/validator.md)：`AgentToolParams` 所依赖的无 `eval` JSON Schema 校验器。
- [subsys.ai.constrained-sampling](../subsystems/ai/constrained-sampling.md)：`constrainedSampling` 的 provider 侧转换。
- [subsys.durable.harness](../subsystems/durable/harness.md)：durable `ToolTask` 与 `CodingTools` 路径。

## Sources

- packages/agent/src/agent-loop.ts
- packages/agent/src/types.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/core/tools/edit.ts
- packages/coding-agent/src/core/tools/write.ts
- packages/coding-agent/src/core/tools/powershell.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/extensions/wrapper.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/nested-tool-calls.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/extensions/codemode/tool.ts
- packages/coding-agent/src/extensions/mcp/tools.ts
- packages/coding-agent/test/builtin-tool-strict-mode.test.ts
- packages/ai/src/types.ts

## 相关

- [spine.agent-loop](agent-loop.md)
- [subsys.agent-core.tool-invocation](../subsystems/agent-core/tool-invocation.md)
- [subsys.coding-agent.agent-session](../subsystems/coding-agent/agent-session.md)
- [subsys.coding-agent.tool-wrapper](../subsystems/coding-agent/tool-wrapper.md)
- [surface.tools.bash](../surface/tools/bash.md)
- [subsys.durable.harness](../subsystems/durable/harness.md)
- [subsys.ai.constrained-sampling](../subsystems/ai/constrained-sampling.md)
- [subsys.schema.validator](../subsystems/schema/validator.md)
