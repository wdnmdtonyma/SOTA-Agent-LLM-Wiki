---
id: tool.question
title: Question 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/question.ts
  - packages/core/src/form.ts
  - packages/schema/src/question.ts
  - packages/schema/src/form.ts
symbols: [QuestionTool, Form]
related: [subsys.tools.v2, integrations.question, execution.permissions-v2, persistence.eventing, agent.builtins, ref.tool-catalog, ref.permission-actions, ref.events]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `question` 是 OpenCode 2.x 的人机交互提问工具，底层基于 Location 级 `Form.Service` 创建带 `custom: true` 的表单并挂起等待回复，且通过 defect 通道区分“用户主动取消”与“非交互客户端带消息拒绝”。

## 能回答的问题

- `question` 如何把 `Question.Prompt[]` 映射到 `Form.Field[]` 并挂起等待客户端回答？
- 哪些内置 agent 默认允许或禁止调用 `question`？
- 用户直接关闭问题弹窗（无 `message`）与非交互客户端拒绝（带 `message`）的返回路径有何不同？
- `Form.Service` 如何管理待办表单的生命周期、校验规则（`when` / `options`）和会话删除清理？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `question`（无 `namespace`） `[E: packages/core/src/tool/plugin/question.ts:11]` |
| Plugin ID | `opencode.tool.question`（导出 `QuestionTool.Plugin`，在 `packages/core/src/plugin/internal.ts:253` 装配） `[E: packages/core/src/tool/plugin/question.ts:50]` |
| `codemode` 选项 | `{ codemode: false }` `[E: packages/core/src/tool/plugin/question.ts:59]` |
| `options.permission` | 未显式设置，默认复用有效工具名 `question` |
| Agent 默认策略 | `build` 与 `plan` 显式放行 `question: "*"` `[E: packages/core/src/plugin/agent.ts:67]`、`[E: packages/core/src/plugin/plan.ts:33]`；`general` 显式 `deny` `[E: packages/core/src/plugin/agent.ts:75]`；`explore` 继承 `*` `deny` |

## 2. 用途定位

`QuestionTool` 用于在执行过程中向用户收集偏好、澄清歧义或确认实现方案。它不自建状态存储，而是复用通用的 Location 级 `Form.Service`（该服务同时也承载 MCP elicitation 等表单交互）`[E: packages/core/src/form.ts:98]`。

## 3. 输入 Schema 表

`QuestionTool.Input` `[E: packages/core/src/tool/plugin/question.ts:24]` 与 `Question.Prompt` `[E: packages/schema/src/question.ts:18]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `questions` | `Array<Question.Prompt>` | 是 | — | `Schema.isNonEmpty()`（至少 1 题） | 待询问的问题列表 |
| `questions[].question` | `string` | 是 | — | — | 完整问题文本 |
| `questions[].header` | `string` | 是 | — | 描述建议 ≤ 30 字符（非硬校验） | 简短标签（映射为 `field.title`） |
| `questions[].options` | `Array<{ label: string, description: string }>` | 是 | — | 客户端会自动附带自由输入选项 | 可选项列表 |
| `questions[].multiple` | `boolean`（可选） | 否 | `false` | — | `true` 时允许选择多项（映射为 `"multiselect"`） |

## 4. 输出 Schema 与元数据

- `Output`: `{ answers: Array<Question.Answer> }`，其中 `Question.Answer = string[]` `[E: packages/core/src/tool/plugin/question.ts:28]`；未作答的题映射为空数组 `[]`。
- 模型可见 `content`（`toModelContent`）：``User has answered your questions: "<q>"="<a1, a2 | Unanswered>", ... You can now continue with the user's answers in mind.`` `[E: packages/core/src/tool/plugin/question.ts:39]`。
- `metadata`: `{ answers }`。

## 5. 权限

执行时调用 `permission.assert({ action: "question", resources: ["*"], ...Permission.invocation(context) })`（未传 `save`），失败映射为 `ToolFailure("Permission denied: question")` `[E: packages/core/src/tool/plugin/question.ts:66]`。

## 6. `execute()` 走读

1. 执行 `question` 权限断言。
2. 读取 `CodeModeTool.Parent`（若有），以 `id: parent ?? context.id` 写入 `metadata.tool`，便于 UI 把表单挂载到外层工具调用卡片下。
3. 通过 `toField(question, index)` 把每个问题转换为 `Form.Field`：`key: "q${index}"`、`title: header`、`description: question`、`type: multiple ? "multiselect" : "string"`、`options: label/value/description`、`custom: true`（允许自由输入）`[E: packages/core/src/tool/plugin/question.ts:125]`。
4. 调用 `forms.ask({ sessionID, title: "Questions", metadata: { kind: "question", tool }, fields })` 并 `Effect.orDie`：
   - `Form.create` 校验字段非空、键无重复、`when` 条件仅引用前序字段，存入 `Cache`（pending 永不过期，终态保留 `RETENTION = 10 minutes`）`[E: packages/core/src/form.ts:10]` 并发布 `form.created` 事件。
   - `Form.ask` 在 `Deferred.await(entry.deferred)` 上挂起，若 Fiber 被中断则自动触发 `cancel(form.id)`。
   - 客户端回复（`Form.reply`）通过 `validateAnswer` 校验类型、必填、`when` 激活态、格式与范围后发布 `form.replied` 并唤醒挂起协程 `[E: packages/core/src/form.ts:244]`。
5. **终态分流**：
   - `state.status === "cancelled" && state.message !== undefined`：视为普通模型可见反馈（如非交互客户端拒绝），返回 `ToolFailure({ message: state.message })` 让当前步骤继续。
   - `state.status === "cancelled"`（无 `message`）：调用 `Effect.die(new CancelledError())` 走 defect 通道绕过外层 `mapError` 包装，在 `SessionModelRequest.executeTool` 处恢复为终止性用户取消错误 `[E: packages/core/src/tool/plugin/question.ts:97]`。
   - `state.status === "answered"`：把 `state.answer["q${index}"]` 归一为 `string[]` 返回。

## 7. 设计动机、边界与细节

- **Defect 隧道保护取消语义**：与 `Permission.assert` 的用户拒绝一致，`CancelledError` 必须通过 `Effect.die` 穿出叶节点，避免插件或 runner 的 `mapError` 把它转成“工具失败文本”让模型误以为需要重试。
- **会话删除自动结算**：`Form.layer` 订阅 `SessionEvent.Deleted` 并调用 `InteractionSettlement.settle` 取消该会话所有 pending 表单；Location 关闭时 `close()` 同样会批量取消未决表单 `[E: packages/core/src/form.ts:201]`。
- **`Form.Info.sessionID` 类型妥协**：Schema 注释说明 `sessionID` 暂时是 `string` 而非品牌 `SessionID`，因为 MCP elicitation 临时使用 `"global"` 哨兵值 `[E: packages/schema/src/form.ts:131]`。
- **条件表单校验**：`validateFields` 在创建时强制 `when` 只能引用更早定义的字段且值类型匹配；未作答的被引用字段会使 `eq` 和 `neq` 都为假，形成级联隐藏 `[E: packages/core/src/form.ts:285]`。

## Sources

- `packages/core/src/tool/plugin/question.ts`
- `packages/core/src/form.ts`
- `packages/schema/src/question.ts`
- `packages/schema/src/form.ts`
- `packages/core/src/plugin/agent.ts`
- `packages/core/src/plugin/plan.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Question 交互子系统](../../subsystems/integrations/question.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [事件系统](../../subsystems/persistence/eventing.md)
- [内置 Agent](../agents/builtins.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
- [事件目录](../../reference/events.md)
