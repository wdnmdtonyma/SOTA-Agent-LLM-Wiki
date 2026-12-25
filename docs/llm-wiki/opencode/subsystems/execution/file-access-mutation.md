---
id: execution.file-access-mutation
title: 文件访问与变更
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/file-access.ts
  - packages/core/src/file-mutation.ts
  - packages/core/src/file-write.ts
  - packages/core/src/file-retention.ts
symbols:
  - FileAccess.Service
  - FileAccess.Target
  - FileAccess.externalDirectoryRequest
  - FileAccess.key
  - FileAccess.always
  - FileAccess.aliases
  - FileAccess.parent
  - FileAccess.resolvePath
  - FileMutation.Service
  - FileMutation.InvalidUtf8Error
  - FileMutation.readText
  - FileMutation.readEditableText
  - FileMutation.readOptionalText
  - FileMutation.syncTextBom
  - FileWrite.Service
  - FileWrite.authorize
  - FileWrite.format
  - FileRetention.cleanup
related:
  - execution.permissions-v2
  - execution.machines-environments
  - execution.patch-v2
  - tool.read
  - tool.edit
  - tool.write
  - integrations.formatters
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `FileAccess`、`FileMutation`、`FileWrite` 与 `FileRetention` 共同构成 OpenCode 2.x 的统一文件访问、鉴权、并发串行化、UTF-8/BOM 安全写入、格式化与过期清理基础层，使 `read`、`edit`、`write`、`patch` 与 `shell` 在本地宿主、工作区沙箱和配对机器上保持一致的安全边界。

## 能回答的问题

- `FileAccess.locate` 与 `FileAccess.resolve` 如何区分本地路径、沙箱前缀路径（`wrk_...:`）与配对机器路径（`<machine>:`），且为什么不会提前唤醒冷沙箱？
- `FileAccess.authorizeExternal` 在面对冷沙箱（未就绪）时如何避免保存过宽的“始终允许”规则？
- `FileMutation` 为什么将 `TransactionLocks`（全局）与 `operationLocks`（Location 级）拆成两把锁？
- `FileMutation.readEditableText` 与 `writeTextPreservingBom` 如何防止非 UTF-8 文件损坏和重复 UTF-8 BOM？
- `FileWrite.write` 的标准写文件管线（解析 → 外目录授权 → 加锁 → diff 预览 → edit 授权 → 保 BOM 写 → 格式化）如何串联？

## 职责边界

- `FileAccess.Service`（Location 级）只做词法定位、内外边界判定、`external_directory` / `read` 鉴权与环境句柄绑定，不读取文件内容 [E: packages/core/src/file-access.ts:103] [E: packages/core/src/file-access.ts:468]。
- `FileMutation.Service`（Location 级，共享全局 `TransactionLocks`）负责本进程跨 Location 文件事务串行化、UTF-8 合法性守卫与 UTF-8 BOM 保留写入 [E: packages/core/src/file-mutation.ts:91] [E: packages/core/src/file-mutation.ts:184]。
- `FileWrite.Service`（Location 级）封装完整写文件流程：`target` → `authorize` → `commit` → `write` [E: packages/core/src/file-write.ts:133]。
- `FileRetention.cleanup` 是无状态批量清理 helper，按 mtime 删除超过指定 `retention` 的文件，并发度为 8 [E: packages/core/src/file-retention.ts:6]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/file-access.ts` | `FileAccess.Service`、`Target`、`externalDirectoryRequest`、`key`、`always`、`aliases` |
| `packages/core/src/file-mutation.ts` | `FileMutation.Service`、`TransactionLocks`、双层 `KeyedMutex`、`InvalidUtf8Error`、BOM 工具 |
| `packages/core/src/file-write.ts` | `FileWrite.Service`、静态 `authorize()` / `format()` |
| `packages/core/src/file-retention.ts` | `FileRetention.cleanup` 通用过期文件删除 |

## 详细设计

### 1. `FileAccess`：路径定位与外部目录边界

- **跨环境约束**：`isServerLocation = environment.id === Environment.localID`。只有当 `machines` flag 开启且身处服务器自身 Location（包括无本地 OS 的 workerd 裸服务器 Location）时，模型输入的文本才允许使用 `local:`、`wrk_...:` 或 `<machine>:` 前缀；沙箱工作区 Location 始终被限制在自身环境内，防止逃逸到宿主或其他机器 [E: packages/core/src/file-access.ts:164] [E: packages/core/src/file-access.ts:185]。
- **纯文本定位（`locate`）**：不触碰磁盘也不发 RPC；仅读取内存中的机器 `hello` 路径规则与 `home`；若目标机器离线则立即失败（`Unavailable`），但冷沙箱（`Cold`）视为可达且不唤醒 [E: packages/core/src/file-access.ts:110] [E: packages/core/src/file-access.ts:168] [E: packages/core/src/file-access.ts:254]。
- **目标键与别名**：
  - `FileAccess.key(target)` 生成 `${envID.length}:${envID}:${absolute}`，带长度前缀消除环境 ID 与路径拼贴歧义 [E: packages/core/src/file-access.ts:71]。
  - `FileAccess.always(target)` 对远端机器返回 `<machine>:*`，本地返回 `*` [E: packages/core/src/file-access.ts:75]。
  - `FileAccess.aliases(targets)` 仅给本地相对路径资源生成词法绝对路径别名，确保权限规则无论写成相对还是绝对都能命中 [E: packages/core/src/file-access.ts:78]。
- **内外边界**：
  - 远端机器/沙箱路径只有落在会话当前工作目录且同一环境内时才视作内部路径，否则构造带 `<envID>:` 前缀的 `externalDirectory`；保存模式直接取该目录 glob，不从本地向上探测项目根 [E: packages/core/src/file-access.ts:259] [E: packages/core/src/file-access.ts:352]。
  - 本地路径若位于会话 `cwd` 或 `location.project.directory` 内，资源转为相对路径并通过 `EnvironmentPath.local(relative, { reservedOnly: !enabled })` 转义（如 `./local:...`），避免与跨环境前缀撞车 [E: packages/core/src/file-access.ts:275] [E: packages/core/src/file-access.ts:290]。
- **冷沙箱两段式外部授权（`narrowCold`）**：若目标环境是冷沙箱且未显式传入 `kind`，`externalBoundary()` 不去 stat 目标也不猜测父目录，而是将 `resource` 收窄为路径本身并省略 `save`（禁止保存宽泛的 `wrk_...:*`）。随后 `authorizeExternal()` 先完成收窄边界审批，再按真实类型重新计算 `warmRequest`：若冷审批前已 `allows` 则对 `warmRequest` 执行 `assert`，否则执行 `assertNotDenied` [E: packages/core/src/file-access.ts:311] [E: packages/core/src/file-access.ts:332] [E: packages/core/src/file-access.ts:390]。
- **`authorizeRead` 同目录恢复**：传入 `options.siblingOf` 且解析后处于同一环境同一父目录时，复用已获批的目录授权，仅补做被恢复文件自身的 `read` 权限检查 [E: packages/core/src/file-access.ts:432]。

### 2. `FileMutation`：双层锁与字节安全

- **双层锁防死锁**：
  - `TransactionLocks` 是全局 `KeyedMutex<string>`，跨同一宿主内所有 Location 共享；`withLock(targets)` 对所有路径先定位、去重、按 `lockKey` **字典序排序**加锁，防止多文件交叉死锁 [E: packages/core/src/file-mutation.ts:91] [E: packages/core/src/file-mutation.ts:120]。
  - `operationLocks` 是 `FileMutation` 内部独立的 `KeyedMutex`，仅包裹单次 `write` / `append` / `writeTextPreservingBom` 且以 `Effect.uninterruptible` 执行；与外层 `TransactionLocks` 分离，因此工具在 `withLock` 内调用 `write` 不会自死锁 [E: packages/core/src/file-mutation.ts:119] [E: packages/core/src/file-mutation.ts:129]。
  - 锁仅对本宿主内的协作写入有效，源码注释明确标注外部进程并发写入仍可能竞争 [E: packages/core/src/file-mutation.ts:101]。
- **UTF-8 守卫与 BOM**：
  - `readEditableText()` 使用 Node `isUtf8(bytes)` 检测；非法 UTF-8 抛出 `InvalidUtf8Error`，避免重写时把字节静默替换成 `U+FFFD` [E: packages/core/src/file-mutation.ts:56] [E: packages/core/src/file-mutation.ts:69]。
  - `writeTextPreservingBom()` 只读目标文件前 3 字节探测原有 BOM，保留已有 BOM 并保证最多输出一个 BOM；`syncTextBom()` 用于 formatter 跑完后把可能的 BOM 丢失恢复回来 [E: packages/core/src/file-mutation.ts:80] [E: packages/core/src/file-mutation.ts:160]。

### 3. `FileWrite`：统一写入管线

`FileWrite.write()` 串联以下步骤 [E: packages/core/src/file-write.ts:114]：
1. `target(path, context)` 解析路径并完成 `external_directory` 审批。
2. 进入 `fileMutation.withLock([resolved])`。
3. `readOptionalText()` 读取现状并构造 `preview = fileDiff(...)`。
4. `authorize()` 申请 `edit` 权限（浅拷贝 `preview` 防止 `permission.evaluate` hook 篡改原 diff） [E: packages/core/src/file-write.ts:74]。
5. `commit()` 调用 `writeTextPreservingBom()` 后再调用 `format()`（执行 `formatter.file` 与 `syncTextBom`）。
6. 若 formatter 修改了内容，按格式化后文本重建最终 `FileDiff.Info` 返回。

## Gotchas

- `FileMutation.withLock` 内的 `lockKey` 会调用 `FSUtil.resolve(target.absolute)` 规范化路径，而单操作锁 `operationLocks` 故意不 resolve，以免在悬空 symlink 处拆裂锁或提前抛错 [E: packages/core/src/file-mutation.ts:101] [E: packages/core/src/file-mutation.ts:119]。
- `file-mutation.ts` 尾部明确列有未完成 TODO（watcher 事件发布、snapshot/undo 钩子、LSP 诊断通知、patch 多文件原子事务回滚、崩溃幂等恢复） （见 `packages/core/src/file-mutation.ts` 第 189–194 行 TODO 注释）。
- `FileAccess.resolve` 在 `worktree` 恰好等于文件系统根目录时不视作内部匹配，避免根目录误吞所有路径 [E: packages/core/src/file-access.ts:275]。

## Sources

- `packages/core/src/file-access.ts`
- `packages/core/src/file-mutation.ts`
- `packages/core/src/file-write.ts`
- `packages/core/src/file-retention.ts`

## 相关

- [权限系统（V2）](./permissions-v2.md)
- [Machines 与 Environments](./machines-environments.md)
- [Patch 补丁执行（V2）](./patch-v2.md)
- [Read 工具](../../surface/tools/read.md)
- [Edit 工具](../../surface/tools/edit.md)
- [Write 工具](../../surface/tools/write.md)
- [格式化器](../integrations/formatters.md)
