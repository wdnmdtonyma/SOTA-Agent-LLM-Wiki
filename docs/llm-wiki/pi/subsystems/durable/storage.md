---
id: subsys.durable.storage
title: Durable Memory / IndexedDB / JSONL / SQLite / StoreStorage
kind: subsystem
tier: T2
pkg: durable
source:
  - packages/durable/package.json
  - packages/durable/README.md
  - packages/durable/src/ids.ts
  - packages/durable/src/storage/memory.ts
  - packages/durable/src/storage/indexeddb.ts
  - packages/durable/src/storage/jsonl/index.ts
  - packages/durable/src/storage/jsonl/storage.ts
  - packages/durable/src/storage/jsonl/node.ts
  - packages/durable/src/storage/store/index.ts
  - packages/durable/src/storage/store/storage.ts
  - packages/durable/src/storage/store/migrations.ts
  - packages/durable/src/storage/sqlite/index.ts
  - packages/durable/src/storage/sqlite/storage.ts
  - packages/durable/src/storage/sqlite/node.ts
  - packages/durable/src/storage/sqlite/cloudflare.ts
  - packages/durable/src/storage/sqlite/database.ts
  - packages/durable/src/storage/sqlite/schema.ts
  - packages/durable/src/storage/sqlite/migrations.ts
  - packages/chord/src/sqlite/node.ts
  - packages/durable/src/testing/index.ts
  - packages/durable/src/testing/storage-conformance.ts
  - packages/durable/src/testing/storage-benchmark.ts
  - packages/durable/test/memory-storage.test.ts
  - packages/durable/test/jsonl-storage.test.ts
  - packages/durable/test/sqlite-storage.test.ts
  - packages/durable/test/storage-runtime-boundary.test.ts
  - packages/coding-agent/src/core/session-manager.ts
symbols:
  - MemoryStorage
  - IndexedDbStorage
  - JsonlStorage
  - JsonlStorageOptions
  - JsonlStorageReadOnlyError
  - JsonlStoragePoisonedError
  - openNodeJsonlStorage
  - StoreStorage
  - SqliteStorage
  - SqliteStorageOptions
  - SqliteDatabase
  - SqliteExecutor
  - openNodeSqliteStorage
  - openNodeSqliteDatabase
  - NodeSqliteDatabase
  - openDurableObjectSqliteStorage
  - DurableObjectSqliteDatabase
  - CURRENT_SQLITE_SCHEMA_VERSION
  - SQLITE_MIGRATIONS
  - idFromNumber
  - seqFromNumber
  - registerStorageConformance
  - createStorageConformance
  - createEnvConformance
  - seedStorageBenchmark
  - STORAGE_READ_BENCHMARKS
  - STORAGE_WRITE_BENCHMARKS
  - STORAGE_MEMORY_SCALES
related:
  - subsys.durable.runtime
  - subsys.durable.harness
  - subsys.roam.architecture
  - spine.layered-architecture
  - ref.package-index
  - subsys.coding-agent.session-manager
  - subsys.chord.runtime
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-durable` 的 `Storage` 现提供五类实现：`MemoryStorage`、浏览器 `IndexedDbStorage`、portable `JsonlStorage`（支持 `fsync` 与 `readOnly`）、portable `SqliteStorage`（复用 `@earendil-works/chord/sqlite` 异步 facade，适配 Node 与 Cloudflare Durable Object），以及建在 Chord `Store` 之上的 `StoreStorage`（供 Pi Roam worker 共享同一 `store.sqlite`）。这些实现均**不是** coding-agent `SessionManager` JSONL。

## 能回答的问题

- 五类 `Storage` 实现各自面向什么运行时，通过哪些 subpath 导出？
- SQLite facade 与 Node adapter 如何与 `@earendil-works/chord/sqlite{,/node}` 协作，schema 当前升到了第几版？
- Cloudflare Durable Object 与浏览器 IndexedDB 如何接入 `pi-durable`？
- `StoreStorage` 如何把 Durable 表和文档合进 Chord 的共享 `ChordStore`？
- JSONL 的 `fsync` 与 `readOnly` 默认与失败语义是什么？
- `mintId` / commit seq 怎样打上 `Id` / `Seq` brand？conformance 与 benchmark 入口在哪里？

## 职责边界与 subpath 表

`Storage` 契约定义在 `types.ts`（权威节点 [subsys.durable.runtime](runtime.md)）。本节点覆盖各存储后端、SQLite schema 演进、ID 铸造边界与 conformance/benchmark 入口。

| subpath | 源码 | 导出 / 运行时 |
| --- | --- | --- |
| `.` / `./storage/memory` | `src/storage/memory.ts` | `MemoryStorage`（进程内，根 barrel 也再导出） |
| `./storage/indexeddb` | `src/storage/indexeddb.ts` | `IndexedDbStorage`（浏览器 IndexedDB） |
| `./storage/jsonl` | `src/storage/jsonl/index.ts` | portable `JsonlStorage` + `FileSystem`（支持 `readOnly`） |
| `./storage/jsonl/node` | `src/storage/jsonl/node.ts` | `openNodeJsonlStorage()`（绑定 `NodeExecutionEnv`） |
| `./storage/store` | `src/storage/store/index.ts` | `StoreStorage`（基于 Chord `Store` 的共享存储适配器） |
| `./storage/sqlite` | `src/storage/sqlite/index.ts` | portable `SqliteStorage` + `SQLITE_MIGRATIONS` + `CURRENT_SQLITE_SCHEMA_VERSION` |
| `./storage/sqlite/node` | `src/storage/sqlite/node.ts` | `openNodeSqliteStorage()`（复用 Chord `openNodeSqliteDatabase`） |
| `./storage/sqlite/cloudflare` | `src/storage/sqlite/cloudflare.ts` | `openDurableObjectSqliteStorage()`（Cloudflare DO SQLite） |
| `./testing` | `src/testing/index.ts` | `registerStorageConformance`、`createStorageConformance`、`createEnvConformance`、benchmark seeds |

[E: packages/durable/package.json:87] [E: packages/durable/package.json:93] [E: packages/durable/package.json:99] [E: packages/durable/package.json:105] [E: packages/durable/package.json:111] [E: packages/durable/package.json:117] [E: packages/durable/package.json:123] [E: packages/durable/package.json:129] [E: packages/durable/package.json:135]

边界测试确保根入口不拉入 `/env/`、`/storage/jsonl/`、`/storage/sqlite/`，且 portable `storage/sqlite/index.ts` 与 `storage/jsonl/index.ts` 不依赖各自的 `node.ts`。[E: packages/durable/test/storage-runtime-boundary.test.ts:28] [E: packages/durable/test/storage-runtime-boundary.test.ts:29] [E: packages/durable/test/storage-runtime-boundary.test.ts:30] [E: packages/durable/test/storage-runtime-boundary.test.ts:34] [E: packages/durable/test/storage-runtime-boundary.test.ts:35] [E: packages/durable/test/storage-runtime-boundary.test.ts:44] [E: packages/durable/test/storage-runtime-boundary.test.ts:45]

## 五类存储实现

### 1. `MemoryStorage`（`src/storage/memory.ts`）

- 进程内 `Storage` 实现，`nextId` 从 `2` 起（保留 `1` 给 `ROOT_CONVERSATION_ID`），`nextSeq` 从 `1` 起。[E: packages/durable/src/storage/memory.ts:261] [E: packages/durable/src/storage/memory.ts:262]
- `prepareCommit(writes, seq?)` 先校验并冻结批次，不直接改可见状态；`apply()` 才推进 `nextId` 与 `nextSeq`。[E: packages/durable/src/storage/memory.ts:299] [E: packages/durable/src/storage/memory.ts:454] `mintId()` 返回 `idFromNumber<I>(this.nextId++)`；关闭后抛 `MemoryStorage is closed`。[E: packages/durable/src/storage/memory.ts:458] [E: packages/durable/src/storage/memory.ts:893]

### 2. `IndexedDbStorage`（`src/storage/indexeddb.ts`）

- 面向浏览器的 `Storage` 实现（`DATABASE_VERSION = 1`），建有 `meta`、`record_ids`、`conversations`、`entries`、`tasks`、`submissions`、`documents`、`document_revisions` 八个 object stores 及对应索引。[E: packages/durable/src/storage/indexeddb.ts:409] [E: packages/durable/src/storage/indexeddb.ts:421]
- `IndexedDbStorage.open(name, options?)` 可注入自定义 `indexedDB`（如测试中的 `fake-indexeddb`）；同样要求单一 owner 串行化访问。[E: packages/durable/src/storage/indexeddb.ts:409] [E: packages/durable/src/storage/indexeddb.ts:421] [E: packages/durable/src/storage/indexeddb.ts:503] [E: packages/durable/src/storage/indexeddb.ts:835]

### 3. `JsonlStorage`（`src/storage/jsonl/`）

- 持有一份内部 `MemoryStorage`，目录内写入 `main.jsonl`（commit marker）与 `doc-<id>.jsonl` / `task-<id>.jsonl` sidecars。[E: packages/durable/src/storage/jsonl/storage.ts:32] [E: packages/durable/src/storage/jsonl/storage.ts:121] [E: packages/durable/src/storage/jsonl/storage.ts:262]
- `JsonlStorageOptions.fsync` 默认 `false`；新增 `readOnly` 默认 `false`，只读模式下 `commit()` 直接抛 `JsonlStorageReadOnlyError`，且打开与恢复不写盘。[E: packages/durable/src/storage/jsonl/storage.ts:85] [E: packages/durable/src/storage/jsonl/storage.ts:91] [E: packages/durable/src/storage/jsonl/storage.ts:102] [E: packages/durable/src/storage/jsonl/storage.ts:288] [E: packages/durable/src/storage/jsonl/storage.ts:289] [E: packages/durable/src/storage/jsonl/storage.ts:347]
- `fsync: true` 时先 `flushFile` 受影响 sidecar 再写 `main.jsonl` marker；reclaim 时同样先 flush。[E: packages/durable/src/storage/jsonl/storage.ts:410] [E: packages/durable/src/storage/jsonl/storage.ts:629] [E: packages/durable/src/storage/jsonl/storage.ts:649]
- `recover()` 按 `main.jsonl` 确认完整 commit marker 并重放，忽略未确认 tail；append / flush 失败会进入 `JsonlStoragePoisonedError`。[E: packages/durable/src/storage/jsonl/storage.ts:320] [E: packages/durable/src/storage/jsonl/storage.ts:661] [E: packages/durable/src/storage/jsonl/storage.ts:844] [E: packages/durable/src/storage/jsonl/storage.ts:991]
- Node 绑定 `openNodeJsonlStorage(directory, context, options?)` 第二个参数仍是 Chord `Context`。[E: packages/durable/src/storage/jsonl/node.ts:6]

### 4. `SqliteStorage`（`src/storage/sqlite/`，Node & Cloudflare DO）

- 底层异步 `SqliteDatabase` / `SqliteExecutor` 接口已上移到 `@earendil-works/chord/sqlite`，`storage/sqlite/database.ts` 只做 type re-export。[E: packages/durable/src/storage/sqlite/database.ts:1]
- `SqliteStorage.open(db, options?)` 支持 `prefix`（通过 `createSqliteSchema(prefix)` 隔离多实例表名），并在打开时运行 `applySqliteMigrationsForSchema()`。[E: packages/durable/src/storage/sqlite/storage.ts:133] [E: packages/durable/src/storage/sqlite/storage.ts:135] [E: packages/durable/src/storage/sqlite/storage.ts:136] [E: packages/durable/src/storage/sqlite/schema.ts:54]
- **Schema 已升至 v3**（`CURRENT_SQLITE_SCHEMA_VERSION` 读 `SQLITE_MIGRATIONS` 末项）：[E: packages/durable/src/storage/sqlite/migrations.ts:139] [E: packages/durable/src/storage/sqlite/migrations.ts:141]
  - v1：初始 `durable_metadata`（`next_id = '2'`，`next_seq = 1`）、`record_ids`、`conversations`、`entries`、`tasks`、`submissions`、`documents`、`document_revisions` 表与索引。
  - v2：重建 `tasks` 表以增加 `sleeping` 任务状态约束。[E: packages/durable/src/storage/sqlite/migrations.ts:92]
  - v3：将索引字符串列（`tasks.kind`、`submissions.request_id`、`documents.kind`、`documents.key_value`）从 JSON 字面量改为纯文本，迁移前拒绝含孤立代理项或 NUL 字符的记录。[E: packages/durable/src/storage/sqlite/migrations.ts:120]
- `commit()` 接收批数组 `batches` 并在单个 `db.transaction()` 里依次校验、赋予 `seqFromNumber(next++)` 与落库；`close()` 等待在途 `admittedReads` 排空后再关 `db`。[E: packages/durable/src/storage/sqlite/storage.ts:161] [E: packages/durable/src/storage/sqlite/storage.ts:182] [E: packages/durable/src/storage/sqlite/storage.ts:624] [E: packages/durable/src/storage/sqlite/storage.ts:632]
- **Node 适配**（`src/storage/sqlite/node.ts`）：转发 `@earendil-works/chord/sqlite/node` 的 `openNodeSqliteDatabase()`（支持 `mode: "read-only"`、`walAutoCheckpointPages` 默认 `1_000`、`busyTimeoutMs` 默认 `5_000`；读写模式设置 `PRAGMA journal_mode = WAL`、`PRAGMA synchronous = NORMAL`，用 `SerialOperationQueue` 串行执行异步操作与 `BEGIN IMMEDIATE` 事务，关闭时 `PRAGMA wal_checkpoint(TRUNCATE)`）。[E: packages/durable/src/storage/sqlite/node.ts:15] [E: packages/chord/src/sqlite/node.ts:170] [E: packages/chord/src/sqlite/node.ts:192] [E: packages/chord/src/sqlite/node.ts:217] [E: packages/chord/src/sqlite/node.ts:218]
- **Cloudflare Durable Object 适配**（`src/storage/sqlite/cloudflare.ts`）：`openDurableObjectSqliteStorage(storage, options?)` 基于 `@earendil-works/chord/sqlite/cloudflare` 的 `DurableObjectSqliteDatabase`，同一 storage 对象共享操作队列。[E: packages/durable/src/storage/sqlite/cloudflare.ts:10]

### 5. `StoreStorage`（`src/storage/store/`）

- 建在 `@earendil-works/chord` 的 `Store` / `ChordStore` 之上，允许多个 owner（按 `owner` 名称隔离 claim）共享同一个 SQLite store（如 Pi Roam 会话 worker 共享 `store.sqlite`）。[E: packages/durable/src/storage/store/storage.ts:95] [E: packages/durable/src/storage/store/storage.ts:120]
- `StoreStorage.open(store, owner, context)` 执行 `applyStoreMigrations()`；其 records 存为该 owner 下的声明表，documents 复用 Chord store 的 documents 引擎，ID 来自 store 的统一 allocator，每次 `commit` 走 store 的 series commit 队列；`close()` 不关闭宿主拥有的 `store`。[E: packages/durable/src/storage/store/storage.ts:95] [E: packages/durable/src/storage/store/migrations.ts:21]

## Branded ID 铸造

`MemoryStorage`、`SqliteStorage`、`IndexedDbStorage` 的 `mintId()` 均在实例内存字段上自增并经 `idFromNumber<I>()` 铸造，commit 时才写回最大值；`JsonlStorage` 转调内部 `MemoryStorage`。[E: packages/durable/src/storage/memory.ts:458] [E: packages/durable/src/storage/sqlite/storage.ts:250] [E: packages/durable/src/storage/indexeddb.ts:503] 因此这些单文件后端均不支持多进程并发写同一个库；而 `StoreStorage` 通过 Chord `ChordStore` 的统一 allocator 协调同一 store 内的多个 owner。[E: packages/durable/src/storage/store/storage.ts:95]

## Conformance 与 Benchmark 入口

`@earendil-works/pi-durable/testing` 导出 `registerStorageConformance`、`createStorageConformance`、`createEnvConformance` 以及 `seedStorageBenchmark` / `STORAGE_READ_BENCHMARKS` / `STORAGE_WRITE_BENCHMARKS` / `STORAGE_MEMORY_SCALES`。[E: packages/durable/src/testing/index.ts:3] [E: packages/durable/src/testing/index.ts:4] [E: packages/durable/src/testing/index.ts:6] [E: packages/durable/src/testing/index.ts:13] [E: packages/durable/src/testing/index.ts:18]

内置测试分别对 `MemoryStorage`、`JsonlStorage`、`SqliteStorage` 注册同一套 conformance suite。[E: packages/durable/test/memory-storage.test.ts:9] [E: packages/durable/test/jsonl-storage.test.ts:130] [E: packages/durable/test/sqlite-storage.test.ts:126] npm scripts 提供 `bench:storage` 与 `bench:storage:memory`。[E: packages/durable/package.json:155] [E: packages/durable/package.json:156]

## gotcha

- 不要再把 `NodeSqliteDatabase` 的实现位置写成 `packages/durable/src/storage/sqlite/node.ts` 内部：它已下沉至 `@earendil-works/chord/sqlite/node`，`durable` 仅做薄包装与 re-export。[E: packages/durable/src/storage/sqlite/node.ts:15]
- SQLite schema **不再是 v1**：v2 加了 `sleeping` 状态，v3 将索引字符串列改为纯文本（若旧数据含孤立代理项或 NUL 会拒绝迁移）。[E: packages/durable/src/storage/sqlite/migrations.ts:92] [E: packages/durable/src/storage/sqlite/migrations.ts:120]
- `JsonlStorage` 新增 `readOnly: true`（只读打开不创建目录、不改磁盘），`commit()` 抛 `JsonlStorageReadOnlyError`。[E: packages/durable/src/storage/jsonl/storage.ts:102] [E: packages/durable/src/storage/jsonl/storage.ts:347]
- 产品 `pi-coding-agent` 会话文件仍是 `SessionManager` v3 JSONL，与 `JsonlStorage` 的 `main.jsonl` + sidecars 结构完全不同。[E: packages/coding-agent/src/core/session-manager.ts:41]

## 跨包边界

- Session 内核与 `Storage` 契约：[subsys.durable.runtime](runtime.md)。
- Harness 消费任意 `Storage`：[subsys.durable.harness](harness.md)。
- Chord 底座（SQLite facade、Node/Cloudflare adapter、`ChordStore`）：[subsys.chord.runtime](../chord/runtime.md)。
- Pi Roam 会话 worker 实际使用 `StoreStorage`：[subsys.roam.architecture](../roam/architecture.md)。
- 产品 JSONL：[subsys.coding-agent.session-manager](../coding-agent/session-manager.md)。

## Sources

- packages/durable/package.json
- packages/durable/README.md
- packages/durable/src/ids.ts
- packages/durable/src/storage/memory.ts
- packages/durable/src/storage/indexeddb.ts
- packages/durable/src/storage/jsonl/index.ts
- packages/durable/src/storage/jsonl/storage.ts
- packages/durable/src/storage/jsonl/node.ts
- packages/durable/src/storage/store/index.ts
- packages/durable/src/storage/store/storage.ts
- packages/durable/src/storage/store/migrations.ts
- packages/durable/src/storage/sqlite/index.ts
- packages/durable/src/storage/sqlite/storage.ts
- packages/durable/src/storage/sqlite/node.ts
- packages/durable/src/storage/sqlite/cloudflare.ts
- packages/durable/src/storage/sqlite/database.ts
- packages/durable/src/storage/sqlite/schema.ts
- packages/durable/src/storage/sqlite/migrations.ts
- packages/chord/src/sqlite/node.ts
- packages/durable/src/testing/index.ts
- packages/durable/src/testing/storage-conformance.ts
- packages/durable/src/testing/storage-benchmark.ts
- packages/durable/test/memory-storage.test.ts
- packages/durable/test/jsonl-storage.test.ts
- packages/durable/test/sqlite-storage.test.ts
- packages/durable/test/storage-runtime-boundary.test.ts
- packages/coding-agent/src/core/session-manager.ts

## 相关

- [subsys.durable.runtime](runtime.md) - `createSession` / document tokens / `ROOT_CONVERSATION_ID`。
- [subsys.durable.harness](harness.md) - Harness 把任一 `Storage` 作为持久化后端。
- [subsys.roam.architecture](../roam/architecture.md) - Pi Roam worker 使用 `StoreStorage`。
- [spine.layered-architecture](../../spine/layered-architecture.md) - 分层位置。
- [ref.package-index](../../reference/package-index.md) - workspace / exports。
- [subsys.coding-agent.session-manager](../coding-agent/session-manager.md) - 产品 JSONL `SessionManager` v3。
- [subsys.chord.runtime](../chord/runtime.md) - Chord `Context` / `ChordStore` / SQLite facade。
