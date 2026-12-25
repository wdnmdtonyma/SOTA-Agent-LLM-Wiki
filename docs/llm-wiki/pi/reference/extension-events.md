---
id: ref.coding-agent.extension-events
title: 扩展事件目录(41)
kind: catalog
tier: T3
pkg: coding-agent
source:
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/cache-warmer.ts
  - packages/coding-agent/src/core/mcp-servers.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/extensions/mcp/index.ts
  - packages/coding-agent/docs/extensions.md
symbols:
  - ExtensionEvent
  - McpServersChangeEvent
  - BeforeAgentStartEvent
  - BeforeAgentStartUserEvent
  - BeforeAgentStartCustomEvent
related:
  - surface.extensions.events
  - subsys.coding-agent.extension-runner
  - spine.extension-lifecycle
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.coding-agent.extension-events` 是 pi-coding-agent extension hook 的逐实例 catalog:以 `ExtensionEvent` union 和 `ExtensionAPI.on(...)` overload 为准,列出每个事件名、payload 字段、handler 返回值语义和触发场景。ground truth 是 `on()` 从 `project_trust` 到 `input` 的 **41** 个 overload,含 `mcp_servers_change`。

## 能回答的问题

- `ExtensionEvent` / `ExtensionAPI.on` 当前支持哪些事件名,一共几个?
- 每个 extension event 的 payload 字段是什么?
- 哪些事件 handler 可以返回 cancel、block、transform、`BoundaryResult` 或资源路径?
- `context` 与 `context_with_system` 谁看见 system messages?
- `turn_end` / `agent_before_settle` 的 `BoundaryResult` 能追加哪些 draft?
- `mcp_servers_change` 的 payload 是什么,订阅它意味着什么?

## Catalog 口径

`ExtensionEvent` 是 extension 事件 payload 的总 union,含 startup/resource、`McpServersChangeEvent`、`SessionEvent`、`ContextEvent` / `ContextWithSystemEvent`、`CacheWarmingDecisionEvent`、provider/agent/message/tool、`ProviderStreamEvent`、`AgentBeforeSettleEvent`、`input` 等分支。[E: packages/coding-agent/src/core/extensions/types.ts:1463] [E: packages/coding-agent/src/core/extensions/types.ts:1466] [E: packages/coding-agent/src/core/extensions/types.ts:1467] [E: packages/coding-agent/src/core/extensions/types.ts:1470] [E: packages/coding-agent/src/core/extensions/types.ts:1474] [E: packages/coding-agent/src/core/extensions/types.ts:1478] `ExtensionAPI.on(...)` 从 `project_trust` 到 `input` 共 **41** 个可订阅事件名,每个 overload 返回 unsubscribe `() => void`。[E: packages/coding-agent/src/core/extensions/types.ts:1680] [E: packages/coding-agent/src/core/extensions/types.ts:1702] [E: packages/coding-agent/src/core/extensions/types.ts:1747]

相对上一轮 40 事件集新增 1 个:`mcp_servers_change`。它插在 `session_shutdown` 与 `session_before_tree` 之间,不是 `SessionEvent` 成员。[E: packages/coding-agent/src/core/extensions/types.ts:1701] [E: packages/coding-agent/src/core/extensions/types.ts:1702] [E: packages/coding-agent/src/core/extensions/types.ts:1703] [E: packages/coding-agent/src/core/extensions/types.ts:917]

下表按 `on()` 声明顺序枚举全部 **41** 个事件名。payload / 返回值细节见随后分组表。

| # | 事件名 | handler 返回 | 族 |
| --- | --- | --- | --- |
| 1 | `project_trust` | `ProjectTrustEventResult` | startup/resource |
| 2 | `resources_discover` | `ResourcesDiscoverResult` | startup/resource |
| 3 | `session_start` | 通知 | session |
| 4 | `session_info_changed` | 通知 | session |
| 5 | `session_before_switch` | `SessionBeforeSwitchResult` | session |
| 6 | `session_before_fork` | `SessionBeforeForkResult` | session |
| 7 | `session_before_compact` | `SessionBeforeCompactResult` | session |
| 8 | `session_compact` | 通知 | session |
| 9 | `session_compact_failed` | 通知 | session |
| 10 | `session_shutdown` | 通知 | session |
| 11 | `mcp_servers_change` | 通知 | startup/resource |
| 12 | `session_before_tree` | `SessionBeforeTreeResult` | session |
| 13 | `session_tree` | 通知 | session |
| 14 | `context` | `ContextEventResult` | agent/message/context |
| 15 | `context_with_system` | `ContextEventResult` | agent/message/context |
| 16 | `cache_warming_decision` | `CacheWarmingDecisionEventResult` | provider/cache |
| 17 | `before_provider_request` | `BeforeProviderRequestEventResult`(`unknown`) | provider/cache |
| 18 | `before_provider_headers` | 返回值忽略 | provider/cache |
| 19 | `after_provider_response` | 通知 | provider/cache |
| 20 | `provider_stream_event` | 通知 | provider/cache |
| 21 | `before_agent_start` | `BeforeAgentStartEventResult` | agent/message/context |
| 22 | `agent_start` | 通知 | agent/message/context |
| 23 | `agent_end` | 通知 | agent/message/context |
| 24 | `agent_before_settle` | `BoundaryResult` | agent/message/context |
| 25 | `agent_settled` | 通知 | agent/message/context |
| 26 | `ui_prompt_start` | 通知 | agent/message/context |
| 27 | `ui_prompt_end` | 通知 | agent/message/context |
| 28 | `turn_start` | 通知 | agent/message/context |
| 29 | `turn_end` | `BoundaryResult` | agent/message/context |
| 30 | `message_start` | 通知 | agent/message/context |
| 31 | `message_update` | 通知 | agent/message/context |
| 32 | `message_end` | `MessageEndEventResult` | agent/message/context |
| 33 | `tool_execution_start` | 通知 | tool |
| 34 | `tool_execution_update` | 通知 | tool |
| 35 | `tool_execution_end` | 通知 | tool |
| 36 | `model_select` | 通知 | provider/model |
| 37 | `thinking_level_select` | 通知;返回值忽略 | provider/model |
| 38 | `tool_call` | `ToolCallEventResult`;也可 mutate `event.input` | tool |
| 39 | `tool_result` | `ToolResultEventResult` | tool |
| 40 | `user_bash` | `UserBashEventResult` | input/bash |
| 41 | `input` | `continue` / `transform` / `handled` | input/bash |

## Startup / Resource Events

| 事件名 | payload 字段/签名 | handler 返回值 / 默认 | 含义与使用边界 | 源码证据 |
| --- | --- | --- | --- | --- |
| `project_trust` | `{ type: "project_trust"; cwd: string }` | `ProjectTrustEventResult { trusted: "yes" \| "no" \| "undecided"; remember?: boolean }` | 在项目动态配置和 project-local extension 加载前参与 trust 决策;只有 user/global 和 CLI `-e` extension 参与,第一个 yes/no 决策接管内置 trust prompt。[E: packages/coding-agent/docs/extensions.md:431] [E: packages/coding-agent/docs/extensions.md:444] | `ProjectTrustEvent` [E: packages/coding-agent/src/core/extensions/types.ts:755]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1680] |
| `resources_discover` | `{ type: "resources_discover"; cwd: string; reason: "startup" \| "reload" }` | `ResourcesDiscoverResult { skillPaths?: string[]; promptPaths?: string[]; themePaths?: string[] }` | `session_start` 后让 extension 贡献额外 skills、prompts、themes 路径。 | `ResourcesDiscoverEvent` [E: packages/coding-agent/src/core/extensions/types.ts:780]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1681] |
| `mcp_servers_change` | `{ type: "mcp_servers_change"; servers: RegisteredMcpServer[] }`;`RegisteredMcpServer` 为 `{ name; config: McpServerConfig; extensionPath }` | 通知事件。`on()` 的 handler 类型是 `ExtensionHandler<McpServersChangeEvent>`,无 result type 参数。 | bind 之后 `registerMcpServer` / `unregisterMcpServer` 会 emit;load 阶段登记的 server 不走这个事件,应在 `session_start` 用 `pi.getMcpServers()` 读。订阅该事件等于宣称“我来 connect 已登记 MCP 服务器”:runner 用 `hasHandlers("mcp_servers_change")` 判断,没有 handler 时对每个已登记 server `emitError`(`event: "register_mcp_server"`)。内置 MCP 扩展在 `sessionActive` 时用它立刻连上新增 server、关掉注销或改 config 的 server。 | event [E: packages/coding-agent/src/core/extensions/types.ts:799]; payload [E: packages/coding-agent/src/core/extensions/types.ts:802]; `RegisteredMcpServer` [E: packages/coding-agent/src/core/mcp-servers.ts:184]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1702]; emit [E: packages/coding-agent/src/core/extensions/runner.ts:472]; unhandled [E: packages/coding-agent/src/core/extensions/runner.ts:766]; builtin [E: packages/coding-agent/src/extensions/mcp/index.ts:1315] |

## Session Events

| 事件名 | payload 字段/签名 | handler 返回值 / 默认 | 含义与使用边界 | 源码证据 |
| --- | --- | --- | --- | --- |
| `session_start` | `{ type: "session_start"; reason: "startup" \| "reload" \| "new" \| "resume" \| "fork"; previousSessionFile?: string }` | 通知事件 | session 启动、加载或重载时触发。 | `SessionStartEvent` [E: packages/coding-agent/src/core/extensions/types.ts:810]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1685] |
| `session_info_changed` | `{ type: "session_info_changed"; name: string \| undefined }` | 通知事件 | 当前 session display name 设置或清除时触发。 | `SessionInfoChangedEvent` [E: packages/coding-agent/src/core/extensions/types.ts:819]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1686] |
| `session_before_switch` | `{ type: "session_before_switch"; reason: "new" \| "resume"; targetSessionFile?: string }` | `SessionBeforeSwitchResult { cancel?: boolean }` | `/new` 或 `/resume` 切换前触发;handler 可取消切换。 | `SessionBeforeSwitchEvent` [E: packages/coding-agent/src/core/extensions/types.ts:826]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1687] |
| `session_before_fork` | `{ type: "session_before_fork"; entryId: string; position: "before" \| "at" }` | `SessionBeforeForkResult { cancel?: boolean; skipConversationRestore?: boolean }` | `/fork` 或 `/clone` 前触发。 | `SessionBeforeForkEvent` [E: packages/coding-agent/src/core/extensions/types.ts:833]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1691] |
| `session_before_compact` | `{ type: "session_before_compact"; preparation; branchEntries; customInstructions?; reason; willRetry; signal }` | `SessionBeforeCompactResult { cancel?: boolean; compaction?: CompactionResult }` | `/compact`、threshold 或 overflow recovery compaction 前触发;handler 可取消或提供自定义 summary。 | `SessionBeforeCompactEvent` [E: packages/coding-agent/src/core/extensions/types.ts:840]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1695] |
| `session_compact` | `{ type: "session_compact"; compactionEntry; fromExtension: boolean; reason; willRetry }` | 通知事件 | compaction 完成后触发。 | `SessionCompactEvent` [E: packages/coding-agent/src/core/extensions/types.ts:853]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1699] |
| `session_compact_failed` | `{ type: "session_compact_failed"; reason; errorMessage?; aborted; willRetry; fromExtension }` | 通知事件 | compaction 失败或 abort 后触发;`errorMessage` 仅非 abort 失败时出现。 | `SessionCompactFailedEvent` [E: packages/coding-agent/src/core/extensions/types.ts:864]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1700] |
| `session_shutdown` | `{ type: "session_shutdown"; reason: "quit" \| "reload" \| "new" \| "resume" \| "fork"; targetSessionFile?: string }` | 通知事件 | 已启动 session runtime 被 teardown 前触发。 | `SessionShutdownEvent` [E: packages/coding-agent/src/core/extensions/types.ts:879]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1701] |
| `session_before_tree` | `{ type: "session_before_tree"; preparation: TreePreparation; signal: AbortSignal }` | `SessionBeforeTreeResult { cancel?: boolean; summary?; customInstructions?; replaceInstructions?; label? }` | `/tree` 导航前触发;handler 可取消或提供 custom summary。 | `SessionBeforeTreeEvent` [E: packages/coding-agent/src/core/extensions/types.ts:902]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1703] |
| `session_tree` | `{ type: "session_tree"; newLeafId; oldLeafId; summaryEntry?; fromExtension? }` | 通知事件 | `/tree` navigation 完成后触发。 | `SessionTreeEvent` [E: packages/coding-agent/src/core/extensions/types.ts:909]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1707] |

## Agent / Message / Context Events

| 事件名 | payload 字段/签名 | handler 返回值 / 默认 | 含义与使用边界 | 源码证据 |
| --- | --- | --- | --- | --- |
| `context` | `{ type: "context"; messages: AgentMessage[] }` | `ContextEventResult { messages?: AgentMessage[] }` | 每次 LLM call 前。`messages` **不含** system messages;Pi 在 handler 返回后恢复 prompt/tool state。handler 不能靠丢掉 leading system 来卸工具。[E: packages/coding-agent/docs/extensions.md:827] | `ContextEvent` [E: packages/coding-agent/src/core/extensions/types.ts:940]; restore [E: packages/coding-agent/src/core/extensions/runner.ts:1335]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1708] |
| `context_with_system` | `{ type: "context_with_system"; messages: AgentMessage[] }` | `ContextEventResult { messages?: AgentMessage[] }` | 所有 `context` handler 之后。`messages` 是含 system 的完整 transcript,返回值按原样发送。必须保留 index 0 的 system message,否则请求没有 prompt/initial tools。[E: packages/coding-agent/docs/extensions.md:831] [E: packages/coding-agent/docs/extensions.md:844] | `ContextWithSystemEvent` [E: packages/coding-agent/src/core/extensions/types.ts:950]; emit [E: packages/coding-agent/src/core/extensions/runner.ts:1349]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1709] |
| `before_agent_start` | `BeforeAgentStartUserEvent \| BeforeAgentStartCustomEvent`:共同字段 `{ type: "before_agent_start"; readonly systemPrompt; systemPromptOptions }`;`messageType: "user"` 含 `prompt`, `images?`;`messageType: "custom"` 含 `message: CustomMessage` | `BeforeAgentStartEventResult { message?; systemPrompt? }` | 用户 prompt、RPC prompt、`pi.sendUserMessage()` 或空闲状态下 `pi.sendMessage(..., { triggerTurn: true })` 启动 run 前触发;可注入 custom message 或替换 systemPrompt。 | `BeforeAgentStartEvent` [E: packages/coding-agent/src/core/extensions/types.ts:999] [E: packages/coding-agent/src/core/extensions/types.ts:1008] [E: packages/coding-agent/src/core/extensions/types.ts:1015]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1721] |
| `agent_start` | `{ type: "agent_start" }` | 通知事件 | 每个用户 prompt 的 agent loop 开始。 | `AgentStartEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1018]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1725] |
| `agent_end` | `{ type: "agent_end"; messages: AgentMessage[] }` | 通知事件 | 每个用户 prompt 的 agent loop 结束;之后仍可能 retry/compact/queued work。 | `AgentEndEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1023]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1726] |
| `agent_before_settle` | `BoundaryState` + `{ type: "agent_before_settle" }`:`entries`、`continue`、`context`、`outcome` | `BoundaryResult { entries?; continue? }` | 最终可行动边界:可链式追加 `custom` / `custom_message` / `context_edit` / `compaction` draft,并 `continue: true` 请求一次后续 model call。无条件 continue 可能循环。[E: packages/coding-agent/docs/extensions.md:746] [E: packages/coding-agent/docs/extensions.md:748] | `AgentBeforeSettleEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1086]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1727] |
| `agent_settled` | `{ type: "agent_settled"; aborted: boolean }` | 通知事件 | 不会再自动 retry、compact 或消费 queued continuation。`aborted` 表示 run 是否因中止（例如 Escape）结束。handler 看到 `ctx.isIdle() === true`;在此调用 `prompt()` 会推迟到全部 settled handler 结束,避免重入 `agent_start`。 | `AgentSettledEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1091] [E: packages/coding-agent/src/core/extensions/types.ts:1094]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1731] |
| `ui_prompt_start` | `{ type: "ui_prompt_start"; reason: "ui_prompt"; kind: UIPromptKind; title? }` | 通知事件 | 开始等待 blocking user-facing extension UI prompt;`UIPromptKind` 为 `"select" \| "confirm" \| "input" \| "editor" \| "custom"`。 | `UIPromptStartEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1100]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1732] |
| `ui_prompt_end` | `{ type: "ui_prompt_end"; reason: "ui_prompt"; kind: UIPromptKind; title? }` | 通知事件 | 不再等待该 UI prompt span。 | `UIPromptEndEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1108]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1733] |
| `turn_start` | `{ type: "turn_start"; turnIndex: number; timestamp: number }` | 通知事件 | 每个 turn 开始。 | `TurnStartEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1116]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1734] |
| `turn_end` | `BoundaryState` + `{ type: "turn_end"; turnIndex; message; toolResults; messageEntryId; toolResultEntryIds }` | `TurnEndEventResult = BoundaryResult` | 每个 turn 结束。可返回 `{ entries, continue }` 追加结构性 entry 并确保一次后续 provider request。走 `emitBoundary()`,不再走通用 `emit()`。[E: packages/coding-agent/docs/extensions.md:750] | `TurnEndEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1123]; result [E: packages/coding-agent/src/core/extensions/types.ts:1505]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1735] |
| `message_start` | `{ type: "message_start"; message: AgentMessage }` | 通知事件 | user、assistant、toolResult 消息开始。 | `MessageStartEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1133]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1736] |
| `message_update` | `{ type: "message_update"; message; assistantMessageEvent }` | 通知事件 | 只用于 assistant streaming updates。 | `MessageUpdateEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1139]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1737] |
| `message_end` | `{ type: "message_end"; message: AgentMessage }` | `MessageEndEventResult { message?: AgentMessage }` | finalized message;replacement 必须保持相同 `role`。 | `MessageEndEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1146]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1738] |

## Provider / Model / Cache Events

| 事件名 | payload 字段/签名 | handler 返回值 / 默认 | 含义与使用边界 | 源码证据 |
| --- | --- | --- | --- | --- |
| `cache_warming_decision` | `{ type: "cache_warming_decision"; warmCost; missCost; continuationProbability; action }` | `CacheWarmingDecisionEventResult { action?: "warm" \| "stop" }` | 每次 prompt-cache refresh 前。最后一个返回 `action` 的 handler 获胜;不返回则用 pi 的经济学决策。[E: packages/coding-agent/docs/extensions.md:929] | event [E: packages/coding-agent/src/core/cache-warmer.ts:39]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1710] |
| `before_provider_request` | `{ type: "before_provider_request"; payload: unknown }` | `BeforeProviderRequestEventResult = unknown`;`undefined` 表示不替换 | provider-specific payload 构造完成、请求发送前;非 `undefined` 替换 payload。 | `BeforeProviderRequestEvent` [E: packages/coding-agent/src/core/extensions/types.ts:956]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1714] |
| `before_provider_headers` | `{ type: "before_provider_headers"; headers: ProviderHeaders }` | 返回值忽略;设为 `null` 的 header 会被删除 | request headers 已组装但 HTTP call 尚未发送。 | `BeforeProviderHeadersEvent` [E: packages/coding-agent/src/core/extensions/types.ts:966]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1718] |
| `after_provider_response` | `{ type: "after_provider_response"; status: number; headers: Record<string,string> }` | 通知事件 | 每次 provider HTTP response（**含 4xx/5xx 错误响应和每次重试**）触发;成功响应在 stream body 消费前触发。覆盖范围取决于 provider 和 transport。 | `AfterProviderResponseEvent` [E: packages/coding-agent/src/core/extensions/types.ts:975]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1719] |
| `provider_stream_event` | `{ type: "provider_stream_event"; provider; api; model; data: unknown }` | 通知事件 | 每个已解析 provider stream event、Pi 规范化之前。`data` 只读,不是原始 HTTP/SSE 字节;handler 按 stream 顺序 await,慢 handler 拖住消费。[E: packages/coding-agent/docs/extensions.md:910] | `ProviderStreamEvent` [E: packages/coding-agent/src/core/extensions/types.ts:982]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1720] |
| `model_select` | `{ type: "model_select"; model; previousModel; source: "set" \| "cycle" \| "restore" }` | 通知事件 | `/model`、model cycling 或 session restore 改变模型时。 | `ModelSelectEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1192]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1742] |
| `thinking_level_select` | `{ type: "thinking_level_select"; level; previousLevel }` | 通知事件;返回值忽略 | thinking level 变化时。 | `ThinkingLevelSelectEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1200]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1743] |

## Tool Events

| 事件名 | payload 字段/签名 | handler 返回值 / 默认 | 含义与使用边界 | 源码证据 |
| --- | --- | --- | --- | --- |
| `tool_execution_start` | `{ type: "tool_execution_start"; toolCallId; toolName; args; parentToolCallId? }` | 通知事件 | 工具开始执行。`parentToolCallId` 在另一工具(例如 codemode script)发起该 call 时出现。 | `ToolExecutionStartEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1152]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1739] |
| `tool_execution_update` | `{ type: "tool_execution_update"; toolCallId; toolName; args; partialResult; parentToolCallId? }` | 通知事件 | 工具执行期间的 partial/streaming update。 | `ToolExecutionUpdateEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1162]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1740] |
| `tool_execution_end` | `{ type: "tool_execution_end"; toolCallId; toolName; result; isError; durationMs?; parentToolCallId? }` | 通知事件 | 工具完成。`durationMs` 为单调时钟测量的 `execute()` 耗时（毫秒）;工具未实际运行时缺省。 | `ToolExecutionEndEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1173] [E: packages/coding-agent/src/core/extensions/types.ts:1180]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1741] |
| `tool_call` | built-in variants for `bash/powershell/read/edit/write/grep/find/ls` plus `CustomToolCallEvent`;共同字段 `{ type: "tool_call"; toolCallId; parentToolCallId?; toolName; input }` | `ToolCallEventResult { block?; reason?; terminate? }`;也可 mutate `event.input` | agent-loop 先 emit `tool_execution_start`,再 `prepareToolCall` → `beforeToolCall`/`emitToolCall`,然后才 execute。`terminate` 只在该 call 被 block 时参与 batch 早停:仅当本 batch 每个 finalized result 都 `terminate: true` 时才跳过自动 follow-up LLM call。 | `ToolCallEventResult` [E: packages/coding-agent/src/core/extensions/types.ts:1512]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1744] |
| `tool_result` | built-in variants plus `CustomToolResultEvent`;共同字段 `{ type: "tool_result"; toolCallId; parentToolCallId?; toolName; input; content; structuredContent?; details; isError; usage? }` | `ToolResultEventResult { content?; details?; structuredContent?; isError?; usage? }` | 工具执行完成后、`tool_execution_end` 和最终 tool result message 前;patches 按 extension 顺序链式生效。只替换 `content` 而不返回 `structuredContent` 会丢掉旧 structured content。 | `ToolResultEventResult` [E: packages/coding-agent/src/core/extensions/types.ts:1541]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1745] |

## Input / User Bash Events

| 事件名 | payload 字段/签名 | handler 返回值 / 默认 | 含义与使用边界 | 源码证据 |
| --- | --- | --- | --- | --- |
| `user_bash` | `{ type: "user_bash"; command; excludeFromContext; cwd }` | `UserBashEventResult { operations } \| { result }`;`undefined` 继续传播 | `!` / `!!` bash。非法 defined result 或 handler 失败阻断命令,不 fall through 到本地执行。[E: packages/coding-agent/docs/extensions.md:1108] [E: packages/coding-agent/docs/extensions.md:3297] | `UserBashEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1211]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1746] |
| `input` | `{ type: "input"; text; images?; source: "interactive" \| "rpc" \| "extension"; streamingBehavior?: "steer" \| "followUp" }` | `{ action: "continue" } \| { action: "transform"; text; images? } \| { action: "handled" }` | 用户输入到达后,extension commands 之后、skill/template expansion 之前;`handled` 跳过 agent。 | `InputEvent` [E: packages/coding-agent/src/core/extensions/types.ts:1229]; `on()` [E: packages/coding-agent/src/core/extensions/types.ts:1747] |

## Type Guards And Typed Tool Variants

`tool_call` 与 `tool_result` 的 built-in variants 覆盖 `bash`、`powershell`、`read`、`edit`、`write`、`grep`、`find`、`ls`,同时保留 custom tool fallback。源码提供 `isToolCallEventType(...)` overload,其中包括 `isToolCallEventType("powershell", event)`。[E: packages/coding-agent/src/core/extensions/types.ts:1446] [E: packages/coding-agent/src/core/extensions/types.ts:1447] [E: packages/coding-agent/src/core/extensions/types.ts:1457] `tool_result` 侧提供 `isBashToolResult`、`isPowerShellToolResult`、`isReadToolResult`、`isEditToolResult`、`isWriteToolResult`、`isGrepToolResult`、`isFindToolResult`、`isLsToolResult` 八个 built-in result guards。[E: packages/coding-agent/src/core/extensions/types.ts:1401] [E: packages/coding-agent/src/core/extensions/types.ts:1404] [E: packages/coding-agent/src/core/extensions/types.ts:1422]

## Sources

- `packages/coding-agent/src/core/extensions/types.ts`
- `packages/coding-agent/src/core/extensions/runner.ts`
- `packages/coding-agent/src/core/cache-warmer.ts`
- `packages/coding-agent/src/core/mcp-servers.ts`
- `packages/coding-agent/src/core/agent-session.ts`
- `packages/coding-agent/src/extensions/mcp/index.ts`
- `packages/coding-agent/docs/extensions.md`

## 相关

- [surface.extensions.events](../surface/extensions/events.md): extension hook 面的 T1 说明,解释事件族、时序和跨包边界;与本 catalog 同样按 **41** 个 `on()` overload 计数。
- [subsys.coding-agent.extension-runner](../subsystems/coding-agent/extension-runner.md): extension runner 的 handler 分发、`emitBoundary`、`mcp_servers_change` listener、返回值组合和错误处理实现。
- [spine.extension-lifecycle](../spine/extension-lifecycle.md): 从 factory 注册到 `bindCore` / `mcp_servers_change` 的端到端主线,含 41 个 overload 的声明顺序清单。
