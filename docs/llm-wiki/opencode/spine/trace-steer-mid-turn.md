---
id: spine.trace-steer-mid-turn
title: 端到端走读：回合中途 Steer 与中断
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session/session.ts
  - packages/core/src/session/inbox.ts
  - packages/core/src/session/doorbell.ts
  - packages/core/src/session/execution.ts
  - packages/core/src/session/run-coordinator.ts
  - packages/core/src/session/runner/llm.ts
  - packages/core/src/session/runner/step.ts
symbols: [Session, SessionInbox, SessionDoorbell, SessionExecution, SessionRunCoordinator, SessionRunnerLLM, SessionStep]
related:
  - spine.v2-admission
  - spine.v2-coordinator
  - spine.v2-provider-turn
  - session-v2.inbox
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本走读对比两条并发介入路径：一是在 Step 正在调用工具时插入 `steer`（不打断当前 Step，而在下一个安全 Step 边界批量提升并重置 `step = 1`），二是在同一时刻触发 `session.interrupt`（立刻静音门铃、对支持协同取消的工具留出 5 秒收尾窗口、保留未消费 `session_inbox` 行并可选按控制项边界 `resume`）。

## 能回答的问题

1. 正在执行工具的 Step 途中提交 `steer` 提示词，会取消当前工具还是等到安全边界？
2. `queue` 与 `steer` 在中途介入时行为有何区别，以及通过 `steerInbox` 临时升级会发生什么？
3. 中途 `interrupt(sessionID)` 如何处理运行中的工具、持久门铃与待办 `session_inbox` 行？
4. `interrupt(sessionID, { resume: true })` 怎样决定是否立刻启动后继 drain？
5. 中途遇到 `compaction` 或 `move` 的 `steer` 控制项时为什么不会把后续 `steer` prompt 一起提前消费？

## 中途 Steer vs Interrupt 时序图

```mermaid
sequenceDiagram
  autonumber
  participant User as 用户 / 客户端
  participant Ses as Session / SessionInbox
  participant DB as SQLite (inbox + doorbell)
  participant Coord as SessionRunCoordinator
  participant Runner as SessionRunnerLLM (Step 3)
  participant Step as SessionStep (执行工具中)

  Note over Runner,Step: Session 正处于 Step 3 (time_suspended set, doorbell=0)
  User->>Ses: POST /prompt (text="改用方案 B", delivery="steer")
  Ses->>DB: tx: INSERT session_inbox(steer) + doorbell=1
  Ses->>Coord: poke(sessionID) -> 置 execution.recheck=true
  Note right of Step: 不中断! Step 3 工具继续完成并发布 Tool.Success / Step.Ended
  Runner->>Runner: 进入 advanceToStep (reach="steer")
  Runner->>DB: SessionInbox.promote("steer") -> DELETE inbox + INSERT user msg
  Runner->>Runner: promoted > 0 -> step 重置为 1!

  par 若改为触发 Interrupt
    User->>Coord: POST /interrupt?resume=false
    Coord->>DB: tx: doorbell=0 (保留 session_inbox!)
    Coord->>Coord: stopping=true, interruptEpoch++, fork Fiber.interrupt(owner)
    Coord-->>User: 立即返回 { interrupted: true }
    Step->>Step: stopTools(): 协同 cancel 等 5s, 其余立刻中断
    Step->>DB: failUnsettledTools + failAssistant(Step interrupted)
    Coord->>DB: settled: Execution.Interrupted(reason="user") + 释放 time_suspended
  end
```

## 路径 A：中途提交 `steer`（不中断当前 Step）

1. **安全入箱与打标记**：当 Step 3 正在运行工具时，用户调用 `Session.prompt`（默认 `delivery: "steer"`）。`SessionInbox.admit` 不等待执行结束、也不争抢 `promote` 锁，直接在 SQLite 事务内插入 `session_inbox` 行并把 `session_v2.doorbell` 置 `1` [E: packages/core/src/session/inbox.ts:185] [E: packages/core/src/session/inbox.ts:201]。
2. **`poke` 不打断运行中 fiber**：`execution.poke(sessionID)` 发现 `executions.get(sessionID)` 已存在，仅将内存标志 `execution.recheck = true` 并立即返回 [E: packages/core/src/session/run-coordinator.ts:295]。Step 3 的流与并发工具不受干扰，完整结算并写入 `Step.Ended` [E: packages/core/src/session/runner/step.ts:391]。
3. **在安全 Step 边界消费**：`SessionRunnerLLM` 递增 `step` 为 `4`、`at = { _tag: "Continue", step: 4 }`、`entering = false` 后回到 `advanceToStep` [E: packages/core/src/session/runner/llm.ts:263]。此时 `reach(at, entering, promotable)` 返回 `"steer"` [E: packages/core/src/session/runner/index.ts:42]：
   - 若用户提交的是 `queue` 项，由于 `reach === "steer"`，`SessionInbox.plan` 返回 `Parked`，留在队列中直到当前回合进入空闲边界（若中途调用 `steerInbox` 改为 `steer`，则同事务重响门铃并 `poke`，在下一个边界立刻提升）[E: packages/core/src/session/inbox.ts:576] [E: packages/core/src/session/session.ts:162]。
   - 若是 `steer` 项，在 `inbox.promote(..., "steer")` 下把第一个控制项之前的所有 `steer` prompt **一次性批量提升**，并只把 `step` 重置为 `1` 一次 [E: packages/core/src/session/inbox.ts:567] [E: packages/core/src/session/runner/llm.ts:247]。
   - 若 `steer` 序列中含 `compaction` 控制项，`plan` 会先执行该压缩，让它前面的 `steer` prompt 原文保留在检查点之后；若遇到 `move` 控制项，则会先完成其前的 `steer` prompt 或停在 `move` 处，绝不让后续项跨越 `move` 边界 [E: packages/core/src/session/inbox.ts:574]。
4. **若 Step 3 恰好准备进入空闲**：即使没有工具续跑（`BetweenTurns`），`drain` 结束回到 `SessionRunCoordinator.loop` 后也会调用 `doorbell.take(key, () => !execution.stopping)`，取走刚才置位的门铃并以 `yieldNow` trampoline 启动下一轮 `drain`，确保零漏接 [E: packages/core/src/session/run-coordinator.ts:130]。

## 路径 B：中途触发 `interrupt`（停止当前执行）

1. **原子静音与可选保留唤醒**：`SessionExecution.interrupt(sessionID, options)` 在 SQLite 事务内执行 [E: packages/core/src/session/execution.ts:342] [E: packages/core/src/session/execution.ts:349]：
   - 若 `options?.resume` 为真，先用 `SessionInbox.boundary(db, sessionID, "control")` 检查是否有待处理控制项或 prompt；
   - **静音门铃** `SessionDoorbell.silence(db, sessionID)`——注意**不会删除 `session_inbox` 中的任何待办行**；
   - 若 `resumable` 为真，再重新敲响门铃；
   - 同步调用 `coordinator.interrupt(sessionID, "user")`。
2. **立即确认，异步清理**：`coordinator.interrupt` 把 `execution.stopping = true`、`execution.interruptionReason = "user"`、递增 `interruptEpoch`，异步 fork `Fiber.interrupt(execution.owner)`，立即返回 `true` [E: packages/core/src/session/run-coordinator.ts:313]。
3. **协同工具停止**：运行中的 `SessionStep` 检测到 `input.interruption?.() === "user"` 后调用 `stopTools()`：对正在等待 `cancel.effect` 的工具触发协同取消并给予 `COOPERATIVE_STOP = "5 seconds"` 窗口自行收尾；其余工具立刻中断；超时后强制中断全部 [E: packages/core/src/session/runner/step.ts:117] [E: packages/core/src/session/runner/step.ts:484]。随后在 uninterruptible 掩码内结算所有未完成工具与 assistant 为 `aborted`（`"Tool execution interrupted"` / `"Step interrupted"`）[E: packages/core/src/session/runner/step.ts:365] [E: packages/core/src/session/runner/step.ts:366]。
4. **终态发布与后继决策**：`SessionExecution` 的 `settled` 钩子取消关联后台 `jobs.cancel(sessionID)`，同事务发布 `Execution.Interrupted { reason: "user" }` 并释放 `time_suspended` [E: packages/core/src/session/execution.ts:292] [E: packages/core/src/session/execution.ts:306]。结算完毕进入 `settle()` 检查门铃：若 `options.resume` 为真（或清理期间又有全新请求入箱敲响了门铃），立即启动继任 busy period；否则删除 map 条目回归空闲 [E: packages/core/src/session/run-coordinator.ts:224] [E: packages/core/src/session/run-coordinator.ts:245]。

## 关键决策点

- **为什么 `interrupt` 绝不删 `session_inbox`**：中断只终止当前运行意图，未投递的输入仍是用户/系统的耐久事实，留给后续显式 `resume`、`poke` 或取消处理。
- **为什么 `interruptEpoch` 必不可少**：若 `interrupt` 恰好发生在 `settle()` 正在异步 `peek(doorbell)` 期间，递增 `interruptEpoch` 迫使 `settle()` 重新读取数据库，杜绝「被停止的旧意图在退出瞬间把自己复活」的竞态 [E: packages/core/src/session/run-coordinator.ts:236] [E: packages/core/src/session/run-coordinator.ts:321]。

## 深入阅读

- 提示词入箱与投递规划：[v2-admission.md](./v2-admission.md)
- Coordinator 与停树：[v2-coordinator.md](./v2-coordinator.md)
- 单 Step 与协同取消：[v2-provider-turn.md](./v2-provider-turn.md)
- SessionInbox 子系统：[inbox.md](../subsystems/session-v2/inbox.md)

## Sources

- `packages/core/src/session/session.ts`
- `packages/core/src/session/inbox.ts`
- `packages/core/src/session/doorbell.ts`
- `packages/core/src/session/execution.ts`
- `packages/core/src/session/run-coordinator.ts`
- `packages/core/src/session/runner/index.ts`
- `packages/core/src/session/runner/llm.ts`
- `packages/core/src/session/runner/step.ts`

## 相关

- [v2-admission.md](./v2-admission.md)
- [v2-coordinator.md](./v2-coordinator.md)
- [v2-provider-turn.md](./v2-provider-turn.md)
- [inbox.md](../subsystems/session-v2/inbox.md)
