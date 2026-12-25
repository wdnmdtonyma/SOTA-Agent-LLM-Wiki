---
id: session-v2.subagents-background
title: 子代理作业、报告暂扣与后台任务协调
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/subagent-job.ts
  - packages/core/src/session/subagent-depth.ts
  - packages/core/src/session/subagent-completion.ts
  - packages/core/src/session/execution/subagent-report.ts
  - packages/core/src/session/background.ts
  - packages/core/src/session/background-result.ts
  - packages/core/src/session/stop-tree.ts
symbols:
  - SubagentJob
  - SubagentJob.Service
  - SubagentJob.start
  - SubagentJob.rehydrate
  - SubagentDepth
  - SubagentDepth.reached
  - SubagentCompletion
  - SubagentCompletion.NO_TEXT
  - SubagentCompletion.texts
  - SubagentCompletion.clean
  - SubagentCompletion.truncate
  - SubagentCompletion.line
  - SubagentCompletion.deliver
  - SubagentReport
  - SubagentReport.shouldHoldOutcome
  - SubagentReport.make
  - SessionBackground
  - SessionBackground.outstanding
  - SessionBackground.pendingInbox
  - SessionBackground.pendingInboxTree
  - SessionBackground.blocking
  - SessionBackground.list
  - BackgroundResult
  - BackgroundResult.render
  - SessionStopTree
  - SessionStopTree.make
related:
  - tool.subagent
  - execution.background
  - spine.v2-coordinator
  - session-v2.inbox
  - session-v2.compaction
  - session-v2.location-wiring
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 通过 `SubagentJob`、`SubagentDepth`、`SubagentReport`、`SubagentCompletion`、`SessionBackground`、`BackgroundResult` 与 `SessionStopTree` 协同管理后台子代理生命周期：保证子代理只有在自身子树不再有阻塞性后台工作或待办 inbox 时才向父会话投递 `<background-result>` 报告，并支持重启后以 held job 形式恢复。

## 能回答的问题

- 子代理嵌套深度上限默认是多少，如何计算和配置？
- 为什么子代理回合结束后可能处于 held（暂扣）状态而不立即报告给父会话？
- `SessionBackground.outstanding` 与 `SessionBackground.blocking` 在计算子树未完工作时有何差异？
- `SubagentReport.prepare` 如何在 `Bus.publish` 的 `BEGIN IMMEDIATE` 事务内安全提交 outbox 报告？
- 取消一个已进入 held 空闲态的子代理时，`cancelHook` 与 `SessionStopTree` 怎样避免误发成功报告或惊醒父会话？

## 职责边界

- `SubagentJob`（Global `@opencode/SubagentJob`）：把子代理执行包装成 `Job`（`type: "subagent"`, `background: true`），并在启动时绑定全局 context 以防滞留调用方 Location；`rehydrate` 在进程重启后以 `held: true` 恢复未认领的运行中子代理。[E: packages/core/src/session/subagent-job.ts:20] [E: packages/core/src/session/subagent-job.ts:107] [E: packages/core/src/session/subagent-job.ts:145]
- `SubagentDepth`：沿 `parentID` 向上回溯判断是否超出 `experimental.subagent_depth`（默认 `2`）。[E: packages/core/src/session/subagent-depth.ts:8] [E: packages/core/src/session/subagent-depth.ts:13]
- `SubagentReport`（coordinator 内部工厂）：追踪每段执行的 `startedSeq`/`boundGeneration`，在结算时决定暂扣（hold）或立即写入 outbox 并在事务外投递到父 inbox。[E: packages/core/src/session/execution/subagent-report.ts:87] [E: packages/core/src/session/execution/subagent-report.ts:381]
- `SubagentCompletion` 与 `BackgroundResult`：提取最终 assistant 文本（无文本回落 `NO_TEXT`），格式化 `<background-result ...>` XML 块，以 `steer` 方式写入父 inbox 并在投递后调 `jobs.completeBackground`。[E: packages/core/src/session/subagent-completion.ts:10] [E: packages/core/src/session/subagent-completion.ts:26] [E: packages/core/src/session/subagent-completion.ts:60] [E: packages/core/src/session/background-result.ts:3]
- `SessionBackground`：统一查询某个会话及其后代子树上的 `outstanding`、`blocking`、`pendingInbox` 与过滤列表 `list`。[E: packages/core/src/session/background.ts:42] [E: packages/core/src/session/background.ts:157] [E: packages/core/src/session/background.ts:218] [E: packages/core/src/session/background.ts:259]
- `SessionStopTree`：递归停止会话拥有的待办 inbox、后台作业、活跃执行及全部后代，并在停机期间打上 `CodeModeAgents.markStopping` 抑制迟到回报。[E: packages/core/src/session/stop-tree.ts:23]

## 数据模型与状态语义

| 组件 / 状态 | 关键字段/行为 | 源码位置 |
|---|---|---|
| `Recovery` (`kind: "subagent"`) | `parentSessionID`, `childSessionID`, `agent`, `description`, 可选 `afterSeq` | `subagent-job.ts:13`, `subagent-report.ts:413` |
| `shouldHoldOutcome(outcome)` | 今日仅对 `outcome.type === "succeeded"` 返回 `true`；失败与取消立即报告 | `subagent-report.ts:50` |
| `PendingInbox` | `{ sessionID, type: "user" \| "synthetic", delivery: "steer" \| "queue" }` | `background.ts:95` |
| `BlockingItem` | 联合类型：`job`（未消费的非 persistent 作业）\| `inbox`（可提升待办）\| `active`（活跃非 stopping 后代） | `background.ts:101` |
| `BackgroundResult.render` | `<background-result ${attributes}>\n${body}\n</background-result>` | `background-result.ts:3` |
| `SubagentCompletion.line` | 支持 `codemode`、`shell`、`image`、`video`、`subagent` 五类行格式 | `subagent-completion.ts:51` |

## 控制流

### 1. 作业启动、取消与重启恢复（`SubagentJob` / `SessionStopTree`）

1. `SubagentJob.start` 以 `childSessionID` 为 job ID 启动 `execution.resume(id, { continued })`，随后阻塞在 `jobs.awaitHeld(id)` 上，使 job 记录跨空闲回合保持 `running` 直到报告确认或取消。[E: packages/core/src/session/subagent-job.ts:56] [E: packages/core/src/session/subagent-job.ts:97] [E: packages/core/src/session/subagent-job.ts:99]
2. `interruptOnCancel` 在 fiber 被中断时检查 `jobs.isCancelled(id)`，仅在真正被取消时调用 `execution.interrupt(id)`。[E: packages/core/src/session/subagent-job.ts:22] [E: packages/core/src/session/subagent-job.ts:27]
3. `cancelHook` 处理**已空闲但仍 held** 的子代理：若活跃则交由运行中断路径处理；若空闲，则判断 `!quiet && isCancelled(id)` 作为 `report` 标记（quiet 或 teardown 取消不发报告），并调用 `execution.cancelIdleSubagent(id, stop, { report })`（除非已在 `CodeModeAgents.isStopping`，否则运行 `stopTree`）。[E: packages/core/src/session/subagent-job.ts:33] [E: packages/core/src/session/subagent-job.ts:43] [E: packages/core/src/session/subagent-job.ts:47] [E: packages/core/src/session/subagent-job.ts:53]
4. `SessionStopTree.stopTree` 先 `markStopping(sessionID)`，循环取消待办 inbox、给已知子会话打 `markStopping`、以 `{ quiet: true }` 取消作业、中断并等待会话退出、递归 `stopTree(child)`，直到无剩余 inbox、不再活跃且无新增子会话。[E: packages/core/src/session/stop-tree.ts:25] [E: packages/core/src/session/stop-tree.ts:33] [E: packages/core/src/session/stop-tree.ts:53]

### 2. 子树工作判定（`SessionBackground`）

- `outstanding` 返回本会话及全部后代的 `runningBackground`（**包含** persistent shell，因为停止子代理时必须一并停止），再补充未由 job 记录覆盖的 `active` 后代（排除已 `cancelled` 的 job）。[E: packages/core/src/session/background.ts:42] [E: packages/core/src/session/background.ts:74]
- `blocking` 用于**报告暂扣判定**，按顺序汇总：未消费且**排除 persistent shell**（`ShellPersistent.isMarked`）的 `unacknowledgedBackground` → `pending` inbox 可提升提示 → 活跃非 stopping 后代（若 `deps.active` 为 Effect，刻意在读取 `pending` **之后**求值，以防并发 settle 与 promotion 被旧快照漏掉）。[E: packages/core/src/session/background.ts:218] [E: packages/core/src/session/background.ts:223] [E: packages/core/src/session/background.ts:245]

### 3. 报告暂扣、双阶段提交与重检（`SubagentReport`）

1. **资格与暂扣循环（`prepare`）**：自动化运行会话（`Automation.isRunSession`）与无 live job 的 Code Mode `agent()` 会话默认静默结束；若 `shouldHoldOutcome(outcome)` 为真且符合资格，在 `settledVersion` 乐观版本循环内检查 `blockingFor(sessionID)`；只要非空就登记 `held` 并调 `jobs.hold`（若无 live job 则创建 `held: true` 占位 job），只提交 `store.release(sessionID)` 而不生成报告。[E: packages/core/src/session/execution/subagent-report.ts:381] [E: packages/core/src/session/execution/subagent-report.ts:388] [E: packages/core/src/session/execution/subagent-report.ts:392] [E: packages/core/src/session/execution/subagent-report.ts:409]
2. **事务内 `commit` + 事务外 `deliver`**：当无需暂扣时，`prepare` 返回供 `Bus.publish` `BEGIN IMMEDIATE` 事务执行的 `commit`（仅做纯扁平 DB 操作：释放会话、校验父会话存在且无已关闭 worker 祖先、经 `resolveBody` 生成结果文本——成功时读取 `startedSeq` 之后的最终 assistant 文本——并调 `jobs.recordSubagentReport` 写入 outbox），禁止在 `commit` 内触碰 `Job` 的 `SynchronizedRef` 或开启嵌套事务；随后由 `deliver` 在 `Effect.uninterruptible` 中投递。[E: packages/core/src/session/execution/subagent-report.ts:463] [E: packages/core/src/session/execution/subagent-report.ts:493] [E: packages/core/src/session/execution/subagent-report.ts:498]
3. **投递（`deliverReport`）**：调用 `SubagentCompletion.deliver` 将 `synthetic`（`delivery: "steer"`, `wake: true`）写入父 inbox；遇到 `SessionInbox.LifecycleConflict` 时保留 outbox 行以免丢报告，遇到父会话已被删除（`Session.NotFoundError` 或复查缺失 defect）则 `completeBackground`；仅当父会话未处于 `revert` 且无停机祖先时 `poke` 父会话；最终在 `ensuring` 中对仍处于 `running` 的 job 执行 `unhold`。[E: packages/core/src/session/execution/subagent-report.ts:149] [E: packages/core/src/session/execution/subagent-report.ts:162] [E: packages/core/src/session/execution/subagent-report.ts:166] [E: packages/core/src/session/execution/subagent-report.ts:201] [E: packages/core/src/session/execution/subagent-report.ts:220]
4. **唤醒重检（`recheck` / `recheckAll`）**：任何后台作业或子会话结算后，`recheckAll` 递增 `settledVersion` 并逐个检查 `held` 子代理；若子代理正活跃则挂在 `awaitIdle` 上结束后重检；若 `restart === true` 且自身有待办 inbox 则响铃重启自己；否则在 `blockingFor` 清空时经 `finishHeld` / `settleHeldReport` 结算并投递。[E: packages/core/src/session/execution/subagent-report.ts:295] [E: packages/core/src/session/execution/subagent-report.ts:306] [E: packages/core/src/session/execution/subagent-report.ts:328] [E: packages/core/src/session/execution/subagent-report.ts:335] [E: packages/core/src/session/execution/subagent-report.ts:340]
5. **取消空闲暂扣（`cancelIdle`）**：先删除 `held` 记录再停子树，防止停止监听回调反向发出成功报告；仅在 `report === true` 时以 `"cancelled"` 结算并写入报告。[E: packages/core/src/session/execution/subagent-report.ts:358] [E: packages/core/src/session/execution/subagent-report.ts:363]

## 设计动机与权衡

- **隔离的 `shouldHoldOutcome` 策略点**：目前仅暂扣成功回合，失败或取消立即汇报；将判断收敛为单行谓词，未来若需对失败回合也暂扣，无需改动 defer/recheck 流程。[E: packages/core/src/session/execution/subagent-report.ts:50]
- **持久 shell 排除出 blocking 但保留在 outstanding**：长期驻留的后台服务 shell 不应阻塞子代理交差，但父方显式停止子代理树时必须连同持久 shell 一并清理。[E: packages/core/src/session/background.ts:223]
- **游标防重放**：重启恢复的 held 记录可能没有 `startedSeq`（`undefined`），此时 `resolveBody` 只取最后一条 assistant 消息，避免把整段旧历史当作本次结果重复汇报。[E: packages/core/src/session/execution/subagent-report.ts:127]

## gotcha

- `SubagentReport.prepare` 的 `commit` 在 `Bus.publish` 的 `BEGIN IMMEDIATE` 事务中执行，若意外调用涉及 `SynchronizedRef` 或嵌套事务的逻辑会造成死锁。[E: packages/core/src/session/execution/subagent-report.ts:463]
- `SubagentDepth.reached` 读取 `experimental.subagent_depth` 缺省 `2`，计数循环从 `0` 到 `< limit`，因此 `limit = 2` 允许父 → 子 → 孙共两层子代后拒绝继续派生。[E: packages/core/src/session/subagent-depth.ts:13] [E: packages/core/src/session/subagent-depth.ts:15]
- `SubagentReport` 发现父会话处于 `parent.revert` 时仍会投递消息进 inbox，但跳过 `poke` 避免打破回滚静音。[E: packages/core/src/session/execution/subagent-report.ts:220]
- `cancelIdle` 若遇 `jobState.mode === "none"` 且 `outcome === "cancelled"` 会直接清理不发报告，避免无 job 占位的内部暂扣向父会话发送意外取消通知。[E: packages/core/src/session/execution/subagent-report.ts:247]

## Sources

- `packages/core/src/session/subagent-job.ts`
- `packages/core/src/session/subagent-depth.ts`
- `packages/core/src/session/subagent-completion.ts`
- `packages/core/src/session/execution/subagent-report.ts`
- `packages/core/src/session/background.ts`
- `packages/core/src/session/background-result.ts`
- `packages/core/src/session/stop-tree.ts`

## 相关

- [Subagent 工具](../../surface/tools/subagent.md)
- [后台任务执行](../execution/background.md)
- [V2 Coordinator 脊柱](../../spine/v2-coordinator.md)
- [Inbox](./inbox.md)
- [V2 自动/溢出与后台压缩](./compaction.md)
- [Location 服务图装配与生命周期](./location-wiring.md)
