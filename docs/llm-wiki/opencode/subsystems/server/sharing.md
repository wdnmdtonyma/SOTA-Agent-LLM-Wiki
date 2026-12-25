---
id: server.sharing
title: Space 状态同步存储（原 Sharing 节点演进）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/space.ts
  - packages/core/src/space/sql.ts
  - packages/server/src/space-store.ts
  - packages/protocol/src/groups/space.ts
symbols:
  - SpaceRows
  - SpaceTable
  - SpaceStore
  - SpaceEndpoints
  - TombstoneLimit
  - BatchSize
  - PurgeInterval
related:
  - persistence.database
  - persistence.eventing
  - server.http-server
  - server-api.v2-routes-ext
  - ref.db-schema
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `server.sharing` 对应模块已演进为面向客户端状态同步的 **Space** 存储系统（`SpaceRows` + `SpaceTable` + `SpaceStore` + `SpaceEndpoints`）：它在 SQLite `space` 表中维护按 `space` 独立单调递增 `revision` 的键值与墓碑（tombstone），支持 `epoch` 纪元校验、分页快照/增量同步（`sync`），以及与 `/api/event` 流无缝衔接的零丢失追平订阅（`subscribe`）。

## 能回答的问题

- `space` 表为何使用空字符串 `Meta = ""` 存储 `epoch` 与各 space 的 `floor:<space>`？
- 墓碑清理（`TombstoneLimit = 10_000` / `PurgeInterval = 64`）如何在不复用 `revision` 的前提下防止增量游标静默漏删？
- `SpaceRows.read()` 如何用单条 SQL `WITH meta AS MATERIALIZED` 保证分页快照与增量判定来自同一数据库快照？
- `SpaceStore.subscribe()` 如何借助 `pending` 缓冲队列实现“追平历史 + 实时推送”不丢不重？
- 数据库从备份恢复后为什么必须调用 `POST /api/experimental/space/reset`？

## 职责边界

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/space/sql.ts` | SQLite `space` 表及三个覆盖索引（含部分索引） | `SpaceTable` |
| `packages/core/src/space.ts` | 纯 SQL 操作层：原子递增修订号、写入/删除、墓碑清理、快照/增量读、`epoch` 管理 | `SpaceRows`（`set`, `remove`, `write`, `purge`, `floor`, `head`, `read`, `epoch`, `resetEpoch`, `TombstoneLimit`） |
| `packages/server/src/space-store.ts` | Global 服务：按 space 有序加锁、广播监听与 EventFeed 流挂载/追平 | `SpaceStore.Service`, `BatchSize`, `PurgeInterval`, `extension`, `node` |
| `packages/protocol/src/groups/space.ts` | `server.experimental` 组内 5 个实验路由 | `SpaceEndpoints`（`write`, `sync`, `subscribe`, `unsubscribe`, `reset`） |

## 数据模型

### 1. SQLite `space` 表（`packages/core/src/space/sql.ts`）

- 列：`space`（主键列 1）、`key`（主键列 2）、`value`（可空文本，`null` 表示墓碑）、`revision`（整型）[E: packages/core/src/space/sql.ts:10-18]。
- 索引：
  - `space_revision_idx(space, revision)`：增量读取范围扫描 [E: packages/core/src/space/sql.ts:20]。
  - `space_live_idx(space, revision) WHERE value IS NOT NULL`：快照读取仅扫存活行 [E: packages/core/src/space/sql.ts:21-23]。
  - `space_tombstone_idx(space, revision, value) WHERE value IS NULL`：墓碑计数与清理只读索引 [E: packages/core/src/space/sql.ts:25-27]。
- 保留元数据行：客户端 `space` 名至少 1 字符，因此空串 `Meta = ""` 存放 `epoch`（UUID）和各 space 的 `floor:<space>`（已被清理掉的最高墓碑修订号，默认 0），其 `revision` 固定为 `0` [E: packages/core/src/space.ts:14-15] [E: packages/core/src/space.ts:107-111] [E: packages/core/src/space.ts:211-215]。

### 2. 游标格式与批量常量

- 游标格式：`<epoch>.<revision>`，或快照分页进行中的 `<epoch>.<revision>.<head>`；任何 `epoch` 不匹配或格式非法的游标一律视为不可用并退回快照 [E: packages/server/src/space-store.ts:339-344]。
- `SpaceRows.TombstoneLimit = 10_000`（每个 space 清理后保留最新 10,000 个墓碑，确保最高 `revision` 绝不被重发）[E: packages/core/src/space.ts:83-92]。
- `SpaceStore.BatchSize = 500`（单次 `sync` 或 `subscribe` 跨所有请求 space 共享 500 行总预算）[E: packages/server/src/space-store.ts:13]。
- `SpaceStore.PurgeInterval = 64`（每累计 64 次产生墓碑的删除才触发一次 `purge`；重启后缺失计数则在下一次删除立即检查）[E: packages/server/src/space-store.ts:16] [E: packages/server/src/space-store.ts:84-93]。

### 3. HTTP 端点（`SpaceEndpoints`）

| 端点 | 方法与路径 | 说明 |
|---|---|---|
| `space.write` | `POST /api/experimental/space/write` | 单事务提交 1–1024 条变更（值总计 ≤ 1 MiB UTF-8），返回各 space 写入后 `revision` 与 `cursor` [E: packages/protocol/src/groups/space.ts:17-36] |
| `space.sync` | `POST /api/experimental/space/sync` | 同步 1–100 个去重 space，共享 500 行预算，返回 `delta` 或 `snapshot` 页 [E: packages/protocol/src/groups/space.ts:39-57] |
| `space.subscribe` | `POST /api/experimental/space/subscribe` | 将 1–100 个 space 绑定到已有 `/api/event` 的 `stream` ID，先追平再推实时事件 [E: packages/protocol/src/groups/space.ts:60-74] |
| `space.unsubscribe` | `POST /api/experimental/space/unsubscribe` | 停止向指定流发送对应 space 变更（含正在进行的追平）[E: packages/protocol/src/groups/space.ts:77-87] |
| `space.reset` | `POST /api/experimental/space/reset` | 替换数据库 `epoch` 使所有旧游标失效 [E: packages/protocol/src/groups/space.ts:88-96] |

## 控制流

### 1. 写入与有序通知（`SpaceStore.write`）

1. 将涉及的 `space` 集合去重排序后依次获取 `KeyedMutex`（按统一顺序加锁防止跨 space 死锁），整个过程包裹 `Effect.uninterruptible` 确保已提交变更一定送达监听器 [E: packages/server/src/space-store.ts:183-187]。
2. `SpaceRows.write()` 在单 SQLite 事务内按请求顺序逐条执行：非空值经 `coalesce(max(revision), 0) + 1` upsert；`null` 仅对当前非空行写入墓碑（删除不存在的键不产生变更也不递增 `revision`）；同一键写两次各自取得修订号并保留最后值 [E: packages/core/src/space.ts:19-77]。
3. 提交后按 `PurgeInterval` 触发 `SpaceRows.purge()`（清理失败仅记 warning 不阻断通知）[E: packages/server/src/space-store.ts:190-194]。
4. **不经过 `Bus`**（因此插件不可见）：逐条构造 `experimental.space.updated` / `experimental.space.deleted`，先回调 `listen()` 监听器，再经 `deliver()` 送入所有已挂载的 EventFeed 流 [E: packages/server/src/space-store.ts:63] [E: packages/server/src/space-store.ts:196-201]。

### 2. 单语句快照/增量读（`SpaceRows.read`）

`WITH meta AS MATERIALIZED (...)` 在单条 SQLite 查询中同时算出 `head` 与 `continued` [E: packages/core/src/space.ts:154-204]：
- 对 `delta`：`continued` 为真当且仅当 `head >= since` 且 `floor(space) <= since`；若为假且 `snapshot: true`，则改走 `live(0, head)` 分支返回全量快照。
- 对 `snapshot`：若指定 `until` 且 `head >= until` 则继续读 `(since, until]` 范围，否则从 `0` 重扫到当前 `head`。
- 在 `SpaceStore.page()` 中，最后一页快照若发现 `read.head > until`（翻页期间发生过新写入），会在 `next` 返回 `<epoch>.<until>` 引导客户端紧接着做一次增量补齐 [E: packages/server/src/space-store.ts:144-154]。

### 3. 实时流订阅与零丢失追平（`SpaceStore.subscribe`）

1. `/api/event` 开启时通过 `SpaceStore.extension` 调用 `attach(streamID, send)`，作用域关闭自动摘除 [E: packages/server/src/space-store.ts:225-228] [E: packages/server/src/space-store.ts:294-296]。
2. `subscribe()` 先为每个请求 space 放入带 `pending: []` 的 `Subscription` 占位（覆盖同流同 space 的旧订阅），此后 `write()` 到达的变更暂存在 `pending` 中 [E: packages/server/src/space-store.ts:103-108] [E: packages/server/src/space-store.ts:233-238]。
3. `catchUp()` 读取增量（若游标非法、带快照 `head` 或变更数超出剩余 `BatchSize = 500` 预算，则改发 `experimental.space.resync`）[E: packages/server/src/space-store.ts:160-179]。
4. 写完追平事件后，循环排空 `pending` 中 `revision > covered` 的事件，最后置 `pending = undefined` 切回直通转发；若中途被新的 `subscribe()` 替换或异常中断，立即停发并清理未完成占位 [E: packages/server/src/space-store.ts:241-267]。

## 设计动机与权衡

- **与服务器 `kv` 表及 `Bus` 隔离**：客户端自定义状态独立存放在 `space` 表且绕过 `Bus`，避免客户端高频同步干扰插件或污染内部事件日志 [E: packages/core/src/space/sql.ts:10-16] [E: packages/server/src/space-store.ts:63]。
- **保留最新墓碑 + `floor` 水位线**：既能向断线客户端精确传播删除，又防止墓碑无限增长，同时在游标落后过久时确定性地回退为快照 [E: packages/core/src/space.ts:83-125]。
- **`resetEpoch` 防备份回滚静默分叉**：从旧备份恢复数据库会带回老 `epoch`，调用 `space.reset` 换发新 UUID 强制所有客户端重新做快照同步 [E: packages/core/src/space.ts:232-239] [E: packages/protocol/src/groups/space.ts:94-95]。

## Gotchas

- `space.write` 返回的 `spaces` 顺序按请求中各 `space` **首次出现**的顺序，并非字母序 [E: packages/core/src/space.ts:68-75]。
- `SpaceStore.write()` 中的 `listeners` 是同步等待完成的，慢监听器会持锁阻塞该 space 的后续写入 [E: packages/server/src/space-store.ts:198-200]。
- `SpaceStore` 读取持久化 `epoch` 失败时会退化为内存临时 UUID，确保安全但重启后客户端会被迫重新拉取快照 [E: packages/server/src/space-store.ts:71-75]。
- `SpaceEndpoints` 定义中 `space.write` 的 `1 MiB` 总值限制注释在 OpenAPI 描述里，由 schema 层校验 [E: packages/protocol/src/groups/space.ts:35]。

## Sources

- `packages/core/src/space.ts`
- `packages/core/src/space/sql.ts`
- `packages/server/src/space-store.ts`
- `packages/protocol/src/groups/space.ts`

## 相关

- [Database](../persistence/database.md)
- [Eventing](../persistence/eventing.md)
- [HTTP Server](http-server.md)
- [v2 扩展路由表](../../surface/server-api/v2-routes-ext.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [事件目录](../../reference/events.md)
