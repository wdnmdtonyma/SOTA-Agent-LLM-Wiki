---
id: ref.id-prefixes
title: Branded ID 与前缀目录
kind: catalog
tier: T3
v: v2
source:
  - packages/schema/src/identifier.ts
  - packages/schema/src/artifact.ts
  - packages/schema/src/automation.ts
  - packages/schema/src/blob-store.ts
  - packages/schema/src/credential.ts
  - packages/schema/src/event.ts
  - packages/schema/src/form.ts
  - packages/schema/src/generate.ts
  - packages/schema/src/integration.ts
  - packages/schema/src/permission-saved.ts
  - packages/schema/src/permission.ts
  - packages/schema/src/pty.ts
  - packages/schema/src/session-id.ts
  - packages/schema/src/session-message.ts
  - packages/schema/src/shell.ts
  - packages/schema/src/workspace-id.ts
  - packages/schema/src/v1/permission.ts
  - packages/schema/src/v1/session.ts
symbols:
  - Identifier.ascending
  - Identifier.descending
  - Identifier.create
  - Automation.isRunSession
related:
  - ref.db-schema
  - ref.data-model
  - ref.auth-combinators
  - ref.permission-actions
  - persistence.database
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/schema/src/` 共定义 **48 个 `Schema.brand(...)` 品牌类型**，其中 **18 个**通过 `Identifier.ascending()` / `Identifier.descending()` 生成带下划线前缀的 26 字符有序 ID（另有派生会话前缀 `ses_aut_`），其余 **30 个**为无生成前缀的语义/游标/货币/路径品牌类型。

## 能回答的问题

- `Identifier.ascending()` 与 `Identifier.descending()` 如何编码时间戳、12-bit 计数器与 Base62 随机后缀？
- 哪些 ID 按时间升序生成（`ascending`），哪些按时间降序生成（`descending`）？
- 全部 18 个带前缀 ID 与 30 个无前缀 `Schema.brand` 各自位于哪个源码文件？
- 自动化运行子会话如何使用派生前缀 `ses_aut_` 标识？

## 1. 有序 ID 生成算法（`packages/schema/src/identifier.ts`）

- 总后缀长度 `length = 26`：前 **12 位十六进制**编码 `BigInt(lastTime) * 0x1000n + BigInt(counter)`（`descending` 时按位取反 `~current`），后 **14 位**由 `crypto.getRandomValues` 映射到 Base62 字符表 `0-9A-Za-z` [E: packages/schema/src/identifier.ts:3] [E: packages/schema/src/identifier.ts:19]。
- 同毫秒溢出保护：单毫秒内创建数触及 `0xfff`（4095）时主动推进 `lastTime++` 并重置 `counter = 0`，避免计数器溢出进下一毫秒时间戳位 [E: packages/schema/src/identifier.ts:25]。

## 2. 全部 18 个带生成前缀的 Branded ID

| # | 前缀 | 排序 | Brand 名 | 源码锚点 | 备注 |
|---:|---|---|---|---|---|
| 1 | `art_` | `ascending` | `Artifact.ID` | [E: packages/schema/src/artifact.ts:13] | 工件 ID |
| 2 | `aut_` | `ascending` | `Automation.ID` | [E: packages/schema/src/automation.ts:14] | 自动化任务 ID |
| 3 | `blob_` | `descending` | `Blob.ID` | [E: packages/schema/src/blob-store.ts:17] | `blob_v2` 记录 ID |
| 4 | `con_` | `ascending` | `Integration.AttemptID` | [E: packages/schema/src/integration.ts:94] | 登录/命令授权尝试 ID |
| 5 | `cred_` | `ascending` | `Credential.ID` | [E: packages/schema/src/credential.ts:13] | 集成凭据 ID |
| 6 | `evt_` | `ascending` | `Event.ID` | [E: packages/schema/src/event.ts:12] | 持久化事件 ID |
| 7 | `frm_` | `ascending` | `Form.ID` | [E: packages/schema/src/form.ts:14] | 校验 `isStartingWith("frm_")` |
| 8 | `msg_` | `ascending` | `Session.Message.ID` | [E: packages/schema/src/session-message.ts:26] | V2 会话消息 ID |
| 9 | `msg_` | `ascending` | `SessionV1.MessageID` | [E: packages/schema/src/v1/session.ts:19] | V1 兼容消息 ID |
| 10 | `per_` | `ascending` | `Permission.ID` | [E: packages/schema/src/permission.ts:13] | V2 权限请求 ID（校验 `isStartingWith("per")`） |
| 11 | `per_` | `ascending` | `PermissionV1.ID` | [E: packages/schema/src/v1/permission.ts:12] | V1 兼容权限 ID |
| 12 | `prt_` | `ascending` | `SessionV1.PartID` | [E: packages/schema/src/v1/session.ts:25] | V1 兼容 Part ID |
| 13 | `psv_` | `ascending` | `PermissionSaved.ID` | [E: packages/schema/src/permission-saved.ts:11] | 已保存 Allow always 规则 ID |
| 14 | `pty_` | `ascending` | `PtyID` | [E: packages/schema/src/pty.ts:16] | 终端 PTY 会话 ID |
| 15 | `ses_` | `descending` | `SessionID` | [E: packages/schema/src/session-id.ts:9] | 会话 ID（倒序便于列表最新优先） |
| 16 | `sh_` | `ascending` | `Shell.ID` | [E: packages/schema/src/shell.ts:16] | Shell 执行实例 ID |
| 17 | `video_` | `descending` | `Generate.VideoID` | [E: packages/schema/src/generate.ts:99] | 异步视频生成任务 ID |
| 18 | `wrk_` | `ascending` | `Workspace.ID` | [E: packages/schema/src/workspace-id.ts:9] | Workspace ID（权限路径中也作为环境前缀 `wrk_…:`） |

### 派生前缀

- `ses_aut_`：`Automation.isRunSession(sessionID)` 通过 `sessionID.startsWith("ses_aut_")` 判定某会话是否由自动化任务拉起 [E: packages/schema/src/automation.ts:88]。

## 3. 其余 30 个无生成前缀的 `Schema.brand` 类型

| 类别 | Brand 名 | 源码文件 |
|---|---|---|
| 实体/资源 ID | `Agent.ID`、`Agent.Name`、`Artifact.ProviderID`、`Environment.ID`、`Integration.ID`、`Integration.MethodID`、`Model.ID`、`Model.VariantID`、`Model.Family`、`Plugin.ID`、`Project.ID`、`Provider.ID`、`Push.DeviceID`、`Skill.ID`、`Skill.Name`、`Snapshot.ID`、`Tool.CallID`、`WebSearch.ID`、`Worktree.StrategyID` | `agent.ts`, `artifact.ts`, `environment.ts`, `integration-id.ts`, `model.ts`, `plugin.ts`, `project-id.ts`, `provider.ts`, `push.ts`, `skill.ts`, `snapshot.ts`, `tool.ts`, `websearch.ts`, `worktree.ts` |
| 事件与指令键 | `Event.Seq`、`Event.Version`、`Instruction.Key`、`Instruction.Hash` | `event.ts`, `instruction.ts` |
| 分页游标 | `Blob.ListCursor`、`SessionAsset.ListCursor`、`SessionsCursor` | `blob-store.ts`, `session-asset.ts`, `session.ts` |
| 金额与路径 | `Money.USD`、`Money.USDPerMillionTokens`、`RelativePath`、`AbsolutePath` | `money.ts`, `schema.ts` |

> 计数核验：18 个带生成前缀 + 30 个无生成前缀 = **48 个 `Schema.brand(...)` 定义**（覆盖 `packages/schema/src/` 全目录）。

## Sources

- `packages/schema/src/identifier.ts`
- `packages/schema/src/artifact.ts`
- `packages/schema/src/automation.ts`
- `packages/schema/src/blob-store.ts`
- `packages/schema/src/credential.ts`
- `packages/schema/src/event.ts`
- `packages/schema/src/form.ts`
- `packages/schema/src/generate.ts`
- `packages/schema/src/integration.ts`
- `packages/schema/src/permission-saved.ts`
- `packages/schema/src/permission.ts`
- `packages/schema/src/pty.ts`
- `packages/schema/src/session-id.ts`
- `packages/schema/src/session-message.ts`
- `packages/schema/src/shell.ts`
- `packages/schema/src/workspace-id.ts`
- `packages/schema/src/v1/permission.ts`
- `packages/schema/src/v1/session.ts`

## 相关

- [SQLite Drizzle 表与迁移目录](./db-schema.md)
- [数据模型参考](./data-model.md)
- [鉴权组合子与 Schema](./auth-combinators.md)
- [权限 Action 目录](./permission-actions.md)
- [数据库子系统](../subsystems/persistence/database.md)
