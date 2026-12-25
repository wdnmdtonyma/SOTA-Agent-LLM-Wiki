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
  - packages/durable/src/entries.ts
  - packages/durable/src/signals.ts
  - packages/durable/src/session/session.ts
  - packages/durable/src/session/transaction.ts
  - packages/durable/src/session/forks.ts
  - packages/durable/src/env/index.ts
  - packages/durable/src/env/decode.ts
  - packages/durable/src/env/line-scan.ts
  - packages/durable/src/env/node.ts
  - packages/durable/src/env/node-watch.ts
  - packages/durable/src/storage/memory.ts
  - packages/durable/src/storage/sqlite/storage.ts
  - packages/durable/src/testing/storage-conformance.ts
  - packages/durable/test/storage-runtime-boundary.test.ts
  - packages/coding-agent/package.json
  - packages/coding-agent/src/core/session-manager.ts
symbols:
  - createSession
  - Session
  - SessionImpl
  - Tx
  - Storage
  - defineDoc
  - defineDocFamily
  - defineSignal
  - SubmissionSettled
  - ROOT_CONVERSATION_ID
  - Id
  - Seq
  - idFromNumber
  - seqFromNumber
  - ConversationOwnership
  - TaskOwnership
  - DocToken
  - DocFamilyToken
  - MemoryStorage
  - ReadAfterWrite
  - StorageRequestError
  - SessionFailed
  - ReadOnlySession
  - ConversationBusy
  - ConversationIdle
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
  - subsys.roam.architecture
  - spine.layered-architecture
  - spine.overview
  - spine.session-state-model
  - ref.package-index
  - subsys.chord.runtime
  - subsys.chord.delta
  - subsys.schema.validator
  - subsys.coding-agent.session-manager
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-durable`（v1.11.0）的 Session kernel 是 runtime-neutral 的 durable conversation / task / document runtime：根入口导出 `createSession()`、`MemoryStorage`、`defineDoc()` / `defineDocFamily()`、`defineSignal()`、`ROOT_CONVERSATION_ID`。它依赖 Chord、`pi-ai`、`pi-schema`、`pi-codemode`、`pi-images`、`pi-telemetry`、`@silvia-odwyer/photon` 与 `diff`，**不是** `pi-coding-agent` `SessionManager` JSONL 的替代。Harness / tasks / tools 在 [subsys.durable.harness](harness.md)。

## 能回答的问题

- `createSession(storage)` 返回什么，`Session.commit()` 怎样串行化 mutation line 与 deferred persistence？
- document token（`defineDoc` / `defineDocFamily`）如何把 scope / family / rewindable 编进类型？
- `ROOT_CONVERSATION_ID` 为什么是 branded `1`，谁负责写入这条 conversation？
- `Id` / `Seq` 与 `idFromNumber` / `seqFromNumber` 只在哪些边界出现？
- `StorageRequestError`、`SessionFailed`、`ReadOnlySession`、`ConversationIdle` 各自表示什么？
- `./env` 与 `./env/node` 提供什么？根 barrel 会不会拉进 Node `fs`？
- `FileSystem.openBinaryReader` / `openDirReader` / `watch`、`BinaryReader.scanLines`、`Shell.exec` 的约定是什么？`NodeExecutionEnv` 何时 polling？
- 为什么不能把本包当成 coding-agent session JSONL？

## 职责边界

npm 名是 `@earendil-works/pi-durable`，版本 `1.11.0`，description 是 “Durable conversation, task, and document runtime for Pi”。[E: packages/durable/package.json:2] [E: packages/durable/package.json:3] [E: packages/durable/package.json:4] README 把整包标为 **Experimental**。[E: packages/durable/README.md:3]

根 export `.` 指向 `src/index.ts`：`defineDoc` / `defineDocFamily`、`defineSignal` / `SubmissionSettled`、`createSession`、`MemoryStorage`、`ROOT_CONVERSATION_ID`，以及错误类 `ReadAfterWrite` / `StorageRequestError` / `SessionFailed` / `ReadOnlySession` / `ConversationBusy` / `ConversationIdle`。[E: packages/durable/package.json:10] [E: packages/durable/src/index.ts:2] [E: packages/durable/src/index.ts:14] [E: packages/durable/src/index.ts:151] [E: packages/durable/src/index.ts:158] [E: packages/durable/src/index.ts:160] [E: packages/durable/src/index.ts:256] 根图故意不含 `src/env/`、`src/storage/jsonl/` 与 `src/storage/sqlite/`。[E: packages/durable/test/storage-runtime-boundary.test.ts:25] [E: packages/durable/test/storage-runtime-boundary.test.ts:26] [E: packages/durable/test/storage-runtime-boundary.test.ts:27]

运行依赖已扩展为：`@earendil-works/chord`、`@earendil-works/pi-ai`、`@earendil-works/pi-codemode`、`@earendil-works/pi-images`、`@earendil-works/pi-schema`、`@earendil-works/pi-telemetry`、`@silvia-odwyer/photon`、`diff`（原先的 `typebox` 已替换为 `pi-schema`）。[E: packages/durable/package.json:186] [E: packages/durable/package.json:187] [E: packages/durable/package.json:188] [E: packages/durable/package.json:189] [E: packages/durable/package.json:190] [E: packages/durable/package.json:191] [E: packages/durable/package.json:192] [E: packages/durable/package.json:193] `pi-coding-agent` 的 `dependencies` 列出 `pi-agent-core` / `pi-ai` / `pi-codemode`，**没有** `pi-durable`。[E: packages/coding-agent/package.json:44] [E: packages/coding-agent/package.json:45] [E: packages/coding-agent/package.json:46]

本节点覆盖 Session kernel（`createSession` / `SessionImpl`）、document tokens、signals、record types、errors 与 `./env`。Harness / registry / 内置 tasks 在 [subsys.durable.harness](harness.md)。存储后端（Memory / IndexedDB / JSONL / SQLite / Cloudflare DO SQLite / Chord `StoreStorage`）在 [subsys.durable.storage](storage.md)。

现行 `packages/durable/src/session/` 包含：`session.ts`、`transaction.ts`、`forks.ts`、`cached-storage.ts`、`conversation-tails.ts`、`keys.ts`、`writer.ts`（原先的 `observation.ts` 已删除）。

## 关键文件

- `packages/durable/src/index.ts`：runtime-neutral 根 barrel。[E: packages/durable/src/index.ts:151]
- `packages/durable/src/types.ts`：`ROOT_CONVERSATION_ID`、`Session` / `Tx` / `Storage`、document tokens、conversation / entry / task / submission / document records。[E: packages/durable/src/types.ts:43] [E: packages/durable/src/types.ts:1022] [E: packages/durable/src/types.ts:1235] [E: packages/durable/src/types.ts:1380]
- `packages/durable/src/documents.ts`：`defineDoc()` / `defineDocFamily()`、`resolveAddress()`、`materializeDocument()`。[E: packages/durable/src/documents.ts:54] [E: packages/durable/src/documents.ts:75] [E: packages/durable/src/documents.ts:110] [E: packages/durable/src/documents.ts:197]
- `packages/durable/src/errors.ts`：`ReadAfterWrite`、`StorageRequestError`、`SessionFailed`、`ReadOnlySession`、`ConversationBusy`、`ConversationIdle`。[E: packages/durable/src/errors.ts:20] [E: packages/durable/src/errors.ts:33] [E: packages/durable/src/errors.ts:45] [E: packages/durable/src/errors.ts:56] [E: packages/durable/src/errors.ts:65] [E: packages/durable/src/errors.ts:76]
- `packages/durable/src/ids.ts`：`idFromNumber()` / `seqFromNumber()` 在信任边界打 brand。[E: packages/durable/src/ids.ts:7] [E: packages/durable/src/ids.ts:12]
- `packages/durable/src/entries.ts`：`defineEntry()` 与内置 `pi.user` / `pi.assistant` / `pi.system` / `pi.tool-result` / `pi.reset` / `pi.compaction`。[E: packages/durable/src/entries.ts:6] [E: packages/durable/src/entries.ts:15]
- `packages/durable/src/signals.ts`：`defineSignal()` 与内置 `SubmissionSettled`。[E: packages/durable/src/signals.ts:74] [E: packages/durable/src/signals.ts:169]
- `packages/durable/src/session/session.ts`：`createSession()` → `SessionImpl`。[E: packages/durable/src/session/session.ts:143] [E: packages/durable/src/session/session.ts:219]
- `packages/durable/src/session/transaction.ts`：`Transaction` 实现 `Tx`；table read 必须发生在第一次 table write 之前。[E: packages/durable/src/session/transaction.ts:257] [E: packages/durable/src/session/transaction.ts:1232]
- `packages/durable/src/session/forks.ts`：`prepareForkDocumentCopies()`。[E: packages/durable/src/session/forks.ts:26]
- `packages/durable/src/env/index.ts` / `env/node.ts` / `env/node-watch.ts`：portable `ExecutionEnv`、`NodeExecutionEnv`、`NodeFileWatcher`。[E: packages/durable/src/env/index.ts:458] [E: packages/durable/src/env/node.ts:655] [E: packages/durable/src/env/node-watch.ts:141]
- `packages/durable/src/env/line-scan.ts` / `env/decode.ts`：`LineScanner` 与 `StreamDecoder`；`env/index.ts` 再导出 `LineScanner`。[E: packages/durable/src/env/line-scan.ts:16] [E: packages/durable/src/env/decode.ts:18] [E: packages/durable/src/env/index.ts:461]

## 数据模型

### `Id` / `Seq`（erased brands）

`Id<Kind, Type = unknown>` 是 `number` 与 unique `idBrand` 的交叉；`Kind` 区分 record 族，`Type` 给 `TaskId<Result>` 挂结果类型。[E: packages/durable/src/types.ts:24] [E: packages/durable/src/types.ts:31] `Seq` 是另一套 unique `seqBrand` 的 `number`。[E: packages/durable/src/types.ts:40]

`idFromNumber<I extends Id<string>>(value)` / `seqFromNumber(value)` 是单点铸造，只在 trusted allocation 或 decoding 边界使用。[E: packages/durable/src/ids.ts:7] [E: packages/durable/src/ids.ts:12] Storage 侧：`MemoryStorage.mintId()` 返回 `idFromNumber<I>(this.nextId++)`，`prepareCommit` 默认序号用 `seqFromNumber`；`SqliteStorage.mintId()` 同样走 `idFromNumber`，`commit()` 用 `seqFromNumber(next++)`。[E: packages/durable/src/storage/memory.ts:458] [E: packages/durable/src/storage/memory.ts:299] [E: packages/durable/src/storage/sqlite/storage.ts:250] [E: packages/durable/src/storage/sqlite/storage.ts:253] [E: packages/durable/src/storage/sqlite/storage.ts:182]

### `ROOT_CONVERSATION_ID`

根 conversation 的保留 ID 是常量 `1`。[E: packages/durable/src/types.ts:43] `MemoryStorage` 的 `nextId` 从 `2` 起；SQLite 初始 metadata 也是 `next_id = '2'`。[E: packages/durable/src/storage/memory.ts:261] conformance 测试用 `commitWrites` 显式写入 `{ id: ROOT_CONVERSATION_ID }`。[E: packages/durable/src/testing/storage-conformance.ts:32] [E: packages/durable/src/testing/storage-conformance.ts:134]

`createSession()` **不会**自动插入 root conversation。[E: packages/durable/src/session/session.ts:143] `Tx.createConversation()` 从 `2` 起分配；保留 ID `1` 的内部路径是 `Transaction.createRootConversation()`，由 Harness `root()` 调用。[E: packages/durable/src/session/transaction.ts:402] [E: packages/durable/src/session/transaction.ts:407]

### Document tokens

`defineDoc()` / `defineDocFamily()` 校验 `version` 后返回 `{ definition }` token，调用方显式传给 `Tx.doc()` / `Session.snapshot()`。[E: packages/durable/src/documents.ts:54] [E: packages/durable/src/documents.ts:75]

| token 族 | scope | 额外语义 |
| --- | --- | --- |
| `SessionDocToken` / `SessionDocFamilyToken` | `"session"` | 无 history / fork |
| `ConversationDocToken` / family | `"conversation"` | `history: "latest"` 或 `"rewindable"` |
| `RewindableConversationDocToken` / family | `"conversation"` | `history: "rewindable"`，允许 `snapshotAsOf()` |
| `TaskDocToken` / `TaskDocFamilyToken` | `"task"` | 无 history / fork |

`LatestConversationSemantics` 与 `RewindableConversationSemantics` 分别约束 `history` 和 `fork` 策略。[E: packages/durable/src/types.ts:46] [E: packages/durable/src/types.ts:53] family 成员缺失时运行 `definition.initial(seed)`；`resolveAddress()` 按 scope 取出 owner id 与可选 family key 生成稳定地址。[E: packages/durable/src/documents.ts:110] [E: packages/durable/src/session/transaction.ts:782]

### Records、`Tx` / `Session` / `Storage` 与 Signals

`ConversationRecord` 描述 transcript scope 的 identity、fork parent 与 owner task。[E: packages/durable/src/types.ts:451] `EntryRecord` 分离 model-facing `Message[]` 与应用 `data`，支持 `ContextEdit`（omit / replace）。[E: packages/durable/src/types.ts:466] [E: packages/durable/src/types.ts:482]

`Tx` 是一次 commit 回调的事务面；`Session` 扩展 `DocumentObserver`，提供 `commit`、`snapshot`、`snapshotAsOf`、`close` 等；`Storage` 是原子持久化边界。[E: packages/durable/src/types.ts:1022] [E: packages/durable/src/types.ts:1183] [E: packages/durable/src/types.ts:1235] [E: packages/durable/src/types.ts:1380] `CommitPublication` 携带一次成功 commit 的 `{ seq, changes }`。[E: packages/durable/src/types.ts:1012]

`defineEntry(kind)` 创建 typed entry token，`UserEntry` 等六个内置 entry 从根 barrel 导出。[E: packages/durable/src/entries.ts:6] [E: packages/durable/src/entries.ts:15] `defineSignal()` 定义可等待的持久信号，内置 `SubmissionSettled` 用于等待 submission 落定。[E: packages/durable/src/signals.ts:74] [E: packages/durable/src/signals.ts:169]

### 错误语义

- `ReadAfterWrite`：事务在第一次 table write 之后尝试读表或 `admit`。[E: packages/durable/src/errors.ts:20] [E: packages/durable/src/session/transaction.ts:1232]
- `StorageRequestError`：取代旧的 `StorageRejected`。在读路径上只拒绝该次非法请求（如未知 conversation 或跨 scan cursor），不毒化 Session；但从 `commit()` 抛出时仍属致命错误。[E: packages/durable/src/errors.ts:33]
- `SessionFailed`：Storage 异常、adoption 失败或 Harness 内部簿记异常导致 Session 失效，后续调用统一抛 `SessionFailed(cause)`，需 close 并 reopen。[E: packages/durable/src/errors.ts:45] [E: packages/durable/src/session/session.ts:454] [E: packages/durable/src/session/session.ts:1757]
- `ReadOnlySession`：只读打开的 Harness 拒绝写入或启动任务，但读操作仍可用。[E: packages/durable/src/errors.ts:56]
- `ConversationBusy` / `ConversationIdle`：`whenBusy: "reject"` 或 `whenIdle: "reject"` 下的 submission 准入拒绝。[E: packages/durable/src/errors.ts:65] [E: packages/durable/src/errors.ts:76]

## 控制流

1. `createSession(storage)` 构造 `SessionImpl` 并注入 `Storage`。[E: packages/durable/src/session/session.ts:143] [E: packages/durable/src/session/session.ts:219]
2. `commitWith(change, context, scope, options)` 校验可用状态并解析可选 `persistence`（支持 deferred persistence window `withinMs`），再通过 `#enqueue()` 排入单一 mutation line。[E: packages/durable/src/session/session.ts:479]
3. `#runCommit()` 校验健康状态与 abort signal，创建 `new Transaction(...)` 并运行 `change(tx)`。[E: packages/durable/src/session/session.ts:1100] [E: packages/durable/src/session/session.ts:1101] [E: packages/durable/src/session/session.ts:1102]
4. 空 batch 直接 `tx.discard()` 并回收 document cache。[E: packages/durable/src/session/session.ts:1121] [E: packages/durable/src/session/session.ts:1122]
5. 非空 batch 提交到 Storage 并 `tx.adopt(seq)`；adoption 失败返回 `{ kind: "adoption", error }` 并毒化 Session（抛出 `SessionFailed`）。[E: packages/durable/src/session/session.ts:1190] [E: packages/durable/src/session/session.ts:1192] [E: packages/durable/src/session/session.ts:1654]
6. 成功后触发 `#noteListeners` 与 `#publish()`，把 table writes 与 document changes 同步发布为 `CommitPublication`。[E: packages/durable/src/session/session.ts:1197] [E: packages/durable/src/session/session.ts:1346]
7. `snapshot()` 命中缓存直接返回，否则排队 `#loadDocument()`；`snapshotAsOf()` 只接受 conversation scope 与安全整数 `EntryId`，否则抛 `TypeError`。[E: packages/durable/src/session/session.ts:596] [E: packages/durable/src/session/session.ts:606] [E: packages/durable/src/session/session.ts:746] [E: packages/durable/src/session/session.ts:751] [E: packages/durable/src/session/session.ts:756]
8. `close(context)` 用 `withoutAbortSignal(context)` 封口准入、先跑 `beforeClose()`，等在途工作结束后再关底层 `Storage`。[E: packages/durable/src/session/session.ts:780] [E: packages/durable/src/session/session.ts:782] [E: packages/durable/src/session/session.ts:785] [E: packages/durable/src/session/session.ts:812]

`Tx.forkConversation(parent, at)` 调用 `prepareForkDocumentCopies()`，按 `fork === policy`（`"asOf" | "current"`）筛选需要随 fork 复制的文档。[E: packages/durable/src/session/transaction.ts:411] [E: packages/durable/src/session/transaction.ts:444] [E: packages/durable/src/session/forks.ts:26] [E: packages/durable/src/session/forks.ts:75] `SessionImpl.conversationCreated()` 默认 no-op，由 Harness 覆写以播种 `pi.*` 文档。[E: packages/durable/src/session/session.ts:856]

## `./env`

subpath `./env` 是 portable filesystem + shell capability，**不**在根 barrel；`env/index.ts` 再导出 `LineScanner`，并组合 `ExecutionEnv = FileSystem & Shell`。[E: packages/durable/package.json:15] [E: packages/durable/src/env/index.ts:458] [E: packages/durable/src/env/index.ts:461]

- `NodeExecutionEnv` 走 `./env/node`，`id = "node:local"`。[E: packages/durable/package.json:21] [E: packages/durable/src/env/node.ts:655] [E: packages/durable/src/env/node.ts:657]
- `FileSystem.openBinaryReader()` + `scanLines()` 按 64 KiB 分块喂给 `LineScanner`（`StreamDecoder` 处理 BOM 与流式 UTF-8 解码）；POSIX 下 `noFollow` 传 `O_NOFOLLOW`，Windows 先 `lstat`（非 race-free）。[E: packages/durable/src/env/index.ts:295] [E: packages/durable/src/env/line-scan.ts:16] [E: packages/durable/src/env/decode.ts:18] [E: packages/durable/src/env/node.ts:560] [E: packages/durable/src/env/node.ts:1052]
- `openDirReader()` 提供分页目录读取。[E: packages/durable/src/env/index.ts:340] [E: packages/durable/src/env/node.ts:1237]
- `watch()` 由 `NodeFileWatcher` 实现：防抖 `DEBOUNCE_MS = 50`，macOS 额外等待 `FSEVENTS_SETTLE_MS = 500`，默认目录上限 `DEFAULT_MAX_DIRECTORIES = 10_000`；Windows 或 `anyUnreliable()` 命中的网络/FUSE 文件系统自动走 polling，运行期 `fs.watch` 失败时 `#switchToPolling()`。[E: packages/durable/src/env/index.ts:346] [E: packages/durable/src/env/node-watch.ts:46] [E: packages/durable/src/env/node-watch.ts:52] [E: packages/durable/src/env/node-watch.ts:54] [E: packages/durable/src/env/node-watch.ts:141] [E: packages/durable/src/env/node-watch.ts:186] [E: packages/durable/src/env/node-watch.ts:463] [E: packages/durable/src/env/node-watch.ts:513]
- `Shell.exec()` 支持字符串或 argv 数组（空数组报 `spawn_error`），`onOutput` 附带 `ShellOutputInfo`（`stream` + 可选 `skipped`），配合 `ShellExecOptions.window` 在保留尾部模式下跳过中间输出。[E: packages/durable/src/env/index.ts:384] [E: packages/durable/src/env/index.ts:406] [E: packages/durable/src/env/index.ts:422] [E: packages/durable/src/env/index.ts:431] [E: packages/durable/src/env/index.ts:443] [E: packages/durable/src/env/node.ts:731] [E: packages/durable/src/env/node.ts:775] [E: packages/durable/src/env/node.ts:781]

## 设计动机与权衡

- 根入口保持 runtime-neutral，使浏览器 / Cloudflare Workers 等环境可只用 `createSession` + `MemoryStorage` / `IndexedDbStorage` / `DurableObjectSqliteDatabase`，不拉入 Node `fs` 与 `node:sqlite`。[E: packages/durable/test/storage-runtime-boundary.test.ts:25]
- 文档状态基于 Chord `track()` / `Draft` / `Op` 做 checkpoint 与 delta，不重复发明 JSON diff。
- 读错误 `StorageRequestError` 与致命 `SessionFailed` 分离，避免单次非法查询（如坏游标）连带摧毁整个会话实例。[E: packages/durable/src/errors.ts:33] [E: packages/durable/src/errors.ts:45]

## gotcha

- **不要**把 `@earendil-works/pi-durable` 写成 `pi-coding-agent` 默认会话文件格式；后者仍是 `SessionManager` v3 JSONL。[E: packages/coding-agent/src/core/session-manager.ts:41]
- **不要**再引用已删除的 `packages/durable/src/session/observation.ts` 或 `StorageRejected`（已改为 `StorageRequestError`）。
- `createSession()` 不自动播种 `ROOT_CONVERSATION_ID`（`1`）。[E: packages/durable/src/session/session.ts:143]
- 第一次 table write 之后读表或 `admit` 会抛 `ReadAfterWrite`。[E: packages/durable/src/session/transaction.ts:1232]
- `snapshotAsOf()` 对非 conversation scope 抛 `TypeError`。[E: packages/durable/src/session/session.ts:751]

## 跨包边界

- **依赖** [subsys.chord.runtime](../chord/runtime.md) 与 [subsys.chord.delta](../chord/delta.md)（`Context`、delta tracker）。
- **依赖** [subsys.schema.validator](../schema/validator.md)（`pi-schema`，取代旧 `typebox`）、`pi-ai`、`pi-codemode`、`pi-images`、`pi-telemetry`、`@silvia-odwyer/photon`、`diff`。[E: packages/durable/package.json:186]
- **被依赖**：`apps/roam`（见 [subsys.roam.architecture](../roam/architecture.md)）将其作为会话运行时；`pi-coding-agent` 不依赖 `pi-durable`。[E: packages/coding-agent/package.json:44]
- **相邻**：[subsys.durable.harness](harness.md)、[subsys.durable.storage](storage.md)、[spine.layered-architecture](../../spine/layered-architecture.md)。

## Sources

- package.json
- packages/durable/package.json
- packages/durable/README.md
- packages/durable/src/index.ts
- packages/durable/src/ids.ts
- packages/durable/src/types.ts
- packages/durable/src/documents.ts
- packages/durable/src/errors.ts
- packages/durable/src/entries.ts
- packages/durable/src/signals.ts
- packages/durable/src/session/session.ts
- packages/durable/src/session/transaction.ts
- packages/durable/src/session/forks.ts
- packages/durable/src/env/index.ts
- packages/durable/src/env/decode.ts
- packages/durable/src/env/line-scan.ts
- packages/durable/src/env/node.ts
- packages/durable/src/env/node-watch.ts
- packages/durable/src/storage/memory.ts
- packages/durable/src/storage/sqlite/storage.ts
- packages/durable/src/testing/storage-conformance.ts
- packages/durable/test/storage-runtime-boundary.test.ts
- packages/coding-agent/package.json
- packages/coding-agent/src/core/session-manager.ts

## 相关

- [subsys.durable.harness](harness.md) - `Harness` / tasks / tools / codemode / tool-search / images。
- [subsys.durable.storage](storage.md) - Memory / IndexedDB / JSONL / SQLite / Cloudflare DO / Chord `StoreStorage`。
- [subsys.roam.architecture](../roam/architecture.md) - Pi Roam worker 承载 `pi-durable`。
- [spine.layered-architecture](../../spine/layered-architecture.md) - 分层架构。
- [spine.overview](../../spine/overview.md) - monorepo 主路径。
- [spine.session-state-model](../../spine/session-state-model.md) - coding-agent `SessionManager` 产品会话。
- [subsys.chord.runtime](../chord/runtime.md) - Chord `Context`。
- [subsys.chord.delta](../chord/delta.md) - `track()` / `Draft` / `Op`。
- [subsys.schema.validator](../schema/validator.md) - 无 eval schema 校验。
- [subsys.coding-agent.session-manager](../coding-agent/session-manager.md) - 产品 JSONL `SessionManager` v3。
- [ref.package-index](../../reference/package-index.md) - workspace / publish 清单。
