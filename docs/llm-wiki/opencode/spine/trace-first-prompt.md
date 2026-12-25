---
id: spine.trace-first-prompt
title: 端到端走读：首次提示词
kind: flow
tier: T0
v: v2
source:
  - packages/cli/src/run/run.ts
  - packages/cli/src/run/noninteractive.ts
  - packages/server/src/handlers/session.ts
  - packages/core/src/session/session.ts
  - packages/core/src/session/inbox.ts
  - packages/core/src/session/doorbell.ts
  - packages/core/src/session/execution.ts
  - packages/core/src/session/runner/llm.ts
  - packages/core/src/session/runner/step.ts
  - packages/core/src/session/runner/publish-stream-event.ts
symbols: [runNonInteractivePrompt, SessionHandler, Session, SessionInbox, SessionExecution, SessionRunnerLLM, SessionStep]
related:
  - spine.cli-to-session
  - spine.v2-admission
  - spine.v2-coordinator
  - spine.v2-provider-turn
  - spine.v2-event-sourcing
  - cli.run
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本走读追踪一条全新的 `opencode run "Explain this repo"` 从 CLI 启动、先连 SSE、提交 `POST /api/session/:sessionID/prompt`、原子入箱与敲响门铃，到后台 `SessionRunnerLLM` 完成首个 Step、生成标题并回放终态的完整实时链路。

## 能回答的问题

1. `opencode run` 为什么必须在 `POST /prompt` 之前先建立并确认 `/api/event` SSE 流？
2. 首次提示词在 HTTP 响应返回时完成了哪些持久化，又延后了哪些执行？
3. 初次同步 `InstructionState` 与异步生成会话标题各自发生在哪个节点？
4. 流式 text delta 为什么不会写入 SQLite，而 `Step.Started` / `Text.Ended` / `Step.Ended` 会落盘？
5. 客户端如何判定首次提示词连同其后台子作业已经真正结束？

## 端到端时序图

```mermaid
sequenceDiagram
  autonumber
  participant Run as opencode run (noninteractive.ts)
  participant Srv as @opencode/server
  participant Ses as Session / SessionInbox
  participant DB as SQLite (Bus + Projector)
  participant Exec as SessionExecution / Coordinator
  participant Runner as SessionRunnerLLM (Location)
  participant Step as SessionStep / AI.stream

  Run->>Srv: GET /api/event (等待首帧 server.connected)
  Srv-->>Run: server.connected { stream }
  Run->>Srv: POST /api/session/:id/prompt (id=msg_..., delivery=steer)
  Srv->>Ses: SessionHandler -> session.prompt()
  Ses->>Ses: reconcile() 未命中 -> prepare() (awaitActivation + hook + materialize)
  Ses->>DB: tx: InboxEnqueued + INSERT session_inbox + doorbell=1
  Ses->>Exec: execution.poke(sessionID)
  Srv-->>Run: HTTP 200 { data: SessionInbox.User }
  Run->>Srv: POST /api/experimental/session/:id/wait
  Exec->>DB: tx: Execution.Started + claimAndTake(time_suspended, doorbell=0)
  Exec->>Runner: drain(Fresh, forced=false)
  Runner->>Runner: plugins.awaitActivation + InstructionState.prepare(initial=true)
  Runner->>DB: tx: InboxDelivered -> DELETE session_inbox + INSERT user message
  Runner-->>Runner: fork title.generate (无父会话且无标题)
  Runner->>Step: SessionStep.attempt() + fork snapshot.capture()
  Step->>Step: llm.stream() -> Text.Started / Delta (100ms batch) / Ended
  Step->>DB: Step.Ended (usage, cost, snapshot, files)
  Runner-->>Exec: Complete
  Exec->>DB: tx: Execution.Succeeded + release time_suspended
  Srv-->>Run: wait() 返回 + SSE 推终态
```

## 分步走读

1. **客户端先建流再入箱**：`runNonInteractive`（`packages/cli/src/run/run.ts`）通过 `resolveSessionTarget` 创建或定位目标 Session [E: packages/cli/src/run/run.ts:98]，进入 `runNonInteractivePrompt`（`packages/cli/src/run/noninteractive.ts`）。它立即订阅 `client.event.subscribe` 并等待 `stream.next()` 返回首帧 `server.connected`，否则直接失败 [E: packages/cli/src/run/noninteractive.ts:73]。接着生成客户端幂等消息 ID `SessionMessage.ID.create()` [E: packages/cli/src/run/noninteractive.ts:75]。
2. **提交 HTTP 请求**：客户端以 `delivery: "steer"` 调用 `client.session.prompt`（对应 `POST /api/session/:sessionID/prompt`）[E: packages/cli/src/run/noninteractive.ts:246] [E: packages/protocol/src/groups/session.ts:384]。`SessionHandler` 转换参数并调用全局 `session.prompt` [E: packages/server/src/handlers/session.ts:351]。
3. **幂等检查与准备**：`Session.prompt` 验证 Session 存在且未关闭，先调 `admission.reconcile` 确认 `messageID` 尚未存在；随后在可中断掩码内进入目标 Location 执行 `SessionPrompt.prepare`（等待插件激活 → 触发 `session.prompt` 钩子 → 物化附件/图片/skill）[E: packages/core/src/session/session.ts:173] [E: packages/core/src/session/prompt.ts:34]。
4. **原子入箱并立即返回 HTTP 200**：`SessionInbox.admit` 发布 `session.inbox.enqueued`，在同一个 SQLite `immediate` 事务内插入 `session_inbox` 行并把 `session_v2.doorbell` 置 `1` [E: packages/core/src/session/inbox.ts:185] [E: packages/core/src/session/inbox.ts:201]。接着调用非阻塞 `execution.poke(sessionID)` [E: packages/core/src/session/session.ts:167]；HTTP 响应立刻返回 `SessionInbox.User`，**不等模型生成结束**。客户端随后并发回复已有权限/表单，再调用 `client.experimental.session.wait` 阻塞等待空闲 [E: packages/cli/src/run/noninteractive.ts:272]。
5. **认领与开启 drain**：`coordinator.poke` 发现 Session 当前空闲且门铃响起，在 `yieldNow` 后的下一 tick 启动执行 fiber [E: packages/core/src/session/run-coordinator.ts:169] [E: packages/core/src/session/run-coordinator.ts:295]。`started` hook 在同一事务里发布 `SessionEvent.Execution.Started` 并执行 `claimAndTake`（写入 `time_suspended`、清零 `doorbell`）[E: packages/core/src/session/execution.ts:125] [E: packages/core/src/session/execution.ts:248]。
6. **初次基线同步与输入提升**：`SessionRunnerLLM.drain` 等待插件激活、清理无孤儿后进入 `advanceToStep`。`prepareContext` 并发读取所有指令源并由 `InstructionState.prepare` 写入首个 `instruction_state` 与 `instruction_blob`（`initial: true`，无 `<system-update>` 文本）[E: packages/core/src/session/runner/llm.ts:282] [E: packages/core/src/session/instruction-state.ts:58]。紧接着 `inbox.promote` 发布 `session.inbox.delivered`，事务内删除 `session_inbox` 行并插入 `user` 消息 [E: packages/core/src/session/runner/llm.ts:235] [E: packages/core/src/session/projector.ts:1099]。由于 `promoted > 0` 且这是无父会话的新对话，在 `FiberMap` 中异步 fork `title.generate`（先解析完主模型，确保主模型不可用时不浪费标题请求）[E: packages/core/src/session/runner/llm.ts:244]。
7. **首个 Step 流式输出**：`runStep` 先过 `auto` 压缩阈值检查，构造 `SessionModelRequest.primary` 后调用 `SessionStep.attempt` [E: packages/core/src/session/runner/llm.ts:308] [E: packages/core/src/session/runner/llm.ts:333]。`attempt` 并行 fork `snapshots.capture()` 与 `llm.stream(...)` [E: packages/core/src/session/runner/step.ts:85] [E: packages/core/src/session/runner/step.ts:146]。当首个输出事件（如 `text-start`）到达时，先等待起始快照完成，再发布 `Step.Started`（插入 `session_message` assistant 外壳）与 `Step.FirstToken` [E: packages/core/src/session/runner/publish-stream-event.ts:140] [E: packages/core/src/session/runner/publish-stream-event.ts:166]。文本 delta 通过 `100 ms` 节流器批处理（首块立即发，后续每 100 ms 合并）发布为非耐久事件经 `EventFeed` 推送到客户端，不落盘；`text-end` 时发布耐久 `Text.Ended` 写入 `session_part` [E: packages/core/src/session/runner/publish-stream-event.ts:114] [E: packages/core/src/session/runner/publish-stream-event.ts:263]。
8. **结束 Step 与结算空闲**：流到达 `finish` 后捕获结束快照、计算 diff 文件清单与 `SessionUsage.record` 费用，发布 `Step.Ended` [E: packages/core/src/session/runner/step.ts:391]。因无本地工具调用，`needsContinuation = false`，`advanceToStep` 进入 `BetweenTurns` 并触发 `experimental.idle` 钩子；确认无新输入后返回 `DrainResult.Complete` [E: packages/core/src/session/runner/llm.ts:211]。`SessionExecution` 的 `settled` 钩子发布 `Execution.Succeeded` 并同事务释放 `time_suspended` [E: packages/core/src/session/execution.ts:292] [E: packages/core/src/session/execution.ts:306]。
9. **客户端收口退出**：`runNonInteractivePrompt` 的 `wait()` 返回后检查投影出的 `idle` 消息以及该提示词启动的后台作业（忽略 `persistent: true` 的持久 shell），全部清空后退出 [E: packages/cli/src/run/noninteractive.ts:272]。

## 关键决策点

- **为什么客户端必须在 `POST /prompt` 前完成 SSE 建连**：否则快速完成的流式 delta、权限询问或表单请求可能在建连前就已发过（`/api/event` 是易失性实时流，不重放历史 delta）。
- **为什么 `title.generate` 在 `loadContext` 之后 fork**：若主模型解析失败（如未配置凭据），可以直接让 Step 报错退出而不会白发一次标题生成请求 [E: packages/core/src/session/runner/llm.ts:244]。

## 深入阅读

- 从 CLI 到 Session：[cli-to-session.md](./cli-to-session.md)
- 提示词入箱细节：[v2-admission.md](./v2-admission.md)
- 单 Step 与重试：[v2-provider-turn.md](./v2-provider-turn.md)
- `opencode run` 文档：[run.md](../surface/cli/run.md)

## Sources

- `packages/cli/src/run/run.ts`
- `packages/cli/src/run/noninteractive.ts`
- `packages/protocol/src/groups/session.ts`
- `packages/server/src/handlers/session.ts`
- `packages/core/src/session/session.ts`
- `packages/core/src/session/prompt.ts`
- `packages/core/src/session/inbox.ts`
- `packages/core/src/session/doorbell.ts`
- `packages/core/src/session/execution.ts`
- `packages/core/src/session/run-coordinator.ts`
- `packages/core/src/session/runner/llm.ts`
- `packages/core/src/session/runner/step.ts`
- `packages/core/src/session/runner/publish-stream-event.ts`
- `packages/core/src/session/instruction-state.ts`
- `packages/core/src/session/projector.ts`

## 相关

- [cli-to-session.md](./cli-to-session.md)
- [v2-admission.md](./v2-admission.md)
- [v2-coordinator.md](./v2-coordinator.md)
- [v2-provider-turn.md](./v2-provider-turn.md)
- [v2-event-sourcing.md](./v2-event-sourcing.md)
- [run.md](../surface/cli/run.md)
