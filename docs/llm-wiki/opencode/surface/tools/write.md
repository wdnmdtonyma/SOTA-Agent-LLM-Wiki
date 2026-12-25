---
id: tool.write
title: Write 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/write.ts
  - packages/core/src/file-write.ts
symbols: [WriteTool]
related: [subsys.tools.v2, subsys.tools.codemode, tool.edit, tool.apply-patch, tool.file-diff, execution.file-access-mutation, execution.permissions-v2, integrations.formatters, ref.tool-catalog, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `write` 是 OpenCode 2.x 的整文件创建与覆写工具，自动建父目录并几乎全部逻辑委托给 `FileWrite.Service`，与 `edit`/`patch` 共享 `edit` 权限动作。

## 能回答的问题

- `write` 工具本身与 `FileWrite.Service` 之间如何分工？
- 覆写已有文件与新建文件时，预览 diff 和格式化后的 diff 如何生成？
- `write` 在哪些模型下被隐藏，与 `edit` 的选择规则是什么？
- `write` 的权限审批顺序（外目录 vs `edit`）与锁粒度如何保证并发安全？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `write`（无 `namespace`） `[E: packages/core/src/tool/plugin/write.ts:15]` |
| Plugin ID | `opencode.tool.write`（导出 `WriteTool.Plugin`，在 `packages/core/src/plugin/internal.ts:270` 装配） `[E: packages/core/src/tool/plugin/write.ts:34]` |
| `codemode` 选项 | `full_codemode.enabled === true` 时为 `{ codemode: { pinned: true, description: ... }, permission: "edit" }`；否则为 `{ codemode: false, permission: "edit" }` `[E: packages/core/src/tool/plugin/write.ts:43]` |
| `options.permission` | `"edit"`（与 `edit`、`patch` 共享） `[E: packages/core/src/tool/plugin/write.ts:50]` |
| 模型门控 | `modelTools()` 对 GPT-5+（非 OSS、非 GPT-4）隐藏 `edit`/`write` 并改用 `patch`；其余模型暴露 `write` `[E: packages/core/src/tool/model-policy.ts:22]` |

## 2. 用途定位

`WriteTool` 仅负责向模型暴露最简的 `{ path, content }` 契约，并把全部路径解析、权限审批、文件锁、BOM 保留写入和 Formatter 执行交给 `FileWrite.write` `[E: packages/core/src/tool/plugin/write.ts:58]`。局部改动优先使用 [Edit 工具](./edit.md)。

## 3. 输入 Schema 表

`WriteTool.Input` `[E: packages/core/src/tool/plugin/write.ts:18]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `path` | `string` | 是 | — | 相对路径按当前 Location 解析，也支持绝对路径及外部目录 | 目标文件路径（缺失父目录会自动创建） |
| `content` | `string` | 是 | — | — | 要写入的完整文件内容 |

## 4. 输出 Schema 与元数据

- `Output`: `Schema.String` `[E: packages/core/src/tool/plugin/write.ts:25]`，按 `written.existed` 返回 ``Created file successfully: ${written.resource}`` 或 ``Wrote file successfully: ${written.resource}``。
- `metadata`: `{ files: [written.diff] }`，携带 `FileDiff.Info` 结构（若 Formatter 修改了文本则按格式化后结果重算 diff）`[E: packages/core/src/file-write.ts:124]`。

## 5. 权限

全部权限断言由 `FileWrite.write` 顺序执行：

1. `target(input.path, context)` 调用 `access.resolve({ path: file, kind: "file" })` 与 `access.authorizeExternal([target], context)`，对工作区外绝对路径请求 `external_directory` 审批 `[E: packages/core/src/file-write.ts:98]`。
2. `authorize(resolved, context, preview)` 断言 `action: "edit"`、`resources: [resolved.resource]`、`save: [always(resolved)]`、`aliases: FileAccess.aliases([resolved])`，预览以 `{ files: [{ ...preview }] }` 浅拷贝传入 `metadata` `[E: packages/core/src/file-write.ts:62]`。

## 6. `execute()` 走读

1. `WriteTool.execute` 直接调用 `fileWrite.write(input, context)` `[E: packages/core/src/tool/plugin/write.ts:58]`。
2. `FileWrite.write` 先解析目标并获外目录许可，再在 `fileMutation.withLock([resolved])` 内执行 `[E: packages/core/src/file-write.ts:116]`：
   - 调用 `FileMutation.readOptionalText` 读取可能存在的旧内容（缺失时 `before = ""`、`status = "added"`，存在时 `status = "modified"`）。
   - 用 `fileDiff(resolved.resource, before, Bom.split(input.content).text, status)` 构造预览 diff `[E: packages/core/src/file-write.ts:120]`。
   - 调用 `serviceAuthorize` 请求 `edit` 权限。
   - 调用 `commit(resolved, input.content)`：经 `fileMutation.writeTextPreservingBom` 保留原有 UTF-8 BOM 落盘，再运行 `formatter.file(target)` 并在命中时同步 BOM 返回格式化文本 `[E: packages/core/src/file-write.ts:107]`。
   - 若 `written.formatted !== undefined`，重算 `fileDiff(written.resource, before, written.formatted, status)`。
3. `WriteTool` 把任何非 `ToolFailure` 的错误统一包成 `new ToolFailure({ message: "Unable to write <path>", error })`（保留权限拒绝 defect 通道）。

## 7. 设计动机、边界与细节

- **与 `CodeModeDiffs` 的差异**：尽管 `WriteTool` 自身在 `metadata.files` 里返回了 `[written.diff]`，`CodeModeDiffs.changes` 对 `write` 的处理却是从 `input.content` 与输出正则 `^(Created|Wrote) file successfully: (.+)$` 反推变更（新建时计算行数与 patch，覆写时只记 `status: "modified"` 而不读取旧文件）`[E: packages/core/src/codemode/diffs.ts:132]`。
- **保留的待办**：源码标注了重新评估参数名是否改为 `filePath` 的 `TODO`，以及 watcher 事件、snapshot/undo、LSP 诊断三项待接入 `TODO`。

## Sources

- `packages/core/src/tool/plugin/write.ts`
- `packages/core/src/file-write.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/core/src/codemode/diffs.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [Edit 工具](./edit.md)
- [Patch 工具](./apply-patch.md)
- [FileDiff 辅助模块](./file-diff.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [格式化器子系统](../../subsystems/integrations/formatters.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
