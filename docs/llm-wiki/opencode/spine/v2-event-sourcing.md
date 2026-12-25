---
id: spine.v2-event-sourcing
title: 耐久事件提交、SessionProjector 与单编码 EventFeed
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/bus.ts
  - packages/core/src/event/sql.ts
  - packages/core/src/session/projector.ts
  - packages/core/src/session/sql.ts
  - packages/server/src/event-feed.ts
  - packages/server/src/handlers/event.ts
  - packages/protocol/src/groups/event.ts
  - specs/v2/event-stream-architecture.md
symbols: [Bus, SessionProjector, EventFeed, EventHandler, EventTable, EventSequenceTable]
related:
  - spine.v2-overview
  - session-v2.projector
  - persistence.eventing
  - server.http-server
  - ref.events
  - ref.db-schema
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.6.7 的事件系统以 `Bus` 为唯一提交入口：耐久事件在 SQLite `immediate` 事务内同步运行 `SessionProjector`、`commit` 回调、序列递增与可选的 `event` 表落盘，事务提交后才更新路由并广播给进程内观察者；面向 HTTP `/api/event` 的 `EventFeed` 只注册一个全局监听器，将公开事件**编码一次**为不可变 SSE 帧字符串，再非阻塞投递给每个连接独立的有界 `dropping` 队列。

## 能回答的问题

1. `Bus.publish` / `publishAll` 怎样保证投影、`commit` 回调和序列号处于同一原子边界？
2. `event` 表持久化关闭（默认 `persist: false`）时，`latestSequence` 如何保证序列号永不回卷？
3. `SessionProjector` 如何管理 `session_v2`、`session_message` 与默认拆行的 `session_part`？
4. 为什么 `EventFeed` 选择「单次编码 + 每连接独立 `Queue.dropping(4096)`」而非共享 PubSub？
5. 慢消费者溢出、单帧编码失败和 `sessions.log({ follow: true })` 回放各自如何处理？

## 事件提交、投影与扇出架构图

```mermaid
flowchart LR
  Prod["生产者 (Session / Runner / Tool)"]
  Lock["durableLocks (KeyedMutex per aggregateID)"]
  Tx["SQLite immediate tx<br/>1. latestSequence<br/>2. projectors (SessionProjector)<br/>3. options.commit(seq)<br/>4. upsert event_sequence<br/>5. optional INSERT event"]
  Route["apply prepared routes (WeakMap)"]
  Listen["Bus.listen 全局观察者"]
  PubSub["pubsub.live / pubsub.typed<br/>(按 Location 过滤)"]
  DurWake["pubsub.durable sliding(1)<br/>(唤醒 log follow: true)"]
  Feed["Server EventFeed<br/>filter → JSON.stringify → SSE frame 一次"]
  QA["连接 A<br/>Queue.dropping(4096)"]
  QB["连接 B<br/>Queue.dropping(4096)"]
  QC["连接 C (慢)<br/>溢出 → 移出 + SubscriberOverflowError"]

  Prod --> Lock --> Tx
  Tx --> Route
  Tx --> DurWake
  Route --> Listen --> Feed
  Route --> PubSub
  Feed --> QA
  Feed --> QB
  Feed --> QC
```

## 端到端编号步骤

1. **序列号单调保障**（`packages/core/src/bus.ts`）：`Bus.configured` 默认 `persist: false` [E: packages/core/src/bus.ts:247]。对于 Session 聚合，`latestSequence` 在同一条 SQL 中同时取 `event_sequence.seq`、`max(event.seq)`、`max(session_message.seq)` 与 `max(session_inbox.enqueued_seq)` 的最大值，即使未开启 `event` 表保留也不会复用仍被投影占用的序号 [E: packages/core/src/bus.ts:34]。
2. **原子事务提交**（`commitDurableEvents@packages/core/src/bus.ts`）：每个聚合在 `durableLocks`（`KeyedMutex`）下串行进入 SQLite `{ behavior: "immediate" }` 事务 [E: packages/core/src/bus.ts:329]：
   - 预计算路由快照 `prepareRoutes`（例如 `session.moved` 会同时路由到旧和新两个 Location，后续事件仅路由到新 Location）[E: packages/core/src/bus.ts:256]。
   - 依次执行注册的 `projectors`（含 `SessionProjector`）[E: packages/core/src/bus.ts:453] 与调用方 `item.commit(seq)`（如 `SessionDoorbell.ring`、`claimAndTake`、`insertBlobs`、`settlement.commit`）[E: packages/core/src/bus.ts:458]。任一 `defect` 或 typed error 都会回滚整个事务。
   - 推进 `event_sequence`（表结构见 `packages/core/src/event/sql.ts`）[E: packages/core/src/event/sql.ts:4]；当 `persist` 为真时批量写入 `event` 表 [E: packages/core/src/bus.ts:481] [E: packages/core/src/event/sql.ts:10]。
   - 事务成功后才应用路由表更新并向 `pubsub.durable` 发送滑动唤醒信号。
3. **投影器与 `session_part` 拆行**（`packages/core/src/session/projector.ts`）：`SessionProjector` 监听 `Worktree.Event.Resolved`（自动迁移归属项目）与全部 `SessionEvent.DurableDefinitions` [E: packages/core/src/session/projector.ts:916] [E: packages/core/src/session/projector.ts:992]。除配置显式置 `experimental.part_rows: false` 外，默认使用 `partRowWrites`，将每条 assistant 的 text/reasoning/tool part 写入独立 `session_part` 行，使 `session_message` 保留空 `content` 外壳，大幅降低流式更新时的 JSON 重写放大 [E: packages/core/src/session/projector.ts:362] [E: packages/core/src/session/projector.ts:630]。同时订阅 `Step.Ended`、`Step.Failed` 与 `UsageRecorded` 在事务外汇总发布 `SessionEvent.UsageUpdated` [E: packages/core/src/session/projector.ts:996]。
4. **通知顺序与错误隔离**（`notify@packages/core/src/bus.ts`）：耐久事件提交后先调用 `listeners`（隔离异常并记日志），再发布 `pubsub.live`，最后发布 `pubsub.typed`（避免类型订阅者同步触发后续事件导致顺序颠倒）[E: packages/core/src/bus.ts:561]。流式临时事件（如文本/推理 delta）直接走非耐久路径，不落盘、不分配 `seq`。
5. **单次编码的 `EventFeed`**（`packages/server/src/event-feed.ts`）：服务端通过 `EventFeed.layer(SpaceStore.extension)` 向 `Bus.listen` 注册**唯一**全局观察者（位于 `LocationMiddleware` 之外，保持跨 Location 可见）[E: packages/server/src/handlers.ts:64] [E: packages/server/src/event-feed.ts:144]。每次事件到来时先通过 `isOpenCodeEvent` 过滤内部事件；若无连接订阅者直接返回，零序列化开销 [E: packages/server/src/event-feed.ts:72]。有订阅者时，对第一个匹配的订阅者惰性执行一次 `frame(event)`（`data: ${JSON.stringify(event)}\n\n`），再将同一不可变字符串非阻塞 `Queue.offerUnsafe` 给所有匹配 `types` 过滤器的连接队列 [E: packages/server/src/event-feed.ts:43]。
6. **独立有界队列与故障隔离**：每条连接独占容量为 `4_096` 的 `Queue.dropping` [E: packages/server/src/event-feed.ts:8] [E: packages/server/src/event-feed.ts:101]。若某个慢连接 `offerUnsafe` 返回 `false`，只从 `subscribers` 移除该队列并以 `SubscriberOverflowError` 失败之，其余健康连接与 `Bus` 发布不受影响 [E: packages/server/src/event-feed.ts:66]。若单帧编码抛出异常，则以 `EncodingError` 失败当前所有已连接队列、记录日志并跳过该坏事件，但保持 `EventFeed` 存活以服务后续连接与事件 [E: packages/server/src/event-feed.ts:79]。
7. **HTTP SSE 响应与心跳**（`packages/server/src/handlers/event.ts`、`packages/protocol/src/groups/event.ts`）：`GET /api/event` 先同步注册队列再拼装 `server.connected { stream: subscription.id }` 作为首帧，随后合并 `15 seconds` 的 `: heartbeat\n\n` 注释帧（不占 4,096 队列容量），设置 `Cache-Control: no-cache, no-transform` 与 `X-Accel-Buffering: no` [E: packages/protocol/src/groups/event.ts:69] [E: packages/server/src/handlers/event.ts:8] [E: packages/server/src/handlers/event.ts:28]。外层 `compressEventStream` 在客户端显式接受 `gzip` 时用 `Z_SYNC_FLUSH` 压缩 SSE 流 [E: packages/server/src/process.ts:88]。
8. **Session 级耐久日志回放**（`Bus.log@packages/core/src/bus.ts`）：`sessions.log({ sessionID, after, follow })` 若需 `follow`，先订阅 `pubsub.durable` 再捕获水位线 `target = latestSequence`，分页回放 `(after, target]`，发出 `{ type: "log.synced", aggregateID, seq: target }` 标记（空历史即 `target < 0` 时省略 `seq`），之后随唤醒信号增量读取新落盘事件，避免订阅与回放之间出现缝隙 [E: packages/core/src/bus.ts:801]。

## 关键决策点

- **为什么不采用共享 PubSub 存编码帧**：Effect 的 `bounded` PubSub 会阻塞慢发布者，`dropping` 会在满时拒绝所有订阅者，`sliding` 会悄无声息丢事件不断连；基于 `Queue.dropping(4096)` 的每连接独立队列虽然存一份字符串引用（50 客户端 × 4096 ≈ 1.6 MiB 引用），但直接表达「单慢消费者独立淘汰、健康消费者严格保序」且失败域更小（设计权衡记录在 `specs/v2/event-stream-architecture.md`）。
- **实时流 vs 耐久日志**：`GET /api/event` 属易失性跨 Location 实时流（含 text/reasoning/tool-input/compaction delta，无回放保证）；耐久回放必须走 `sessions.log`，其中刻意不包含流式 delta。
- **事件回放归属与执行归属分离**：`event_sequence.owner_id` 仅服务于未来事件回放归属，与进程本地 `time_suspended` 执行认领完全正交 [E: AGENTS.md:237] [E: packages/core/src/event/sql.ts:4]。

## 深入阅读

- 投影器子系统：[projector.md](../subsystems/session-v2/projector.md)
- 事件基础设施：[eventing.md](../subsystems/persistence/eventing.md)
- HTTP Server 与 SSE 压缩：[http-server.md](../subsystems/server/http-server.md)
- 事件目录：[events.md](../reference/events.md)
- 数据库表结构：[db-schema.md](../reference/db-schema.md)

## Sources

- `packages/core/src/bus.ts`
- `packages/core/src/event/sql.ts`
- `packages/core/src/session/projector.ts`
- `packages/core/src/session/sql.ts`
- `packages/server/src/event-feed.ts`
- `packages/server/src/handlers/event.ts`
- `packages/server/src/handlers.ts`
- `packages/server/src/process.ts`
- `packages/protocol/src/groups/event.ts`
- `specs/v2/event-stream-architecture.md`
- `AGENTS.md`

## 相关

- [v2-overview.md](./v2-overview.md)
- [projector.md](../subsystems/session-v2/projector.md)
- [eventing.md](../subsystems/persistence/eventing.md)
- [http-server.md](../subsystems/server/http-server.md)
- [events.md](../reference/events.md)
- [db-schema.md](../reference/db-schema.md)
