---
id: surface.tools.edit
title: edit 文件编辑工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/edit.ts
  - packages/coding-agent/src/core/tools/edit-diff.ts
  - packages/coding-agent/src/core/tools/renderers/edit.ts
symbols:
  - createEditTool
  - EditToolInput
  - computeEditsDiff
  - normalizeForFuzzyMatch
related:
  - subsys.coding-agent.edit-engine
  - subsys.coding-agent.file-mutation-queue
  - ref.tools-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `edit` 是 pi-coding-agent 暴露给模型的精确文本替换工具: 一次调用编辑一个文件, 用 `edits[]` 描述一个或多个互不重叠的 `oldText` -> `newText` 替换, 在 `withFileMutationQueues()` 队列内定位拼写并保持未修改行原始换行符, 成功后返回 display diff 与 unified patch。

## 能回答的问题

- `edit` tool 的 wire name、`createEditToolDefinition` 工厂和输入 schema 是什么?
- `edits[]` 如何一次性匹配原文件并保留未修改行的原始 CRLF/LF 换行符?
- `edit` 如何通过 `withFileMutationQueues()` 在查找路径拼写期间保持排队顺序?
- `edit` 的 fuzzy match 会容忍哪些 Unicode、空白差异?
- `computeEditsDiff()` 预览路径和 `execute()` 有什么区别?
- `EditOperations` 可以替换哪些 I/O 操作?

## 1 Identity

`edit` 的模型可见 tool name 与 UI label 都是 `"edit"` [E: packages/coding-agent/src/core/tools/edit.ts:142] [E: packages/coding-agent/src/core/tools/edit.ts:148] [E: packages/coding-agent/src/core/tools/edit.ts:149]。`createEditTool(cwd, options)` 调用 `wrapToolDefinition(createEditToolDefinition(cwd, options))`, 返回 `TypeBoxAgentTool<typeof editSchema>` [E: packages/coding-agent/src/core/tools/edit.ts:230] [E: packages/coding-agent/src/core/tools/edit.ts:231]。

`packages/coding-agent/src/core/tools/index.ts` 将 `"edit"` 纳入 `ToolName`、`allToolNames`、`createToolDefinition`、`createCodingToolDefinitions`、`createAllToolDefinitions` 及对应 `create*Tools()` [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:100] [E: packages/coding-agent/src/core/tools/index.ts:126] [E: packages/coding-agent/src/core/tools/index.ts:168] [E: packages/coding-agent/src/core/tools/index.ts:187] [E: packages/coding-agent/src/core/tools/index.ts:199] [E: packages/coding-agent/src/core/tools/index.ts:218]。

## 2 用途定位

`edit` 针对已有文件做 exact text replacement: 每个 `edits[].oldText` 必须在原文件中唯一且互不重叠; 邻近或同块改动需合并为一个 edit [E: packages/coding-agent/src/core/tools/edit.ts:150] [E: packages/coding-agent/src/core/tools/edit.ts:151]。`promptSnippet` 和 `promptGuidelines` 强调批量修改同一文件应放在单次调用里 [E: packages/coding-agent/src/core/tools/edit.ts:41] [E: packages/coding-agent/src/core/tools/edit.ts:42] [E: packages/coding-agent/src/core/tools/edit.ts:44] [E: packages/coding-agent/src/core/tools/edit.ts:45]。

`edit` 不创建新文件: 找不到或无读写权限时抛 `Could not edit file: <shown>. <accessErrorText>.` [E: packages/coding-agent/src/core/tools/edit.ts:186] [E: packages/coding-agent/src/core/tools/edit.ts:187] [E: packages/coding-agent/src/core/tools/edit-diff.ts:699]。若经由备选拼写（如 Unicode 空格或 macOS NFD）命中文件, 成功消息、报错与 patch 均使用实际命中的拼写 `shown` [E: packages/coding-agent/src/core/tools/edit.ts:185] [E: packages/coding-agent/src/core/tools/edit.ts:200] [E: packages/coding-agent/src/core/tools/edit.ts:203] [E: packages/coding-agent/src/core/tools/edit.ts:218]。

## 3 输入 schema 表

`editSchema` 是 TypeBox object, 顶层字段为 `path` 与 `edits`; `replaceEditSchema` 含 `oldText` 与 `newText` [E: packages/coding-agent/src/core/tools/edit.ts:19] [E: packages/coding-agent/src/core/tools/edit.ts:30]（`cd9c7cd4bc` 源码中两个 `Type.Object` 未再设 `additionalProperties: false`）。

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `path` | `string` | 是 | 无 | 相对或绝对路径; 保留前导 `@` 与 Unicode 空格 | 经 `readCandidates(path, ctx?.cwd || cwd)` 生成候选拼写集合 [E: packages/coding-agent/src/core/tools/edit.ts:32] [E: packages/coding-agent/src/core/tools/edit.ts:160]。 |
| `edits` | `Array<{ oldText: string; newText: string }>` | 是 | 无 | `validateEditInput()` 拒绝空数组 | 面向原文件一次性匹配的互不重叠替换列表 [E: packages/coding-agent/src/core/tools/edit.ts:33] [E: packages/coding-agent/src/core/tools/edit.ts:135] [E: packages/coding-agent/src/core/tools/edit.ts:137]。 |
| `edits[].oldText` | `string` | 是 | 无 | 非空、唯一、不重叠 | 空字符串在 `edit-diff.ts` 中抛错 [E: packages/coding-agent/src/core/tools/edit.ts:21] [E: packages/coding-agent/src/core/tools/edit-diff.ts:354]。 |
| `edits[].newText` | `string` | 是 | 无 | 可为空字符串 | 替换文本 [E: packages/coding-agent/src/core/tools/edit.ts:25]。 |

public schema 不含顶层 `oldText` / `newText` [E: packages/coding-agent/test/edit-tool-legacy-input.test.ts:21] [E: packages/coding-agent/test/edit-tool-legacy-input.test.ts:24]; 兼容层仍在 `prepareEditArguments()` 中解析字符串化的 `edits` JSON 并将 legacy 顶层 `oldText` / `newText` 折叠进 `edits[]` [E: packages/coding-agent/src/core/tools/edit.ts:102] [E: packages/coding-agent/src/core/tools/edit.ts:157]。

## 4 输出 & diff

成功返回 `Successfully replaced ${edits.length} block(s) in ${shown}.` [E: packages/coding-agent/src/core/tools/edit.ts:214] [E: packages/coding-agent/src/core/tools/edit.ts:218]。`EditToolDetails` 含 `diff`、`patch` 与可选 `firstChangedLine` [E: packages/coding-agent/src/core/tools/edit.ts:66] [E: packages/coding-agent/src/core/tools/edit.ts:68] [E: packages/coding-agent/src/core/tools/edit.ts:70] [E: packages/coding-agent/src/core/tools/edit.ts:72]。

`edit.ts` 在写入前调用 `generateEditDiff(shown, baseContent, newContent, replacements)`: 仅在每个替换前后 32 行窗口（`DIFF_WINDOW_MARGIN_LINES = 32`）内运行 `jsdiff`, 使耗时和内存随改动大小而非整文件大小增长, 同时产出等价的 4 行上下文 display diff 与 unified patch [E: packages/coding-agent/src/core/tools/edit.ts:203] [E: packages/coding-agent/src/core/tools/edit-diff.ts:582] [E: packages/coding-agent/src/core/tools/edit-diff.ts:589] [E: packages/coding-agent/src/core/tools/edit-diff.ts:616]。

`edit` 没有 `fullOutputPath` 或字节截断; 控制体积靠折叠未修改上下文。

## 5 执行模式

`createEditToolDefinition()` 设置 `constrainedSampling: { type: "json_schema", strict: "prefer" }`、`renderShell: "self"` 与 `prepareArguments`, 未声明 `executionMode` [E: packages/coding-agent/src/core/tools/edit.ts:155] [E: packages/coding-agent/src/core/tools/edit.ts:156] [E: packages/coding-agent/src/core/tools/edit.ts:157]。agent-core 默认 `toolExecution` 为 `"parallel"` [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。同文件安全由 `withFileMutationQueues()` 提供, 不同文件仍可并行 [E: packages/coding-agent/src/core/tools/edit.ts:164] [E: packages/coding-agent/test/file-mutation-queue.test.ts:56] [E: packages/coding-agent/test/file-mutation-queue.test.ts:324]。

## 6 注册与装配

`AgentSession._buildRuntime()` 默认调用 `createAllToolDefinitions()` 且不给 `edit` 传自定义 `options`, 使用本地 filesystem backend [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/tools/edit.ts:146]。默认 active tools 为 `["read", "bash", "edit", "write"]` [E: packages/coding-agent/src/core/agent-session.ts:3932]。`wrapToolDefinition()` 转发 `prepareArguments` 与 `executionMode` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:38] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39]。

## 7 execute() 走读

1. `validateEditInput()` 取出 `path` 与 `edits`, 拒绝空数组 [E: packages/coding-agent/src/core/tools/edit.ts:159] [E: packages/coding-agent/src/core/tools/edit.ts:136]。
2. `readCandidates(path, ctx?.cwd || cwd)` 生成所有候选拼写, 将 `candidates.map((c) => c.absolutePath)` 传入 `withFileMutationQueues()`, 使文件查找也发生在队列内且不与其他文件冲突 [E: packages/coding-agent/src/core/tools/edit.ts:160] [E: packages/coding-agent/src/core/tools/edit.ts:164]。
3. 队列内用 `throwIfAborted()` 在每个 `await` 边界检查 abort（不注册 abort event listener, 避免在 in-flight I/O 未落定前提前释放队列） [E: packages/coding-agent/src/core/tools/edit.ts:171] [E: packages/coding-agent/src/core/tools/edit.ts:175] [E: packages/coding-agent/src/core/tools/edit.ts:184]。
4. `findFile(candidates, (c) => ops.access(c), options?.operations ? "custom" : "local", signal)` 定位并检查可读写性; 自定义 `operations.access` 需以 `code: "ENOENT"` 拒绝不存在路径才会尝试其它拼写 [E: packages/coding-agent/src/core/tools/edit.ts:88] [E: packages/coding-agent/src/core/tools/edit.ts:178]。
5. 读取文件并 `splitBom()`、`normalizeToLF()`, 调用 `applyEditsToNormalizedContent(normalizedContent, edits, shown)` [E: packages/coding-agent/src/core/tools/edit.ts:190] [E: packages/coding-agent/src/core/tools/edit.ts:195] [E: packages/coding-agent/src/core/tools/edit.ts:196] [E: packages/coding-agent/src/core/tools/edit.ts:197]。
6. 先调用 `generateEditDiff()`（若 diff 计算出错则不会污染磁盘）, 再在原文件含 `\r` 时用 `applyReplacementsToOriginal(content, replacements)` 把改动精准嫁接回原始字节（未修改行保留原换行符）并拼回 BOM 写入 [E: packages/coding-agent/src/core/tools/edit.ts:203] [E: packages/coding-agent/src/core/tools/edit.ts:208] [E: packages/coding-agent/src/core/tools/edit.ts:210] [E: packages/coding-agent/src/core/tools/edit.ts:211]。
7. 返回成功文本和 `details: editDiff` [E: packages/coding-agent/src/core/tools/edit.ts:218] [E: packages/coding-agent/src/core/tools/edit.ts:221]。

## 8 EditOperations 与 fuzzy match edge

`applyEditsToNormalizedContent()` 先对原 normalized content 匹配全部 edits; 任一 edit 触发 fuzzy match 时, 全部匹配切换到 `normalizeForFuzzyMatch()` 空间（NFKC、逐行 `trimEnd()`、智能引号→ASCII、Unicode 破折号→`-`、特殊空格→普通空格）, 再用 `widenReplacementsToLines()` 将改动行块映射回原内容以保留未修改行的原始字节 [E: packages/coding-agent/src/core/tools/edit-diff.ts:77] [E: packages/coding-agent/src/core/tools/edit-diff.ts:80] [E: packages/coding-agent/src/core/tools/edit-diff.ts:96] [E: packages/coding-agent/src/core/tools/edit-diff.ts:176] [E: packages/coding-agent/src/core/tools/edit-diff.ts:359] [E: packages/coding-agent/src/core/tools/edit-diff.ts:361] [E: packages/coding-agent/src/core/tools/edit-diff.ts:396]。重叠、重复与 no-op 均在写入前报错 [E: packages/coding-agent/src/core/tools/edit-diff.ts:371] [E: packages/coding-agent/src/core/tools/edit-diff.ts:388] [E: packages/coding-agent/src/core/tools/edit-diff.ts:401]。

`EditOperations` 可替换 `readFile` / `writeFile` / `access` 三个方法以支持远程编辑 [E: packages/coding-agent/src/core/tools/edit.ts:79] [E: packages/coding-agent/src/core/tools/edit.ts:81] [E: packages/coding-agent/src/core/tools/edit.ts:83] [E: packages/coding-agent/src/core/tools/edit.ts:88]。测试覆盖自定义 `access` 抛错透传、重叠失败与备选拼写报错 [E: packages/coding-agent/test/tools.test.ts:460] [E: packages/coding-agent/test/tools.test.ts:503] [E: packages/coding-agent/test/tools.test.ts:510] [E: packages/coding-agent/test/tools.test.ts:1754]。

## 9 computeEditsDiff 与 TUI preview

`computeEditsDiff(path, edits, cwd)` 使用同一套 `findFile(readCandidates(...))`（仅检查 `R_OK`）、`applyEditsToNormalizedContent()` 和 `generateEditDiff()`, 失败时返回 `{ error }` 而不是抛错 [E: packages/coding-agent/src/core/tools/edit-diff.ts:707] [E: packages/coding-agent/src/core/tools/edit-diff.ts:714] [E: packages/coding-agent/src/core/tools/edit-diff.ts:721] [E: packages/coding-agent/src/core/tools/edit-diff.ts:729] [E: packages/coding-agent/src/core/tools/edit-diff.ts:732] [E: packages/coding-agent/src/core/tools/edit-diff.ts:735]。

`renderers/edit.ts` 为 `renderShell: "self"` 自渲染工具, 自行应用 `context.outputPad`; 在 `renderCall()` 参数完整时异步调用 `computeEditsDiff()`, `renderResult()` settle 后更新预览并避免重复显示相同 diff [E: packages/coding-agent/src/core/tools/renderers/edit.ts:174] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:189] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:202] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:205] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:236] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:249]。

## 10 file mutation queue 关系

`edit` 调用复数版 `withFileMutationQueues()`, 对所有候选拼写一次性按请求顺序排队; 若某个备选拼写解析失败（如符号链接环或文件名过长）, 该备选键退回词法路径而不导致整次编辑失败 [E: packages/coding-agent/src/core/tools/edit.ts:164] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:47] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:55]。`edit` 与 `write` 共享同一个 per-file 队列（Windows 下通过 `getPathComparisonKey()` 大小写无关归并） [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:20] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:23] [E: packages/coding-agent/test/file-mutation-queue.test.ts:109] [E: packages/coding-agent/test/file-mutation-queue.test.ts:161] [E: packages/coding-agent/test/file-mutation-queue.test.ts:355]。

## Sources

- packages/coding-agent/src/core/tools/edit.ts
- packages/coding-agent/src/core/tools/edit-diff.ts
- packages/coding-agent/src/core/tools/renderers/edit.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/tools/file-mutation-queue.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/test/tools.test.ts
- packages/coding-agent/test/edit-tool-legacy-input.test.ts
- packages/coding-agent/test/file-mutation-queue.test.ts

## 相关

- [subsys.coding-agent.edit-engine](../../subsystems/coding-agent/edit-engine.md): `edit-diff.ts` 的匹配、窗口化 diff 和原始换行保留子系统。
- [subsys.coding-agent.file-mutation-queue](../../subsystems/coding-agent/file-mutation-queue.md): `edit` 与 `write` 共用的 per-file 变更串行化队列。
- [ref.tools-catalog](../../reference/tools-catalog.md): 内置工具目录。
