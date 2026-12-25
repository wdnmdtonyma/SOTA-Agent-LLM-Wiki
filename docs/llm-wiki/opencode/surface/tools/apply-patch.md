---
id: tool.apply-patch
title: Patch 工具（原 Apply Patch）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/patch.ts
  - packages/core/src/tool/patch.txt
  - packages/core/src/tool/patch-grammar.txt
symbols: [PatchTool]
related: [subsys.tools.v2, subsys.tools.codemode, tool.edit, tool.write, tool.file-diff, execution.patch-v2, execution.file-access-mutation, execution.permissions-v2, integrations.formatters, ref.patch-format, ref.tool-catalog, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 中多文件补丁工具的 wire name 为 `patch`，附带 Lark freeform 语法约束，专门面向 GPT-5+ 模型（取代 `edit` 与 `write`），并与两者共享 `edit` 权限动作。

## 能回答的问题

- `patch` 工具的 wire name、freeform Lark 语法与模型门控规则是什么？
- 为什么 `patch` 的结构化 `Output` 是空对象 `{}`？
- 多 hunk 同时修改/删除/重命名同一文件时，`execute()` 如何串联状态与加锁？
- macOS/Windows 下仅改变文件大小写的 `Move to:` 重命名为何要走 `recased` 特殊路径？
- `patch` 的权限审批顺序（每 hunk 外目录 vs 批量 `edit`）如何工作？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | **`patch`**（无 `namespace`） `[E: packages/core/src/tool/plugin/patch.ts:21]` |
| Plugin ID | `opencode.tool.patch`（导出 `PatchTool.Plugin`，在 `packages/core/src/plugin/internal.ts:241` 装配） `[E: packages/core/src/tool/plugin/patch.ts:52]` |
| `codemode` 选项 | `full_codemode.enabled === true` 时为 `{ codemode: { pinned: true, description: ... }, permission: "edit" }`；否则为 `{ codemode: false, permission: "edit" }` `[E: packages/core/src/tool/plugin/patch.ts:64]` |
| `options.permission` | `"edit"`（与 `edit`、`write` 共享） `[E: packages/core/src/tool/plugin/patch.ts:71]` |
| Freeform 语法 | `freeform: { type: "lark", grammar: GRAMMAR }`，读取自 `packages/core/src/tool/patch-grammar.txt` `[E: packages/core/src/tool/plugin/patch.ts:76]` |
| 模型门控 | `modelTools()` 仅对 GPT-5+（ID 含 `gpt-` 且排除 `oss` 与 `gpt-4`）保留 `patch` 并隐藏 `edit`/`write`；其余模型隐藏 `patch` `[E: packages/core/src/tool/model-policy.ts:22]` |

## 2. 用途定位

`PatchTool` 解析 `*** Begin Patch ... *** End Patch` 信封格式的多文件操作（`Add File`、`Delete File`、`Update File` 与可选 `Move to:`），把解析和 diff 推导委托给 `@opencode/util/patch`（`Patch.parse` / `Patch.derive` / `Patch.joinBom`）`[E: packages/util/src/patch.ts:49]`，并借助 `fileDiff` 生成审批预览和格式化后的最终 diff。描述文本来自 `packages/core/src/tool/patch.txt`。

## 3. 输入 Schema 与 Lark 语法

`PatchTool.Input` `[E: packages/core/src/tool/plugin/patch.ts:23]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `patchText` | `string` | 是 | — | 运行时要求非空且至少解析出 1 个 hunk | 完整补丁文本 |

`patch-grammar.txt` 定义的 Lark 语法约束（关键规则）`[E: packages/core/src/tool/patch-grammar.txt:1]`：

- 外层信封：`*** Begin Patch` + 1 个以上 `hunk` + `*** End Patch`。
- `add_hunk`：`*** Add File: <filename>` 后接至少 1 条 `+...` 内容行。
- `delete_hunk`：`*** Delete File: <filename>`（无内容行）。
- `update_hunk`：`*** Update File: <filename>`，可选 `*** Move to: <filename>`，可选 `change`（`@@` / `@@ <context>` 与 `+`/`-`/` ` 行序列，末尾可选 `*** End of File`）。

## 4. 输出 Schema 与元数据

- `Output`: `Schema.Record(Schema.String, Schema.Never)` — 契约上**有意保持为空对象 `{}`** `[E: packages/core/src/tool/plugin/patch.ts:29]`。
- 模型可见 `content`：首行 `"Success. Updated the following files:"`，随后逐行输出 `A <file>`、`D <file>` 或 `M <file>`。
- `metadata`: `{ files }`，每项为经 `patchFile` 与 `trimDiff`（裁剪所有内容行的公共前导缩进）处理后的 `FileDiff.Info` `[E: packages/core/src/tool/plugin/patch.ts:307]`。

## 5. 权限

1. **逐 hunk 外目录审批**：`resolveTarget` 对 `hunk.path` 以及 `update` 的 `hunk.movePath` 若检测到 `target.externalDirectory`，立即调用 `access.authorizeExternal([target], context, { filepath, parentDir })`。
2. **批量 `edit` 审批**：收集全部 hunk 的目标（含 `moveTarget`）与完整拼接的 `diff` 字符串、`files` 数组，一次性调用 `FileWrite.authorize(permission, targets, context, { filepath, diff, files })` `[E: packages/core/src/tool/plugin/patch.ts:202]`。

## 6. `execute()` 走读

1. 先执行 `Patch.parse(input.patchText)`；若解析成功，立即提取所有 `hunk.path` 与 `hunk.movePath` 作为 `lockTargets`，并在任何路径解析或权限询问前获取 `fileMutation.withLock(lockTargets)` 锁 `[E: packages/core/src/tool/plugin/patch.ts:289]`。
2. 校验 `patchText` 非空、解析结果成功且 `hunks.length > 0`。
3. **准备阶段（内存串联）**：遍历所有 hunk，用 `updates` Map（键为 `FileAccess.key(target)`）记录每份文件的最新内存内容（`null` 表示已删）：
   - `add`：`before = ""`、`after = Bom.split(hunk.contents).text`。
   - `delete`：若已被前序 hunk 删除则报错，否则从 `updates` 或磁盘读取 `before` 并置 `content = null`。
   - `update`：从 `updates` 或 `FileMutation.readEditableText` 读取带 BOM 的原文，调用 `Patch.derive` 计算新内容并 `Patch.joinBom` 保留 BOM；若带 `movePath` 且目标 key 不同，则把原 key 置为 `null`、新 key 写入新内容。
4. 构造预览 `patchFiles` 并发起一次批量 `FileWrite.authorize`。
5. **写入阶段**：按序执行删除、写入、移动，并用 `completed` 数组记录已完成的资源（任一步失败时错误信息附带 `Completed before failure: ...`）：
   - 若为同环境、仅大小写不同、原路径为普通文件（非符号链接）且新路径已 `stat` 存在的重命名（`recased === true`），则改为原地覆写原路径再调用 `files.move` 重命名，避免大小写不敏感文件系统上“先写新名再删旧名”把文件直接删掉 `[E: packages/core/src/tool/plugin/patch.ts:218]`。
   - 否则先写入 `moveTarget` 再删除旧路径。
6. **格式化与最终 diff**：对 `updates` 中所有非删除目标读取落盘内容并调用 `FileWrite.format(formatter, target, current.bom)`，随后按格式化结果重建 `metadata.files` 并返回空 `output: {}`。

## 7. 设计动机、边界与细节

- **先加锁再审批**：因为解析阶段会逐 hunk 触发外目录审批，把 `fileMutation.withLock(lockTargets)` 放在最外层可避免多 hunk 在审批等待期间被并发修改。
- **跨环境移动不走 `recased`**：`recased` 显式校验 `moveTarget.environment.id === change.target.environment.id`，不同机器上的同名路径绝不会被当作大小写重命名。
- **符号链接保持写后删**：`stat(...).type === "file"` 排除符号链接，避免误改链接目标本身。
- **`CodeModeDiffs` 兼容**：`CodeModeDiffs.changes` 从 `patch` 的 `metadata.files` 直接读取变更记录 `[E: packages/core/src/codemode/diffs.ts:124]`。

## Sources

- `packages/core/src/tool/plugin/patch.ts`
- `packages/core/src/tool/patch.txt`
- `packages/core/src/tool/patch-grammar.txt`
- `packages/util/src/patch.ts`
- `packages/core/src/file-write.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/core/src/codemode/diffs.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [Edit 工具](./edit.md)
- [Write 工具](./write.md)
- [FileDiff 辅助模块](./file-diff.md)
- [Patch 子系统 V2](../../subsystems/execution/patch-v2.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [格式化器子系统](../../subsystems/integrations/formatters.md)
- [Patch 格式参考](../../reference/patch-format.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
