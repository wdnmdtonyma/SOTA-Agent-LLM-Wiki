---
id: subsys.coding-agent.tool-wrapper
title: ToolDefinition↔AgentTool 适配
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/tools/render-utils.ts
  - packages/coding-agent/src/core/tools/index.ts
symbols:
  - wrapToolDefinition
  - createToolDefinitionFromAgentTool
  - createAllToolDefinitions
related:
  - spine.tool-call-anatomy
  - surface.extensions.contribution-points
  - ref.tools-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `tool-definition-wrapper` 是 pi-coding-agent 把产品层 `ToolDefinition` 适配成 agent-core `AgentTool` 的薄边界: runtime 只拿执行所需字段, UI/prompt/loadout 元数据（含 `reachesTools`、`directCallError`）与 `sourceInfo` 仍留在 `AgentSession` 的 definition registry。

## 能回答的问题

- `wrapToolDefinition()` 复制哪些字段, 哪些 `ToolDefinition` metadata 不进入 `AgentTool`?
- `ToolContextFactory` 如何为每次调用注入 `(toolCallId, signal) => ExtensionToolContext`?
- `ToolDefinition.reachesTools` 和 `directCallError(toolName, loadout)` 在哪里消费?
- `ToolRenderContext` 的 `outputPad` 和 `durationMs` 由谁填充、怎样用于自渲染工具与耗时行?
- `createToolDefinitionFromAgentTool()` 为什么存在, 它会丢失哪些 metadata?

## 职责边界

`wrapToolDefinition<TDetails>()` 接收 `ToolDefinition<any, TDetails>` 与可选 `ToolContextFactory`, 返回 `AgentTool<any, TDetails>` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:24] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:30]。它复制 `name`、`label`、`description`、`parameters`、`outputSchema`、`constrainedSampling`、`prepareArguments`、`executionMode`, 并把 `execute(toolCallId, params, signal, onUpdate, ctx?)` 转发到 `definition.execute(..., ctx ?? ctxFactory?.(toolCallId, signal))` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:32] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:33] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:34] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:35] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:36] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:37] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:38] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:40] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:46]。`TypeBoxAgentTool<TParams, TDetails>` 保留 TypeBox `Static<TParams>` 的 `prepareArguments` 与 `execute` 类型 [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:10]。

`ToolDefinition` 除模型可见字段外, 还带 `promptSnippet`、`promptGuidelines`、`reachesTools`、`directCallError`、`renderShell`、`renderCall`、`renderResult` [E: packages/coding-agent/src/core/extensions/types.ts:623] [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/extensions/types.ts:702] [E: packages/coding-agent/src/core/extensions/types.ts:714] [E: packages/coding-agent/src/core/extensions/types.ts:717]。`AgentTool` 是 agent-core 的运行时合约, 只承载执行所需字段及可选 `executionMode` [E: packages/agent/src/types.ts:485] [E: packages/agent/src/types.ts:517]。

本子系统不负责 schema 校验、tool batch 调度、事件拦截、截断算法或 TUI 渲染; 这些分别在 agent-core loop、`AgentSession` hooks、各 tool definition 与 UI/export renderer 中完成 [E: packages/agent/src/agent-loop.ts:518] [E: packages/coding-agent/src/core/agent-session.ts:741] [E: packages/coding-agent/src/core/agent-session.ts:742] [E: packages/coding-agent/src/core/agent-session.ts:743]。

## 关键文件

- `packages/coding-agent/src/core/tools/tool-definition-wrapper.ts`: `TypeBoxAgentTool`、`ToolContextFactory`、`wrapToolDefinition()`、`wrapToolDefinitions()` 与 `createToolDefinitionFromAgentTool()` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:10] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:24] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:52] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:65]。
- `packages/coding-agent/src/core/tools/index.ts`: 八个内置工具的 ground truth（`ToolName`、`allToolNames`、`createAllToolDefinitions()`） [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:96] [E: packages/coding-agent/src/core/tools/index.ts:182]。
- `packages/coding-agent/src/core/extensions/types.ts`: `ToolRenderContext`（含 `durationMs`、`outputPad`）、`ToolLoadout`、`ToolDefinition`（含 `reachesTools`、`directCallError`）与 `RegisteredTool` [E: packages/coding-agent/src/core/extensions/types.ts:498] [E: packages/coding-agent/src/core/extensions/types.ts:527] [E: packages/coding-agent/src/core/extensions/types.ts:529] [E: packages/coding-agent/src/core/extensions/types.ts:596] [E: packages/coding-agent/src/core/extensions/types.ts:623] [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/extensions/types.ts:2142]。
- `packages/coding-agent/src/core/extensions/wrapper.ts`: `wrapRegisteredTool()` / `wrapRegisteredTools()` 包装层 [E: packages/coding-agent/src/core/extensions/wrapper.ts:17] [E: packages/coding-agent/src/core/extensions/wrapper.ts:27]。
- `packages/coding-agent/src/core/agent-session.ts`: definition registry、`_directCallError()`、`getAllTools()`（透传 `reachesTools`）、`tool_execution_end.durationMs` 透传 [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/core/agent-session.ts:1497] [E: packages/coding-agent/src/core/agent-session.ts:1653] [E: packages/coding-agent/src/core/agent-session.ts:1663] [E: packages/coding-agent/src/core/agent-session.ts:3775] [E: packages/coding-agent/src/core/agent-session.ts:3886]。
- `packages/coding-agent/src/core/tools/render-utils.ts`: `formatReadLineRange()`、`getTextOutput()`、`startToolTimer()`、`toolTimerText()`（优先读取 `context.durationMs`） [E: packages/coding-agent/src/core/tools/render-utils.ts:33] [E: packages/coding-agent/src/core/tools/render-utils.ts:53] [E: packages/coding-agent/src/core/tools/render-utils.ts:133] [E: packages/coding-agent/src/core/tools/render-utils.ts:146] [E: packages/coding-agent/src/core/tools/render-utils.ts:160]。

## 数据模型与函数

`wrapToolDefinition(definition, ctxFactory?)` 不复制 `promptSnippet`、`promptGuidelines`、`reachesTools`、`directCallError`、`renderShell`、`renderCall` 或 `renderResult` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:31] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:46]。这些元数据留在 `AgentSession._toolDefinitions`:
- `getAllTools()` 返回的 `ToolInfo` 透传 `outputSchema`、`promptGuidelines`、`reachesTools`、`sourceInfo` [E: packages/coding-agent/src/core/agent-session.ts:1653] [E: packages/coding-agent/src/core/agent-session.ts:1658] [E: packages/coding-agent/src/core/agent-session.ts:1663] [E: packages/coding-agent/src/core/agent-session.ts:1664]。
- `directCallError(toolName, loadout)` 由 `AgentSession._installAgentToolHooks()` 挂到 `this.agent.missingToolError`, 当模型直接调用当前回合未暴露的工具时, 依次询问 active tools 的 `directCallError`（如 `codemode` 返回提示改用 `await tools.X(args)`）, 若抛错则 emit `direct_call_error` 事件, 全返回 `undefined` 则回落 `Tool <name> not found` [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/core/agent-session.ts:756] [E: packages/coding-agent/src/core/agent-session.ts:759] [E: packages/coding-agent/src/core/agent-session.ts:764] [E: packages/coding-agent/src/extensions/codemode/tool.ts:252]。

`createToolDefinitionFromAgentTool(tool)` 是反向适配器: 复制 `name`、`label`、`description`、`parameters`、`outputSchema`、`constrainedSampling`、`prepareArguments`、`executionMode`, 并把 `execute` 直接转回 `tool.execute()` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:65] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:71] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:72] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:75]。

`ToolRenderContext` 现含 `durationMs: number | undefined` 与 `outputPad: number` [E: packages/coding-agent/src/core/extensions/types.ts:498] [E: packages/coding-agent/src/core/extensions/types.ts:527] [E: packages/coding-agent/src/core/extensions/types.ts:529]。`ToolExecutionComponent.getRenderContext()` 从最终结果填入 `durationMs`（partial 时为 `undefined`）与配置的 `outputPad`（默认 `1`）; `renderShell: "self"` 的渲染器（如 `edit`）自行应用 `context.outputPad`, 非 self 渲染器由 `renderContainer.setPaddingX(this.outputPad)` 统一设置 [E: packages/coding-agent/src/modes/interactive/components/tool-execution.ts:85] [E: packages/coding-agent/src/modes/interactive/components/tool-execution.ts:124] [E: packages/coding-agent/src/modes/interactive/components/tool-execution.ts:141] [E: packages/coding-agent/src/modes/interactive/components/tool-execution.ts:142] [E: packages/coding-agent/src/modes/interactive/components/tool-execution.ts:302] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:202] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:249]。`agent-loop.ts` 在 `executePreparedToolCall()` 与 `createToolResultMessage()` 中记录并透传 `durationMs`, `toolTimerText()` 在 final 渲染时优先用该单调时钟值 [E: packages/agent/src/agent-loop.ts:844] [E: packages/agent/src/agent-loop.ts:911] [E: packages/agent/src/agent-loop.ts:944] [E: packages/agent/src/types.ts:461] [E: packages/agent/src/types.ts:557] [E: packages/coding-agent/src/core/tools/render-utils.ts:160]。

`AgentToolResult<TDetails>` 把 `content` 与泛型 `details` 放在同一个 envelope 中; wrapper 不解释 `details` [E: packages/agent/src/types.ts:431]。

## 控制流

1. `AgentSession._buildRuntime()` 读取 `imageAutoResize`、`shellCommandPrefix` 和 `shellPath`, 默认调用 `createAllToolDefinitions()`; 若存在 `_baseToolsOverride`, 则用 `createToolDefinitionFromAgentTool()` 合成最小 `ToolDefinition` [E: packages/coding-agent/src/core/agent-session.ts:3886] [E: packages/coding-agent/src/core/agent-session.ts:3894] [E: packages/coding-agent/src/core/agent-session.ts:3898] [E: packages/coding-agent/src/core/agent-session.ts:3901]。
2. extension load 期间, `registerTool()` 将工具存入 `extension.tools` 并调用 `runtime.refreshTools()`（pre-bind 期间为 no-op） [E: packages/coding-agent/src/core/extensions/loader.ts:197] [E: packages/coding-agent/src/core/extensions/loader.ts:310] [E: packages/coding-agent/src/core/extensions/loader.ts:321]。
3. `ExtensionRunner.getAllRegisteredTools()` 按 first-registration-wins 收集扩展工具 [E: packages/coding-agent/src/core/extensions/runner.ts:643]。
4. `AgentSession._refreshToolRegistry()` 合并内置、扩展与 SDK `customTools` 并应用 `_isAllowedTool()`（`_allowedTools` / `_excludedTools` 通配匹配器）过滤, 写入 `_toolDefinitions`、`_toolPromptSnippets`、`_toolPromptGuidelines` [E: packages/coding-agent/src/core/agent-session.ts:3775] [E: packages/coding-agent/src/core/agent-session.ts:3784] [E: packages/coding-agent/src/core/agent-session.ts:3791] [E: packages/coding-agent/src/core/agent-session.ts:3804] [E: packages/coding-agent/src/core/agent-session.ts:3809] [E: packages/coding-agent/src/core/agent-session.ts:3810] [E: packages/coding-agent/src/core/agent-session.ts:3818]。
5. 用 `wrapRegisteredTools()` 分别包装 custom 与 built-in definitions 写入 `_toolRegistry`（同名时 custom 覆盖 built-in）, 再按 `allowedTools` / `includeAllExtensionTools` / `defaultActive` / `_pendingToolNames` 决定激活集合并调 `_setActiveTools()` [E: packages/coding-agent/src/core/agent-session.ts:3827] [E: packages/coding-agent/src/core/agent-session.ts:3828] [E: packages/coding-agent/src/core/agent-session.ts:3840] [E: packages/coding-agent/src/core/agent-session.ts:3842] [E: packages/coding-agent/src/core/agent-session.ts:3854] [E: packages/coding-agent/src/core/agent-session.ts:3872]。
6. agent-core `executeToolCalls()` 调度批次, `prepareToolCall()` 跑 `prepareArguments` 与校验, `executePreparedToolCall()` 调用 `AgentTool.execute()` 并记录 `durationMs`, 经 `createToolResultMessage()` 写入 `ToolResultMessage` [E: packages/agent/src/agent-loop.ts:518] [E: packages/agent/src/agent-loop.ts:694] [E: packages/agent/src/agent-loop.ts:708] [E: packages/agent/src/agent-loop.ts:784] [E: packages/agent/src/agent-loop.ts:824] [E: packages/agent/src/agent-loop.ts:844] [E: packages/agent/src/agent-loop.ts:933]。

## 设计动机与权衡

将执行契约（`AgentTool`）与产品元数据（`ToolDefinition`）拆分, 使 agent-core 保持干净且可复用, 同时让 coding-agent 的 system prompt、TUI renderer、HTML 导出、`reachesTools` 和 `directCallError` 都能从 `_toolDefinitions` 查询完整定义 [E: packages/coding-agent/src/core/agent-session.ts:1653] [E: packages/coding-agent/src/core/export-html/tool-renderer.ts:102] [E: packages/coding-agent/src/core/export-html/tool-renderer.ts:124]。

`ctxFactory` 在每次调用时动态创建 `ExtensionToolContext` 并传入 `(toolCallId, signal)`, 允许工具拿当前 session 状态而不捕获过期 context [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:24] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:46]。

## Gotcha

- `wrapToolDefinition()` 不是事件拦截器; `tool_call` / `tool_result` 与 `missingToolError` 由 `AgentSession._installAgentToolHooks()` 挂在 agent-core hook 上 [E: packages/coding-agent/src/core/agent-session.ts:741] [E: packages/coding-agent/src/core/agent-session.ts:742] [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/extensions/runner.ts:1203] [E: packages/coding-agent/src/core/extensions/runner.ts:1262]。
- 若 `ToolDefinition.execute` 第五个参数 `ctx` 已由调用方传入（如嵌套工具调用）, `wrapToolDefinition()` 直接透传 `ctx` 而不再调 `ctxFactory` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:40] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:46]。
- `render-utils.getTextOutput()` 仅做文本/image fallback 与 ANSI/binary 清理, 不是结果截断 helper [E: packages/coding-agent/src/core/tools/render-utils.ts:53] [E: packages/coding-agent/src/core/tools/render-utils.ts:62] [E: packages/coding-agent/src/core/tools/render-utils.ts:65]。
- `durationMs` 仅在 final result 写入 `ToolRenderContext`; 流式 partial 阶段为 `undefined`, 由 `toolTimerText()` 回落到本地 `setInterval` 计时的 `Elapsed` [E: packages/coding-agent/src/modes/interactive/components/tool-execution.ts:141] [E: packages/coding-agent/src/core/tools/render-utils.ts:148] [E: packages/coding-agent/src/core/tools/render-utils.ts:160]。

## 跨包边界

[spine.tool-call-anatomy](../../spine/tool-call-anatomy.md) 详写 agent-core tool-call 生命周期; [surface.extensions.contribution-points](../../surface/extensions/contribution-points.md) 详写扩展 `registerTool()` API; [ref.tools-catalog](../../reference/tools-catalog.md) 列出八个内置工具全集与 presets。

## Sources

- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/tools/render-utils.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/extensions/wrapper.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/modes/interactive/components/tool-execution.ts
- packages/coding-agent/src/core/export-html/tool-renderer.ts
- packages/coding-agent/src/extensions/codemode/tool.ts
- packages/agent/src/types.ts
- packages/agent/src/agent-loop.ts

## 相关

- [spine.tool-call-anatomy](../../spine/tool-call-anatomy.md): agent-core 的 tool call 调度、校验、执行、partial update 和 tool result message 生成。
- [surface.extensions.contribution-points](../../surface/extensions/contribution-points.md): extension `registerTool()`、event handlers 和 runtime API 的可见面。
- [ref.tools-catalog](../../reference/tools-catalog.md): built-in tool names、definitions 和 catalog 覆盖清单。
