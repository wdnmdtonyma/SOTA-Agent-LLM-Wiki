---
id: ref.data-model
title: Core Shared Data Model (@opencode/schema)
kind: reference
tier: T3
v: v2
source:
  - packages/schema/src/index.ts
  - packages/schema/src/schema.ts
  - packages/schema/src/identifier.ts
  - packages/schema/src/session.ts
  - packages/schema/src/session-message.ts
  - packages/schema/src/session-inbox.ts
  - packages/schema/src/session-error.ts
  - packages/schema/src/location.ts
  - packages/schema/src/tool.ts
  - packages/schema/src/permission.ts
  - packages/schema/src/token-usage.ts
  - packages/schema/src/money.ts
  - packages/schema/src/artifact.ts
  - packages/schema/src/space.ts
  - packages/schema/src/machine.ts
  - packages/core/src/session/schema.ts
  - packages/core/src/session/message.ts
symbols:
  - Session
  - SessionMessage
  - SessionInbox
  - SessionError
  - Location
  - Tool
  - Permission
  - TokenUsage
  - Money
  - Artifact
  - Space
  - Machine
related:
  - ref.events
  - ref.id-prefixes
  - ref.db-schema
  - spine.v2-event-sourcing
  - ref.tool-interface
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的全部跨包共享领域类型统一收敛在 `@opencode/schema`（`packages/schema/src/`），基于 Effect `Schema` 定义；`packages/core/src/session/schema.ts` 与 `packages/core/src/session/message.ts` 已退化为薄重导出层（分别仅 9 行与 2 行）。

## 能回答的问题

- `Session.Info`、`SessionMessage.Info`、`SessionInbox.Info` 各自包含哪些变体与关键时间字段？
- `packages/core/src/session/{schema,message}.ts` 与 `packages/schema/src/` 是什么关系？
- `Tool.Info`、`Tool.Context`、`Tool.Result`、`Tool.idempotent`、`Tool.durable` 在 schema 层如何定义？
- `Permission`、`Location`、`TokenUsage`、`Money`、`SessionError`、`Artifact`、`Space`、`Machine` 的核心结构是什么？

## 核心共享原语与 `core` 重导出层

- `packages/schema/src/schema.ts` 导出基础校验原语：`PositiveInt`、`NonNegativeInt`、`RelativePath`、`AbsolutePath`、`optional`、`withStatics`、`statics`、`DateTimeUtcFromMillis` [E: packages/schema/src/schema.ts:3]。
- `packages/schema/src/identifier.ts` 导出 `ascending()`、`descending()` 与 `create(descending, timestamp)` 用于生成可排序 ID [E: packages/schema/src/identifier.ts:11]。
- `packages/core/src/session/schema.ts` 仅重导出 `@opencode/schema/session` 的 `ID` 与 `Info` [E: packages/core/src/session/schema.ts:1]。
- `packages/core/src/session/message.ts` 仅重导出 `@opencode/schema/session-message` 的全部成员 [E: packages/core/src/session/message.ts:1]。

## 核心会话类型

### `Session.Info`（`packages/schema/src/session.ts`）

| 字段 | 类型 / 约束 | 语义 |
|---|---|---|
| `id` | `Session.ID` | 会话主键 [E: packages/schema/src/session.ts:34] |
| `parentID?` | `Session.ID` | 父会话（子代理会话） |
| `fork?` | `{ sessionID, boundary: ForkBoundary }` | 分叉源与边界 |
| `projectID` | `Project.ID` | 所属项目 ID |
| `agent?` / `model?` | `Agent.ID` / `Model.Ref` | 当前选中 Agent 与模型引用 |
| `cost` / `tokens` | `Money.USD` / `TokenUsage.Info` | 累计费用与 Token 用量 |
| `outcome?` | `"succeeded" \| "failed" \| "interrupted"` | 最近一次已完成执行的终态（随 `time.idle` 记录） |
| `time` | `{ created, updated, busy?, idle?, viewed?, archived? }` | 均为 `DateTimeUtcFromMillis` |
| `title?` / `metadata?` | `string` / `SessionMetadata` | 标题与扩展元数据 |
| `location` / `subpath?` | `Location.Ref` / `RelativePath` | 归属工作位置与相对子路径 |
| `permissions?` | `Permission.Ruleset` | 会话级权限规则（在 Agent 规则之后匹配，最后匹配项生效） |
| `revert?` | `Revert` | 当前暂存的回退状态 |

- 列表分页游标 `Session.ListCursor` 为 Base64Url 编码 JSON 品牌字符串（brand `"SessionsCursor"`），`ListFilter` 直接复用为 `session.list` HTTP 查询参数 [E: packages/schema/src/session.ts:127]。

### `SessionMessage.Info`（`packages/schema/src/session-message.ts`）

- 消息 ID 前缀为 `"msg_"`，提供 `create()` 与 `fromEvent(eventID)`（把 `evt_` 替换为 `msg_`）[E: packages/schema/src/session-message.ts:22]。
- 联合体 `Info` 包含 **11** 个带 `type` tag 的成员（另提供替换 `User` 为 `MediaUser` 的 `MediaInfo` 供 `experimental-media-uri` 客户端使用）[E: packages/schema/src/session-message.ts:313]：

| `type` tag | Schema 名 | 关键字段 | 定义行 |
|---|---|---|---|
| `"agent-switched"` | `AgentSelected` | `agent`, `previous?` | [E: packages/schema/src/session-message.ts:47] |
| `"model-switched"` | `ModelSelected` | `model`, `previous?` | [E: packages/schema/src/session-message.ts:55] |
| `"location-switched"` | `LocationSwitched` | `location`, `projectID?`, `subpath?`, `previous?` | [E: packages/schema/src/session-message.ts:63] |
| `"user"` | `User` / `MediaUser` | `text`, `files`, `agents`, `skills` | [E: packages/schema/src/session-message.ts:78] |
| `"synthetic"` | `Synthetic` | `text`, `description?` | [E: packages/schema/src/session-message.ts:92] |
| `"system"` | `System` | `text`（冻结的模型更新文本）, `description?` | [E: packages/schema/src/session-message.ts:100] |
| `"skill"` | `Skill` | `skill`, `name`, `text` | [E: packages/schema/src/session-message.ts:110] |
| `"shell"` | `Shell` | `shellID`, `command`, `status`, `exit?`, `output?`, `time.{created,completed?}` | [E: packages/schema/src/session-message.ts:119] |
| `"assistant"` | `Assistant` | `agent`, `model`, `credentialID?`, `content: AssistantContent[]`, `snapshot?`, `finish?`, `rawFinish?`, `native?`, `cost?`, `tokens?`, `error?`, `retry?`, `time.{created,firstToken?,streamed?,completed?}` | [E: packages/schema/src/session-message.ts:218] |
| `"compaction"` | `Compaction` | tagged union `status`: `"running"` / `"completed"`（含 `native?`、`summary`、`model?`）/ `"failed"`（含 `error`）；均含 `reason: "auto" \| "manual"` | [E: packages/schema/src/session-message.ts:299] |
| `"idle"` | `Idle` | `outcome: "succeeded" \| "failed" \| "interrupted"`, `error?`（重启不写入 `idle`） | [E: packages/schema/src/session-message.ts:311] |

- `AssistantContent`（3 个变体）：`"text"`（`AssistantText`）、`"reasoning"`（`AssistantReasoning`）、`"tool"`（`AssistantTool`）[E: packages/schema/src/session-message.ts:200]。
- `ToolState`（4 个变体，tag `"status"`）：`"streaming"`（字符串增量 `input`）、`"running"`（对象 `input` + `metadata` + 可选 durable `data`）、`"completed"`（非空 `content`）、`"error"`（`SessionError.Error`）[E: packages/schema/src/session-message.ts:166]。

### `SessionInbox.Info`（`packages/schema/src/session-inbox.ts`）

- 投递策略 `Delivery`：`"steer" | "queue"`（发送默认 `steer`）[E: packages/schema/src/session-inbox.ts:11]。
- 4 个带 `type` tag 的入站条目变体：`user`（`UserPayload` / `MediaUserPayload`）、`synthetic`（`SyntheticPayload`）、`compaction`（空对象）、`move`（`location`, `projectID`, `subpath?`）[E: packages/schema/src/session-inbox.ts:57]。

## 其他关键领域模型总表

| 模块文件 | 核心导出与要点 | 锚点 |
|---|---|---|
| `location.ts` | `Ref`（`directory`, `workspaceID?`）、`PublicRef`（省略 `workspaceID`）、`Info`（附 `project.{id,directory,canonical}`）、`response(data)` | [E: packages/schema/src/location.ts:9] |
| `tool.ts` | `Freeform`（`text`/`regex`/`lark`）、`CallID`、`Context`（含 `cancel?`, `codemode?`, `automation?`, `tool.call`）、`Options`、`Content`（`text`/`file`）、`Result`、`idempotent()`、`durable({ start, wait, cancel })` | [E: packages/schema/src/tool.ts:20] |
| `permission.ts` | `ID`（校验前缀 `"per"`，create 用 `"per_"`）、`Source`（`type: "tool"`）、`Request`、`Reply`（`"once" \| "always" \| "reject"`）、`Effect`（`"allow" \| "deny" \| "ask"`）、`Rule`、`Ruleset` | [E: packages/schema/src/permission.ts:10] |
| `token-usage.ts` | `Info`: `{ input, output, reasoning, cache: { read, write } }` 与 `total()` 求和函数 | [E: packages/schema/src/token-usage.ts:6] |
| `money.ts` | 品牌数值类型 `USD`、`USDPerMillionTokens`（均提供 `.zero`） | [E: packages/schema/src/money.ts:6] |
| `session-error.ts` | `Error`（identifier `"Session.StructuredError"`）：`type`, `message`, `status?`（100–599）, `response?.body`, `retryAfterMs?` | [E: packages/schema/src/session-error.ts:7] |
| `artifact.ts` | `ID`（`"art_"`）、`Capability`（8 项）、`Visibility`（`local`/`private`/`public`）、`Provider`、`Manifest`、`Info`、`Content`、`CreateInput`/`UpdateInput` | [E: packages/schema/src/artifact.ts:9] |
| `space.ts` | `Name`、`Key`、`Value`（单次写入上限 `MaxValueBytes = 1 MiB`、`MaxChanges = 1024`、`MaxSpaces = 100`）、`Page`（`Snapshot` / `Delta`）、`Event`（3 个） | [E: packages/schema/src/space.ts:23] |
| `machine.ts` | `Name`（禁止 `"local"`，2–63 字符）、`Version`、`UpdateMode`（`drain`/`force`）、`UpdateState`、`Refusal`、`Transport`（`websocket`/`iroh`）、`Status`（4 态）、`RelayUrl`、`Invite` | [E: packages/schema/src/machine.ts:16] |
| `config.ts` | `Info`（Class）、`Patch`、`Document`、`Directory`、`Entry`（联合） | [E: packages/schema/src/config.ts:27] |
| `rpc.ts` | `Method`、`PortableMethod`、`EventDefinition`、`Definition`、`define()`、`Failure` | [E: packages/schema/src/rpc.ts:54] |
| `project.ts` / `worktree.ts` / `workspace.ts` | 项目、Git 工作树与远程工作区元数据（含 `Worktree.Event.Resolved` 唯一非会话持久事件） | [E: packages/schema/src/worktree.ts:60] |
| `agent.ts` / `model.ts` / `provider.ts` / `credential.ts` / `integration.ts` / `mcp.ts` / `form.ts` / `job.ts` | Agent、模型/变体/引用、Provider、凭据（`OAuth`/`Key`/`External`）、集成认证方式、MCP（含 `2026-07-28` 协议枚举）、交互表单、后台任务 | [E: packages/schema/src/mcp.ts:20] |

- 兼容性目录 `packages/schema/src/v1/` 保留 `session.ts`、`permission.ts`、`filesystem.ts` 与 `legacy-event.ts` 供迁移与历史数据读取。

## Sources

- `packages/schema/src/index.ts`
- `packages/schema/src/schema.ts`
- `packages/schema/src/identifier.ts`
- `packages/schema/src/session.ts`
- `packages/schema/src/session-message.ts`
- `packages/schema/src/session-inbox.ts`
- `packages/schema/src/session-error.ts`
- `packages/schema/src/location.ts`
- `packages/schema/src/tool.ts`
- `packages/schema/src/permission.ts`
- `packages/schema/src/token-usage.ts`
- `packages/schema/src/money.ts`
- `packages/schema/src/artifact.ts`
- `packages/schema/src/space.ts`
- `packages/schema/src/machine.ts`
- `packages/schema/src/config.ts`
- `packages/schema/src/rpc.ts`
- `packages/schema/src/worktree.ts`
- `packages/schema/src/mcp.ts`
- `packages/core/src/session/schema.ts`
- `packages/core/src/session/message.ts`

## 相关

- [ref.events](events.md) — 事件清单与线格式
- [ref.id-prefixes](id-prefixes.md) — 各实体 ID 前缀汇总
- [ref.db-schema](db-schema.md) — SQLite 物理表结构
- [spine.v2-event-sourcing](../spine/v2-event-sourcing.md) — 领域事件与投影闭环
- [ref.tool-interface](tool-interface.md) — 工具运行时接口与约束
