---
id: tool.plan-goal
title: Plan 与 Goal 插件
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/plugin/plan.ts
  - packages/core/src/plugin/goal.ts
  - packages/core/src/plugin/goal/kickoff.txt
  - packages/core/src/plugin/goal/continuation.txt
  - packages/core/src/plugin/goal/judge.txt
  - packages/core/src/plugin/goal/reminder.txt
  - packages/schema/src/goal.ts
symbols: [PlanPlugin, GoalPlugin]
related: [subsys.tools.v2, agent.builtins, plugin-api.v2-hooks, integrations.commands, session-v2.compaction, session-v2.inbox, persistence.eventing, ref.tool-catalog, ref.permission-actions, ref.events]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `PlanPlugin`（`opencode.plan`）与 `GoalPlugin`（`opencode.goal`）**均不注册任何模型侧 LLM 工具**；前者通过 agent 变换与 `tool.execute.after` 钩子实现只读计划模式，后者通过 `/goal` 命令、RPC、`experimental.idle`/`experimental.step` 钩子与会话事件流驱动跨轮次目标评审循环。

## 能回答的问题

- `PlanPlugin` 和 `GoalPlugin` 是否向模型暴露 `plan_exit`、`plan_enter` 或 `goal` 等工具？
- `PlanPlugin` 怎样限制 Plan 模式仅可写 `~/.opencode/plan/*`，并重写越界写入错误信息？
- `/goal` 支持哪些子命令，状态保存在哪里，RPC 事件如何通知客户端？
- `GoalPlugin` 的评审循环（`experimental.idle`）如何处理后台作业、上下文溢出、重启恢复和停滞检测？
- 压缩（compaction）后，`experimental.step` 钩子如何确保模型仍记得当前目标？

## 1. Identity（注册项总览）

两枚插件均未调用 `ctx.tool.transform` / `editor.add`，不向模型暴露任何 wire tool：

| 插件 | Plugin ID | 装配位置 | 实际注册的能力 |
|---|---|---|---|
| `PlanPlugin.Plugin` | `opencode.plan` `[E: packages/core/src/plugin/plan.ts:23]` | `packages/core/src/plugin/internal.ts:233` | `ctx.agent.transform`（更新 `plan` agent）、`ctx.tool.hook("execute.after")` |
| `GoalPlugin.Plugin` | `opencode.goal` `[E: packages/core/src/plugin/goal.ts:50]` | `packages/core/src/plugin/internal.ts:235` | `ctx.rpc.register(Goal.Definition)`、`ctx.command.transform`（`/goal`）、`ctx.session.hook("experimental.idle")`、`ctx.session.hook("experimental.step")`、`ctx.event.subscribe`（9 类会话事件）、启动清扫协程 |

## 2. `PlanPlugin` 详情

`packages/core/src/plugin/plan.ts` 定义了计划目录 `directory = path.join(global.home, ".opencode", "plan")` `[E: packages/core/src/plugin/plan.ts:26]`，并注册两项能力：

1. **Agent 配置（`ctx.agent.transform`）** `[E: packages/core/src/plugin/plan.ts:27]`：
   - 更新内置 `plan` agent：`name = "Plan"`、`mode = "primary"`、只读探索与规划描述。
   - 设置成对切换提示 `instructions: { selected: selected(directory), unselected }`：进入 Plan 模式时禁止擅自建文件或修改其它文件（仅在用户明确要求时写入 `directory`）；切换离开时明确解除此前限制 `[E: packages/core/src/plugin/plan.ts:13]`。
   - 追加权限规则：`question:* allow`、`edit:* deny`、`edit:${path.join(directory, "*")} allow` `[E: packages/core/src/plugin/plan.ts:33]`。
2. **错误重写钩子（`ctx.tool.hook("execute.after")`）** `[E: packages/core/src/plugin/plan.ts:39]`：
   - 仅当 `event.agent === plan`、`event.status === "error"`、`event.tool` 为 `edit`/`write`/`patch` 且 `event.error.error instanceof Permission.BlockedError` 时，将错误替换为 `ToolFailure("Cannot use <tool> to modify files outside the Plan directory: <directory>")`。

## 3. `GoalPlugin` 数据模型、RPC 与 `/goal` 命令

### 核心常量与状态模型

| 常量 / 键 | 值 | 说明 |
|---|---|---|
| `MAX_OBJECTIVE` | `4_000` | 目标文本最大字符数 `[E: packages/core/src/plugin/goal.ts:22]` |
| `MAX_ROUNDS` | `50` | 默认最大续跑轮数（防失控上限） `[E: packages/core/src/plugin/goal.ts:23]` |
| `MAX_STALLS` | `3` | 连续无进展（无工具调用或评审原因归一化后相同）达到 3 次即暂停 `[E: packages/core/src/plugin/goal.ts:24]` |
| `WAIT_LIMIT` | `Duration.minutes(30)` | 等待后台任务期间无任何执行活动则自动暂停 `[E: packages/core/src/plugin/goal.ts:26]` |
| 存储前缀 `PREFIX` | `"session:"` | 存入插件自有 `ctx.storage`（子会话与 fork 因此不会继承目标） `[E: packages/core/src/plugin/goal.ts:37]` |

`Goal.State` 包含 `id`、`objective`、`status`（`"active" | "paused" | "complete"`）、`reason?`、`rounds`、`maxRounds`、`stalls?`、`boot`（当前服务器进程随机 UUID）与单调递增的 `updatedAt` `[E: packages/schema/src/goal.ts:11]`。写入通过每会话 `KeyedMutex` 加锁并校验 `sameRevision`（防止命令与评审协程竞态），每次 `write` 同时通过 `Goal.Definition` RPC 发布 `changed` 事件 `[E: packages/core/src/plugin/goal.ts:67]`。

### RPC 契约

`ctx.rpc.register(Goal.Definition, { get })` 提供 `get({ sessionID }) -> Goal.State | null` 与 `changed` 事件（均附 Standard Schema V1 供 Promise 客户端调用） `[E: packages/core/src/plugin/goal.ts:60]`。

### `/goal` 命令分支

`ctx.command.transform` 注册 `name: "goal"` `[E: packages/core/src/plugin/goal.ts:420]`，先对参数做 `unquote`（剥离匹配的中英文成对引号）并按文本分流：

| 输入 | 行为 |
|---|---|
| `""`（空） | 抛错输出当前目标状态（若有）与用法 `Usage: /goal <objective> \| pause \| resume \| clear` |
| `pause` | 仅当 `status === "active"` 时写回 `paused`（原因 `"Paused by the user"`），覆盖自动循环 |
| `resume` | 仅当 `status === "paused"` 时重置 `rounds: 1`、`boot: boot()`、写回 `active` 并投递 `CONTINUATION` synthetic 消息 |
| `clear` | 若存在目标则从 `ctx.storage` 删除并广播 `null` |
| `<objective>` | 校验长度 `<= 4_000`，为默认 fallback 标题的会话自动截取前 60 字符命名；投递渲染后的 `KICKOFF` 提示（无附件时为带摘要的 `synthetic`，有文件/agent/skill 附件时走 `ctx.session.prompt`）并写入新目标（`rounds: 0`） |

## 4. `GoalPlugin` 钩子与提示词走读

四份提示词模板均位于 `packages/core/src/plugin/goal/`，统一以 `<untrusted_objective>` 包裹并做 HTML 转义（`escape()`）以防指令注入：`kickoff.txt`、`continuation.txt`、`judge.txt`、`reminder.txt`。

1. **停机评审循环 `ctx.session.hook("experimental.idle")`** `[E: packages/core/src/plugin/goal.ts:269]`：
   - 若目标非 `active` 直接返回；若 `goal.boot !== boot()` 则暂停（说明服务器曾重启）。
   - 若存在本会话自身的 `subagent`/`image`/`video`/`codemode` 后台工作，直接返回等待完成通知唤醒（孙会话不会唤醒本会话）。
   - 若收件箱已有同 `goalID` 待处理消息则跳过；通过 `round()` 反向分页扫描持久化历史（避免压缩丢失 kickoff 或用户叫停），确认 kickoff 仍在且统计本轮是否出现过工具调用或完成压缩（`progress`）及用户消息摘录（共享 `2000` 字符双端预算）。
   - 达到 `maxRounds` 时暂停；仅收集本会话自身的后台 `shell` 命令传入评审提示。
   - `judge()` 调用 `ctx.session.generate` 请求评审 JSON（解析失败会重试 1 次）`[E: packages/core/src/plugin/goal.ts:145]`；遇 `ContextOverflow` 时每轮最多触发 1 次 `ctx.session.compact` 并返回，二次溢出则暂停。
   - 复核收件箱与修订号未被并发改动后分流：`wait` 留待后台 shell 结束、`done` 标为 `complete`、`blocked`/`paused`/无效 verdict 暂停、`continue` 计算 `stalls`（≥ 3 暂停，否则 `rounds + 1` 并投递 `CONTINUATION`）。
2. **压缩后提醒 `ctx.session.hook("experimental.step")`** `[E: packages/core/src/plugin/goal.ts:284]`：
   - 仅当当前步骤前存在压缩 checkpoint（`SessionHistory.compactionBeforeStep`）且无待处理目标消息时，调用 `context.replay` 检查用户消息是否仍包含 `<untrusted_objective>` 块；若已被压缩丢弃，则向 `event.messages` 追加持久化的 `REMINDER`（`metadata.reminder: true`）。
3. **事件订阅与等待计时器** `[E: packages/core/src/plugin/goal.ts:344]`：
   - 订阅 9 类会话事件：`session.deleted` 清理定时器与存储；`session.revert.committed` / `session.inbox.cancelled` 在 kickoff 已被回滚时清除目标；`session.step.started` / `session.step.ended` 沿 `parentID` 链调用 `touch()` 重置祖先等待计时器（避免子 agent 正常工作超过 30 分钟误暂停父目标）；`session.execution.started` 移除定时器、`session.execution.succeeded` 启动 30 分钟 `WAIT_LIMIT` 定时器；用户中断（`reason === "user"`）或执行失败暂停目标，而进程关闭类中断保留 `active` 交由下次启动核对。
4. **启动清扫协程** `[E: packages/core/src/plugin/goal.ts:400]`：
   - 用 `KV.scanAll(ctx.storage, PREFIX, 100)` 扫描既有记录，删除已消失会话的孤儿记录，并把 `boot` 不匹配的旧 `active` 目标全部置为 `paused`。

## 5. 设计动机、边界与细节

- **单进程数据库假设**：源码注释明确指出启动清扫假定一个数据库只对应一个服务器进程；若启动第二个进程，会把第一个进程的活跃目标误判为重启残留并暂停。
- **不依赖模型记忆的终止与进展核查**：`round()` 回扫持久化消息而非仅看活跃上下文，`judge()` 把用户消息与对话内容都视为待核查数据（`data only`），且禁止仅凭助手自称完成给出 `done`。
- **Plan 模式的软硬双保险**：`instructions.selected` 与 `unselected` 处理指令层语义，真正的写入边界由 `edit:* deny` + `edit:<plan-dir>/* allow` 与 `execute.after` 错误改写共同兜底。

## Sources

- `packages/core/src/plugin/plan.ts`
- `packages/core/src/plugin/goal.ts`
- `packages/core/src/plugin/goal/kickoff.txt`
- `packages/core/src/plugin/goal/continuation.txt`
- `packages/core/src/plugin/goal/judge.txt`
- `packages/core/src/plugin/goal/reminder.txt`
- `packages/schema/src/goal.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [内置 Agent](../agents/builtins.md)
- [插件 API V2 Hooks](../plugin-api/v2-hooks.md)
- [Commands 子系统](../../subsystems/integrations/commands.md)
- [上下文压缩](../../subsystems/session-v2/compaction.md)
- [Session Inbox](../../subsystems/session-v2/inbox.md)
- [事件系统](../../subsystems/persistence/eventing.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
- [事件目录](../../reference/events.md)
