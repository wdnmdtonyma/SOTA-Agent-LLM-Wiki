---
id: persistence.eventing
title: 事件总线、耐久日志与跨端流分发（Bus / EventFeed / SharedEvents）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/bus.ts
  - packages/core/src/event/sql.ts
  - packages/core/src/event-logger.ts
  - packages/schema/src/event.ts
  - packages/server/src/event-feed.ts
  - packages/server/src/handlers/event.ts
  - packages/client/src/shared-events.ts
symbols:
  - Bus.Service
  - Bus.configured
  - Bus.latestSequence
  - Bus.reserveSequence
  - Bus.publish
  - Bus.publishAll
  - Bus.subscribe
  - Bus.log
  - Bus.project
  - Bus.replay
  - EventSequenceTable
  - EventTable
  - Event.durable
  - Event.ephemeral
  - EventLogger.node
  - EventFeed.Service
  - EventFeed.make
  - EventFeed.layer
  - EventFeed.frame
  - EventHandler
  - SharedEvents.make
related:
  - spine.v2-event-sourcing
  - ref.events
  - persistence.database
  - server-api.overview
  - server-api.v2-routes
  - sdk.overview
  - persistence.project-instance-location
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的事件基础设施由三段串联构成：核心层 `Bus.Service`（按聚合根串行化的耐久事件提交、可选保留、回放/尾随流与 Location 路由）、服务端 `EventFeed.Service`（SSE 编码、每订阅者 4,096 缓冲与扩展注入）以及客户端 `SharedEvents.make`（单连接多路复用与 `server.connected` 透传）。

## 能回答的问题

- `Event.durable` 和 `Event.ephemeral` 定义的事件在 `Bus.publish` 中有什么执行差异？
- `Bus.latestSequence` 为何要同时查看 `event_sequence`、`event`、`session_message` 与 `session_inbox` 四张表？
- `Bus` 的 `persist` 选项默认是 `false`，那么事件序列、投影器和 `commit` 钩子是如何协同保证原子性的？
- `Bus.subscribe` 如何按 Location 过滤事件，并在 `session.moved` 时同时通知旧/新位置？
- `EventFeed` 与 `SharedEvents` 在连接建立、心跳、背压溢出（4,096）和事件过滤上各自怎么处理？

## 职责边界

- `Bus.Service`（`@opencode/Bus`）是全局单例服务，统一取代早期分散的全球总线与桥接层 [E: packages/core/src/bus.ts:207]。事件清单见 [ref.events](../../reference/events.md)，事件溯源主线见 [spine.v2-event-sourcing](../../spine/v2-event-sourcing.md)。
- `EventLogger.node` 是轻量的全局监听器，仅记录 `agent.updated`、`provider.updated`、`model.updated`、`command.updated`、`config.updated` 五类事件日志 [E: packages/core/src/event-logger.ts:7]。
- `EventFeed.Service` 仅存在于服务端包 `packages/server/`，把公开的 `OpenCodeEvent` 编码为 SSE 帧 `data: <json>\n\n` 并支持非总线扩展流 [E: packages/server/src/event-feed.ts:34] [E: packages/server/src/event-feed.ts:69]。
- `SharedEvents.make` 位于 `packages/client/`，被 Effect 与 Promise 两套客户端用来共享单条事件订阅连接 [E: packages/client/src/effect/client.ts:35] [E: packages/client/src/promise/client.ts:12]。

## 数据模型

### 1. 事件定义（`packages/schema/src/event.ts`）

- `Event.ID` 带 `evt_` 前缀（`ascending()` 生成）；`Seq` 为非负整数品牌类型；`Version` 为 `>= 1` 整数品牌类型 [E: packages/schema/src/event.ts:9]。
- `Event.durable({ type, durable: { version, aggregate }, schema })` 产出带 `durability: "durable"` 与 `{ aggregateID, seq, version }` 信封的 Schema；`Event.ephemeral` 产出无 `durable` 信封的瞬态事件 [E: packages/schema/src/event.ts:90]。

### 2. SQLite 表（`packages/core/src/event/sql.ts`）

| 表 | 关键列 | 索引 / 约束 |
| --- | --- | --- |
| `event_sequence` | `aggregate_id`（PK）、`seq`、`owner_id` | 维护每个聚合的最新序列号与归属者 [E: packages/core/src/event/sql.ts:4] |
| `event` | `id`（PK）、`aggregate_id`（FK cascade）、`seq`、`created`、`type`、`data`（JSON） | 唯一索引 `(aggregate_id, seq)`；查询索引 `(aggregate_id, type, seq)` [E: packages/core/src/event/sql.ts:10] |

`Bus.configured({ persist })` 默认 `persist = false`：此时仍推进 `event_sequence` 并在事务内运行投影器与 `commit` 钩子，但不把事件正文写入 `event` 表；开启 `persist` 时才落库用于历史回放与 `replay` 幂等比对 [E: packages/core/src/bus.ts:210] [E: packages/core/src/bus.ts:238] [E: packages/core/src/bus.ts:440]。

## `Bus.Service` 控制流

### 1. 耐久提交（`publish` / `publishAll` → `commitDurableEvents`）

1. `publishAll` 要求整批事件属于**同一个 `aggregateID`**，否则直接 `die(InvalidDurableEventError)`；非耐久事件若携带 `commit` 钩子也会 `die` [E: packages/core/src/bus.ts:501] [E: packages/core/src/bus.ts:518]。
2. 使用 `KeyedMutex` 按 `aggregateID` 串行化提交，随后进入 `Effect.uninterruptible` 与 `db.transaction(..., { behavior: "immediate" })` [E: packages/core/src/bus.ts:347] [E: packages/core/src/bus.ts:471] [E: packages/core/src/bus.ts:506]。
3. `latestSequence(db, aggregateID)` 对普通聚合只查 `event_sequence`；对 `SessionID` 则在单条 SQL 中取 `event_sequence.seq`、`max(event.seq)`、`max(session_message.seq)` 与 `max(session_inbox.enqueued_seq)` 的最大值，防止缺失或回退的游标复用投影仍在占用的序号 [E: packages/core/src/bus.ts:34]。
4. `prepareRoutes` 预先计算会话事件对应的 Location 路由快照（`session.created` 记录新 owner；`session.moved` 返回 `[old, new]` 两个位置；`session.forked` 沿用父位置；`session.deleted` 清理缓存），但**仅在事务提交成功后**才调用 `route()` 更新内存 `sessions` Map 与 `WeakMap` 路由表，避免回滚污染路由 [E: packages/core/src/bus.ts:256] [E: packages/core/src/bus.ts:488]。
5. 对批内每条事件依次执行：在 `persist` 模式下检查 `event.id` 重复；调用按 `${type}@v${version}`（`versionedType`）注册的同步事务内 `projectors`；调用调用方传入的局部 `commit(seq)` 钩子（失败即回滚整笔事务且不通知订阅者）；最后推进 `event_sequence` 并可选插入 `event` 行 [E: packages/core/src/bus.ts:415] [E: packages/core/src/bus.ts:857]。
6. 提交完成后唤醒该 `aggregateID` 的 `pubsub.durable` sliding(1) 信号，并按顺序通知 `listeners`（隔离非中断错误）、`pubsub.live`（先于 typed，确保实时订阅者先于可能触发后续发布的 typed 订阅者看到本事件）和 `pubsub.typed` [E: packages/core/src/bus.ts:475] [E: packages/core/src/bus.ts:561]。

### 2. 重放与尾随（`replay` / `log`）

- `replay(event, { publish, ownerID, strictOwner })` 通过 `Durable.get(event.type)` 解析事件定义并用 `SessionLegacy.event` 升级历史载荷；在 `seq <= latest` 且 `persist` 开启时做严格深比较幂等校验（不一致即 `die`），校验 `ownerID`（`strictOwner` 拒绝跨 owner 写入）并要求 `firstSeq === latest + 1` [E: packages/core/src/bus.ts:100] [E: packages/core/src/bus.ts:363] [E: packages/core/src/bus.ts:625]。
- `log({ aggregateID, after, follow })` 默认按 `logReadPageSize = 512` 分页读取 `event` 表；当 `follow: true` 时**先订阅 `pubsub.durable` 唤醒通道再抓 `latestSequence` 水位线**，使回放期间提交的新事件要么落在回放区间内、要么在 `log.synced` 标记之后由 `live` 流继续拉取，绝不漏读 [E: packages/core/src/bus.ts:246] [E: packages/core/src/bus.ts:801]。遇到本地清单不认识的耐久事件类型时跳过载荷但保留原始 `rows.at(-1).seq` 游标继续前进 [E: packages/core/src/bus.ts:766]。

### 3. 实时订阅与 Location 过滤（`subscribe`）

- `subscribe()` 返回 `pubsub.live`；传入单个定义或定义数组时为本次订阅创建独立无界 `PubSub` 并挂到所有请求的 `type` 下，保证跨事件类型的发布顺序不乱 [E: packages/core/src/bus.ts:707]。
- 若当前 Fiber 存在 `Location.Service`，`local()` 包装器只放行 `routes.get(event)` 命中该 Location 的事件，或无 `location` 的全局事件（以及 `event.location` 匹配的事件） [E: packages/core/src/bus.ts:671]。

## 服务端 `EventFeed` 与客户端 `SharedEvents`

- **`EventFeed.make`**：向 `Bus.listen` 注册发布器，仅转发通过 `isOpenCodeEvent` 检查的公开事件，并以每订阅者 `Queue.dropping(4_096)` 缓存在 `subscribers` Map 中（可选按 `types` 集合过滤）；队列满时立即移除该订阅者并以 `EventFeed.SubscriberOverflow` 失败，避免慢客户端拖垮总线 [E: packages/server/src/event-feed.ts:8] [E: packages/server/src/event-feed.ts:66] [E: packages/server/src/event-feed.ts:97]。
- **`EventFeed.Extension`**：允许总线外来源（例如 `handlers.ts` 装配的 `SpaceStore.extension`）按 `stream` UUID 直推事件，扩展编码失败或 `open` 失败都仅影响该扩展自身 [E: packages/server/src/event-feed.ts:34] [E: packages/server/src/event-feed.ts:106] [E: packages/server/src/handlers.ts:64]。
- **`EventHandler`**：`event.subscribe` 返回 `text/event-stream`，首帧立即发送 `server.connected`（携带 `stream` ID），并合并每 15 秒一次的 `: heartbeat\n\n` 心跳帧（`haltStrategy: "left"`），响应头禁用缓存与代理缓冲 [E: packages/server/src/handlers/event.ts:8]。
- **`SharedEvents.make`**：在客户端把多组 `subscribe({ types, signal, onActivity })` 复用到**单条**底层异步流上；缓存最新的 `server.connected` 帧并在新订阅者加入时立即回放，且即使订阅者传了 `types` 过滤也始终放行 `server.connected` 以便重连后触发状态重同步；每订阅者同样设 4,096 条队列上限，超限报异常 [E: packages/client/src/shared-events.ts:32] [E: packages/client/src/shared-events.ts:69]。最后一个订阅者退出或 abort 时立即中止底层连接 [E: packages/client/src/shared-events.ts:85]。

## Gotchas

- `Bus.configured` 内部采用延迟 `import("./location.js")` 和 `import("./session/sql.js")`，以打破 `bus → location → project → bus` 的循环依赖与 TDZ 问题 [E: packages/core/src/bus.ts:227]。
- `EventFeed.publish` 在首个需要编码的订阅者处惰性序列化一次 `render(event)`，但如果序列化本身抛错（`EncodingError`），会清空并失败**所有**当前订阅者队列 [E: packages/server/src/event-feed.ts:56]。
- `Bus.subscribe()` 的 `pubsub.live` 是易失频道，断线不补发；需要可靠性必须与 `Bus.log`（或客户端收到 `server.connected` 后重拉状态）配合 [E: packages/core/src/bus.ts:154]。

## Sources

- `packages/core/src/bus.ts`
- `packages/core/src/event/sql.ts`
- `packages/core/src/event-logger.ts`
- `packages/schema/src/event.ts`
- `packages/server/src/event-feed.ts`
- `packages/server/src/handlers/event.ts`
- `packages/server/src/handlers.ts`
- `packages/client/src/shared-events.ts`
- `packages/client/src/effect/client.ts`
- `packages/client/src/promise/client.ts`

## 相关

- [spine.v2-event-sourcing](../../spine/v2-event-sourcing.md)
- [ref.events](../../reference/events.md)
- [persistence.database](./database.md)
- [server-api.overview](../../surface/server-api/overview.md)
- [server-api.v2-routes](../../surface/server-api/v2-routes.md)
- [sdk.overview](../../surface/sdk/overview.md)
- [persistence.project-instance-location](./project-instance-location.md)
