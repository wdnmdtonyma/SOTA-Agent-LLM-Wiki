---
id: subsys.coding-agent.agent-session
title: AgentSession 会话核心
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/cache-warmer.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/billing.ts
  - packages/coding-agent/src/core/client-identity.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/agent/src/agent-loop.ts
  - packages/coding-agent/src/core/compaction/compaction.ts
  - packages/coding-agent/src/core/compaction/branch-summarization.ts
  - packages/coding-agent/src/modes/rpc/rpc-mode.ts
symbols:
  - AgentSession
  - AgentSessionConfig
  - AgentSessionEvent
  - markRuntimeStreamFunction
  - prepareNextTurnWithContext
  - finishTurn
  - refreshContext
  - steer
  - followUp
  - navigateTree
related:
  - spine.trace-interactive-turn
  - spine.agent-loop
  - spine.compaction-flow
  - subsys.agent-core.turn-control
  - subsys.coding-agent.session-runtime
  - subsys.coding-agent.system-prompt
  - subsys.coding-agent.usage-accounting
  - ref.coding-agent.session-events
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `AgentSession` 是 pi-coding-agent 的产品会话核心: 它把 `pi-agent-core` 的 `Agent`、会话持久化、extension runtime、工具注册、system prompt、compaction、retry、bash 和 tree navigation 组织成一个 run mode 可调用的 facade。`_startRun()` / `_prepareRun()` 统一管理用户消息与空闲 `sendCustomMessage(..., { triggerTurn: true })` 的启动与 busy 状态。

## 能回答的问题

- `AgentSession` 初始化时怎样把 `Agent`、`SessionManager`、`SettingsManager`、`ResourceLoader`、`ModelRuntime` 和 `CacheWarmer` 绑定起来?
- `_startRun()`、`_prepareRun()` 和 `_promptPreflightCount` 如何避免 `before_agent_start` 与 async 校验期间的并发启动和 tree navigation 竞态?
- 为什么空闲状态下调用 `sendCustomMessage(..., { triggerTurn: true })` 也会触发 `before_agent_start`?
- `agent_settled.aborted`、`tool_execution_end.durationMs`、`pi.appendUsage()`、`registerPendingNamespace`、`directCallError` 与 `reachesTools` 分别接在会话核心的哪一处?
- `sdk.ts` 怎样接入 `ClientIdentity`、`handleBillingResponse` 和 `markRuntimeStreamFunction`?
- `finishTurn`、`refreshContext()`、`prepareRequest` 和 mid-run threshold compaction 分别挂在哪个 hook 上?

## 职责边界

`AgentSession` 持有 `agent`、`sessionManager` 和 `settingsManager` 三个只读入口, 并在构造函数中从 `AgentSessionConfig` 写入 scoped models、resource loader、custom tools、cwd、`modelRuntime`、可选 `cacheWarmer`、tool filters(`allowedToolNames` / `excludedToolNames` / `defaultToolModifiers`)、base tool override 和 session start event [E: packages/coding-agent/src/core/agent-session.ts:267] [E: packages/coding-agent/src/core/agent-session.ts:279] [E: packages/coding-agent/src/core/agent-session.ts:289] [E: packages/coding-agent/src/core/agent-session.ts:294] [E: packages/coding-agent/src/core/agent-session.ts:301] [E: packages/coding-agent/src/core/agent-session.ts:303] [E: packages/coding-agent/src/core/agent-session.ts:546] [E: packages/coding-agent/src/core/agent-session.ts:553] [E: packages/coding-agent/src/core/agent-session.ts:554]。构造函数还立即订阅 agent-core events, 安装 tool / next-turn / request-projection / `finishTurn` boundary / hidden-declarations / forced-prompt hooks, 并调用 `_buildRuntime()` [E: packages/coding-agent/src/core/agent-session.ts:555] [E: packages/coding-agent/src/core/agent-session.ts:556]。

`createAgentSession()` 在 `packages/coding-agent/src/core/sdk.ts` 中装配 `ModelRuntime`(内置 providers 加 `googleAiUltraProvider(PI_GOOGLE_AI_ULTRA_CLIENT)` [E: packages/coding-agent/src/core/model-runtime.ts:234] [E: packages/coding-agent/src/core/client-identity.ts:12])、构造 `CacheWarmer`, 在 `buildRequestOptions()` 里注入 `identity: getClientIdentity()`(`ClientIdentity`) [E: packages/coding-agent/src/core/sdk.ts:343] [E: packages/coding-agent/src/core/client-identity.ts:21], 在 `onResponse` 中先调用 `handleBillingResponse(session, model, response)` 并在返回警告时通知 UI [E: packages/coding-agent/src/core/sdk.ts:371] [E: packages/coding-agent/src/core/sdk.ts:373] [E: packages/coding-agent/src/core/billing.ts:6], 并通过 `markRuntimeStreamFunction(agent.streamFunction, modelRuntime)` 标记该流会自行经 `modelRuntime` 解析 auth, 防止 summarization 预解析覆盖存储的 OAuth 登录 (`#11520`) [E: packages/coding-agent/src/core/agent-session.ts:172] [E: packages/coding-agent/src/core/sdk.ts:433]。

`_installAgentToolHooks()` 除将 `beforeToolCall` / `afterToolCall` 转成扩展事件外, 还安装 `this.agent.missingToolError = (toolCall) => this._directCallError(toolCall.name)`, 依次询问当前 active tool 定义上的 `directCallError(name, loadout)` [E: packages/coding-agent/src/core/agent-session.ts:740] [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/core/agent-session.ts:756] [E: packages/coding-agent/src/core/agent-session.ts:759]。`getAllTools()` 额外暴露 `outputSchema` 与 `reachesTools` 元数据 [E: packages/coding-agent/src/core/agent-session.ts:1653] [E: packages/coding-agent/src/core/agent-session.ts:1658] [E: packages/coding-agent/src/core/agent-session.ts:1663]。

`_installAgentBoundaryHooks()` 包装 `agent.finishTurn`: 先执行 extension `turn_end` boundary, 再 `await previousFinishTurn`; `{ action: "end" }` 优先结束正常 run, extension `continue` 或 previous `continue` 返回 `{ action: "continue" }` [E: packages/coding-agent/src/core/agent-session.ts:1002] [E: packages/coding-agent/src/core/agent-session.ts:1004] [E: packages/coding-agent/src/core/agent-session.ts:1006] [E: packages/coding-agent/src/core/agent-session.ts:1008] [E: packages/coding-agent/src/core/agent-session.ts:1009]。

`_installAgentRequestProjection()` 把每次请求 `context.messages` 替换为 `sessionManager.buildSessionProjection().messages`, 若当前选中 virtual model 则仅路由本次请求而不改 `agent.state.model` [E: packages/coding-agent/src/core/agent-session.ts:903] [E: packages/coding-agent/src/core/agent-session.ts:912] [E: packages/coding-agent/src/core/agent-session.ts:930] [E: packages/coding-agent/src/core/agent-session.ts:958]。

## 关键文件

- `packages/coding-agent/src/core/agent-session.ts`: `AgentSessionConfig`、`AgentSessionEvent`、`markRuntimeStreamFunction` 和 `AgentSession` 的权威实现 [E: packages/coding-agent/src/core/agent-session.ts:172] [E: packages/coding-agent/src/core/agent-session.ts:267] [E: packages/coding-agent/src/core/agent-session.ts:432]。
- `packages/coding-agent/src/core/sdk.ts`: 装配 `CacheWarmer`、`getClientIdentity()`、`handleBillingResponse()` 和 `markRuntimeStreamFunction()` [E: packages/coding-agent/src/core/sdk.ts:325] [E: packages/coding-agent/src/core/sdk.ts:343] [E: packages/coding-agent/src/core/sdk.ts:371] [E: packages/coding-agent/src/core/sdk.ts:433]。
- `packages/coding-agent/src/core/extensions/loader.ts`: 向扩展暴露 `appendUsage()`、`registerPendingNamespace()` 与 `getPendingNamespaces()` [E: packages/coding-agent/src/core/extensions/loader.ts:420] [E: packages/coding-agent/src/core/extensions/loader.ts:455] [E: packages/coding-agent/src/core/extensions/loader.ts:467]。
- `packages/coding-agent/src/core/billing.ts` 与 `packages/coding-agent/src/core/client-identity.ts`: 计费响应告警与 `ClientIdentity` / `PI_GOOGLE_AI_ULTRA_CLIENT` [E: packages/coding-agent/src/core/billing.ts:6] [E: packages/coding-agent/src/core/client-identity.ts:12] [E: packages/coding-agent/src/core/client-identity.ts:21]。

## 数据模型

`AgentSessionEvent` 在 `AgentEvent` 基础上给 `agent_end` 扩展 `willRetry`, 并让 `agent_settled` 携带 `aborted: boolean`, 另含 `queue_update`、`compaction_start`、`entry_appended`、`session_info_changed`、`thinking_level_changed`、`compaction_end`、`auto_retry_*`、`summarization_retry_*`、`bash_execution_update` 等产品事件 [E: packages/coding-agent/src/core/agent-session.ts:218]。`_emitAgentSettled()` 先调 `cacheWarmer?.onAgentSettled()`, 再把 `_isAgentRunActive` 置为 `false`, 并以 `aborted: this._agentRunAbortRequested` 向扩展和本地监听者依次派发 `agent_settled` [E: packages/coding-agent/src/core/agent-session.ts:1194] [E: packages/coding-agent/src/core/agent-session.ts:1195] [E: packages/coding-agent/src/core/agent-session.ts:1196] [E: packages/coding-agent/src/core/agent-session.ts:1199] [E: packages/coding-agent/src/core/agent-session.ts:1200] [E: packages/coding-agent/src/core/agent-session.ts:1201]。

`_emitExtensionEvent()` 在转发 `tool_execution_end` 时透传可选 `durationMs` [E: packages/coding-agent/src/core/agent-session.ts:1490] [E: packages/coding-agent/src/core/agent-session.ts:1497]。

`_bindExtensionCore()` 把 `appendUsage` 动作接到 `this.sessionManager.appendUsage(kind, provider, model, usage, note)` 并发出 `entry_appended` [E: packages/coding-agent/src/core/agent-session.ts:3689] [E: packages/coding-agent/src/core/agent-session.ts:3690] [E: packages/coding-agent/src/core/agent-session.ts:3691]。

`_isAgentRunActive`、`_promptPreflightCount` 和 `_agentRunAbortRequested` 协同控制会话忙闲: `isStreaming` 读取 `_isAgentRunActive`, `isIdle` 要求 `!_isAgentRunActive && !isCompacting`; `navigateTree()` 在 `isStreaming || _promptPreflightCount > 0` 时抛错阻止并发导航 (`#9154`) [E: packages/coding-agent/src/core/agent-session.ts:442] [E: packages/coding-agent/src/core/agent-session.ts:443] [E: packages/coding-agent/src/core/agent-session.ts:444] [E: packages/coding-agent/src/core/agent-session.ts:1599] [E: packages/coding-agent/src/core/agent-session.ts:1604] [E: packages/coding-agent/src/core/agent-session.ts:4252] [E: packages/coding-agent/src/core/agent-session.ts:4253]。`isCompacting` 在三个 abort controller(`_autoCompactionAbortController`、`_compactionAbortController`、`_branchSummaryAbortController`)任一存在时为 true [E: packages/coding-agent/src/core/agent-session.ts:1797] [E: packages/coding-agent/src/core/agent-session.ts:1799] [E: packages/coding-agent/src/core/agent-session.ts:1800] [E: packages/coding-agent/src/core/agent-session.ts:1801]。

## 控制流

1. `prompt(text, options)` 在 `_isEmittingAgentSettled` 为真时将自身压入 `_deferredSettledActions`; 若 `expandPromptTemplates` 为真且以 `/` 开头则先尝试 extension command; compaction 进行中直接 throw [E: packages/coding-agent/src/core/agent-session.ts:2257] [E: packages/coding-agent/src/core/agent-session.ts:2258] [E: packages/coding-agent/src/core/agent-session.ts:2266] [E: packages/coding-agent/src/core/agent-session.ts:2275]。
2. 进入 preflight: 递增 `_promptPreflightCount`, 跑 `_preparePrompt()`(`input` hooks 与 skill/template 展开), 若 `this.isStreaming` 则经 `_queuePrompt()` 入队, 否则执行 `_validateModelAndAuth()`; `finally` 递减 `_promptPreflightCount` [E: packages/coding-agent/src/core/agent-session.ts:2283] [E: packages/coding-agent/src/core/agent-session.ts:2286] [E: packages/coding-agent/src/core/agent-session.ts:2289] [E: packages/coding-agent/src/core/agent-session.ts:2293] [E: packages/coding-agent/src/core/agent-session.ts:2295]。离开 `await` 后再次检查 `if (this.isStreaming)` 以防止同 tick 启动第二个 run (`#12186`), 无 `await` 间隔地调用 `_startRun()` [E: packages/coding-agent/src/core/agent-session.ts:2301] [E: packages/coding-agent/src/core/agent-session.ts:2305]。
3. `_startRun(trigger, onStarted?)` 立刻把 `_isAgentRunActive = true`、`this._agentRunAbortRequested = false`, 使 `before_agent_start` 执行期间新来的消息会被排队进入本次 run, 且期间的 abort 会在 `agent_start` 时立即生效 [E: packages/coding-agent/src/core/agent-session.ts:2037] [E: packages/coding-agent/src/core/agent-session.ts:2038] [E: packages/coding-agent/src/core/agent-session.ts:2039] [E: packages/coding-agent/src/core/agent-session.ts:1222]。准备失败时复位 `_isAgentRunActive` 并 flush pending bash/custom messages 后重新抛错 [E: packages/coding-agent/src/core/agent-session.ts:2043] [E: packages/coding-agent/src/core/agent-session.ts:2044] [E: packages/coding-agent/src/core/agent-session.ts:2045] [E: packages/coding-agent/src/core/agent-session.ts:2046]。
4. `_prepareRun(trigger)` 先对 `lastAssistant` 跑 pre-prompt `_checkCompaction(lastAssistant, false)`, 再调用 `emitBeforeAgentStart(trigger, this._currentBaseSystemPromptOptions())`; 若 handler 未显式改动 `selectedTools` 则保留实时 `getActiveToolNames()`; 然后构建起始 user/custom message、合入 `_pendingNextTurnMessages` 与 handler messages、调用 `_preparePromptAndToolLoadout()` 并记录 `_runSystemPromptOptions` [E: packages/coding-agent/src/core/agent-session.ts:2090] [E: packages/coding-agent/src/core/agent-session.ts:2095] [E: packages/coding-agent/src/core/agent-session.ts:2099] [E: packages/coding-agent/src/core/agent-session.ts:2103] [E: packages/coding-agent/src/core/agent-session.ts:2106] [E: packages/coding-agent/src/core/agent-session.ts:2124] [E: packages/coding-agent/src/core/agent-session.ts:2137] [E: packages/coding-agent/src/core/agent-session.ts:2138]。
5. `_startRun()` 在首次请求前 flush pending bash/custom messages、调用 `onStarted?.()`、清空 `_failedResponse`、调 `_recordSelection()` 和清空 `_pendingToolNames`, 然后执行 `agent.prompt(messages)` 并循环检查 `_handlePostAgentRun()` 与 `_runBeforeSettleBoundary()`; `finally` 中若被中止则 `_finishCancelledRetry()`, 清空 `_failedResponse` / `_runSystemPromptOptions`, flush pending messages, 并 `await this._emitAgentSettled()` [E: packages/coding-agent/src/core/agent-session.ts:2052] [E: packages/coding-agent/src/core/agent-session.ts:2058] [E: packages/coding-agent/src/core/agent-session.ts:2061] [E: packages/coding-agent/src/core/agent-session.ts:2063] [E: packages/coding-agent/src/core/agent-session.ts:2065] [E: packages/coding-agent/src/core/agent-session.ts:2070] [E: packages/coding-agent/src/core/agent-session.ts:2075] [E: packages/coding-agent/src/core/agent-session.ts:2080]。
6. 空闲状态下调用 `sendCustomMessage(message, { triggerTurn: true })` 同样进入 `_startRun({ messageType: "custom", message: appMessage })`, 因此会触发 `before_agent_start` [E: packages/coding-agent/src/core/agent-session.ts:2601] [E: packages/coding-agent/src/core/agent-session.ts:2606]。流式且 `triggerTurn === false` 时暂存 `_pendingCustomMessages`, 等 `turn_end` 再 flush 以避免插在 tool call 与 tool result 之间 [E: packages/coding-agent/src/core/agent-session.ts:2607] [E: packages/coding-agent/src/core/agent-session.ts:2612] [E: packages/coding-agent/src/core/agent-session.ts:1315] [E: packages/coding-agent/src/core/agent-session.ts:1316]。
7. `_handleAgentEvent()` 在 `message_start` 时合入 `nestedToolCalls` 的 calls/usage 并规范化排队消息的图片, 先派发扩展事件, 再派发本地监听者, 最后在 `message_end` 持久化到 `SessionManager` [E: packages/coding-agent/src/core/agent-session.ts:1219] [E: packages/coding-agent/src/core/agent-session.ts:1224] [E: packages/coding-agent/src/core/agent-session.ts:1230] [E: packages/coding-agent/src/core/agent-session.ts:1258] [E: packages/coding-agent/src/core/agent-session.ts:1263] [E: packages/coding-agent/src/core/agent-session.ts:1264] [E: packages/coding-agent/src/core/agent-session.ts:1267]。
8. `_buildRuntime()` 构造基础工具定义、创建 `ExtensionRunner`、绑定 `_bindExtensionCore()` 并调用 `_refreshToolRegistry()` [E: packages/coding-agent/src/core/agent-session.ts:3886] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3917] [E: packages/coding-agent/src/core/agent-session.ts:3927] [E: packages/coding-agent/src/core/agent-session.ts:3934]。`reload()` 按 `usesDefaultTools` 与 `_defaultToolModifiers` 合并新加入 `defaultTools` 的工具并重建 runtime [E: packages/coding-agent/src/core/agent-session.ts:3940] [E: packages/coding-agent/src/core/agent-session.ts:3953] [E: packages/coding-agent/src/core/agent-session.ts:3966] [E: packages/coding-agent/src/core/agent-session.ts:3970]。
9. `_restoreToolsFromTranscript()` 恢复分支上记录的工具集, 并对未注册的 allowed 工具(如仍在连接的 MCP 工具)记入 `_pendingToolNames`, 等注册时自动激活 [E: packages/coding-agent/src/core/agent-session.ts:1992] [E: packages/coding-agent/src/core/agent-session.ts:2010] [E: packages/coding-agent/src/core/agent-session.ts:2016] [E: packages/coding-agent/src/core/agent-session.ts:2024]。`steer()` / `followUp()` 走 `_queueUserInput()`, 先拒绝 extension command, 再跑 `input` handlers 与模板展开 [E: packages/coding-agent/src/core/agent-session.ts:2445] [E: packages/coding-agent/src/core/agent-session.ts:2455] [E: packages/coding-agent/src/core/agent-session.ts:2466] [E: packages/coding-agent/src/core/agent-session.ts:2483]。
10. `compact()` 与 `_runAutoCompaction()` 先用 `getCompactionSettings(model)` 套用 per-model token 预算; `_checkCompaction()` 在投影含 `context_edit` 时改用 `estimateProjectedContextTokens()`, 在 error 或全零 usage 时回退 `estimateContextTokens()`; 截断 summary 由 `getSummarizationFailure()` 拒绝落盘 [E: packages/coding-agent/src/core/agent-session.ts:3043] [E: packages/coding-agent/src/core/agent-session.ts:3330] [E: packages/coding-agent/src/core/agent-session.ts:3333] [E: packages/coding-agent/src/core/agent-session.ts:3334] [E: packages/coding-agent/src/core/agent-session.ts:3374] [E: packages/coding-agent/src/core/compaction/compaction.ts:587]。
11. `navigateTree()` 检查 `isStreaming || _promptPreflightCount > 0` 与 `isCompacting`, 均直接抛错; 完成分支切换后清空 `_branchSummaryAbortController` 再 emit `session_tree`, 允许 handler 在回调内发起新一轮 prompt 或 navigate [E: packages/coding-agent/src/core/agent-session.ts:4248] [E: packages/coding-agent/src/core/agent-session.ts:4252] [E: packages/coding-agent/src/core/agent-session.ts:4255] [E: packages/coding-agent/src/core/agent-session.ts:4411] [E: packages/coding-agent/src/core/agent-session.ts:4412] [E: packages/coding-agent/src/core/agent-session.ts:4425]。

## 设计动机与权衡

将 `_isAgentRunActive = true` 提前到 `_startRun()` 入口(即 `before_agent_start` 之前), 让扩展 hook 执行期间抵达的 prompt/custom message 自动并入本次 run, 同时 `_promptPreflightCount` 堵住了 `input` hook 与 auth 校验之间的树导航竞态窗口 [E: packages/coding-agent/src/core/agent-session.ts:2038] [E: packages/coding-agent/src/core/agent-session.ts:2283] [E: packages/coding-agent/src/core/agent-session.ts:2301] [I]。

`_prepareRetry()` 使用 `retryDelayMs(settings, this._retryAttempt)` 计算指数退避, 而 `_isRetryableError()` 排除 `isContextOverflow()`, 把溢出交给 compaction 路径 [E: packages/coding-agent/src/core/agent-session.ts:3992] [E: packages/coding-agent/src/core/agent-session.ts:3994] [E: packages/coding-agent/src/core/agent-session.ts:4045] [E: packages/coding-agent/src/core/agent-session.ts:4046] [E: packages/coding-agent/src/core/agent-session.ts:4059]。

`AgentSession` 保留 `_toolDefinitions` 与 `_toolRegistry` 双映射, 分别服务于 system prompt/introspection(`outputSchema`、`reachesTools`、`directCallError`)与可执行 `AgentTool`; 激活工具集保持集合语义, 重复传入相同集合不重排顺序以免破坏 prompt 缓存 (`#11495`) [E: packages/coding-agent/src/core/agent-session.ts:1653] [E: packages/coding-agent/src/core/agent-session.ts:1754] [E: packages/coding-agent/src/core/agent-session.ts:1756]。

## Gotcha

- `AgentSession` 的唯一构造入口是 `createAgentSession()` / `AgentSessionConfig`(`packages/coding-agent/src/experimental/` 中 48 个 server/worker/durable/vacation 文件已在 `7472cda0d6` 删除，目录内仍保留 `source-resolver.ts`) [E: packages/coding-agent/src/core/agent-session.ts:267] [E: packages/coding-agent/src/core/sdk.ts:192]。
- `prompt()` 只有在 `expandPromptTemplates` 为 true 时才识别 extension command; `sendUserMessage()` 默认 `expandPromptTemplates: options?.expandPromptTemplates ?? false`（调用方仍可显式传 `true`） [E: packages/coding-agent/src/core/agent-session.ts:2266] [E: packages/coding-agent/src/core/agent-session.ts:2677]。
- `streaming` 期间直接 `prompt()` 必须指定 `streamingBehavior`, 否则抛错 [E: packages/coding-agent/src/core/agent-session.ts:2372] [E: packages/coding-agent/src/core/agent-session.ts:2373]。
- `registerPendingNamespace(namespace, ready)` 在 `extensions/loader.ts` 中登记待就绪的 tool namespace, `ready` settle(无论成功或失败)时自动从 `pendingNamespaces` 移除, 供工具搜索或 codemode 读取 [E: packages/coding-agent/src/core/extensions/loader.ts:455] [E: packages/coding-agent/src/core/extensions/loader.ts:460] [E: packages/coding-agent/src/core/extensions/loader.ts:467]。
- `getLastAssistantText()` 现跳过非 `"stop"` 结束且无文本内容的 assistant 消息(如 aborted、failed 或仅 toolCall 的轮次, `#12119`) [E: packages/coding-agent/src/core/agent-session.ts:4630]。
- `recordBashResult()` 在 streaming 时暂存 `_pendingBashMessages`, 在 `_startRun()` 启动前或 `finally` 中 flush [E: packages/coding-agent/src/core/agent-session.ts:4162] [E: packages/coding-agent/src/core/agent-session.ts:4177] [E: packages/coding-agent/src/core/agent-session.ts:4209]。
- `extendResourcesFromExtensions()` 把 `resources_discover` 返回路径包成 temporary top-level 元数据并触发系统提示重建 [E: packages/coding-agent/src/core/agent-session.ts:3560] [E: packages/coding-agent/src/core/agent-session.ts:3565] [E: packages/coding-agent/src/core/agent-session.ts:3580] [E: packages/coding-agent/src/core/agent-session.ts:3581]。
- `_getThinkingLevelForModelSwitch()` 优先级为显式值 → per-model default → global default / 当前 thinking level → clamp [E: packages/coding-agent/src/core/agent-session.ts:2948] [E: packages/coding-agent/src/core/agent-session.ts:2954] [E: packages/coding-agent/src/core/agent-session.ts:2959]。

## 跨包边界

[spine.trace-interactive-turn](../../spine/trace-interactive-turn.md) 覆盖 interactive turn 端到端路径; 本节点聚焦 `AgentSession` 的编排与 hook 装配 [I]。

[subsys.coding-agent.session-runtime](session-runtime.md) 负责持有当前 `AgentSession` 与 cwd-bound services, 并在替换时调用 `ModelRuntime.dispose()`; 本节点从 `AgentSessionConfig` 接管对象开始 [E: packages/coding-agent/src/core/agent-session.ts:267] [I]。

[subsys.coding-agent.system-prompt](system-prompt.md) 覆盖 `buildSystemPromptSections()` 内容生成(含 `hiddenTools` 与 `model` section); 本节点说明何时传递 `_baseSystemPromptOptions` 与 `forceSystemPrompt` [E: packages/coding-agent/src/core/agent-session.ts:1896] [E: packages/coding-agent/src/core/agent-session.ts:1968]。

[spine.agent-loop](../../spine/agent-loop.md) / [subsys.agent-core.turn-control](../agent-core/turn-control.md) 覆盖 agent-core 循环与 `finishTurn` / `prepareNextTurnWithContext` 调用时机; [spine.compaction-flow](../../spine/compaction-flow.md) 与 [subsys.coding-agent.usage-accounting](usage-accounting.md) 分别覆盖 compaction 算法与用量/计费归集 [I]。

## Sources

- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/cache-warmer.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/billing.ts
- packages/coding-agent/src/core/client-identity.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/src/core/compaction/compaction.ts
- packages/coding-agent/src/core/compaction/branch-summarization.ts
- packages/coding-agent/src/modes/rpc/rpc-mode.ts

## 相关

- [spine.trace-interactive-turn](../../spine/trace-interactive-turn.md): interactive prompt 的端到端走读。
- [spine.agent-loop](../../spine/agent-loop.md): `prepareNextTurn` 时序。
- [spine.compaction-flow](../../spine/compaction-flow.md): coding-agent compaction 算法。
- [subsys.agent-core.turn-control](../agent-core/turn-control.md): loop 何时调用 next-turn hook。
- [subsys.coding-agent.session-runtime](session-runtime.md): 创建并持有 `AgentSession` 的 runtime 装配层。
- [subsys.coding-agent.system-prompt](system-prompt.md): `buildSystemPrompt()` 如何生成模型可见 system prompt。
- [subsys.coding-agent.usage-accounting](usage-accounting.md): compaction / branch-summary usage、`pi.appendUsage()` 与计费标签。
- [ref.coding-agent.session-events](../../reference/session-events.md): `AgentSessionEvent` 的 catalog。
