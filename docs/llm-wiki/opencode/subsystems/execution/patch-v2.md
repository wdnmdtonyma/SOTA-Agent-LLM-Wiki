---
id: execution.patch-v2
title: Patch 补丁执行（V2）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/tool/plugin/patch.ts
  - packages/core/src/tool/patch.txt
  - packages/core/src/tool/patch-grammar.txt
symbols:
  - PatchTool.name
  - PatchTool.Input
  - PatchTool.Output
  - PatchTool.Plugin
related:
  - tool.apply-patch
  - ref.patch-format
  - execution.file-access-mutation
  - execution.permissions-v2
  - integrations.formatters
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `patch` 工具（插件 `opencode.tool.patch`，wire name `"patch"`）接收自定义 `*** Begin Patch ... *** End Patch` 多文件补丁格式（附带 Lark freeform 文法约束），在文件事务锁内逐 hunk 解析目标环境与外部目录权限、派生内存变更预览并一次性申请 `edit` 审批，随后顺序落盘并运行格式化器。

## 能回答的问题

- `patch` 工具的 Lark 语法约束与 `*** Add File` / `*** Delete File` / `*** Update File` / `*** Move to` 协议是如何定义的？
- 执行多文件补丁时，加锁、路径解析、`external_directory` 审批和 `edit` 审批的先后顺序是什么？
- 同一个 patch 内连续修改、重命名或删除同一文件，以及 macOS/Windows 下仅改变大小写的重命名（recased move）如何处理？
- `patch` 失败时是否具备事务回滚能力？

## 职责边界

- `PatchTool.Plugin` 负责工具注册、patch 解析校验、跨 hunk 内存态串联、权限申请、文件写/删/移编排、formatter 同步与 unified diff 裁剪 [E: packages/core/src/tool/plugin/patch.ts:51]。
- 底层补丁文本词法解析（`Patch.parse`）和模糊上下文匹配派生（`Patch.derive`）由 `@opencode/util/patch` 提供；BOM 拆分/合并由 `@opencode/util/bom` 提供 [E: packages/core/src/tool/plugin/patch.ts:7] [E: packages/core/src/tool/plugin/patch.ts:15]。
- 路径定位、权限别名和格式化分别委托给 `FileAccess.Service`、`FileWrite.authorize` / `FileWrite.format`、`FileMutation.Service` 与 `Formatter.Service` [E: packages/core/src/tool/plugin/patch.ts:53]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/tool/plugin/patch.ts` | `PatchTool.Plugin` 执行管线、`patchFile()`、`trimDiff()` 与大小写重命名逻辑 |
| `packages/core/src/tool/patch.txt` | 面向模型的工具说明与完整补丁示例 |
| `packages/core/src/tool/patch-grammar.txt` | 传入 `freeform: { type: "lark", grammar: GRAMMAR }` 的 Lark 语法定义 |

## 协议与语法

- **注册配置**：wire name 为 `"patch"`，`options.permission` 为 `"edit"`；当 `full_codemode.enabled` 开启时以 `codemode: { pinned: true, description }` 暴露给 Code Mode，否则 `codemode: false` [E: packages/core/src/tool/plugin/patch.ts:21] [E: packages/core/src/tool/plugin/patch.ts:66]。
- **输入输出**：`Input` 仅含必填字符串 `patchText`；`Output` 结构化定义为空对象记录 `Schema.Record(Schema.String, Schema.Never)`（`output: {}`），可读变更摘要放在 `content`（`A`/`D`/`M <path>`）与 `metadata.files` [E: packages/core/src/tool/plugin/patch.ts:23] [E: packages/core/src/tool/plugin/patch.ts:29] [E: packages/core/src/tool/plugin/patch.ts:280]。
- **Lark 文法**（`patch-grammar.txt`）：要求严格以 `"*** Begin Patch" LF` 开头、`"*** End Patch" LF?` 结尾，中间包含至少一个 `add_hunk` / `delete_hunk` / `update_hunk`；`add_line` 强制每行以 `+` 开头；`update_hunk` 支持可选 `*** Move to: <path>` 与若干 `@@ [context]` + `+`/`-`/` ` 行块，可选 `*** End of File` 结尾 [E: packages/core/src/tool/patch-grammar.txt:1] [E: packages/core/src/tool/patch-grammar.txt:6] [E: packages/core/src/tool/patch-grammar.txt:13]。

## 控制流（`execute`）

1. **前置解析与预取锁目标**：先执行 `Patch.parse(input.patchText)`；若解析成功，收集所有 `hunk.path` 与 `hunk.movePath` 作为 `lockTargets`，包裹整个 `execute` 体传入 `fileMutation.withLock(lockTargets)`。这一步故意放在任何 `access.resolve` 之前，避免边等逐 hunk 审批边无锁读文件 [E: packages/core/src/tool/plugin/patch.ts:83] [E: packages/core/src/tool/plugin/patch.ts:289]。
2. **空补丁校验**：拦截空 `patchText` 与 `hunks.length === 0` [E: packages/core/src/tool/plugin/patch.ts:95] [E: packages/core/src/tool/plugin/patch.ts:99]。
3. **逐 hunk 预演（`prepare`）**：维护 `updates: Map<string, { target, content: string | null }>`（键为 `FileAccess.key(target)`，隔离不同环境中的同路径文件），使后续 hunk 能看到前序 hunk 的内存结果（含已删除的 `null` 状态） [E: packages/core/src/tool/plugin/patch.ts:103] [E: packages/core/src/tool/plugin/patch.ts:117]：
   - 每次 `resolveTarget(value)` 解析路径，若命中外部目录立即逐 hunk 调 `access.authorizeExternal([target], context, ...)` [E: packages/core/src/tool/plugin/patch.ts:104]。
   - `add`：直接记录新内容与去 BOM 后的 `after`，更新 `updates` [E: packages/core/src/tool/plugin/patch.ts:117]。
   - `delete`：若 `updates` 标记为 `null` 则报文件不存在；否则优先读前序内存内容，再回退 `FileMutation.readText`，标记为 `null` [E: packages/core/src/tool/plugin/patch.ts:128]。
   - `update`：优先从 `updates` 取内存内容，否则用 `FileMutation.readEditableText` 校验有效 UTF-8 并保留 BOM；调用 `Patch.derive()` 算出新内容与 BOM；若存在 `movePath` 且 `FileAccess.key(move) !== file`，将原键置 `null`、目标键写入新内容 [E: packages/core/src/tool/plugin/patch.ts:150] [E: packages/core/src/tool/plugin/patch.ts:174] [E: packages/core/src/tool/plugin/patch.ts:178]。
4. **统一 `edit` 审批**：汇总全部 `prepared` 变更（包括 `moveTarget`）生成 `FileDiff.Info` 预览与拼接 diff，一次性调用 `FileWrite.authorize(permission, targets, context, ...)` [E: packages/core/src/tool/plugin/patch.ts:197] [E: packages/core/src/tool/plugin/patch.ts:202]。
5. **顺序落盘**：按 `prepared` 顺序执行写/删/移 [E: packages/core/src/tool/plugin/patch.ts:212]：
   - `delete`：调用 `target.environment.files.remove()`。
   - **仅大小写重命名（`recased`）检测**：若 `moveTarget` 与源在同一 `environment.id`、`absolute.toLowerCase()` 相同、源 `stat` 为普通文件（非 symlink）且目标已存在（大小写不敏感文件系统特征），先原地写入源文件，再调用 `move()` 重命名，防止“先写新名再删旧名”把文件直接删没 [E: packages/core/src/tool/plugin/patch.ts:218]。
   - 普通移动（或跨环境移动）：先向 `moveTarget` 写入，再移除源路径；若删除源失败，报错中会明确提示目标已写入 [E: packages/core/src/tool/plugin/patch.ts:236] [E: packages/core/src/tool/plugin/patch.ts:244]。
6. **格式化与最终 diff**：对 `updates` 中所有未被最终删除的 `target` 重新读出并调用 `FileWrite.format(formatter, target, current.bom)`，最后重建 `metadata.files` 中的最终 `FileDiff.Info`（`patchFile` 会调用 `trimDiff` 剥离所有 `+`/`-`/` ` 内容行共享的前导缩进） [E: packages/core/src/tool/plugin/patch.ts:266] [E: packages/core/src/tool/plugin/patch.ts:305] [E: packages/core/src/tool/plugin/patch.ts:320]。

## 设计动机与权衡

- **无原子多文件回滚**：失败时 `fail()` 会在错误消息里列出 `completed`（“Completed before failure: ...”），不会回滚前序已落盘的文件变更 [E: packages/core/src/tool/plugin/patch.ts:89]。`FileMutation` 源码注释也明确指出多文件原子事务仍属延后项（见 [文件访问与变更](./file-access-mutation.md)）。
- **symlink 保持 write-and-remove**：`recased` 判定要求 `info.type === "file"`，特意排除 symlink，避免原地写破坏链接目标 [E: packages/core/src/tool/plugin/patch.ts:223]。
- **跨环境安全**：`updates` 使用 `FileAccess.key(target)` 作键，同一路径在两个不同环境/机器中是两个独立条目，因此跨环境 `move` 永不触发 `recased` 分支 [E: packages/core/src/tool/plugin/patch.ts:117] [E: packages/core/src/tool/plugin/patch.ts:218]。

## Gotchas

- `patch` 写入时直接调用 `environment.files.write(absolute, TextEncoder.encode(change.content))`，而非 `fileMutation.writeTextPreservingBom`，因此 BOM 保留依赖 `prepare` 阶段 `Bom.join` 与 `Patch.joinBom` 的显式透传，以及 formatter 后 `FileWrite.format` 调用的 `syncTextBom` [E: packages/core/src/tool/plugin/patch.ts:170] [E: packages/core/src/tool/plugin/patch.ts:179] [E: packages/core/src/tool/plugin/patch.ts:236]。
- `delete` 分支使用 `FileMutation.readText`（不校验严格 UTF-8），而 `update` 分支使用 `FileMutation.readEditableText`，避免重写非 UTF-8 文件时静默插入 `U+FFFD` [E: packages/core/src/tool/plugin/patch.ts:138] [E: packages/core/src/tool/plugin/patch.ts:159]。
- `patchFile()` 生成 diff 时统一以 `change.target.absolute` 调 `fileDiff()`，随后再把返回对象的 `file` 覆写为目标 `resource`（可能是 `moveTarget.resource`） [E: packages/core/src/tool/plugin/patch.ts:305] [E: packages/core/src/tool/plugin/patch.ts:305]。

## Sources

- `packages/core/src/tool/plugin/patch.ts`
- `packages/core/src/tool/patch.txt`
- `packages/core/src/tool/patch-grammar.txt`

## 相关

- [apply-patch 工具](../../surface/tools/apply-patch.md)
- [Patch 格式规范](../../reference/patch-format.md)
- [文件访问与变更](./file-access-mutation.md)
- [权限系统（V2）](./permissions-v2.md)
- [格式化器](../integrations/formatters.md)
