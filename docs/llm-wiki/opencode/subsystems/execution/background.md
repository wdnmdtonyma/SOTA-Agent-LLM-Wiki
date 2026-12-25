---
id: execution.background
title: 后台作业系统
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/job.ts
  - packages/core/src/job/list.ts
  - packages/core/src/job/recovery.ts
  - packages/core/src/job/sql.ts
  - packages/core/src/session/background.ts
  - packages/core/src/session/background-result.ts
symbols:
  - Job.Service
  - Job.make
  - Job.BlockingParent
  - Job.Recovery
  - JobList.read
  - JobList.item
  - RecoverySchema
  - OutstandingItem
  - JobTable
  - SessionBackground.outstanding
  - SessionBackground.blocking
  - SessionBackground.pendingInbox
  - SessionBackground.pendingInboxTree
  - SessionBackground.list
  - BackgroundResult.render
related:
  - execution.shell-v2
  - session-v2.subagents-background
  - session-v2.inbox
  - persistence.database
  - spine.v2-event-sourcing
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `Job.Service`（全局单例）是 OpenCode 2.x 统一管理异步工作（shell 命令、subagent、codemode、image、video）的内存注册表与 SQLite `job` 持久化 outbox；`SessionBackground` 则在其上计算会话树中仍在运行、阻塞空闲结算或等待晋升的后台工作与收件箱项。

## 能回答的问题

- `Job.Service` 的 `start` → `block` → `background` / `backgroundAll` → `completeBackground` 生命周期如何与 SQLite `job` 表协作，保证重启后通知不丢失？
- 三种取消语义（`"caller"`、`"quiet"`、`"teardown"`）对 outbox 表、完成通知与 `settledListeners` 有何不同影响？
- `hold` / `awaitHeld` / `unhold` 与 `prepareSubagentReport` / `recordSubagentReport` 如何支撑子代理跨轮次延迟汇报且保证每代最多汇报一次？
- `SessionBackground.outstanding` 与 `SessionBackground.blocking` 的区别是什么，为什么持久化 shell（`ShellPersistent`）在两者中处理相反？

## 职责边界

- `Job.Service` 统一维护进程内 `Active` 状态表与 `job` 表（outbox），发布 `Job.Event.Updated`，但不解释具体工具的业务输出，只持有 `Recovery` JSON 载荷供重启恢复使用 [E: packages/core/src/job.ts:319] [E: packages/core/src/job.ts:330] [E: packages/core/src/job/recovery.ts:45]。
- `JobList.read()` 将 SQLite outbox 行与内存实时状态（进度、状态、标题）按 `notification_id` 合并，避免前端轮询 [E: packages/core/src/job/list.ts:113]。
- `SessionBackground` 是纯查询编排层，负责递归遍历会话父子树（带 `parents` 缓存与环路保护）回答 `outstanding`、`blocking`、`pendingInbox` 和 `list` [E: packages/core/src/session/background.ts:42] [E: packages/core/src/session/background.ts:218] [E: packages/core/src/session/background.ts:264]。
- `BackgroundResult.render()` 提供统一的 `<background-result ...>...</background-result>` 包裹格式 [E: packages/core/src/session/background-result.ts:3]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/job.ts` | `Job.Service`、`Job.make`、`BlockingParent`、状态机、outbox 写入与 subagent 事务性汇报 |
| `packages/core/src/job/recovery.ts` | `RecoverySchema`（5 类：`codemode` / `shell` / `image` / `video` / `subagent`）与 `OutstandingItem` |
| `packages/core/src/job/list.ts` | `JobList.read()` 与 `JobList.item()` 列表投影合并 |
| `packages/core/src/job/sql.ts` | `JobTable`（主键 `notification_id`，按 `session_id` / `child_session_id` / `id` 建索引） |
| `packages/core/src/session/background.ts` | `outstanding`、`blocking`、`pendingInbox`、`pendingInboxTree`、`list` |
| `packages/core/src/session/background-result.ts` | `<background-result>` XML 标签渲染 |

## 数据模型

- **`JobTable`（outbox）**：以 `notification_id` 为主键，记录 `id`、`session_id`（subagent 为 `parentSessionID`）、`child_session_id`、`kind`、`title`、`status`、`output`、`error`、JSON `recovery` 与时间戳 [E: packages/core/src/job/sql.ts:7]。
- **`RecoverySchema` 五种载荷**：`codemode`、`shell`（含 `ShellPersistent.fields`）、`image`、`video`（含可选 `target` 上下文与 `authorizedExternal`）、`subagent`（含可选 `outstanding` 快照与 `afterSeq` 游标） [E: packages/core/src/job/recovery.ts:10] [E: packages/core/src/job/recovery.ts:45]。
- **内存 `Active` 结构**：每个运行代际持有独立的 `scope: Scope.Closeable`、单调递增 `generation`、`done` / `backgrounded` / `acknowledged` 三个 Deferred、可选 `held` Deferred、`blockingSessions` 引用计数 Map，以及 `isBackgrounded` / `settling` / `consumed` / `reported` / `cancelledByCaller` 标志位 [E: packages/core/src/job.ts:86]。
- **消费上限**：无 `notificationID` 的已消费作业在内存最多保留 `COMPLETED_LIMIT = 25` 条，按首次消费时间 FIFO 淘汰 [E: packages/core/src/job.ts:68] [E: packages/core/src/job.ts:334]。

## 核心控制流

1. **启动与持久化先行（`start` / `rehydrate`）**：`create()` 在 `SynchronizedRef.modifyEffect` 内创建作业；若 `persist && isBackgrounded`，先写入 `job` 表再 fork `input.run` fiber，确保不存在无持久化标记的运行窗口 [E: packages/core/src/job.ts:532]。`rehydrate()` 用于启动恢复时按既有 `notificationID` 装回内存（`persist: false`），保留原 `time_created` [E: packages/core/src/job.ts:873]。
2. **阻塞等待与转后台（`block` / `background` / `backgroundAll`）**：
   - `block()` 将 `sessionID` 计入 `blockingSessions`（除非外层设置了不同的 `BlockingParent`），同时竞速 `done` 与 `backgrounded` 两个 Deferred；若命中 `finished` 则调用 `consume()` [E: packages/core/src/job.ts:587]。
   - `background()` 为可恢复作业分配 `notificationID`、落库 outbox 并触发 `backgrounded` 解除所有阻塞等待者；`backgroundAll()` 批量把某会话正在阻塞的同类或全部前台作业转后台 [E: packages/core/src/job.ts:634] [E: packages/core/src/job.ts:653]。
3. **结算与重启保护（`settle`）**：
   - 若作业成功退出但存在 `held`，则阻塞等待 `held` 解锁（报告被确认或作业被取消）后才真正结算为 `completed` [E: packages/core/src/job.ts:388]。
   - 当中断导致 `status === "cancelled"` 且 `active.scope.state._tag === "Closed"`（即服务器/注册表关闭 teardown），`settle()` **不**修改状态也不落库，保留 `running` 的 outbox 行交由下一进程恢复 [E: packages/core/src/job.ts:423]。
   - 否则若未 `consumed` 且非 `settling`，持久化终态到 `job` 表并解决 `done`、关闭该代 `scope` [E: packages/core/src/job.ts:439]。
4. **三种取消模式（`cancelInternal`）**：
   - `"caller"`（`cancel(id)`）：标记 `cancelledByCaller = true`，保存 `cancelled` outbox 行以便发取消通知 [E: packages/core/src/job.ts:683]。
   - `"quiet"`（`cancel(id, { quiet: true })`）：删除 outbox 行、标记 `quiet: true`，在唤醒等待者后立即从内存抹除，且通知 `settledListeners`（让 held 祖先重新判断是否只剩已取消子工作） [E: packages/core/src/job.ts:706] [E: packages/core/src/job.ts:734]。
   - `"teardown"`（`cancelSession()`）：标记 `cancelledByCaller = false`，不发通知，取消运行中作业后直接删除 SQL 中该会话作为 `session_id` 或 `child_session_id` 的所有行，并通知 `settledListeners` [E: packages/core/src/job.ts:707] [E: packages/core/src/job.ts:766]。
5. **Subagent 单次事务汇报**：
   - `prepareSubagentReport(id, boundGeneration)` 原子地将 `reported` 置为 `true`（运行中同时置 `settling: true`），保证每代最多汇报一次 [E: packages/core/src/job.ts:929]。
   - `recordSubagentReport()` 在 `Bus.publish` 的 `BEGIN IMMEDIATE` 提交回调内调用，因此**纯写 SQL、绝不触碰 `state.jobs`**，避免锁顺序反转死锁 [E: packages/core/src/job.ts:963]。
   - 通知被会话接纳后调用 `completeBackground(notificationID)` 删除 outbox 行并解除 `acknowledged` 与运行中的 `held` [E: packages/core/src/job.ts:901]。
6. **会话树查询（`SessionBackground`）**：
   - `outstanding()` 返回本会话及后代所有**运行中**后台任务，**包含**持久化 shell（因为停止子代理时必须一并终止它拥有的全部 shell），并可并入尚持有执行权的 `active` 子代理（排除已 `cancelled` 者） [E: packages/core/src/session/background.ts:42]。
   - `blocking()` 按固定顺序返回：未确认后台作业（**跳过** `ShellPersistent`）→ 子树内待晋升 inbox 提示 → 活跃且非 stopping/非 cancelled 的后代会话；若 `active` 传入为 `Effect`，特意在查询 inbox 之后再求值，防止并发结算与晋升漏判 [E: packages/core/src/session/background.ts:218] [E: packages/core/src/session/background.ts:234]。

## Gotchas

- `hold()` 允许在首次保存 `afterSeq` 时将游标写入 `recovery`；若作业已在后台则同步 `persistBackground` 持久化，保障重启后仍保留报告游标 [E: packages/core/src/job.ts:831]。
- `Job.cancelInternal` 全程运行在 `Effect.uninterruptible` 下，防止内存已标为 cancelled 后中断导致 waiter 挂死或底层取消 hook 未执行；而 `job.cancel` hook 的异常会被 `Effect.ignoreCause` 吞掉，保证作业终态必定收敛 [E: packages/core/src/job.ts:725] [E: packages/core/src/job.ts:760]。
- `JobList.read()` 会忽略 `RecoverySchema` 解码失败的历史脏行，且对内存中已 `consumed` 或 `settling` 的项不重复补充 [E: packages/core/src/job/list.ts:132] [E: packages/core/src/job/list.ts:155]。

## Sources

- `packages/core/src/job.ts`
- `packages/core/src/job/list.ts`
- `packages/core/src/job/recovery.ts`
- `packages/core/src/job/sql.ts`
- `packages/core/src/session/background.ts`
- `packages/core/src/session/background-result.ts`

## 相关

- [Shell 工具执行（V2）](./shell-v2.md)
- [子代理与后台执行](../session-v2/subagents-background.md)
- [会话 Inbox](../session-v2/inbox.md)
- [数据库与迁移](../persistence/database.md)
- [事件溯源](../../spine/v2-event-sourcing.md)
