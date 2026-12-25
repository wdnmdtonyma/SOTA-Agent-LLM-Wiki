---
id: tool.todowrite
title: TodoWrite 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/todo.ts
  - packages/core/src/tool/todowrite.txt
  - packages/schema/src/config/flag.ts
symbols: [TodoTool]
related: [subsys.tools.v2, execution.permissions-v2, ref.tool-catalog, ref.permission-actions, ref.config-keys]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `todowrite` 是 OpenCode 2.x 中受 `optInOnly` 特性标志 `todo` 门控的无状态任务清单工具，在所有构建（含本地与开发版）中默认关闭，每次调用以全量列表覆盖前值。

## 能回答的问题

- 为什么默认情况下工具列表里看不到 `todowrite`？如何开启它？
- `todowrite` 的输入/输出 Schema 与状态枚举是什么？
- `todowrite` 是否把待办列表写入 SQLite 专用表？
- `summarize()` 如何生成模型可见的摘要文本？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `todowrite`（无 `namespace`） `[E: packages/core/src/tool/plugin/todo.ts:10]` |
| Plugin ID | `opencode.tool.todo`（导出 `TodoTool.Plugin`，在 `packages/core/src/plugin/internal.ts:268` 装配） `[E: packages/core/src/tool/plugin/todo.ts:43]` |
| 特性标志门控 | 仅当 `flags.current().todo.enabled === true` 时注册；`todo` 属于 `ConfigFlag.optInOnly`，所有构建（含 local 与 dev）默认关闭，需通过 `OPENCODE_FLAGS=todo` 或配置 `experimental.todo: true` 显式开启 `[E: packages/core/src/tool/plugin/todo.ts:47]` |
| `codemode` 选项 | `{ codemode: false }` `[E: packages/core/src/tool/plugin/todo.ts:54]` |
| `options.permission` | 未显式设置，默认复用有效工具名 `todowrite` |

## 2. 用途定位

`TodoTool` 面向包含 3 个以上明显步骤或多任务并行的复杂请求，供模型维护向用户展示的工作计划。描述文案位于 `packages/core/src/tool/todowrite.txt`，明确规定每次发送完整列表覆盖旧列表，且仅在列表发生变化时调用 `[E: packages/core/src/tool/todowrite.txt:5]`。

## 3. 输入 Schema 表

`TodoTool.Input` `[E: packages/core/src/tool/plugin/todo.ts:20]` 及条目 `TodoTool.Info` `[E: packages/core/src/tool/plugin/todo.ts:12]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `todos` | `Array<TodoTool.Info>` | 是 | — | 允许空数组（表示清空） | 更新后的完整待办列表 |
| `todos[].content` | `string` | 是 | — | — | 任务简述 |
| `todos[].status` | `"pending" \| "in_progress" \| "completed" \| "cancelled"` | 是 | — | 仅限 4 种字面量 | 当前任务状态 |

## 4. 输出 Schema 与限制

- `Output`: `{ todos: Array<TodoTool.Info> }` `[E: packages/core/src/tool/plugin/todo.ts:24]`。
- `metadata`: `{ todos: input.todos }`（原样回显）。
- 模型可见 `content`：由 `summarize(input.todos)` 生成 `[E: packages/core/src/tool/plugin/todo.ts:29]`：
  - 空列表返回 `"Todos cleared"`。
  - 非空列表返回 ``Todos updated: <completed>/<total> completed[, <n> in progress|pending|cancelled][. In progress: "<c1>", ...]``（仅输出非零计数状态，`in_progress` 项使用 `JSON.stringify` 包裹）。
- 插件本身无额外条数或字节硬上限，依赖会话 runner 的通用输出限制。

## 5. 权限

执行时仅发起一次断言：`permission.assert({ action: "todowrite", resources: ["*"], save: ["*"], ...Permission.invocation(context) })` `[E: packages/core/src/tool/plugin/todo.ts:61]`。

## 6. `execute()` 走读

1. `ctx.tool.transform` 回调先检查 `flags.current().todo.enabled`；为 `false` 时直接返回，不注册工具。
2. `execute()` 调用 `permission.assert`，把非 defect 错误包装为 `ToolFailure("Unable to update todos")`。
3. 断言通过后直接通过 `Effect.as` 返回 `{ output: { todos: input.todos }, content: summarize(input.todos), metadata: { todos: input.todos } }`，**不读写任何额外存储或数据库服务**。

## 7. 设计动机、边界与细节

- **纯转录驱动（无独立表）**：OpenCode 2.x 的 `TodoTool` 不再持有独立持久服务，待办状态完全体现在工具调用结果与会话消息历史里（`v1-migration.bun.ts` 中 `todowrite` 甚至列在 `REMOVED_TOOLS`）`[E: packages/core/src/database/v1-migration.bun.ts:1026]`。
- **默认关闭且需显式 opt-in**：与常规实验 flag 在 local/dev 默认开启不同，`todo` 在 `ConfigFlag.optInOnly` 集合中 `[E: packages/schema/src/config/flag.ts:54]`，确保不会默认占用模型上下文与工具清单。

## Sources

- `packages/core/src/tool/plugin/todo.ts`
- `packages/core/src/tool/todowrite.txt`
- `packages/schema/src/config/flag.ts`
- `packages/core/src/database/v1-migration.bun.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
- [配置键参考](../../reference/config-keys.md)
