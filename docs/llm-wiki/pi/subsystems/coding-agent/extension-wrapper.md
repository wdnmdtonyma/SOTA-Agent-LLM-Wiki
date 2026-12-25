---
id: subsys.coding-agent.extension-wrapper
title: 扩展贡献适配
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/extensions/wrapper.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
symbols:
  - wrapRegisteredTools
  - ExtensionRuntime
related:
  - surface.extensions.contribution-points
  - subsys.coding-agent.tool-wrapper
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `extensions/wrapper.ts` 是 pi-coding-agent 把 extension-registered `ToolDefinition` 转成 agent-core `AgentTool` 的轻薄适配层: 它通过 `ExtensionRunner.createToolContext(toolCallId, signal)` 为每次工具执行注入最新的 `ExtensionToolContext`(含 `tools` 与 `executeTool()`), 不拦截 `tool_call` / `tool_result` events。

## 能回答的问题

- extension 用 `registerTool()` 注册的 `ToolDefinition` 怎样进入 agent-core runtime?
- `wrapRegisteredTool()` 和 `wrapRegisteredTools()` 分别做什么?
- extension tool 为什么能在 `execute()` 里拿到 `ExtensionToolContext`?
- `ExtensionRuntime` 是 tool wrapper 的输入吗, 还是 runner / loader 的共享运行时?
- `reachesTools`、`directCallError`、`outputSchema` 与 `sourceInfo` 分别在哪里保留与消费?
- `tool_call` / `tool_result` event interception 是不是 `extensions/wrapper.ts` 负责?

## 职责边界

`wrapRegisteredTool(registeredTool, runner)` 接收一个 `RegisteredTool` 和一个 `ExtensionRunner`, 返回 agent-core `AgentTool`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:17] 它直接委托通用 `wrapToolDefinition()`, 并传入 `(toolCallId, signal) => runner.createToolContext(toolCallId, signal)` 作为 `ctxFactory`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:18] [E: packages/coding-agent/src/core/extensions/wrapper.ts:19] 因此这个文件的唯一职责是 context injection: 每次 agent-core 调用工具时, 都通过 runner 动态生成一个 `ExtensionToolContext`(包含 `ExtensionContext` 以及惰性 `tools` getter 与 `executeTool()`)。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:44] [E: packages/coding-agent/src/core/extensions/runner.ts:981]

`wrapRegisteredTools(registeredTools, runner)` 是批量版本: 它对每个 `RegisteredTool` 调用 `wrapRegisteredTool()`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:27] [E: packages/coding-agent/src/core/extensions/wrapper.ts:28] 当前 `wrapper.ts` 不再在 `execute` 外层计算或写入 `addedToolNames`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:17] `sourceInfo` 也不进入 agent-core `AgentTool`; source metadata 以及 `reachesTools`、`directCallError` 留在 `AgentSession` 的 definition registry, 用于 introspection、missing-tool 报错文案、MCP 等待或 renderer lookup。[E: packages/coding-agent/src/core/extensions/types.ts:2142] [E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/core/agent-session.ts:756] [E: packages/coding-agent/src/core/agent-session.ts:1653] [E: packages/coding-agent/src/core/agent-session.ts:1663]

`extensions/wrapper.ts` 不负责 event interception: 它只导入 `wrapToolDefinition`、`ExtensionRunner` 和 `RegisteredTool`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:8] [E: packages/coding-agent/src/core/extensions/wrapper.ts:9] [E: packages/coding-agent/src/core/extensions/wrapper.ts:10] [E: packages/coding-agent/src/core/extensions/wrapper.ts:11] 实际 `tool_call` 和 `tool_result` handler 在 `ExtensionRunner.emitToolCall()` / `emitToolResult()` 中运行。[E: packages/coding-agent/src/core/extensions/runner.ts:1262] [E: packages/coding-agent/src/core/extensions/runner.ts:1203]

## 关键文件

- `packages/coding-agent/src/core/extensions/wrapper.ts`: 本节点权威文件;导出 `wrapRegisteredTool()` 和 `wrapRegisteredTools()`。[E: packages/coding-agent/src/core/extensions/wrapper.ts:17] [E: packages/coding-agent/src/core/extensions/wrapper.ts:27]
- `packages/coding-agent/src/core/extensions/types.ts`: 定义 `ToolDefinition`(含 `reachesTools`、`directCallError`)、`RegisteredTool`、`ExtensionRuntime`、`ExtensionActions` 和 `LoadExtensionsResult.runtime` 等 extension 合约。[E: packages/coding-agent/src/core/extensions/types.ts:623] [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/extensions/types.ts:2142] [E: packages/coding-agent/src/core/extensions/types.ts:2262] [E: packages/coding-agent/src/core/extensions/types.ts:2339] [E: packages/coding-agent/src/core/extensions/types.ts:2366]
- `packages/coding-agent/src/core/tools/tool-definition-wrapper.ts`: 通用 `ToolDefinition` 到 `AgentTool` 的 adapter, 提供 `TypeBoxAgentTool`、`ToolContextFactory`、`wrapToolDefinition()`、`wrapToolDefinitions()` 与 `createToolDefinitionFromAgentTool()`。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:10] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:24] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:65]
- `packages/coding-agent/src/core/extensions/loader.ts`: `registerTool()` 写入 `extension.tools` 并附带 `sourceInfo`, 然后调用 `runtime.refreshTools()`。[E: packages/coding-agent/src/core/extensions/loader.ts:310] [E: packages/coding-agent/src/core/extensions/loader.ts:321]
- `packages/coding-agent/src/core/extensions/runner.ts`: `ExtensionRunner` 持有 `ExtensionRuntime`, 聚合 registered tools, 并提供 `createContext()` 与 `createToolContext()`。[E: packages/coding-agent/src/core/extensions/runner.ts:365] [E: packages/coding-agent/src/core/extensions/runner.ts:643] [E: packages/coding-agent/src/core/extensions/runner.ts:897] [E: packages/coding-agent/src/core/extensions/runner.ts:981]
- `packages/coding-agent/src/core/agent-session.ts`: `_refreshToolRegistry()` 调用 `wrapRegisteredTools()`, `_installAgentToolHooks()` 接通 `agent.missingToolError` 到 `_directCallError()`。[E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:3775] [E: packages/coding-agent/src/core/agent-session.ts:3827] [E: packages/coding-agent/src/core/agent-session.ts:3828]

## 数据模型

`ToolDefinition` 是 extension-facing tool contract: 它包含模型可见的 `name`、`description`、TypeBox `parameters`、`outputSchema`, 路由元数据 `reachesTools`、`directCallError`, 也包含 UI-facing `label`、`renderCall`、`renderResult`, 并且 `execute()` 的第五个参数是 `ExtensionToolContext`。[E: packages/coding-agent/src/core/extensions/types.ts:623] [E: packages/coding-agent/src/core/extensions/types.ts:625] [E: packages/coding-agent/src/core/extensions/types.ts:627] [E: packages/coding-agent/src/core/extensions/types.ts:629] [E: packages/coding-agent/src/core/extensions/types.ts:635] [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/extensions/types.ts:705] [E: packages/coding-agent/src/core/extensions/types.ts:714] [E: packages/coding-agent/src/core/extensions/types.ts:717] `wrapToolDefinition()` 把 `outputSchema` 一并透传到 `AgentTool`, 同时在 `execute()` 时通过 `ctx ?? ctxFactory?.(toolCallId, signal)` 补入 context。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:35] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:44]

`RegisteredTool` 是 loader 保存的结构, 只有 `definition` 和 `sourceInfo` 两个字段。[E: packages/coding-agent/src/core/extensions/types.ts:2142] `wrapRegisteredTools()` 只消费 `definition`; `sourceInfo` 保留在 `AgentSession` 的 definition registry。[E: packages/coding-agent/src/core/agent-session.ts:1654]

`ExtensionRuntime` 是 loader 创建、runner 绑定、extension API 调用的 shared runtime, 类型上等于 `ExtensionRuntimeState & ExtensionActions`。[E: packages/coding-agent/src/core/extensions/types.ts:2339] 它包含 `refreshTools` action: loader 初始化时是 no-op, runner `bindCore()` 后替换为 `AgentSession._refreshToolRegistry()` 入口。[E: packages/coding-agent/src/core/extensions/loader.ts:197] [E: packages/coding-agent/src/core/extensions/runner.ts:422] [E: packages/coding-agent/src/core/extensions/runner.ts:445] `ExtensionRuntime` 本身不是 `wrapRegisteredTools()` 的参数; wrapper 经由 `runner.createToolContext()` 间接读取绑定的 runtime 状态。[E: packages/coding-agent/src/core/extensions/wrapper.ts:19] [I]

`ExtensionRunner.createToolContext(toolCallId, signal)` 在 `createContext()` 返回的新对象上定义惰性 `tools` getter 和 `executeTool()` 方法, 每个访问都先 `runner.assertActive()`, 保证工具执行与嵌套调用读取 bindCore/bindUI 后的最新会话状态。[E: packages/coding-agent/src/core/extensions/runner.ts:897] [E: packages/coding-agent/src/core/extensions/runner.ts:981] [E: packages/coding-agent/src/core/extensions/runner.ts:984]

## 控制流

1. Extension 调用 `pi.registerTool(tool)`; `createExtensionAPI().registerTool()` 先 `assertActive()` 并校验 `parameters` 为非数组 object, 按 `tool.name` 写入 `extension.tools`, 然后调用 `runtime.refreshTools()`。[E: packages/coding-agent/src/core/extensions/loader.ts:310] [E: packages/coding-agent/src/core/extensions/loader.ts:321]
2. Extension load 阶段的 `refreshTools` 是 no-op, `bindCore()` 后才换成真实刷新回调。[E: packages/coding-agent/src/core/extensions/loader.ts:197] [E: packages/coding-agent/src/core/extensions/runner.ts:445]
3. `AgentSession._buildRuntime()` 创建 `ExtensionRunner`, 调用 `_bindExtensionCore()` 与 `_applyExtensionBindings()`, 再调用 `_refreshToolRegistry()`。[E: packages/coding-agent/src/core/agent-session.ts:3927] [E: packages/coding-agent/src/core/agent-session.ts:3934]
4. `_refreshToolRegistry()` 读取 `ExtensionRunner.getAllRegisteredTools()`(同名 extension tool 先到先赢), 合并 SDK `customTools` 并过滤 allowed/excluded 名称。[E: packages/coding-agent/src/core/agent-session.ts:3775] [E: packages/coding-agent/src/core/extensions/runner.ts:643] [E: packages/coding-agent/src/core/extensions/runner.ts:647]
5. `_refreshToolRegistry()` 把 built-in definitions 与 `allCustomTools` 分别通过 `wrapRegisteredTools(..., runner)` 转为 `AgentTool` 写入 `_toolRegistry`, 同名 extension/custom tool 覆盖 built-in。[E: packages/coding-agent/src/core/agent-session.ts:3827] [E: packages/coding-agent/src/core/agent-session.ts:3828]
6. agent-core 调用 `AgentTool.execute(toolCallId, params, signal, onUpdate)` 时, `wrapToolDefinition()` 转发到 `definition.execute(..., ctx ?? ctxFactory?.(toolCallId, signal))`, 触发 `runner.createToolContext(toolCallId, signal)`。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:44] [E: packages/coding-agent/src/core/extensions/wrapper.ts:18]
7. 模型直接调用当前 turn 未声明的工具时, `AgentSession._directCallError()` 按活跃工具顺序调用 `definition.directCallError(name, loadout)` 返回自定义错误提示(首个非 `undefined` 获胜)。[E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/core/agent-session.ts:756] [E: packages/coding-agent/src/core/agent-session.ts:759]

## 设计动机与权衡

把 `ToolDefinition` 与 `AgentTool` 解耦, 让 extension 与 built-in 工具共享同一套 `AgentTool` 运行契约, 而 `pi-agent-core` 不依赖 `ExtensionContext`、`ExtensionToolContext` 或 `sourceInfo`。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27] [E: packages/coding-agent/src/core/extensions/wrapper.ts:8] [I]

`ctxFactory` 每次调用才生成 `ExtensionToolContext` 并传入 `toolCallId` 与 `signal`, 让嵌套工具调用(`ctx.executeTool`)默认继承父调用的 `AbortSignal` 并带正确的 `parentToolCallId`。[E: packages/coding-agent/src/core/extensions/runner.ts:981] [E: packages/coding-agent/src/core/extensions/runner.ts:1004] [I]

同名冲突分两层: runner 聚合多个 extension 工具时 first registration wins, 而 `_refreshToolRegistry()` 写入 runtime registry 时 extension/custom 覆盖 built-in。[E: packages/coding-agent/src/core/extensions/runner.ts:643] [E: packages/coding-agent/src/core/extensions/runner.ts:647] [E: packages/coding-agent/src/core/agent-session.ts:3827] [I]

## Gotcha

- `wrapRegisteredTools()` 不只服务磁盘 extension: `_refreshToolRegistry()` 也会把 built-in definitions 和 SDK `customTools` 包装成 `RegisteredTool` 后一起走这个入口。[E: packages/coding-agent/src/core/agent-session.ts:3827] [E: packages/coding-agent/src/core/agent-session.ts:3828]
- `sourceInfo`、`reachesTools`、`directCallError` 与 UI renderers 都不会复制进 `AgentTool`; 排查来源或元数据需读 `AgentSession.getAllTools()` / `getToolDefinition()`。[E: packages/coding-agent/src/core/agent-session.ts:1653] [E: packages/coding-agent/src/core/agent-session.ts:1658] [E: packages/coding-agent/src/core/agent-session.ts:1663] [E: packages/coding-agent/src/core/agent-session.ts:1668]
- `ExtensionRuntime` 不在 `wrapper.ts` 直接出现; 它描述的是 `runner.createToolContext()` 背后的 shared runtime 生命周期。[E: packages/coding-agent/src/core/extensions/types.ts:2339] [E: packages/coding-agent/src/core/extensions/runner.ts:445] [I]
- `tool_call` / `tool_result` interception 与 `wrapper.ts` 分离, 由 `ExtensionRunner.emitToolCall()` / `emitToolResult()` 处理。[E: packages/coding-agent/src/core/extensions/runner.ts:1262] [E: packages/coding-agent/src/core/extensions/runner.ts:1203]

## 跨包边界

[surface.extensions.contribution-points](../../surface/extensions/contribution-points.md) 覆盖 `registerTool()` 等面向 extension 作者的贡献面 API; 本节点只说明注册后的 `RegisteredTool` 如何适配为 `AgentTool`。

[subsys.coding-agent.tool-wrapper](tool-wrapper.md) 覆盖 `tool-definition-wrapper.ts` 的通用 `ToolDefinition` 到 `AgentTool` 转换(`TypeBoxAgentTool`、`wrapToolDefinition()`、`createToolDefinitionFromAgentTool()`); 本节点只覆盖 `extensions/wrapper.ts` 绑定 `runner.createToolContext()` 的一层。[E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:10] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27]

`pi-agent-core` 边界是 `AgentTool`; `pi-tui` 渲染钩子(`renderCall`/`renderResult`)留在 coding-agent definition registry。[E: packages/coding-agent/src/core/extensions/wrapper.ts:8] [E: packages/coding-agent/src/core/extensions/types.ts:714] [E: packages/coding-agent/src/core/extensions/types.ts:717] [I]

## Sources

- packages/coding-agent/src/core/extensions/wrapper.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts

## 相关

- [surface.extensions.contribution-points](../../surface/extensions/contribution-points.md): extension 可见的 `registerTool()` / event / command / provider contribution API。
- [subsys.coding-agent.tool-wrapper](tool-wrapper.md): 通用 `ToolDefinition` 与 agent-core `AgentTool` 之间的 adapter 行为。
