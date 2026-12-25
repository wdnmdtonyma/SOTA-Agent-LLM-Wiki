---
id: ref.patch-format
title: Patch 工具语法、解析与执行规范
kind: reference
tier: T3
v: v2
source:
  - packages/core/src/tool/patch-grammar.txt
  - packages/core/src/tool/patch.txt
  - packages/core/src/tool/plugin/patch.ts
  - packages/util/src/patch.ts
symbols:
  - PatchTool
  - Patch.parse
  - Patch.derive
  - Patch.BoundaryError
  - Patch.InvalidHunkError
  - Patch.Hunk
related:
  - tool.apply-patch
  - execution.patch-v2
  - execution.file-access-mutation
  - ref.tool-catalog
  - ref.permission-actions
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `patch` 工具采用面向文件的 Lark 自由文本补丁格式（`*** Begin Patch` … `*** End Patch`），由 `packages/core/src/tool/patch-grammar.txt` 声明 Wire Grammar、由 `packages/util/src/patch.ts` 负责解析与四级模糊匹配推导、由 `packages/core/src/tool/plugin/patch.ts` 负责锁、授权、大小写重命名安全写入与格式化。

## 能回答的问题

- `patch-grammar.txt` 定义了哪些合法的 hunk header 与行前缀？
- `Patch.parse()` 在语法文件之外额外接受哪些兼容输入（heredoc、`*** Environment ID:`、`*** End of File`）？
- `Patch.derive()` 按什么匹配顺序定位待替换行，以及如何处理 Unicode 归一化与 BOM？
- `PatchTool` 在执行多文件补丁时如何处理文件锁、权限授权、跨环境/仅改大小写移动和输出结构？

## 1. Lark 语法（`packages/core/src/tool/patch-grammar.txt`）

工具在注册时把 `patch-grammar.txt` 作为 `freeform: { type: "lark", grammar: GRAMMAR }` 挂载 [E: packages/core/src/tool/plugin/patch.ts:76]：

```lark
start: begin_patch hunk+ end_patch
begin_patch: "*** Begin Patch" LF
end_patch: "*** End Patch" LF?

hunk: add_hunk | delete_hunk | update_hunk
add_hunk: "*** Add File: " filename LF add_line+
delete_hunk: "*** Delete File: " filename LF
update_hunk: "*** Update File: " filename LF change_move? change?

filename: /(.+)/
add_line: "+" /(.*)/ LF -> line

change_move: "*** Move to: " filename LF
change: (change_context | change_line)+ eof_line?
change_context: ("@@" | "@@ " /(.+)/) LF
change_line: ("+" | "-" | " ") /(.*)/ LF
eof_line: "*** End of File" LF

%import common.LF
```
[E: packages/core/src/tool/patch-grammar.txt:1]

## 2. 工具提示词契约（`packages/core/src/tool/patch.txt`）

`patch.txt` 面向模型强调 3 种操作头与最小示例 [E: packages/core/src/tool/patch.txt:1]：

- `*** Add File: <path>`：新建文件，后续每一行必须以 `+` 开头 [E: packages/core/src/tool/patch-grammar.txt:6]。
- `*** Delete File: <path>`：删除现有文件，不能携带 body 行 [E: packages/core/src/tool/patch-grammar.txt:7]。
- `*** Update File: <path>`：原地修改现有文件，可选紧跟 `*** Move to: <path>` 实现重命名 [E: packages/core/src/tool/patch-grammar.txt:8]。

## 3. 解析器规则与错误（`packages/util/src/patch.ts`）

### 额外兼容与预处理

- **Heredoc 剥离**：`stripHeredoc` 自动解包外层 `cat <<EOF ... EOF` 或 `<<'EOF' ... EOF` [E: packages/util/src/patch.ts:50] [E: packages/util/src/patch.ts:384]。
- **CRLF 规范化**：按 `\n` 切分后去掉行尾 `\r` [E: packages/util/src/patch.ts:52]。
- **`*** Environment ID:` 容错**：允许在 `*** Begin Patch` 紧邻下一行出现非空 `*** Environment ID:` 头并跳过 [E: packages/util/src/patch.ts:62]。
- **空 `Add File` 末行**：每条 `+` 行均视作完整一行（含 `\n`），因此末尾单独一个 `+` 会生成尾随空行 [E: packages/util/src/patch.ts:154]。
- **`Update File` 校验**：不允许空的 update hunk、连续空 `@@` 上下文、或非 ` ` / `+` / `-` / 空行；允许 `*** End of File` 锚定到文件末尾 [E: packages/util/src/patch.ts:199]。

### 错误类型

- `Patch.BoundaryError`（`boundary: "first" | "last"`）：首行不是 `*** Begin Patch` 或末行不是 `*** End Patch`（含 `begin >= end`） [E: packages/util/src/patch.ts:6] [E: packages/util/src/patch.ts:55]。
- `Patch.InvalidHunkError`（`line`, `lineNumber`, `reason?`）：非法 hunk header、`Delete File` 后存在 body、`Move to:` 为空、或 update chunk 语法非法 [E: packages/util/src/patch.ts:14]。

### 四级模糊匹配推导（`Patch.derive`）

`Patch.derive(path, chunks, original)` 先剥离并记住 UTF-8 BOM（`Bom.split`），按顺序处理每个 `UpdateFileChunk`，再恢复单一末尾换行 [E: packages/util/src/patch.ts:128]。`seek()` 按四级宽松度依次查找 [E: packages/util/src/patch.ts:346]：

1. `exact`：严格逐字符相等 [E: packages/util/src/patch.ts:373]。
2. `rstrip`：忽略行尾空白（`trimEnd()`） [E: packages/util/src/patch.ts:374]。
3. `trim`：忽略首尾空白（`trim()`） [E: packages/util/src/patch.ts:375]。
4. `normalized`：先 `trim()` 再做 NFC 归一化，并将弯引号、破折号、不间断空格/全角空格折叠为 ASCII 字符 [E: packages/util/src/patch.ts:376] [E: packages/util/src/patch.ts:377]。

> `chunk.endOfFile === true` 时仅从文件末尾 `lines.length - pattern.length` 处尝试上述四级比较 [E: packages/util/src/patch.ts:348]。若匹配失败且 `oldLines` 末行为空串，会去掉末尾空行重试一次 [E: packages/util/src/patch.ts:327]。

## 4. `PatchTool` 执行流水线（`packages/core/src/tool/plugin/patch.ts`）

- **工具标识与门控**：`name = "patch"`，输入 `{ patchText: string }`，结构化 `Output` 刻意为空对象 `{}` [E: packages/core/src/tool/plugin/patch.ts:21] [E: packages/core/src/tool/plugin/patch.ts:29]；`permission: "edit"`；仅 `full_codemode` 开启时作为 `codemode: { pinned: true }` 暴露 [E: packages/core/src/tool/plugin/patch.ts:63]。
- **预加锁**：在解析任何目标路径前先提取全部 `hunk.path` 与 `hunk.movePath` 交给 `fileMutation.withLock(lockTargets)`（因为路径解析阶段会逐 hunk 弹窗请求 `external_directory` 授权） [E: packages/core/src/tool/plugin/patch.ts:80] [E: packages/core/src/tool/plugin/patch.ts:281]。
- **多 hunk 同文件状态串联**：`updates` Map 按 `FileAccess.key(target)` 跟踪同一次 patch 内先增/改后删/改的中间内容 [E: packages/core/src/tool/plugin/patch.ts:102]。
- **统一写授权**：全部 hunk 预处理成功后合并调用一次 `FileWrite.authorize(permission, targets, context, { filepath, diff, files })` [E: packages/core/src/tool/plugin/patch.ts:202]。
- **仅改大小写的重命名保护**：同一环境内仅大小写不同的普通文件移动（macOS/Windows），会原地写入再调用 `move()`，避免“先写新名再删旧名”误删同一文件；符号链接与跨环境移动仍走 write-then-remove [E: packages/core/src/tool/plugin/patch.ts:219]。
- **格式化与文本输出**：对所有存活写入目标读取并执行 `FileWrite.format()`，最终文本输出为 `Success. Updated the following files:` 加 `A`/`D`/`M <file>` 列表，`metadata.files` 附带 `FileDiff.Info[]`（并经 `trimDiff()` 去除公共缩进） [E: packages/core/src/tool/plugin/patch.ts:271] [E: packages/core/src/tool/plugin/patch.ts:320]。

## Sources

- `packages/core/src/tool/patch-grammar.txt`
- `packages/core/src/tool/patch.txt`
- `packages/core/src/tool/plugin/patch.ts`
- `packages/util/src/patch.ts`

## 相关

- [apply-patch / patch 工具](../surface/tools/apply-patch.md)
- [Patch 执行子系统 V2](../subsystems/execution/patch-v2.md)
- [文件访问与变更子系统](../subsystems/execution/file-access-mutation.md)
- [工具目录](./tool-catalog.md)
- [权限 Action 目录](./permission-actions.md)
