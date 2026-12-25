---
id: subsys.coding-agent.session-manager
title: 会话管理(磁盘 JSONL)
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/core/session-cwd.ts
  - packages/coding-agent/src/core/session-export.ts
  - packages/coding-agent/src/modes/interactive/session-share.ts
  - packages/coding-agent/test/export-jsonl-share.test.ts
  - packages/coding-agent/test/session-manager/file-operations.test.ts
  - packages/coding-agent/test/session-context-edit.test.ts
symbols:
  - SessionManager
  - _appendEntry
  - _hasConversation
  - appendContextEdit
  - appendCompaction
  - buildSessionProjection
  - projectContextEntry
  - getCustomSessionDir
  - usesDefaultSessionDir
  - getEntries
  - getBranch
  - exportSessionToJsonl
related:
  - surface.sessions.management
  - ref.coding-agent.session-format
  - spine.session-state-model
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `SessionManager` 是 pi-coding-agent 产品层的 **canonical** session store: 一个 JSONL 文件读成 `SessionHeader + SessionEntry[]`, 内存里维护 `id`/`parentId` tree、current `leafId` 和 label cache, 延迟创建 session 目录并在持久化失败时回滚 `_appendEntry()`; 省略 `sessionDir` 打开会话时默认目录取 session cwd 对应的默认目录。

## 能回答的问题

- `SessionManager.open(path)` 不传 `sessionDir` 时新会话目录落在哪里? `getCustomSessionDir()` 与 `usesDefaultSessionDir()` 的语义是什么?
- session 目录何时创建? `_appendEntry()` 写盘失败时如何保持内存与磁盘一致?
- `buildSessionProjection()` / `projectContextEntry()` 怎样还原发给 LLM 的 messages, `ContextEditEntry` 如何省略或替换 content?
- 新 session 文件何时真正落盘? `_hasConversation()` 认哪些 message role?
- `forkFrom()` 如何写出新文件, 源目录被删除的 fork 场景怎样处理?
- `getSessionName()` 为什么缓存了扫描位置, `loadEntriesFromFile()` 如何避免长行重复扫描?
- session header 里的 cwd 丢失时有哪些恢复选项?

## 职责边界

`SessionManager` 管的是 coding-agent 产品层的 session file 和 branch tree, 不是 provider streaming、agent-core loop 或 TUI 展示。它的字段包含 `sessionId`、`sessionFile`、`sessionDir`、`customSessionDir`、`cwd`、`persist`、`flushed`、`fileEntries`、`sessionNameCache`、`byId`、`labelsById`、`labelTimestampsById` 和 `leafId` [E: packages/coding-agent/src/core/session-manager.ts:999] [E: packages/coding-agent/src/core/session-manager.ts:1000] [E: packages/coding-agent/src/core/session-manager.ts:1003] [E: packages/coding-agent/src/core/session-manager.ts:1009]。

文件格式由 `SessionHeader` 和 `SessionEntry` union 共同定义: header 保存 `type: "session"`、`version`、`id`、`timestamp`、`cwd`、`parentSession`; entry union 包含 message、thinking/model change、usage、compaction、branch summary、extension custom/custom_message、`context_edit`、label 和 session info [E: packages/coding-agent/src/core/session-manager.ts:43] [E: packages/coding-agent/src/core/session-manager.ts:175] [E: packages/coding-agent/src/core/session-manager.ts:183]。

`session-cwd.ts` 在 header cwd 不存在时由 `assertSessionCwdExists()` 抛 `MissingSessionCwdError`, 并提供 `MissingSessionCwdChoice` (`"continue" | "fork"`) 与 `getMissingSessionCwdOptions()` 供交互式选择 [E: packages/coding-agent/src/core/session-cwd.ts:45] [E: packages/coding-agent/src/core/session-cwd.ts:48]。

## 关键文件

- `packages/coding-agent/src/core/session-manager.ts`: `SessionHeader`、`SessionEntry`、`projectContextEntry()`、`buildContextEntries()`、`buildSessionProjection()`、`loadEntriesFromFile()` 和 `SessionManager` 的权威实现 [E: packages/coding-agent/src/core/session-manager.ts:43] [E: packages/coding-agent/src/core/session-manager.ts:183] [E: packages/coding-agent/src/core/session-manager.ts:476] [E: packages/coding-agent/src/core/session-manager.ts:522] [E: packages/coding-agent/src/core/session-manager.ts:546] [E: packages/coding-agent/src/core/session-manager.ts:630] [E: packages/coding-agent/src/core/session-manager.ts:999]。
- `packages/coding-agent/src/core/session-cwd.ts`: 缺失 session cwd 检测、错误文案与 `"continue" | "fork"` 选项 [E: packages/coding-agent/src/core/session-cwd.ts:45] [E: packages/coding-agent/src/core/session-cwd.ts:48]。
- `packages/coding-agent/src/core/session-export.ts`: `exportSessionToJsonl()` 把 `getBranch()` 写成线性 JSONL, `session-share.ts` 用它注入 `pi.share` [E: packages/coding-agent/src/core/session-export.ts:32] [E: packages/coding-agent/src/modes/interactive/session-share.ts:50]。

## 数据模型与目录语义

`SessionManager` 构造函数区分显式 `customSessionDir` 与默认目录 `getDefaultSessionDirPath(this.cwd)`: 若传入目录为空或与默认目录 `pathsEqual()`, 则 `customSessionDir` 置为 `undefined`; `sessionDir` 取 `persist ? (this.customSessionDir ?? defaultSessionDir) : ""` [E: packages/coding-agent/src/core/session-manager.ts:1027] [E: packages/coding-agent/src/core/session-manager.ts:1028] [E: packages/coding-agent/src/core/session-manager.ts:1030] [E: packages/coding-agent/src/core/session-manager.ts:1031] [E: packages/coding-agent/src/core/session-manager.ts:1034]。

- `getSessionDir()`: 返回 `/new`、`/fork`、`/clone` 创建新文件的目录(自定义目录或当前 cwd 默认目录) [E: packages/coding-agent/src/core/session-manager.ts:1168] [E: packages/coding-agent/src/core/session-manager.ts:1169]。
- `getCustomSessionDir()`: 返回显式自定义目录(`--session-dir`、env 或 setting), 使用 cwd 默认目录时返回 `undefined` [E: packages/coding-agent/src/core/session-manager.ts:1173] [E: packages/coding-agent/src/core/session-manager.ts:1174]。
- `usesDefaultSessionDir()`: 当 `this.customSessionDir === undefined` 时返回 `true`, 与 `list()` / `continueRecent()` 判定一致 [E: packages/coding-agent/src/core/session-manager.ts:1178] [E: packages/coding-agent/src/core/session-manager.ts:1179] [E: packages/coding-agent/src/core/session-manager.ts:1843] [E: packages/coding-agent/src/core/session-manager.ts:1929] [E: packages/coding-agent/src/core/session-manager.ts:1960]。

`ContextEditEntry` 是 append-only 的 branch-local 编辑(`type: "context_edit"`、`targetId`、`replacement: { content } | null`), 不改 raw JSONL 行 [E: packages/coding-agent/src/core/session-manager.ts:175]。`projectContextEntry(entry, edit)` 现已导出, 在投影阶段把每个 target 的最新 edit 应用到 model-visible messages [E: packages/coding-agent/src/core/session-manager.ts:522] [E: packages/coding-agent/src/core/session-manager.ts:526]。

## 控制流

1. `SessionManager.create(cwd, sessionDir?, options?)` 直接把 `sessionDir` 交给构造函数, **不再**在构造期间立即 `mkdirSync` 创建会话目录 [E: packages/coding-agent/src/core/session-manager.ts:1805] [E: packages/coding-agent/src/core/session-manager.ts:1806] [E: packages/coding-agent/src/core/session-manager.ts:1034]。
2. `SessionManager.open(path, sessionDir?, cwdOverride?)` 仅在 `cwdOverride === undefined` 时读取 header(扫描超限则回退 `loadEntriesFromFile()`); 省略 `sessionDir` 时不再派生自文件父目录, 而是传入 `undefined`, 由构造函数落到 **session cwd 对应的默认目录**(`~/.pi/agent/sessions/<encoded-cwd>/`), 无论原文件所在目录是否仍存在 [E: packages/coding-agent/src/core/session-manager.ts:1816] [E: packages/coding-agent/src/core/session-manager.ts:1820] [E: packages/coding-agent/src/core/session-manager.ts:1832] [E: packages/coding-agent/src/core/session-manager.ts:1833]。
3. `_rewriteFile()` 与 `_persist()` 首次 flush 之前才延迟执行 `mkdirSync(dirname(this.sessionFile), { recursive: true })`, 因此空会话或仅 setup 的会话不会在磁盘留下空目录或空文件; `forkFrom()` 仍提前确保目标目录存在并通过单个 fd 一次性写入 header 和所有非 header entries, 避免反复 open/close [E: packages/coding-agent/src/core/session-manager.ts:1148] [E: packages/coding-agent/src/core/session-manager.ts:1206] [E: packages/coding-agent/src/core/session-manager.ts:1207] [E: packages/coding-agent/src/core/session-manager.ts:1208] [E: packages/coding-agent/src/core/session-manager.ts:1882] [E: packages/coding-agent/src/core/session-manager.ts:1906] [E: packages/coding-agent/src/core/session-manager.ts:1908]。
4. `loadEntriesFromFile()` 用 1 MiB buffer 流式读取 JSONL, 仅扫描新读入的 `text` 查找换行符, 避免超长单行在每次 read 时被重复扫描 [E: packages/coding-agent/src/core/session-manager.ts:630] [E: packages/coding-agent/src/core/session-manager.ts:645] [E: packages/coding-agent/src/core/session-manager.ts:648] [E: packages/coding-agent/src/core/session-manager.ts:656]。
5. `buildSessionInfo()` 不再向 `createReadStream()` 传 `signal`(提前退出 loop 会卸掉 readline 的 error listener, 导致后续 abort 触发未捕获 error, `#11956`), 改为在循环内检查 `signal?.throwIfAborted()` 并在 `finally` 中 `stream.destroy()` [E: packages/coding-agent/src/core/session-manager.ts:821] [E: packages/coding-agent/src/core/session-manager.ts:825] [E: packages/coding-agent/src/core/session-manager.ts:861] [E: packages/coding-agent/src/core/session-manager.ts:864]。
6. `_appendEntry(entry)` 先推入 `fileEntries`、`byId` 并推进 `leafId`, 再调用 `_persist(entry)`; 若 `_persist()` 抛错, `catch` 分支立即 `pop()`、`sessionNameCache = undefined`、`byId.delete(entry.id)` 并还原 `leafId = previousLeafId`, 防止未落盘的 entry 成为后续 entry 的悬空 `parentId` [E: packages/coding-agent/src/core/session-manager.ts:1222] [E: packages/coding-agent/src/core/session-manager.ts:1223] [E: packages/coding-agent/src/core/session-manager.ts:1228] [E: packages/coding-agent/src/core/session-manager.ts:1232] [E: packages/coding-agent/src/core/session-manager.ts:1234] [E: packages/coding-agent/src/core/session-manager.ts:1235] [E: packages/coding-agent/src/core/session-manager.ts:1236]。
7. `_persist()` 在 `_hasConversation()` 为 false(尚无 user 或 assistant message)时延迟创建文件; 首次落盘用 `"wx"` 写出全部 `fileEntries`, 之后仅 append 新行 [E: packages/coding-agent/src/core/session-manager.ts:1196] [E: packages/coding-agent/src/core/session-manager.ts:1206] [E: packages/coding-agent/src/core/session-manager.ts:1208] [E: packages/coding-agent/src/core/session-manager.ts:1218]。
8. `getSessionName()` 缓存 `{ entries, length, name }` 在 `sessionNameCache`, footer 每帧调用时仅反向扫描上次长度之后新增的 entry; `_appendEntry()` 回滚时会清空缓存避免同长度命中旧值 [E: packages/coding-agent/src/core/session-manager.ts:1361] [E: packages/coding-agent/src/core/session-manager.ts:1365] [E: packages/coding-agent/src/core/session-manager.ts:1367] [E: packages/coding-agent/src/core/session-manager.ts:1377] [E: packages/coding-agent/src/core/session-manager.ts:1234]。
9. `appendCompaction(summary, firstKeptEntryId, tokensBefore, ...)` 对 `firstKeptEntryId: null` 写入 `firstKeptEntryId ?? id`(retain-none) [E: packages/coding-agent/src/core/session-manager.ts:1304] [E: packages/coding-agent/src/core/session-manager.ts:1321]。`appendContextEdit(targetId, replacement)` 校验 target 并追加 `context_edit` [E: packages/coding-agent/src/core/session-manager.ts:1410]。`buildContextEntries()` 用循环追加 `compactionIdx + 1` 之后的 entries(避免超大数组 spread 栈溢出), `buildSessionProjection()` 再应用 `projectContextEntry()` [E: packages/coding-agent/src/core/session-manager.ts:476] [E: packages/coding-agent/src/core/session-manager.ts:510] [E: packages/coding-agent/src/core/session-manager.ts:546]。
10. `createBranchedSession(leafId)` 抽取路径重写 parent chain 并延迟写盘; `exportSessionToJsonl()` 消费 `getBranch()` 写线性 JSONL, `session-share.ts` 在导出副本尾部追加 `customType: "pi.share"` 而不推进 live session 的 `leafId` [E: packages/coding-agent/src/core/session-manager.ts:1682] [E: packages/coding-agent/src/core/session-export.ts:32] [E: packages/coding-agent/src/modes/interactive/session-share.ts:50]。

## 设计动机与权衡

- 延迟 `mkdirSync` 到实际写盘(`_rewriteFile()` / `_persist()`), 避免仅打开会话或 fork 检查但从未写入消息时在磁盘制造空目录 [E: packages/coding-agent/src/core/session-manager.ts:1148] [E: packages/coding-agent/src/core/session-manager.ts:1207] [I]。
- `SessionManager.open(path)` 省略 `sessionDir` 时改落 session cwd 默认目录, 让来自临时位置或旧目录已被删除的会话在后续 `/new` / `/fork` / `/clone` 时仍落到合理位置, 且 `forkFrom()` 把原始 `sessionDir` 参数传给新 `SessionManager` 以正确维持 `usesDefaultSessionDir()` [E: packages/coding-agent/src/core/session-manager.ts:1816] [E: packages/coding-agent/src/core/session-manager.ts:1833] [E: packages/coding-agent/src/core/session-manager.ts:1918] [I]。
- `_appendEntry()` 的异常回滚保证磁盘与内存拓扑一致, 不让写入失败的 entry 变成后续消息的孤儿父节点 [E: packages/coding-agent/src/core/session-manager.ts:1229] [E: packages/coding-agent/src/core/session-manager.ts:1236] [I]。
- `forkFrom()` 通过单个 fd 写入全部条目, 避免在带文件系统安全监控的环境中逐行 open/close 造成性能退化 [E: packages/coding-agent/src/core/session-manager.ts:1906] [E: packages/coding-agent/src/core/session-manager.ts:1908] [E: packages/coding-agent/src/core/session-manager.ts:1915]。

## Gotcha

- `SessionManager.open(path)` 若未显式传 `sessionDir`, 新会话不会再创建在 `dirname(path)` 下, 而是落在 `getDefaultSessionDirPath(cwd)`; 若原文件位于某个已删文件夹, `create`/`fork` 时仍能写入 cwd 默认目录 [E: packages/coding-agent/src/core/session-manager.ts:1816] [E: packages/coding-agent/src/core/session-manager.ts:1833] [I]。
- `usesDefaultSessionDir()` 和 `list()` / `continueRecent()` / `findById()` 均使用 `pathsEqual()` 比较目录, 兼容大小写或路径规范化差异 [E: packages/coding-agent/src/core/session-manager.ts:749] [E: packages/coding-agent/src/core/session-manager.ts:1031] [E: packages/coding-agent/src/core/session-manager.ts:1843] [E: packages/coding-agent/src/core/session-manager.ts:1929] [E: packages/coding-agent/src/core/session-manager.ts:1960]。
- `forkFrom()` 立即用 `"wx"` 创建并复制全部非 header entry, 不走 `_hasConversation()` 延迟落盘 [E: packages/coding-agent/src/core/session-manager.ts:1863] [E: packages/coding-agent/src/core/session-manager.ts:1906] [E: packages/coding-agent/src/core/session-manager.ts:1910]。
- `appendContextEdit` 不改 raw JSONL 行, `replacement: null` 只影响 `buildSessionProjection()` / `projectContextEntry()` [E: packages/coding-agent/src/core/session-manager.ts:175] [E: packages/coding-agent/src/core/session-manager.ts:522] [E: packages/coding-agent/src/core/session-manager.ts:526]。

## 跨包边界

[surface.sessions.management](../../surface/sessions/management.md) 覆盖 `/resume`、`/tree`、`/fork`、`/clone` 等用户可见工作流; [ref.coding-agent.session-format](../../reference/session-format.md) 做 entry/file format catalog; [spine.session-state-model](../../spine/session-state-model.md) 区分产品 `SessionManager` JSONL、durable `Storage` 与进程内 `AgentState.messages` [I]。

## Sources

- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/core/session-cwd.ts
- packages/coding-agent/src/core/session-export.ts
- packages/coding-agent/src/modes/interactive/session-share.ts
- packages/coding-agent/test/export-jsonl-share.test.ts
- packages/coding-agent/test/session-manager/file-operations.test.ts
- packages/coding-agent/test/session-context-edit.test.ts

## 相关

- [surface.sessions.management](../../surface/sessions/management.md): session 的用户可见 resume/tree/fork/clone 工作流。
- [ref.coding-agent.session-format](../../reference/session-format.md): coding-agent session JSONL v3 文件格式 catalog。
- [spine.session-state-model](../../spine/session-state-model.md): 产品 SessionManager、durable session 与进程内 AgentState 的分层。
