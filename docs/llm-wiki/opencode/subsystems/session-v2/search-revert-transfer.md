---
id: session-v2.search-revert-transfer
title: 会话全文搜索、回滚、差异、移动与传输
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/search.ts
  - packages/core/src/session/search-index.ts
  - packages/core/src/session/search-build.ts
  - packages/core/src/session/revert.ts
  - packages/core/src/session/diff.ts
  - packages/core/src/session/move.ts
  - packages/core/src/session/transfer.ts
  - packages/core/src/session/project-fallback.ts
symbols:
  - SessionSearch
  - SessionSearch.Service
  - SessionSearch.SearchOutput
  - SessionSearch.ReadOutput
  - SessionSearchIndex
  - SessionSearchIndex.Version
  - SessionSearchIndex.MessageTypes
  - SessionSearchIndex.MaxText
  - SessionSearchIndex.MaxChunkBytes
  - SessionSearchIndex.ChunkLimit
  - SessionSearchIndex.ensure
  - SessionSearchIndex.buildChunk
  - SessionSearchIndex.foldText
  - SessionSearchIndex.isBusy
  - SessionSearchIndex.isQueryError
  - SessionSearchBuild
  - SessionSearchBuild.Service
  - SessionRevert
  - SessionRevert.stage
  - SessionRevert.clear
  - SessionRevert.commit
  - SessionDiff
  - SessionDiff.TurnRangeError
  - SessionDiff.turn
  - SessionMove
  - SessionMove.Service
  - SessionMove.DestinationNotFoundError
  - SessionMove.DestinationNotDirectoryError
  - SessionMove.DestinationUnavailableError
  - SessionTransfer
  - SessionTransfer.Service
  - SessionTransfer.Data
  - SessionTransfer.ImportConflictError
  - SessionTransfer.MessageConflictError
  - SessionProjectFallback
  - SessionProjectFallback.attachFiles
  - SessionProjectFallback.make
related:
  - tool.session-search
  - execution.snapshots
  - session-v2.location-wiring
  - session-v2.model-resolution
  - session-v2.projector
  - persistence.database
  - ref.db-schema
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点覆盖 OpenCode 2.x 的五组会话维护与检索子系统：基于 SQLite FTS5 + 触发器的全文检索（`search` / `search-index` / `search-build`）、基于 snapshot 的会话回滚与回合 diff（`revert` / `diff`）、跨目录/workspace 会话迁移（`move`）、导入导出与脱敏（`transfer`），以及非 VCS 目录下的 `x-opencode-project` 推断回落（`project-fallback`）。

## 能回答的问题

- `SessionSearchIndex` 的 `compact` 与 `text` 两种 FTS5 布局有什么区别，怎样兼容老版本 SQLite？
- `SessionSearchBuild` 如何分块建索引、应对 `SQLITE_BUSY` 与单条坏数据行？
- `SessionRevert` 的 `stage` / `clear` / `commit` 和 `SessionDiff.turn` 怎样利用 snapshot 计算与还原文件？
- `SessionMove` 在目标目录校验后，如何区分空闲/源不可用直移与活跃执行走 inbox handoff？
- `SessionTransfer` 导入时如何防止媒体 blob 引用劫持，导出 `sanitize` 会脱敏哪些字段？
- `SessionProjectFallback` 怎样为没有 `.git` 的 Location 推断 `x-opencode-project`？

## 职责边界

- `SessionSearch` / `SessionSearchIndex` / `SessionSearchBuild`（Global 服务）：管理 `session_search` FTS5 虚拟表、`session_search_document` 文档表、`session_search_source` 视图与 9 个源表触发器，提供 BM25 全文检索、时间过滤与分页消息读取。[E: packages/core/src/session/search.ts:157] [E: packages/core/src/session/search-index.ts:256] [E: packages/core/src/session/search-index.ts:306] [E: packages/core/src/session/search-build.ts:19]
- `SessionRevert` 与 `SessionDiff`：基于 `Snapshot.Service` 暂存/撤销/提交会话级文件与历史边界，以及计算单个或跨回合的 unified diff（拒绝跨越 `location-switched` 的区间）。[E: packages/core/src/session/revert.ts:23] [E: packages/core/src/session/revert.ts:73] [E: packages/core/src/session/revert.ts:90] [E: packages/core/src/session/diff.ts:38] [E: packages/core/src/session/diff.ts:133]
- `SessionMove`（Global `@opencode/SessionMove`）：把会话及其同目录子会话迁往新目录/workspace，活跃会话走 inbox 边界 handoff，空闲或源目录不可用则直接发布 `SessionEvent.Moved`。[E: packages/core/src/session/move.ts:54] [E: packages/core/src/session/move.ts:136] [E: packages/core/src/session/move.ts:173]
- `SessionTransfer`（Global `@opencode/SessionTransfer`）：导出已结算消息（可选 `sanitize` 脱敏），导入时校验会话与消息 ID 冲突、重新分片内联媒体为 blob 并写入事件序列。[E: packages/core/src/session/transfer.ts:53] [E: packages/core/src/session/transfer.ts:67] [E: packages/core/src/session/transfer.ts:74] [E: packages/core/src/session/transfer.ts:231]
- `SessionProjectFallback`：为 `location.vcs === undefined` 且无远端 Git project ID 的会话，从工具调用路径与 `file://` 附件回溯推断项目 ID，用于 `x-opencode-project` header。[E: packages/core/src/session/project-fallback.ts:314] [E: packages/core/src/session/project-fallback.ts:321]

## 1. 全文检索与索引构建（`search` / `search-index` / `search-build`）

### 数据模型与布局选择

- 索引版本 `Version = 1`，仅对 `user`、`assistant`、`compaction` 三类消息建索引（`MessageTypes` 以 `satisfies Record<SessionMessage.Type, boolean>` 强制新消息类型编译期表态）；每列截断至 `MaxText = 64 * 1024` 字符。[E: packages/core/src/session/search-index.ts:23] [E: packages/core/src/session/search-index.ts:28] [E: packages/core/src/session/search-index.ts:43]
- 分词器为 `porter unicode61 remove_diacritics 2`，额外通过 `Folds` 对 `đ/ð/ł/ø/ħ/ı/ŋ/ß/æ/œ/þ` 做 ASCII 折叠；查询端调用 `foldText` 保持一致。[E: packages/core/src/session/search-index.ts:212] [E: packages/core/src/session/search-index.ts:222] [E: packages/core/src/session/search-index.ts:248]
- **双布局自适应（`pick`）**：优先尝试 `compact`（`content='', contentless_delete=1`，需 SQLite 3.43+，文档表不存正文）；不支持时回退 `text`（external content，文档表保存四列全文并靠触发器发出 `'delete'` 指令）。禁用 `->>` 运算符以兼容 SQLite < 3.38。[E: packages/core/src/session/search-index.ts:320] [E: packages/core/src/session/search-index.ts:326] [E: packages/core/src/session/search-index.ts:446]
- 构建进度持久化在 `KVTable` 的 `"session.search"` 键中（含 `version`、`layout`、`status`、`phase`、`after`、`processed`、`total`、`skipped`）；发现 `state.version > Version` 时返回 `{ status: "newer" }` 不降级破坏索引。[E: packages/core/src/session/search-index.ts:48] [E: packages/core/src/session/search-index.ts:86] [E: packages/core/src/session/search-index.ts:496]

### 构建与查询控制流

1. `SessionSearchBuild.run` 阻塞等待 `start()`（在某个 Location 开启 `sqlite_fts` flag 时打开 `Latch`），调 `ensure` 探测 JSON 函数与建表能力；若先前状态为 `failed` 则调 `retry` 从头重算。[E: packages/core/src/session/search-build.ts:16] [E: packages/core/src/session/search-build.ts:92] [E: packages/core/src/session/search-build.ts:99]
2. 按 `titles`（`id` 升序，即最新优先）→ `messages`（`id` 降序，即最新优先）顺序在 `IMMEDIATE` 事务内分块执行 `buildChunk`：每块最多 `ChunkLimit = 50` 条，消息阶段同时受 `MaxChunkBytes = 1 MiB` 限制（首条总是放行）；块间休眠 `5ms`，遇 `SQLITE_BUSY`/`SQLITE_LOCKED` 休眠 `1s` 重试。[E: packages/core/src/session/search-index.ts:141] [E: packages/core/src/session/search-index.ts:163] [E: packages/core/src/session/search-build.ts:22] [E: packages/core/src/session/search-build.ts:27]
3. 批量失败时自动退化为逐条（`limit: 1`）重试：仅跳过坏行并计入 `skipped`；连续失败达 `MAX_FAILURES = 3` 则标记 `status: "failed"`。[E: packages/core/src/session/search-build.ts:25] [E: packages/core/src/session/search-build.ts:76] [E: packages/core/src/session/search-build.ts:81] [E: packages/core/src/session/search-build.ts:87]
4. `SessionSearch.search`：空查询走 `listSessions` 按 `time_updated` 倒序；非空查询先剔除 `\0`，再用 `matchQuery` 把词与短语全部加双引号并用 `AND` 连接（防 FTS5 关键字注入），以 `bm25(session_search, 3.0, 2.0, 1.5, 1.0)` 排序，每会话最多返回 3 条匹配且索引未完成时置 `partial: true`。[E: packages/core/src/session/search.ts:22] [E: packages/core/src/session/search.ts:222] [E: packages/core/src/session/search.ts:241] [E: packages/core/src/session/search.ts:251] [E: packages/core/src/session/search.ts:701]
5. 目录前缀匹配不用 `LIKE`，改用 `directory = dir OR (directory >= base + '/' AND directory < base + '0')`（利用 `'0'` 紧跟 `'/'` 的二进制序，规避通配符转义与大小写折叠）。[E: packages/core/src/session/search.ts:684]
6. `SearchOutput` 把 `partial` / `next` 放在 `items` 之前，`ReadOutput` 把 `older` / `newer` 游标放在 `messages` 之前，确保结果被工具输出限长截断时仍保留状态与翻页游标；`makeSnippet` 维护归一字符到原偏移的映射并做简化英语词干回退定位。[E: packages/core/src/session/search.ts:94] [E: packages/core/src/session/search.ts:122] [E: packages/core/src/session/search.ts:735] [E: packages/core/src/session/search.ts:763]

## 2. 回滚与回合 Diff（`revert` / `diff`）

- `SessionRevert.stage` 先通过 `plan` 校验 `messageID` 存在并收集其后所有 `assistant` 消息中每个文件**首次出现**的 `snapshot.start`；再执行可选 `beforeRestore` 回调；若 `files !== false`，保存原始工作区 snapshot，先把上一次暂存的 `revert.files` 恢复回 `original`，再应用新 `next` 映射并生成 diff，最后发布 `SessionEvent.RevertEvent.Staged`。[E: packages/core/src/session/revert.ts:36] [E: packages/core/src/session/revert.ts:43] [E: packages/core/src/session/revert.ts:51] [E: packages/core/src/session/revert.ts:65]
- `clear` 把暂存修改过的文件恢复回 `session.revert.snapshot` 并发布 `RevertEvent.Cleared`；`commit` 只发布 `RevertEvent.Committed`，真正截断由 projector 处理。[E: packages/core/src/session/revert.ts:84] [E: packages/core/src/session/revert.ts:92]
- `SessionDiff.turn` 仅查询 `(session_id, type, seq)` 索引定位边界：优先按 `idle` 标记划定回合（把 busy 期间 steer 进来的提示归为同一回合），若无任何 `idle` 标记则回退按相邻 `user` 消息划分；检测到区间内存在 `location-switched` 抛出 `TurnRangeError`；仅当 `active && final.completed === null` 时才抓取实时工作区 snapshot，否则比较首 `start` 与末 `end` snapshot。[E: packages/core/src/session/diff.ts:53] [E: packages/core/src/session/diff.ts:93] [E: packages/core/src/session/diff.ts:133] [E: packages/core/src/session/diff.ts:140]

## 3. 会话移动（`move`）

1. `resolveDestination` 展开 `~`，校验目录存在且确为目录，解析 symlink 后调用 `projects.resolve` 计算 `projectID` 与相对 `subpath`，并通过 `locations.contextEffect` 预探目标 Location 可初始化（失败转 `DestinationUnavailableError`）。[E: packages/core/src/session/move.ts:77] [E: packages/core/src/session/move.ts:89] [E: packages/core/src/session/move.ts:96]
2. 在 inbox 锁外探测 `sourceUnavailable`（源目录消失或 `SessionRunner.Service` 构建失败）。[E: packages/core/src/session/move.ts:109] [E: packages/core/src/session/move.ts:112]
3. 在 `admission.serialized` 内复查活跃态：若**源不可用或当前空闲**且未变更原位置，先 `modelTransport.close` 断掉旧连接，再把已有待办 move 取消事件与 `SessionEvent.Moved` 原子 `publishAll`；否则把 `move` item 写入 inbox 等活跃 runner 在步骤边界 handoff。[E: packages/core/src/session/move.ts:132] [E: packages/core/src/session/move.ts:143] [E: packages/core/src/session/move.ts:150] [E: packages/core/src/session/move.ts:157]
4. 最后递归移动同 `directory` 且同 `workspaceID` 的子会话（单子会话失败仅告警不回滚父会话）。[E: packages/core/src/session/move.ts:173]

## 4. 会话导入导出（`transfer`）

- `export` 仅包含 `isSettled` 的消息（`assistant` 需 `time.completed`，`shell`/`compaction` 需非 `running`）；`sanitize: true` 时递归把标题、目录、元数据、正文、附件、shell 输出、tool I/O、原生字段及压缩摘要替换为 `[redacted:<kind>:<id>]`（保留 `compaction` 失败分支原错误结构与骨架字段）。[E: packages/core/src/session/transfer.ts:67] [E: packages/core/src/session/transfer.ts:231] [E: packages/core/src/session/transfer.ts:250] [E: packages/core/src/session/transfer.ts:357]
- `import` 先查会话 ID 是否已存在（`ImportConflictError`），检查输入内及 DB 中 `messageID` 冲突（`MessageConflictError`），若存在 `parentID` 则校验父会话存在；在事务外提前调用 `SessionBlob.split` + `save`（**只落盘本导入自带的内联媒体**，丢弃外部携入的伪造 blob 引用防越权访问），再于 `SessionEvent.Created` 的 `commit` 回调中批量插入 `SessionMessageTable`、记录 blob refs、`Bus.reserveSequence` 并回填统计与时间戳字段。[E: packages/core/src/session/transfer.ts:31] [E: packages/core/src/session/transfer.ts:37] [E: packages/core/src/session/transfer.ts:96] [E: packages/core/src/session/transfer.ts:120] [E: packages/core/src/session/transfer.ts:130] [E: packages/core/src/session/transfer.ts:163] [E: packages/core/src/session/transfer.ts:171]

## 5. 无 VCS 目录项目回落（`project-fallback`）

- 若 `location.vcs !== undefined` 或远端 workspace 已带真实 Git project ID，直接返回会话原 `fallback`。[E: packages/core/src/session/project-fallback.ts:321] [E: packages/core/src/session/project-fallback.ts:327]
- 否则按回合**从新到旧**扫描候选路径：写/改/补丁/shell/cd（含旧 V1 `bash` 与 `filePath`）记为 `primary`，`read`/`grep`/`glob`、用户 `file://` 附件与 URL media 记为 `secondary`；跳过 OpenCode 内部目录（如 `.config/opencode`、`.local/share/opencode`），最多尝试 `MAX_CANDIDATES = 32` 个去重目录。[E: packages/core/src/session/project-fallback.ts:33] [E: packages/core/src/session/project-fallback.ts:37] [E: packages/core/src/session/project-fallback.ts:140] [E: packages/core/src/session/project-fallback.ts:178] [E: packages/core/src/session/project-fallback.ts:479] [E: packages/core/src/session/project-fallback.ts:501]
- 本地通过 `project.resolve({ persist: false, local: true })` 解析，远端通过 `git remote get-url origin` → `<commonDir>/opencode` → 根 commit 顺序执行（2s 超时）；成功/确定未命中永久缓存（容量 512），瞬时失败 TTL 30s，且维护最多 256 个会话的增量游标避免重复扫描整段历史。[E: packages/core/src/session/project-fallback.ts:29] [E: packages/core/src/session/project-fallback.ts:32] [E: packages/core/src/session/project-fallback.ts:269] [E: packages/core/src/session/project-fallback.ts:413] [E: packages/core/src/session/project-fallback.ts:542]

## 设计动机与权衡

- **触发器自维护 + `session_search_source` 视图**：写入路径无需业务代码手动维护索引，且 `assistant` 流式更新期间（无 `time.completed`）不重索引，保留上次完成态避免写入放大。[E: packages/core/src/session/search-index.ts:256] [E: packages/core/src/session/search-index.ts:293]
- **游标先于内容**：`SearchOutput` / `ReadOutput` 的分页与状态字段置顶，降低大响应截断导致的检索死循环。[E: packages/core/src/session/search.ts:94] [E: packages/core/src/session/search.ts:122]
- **导入不信任外部 blob 引用**：防止恶意导出的 JSON 引用宿主机上其他会话的媒体 blob。[E: packages/core/src/session/transfer.ts:120]

## gotcha

- `session_search_part_delete` 触发器在父级级联删除时通过 `EXISTS (SELECT 1 FROM session_v2 ...)` 跳过重索引，由消息/会话自身的 delete 触发器直接移除条目，防止重复开销。[E: packages/core/src/session/search-index.ts:314]
- `SessionSearch.search` 默认 `subagents: true`，而空查询列表 `listSessions` 默认 `subagents: false`（指定 `sessionID` 时两者均为 `true`）。[E: packages/core/src/session/search.ts:197] [E: packages/core/src/session/search.ts:232]
- `SessionMove.move` 在直移时**不响铃**，随后调 `execution.poke` 只驱动原本就响过铃的待办任务，避免空闲移目录意外把停放的 notice 提升为新回合。[E: packages/core/src/session/move.ts:172]
- `SessionTransfer.import` 仍会检查 `SessionProjector.SessionAlreadyProjected` defect 并映射为 `ImportConflictError` 以防并发导入同一 ID。[E: packages/core/src/session/transfer.ts:214]

## Sources

- `packages/core/src/session/search.ts`
- `packages/core/src/session/search-index.ts`
- `packages/core/src/session/search-build.ts`
- `packages/core/src/session/revert.ts`
- `packages/core/src/session/diff.ts`
- `packages/core/src/session/move.ts`
- `packages/core/src/session/transfer.ts`
- `packages/core/src/session/project-fallback.ts`

## 相关

- [Session Search 工具](../../surface/tools/session-search.md)
- [Snapshots](../execution/snapshots.md)
- [Location 服务图装配与生命周期](./location-wiring.md)
- [Runner 模型解析、请求构建、传输与重试](./model-resolution.md)
- [Session Projector](./projector.md)
- [数据库与迁移](../persistence/database.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
