---
id: integrations.commands
title: Commands 注册与斜杠命令执行
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/command.ts
  - packages/core/src/plugin/command.ts
  - packages/core/src/session/command.ts
symbols:
  - Command
  - CommandPlugin
  - SessionCommand
  - parseArguments
  - NotFoundError
  - ExecutionError
related:
  - integrations.mcp-client
  - session-v2.inbox
  - server.plugin-system
  - persistence.eventing
  - config.v2-integrations
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `Command`（`@opencode/Command`）是每个 `Location` 内的斜杠命令注册表，`CommandPlugin` 向其注册内置 `/init` 与 `/review` 以及动态同步的 MCP prompts，`SessionCommand.execute()` 则负责在会话所属 `Instance` 上等待插件激活并派发执行。

## 能回答的问题

- `Command.Service` 的数据结构、事件通知与错误映射是什么？
- `Command.parseArguments()` 如何解析带引号参数与 `[Image N]` 占位符？
- `CommandPlugin` 注册了哪些内置命令，以及如何把 MCP prompt 投影为 `server:prompt` 命令？
- `SessionCommand.execute()` 在调用 `commands.execute()` 前做了哪些保证，默认 `delivery` 模式是什么？
- MCP prompt 缺失必填参数、含可选参数或返回非文本资源时如何处理？

## 职责边界

- **`Command.Service`**（Location 级节点）[E: packages/core/src/command.ts:99]：管理命令 `name → Definition` 的内存映射，对外仅暴露 `{ name, description }`（`Command.Info`），执行时捕获异常并包装为 `ExecutionError`，变更时发布 `Command.Event.Updated` [E: packages/core/src/command.ts:57-90]。
- **`CommandPlugin`**（`opencode.command`）[E: packages/core/src/plugin/command.ts:12-13]：注册内置命令 `init` 与 `review`（模板来自 `plugin/command/initialize.txt` 与 `plugin/command/review.txt`），并订阅 `Mcp.PromptsChanged` 动态重加载所有 MCP prompt 命令 [E: packages/core/src/plugin/command.ts:19-48]。
- **`SessionCommand.execute()`**（`packages/core/src/session/command.ts`）：在 `Instance.provide(input.session)` 上下文中等待 `Plugin.awaitActivation`，再向 `Command.Service` 派发执行，默认投递方式为 `"steer"` [E: packages/core/src/session/command.ts:11-37]。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/command.ts` | Location 服务、参数分词、错误类 | `Service`, `Invocation`, `Definition`, `Editor`, `NotFoundError`, `ExecutionError`, `parseArguments`, `node` |
| `packages/core/src/plugin/command.ts` | 内置命令与 MCP prompt 桥接插件 | `CommandPlugin.Plugin` |
| `packages/core/src/session/command.ts` | 会话级命令入口函数 | `SessionCommand.execute` |

## 数据模型

- **`Command.Invocation`**：包含 `sessionID`、`prompt: PromptInput.Prompt`、`delivery: SessionInbox.Delivery` [E: packages/core/src/command.ts:17-19]。
- **`Command.Definition`**：包含 `name`、可选 `description` 与 `execute: (input: Invocation) => Effect.Effect<void, unknown>` [E: packages/core/src/command.ts:23-25]。
- **错误类**：
  - `NotFoundError`（`Command.NotFoundError`）：命令未注册时返回 `{ command, message }` [E: packages/core/src/command.ts:33-34]。
  - `ExecutionError`（`Command.ExecutionError`）：执行失败时记录 error 日志并将 `Error` / `string` / 含 `message` 对象归一化为 `{ command, message }` [E: packages/core/src/command.ts:38-39] [E: packages/core/src/command.ts:90] [E: packages/core/src/command.ts:114-119]。

## 控制流

### 1. 注册与变更通知

1. `State.create` 以 `Map<string, Definition>` 初始化状态，`editor.add(definition)` 直接按 `definition.name` 写入或覆盖 [E: packages/core/src/command.ts:62-66]。
2. `notify` 回调通过 `State.changes` 对比投影后的 `Info[]`，有实质变更时发布 `Command.Event.Updated` [E: packages/core/src/command.ts:68-70]。

### 2. 参数分词（`Command.parseArguments`）

正则 `/\[Image\s+\d+\]|(?<!\S)"[^"]*"(?!\S)|(?<!\S)'[^']*'(?!\S)|\S+/gi` 将 `[Image N]` 占位符和**独占整个词边界**的双/单引号片段保持完整，并去掉成对的首尾引号；单词内部撇号（如 `don't`）保留字面量 [E: packages/core/src/command.ts:107-112]。

### 3. 内置命令与 MCP Prompt 同步

1. `CommandPlugin` 启动时先订阅 `Mcp.PromptsChanged` 并立即拉取 `mcp.prompts()`，避免订阅与初次加载间丢失变更 [E: packages/core/src/plugin/command.ts:19-28]。
2. 注册两个内置命令：`init`（描述 `"guided AGENTS.md setup"`，模板 `PROMPT_INITIALIZE`）与 `review`（描述 `"review changes [commit|branch|pr], defaults to uncommitted"`，模板 `PROMPT_REVIEW`）；执行时先将 `${path}` 替换为 `location.project.directory`，若模板含 `$ARGUMENTS` 则全部替换为 `input.prompt.text.trim()`，否则以 `\n\n` 追加到末尾，再调用 `ctx.session.prompt()` [E: packages/core/src/plugin/command.ts:30-45] [E: packages/core/src/plugin/command.ts:100-103]。
3. 对每个 MCP prompt，命令名经 `sanitize` 将非 `[a-zA-Z0-9_-]` 字符替换为 `_`，拼装为 `<server>:<prompt>` [E: packages/core/src/plugin/command.ts:48-49] [E: packages/core/src/plugin/command.ts:113-118]。
4. 执行 MCP prompt 命令时，使用 `Command.parseArguments` 解析位置参数；若有 `required` 参数缺失，返回含 `<req>` / `[opt]` 用法提示的错误；可选参数若未提供则**省略**（不传空字符串） [E: packages/core/src/plugin/command.ts:55-74]。
5. `mcp.prompt()` 返回的 `messages` 中，仅提取 `type === "text"` 的文本及 `type === "resource"` 且带 `text` 字段的嵌入式文本资源，用 `\n` 拼接并 `trim()` 后通过 `ctx.session.prompt()` 发送 [E: packages/core/src/plugin/command.ts:86-93] [E: packages/core/src/plugin/command.ts:106-110]。

### 4. 会话入口 `SessionCommand.execute`

1. 获取 `Instance.Service`，通过 `instances.provide(input.session)` 切入会话所在 `Location` 实例 [E: packages/core/src/session/command.ts:20-37]。
2. `yield* Plugin.awaitActivation` 确保所有内建与配置插件完成命令注册 [E: packages/core/src/session/command.ts:22]。
3. 调用 `commands.execute()`，`delivery` 未指定时默认 `"steer"` [E: packages/core/src/session/command.ts:24-34]。

## 设计动机与权衡

- **统一通过 `ctx.session.prompt` 投递**：内置模板命令与 MCP prompt 命令不直接绕过会话入队机制，因此天然复用附件（`files` / `agents` / `skills`）和 `delivery`（如 `steer` / `follow_up`）语义 [E: packages/core/src/plugin/command.ts:38-45] [E: packages/core/src/plugin/command.ts:86-93]。
- **引号只在词边界分组**：避免自然语言中的撇号导致分词错误 [E: packages/core/src/command.ts:107-111]。
- **MCP prompt 位置参数映射**：斜杠命令没有具名参数语法，因此按 `prompt.arguments` 声明顺序将分词结果映射到参数名 [E: packages/core/src/plugin/command.ts:50-74]。

## Gotchas

- `Command.Service` 的 `editor.add` 后写覆盖先写，同名命令没有优先级或冲突报错 [E: packages/core/src/command.ts:65]。
- MCP prompt 返回的二进制资源、图片或音频消息在 `promptMessageText()` 中被静默丢弃为空字符串 [E: packages/core/src/plugin/command.ts:106-110]。
- `packages/core/src/plugin/command/automation.txt` 虽在同目录存在，但 `CommandPlugin` 当前只注册了 `init` 与 `review` 两个内置模板命令 [E: packages/core/src/plugin/command.ts:30-33]。
- `template.replace("${path}", ...)` 仅替换首个 `${path}` 占位符，而 `$ARGUMENTS` 使用 `replaceAll` 且包裹为回调 `() => value` 以防用户输入含 `$&` 等替换模式 [E: packages/core/src/plugin/command.ts:42] [E: packages/core/src/plugin/command.ts:102]。

## Sources

- `packages/core/src/command.ts`
- `packages/core/src/plugin/command.ts`
- `packages/core/src/session/command.ts`

## 相关

- [MCP Client](mcp-client.md)
- [Session Inbox](../session-v2/inbox.md)
- [Plugin System](../server/plugin-system.md)
- [Eventing](../persistence/eventing.md)
- [Config v2 Integrations](../../surface/config/v2-integrations.md)
