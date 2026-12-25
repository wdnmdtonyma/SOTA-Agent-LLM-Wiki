---
id: model-layer.llm-tools
title: "@opencode/ai 工具定义、执行运行时、增量更新、历史规整与循环"
kind: subsystem
tier: T2
v: v2
source:
  - packages/ai/src/tool.ts
  - packages/ai/src/tool-runtime.ts
  - packages/ai/src/tool-updates.ts
  - packages/ai/src/tool-history.ts
  - packages/ai/src/async-tools.ts
  - packages/ai/src/loop.ts
symbols: [tool, build, Tool, ExecutableTool, PromiseTool, ToolOptions, ToolFailure, compiled, isTool, toEntry, toDefinitions, project, ToolRuntime, dispatch, runTools, PendingCall, DispatchResult, ToolUpdateEncoding, toolsUpdate, addsTools, toolUpdateKinds, foldTools, planToolUpdates, foldToolUpdates, flattenTools, withdrawnTools, mapToolUpdates, normalizeToolHistory, asyncToolsEnabled, applyAsyncTools, pendingCalls, stepAssistant, stepMessages, nextRequest, addUsage, collect, Collected]
related: [model-layer.llm-protocol-engine, model-layer.llm-schema, model-layer.llm-protocols, model-layer.ai-rs, ref.tool-wire-protocol, subsys.tools.v2]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/ai/src/{tool,tool-runtime,tool-updates,tool-history,async-tools,loop}.ts` 构成 `@opencode/ai` 的工具生命周期子系统：兼容 Effect Schema / Standard Schema / 原生 JSON Schema 的工具编译、无副作用 `ToolRuntime.dispatch`、原位工具更新规划（保活 prompt cache）、工具历史修复、异步工具折叠与单进程多步循环原语。

## 能回答的问题

- `tool()` 如何同时支持 Effect Schema、Standard Schema（Zod/Valibot/ArkType）与原始 JSON Schema，如何处理无参工具的 JSON Schema？
- `ToolRuntime.dispatch` 如何区分可自愈的 `ToolFailure`、违反自身 `output` schema 的 bug 与未捕获 defect？
- `planToolUpdates` 如何决定哪些 `Message.tools(...)` 变更原位发送、哪些折叠到顶层 `tools`？
- `normalizeToolHistory` 修复了哪些破坏提供商交替/配对不变量的历史异常？
- `applyAsyncTools` 如何在切换不支持异步工具的模型时把 `running` 中间结果折叠成普通历史？
- `loop.ts` 的 `pendingCalls`、`nextRequest`、`addUsage` 与 `collect` 如何协同组装多步循环？

## 模块分工

| 文件 | 职责 |
|---|---|
| `packages/ai/src/tool.ts` | `tool()` 构造器、三类 schema（Effect / Standard / JSON Schema）编解码缓存（`WeakMap`）与 `freeform` 校验 [E: packages/ai/src/tool.ts:279] |
| `packages/ai/src/tool-runtime.ts` | `ToolRuntime.dispatch` 与并发 `runTools`，把 handler 输出规约为 `ToolResultValue` 与 `StreamEvent.toolResult` [E: packages/ai/src/tool-runtime.ts:24] |
| `packages/ai/src/tool-updates.ts` | 原位工具增删改规划（`planToolUpdates`）、全量折叠（`foldToolUpdates`）与命名空间展平（`flattenTools`） [E: packages/ai/src/tool-updates.ts:59] |
| `packages/ai/src/tool-history.ts` | 修复缺失的 `tool-result`、空输出、错位 `system` 更新以及工具名/命名空间漂移 [E: packages/ai/src/tool-history.ts:6] |
| `packages/ai/src/async-tools.ts` | 在非支持异步工具的路由上折叠 `running` 中间结果与工具上的 `async` 标记 [E: packages/ai/src/async-tools.ts:22] |
| `packages/ai/src/loop.ts` | 无状态循环原语：`pendingCalls`、`stepMessages`、`nextRequest`、`addUsage` 与终态归约器 `collect` [E: packages/ai/src/loop.ts:24] |

## 工具定义与编译（`tool.ts`）

- **纯选项对象 + `WeakMap` 缓存**：`Tool` 实例只保存选项字段；`compiled(tool)` 将派生编解码器与 `ToolDefinition` 缓存在模块级 `WeakMap` 中，`build()` 时即触发一次编译以便提前暴露无效 `freeform` 或缺失 JSON Schema 的错误 [E: packages/ai/src/tool.ts:267]。
- **三类输入 Schema**：
  1. **Effect Schema**：使用 `Schema.decodeUnknownEffect` / `Schema.encodeEffect` 与 `Schema.toJsonSchemaDocument(schema, { onExcessProperty: "error" })`（若存在定义则挂载 `$defs`）[E: packages/ai/src/tool.ts:382]。
  2. **Standard Schema**：支持 Zod、Valibot、ArkType 等实现 `@standard-schema/spec` 的对象；校验时把 sync/Promise 结果与异常统一转换为 `Schema.SchemaError`（含 `SchemaIssue.Pointer` 路径），且要求同时实现 `StandardJSONSchemaV1` 才能生成 draft-2020-12 JSON Schema [E: packages/ai/src/tool.ts:395]。
  3. **原始 JSON Schema**：`decode` / `encode` 均为恒等 `Effect.succeed`，`legacyResult` 在未指定 `toModelOutput` 时允许直接透传已是 `ToolResultValue` 的返回值 [E: packages/ai/src/tool.ts:317]。
- **无参 Effect Schema 修正**：Effect 对空 `Schema.Struct({})` 发射 `{ not: { type: "null" } }`，提供商却要求工具参数为 object；`emptyInputJsonSchema` 将其规范化为 `{ type: "object", properties: {}, additionalProperties: false }`（保留纯注解关键字）[E: packages/ai/src/tool.ts:363]。
- **`freeform` 校验**：若指定 `freeform`，`ToolDefinition.freeformField` 必须命中唯一（或 `field` 指定的）必填 string 参数，否则构造阶段直接抛错 [E: packages/ai/src/tool.ts:370]。
- **`project` 结果映射**：存在 `toModelOutput` 时调用它；若只返回单个 `text` 项则压缩为 `{ type: "text", value }`，否则返回 `{ type: "content", value }`；无 `toModelOutput` 时委托 `defaultToolResultValue` [E: packages/ai/src/tool.ts:302]。

## 执行运行时（`tool-runtime.ts`）

- **查找与缺省错误处理**：按 `namespace ? "${namespace}.${name}" : name` 查找工具；找不到工具或缺少 `execute` 时不抛出异常，而是返回 `type: "error"` 的 `ToolResultValue` 供模型自愈 [E: packages/ai/src/tool-runtime.ts:24]。
- **统一异步调用与中断**：`invoke` 支持同步返回值、Effect 与 PromiseLike 三种 handler，并为 Promise 工具注入 `AbortController.signal`，在 Effect 中断时自动触发 `controller.abort()` [E: packages/ai/src/tool-runtime.ts:72]。
- **错误分级**：
  - 输入解码失败或抛出/yield `ToolFailure` → 捕获为 `{ type: "error", value: message }` 返回给模型 [E: packages/ai/src/tool-runtime.ts:39]。
  - 返回值不满足工具自身的 `output` schema → 视为工具实现 bug，向上失败为 `AIError.InvalidOutput`（绝不伪装成模型可重试错误）[E: packages/ai/src/tool-runtime.ts:101]。
- **并发执行保序**：`runTools` 以 `concurrency: "unbounded"` 并发执行整步调用，并按原始调用顺序返回结果；预检失败带 `error` 的 `PendingCall` 跳过 `dispatch` 直接合成错误结果 [E: packages/ai/src/tool-runtime.ts:50]。

## 原位工具变更规划（`tool-updates.ts`）

为保持前置工具声明不变从而复用 prompt cache，`planToolUpdates` 按顺序审查每条含 `tools` 字段的 `SystemMessage` [E: packages/ai/src/tool-updates.ts:59]：

1. **计算有效变更集**：对比当前活跃工具表 `state.tools` 与已声明历史集合 `state.declared`，将本次变更归类为 `add`（全新名称）、`replace`（曾声明过，即使中途被移除）或 `remove`（命中当前活跃工具，或命名空间重定义导致子工具隐式消失 `withdrawnTools`）[E: packages/ai/src/tool-updates.ts:79]。
2. **原生原位准入判定**：只有同时满足“位于首条非 `system` 消息之后”、“所有变更类别同时受 `model.capabilities.tools.updates` 与 `protocol.toolUpdates.kinds` 支持”、“所有涉及工具通过 `declarable` 校验”且“通过 `placeable(request, index)` 位置约束”时，才标记为 `native: true` [E: packages/ai/src/tool-updates.ts:85]。
3. **单一截断点（`cut`）**：找到**最后一个** `native: false` 的变更点 `cut`，把 `0..cut` 的状态全部折叠进请求顶层 `tools`，仅保留 `cut+1` 之后的原位标记（已清空且无文本的标记消息直接删除）[E: packages/ai/src/tool-updates.ts:99]。
4. **命名空间展平（`flattenTools`）**：以 `_` 拼接命名空间路径（避开部分提供商对 `.` 的限制）并按名去重 [E: packages/ai/src/tool-updates.ts:130]。

## 历史规整（`tool-history.ts`）

`normalizeToolHistory` 在编译管道中确保消息序列满足所有提供商的严格约束，且在无修改时返回原数组引用 [E: packages/ai/src/tool-history.ts:6]：

- **补齐悬空调用**：跟踪未配对的非 `providerExecuted` `tool-call`；一旦遇到新的 `user`/`assistant` 消息或序列结束，立即补发 `ToolResultPart`（`result: "Tool result missing"`, `resultType: "error"`）[E: packages/ai/src/tool-history.ts:16]。
- **延迟夹层 `system` 更新**：在 `pending.size > 0`（工具调用尚未全部返回）期间出现的 `system` 消息暂存到 `held`，等所有调用配对完成后再按序释放，避免打断 tool-call/tool-result 紧邻关系 [E: packages/ai/src/tool-history.ts:32]。
- **对齐名称与过滤空输出**：用匹配到的 `ToolCallPart` 覆写 `ToolResultPart` 的 `name` 与 `namespace`；将空文本/空错误/`undefined` JSON 或过滤空文本后为空的 `content` 数组统一替换为 `"(no tool output)"` [E: packages/ai/src/tool-history.ts:77]。

## 异步工具折叠（`async-tools.ts`）

只有同时满足 `protocol.asyncTools === true` 与 `model.capabilities?.tools?.async === true`（当前为 `openai-responses`）时才启用原样异步工具语义 [E: packages/ai/src/async-tools.ts:18]。否则 `applyAsyncTools` 执行无损退化：

- **剥离 `async` 字段**：递归清理顶层 `tools` 与 `Message.tools.add` 中的 `async` 属性 [E: packages/ai/src/async-tools.ts:80]。
- **折叠 `running` 结果**：将同一调用的首个最终结果替换到首个 `running` 结果的位置，丢弃后续重复结果；若尚无最终结果，去掉 `running` 标记作为普通结果发送 [E: packages/ai/src/async-tools.ts:40]。
- **相邻 `assistant` 合并**：若清空某条 `tool` 消息导致两条 `assistant` 消息紧邻，则自动合并其 `content` 以保持角色交替 [E: packages/ai/src/async-tools.ts:55]。

## 多步循环原语（`loop.ts`）

- **`pendingCalls(response, invalid)`**：仅当 `canFinalizeTools(response.finish.reason)` 成立时提取客户端待执行工具调用（排除 `providerExecuted === true`），并把解码失败的 `ToolInputError` 转为带错误文本与空对象输入 `{}` 的回放调用 [E: packages/ai/src/loop.ts:24]。
- **`nextRequest`**：追加 `stepAssistant` 与每条调用对应的 `Message.tool(...)`；同时把首步强制的 `toolChoice: "required" | { type: "tool" }` 降级为 `"auto"`（保留 `disableParallelToolUse`），防止后续步骤死循环强制调工具 [E: packages/ai/src/loop.ts:76]。
- **`addUsage`**：逐字段累加各步用量；但 `contextTokens` 取最新一步值（代表最近上下文窗口大小而非累计值），`native` 置 `undefined`，`cost.source` 仅在所有步骤均为 `"provider"` 时才保留 `"provider"`，否则降为 `"estimate"` [E: packages/ai/src/loop.ts:90]。
- **`collect`**：把 `stream` 或 `loop` 的事件流归约为 `Collected`（`message`、`steps`、`messages`、`usage`、`finish`）；在 `step-finish` 与下一 `step-start` 之间接收到的 `tool-result` 会直接附加进 `messages` 并回补无效 JSON 调用占位符 [E: packages/ai/src/loop.ts:172]。

## 设计动机与常见 Gotcha

- **Promise handler 的异常转换**：`tool-runtime.ts` 中的 `invoke` 通过 `toToolFailure` 捕获 Promise/同步抛错并转化为 `ToolFailure`；而 Effect handler 只能通过 `ToolFailure` 通道返回可恢复错误，其它未捕获错误与 defect 会中止整个流 [E: packages/ai/src/tool-runtime.ts:60]。
- **无参工具 Schema 与 `minProperties`**：`emptyInputJsonSchema` 只转换没有额外校验关键字的空 struct；若附带 `minProperties` 等约束则保留 Effect 原始输出 [E: packages/ai/src/tool.ts:363]。
- **原位变更与历史折叠共享同一入口**：`route/client.ts` 的 `prepareRequest` 在 `applyCachePolicy` 之前运行 `planToolUpdates`、之后运行 `mapToolUpdates`，确保新增工具也能获得合理的 schema 投影与缓存断点 [E: packages/ai/src/route/client.ts:354]。

## Sources

- `packages/ai/src/tool.ts`
- `packages/ai/src/tool-runtime.ts`
- `packages/ai/src/tool-updates.ts`
- `packages/ai/src/tool-history.ts`
- `packages/ai/src/async-tools.ts`
- `packages/ai/src/loop.ts`
- `packages/ai/src/route/client.ts`

## 相关

- [llm-protocol-engine.md](./llm-protocol-engine.md)
- [llm-schema.md](./llm-schema.md)
- [llm-protocols.md](./llm-protocols.md)
- [ai-rs.md](./ai-rs.md)
- [tool-wire-protocol.md](../../reference/tool-wire-protocol.md)
- [v2.md](../tools/v2.md)
