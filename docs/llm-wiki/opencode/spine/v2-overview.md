---
id: spine.v2-overview
title: OpenCode 2.x Session Core 总览
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session.ts
  - packages/core/src/session/session.ts
  - packages/core/src/session/inbox.ts
  - packages/core/src/session/doorbell.ts
  - packages/core/src/session/execution.ts
  - packages/core/src/session/run-coordinator.ts
  - packages/core/src/session/runner/llm.ts
  - packages/core/src/session/runner/step.ts
  - packages/core/src/session/projector.ts
  - specs/v2/session.md
symbols: [Session, SessionInbox, SessionDoorbell, SessionExecution, SessionRunCoordinator, SessionRunnerLLM, SessionStep, SessionProjector]
related:
  - spine.v2-admission
  - spine.v2-coordinator
  - spine.v2-provider-turn
  - spine.v2-context-epoch
  - spine.v2-event-sourcing
  - spine.trace-first-prompt
  - ref.data-model
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.6.7 的 Session Core 将「持久输入入箱（`SessionInbox` + `SessionDoorbell`）」「进程本地执行协调（`SessionExecution` + `SessionRunCoordinator`）」「Location 作用域的单步运行器（`SessionRunnerLLM` + `SessionStep`）」和「事务内事件投影（`SessionProjector`）」严格分离：每个 Step 都从 SQLite 重载历史并发起一次显式 `llm.stream`，彻底摒弃内存工具循环。

## 能回答的问题

1. Session Core 中哪些服务是全局单例、哪些是 Location 作用域？
2. `Session.make` 的 ID 绑定操作与全局 `Session.Service` 门面是如何分工的？
3. 持久入箱、`session_v2.(time_suspended, doorbell)` 与进程本地协调器之间遵循怎样的不变量？
4. 为什么 OpenCode 坚持「无内存工具循环」，且每次工具结果后都从数据库重载历史？
5. Session Core 涉及哪些核心子流程与数据表？

## Session Core 分层架构图

```mermaid
flowchart TB
  subgraph Global["进程全局层 (Host Scope)"]
    Facade["Session.Service<br/>(packages/core/src/session.ts)"]
    Ops["Session.make / forSession<br/>(session/session.ts)"]
    Inbox["SessionInbox.Service<br/>(session_inbox 表)"]
    Doorbell["SessionDoorbell<br/>(session_v2.time_suspended + doorbell)"]
    Exec["SessionExecution.Service<br/>(写前认领 + 结算 + subagentReport)"]
    Coord["SessionRunCoordinator<br/>(同 Session 合并 / 跨 Session 并发)"]
    Bus["Bus.Service<br/>(SQLite immediate tx + PubSub)"]
    Proj["SessionProjector<br/>(session_v2 / session_message / session_part)"]
    Restart["SessionRestart<br/>(启动扫 unclaimed time_suspended)"]
  end

  subgraph Loc["Location 作用域层 (Instance per Location.Ref)"]
    Runner["SessionRunnerLLM<br/>(advanceToStep + runStep)"]
    Step["SessionStep.attempt<br/>(单次 LLM.stream + 并发本地工具)"]
    Ctx["SessionContext + InstructionState<br/>(select / load / value deltas)"]
    Req["SessionModelRequest<br/>(hook / media budget / transport)"]
    Cmp["SessionCompaction<br/>(auto / background / overflow / native)"]
    Tool["Tool.Service + CodeMode<br/>(direct / execute REPL / durable)"]
  end

  Facade --> Ops
  Ops --> Inbox
  Inbox --> Bus
  Inbox --> Doorbell
  Bus --> Proj
  Ops --> Exec
  Exec --> Coord
  Coord -- "drain 启动时解析 Location" --> Runner
  Runner --> Ctx
  Runner --> Cmp
  Runner --> Step
  Step --> Req
  Step --> Tool
  Step --> Bus
  Restart --> Exec
```

## 核心不变量与职责边界

1. **ID 绑定操作与全局门面分离**：`packages/core/src/session.ts` 的全局 `Session.Service` 负责集合操作（`list`、`create`、`fork`、`remove`、`move`、`log`、`generate`、`command`、`diff` 等）并把单 Session 操作委派给 `Session.make()` 返回的 `operations` 与 `forSession(id)` [E: packages/core/src/session.ts:309] [E: packages/core/src/session.ts:538]。ID 绑定的 `Session` 句柄不缓存投影快照，也不锁定旧 Location 的 runner，移动后自动经由 `instances.provide(session)` 解析到新位置 [E: packages/core/src/session/session.ts:201]。
2. **入箱与执行彻底解耦**：`Session.prompt` 发布的 `session.inbox.enqueued` 在同一 SQLite 事务内插入 `session_inbox` 行并（若 `resume !== false`）敲响持久门铃 `SessionDoorbell.ring` [E: packages/core/src/session/inbox.ts:201]。`session_inbox` 只保留未消费的待办工作；`session.inbox.delivered` 投影在同一个事务中删除入箱行并插入可见消息 [E: packages/core/src/session/projector.ts:1099]。
3. **写前认领与持久门铃**：`(time_suspended, doorbell)` 四个组合完整刻画 Session 的运营状态：`NULL/false`（空闲）、`NULL/true`（响铃待认领）、`set/false`（正在 drain）、`set/true`（正在 drain 且有合并唤醒）[E: packages/core/src/session/doorbell.ts:36]。所有执行认领与状态切换都保持 `time_updated` 不变，避免后台记账扰动会话列表排序 [E: packages/core/src/session/doorbell.ts:43]。
4. **进程本地执行与崩溃恢复**：`SessionExecution` 只按 `sessionID` 寻址，不接受 Location 参数，仅在 drain 启动时通过 `SessionStore` 与 `LocationServiceMap` 解析 Location 服务图 [E: packages/core/src/session/execution.ts:204] [E: packages/core/src/session/execution.ts:211]。正常完成、失败或用户中断释放认领（`time_suspended = null`）；服务关闭中断（`reason: "shutdown"`）与进程崩溃保留认领，由下次受管服务启动时 `SessionRestart` 扫出并续跑 [E: packages/core/src/session/execution.ts:297]。
5. **无内存工具循环**：`SessionRunnerLLM` 的每个 Step 只执行一次显式 `llm.stream` 调用；本地工具在收到完整 `tool-call` 事件且 `Tool.Called` 落盘后并发启动，全部终态写回数据库后，下一 Step 重新从 SQLite 读取历史、解析模型与指令状态并物化工具快照 [E: AGENTS.md:233] [E: packages/core/src/session/runner/step.ts:146]。
6. **最小耐久事件与投影分离**：耐久事件只记录不可约简的新事实，`SessionProjector` 在事件提交事务内同步更新 `session_v2`、`session_message`、`session_part`（默认每条 assistant part 独立成行）、`session_inbox` 与 `instruction_state` [E: packages/core/src/session/projector.ts:630] [E: packages/core/src/session/projector.ts:992]。
7. **术语规范**：在 OpenCode 2.6.7 中，一次逻辑 LLM 调用称为 **Step**（其耐久记录仅覆盖模型可见的跨度，内部可因重试、续传、媒体裁剪、签名修正或溢出压缩产生多次 **Physical Attempt**）；`turn` 保留给从输入提升到会话进入空闲为止的完整助手回合 [E: AGENTS.md:236]。

## 五大子流程导览

| 子流程 | 权威文档 | 核心模块 |
|---|---|---|
| 提示词入箱、幂等与门铃 | [v2-admission.md](./v2-admission.md) | `session.ts`, `session/session.ts`, `session/inbox.ts`, `session/doorbell.ts`, `session/prompt.ts` |
| 执行协调、认领、停树与重启恢复 | [v2-coordinator.md](./v2-coordinator.md) | `session/execution.ts`, `session/run-coordinator.ts`, `session/stop-tree.ts`, `session/execution/restart.ts` |
| 单 Step、多次 Physical Attempt 与工具并发 | [v2-provider-turn.md](./v2-provider-turn.md) | `session/runner/llm.ts`, `session/runner/step.ts`, `session/model-request.ts`, `session/model-transport.ts` |
| 指令值增量、CWD 指令与 Epoch 生命周期 | [v2-context-epoch.md](./v2-context-epoch.md) | `session/context.ts`, `session/instruction-state.ts`, `session/instructions.ts`, `session/cwd-instructions.ts`, `session/system-prompt.ts` |
| 耐久事件提交、投影与单编码 `EventFeed` | [v2-event-sourcing.md](./v2-event-sourcing.md) | `bus.ts`, `event/sql.ts`, `session/projector.ts`, `server/src/event-feed.ts` |

## 端到端走读索引

- 首次提示词完整链路：[trace-first-prompt.md](./trace-first-prompt.md)
- 本地工具调用与 Code Mode 执行：[trace-tool-call.md](./trace-tool-call.md)
- 回合中途 steer 与中断：[trace-steer-mid-turn.md](./trace-steer-mid-turn.md)
- 上下文分类、压缩与溢出恢复：[trace-compaction-overflow.md](./trace-compaction-overflow.md)

## 说明与差异提示

- 仓库内 `specs/v2/session.md` 是当前语义概览，但代码实现已进一步演进（例如持久门铃 `SessionDoorbell` 原子化唤醒、`session_part` 分行存储、背景预计算压缩等），具体行为一律以 `packages/core/src/session/` 源码为准。

## Sources

- `packages/core/src/session.ts`
- `packages/core/src/session/session.ts`
- `packages/core/src/session/inbox.ts`
- `packages/core/src/session/doorbell.ts`
- `packages/core/src/session/execution.ts`
- `packages/core/src/session/run-coordinator.ts`
- `packages/core/src/session/runner/llm.ts`
- `packages/core/src/session/runner/step.ts`
- `packages/core/src/session/projector.ts`
- `specs/v2/session.md`
- `AGENTS.md`

## 相关

- [v2-admission.md](./v2-admission.md)
- [v2-coordinator.md](./v2-coordinator.md)
- [v2-provider-turn.md](./v2-provider-turn.md)
- [v2-context-epoch.md](./v2-context-epoch.md)
- [v2-event-sourcing.md](./v2-event-sourcing.md)
- [trace-first-prompt.md](./trace-first-prompt.md)
- [data-model.md](../reference/data-model.md)
