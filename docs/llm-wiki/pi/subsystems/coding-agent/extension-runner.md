---
id: subsys.coding-agent.extension-runner
title: 扩展执行引擎与事件分发
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/modes/rpc/rpc-mode.ts
  - packages/agent/src/agent-loop.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/coding-agent/docs/extensions.md
symbols:
  - bindCore
  - emitBoundary
  - emitProjectTrustEvent
  - emitToolCall
  - emitInput
  - emitCacheWarmingDecision
  - snapshotEventHandlers
  - reportUnhandledMcpServers
  - resolveToolRenderers
related:
  - spine.extension-lifecycle
  - surface.extensions.events
  - ref.coding-agent.extension-events
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ExtensionRunner` 是 pi-coding-agent 的扩展执行引擎: 它把 loader 产出的 extensions 和 shared runtime 绑定到当前会话, 构造 `ExtensionContext`, 并按事件类型顺序调用 extension handlers。可行动边界走 `emitBoundary()`;`pi.on()` 返回的 unsubscribe 只影响之后的 dispatch。

## 能回答的问题

- `bindCore()` 具体把哪些 session action 和 context action 绑定进 extension runtime?
- `emitBoundary()` 怎样组合 `turn_end` / `agent_before_settle` 的 `entries` 和 `continue`?
- 通用 `emit()` 和 `emitToolCall()`、`emitInput()`、`emitCacheWarmingDecision()` 的短路/聚合规则有什么不同?
- `pi.on()` 返回的 unsubscribe 为什么不会打乱正在进行的 dispatch?
- `agent_settled` 期间调用 `prompt()` 为什么看不到重入的 `agent_start`?
- reload/session replacement 后旧 extension context 为什么会变 stale?

## 职责边界

`ExtensionRunner` 不负责发现或导入 extension 文件;它的 constructor 只接收已经加载好的 `Extension[]`、`ExtensionRuntime`、`cwd`、`SessionManager` 和 `ModelRegistry`。[E: packages/coding-agent/src/core/extensions/runner.ts:403] [E: packages/coding-agent/src/core/extensions/runner.ts:405] 发现、import、factory 执行属于 `subsys.coding-agent.extension-loader`;本节点只覆盖 runner 如何消费 loader 的结果并驱动事件分发 [I]。

`bindCore()` 把 session 提供的 action functions 复制进 shared runtime, 并把 context actions 存到 runner 私有字段。[E: packages/coding-agent/src/core/extensions/runner.ts:422] [E: packages/coding-agent/src/core/extensions/runner.ts:434] [E: packages/coding-agent/src/core/extensions/runner.ts:453] `createContext()` 每次调用创建一个带 lazy getters 的 `ExtensionContext`。[E: packages/coding-agent/src/core/extensions/runner.ts:897]

## 关键文件

- `packages/coding-agent/src/core/extensions/runner.ts`: `ExtensionRunner`、`emitBoundary()`、`emitCacheWarmingDecision()`、`snapshotEventHandlers()`、顶层 helper `emitSessionShutdownEvent()` / `emitProjectTrustEvent()`。[E: packages/coding-agent/src/core/extensions/runner.ts:266] [E: packages/coding-agent/src/core/extensions/runner.ts:277] [E: packages/coding-agent/src/core/extensions/runner.ts:303] [E: packages/coding-agent/src/core/extensions/runner.ts:1049] [E: packages/coding-agent/src/core/extensions/runner.ts:1141]
- `packages/coding-agent/src/core/extensions/loader.ts`: `pi.on()` 的 unsubscribe 实现。[E: packages/coding-agent/src/core/extensions/loader.ts:293]
- `packages/coding-agent/src/core/agent-session.ts`: `turn_end` / `agent_before_settle` 的 host dispatch,以及 `agent_settled` 延迟重入。

## 数据模型

`ExtensionRunner` 保存 `extensions`、shared `runtime`、`uiContext`、`mode`、`cwd`、`sessionManager`、`modelRegistry` 和 error listeners;未绑定前多数 context/action 字段都有 no-op 或安全默认值。[E: packages/coding-agent/src/core/extensions/runner.ts:366] [E: packages/coding-agent/src/core/extensions/runner.ts:368] `noOpUIContext` 让 print/headless 场景下 `select()` 返回 `undefined`、`confirm()` 返回 `false`、`setTheme()` 返回失败对象。[E: packages/coding-agent/src/core/extensions/runner.ts:332] [E: packages/coding-agent/src/core/extensions/runner.ts:333] [E: packages/coding-agent/src/core/extensions/runner.ts:360]

`RunnerEmitEvent` 是通用 `emit()` 能处理的 event subset;它显式排除 ToolCall、ProjectTrust、ToolResult、UserBash、Context、ContextWithSystem、CacheWarmingDecision、BeforeProviderRequest、BeforeProviderHeaders、BeforeAgentStart、MessageEnd、ResourcesDiscover、Input、**TurnEnd** 和 **AgentBeforeSettle**,因为这些事件有专用 emitter。[E: packages/coding-agent/src/core/extensions/runner.ts:184] [E: packages/coding-agent/src/core/extensions/runner.ts:191] [E: packages/coding-agent/src/core/extensions/runner.ts:199] [E: packages/coding-agent/src/core/extensions/runner.ts:200] `session_before_*` 被抽成 `SessionBeforeEvent`,通用 `emit()` 会读取它们的 cancel result。[E: packages/coding-agent/src/core/extensions/runner.ts:203] [E: packages/coding-agent/src/core/extensions/runner.ts:1118]

`BoundaryResult` 是 `{ entries?: SessionBoundaryDraft[]; continue?: boolean }`。draft 为 `custom` / `custom_message` / `context_edit` / `compaction`。[E: packages/coding-agent/src/core/extensions/types.ts:1080] [E: packages/coding-agent/src/core/extensions/types.ts:1059]

## 控制流

1. `ExtensionRunner.constructor@runner.ts:403` 只保存 loader/runtime/session/model 参数, 把 `this.runtime.reportError` 接回 `this.emitError()`(若 `staleMessage` 已置位则丢弃, 防止旧会话异步 handler 报进新会话 UI), 并把 UI context 初始化为 `noOpUIContext`。[E: packages/coding-agent/src/core/extensions/runner.ts:403] [E: packages/coding-agent/src/core/extensions/runner.ts:413] [E: packages/coding-agent/src/core/extensions/runner.ts:416]
2. `bindCore@runner.ts:422` 复制 action methods 到 shared runtime, 包括 `sendMessage`、`sendUserMessage`、`appendEntry`、`appendUsage`、tool getters/setters、`getCommands`、`setModel` 和 thinking-level accessors(`appendUsage` 由 `AgentSession._bindExtensionCore()` 接到 `sessionManager.appendUsage()`)。[E: packages/coding-agent/src/core/extensions/runner.ts:434] [E: packages/coding-agent/src/core/extensions/runner.ts:437] [E: packages/coding-agent/src/core/extensions/runner.ts:445] [E: packages/coding-agent/src/core/extensions/runner.ts:447] [E: packages/coding-agent/src/core/agent-session.ts:3689]
3. `bindCore@runner.ts:428` 同时绑定 context actions: current model、scoped models、idle、project trust、abort signal、pending messages、shutdown、context usage、compact 和 system prompt accessors。[E: packages/coding-agent/src/core/extensions/runner.ts:453] [E: packages/coding-agent/src/core/extensions/runner.ts:455] [E: packages/coding-agent/src/core/extensions/runner.ts:463]
4. `bindCore@runner.ts:456` 给 `runtime.mcpServers` 装 change listener:之后的 register/unregister 立刻 `emit({ type: "mcp_servers_change" })` 并 `reportUnhandledMcpServers()`;load 阶段登记的 server 由 built-in MCP 扩展在 `session_start` 读取。[E: packages/coding-agent/src/core/extensions/runner.ts:471] [E: packages/coding-agent/src/core/extensions/runner.ts:472] [E: packages/coding-agent/src/core/extensions/runner.ts:473] [E: packages/coding-agent/src/core/extensions/types.ts:800]
5. `bindCore` 随后 flush load 阶段排队的 provider registrations,异常转成 `ExtensionError`;flush 后 runtime 的 register/unregister 被替换为立即生效函数。[E: packages/coding-agent/src/core/extensions/runner.ts:477] [E: packages/coding-agent/src/core/extensions/runner.ts:493] [E: packages/coding-agent/src/core/extensions/runner.ts:531]
6. `bindCommandContext@runner.ts:546` 绑定 command-only actions;未传 actions 时恢复 no-op。[E: packages/coding-agent/src/core/extensions/runner.ts:559] [E: packages/coding-agent/src/core/extensions/runner.ts:570]
7. `setUIContext@runner.ts:565` 切换 UI context 和 `mode`;传入真实 UI 时先 `wrapUIPromptContext()`。[E: packages/coding-agent/src/core/extensions/runner.ts:578] [E: packages/coding-agent/src/core/extensions/runner.ts:583] `hasUI()` 只比较当前 context 是否仍是 no-op instance。[E: packages/coding-agent/src/core/extensions/runner.ts:634]
8. contribution lookup 是 pull model: `getAllRegisteredTools()` 同名 tool 只保留第一次遇到的 definition。[E: packages/coding-agent/src/core/extensions/runner.ts:643] [E: packages/coding-agent/src/core/extensions/runner.ts:647] `getMarkdownTransformers()` 按加载顺序包装每个注册的 `markdownTransformer`, 仅当 `context.messageType` 落在其 `messageTypes` 集合内才执行转换, 其余 surface 原样返回。[E: packages/coding-agent/src/core/extensions/runner.ts:799] [E: packages/coding-agent/src/core/extensions/runner.ts:804] `resolveToolRenderers()` 按 load 顺序链式调用 `toolRenderers`,最后落到 `base`。[E: packages/coding-agent/src/core/extensions/runner.ts:810]
9. `getShortcuts()` 先把 resolved built-in keybindings 归一化;reserved built-ins 阻止 override;extension-extension conflict 由后写入的 shortcut 覆盖。[E: packages/coding-agent/src/core/extensions/runner.ts:686] [E: packages/coding-agent/src/core/extensions/runner.ts:703] [E: packages/coding-agent/src/core/extensions/runner.ts:718]
10. command lookup 对重复 command name 生成 `name:occurrence` 形式的 `invocationName`。[E: packages/coding-agent/src/core/extensions/runner.ts:827] [E: packages/coding-agent/src/core/extensions/runner.ts:845]
11. `createContext@runner.ts:897` 的 getters/methods 每次访问都先 `assertActive()`。`invalidate()` 保存 stale message 并调用 runtime 的 `invalidate()`。[E: packages/coding-agent/src/core/extensions/runner.ts:897] [E: packages/coding-agent/src/core/extensions/runner.ts:735] [E: packages/coding-agent/src/core/extensions/runner.ts:740] [E: packages/coding-agent/src/core/extensions/runner.ts:744] `createToolContext(toolCallId, signal)` 在 `createContext()` 上通过 `Object.defineProperties` 追加惰性 `tools` getter 与 `executeTool()`(未绑定时返回错误结果)。[E: packages/coding-agent/src/core/extensions/runner.ts:981] [E: packages/coding-agent/src/core/extensions/runner.ts:984]
12. `createCommandContext@runner.ts:1010` 用 property descriptors 克隆 base context,再追加 session-control methods,避免 object spread 冻结旧值。[E: packages/coding-agent/src/core/extensions/runner.ts:1010] [E: packages/coding-agent/src/core/extensions/runner.ts:1014]
13. 每个 emitter 先 `snapshotEventHandlers(this.extensions, eventType)`:拷贝当时的 handler 数组。`pi.on()` 返回的 unsubscribe 从 `extension.handlers` splice,但不改已经 snapshot 的列表,所以“正在进行的 dispatch 不受增删影响”。[E: packages/coding-agent/src/core/extensions/runner.ts:277] [E: packages/coding-agent/src/core/extensions/loader.ts:293] [E: packages/coding-agent/src/core/extensions/loader.ts:300]
14. 通用 `emit()` 按 snapshot 顺序调用 handlers;抛错转成 `emitError()`。session-before events 若 result 带 `cancel` 立即返回。`mcp_servers_change` 走这条通用 `emit()`。[E: packages/coding-agent/src/core/extensions/runner.ts:1109] [E: packages/coding-agent/src/core/extensions/runner.ts:1116] [E: packages/coding-agent/src/core/extensions/runner.ts:1120] [E: packages/coding-agent/src/core/extensions/runner.ts:472]

## `emitBoundary` 与可行动 turn_end / agent_before_settle

`emitBoundary@runner.ts:1029` 是 `turn_end` 和 `agent_before_settle` 的专用分发。它从空 `entries` / `continue: false` 起步,每个 handler 收到带当前 `entries`、`continue`、`context` 的 event;handler 返回的 `entries` / `continue` 覆盖累积值,然后 `buildContext(entries)` 刷新 preview。非法 draft 会 `emitError` 并把本次结果标成 `valid: false`(entries 清空、continue 强制 false)。[E: packages/coding-agent/src/core/extensions/runner.ts:1049] [E: packages/coding-agent/src/core/extensions/runner.ts:1054] [E: packages/coding-agent/src/core/extensions/runner.ts:1068] [E: packages/coding-agent/src/core/extensions/runner.ts:1081] [E: packages/coding-agent/src/core/extensions/runner.ts:1095]

`AgentSession._installAgentBoundaryHooks()` 把 `agent.finishTurn` 包一层:先 `_dispatchTurnEndBoundary()`,extension `continue` 或既有 `{ action: "continue" }` 会让 loop 再要一次 model call;`{ action: "end" }` 仍优先结束。[E: packages/coding-agent/src/core/agent-session.ts:1002] [E: packages/coding-agent/src/core/agent-session.ts:1006] [E: packages/coding-agent/src/core/agent-session.ts:1008] [E: packages/coding-agent/src/core/agent-session.ts:1009] run 收尾走 `_runBeforeSettleBoundary()` → `emitBoundary({ type: "agent_before_settle", ... })`;`continue: true` 但 `canContinue` 为 false 时上报 invalid continuation。[E: packages/coding-agent/src/core/agent-session.ts:2181] [E: packages/coding-agent/src/core/agent-session.ts:2186] [E: packages/coding-agent/src/core/agent-session.ts:2195] [E: packages/coding-agent/src/core/agent-session.ts:2196] 提交 draft 时 `_applyBoundaryDrafts()` 按类型调用 `appendCustomEntry` / `appendCustomMessageEntry` / `appendContextEdit` / compaction。[E: packages/coding-agent/src/core/agent-session.ts:1062] [E: packages/coding-agent/src/core/agent-session.ts:1068]

## `agent_settled` 不再重入 `agent_start`

`_emitAgentSettled()` 先 `onAgentSettled()`(cache warmer)、把 `_isAgentRunActive = false`,再设 `_isEmittingAgentSettled = true` 后 `emit({ type: "agent_settled", aborted })`。[E: packages/coding-agent/src/core/agent-session.ts:1194] [E: packages/coding-agent/src/core/agent-session.ts:1196] [E: packages/coding-agent/src/core/agent-session.ts:1197] [E: packages/coding-agent/src/core/agent-session.ts:1199] [E: packages/coding-agent/src/core/agent-session.ts:1200] [E: packages/coding-agent/src/core/extensions/types.ts:1091] 因此 handler 看到 `ctx.isIdle() === true` 且能读取 run 是否因 abort 结束。[E: packages/coding-agent/src/core/agent-session.ts:1604] 在这段窗口里 `prompt()` 和 `sendMessage({ triggerTurn: true })` 只把工作推进 `_deferredSettledActions`,等全部 settled handler 结束后再执行,避免同一次通知里发出 `agent_start`。[E: packages/coding-agent/src/core/agent-session.ts:2258] [E: packages/coding-agent/src/core/agent-session.ts:2259] [E: packages/coding-agent/src/core/agent-session.ts:2602] [E: packages/coding-agent/src/core/agent-session.ts:2603] [E: packages/coding-agent/src/core/agent-session.ts:1206]

## 专用事件语义

`emitProjectTrustEvent()` 是顶层 helper,直接读 `LoadExtensionsResult.extensions`;第一个返回非 `undecided` 的 `project_trust` handler 获胜。[E: packages/coding-agent/src/core/extensions/runner.ts:303] [E: packages/coding-agent/src/core/extensions/runner.ts:314]

`emitCacheWarmingDecision()` 从 `event.action` 起步,最后一个返回 `result.action` 的 handler 获胜;抛错 `emitError` 后继续,不改当前累积 action。[E: packages/coding-agent/src/core/extensions/runner.ts:1141] [E: packages/coding-agent/src/core/extensions/runner.ts:1143] [E: packages/coding-agent/src/core/extensions/runner.ts:1149]

`emitToolCall()` 保存最后一个 truthy result,但一旦 `block` 就立即返回。`emitToolCall()` 没有 try/catch;handler 抛错会直接 reject。[E: packages/coding-agent/src/core/extensions/runner.ts:1262] [E: packages/coding-agent/src/core/extensions/runner.ts:1272] [E: packages/coding-agent/src/core/extensions/runner.ts:1267] blocked result 的 `terminate` 原样回传;`AgentSession.beforeToolCall` 再交给 agent-core。当前 tool batch 每个 finalized result 都 `terminate === true` 时才跳过自动 follow-up。[E: packages/coding-agent/src/core/extensions/types.ts:1520] [E: packages/coding-agent/src/core/agent-session.ts:784] [E: packages/agent/src/agent-loop.ts:691]

`emitToolResult()` 是 mutable merge:handler 可覆盖 `content`、`details`、`isError`、`usage`;没有修改时返回 `undefined`。[E: packages/coding-agent/src/core/extensions/runner.ts:1203] [E: packages/coding-agent/src/core/extensions/runner.ts:1249] [E: packages/coding-agent/src/core/extensions/runner.ts:1258]

`emitInput()` 是输入改写链:`handled` 立即短路,`transform` 更新当前 text/images。`AgentSession.prompt()`、`steer()` 和 `followUp()` 都经 `_runInputHandlers()`;RPC `steer` / `follow_up` 的 `source` 为 `"rpc"`。[E: packages/coding-agent/src/core/extensions/runner.ts:1538] [E: packages/coding-agent/src/core/extensions/runner.ts:1559] [E: packages/coding-agent/src/core/agent-session.ts:2205] [E: packages/coding-agent/src/core/agent-session.ts:2483] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:438]

`emitMessageEnd()` 允许替换同 role message;role 不同时 `emitError` 并忽略。[E: packages/coding-agent/src/core/extensions/runner.ts:1164] [E: packages/coding-agent/src/core/extensions/runner.ts:1176] `emitBeforeAgentStart(trigger, systemPromptOptions)` 接收 `BeforeAgentStartTrigger` 判别联合(`messageType: "user"` 含 `prompt`/`images`, 或空闲 `sendMessage(..., { triggerTurn: true })` 触发的 `messageType: "custom"` 含 `message`), 聚合 custom messages, 并把返回的 `systemPrompt` 写成 `forceSystemPrompt`。[E: packages/coding-agent/src/core/extensions/runner.ts:170] [E: packages/coding-agent/src/core/extensions/runner.ts:1440] [E: packages/coding-agent/src/core/extensions/runner.ts:1460] [E: packages/coding-agent/src/core/extensions/runner.ts:1472] [E: packages/coding-agent/src/core/extensions/runner.ts:1473] [E: packages/coding-agent/src/core/extensions/types.ts:999] [E: packages/coding-agent/src/core/extensions/types.ts:1008] [E: packages/coding-agent/src/core/extensions/types.ts:1015] [E: packages/coding-agent/src/core/agent-session.ts:2099] [E: packages/coding-agent/src/core/agent-session.ts:2606]

`after_provider_response` 经 `sdk.ts` 的 `handleProviderResponse` 走通用 `emit()`, 在每次 provider HTTP 响应(含 4xx/5xx 错误响应与每次重试尝试)触发;SDK 适配层通过 `retryProviderRequest` 的 `onErrorResponse` 上报带 HTTP status 的失败响应。SSE 流开启后的流内错误与无 HTTP status 的 WebSocket 连接失败不会触发该事件。[E: packages/coding-agent/src/core/sdk.ts:370] [E: packages/coding-agent/src/core/sdk.ts:375] [E: packages/coding-agent/src/core/extensions/types.ts:975] [E: packages/ai/src/utils/provider-retry.ts:16] [E: packages/ai/src/utils/provider-retry.ts:130]

`tool_execution_end` 可选携带单调时钟测量的 `durationMs`;`ToolRenderContext` 继承 `KeybindingHints` 并新增 `durationMs` 与 `outputPad`, `MessageRenderOptions` 和 `EntryRenderOptions` 也继承 `KeybindingHints`;UI 对话框选项 `ExtensionUIDialogOptions` 支持 `blockedKind`, `ui.custom()` 支持 `blocked` 用于 OSC 7501 program status 上报。[E: packages/coding-agent/src/core/extensions/types.ts:1180] [E: packages/coding-agent/src/core/agent-session.ts:1497] [E: packages/coding-agent/src/core/extensions/types.ts:498] [E: packages/coding-agent/src/core/extensions/types.ts:527] [E: packages/coding-agent/src/core/extensions/types.ts:529] [E: packages/coding-agent/src/core/extensions/types.ts:130] [E: packages/coding-agent/src/core/extensions/types.ts:257] [E: packages/coding-agent/src/core/extensions/types.ts:1593]

`emitContext()` 分两阶段。`context` handlers 只看见 `role !== "system"` 的 conversation,返回后 `restoreSystemMessages()` 把 prompt/tool 接回去。[E: packages/coding-agent/src/core/extensions/runner.ts:1318] [E: packages/coding-agent/src/core/extensions/runner.ts:1325] [E: packages/coding-agent/src/core/extensions/runner.ts:1335] `context_with_system` handlers 看到完整 transcript,输出按原样使用;丢掉 leading system message 会报错但仍尊重 handler 输出。[E: packages/coding-agent/src/core/extensions/runner.ts:1349] [E: packages/coding-agent/src/core/extensions/runner.ts:1355] [E: packages/coding-agent/src/core/extensions/runner.ts:1358]

`emitBeforeProviderRequest()` 链式替换 payload,只有 handler result 不是 `undefined` 时才覆盖。[E: packages/coding-agent/src/core/extensions/runner.ts:1381] [E: packages/coding-agent/src/core/extensions/runner.ts:1393] `emitResourcesDiscover()` 聚合 skill/prompt/theme paths 并附上 `extensionPath`。[E: packages/coding-agent/src/core/extensions/runner.ts:1492] [E: packages/coding-agent/src/core/extensions/runner.ts:1512] `emitUserBash()` first-result-wins;非法 defined result throw(`isUserBashEventResult()` 也校验可选 `fullOutputError`),失败阻断命令。[E: packages/coding-agent/src/core/extensions/runner.ts:165] [E: packages/coding-agent/src/core/extensions/runner.ts:1282] [E: packages/coding-agent/src/core/extensions/runner.ts:1290] [E: packages/coding-agent/src/core/extensions/runner.ts:1305]

`ui_prompt_start` / `ui_prompt_end` 走通用 `emit()`,由 `withUIPrompt()` 在 outermost blocking UI 上 `queueMicrotask` 发出。[E: packages/coding-agent/src/core/extensions/runner.ts:595] [E: packages/coding-agent/src/core/extensions/runner.ts:624]

`session_compact_failed` 走通用 `emit()`。`AgentSession._emitSessionCompactFailed()` 仅在 `hasHandlers("session_compact_failed")` 时发出。[E: packages/coding-agent/src/core/agent-session.ts:1170] [E: packages/coding-agent/src/core/extensions/types.ts:865]

`mcp_servers_change` 也走通用 `emit()`。`reportUnhandledMcpServers()` 在没有任何 extension 处理该事件时,对每个未报告过的 registered MCP server 发 `ExtensionError`(例如内置 MCP 扩展被替换)。[E: packages/coding-agent/src/core/extensions/runner.ts:765] [E: packages/coding-agent/src/core/extensions/runner.ts:766] [E: packages/coding-agent/src/core/extensions/runner.ts:770]

`pi.sendMessage(..., { triggerTurn: false })` 在 agent 正在 streaming 时不能立刻 append:会把 custom message 插到 assistant tool call 与 tool result 之间。`AgentSession` 把它推进 `_pendingCustomMessages`,在 `turn_end` 以及 run 收尾 flush。[E: packages/coding-agent/src/core/agent-session.ts:2607] [E: packages/coding-agent/src/core/agent-session.ts:1315] [E: packages/coding-agent/src/core/agent-session.ts:2079]

## 设计动机与权衡

runner 把 loader 阶段的 declarative contributions 和 session 阶段的 live actions 分开:factory 先注册 handlers/tools/commands,等 session 构建完再由 `bindCore()` 填真实 actions。[E: packages/coding-agent/src/core/extensions/runner.ts:434] [E: packages/coding-agent/src/core/extensions/runner.ts:477] [I]

专用 emitters 让不同事件拥有不同 combination policy:`emitBoundary` 链式 entries/continue,`tool_call` block 短路,`cache_warming_decision` last action wins,`context` 两阶段 restore。[E: packages/coding-agent/src/core/extensions/runner.ts:1069] [E: packages/coding-agent/src/core/extensions/runner.ts:1272] [E: packages/coding-agent/src/core/extensions/runner.ts:1149] [E: packages/coding-agent/src/core/extensions/runner.ts:1318] [I]

snapshot + unsubscribe 让 handler 可以在自己的回调里退订,而不改当前 dispatch 的剩余调用列表。[E: packages/coding-agent/src/core/extensions/runner.ts:277] [E: packages/coding-agent/src/core/extensions/loader.ts:300] [I]

## Gotcha

- `emitToolCall()` 没有 try/catch;handler 抛错会直接 reject 该 emitter,与 `emit()`、`emitToolResult()`、`emitInput()` 等捕获并 `emitError()` 的模式不同。[E: packages/coding-agent/src/core/extensions/runner.ts:1267] [E: packages/coding-agent/src/core/extensions/runner.ts:1268] [E: packages/coding-agent/src/core/extensions/runner.ts:1124] 这是否是刻意让 blocking hook fail-closed,当前源码未直接说明 [U]。
- `getFlags()` 与 `getAllRegisteredTools()` 都是 first registration wins,但 `getShortcuts()` 对 extension-extension shortcut conflict 是 later registration wins。[E: packages/coding-agent/src/core/extensions/runner.ts:666] [E: packages/coding-agent/src/core/extensions/runner.ts:647] [E: packages/coding-agent/src/core/extensions/runner.ts:718]
- `emitSessionShutdownEvent()` 没有 handler 时返回 `false`。[E: packages/coding-agent/src/core/extensions/runner.ts:266] [E: packages/coding-agent/src/core/extensions/runner.ts:270]
- TUI wrapper 不再无限递归的修复不在 `runner.ts`;见 [subsys.coding-agent.interactive-orchestration](interactive-orchestration.md)。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:225]

## 跨包边界

[spine.extension-lifecycle](../../spine/extension-lifecycle.md) 是跨文件生命周期总览;本节点只详写 `runner.ts` 内部的 binding/context/dispatch 规则 [I]。

[surface.extensions.events](../../surface/extensions/events.md) 是面向 extension 作者的 event API 节点;本节点解释 runner 如何执行这些 handlers、如何组合结果、如何处理 error [I]。

[ref.coding-agent.extension-events](../../reference/extension-events.md) 枚举全部 41 个 `on()` 事件(含 `mcp_servers_change`);本节点覆盖 dispatch 分支而不是逐字段 catalog [I]。

## Sources

- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/modes/rpc/rpc-mode.ts
- packages/agent/src/agent-loop.ts
- packages/ai/src/utils/provider-retry.ts
- packages/coding-agent/docs/extensions.md

## 相关

- [spine.extension-lifecycle](../../spine/extension-lifecycle.md): extension 从发现、加载、绑定到事件进入 runner 的端到端主线。
- [surface.extensions.events](../../surface/extensions/events.md): extension 作者视角的 event hooks、输入输出和行为约束。
- [ref.coding-agent.extension-events](../../reference/extension-events.md): `ExtensionEvent` 事件目录与 grouped catalog。
