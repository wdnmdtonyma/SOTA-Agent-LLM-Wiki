---
id: session-v2.history-selection
title: Session V2 历史选择、Part 拼装与存储查询
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/history.ts
  - packages/core/src/session/store.ts
  - packages/core/src/session/stored.ts
symbols:
  - SessionHistory
  - SessionStore
  - SessionStored
  - sameCredential
  - isNativeCompaction
  - NativeWindow
related:
  - spine.v2-context-epoch
  - spine.v2-provider-turn
  - session-v2.compaction
  - session-v2.projector
  - session-v2.llm-event-publisher
  - session-v2.message-lowering
  - session-v2.context-instructions
  - ref.db-schema
  - ref.data-model
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的会话读取与历史边界裁剪子系统：`SessionHistory` 负责按压缩边界、凭据一致性与指令 epoch 筛选可重放历史，将拆分后的 `session_part` 与 `blob` 引用拼装还原；`SessionStore` 提供分页列表、实时流叠加（`LiveText`/`LiveToolMetadata`）、执行 claim 与孤儿子树清理；`SessionStored` 定义落盘媒体引用 Schema。

## 能回答的问题

- `SessionHistory` 的三种 `Boundary`（`"latest"`、`"local"`、模型+凭据对象）分别如何裁决原生压缩窗口？
- 当最新原生压缩窗口的凭据不匹配或无法解码时，读取如何回退？
- `withParts` 如何兼容旧版内联 `content`、新版 `session_part` 与降级混合态？
- 摘要压缩如何在不重复存消息的情况下重建 `metadata.recent`？
- `SessionStore.abandonSubtrees` 如何用单参数递归 CTE 安全清理孤儿会话与已死亡的 Code Mode worker？

## 职责边界与关键文件

| 模块 | 职责 | 源文件 |
|---|---|---|
| `SessionHistory` | 边界查询、原生窗口升级解码、`session_part` 拼装、blob 恢复/保引、`recentText` 重建与面向 runner/preview 的事务读取 | `packages/core/src/session/history.ts` |
| `SessionStore` | `@opencode/SessionStore` 全局 Service；提供 Session/Message 分页与检索、叠加实时文本与工具进度、`claim`/`release`/`countResume` 与 `abandonSubtrees` | `packages/core/src/session/store.ts` |
| `SessionStored` | 定义 `media:<sha256>` 引用（`Ref`）、`FileRef`、`ToolFileRef` 及存储态 `UserPayload`/`User` Schema | `packages/core/src/session/stored.ts` |

## 数据模型

### `SessionStored` 引用模型

`SessionStored.Ref` 复用 `MediaRef`（`media:` 前缀加小写十六进制 SHA-256），不绑定任何服务器路由 [E: packages/core/src/session/stored.ts:15]。`FileRef` 去掉 `FileAttachment.data` 改为 `uri: Ref`，`ToolFileRef` 覆盖 `Tool.FileContent.uri` 为 `Ref`，从而使 `session_inbox` 与 `session_message` 存储行可在不带原始字节的情况下通过 Schema 校验 [E: packages/core/src/session/stored.ts:28] [E: packages/core/src/session/stored.ts:35]。

### `SessionHistory.Boundary` 与凭据隔离

`Boundary` 取三类值之一 [E: packages/core/src/session/history.ts:34]：

- `"latest"`：模型无关读取（如展示上下文、查 synthetics/incomplete），任何已完成压缩都作为起点。
- `"local"`：仅以本地摘要压缩为起点，跳过原生窗口压缩。
- `{ readonly ref: Model.Ref; readonly credentialID?: Credential.ID }`：模型回合读取；原生压缩窗口仅在 `providerID`、`id` 匹配、凭据通过 `sameCredential` 且 `NativeWindow` 解码成功时才可重放 [E: packages/core/src/session/history.ts:84] [E: packages/core/src/session/history.ts:88]。

`sameCredential(recorded, current)` 在任一侧为 `undefined` 时返回 `true`，仅在两侧均已知且不等时拒绝重放，以保护账号隔离的同时兼容未记录凭据的历史行与环境密钥请求 [E: packages/core/src/session/history.ts:41]。

`NativeWindow` 在解码前通过 `upgradeMessage` / `upgradePart` 把旧字段名 `providerMetadata`（含 `media.providerMetadata`）就地重命名为 `native`（若两者共存则保留 `native`），不改写数据库行 [E: packages/core/src/session/history.ts:54] [E: packages/core/src/session/history.ts:64] [E: packages/core/src/session/history.ts:76]。

## 控制流

### 1. 历史选择与回退（`messageEntries`）

1. `latestCompaction(db, sessionID, boundary, before)` 查找 `seq < before` 内最新已完成压缩行；SQL 兼容 v2.1 之前的 `$.providerContext` 字段与当前的 `$.native.messages` [E: packages/core/src/session/history.ts:93] [E: packages/core/src/session/history.ts:106] [E: packages/core/src/session/history.ts:112]。
2. 读取 `[compaction.seq, ∞)` 的全部 `session_message` 行，按 `seq` 升序排列 [E: packages/core/src/session/history.ts:240] [E: packages/core/src/session/history.ts:250]。
3. 先调用 `withParts` 拼装 `session_part`，再调用 `SessionBlob.hydrate` 恢复字节，最后逐行解码并调用 `SessionBlob.noteStored` 记录用户附件对应的 blob hash [E: packages/core/src/session/history.ts:262] [E: packages/core/src/session/history.ts:268]。
4. 若首条压缩行未通过 `replayable(start.message, boundary)`（如凭据不同或 hook 产出的窗口已损坏），则以 `before = compaction.seq` 递归调用 `messageEntries` 回退至上一个压缩点 [E: packages/core/src/session/history.ts:276]。
5. 对本地摘要压缩调用 `withRecentText`：按 `metadata.keepID` 查找起点，读取 `[keepID.seq, compaction.seq)` 行，使用不恢复媒体字节的 `decodeStoredRow` 解码并通过 `SessionRecentText.messageToText` 重建内存态 `metadata.recent` [E: packages/core/src/session/history.ts:278] [E: packages/core/src/session/history.ts:335] [E: packages/core/src/session/history.ts:343] [E: packages/core/src/session/history.ts:186]。
6. 最终过滤：剔除最新原生压缩点之前的 `system` 消息，以及 `seq < InstructionState.epochStart` 的 `metadata.notice === "instructions"` 系统消息（其效果已被基线吸收），并剔除未通过 `replayable` 的原生检查点 [E: packages/core/src/session/history.ts:282] [E: packages/core/src/session/history.ts:285] [E: packages/core/src/session/history.ts:289]。

### 2. `withParts` 拼装与混合态兼容

1. 收集批次中所有 `type === "assistant"` 的 ID，通过 `DatabaseBatch.batches(assistantIDs, 1)` 分批查询 `session_part` 并按 `(message_id, ordinal)` 升序分组 [E: packages/core/src/session/history.ts:134] [E: packages/core/src/session/history.ts:141]。
2. 无 part 行的旧记录保持原样内联 `content`；若同一条消息同时存在 `session_part` 行和内联 `content`（由旧版本在拆分后继续写内联所致），则按 `[...parts, ...inline]` 顺序拼接，与 projector 迁移顺序一致 [E: packages/core/src/session/history.ts:160]。
3. `withParts` 始终先于 `SessionBlob.hydrate` / `SessionBlob.keepRefs` 运行，使 part 内的工具文件引用同步恢复 [E: packages/core/src/session/history.ts:196] [E: packages/core/src/session/history.ts:220]。

### 3. 解码与专用读取接口

| 接口 | 用途 | 媒体处理 | 证据 |
|---|---|---|---|
| `decodeMessageRows` / `loadMessageRow` | 通用解码 | `withParts` + `SessionBlob.hydrate` + `noteStored` | [E: packages/core/src/session/history.ts:192] [E: packages/core/src/session/history.ts:208] |
| `decodeMessageRowsWithRefs` | 面向 `experimental-media-uri` 客户端 | `withParts` + `keepRefs` + `describe` | [E: packages/core/src/session/history.ts:220] |
| `entriesForRunner` | 单事务读取 `InstructionState.initial` 与 `messageEntries` | 完整恢复字节 | [E: packages/core/src/session/history.ts:361] |
| `preview` | 截断未完成的 assistant 后组装指令预览 | 完整恢复字节 | [E: packages/core/src/session/history.ts:380] |
| `synthetics` | 仅读取 `"latest"` 边界下的 `synthetic` 行 | 无媒体直接解码 | [E: packages/core/src/session/history.ts:411] |
| `incompleteAssistants` | 仅读取未完成（`time.completed is null`）的 assistant | `decodeMessageRows` | [E: packages/core/src/session/history.ts:436] |
| `compactionBeforeStep` | 若最新 `assistant`/`compaction(completed)` 为压缩则返回其 ID | 不解码正文 | [E: packages/core/src/session/history.ts:459] |
| `firstUserMessage` | 返回首条 user 消息的 `id` 与 `text` | SQL `json_extract` | [E: packages/core/src/session/history.ts:486] |

### 4. `SessionStore` 查询、实时叠加与孤儿清理

1. **`list`**：支持按 `directory`、`project`+`subpath`、`workspaceID`、`search`、`parentID`、`archived` 与游标 `anchor` 过滤 [E: packages/core/src/session/store.ts:184]。`subpath === ""` 时额外匹配 `path IS NULL` 且 `directory` 等于 `project.worktree` 的旧行 [E: packages/core/src/session/store.ts:197]。`titlePattern` 将 SQL LIKE 的 `%`/`_` 转为 Unicode 字符类 `GLOB` 模式，绕开无 ICU 的 SQLite `LIKE` 只折叠 ASCII 大小写的限制 [E: packages/core/src/session/store.ts:439]。
2. **实时叠加**：`messages`、`messagesWithRefs`、`message`、`messageWithRefs` 均在解码后套用 `LiveText.overlay(LiveToolMetadata.overlay(message))`，使运行中尚未落库的流式文本与工具进度立即可见 [E: packages/core/src/session/store.ts:238] [E: packages/core/src/session/store.ts:243] [E: packages/core/src/session/store.ts:315] [E: packages/core/src/session/store.ts:321]。
3. **聚合助手查询**：`lastModel` 直接 `json_extract` 最新 assistant 的 `$.model` [E: packages/core/src/session/store.ts:249]；`lastAssistantAfter` 每次取 20 行倒序分页直至找到已完成且无错误的 assistant [E: packages/core/src/session/store.ts:260]；`turnFinalAssistantsAfter` 按 `idle` 消息切分回合，返回每个回合最后一条成功 assistant [E: packages/core/src/session/store.ts:286]。
4. **Claim 簿记**：`claim` 仅在 `time_suspended IS NULL` 时写入当前时间戳并固定 `time_updated` [E: packages/core/src/session/store.ts:338]；`release` 清零 `time_suspended` 与 `resume_attempts` 但**保留 `doorbell`**，以免结算期间新入队的工作丢失唤醒 [E: packages/core/src/session/store.ts:350]；`countResume` 原子递增 `resume_attempts` [E: packages/core/src/session/store.ts:416]。
5. **`abandonSubtrees`**：在事务中用 `WITH RECURSIVE dead_tree(id)` 查找两类根及其全部后代——父会话已删除的孤儿、以及带 `agentMarker.{childID === s.id, structured ∈ {true,false}}` 的 Code Mode worker（排除 `keep` 集合，且把 `keep` 序列化为单一 JSON 参数规避 SQLite 绑定变量上限）[E: packages/core/src/session/store.ts:358] [E: packages/core/src/session/store.ts:373] [E: packages/core/src/session/store.ts:378]。随后清零状态列并删除其名下或自身作为子会话的 `status = 'running'` `JobTable` 行 [E: packages/core/src/session/store.ts:407]。

## 设计动机与 gotcha

- **SQL `latestCompaction` 的凭据缺口**：`latestCompaction` 在 SQL 层只过滤 `providerID` 与 `model.id`，凭据校验与 `NativeWindow` 解码校验推迟到内存的 `replayable()` 中执行；若失败再递归回退上一检查点 [E: packages/core/src/session/history.ts:116] [E: packages/core/src/session/history.ts:276]。
- **旧行统一升级入口**：所有消息行均经 `rowInput` 调用 `SessionLegacy.message`，所有 part 行经 `decodePartRowSync` 调用 `SessionLegacy.part` [E: packages/core/src/session/history.ts:165] [E: packages/core/src/session/history.ts:171]。
- **`release` 不动 `doorbell`**：协调器释放 claim 时不得清铃，否则退出前的收尾窗口内到达的 steer 将永久沉睡 [E: packages/core/src/session/store.ts:350]。
- **空 `keep` 与 `GLOB` 元字符**：`abandonSubtrees` 中 `json_valid(s.metadata)` 守卫防止坏 JSON 导致 `json_extract` 抛错；`titlePattern` 把 `*`、`?`、`[` 自身包进单字符类保持字面语义 [E: packages/core/src/session/store.ts:369] [E: packages/core/src/session/store.ts:447]。

## Sources

- `packages/core/src/session/history.ts`
- `packages/core/src/session/store.ts`
- `packages/core/src/session/stored.ts`

## 相关

- [V2 上下文 Epoch](../../spine/v2-context-epoch.md)
- [V2 Provider 回合](../../spine/v2-provider-turn.md)
- [压缩子系统](./compaction.md)
- [Projector](./projector.md)
- [LLM 流式事件发布](./llm-event-publisher.md)
- [Message Lowering 与媒体子系统](./message-lowering.md)
- [上下文与指令发现](./context-instructions.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [数据模型参考](../../reference/data-model.md)
