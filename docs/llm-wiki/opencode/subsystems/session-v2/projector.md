---
id: session-v2.projector
title: Session V2 Projector、Part 行拆分与 SQLite 模型
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/projector.ts
  - packages/core/src/session/message-updater.ts
  - packages/core/src/session/event.ts
  - packages/core/src/session/sql.ts
  - packages/core/src/session/info.ts
  - packages/schema/src/session-event.ts
symbols:
  - SessionProjector
  - SessionMessageUpdater
  - SessionAlreadyProjected
  - setIdle
  - fromRow
  - SessionTable
  - SessionMessageTable
  - SessionPartTable
  - SessionInboxTable
  - InstructionEntryTable
  - InstructionBlobTable
  - InstructionStateTable
  - LegacyBlobTable
  - LegacyBlobRefTable
  - BlobRefTable
  - SessionAssetTable
related:
  - spine.v2-event-sourcing
  - session-v2.inbox
  - session-v2.history-selection
  - session-v2.context-instructions
  - session-v2.message-lowering
  - session-v2.search-revert-transfer
  - persistence.database
  - persistence.eventing
  - ref.db-schema
  - ref.events
  - ref.data-model
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的会话事件投影与落库子系统：将全部 49 个持久 `SessionEvent` 及 `Worktree.Event.Resolved` 投影至 11 张会话域 SQLite 表，由纯 reducer `SessionMessageUpdater` 驱动消息状态机，并默认开启 `partRowWrites` 将每个 assistant content part 拆分为独立的 `session_part` 行以消除流式/工具更新时的整消息写放大。

## 能回答的问题

- `SessionProjector` 默认的 `partRowWrites` 与回退路径 `messageWrites` 在读写、blob 引用与旧行懒迁移上有何差异？
- 为什么 `partRowWrites.updateMessage` 用 `json_set` / `json_extract` 而不是 SQLite 的 `->` 操作符？
- `SessionProjector` 订阅了哪些事件，如何通过 `UsageUpdated` 向外广播汇总用量？
- `projectFork`、`RevertEvent.Committed` 与 `Worktree.Event.Resolved` 各自修改哪些表和辅助状态？
- `packages/core/src/session/sql.ts` 定义了哪 11 张表，修改前 3 张表时为何必须注意 `SessionSearchIndex` 触发器？

## 职责边界与关键文件

| 模块 | 职责 | 源文件 |
|---|---|---|
| `SessionProjector` | 注册 `bus.project` 投影回调与用量汇总订阅；实现 `partRowWrites`/`messageWrites`、`projectFork`、`projectIdle` 与 `Worktree.Event.Resolved` | `packages/core/src/session/projector.ts` |
| `SessionMessageUpdater` | 无 IO 副作用的纯 reducer（`update(adapter, event)`），统一映射消息级与 part 级状态跃迁 | `packages/core/src/session/message-updater.ts` |
| `SessionEvent` | 转发 `@opencode/schema/session-event`（49 durable + 6 ephemeral 事件定义） | `packages/core/src/session/event.ts`、`packages/schema/src/session-event.ts` |
| SQLite Schema | 定义 11 张会话域 Drizzle 表及部分索引 | `packages/core/src/session/sql.ts` |
| `fromRow` | 把 `session_v2` 行映射为 `SessionSchema.Info`，解包 `PersistedRevert` 并剥离内部 cwd 元数据 | `packages/core/src/session/info.ts` |

## 数据模型

### 会话域 11 张表（`packages/core/src/session/sql.ts`）

| 表名 | 导出符号 | 主键 / 关键索引 | 职责 | 证据 |
|---|---|---|---|---|
| `session_v2` | `SessionTable` | `id`；部分索引 `time_suspended is not null`、`doorbell = 1` | 会话元数据、用量累计、`revert`、`time_busy`/`time_idle`/`time_viewed`、`time_suspended`/`doorbell` | [E: packages/core/src/session/sql.ts:39] [E: packages/core/src/session/sql.ts:93] [E: packages/core/src/session/sql.ts:96] |
| `session_message` | `SessionMessageTable` | `id`；唯一 `(session_id, seq)` | 消息信封（拆分后的 assistant 行保持 `content: []`） | [E: packages/core/src/session/sql.ts:102] [E: packages/core/src/session/sql.ts:116] |
| `session_part` | `SessionPartTable` | `(message_id, ordinal)`；`(session_id, message_id, ordinal)` | assistant 各 content part 独立行（含 `type`、`call_id`、JSON `data`） | [E: packages/core/src/session/sql.ts:123] [E: packages/core/src/session/sql.ts:141] [E: packages/core/src/session/sql.ts:142] |
| `session_inbox` | `SessionInboxTable` | `id`；唯一 `(session_id, enqueued_seq)` | pending-only 待处理输入队列 | [E: packages/core/src/session/sql.ts:146] [E: packages/core/src/session/sql.ts:168] |
| `instruction_entry` | `InstructionEntryTable` | `(session_id, key)` | API 附加的会话上下文条目（软删除 `removed`） | [E: packages/core/src/session/sql.ts:172] [E: packages/core/src/session/sql.ts:184] |
| `instruction_blob` | `InstructionBlobTable` | `hash` | 内容寻址指令 JSON 值 | [E: packages/core/src/session/sql.ts:187] |
| `instruction_state` | `InstructionStateTable` | `session_id` | epoch 基线与当前哈希表 | [E: packages/core/src/session/sql.ts:192] |
| `blob` | `LegacyBlobTable` | `hash` | 旧版 SQLite 内联二进制表（保留兼容读取） | [E: packages/core/src/session/sql.ts:207] |
| `blob_ref` | `LegacyBlobRefTable` | `(session_id, message_id, hash)` | 旧版 blob 引用计数表 | [E: packages/core/src/session/sql.ts:220] |
| `blob_ref_v2` | `BlobRefTable` | `(session_id, message_id, blob_id)` | 新版 `blob_v2` 文件存储引用表 | [E: packages/core/src/session/sql.ts:244] |
| `session_asset` | `SessionAssetTable` | `id`（`message_id` 无外键） | 会话媒体资产索引表（按 `seq, position` 索引） | [E: packages/core/src/session/sql.ts:271] [E: packages/core/src/session/sql.ts:301] |

### 事件清点（`@opencode/schema/session-event`）

- `DurableDefinitions`：包含公共 `Definitions` 中的全部 durable 事件，另加不对公共清单暴露的内部/重放事件 `UsageRecorded` 与 `MessageContentUpdated` [E: packages/schema/src/session-event.ts:738]。
- 源码共定义 49 个 `Event.durable` 与 6 个 `Event.ephemeral`（`UsageUpdated`、`Text.Delta`、`Reasoning.Delta`、`Tool.Input.Delta`、`Tool.Progress`、`Compaction.Delta`）[E: packages/schema/src/session-event.ts:172] [E: packages/schema/src/session-event.ts:743]。
- `SessionProjector` 对每个 `DurableDefinitions` 注册 `bus.project`，并另起 scoped fiber 订阅 `[Step.Ended, Step.Failed, UsageRecorded]` 以重发瞬时 `SessionEvent.UsageUpdated`（`Step.Failed` 仅在携带 `cost` 与 `tokens` 时发布）[E: packages/core/src/session/projector.ts:993] [E: packages/core/src/session/projector.ts:996]。

## 控制流

### 1. Part 行拆分双写路径（`partRowWrites` vs `messageWrites`）

每次执行 `run(db, event)` 时，`partRowsEnabled` 现读当前 `Config` 的 `experimental?.part_rows`；只要未显式设为 `false`（或无 `Config.Service`）即默认启用 `partRowWrites` [E: packages/core/src/session/projector.ts:362] [E: packages/core/src/session/projector.ts:403]：

| 维度 | `partRowWrites`（默认） | `messageWrites`（`experimental.part_rows: false`） |
|---|---|---|
| assistant 信封读取 | 只解码 `session_message` 行，不拼装 parts [E: packages/core/src/session/projector.ts:721] | 经 `SessionHistory.withParts` 拼装完整消息后修改 [E: packages/core/src/session/projector.ts:588] |
| 信封更新 | 用 `json_set(..., '$.content', json(coalesce(json_extract(...), '[]')))` 保留既有形状 [E: packages/core/src/session/projector.ts:714] | 对已拆分子行消息保持 `content: []` 并逐 ordinal 比较 JSON 字符串只写变更行 [E: packages/core/src/session/projector.ts:543] [E: packages/core/src/session/projector.ts:573] |
| 追加 part | `prepareAssistantParts(id, true)` 后取 `max(ordinal) + 1` 单行插入并记录 blob refs [E: packages/core/src/session/projector.ts:724] | Immer 修改整消息后整批写回 |
| 更新 part | 仅查询匹配 `(type, call_id, incompleteReasoning)` 的最新单行，Immer `produce` 无变化则跳过写库，且仅当 `externalizePart` 实际抽离媒体时才记 refs [E: packages/core/src/session/projector.ts:743] [E: packages/core/src/session/projector.ts:772] [E: packages/core/src/session/projector.ts:782] | Immer 修改整消息后 diff 写入 |
| 全量替换 | `prepareAssistantParts(id, false)` 删除旧行、批量插入新行并 `SessionBlob.syncRefs` 释放失效引用 [E: packages/core/src/session/projector.ts:785] [E: packages/core/src/session/projector.ts:796] | `MessageContentUpdated` 触发 `syncRefs` [E: packages/core/src/session/projector.ts:584] |

`prepareAssistantParts(messageID, carry)` 是旧内联 assistant 行迁移至 `session_part` 的**唯一入口** [E: packages/core/src/session/projector.ts:636]：当 `inlineCount > 0` 时读取整行，若 `carry === true` 则把内联 parts 追加在已有 `max(ordinal)` 之后（保证降级写入后再升级不丢内容），随后将信封 `content` 清空为 `[]` [E: packages/core/src/session/projector.ts:665] [E: packages/core/src/session/projector.ts:687]。

新插入的 assistant 消息在 `insertMessage` 中同样直接将 `content` 拆写入 `session_part`，消息行保留 `content: []` [E: packages/core/src/session/projector.ts:808] [E: packages/core/src/session/projector.ts:817] [E: packages/core/src/session/projector.ts:833]。

### 2. 纯 reducer（`SessionMessageUpdater.update`）

`Adapter` 接口抽象 8 个读方法与 7 个写方法 [E: packages/core/src/session/message-updater.ts:6]。核心状态规则：

- **`session.step.started`**：若 `assistantMessageID` 已存在（重试复用）则重置其终态字段与时间；否则先用当前时间收口旧的未完成 assistant，再追加新 assistant [E: packages/core/src/session/message-updater.ts:220] [E: packages/core/src/session/message-updater.ts:223] [E: packages/core/src/session/message-updater.ts:243]。
- **`session.step.failed`**：若步骤已完成（`time.completed !== undefined`）直接忽略，防止迟到失败覆盖终态 [E: packages/core/src/session/message-updater.ts:292]。
- **`session.tool.*`**：`tool.called` 将状态切至 `running`；`tool.durable` 仅在 `running` 态写入持久 `data`；`tool.success` / `tool.failed` 完全自包含，不读瞬时进度历史，且 `tool.failed` 允许从 `streaming` 或 `running` 态落盘 [E: packages/core/src/session/message-updater.ts:346] [E: packages/core/src/session/message-updater.ts:338] [E: packages/core/src/session/message-updater.ts:365] [E: packages/core/src/session/message-updater.ts:384]。
- **`session.execution.interrupted`**：当 `reason === "shutdown"` 时只清除 `retry` 而不写入 `idle` 消息，保留执行 claim 供重启后恢复 drain [E: packages/core/src/session/message-updater.ts:150]。其余执行终态调用 `settleAssistant`（兜底置 `finish ??= "error"`、`error ??= { type: "aborted", message: "Step interrupted" }`）并追加 `idle` 消息 [E: packages/core/src/session/message-updater.ts:42] [E: packages/core/src/session/message-updater.ts:79]。
- **`session.instructions.updated`**：`event.data.text === undefined`（首次同步）时不写入消息；否则写入 `type: "system"` 消息并附带 `notice: "instructions"`、`instructionSources`、`instructionDelta` [E: packages/core/src/session/message-updater.ts:151] [E: packages/core/src/session/message-updater.ts:152] [E: packages/core/src/session/message-updater.ts:163]。
- **`session.compaction.ended` / `failed`**：若存在 `running` 态压缩行则原地更新并保留其 `id`（`ended` 合并 `metadata`，`failed` 优先保留 `current?.metadata ?? event.metadata`），否则直接追加新行 [E: packages/core/src/session/message-updater.ts:444] [E: packages/core/src/session/message-updater.ts:449] [E: packages/core/src/session/message-updater.ts:469] [E: packages/core/src/session/message-updater.ts:472]。

### 3. 特殊投影与维护

- **`projectFork`**：以 `ForkBatchSize = 500` 分批拷贝已结算历史（过滤未完成 `assistant`、`running` 态 `shell` 与 `compaction`）[E: packages/core/src/session/projector.ts:53] [E: packages/core/src/session/projector.ts:234]；新消息 ID 确定性生成为 `${fromEvent(event.id)}_${seq}` [E: packages/core/src/session/projector.ts:220]；剥离压缩 `metadata` 中的 `subagents`/`background` 并重映射 `keepID` [E: packages/core/src/session/projector.ts:260] [E: packages/core/src/session/projector.ts:272]；当 `SessionBlob.ForkMedia` 为真时将父会话内联媒体外置为 blob [E: packages/core/src/session/projector.ts:222]；同步拷贝 `session_part` 并记录引用 [E: packages/core/src/session/projector.ts:299] [E: packages/core/src/session/projector.ts:326]；调用 `Bus.reserveSequence` 与 `repl.fork`；并通过 `InstructionState.at(parent, copiedSeq)` 延续父会话基线以复用 prompt cache，失败则按 `event.data.instructions` 重建 [E: packages/core/src/session/projector.ts:340] [E: packages/core/src/session/projector.ts:346]。
- **`RevertEvent.Committed`**：删除 `seq >= boundary.seq` 的消息与 `enqueued_seq >= boundary.seq` 的 inbox 行，置 `revert: null, doorbell: false`，以 `terminalSummary(terminal, false)` 同步终态列，并依次调用 `InstructionState.rewind`、`SessionBlob.releaseFrom`、`repl.releaseFrom` [E: packages/core/src/session/projector.ts:1196] [E: packages/core/src/session/projector.ts:1219] [E: packages/core/src/session/projector.ts:1233]。
- **`Worktree.Event.Resolved`**：当目录获得项目身份后，把匹配候选 `project_id` 的无 workspace 会话及 `AutomationTable` 行过户到新项目并固定 `time_updated` [E: packages/core/src/session/projector.ts:916] [E: packages/core/src/session/projector.ts:967]。
- **`terminalSummary` 与 `Viewed`**：`setIdle` 传入 `advance: true`，令 `time_idle = max(terminal.time, coalesce(time_idle + 1, terminal.time))`，确保同一毫秒内完成的新回合仍能被未读水位 `Viewed`（单调 `max`）区分 [E: packages/core/src/session/projector.ts:866] [E: packages/core/src/session/projector.ts:878] [E: packages/core/src/session/projector.ts:901] [E: packages/core/src/session/projector.ts:1082] [E: packages/core/src/session/projector.ts:1087]。
- **`Deleted`**：先执行 `SessionBlob.releaseSession` 与 `repl.releaseSession`，再删除 `session_v2` 行触发外键级联删除 [E: packages/core/src/session/projector.ts:1054] [E: packages/core/src/session/projector.ts:1056]。
- **`MetadataUpdated`**：先读取既有 `$opencode_experimental_cwd`，写入新 `metadata` 时保留该内部键，避免公开元数据更新冲掉实验性 cwd [E: packages/core/src/session/projector.ts:1072] [E: packages/core/src/session/projector.ts:1074]。

### 4. `fromRow` 转换

`fromRow` 将数据库行转换为 `SessionSchema.Info`：缺省 `model.variant` 归一为 `"default"`，调用 `SessionCwdStore.readStored(row.metadata).metadata` 剥离内部 cwd 键，并通过 `PersistedRevert` 解码 `revert` [E: packages/core/src/session/info.ts:13] [E: packages/core/src/session/info.ts:31] [E: packages/core/src/session/info.ts:49] [E: packages/core/src/session/info.ts:51]。

## 设计动机与 gotcha

- **SQLite 3.37 兼容**：`partRowWrites.updateMessage` 特意使用 `json_extract` 替代 `->`，因为 macOS 12 自带 SQLite 3.37 不支持 `->` 操作符 [E: packages/core/src/session/projector.ts:714]。
- **`SessionSearchIndex` 迁移雷区**：`session_v2`、`session_message` 与 `session_part` 上挂载了由 `SessionSearchIndex` 在迁移外动态创建的触发器和 `session_search_source` 视图；任何重建/重命名这些表或删改被索引列的迁移必须先删除全部 `session_search*` 对象，否则 Linux/Windows 报错、macOS 静默遗留孤立触发器 [E: packages/core/src/session/sql.ts:39] [E: packages/core/src/session/sql.ts:102] [E: packages/core/src/session/sql.ts:123]。
- **`session_asset.message_id` 无外键**：该列故意不建外键，以便 committed revert 主动清理并上报被删消息对应的资产行 [E: packages/core/src/session/sql.ts:279]。
- **重复投影保护**：`Created` 与 `Forked` 使用 `onConflictDoNothing().returning()`，若无返回则以 defect 抛出 `SessionAlreadyProjected` 中止事务 [E: packages/core/src/session/projector.ts:46] [E: packages/core/src/session/projector.ts:215] [E: packages/core/src/session/projector.ts:1041]。

## Sources

- `packages/core/src/session/projector.ts`
- `packages/core/src/session/message-updater.ts`
- `packages/core/src/session/event.ts`
- `packages/core/src/session/sql.ts`
- `packages/core/src/session/info.ts`
- `packages/schema/src/session-event.ts`

## 相关

- [V2 事件溯源](../../spine/v2-event-sourcing.md)
- [Inbox、Doorbell 与 Prompt 准入](./inbox.md)
- [历史选择与存储](./history-selection.md)
- [上下文与指令发现](./context-instructions.md)
- [Message Lowering 与媒体子系统](./message-lowering.md)
- [搜索、Revert 与迁移](./search-revert-transfer.md)
- [数据库子系统](../persistence/database.md)
- [事件总线](../persistence/eventing.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [事件清单参考](../../reference/events.md)
- [数据模型参考](../../reference/data-model.md)
