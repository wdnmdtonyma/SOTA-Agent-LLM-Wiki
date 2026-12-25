---
id: integrations.acp
title: ACP 协议适配器（Agent Client Protocol）
kind: subsystem
tier: T2
v: v2
source:
  - packages/cli/src/acp/agent.ts
  - packages/cli/src/acp/capabilities.ts
  - packages/cli/src/acp/catalog.ts
  - packages/cli/src/acp/child.ts
  - packages/cli/src/acp/client.ts
  - packages/cli/src/acp/compaction.ts
  - packages/cli/src/acp/config-option.ts
  - packages/cli/src/acp/connection.ts
  - packages/cli/src/acp/content.ts
  - packages/cli/src/acp/directories.ts
  - packages/cli/src/acp/elicitation.ts
  - packages/cli/src/acp/error.ts
  - packages/cli/src/acp/permission.ts
  - packages/cli/src/acp/prompt.ts
  - packages/cli/src/acp/replay.ts
  - packages/cli/src/acp/service.ts
  - packages/cli/src/acp/sessions.ts
  - packages/cli/src/acp/tool.ts
  - packages/cli/src/acp/translate.ts
  - packages/cli/src/acp/turn.ts
symbols:
  - ACP
  - ACPCapabilities
  - ACPCatalog
  - ACPChild
  - ACPClient
  - ACPCompaction
  - ACPConnection
  - ACPDirectories
  - ACPElicitation
  - ACPError
  - ACPPermission
  - ACPPrompt
  - ACPReplay
  - ACPService
  - ACPSessions
  - ACPTranslate
  - ACPTurn
related:
  - cli.commands
  - server.http-server
  - integrations.question
  - execution.permissions-v2
  - integrations.mcp-client
  - session-v2.compaction
  - session-v2.subagents-background
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 ACP 适配器（`packages/cli/src/acp/`）基于 `@agentclientprotocol/sdk` 实现，通过 `@opencode/client/effect`（`OpenCodeClient`）将标准 ACP JSON-RPC 请求/通知桥接到 OpenCode 服务端，并支持自定义 `_session/steering`、子会话更新投影（`opencode/child-session-updates`）、表单 elicitation、压缩状态流式转发与跨回合后台事件消费者。

## 能回答的问题

- `ACP.connect()` 注册了哪些 ACP 请求、通知与扩展方法，如何保证请求响应后再派发后续更新（`ACPConnection.Responded`）？
- `ACPTurn` 如何通过单连接单事件流 + `backgroundTurn` 在回合结束后继续接收子代理、后台 shell 与未决权限/表单结算事件？
- `ACPElicitation` 对表单做了哪些安全过滤（禁采集凭据、禁 `when` 条件、禁 `external` 字段）以及如何处理不可展示的 `question`？
- `ACPCatalog`、`ACPSessions` 如何与服务端事件流保持模型、模式、命令、MCP 与 `Goal` 同步，且避免本地切换回声震荡？
- `ACPPermission` 如何为 `patch` / 文件工具生成权限预览 diff 和完成态 diff，以及如何把错误映射为 ACP `RequestError`？

## 职责边界

- **连接与协议层**：`agent.ts` 绑定 13 个标准请求/通知与 `_session/steering` 扩展 [E: packages/cli/src/acp/agent.ts:69-125]；`connection.ts` 拦截 JSON-RPC 响应写回时机触发 `Responded` 栅栏 [E: packages/cli/src/acp/connection.ts:36-44]；`capabilities.ts` 解析客户端能力（`opencode/child-session-updates`、`elicitation.form`、`session.compaction`）[E: packages/cli/src/acp/capabilities.ts:7-13]。
- **目录与会话层**：`catalog.ts` 维护按 `cwd` 缓存的模型/模式/命令/技能/provider 快照并订阅重载 [E: packages/cli/src/acp/catalog.ts:44-49] [E: packages/cli/src/acp/catalog.ts:98-119]；`sessions.ts` 管理已挂载会话、选择回声去重、MCP 注册与 `Location` 重启后的 `restoreMcp()` [E: packages/cli/src/acp/sessions.ts:68-183]；`directories.ts` 把 `additionalDirectories` 转换为 `external_directory` 权限规则并持久化在 `session.metadata["opencode.acp.additionalDirectories"]` [E: packages/cli/src/acp/directories.ts:12] [E: packages/cli/src/acp/directories.ts:71-75]。
- **服务与回放层**：`service.ts` 实现全部 ACP 业务方法（含关闭未发过 prompt 的空会话时自动删除）[E: packages/cli/src/acp/service.ts:117-126]；`replay.ts` 分页读取历史消息（每页 200 条）重放为 ACP `SessionUpdate` [E: packages/cli/src/acp/replay.ts:16-37]。
- **回合执行与翻译层**：`turn.ts` 管理单会话并发保护、订阅交接、串行 `askQueue` 与中断排空（默认 5 秒 `CancelDrainTimeout`）[E: packages/cli/src/acp/turn.ts:48]；`translate.ts` 为纯函数状态机 `fold()` [E: packages/cli/src/acp/translate.ts:95-138]；`compaction.ts`、`child.ts`、`tool.ts`、`content.ts`、`prompt.ts` 负责各类载荷转换。
- **人机交互与错误层**：`permission.ts`、`elicitation.ts` 处理权限与表单；`client.ts` 与 `error.ts` 将服务端错误分类转换为 JSON-RPC `RequestError`（`provider.quota` 映射到自定义码 `-32003`）[E: packages/cli/src/acp/error.ts:122-123]。

## 关键文件

| 模块 | 文件 | 职责 / 关键符号 |
|---|---|---|
| 入口与连接 | `agent.ts`, `connection.ts`, `capabilities.ts` | `ACP.connect`, `ACPConnection.Responded`, `ACPCapabilities.parse` |
| 目录与选项 | `catalog.ts`, `config-option.ts` | `ACPCatalog.make`, `builtinCommands`（含 `compact`）, `configOptions`, `parseModelSelection` |
| 服务与会话 | `service.ts`, `sessions.ts`, `directories.ts`, `replay.ts` | `ACPService.make`, `ACPSessions.make`, `ACPDirectories.activate`, `ACPReplay.history` |
| 回合与翻译 | `turn.ts`, `translate.ts`, `prompt.ts`, `content.ts`, `child.ts`, `compaction.ts`, `tool.ts` | `ACPTurn.make`, `ACPTranslate.fold`, `ACPPrompt.prepare`, `ACPChild.project`, `ACPCompaction.apply`, `canonicalName` |
| 交互与错误 | `permission.ts`, `elicitation.ts`, `client.ts`, `error.ts` | `ACPPermission.ask`, `withCompletedDiffs`, `ACPElicitation.requestedSchema`, `ACPClient.classify`, `ACPError.toRequestError` |

（以上文件均位于 `packages/cli/src/acp/` 下。）

## 协议表面与数据模型

### 注册的 ACP 方法

- 标准请求：`initialize`、`authenticate`（仅 `opencode-login`）、`session/new`、`session/load`、`session/list`、`session/delete`、`session/resume`、`session/close`、`session/fork`、`session/set_config_option`、`session/set_mode`、`session/prompt` [E: packages/cli/src/acp/agent.ts:69-116]。
- 标准通知：`session/cancel` [E: packages/cli/src/acp/agent.ts:117-118]。
- 扩展请求：`_session/steering`（在无运行回合时返回 `{ outcome: "promptRequired", reason: "noRunningTurn" }` 而不启动新回合）[E: packages/cli/src/acp/agent.ts:122-125] [E: packages/cli/src/acp/turn.ts:594-610]。
- 扩展能力与通知：`agentCapabilities._meta["opencode/child-session-updates"] = true`、`_meta.steering.supported = true`；子会话更新使用 `opencode/session/child_update` 通知 [E: packages/cli/src/acp/service.ts:148-152] [E: packages/cli/src/acp/child.ts:3]；`Goal` 变更经 `client.rpc(Goal.Definition)` 订阅后以 `session_info_update._meta["opencode/goal"]` 发出 [E: packages/cli/src/acp/sessions.ts:105-119]。

### 工具名归一化与 V1 历史兼容

`tool.ts` 的 `V1Aliases` 将旧名 `bash → shell`、`task → subagent`、`apply_patch → patch`，`filePath()` 回退读取历史 `input.filePath`，以便 `session/load` 重放迁移后的旧会话 [E: packages/cli/src/acp/tool.ts:174-189]。

## 控制流

### 1. 初始化与 `session/new` / `load` / `close`

1. `ACP.connect()` 创建 `Deferred` 栅栏 `ready`（因为请求可能在服务构建完之前分发）并绑定 `ACPConnection.Responded` 服务到每个请求 context [E: packages/cli/src/acp/agent.ts:28-44]。
2. `initialize` 声明支持 HTTP MCP 与 stdio MCP（拒绝 `sse` 与 `acp` 类型 [E: packages/cli/src/acp/service.ts:288-296]）、`embeddedContext`/`image` prompt、`additionalDirectories`/`close`/`delete`/`fork`/`list`/`resume` 会话能力，以及可选的 `terminal-auth` 元数据 [E: packages/cli/src/acp/service.ts:132-154]。
3. `ACPCatalog.load()` 在冷 `Location` 上以 `25 ms` 间隔（最多 5 秒）轮询等待 `plugin.list` 非空且 `model`/`agent` 均就绪；并提前订阅事件流（`model/agent/command/skill/provider.updated`）以合并并发重载请求 [E: packages/cli/src/acp/catalog.ts:53-70] [E: packages/cli/src/acp/catalog.ts:134-143]。
4. `attach()` 挂接会话范围，等 `ACPConnection.Responded` 完成后才推送 `available_commands_update` 并合并 `catalog.changes` 与远端 `selected` 队列持续推送 `config_option_update` [E: packages/cli/src/acp/sessions.ts:187-226]。
5. `sessions.select()` 在向服务端发切换请求前先乐观更新 `selection` 并压入 `pending` 队列，过滤掉对应回声以防震荡；请求失败则回滚到最新 `pending` 或 `confirmed` 值 [E: packages/cli/src/acp/sessions.ts:246-274]。
6. `closeSession()` 对空闲会话也会调用 `session.interrupt`（防止后台任务悬挂），若该会话从未发过 prompt 且服务端消息列表为空则自动 `session.remove` [E: packages/cli/src/acp/service.ts:117-126] [E: packages/cli/src/acp/turn.ts:615-621]。

### 2. 回合执行、`backgroundTurn` 交接与中断排空

1. `ACPTurn.prompt()` 同步检查 `FiberMap.hasUnsafe(turns, sessionId)` 拒绝同会话并发 prompt，并监听 `AbortSignal` 把 `$/cancel_request` 视作 `Fiber.interrupt` [E: packages/cli/src/acp/turn.ts:577-591]。
2. `open()` 检查 `backgrounds` `WeakMap`：若上回合留下了活着的 `followBackground` 消费者，则发送 `"prompt"` 标记让其排空并无缝复用同一个事件订阅、`askQueue` 和子会话深度表 [E: packages/cli/src/acp/turn.ts:96-116]。
3. `ACPPrompt.prepare()` 解析内容块：含 `annotations.audience: ["assistant"]` 的文本作为 `synthetic` 先发（`resume: false`），`["user"]` 作为 `ignored` 丢弃；不可读的 `file://` 退化为 markdown 链接文本；首词匹配 `/compact` 时启动压缩，匹配命令时调 `session.command`，匹配技能 ID 时附加 `skills` 参数 [E: packages/cli/src/acp/content.ts:17-63] [E: packages/cli/src/acp/prompt.ts:24-46]。
4. `consume()` 等待 `server.connected` 后进入 `ACPTranslate.fold()` 循环：将文本/推理/工具/压缩/重试/子会话事件转为 `Output`；在有嵌套 listener 时，通过共享 `seen` `WeakSet` 与 `listeners` 深度表确保每个权限/表单只由**最近**的父会话 listener 弹窗 [E: packages/cli/src/acp/turn.ts:132-145] [E: packages/cli/src/acp/turn.ts:213-226]。
5. 所有提问（权限与表单）进入每条订阅独有的串行 `askQueue` 逐个向客户端请求，并和 `settled`（他处已答）及 `cancelled`（本回合取消）竞速 [E: packages/cli/src/acp/turn.ts:174-209]。
6. 回合中断时 `windDown()` 通知取消并调服务端 `interrupt`，最多等待 `CancelDrainTimeout`（默认 `5 seconds`，高于 shell 工具 SIGKILL 的 3 秒宽限）让服务端收尾，超时则强制中断消费协程并用 `ACPTranslate.abandon()` 把挂起工具标记为 `Cancelled` [E: packages/cli/src/acp/turn.ts:48] [E: packages/cli/src/acp/turn.ts:428-439]。
7. `handoff()` 在响应写回客户端后启动 `followBackground` 持续监听子会话/后台 shell/延迟权限结算事件；`settle()` 上报 `usage_update`（累加子代理会话花费，并发 4）并映射 `stopReason`（`cancelled` / `max_tokens` / `refusal` / `end_turn`）[E: packages/cli/src/acp/turn.ts:460-544] [E: packages/cli/src/acp/translate.ts:519-527]。

### 3. 权限预览与 Form Elicitation

- **权限（`permission.ts`）**：`permissionPreviews()` 对 `patch` 直接从原始 `hunks` + `Patch.derive()` 计算 diff（因 Core 展示 diff 裁过缩进会导致 `applyPatch` 失败），其他文件工具从 `metadata.files` 反向/正向应用补丁；完成态 `withCompletedDiffs()` 跳过 `execute`（同一脚本可能多次改同一文件）[E: packages/cli/src/acp/permission.ts:90-146]。仅当 `save` 非空时提供 `allow_always` 选项 [E: packages/cli/src/acp/permission.ts:74]。
- **表单（`elicitation.ts`）**：仅当客户端支持 `elicitation.form` 且 `metadata.kind` 为 `"question"` 或 `"websearch.provider"` 时尝试转换；屏蔽含 `password|secret|token|api[_ -]?key|credential|private[_ -]?key` 的非选择/允许自定义输入字段（带选项且含敏感词的 `custom` 会被降级为 `custom: false`）；拒绝含 `external`、`when` 条件、无默认值的隐藏必填项，或 `custom` 与 `required` / 键名 `<key>_custom` 冲突的字段 [E: packages/cli/src/acp/elicitation.ts:19-63] [E: packages/cli/src/acp/elicitation.ts:113-142]。若无法展示且属于 `question`，携带 `UnshownQuestionMessage` 取消表单让模型继续而非中断回合 [E: packages/cli/src/acp/elicitation.ts:35-69]。

## 设计动机与权衡

- **`ACPConnection.Responded` 栅栏**：避免 `available_commands_update` 或 `followBackground` 通知抢在 `session/new` / `session/prompt` 自身 JSON-RPC 响应之前抵达客户端，导致客户端状态机乱序 [E: packages/cli/src/acp/connection.ts:36-44] [E: packages/cli/src/acp/sessions.ts:206-209]。
- **共享 `seen` + 最近 listener 投影**：当客户端同时 attach 了父会话与子会话时，避免同一个子代理的权限请求在两处重复弹窗 [E: packages/cli/src/acp/turn.ts:132-145] [E: packages/cli/src/acp/turn.ts:213-226]。
- **拒绝表单采集凭据**：ACP `form` mode 不具备加密/隐藏输入语义，因此 `elicitation.ts` 宁可降级或取消也不透出密钥输入框 [E: packages/cli/src/acp/elicitation.ts:19-21]。
- **`execute` 跳过完成态 diff 重建**：脚本内可能多次编辑同一文件，用磁盘最终状态反推每次修改会产生失真预览 [E: packages/cli/src/acp/permission.ts:95]。

## Gotchas

- `ACP` `prompt` 遇到 `command`（非 `compact`）时不会等待 `session.inbox.delivered` 匹配而是提交后立即返回 `"succeeded"` [E: packages/cli/src/acp/turn.ts:452-454] [E: packages/cli/src/acp/turn.ts:552-559]。
- `ACPDirectories.rules()` 会同时对原始拼写路径和 `FSUtil.resolve` 真实路径生成 `external_directory` 放行规则（且拒绝含 `*`/`?` 的目录）[E: packages/cli/src/acp/directories.ts:16-22] [E: packages/cli/src/acp/directories.ts:71-75]。
- `ACPSessions` 仅在 `catalog.commands` 变化时重发 `available_commands_update`，未把 `skills` 单独加入该比较条件 [E: packages/cli/src/acp/sessions.ts:161]。
- `ACPCompaction` 在客户端不支持 `session.compaction` 时降级为 `session_info_update._meta["opencode/compaction"]`；在子会话且客户端未开启 `childSessionUpdates` 时也会避免发送标准压缩更新以免被误认为父会话压缩 [E: packages/cli/src/acp/compaction.ts:36-41] [E: packages/cli/src/acp/compaction.ts:104-114]。

## Sources

- `packages/cli/src/acp/agent.ts`
- `packages/cli/src/acp/capabilities.ts`
- `packages/cli/src/acp/catalog.ts`
- `packages/cli/src/acp/child.ts`
- `packages/cli/src/acp/client.ts`
- `packages/cli/src/acp/compaction.ts`
- `packages/cli/src/acp/config-option.ts`
- `packages/cli/src/acp/connection.ts`
- `packages/cli/src/acp/content.ts`
- `packages/cli/src/acp/directories.ts`
- `packages/cli/src/acp/elicitation.ts`
- `packages/cli/src/acp/error.ts`
- `packages/cli/src/acp/permission.ts`
- `packages/cli/src/acp/prompt.ts`
- `packages/cli/src/acp/replay.ts`
- `packages/cli/src/acp/service.ts`
- `packages/cli/src/acp/sessions.ts`
- `packages/cli/src/acp/tool.ts`
- `packages/cli/src/acp/translate.ts`
- `packages/cli/src/acp/turn.ts`

## 相关

- [CLI 命令列表](../../surface/cli/commands.md)
- [HTTP Server](../server/http-server.md)
- [Question / Form](question.md)
- [Permissions v2](../execution/permissions-v2.md)
- [MCP Client](mcp-client.md)
- [Compaction](../session-v2/compaction.md)
- [Subagents & Background](../session-v2/subagents-background.md)
