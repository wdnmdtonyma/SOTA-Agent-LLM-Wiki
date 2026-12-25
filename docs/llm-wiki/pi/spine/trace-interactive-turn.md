---
id: spine.trace-interactive-turn
title: trace:一次交互式 turn 端到端
kind: flow
tier: T0
pkg: cross
source:
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/agent-loop.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/tui/src/tui.ts
symbols: [InteractiveMode, AgentSession.prompt, Agent.prompt, runAgentLoop, getDefaultStreamFn, finishTurn]
related: [spine.agent-loop, surface.modes.interactive, subsys.coding-agent.interactive-orchestration]
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `spine.trace-interactive-turn` 走读一次 TUI interactive turn：用户在 `InteractiveMode` 提交文本，`AgentSession.prompt` 做产品层 preflight 与消息装配，再进入 `pi-agent-core` 的 `Agent.prompt` → `runAgentLoop` 生成 assistant response、tool results 与 UI events。

## 能回答的问题

- 一次普通交互式 turn 从 editor submit 到 `runAgentLoop` 的主路径是什么？
- `InteractiveMode` 在什么时候直接调用 `AgentSession.prompt`，什么时候只排队 steer/follow-up？
- compaction 进行中 TUI 为什么不把普通文本交给 `AgentSession.prompt`？
- `AgentSession.prompt` 在真正启动 agent 前做了哪些 product-layer 工作？
- `runAgentLoop` 发出的事件如何回到 TUI 的 chat、status、tool components？
- `coding-agent` 和 `agent` 两个包在一次 interactive turn 上的责任边界在哪里？

```mermaid
flowchart TD
 A["InteractiveMode.run()"] --> B["init(): mount TUI + ui.start + editor submit + session rebind"]
 B --> C["while true: getUserInput()"]
 C --> D["editor.onSubmit(text)"]
 D --> E{"slash/bash/compaction/streaming?"}
 E -- "plain prompt" --> F["flush pending bash UI"]
 F --> G["resolve getUserInput promise or pendingUserInputs"]
 G --> H["InteractiveMode.run awaits session.prompt(userInput)"]
 E -- "streaming" --> S["session.prompt(text, streamingBehavior: steer) -> queue"]
 E -- "compacting" --> Q["queueCompactionMessage or extension command via prompt"]
 E -- "bash" --> X["handleBashCommand side path"]
 H --> I["AgentSession.prompt preflight"]
 I --> J["extension command/input hooks"]
 J --> K["skill/template expansion"]
 K --> L["model/auth validation + optional pre-prompt compaction"]
 L --> M["emitBeforeAgentStart then user AgentMessage + custom messages"]
 M --> N["_startRun(trigger, onStarted)"]
 N --> O["Agent.prompt(messages)"]
 O --> P["runAgentLoop(prompts, context, config, emit, streamFn)"]
 P --> R["agent_start + turn_start + user message_start/end"]
 R --> T["streamAssistantResponse -> provider stream"]
 T --> U["assistant message_start/update/end"]
 U --> V{"tool calls?"}
 V -- "yes" --> W["executeToolCalls -> tool_execution_* + toolResult messages"]
 V -- "no" --> Y["finishTurn then turn_end"]
 W --> Y
 Y --> Z{"error/aborted, finishTurn action=end, or no more tools/queues/continue?"}
 Z -- "yes: emit agent_end, return" --> AA["agent_end"]
 Z -- "no: next inner iteration" --> PN["prepareNextTurn then turn_start"]
 PN --> T
 R --> AB["AgentSession._handleAgentEvent"]
 U --> AB
 W --> AB
 AA --> AB
 AB --> AC["InteractiveMode.handleEvent updates chat/status/tool UI"]
```

## 端到端步骤

1. `InteractiveMode` 是 `coding-agent` 的 TUI server：构造函数保存 `AgentSessionRuntime`，按 `options.tuiMode ?? settingsManager.getTuiMode()` 创建 renderer，并准备 `chatContainer`、`pendingMessagesContainer`、`statusContainer` 等 UI containers。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:754] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:757] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:776] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:789] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:794] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:795] 默认 editor 以 `embedWorkingStatus: true` 构造；`showStatusIndicator()` 会先尝试把 compaction / retry / branch-summary / working spinner 嵌进 editor 顶边框，嵌入成功后不再往 `statusContainer` 放 indicator。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:805] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:2572] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:2578] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:2579] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:2582]

2. `init()` 先 mount 组件树并 `ui.start()` 启动 TUI，再 `ensureTool("fd")` / `ensureTool("rg")`，然后 `setupKeyHandlers()` / `setupEditorSubmitHandler()` 挂 editor 输入，最后 `rebindCurrentSession()`。interactive turn 的输入与 session events 都在 UI 已启动后工作。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1113] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1170] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1269] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1270] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1274]

3. `InteractiveMode.run()` 是主入口：它先 `await this.init()`，非 offline 时后台 refresh model catalogs，再处理 startup initial messages，最后进入无限循环，每轮 `await this.getUserInput()` 后调用 `this.session.prompt(userInput)`。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1317] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1318] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1396] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1398] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1405] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1408] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1417] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1418] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1420]

4. `getUserInput()` 不是直接读 terminal；它先消费 `pendingUserInputs`，否则创建一个 Promise 并把 resolver 放进 `onInputCallback`。这让 editor submit handler 可以把 UI callback 转成 `run()` loop 里的 awaited text。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4578] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4579] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4584] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4585]

5. editor submit handler 先 trim 空输入，再处理 slash commands、bash、compaction、streaming 这些 side paths；只有普通文本会进入 normal message submission 分支。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3451] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3453] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3457] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3604] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3624] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3637] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3648]

6. 普通文本提交会先把 pending bash components 从 pending area 移到 chat，然后如果 `getUserInput()` 正在等待就调用 `onInputCallback(text)`，否则把 text 放进 `pendingUserInputs`；最后把 text 加入 editor history。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3648] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3650] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3651] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3655]

7. 如果提交发生在 agent streaming 中，`InteractiveMode` 不等待当前 run 结束再普通 submit，而是调用 `this.session.prompt(text, { streamingBehavior: "steer" })`，随后刷新 pending messages display。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3637] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3640] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3641] 如果提交发生在 compaction 中，扩展命令仍走 `session.prompt(text)`，其它文本走 `queueCompactionMessage(text, "steer")`，避免撞上 `AgentSession.prompt` 在 compaction 或 branch summarization 期间的 throw。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3624] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3628] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3630] [E: packages/coding-agent/src/core/agent-session.ts:2275] [E: packages/coding-agent/src/core/agent-session.ts:2276] `AgentSession.prompt` 在 `_preparePrompt` 之后及 `_validateModelAndAuth` 之后（防止 await 期间另一 prompt 已启动 run，#12186）均检查 `this.isStreaming`，经 `_queuePrompt` 要求显式 `streamingBehavior`，按 `"followUp"` 或 `"steer"` 进入 `_queueFollowUp` 或 `_queueSteer`。[E: packages/coding-agent/src/core/agent-session.ts:2301] [E: packages/coding-agent/src/core/agent-session.ts:2372] [E: packages/coding-agent/src/core/agent-session.ts:2377] [E: packages/coding-agent/src/core/agent-session.ts:2380]

8. `AgentSession.prompt` 先处理 extension command：当输入以 `/` 开头且匹配扩展命令时，命令 handler 自己负责后续 LLM interaction，当前 prompt 直接返回。[E: packages/coding-agent/src/core/agent-session.ts:2266] [E: packages/coding-agent/src/core/agent-session.ts:2267] [E: packages/coding-agent/src/core/agent-session.ts:2270] [E: packages/coding-agent/src/core/agent-session.ts:2271] [E: packages/coding-agent/src/core/agent-session.ts:2388]

9. 没被 extension command 吃掉的输入会增加 `_promptPreflightCount`（阻塞异步 preflight 期间的 `navigateTree`，#9154），并经 `_preparePrompt` 调用 extension input hooks；hook 可以 `handled` 直接结束，也可以 `transform` text/images，source 默认是 `"interactive"`。[E: packages/coding-agent/src/core/agent-session.ts:2283] [E: packages/coding-agent/src/core/agent-session.ts:2295] [E: packages/coding-agent/src/core/agent-session.ts:2314] [E: packages/coding-agent/src/core/agent-session.ts:2322] [E: packages/coding-agent/src/core/agent-session.ts:2205] [E: packages/coding-agent/src/core/agent-session.ts:2215]

10. 正常 prompt 在非 streaming 路径经 `_validateModelAndAuth` 校验当前 model 存在且 auth 已配置，再进入 `_startRun({ messageType: "user", prompt: prepared.text, images: prepared.images }, onStarted)`；`_startRun` 先把 `_isAgentRunActive` 置为 true（让 `before_agent_start` 执行期间到达的新消息入队、早到的 abort 在 `agent_start` 时生效），再在 `_prepareRun` 中对上一条 assistant message 做 compaction 检查，并在准备完毕后 flush pending bash 与 custom messages。[E: packages/coding-agent/src/core/agent-session.ts:2037] [E: packages/coding-agent/src/core/agent-session.ts:2038] [E: packages/coding-agent/src/core/agent-session.ts:2052] [E: packages/coding-agent/src/core/agent-session.ts:2053] [E: packages/coding-agent/src/core/agent-session.ts:2093] [E: packages/coding-agent/src/core/agent-session.ts:2095] [E: packages/coding-agent/src/core/agent-session.ts:2345] [E: packages/coding-agent/src/core/agent-session.ts:2350] [E: packages/coding-agent/src/core/agent-session.ts:1222]

11. `_prepareRun` 在构造 user message **之前**触发 `before_agent_start`（判别联合 `BeforeAgentStartUserEvent | BeforeAgentStartCustomEvent`），让 extension 的模型选择决定后续 image resize；然后把 expanded text 变成 `role: "user"` 的 `AgentMessage`，附加 images 和 `_pendingNextTurnMessages`，再把 extension custom messages 与可选 system-prompt update 注入 `messages`。[E: packages/coding-agent/src/core/agent-session.ts:2090] [E: packages/coding-agent/src/core/agent-session.ts:2108] [E: packages/coding-agent/src/core/agent-session.ts:2117] [E: packages/coding-agent/src/core/agent-session.ts:2124] [E: packages/coding-agent/src/core/agent-session.ts:2126] [E: packages/coding-agent/src/core/agent-session.ts:2137]

12. preflight 成功后，`_startRun` 调用 `this.agent.prompt(messages)`，并在每次 run 后用 `_handlePostAgentRun()` / `_runBeforeSettleBoundary()` 决定是否 `agent.continue()`，finally 发携带 `aborted: boolean` 的 `agent_settled`。[E: packages/coding-agent/src/core/agent-session.ts:2063] [E: packages/coding-agent/src/core/agent-session.ts:2065] [E: packages/coding-agent/src/core/agent-session.ts:2070] [E: packages/coding-agent/src/core/agent-session.ts:2072] [E: packages/coding-agent/src/core/agent-session.ts:2080] [E: packages/coding-agent/src/core/agent-session.ts:1200] [E: packages/coding-agent/src/core/agent-session.ts:1201]

13. `Agent.prompt` 拒绝并发 active run，把输入归一成 `AgentMessage[]`，再 `runPromptMessages` → `runAgentLoop(messages, createContextSnapshot(), createLoopConfig(), processEvents, signal, streamFunction)`。[E: packages/agent/src/agent.ts:387] [E: packages/agent/src/agent.ts:393] [E: packages/agent/src/agent.ts:394] [E: packages/agent/src/agent.ts:450] [E: packages/agent/src/agent.ts:451] `runAgentLoop` 把 prompts 经 `declareToolChanges` 放进 `newMessages` 与 `currentContext.messages`，然后发 `agent_start`、`turn_start`、每条 prompt 的 `message_start`/`message_end`。[E: packages/agent/src/agent-loop.ts:111] [E: packages/agent/src/agent-loop.ts:119] [E: packages/agent/src/agent-loop.ts:126] [E: packages/agent/src/agent-loop.ts:127] [E: packages/agent/src/agent-loop.ts:128]

14. `runLoop` 是低层 turn engine：它先读取 steering messages，在内层 loop 注入 pending messages，然后调用 `streamAssistantResponse` 产生 assistant message。[E: packages/agent/src/agent-loop.ts:172] [E: packages/agent/src/agent-loop.ts:185] [E: packages/agent/src/agent-loop.ts:192] [E: packages/agent/src/agent-loop.ts:220] [E: packages/agent/src/agent-loop.ts:251]

15. `runAgentLoop` 先把显式 `streamFn` 或 `getDefaultStreamFn()` 的结果传入 `runLoop`；`streamAssistantResponse` 是 `agent` 包到 provider stream 的边界：它可先 `transformContext`，再 `convertToLlm`，`normalizeContext` 成 `TranscriptContext`，解析 API key，并调用这个已解析的 `streamFunction`。[E: packages/agent/src/agent-loop.ts:133] [E: packages/agent/src/agent-loop.ts:251] [E: packages/agent/src/agent-loop.ts:398] [E: packages/agent/src/agent-loop.ts:400] [E: packages/agent/src/agent-loop.ts:404] [E: packages/agent/src/agent-loop.ts:406] [E: packages/agent/src/agent-loop.ts:409] [E: packages/agent/src/agent-loop.ts:412]

16. assistant stream events 被折叠成 message events：start 会 push partial assistant 并 emit `message_start`，delta 类事件会替换最后一条 context message 并 emit `message_update`，done/error 会取 final message 并 emit `message_end`。[E: packages/agent/src/agent-loop.ts:424] [E: packages/agent/src/agent-loop.ts:427] [E: packages/agent/src/agent-loop.ts:428] [E: packages/agent/src/agent-loop.ts:430] [E: packages/agent/src/agent-loop.ts:442] [E: packages/agent/src/agent-loop.ts:444] [E: packages/agent/src/agent-loop.ts:445] [E: packages/agent/src/agent-loop.ts:453] [E: packages/agent/src/agent-loop.ts:464]

17. assistant message 结束后，`runLoop` 先 `await config.finishTurn?(lastCompletedTurn)`，再 emit `turn_end`。error/aborted 路径同样先 `finishTurn` 再 `turn_end` + `agent_end`。`{ action: "end" }` 立即 `agent_end`；`{ action: "continue" }` 设 `explicitContinuation`。无更多 tool/queue/continue 才 `agent_end`。`prepareNextTurn` 只在内层 loop 决定还会再 stream 一次 assistant 时调用。[E: packages/agent/src/agent-loop.ts:254] [E: packages/agent/src/agent-loop.ts:261] [E: packages/agent/src/agent-loop.ts:262] [E: packages/agent/src/agent-loop.ts:263] [E: packages/agent/src/agent-loop.ts:295] [E: packages/agent/src/agent-loop.ts:296] [E: packages/agent/src/agent-loop.ts:298] [E: packages/agent/src/agent-loop.ts:303] [E: packages/agent/src/agent-loop.ts:195] `Agent.createLoopConfig` 把 `prepareNextTurnWithContext` 包装成 loop 的 `prepareNextTurn`。[E: packages/agent/src/agent.ts:500] [E: packages/agent/src/agent.ts:503] `AgentSession` 把 extension `turn_end` 装配进 `finishTurn` hook。[E: packages/coding-agent/src/core/agent-session.ts:1002] [E: packages/coding-agent/src/core/agent-session.ts:1004] [E: packages/coding-agent/src/core/agent-session.ts:1009]

18. `AgentSession` 在构造时订阅底层 `agent` events，内部 `_handleAgentEvent` 会先更新 queue display state，再发 extension events，再把事件通知 `AgentSession.subscribe` 的 listeners；`message_end` 时它把 user/assistant/toolResult/system message append 到 session manager，custom message 走 `appendCustomMessageEntry`。新 persist session 的 JSONL 文件要等到第一条 user 或 assistant 消息才创建。[E: packages/coding-agent/src/core/agent-session.ts:573] [E: packages/coding-agent/src/core/agent-session.ts:1219] [E: packages/coding-agent/src/core/agent-session.ts:1238] [E: packages/coding-agent/src/core/agent-session.ts:1263] [E: packages/coding-agent/src/core/agent-session.ts:1264] [E: packages/coding-agent/src/core/agent-session.ts:1267] [E: packages/coding-agent/src/core/agent-session.ts:1270] [E: packages/coding-agent/src/core/agent-session.ts:1285] [E: packages/coding-agent/src/core/session-manager.ts:1196] [E: packages/coding-agent/src/core/session-manager.ts:1206]

19. `InteractiveMode.subscribeToAgent()` 通过 `this.session.subscribe` 接收 `AgentSessionEvent`，每个事件交给 `handleEvent`。`handleEvent` 首步把事件喂给 `this.programStatus.handleEvent(event)`（通过 OSC 7501 向支持终端上报 working/blocked/done/error）；`message_start` 的 user message 进入 chat，assistant message 创建 `AssistantMessageComponent`；`message_update` 更新 streaming component 并为 tool calls 创建或更新 `ToolExecutionComponent`；`tool_execution_*` 更新工具组件（nested calls 带 `parentToolCallId` 的 start 被跳过，`tool_execution_end` 可带 `durationMs`）；`agent_end` 清理 progress、loader、streaming component 和 pending tools。TUI 帧调度按 `TuiBase.getRenderInterval()` 根据最近帧耗时中位数的 2 倍动态调节流式帧间隔，并让用户输入通过 `requestImmediateRender()` 抢占节流帧。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3659] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3660] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3665] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3671] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3770] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3775] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3790] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3795] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3798] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3872] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3874] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3899] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3908] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3919] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3923] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3929] [E: packages/tui/src/tui.ts:1446] [E: packages/tui/src/tui.ts:1449] [E: packages/tui/src/tui.ts:1450] [E: packages/tui/src/tui.ts:1481] [E: packages/agent/src/agent-loop.ts:929]

## 关键决策点

### 普通 prompt vs streaming steer vs compaction queue

普通 prompt 由 `getUserInput()` 返回给 `run()` loop 后调用 `session.prompt(userInput)`；streaming 期间的 submit 不走这个 awaited loop，而是在 submit handler 里直接调用 `session.prompt(..., { streamingBehavior: "steer" })` 并进入 queue display。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1418] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1420] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3637] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3640] compaction 期间 TUI 不把普通文本交给 `AgentSession.prompt`，因为后者会 throw。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3624] [E: packages/coding-agent/src/core/agent-session.ts:2275]

### product-layer preflight

`AgentSession.prompt` 承担 product-layer 工作：extension command/input interception、skill/template expansion、model/auth validation、compaction precheck、custom messages 和 per-turn system prompt modification 都发生在进入底层 agent run 之前。[E: packages/coding-agent/src/core/agent-session.ts:2266] [E: packages/coding-agent/src/core/agent-session.ts:2322] [E: packages/coding-agent/src/core/agent-session.ts:2337] [E: packages/coding-agent/src/core/agent-session.ts:2346] [E: packages/coding-agent/src/core/agent-session.ts:2090] [E: packages/coding-agent/src/core/agent-session.ts:2137]

### compaction 挡住 tree navigation

`AgentSession.navigateTree()` 在 `isStreaming`、`_promptPreflightCount > 0` 或 `isCompacting` 时 throw，不会排队，也不会返回 `{ cancelled: true }`。`isCompacting` 覆盖 manual/auto compaction 与 branch summarization。[E: packages/coding-agent/src/core/agent-session.ts:1797] [E: packages/coding-agent/src/core/agent-session.ts:4252] [E: packages/coding-agent/src/core/agent-session.ts:4255] TUI `/tree` 在 abort 当前 response 后仍会再检查 `isCompacting`，避免替换正在进行的 compaction UI。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6010] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6014]

### event stream vs persistence

一次 turn 的 UI 更新不是 `runAgentLoop` 直接改 TUI，而是 `agent-loop.ts` emit events，`AgentSession._handleAgentEvent` 转发并持久化，`InteractiveMode.handleEvent` 再把事件渲染为 chat/status/tool components。[E: packages/agent/src/agent-loop.ts:126] [E: packages/coding-agent/src/core/agent-session.ts:1264] [E: packages/coding-agent/src/core/agent-session.ts:1267] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3665] 其中“不是直接改 TUI”是由事件链和 `agent-loop.ts` 本节点证据窗口内不持有 TUI 对象归纳出的边界判断。[I]

## 包边界

`pi-coding-agent` 负责产品装配：interactive UI、slash/bash/compaction/extension handling、auth/model checks、tool registry/system prompt refresh、session persistence 和 extension events 都在 `packages/coding-agent` 的 `InteractiveMode` 与 `AgentSession` 内完成。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3451] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3457] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3604] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3624] [E: packages/coding-agent/src/core/agent-session.ts:2266] [E: packages/coding-agent/src/core/agent-session.ts:2322] [E: packages/coding-agent/src/core/agent-session.ts:2346] [E: packages/coding-agent/src/core/agent-session.ts:1263] [E: packages/coding-agent/src/core/agent-session.ts:1267] [E: packages/coding-agent/src/core/agent-session.ts:1004]

`pi-agent-core` 负责可复用 runtime loop：`Agent.prompt` 把已装配好的 messages 交给 `runAgentLoop`，后者按 assistant streaming、tool execution、queues 和 `finishTurn` 推进 turn，但不认识 TUI containers、slash command UI 或 session manager。[E: packages/agent/src/agent.ts:451] [E: packages/agent/src/agent-loop.ts:111] [E: packages/agent/src/agent-loop.ts:172] [I]

## 指向 T1/T2 深挖

- `spine.agent-loop`：低层 `runLoop`、assistant streaming、tool calls、queue drain 和 stop conditions 的权威 T0 说明。
- `surface.modes.interactive`：TUI interactive mode 的 commands、selectors、keybindings、startup UI 和非普通 turn 输入面。
- `subsys.coding-agent.interactive-orchestration`：交互式 TUI 状态、pending containers、extension UI、compaction queue 和事件循环的 T2 细化。

## Sources

- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/tui/src/tui.ts

## 相关

- [spine.agent-loop](agent-loop.md) - 可复用 `runAgentLoop` / `finishTurn` / queue 的权威走读。
- [surface.modes.interactive](../surface/modes/interactive.md) - TUI interactive mode 的 commands、selectors、keybindings。
- [subsys.coding-agent.interactive-orchestration](../subsystems/coding-agent/interactive-orchestration.md) - TUI 状态机、pending containers 与事件循环。
