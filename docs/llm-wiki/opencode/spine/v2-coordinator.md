---
id: spine.v2-coordinator
title: SessionRunCoordinator、执行认领、停树与重启恢复
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session/execution.ts
  - packages/core/src/session/run-coordinator.ts
  - packages/core/src/session/stop-tree.ts
  - packages/core/src/session/execution/restart.ts
  - packages/core/src/session/execution/subagent-report.ts
symbols: [SessionExecution, SessionRunCoordinator, SessionStopTree, SessionRestart, SubagentReport]
related:
  - spine.v2-overview
  - spine.v2-admission
  - spine.v2-provider-turn
  - session-v2.subagents-background
  - execution.background
  - spine.trace-steer-mid-turn
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `SessionExecution` 是进程全局、仅按 `sessionID` 寻址的执行层：它把持久门铃（`SessionDoorbell`）与写前认领（`time_suspended`）注入通用的 `SessionRunCoordinator`，保证同 Session 串行合并、跨 Session 并发、shutdown 保留认领供 `SessionRestart` 恢复，并用 `SessionStopTree` 与 `SubagentReport` 收口子代理树生命周期。

## 能回答的问题

1. `SessionRunCoordinator` 如何区分 `run`（强制/加入）、`poke`、`wake` 与 `interrupt`？
2. 写前执行认领（write-ahead claim）何时写入、何时释放、何时刻意保留？
3. `Execution.Started` 发布失败或被 `stop` 抢先静音门铃时怎样避免空跑？
4. `SessionRunCoordinator.settle` 如何防止门铃竞态、失败死循环和退出时的孤儿工作？
5. `SessionRestart` 重启恢复的尝试上限、orphan 清理和 Code Mode/shell 恢复原则是什么？
6. `SessionStopTree` 怎样彻底停止一个 worker 及其所有后代和后台 job？

## Coordinator 状态机与结算图

```mermaid
flowchart TD
  Idle["idle<br/>(executions map 无条目)"]
  Starting["started hook<br/>tx: Execution.Started + claimAndTake(doorbell)"]
  Silenced{"silenced?"}
  Loop["drain(force, continued)<br/>(按 Location 解析 SessionRunner)"]
  Take{"drain 后取门铃<br/>take(live)?"}
  Settled["settled hook<br/>shutdown: 保留 claim 写 Interrupted<br/>其它: prepare subagentReport + 释放 claim + 终态事件"]
  Check{"teardown?"}
  Peek{"peek(doorbell)<br/>失败时先 silenceIdle"}
  Successor["start(key, force=false)<br/>启动继任 busy period"]
  Done["delete map + Deferred.done(exit)"]

  Idle -- "run (force=true) / poke(rung)" --> Starting
  Starting --> Silenced
  Silenced -- 是 --> Done
  Silenced -- 否 --> Loop
  Loop -- 正常完成 --> Take
  Take -- "true (yieldNow trampoline)" --> Loop
  Take -- false --> Settled
  Loop -- 失败/中断 --> Settled
  Settled --> Check
  Check -- 是 --> Done
  Check -- 否 --> Peek
  Peek -- true --> Successor --> Done
  Peek -- false --> Done
```

## 端到端编号步骤

1. **进程级 Coordinator 与持久门铃对接**（`packages/core/src/session/execution.ts`）：`SessionExecution.layer` 创建 `SessionRunCoordinator.make`，把 `doorbell.{ring, peek, take}` 全部接到 SQLite `SessionDoorbell` [E: packages/core/src/session/execution.ts:236]。`take` 在数据库事务里同时检查 `live()`（即 `!execution.stopping`），保证停止一旦发起，后续门铃就归停止方而非即将退出的循环。
2. **启动与写前认领**（`started` hook）：首次进入 busy period 时，先记录当前子代理 job generation，再在一个事务里发布 `SessionEvent.Execution.Started` 并执行 `claimOnCommit` [E: packages/core/src/session/execution.ts:248]。`claimOnCommit` 调用 `SessionDoorbell.claimAndTake` 将 `time_suspended` 置为当前时间并清除 `doorbell` [E: packages/core/src/session/execution.ts:125]：
   - 对 `continued`（重启续跑）只写入认领而不清空门铃，防止续跑失败丢掉崩溃后新入箱的工作 [E: packages/core/src/session/execution.ts:130]。
   - 对非强制（`force = false`）启动，若门铃已被 `stop` 静音（`!taken`），返回 `Silenced` 回滚整个事件事务，什么也不发布 [E: packages/core/src/session/execution.ts:140]。
3. **动态 Location 路由与移动/重载递归**：`drain` 从 `SessionStore` 加载最新 `SessionSchema.Info`，进入 `instances.provide(session)` 调用 Location 作用域的 `SessionRunner.Service.drain`；当返回 `DrainResult.Moved` 或 `DrainResult.Reloaded` 时，以新位置状态 `result.at` 尾递归重新解析目标 Location 并继续 drain [E: packages/core/src/session/execution.ts:204] [E: packages/core/src/session/execution.ts:211]。
4. **失败保护与空响铃静音**：若某次 drain 因非中断错误失败，且本次确实消费了队列头（`head(before) !== head(after)`）同时后面仍有可 drain 的待办项，则在同一事务里确认未中断后重新敲响门铃，防止排队任务永久搁浅；反之若队头纹丝不动则不重响，避免死循环重试 [E: packages/core/src/session/execution.ts:282]。而在 `settle` 检查失败后的后继门铃前，coordinator 还会调用 `silenceIdle` 清空已无内容的幽灵门铃 [E: packages/core/src/session/execution.ts:146] [E: packages/core/src/session/run-coordinator.ts:224]。
5. **中断语义区分**：
   - `SessionExecution.interrupt(sessionID, { resume })` 在一个事务里：若 `resume` 为真且 `SessionInbox.boundary(..., "control")` 存在待处理控制或 prompt，则先静音再重新敲响门铃；否则只静音门铃 [E: packages/core/src/session/execution.ts:342] [E: packages/core/src/session/execution.ts:349]。随后调用 `coordinator.interrupt(sessionID, "user")`，只置 `stopping = true`、递增 `interruptEpoch` 并异步 fork `Fiber.interrupt(execution.owner)`，立即向调用方返回布尔值 `interrupted` [E: packages/core/src/session/run-coordinator.ts:313] [E: packages/core/src/session/run-coordinator.ts:321]。
   - `Execution` 在运行时关闭引发的中断没有 `interruptionReason`，被判定为 `shutdown` [E: packages/core/src/session/execution.ts:87]。
   - 公开 API 若针对未知 Session ID 调 interrupt，由 `SessionHandler` 先 `requireSession` 抛 `SessionNotFoundError`；对已知但空闲或非本进程持有的 Session，interrupt 是幂等 no-op [E: packages/server/src/handlers/session.ts:710]。
6. **终态结算与子代理报告**（`settled` hook）：每次 busy period 仅发一条终态事件（覆盖所有合并过的 drain）：
   - `shutdown` 中断：清理内存 `subagentReport` 记录并发布 `Execution.Interrupted { reason: "shutdown" }`，**刻意保留数据库 `time_suspended` 认领与 running Job 行** [E: packages/core/src/session/execution.ts:292] [E: packages/core/src/session/execution.ts:297]。
   - 正常完成、失败或用户中断：先调用 `subagentReport.prepare` 认领 Job generation（若用户中断则同时 `jobs.cancel`），然后把终态事件（`Succeeded` / `Failed` / `Interrupted`）与 `settlement.commit`（释放认领并写 outbox）同事务提交 [E: packages/core/src/session/execution.ts:304] [E: packages/core/src/session/execution.ts:306]。提交后再尽力执行 `settlement.deliver` [E: packages/core/src/session/execution.ts:330]。
7. **防竞态结算与接替**（`SessionRunCoordinator.settle@packages/core/src/session/run-coordinator.ts`）：结算窗口内 `owner` 被置为 `undefined`，新来的 `run()` 拒绝加入当前执行并等待其 `done` 后重新发起 [E: packages/core/src/session/run-coordinator.ts:279] [E: packages/core/src/session/run-coordinator.ts:286]。`recheck` 标记结算读取期间抵达的 `poke`，`interruptEpoch` 标记并发中断；确认无继任与删 map 动作在同一个同步回调中完成，彻底杜绝唤醒丢失 [E: packages/core/src/session/run-coordinator.ts:245] [E: packages/core/src/session/run-coordinator.ts:256]。
8. **整树停止**（`SessionStopTree@packages/core/src/session/stop-tree.ts`）：停止某个 worker 时先 `CodeModeAgents.markStopping(sessionID)`，循环取消其待办 inbox、提前标记所有已知子会话为 stopping、静默取消其 job（`quiet: true`）、中断执行并 `wait` 等待空闲，再递归停止所有子会话，直到同时满足无剩余 inbox、不再 active 且无新子会话 [E: packages/core/src/session/stop-tree.ts:23]。
9. **重启恢复**（`SessionRestart@packages/core/src/session/execution/restart.ts`）：受管服务启动后执行 `resumeSuspendedSessions`。它把旧二进制写入的 `wake_on_restart` 迁入 `session_v2.doorbell` [E: packages/core/src/session/execution/restart.ts:186]；对每个持有未释放 `time_suspended` 的 Session，先原子递增持久计数器 `resume_attempts`：若超过 `DEFAULT_MAX_ATTEMPTS = 10`，则直接发布 `Execution.Failed`（`aborted`）并释放认领、静音门铃，防止崩溃死循环；否则写入一条 `"Continuing after restart"` synthetic 提示词再交由 `SessionExecution.resume` 续跑 [E: packages/core/src/session/execution/restart.ts:68] [E: packages/core/src/session/execution/restart.ts:158]。它同时协调视频生成、shell、image 与 `full_codemode` 脚本快照的恢复或中断通知 [E: packages/core/src/session/execution/restart.ts:263] [E: packages/core/src/session/execution/restart.ts:642]。

## 关键决策点

- **认领不是分布式租约**：`time_suspended` 是面向重启恢复的本地写前标记，不是跨节点 fencing 或 exactly-once 保证；只有受管服务（单实例注册锁保证旧进程已死）会在启动时扫表恢复。
- **为什么 `owner = undefined` 期间拒绝加入**：一旦 drain 结束进入 `settled` 回调，终态语义已敲定，若允许新 `run()` 加入该 `done` 就会漏掉新调用方的工作。
- **为什么 `SubagentReport` 默认仅 hold 成功回合**：`shouldHoldOutcome` 当前只在 `outcome.type === "succeeded"` 时暂缓上报（等待子代理自身后台作业或待办队列结算），失败与取消立即上报 [E: packages/core/src/session/execution/subagent-report.ts:50]。

## 深入阅读

- Session Core 总览：[v2-overview.md](./v2-overview.md)
- 入箱与门铃：[v2-admission.md](./v2-admission.md)
- 单 Step 与工具执行：[v2-provider-turn.md](./v2-provider-turn.md)
- 子代理与后台报告：[subagents-background.md](../subsystems/session-v2/subagents-background.md)
- 后台作业子系统：[background.md](../subsystems/execution/background.md)
- 中途 steer 与中断走读：[trace-steer-mid-turn.md](./trace-steer-mid-turn.md)

## Sources

- `packages/core/src/session/execution.ts`
- `packages/core/src/session/run-coordinator.ts`
- `packages/core/src/session/stop-tree.ts`
- `packages/core/src/session/execution/restart.ts`
- `packages/core/src/session/execution/subagent-report.ts`
- `packages/server/src/handlers/session.ts`

## 相关

- [v2-overview.md](./v2-overview.md)
- [v2-admission.md](./v2-admission.md)
- [v2-provider-turn.md](./v2-provider-turn.md)
- [subagents-background.md](../subsystems/session-v2/subagents-background.md)
- [background.md](../subsystems/execution/background.md)
- [trace-steer-mid-turn.md](./trace-steer-mid-turn.md)
