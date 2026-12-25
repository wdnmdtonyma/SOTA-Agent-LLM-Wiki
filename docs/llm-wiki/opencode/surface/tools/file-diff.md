---
id: tool.file-diff
title: FileDiff 辅助模块
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/file-diff.ts
  - packages/schema/src/file-diff.ts
symbols: [fileDiff]
related: [subsys.tools.v2, tool.edit, tool.write, tool.apply-patch, subsys.tools.codemode, execution.file-access-mutation, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/core/src/tool/plugin/file-diff.ts` **不是**注册给模型的独立工具，而是 `edit`、`write`、`patch` 以及 Code Mode 文件变更路径共用的 `FileDiff.Info` unified diff 生成函数。

## 能回答的问题

- `file-diff.ts` 是否注册了任何 LLM 工具或 plugin？
- 哪些模块直接复用 `fileDiff()`，分别在什么时机调用？
- `fileDiff()` 在空文件新建/全删场景下如何绕过通用 diff 算法？
- 缺少末尾换行符和双方皆空字符串时，返回值有何特点？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | **无**（不调用 `ctx.tool.transform` / `editor.add`，不注册任何工具或插件） |
| 导出符号 | `fileDiff(file, before, after, status = "modified"): typeof FileDiff.Info.Type` `[E: packages/core/src/tool/plugin/file-diff.ts:4]` |
| 依赖 | `@opencode/schema/file-diff`、`diff` 包的 `structuredPatch` 与 `formatPatch` |

## 2. 用途定位与调用方

尽管位于 `packages/core/src/tool/plugin/` 目录下，`file-diff.ts` 只是一个纯函数模块，统一产生符合 `FileDiff.Info`（`file`、`patch`、`additions`、`deletions`、`status`、`more?`）`[E: packages/schema/src/file-diff.ts:6]` 的差异对象：

| 调用方 | 用途 |
|---|---|
| `packages/core/src/tool/plugin/edit.ts` | 生成 `fileWrite.authorize` 审批预览 diff，以及 Formatter 或路径变更后的最终 diff `[E: packages/core/src/tool/plugin/edit.ts:354]` |
| `packages/core/src/file-write.ts`（服务于 `WriteTool`） | 在 `FileWrite.write` 中计算覆写/新建预览 diff 与格式化后的最终 diff `[E: packages/core/src/file-write.ts:120]` |
| `packages/core/src/tool/plugin/patch.ts` | 在 `patchFile()` 中计算每个 hunk 的 diff，再经 `trimDiff()` 去除公共前导缩进 `[E: packages/core/src/tool/plugin/patch.ts:307]` |
| `packages/core/src/codemode/bun.ts` | 在 Code Mode Bun 文件写入路径上构造审批预览 diff `[E: packages/core/src/codemode/bun.ts:237]` |
| `packages/core/src/codemode/diffs.ts` | 在 `changes()` 中为 `write` 新建文件合成 `added` 状态 diff（仅由 `input.content` 计算） `[E: packages/core/src/codemode/diffs.ts:139]` |

## 3. 函数签名与输入/输出 Schema

```ts
export function fileDiff(
  file: string,
  before: string,
  after: string,
  status: typeof FileDiff.Info.Type.status = "modified",
): typeof FileDiff.Info.Type
```

| 字段 | 类型 | 含义 |
|---|---|---|
| `file` | `string` | 文件路径/资源名（同时用于 patch header） |
| `patch` | `string` | `Index:` 头加 unified diff hunk 文本 |
| `additions` | `NonNegativeInt` | 新增行数（以 `+` 开头的 hunk 行数） |
| `deletions` | `NonNegativeInt` | 删除行数（以 `-` 开头的 hunk 行数） |
| `status` | `"added" \| "deleted" \| "modified"` | 默认 `"modified"` |
| `more` | `true?` | `FileDiff.Info` 可选字段，`fileDiff()` 本身不设置 |

## 4. 输出与限制

- 本函数不做字节或行数截断；对于大文件新增/全删，直接生成单 hunk 完整 diff（不经过 Myers diff）。
- 缺少末尾 `\n` 时，在 `whole()` 快速路径中显式追加 `\ No newline at end of file\n` `[E: packages/core/src/tool/plugin/file-diff.ts:37]`。

## 5. 权限

纯计算辅助函数，无权限依赖、无副作用、无 I/O。

## 6. 实现走读

1. **空边界快速路径**：当 `before === "" || after === ""` 时调用内部 `whole(file, before, after, status)` `[E: packages/core/src/tool/plugin/file-diff.ts:10]`：
   - 构造标准头 `Index: <file>\n<67 个 '='>\n--- <file>\n+++ <file>\n`。
   - 若两侧都为空字符串，直接返回仅含 header 且 `additions: 0, deletions: 0` 的对象 `[E: packages/core/src/tool/plugin/file-diff.ts:28]`。
   - 否则统计 `\n` 个数得出行数 `count`（若末尾存在 `\n` 则先剥离再计数，避免虚增一行），输出 `@@ -0,0 +1,<count> @@` 或 `@@ -1,<count> +0,0 @@` 及全部带 `+`/`-` 前缀的行。
2. **常规路径**：调用 `structuredPatch(file, file, before, after)`，遍历所有 `hunk.lines` 统计首字符为 `+` 与 `-` 的行数，再以 `formatPatch(patch)` 渲染为 unified diff 文本。

## 7. 设计动机、边界与细节

- **避免大文件新建/删除的 diff 算力开销**：`whole()` 输出与 `structuredPatch` 完全等价的 patch 格式，但复杂度为 O(n) 扫描而非 O(nd) 序列比对。
- **注意 `patch.ts` 的缩进裁剪**：`fileDiff()` 本身保留原始缩进；只有 `patch.ts` 的 `trimDiff()` 会二次剥离公共前导空格以提升展示紧凑度。
- **与 `LegacyInfo` 区分**：`@opencode/schema/file-diff` 另有 `LegacyInfo`（供 V1 快照与历史会话迁移使用）`[E: packages/schema/src/file-diff.ts:18]`，`fileDiff()` 始终产出 2.x 的 `FileDiff.Info`。

## Sources

- `packages/core/src/tool/plugin/file-diff.ts`
- `packages/schema/src/file-diff.ts`
- `packages/core/src/tool/plugin/edit.ts`
- `packages/core/src/file-write.ts`
- `packages/core/src/tool/plugin/patch.ts`
- `packages/core/src/codemode/bun.ts`
- `packages/core/src/codemode/diffs.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Edit 工具](./edit.md)
- [Write 工具](./write.md)
- [Patch 工具](./apply-patch.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [工具清单](../../reference/tool-catalog.md)
