---
id: spine.v2-admission
title: 提示词入箱、Steer/Queue 投递与持久门铃
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session.ts
  - packages/core/src/session/session.ts
  - packages/core/src/session/inbox.ts
  - packages/core/src/session/doorbell.ts
  - packages/core/src/session/prompt.ts
  - packages/core/src/session/sql.ts
symbols: [Session, SessionInbox, SessionDoorbell, SessionPrompt]
related:
  - spine.v2-overview
  - spine.v2-coordinator
  - session-v2.inbox
  - spine.trace-steer-mid-turn
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.6.7 的提示词入箱把「幂等校验 → 附件与钩子准备 → 暂存 revert 提交 → 原子写入 `session_inbox` 并敲响 `SessionDoorbell`」串成严密边界：入箱与模型执行完全解耦，投递顺序由纯函数 `SessionInbox.plan` 按 `steer` / `queue` 与控制项屏障决定。

## 能回答的问题

1. `Session.prompt` 的幂等键重入语义是什么，已投递的消息重试时如何对账？
2. `SessionPrompt.prepare` 在什么时机运行插件钩子、解析附件并缩放图片？
3. `session_inbox` 与 `session_v2.doorbell` 怎样避免崩溃或乱序唤醒丢消息？
4. `SessionInbox.plan` 如何在 `steer`、`queue`、`compaction` 和 `move` 控制项之间决定投递顺序？
5. `resume: false`、`steerInbox`、`queueInbox`、`cancelInbox` 与 `Session.shell` 各怎样影响门铃？

## 入箱与投递流程图

```mermaid
flowchart TD
  Submit["Session.prompt(sessionID, input)"]
  CheckOpen["get(sessionID) + requireOpen()"]
  Reconcile["SessionInbox.reconcile(id, sessionID, 'user')"]
  Hit{"已存在于 inbox 或<br/>已投递的 session_message?"}
  Conflict{"Session 与 type 匹配?"}
  ReturnExisting["直接返回既有记录<br/>(不重跑 hook, 不再响门铃)"]
  ErrConflict["PromptConflictError"]
  Prepare["restore(SessionPrompt.prepare)<br/>awaitActivation → session.prompt hook<br/>→ materialize 附件/skill/图片缩放"]
  CommitRev{"session.revert 存在?"}
  RevertCommit["SessionRevert.commit()"]
  Admit["SessionInbox.admit()<br/>tx: publish session.inbox.enqueued<br/>+ SessionDoorbell.ring(wake)"]
  Poke["if resume !== false: execution.poke(sessionID)"]
  Plan["边界触发 SessionInbox.plan(pending, reach)<br/>steer 优先 · compaction 优先 · 不跨 move"]
  Deliver["publish session.inbox.delivered<br/>tx: DELETE session_inbox + INSERT session_message"]

  Submit --> CheckOpen --> Reconcile --> Hit
  Hit -- 是 --> Conflict
  Conflict -- 是 --> ReturnExisting
  Conflict -- 否 --> ErrConflict
  Hit -- 否 --> Prepare --> CommitRev
  CommitRev -- 是 --> RevertCommit --> Admit
  CommitRev -- 否 --> Admit
  Admit --> Poke --> Plan --> Deliver
```

## 端到端编号步骤

1. **前置检查与早期幂等对账**（`packages/core/src/session/session.ts`）：`prompt` 使用 `Effect.uninterruptibleMask` 包裹，先读取 Session 并经 `requireOpen` 拒绝已关闭或停止中的 Code Mode worker [E: packages/core/src/session/session.ts:37] [E: packages/core/src/session/session.ts:173]。随后在获取 Location 服务之前先调用 `admission.reconcile`：先查 `session_inbox`，再查已投递的 `session_message` [E: packages/core/src/session/inbox.ts:167]。若 ID 已存在且 `sessionID` 与 `type`（非 `compaction`）匹配，直接返回首次入箱记录，忽略重试载荷、元数据和 delivery，也不再敲响门铃——防止重放 outbox 复活已停止的 Session [E: packages/core/src/session/inbox.ts:173]。跨 Session 或跨类型重用抛 `LifecycleConflict`，由 `Session.prompt` 转换为 `PromptConflictError` [E: packages/core/src/session/session.ts:143]。
2. **可中断的提示词准备**（`SessionPrompt.prepare@packages/core/src/session/prompt.ts`）：仅在未命中幂等对账时才通过 `instances.provide(session)` 进入 Location 并经 `restore(...)` 保持准备阶段可中断 [E: packages/core/src/session/session.ts:201]。`prepare` 先等待 `Plugin.awaitActivation`，再触发 `session.prompt` 钩子（传入 `structuredClone` 副本），然后调用 `materialize` [E: packages/core/src/session/prompt.ts:34]。
3. **附件与 Skill 物化**：`materialize` 以并发度 `8` 处理 `files`，支持三种来源：`media:` blob 引用回传、`data:` URL 解码（校验规范 base64）、`file:` 本地路径（含目录列表与 `?start=&end=` 文本切片），单附件上限 `20 MiB` [E: packages/core/src/session/prompt.ts:61] [E: packages/core/src/session/prompt.ts:96] [E: packages/core/src/session/prompt.ts:249]。可缩放图片类型（png/jpeg/gif/webp/bmp）经 `Image.Service.normalize` 归一化后，调用 `SessionBlob.stage` 暂存 [E: packages/core/src/session/prompt.ts:23] [E: packages/core/src/session/prompt.ts:160]。`skills` 会解析包含 `<server>:<SKILL.md URI>` 在内的 MCP skill 并展开其说明与文件清单。
4. **暂存 revert 提交**：若 Session 存在 staged revert，只在 `prepare` 成功后、真正入箱前调用 `SessionRevert.commit(bus, session)`，防止准备失败意外丢弃历史 [E: packages/core/src/session/session.ts:193]。
5. **原子入箱与敲门铃**（`SessionInbox.admit@packages/core/src/session/inbox.ts`）：调用 `bus.publish(SessionEvent.InboxEnqueued, ..., wake ? { commit: () => SessionDoorbell.ring(db, sessionID) } : undefined)` [E: packages/core/src/session/inbox.ts:185] [E: packages/core/src/session/inbox.ts:201]。投影层 `projectAdmitted` 校验 Session 仍存在、该 ID 不在 `session_message` 中、外置化附件引用到 blob，并在 `session_inbox` 插入唯一行 [E: packages/core/src/session/inbox.ts:334]。`resume !== false` 时，门铃置位与入箱行在同一 SQLite 事务提交，随后才发起非阻塞 `execution.poke(sessionID)` [E: packages/core/src/session/session.ts:208]。若存在 `onAccepted` 检查点回调，也在同一 uninterruptible 掩码内完成。
6. **门铃状态机**（`packages/core/src/session/doorbell.ts`）：`session_v2.doorbell` 与 `time_suspended` 构成持久化双位状态机 [E: packages/core/src/session/doorbell.ts:80]。若 Session 处于 staged revert 状态，`ring` 仍会写入 `doorbell = true`，但 `peek`/`take`/`claimAndTake` 的 `ringing` 谓词包含 `isNull(SessionTable.revert)`，因此门铃处于静音状态，直到 `revert.clear` 取消暂存后再次 `poke` [E: packages/core/src/session/doorbell.ts:36]。
7. **控制项入箱**：手动压缩调用 `admitCompaction`，在会话级 `KeyedMutex` 下与已有待处理 `compaction` 项合并（coalesce），默认（`wake ?? true`）敲响门铃 [E: packages/core/src/session/inbox.ts:229]。`Session.move` 在活跃且源目录可用时将 `move` 控制项写入同一 `session_inbox` 表并敲门铃；若会话空闲或源目录不可用，则直接关闭 WebSocket、取消既有待办 `move` 并发布 `SessionEvent.Moved` 而不敲门铃 [E: packages/core/src/session/move.ts:144] [E: packages/core/src/session/move.ts:161]。`Session.shell` 启动后台 shell 后，将完成通知与启动失败通知以 `resume: false` 写入 `synthetic` 入箱，不主动唤醒模型 [E: packages/core/src/session/session.ts:215]。
8. **待办项修改与门铃联动**：`cancelInbox` 取消待办并调用 `recheckSubagentReports`；`steerInbox` 把 `queue` 改为 `steer` 并在同一事务敲响门铃再 `poke`；`queueInbox` 把 `steer` 改为 `queue` 但不主动唤醒 [E: packages/core/src/session/session.ts:162] [E: packages/core/src/session/inbox.ts:271]。
9. **纯函数投递规划**（`SessionInbox.plan@packages/core/src/session/inbox.ts`）：根据当前 `reach`（`"steer"` | `"control"` | `"input"`）决定下一个边界动作 [E: packages/core/src/session/inbox.ts:567]：
   - 先过滤所有 `delivery === "steer"` 的待办项，取第一个控制项之前的全部 `prompts`。
   - 若存在 steered 控制项且（前面无 prompts 或该控制项是 `compaction`），返回 `Control`——即**steered compaction 优先于其前面所有 steered prompts（使它们原文保留在检查点之后），但绝不跨越前面的 steered `move`** [E: packages/core/src/session/inbox.ts:574]。
   - 否则若存在 steered prompts，批量返回 `Promote`。
   - 若无 steers，仅取队列头部第一个 `delivery === "queue"` 项：若为 prompt，仅 `reach === "input"` 才提升（否则 `Parked`）；若为 control，`reach !== "steer"` 才执行 [E: packages/core/src/session/inbox.ts:576]。
10. **原子投递与竞态吸收**（`promoteUnlocked@packages/core/src/session/inbox.ts`）：`SessionInbox.promote` 在会话级 `KeyedMutex` 下规划并逐条发布 `session.inbox.delivered` [E: packages/core/src/session/inbox.ts:313] [E: packages/core/src/session/inbox.ts:669]。投影层 `projectDelivered` 删除入箱行并同步写入 `session_message` [E: packages/core/src/session/inbox.ts:396]。若刚才提升的是一个 `queue` prompt，还会立刻以 `"steer"` 再次 `plan`，把发布期间并发入箱的新 steer 一并带入当前边界 [E: packages/core/src/session/inbox.ts:678]。

## 关键决策点

- **为什么入箱不拿 `KeyedMutex` 而投递拿锁**：入箱只需单行 `INSERT` + SQLite 事务内敲门铃，并发提交互不阻塞；只有 `promote`、`admitCompaction` 与待办状态变更需要会话级串行锁，投递 `queue` 后再补检一次 `steer` 即可消除无锁入箱的竞态。
- **为什么 `session_inbox` 保留 `wake_on_restart` 列**：Schema 中保留 `wake_on_restart`（已废弃不再写入）纯粹用于降级兼容性，重启恢复迁移时会把旧二进制写入的该标记转存进 `session_v2.doorbell` [E: packages/core/src/session/sql.ts:160] [E: packages/core/src/session/execution/restart.ts:186]。
- **步数配额重置**：只要 `promote` 返回 `promoted > 0`（无论是单个 `queue` prompt 还是一批 `steer`），`SessionRunnerLLM` 就把 `step` 重置为 `1`（一批 steers 只重置一次）[E: packages/core/src/session/runner/llm.ts:247]。

## 深入阅读

- 执行协调与认领：[v2-coordinator.md](./v2-coordinator.md)
- SessionInbox 子系统详解：[inbox.md](../subsystems/session-v2/inbox.md)
- 中途 steer 实操走读：[trace-steer-mid-turn.md](./trace-steer-mid-turn.md)
- 事件参考表：[events.md](../reference/events.md)

## Sources

- `packages/core/src/session.ts`
- `packages/core/src/session/session.ts`
- `packages/core/src/session/inbox.ts`
- `packages/core/src/session/doorbell.ts`
- `packages/core/src/session/prompt.ts`
- `packages/core/src/session/sql.ts`
- `packages/core/src/session/projector.ts`
- `packages/core/src/session/runner/llm.ts`
- `packages/core/src/session/execution/restart.ts`

## 相关

- [v2-overview.md](./v2-overview.md)
- [v2-coordinator.md](./v2-coordinator.md)
- [inbox.md](../subsystems/session-v2/inbox.md)
- [trace-steer-mid-turn.md](./trace-steer-mid-turn.md)
- [events.md](../reference/events.md)
