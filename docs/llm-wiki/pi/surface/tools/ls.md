---
id: surface.tools.ls
title: ls 目录列出工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/ls.ts
  - packages/coding-agent/src/core/tools/renderers/ls.ts
  - packages/coding-agent/src/core/tools/path-utils.ts
  - packages/coding-agent/src/utils/paths.ts
  - packages/coding-agent/src/core/tools/truncate.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/agent-loop.ts
  - packages/agent/src/types.ts
  - packages/coding-agent/test/tools.test.ts
symbols:
  - createLsTool
  - createLsToolDefinition
  - LsToolInput
  - LsToolDetails
  - LsOperations
related:
  - subsys.coding-agent.output-truncation
  - subsys.coding-agent.path-resolution
  - ref.tools-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ls` 是 pi-coding-agent 暴露给模型的目录列出工具: 经 `findExisting(readCandidates(...))` 定位目录（保留前导 `@` 与 Unicode 空格）, 按字母序返回条目（含 dotfiles, 目录加 `/`）, 并受 entry limit（默认 500, 下限 clamp 为 1）与 50KB 截断控制。

## 能回答的问题

- `ls` 的 wire name、工厂函数和 TypeBox input schema 是什么?
- `path` 与 `limit`（含 `limit <= 0` 行为）如何处理?
- 目录条目如何排序、标记目录、跳过无法 `stat` 的条目?
- `LsToolDetails`、`executionMode` 和装配路径是什么?

## 1 Identity

`createLsToolDefinition(cwd, options)` 返回 `ToolDefinition<typeof lsSchema, LsToolDetails | undefined>`, `name` 与 `label` 都是 `"ls"` [E: packages/coding-agent/src/core/tools/ls.ts:53] [E: packages/coding-agent/src/core/tools/ls.ts:59] [E: packages/coding-agent/src/core/tools/ls.ts:60]。`createLsTool()` 经 `wrapToolDefinition()` 返回 `TypeBoxAgentTool<typeof lsSchema>` [E: packages/coding-agent/src/core/tools/ls.ts:186] [E: packages/coding-agent/src/core/tools/ls.ts:187]。

`LsToolInput` 是 `Static<typeof lsSchema>`, `LsToolDetails` 含可选 `truncation?: TruncationResult` 与 `entryLimitReached?: number`（无 `fullOutputPath`） [E: packages/coding-agent/src/core/tools/ls.ts:10] [E: packages/coding-agent/src/core/tools/ls.ts:20] [E: packages/coding-agent/src/core/tools/ls.ts:24] [E: packages/coding-agent/src/core/tools/ls.ts:25] [E: packages/coding-agent/src/core/tools/ls.ts:26]。

## 2 用途定位

`ls` 列出目录内容, 包含 dotfiles, 目录追加 `/`, 按字母序排序, 在 500 entries 或 `DEFAULT_MAX_BYTES / 1024` KB 先到者处截断 [E: packages/coding-agent/src/core/tools/ls.ts:22] [E: packages/coding-agent/src/core/tools/ls.ts:61] [E: packages/coding-agent/src/core/tools/truncate.ts:12]。

路径现已改为 `findExisting(readCandidates(path || ".", ctx?.cwd || cwd), options?.operations ? existing((c) => ops.exists(c)) : localEntry, signal)`: 原样保留前导 `@` 与 Unicode 空格, 仅在路径缺失时回退 macOS/空格变体 [E: packages/coding-agent/src/core/tools/ls.ts:82] [E: packages/coding-agent/src/core/tools/ls.ts:83] [E: packages/coding-agent/src/core/tools/ls.ts:84]。详情见 [subsys.coding-agent.path-resolution](../../subsystems/coding-agent/path-resolution.md)。

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `path` | `string` | 否 | `"."` | `path || "."` 交由 `readCandidates()` 查找 | 要列出的目录 [E: packages/coding-agent/src/core/tools/ls.ts:11] [E: packages/coding-agent/src/core/tools/ls.ts:83]。 |
| `limit` | `number` | 否 | `500` | `Math.max(1, Math.floor(limit ?? DEFAULT_LIMIT))` | 最大返回条目数; `limit: 0` 会被提升为 `1`, 防止误报 `"(empty directory)"` [E: packages/coding-agent/src/core/tools/ls.ts:12] [E: packages/coding-agent/src/core/tools/ls.ts:22] [E: packages/coding-agent/src/core/tools/ls.ts:95]。 |

## 4 输出 & 截断

空目录返回 `"(empty directory)"` 与 `details: undefined` [E: packages/coding-agent/src/core/tools/ls.ts:147] [E: packages/coding-agent/src/core/tools/ls.ts:148]。非空结果每行一个条目, 达 `effectiveLimit` 时设 `entryLimitReached = effectiveLimit` 并附 `Use limit=...` 提示 [E: packages/coding-agent/src/core/tools/ls.ts:128] [E: packages/coding-agent/src/core/tools/ls.ts:159] [E: packages/coding-agent/src/core/tools/ls.ts:160]。之后调用 `truncateHead(rawOutput, { maxLines: Number.MAX_SAFE_INTEGER })` 仅施加 50KB 字节上限 [E: packages/coding-agent/src/core/tools/ls.ts:154] [E: packages/coding-agent/src/core/tools/ls.ts:163]。

TUI `renderers/ls.ts` 未 expanded 时最多显示 20 行, 并在存在 `entryLimitReached` / `truncation` 时追加 `[Truncated: ...]` 警告 [E: packages/coding-agent/src/core/tools/renderers/ls.ts:39] [E: packages/coding-agent/src/core/tools/renderers/ls.ts:54]。

## 5 执行模式

`ls` 未设置 `executionMode` 或 `constrainedSampling` [E: packages/coding-agent/src/core/tools/ls.ts:58] [E: packages/coding-agent/src/core/tools/ls.ts:63]。agent-core 默认 `toolExecution` 为 `"parallel"` [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。

## 6 注册与装配

`tools/index.ts` 将 `ls` 纳入 `ToolName`、`allToolNames`、`ToolsOptions`、`createToolDefinition`、`createTool`、read-only preset 与 `createAllToolDefinitions` / `createAllTools`（不在 coding preset 与默认 active set） [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:104] [E: packages/coding-agent/src/core/tools/index.ts:115] [E: packages/coding-agent/src/core/tools/index.ts:134] [E: packages/coding-agent/src/core/tools/index.ts:157] [E: packages/coding-agent/src/core/tools/index.ts:178] [E: packages/coding-agent/src/core/tools/index.ts:191] [E: packages/coding-agent/src/core/tools/index.ts:209] [E: packages/coding-agent/src/core/tools/index.ts:222] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3932]。

## 7 execute() 走读

1. 检查并监听 `AbortSignal`, 触发则 reject `Operation aborted` [E: packages/coding-agent/src/core/tools/ls.ts:72] [E: packages/coding-agent/src/core/tools/ls.ts:77]。
2. 调用 `findExisting(readCandidates(...))`; 若 `lookup.kind === "failed"` 抛 `lookupFailure()`, 若 `missing` 或复核不存在抛 `Path not found`（custom `exists` 已返回 `true` 时复用 `checked` 免重复查询） [E: packages/coding-agent/src/core/tools/ls.ts:82] [E: packages/coding-agent/src/core/tools/ls.ts:89] [E: packages/coding-agent/src/core/tools/ls.ts:98] [E: packages/coding-agent/src/core/tools/ls.ts:99]。
3. `ops.stat(dirPath)` 确认是目录（否则抛 `Not a directory`）, `ops.readdir(dirPath)` 读取条目 [E: packages/coding-agent/src/core/tools/ls.ts:106] [E: packages/coding-agent/src/core/tools/ls.ts:107] [E: packages/coding-agent/src/core/tools/ls.ts:115]。
4. 按 `a.toLowerCase().localeCompare(b.toLowerCase())` 排序, 逐项 `ops.stat` 判断是否加 `/` 后缀（`stat` 失败的悬空链接等静默跳过）, 最后执行 `truncateHead` 与 notice 组装 [E: packages/coding-agent/src/core/tools/ls.ts:122] [E: packages/coding-agent/src/core/tools/ls.ts:136] [E: packages/coding-agent/src/core/tools/ls.ts:137] [E: packages/coding-agent/src/core/tools/ls.ts:140] [E: packages/coding-agent/src/core/tools/ls.ts:154]。

`LsOperations` 提供 `exists`、`stat`、`readdir`, 默认实现绑定 `pathExists`、`fsStat`、`fsReaddir` [E: packages/coding-agent/src/core/tools/ls.ts:33] [E: packages/coding-agent/src/core/tools/ls.ts:35] [E: packages/coding-agent/src/core/tools/ls.ts:37] [E: packages/coding-agent/src/core/tools/ls.ts:39] [E: packages/coding-agent/src/core/tools/ls.ts:42]。

## 8 设计动机与 edge

- 包含 dotfiles 是明确契约 [E: packages/coding-agent/src/core/tools/ls.ts:61] [E: packages/coding-agent/test/tools.test.ts:1425] [E: packages/coding-agent/test/tools.test.ts:1431]。
- 排序在目录 `/` 判定之前, 目录不置顶; `stat` 失败条目静默跳过 [E: packages/coding-agent/src/core/tools/ls.ts:122] [E: packages/coding-agent/src/core/tools/ls.ts:140]。
- `ls` 无文件变更队列, 也无 `fullOutputPath` spillover [E: packages/coding-agent/src/core/tools/ls.ts:24] [E: packages/coding-agent/src/core/tools/ls.ts:154]。

## Sources

- packages/coding-agent/src/core/tools/ls.ts
- packages/coding-agent/src/core/tools/renderers/ls.ts
- packages/coding-agent/src/core/tools/path-utils.ts
- packages/coding-agent/src/utils/paths.ts
- packages/coding-agent/src/core/tools/truncate.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/agent/src/agent.ts
- packages/agent/src/types.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/test/tools.test.ts

## 相关

- [subsys.coding-agent.output-truncation](../../subsystems/coding-agent/output-truncation.md): 解释 `truncateHead`、`DEFAULT_MAX_BYTES` 和共享 truncation details 的语义。
- [subsys.coding-agent.path-resolution](../../subsystems/coding-agent/path-resolution.md): 解释 `readCandidates()`、`findExisting()` 与 `exists` 契约。
- [ref.tools-catalog](../../reference/tools-catalog.md): 汇总内置工具 `ToolName`、presets 与 catalog ground truth。
