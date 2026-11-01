---
id: subsys.durable.runtime
title: Durable Session / document tokens / createSession
kind: subsystem
tier: T2
pkg: durable
source:
  - package.json
  - packages/durable/package.json
  - packages/durable/README.md
  - packages/durable/src/index.ts
  - packages/durable/src/ids.ts
  - packages/durable/src/types.ts
  - packages/durable/src/documents.ts
  - packages/durable/src/errors.ts
  - packages/durable/src/ids.ts
  - packages/durable/src/entries.ts
  - packages/durable/src/session/session.ts
  - packages/durable/src/session/transaction.ts
  - packages/durable/src/session/forks.ts
  - packages/durable/src/session/observation.ts
  - packages/durable/src/env/index.ts
  - packages/durable/src/env/decode.ts
  - packages/durable/src/env/line-scan.ts
  - packages/durable/src/env/node.ts
  - packages/durable/src/env/node-watch.ts
  - packages/durable/src/storage/memory.ts
  - packages/durable/src/testing/storage-conformance.ts
  - packages/durable/test/storage-runtime-boundary.test.ts
  - packages/coding-agent/src/core/session-manager.ts
symbols:
  - createSession
  - Session
  - SessionImpl
  - Tx
  - Storage
  - defineDoc
  - defineDocFamily
  - ROOT_CONVERSATION_ID
  - Id
  - Seq
  - idFromNumber
  - seqFromNumber
  - ConversationOwnership
  - DocToken
  - DocFamilyToken
  - MemoryStorage
  - ReadAfterWrite
  - StorageRejected
  - ExecutionEnv
  - FileSystem
  - BinaryReader
  - DirReader
  - FileWatcher
  - LineScanner
  - Shell
  - NodeExecutionEnv
related:
  - subsys.durable.harness
  - subsys.durable.storage
  - spine.layered-architecture
  - spine.overview
  - spine.session-state-model
  - ref.package-index
  - subsys.chord.runtime
  - subsys.chord.delta
  - subsys.coding-agent.session-manager
evidence: explicit
status: verified
updated: b9ab918c62
---

> `@earendil-works/pi-durable` 的 Session kernel 是 runtime-neutral 的 durable conversation / task / document runtime：根入口导出 `createSession()`、`MemoryStorage`、`defineDoc()` / `defineDocFamily()` document tokens、`ROOT_CONVERSATION_ID`。它依赖 Chord `Context` / `Draft` / `track()` 与 `pi-ai` 的 `Message`。**不是** `pi-coding-agent` `SessionManager` JSONL 的替代。Harness / tasks / tools 在 [subsys.durable.harness](harness.md)。

## 能回答的问题

- `createSession(storage)` 返回什么，`Session.commit()` 怎样串行化 mutation line？
- document token（`defineDoc` / `defineDocFamily`）如何把 scope / family / rewindable 编进类型？
- `ROOT_CONVERSATION_ID` 为什么是 branded `1`，谁负责写入这条 conversation？
- `Id` / `Seq` 与 `idFromNumber` / `seqFromNumber` 只在哪些边界出现？
- `createConversation` 与 `forkConversation` 如何拆开，`ConversationOwnership` 怎样冻结 task 归属？
- Chord `Context` 在 `commit` / `snapshot` / Storage settlement 里分别管什么？
- `./env` 与 `./env/node` 提供什么？根 barrel 会不会拉进 Node `fs`？
- `FileSystem.openBinaryReader` / `openDirReader` / `watch`、`BinaryReader.scanLines`、`Shell.exec` 的 argv 与 `onOutput` info 约定是什么？`NodeExecutionEnv` 何时 polling？
- 为什么不能把本包当成 coding-agent session JSONL？

## 职责边界

npm 名是 `@earendil-works/pi-durable`，版本 `1.0.3`，description 是 “Durable conversation, task, and document runtime for Pi”。[E: packages/durable/package.json:2] [E: packages/durable/package.json:3] [E: packages/durable/package.json:4] README 把整包标为 **Experimental**。[E: packages/durable/README.md:3]

根 export `.` 指向 `src/index.ts`：`defineDoc` / `defineDocFamily`、`createSession`、`MemoryStorage`、`ROOT_CONVERSATION_ID`，以及 `ReadAfterWrite` / `StorageRejected`。[E: packages/durable/package.json:10] [E: packages/durable/src/index.ts:1] [E: packages/durable/src/index.ts:11] [E: packages/durable/src/index.ts:101] [E: packages/durable/src/index.ts:102] [E: packages/durable/src/index.ts:184] 根图故意不含 JSONL / SQLite / `env`：`index.ts` 的 value import 图不得进入 `src/env/` 或 `src/storage/jsonl/` / `src/storage/sqlite/`。[E: packages/durable/test/storage-runtime-boundary.test.ts:26] [E: packages/durable/test/storage-runtime-boundary.test.ts:28] [E: packages/durable/test/storage-runtime-boundary.test.ts:29] [E: packages/durable/test/storage-runtime-boundary.test.ts:30]

运行依赖是 `@earendil-works/chord`、`@earendil-works/pi-ai`、`diff`、`typebox`。[E: packages/durable/package.json:103] [E: packages/durable/package.json:104] [E: packages/durable/package.json:105] [E: packages/durable/package.json:106] `pi-coding-agent` 的 `dependencies` 列出 `pi-agent-core` / `pi-ai`，**没有** `pi-durable`。[E: packages/coding-agent/package.json:51] [E: packages/coding-agent/package.json:52]

本节点覆盖 Session kernel（`createSession` / `SessionImpl`）、document tokens、record types、errors、`./env`。Harness / registry / 内置 tasks 在 [subsys.durable.harness](harness.md)。Memory / JSONL / SQLite backends 在 [subsys.durable.storage](storage.md)。

现行 `packages/durable/src/session/` 只有 `session.ts`、`transaction.ts`、`forks.ts`、`observation.ts`。**没有** `session/publications.ts`。[I]

## 关键文件

- `packages/durable/src/index.ts`：runtime-neutral 根 barrel。[E: packages/durable/src/index.ts:101]
- `packages/durable/src/types.ts`：`ROOT_CONVERSATION_ID`、`Session` / `Tx` / `Storage`、document tokens、conversation / entry / task / submission / document records。[E: packages/durable/src/types.ts:39] [E: packages/durable/src/types.ts:744] [E: packages/durable/src/types.ts:899] [E: packages/durable/src/types.ts:993]
- `packages/durable/src/documents.ts`：`defineDoc()` / `defineDocFamily()`、`resolveAddress()`、`materializeDocument()`。[E: packages/durable/src/documents.ts:54] [E: packages/durable/src/documents.ts:75] [E: packages/durable/src/documents.ts:109] [E: packages/durable/src/documents.ts:193]
- `packages/durable/src/errors.ts`：`ReadAfterWrite`、`StorageRejected`、`ConversationBusy`。[E: packages/durable/src/errors.ts:4] [E: packages/durable/src/errors.ts:12] [E: packages/durable/src/errors.ts:20]
- `packages/durable/src/ids.ts`：`idFromNumber()` / `seqFromNumber()` 在信任边界打 brand。[E: packages/durable/src/ids.ts:4] [E: packages/durable/src/ids.ts:9]
- `packages/durable/src/entries.ts`：`defineEntry()` 与内置 `pi.user` / `pi.assistant` / `pi.system` / `pi.tool-result` / `pi.reset` / `pi.compaction`。[E: packages/durable/src/entries.ts:6] [E: packages/durable/src/entries.ts:15]
- `packages/durable/src/session/session.ts`：`createSession()` → `SessionImpl`。[E: packages/durable/src/session/session.ts:49] [E: packages/durable/src/session/session.ts:59]
- `packages/durable/src/session/transaction.ts`：`Transaction` 实现 `Tx`；table read 必须发生在第一次 table write 之前。[E: packages/durable/src/session/transaction.ts:192] [E: packages/durable/src/session/transaction.ts:922]
- `packages/durable/src/session/forks.ts`：`prepareForkDocumentCopies()`。[E: packages/durable/src/session/forks.ts:26]
- `packages/durable/src/session/observation.ts`：`CommittedStateSource` / `CommittedWatch`，把 committed document 接到 Chord replicated state。[E: packages/durable/src/session/observation.ts:24] [E: packages/durable/src/session/observation.ts:155]
- `packages/durable/src/env/index.ts` / `env/node.ts` / `env/node-watch.ts`：portable `ExecutionEnv`、`NodeExecutionEnv`、`NodeFileWatcher`。[E: packages/durable/src/env/index.ts:324] [E: packages/durable/src/env/node.ts:603] [E: packages/durable/src/env/node-watch.ts:129]
- `packages/durable/src/env/line-scan.ts` / `env/decode.ts`：`LineScanner` 与 `StreamDecoder`；`env/index.ts` 再导出它们。[E: packages/durable/src/env/line-scan.ts:16] [E: packages/durable/src/env/decode.ts:18] [E: packages/durable/src/env/index.ts:326]

## 数据模型

### `Id` / `Seq`（erased brands）

`Id<Kind, Type = unknown>` 是 `number` 与 unique `idBrand` 的交叉；`Kind` 区分 record 族，`Type` 给 `TaskId<Result>` 挂结果类型。[E: packages/durable/src/types.ts:17] [E: packages/durable/src/types.ts:20] [E: packages/durable/src/types.ts:29] 别名：`ConversationId`、`EntryId`、`TaskId<R>`、`SubmissionId`、`DocumentId`。[E: packages/durable/src/types.ts:27] [E: packages/durable/src/types.ts:28] [E: packages/durable/src/types.ts:29] [E: packages/durable/src/types.ts:30] [E: packages/durable/src/types.ts:31]

`Seq` 是另一套 unique `seqBrand` 的 `number`。[E: packages/durable/src/types.ts:33] [E: packages/durable/src/types.ts:36] 类型注释把它写成一次原子 Storage commit 的严格递增序号，并允许 gap。[I]

`idFromNumber<I extends Id<string>>(value)` / `seqFromNumber(value)` 是 `value as I` / `value as Seq` 的单点铸造，注释要求只在 trusted allocation 或 decoding 边界使用。[E: packages/durable/src/ids.ts:4] [E: packages/durable/src/ids.ts:5] [E: packages/durable/src/ids.ts:9] [E: packages/durable/src/ids.ts:10] Session 侧例子：`snapshotAsOf` 把 overload 里的 entry 数字铸成 `EntryId`。[E: packages/durable/src/session/session.ts:150] Storage 侧 `mintId` 返回 `idFromNumber<I>(this.nextId++)`；`prepareCommit` 的默认序号用 `seqFromNumber`。[E: packages/durable/src/storage/memory.ts:413] [E: packages/durable/src/storage/memory.ts:250] [E: packages/durable/src/storage/sqlite/storage.ts:190] [E: packages/durable/src/storage/sqlite/storage.ts:171]

### `ROOT_CONVERSATION_ID`

根 conversation 的保留 ID 是常量 `1`。[E: packages/durable/src/types.ts:39] `MemoryStorage` 的 `nextId` 从 `2` 起；SQLite 初始 metadata 也是 `next_id = '2'`。[E: packages/durable/src/storage/memory.ts:241] conformance 第一条断言 `mintId()` 返回 `2`，再由调用方 `commit` 一条 `{ id: ROOT_CONVERSATION_ID }` 的 conversation write。[E: packages/durable/src/testing/storage-conformance.ts:28] [E: packages/durable/src/testing/storage-conformance.ts:95] [E: packages/durable/src/testing/storage-conformance.ts:96]

`createSession()` **不会**自动插入这条 root conversation。[E: packages/durable/src/session/session.ts:49] `Tx.createConversation()` 走 `storage.mintId()`，因此新 conversation 从 `2` 起编号。[E: packages/durable/src/session/transaction.ts:280] [E: packages/durable/src/session/transaction.ts:305] 保留 ID `1` 的内部路径是 `Transaction.createRootConversation()`，由 Harness `root()` 调用，不是公开 `Tx` 方法。[E: packages/durable/src/session/transaction.ts:285] [E: packages/durable/src/session/transaction.ts:286]

### Document tokens

`defineDoc()` / `defineDocFamily()` 校验 `version` 为正整数后返回 `{ definition }` token，调用方把 token 显式传给 `Tx.doc()` / `Session.snapshot()`。[E: packages/durable/src/documents.ts:54] [E: packages/durable/src/documents.ts:95] [E: packages/durable/src/documents.ts:96] [E: packages/durable/src/types.ts:93]

| token 族 | scope | 额外语义 |
|---|---|---|
| `SessionDocToken` / `SessionDocFamilyToken` | `"session"` | 无 history / fork |
| `ConversationDocToken` / family | `"conversation"` | `history: "latest"` 或 `"rewindable"` |
| `RewindableConversationDocToken` / family | `"conversation"` | `history: "rewindable"`，才允许 `snapshotAsOf()` |
| `TaskDocToken` / `TaskDocFamilyToken` | `"task"` | 无 history / fork |

`LatestConversationSemantics` 是 `history: "latest"` + `fork: "current" | "initial"`；`RewindableConversationSemantics` 是 `history: "rewindable"` + `fork: "asOf" | "current" | "initial"`。[E: packages/durable/src/types.ts:42] [E: packages/durable/src/types.ts:49] family 定义带 `family: true`，`initial(seed)` 只在成员缺失时运行。[E: packages/durable/src/types.ts:86] [E: packages/durable/src/types.ts:87] [E: packages/durable/src/session/transaction.ts:607]

`resolveAddress()` 按 scope 从 overload 参数里取出 owner id 与可选 family key，再生成稳定 `addressId`。[E: packages/durable/src/documents.ts:109] [E: packages/durable/src/documents.ts:137]

### Records 与 `Tx` / `Session` / `Storage`

`ConversationRecord` 描述 transcript scope 的 identity、fork parent、owner task。[E: packages/durable/src/types.ts:286] `EntryRecord` 把 model-facing `Message[]` 与 application `data` 分开，并可带 `head` / `edits`（`ContextEdit` omit 或 replace）。[E: packages/durable/src/types.ts:317] [E: packages/durable/src/types.ts:301] `Message` 来自 `@earendil-works/pi-ai`。[E: packages/durable/src/types.ts:3]

`Tx` 是一次 `commit` callback 的事务面：table 读写、`createConversation` / `forkConversation` / `appendEntry` / `createTask`、`doc` / `retireDoc`。[E: packages/durable/src/types.ts:744] `Session` 对外是 `commit`、`close`、`subscribeCommits` / `subscribeClose`、`snapshot` / `snapshotAsOf`、`documentState`，并扩展 `DocumentObserver`（`watchDoc`）。[E: packages/durable/src/types.ts:899] [E: packages/durable/src/types.ts:938] [E: packages/durable/src/types.ts:867] [E: packages/durable/src/types.ts:868] `Storage` 是原子持久化边界：`commit(writes, context)` 返回 `Seq`，外加 mint / lookup / scan / close；Storage 信任 Session 提供语义正确的 records，Session 负责串行化 commits。[E: packages/durable/src/types.ts:993] [E: packages/durable/src/types.ts:997]

`CommitPublication` 是一次成功 commit 的 `{ seq, changes }`；listeners 在 adoption 之后同步收到，必须不 throw、不阻塞、不调 Session API。[E: packages/durable/src/types.ts:735] [E: packages/durable/src/types.ts:905] [E: packages/durable/src/session/session.ts:465]

### Typed entries

`defineEntry(kind)` 返回带 `is()` guard 的 `Entry` token。[E: packages/durable/src/entries.ts:6] 根 barrel 再导出 `UserEntry`（`pi.user`）、`AssistantEntry`、`SystemEntry`、`ToolResultEntry`、`ResetEntry`、`CompactionEntry`。[E: packages/durable/src/entries.ts:15] [E: packages/durable/src/index.ts:3] 谁写入这些 kind 属于 [subsys.durable.harness](harness.md)。

## 控制流

1. `createSession(storage)` 构造 `SessionImpl`，注入一份 `Storage`。[E: packages/durable/src/session/session.ts:49] [E: packages/durable/src/session/session.ts:69] `SessionImpl` 本身不从根 barrel 导出，公开工厂只有 `createSession`。[E: packages/durable/src/index.ts:101]
2. `commit(change, context)` 先 `#assertUsable()`，再 `#enqueue()` 到单一 `#tail` mutation line；同一时刻只有一个 commit 在跑。[E: packages/durable/src/session/session.ts:85] [E: packages/durable/src/session/session.ts:94] [E: packages/durable/src/session/session.ts:530]
3. `#runCommit()` 在持有 mutation line 时：`context.abortSignal?.throwIfAborted()`，然后 `new Transaction(host, context, scope)` 执行 `change(tx)`。[E: packages/durable/src/session/session.ts:410] [E: packages/durable/src/session/session.ts:411]
4. `Tx.doc(token, …)` 用 token 的 `definition` 调 `resolveAddress()`，冷加载或创建 tracked `Draft`（Chord `track()`）。[E: packages/durable/src/session/transaction.ts:509] [E: packages/durable/src/session/transaction.ts:513] [E: packages/durable/src/session/session.ts:523]
5. callback 成功则 `tx.settleSuccess()` 得到 `StorageWrite[]`；空 batch 直接 `discard()` 返回。[E: packages/durable/src/session/session.ts:419] [E: packages/durable/src/session/session.ts:420]
6. 非空 batch 用 `withoutAbortSignal(context)` 调 `storage.commit()`：一旦 admitted，caller cancellation 不再打断 Storage settlement。[E: packages/durable/src/session/session.ts:427]
7. `StorageRejected` 表示 batch 在任何 durable effect 之前被拒，Session 可继续；其它 Storage 错误或 `tx.adopt(seq)` 失败会 `#poison`，之后必须 reopen。[E: packages/durable/src/errors.ts:12] [E: packages/durable/src/session/session.ts:431] [E: packages/durable/src/session/session.ts:436] [E: packages/durable/src/session/session.ts:544]
8. 成功后 `#publish()` 把 table writes 与 document changes 合成 `CommitPublication`，**同步**通知 `subscribeCommits` listeners（不是 `queueMicrotask`）；只有 committed state 可观察。[E: packages/durable/src/session/session.ts:442] [E: packages/durable/src/session/session.ts:465] [E: packages/durable/src/session/session.ts:384]
9. `snapshot(token, …, context)` 解析 address，命中 `#documents` cache 或 enqueue 一次 `#loadDocument()`；`snapshotAsOf()` 只接受 conversation document，并按 cutoff entry 的 `commitSeq` 读历史。[E: packages/durable/src/session/session.ts:162] [E: packages/durable/src/session/session.ts:316] [E: packages/durable/src/session/session.ts:320]
10. `close(context)` 用 `withoutAbortSignal` 清 tracker cache 并 `storage.close()`。[E: packages/durable/src/session/session.ts:350] [E: packages/durable/src/session/session.ts:352]

`Tx.forkConversation(parent, at)` 会调 `prepareForkDocumentCopies()`，按 parent 可见 entry 与 fork policy 生成 definition-free `document.copy` writes。[E: packages/durable/src/session/transaction.ts:289] [E: packages/durable/src/session/transaction.ts:322] [E: packages/durable/src/session/forks.ts:26]

`SessionImpl.conversationCreated()` 默认 no-op；Harness 覆盖它来种 `pi.*` documents。[E: packages/durable/src/session/session.ts:374]

## `./env`

subpath `./env` 是 portable filesystem + shell capability，**不**在根 barrel。[E: packages/durable/package.json:15] [E: packages/durable/test/storage-runtime-boundary.test.ts:28] portable `env/index.ts` 不得 import `env/node.ts`。[E: packages/durable/test/storage-runtime-boundary.test.ts:38] [E: packages/durable/test/storage-runtime-boundary.test.ts:40] 该文件再导出 `LineScanner`、`rangeDecoder()`、`StreamDecoder`、`startsWithBom()`，让其它环境按 `NodeExecutionEnv` 的方式解码和扫行。[E: packages/durable/src/env/index.ts:326] [E: packages/durable/src/env/index.ts:327]

`ExecutionEnv` 等于 `FileSystem` + `Shell`。[E: packages/durable/src/env/index.ts:324] 操作返回 `Result<T, FileError | ExecutionError>`，不 throw 预期失败。[E: packages/durable/src/env/index.ts:4] [E: packages/durable/src/env/index.ts:171] `FileSystem.id` 标识文件命名空间：每个本地 Node 环境共用一个 id。[E: packages/durable/src/env/index.ts:176]

`NodeExecutionEnv` 实现该接口，`id = "node:local"`，走 subpath `./env/node`。[E: packages/durable/src/env/node.ts:603] [E: packages/durable/src/env/node.ts:605] [E: packages/durable/package.json:21] 构造参数 `watch` 是 `NodeWatchOptions`，缺省 `{}`；该类型从 `./env/node` 再导出。[E: packages/durable/src/env/node.ts:612] [E: packages/durable/src/env/node.ts:616] [E: packages/durable/src/env/node.ts:1226] JSONL Node adapter 用它当 `FileSystem`；Harness 的 `CodingTools` 经 `HarnessOptions.env` 拿到同一接口。`window` / `skipped` 怎样进 tool result 在 [subsys.durable.harness](harness.md)。

### 有界读与目录页

`FileSystem.openBinaryReader(path, { noFollow? }, context)` 打开一个普通文件做定位读。目录的失败码是 `is_directory`，其它非普通文件是 `invalid`；`noFollow` 时最后一节符号链接的失败码是 `invalid`，更早的路径分量仍解析。[E: packages/durable/src/env/index.ts:193] `BinaryReader.read(offset, length, context)` 做定位读。[E: packages/durable/src/env/index.ts:100] Node 在累计字节数小于 `length` 时继续读，`bytesRead === 0` 就停。[E: packages/durable/src/env/node.ts:486] [E: packages/durable/src/env/node.ts:491] `scanLines({ startLine, endLine? })` 一遍定位 `[startLine, endLine)`（0-based；缺 `endLine` 则到文件尾）。第 `k` 行从前 `k` 个换行字节之后开始；解码长度按整文件 `TextDecoder` 的结果计，文件开头的 BOM 不计入。[E: packages/durable/src/env/index.ts:106] `LineScan` 带全文件换行数、选区起点、选区解码字节数和首行解码字节数。[E: packages/durable/src/env/index.ts:143] [E: packages/durable/src/env/index.ts:148] [E: packages/durable/src/env/index.ts:155] [E: packages/durable/src/env/index.ts:156]

`LineScanner` 按顺序吃字节，用有界内存算出这份 `LineScan`。[E: packages/durable/src/env/line-scan.ts:16] `rangeDecoder()` 关闭 BOM 处理；`StreamDecoder` 用它按块解码，并自己丢掉流开头的 U+FEFF。[E: packages/durable/src/env/decode.ts:8] [E: packages/durable/src/env/decode.ts:18] [E: packages/durable/src/env/decode.ts:28] Node 的 `scanLines` 以 64 KiB 一块把文件喂给 `LineScanner`。[E: packages/durable/src/env/node.ts:508] [E: packages/durable/src/env/node.ts:517] [E: packages/durable/src/env/node.ts:521] Windows 在 `noFollow` 时先 `lstat` 再拒绝最终符号链接；其它平台把 `O_NOFOLLOW` 放进打开 flag。[E: packages/durable/src/env/node.ts:973] [E: packages/durable/src/env/node.ts:977] 源码注释写明这次 Windows 检查不是 race-free。[I]

`openDirReader` 返回 `DirReader`。`next(maxEntries)` 给出 `{ entries, done }`。[E: packages/durable/src/env/index.ts:207] [E: packages/durable/src/env/index.ts:166] 接口注释：页按文件系统顺序续读；读元数据前消失的项、以及不支持的种类，会被跳过。[I] Node 入口是 `NodeExecutionEnv.openDirReader`。[E: packages/durable/src/env/node.ts:1128]

### `watch`

`FileSystem.watch(targets, onChange, context)` 返回 `FileWatcher`。[E: packages/durable/src/env/index.ts:213] `WatchTarget` 有 `path`、可选 `recursive`、可选 `exclude.hidden` / `exclude.names`。[E: packages/durable/src/env/index.ts:112] [E: packages/durable/src/env/index.ts:114] [E: packages/durable/src/env/index.ts:116] 接口注释：目标可以尚不存在（创建即变更）；`recursive` 覆盖子树且不跟随其下符号链接；`exclude` 丢掉点开头的名字或列出的名字。[I] `WatchChange` 是 `{ paths }`、`{ overflow: true }` 或 `{ error }`。[E: packages/durable/src/env/index.ts:127] `FileWatcher.mode` 是 `"native" | "polling"`。[E: packages/durable/src/env/index.ts:135] 接口注释：`native` 大约两秒内上报；`polling` 比较快照，两次快照之间被撤销的变更可能丢失；`paths` 可以是多余通知，watcher 健康时不应漏报；`overflow` 表示覆盖一度不确定，调用方应重扫；`error` 之后不再回调。返回的 watcher 已经建立覆盖。[I]

`NodeExecutionEnv.watch` 把同一套 `watch` 选项交给 `NodeFileWatcher.open`，返回前跑完 `#sync`。[E: packages/durable/src/env/node.ts:627] [E: packages/durable/src/env/node-watch.ts:179] 未指定 `mode` 时，`win32` 或 `anyUnreliable` 为真则 `polling`，否则 `native`。[E: packages/durable/src/env/node-watch.ts:174] [E: packages/durable/src/env/node-watch.ts:175] [E: packages/durable/src/env/node-watch.ts:176] `anyUnreliable` 只在 linux / android 上对路径或其最近的现存祖先做 `statfs`。命中 NFS、SMB、CIFS、SMB2、FUSE、9P、Lustre、GPFS、Ceph、OpenAFS、kAFS、sdcardfs 这些 magic 就选 polling。[E: packages/durable/src/env/node-watch.ts:456] [E: packages/durable/src/env/node-watch.ts:56] [E: packages/durable/src/env/node-watch.ts:57] [E: packages/durable/src/env/node-watch.ts:58] [E: packages/durable/src/env/node-watch.ts:59] [E: packages/durable/src/env/node-watch.ts:60] [E: packages/durable/src/env/node-watch.ts:61] [E: packages/durable/src/env/node-watch.ts:62] [E: packages/durable/src/env/node-watch.ts:63] [E: packages/durable/src/env/node-watch.ts:64] [E: packages/durable/src/env/node-watch.ts:65] [E: packages/durable/src/env/node-watch.ts:66] [E: packages/durable/src/env/node-watch.ts:67] polling 间隔默认 `2000` ms，一个 watcher 最多 `10_000` 个目录；超出则 `open` 以 `FileError("invalid")` 失败。[E: packages/durable/src/env/node-watch.ts:47] [E: packages/durable/src/env/node-watch.ts:48] [E: packages/durable/src/env/node-watch.ts:153] [E: packages/durable/src/env/node-watch.ts:182] [E: packages/durable/src/env/node-watch.ts:308] `NodeWatchOptions.mode` / `pollIntervalMs` / `maxDirectories` 可以改这三项。[E: packages/durable/src/env/node-watch.ts:14] [E: packages/durable/src/env/node-watch.ts:16] [E: packages/durable/src/env/node-watch.ts:18]

native 的 `fs.watch` 回调走 `#scheduleFlush`，延迟 `DEBOUNCE_MS`（50）。[E: packages/durable/src/env/node-watch.ts:438] [E: packages/durable/src/env/node-watch.ts:231] [E: packages/durable/src/env/node-watch.ts:40] flush 把 `#sync` 的快照差和期间的事件路径合成 `{ paths }`。[E: packages/durable/src/env/node-watch.ts:254] [E: packages/durable/src/env/node-watch.ts:255] [E: packages/durable/src/env/node-watch.ts:256] `fs.watch` 因非 `ENOENT` / `EACCES` / `EPERM` 失败时 `#switchToPolling`，并交付 `{ overflow: true }`。扫描抛错则交付 `{ error }` 并 `#stop`。[E: packages/durable/src/env/node-watch.ts:412] [E: packages/durable/src/env/node-watch.ts:425] [E: packages/durable/src/env/node-watch.ts:263] [E: packages/durable/src/env/node-watch.ts:264] macOS 上，native 模式在 `#sync` 装上新 watcher 之后，再过 `FSEVENTS_SETTLE_MS`（`500`）做一次 flush。[E: packages/durable/src/env/node-watch.ts:46] [E: packages/durable/src/env/node-watch.ts:280] [E: packages/durable/src/env/node-watch.ts:240]

### `Shell.exec`

`Shell.exec(command, options, context)` 的 `command` 是 `string | readonly string[]`。[E: packages/durable/src/env/index.ts:315] [E: packages/durable/src/env/index.ts:316] `NodeExecutionEnv` 对字符串走 shell 配置；对数组取 `command[0]` 为程序、其余为参数。空数组是 `ExecutionError("spawn_error")`。[E: packages/durable/src/env/node.ts:668] [E: packages/durable/src/env/node.ts:678] [E: packages/durable/src/env/node.ts:677] `onOutput` 的第三参是 `ShellOutputInfo`：`stream` 为 `"stdout" | "stderr"`，可选 `skipped`。[E: packages/durable/src/env/index.ts:260] [E: packages/durable/src/env/index.ts:298] [E: packages/durable/src/env/index.ts:306] `ShellExecOptions.window` 描述调用方保留的输出尾以及采样间隔；带 `window` 时，环境可以略过尾部以外的输出，并在下一块的 `info.skipped` 里报告略过的字节数、换行数，以及略过文本是否以换行结尾。[E: packages/durable/src/env/index.ts:266] [E: packages/durable/src/env/index.ts:275] [E: packages/durable/src/env/index.ts:279] [E: packages/durable/src/env/index.ts:290] [E: packages/durable/src/env/index.ts:292] [E: packages/durable/src/env/index.ts:294]

`NodeExecutionEnv.exec` 为 stdout、stderr 各建一个 `StreamDecoder`。每个非空解码片段以 `{ stream }` 调用 `onOutput`。[E: packages/durable/src/env/node.ts:718] [E: packages/durable/src/env/node.ts:719] [E: packages/durable/src/env/node.ts:724] [E: packages/durable/src/env/node.ts:853] [E: packages/durable/src/env/node.ts:854]

## 设计动机与权衡

根入口保持 runtime-neutral：浏览器 / 非 Node 环境可以只用 `createSession` + `MemoryStorage` + document tokens，不必拉 Node `fs` / `node:sqlite`。[E: packages/durable/test/storage-runtime-boundary.test.ts:26] JSONL / SQLite 走显式 subpath，见 [subsys.durable.storage](storage.md)。

Document 值用 Chord `track()` / `Draft` / `Op` 做 checkpoint 与 delta，而不是另做一套 JSON diff。[E: packages/durable/src/session/session.ts:3] [E: packages/durable/src/session/session.ts:523] [E: packages/durable/src/types.ts:2] `commit` / `snapshot` / `close` / `documentState` 带 Chord `Context`；`subscribeClose` 没有 `Context` 参数，`subscribeCommits` 的 listener 才收到 `Context`。[E: packages/durable/src/types.ts:1] [E: packages/durable/src/types.ts:901] [E: packages/durable/src/types.ts:903] [E: packages/durable/src/types.ts:909] [E: packages/durable/src/types.ts:940] [E: packages/durable/src/types.ts:905] [E: packages/durable/src/types.ts:907]

`EntryRecord.model` 直接用 `pi-ai` `Message`，所以 durable 在根 `build` 里排在 `ai` 之后、`agent` 之前。[E: packages/durable/src/types.ts:3] [E: package.json:15]

`observation.ts` 把 committed document 接到 Chord `ReplicatedStateSource`：retirement 发 `[["r", null]]`。[E: packages/durable/src/session/observation.ts:18] [E: packages/durable/src/session/observation.ts:24]

Erased `Id`/`Seq` 让 TypeScript 区分 conversation / entry / task / document 数字空间，运行时仍是 `number`，铸造集中在 `ids.ts` 与 Storage decode。[E: packages/durable/src/ids.ts:4] [E: packages/durable/src/types.ts:20]

## gotcha

- **不要**把 `@earendil-works/pi-durable` 写成 coding-agent 产品会话文件格式。`pi-coding-agent` 默认仍用 `SessionManager`（`CURRENT_SESSION_VERSION = 3`）JSONL。[E: packages/coding-agent/src/core/session-manager.ts:41]
- **不要**再 cite `packages/agent/src/harness/**` 或已删除的 `packages/session-backends/**`。可复用 harness 在 [subsys.durable.harness](harness.md)。
- `packages/durable/docs/pico*` 是设计手稿，本节点不当 `[E]`。[I]
- `createSession()` 不播种 `ROOT_CONVERSATION_ID`。要有 ID `1` 的 root conversation，必须显式 `Storage.commit` 一条 conversation write，或走 Harness `root()`。[E: packages/durable/src/session/session.ts:49] [E: packages/durable/src/testing/storage-conformance.ts:28]
- table read 发生在第一次 table write 之后会抛 `ReadAfterWrite`。[E: packages/durable/src/errors.ts:4] [E: packages/durable/src/session/transaction.ts:922]
- `snapshotAsOf()` 在非 conversation scope 上抛 `TypeError`。[E: packages/durable/src/session/session.ts:320] [E: packages/durable/src/session/session.ts:321]
- poison 之后所有操作拒绝，错误信息要求 reopen。[E: packages/durable/src/session/session.ts:545]
- `ConversationBusy` 定义在 `errors.ts`，但是 submission 准入错误；语义在 [subsys.durable.harness](harness.md)。[E: packages/durable/src/errors.ts:20]

## 跨包边界

- **依赖** [subsys.chord.runtime](../chord/runtime.md) 的 `Context`（`@earendil-works/chord`）与 [subsys.chord.delta](../chord/delta.md) 的 `track()` / `Draft` / `Op`。`commit` / `snapshot` / `close` / 每个 `Storage` 方法都带 `Context`；document tracker 是 Chord delta tracker。[E: packages/durable/src/session/session.ts:1] [E: packages/durable/src/session/session.ts:3]
- **依赖** `pi-ai` 仅因 `EntryRecord.model` / `ContextEdit.messages` 使用 `Message`。[E: packages/durable/src/types.ts:3] [E: packages/durable/src/types.ts:312]
- **被依赖**：`pi-coding-agent` published `dependencies` 不含 `pi-durable`；CLI 主路径仍是 `AgentSession` + `SessionManager`。[E: packages/coding-agent/package.json:51]
- **相邻**：Harness 在 [subsys.durable.harness](harness.md)（`HarnessImpl` 继承 `SessionImpl`）。持久化适配器在 [subsys.durable.storage](storage.md)。分层位置见 [spine.layered-architecture](../../spine/layered-architecture.md)。

## Sources

- package.json
- packages/durable/package.json
- packages/durable/README.md
- packages/durable/src/index.ts
- packages/durable/src/ids.ts
- packages/durable/src/types.ts
- packages/durable/src/documents.ts
- packages/durable/src/errors.ts
- packages/durable/src/ids.ts
- packages/durable/src/entries.ts
- packages/durable/src/session/session.ts
- packages/durable/src/session/transaction.ts
- packages/durable/src/session/forks.ts
- packages/durable/src/session/observation.ts
- packages/durable/src/env/index.ts
- packages/durable/src/env/decode.ts
- packages/durable/src/env/line-scan.ts
- packages/durable/src/env/node.ts
- packages/durable/src/env/node-watch.ts
- packages/durable/src/storage/memory.ts
- packages/durable/src/testing/storage-conformance.ts
- packages/durable/test/storage-runtime-boundary.test.ts
- packages/coding-agent/src/core/session-manager.ts

## 相关

- [subsys.durable.harness](harness.md) - `Harness` / tasks / tools / compaction；本节点不展开。
- [subsys.durable.storage](storage.md) - Memory / JSONL / SQLite backends 与 Node 子路径。
- [spine.layered-architecture](../../spine/layered-architecture.md) - durable 在分层中的位置；1.0 可复用 harness 在 `pi-durable`。
- [spine.overview](../../spine/overview.md) - monorepo 主路径；durable 不在 CLI 默认装配里。
- [spine.session-state-model](../../spine/session-state-model.md) - coding-agent `SessionManager` 产品会话。
- [subsys.chord.runtime](../chord/runtime.md) - Chord `Context`。
- [subsys.chord.delta](../chord/delta.md) - `track()` / `Draft` / `Op`。
- [subsys.coding-agent.session-manager](../coding-agent/session-manager.md) - 产品 JSONL `SessionManager` v3。
- [ref.package-index](../../reference/package-index.md) - workspace / publish 清单。
