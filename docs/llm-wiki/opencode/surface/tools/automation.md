---
id: tool.automation
title: Automation 工具集（automation.* 与 /automation 命令）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/automation.ts
  - packages/core/src/automation.ts
  - packages/schema/src/automation.ts
symbols: [AutomationTools, Automation, View, IDInput]
related: [subsys.tools.v2, integrations.artifacts-automations, tool.mcp-tools, tool.execute, execution.permissions-v2, ref.id-prefixes, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `automation.{create,update,list,pause,resume,delete}` 是绑定于服务端本地 Location（`Environment.localID`）的定时/事件驱动自动化管理工具集，支持一次性 `at`、周期 `every`、`cron` 与 MCP `event` 触发器，以及 `prompt`、`code`、`shell` 三类动作，并同步注册 `/automation` 斜杠命令。

## 能回答的问题

- 6 个 `automation.*` 工具的 wire name、Code Mode 设置与双重门控条件（`Environment.localID` + `automations` 配置项）是什么？
- 支持哪 4 种触发器与哪 3 种动作？`code` 动作如何在无模型环境下安全执行？
- 为什么 `update` 要显式检查是否至少有一个非 `undefined` 变更字段？
- 各工具如何做项目作用域隔离与权限检查，以及如何把 UTC 时间转为自动化自身时区？

## 1. Identity

| Wire name | Namespace | Code Mode 路径 | `codemode` | 插件 ID |
|---|---|---|---|---|
| `automation_create` | `automation` [E: packages/core/src/tool/plugin/automation.ts:92] | `tools.automation.create` [E: packages/core/src/tool/plugin/automation.ts:97] | `true` | `opencode.tool.automation` [E: packages/core/src/tool/plugin/automation.ts:50] |
| `automation_update` | `automation` | `tools.automation.update` [E: packages/core/src/tool/plugin/automation.ts:109] | `true` | 同左 |
| `automation_list` | `automation` | `tools.automation.list` [E: packages/core/src/tool/plugin/automation.ts:131] | `{ idempotent: true }` | 同左 |
| `automation_pause` | `automation` | `tools.automation.pause` [E: packages/core/src/tool/plugin/automation.ts:148] | `true` | 同左 |
| `automation_resume` | `automation` | `tools.automation.resume` [E: packages/core/src/tool/plugin/automation.ts:161] | `true` | 同左 |
| `automation_delete` | `automation` | `tools.automation.delete` [E: packages/core/src/tool/plugin/automation.ts:175] | `true` | 同左 |

- **环境门控**：`environment.id !== Environment.localID` 时整个插件直接返回（受限工作区沙箱不注册任何自动化工具与命令；bare server Location `local === false` 但 `id === localID` 仍保留）[E: packages/core/src/tool/plugin/automation.ts:56]。
- **配置门控**：通过 `ConfigEntryObserver.observe` 监听配置键 `"automations"`（默认 `true`），变更时同步调用 `ctx.tool.reload()` 与 `ctx.command.reload()` [E: packages/core/src/tool/plugin/automation.ts:61]。每次工具调用也会再次在调用会话的 `location.directory` 上调用 `automations.enabled(...)`，避免在途请求持有旧快照绕过禁用配置。
- **附带命令**：插件还通过 `ctx.command.transform` 注册斜杠命令 `automation`（注入 `plugin/command/automation.txt` 模板并替换 `$ARGUMENTS`）[E: packages/core/src/tool/plugin/automation.ts:190]、[E: packages/core/src/tool/plugin/automation.ts:193]。

## 2. 用途定位

- 替代轮询与 sleep：当用户要求定时提醒、周期巡检或响应 MCP 推送/轮询事件时，创建持久化自动化任务 [E: packages/core/src/tool/plugin/automation.ts:92]。
- 可配合 `opencode.list_mcp_events` 发现可订阅事件（见 [MCP 工具](./mcp-tools.md)）。

## 3. 输入 Schema

### 3.1 `automation.create` — `Automation.Request` [E: packages/schema/src/automation.ts:210]

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `name` | `string` | 是 | 短标签（`minLength(1)`） |
| `trigger` | `Automation.Trigger` [E: packages/schema/src/automation.ts:63] | 是 | 四选一：`{ type: "at", at, tz? }`、`{ type: "every", every, tz? }`、`{ type: "cron", cron, tz? }`、`{ type: "event", server, event, args? }` |
| `action` | `Automation.ActionInput` [E: packages/schema/src/automation.ts:203] | 是 | 三选一：`prompt`（`{ prompt, to?: { session } \| { subagent, model? } }`）、`code`（`{ code, args? }`）、`shell`（`{ command }`） |
| `expires` | `string` | 否 | 停止时间（绝对时间、时区本地时间或 `"in 8 hours"`） |
| `timeout` | `string` | 否 | 仅对 `code` 与 `shell` 生效的单次最长执行时长 |
| `state` | `Json` | 否 | `code` 动作初始状态（默认 `null`） |

`code` 动作运行在无模型、无 `fetch` 的受限 Code Mode 运行时中（32 KB 输出上限），接收 `input = { state, now, runs, args, event? }`，可返回 `{ state?, done?, send? }`（`CodeResult`），其中 `send` 最多发送一次 prompt 到创建会话或受限子 agent，禁止按 ID 指定任意会话 [E: packages/schema/src/automation.ts:96]、[E: packages/schema/src/automation.ts:113]、[E: packages/schema/src/automation.ts:177]。

### 3.2 其他五个工具输入

- `automation.update`：`UpdateInput = { id: Automation.ID, name?, trigger?, action?, expires?: string | false, timeout?: string | false, state? }`（`false` 可移除 `expires`/`timeout`）[E: packages/core/src/tool/plugin/automation.ts:45]、[E: packages/schema/src/automation.ts:243]。
- `automation.list`：`{}`。
- `automation.pause` / `resume` / `delete`：`IDInput = { id: Automation.ID }`（`aut_...` 前缀）[E: packages/core/src/tool/plugin/automation.ts:41]、[E: packages/schema/src/automation.ts:10]。

## 4. 输出 & 大小/截断限制

- `View` [E: packages/core/src/tool/plugin/automation.ts:17]：`{ id, name, sessionID?, trigger, tz, status: "active" | "paused" | "done", nextDueAt?, expires?, timeout?, runCount, lastRunAt?, lastOutcome?, action, lastOutput?, state? }` [E: packages/schema/src/automation.ts:131]、[E: packages/schema/src/automation.ts:134]。其中 `nextDueAt`、`expires`、`lastRunAt` 会按该自动化自身的 IANA `tz` 格式化为带偏移的 ISO 字符串（无效 tz 回退 UTC ISO）。
- `automation.list` 返回 `ListOutput = { now, automations: View[] }` [E: packages/core/src/tool/plugin/automation.ts:36]；`now` 为 UTC ISO。
- `automation.delete` 返回 `RemoveOutput = { id: Automation.ID, removed: boolean }` [E: packages/core/src/tool/plugin/automation.ts:47]。
- 非 Code Mode 下，文本 `content` 由 `summary(view)` 生成单行摘要，`lastOutput` / `prompt` / `command` / `code` 首行会截断至 80 字符。

## 5. 权限

- **`create` / `update`**：工具层通过 `Permission.invocation(context)` 把调用方身份传递给 `automations.create` / `automations.update` [E: packages/core/src/tool/plugin/automation.ts:119]；由 `Automation.Service` 对动作或触发器执行授权（其中 `code` 动作会在创建时从 AST 静态提取 `tools.<path>(...)` 并逐一预授权，以便无人值守运行）[E: packages/schema/src/automation.ts:113]。
- **项目归属隔离**：`update`、`pause`、`resume`、`delete` 均先通过 `owned(id, context.sessionID)` 调用 `automations.get(id, { projectID: session.projectID })`，`list` 也按 `session.projectID` 过滤，防止跨项目读写自动化 [E: packages/core/src/tool/plugin/automation.ts:140]。

## 6. `execute()` 走读

1. **创建（`create`）**：直接透传 `{ ...input, sessionID: context.sessionID }` 与 `Permission.invocation(context)` 到 `automations.create`，成功则 `changed("Created")` 格式化为 `View` 与单行摘要。
2. **更新（`update`）**：先 `owned` 校验项目归属；接着检查 `Object.values(changes).some((value) => value !== undefined)`，防止 schema 解码丢弃未知键（例如误传 `{ id, prompt }`）后静默无变更却返回成功；再调用 `automations.update` [E: packages/core/src/tool/plugin/automation.ts:119]。
3. **查询（`list`）**：通过 `caller(context.sessionID)` 二次确认配置启用并取得项目 ID，拉取并转换 `toView` [E: packages/core/src/tool/plugin/automation.ts:140]。
4. **暂停 / 恢复 / 删除**：均先 `owned` 校验，再分别调用 `automations.pause(input.id)`、`automations.resume(input.id)`、`automations.remove(input.id)` [E: packages/core/src/tool/plugin/automation.ts:155]、[E: packages/core/src/tool/plugin/automation.ts:169]、[E: packages/core/src/tool/plugin/automation.ts:182]。
   - `resume` 时错过的 `at` 会运行一次，周期任务从下一个 slot 恢复，事件监听会从已保存的 cursor 请求 replay。

## 7. 设计动机、边缘情况与陷阱

- **防静默空更新**：Effect Schema 默认丢弃未声明字段，所以 `update` 刻意显式拒绝全 `undefined` 的 `changes` 并提示 `prompt` 应放在 `action: { type: "prompt", prompt }` 中。
- **子会话命名防冲突**：`{ subagent }` 动作每次运行生成的子会话 ID 形如 `ses_aut_<id>_<run>`（`runSessionID` / `isRunSession`）[E: packages/schema/src/automation.ts:85]、[E: packages/schema/src/automation.ts:88]，因此 `CancelTool` 能识别并拒绝把它当作普通 subagent 取消。
- **shell 超时不转后台**：`code` 动作内调用的 shell 命令超时会直接中止并抛错，不会转成后台任务。
- **错误状态回滚**：`code` 动作返回的 `send` 若被拒绝，该轮的 `state` 与 `done` 均不提交。

## Sources

- `packages/core/src/tool/plugin/automation.ts`
- `packages/core/src/automation.ts`
- `packages/schema/src/automation.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Artifacts 与 Automations 子系统](../../subsystems/integrations/artifacts-automations.md)
- [MCP 工具](./mcp-tools.md)
- [Execute / Code Mode 工具](./execute.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [ID 前缀参考](../../reference/id-prefixes.md)
- [工具目录](../../reference/tool-catalog.md)
