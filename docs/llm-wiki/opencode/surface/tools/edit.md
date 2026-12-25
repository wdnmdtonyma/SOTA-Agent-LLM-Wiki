---
id: tool.edit
title: Edit 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/edit.ts
  - packages/core/src/file-write.ts
symbols: [EditTool]
related: [subsys.tools.v2, subsys.tools.codemode, tool.write, tool.apply-patch, tool.file-diff, execution.file-access-mutation, execution.permissions-v2, integrations.formatters, ref.tool-catalog, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `edit` 是 OpenCode 2.x 的精确文本替换工具，共享 `edit` 权限动作，提供三层 LF 视图匹配、LCS 行尾保留以及未命中时的可读性保护提示。

## 能回答的问题

- `edit` 在哪些模型和模式下可见，为何与 `write`、`patch` 共享 `permission: "edit"`？
- `edit` 如何处理 CRLF、混合行尾和仅改动 `\r` 的行尾转换？
- 精确匹配失败时，两级模糊回退（Unicode 归一与行尾空白忽略）分别做了什么？
- 为什么 `fileWrite.authorize` 会在报错“未找到/匹配多处”之前执行？
- 找不到 `oldString` 时，`missHint` 如何投票定位近似行并防止泄露无权读取的内容？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `edit`（无 `namespace`） `[E: packages/core/src/tool/plugin/edit.ts:20]` |
| Plugin ID | `opencode.tool.edit`（导出 `EditTool.Plugin`，在 `packages/core/src/plugin/internal.ts:245` 装配） `[E: packages/core/src/tool/plugin/edit.ts:283]` |
| `codemode` 选项 | `full_codemode.enabled === true` 时为 `{ codemode: { pinned: true, description: ... }, permission: "edit" }`；否则为 `{ codemode: false, permission: "edit" }` `[E: packages/core/src/tool/plugin/edit.ts:294]` |
| `options.permission` | `"edit"`（与 `write`、`patch` 共享，用于工具目录整工具过滤） `[E: packages/core/src/tool/plugin/edit.ts:301]` |
| 模型门控 | `modelTools()` 对 GPT-5+（含 `gpt-` 且排除 `oss` 与 `gpt-4`）隐藏 `edit`/`write` 并改用 `patch`；其余模型保留 `edit`/`write`、隐藏 `patch` `[E: packages/core/src/tool/model-policy.ts:22]` |

## 2. 用途定位

`EditTool` 面向已有文件的局部修改，内部通过 `FileWrite.Service` 复用目标解析、外目录审批、`edit` 权限断言、保留 UTF-8 BOM 的写入与自动格式化，并借助共享函数 `fileDiff` 生成预览和落盘后的差异 `[E: packages/core/src/file-write.ts:98]`。文件创建或整文件覆写交给 [Write 工具](./write.md)，GPT-5+ 多文件补丁交给 [Patch 工具](./apply-patch.md)。

## 3. 输入 Schema 表

`EditTool.Input` `[E: packages/core/src/tool/plugin/edit.ts:22]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `path` | `string` | 是 | — | 相对路径按当前 Location 解析，也支持绝对路径及外部目录 | 目标文件路径 |
| `oldString` | `string` | 是 | — | 运行时禁止为空字符串且不得等于 `newString` | 待查找替换的原文片段（不含 `read` 行号前缀） |
| `newString` | `string` | 是 | — | 运行时须与 `oldString` 不同 | 替换后的文本片段 |
| `replaceAll` | `boolean`（可选） | 否 | `false` | `false` 时 `oldString` 必须唯一命中 | 是否替换全部命中处 |

## 4. 输出 Schema 与元数据

- `Output`: `Schema.String` `[E: packages/core/src/tool/plugin/edit.ts:34]`，成功文本为 ``Edited ${result.resource} (${replacements} replacement${replacements === 1 ? "" : "s"})``。
- `metadata`: `{ files: [diff] }`，其中 `diff` 为 `FileDiff.Info` 对象；仅当 `preview` 存在且 `result.resource === target.resource` 且 `formatted === replaced` 时直接复用 `preview`，否则重新计算 `fileDiff(result.resource, source, formatted)` `[E: packages/core/src/tool/plugin/edit.ts:391]`。
- 未命中提示 `missHint` 受 `hintLines = 12` 与 `hintLineLength = 200` 约束，避免输出过大或暴露整文件 `[E: packages/core/src/tool/plugin/edit.ts:212]`。

## 5. 权限

1. `fileWrite.target(input.path, context)` 解析目标并执行 `access.authorizeExternal([target], context)` `[E: packages/core/src/file-write.ts:98]`。
2. `fileWrite.authorize(target, context, preview)` 断言 `action: "edit"`、`resources: [target.resource]`、`save: [always(target)]`、`aliases: FileAccess.aliases([target])`；若预览存在则附带浅拷贝 `{ files: [{ ...preview }] }` `[E: packages/core/src/file-write.ts:62]`。
3. **关键顺序**：`fileWrite.authorize` 在 `replacements === 0`、`replacements > 1` 和 `replaced === source` 分支之前执行 `[E: packages/core/src/tool/plugin/edit.ts:356]`，确保未获编辑权限的调用不会先通过报错差异探测文件状态。
4. 仅在 `replacements === 0` 且需要生成 `missHint` 时，额外调用 `permission.allows({ action: "read", resources: [target.resource], ... })`，禁止在无读权限的文件上泄露近似行 `[E: packages/core/src/tool/plugin/edit.ts:361]`。

## 6. `execute()` 走读

1. 校验 `oldString === newString` 与 `oldString === ""`，违反即抛 `ToolFailure`。
2. 整个变更体包裹在 `fileMutation.withLock([input.path])` 内串行化，错误经 `toolFailure("Unable to edit <path>")` 包装（保留已有 `ToolFailure` 与 defect） `[E: packages/core/src/tool/plugin/edit.ts:396]`。
3. `fileWrite.target` 解析并完成外目录审批，随后 `FileMutation.readEditableText` 读取原文并把 `NotFound`、`InvalidUtf8Error`、目录 `WrongKind` 映射为清晰 `ToolFailure`。
4. **匹配策略** `[E: packages/core/src/tool/plugin/edit.ts:339]`：
   - **纯行尾变更**：`oldString.replaceAll("\r", "") === newString.replaceAll("\r", "")` 时直接在原始字节上用 `findOccurrences` 精确查找并原样替换 `newString`。
   - **常规文本变更**：`matchView` 把源文本和搜索/替换文本中的 `\r\n` 统一视图化为 `\n`（匹配 `read` 向模型展示的视图），依次尝试三层查找 `[E: packages/core/src/tool/plugin/edit.ts:182]`：
     1. 精确 `findOccurrences(view, search)` `[E: packages/core/src/tool/plugin/edit.ts:51]`；
     2. Unicode 等宽字符归一化 `normalizeForMatch`（弯单/双引号、Unicode 横线/减号、各种 Unicode 空格→ASCII），保持偏移一一对应 `[E: packages/core/src/tool/plugin/edit.ts:44]`；
     3. 逐行去除行尾空白再做 `normalizeForMatch` 的 `findLineOccurrences`（忽略重叠候选，尊重 `trailingNewline`） `[E: packages/core/src/tool/plugin/edit.ts:61]`。
   - **行尾映射与保留**：若原文件含 `\r`，利用 `countBefore` 把 LF 视图偏移映射回原偏移，并用 `withRegionEndings` + `alignLines`（最长公共子序列 LCS）为未改行与原地替换行复用原本的 `\r\n`/`\n` 行尾 `[E: packages/core/src/tool/plugin/edit.ts:122]`。
5. 当 `replacements > 0 && (replacements === 1 || replaceAll === true)` 时构造 `preview = fileDiff(target.resource, source, replaced)`，然后调用 `fileWrite.authorize` `[E: packages/core/src/tool/plugin/edit.ts:356]`。
6. 依次检查 `replacements === 0`（附带权限门控后的 `missHint`）、`replacements > 1 && !replaceAll`、`replaced === source`，失败即返回 `ToolFailure`。
7. 调用 `fileWrite.commit(target, replaced)` 保留 BOM 写入并运行 Formatter，最后按实际落盘内容计算并返回 `output` 与 `metadata.files` `[E: packages/core/src/tool/plugin/edit.ts:385]`。

## 7. 设计动机、边界与细节

- **`missHint` 防越界泄露**：当 `newString` 长度（去空白后）≥ 20 且已存在于原文时提示“可能已应用”；否则对经 `normalizeForMatch`、将连续空白折叠为单个空格并 `trim()` 后的含字母/数字行进行起始偏移投票，仅在命中数不少于有效搜索行一半时返回从首命中行到末命中行（最多 12 行）的片段，防止模型通过给 `oldString` 填垫空行来套取后续内容 `[E: packages/core/src/tool/plugin/edit.ts:221]`。
- **暂未接入的 UX**：源文件 `Plugin` 定义前（`packages/core/src/tool/plugin/edit.ts:278-280`）保留了 3 条待办注释，标明 watcher/file-edit 事件、snapshots/undo 以及 LSP 通知/诊断尚未接入该叶节点。
- **与 `CodeModeDiffs` 协作**：Code Mode 子调用通过 `metadata.files` 收集 `edit` 的文件变更摘要 `[E: packages/core/src/codemode/diffs.ts:124]`。

## Sources

- `packages/core/src/tool/plugin/edit.ts`
- `packages/core/src/file-write.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/core/src/codemode/diffs.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [Write 工具](./write.md)
- [Patch 工具](./apply-patch.md)
- [FileDiff 辅助模块](./file-diff.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [格式化器子系统](../../subsystems/integrations/formatters.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
