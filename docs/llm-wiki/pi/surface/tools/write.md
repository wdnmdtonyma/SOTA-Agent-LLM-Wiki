---
id: surface.tools.write
title: write 文件写入工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/write.ts
  - packages/coding-agent/src/core/tools/renderers/write.ts
  - packages/coding-agent/src/core/tools/file-mutation-queue.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/agent-loop.ts
  - packages/agent/src/types.ts
  - packages/coding-agent/test/tools.test.ts
  - packages/coding-agent/test/file-mutation-queue.test.ts
symbols:
  - createWriteTool
  - createWriteToolDefinition
  - WriteToolInput
  - WriteOperations
  - WriteToolOptions
related:
  - subsys.coding-agent.file-mutation-queue
  - ref.tools-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `write` 是 pi-coding-agent 内置的完整文件写入工具: 模型给出 `path`（原样保留前导 `@` 与 Unicode 空格）和 `content`, 工具按当前 `cwd` 解析、创建父目录、覆盖写入文件, 并通过同文件 file mutation queue 避免并发写相互覆盖。

## 能回答的问题

- `write` 暴露给模型的 wire name、schema、prompt guideline 是什么?
- `write` 对路径里的前导 `@` 与 Unicode 空格怎么处理?
- `write` 成功时返回什么, 有没有 `details`、`truncation` 或 `fullOutputPath`?
- `write` 的 `executionMode` 是 sequential 还是 parallel, 同文件并发写怎样保护?
- `WriteOperations` 怎样替换为远程写入实现?

## 1 Identity

`createWriteToolDefinition(cwd, options?)` 产出 `ToolDefinition<typeof writeSchema, undefined>`, provider-visible `name` 与 UI `label` 均为 `"write"` [E: packages/coding-agent/src/core/tools/write.ts:43] [E: packages/coding-agent/src/core/tools/write.ts:46] [E: packages/coding-agent/src/core/tools/write.ts:49] [E: packages/coding-agent/src/core/tools/write.ts:50]。`createWriteTool(cwd, options?)` 经 `wrapToolDefinition()` 返回 `TypeBoxAgentTool<typeof writeSchema>` [E: packages/coding-agent/src/core/tools/write.ts:94] [E: packages/coding-agent/src/core/tools/write.ts:95]。

`wrapToolDefinition()` 复制 `name`、`label`、`description`、`parameters`、`outputSchema`、`constrainedSampling`、`prepareArguments`、`executionMode` 并注入运行时 `ExtensionToolContext` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:27] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:32] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:36] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:37] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39]。

## 2 用途定位

`write` 创建或覆盖完整文件并自动创建父目录 [E: packages/coding-agent/src/core/tools/write.ts:51] [E: packages/coding-agent/src/core/tools/write.ts:52]。`promptSnippet` 为 `"Create or overwrite files"`, `promptGuidelines` 提示仅用于新文件或完整重写 [E: packages/coding-agent/src/core/tools/write.ts:15] [E: packages/coding-agent/src/core/tools/write.ts:16] [E: packages/coding-agent/src/core/tools/write.ts:17]。

路径经 `resolveToCwd(path, ctx?.cwd || cwd)` 原样解析: 保留前导 `@`（如 `@types/global.d.ts`）与 Unicode 空格（如 `会議　メモ.md`）, 不做 macOS/空格备选拼写回退, 始终按模型给出的确切拼写写入 [E: packages/coding-agent/src/core/tools/write.ts:64] [E: packages/coding-agent/src/core/tools/path-utils.ts:23] [E: packages/coding-agent/src/utils/paths.ts:114]。

## 3 输入 schema 表

`writeSchema` 为 TypeBox `Type.Object`, `WriteToolInput` 由 `Static<typeof writeSchema>` 派生 [E: packages/coding-agent/src/core/tools/write.ts:10] [E: packages/coding-agent/src/core/tools/write.ts:20]。

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `path` | `string` | 是 | 无 | 相对或绝对路径; 原样保留 `@` 与 Unicode 空格 | 目标文件路径 [E: packages/coding-agent/src/core/tools/write.ts:11]。 |
| `content` | `string` | 是 | 无 | 完整文件内容 | 要写入的完整 UTF-8 文本 [E: packages/coding-agent/src/core/tools/write.ts:12]。 |

## 4 输出 & 截断

成功返回 `content: [{ type: "text", text: "Successfully wrote to ${path}" }]` 且 `details: undefined`; 无 `WriteToolDetails`、`truncation` 或 `fullOutputPath` [E: packages/coding-agent/src/core/tools/write.ts:46] [E: packages/coding-agent/src/core/tools/write.ts:84] [E: packages/coding-agent/src/core/tools/write.ts:85] [E: packages/coding-agent/src/core/tools/write.ts:86]。

TUI `renderCall` 在未 expanded 时最多显示 10 行内容预览并支持增量语法高亮; 非错误 `renderResult` 清空容器, 错误时用 error 色渲染文本 [E: packages/coding-agent/src/core/tools/renderers/write.ts:27] [E: packages/coding-agent/src/core/tools/renderers/write.ts:55] [E: packages/coding-agent/src/core/tools/renderers/write.ts:130] [E: packages/coding-agent/src/core/tools/renderers/write.ts:141] [E: packages/coding-agent/src/core/tools/renderers/write.ts:145] [E: packages/coding-agent/src/core/tools/renderers/write.ts:159]。

## 5 执行模式 executionMode

`createWriteToolDefinition()` 设置 `constrainedSampling: { type: "json_schema", strict: "prefer" }`, 未声明 `executionMode` [E: packages/coding-agent/src/core/tools/write.ts:56]。agent-core `Agent` 默认 `toolExecution` 为 `"parallel"` [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。同文件安全由 `withFileMutationQueue(absolutePath, ...)` 保证 [E: packages/coding-agent/src/core/tools/write.ts:66]。

## 6 注册与装配

`packages/coding-agent/src/core/tools/index.ts` 将 `"write"` 纳入 `ToolName`、`allToolNames`、`createToolDefinition`、`createTool`、`createCodingToolDefinitions`、`createAllToolDefinitions` 及对应 `create*Tools()` [E: packages/coding-agent/src/core/tools/index.ts:75] [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:101] [E: packages/coding-agent/src/core/tools/index.ts:128] [E: packages/coding-agent/src/core/tools/index.ts:151] [E: packages/coding-agent/src/core/tools/index.ts:169] [E: packages/coding-agent/src/core/tools/index.ts:188] [E: packages/coding-agent/src/core/tools/index.ts:200] [E: packages/coding-agent/src/core/tools/index.ts:219]。

`AgentSession._buildRuntime()` 默认不传自定义 `WriteToolOptions`, 并把 `"write"` 纳入默认 active tools `["read", "bash", "edit", "write"]` [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3932]。

## 7 execute() 走读

1. `resolveToCwd(path, ctx?.cwd || cwd)` 计算 `absolutePath`, `dirname(absolutePath)` 得父目录 [E: packages/coding-agent/src/core/tools/write.ts:64] [E: packages/coding-agent/src/core/tools/write.ts:65]。
2. 进入 `withFileMutationQueue(absolutePath, async () => { ... })` [E: packages/coding-agent/src/core/tools/write.ts:66]。
3. 队列内通过 `throwIfAborted()` 在每个 `await` 后检查 `signal.aborted`, 不注册 abort listener 以免在 in-flight I/O 完成前提前释放队列 [E: packages/coding-agent/src/core/tools/write.ts:71] [E: packages/coding-agent/src/core/tools/write.ts:75] [E: packages/coding-agent/src/core/tools/write.ts:78] [E: packages/coding-agent/src/core/tools/write.ts:82]。
4. 顺序执行 `ops.mkdir(dir)` 与 `ops.writeFile(absolutePath, content)` 后返回成功文本 [E: packages/coding-agent/src/core/tools/write.ts:77] [E: packages/coding-agent/src/core/tools/write.ts:81] [E: packages/coding-agent/src/core/tools/write.ts:84]。

`WriteOperations` 提供 `writeFile(absolutePath, content)` 与 `mkdir(dir)`, 默认实现使用 `fs/promises.writeFile(..., "utf-8")` 与 recursive `mkdir` [E: packages/coding-agent/src/core/tools/write.ts:26] [E: packages/coding-agent/src/core/tools/write.ts:28] [E: packages/coding-agent/src/core/tools/write.ts:30] [E: packages/coding-agent/src/core/tools/write.ts:33] [E: packages/coding-agent/src/core/tools/write.ts:34] [E: packages/coding-agent/src/core/tools/write.ts:35]。

## 8 设计动机与 edge

- File mutation queue: `withFileMutationQueue()` 底层委派给 `withFileMutationQueues([filePath], fn)`, 以 `getPathComparisonKey(realpath(resolved))`（不存在则退回 resolved path）作为键, 因此同文件（含 symlink alias 与 Windows 大小写不同拼写）串行、不同文件并行 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:20] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:23] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:36] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:37] [E: packages/coding-agent/test/file-mutation-queue.test.ts:56] [E: packages/coding-agent/test/file-mutation-queue.test.ts:77] [E: packages/coding-agent/test/file-mutation-queue.test.ts:109] [E: packages/coding-agent/test/file-mutation-queue.test.ts:161] [E: packages/coding-agent/test/file-mutation-queue.test.ts:206]。
- 写工具不做备选拼写查找, 与 `read` / `edit` / `grep` / `find` / `ls` 区分开, 防止静默覆盖同名异拼写文件 [E: packages/coding-agent/src/core/tools/write.ts:64] [E: packages/coding-agent/src/core/tools/path-utils.ts:23]。

## Sources

- packages/coding-agent/src/core/tools/write.ts
- packages/coding-agent/src/core/tools/renderers/write.ts
- packages/coding-agent/src/core/tools/file-mutation-queue.ts
- packages/coding-agent/src/core/tools/path-utils.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/agent/src/types.ts
- packages/coding-agent/test/tools.test.ts
- packages/coding-agent/test/file-mutation-queue.test.ts

## 相关

- [subsys.coding-agent.file-mutation-queue](../../subsystems/coding-agent/file-mutation-queue.md)
- [ref.tools-catalog](../../reference/tools-catalog.md)
