---
id: persistence.database
title: 数据库、多运行时 SQLite、迁移、KV 与响应式 State
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/database/database.ts
  - packages/core/src/database/migration.ts
  - packages/core/src/database/migration.gen.ts
  - packages/core/src/database/schema.gen.ts
  - packages/core/src/database/schema.sql.ts
  - packages/core/src/database/path.ts
  - packages/core/src/database/batch.ts
  - packages/core/src/database/errors.ts
  - packages/core/src/database/storage-failure.ts
  - packages/core/src/database/sqlite.bun.ts
  - packages/core/src/database/sqlite.node.ts
  - packages/core/src/database/sqlite.workerd.ts
  - packages/core/src/database/drizzle/README.md
  - packages/core/src/database/drizzle/effect-sqlite/driver.ts
  - packages/core/src/database/drizzle/effect-sqlite/session.ts
  - packages/core/src/database/v1-migration.ts
  - packages/core/src/database/v1-migration.bun.ts
  - packages/core/src/database/v1-migration.noop.ts
  - packages/core/src/database/migration/20260805200742_import_legacy_credentials.ts
  - packages/core/src/database/migration/20261218030000_session_doorbell.ts
  - packages/core/src/database/migration/20261220221803_clear_env_secret.ts
  - packages/core/src/kv.ts
  - packages/core/src/kv/lease.ts
  - packages/core/src/kv/sql.ts
  - packages/core/src/shared-cache.ts
  - packages/core/src/state.ts
symbols:
  - Database.Service
  - Database.layer
  - Database.layerFromClient
  - Database.configured
  - Database.configuredClient
  - DatabaseMigration.apply
  - DatabaseMigration.applyOnly
  - DatabaseBatch.batches
  - DatabaseBatch.insertBatches
  - DatabaseErrors.isUniqueViolation
  - StorageFailure.message
  - EffectDrizzleSqlite.make
  - V1Migration.run
  - V1Migration.status
  - KV.Service
  - KV.scanAll
  - KV.prefixEnd
  - LeaderLease.make
  - SharedCache.Service
  - SharedCache.fingerprint
  - State.create
  - State.batch
  - State.shutdown
  - State.reconcile
  - State.changes
related:
  - ref.db-schema
  - peripheral.effect-sqlite
  - persistence.eventing
  - spine.v2-event-sourcing
  - persistence.project-instance-location
  - config.migration
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的持久化与状态基座以 `Database.Service`（内置 Drizzle ORM 的 Effect `SqlClient` 适配层 + Bun/Node/Cloudflare DO 三端 SQLite 驱动）为核心，配合 80 个 TypeScript 迁移、33 张表、`KV.Service`/`LeaderLease`、`SharedCache.Service` 与可重放响应式域状态原语 `State`。

## 能回答的问题

- `Database.Service` 如何在 Bun、Node 与 Cloudflare Durable Objects (`workerd`) 三种 SQLite 运行时之间切换驱动与事务模型？
- 全新数据库 bootstrap 与存量数据库迁移（含 `__drizzle_migrations` 种子化与 `foreignKeys: false`）分别走哪条路径？
- `DatabaseBatch`、`DatabaseErrors`、`StorageFailure` 与 `database/path.ts` 各自屏蔽了哪些跨运行时/跨平台差异？
- `KV.Service`、`LeaderLease` 与 `SharedCache.Service` 分别解决什么问题，边界与重试策略是什么？
- `State.create` 的懒重建、事务批处理（`State.batch`/`State.shutdown`）和失败隔离组（`State.group`）如何工作？

## 职责边界

- `Database.Service` 管理全局单一 SQLite 连接、文件权限加固（POSIX `0o600`）、PRAGMA 调优与迁移引导 [E: packages/core/src/database/database.ts:35]。表结构权威目录见 [ref.db-schema](../../reference/db-schema.md)，独立 Drizzle 适配包见 [peripheral.effect-sqlite](../peripheral/effect-sqlite.md)。
- `KV.Service` 与 `LeaderLease` 复用 `kv` 表提供通用 JSON 键值与数据库租约 [E: packages/core/src/kv.ts:59] [E: packages/core/src/kv/lease.ts:24]。
- `SharedCache.Service` 是进程内异步值缓存（不落库），用于跨 Location 合并并发请求与短时瞬断保留旧值 [E: packages/core/src/shared-cache.ts:36]。
- `State` 是纯内存的同步可重放编辑器状态容器，被 `Reference`、`WorktreeStrategies`、`LocationWatcherPolicy` 等 Location 域服务广泛使用 [E: packages/core/src/state.ts:11]。

## 关键文件

| 文件 | 职责 |
| --- | --- |
| `packages/core/src/database/database.ts` | `Database.Service`、`layer`、`layerFromClient`、`configured`、`configuredClient`、文件 `0o600` 权限与每文件初始化锁 |
| `packages/core/src/database/sqlite.{bun,node,workerd}.ts` | `#sqlite` 条件导入三端驱动与 `resultCode` 提取 |
| `packages/core/src/database/drizzle/effect-sqlite/{driver,session}.ts` | 运行时无关的 Drizzle Effect `SqlClient` 适配（含 `managesTransactionsNatively`） |
| `packages/core/src/database/migration.ts` / `migration.gen.ts` | 声明式/命令式迁移执行器；`migration.gen.ts` 汇总 80 个迁移（`m00`–`m79`） |
| `packages/core/src/database/schema.gen.ts` / `schema.sql.ts` | 新库一键建表快照（33 张表）与通用 `Timestamps` 列 |
| `packages/core/src/database/path.ts` | 跨 OS 绝对路径自定义 Drizzle 列（`absoluteColumn`、`directoryColumn`、`pathColumn`、`absoluteArrayColumn`） |
| `packages/core/src/database/{batch,errors,storage-failure}.ts` | 100 参数分批、唯一冲突判定与 SQLite 存储层错误可读化 |
| `packages/core/src/database/v1-migration.{ts,bun.ts,noop.ts}` | `#v1-migration` 条件导入；仅 Bun 运行时启用 V1→V2 会话数据迁移 |
| `packages/core/src/kv.ts` / `kv/sql.ts` / `kv/lease.ts` | `KV.Service`（分页前缀扫描）与基于 `kv` 表的 `LeaderLease` |
| `packages/core/src/shared-cache.ts` | 并发去重、指数退避重试、24h 闲置驱逐的内存缓存 |
| `packages/core/src/state.ts` | `State.create`、批通知、关闭语义与注册组故障隔离 |

## 数据模型与运行时拆分

### 1. 三端 SQLite 驱动（`#sqlite`）

`packages/core/package.json` 的 `imports.#sqlite` 将 `workerd`、`bun`、`node`/`default` 分别映射到对应驱动，同时导出 `sqliteLayer` 和 `resultCode`：

| 条件 | 模块 | 驱动 / 事务 | `resultCode` 提取 |
| --- | --- | --- | --- |
| `bun` | `database/sqlite.bun.ts` | `@effect/sql-sqlite-bun` | 读取 `SQLiteError.errno`（扩展码） [E: packages/core/src/database/sqlite.bun.ts:12] |
| `node`/`default` | `database/sqlite.node.ts` | `@effect/sql-sqlite-node` | Schema 匹配 `code: "ERR_SQLITE_ERROR"` 的 `errcode` [E: packages/core/src/database/sqlite.node.ts:12] |
| `workerd` | `database/sqlite.workerd.ts` | 封装 `DurableObjectStorage.sql`，设置 `transactionStatements: false`；`withTransaction` 映射为 `storage.transaction` 且拒绝嵌套事务 [E: packages/core/src/database/sqlite.workerd.ts:70] [E: packages/core/src/database/sqlite.workerd.ts:199] | 用正则匹配未文档化的错误消息后缀 `: (SQLITE_\w+)`（仅返回主错误码） [E: packages/core/src/database/sqlite.workerd.ts:231] `[U]` |

### 2. Effect Drizzle SQLite 适配层

`packages/core/src/database/drizzle/` 是维护在仓内的 Drizzle ORM Effect SQLite fork（原始复制的上游 revision 未知 [E: packages/core/src/database/drizzle/README.md:14] `[U]`），其核心设计是在通用 Effect `SqlClient` 上构建 `EffectSQLiteDatabase`，并用 `managesTransactionsNatively` 探测 `transactionStatements: false` 的客户端（即 Durable Object SQLite）以跳过 `BEGIN`/`COMMIT`/`SAVEPOINT` 与调优 PRAGMA [E: packages/core/src/database/drizzle/effect-sqlite/session.ts:30] [E: packages/core/src/database/database.ts:41]。

### 3. `Database.Service` 引导与权限

1. `Database.layer({ path })` 默认使用 `:memory:`；若为相对文件路径则解析到 `Global.Service.data` 下 [E: packages/core/src/database/database.ts:68]。
2. 非 Windows 平台在打开文件前调用 `restrictToOwner(file)`：缺失文件用同步 `openSync(..., "a", 0o600)` 抢先创建再关闭，避免并发 fiber 以宽松权限创建；随后对主库以及存在的 `-wal`/`-shm` 边车文件执行 `chmod 0o600` [E: packages/core/src/database/database.ts:86]。
3. 初始化锁按维度隔离：文件库按 `filename` 共享 `locks` Map 中的 `Semaphore`；`:memory:` 与 `layerFromClient` 每次构建新建独立信号量，防止 `workerd` 同 isolate 下多个 Durable Object 共享信号量导致跨对象 I/O 报错 [E: packages/core/src/database/database.ts:35] [E: packages/core/src/database/database.ts:57] [E: packages/core/src/database/database.ts:107]。
4. 非原生事务运行时依次设置 `WAL`、`synchronous = NORMAL`、`busy_timeout = 5000`、`cache_size = -64000` 与 `foreign_keys = ON` [E: packages/core/src/database/database.ts:41]。
5. 仅在打开用户文件库时传入 `legacyCredentials = true`，内存库和注入 `SqlClient` 的 `layerFromClient` 不会误导入用户的 `auth.json` [E: packages/core/src/database/database.ts:35] [E: packages/core/src/database/database.ts:71]。

## 迁移引擎（`DatabaseMigration`）

- `DatabaseMigration.apply` 先查询非 `sqlite_%` 且不以下划线 `_` 开头的用户表（保留下划线前缀给嵌入方自有表） [E: packages/core/src/database/migration.ts:45]。
- 若存在 `session` 或 `session_v2` 表，走增量路径 `applyOnly(db, migrations)`；若库非空但没有 session 表则 `Effect.die`；否则为空库快速路径：单事务执行 `schema.gen.ts` 快照建表（33 张表），在 `legacyCredentials` 为真时运行 `20260805200742_import_legacy_credentials`（读取 `<global.data>/auth.json` 写入 `credential` 与 `kv["wellknown:sources"]`），再创建 `migration` 表并一次性写入全部 80 条迁移记录 [E: packages/core/src/database/migration.ts:48] [E: packages/core/src/database/migration/20260805200742_import_legacy_credentials.ts:34]。
- `applyOnly` 兼容早期安装遗留的 `__drizzle_migrations` 表：若 `migration` 表为空则按 `name` 列或 `created_at` 时间戳前缀回填种子记录 [E: packages/core/src/database/migration.ts:90]。
- 每条迁移支持声明式 `statements` 或命令式 `up(tx)`；若 `foreignKeys === false`，普通 SQLite 在事务外切换 `PRAGMA foreign_keys = OFF/ON`，而 DO SQLite 在事务内改用 `PRAGMA defer_foreign_keys = ON`（注：`defer_foreign_keys` 不抑制级联删除） [E: packages/core/src/database/migration.ts:139]。
- 近期代表迁移（`m00`–`m79`，共 80 条）：`20261218030000_session_doorbell.ts` 为 `session_v2` 增加 `doorbell` 列与部分索引；`20261220221803_clear_env_secret.ts` 为降级兼容保留 `env_secret` 表并清空明文数据 [E: packages/core/src/database/migration/20261218030000_session_doorbell.ts:4] [E: packages/core/src/database/migration/20261220221803_clear_env_secret.ts:5]。
- `V1Migration`（`#v1-migration`）：仅在 Bun 条件下指向 `database/v1-migration.bun.ts`，Node/workerd 均为无操作 `v1-migration.noop.ts`。`V1Migration.run` 在 `KV` key `migration.v1-v2` 跟踪进度，分批删除旧 `event` 表（每批 1,000 行）并把遗留 V1 会话转为 2.x 消息/事件 [E: packages/core/src/database/v1-migration.bun.ts:219] [E: packages/core/src/database/v1-migration.bun.ts:541]。

### 表族概览（`schema.gen.ts` 共 33 张表）

- **账户与凭据**：`account_state`、`account`、`control_account`、`credential`、`env_secret`（已清空保留）。
- **项目与工作区**：`project`、`project_directory`（已弃用，由 `worktree` 替代）、`worktree`、`workspace`、`space`、`machine`、`permission`。
- **事件与通用状态**：`event_sequence`、`event`、`kv`、`job`、`artifact`、`automation`。
- **会话与内容**：`session_v2`、`session_inbox`、`session_message`、`session_part`、`session_asset`。
- **指令与 Blob**：`instruction_blob`、`instruction_entry`、`instruction_state`、`blob`、`blob_ref`、`blob_v2`、`blob_ref_v2`。
- **Codemode REPL**：`codemode_repl_session`、`codemode_repl_blob`、`codemode_repl_blob_ref`。

## 跨平台与故障辅助

- **`database/path.ts`**：`absoluteColumn`、`directoryColumn`、`pathColumn` 与 `absoluteArrayColumn` 在 Windows 上以正斜杠落盘、读出时恢复反斜杠，并保留 POSIX 与盘符/UNC 路径校验以支持跨 OS 迁移；`directoryColumn` 额外允许历史空字符串 [E: packages/core/src/database/path.ts:6]。
- **`database/batch.ts`**：DO SQLite 单语句最多绑定 100 参数（`MaxBoundParameters = 100`），`batches` 与 `insertBatches` 让所有运行时统一按表列数分批写入 [E: packages/core/src/database/batch.ts:6]。
- **`database/errors.ts`**：`isUniqueViolation` 同时识别 Effect `UniqueViolation` 标签及 DO SQLite 抛出的 `SQLITE_CONSTRAINT_UNIQUE` / `UNIQUE constraint failed` 文本 [E: packages/core/src/database/errors.ts:11]。
- **`database/storage-failure.ts`**：通过 `resultCode(cause) & 0xff` 提取主错误码，将 `BUSY`(5)、`LOCKED`(6)、`READONLY`(8)、`IOERR`(10)、`CORRUPT`(11)、`FULL`(13)、`CANTOPEN`(14)、`NOTADB`(26) 翻译为面向用户的 `"Storage ..."` 消息 [E: packages/core/src/database/storage-failure.ts:11]。

## KV、租约、SharedCache 与 State

### `KV.Service` 与 `LeaderLease`

- `kv` 表以 `key` 为主键、JSON `value` 与 `Timestamps` 为列 [E: packages/core/src/kv/sql.ts:5]。
- `KV.Service` 提供 `get`（单行 JSON 解析失败仅记 warning 并返回 `onInvalid`，不拖垮整表）、`set`（`onConflictDoUpdate`）、`remove` 与 `scan`（limit 钳制在 1..1000，默认 100，基于 `prefixEnd` 对 Unicode 码点加一构造上界 `[prefix, end)` 并用 `limit + 1` 计算 `next` 游标） [E: packages/core/src/kv.ts:51]。
- `LeaderLease.make` 利用单条 `INSERT ... ON CONFLICT DO UPDATE ... WHERE owner = self OR until <= now ... RETURNING key` 实现无锁原子抢占/续租；`release` 仅在 `owner` 匹配时删除 [E: packages/core/src/kv/lease.ts:24]。

### `SharedCache.Service`

- 进程级服务（`@opencode/SharedCache`），默认新鲜度 `10 minutes`；同一 `key` 的并发请求复用同一 `Fiber`，避免重复加载 [E: packages/core/src/shared-cache.ts:9] [E: packages/core/src/shared-cache.ts:99]。
- 瞬态失败（超时、传输错误或 HTTP `408`/`429`/`500`/`502`/`503`/`504`）按指数退避 `1 second` 重试最多 3 次；符合 `keep(error)` 时保留上一成功值（默认全保留），但中断和 defect 绝不缓存 [E: packages/core/src/shared-cache.ts:45] [E: packages/core/src/shared-cache.ts:69]。
- 超过 24 小时（或 2 倍 `interval` 中较长者）无人访问的条目会在下次 `get` 时被清理；密钥应先经 `SharedCache.fingerprint`（SHA-256 前 16 位）处理再拼入缓存键 [E: packages/core/src/shared-cache.ts:42] [E: packages/core/src/shared-cache.ts:59] [E: packages/core/src/shared-cache.ts:90]。

### `State`

- `State.create({ name, initial, editor, notify })` 维护有序的 scoped `transform` 集合；`get()` 仅在 `dirty` 为真时从 `initial()` 同步重放全部 transform，并在每次重建时产生新对象供调用方安全持有 [E: packages/core/src/state.ts:176]。
- `State.group(report)` 把一个插件的多域注册绑定到同一组；任意 transform 抛错时同步摘除该组所有注册并上报刷新，避免单个故障插件阻断重建循环，而未分组异常仍向上抛出 [E: packages/core/src/state.ts:58] [E: packages/core/src/state.ts:196]。
- `State.batch` 在当前 Fiber 的 `CurrentBatch` 引用内合并多个 `notify`（每个 State 最多触发一次）；`State.shutdown` 把变动过的 State 永久置为 `closed` 且不再触发任何通知 [E: packages/core/src/state.ts:87] [E: packages/core/src/state.ts:223]。
- `State.changes(project, notify)` 通过 JSON 序列化投影跳过无变化通知（首次始终执行）；`State.reconcile` 在 owning layer 的 `FiberSet` 中运行并等待对账，在根 Scope 关闭导致的中断时静默退出 [E: packages/core/src/state.ts:117]。

## Gotchas

- `DatabaseMigration.applyOnly` 的注释明确警示：运行时 `SessionSearchIndex` 在 `session_v2`/`session_message`/`session_part` 上挂有迁移外的 `session_search*` 触发器和视图，任何重建/重命名这些表或删改索引列的迁移都必须先删掉它们 [E: packages/core/src/database/migration.ts:82]。
- `SharedCache.get` 刻意先 `Effect.yieldNow` 再执行加载，确保 `entry.loading` 写入发生在同步完成的加载清除它之前 [E: packages/core/src/shared-cache.ts:101]。
- `State.create` 的 `version` 在每次 `invalidate()` 时递增；如果某个 transform 内触发嵌套读取导致其他组被禁用，外层重建循环会检测到 `version !== started` 并立即从干净副本重启 [E: packages/core/src/state.ts:205]。

## Sources

- `packages/core/src/database/database.ts`
- `packages/core/src/database/migration.ts`
- `packages/core/src/database/migration.gen.ts`
- `packages/core/src/database/schema.gen.ts`
- `packages/core/src/database/schema.sql.ts`
- `packages/core/src/database/path.ts`
- `packages/core/src/database/batch.ts`
- `packages/core/src/database/errors.ts`
- `packages/core/src/database/storage-failure.ts`
- `packages/core/src/database/sqlite.bun.ts`
- `packages/core/src/database/sqlite.node.ts`
- `packages/core/src/database/sqlite.workerd.ts`
- `packages/core/src/database/drizzle/README.md`
- `packages/core/src/database/drizzle/effect-sqlite/driver.ts`
- `packages/core/src/database/drizzle/effect-sqlite/session.ts`
- `packages/core/src/database/v1-migration.ts`
- `packages/core/src/database/v1-migration.bun.ts`
- `packages/core/src/database/v1-migration.noop.ts`
- `packages/core/src/database/migration/20260805200742_import_legacy_credentials.ts`
- `packages/core/src/database/migration/20261218030000_session_doorbell.ts`
- `packages/core/src/database/migration/20261220221803_clear_env_secret.ts`
- `packages/core/src/kv.ts`
- `packages/core/src/kv/lease.ts`
- `packages/core/src/kv/sql.ts`
- `packages/core/src/shared-cache.ts`
- `packages/core/src/state.ts`
- `packages/core/package.json`

## 相关

- [ref.db-schema](../../reference/db-schema.md)
- [peripheral.effect-sqlite](../peripheral/effect-sqlite.md)
- [persistence.eventing](./eventing.md)
- [spine.v2-event-sourcing](../../spine/v2-event-sourcing.md)
- [persistence.project-instance-location](./project-instance-location.md)
- [config.migration](../../surface/config/migration.md)
