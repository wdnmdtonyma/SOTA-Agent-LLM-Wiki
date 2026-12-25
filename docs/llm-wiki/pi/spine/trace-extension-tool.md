---
id: spine.trace-extension-tool
title: trace:扩展贡献一个工具端到端
kind: flow
tier: T0
pkg: coding-agent
source:
  - packages/coding-agent/src/extensions/codemode/index.ts
  - packages/coding-agent/src/extensions/codemode/tool.ts
  - .pi/extensions/redraws.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/extensions/wrapper.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/agent/src/types.ts
  - packages/agent/src/agent-loop.ts
symbols:
  - registerTool
  - wrapToolDefinition
  - wrapRegisteredTool
  - TypeBoxAgentTool
  - ExtensionContext
  - ExtensionToolContext
  - createToolContext
related:
  - spine.extension-lifecycle
  - surface.extensions.contribution-points
  - subsys.coding-agent.extension-wrapper
  - spine.tool-call-anatomy
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `spine.trace-extension-tool` 追踪一个 extension tool 怎样从 `pi-coding-agent` 的 `registerTool` contribution point 进入 `pi-agent-core` 的 `AgentTool.execute` 调用路径。内置 `createCodemodeExtension` 是真实 `registerTool` 示例；`.pi/extensions/redraws.ts` 只 `registerCommand`，不是 tool 示例。

## 能回答的问题

- 扩展调用 `registerTool` 后，tool definition 被存在哪里？
- `ExtensionRunner` 怎样收集多个扩展贡献的工具，同名工具怎样处理？
- `ToolDefinition` 怎样通过 `wrapToolDefinition` 变成 agent-core 可执行的 `AgentTool`？
- extension tool 的 `ExtensionToolContext` 是什么时候注入的？
- 新注册的扩展工具怎样进入 active tools，然后被模型调用？`defaultActive: false` 会怎样？
- `.pi/extensions/redraws.ts` 是否真的是一个 `registerTool` dogfood 示例？

```mermaid
flowchart TD
 A["Extension factory receives ExtensionAPI"] --> B["pi.registerTool(ToolDefinition)"]
 B --> C["extension.tools Map stores RegisteredTool"]
 C --> D["ExtensionRunner.getAllRegisteredTools()"]
 D --> E["AgentSession._refreshToolRegistry()"]
 E --> F["wrapRegisteredTools(..., runner)"]
 F --> G["wrapRegisteredTool -> wrapToolDefinition + createToolContext(toolCallId, signal)"]
 G --> H["AgentTool in _toolRegistry / active tools"]
 H --> I["agent-core AgentContext.tools"]
 I --> J["prepareToolCall finds tool by name"]
 J --> K["executePreparedToolCall calls AgentTool.execute"]
 K --> L["ToolDefinition.execute(..., ctxFactory(toolCallId, signal))"]

 CM["createCodemodeExtension"] --> B
 R[".pi/extensions/redraws.ts"] --> S["registerCommand('tui') only"]
 S -. "not a tool example [I]" .-> B
```

## 端到端路径

1. Extension loading creates an `Extension` object with empty contribution maps, including `tools: new Map()` and `commands: new Map()`。[E: packages/coding-agent/src/core/extensions/loader.ts:664] [E: packages/coding-agent/src/core/extensions/loader.ts:667] The loader then creates an `ExtensionAPI` for that extension and calls the extension factory with that API。[E: packages/coding-agent/src/core/extensions/loader.ts:682] [E: packages/coding-agent/src/core/extensions/loader.ts:684]

2. The `ExtensionAPI.registerTool` contract accepts a `ToolDefinition` and returns `void`。[E: packages/coding-agent/src/core/extensions/types.ts:1754] [E: packages/coding-agent/src/core/extensions/types.ts:1756] The loader implementation rejects a non-object `parameters` schema, stores the definition under `tool.name`, preserves `sourceInfo`, and calls `runtime.refreshTools()`。[E: packages/coding-agent/src/core/extensions/loader.ts:310] [E: packages/coding-agent/src/core/extensions/loader.ts:312] [E: packages/coding-agent/src/core/extensions/loader.ts:317] [E: packages/coding-agent/src/core/extensions/loader.ts:318] [E: packages/coding-agent/src/core/extensions/loader.ts:319] [E: packages/coding-agent/src/core/extensions/loader.ts:321]

3. During initial extension loading, `refreshTools` is a no-op function on the shared runtime。[E: packages/coding-agent/src/core/extensions/loader.ts:197] After `AgentSession` binds core actions, `runner.bindCore` replaces runtime actions with session-backed implementations, including `refreshTools`。[E: packages/coding-agent/src/core/extensions/runner.ts:422] [E: packages/coding-agent/src/core/extensions/runner.ts:445] `AgentSession` supplies that action as `_refreshToolRegistry()`。[E: packages/coding-agent/src/core/agent-session.ts:3706]

4. `ExtensionRunner.getAllRegisteredTools()` walks loaded extensions and reads each extension's `tools` map。[E: packages/coding-agent/src/core/extensions/runner.ts:643] [E: packages/coding-agent/src/core/extensions/runner.ts:645] [E: packages/coding-agent/src/core/extensions/runner.ts:646] When multiple extensions register the same tool name, the first encountered registration wins because the runner only sets a name that is not already present。[E: packages/coding-agent/src/core/extensions/runner.ts:647] [E: packages/coding-agent/src/core/extensions/runner.ts:648]

5. `AgentSession._refreshToolRegistry()` pulls extension tools from `this._extensionRunner.getAllRegisteredTools()` and merges them with SDK custom tools before filtering by allowed/excluded tool names。[E: packages/coding-agent/src/core/agent-session.ts:3775] [E: packages/coding-agent/src/core/agent-session.ts:3784] [E: packages/coding-agent/src/core/agent-session.ts:3787] [E: packages/coding-agent/src/core/agent-session.ts:3791] The same method starts a definition registry from built-in tools and then overwrites entries by custom or extension tool name, so an allowed extension tool can replace a built-in registry entry with the same name at the `ToolDefinition` layer。[E: packages/coding-agent/src/core/agent-session.ts:3792] [E: packages/coding-agent/src/core/agent-session.ts:3803] [E: packages/coding-agent/src/core/agent-session.ts:3804]

6. The session wraps all custom/extension definitions with `wrapRegisteredTools(allCustomTools, runner)` and wraps built-ins through the same helper。[E: packages/coding-agent/src/core/agent-session.ts:3827] [E: packages/coding-agent/src/core/agent-session.ts:3828] `wrapRegisteredTools` only maps each `RegisteredTool` through `wrapRegisteredTool`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:27] [E: packages/coding-agent/src/core/extensions/wrapper.ts:28] `wrapRegisteredTool` calls `wrapToolDefinition(registeredTool.definition, (toolCallId, signal) => runner.createToolContext(toolCallId, signal))`；context factory 在 **execute 时** 才跑，不在注册时捕获。[E: packages/coding-agent/src/core/extensions/wrapper.ts:17] [E: packages/coding-agent/src/core/extensions/wrapper.ts:18]

7. `wrapToolDefinition` 是 coding-agent `ToolDefinition` 到 agent-core `AgentTool` 的窄适配器（同文件另导出 `TypeBoxAgentTool` 以用 TypeBox `Static` 键入内置工具）：它拷贝 `name`、`label`、`description`、`parameters`、`outputSchema`、`constrainedSampling`、`prepareArguments`、`executionMode`。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:10] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:32] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:35] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:36] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:37] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39] 其 `execute` adapter 调原 `definition.execute(...)`，并把 `ctx ?? ctxFactory?.(toolCallId, signal)` 作为第五个 `ExtensionToolContext` 参数注入。agent-core 只传四个参数，所以产品路径依赖 factory。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:40] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:46]

8. `ExtensionRunner.createToolContext(toolCallId, signal)` 在 `createContext()` 之上加上 `tools` 与 `executeTool()`，供 nested tool 调用。`createContext()` 本身用 lazy getters 提供 `ui`、`mode`、`hasUI`、`cwd`、`sessionManager`、`modelRegistry`、`model`、`signal`，以及 `abort` / `compact` / `getSystemPrompt` 等 runtime actions。[E: packages/coding-agent/src/core/extensions/runner.ts:981] [E: packages/coding-agent/src/core/extensions/runner.ts:984] [E: packages/coding-agent/src/core/extensions/runner.ts:897] [E: packages/coding-agent/src/core/extensions/runner.ts:902] [E: packages/coding-agent/src/core/extensions/runner.ts:946] [E: packages/coding-agent/src/core/extensions/runner.ts:950] [E: packages/coding-agent/src/core/extensions/runner.ts:966] [E: packages/coding-agent/src/core/extensions/runner.ts:970]

9. `_refreshToolRegistry()` 先用 wrapped built-ins 建 `_toolRegistry`，再按 name set wrapped extension/custom tools，所以 runtime `AgentTool` map 对通过 filter 的重名工具使用 extension/custom 实现。[E: packages/coding-agent/src/core/agent-session.ts:3840] [E: packages/coding-agent/src/core/agent-session.ts:3841] [E: packages/coding-agent/src/core/agent-session.ts:3842] 没有显式 `activeToolNames` override 时，只有 `_isActivatedOnRegistration(name)` 为 true 的新名字会被 append：exposure 必须是 `direct` 或 `model-only`，且 `defaultActive !== false`。[E: packages/coding-agent/src/core/agent-session.ts:3862] [E: packages/coding-agent/src/core/agent-session.ts:3864] [E: packages/coding-agent/src/core/agent-session.ts:3876] [E: packages/coding-agent/src/core/agent-session.ts:3882] 最后 `this._setActiveTools([...new Set(nextActiveToolNames)])` 应用去重后的 active set。[E: packages/coding-agent/src/core/agent-session.ts:3872]

10. On the agent-core side, `AgentContext.tools` is an array of `AgentTool` objects。[E: packages/agent/src/types.ts:525] `prepareToolCall` checks `signal?.aborted` first（早于 hooks，#9986），then resolves the model-requested tool by `toolCall.name` in `currentContext.tools`；missing tools consult `config.missingToolError`（产品层接到活跃工具的 `directCallError`）。[E: packages/agent/src/agent-loop.ts:718] [E: packages/agent/src/agent-loop.ts:725] [E: packages/agent/src/agent-loop.ts:726] [E: packages/agent/src/agent-loop.ts:729] [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:750] `executePreparedToolCall` invokes `prepared.tool.execute(toolCallId, args, signal, onUpdate)`（四个参数）并记录 `durationMs`，随后写入 `tool_execution_end` 与 `ToolResultMessage`。[E: packages/agent/src/agent-loop.ts:835] [E: packages/agent/src/agent-loop.ts:836] [E: packages/agent/src/agent-loop.ts:839] [E: packages/agent/src/agent-loop.ts:844] [E: packages/agent/src/agent-loop.ts:929] [E: packages/agent/src/agent-loop.ts:944] For an extension tool, that `execute` is the wrapper from step 7, so the final call re-enters the extension's `ToolDefinition.execute` with a fresh `ExtensionToolContext`。[I]

## `ToolDefinition` 是扩展工具的产品层合约

`ToolDefinition` carries the model-facing and product-facing fields: `name`, `label`, `description`, TypeBox `parameters`, optional `outputSchema`, optional `prepareArguments`, optional `exposure` / `reachesTools` / `defaultActive` / `directCallError`, optional `executionMode`, and an `execute` method that receives `ExtensionToolContext` as its fifth parameter。[E: packages/coding-agent/src/core/extensions/types.ts:623] [E: packages/coding-agent/src/core/extensions/types.ts:625] [E: packages/coding-agent/src/core/extensions/types.ts:635] [E: packages/coding-agent/src/core/extensions/types.ts:648] [E: packages/coding-agent/src/core/extensions/types.ts:653] [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:677] [E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/extensions/types.ts:702] [E: packages/coding-agent/src/core/extensions/types.ts:705] [E: packages/coding-agent/src/core/extensions/types.ts:710]

`AgentTool` is the reusable `pi-agent-core` contract: it extends the provider `Tool` shape with `label`, optional `prepareArguments`, optional `outputSchema?: object`, `execute`（四参数，无 ExtensionContext，`params` 经 `@earendil-works/pi-schema` 的 `AgentToolParams` 键入）, and optional `executionMode`；执行结果与 `tool_execution_end` 事件均支持可选 `durationMs`。[E: packages/agent/src/types.ts:476] [E: packages/agent/src/types.ts:485] [E: packages/agent/src/types.ts:487] [E: packages/agent/src/types.ts:497] [E: packages/agent/src/types.ts:502] [E: packages/agent/src/types.ts:517] [E: packages/agent/src/types.ts:461] [E: packages/agent/src/types.ts:557] The package boundary is therefore explicit: `pi-coding-agent` owns extension API, source metadata, prompt snippets, UI renderers, `reachesTools`, `directCallError`, and `ExtensionToolContext`; `pi-agent-core` only needs an `AgentTool` array in `AgentContext.tools`（及可选 `missingToolError`）to validate and execute tool calls。[I]

## 真实 `registerTool` 示例 vs `.pi/extensions/redraws.ts`

内置 `createCodemodeExtension` 调用 `pi.registerTool({ ...createCodemodeToolDefinition(...), defaultActive: false })`，传入 `getPendingNamespaces` 并另注册 `before_agent_start` handler 维护 prompt section；工具定义本身实现了 `directCallError` 与 `reachesTools: () => []`（因 `codemode` 自己等待 pending namespaces）。`defaultActive: false` 使 `_isActivatedOnRegistration` 为 false，因此 registry refresh **不会**因为新名字自动把它加入 active set；需要 `--tools`、`defaultTools` 或 `setActiveTools()`（MCP 扩展也会在需要时激活它）。[E: packages/coding-agent/src/extensions/codemode/index.ts:37] [E: packages/coding-agent/src/extensions/codemode/index.ts:42] [E: packages/coding-agent/src/extensions/codemode/index.ts:46] [E: packages/coding-agent/src/extensions/codemode/index.ts:53] [E: packages/coding-agent/src/extensions/codemode/index.ts:55] [E: packages/coding-agent/src/extensions/codemode/tool.ts:268] [E: packages/coding-agent/src/extensions/codemode/tool.ts:271] [E: packages/coding-agent/src/core/agent-session.ts:3882]

The indexed source `.pi/extensions/redraws.ts` imports `ExtensionAPI` and exports a default extension factory，[E: .pi/extensions/redraws.ts:7] [E: .pi/extensions/redraws.ts:10] but the contribution it makes is `pi.registerCommand("tui", ...)`，not `pi.registerTool(...)`。[E: .pi/extensions/redraws.ts:11] Its handler reads TUI redraw stats through `ctx.ui.custom` and notifies the user, so this file demonstrates command/UI extension behavior rather than an LLM-callable tool contribution。[E: .pi/extensions/redraws.ts:13] [E: .pi/extensions/redraws.ts:16] [E: .pi/extensions/redraws.ts:21] Treating `redraws.ts` as a concrete `registerTool` example would be unsupported by the current source。[I]

## 关键决策点

- Contribution collection is definition-first: extension registration stores `ToolDefinition` plus `sourceInfo`, and session refresh later adapts definitions into `AgentTool`s。[E: packages/coding-agent/src/core/extensions/loader.ts:318] [E: packages/coding-agent/src/core/extensions/loader.ts:319] [E: packages/coding-agent/src/core/agent-session.ts:3827]
- Duplicate names have two visible tie-breakers: `ExtensionRunner.getAllRegisteredTools()` keeps the first extension registration per name, while `_toolRegistry` later lets surviving extension/custom tools override built-ins by map assignment。[E: packages/coding-agent/src/core/extensions/runner.ts:647] [E: packages/coding-agent/src/core/agent-session.ts:3840] [E: packages/coding-agent/src/core/agent-session.ts:3842]
- `ExtensionToolContext` is not captured when the extension registers the tool; it is produced by `runner.createToolContext(toolCallId, signal)` at execution time through the wrapper's context factory。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:40] [E: packages/coding-agent/src/core/extensions/wrapper.ts:18] [E: packages/coding-agent/src/core/extensions/runner.ts:981]
- New extension tools become active without a separate explicit `setActiveTools` call only when `_isActivatedOnRegistration` is true（`direct`/`model-only` 且 `defaultActive !== false`）。`codemode` 这类 `defaultActive: false` 工具不会自动激活。[E: packages/coding-agent/src/core/agent-session.ts:3862] [E: packages/coding-agent/src/core/agent-session.ts:3882] [E: packages/coding-agent/src/extensions/codemode/index.ts:53]

## 指向 T1/T2 深挖

- `spine.extension-lifecycle`: should cover how extension files are discovered, imported, cached, reloaded, and invalidated before contribution maps reach this trace.
- `surface.extensions.contribution-points`: should catalog `registerTool`, `registerCommand`, `registerShortcut`, `registerProvider`, and other `ExtensionAPI` contribution methods.
- `subsys.coding-agent.extension-wrapper`: should detail `wrapRegisteredTool(s)`, context factory behavior, and how extension rendering/interception stays outside the agent-core tool contract.
- `spine.tool-call-anatomy`: covers the lower-level `AgentTool` prepare/validate/execute/result loop after the active tool has reached `AgentContext.tools`.

## Sources

- packages/coding-agent/src/extensions/codemode/index.ts —— 真实 `registerTool` 示例（`defaultActive: false`）
- packages/coding-agent/src/extensions/codemode/tool.ts —— `directCallError` 与 `reachesTools` 示例
- .pi/extensions/redraws.ts —— 反例（此 dogfood 扩展 `registerCommand` 而非 `registerTool`；见正文「真实 `registerTool` 示例 vs `.pi/extensions/redraws.ts`」节）
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/src/core/extensions/wrapper.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/agent/src/types.ts
- packages/agent/src/agent-loop.ts

## 相关

- [spine.extension-lifecycle](extension-lifecycle.md) - 扩展发现、加载、replaceable 内置与 bindCore。
- [surface.extensions.contribution-points](../surface/extensions/contribution-points.md) - `ExtensionAPI` 贡献点 catalog。
- [subsys.coding-agent.extension-wrapper](../subsystems/coding-agent/extension-wrapper.md) - `wrapRegisteredTool` 与 context factory。
- [spine.tool-call-anatomy](tool-call-anatomy.md) - `AgentTool` prepare/validate/execute/result。
