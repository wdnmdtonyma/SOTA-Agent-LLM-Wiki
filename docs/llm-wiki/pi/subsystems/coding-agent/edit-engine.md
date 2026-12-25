---
id: subsys.coding-agent.edit-engine
title: edit diff 与模糊匹配
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/edit-diff.ts
  - packages/coding-agent/src/core/tools/edit.ts
  - packages/coding-agent/src/core/tools/renderers/edit.ts
  - packages/coding-agent/src/core/tools/file-mutation-queue.ts
  - packages/coding-agent/src/core/tools/write.ts
  - packages/coding-agent/test/tools.test.ts
  - packages/coding-agent/test/edit-tool-legacy-input.test.ts
  - packages/coding-agent/test/file-mutation-queue.test.ts
symbols:
  - computeEditsDiff
  - generateEditDiff
  - generateUnifiedPatch
  - normalizeForFuzzyMatch
  - applyEditsToNormalizedContent
  - applyReplacementsToOriginal
  - fuzzyFindText
related:
  - surface.tools.edit
  - subsys.coding-agent.file-mutation-queue
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `edit-engine` 是 pi-coding-agent 的 targeted replacement 子系统: 把 `oldText -> newText` 编辑转化为面向原文件的一次性匹配, 用窗口化 `generateEditDiff()` 控制 diff 计算成本, 并在写回时经 `applyReplacementsToOriginal()` 精准保留未修改行的原始换行符。

## 能回答的问题

- `edit` 的 fuzzy match 容忍哪些差异, 未修改行如何保留原始字节?
- `applyReplacementsToOriginal()` 怎样取代原来的整文件 `detectLineEnding` / `restoreLineEndings`?
- `generateEditDiff()` 的 32 行窗口如何避免大文件 diff 开销?
- 多个 `edits[]` 冲突、重复、空 `oldText`、no-op 分别在哪里报错?
- `computeEditsDiff()` 预览路径如何共享匹配与拼写查找逻辑?

## 职责边界

`packages/coding-agent/src/core/tools/edit-diff.ts` 定义 `normalizeToLF()`、`applyReplacementsToOriginal()`、`normalizeForFuzzyMatch()`、`fuzzyFindText()`、`applyEditsToNormalizedContent()`、`generateUnifiedPatch()`、`generateDiffString()`、`generateEditDiff()`、`accessErrorText()` 与 `computeEditsDiff()` [E: packages/coding-agent/src/core/tools/edit-diff.ts:11] [E: packages/coding-agent/src/core/tools/edit-diff.ts:21] [E: packages/coding-agent/src/core/tools/edit-diff.ts:77] [E: packages/coding-agent/src/core/tools/edit-diff.ts:250] [E: packages/coding-agent/src/core/tools/edit-diff.ts:343] [E: packages/coding-agent/src/core/tools/edit-diff.ts:409] [E: packages/coding-agent/src/core/tools/edit-diff.ts:420] [E: packages/coding-agent/src/core/tools/edit-diff.ts:589] [E: packages/coding-agent/src/core/tools/edit-diff.ts:699] [E: packages/coding-agent/src/core/tools/edit-diff.ts:707]。旧的 `detectLineEnding()` / `restoreLineEndings()` 已从 `edit-diff.ts` 移除, 改由 `applyReplacementsToOriginal()` + `getLineEndingAt()` 逐替换点保留换行符 [E: packages/coding-agent/src/core/tools/edit-diff.ts:21] [E: packages/coding-agent/src/core/tools/edit-diff.ts:63]。

`packages/coding-agent/src/core/tools/edit.ts` 负责工具 schema、legacy 兼容、候选拼写队列与读写 I/O; `renderers/edit.ts` 负责调用 `computeEditsDiff()` 渲染预览 [E: packages/coding-agent/src/core/tools/edit.ts:142] [E: packages/coding-agent/src/core/tools/edit.ts:164] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:189]。

## 关键文件

- `packages/coding-agent/src/core/tools/edit-diff.ts`: 核心匹配、窗口化 diff 与原始换行保留算法 [E: packages/coding-agent/src/core/tools/edit-diff.ts:21] [E: packages/coding-agent/src/core/tools/edit-diff.ts:343] [E: packages/coding-agent/src/core/tools/edit-diff.ts:589] [E: packages/coding-agent/src/core/tools/edit-diff.ts:707]。
- `packages/coding-agent/src/core/tools/edit.ts`: `edit` 执行入口与 `prepareEditArguments()` [E: packages/coding-agent/src/core/tools/edit.ts:102] [E: packages/coding-agent/src/core/tools/edit.ts:160] [E: packages/coding-agent/src/core/tools/edit.ts:203] [E: packages/coding-agent/src/core/tools/edit.ts:210]。
- `packages/coding-agent/src/core/tools/renderers/edit.ts`: TUI 异步预览与 `outputPad` 自渲染 [E: packages/coding-agent/src/core/tools/renderers/edit.ts:189] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:202] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:249]。
- `packages/coding-agent/src/core/tools/file-mutation-queue.ts`: `withFileMutationQueues()` 串行化窗口 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:47]。

## 数据模型与函数

`TextReplacement` 描述 `{ matchIndex, matchLength, newText }`, `AppliedEditsResult` 返回 `{ baseContent, newContent, replacements }` 供 `generateEditDiff()` 与 `applyReplacementsToOriginal()` 复用 [E: packages/coding-agent/src/core/tools/edit-diff.ts:117] [E: packages/coding-agent/src/core/tools/edit-diff.ts:237] [E: packages/coding-agent/src/core/tools/edit-diff.ts:241]。`FuzzyMatchResult` 记录 `found`、`index`、`matchLength`、`usedFuzzyMatch`、`contentForReplacement` [E: packages/coding-agent/src/core/tools/edit-diff.ts:216]。`EditDiff` 为 `{ diff, patch, firstChangedLine }` [E: packages/coding-agent/src/core/tools/edit-diff.ts:572]。

`EditToolInput` 的 public schema 仅含 `path` 与 `edits[]`（`oldText`/`newText` 元素）, legacy 顶层 `oldText`/`newText` 仅在 `prepareEditArguments()` 中折叠进 `edits[]` [E: packages/coding-agent/src/core/tools/edit.ts:30] [E: packages/coding-agent/src/core/tools/edit.ts:102] [E: packages/coding-agent/test/edit-tool-legacy-input.test.ts:21] [E: packages/coding-agent/test/edit-tool-legacy-input.test.ts:27]。

## 控制流

1. `applyEditsToNormalizedContent()` 先把所有 `edits` 的 `oldText` / `newText` 经 `normalizeToLF()` 规范化, 并拒绝空 `oldText` [E: packages/coding-agent/src/core/tools/edit-diff.ts:343] [E: packages/coding-agent/src/core/tools/edit-diff.ts:348] [E: packages/coding-agent/src/core/tools/edit-diff.ts:354]。
2. 对原 `normalizedContent` 执行 `fuzzyFindText()`, 任一 edit 使用 fuzzy 时将全部匹配切换到 `normalizeForFuzzyMatch(normalizedContent)` 空间 [E: packages/coding-agent/src/core/tools/edit-diff.ts:359] [E: packages/coding-agent/src/core/tools/edit-diff.ts:360] [E: packages/coding-agent/src/core/tools/edit-diff.ts:361]。
3. 对每个 edit 检查 not-found 与 `countOccurrences() > 1` 重复冲突 [E: packages/coding-agent/src/core/tools/edit-diff.ts:366] [E: packages/coding-agent/src/core/tools/edit-diff.ts:371]。
4. 按 `matchIndex` 排序并检查相邻替换是否重叠 [E: packages/coding-agent/src/core/tools/edit-diff.ts:384] [E: packages/coding-agent/src/core/tools/edit-diff.ts:388]。
5. 若用到 fuzzy matching, 经 `widenReplacementsToLines()` 将改动扩展到完整行块以便未触碰行保留原始字节; 再由 `applyReplacements()` 合成 `newContent`, 若等于 `baseContent` 则抛 no-change 错误 [E: packages/coding-agent/src/core/tools/edit-diff.ts:155] [E: packages/coding-agent/src/core/tools/edit-diff.ts:176] [E: packages/coding-agent/src/core/tools/edit-diff.ts:396] [E: packages/coding-agent/src/core/tools/edit-diff.ts:399] [E: packages/coding-agent/src/core/tools/edit-diff.ts:401]。
6. `generateEditDiff()` 用 `getDiffWindows()` 在每个替换前后保留 `DIFF_WINDOW_MARGIN_LINES`（32）行上下文, 逐窗口跑 `Diff.diffLines()` 与 `Diff.structuredPatch()`, 合并跳过标记和 hunks, 避免整文件 diff 内存与耗时开销 [E: packages/coding-agent/src/core/tools/edit-diff.ts:582] [E: packages/coding-agent/src/core/tools/edit-diff.ts:589] [E: packages/coding-agent/src/core/tools/edit-diff.ts:601] [E: packages/coding-agent/src/core/tools/edit-diff.ts:616] [E: packages/coding-agent/src/core/tools/edit-diff.ts:645]。
7. `edit.ts` 若原文含 `\r`（`content !== normalizedContent`）, 调用 `applyReplacementsToOriginal(content, replacements)`: 通过统计 CRLF 数量把 LF 偏移映射回原始偏移, 仅用替换起点所在行的换行符（`getLineEndingAt()`, 孤立 CR 仅在全文无 LF 时视为 classic Mac 换行）重写 `newText` 中的 `\n`, 并在接缝处遇 `CR`+`LF` 时补 `\n` 防止合并成一个 CRLF [E: packages/coding-agent/src/core/tools/edit.ts:210] [E: packages/coding-agent/src/core/tools/edit-diff.ts:21] [E: packages/coding-agent/src/core/tools/edit-diff.ts:27] [E: packages/coding-agent/src/core/tools/edit-diff.ts:42] [E: packages/coding-agent/src/core/tools/edit-diff.ts:50] [E: packages/coding-agent/src/core/tools/edit-diff.ts:63] [E: packages/coding-agent/src/core/tools/edit-diff.ts:66]。
8. `computeEditsDiff()` 用 `findFile(readCandidates(path, cwd), ...)` 查找可读拼写, 失败返回 `{ error }`, 成功走相同 `applyEditsToNormalizedContent()` + `generateEditDiff()` [E: packages/coding-agent/src/core/tools/edit-diff.ts:707] [E: packages/coding-agent/src/core/tools/edit-diff.ts:714] [E: packages/coding-agent/src/core/tools/edit-diff.ts:719] [E: packages/coding-agent/src/core/tools/edit-diff.ts:729] [E: packages/coding-agent/src/core/tools/edit-diff.ts:732]。

## fuzzy match 与 normalize 规则

`fuzzyFindText()` 优先执行 `content.indexOf(oldText)`, 找不到才退回 `normalizeForFuzzyMatch()`: NFKC、逐行 `trimEnd()`、智能单/双引号→ASCII、Unicode 破折号→`-`、特殊空格→普通空格 [E: packages/coding-agent/src/core/tools/edit-diff.ts:80] [E: packages/coding-agent/src/core/tools/edit-diff.ts:83] [E: packages/coding-agent/src/core/tools/edit-diff.ts:86] [E: packages/coding-agent/src/core/tools/edit-diff.ts:88] [E: packages/coding-agent/src/core/tools/edit-diff.ts:92] [E: packages/coding-agent/src/core/tools/edit-diff.ts:96] [E: packages/coding-agent/src/core/tools/edit-diff.ts:250] [E: packages/coding-agent/src/core/tools/edit-diff.ts:252] [E: packages/coding-agent/src/core/tools/edit-diff.ts:264]。重复检测 `countOccurrences()` 同样在 fuzzy-normalized 空间运行 [E: packages/coding-agent/src/core/tools/edit-diff.ts:290]。

## 设计动机与权衡

- 窗口化 diff 将大型文件局部编辑的 diff 成本从 O(文件大小) 降至 O(改动大小) [E: packages/coding-agent/src/core/tools/edit-diff.ts:589]。
- `applyReplacementsToOriginal()` 避免了混合换行符文件（部分 CRLF、部分 LF）被整文件重写为单一换行符 [E: packages/coding-agent/src/core/tools/edit-diff.ts:21]。
- 全部 edits 先在原文件匹配再统一应用, 防止前一替换干扰后续匹配且确保任一失败不会部分落盘 [E: packages/coding-agent/src/core/tools/edit-diff.ts:359] [E: packages/coding-agent/src/core/tools/edit-diff.ts:384]。

## gotcha

- `edit.ts` 在写盘前先计算 `generateEditDiff()`, 避免 diff 计算抛错时文件已被改写 [E: packages/coding-agent/src/core/tools/edit.ts:203] [E: packages/coding-agent/src/core/tools/edit.ts:211]。
- `widenReplacementsToLines()` 在原始与归一化行数不一致时显式抛错 [E: packages/coding-agent/src/core/tools/edit-diff.ts:183]。
- `computeEditsDiff()` 只读不写, 不进 `withFileMutationQueues()` [E: packages/coding-agent/src/core/tools/edit-diff.ts:707]。

## 跨包边界

`edit-engine` 属于 `pi-coding-agent`, 由 `pi-agent-core` 并行调度; 同文件安全依赖 [subsys.coding-agent.file-mutation-queue](file-mutation-queue.md), 工具表面合约见 [surface.tools.edit](../../surface/tools/edit.md)。

## Sources

- packages/coding-agent/src/core/tools/edit-diff.ts
- packages/coding-agent/src/core/tools/edit.ts
- packages/coding-agent/src/core/tools/renderers/edit.ts
- packages/coding-agent/src/core/tools/file-mutation-queue.ts
- packages/coding-agent/src/core/tools/write.ts
- packages/coding-agent/test/tools.test.ts
- packages/coding-agent/test/edit-tool-legacy-input.test.ts
- packages/coding-agent/test/file-mutation-queue.test.ts

## 相关

- [surface.tools.edit](../../surface/tools/edit.md): 模型可见 `edit` tool 的 schema、注册装配、renderer 和 execute path。
- [subsys.coding-agent.file-mutation-queue](file-mutation-queue.md): `edit` 与 `write` 共用的 per-file 变更串行化队列。
