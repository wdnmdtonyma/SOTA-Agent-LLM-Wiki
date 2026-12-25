---
id: agent.builtins
title: 内置 Agents（Build / General / Explore / Plan / Compaction / Title / Summary）
kind: surface
tier: T1
v: v2
source:
  - packages/core/src/agent.ts
  - packages/core/src/plugin/agent.ts
  - packages/core/src/plugin/plan.ts
  - packages/schema/src/agent.ts
  - packages/plugin-browser/src/connection.ts
symbols: [Agent.Service, Agent.defaultID, AgentPlugin.Plugin, PlanPlugin.Plugin, PROMPT_EXPLORE, PROMPT_TITLE, PROMPT_SUMMARY]
related: [agent.config, prompt.system-prompts, execution.permissions-v2, tool.plan-goal, tool.subagent, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `Agent.Service` 维护内存态 Agent 注册表，内置插件 `opencode.agent` 注册 6 个核心 Agent（`build`、`general`、`explore`、`compaction`、`title`、`summary`），`opencode.plan` 注册第 7 个内置 Agent `plan`；未显式覆盖的字段继承 `Agent.Info.default()` 的默认权限与请求模板。

## 能回答的问题

- OpenCode 2.x 一共有哪些内置 Agent，各自的 `id`、`mode`、`hidden` 与默认权限是什么？
- 默认选中的主 Agent 如何决定？当 `default_agent` 被禁用或设为 `subagent`/`hidden` 时怎么回退？
- `explore` 在开启与关闭 `full_codemode` flag 时权限有什么差异？
- `plan` Agent 与 `opencode.agent` 中的其他内置 Agent 有何不同，它如何限制文件写入并重写报错信息？
- 哪些内置插件会向所有 Agent 追加默认拒绝规则（例如 `browser`）？

## 注册表与默认选择

`Agent.Service`（`@opencode/Agent`）基于 `State.create` 保存 `Map<Agent.ID, DeepMutable<Info>>` 与可选 `default` ID，每次变更通过 `Bus.Service` 发布 `agent.updated` 事件 [E: packages/core/src/agent.ts:47] [E: packages/core/src/agent.ts:69]。新建条目的基准值来自 `Agent.Info.default(id)` [E: packages/core/src/agent.ts:80]：

- `mode`: `"primary"`，`hidden`: `false`，`request`: `{ settings: {}, headers: {}, body: {} }` [E: packages/schema/src/agent.ts:48]。
- 默认 `permissions` 规则集（按顺序追加，后命中优先评估） [E: packages/schema/src/agent.ts:53]：
  - `{ action: "*", resource: "*", effect: "allow" }`
  - `{ action: "read", resource: "*.env", effect: "ask" }`
  - `{ action: "read", resource: "*.env.*", effect: "ask" }`
  - `{ action: "read", resource: "*.env.example", effect: "allow" }`

默认选中逻辑 `selectable` 只接受 `agent.mode !== "subagent" && !agent.hidden` 的条目 [E: packages/core/src/agent.ts:51]。`selectedDefault` 依次尝试：用户/配置指定的 `data.default` → `Agent.defaultID`（`"build"`）→ 注册表中第一个可选项 [E: packages/core/src/agent.ts:13] [E: packages/core/src/agent.ts:53]。`list()` 会将选中的默认 Agent 置顶 [E: packages/core/src/agent.ts:62]。

## 7 个内置 Agent 清单

除 `plan` 由 `opencode.plan` 注册外 [E: packages/core/src/plugin/plan.ts:23]，其余 6 个由 `opencode.agent` 注册 [E: packages/core/src/plugin/agent.ts:54]。

| ID | 名称 | 注册插件 | `mode` | `hidden` | 提示词字段 | 追加的权限规则（在 `Agent.Info.default` 之后） |
|---|---|---|---|---|---|---|
| `build` | Build | `opencode.agent` | `primary` | `false` | 无（使用默认系统提示） | `question:* allow` [E: packages/core/src/plugin/agent.ts:63] |
| `general` | General | `opencode.agent` | `subagent` | `false` | 无（使用默认系统提示） | `question:* deny` [E: packages/core/src/plugin/agent.ts:70] |
| `explore` | Explore | `opencode.agent` | `subagent` | `false` | `system = PROMPT_EXPLORE` | `deny *:*` 后放行 `shell`/`grep`/`glob`/`webfetch`/`websearch`/`read`/`external_directory`，对 `read:*.env` 与 `*.env.*` 设为 `ask`、`*.env.example` 设为 `allow`，`subagent:* deny`；若 `full_codemode` 开启则再追加 `execute:* allow` [E: packages/core/src/plugin/agent.ts:78] |
| `compaction` | Compaction | `opencode.agent` | `primary` | `true` | 无 | 仅继承默认规则 [E: packages/core/src/plugin/agent.ts:104] |
| `title` | Title | `opencode.agent` | `primary` | `true` | `system = PROMPT_TITLE` | `*:* deny` [E: packages/core/src/plugin/agent.ts:110] |
| `summary` | Summary | `opencode.agent` | `primary` | `true` | `system = PROMPT_SUMMARY` | `*:* deny` [E: packages/core/src/plugin/agent.ts:118] |
| `plan` | Plan | `opencode.plan` | `primary` | `false` | `instructions = { selected, unselected }`（不覆盖 `system`） | `question:* allow`、`edit:* deny`、`edit:<home>/.opencode/plan/* allow` [E: packages/core/src/plugin/plan.ts:28] |

## 关键行为细节

### `explore` 与 `full_codemode` 动态联动

`opencode.agent` 在初始化时订阅 `Flag.Service.changes()`，过滤出 `full_codemode` 变化并触发 `ctx.agent.reload()` [E: packages/core/src/plugin/agent.ts:56]。当 `flags.current().full_codemode.enabled` 为 `true` 时才为 `explore` 赋予 `execute:* allow`；关闭时 `explore` 只保留直接工具，避免无意义的脚本执行入口 [E: packages/core/src/plugin/agent.ts:100]。

### `plan` 的 `instructions` 与错误改写

`plan` 不设置 `item.system`，而是使用 `Agent.Info.instructions` 的 `{ selected, unselected }` 对象形态 [E: packages/schema/src/agent.ts:35] [E: packages/core/src/plugin/plan.ts:32]：选中时提示仅可在 `<home>/.opencode/plan`（用户显式要求时）写入计划文件；切换离场后注入一次 `unselected` 文本，明确声明 Plan 限制已失效 [E: packages/core/src/plugin/plan.ts:20]。同时，`opencode.plan` 挂接 `tool.hook("execute.after")`：当 `event.agent === "plan"` 且 `edit`/`write`/`patch` 因 `Permission.BlockedError` 失败时，将错误消息改写为指向 Plan 目录路径的清晰提示 [E: packages/core/src/plugin/plan.ts:39]。

### 内置系统提示词角色

- `PROMPT_EXPLORE` 要求只读搜索、并行工具调用、按行区间读取并返回绝对路径，严禁修改文件或执行写状态 shell 命令 [E: packages/core/src/plugin/agent.ts:8]。
- `PROMPT_TITLE` 生成 3–5 词的 sentence case 单行会话标题，不带引号或句号，保持与消息相同语言 [E: packages/core/src/plugin/agent.ts:20]。
- `PROMPT_SUMMARY` 以第一人称生成 2–3 句 PR 风格总结，不提及测试/构建过程，保留未答问题或对用户的祈使请求 [E: packages/core/src/plugin/agent.ts:41]。

### 其他插件对内置 Agent 的附加变换

除了 `opencode.config.agent` 注入配置规则外，`@opencode/plugin-browser` 也会通过 `ctx.agent.transform` 在所有 Agent 的权限列表末尾追加 `BrowserMachine.ACCESS` 的 `deny` 规则（并缓存配置期规则副本），确保未附加浏览器会话时隐藏浏览器工具与技能；附加后再通过 `permission.hook("evaluate")` 按原始规则决定是否放行 [E: packages/plugin-browser/src/connection.ts:91] [E: packages/plugin-browser/src/connection.ts:108]。

## Sources

- `packages/core/src/agent.ts`
- `packages/core/src/plugin/agent.ts`
- `packages/core/src/plugin/plan.ts`
- `packages/schema/src/agent.ts`
- `packages/plugin-browser/src/connection.ts`

## 相关

- [agent.config](./config.md) — 配置驱动的 Agent 覆盖、Markdown 发现与 V1/V2 解码
- [prompt.system-prompts](../prompts/system-prompts.md) — 默认系统提示与模型优化提示注入链
- [execution.permissions-v2](../../subsystems/execution/permissions-v2.md) — Agent 规则集求值与 `BlockedError` 机制
- [tool.plan-goal](../tools/plan-goal.md) — Plan 目录与 `/goal` 控制流
- [tool.subagent](../tools/subagent.md) — `general` / `explore` 子 Agent 的调用入口
- [ref.permission-actions](../../reference/permission-actions.md) — 权限 action 名录
