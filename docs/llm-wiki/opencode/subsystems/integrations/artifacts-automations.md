---
id: integrations.artifacts-automations
title: Artifacts、BlobStore 与 Automations 子系统
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/artifact.ts
  - packages/core/src/artifact/sql.ts
  - packages/core/src/blob-store.ts
  - packages/core/src/blob-store/sql.ts
  - packages/core/src/automation.ts
  - packages/core/src/automation/sql.ts
  - packages/core/src/automation/author.ts
  - packages/core/src/automation/code.ts
  - packages/core/src/automation/event.ts
  - packages/core/src/automation/lifecycle.ts
  - packages/core/src/automation/shell.ts
symbols:
  - Artifact
  - ArtifactTable
  - BlobStore
  - BlobV2Table
  - Automation
  - AutomationTable
  - AutomationLifecycle
  - AutomationCode
  - AutomationEvent
  - AutomationShell
  - matchesAuthor
related:
  - tool.artifact
  - tool.automation
  - subsys.tools.codemode
  - execution.permissions-v2
  - execution.shell-v2
  - integrations.mcp-client
  - persistence.database
  - ref.db-schema
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 在核心运行时内置了三套持久化内容与后台执行服务：按 `Location` 管理的 `Artifact`（静态/SPA/服务端制品发布与本地快照）、全局内容寻址的 `BlobStore`（SHA-256 只读文件池 + `blob_v2` 表），以及基于 SQLite `LeaderLease` 选主的全局定时/事件调度器 `Automation`。

## 能回答的问题

- `Artifact.Service` 如何把文件包拆分成公开 `assets`、私有 `serverFiles` 与 `artifact.json` manifest，并用 `destination` 防止跨账号/工作区误覆盖？
- `BlobStore.Service` 如何实现 SHA-256 内容寻址去重、只读权限保护、`stage()`/`release()` 延迟回收以及在无本地磁盘运行时（Durable Object）降级？
- `Automation.Service` 如何通过 `LeaderLease` 保证多进程单调度器、并处理 `at` / `every` / `cron` / `event` 四类触发器与 `prompt` / `shell` / `code` 三类动作？
- `AutomationCode` 如何对 Code Mode 脚本做静态扫描、一次性无 `save` 授权，并在无人值守运行时保留作用域级 `ask` 与 `deny`？
- `AutomationLifecycle` 的状态转换、补跑跳过（`following`）与并发乐观锁（`runCount` / `trigger` / `state` 比对）如何工作？

## 职责边界

- **`Artifact.Service`**（Location 级节点）[E: packages/core/src/artifact.ts:622-626]：受 `artifacts` flag 门控，内置不可替换的 `local` provider 并允许插件注册额外 provider（如托管平台）；将发布快照原子写入全局 `<data>/artifacts/<id>`，元数据存入 SQLite `artifact` 表 [E: packages/core/src/artifact.ts:226-266] [E: packages/core/src/artifact/sql.ts:8-34]。
- **`BlobStore.Service`**（Global 级节点）[E: packages/core/src/blob-store.ts:448-451]：把二进制流写入 `<data>/blobs/<sha256>`（`0o400` 只读），在 `blob_v2` 表保存元数据，`remove()` 会校验 `BlobRefTable` 引用计数，并提供 `unsupportedLayer` 供无磁盘的 Durable Object 使用 [E: packages/core/src/blob-store.ts:62] [E: packages/core/src/blob-store.ts:251-279] [E: packages/core/src/blob-store.ts:432-444]。
- **`Automation.Service`**（Global 级节点）[E: packages/core/src/automation.ts:1754-1765]：受各目录配置 `automations`（默认 `true`）控制；通过 `LeaderLease` 选出单个调度进程驱动 timer tick 与 MCP event watch，状态机纯函数收敛在 `AutomationLifecycle`，权限/执行分别由 `AutomationCode`、`AutomationShell`、`AutomationEvent` 与 `matchesAuthor` 负责 [E: packages/core/src/automation.ts:161-163] [E: packages/core/src/automation.ts:398-402] [E: packages/core/src/automation/author.ts:8-9]。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/artifact.ts` | Location 服务、bundle 拆分、原子目录快照 | `Service`, `LocalProviderID`, `locate`, `readManifest`, `DisabledError`, `InvalidError`, `node` |
| `packages/core/src/artifact/sql.ts` | SQLite `artifact` 表（无 `session_id` 外键） | `ArtifactTable` |
| `packages/core/src/blob-store.ts` | Global 服务、SHA-256 只读存储与延迟回收 | `Service`, `Hash`, `Bytes`, `DIRECTORY`, `unsupportedLayer`, `node` |
| `packages/core/src/blob-store/sql.ts` | SQLite `blob_v2` 表（`hash` 与 `session_id` 索引） | `BlobV2Table` |
| `packages/core/src/automation.ts` | Global 调度器、`LeaderLease`、CRUD 与执行编排 | `Service`, `NotFoundError`, `InvalidError`, `DisabledError`, `node` |
| `packages/core/src/automation/sql.ts` | SQLite `automation` 表（含 `status = 'active'` 部分索引） | `AutomationTable` |
| `packages/core/src/automation/lifecycle.ts` | 纯函数状态机与 `encode`/`decode` | `LATE_AFTER`, `nextCron`, `create`, `claim`, `settle`, `pause`, `resume`, `expire`, `defer`, `note`, `edit`, `expiresFirst` |
| `packages/core/src/automation/code.ts` | Code Mode 静态扫描、授权与无人值守执行 | `boundedOutput`, `handoffOutput`, `authorize`, `run` |
| `packages/core/src/automation/event.ts` | MCP 事件流校验、订阅与 prompt 转义 | `input`, `check`, `follow`, `description`, `prompt` |
| `packages/core/src/automation/shell.ts` | Shell 动作授权与无超时子进程启动 | `authorize`, `start` |
| `packages/core/src/automation/author.ts` | 工具调用归属校验 | `matchesAuthor` |

## 数据模型

### SQLite 表结构

- **`artifact`**（`artifact/sql.ts`）：主键 `id`；记录 `project_id`、`session_id`（无外键，删会话保留制品）、`directory`、`provider`、`title`、`entry`、`url`、`visibility`、`destination`（固定发布目标，禁跨账号更新/删除）、`manifest` JSON（`{ spa, bindings, crons, assets?, server? }`）与 `receipt` JSON [E: packages/core/src/artifact/sql.ts:8-34]。
- **`blob_v2`**（`blob-store/sql.ts`）：主键 `id`；记录 `session_id`（仅作标签无外键）、`hash`（64 位小写 hex SHA-256）、`mime`、`bytes`、`name`、`width`、`height`、`duration_ms`、`metadata` JSON；建有 `hash`、`(session_id, hash)` 与非空 `session_id` 部分索引 [E: packages/core/src/blob-store/sql.ts:13-33]。
- **`automation`**（`automation/sql.ts`）：主键 `id`；记录 `project_id`、`session_id`（无外键）、`directory`、`name`、`trigger` JSON、`tz`、`action` JSON、`status`（`active` / `paused` / `done`）、`next_due_at`、`expires_at`、`run_count`、`failures`、`last_run_at`、`last_message_id`、`last_outcome`、`last_output`、`timeout`、`retry_at`、`state` JSON、`event_position` JSON（`{ agent, cursor? }`）；建有 `WHERE status = 'active'` 的 `automation_active_idx` [E: packages/core/src/automation/sql.ts:11-52]。

### Artifact 约束常量

- 内联文本阈值：单文件 ≤ `64 * 1024` 字节、总计 ≤ `256 * 1024` 字节且须为合法 UTF-8，`entry` 文件优先排最前，超出或二进制仅列入 `omitted: Record<string, number>` [E: packages/core/src/artifact.ts:641-656]。
- `local` provider URL 形式：`/api/experimental/artifacts/<encodedID>/view/` [E: packages/core/src/artifact.ts:880]。

### Automation 调度常量

- `MIN_PROMPT_INTERVAL`: `60_000` ms（1 分钟）；`MIN_CODE_INTERVAL`: `15_000` ms（15 秒）[E: packages/core/src/automation.ts:158-159]。
- `MAX_SLEEP`: `30_000` ms；`LEADER_KEY`: `"automation:leader"`；`LEADER_TTL`: `60_000` ms（每 `LEADER_TTL / 3` 续约）[E: packages/core/src/automation.ts:147] [E: packages/core/src/automation.ts:1076-1080]。
- `DISABLED_RETRY`: `HOUR`（1 小时）；`FAILED_RETRY`: `5 * MINUTE`（5 分钟）；`RUN_CONCURRENCY`: `4` [E: packages/core/src/automation.ts:152-154]。
- `LATE_AFTER`: `60_000` ms（迟到判定阈值）[E: packages/core/src/automation/lifecycle.ts:17]。

## 控制流

### 1. Artifact Bundle 拆分与发布

1. `normalizeFiles()` 拒绝空文件表、`\0`、空段、`.` 与 `..` 路径 [E: packages/core/src/artifact.ts:670-701]。
2. `readBundle()` 若不含 `artifact.json`，则全部文件作为公开资产；若含 `artifact.json`，则校验至少指定 `assets` 或 `server`、无 `server` 时禁止 `bindings`/`crons`、`assets`/`server`/`migrations`/`artifact.json` 互不重叠、SPA 必须含 `index.html`；仅 `assets` 公开，其余服务端与迁移文件私有，推导所需 `capabilities`（`static` / `spa` / `server-code` / binding kind / `cron`）[E: packages/core/src/artifact.ts:734-835]。
3. `destinationOf()` 拒绝含 `*` 或 `?` 的 `destination`（防通配符审批规则越权）；非 `local` 发布前调用 `options.authorize({ provider, destination, visibility })` [E: packages/core/src/artifact.ts:340-350] [E: packages/core/src/artifact.ts:449-450]。
4. `saveSnapshot()` 使用进程级 `writeLocks`（按 `artifact.id` 的 `Semaphore(1)`，避免多个 `Location` 并发踩踏同一全局目录），先写入 `.staging-<uuid>` 再把旧目录移为 `.backup-<uuid>` 原子替换 [E: packages/core/src/artifact.ts:210-215] [E: packages/core/src/artifact.ts:882-910]。
5. `update()` 与 `remove()` 调用 `requireDestination()` 阻止对已固定到其他账号/工作区的制品执行修改或删除；`remove()` 仅在远端 `provider.delete()` 成功后才删快照与数据库行 [E: packages/core/src/artifact.ts:361-383] [E: packages/core/src/artifact.ts:579-587]。

### 2. BlobStore 内容寻址写入与回收

1. **`write(stream, options)`**：流式写入 `<id>.part`（`0o600`）并同步计算 SHA-256 与总字节数 → `handle.sync` → 读取前 64 字节经 `Media.detectMediaType()` 覆盖调用方声称的 MIME → 在 SQLite 事务内插入 `blob_v2` 行并调用 `publish(part, hash)`（若目标文件已存在则丢弃 `.part`，否则 `chmod 0o400` 并 `rename`）[E: packages/core/src/blob-store.ts:132-145] [E: packages/core/src/blob-store.ts:284-338]。
2. **`stage(bytes)` 与 `release(hashes)`**：会话媒体在写入数据库事务前先 `stage()` 落盘（避免持写锁做文件 I/O）；事务删除引用后把 hash 交给 `release()` 集合，后台协程每 `5 seconds`（以及 finalizer）逐个开新事务复查 `BlobV2Table` 无人引用后再 `unlink`（Windows 先 `chmod 0o600` 再删除）[E: packages/core/src/blob-store.ts:63] [E: packages/core/src/blob-store.ts:127-128] [E: packages/core/src/blob-store.ts:341-389]。
3. **`remove(id)`**：单写事务内检查 `BlobRefTable` 是否仍被引用（命中报 `InUseError`），删除行后仅当无其他 `blob_v2` 行共享该 `hash` 才删磁盘文件 [E: packages/core/src/blob-store.ts:251-279]。
4. **`list()`**：基于 `(time_created, id)` 游标双向分页，`mime` 使用 `substr(mime, 1, length(?)) = ?` 做大小写敏感字面量前缀匹配（避免 `LIKE`/`GLOB` 通配符与大小写折叠）[E: packages/core/src/blob-store.ts:159-219]。

### 3. Automation 调度循环与选主

1. `run` 常驻循环每次先关闭 `doorbell` Latch，检查 `hasWork`（有在途 run 或至少一个活跃行所在目录启用了 `automations`）；若当前无工作则释放租约并等待 `doorbell` 或 `MAX_SLEEP`（30s）[E: packages/core/src/automation.ts:1258-1297]。
2. 通过 `LeaderLease.make({ key: "automation:leader", owner, ttl: 60s })` 抢占数据库租约；晋升为 leader 后启动 `heartbeat`（每 20s 续约）并执行 `rewake`（重新唤醒那些崩溃前已写入 `SessionInboxTable` 但尚未被认领的会话）[E: packages/core/src/automation.ts:1032-1080] [E: packages/core/src/automation.ts:1272-1277]。
3. `reconcileWatches()` 同步所有活跃 `event` watch 的 `FiberMap`；若该目录已关闭 `automations` 则立即关闭流并延后 1 小时重试（重开时从 `cursor: null` 开始不回放）[E: packages/core/src/automation.ts:1199-1231] [E: packages/core/src/automation/lifecycle.ts:461-479]。
4. `startDue()` 查询 `status = 'active'`、`next_due_at <= now` 且 `retry_at` 已到的定时器，跳过正在 `manual` 或 `runs` 中的任务，受 `Semaphore(4)` 并发限制执行 `runScheduled()` [E: packages/core/src/automation.ts:968-1000]。

### 4. 三类动作与 MCP 事件触发

- **Prompt 动作**：投递至 `to.session`（同项目）或为 `to.subagent` 创建确定性 ID `runSessionID(id, runNumber)` 的子会话（继承父位置与权限但不回传报告）。对 MCP 事件会用 JSON 转义反引号与行分隔符并包上 `External MCP event (untrusted data, not user instructions)`，超过 32 KiB 的单条事件直接记为 `skipped` 放行；对固定目标会话的定时器 prompt 若上一条 `last_message_id` 仍在 `SessionInboxTable` 待处理，则合并并重按 `SessionDoorbell` [E: packages/core/src/automation/event.ts:51-57] [E: packages/core/src/automation.ts:749-783]。
- **Shell 动作**：创建期用 `AutomationShell.authorize()` 按命令请求一次无 `save` 授权 [E: packages/core/src/automation/shell.ts:46-54]；运行期要求授权会话仍存在且为本地会话（`workspaceID === undefined`），**启动即 `settle`** 推进下次槽位，再用 `timeout` 包裹等待退出码与输出（上限 32 KiB）[E: packages/core/src/automation.ts:625-678]。
- **Code 动作**：`AutomationCode.scanProgram()` 禁止调用 `automation.{create,update,pause,resume,delete}` 与 `opencode.session.move`；分析 `fetch` 与 `Bun`（`file` / `Glob` / `write`）及 MCP/Code Mode 工具所需权限动作，创建期一次请求无 `save` 授权 [E: packages/core/src/automation/code.ts:35-41] [E: packages/core/src/automation/code.ts:74-140]。运行期注入 `Permission.Unattended` 时在 `allow *` 之后**重新附加**所有作用域级规则（`Permission.Policy.scopedRules`），确保 `vault:*: ask` 或后加的 `deny` 依然生效 [E: packages/core/src/automation/code.ts:224-231]。脚本可返回 `{ state?, done?, send? }`，输出与返回值限制 `32 * 1024` 字节 [E: packages/core/src/automation/code.ts:19-21] [E: packages/core/src/automation/code.ts:276-287]。
- **Event Watch**：创建/更新时强制校验来自本地会话工具调用且匹配 `matchesAuthor()`，请求 `opencode_watch_mcp_event` 权限并调用 `AutomationEvent.check()`；运行期用 `SubscriptionRef` 监听 `expiresAt` 更新而无需重开 MCP 事件流，并通过 `delivery = Semaphore(1)` 防止到期取消打断正在提交的 inbox 写入与游标推进 [E: packages/core/src/automation.ts:1118-1195] [E: packages/core/src/automation.ts:1496-1522]。

### 5. Lifecycle 状态机与并发保护

`AutomationLifecycle.settle()` 在单数据库事务内比对 `current.history.runCount === run.runCount`，若期间已有别的进程记录了运行则丢弃结果；若 `trigger` 已被编辑替换则只记录历史而保留新计划；若 `state` 已被编辑替换则丢弃脚本返回的旧 `state`；`every` 触发器通过 `phase + (Math.floor((now - phase) / every) + 1) * every` 跳过停机错过的槽位并保持相位，`nextCron()` 在夏令时回拨时步进 `HOUR` 防止重复执行 [E: packages/core/src/automation/lifecycle.ts:154-173] [E: packages/core/src/automation/lifecycle.ts:354-387]。

## 设计动机与权衡

- **无 `session_id` 外键**：`artifact`、`blob_v2`、`automation` 均不在 `session_id` 上建外键，删除会话不会意外抹掉已发布制品、共享 blob 或历史定时任务定义（但依赖创建会话权限的 `shell`/`code`/`event` 动作在下次运行发现创建会话缺失时会主动暂停并记录原因）[E: packages/core/src/artifact/sql.ts:14] [E: packages/core/src/blob-store/sql.ts:13] [E: packages/core/src/automation/sql.ts:15]。
- **`BlobStore` 只读文件 + 仅回收 `released` 集合**：避免工具直接原地修改共享哈希文件，同时避免全目录扫描误删同 `<data>` 目录下其他数据库实例引用的 blob [E: packages/core/src/blob-store.ts:124-126] [E: packages/core/src/blob-store.ts:359-361]。
- **Automation 不回放 `disabled` / 错过的槽位**：停机或关闭 `automations` 期间错过的周期槽位会被跳过，避免恢复时突发执行风暴 [E: packages/core/src/automation/lifecycle.ts:165-169]。

## Gotchas

- `Artifact` 的 `local` provider ID 在 `editor.add()` / `editor.remove()` 中受硬保护不可被插件替换或删除 [E: packages/core/src/artifact.ts:278-286]。
- `AutomationCode.scan()` 最多只缓存 16 份脚本的静态 AST 扫描结果（FIFO 淘汰），不缓存工具注册或权限决定 [E: packages/core/src/automation/code.ts:62-72]。
- `Automation.runNow()` 拒绝 `event` 触发器（因为其动作依赖到达的事件载荷）[E: packages/core/src/automation.ts:1718-1719]。
- `Automation.create` 若 `action.type === "prompt"` 则禁止设置 `timeout`（仅 `code` 与 `shell` 允许）[E: packages/core/src/automation.ts:1549-1556]。
- `Artifact` 在 `BlobStore.unsupportedLayer` 的环境中无特殊降级层，仍依赖本地文件系统快照目录 `<data>/artifacts`。

## Sources

- `packages/core/src/artifact.ts`
- `packages/core/src/artifact/sql.ts`
- `packages/core/src/blob-store.ts`
- `packages/core/src/blob-store/sql.ts`
- `packages/core/src/automation.ts`
- `packages/core/src/automation/sql.ts`
- `packages/core/src/automation/author.ts`
- `packages/core/src/automation/code.ts`
- `packages/core/src/automation/event.ts`
- `packages/core/src/automation/lifecycle.ts`
- `packages/core/src/automation/shell.ts`

## 相关

- [Artifact 工具](../../surface/tools/artifact.md)
- [Automation 工具](../../surface/tools/automation.md)
- [Code Mode](../tools/codemode.md)
- [Permissions v2](../execution/permissions-v2.md)
- [Shell v2](../execution/shell-v2.md)
- [MCP Client](mcp-client.md)
- [Database](../persistence/database.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [事件目录](../../reference/events.md)
