---
id: ref.tool-wire-protocol
title: 工具线协议参考（@opencode/ai）
kind: reference
tier: T3
v: v2
source:
  - packages/ai/src/tool.ts
  - packages/ai/src/tool-runtime.ts
  - packages/ai/src/tool-updates.ts
  - packages/ai/src/tool-history.ts
  - packages/ai/src/async-tools.ts
  - packages/ai/src/schema/tools.ts
  - packages/ai/src/schema/messages.ts
symbols:
  - tool
  - build
  - compiled
  - project
  - ToolDefinition
  - ToolNamespace
  - ToolEntry
  - ToolResultValue
  - ToolChoice
  - ToolChanges
  - ToolCallPart
  - ToolResultPart
  - Freeform
  - ToolRuntime.dispatch
  - runTools
  - planToolUpdates
  - foldToolUpdates
  - flattenTools
  - withdrawnTools
  - normalizeToolHistory
  - asyncToolsEnabled
  - applyAsyncTools
related:
  - ref.tool-interface
  - model-layer.llm-tools
  - model-layer.llm-protocols
  - subsys.tools.v2
  - spine.v2-provider-turn
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `@opencode/ai` 定义了模型请求/响应边界的规范工具线协议：`ToolDefinition`/`ToolNamespace`/`ToolResultValue` schema、支持 Effect 与 Promise 双入口的 `tool()` 构造器、无 IO 调度器 `ToolRuntime.dispatch`、增量工具声明规划器 `planToolUpdates`、历史一致性修复 `normalizeToolHistory` 以及异步工具降级器 `applyAsyncTools`。

## 能回答的问题

- `@opencode/ai` 中 `ToolDefinition`、`ToolNamespace`、`ToolResultValue`、`ToolChoice` 与 `ToolCallPart`/`ToolResultPart` 的线字段是什么？
- Freeform 工具（`text`/`regex`/`lark`）如何校验目标字段并兼容多参数场景？
- `ToolRuntime.dispatch` 如何处理 Effect、Promise 与同步工具、以及输入校验失败 vs 输出校验失败的差异？
- `Message.tools(...)` 增量声明在支持/不支持原地更新的协议路由上如何被 `planToolUpdates` 折叠或保留？
- `normalizeToolHistory` 与 `applyAsyncTools` 如何保证跨模型切换时历史消息始终合法？

## 1. 核心线 Schema（`packages/ai/src/schema/{tools,messages}.ts`）

| Schema | 关键字段 | 说明 |
|---|---|---|
| `ToolDefinition` | `type: "tool"`、`name`、`description`、`inputSchema: JsonSchema`、`outputSchema?`、`freeform?`、`cache?`、`native?`、`async?` | 单一工具声明；`ToolDefinition.freeformField` 校验 `freeform.field`（或唯一属性）为必填 `string` [E: packages/ai/src/schema/tools.ts:47-89] |
| `ToolNamespace` | `type: "namespace"`、`name`、`description?`、`tools: ToolEntry[]` | 递归命名空间容器（用 `Schema.suspend` 声明）[E: packages/ai/src/schema/tools.ts:93-118] |
| `ToolEntry` | `ToolDefinition \| ToolNamespace` | 按 `type` 判别的联合 [E: packages/ai/src/schema/tools.ts:123-134] |
| `Freeform` | 复用 `@opencode/schema/tool` 的 `Tool.Freeform` | `text` / `regex(pattern)` / `lark(grammar)`，可选 `field` 命名目标必填字符串参数 [E: packages/ai/src/schema/tools.ts:44-45] |
| `ToolResultValue` | `type: "json" \| "text" \| "error"`（`value: unknown`）或 `type: "content"`（`value: Tool.Content[]`） | `ToolResultValue.make` 自动将原始值规范化 [E: packages/ai/src/schema/tools.ts:7-35] |
| `ToolChoice` | `{ type: "auto" \| "none" \| "required", disableParallelToolUse? }` 或 `{ type: "tool", name, disableParallelToolUse? }` | 控制模型是否/如何调用工具 [E: packages/ai/src/schema/messages.ts:461-474] |
| `ToolChanges` | `{ add: ToolEntry[], remove: string[] }` | 挂在 `SystemMessage.tools` 上，通过 `Message.tools(...)` 构造 [E: packages/ai/src/schema/messages.ts:242-246] [E: packages/ai/src/schema/messages.ts:449-454] |
| `ToolCallPart` | `type: "tool-call"`、`id`、`name`、`namespace?`、`input`、`providerExecuted?`、`cache?`、`native?` | `providerExecuted: true` 表示服务端托管/执行调用（不进本地待响应集合）；解码仍兼容已弃用的 `providerMetadata` [E: packages/ai/src/schema/messages.ts:115-133] |
| `ToolResultPart` | `type: "tool-result"`、`id`、`name`、`namespace?`、`result: ToolResultValue`、`running?: true`、`providerExecuted?`、`cache?`、`native?` | `running: true` 标记异步工具的中间结果 [E: packages/ai/src/schema/messages.ts:137-167] |

## 2. 工具构造与编译（`packages/ai/src/tool.ts`）

- **`tool(config)` / `build(config)`**：构建不带内部可变状态的透明工具对象（`name`、`description`、`input`、`output?`、`execute?`、`toModelOutput?`、`freeform?`、`async?`），在构造期立即调用 `compiled(result)` 以提前暴露非法 `freeform` 或不支持 JSON Schema 的 Standard Schema 错误 [E: packages/ai/src/tool.ts:221-262]。
- **Schema 约束**：`ToolSchema` 要求 `DecodingServices: never` 与 `EncodingServices: never`，确保线层工具自包含 [E: packages/ai/src/tool.ts:22-27]。
- **结果投影 `project()`**：若提供 `toModelOutput({ id, input, output })`，单条 `text` 项降为 `{ type: "text", value }`，其余返回 `{ type: "content", value }`；否则交由 `defaultToolResultValue(output)` 处理 [E: packages/ai/src/tool.ts:291-294]。
- **无参空 struct 修正**：同 Core 运行时一样，`emptyInputJsonSchema` 将 Effect 生成的 `{ not: { type: "null" } }` 重写为 `{ type: "object", properties: {}, additionalProperties: false }` [E: packages/ai/src/tool.ts:346-349]。
- **Standard Schema 校验**：支持同步与异步 `~standard.validate`，并把异常和 issues 统一映射为 `Schema.SchemaError`；缺少 `~standard.jsonSchema` 时直接抛出带文档提示的 `Error` [E: packages/ai/src/tool.ts:380-445]。
- **缓存**：`compiledTools` 为 `WeakMap<Omit<Tool, "execute">, CompiledTool>`，每个工具对象只编译一次 [E: packages/ai/src/tool.ts:272-279]。

## 3. 运行时调度（`packages/ai/src/tool-runtime.ts`）

- **`ToolRuntime.dispatch(tools, call)`**：按 `namespace ? "${namespace}.${name}" : name` 匹配工具；找不到工具或缺少 `execute` 均返回 `{ type: "error", value }` 而非失败 Effect [E: packages/ai/src/tool-runtime.ts:25-37]。
- **输入 vs 输出错误语义**：输入解码失败转化为 `ToolFailure` 并作为 `{ type: "error", value }` 回传给模型自修正；工具输出编码失败则视为工具自身 bug，失败为 `AIError`（`AIError.InvalidOutput`）[E: packages/ai/src/tool-runtime.ts:89-112]。
- **三态处理器支持**：`invoke()` 同时支持同步返回值、PromiseLike 与 Effect，并向 Promise 工具注入 `AbortController.signal`（在 fiber interrupt 时触发 `controller.abort()`）[E: packages/ai/src/tool-runtime.ts:69-85]。
- **`runTools(tools, calls)`**：以 `concurrency: "unbounded"` 并发执行一个 step 的所有工具调用并按调用顺序返回结果；自带 `error` 字段的 `PendingCall` 不执行直接回传错误 [E: packages/ai/src/tool-runtime.ts:50-56]。

## 4. 增量工具更新（`packages/ai/src/tool-updates.ts`）

请求顶层 `tools` 等价于一条前置 `Message.tools({ add: tools })`；所有 `SystemMessage.tools` 组成一条按消息顺序演化的声明序列：

- **`planToolUpdates(request)`**：读取 `httpApi(request.model)?.protocol.toolUpdates` 与 `model.capabilities?.tools?.updates` 的交集 [E: packages/ai/src/tool-updates.ts:37]。仅当某条更新位于首条非 system 消息**之后**、其涉及的变更类型（`add` / `replace` / `remove`）全被交集支持、每个工具满足 `encoding.declarable` 且 `encoding.placeable` 返回 `true` 时，才原地保留该 marker；其余直到最后一条不可原地发送的 marker 为止（`cut`）全部折叠进顶层 `request.tools` [E: packages/ai/src/tool-updates.ts:59-111]。
- **`foldToolUpdates(request)`**：把所有 marker 全部折叠进顶层 `request.tools`（供不支持原地变更的协议使用）[E: packages/ai/src/tool-updates.ts:62]。
- **`foldTools(tools, add, remove)`**：先按名删除，再让新增项原地替换同名工具或追加到末尾 [E: packages/ai/src/tool-updates.ts:43-49]。
- **`flattenTools(tools)`**：将嵌套 `ToolNamespace` 路径用 `_` 展平为 `ToolDefinition[]`（后出现同名覆盖）[E: packages/ai/src/tool-updates.ts:130-134]。
- **`withdrawnTools(before, after)`**：计算展平后从 `before` 移除（含被重定义命名空间丢弃）的工具名列表 [E: packages/ai/src/tool-updates.ts:140]。

## 5. 工具历史归一化（`packages/ai/src/tool-history.ts`）

`normalizeToolHistory(messages)` 在送往供应商前保证调用与结果严格配对 [E: packages/ai/src/tool-history.ts:6-47]：

1. 追踪所有非 `providerExecuted` 的 `tool-call` 到 `pending` 映射。
2. 当遇到下一条 `user` / `assistant` 消息或消息流结束时，若仍有未响应调用，合成一条 `ToolMessage`（`resultType: "error"`，`value: "Tool result missing"`）[E: packages/ai/src/tool-history.ts:4] [E: packages/ai/src/tool-history.ts:16-23] [E: packages/ai/src/tool-history.ts:51-59]。
3. 当 `pending.size > 0` 时，中途插入的 `system` 更新先暂存到 `held`，等所有挂起调用得到结果后再释放，防止破坏供应商要求的 call→result 紧邻约束 [E: packages/ai/src/tool-history.ts:10-14] [E: packages/ai/src/tool-history.ts:32-34]。
4. 对齐 `tool-result` 的 `name`/`namespace` 与对应 `tool-call`；空文本、空错误、`undefined` JSON 或过滤空文本后为空的 `content` 数组统一替换为 `"(no tool output)"` [E: packages/ai/src/tool-history.ts:3] [E: packages/ai/src/tool-history.ts:77-92]。

## 6. 异步工具协议降级（`packages/ai/src/async-tools.ts`）

- **`asyncToolsEnabled(request)`**：仅当 `httpApi(request.model)?.protocol.asyncTools === true` 且 `request.model.capabilities?.tools?.async === true` 时为真 [E: packages/ai/src/async-tools.ts:19]。
- **`applyAsyncTools(request)`**：未启用时，调用 `foldResults` 将某调用的最终结果原地替换其首次 `running: true` 结果并丢弃后续重复项（仍运行中的调用剥离 `running` 当普通结果发送）；若移除 tool 消息导致两条 `assistant` 消息相邻，则合并其 `content` 以维持角色交替；同时剥离所有工具定义（含 `SystemMessage.tools.add`）上的 `async` 字段 [E: packages/ai/src/async-tools.ts:23-85]。

## Sources

- `packages/ai/src/tool.ts`
- `packages/ai/src/tool-runtime.ts`
- `packages/ai/src/tool-updates.ts`
- `packages/ai/src/tool-history.ts`
- `packages/ai/src/async-tools.ts`
- `packages/ai/src/schema/tools.ts`
- `packages/ai/src/schema/messages.ts`

## 相关

- [工具接口参考](./tool-interface.md)
- [LLM 工具适配子系统](../subsystems/model-layer/llm-tools.md)
- [LLM 协议引擎与各家协议](../subsystems/model-layer/llm-protocols.md)
- [Tool 注册与执行子系统（V2）](../subsystems/tools/v2.md)
- [V2 Provider Turn 流程](../spine/v2-provider-turn.md)
