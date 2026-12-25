---
id: subsys.coding-agent.path-resolution
title: 路径解析与 macOS 变体
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/path-utils.ts
  - packages/coding-agent/src/utils/paths.ts
symbols:
  - readCandidates
  - findExisting
  - findFile
  - resolveReadPath
  - expandPath
  - resolveToCwd
  - isAbsence
  - localEntry
  - accessible
  - existing
  - lookupFailure
related:
  - surface.tools.read
  - surface.tools.edit
  - surface.tools.grep
  - surface.tools.find
  - surface.tools.ls
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 路径解析子系统原样保留用户/模型给出的前导 `@` 和 Unicode 空格（如 `@types/global.d.ts`、`会議　メモ.md`）: `write` 只用 `resolveToCwd()` 按原拼写创建; 需要查找已有条目的 `read`、`edit`、`grep`、`find`、`ls` 统一经 `readCandidates()` 生成有序候选, 优先原拼写, 仅在路径不存在（`ENOENT` / `false`）时再依次尝试 macOS 变体、ASCII 空格版本及其变体。

## 能回答的问题

- 前导 `@` 和 Unicode 空格（U+3000、U+00A0 等）还会被工具剥离或替换为普通空格吗?
- `read`、`edit`、`grep`、`find`、`ls` 与 `write` 在路径查找上有什么区别?
- `readCandidates()` 的候选顺序、去重和 `file://` URL 分段处理规则是什么?
- 为什么本地探针用 `lstat` 而不是 `access`, 自定义 operations 必须满足什么 `ENOENT` / `false` 契约?
- `~`、`~/x`、`~draft.md`、`file://` 和 Windows shell 路径（如 `/mnt/c/...`）如何规范化?

## 职责边界

`packages/coding-agent/src/core/tools/path-utils.ts` 是核心工具的统一路径解析与查找层 [E: packages/coding-agent/src/core/tools/path-utils.ts:15] [E: packages/coding-agent/src/core/tools/path-utils.ts:23] [E: packages/coding-agent/src/core/tools/path-utils.ts:42] [E: packages/coding-agent/src/core/tools/path-utils.ts:129] [E: packages/coding-agent/src/core/tools/path-utils.ts:205] [E: packages/coding-agent/src/core/tools/path-utils.ts:234]。旧的 `resolveReadPathAsync()` 已由 `findFile(readCandidates(...), ...)` 取代; 旧的 `normalizeUnicodeSpaces` 与 `stripAtPrefix` 选项也已从 `packages/coding-agent/src/utils/paths.ts` 的 `PathInputOptions` 中移除 [E: packages/coding-agent/src/utils/paths.ts:7] [E: packages/coding-agent/src/utils/paths.ts:9] [E: packages/coding-agent/src/utils/paths.ts:11] [E: packages/coding-agent/src/utils/paths.ts:13]。

- `write`: 仅调用 `resolveToCwd()`, 按原拼写写入, 不做备选拼写回退 [E: packages/coding-agent/src/core/tools/write.ts:64]。
- `read` / `edit` / `edit` 预览 (`computeEditsDiff`): 使用 `findFile(readCandidates(...))` [E: packages/coding-agent/src/core/tools/read.ts:271] [E: packages/coding-agent/src/core/tools/edit.ts:178] [E: packages/coding-agent/src/core/tools/edit-diff.ts:714]。
- `grep` / `find` / `ls`: 使用 `findExisting(readCandidates(...))` [E: packages/coding-agent/src/core/tools/grep.ts:151] [E: packages/coding-agent/src/core/tools/find.ts:113] [E: packages/coding-agent/src/core/tools/ls.ts:82]。
- CLI `@file` 参数: `cli/file-processor.ts` 调用同步版 `resolveReadPath(fileArg, process.cwd())` [E: packages/coding-agent/src/cli/file-processor.ts:32]。

## 关键文件

- `packages/coding-agent/src/core/tools/path-utils.ts`: `expandPath()`、`resolveToCwd()`、`readCandidates()`、`findExisting()`、`findFile()`、`isAbsence()`、`localEntry()`、`accessible()`、`existing()`、`lookupFailure()`、`resolveReadPath()` [E: packages/coding-agent/src/core/tools/path-utils.ts:15] [E: packages/coding-agent/src/core/tools/path-utils.ts:23] [E: packages/coding-agent/src/core/tools/path-utils.ts:42] [E: packages/coding-agent/src/core/tools/path-utils.ts:129] [E: packages/coding-agent/src/core/tools/path-utils.ts:161] [E: packages/coding-agent/src/core/tools/path-utils.ts:170] [E: packages/coding-agent/src/core/tools/path-utils.ts:179] [E: packages/coding-agent/src/core/tools/path-utils.ts:190] [E: packages/coding-agent/src/core/tools/path-utils.ts:205] [E: packages/coding-agent/src/core/tools/path-utils.ts:225] [E: packages/coding-agent/src/core/tools/path-utils.ts:234]。
- `packages/coding-agent/src/utils/paths.ts`: `PathInputOptions`、`getPathComparisonKey()`、`normalizeWindowsShellPath()`、`normalizePath()`、`resolvePath()` [E: packages/coding-agent/src/utils/paths.ts:7] [E: packages/coding-agent/src/utils/paths.ts:40] [E: packages/coding-agent/src/utils/paths.ts:106] [E: packages/coding-agent/src/utils/paths.ts:114] [E: packages/coding-agent/src/utils/paths.ts:135]。
- `packages/coding-agent/test/path-utils.test.ts`: 验证保留前导 `@` 与 Unicode 空格、原拼写优先、备选顺序去重、仅变换输入拼写而不变换 cwd/home [E: packages/coding-agent/test/path-utils.test.ts:47] [E: packages/coding-agent/test/path-utils.test.ts:52] [E: packages/coding-agent/test/path-utils.test.ts:76] [E: packages/coding-agent/test/path-utils.test.ts:82] [E: packages/coding-agent/test/path-utils.test.ts:203] [E: packages/coding-agent/test/path-utils.test.ts:211] [E: packages/coding-agent/test/path-utils.test.ts:288] [E: packages/coding-agent/test/path-utils.test.ts:336]。

## 数据模型与函数

`PathCandidate` 保存 `{ spelling, absolutePath }`: `spelling` 是相对或绝对的候选拼写（供报错、patch、`read` 图片名展示使用）, `absolutePath` 是经 `resolveToCwd(spelling, cwd)` 解析后的路径 [E: packages/coding-agent/src/core/tools/path-utils.ts:28] [E: packages/coding-agent/src/core/tools/path-utils.ts:30] [E: packages/coding-agent/src/core/tools/path-utils.ts:31] [E: packages/coding-agent/src/core/tools/path-utils.ts:45]。

`PathLookup<T>` 为四态判别联合: `unchecked`（只有单一拼写时不做预探测, 交由工具自身检查）、`found`（附探针返回值 `answer`）、`missing`（全部拼写均不存在, 返回原拼写与首个 `absence` 错误）、`failed`（遇到非 `ENOENT` 错误, 立即中止并报告出错拼写） [E: packages/coding-agent/src/core/tools/path-utils.ts:119] [E: packages/coding-agent/src/core/tools/path-utils.ts:120] [E: packages/coding-agent/src/core/tools/path-utils.ts:121] [E: packages/coding-agent/src/core/tools/path-utils.ts:122] [E: packages/coding-agent/src/core/tools/path-utils.ts:123]。

`FileLookup` 是 `findFile()` 的返回值: `{ kind: "ok", candidate }` 或 `{ kind: "failed", candidate, error }` [E: packages/coding-agent/src/core/tools/path-utils.ts:195]。

`PathInputOptions` 仅保留 `trim`、`expandTilde`（默认 `true`）、`homeDir` [E: packages/coding-agent/src/utils/paths.ts:7] [E: packages/coding-agent/src/utils/paths.ts:9] [E: packages/coding-agent/src/utils/paths.ts:11] [E: packages/coding-agent/src/utils/paths.ts:13]。`normalizePath()` 不再剥离 `@` 也不再改写 Unicode 空格; 在 Windows 上先调用 `normalizeWindowsShellPath()` 将 `/c/...`、`/mnt/c/...`、`/cygdrive/c/...` 转为盘符路径, 再处理 `~`/`~/`（`~draft.md` 保持字面）和 `file://` URL [E: packages/coding-agent/src/utils/paths.ts:106] [E: packages/coding-agent/src/utils/paths.ts:114] [E: packages/coding-agent/src/utils/paths.ts:116] [E: packages/coding-agent/src/utils/paths.ts:120] [E: packages/coding-agent/src/utils/paths.ts:122] [E: packages/coding-agent/src/utils/paths.ts:123] [E: packages/coding-agent/src/utils/paths.ts:128]。

## 控制流

1. `readCandidates(filePath, cwd)` 调用 `spellings(filePath)`: 普通路径走 `forms(filePath)`, `file://` URL 保留原 URL 后追加 `urlForms(filePath)`（按 pathname 各段 `decodeURIComponent` 后生成变体再逐段 `encodeURIComponent`, 保留 `%3A` 盘符冒号与 host） [E: packages/coding-agent/src/core/tools/path-utils.ts:42] [E: packages/coding-agent/src/core/tools/path-utils.ts:52] [E: packages/coding-agent/src/core/tools/path-utils.ts:53] [E: packages/coding-agent/src/core/tools/path-utils.ts:61] [E: packages/coding-agent/src/core/tools/path-utils.ts:66] [E: packages/coding-agent/src/core/tools/path-utils.ts:74]。
2. `forms(path)` 的顺序为: `variants(path)` → `variants(path.replace(UNICODE_SPACES, " "))`（`UNICODE_SPACES` 匹配 `U+00A0`、`U+2000-U+200A`、`U+202F`、`U+205F`、`U+3000`）, 其中 `variants()` 依次生成: 原文 → ` (AM|PM).` 换 `U+202F` → `NFD` → `'` 换 `U+2019` → `NFD`+`U+2019` [E: packages/coding-agent/src/core/tools/path-utils.ts:80] [E: packages/coding-agent/src/core/tools/path-utils.ts:86] [E: packages/coding-agent/src/core/tools/path-utils.ts:87] [E: packages/coding-agent/src/core/tools/path-utils.ts:90] [E: packages/coding-agent/src/core/tools/path-utils.ts:97] [E: packages/coding-agent/src/core/tools/path-utils.ts:98] [E: packages/coding-agent/src/core/tools/path-utils.ts:101] [E: packages/coding-agent/src/core/tools/path-utils.ts:103] [E: packages/coding-agent/src/core/tools/path-utils.ts:104]。
3. `readCandidates()` 只变换调用方传入的拼写, 绝不变换 `cwd` 或 home 目录, 并按 `absolutePath` 去重, 首项永远是原拼写 [E: packages/coding-agent/src/core/tools/path-utils.ts:44] [E: packages/coding-agent/src/core/tools/path-utils.ts:45] [E: packages/coding-agent/src/core/tools/path-utils.ts:46]。
4. `findExisting(candidates, probe, signal)`: 若仅 1 个候选直接返回 `unchecked`; 否则逐个执行 `probe(candidate.absolutePath)` 并检查 abort。若抛错且 `isAbsence(error)`（即 `error.code === "ENOENT"`）则记录首个 `absence` 并继续; `ENOTDIR`、权限拒绝、离线等非 `ENOENT` 错误立刻返回 `failed` 终止查找 [E: packages/coding-agent/src/core/tools/path-utils.ts:129] [E: packages/coding-agent/src/core/tools/path-utils.ts:135] [E: packages/coding-agent/src/core/tools/path-utils.ts:141] [E: packages/coding-agent/src/core/tools/path-utils.ts:144] [E: packages/coding-agent/src/core/tools/path-utils.ts:150] [E: packages/coding-agent/src/core/tools/path-utils.ts:161] [E: packages/coding-agent/src/core/tools/path-utils.ts:163]。
5. 本地探针 `localEntry()` 使用 `lstat(absolutePath)`: 即使是只读文件、目录、悬空符号链接或期望目录处的文件（`ENOTDIR`）, 只要该拼写有条目就立刻胜出, 让工具按该拼写准确报告无法打开的原因 [E: packages/coding-agent/src/core/tools/path-utils.ts:170] [E: packages/coding-agent/src/core/tools/path-utils.ts:171]。
6. 自定义 operations 适配探针: `accessible(check)`（`read` / `edit`）以 `ENOENT` 拒绝表示缺失; `existing(check)`（`ls` / `find`）以返回 `false` 表示缺失; `grep` 的 custom `isDirectory` 以 `ENOENT` 拒绝表示缺失 [E: packages/coding-agent/src/core/tools/path-utils.ts:179] [E: packages/coding-agent/src/core/tools/path-utils.ts:190] [E: packages/coding-agent/src/core/tools/grep.ts:153]。
7. `findFile()` 在 `local` 模式下先 `localEntry` 再调 `access()`; 在 `custom` 模式下若探针已通过（`answer === "accessible"`）则跳过重复调用 [E: packages/coding-agent/src/core/tools/path-utils.ts:205] [E: packages/coding-agent/src/core/tools/path-utils.ts:211] [E: packages/coding-agent/src/core/tools/path-utils.ts:215] [E: packages/coding-agent/src/core/tools/path-utils.ts:217]。
8. 同步版 `resolveReadPath()` 同样使用 `lstatSync()`, 遇到非 `ENOENT` 错误也直接认定该拼写胜出交给调用方报错 [E: packages/coding-agent/src/core/tools/path-utils.ts:234] [E: packages/coding-agent/src/core/tools/path-utils.ts:238] [E: packages/coding-agent/src/core/tools/path-utils.ts:242]。

## 设计动机与权衡

- 过去统一剥离 `@` 会导致 `@types/global.d.ts` 被错读成 `types/global.d.ts`, 统一把 Unicode 空格替换成 ASCII 空格会导致 `会議　メモ.md`（U+3000）无法读写（`#12758`）; 新模型将 `@` 与 Unicode 空格原样保留, 仅把变体探测限制在读取/查找不存在时的回退路径。
- 本地探测选 `lstat` 而非 `access`/`stat`, 保证“原拼写确实存在但不可用”（如悬空 symlink、无权限、文件当作目录）永远不会被悄悄跳转到另一个相似名字的文件 [E: packages/coding-agent/src/core/tools/path-utils.ts:170]。
- `edit` 将 `readCandidates()` 全部候选交给 `withFileMutationQueues()`, 因此在异步查找拼写期间仍维持请求顺序 [E: packages/coding-agent/src/core/tools/edit.ts:160] [E: packages/coding-agent/src/core/tools/edit.ts:164]。

## Gotcha

- 自定义 `ReadOperations.access` / `EditOperations.access` / `GrepOperations.isDirectory` 必须抛带 `code: "ENOENT"` 的错误来表示缺失; 若抛普通 `Error("not found")`, `isAbsence()` 返回 `false` 并立即中止查找 [E: packages/coding-agent/src/core/tools/path-utils.ts:161] [E: packages/coding-agent/src/core/tools/path-utils.ts:163]。
- `ENOTDIR` 不是缺失: 路径前缀是文件而非目录时立即停止尝试其他拼写 [E: packages/coding-agent/src/core/tools/path-utils.ts:163]。
- `NFD` 变体只用于查找已有条目, `write` 从不将路径转成 NFD 写入 [E: packages/coding-agent/src/core/tools/path-utils.ts:97] [E: packages/coding-agent/src/core/tools/write.ts:64]。
- `resolveToolPath` 与 `resolveReadPathAsync` 在 `cd9c7cd4bc` 源码中均不存在。

## 跨包边界

`path-utils.ts` 与 `utils/paths.ts` 均位于 `pi-coding-agent` 内, `pi-agent-core` 不参与路径解析; `surface.tools.{read,edit,grep,find,ls}` 消费 `readCandidates()` / `findExisting()` / `findFile()`, 而 `write` 仅消费 `resolveToCwd()`。

## Sources

- packages/coding-agent/src/core/tools/path-utils.ts
- packages/coding-agent/src/utils/paths.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/core/tools/edit.ts
- packages/coding-agent/src/core/tools/edit-diff.ts
- packages/coding-agent/src/core/tools/write.ts
- packages/coding-agent/src/core/tools/grep.ts
- packages/coding-agent/src/core/tools/find.ts
- packages/coding-agent/src/core/tools/ls.ts
- packages/coding-agent/src/cli/file-processor.ts
- packages/coding-agent/test/path-utils.test.ts

## 相关

- [surface.tools.read](../../surface/tools/read.md)
- [surface.tools.edit](../../surface/tools/edit.md)
- [surface.tools.grep](../../surface/tools/grep.md)
- [surface.tools.find](../../surface/tools/find.md)
- [surface.tools.ls](../../surface/tools/ls.md)
