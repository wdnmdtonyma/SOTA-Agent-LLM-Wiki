---
id: session-v2.inbox
title: Session V2 Inbox、Doorbell 与 Prompt 准入
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/inbox.ts
  - packages/core/src/session/interaction-settlement.ts
  - packages/core/src/session/doorbell.ts
  - packages/core/src/session/prompt.ts
  - packages/schema/src/session-inbox.ts
  - packages/core/src/session/sql.ts
symbols:
  - SessionInbox
  - SessionDoorbell
  - SessionPrompt
  - InteractionSettlement
  - LifecycleConflict
related:
  - spine.v2-admission
  - spine.v2-coordinator
  - spine.trace-steer-mid-turn
  - session-v2.projector
  - session-v2.message-lowering
  - session-v2.location-wiring
  - session-v2.search-revert-transfer
  - integrations.skills
  - integrations.image
  - execution.permissions-v2
  - ref.db-schema
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的持久化待处理输入子系统：通过 `session_inbox` 暂存未提升的用户输入与控制项，配合 `session_v2` 上的 `SessionDoorbell` 四态唤醒列实现零内存态、崩溃安全的跨进程投递与协调，并由 `SessionPrompt` 完成准入前附件/技能物化与 `InteractionSettlement` 处理跨 Location 交互清理。

## 能回答的问题

- `SessionInbox` 如何保证重复提交（如 outbox 重放）幂等且不会重新唤醒已停止的 Session？
- `steer` 与 `queue`、`compaction` 与 `move` 在边界规划 `plan()` 中遵循什么优先级？
- `SessionDoorbell` 的四态模型如何把“待处理内容”和“欠一次 drain”原子衔接？
- `SessionPrompt.prepare` 在入队前如何处理钩子、`media:` 引用、`file:` 切片、图片缩放与技能展开？
- Session 被删除或迁移 Location 时，内存里的表单与权限请求由谁结算？

## 职责边界与关键文件

| 模块 | 职责 | 源文件 |
|---|---|---|
| `SessionInbox` | `@opencode/SessionInbox` 全局 Service；管理 `session_inbox` 入队、去重、取消、`steer`/`queue` 切换、边界规划与提升（promote） | `packages/core/src/session/inbox.ts` |
| `SessionDoorbell` | 操作 `session_v2` 的 `time_suspended` 与 `doorbell` 两列，提供无内存态的持久唤醒原语 | `packages/core/src/session/doorbell.ts` |
| `SessionPrompt` | 等待插件激活、触发 `session.prompt` 钩子、物化附件（含图片归一化与 blob pre-stage）及技能内容 | `packages/core/src/session/prompt.ts` |
| `InteractionSettlement` | 在 Session 删除或离开 Location 时取消挂起表单并拒绝挂起权限请求 | `packages/core/src/session/interaction-settlement.ts` |
| Schema & 表定义 | 定义 `Delivery`、`Item`、`Info`、`MediaInfo` 及 `session_inbox` 表结构 | `packages/schema/src/session-inbox.ts`、`packages/core/src/session/sql.ts` |

不在本节点展开的范围：协调器如何消费 doorbell 驱动执行环（见 [V2 协调器](../../spine/v2-coordinator.md)），以及 `InboxEnqueued` / `InboxDelivered` 等事件的持久化投影细节（见 [Projector](./projector.md)）。

## 数据模型

### `SessionInbox` 项目与表结构

`packages/schema/src/session-inbox.ts` 定义了 2 种投递模式 `Delivery = "steer" | "queue"` [E: packages/schema/src/session-inbox.ts:11] 与 4 类 tagged union `Item` [E: packages/schema/src/session-inbox.ts:57]：

- **Prompt 类**：`user`（`UserPayload`：文本、文件、agents、skills、`metadata`）与 `synthetic`（`SyntheticPayload`：`text`、`description`、`metadata`）[E: packages/schema/src/session-inbox.ts:19] [E: packages/schema/src/session-inbox.ts:32]。
- **Control 类**：`compaction`（空 payload `CompactionPayload`）与 `move`（`MovePayload`：`location`、`projectID`、`subpath`）[E: packages/schema/src/session-inbox.ts:39] [E: packages/schema/src/session-inbox.ts:42]。

`session_inbox` 是 **pending-only** 表：主键 `id`（`SessionMessage.ID`），外键 `session_id` 级联删除，另有 `type`、`payload`（JSON，用户文件允许存 `media:` 引用）、`delivery`、`enqueued_seq`（同 Session 内唯一索引保证入队顺序）、`time_created`，以及为降级兼容保留但不再使用的 `wake_on_restart` 列 [E: packages/core/src/session/sql.ts:146] [E: packages/core/src/session/sql.ts:160]。索引包含 `(session_id, delivery, enqueued_seq)` 与唯一索引 `(session_id, enqueued_seq)` [E: packages/core/src/session/sql.ts:167] [E: packages/core/src/session/sql.ts:168]。

### `SessionDoorbell` 四态模型

`session_inbox` 保存未提升内容，`session_v2` 的 `(time_suspended, doorbell)` 保存运行态，所有写入均通过 `pinned` 固定 `time_updated` 以免后台簿记扰动会话列表排序 [E: packages/core/src/session/doorbell.ts:34]：

| `time_suspended` | `doorbell` | 状态语义 |
|---|---|---|
| `NULL` | `false` | `idle`：无活跃 claim，无待处理唤醒 |
| `NULL` | `true` | `ringing`：欠一次尚无人认领的 drain |
| 已设置时间戳 | `false` | `draining`：已有执行者持有 claim 正在排空 |
| 已设置时间戳 | `true` | `draining + coalesced wake`：排空中又收到新工作，完成后须再 drain 一次 |

判断响铃的谓词 `ringing(sessionID)` 额外要求 `isNull(SessionTable.revert)` [E: packages/core/src/session/doorbell.ts:36]：staged revert 期间允许 `ring()` 写入 `doorbell = true`，但 `peek()`、`take()` 与 `claimAndTake()` 在 revert 清除前将其视为静音 [E: packages/core/src/session/doorbell.ts:43] [E: packages/core/src/session/doorbell.ts:52]。

| 原语 | 行为要点 | 证据 |
|---|---|---|
| `ring` | 无条件置 `doorbell = true`，固定 `time_updated` | [E: packages/core/src/session/doorbell.ts:43] |
| `peek` | 只读检查是否处于响铃且未被 revert 静音 | [E: packages/core/src/session/doorbell.ts:52] |
| `take` | 已持有 claim 的执行者原子清零 `doorbell = false`（要求匹配 `ringing`） | [E: packages/core/src/session/doorbell.ts:64] |
| `claimAndTake` | 使用 `coalesce(time_suspended, time)` 与 `doorbell = false` 原子认领并取铃，与 `Execution.Started` 同事务；若未命中则回滚 | [E: packages/core/src/session/doorbell.ts:80] |
| `silence` | 强制清零 `doorbell = false` | [E: packages/core/src/session/doorbell.ts:96] |
| `abandon` | 置空 `time_suspended`、归零 `resume_attempts`、清零 `doorbell` | [E: packages/core/src/session/doorbell.ts:105] |
| `listRinging` | 返回所有 `doorbell = 1 AND time_suspended IS NULL` 的 Session ID；可选 `includeMuted` 包含被 revert 静音的会话 | [E: packages/core/src/session/doorbell.ts:114] |

## 控制流

### 1. Prompt 准备与物化（`SessionPrompt`）

1. `SessionPrompt.prepare` 先等待 `Plugin.awaitActivation`，再触发 `hooks.trigger("session", "prompt", ...)`，将输入深拷贝后传入插件，默认 `delivery` 为 `"steer"` [E: packages/core/src/session/prompt.ts:39] [E: packages/core/src/session/prompt.ts:41] [E: packages/core/src/session/prompt.ts:51]。
2. 调用 `materialize(event.prompt, { stage: true })` [E: packages/core/src/session/prompt.ts:53]：
   - 附件并发度为 `8`（`{ concurrency: 8 }`）[E: packages/core/src/session/prompt.ts:66]。
   - 技能按顺序解析（支持 `<server>:<SKILL.md URI>` 形式的 MCP skill）；同一次 prompt 中重复引用相同 `skill.id` 时通过 `prepared` Map 复用名称并跳过重复展开正文 [E: packages/core/src/session/prompt.ts:76] [E: packages/core/src/session/prompt.ts:79]。
3. `materializeAttachment` 按三种来源解析 [E: packages/core/src/session/prompt.ts:96]：
   - `media:` 引用：从 `SessionBlob.read` 读出字节并保持已归一化结果 [E: packages/core/src/session/prompt.ts:101] [E: packages/core/src/session/prompt.ts:181]。
   - `data:` URL：由 `decodeDataURL` 解码；声明 `base64` 时严格校验 `bytes.toString("base64") === payload` 拒绝非规范 base64 [E: packages/core/src/session/prompt.ts:256] [E: packages/core/src/session/prompt.ts:266]。
   - `file:` URI：目录转为 `application/x-directory` 排序条目清单；普通文件校验 `MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024` 字节上限，`text/plain` 在提供 `start` 参数时支持 `?start=&end=` 1-indexed 行号切片 [E: packages/core/src/session/prompt.ts:138] [E: packages/core/src/session/prompt.ts:209] [E: packages/core/src/session/prompt.ts:249]。
4. MIME 检测优先使用 `Mime.detect(bytes)`；若结果为 `application/octet-stream`，`fallbackMime` 会依次尝试声明类型与扩展名，但拒绝把不可信的 `image/*`、`application/pdf` 或文本 MIME 套到嗅探失败的字节上 [E: packages/core/src/session/prompt.ts:131] [E: packages/core/src/session/prompt.ts:275]。
5. 仅对 `RESIZABLE_IMAGE_MIMES`（png/jpeg/gif/webp/bmp）调用 `Image.Service.normalize`，在 `Image.ResizerUnavailableError` 时回退原图 [E: packages/core/src/session/prompt.ts:23] [E: packages/core/src/session/prompt.ts:169] [E: packages/core/src/session/prompt.ts:174]。若 `stage: true`，调用 `SessionBlob.stage(attachment)` 提前落盘字节 [E: packages/core/src/session/prompt.ts:160]。

### 2. 入队、幂等对账与原子响铃（`SessionInbox`）

1. `SessionInbox.make` 在内存维护按 `sessionID` 分片的 `KeyedMutex`（`locks`），用于串行化 `cancel`/`steer`/`queue`/`admitCompaction`/`promote` [E: packages/core/src/session/inbox.ts:154] [E: packages/core/src/session/inbox.ts:156]。
2. `reconcile` 先查 `session_inbox`（`find`），未命中再查 `session_message`（`promotedFromMessage`）[E: packages/core/src/session/inbox.ts:167] [E: packages/core/src/session/inbox.ts:174]。若已存在记录但 `existing.type === "compaction"` 或 `sessionID`/`type` 不匹配，则失败于 `LifecycleConflict` [E: packages/core/src/session/inbox.ts:176] [E: packages/core/src/session/inbox.ts:79]。
3. `admit` 未命中 `reconcile` 时发布 `SessionEvent.InboxEnqueued`；当 `request.wake` 为真时传入 `{ commit: () => SessionDoorbell.ring(db, request.sessionID) }` 与事件写入同事务提交 [E: packages/core/src/session/inbox.ts:185] [E: packages/core/src/session/inbox.ts:201]。若并发撞上 `LifecycleConflict` 缺陷，则回查 `find` 返回先入队者；若撞上 `NotFoundError` 则转为 typed error 返回 [E: packages/core/src/session/inbox.ts:214]。**已对账命中的重复请求绝不再次响铃**，防止重放 outbox 复活已停止的会话 [E: packages/core/src/session/inbox.ts:192]。
4. `admitCompaction` 单独加锁：同 `id` 幂等返回；若队列中已存在任意 pending `compaction` 则合并返回，并在 `wake ?? true` 时再次调用 `SessionDoorbell.ring` [E: packages/core/src/session/inbox.ts:229] [E: packages/core/src/session/inbox.ts:235] [E: packages/core/src/session/inbox.ts:248]。
5. `steer` 发布 `SessionEvent.InboxDeliveryChanged` 并原子 `ring` [E: packages/core/src/session/inbox.ts:281]；`queue` 只改 `delivery` 不响铃 [E: packages/core/src/session/inbox.ts:296]；`cancel` 发布 `SessionEvent.InboxCancelled` [E: packages/core/src/session/inbox.ts:271]。

### 3. 边界规划 `plan()` 与提升 `promote()`

```mermaid
flowchart TD
    A["pending (按 enqueued_seq 升序)"] --> B{"存在 delivery = steer?"}
    B -- 是 --> C["截取首个 control 前的 steer prompts"]
    C --> D{"存在 steered control 且<br/>(prompts 为空 或 control = compaction)?"}
    D -- 是 --> E["Boundary.Control(control)"]
    D -- 否 --> F["Boundary.Promote(prompts)"]
    B -- 否 --> G{"存在 delivery = queue 队头?"}
    G -- 否 --> H["Boundary.Empty"]
    G -- 是 --> I{"队头是 prompt?"}
    I -- 是 --> J{"reach == input?"}
    J -- 是 --> K["Boundary.Promote([queued])"]
    J -- 否 --> L["Boundary.Parked"]
    I -- 否 --> M{"reach == steer?"}
    M -- 是 --> L
    M -- 否 --> E2["Boundary.Control(queued)"]
```

- `plan(pending, reach)` 支持三档视野 `Reach = "steer" | "control" | "input"` [E: packages/core/src/session/inbox.ts:66] [E: packages/core/src/session/inbox.ts:567]：
  - `steer` 永远优先于 `queue`。
  - 遇到 steered `compaction` 时，即使它前面还有未跨越 `move` 的 steered prompts，也优先返回 `Control(compaction)`，使那些 prompt 原文留在检查点之后而非被压进摘要 [E: packages/core/src/session/inbox.ts:574]；同时 `steers.find(isControl)` 保证不会跨过更早的 steered `move` 拉取 `compaction` [E: packages/core/src/session/inbox.ts:570]。
  - 没有 `steer` 时，仅查看队头首个 `queue` 项：prompt 只在 `reach === "input"` 提升，control 在 `"control"` 与 `"input"` 均返回 `Control` [E: packages/core/src/session/inbox.ts:578]。
- `promoteUnlocked` 调用 `plan(..., scope)`（`scope: "input" | "steer"`）：返回 `Control` 时返回 `undefined` 交由 runner 先处理控制项；返回 `Promote` 时逐条发布 `SessionEvent.InboxDelivered` [E: packages/core/src/session/inbox.ts:669] [E: packages/core/src/session/inbox.ts:640]。若本次提升的是 `queue` 项，由于 `admit` 不持 inbox 锁，发布后立刻再跑一次 `plan(..., "steer")` 顺带收拢并发到达的 steer [E: packages/core/src/session/inbox.ts:678] [E: packages/core/src/session/inbox.ts:679]。

### 4. 投影回调与读接口

- `projectAdmitted`：先校验 `session_v2` 存在（缺失时通过 defect 抛出 `NotFoundError` 中止事务，避免外键报错）及 `session_message` 不存在（否则 `LifecycleConflict`），对 `user` payload 调用 `SessionBlob.externalizePayload` 后写入 `session_inbox` 并对写入行统一调用 `SessionBlob.recordRefs` [E: packages/core/src/session/inbox.ts:334] [E: packages/core/src/session/inbox.ts:352] [E: packages/core/src/session/inbox.ts:362] [E: packages/core/src/session/inbox.ts:384]。
- `projectDelivered`：在事件事务内 `DELETE ... RETURNING` 删除该行并解码为 `Delivered`（保留 `media:` 引用交给消息表插入），正是“删除即消费”让表保持 pending-only [E: packages/core/src/session/inbox.ts:396] [E: packages/core/src/session/inbox.ts:416]。
- `projectCancelled`：限定 `delivery IN ('queue', 'steer')` 删除行并调用 `SessionBlob.releaseMessage` 释放引用 [E: packages/core/src/session/inbox.ts:422] [E: packages/core/src/session/inbox.ts:439]。
- `projectDeliveryChanged`：条件翻转 `queue`↔`steer`，未命中行则抛 `LifecycleConflict` [E: packages/core/src/session/inbox.ts:442]。
- 读接口：`list` 经 `SessionBlob.hydrateInbox` 恢复内联字节 [E: packages/core/src/session/inbox.ts:471]；`listWithRefs` 面向支持 `experimental-media-uri` 的客户端保留 `media:` 引用并用 `SessionBlob.describe` 补充尺寸/大小 [E: packages/core/src/session/inbox.ts:502] [E: packages/core/src/session/inbox.ts:515]；另有 `listPromotable`、`moveIDs`、`drainable`、`head`、`boundary`、`has` [E: packages/core/src/session/inbox.ts:476] [E: packages/core/src/session/inbox.ts:521] [E: packages/core/src/session/inbox.ts:583] [E: packages/core/src/session/inbox.ts:586] [E: packages/core/src/session/inbox.ts:607] [E: packages/core/src/session/inbox.ts:618]。

### 5. `InteractionSettlement.settle`

Form 与 Permission 的挂起记录存储在各 Location 的内存缓存中。当 Session 被删除或移出当前 Location 时，`InteractionSettlement.settle` 会查询该 Session 关联的全部表单并调用 `forms.cancel`，再查询全部挂起权限请求并逐一以 `reply: "reject"` 拒绝，单项失败通过 `Effect.ignore` 吞掉以确保其余交互全部收敛 [E: packages/core/src/session/interaction-settlement.ts:13] [E: packages/core/src/session/interaction-settlement.ts:21] [E: packages/core/src/session/interaction-settlement.ts:28]。

## 设计动机与 gotcha

- **不持锁准入 vs. 提升补扫**：`admit` 不获取 `KeyedMutex`，只靠数据库唯一约束与 `reconcile` 保序，避免长 IO 阻塞协调器；副作用是提升队头 `queue` 项期间可能插入新 `steer`，通过 `promoteUnlocked` 的二次 `plan(..., "steer")` 闭环 [E: packages/core/src/session/inbox.ts:678]。
- **故障边界不丢唤醒**：`SessionDoorbell` 与 `session_inbox` 全部落库，无任何进程内“待 drain 队列”。崩溃时刻要么在 `claimAndTake` 前保留 `doorbell = 1`（重启后 `listRinging` 补唤），要么在 `claimAndTake` 后保留 `time_suspended`（重启后按孤儿 claim 恢复）[E: packages/core/src/session/doorbell.ts:80] [E: packages/core/src/session/doorbell.ts:114]。
- **defect 通道中止事务**：Bus projector 通过 defect 抛出 `LifecycleConflict` 或 `NotFoundError` 以回滚 SQLite 事务，`publishMutation` 与 `admit` 再将其还原为 typed error [E: packages/core/src/session/inbox.ts:163] [E: packages/core/src/session/inbox.ts:352]。
- **历史列保留**：`session_inbox.wake_on_restart` 已被弃用，仅因降级兼容保留在表结构中 [E: packages/core/src/session/sql.ts:160]。
- **错误日志脱敏**：`attachmentLabel` 对无名 `data:` URL 返回 `"inline attachment"`，避免把整段 base64 写进错误或日志 [E: packages/core/src/session/prompt.ts:252]。

## Sources

- `packages/core/src/session/inbox.ts`
- `packages/core/src/session/interaction-settlement.ts`
- `packages/core/src/session/doorbell.ts`
- `packages/core/src/session/prompt.ts`
- `packages/schema/src/session-inbox.ts`
- `packages/core/src/session/sql.ts`

## 相关

- [V2 准入主线](../../spine/v2-admission.md)
- [V2 协调器](../../spine/v2-coordinator.md)
- [回合中 Steer 追踪](../../spine/trace-steer-mid-turn.md)
- [Projector](./projector.md)
- [Message Lowering 与媒体子系统](./message-lowering.md)
- [Location 装配](./location-wiring.md)
- [搜索、Revert 与迁移](./search-revert-transfer.md)
- [Skills 集成](../integrations/skills.md)
- [Image 服务](../integrations/image.md)
- [V2 权限系统](../execution/permissions-v2.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [事件清单参考](../../reference/events.md)
