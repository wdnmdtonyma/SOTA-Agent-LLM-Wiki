---
id: ref.tool-interface
title: 工具接口参考（Tool.Info / ToolEditor / Schema 编解码）
kind: reference
tier: T3
v: v2
source:
  - packages/schema/src/tool.ts
  - packages/plugin/src/effect/tool.ts
  - packages/plugin/src/promise/tool.ts
  - packages/core/src/tool.ts
  - packages/core/src/tool/runtime.ts
  - packages/codemode/src/codemode/tool.ts
  - packages/ai/src/schema/errors.ts
symbols:
  - Tool.Info
  - Tool.Context
  - Tool.Calls
  - Tool.Options
  - Tool.Result
  - Tool.Content
  - Tool.TextContent
  - Tool.FileContent
  - Tool.Freeform
  - Tool.Namespace
  - Tool.Error
  - Tool.RegistrationError
  - Tool.idempotent
  - Tool.durable
  - Tool.isIdempotent
  - Tool.durablePhases
  - Tool.CallID
  - Tool.Editor
  - ToolEditor
  - ToolContext
  - ToolHooks
  - ToolFailures
  - ToolDomain
  - ToolFailure
  - CodeMode.Tool.make
related:
  - subsys.tools.v2
  - subsys.tools.codemode
  - subsys.tools.input-repair-policy
  - ref.tool-wire-protocol
  - ref.tool-catalog
  - plugin-api.v2-hooks
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本页汇总 OpenCode 2.x 的工具定义契约：Core 与插件作者通过 `@opencode/schema/tool` 的 `Tool.Info` 与 `@opencode/plugin` 的 `ToolEditor.add(...)` 注册工具（注意：`b1bb6ba41f` 的 `@opencode/schema/tool` 和 `@opencode/plugin` **不存在** `Tool.make`；`Tool.make` 仅存在于 `@opencode/codemode` 的 `packages/codemode/src/codemode/tool.ts`）。

## 能回答的问题

- Core、`@opencode/plugin/effect`、`@opencode/plugin/promise` 与 `@opencode/codemode` 四处的工具构造/注册接口分别是什么？
- `Tool.Context`、`Tool.Info`、`Tool.Options`、`Tool.Result` 与 `Tool.Freeform` 有哪些完整字段？
- `Tool.Error` 与 `ToolFailure` 的关系是什么？`Tool.idempotent` 与 `Tool.durable` 如何工作？
- Effect Schema、Standard Schema V1（含 Standard JSON Schema V1）、Zod v4 与原始 JSON Schema 在输入/输出校验与 JSON Schema 转换时各有何行为？

## 1. 构造与注册 API 辨析

| 包 / 路径 | API | 说明 |
|---|---|---|
| `@opencode/schema/tool`（`packages/schema/src/tool.ts`） | 普通 `Tool.Info` 对象 + `Tool.idempotent` / `Tool.durable` | **无 `Tool.make`**；定义 Core 与插件共享的工具结构 [E: packages/schema/src/tool.ts:147-161] [E: packages/schema/src/tool.ts:201-229] |
| `@opencode/plugin/effect/tool`（`packages/plugin/src/effect/tool.ts`） | `ToolEditor.add(tool: Tool.Info<...>)` | `execute` 返回 `Effect.Effect<Result<Output>, Tool.Error>`；`execute.before` 允许失败为 `Tool.Error`，`execute.after` 失败类型为 `never` [E: packages/plugin/src/effect/tool.ts:8-68] |
| `@opencode/plugin/promise/tool`（`packages/plugin/src/promise/tool.ts`） | `ToolEditor.add(tool: Info<...>)` | `execute` 返回 `Promise<Tool.Result<...>>`；`ToolContext` 将 `progress` 改为 `Promise<void>` 并把 `cancel` 换为惰性 `signal: AbortSignal`（读取或展开即启用协同停止）[E: packages/plugin/src/promise/tool.ts:11-31] |
| `@opencode/codemode`（`packages/codemode/src/codemode/tool.ts`） | `Tool.make(options)` | 仅用于向独立 `CodeMode` 沙箱注册工具，产出带 `_tag: "CodeModeTool"` 的对象 [E: packages/codemode/src/codemode/tool.ts:183-191] |
| `@opencode/ai/effect`（`packages/ai/src/tool.ts`） | `tool(config)` | 仅用于 LLM SDK 协议层工具定义与 `ai.loop` 调度，见 [工具线协议参考](./tool-wire-protocol.md) [E: packages/ai/src/tool.ts:221-224] |

## 2. 核心类型字段表（`@opencode/schema/tool`）

### `Tool.Info`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `name` | `string` | 是 | 工具本地名；`normalizedName` 把非 `[a-zA-Z0-9_-]` 替换为 `_` [E: packages/schema/src/tool.ts:153] [E: packages/core/src/tool/runtime.ts:407] |
| `input` | `ValueSchema<any>` | 是 | `Schema.Codec<A, any> \| StandardSchemaV1<any, A> \| JsonSchema.JsonSchema`；JS 插件留空时 `commit` 兜底为 `{}` [E: packages/schema/src/tool.ts:97] [E: packages/core/src/tool.ts:909] |
| `freeform` | `Freeform` | 否 | 单个必填字符串参数的原始文本线编码：`{ type: "text" \| "regex" \| "lark", field?, pattern?, grammar? }` [E: packages/schema/src/tool.ts:20-24] |
| `description` | `string` | 是 | 模型可见描述 [E: packages/schema/src/tool.ts:156] |
| `execute` | `Execute \| Idempotent \| Durable` | 是 | `(input, context) => Effect.Effect<Result, Tool.Error>` 或经 `Tool.idempotent` / `Tool.durable` 包装 [E: packages/schema/src/tool.ts:158] [E: packages/schema/src/tool.ts:164-196] |
| `output` | `Output` | 否 | Code Mode 接收的结构化机器输出 schema；省略时返回结果不可含 `output` 键 [E: packages/schema/src/tool.ts:159] [E: packages/core/src/tool/runtime.ts:67-80] |
| `options` | `Options<CMInput, CMOutput>` | 否 | 命名空间、权限动作与 Code Mode 配置 [E: packages/schema/src/tool.ts:160] |

### `Tool.Options`

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `namespace` | `string` | `undefined` | 点分命名空间（如 `opencode.session`）；直调名压平为 `<ns>_<name>`，Code Mode 路径为 `tools.<ns>.<name>` [E: packages/schema/src/tool.ts:78] [E: packages/core/src/tool/runtime.ts:409-412] |
| `permission` | `string` | 有效工具名 | 仅用于 `Tool.snapshot` 整工具目录过滤（如 `edit`/`write`/`patch` 共享 `"edit"`）[E: packages/schema/src/tool.ts:79] [E: packages/core/src/tool.ts:635] |
| `codemode` | `boolean \| { pinned?, description?, input?, output?, idempotent? }` | `true`（未设或非 `false`） | `false` 保持直调；对象形式可单独覆盖 Code Mode 下的描述/schema、置顶展示或声明幂等（不可与 `Tool.durable` 同用）[E: packages/schema/src/tool.ts:80-92] [E: packages/core/src/tool.ts:970-984] |
| `pinned` | `boolean`（`@deprecated`） | `false` | 已弃用，请改用 `codemode.pinned` [E: packages/schema/src/tool.ts:94] |

### `Tool.Context` 与 `Tool.Calls`

| 字段 | 类型 | 说明 |
|---|---|---|
| `sessionID` | `Session.ID` | 发起调用的会话 ID [E: packages/schema/src/tool.ts:40] |
| `agent` | `Agent.ID` | 发起调用的 Agent ID [E: packages/schema/src/tool.ts:41] |
| `messageID` | `SessionMessage.ID` | 承载该调用的 assistant 消息 ID [E: packages/schema/src/tool.ts:42] |
| `id` | `Tool.CallID` | 品牌化字符串 `Schema.brand("Tool.CallID")` [E: packages/schema/src/tool.ts:31] [E: packages/schema/src/tool.ts:43] |
| `progress` | `(update: Metadata) => Effect.Effect<void>` | 上报运行中 Compact JSON 进度更新 [E: packages/schema/src/tool.ts:44] |
| `cancel` | `Effect.Effect<void>`（可选） | 用户要求停止时完成；监听它的工具可协同收尾，否则直接被 interrupt [E: packages/schema/src/tool.ts:49] |
| `codemode` | `boolean`（可选） | 在 Code Mode（`execute`）内部调用时为 `true` [E: packages/schema/src/tool.ts:51] |
| `automation` | `{ readonly id: Automation.ID }`（可选） | 由自动化脚本发起时提供，要求工具在本次调用内结束 [E: packages/schema/src/tool.ts:56] |
| `tool` | `Tool.Calls`（`{ call: (name, input) => Effect.Effect<Result, Tool.Error> }`） | 在同一请求可达工具集合内发起嵌套调用，权限弹窗挂到父调用上 [E: packages/schema/src/tool.ts:58-66] |

### `Tool.Result`、`Tool.Content` 与错误类型

| 类型 / 函数 | 定义 | 说明 |
|---|---|---|
| `Tool.TextContent` | `{ type: "text", text: string }` | 文本内容块 [E: packages/schema/src/tool.ts:122-125] |
| `Tool.FileContent` | `{ type: "file", uri: string, mime: string, name?: string }` | 文件/媒体内容块 [E: packages/schema/src/tool.ts:128-133] |
| `Tool.Content` | `TextContent \| FileContent` | 带 `type` 标签联合 [E: packages/schema/src/tool.ts:136-138] |
| `Tool.Result` | `{ output?, content?: string \| Content[], metadata?: Metadata }` | 缺省 `content` 时用 `stringify(output)` 生成单条文本块 [E: packages/schema/src/tool.ts:141-144] [E: packages/core/src/tool/runtime.ts:392-395] |
| `Tool.Error` | `Schema.TaggedError("Tool.Error", { message, error?, metadata? })` | 预期模型可见失败；Core 规范错误类型 [E: packages/schema/src/tool.ts:116-119] |
| `ToolFailure` | `export class ToolFailure extends Tool.Error {}` | `@opencode/ai` 导出的别名子类，与 `Tool.Error` 同 tag `"Tool.Error"` [E: packages/ai/src/schema/errors.ts:411] |
| `Tool.RegistrationError` | `Schema.TaggedError("Tool.RegistrationError", { name, message })` | 注册期名称/命名空间/schema 非法错误 [E: packages/schema/src/tool.ts:34-36] |
| `Tool.idempotent(fn)` | 附加 `Symbol.for("@opencode/Tool/idempotent")` | 标记可在 Code Mode suspend 时中断并在 resume 时同 key 重跑；与 `durable` 互斥 [E: packages/schema/src/tool.ts:169] [E: packages/schema/src/tool.ts:201-204] |
| `Tool.durable({ start, wait, cancel })` | 附加 `Symbol.for("@opencode/Tool/durable")` | 直调在 `uninterruptibleMask` 内顺序跑 `start` → `wait`（失败/中断则 `cancel`）；Code Mode 下跨 suspend 持久化 `Data` [E: packages/schema/src/tool.ts:170] [E: packages/schema/src/tool.ts:212-229] |

## 3. `ToolEditor`（Core / Effect 插件 / Promise 插件）

`ToolEditor` 在 Core（`packages/core/src/tool.ts`）、Effect 插件（`packages/plugin/src/effect/tool.ts`）与 Promise 插件（`packages/plugin/src/promise/tool.ts`）提供完全一致的 6 个同步编辑方法 [E: packages/core/src/tool.ts:71-84] [E: packages/plugin/src/effect/tool.ts:8-22] [E: packages/plugin/src/promise/tool.ts:34-48]：

- `list()`: 返回当前重放态的 `readonly (Info & { readonly id: string })[]`。
- `get(id)`: 按有效名查找。
- `namespace({ name, description })`: 注册命名空间描述（段匹配 `/^[A-Za-z0-9_-]+$/`）。
- `add(tool)`: 以 `effectiveName(tool)` 添加或覆盖工具。
- `update(id, fn)`: 原地克隆 `options` 并执行变更；忽略不存在的 `id`，且锁定 `name`、`id` 与 `options.namespace`。
- `remove(id)`: 删除有效名对应的工具及其预编译 `ToolDefinition`。

`ToolHooks` 暴露 `execute.before`（可改写 `event.tool` 与 `event.input`）和 `execute.after`（`status: "completed"` 可改写 `event.result`，`status: "error"` 可改写 `event.error`）[E: packages/plugin/src/effect/tool.ts:26-52]。`ToolDomain` 额外提供 `transform`、`reload()`、`list()` 与 `hook` [E: packages/plugin/src/effect/tool.ts:64-68]。

## 4. Schema 编解码矩阵（`packages/core/src/tool/runtime.ts`）

| Schema 种类 | 识别条件 | 输入校验（`decode`） | 输出校验（`settle`） | 转 JSON Schema |
|---|---|---|---|---|
| **Effect Schema** | `Schema.isSchema(s)` | `Schema.decodeUnknownEffect(s)(v, { errors: "all" })` [E: packages/core/src/tool/runtime.ts:164-175] | `Schema.encodeEffect(s)(v)` [E: packages/core/src/tool/runtime.ts:208-213] | `Schema.toJsonSchemaDocument({ onExcessProperty: "error" })` + 空 struct 修正 + 剔除 `MIN/MAX_SAFE_INTEGER` + `flattenAllOf` + 无环 `$defs` 内联 [E: packages/core/src/tool/runtime.ts:274-389] |
| **Standard Schema V1** | `"~standard" in s` | 调用 `s["~standard"].validate(v)`（支持同步或 Promise）[E: packages/core/src/tool/runtime.ts:240-250] | 同 `validateStandard`，校验失败抛 `Tool.Error` [E: packages/core/src/tool/runtime.ts:216-223] | 优先 `s["~standard"].jsonSchema[io]({ target: "draft-2020-12" })`；若为 Zod v4 `$ZodType` 则回退 `toJSONSchema(s, { target: "draft-2020-12", io })`；否则抛错 [E: packages/core/src/tool/runtime.ts:288-292] |
| **Raw JSON Schema** | 其余对象（如 MCP 工具） | 用 `WeakMap` 缓存的 Draft-07 / Draft 2020-12 → `SchemaRepresentation.fromJsonSchemaDocument` 编解码；解析失败时直通 `{ value }` [E: packages/core/src/tool/runtime.ts:16-21] [E: packages/core/src/tool/runtime.ts:200-205] [E: packages/core/src/tool/runtime.ts:164-177] | 仅以 `Schema.Json` 校验可 JSON 化 [E: packages/core/src/tool/runtime.ts:226-228] | 原样透传（空输入返回 `{}`）[E: packages/core/src/tool/runtime.ts:266-270] |

- **Code Mode 报错增强**：`codemode === true` 时，`formatCodeModeIssues` 会异步加载 `@opencode/codemode` 的 `jsonSchemaToTypeScript`，把预期 TypeScript 签名连同最多前 5 条校验问题返回给脚本 [E: packages/core/src/tool/runtime.ts:148-160] [E: packages/core/src/tool/runtime.ts:181-196]。
- **Schema 缓存**：`inputJsonSchemas` 与 `outputJsonSchemas` 均为 `WeakMap<object, JsonSchema>`，每个 schema 对象生命周期内仅转换一次 [E: packages/core/src/tool/runtime.ts:255-263]。
- **声明输出一致性**：工具若未声明 `output` 却返回了含 `output` 键的对象，`settle` 会直接 `Effect.die`；若声明了 `output` 却缺少 `output` 键，则失败为 `Tool.Error` [E: packages/core/src/tool/runtime.ts:67-80]。

## Sources

- `packages/schema/src/tool.ts`
- `packages/plugin/src/effect/tool.ts`
- `packages/plugin/src/promise/tool.ts`
- `packages/core/src/tool.ts`
- `packages/core/src/tool/runtime.ts`
- `packages/codemode/src/codemode/tool.ts`
- `packages/ai/src/tool.ts`
- `packages/ai/src/schema/errors.ts`

## 相关

- [Tool 注册与执行子系统（V2）](../subsystems/tools/v2.md)
- [Code Mode 子系统](../subsystems/tools/codemode.md)
- [工具输入修复与模型策略](../subsystems/tools/input-repair-policy.md)
- [工具线协议参考](./tool-wire-protocol.md)
- [内置工具目录](./tool-catalog.md)
- [Plugin Hooks（V2）](../surface/plugin-api/v2-hooks.md)
