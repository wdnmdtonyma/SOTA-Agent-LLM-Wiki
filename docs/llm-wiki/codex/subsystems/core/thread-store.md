---
id: subsys.core.thread-store
title: ThreadStore 抽象层
kind: subsystem
tier: T2
source: [codex-rs/thread-store/src/lib.rs, codex-rs/thread-store/src/store.rs, codex-rs/thread-store/src/live_thread.rs, codex-rs/thread-store/src/types.rs, codex-rs/thread-store/src/queue_store.rs, codex-rs/thread-store/src/thread_attachments.rs, codex-rs/thread-store/src/local/mod.rs, codex-rs/thread-store/src/local/create_thread.rs, codex-rs/thread-store/src/local/live_writer.rs, codex-rs/thread-store/src/local/model_context.rs, codex-rs/thread-store/src/local/paginated_fork.rs, codex-rs/thread-store/src/local/rollout_lineage.rs, codex-rs/rollout/src/writer_lock.rs, codex-rs/thread-store/src/local/thread_sections.rs, codex-rs/thread-store/src/local/move_thread_to_section.rs, codex-rs/thread-store/src/local/thread_history/segment_paging.rs, codex-rs/thread-store/src/local/thread_history_materialization.rs, codex-rs/thread-store/src/local/thread_history/read.rs, codex-rs/thread-store/src/local/thread_history/search.rs, codex-rs/thread-store/src/local/read_thread.rs, codex-rs/thread-store/src/local/list_threads.rs, codex-rs/thread-store/src/local/helpers.rs, codex-rs/thread-store/src/local/search_threads.rs, codex-rs/thread-store/src/local/update_thread_metadata.rs, codex-rs/thread-store/src/local/pending_thread_metadata.rs, codex-rs/thread-store/src/local/revert_thread.rs, codex-rs/thread-store/src/local/thread_attachments.rs, codex-rs/core/src/thread_manager.rs, codex-rs/core/src/session/session.rs, codex-rs/core/src/thread_rollout_truncation.rs, codex-rs/history/src/lib.rs, codex-rs/rollout/src/lib.rs, codex-rs/exec/src/lib.rs, codex-rs/protocol/src/protocol.rs, codex-rs/app-server/src/request_processors/thread_processor.rs, codex-rs/app-server/src/request_processors/rollout.rs, codex-rs/app-server/src/request_processors/thread_attachments.rs, codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/attachment-store/src/lib.rs]
symbols: [ThreadStore, LiveThread, LiveThreadInitGuard, LocalThreadStore, LocalThreadStoreConfig, StoredThread, StoredThreadHistory, StoredModelContext, ThreadMetadataPatch, PrepareForkParams, PreparedFork, ForkBoundary, WriterLockCoordinator, CreateThreadParams, ResumeThreadParams, AppendThreadItemsParams, RevertThreadParams, RolloutWriteOp, materialize_to_sqlite, move_thread_to_section, PendingThreadMetadataRegistry, thread-store::QueueStore, AttachmentStore, InlineAttachmentStore, AddThreadAttachmentParams, ListThreadAttachmentsParams, RemoveThreadAttachmentParams]
related: [subsys.core.rollout-persistence, subsys.core.state-db, subsys.core.realtime-conversation, subsys.core.thread-queue, subsys.core.rollout-migration]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex-rs/thread-store` 是 thread persistence 的 storage-neutral boundary。local 实现以 JSONL rollout 为 durable source of truth；Paginated 模式在 durable write 成功后再投影 SQLite（live write 路径在 SQLite 偏好 rollback journal 时跳过投影）。client RPC `rollout/compress` 标 experimental，当前 processor 对不支持的 store 返回 unsupported。[E: codex-rs/thread-store/src/local/live_writer.rs:548][E: codex-rs/app-server-protocol/src/protocol/common.rs:804][E: codex-rs/app-server-protocol/src/protocol/common.rs:806][E: codex-rs/thread-store/src/local/live_writer.rs:565][E: codex-rs/app-server/src/request_processors/rollout.rs:15]

## 能回答的问题

- `ThreadStore` trait 当前要求实现哪些 thread lifecycle/read/list/update 方法？
- `LiveThread` 如何封装 create/resume/append/persist/flush/shutdown/discard？
- `LocalThreadStore` 如何把 live writer 操作映射到 `RolloutRecorder`？
- list/read/search/update metadata 在本地如何走 rollout 与 SQLite？
- 哪些 trait 方法仍是默认 unsupported？
- paginated fork / revert 如何冻结 lineage 并替换 durable path？
- reserved thread ID 与 pending metadata 何时生效？
- 单 writer 与 section ordering 怎样持久化？
- thread attachments 存在哪里，谁在 durable write 之外持有它们？

## 职责边界

- `ThreadStore` is a trait boundary, not a persistence format; implementations resolve `ThreadId` to backing storage.[E: codex-rs/thread-store/src/store.rs:198][E: codex-rs/thread-store/src/store.rs:215]
- `codex-attachment-store` is a separate injectable persistence trait for attachment bytes. `ThreadManagerState` holds `image_store: Arc<dyn AttachmentStore>` (`InlineAttachmentStore`, exposed via `passthrough_image_store`, leaves attachments inline). Do not treat it as a ThreadStore implementation or a new wiki node.[E: codex-rs/attachment-store/src/lib.rs:51][E: codex-rs/attachment-store/src/lib.rs:260][E: codex-rs/core/src/thread_manager.rs:54][E: codex-rs/core/src/thread_manager.rs:814][E: codex-rs/core/src/thread_manager.rs:833]
- `LiveThread` is the active thread handle for session code; it delegates storage to `ThreadStore` and owns metadata-sync bookkeeping.[E: codex-rs/thread-store/src/live_thread.rs:44][E: codex-rs/thread-store/src/live_thread.rs:46][E: codex-rs/thread-store/src/live_thread.rs:47]
- `LocalThreadStore` combines local config, live rollout recorders, metadata State DB handle, and lazy thread-history DB pool；append 先按 thread history mode 过滤，再 durable JSONL write，Paginated 模式最后更新 SQLite projection（rollback journal 时跳过）。[E: codex-rs/thread-store/src/local/live_writer.rs:548][E: codex-rs/thread-store/src/local/live_writer.rs:579]
- The current public crate surface exports `InMemoryThreadStore`, `LiveThread`, `LocalThreadStore`、`QueueStore`/`LocalQueueStore`、migration types 与 trait/types。[E: codex-rs/thread-store/src/lib.rs:35][E: codex-rs/thread-store/src/lib.rs:40][E: codex-rs/thread-store/src/lib.rs:65][E: codex-rs/thread-store/src/lib.rs:66]
- Durable queue 的 RPC/dispatch 权威节点是 `subsys.core.thread-queue`；Legacy→Paginated 后台迁移权威节点是 `subsys.core.rollout-migration`。`RolloutItem` payload 定义在 `codex-rs/history`，由 rollout crate re-export。[E: codex-rs/history/src/lib.rs:476][E: codex-rs/rollout/src/lib.rs:39]

## 关键文件

| 文件 | 角色 |
|---|---|
| `codex-rs/thread-store/src/store.rs` | Trait API for create/resume/append/read/list/update/archive/delete.[E: codex-rs/thread-store/src/store.rs:200][E: codex-rs/thread-store/src/store.rs:210][E: codex-rs/thread-store/src/store.rs:211][E: codex-rs/thread-store/src/store.rs:336][E: codex-rs/thread-store/src/store.rs:347][E: codex-rs/thread-store/src/store.rs:905][E: codex-rs/thread-store/src/store.rs:970] |
| `codex-rs/thread-store/src/live_thread.rs` | Active-thread lifecycle wrapper and metadata sync bridge.[E: codex-rs/thread-store/src/live_thread.rs:161][E: codex-rs/thread-store/src/live_thread.rs:259][E: codex-rs/thread-store/src/live_thread.rs:302] |
| `codex-rs/thread-store/src/types.rs` | Create/resume/append params, persistence metadata, stored thread model, metadata patch schema.[E: codex-rs/thread-store/src/types.rs:60][E: codex-rs/thread-store/src/types.rs:91][E: codex-rs/thread-store/src/types.rs:152][E: codex-rs/thread-store/src/types.rs:778][E: codex-rs/thread-store/src/types.rs:916] |
| `codex-rs/thread-store/src/local/*` | Local rollout/state DB adapters for live writing, read/list/search/update/archive/delete.[E: codex-rs/thread-store/src/local/mod.rs:702][E: codex-rs/thread-store/src/local/mod.rs:762][E: codex-rs/thread-store/src/local/mod.rs:769][E: codex-rs/thread-store/src/local/mod.rs:862][E: codex-rs/thread-store/src/local/mod.rs:1031] |
| `codex-rs/thread-store/src/local/thread_history_*` | Paginated history 的 JSONL→SQLite materialization、turn/item pagination 与 visible-message occurrence search。[E: codex-rs/thread-store/src/local/thread_history_materialization.rs:77][E: codex-rs/thread-store/src/local/thread_history/read.rs:126][E: codex-rs/thread-store/src/local/thread_history/read.rs:228][E: codex-rs/thread-store/src/local/thread_history/search.rs:55] |
| `codex-rs/thread-store/src/local/model_context.rs` | 对 Paginated rollout（含压缩 segment，先解码再按原 JSONL offset 读）做 reverse scan，只重建最新 model-visible context；Legacy 保持 full-history path。[E: codex-rs/thread-store/src/local/model_context.rs:39][E: codex-rs/thread-store/src/local/model_context.rs:172][E: codex-rs/thread-store/src/local/model_context.rs:210][E: codex-rs/thread-store/src/local/model_context.rs:76][E: codex-rs/thread-store/src/local/model_context.rs:88] |
| `paginated_fork.rs` / `rollout_lineage.rs` | 冻结 source lineage，解析 Latest/ThroughTurn/BeforeTurn 边界并构造 child reference/model context。[E: codex-rs/thread-store/src/local/paginated_fork.rs:18][E: codex-rs/thread-store/src/local/paginated_fork.rs:73][E: codex-rs/thread-store/src/local/paginated_fork.rs:139][E: codex-rs/thread-store/src/local/paginated_fork.rs:90] |
| `codex-rs/rollout/src/writer_lock.rs` | `WriterLockCoordinator` 现属于 rollout crate。所有 history modes 的 live thread 都取得 process 间 advisory file lock；第二个 active writer 返回 `ThreadStoreError::Conflict`。[E: codex-rs/thread-store/src/local/live_writer.rs:74][E: codex-rs/thread-store/src/local/live_writer.rs:99][E: codex-rs/rollout/src/writer_lock.rs:24][E: codex-rs/rollout/src/writer_lock.rs:46] |
| `thread_attachments.rs` / `local/thread_attachments.rs` | thread-owned attachment 参数与 State DB adapter。`LocalThreadStore` 仅在 `state_db` 存在时 `supports_thread_attachments`；add/remove 持 lifecycle reservation。[E: codex-rs/thread-store/src/store.rs:598][E: codex-rs/thread-store/src/local/mod.rs:914][E: codex-rs/thread-store/src/local/thread_attachments.rs:35][E: codex-rs/thread-store/src/local/thread_attachments.rs:39] |
| `thread_sections.rs` / `move_thread_to_section.rs` | State-DB-backed section CRUD 与 thread move adapter；Local store only advertises section support when state DB exists。[E: codex-rs/thread-store/src/local/mod.rs:882][E: codex-rs/thread-store/src/local/mod.rs:886][E: codex-rs/thread-store/src/local/mod.rs:893][E: codex-rs/thread-store/src/local/mod.rs:900] |
| `pending_thread_metadata.rs` | 在 reserved thread id 真正 create 之前，暂存 host-owned `ThreadMetadataPatch`。[E: codex-rs/thread-store/src/local/pending_thread_metadata.rs:21][E: codex-rs/thread-store/src/store.rs:246] |
| `revert_thread.rs` | 对未加载 Paginated thread 写新 immutable rollout，CAS 替换 SQLite path。[E: codex-rs/thread-store/src/local/revert_thread.rs:19][E: codex-rs/thread-store/src/local/revert_thread.rs:139] |
| `queue_store.rs` | `QueueStore` / `LocalQueueStore` 适配；行为见 `subsys.core.thread-queue`。[E: codex-rs/thread-store/src/queue_store.rs:14] |
| `codex-rs/attachment-store` | Injectable `AttachmentStore` on `ThreadManager`; not a ThreadStore backend.[E: codex-rs/attachment-store/src/lib.rs:51][E: codex-rs/core/src/thread_manager.rs:814] |
| `thread_rollout_truncation.rs` | Replay 已持久化的 `ThreadRolledBack` marker：按 user/inter-agent turn boundary 计算 fork/truncation 切点。这不是活 `Op::ThreadRollback`。[E: codex-rs/core/src/thread_rollout_truncation.rs:48][E: codex-rs/core/src/thread_rollout_truncation.rs:66] |

## 数据模型

| 实体 | 字段/状态 | 说明 |
|---|---|---|
| `ThreadPersistenceMetadata` | cwd, model provider, memory mode | Metadata required when opening live persistence.[E: codex-rs/thread-store/src/types.rs:60][E: codex-rs/thread-store/src/types.rs:64][E: codex-rs/thread-store/src/types.rs:66][E: codex-rs/thread-store/src/types.rs:68] |
| `CreateThreadParams` | thread id, fork/parent ids, source, thread source, base instructions, dynamic tools, multi-agent version, metadata | New-thread persistence input passed to `LocalThreadStore` and `RolloutRecorderParams::new`.[E: codex-rs/thread-store/src/types.rs:91][E: codex-rs/thread-store/src/types.rs:99][E: codex-rs/thread-store/src/types.rs:101][E: codex-rs/thread-store/src/types.rs:105][E: codex-rs/thread-store/src/types.rs:110][E: codex-rs/thread-store/src/types.rs:112][E: codex-rs/thread-store/src/types.rs:114][E: codex-rs/thread-store/src/types.rs:118][E: codex-rs/thread-store/src/types.rs:120][E: codex-rs/thread-store/src/types.rs:125][E: codex-rs/thread-store/src/types.rs:147] |
| `ResumeThreadParams` | thread id, optional rollout path, optional history + `history_revision`, include_archived, metadata | Resume input can avoid rereading history/path if the caller already knows them.[E: codex-rs/thread-store/src/types.rs:152][E: codex-rs/thread-store/src/types.rs:154][E: codex-rs/thread-store/src/types.rs:156][E: codex-rs/thread-store/src/types.rs:159][E: codex-rs/thread-store/src/types.rs:162][E: codex-rs/thread-store/src/types.rs:164][E: codex-rs/thread-store/src/types.rs:166] |
| `StoredThread` | rollout path, parent/fork ids, preview/name, model/provider/effort, timestamps, optional section + sparse position + entered-at, cwd/source/agent/git/approval/profile/tokens/history | Unified read/list response model；section identity/order 已取代旧 `is_pinned` boolean。[E: codex-rs/thread-store/src/types.rs:778][E: codex-rs/thread-store/src/types.rs:793][E: codex-rs/thread-store/src/types.rs:820][E: codex-rs/thread-store/src/types.rs:823][E: codex-rs/thread-store/src/types.rs:826] |
| `ThreadMetadataPatch` | name、rollout path、preview/title/model/source/git 等 | literal patch；thread section move 不混入 metadata patch，而是单独 store operation。[E: codex-rs/thread-store/src/types.rs:916] |
| `RevertThreadParams` | `thread_id`, `before_turn_id`, `multi_agent_version` | Paginated revert 输入：新文件保留该 turn 之前的 prefix。[E: codex-rs/thread-store/src/types.rs:253][E: codex-rs/thread-store/src/types.rs:260] |

## Trait API

1. The required lifecycle methods are create, resume, append, persist, flush, shutdown, and discard。[E: codex-rs/thread-store/src/store.rs:215][E: codex-rs/thread-store/src/store.rs:283][E: codex-rs/thread-store/src/store.rs:308][E: codex-rs/thread-store/src/store.rs:329][E: codex-rs/thread-store/src/store.rs:336][E: codex-rs/thread-store/src/store.rs:340][E: codex-rs/thread-store/src/store.rs:347]
2. Host 可在 create 前 `stage_pending_thread_metadata` / `remove_pending_thread_metadata`；默认实现 unsupported。[E: codex-rs/thread-store/src/store.rs:246][E: codex-rs/thread-store/src/store.rs:267]
3. Trait 包含 `default_history_mode`、`load_latest_model_context`、`prepare_fork`、`revert_thread`、`supports_paginated_history_lists` 与 per-thread occurrence search；这些方法有兼容 default（Legacy/false/unsupported）。[E: codex-rs/thread-store/src/store.rs:210][E: codex-rs/thread-store/src/store.rs:463][E: codex-rs/thread-store/src/store.rs:507][E: codex-rs/thread-store/src/store.rs:522][E: codex-rs/thread-store/src/store.rs:782]
4. `search_threads`、occurrence search、`list_turns`、`list_items` 在 trait 层仍可 unsupported，但 `LocalThreadStore` 全部 override。[E: codex-rs/thread-store/src/local/mod.rs:1069][E: codex-rs/thread-store/src/local/mod.rs:1031][E: codex-rs/thread-store/src/local/mod.rs:1035]
5. Metadata/archive/delete methods remain part of the trait surface。[E: codex-rs/thread-store/src/store.rs:887][E: codex-rs/thread-store/src/store.rs:905]

## 本次新增的 trait 面

`ThreadStore` 在原有基础上增加了一批带默认实现的方法，按组：

- 创建/恢复变体：`create_thread_with_git_info`、`create_thread_with_preparation`、`resume_thread_with_preparation`。[E: codex-rs/thread-store/src/store.rs:218][E: codex-rs/thread-store/src/store.rs:230][E: codex-rs/thread-store/src/store.rs:292]
- 读取：`read_session_meta`、`read_original_history`、`load_latest_fork_settings`、`is_model_context_current`、`read_history_head`。[E: codex-rs/thread-store/src/store.rs:356][E: codex-rs/thread-store/src/store.rs:448][E: codex-rs/thread-store/src/store.rs:476][E: codex-rs/thread-store/src/store.rs:496][E: codex-rs/thread-store/src/store.rs:829]
- Realtime 历史：`load_realtime_session(_head)`、`list_realtime`、`seal_realtime_items`/`seal_realtime_input`、`realtime_frame_clock_floor`、`realtime_frames_enabled`。[E: codex-rs/thread-store/src/store.rs:385][E: codex-rs/thread-store/src/store.rs:417][E: codex-rs/thread-store/src/store.rs:739][E: codex-rs/thread-store/src/store.rs:755][E: codex-rs/thread-store/src/store.rs:769][E: codex-rs/thread-store/src/store.rs:777][E: codex-rs/thread-store/src/store.rs:852]
- 其他：`model_ids`、`search_threads_observed`、`unarchive_threads`、`list_thread_attachment_threads`；crate 还导出 projects 参数/结果类型。[E: codex-rs/thread-store/src/store.rs:204][E: codex-rs/thread-store/src/store.rs:644][E: codex-rs/thread-store/src/store.rs:799][E: codex-rs/thread-store/src/store.rs:934][E: codex-rs/thread-store/src/lib.rs:54][E: codex-rs/thread-store/src/lib.rs:60]

## 控制流：LiveThread

1. `LiveThread::create` captures both thread id and `history_mode`; all later filtering follows this persisted mode rather than a global policy。[E: codex-rs/thread-store/src/live_thread.rs:161][E: codex-rs/thread-store/src/live_thread.rs:181][E: codex-rs/thread-store/src/live_thread.rs:182][E: codex-rs/thread-store/src/live_thread.rs:208]
2. `create_with_inherited_model_context` 先计算 canonical prefix 长度并写入 `subagent_history_start_ordinal`，再创建 child 和持久化 inherited prefix；SQLite projection 因而能跳过 child-own history boundary 之前的 inherited records。[E: codex-rs/thread-store/src/live_thread.rs:219][E: codex-rs/thread-store/src/live_thread.rs:230][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:183][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:357]
3. `LiveThread::resume` 调 `resume_thread`（或带 preparation 的变体）打开 live writer。[E: codex-rs/thread-store/src/live_thread.rs:259][E: codex-rs/thread-store/src/live_thread.rs:282][E: codex-rs/thread-store/src/live_thread.rs:285]
4. `append_items` 用当前 `history_mode` 计算 canonical persisted items 供 metadata observation，具体 store 在 durable boundary 做同一 mode-aware filter。[E: codex-rs/thread-store/src/live_thread.rs:302][E: codex-rs/thread-store/src/live_thread.rs:306][E: codex-rs/thread-store/src/live_thread.rs:315][E: codex-rs/thread-store/src/live_thread.rs:318][E: codex-rs/thread-store/src/local/live_writer.rs:548]

## 控制流：LocalThreadStore

1. `LocalThreadStore` stores config, live `RolloutRecorder`s keyed by `ThreadId`, and an optional state DB handle.[E: codex-rs/thread-store/src/local/mod.rs:167][E: codex-rs/thread-store/src/local/mod.rs:168][E: codex-rs/thread-store/src/local/mod.rs:169][E: codex-rs/thread-store/src/local/mod.rs:173]
2. Local trait implementation delegates create/resume/append/persist/flush/shutdown/discard/read/revert 到 local modules。[E: codex-rs/thread-store/src/local/mod.rs:702][E: codex-rs/thread-store/src/local/mod.rs:762][E: codex-rs/thread-store/src/local/mod.rs:769][E: codex-rs/thread-store/src/local/mod.rs:785][E: codex-rs/thread-store/src/local/mod.rs:791][E: codex-rs/thread-store/src/local/mod.rs:795][E: codex-rs/thread-store/src/local/mod.rs:799][E: codex-rs/thread-store/src/local/mod.rs:862]
3. Local create requires a cwd, builds `RolloutConfig`, and creates a `RolloutRecorder` with base instructions and dynamic tools.[E: codex-rs/thread-store/src/local/create_thread.rs:11][E: codex-rs/thread-store/src/local/create_thread.rs:18][E: codex-rs/thread-store/src/local/create_thread.rs:22][E: codex-rs/thread-store/src/local/create_thread.rs:24][E: codex-rs/thread-store/src/local/create_thread.rs:29][E: codex-rs/thread-store/src/local/create_thread.rs:29][E: codex-rs/thread-store/src/local/create_thread.rs:41]
4. Local resume 先取 per-thread live writer lock 与跨进程 writer lock，再解析 rollout path 并要求 cwd，最后以 `RolloutRecorderParams::resume` 打开 recorder。[E: codex-rs/thread-store/src/local/live_writer.rs:93][E: codex-rs/thread-store/src/local/live_writer.rs:97][E: codex-rs/thread-store/src/local/live_writer.rs:99][E: codex-rs/thread-store/src/local/live_writer.rs:151][E: codex-rs/thread-store/src/local/live_writer.rs:172]
5. 写路径先做 mode-aware filter（`into_persisted_rollout_items`），JSONL 写入后仅在需要时把 durable suffix materialize 进 SQLite，所以 projection 可以落后但不会领先 canonical JSONL；SQLite 偏好 rollback journal 时，live write 路径跳过投影。[E: codex-rs/thread-store/src/local/live_writer.rs:534][E: codex-rs/thread-store/src/local/live_writer.rs:548][E: codex-rs/thread-store/src/local/live_writer.rs:579][E: codex-rs/thread-store/src/local/live_writer.rs:591][E: codex-rs/thread-store/src/local/live_writer.rs:565]
6. `read_thread` prefers SQLite metadata when it can safely satisfy archive/history requirements, otherwise resolves and reads the rollout path.[E: codex-rs/thread-store/src/local/read_thread.rs:97][E: codex-rs/thread-store/src/local/read_thread.rs:109][E: codex-rs/thread-store/src/local/read_thread.rs:113][E: codex-rs/thread-store/src/local/read_thread.rs:127][E: codex-rs/thread-store/src/local/read_thread.rs:178]
7. `list_threads` 对 section-position 排序单独走 state DB；`use_state_db_only`、thread id/section/project/parent 过滤走 state DB page（只给 Legacy 行补 name index）；其余走 rollout listing，把 items 转成 `StoredThread` 后合并 state DB 与 legacy name index 的标题。[E: codex-rs/thread-store/src/local/list_threads.rs:50][E: codex-rs/thread-store/src/local/list_threads.rs:80][E: codex-rs/thread-store/src/local/list_threads.rs:93][E: codex-rs/thread-store/src/local/list_threads.rs:100][E: codex-rs/thread-store/src/local/list_threads.rs:115][E: codex-rs/thread-store/src/local/list_threads.rs:130][E: codex-rs/thread-store/src/local/list_threads.rs:319][E: codex-rs/thread-store/src/local/list_threads.rs:324][E: codex-rs/thread-store/src/local/helpers.rs:237][E: codex-rs/thread-store/src/local/helpers.rs:240]
8. Cross-thread `search_threads` 仍可经 rollout/`rg` 路径；单 thread `search_thread_occurrences` 则查询 SQLite 中的 user messages、每 turn final agent item 与 `partial_answer` phase 的 agent messages，并返回 occurrence 与 turn cursor。[E: codex-rs/thread-store/src/local/search_threads.rs:43][E: codex-rs/thread-store/src/local/thread_history/search.rs:55][E: codex-rs/thread-store/src/local/thread_history/search.rs:130][E: codex-rs/thread-store/src/local/thread_history/search.rs:138][E: codex-rs/thread-store/src/local/thread_history/search.rs:141]
9. Metadata update 先写 SQLite。Paginated thread 到此为止（git patch 直接写 SQLite，name 另写 name index），不改 rollout `SessionMeta`；Legacy thread 在需要时再 persist live rollout、改写 rollout metadata、reconcile，git patch 同时写 rollout 与 SQLite。[E: codex-rs/thread-store/src/local/update_thread_metadata.rs:127][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:138][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:153][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:160][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:163][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:176][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:178][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:222][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:289]

## Paginated fork、projection 与单 writer

`LocalThreadStore::prepare_fork` 委托 `paginated_fork::prepare`。它取得 source lifecycle shared reservation 并解析 rollout lineage；source projection 会 materialize，只有非 `Latest` boundary 才先 materialize ancestor segments。[E: codex-rs/thread-store/src/local/mod.rs:858][E: codex-rs/thread-store/src/local/paginated_fork.rs:18][E: codex-rs/thread-store/src/local/paginated_fork.rs:73][E: codex-rs/thread-store/src/local/paginated_fork.rs:80][E: codex-rs/thread-store/src/local/paginated_fork.rs:90]

fork boundary 有 `Latest`、`ThroughTurn(turn_id)`、`BeforeTurn(turn_id)` 三种。ThroughTurn 拒绝 in-progress turn；BeforeTurn 要求 persisted start boundary。最终 `PreparedFork` 保存 source id、history position、重建的 model context 和 lifecycle reservation，直到 child reference durable。[E: codex-rs/thread-store/src/local/paginated_fork.rs:139][E: codex-rs/thread-store/src/local/paginated_fork.rs:73][E: codex-rs/thread-store/src/local/paginated_fork.rs:143][E: codex-rs/thread-store/src/local/paginated_fork.rs:169]

进程内 `ThreadCoordination` 把 writer mutex 与 lifecycle rwlock 分离：fork 可持 shared lifecycle lease，同时 source 继续写；archive/delete 需 exclusive lifecycle。需要两把锁的路径固定先 lifecycle 后 writer，避免反向锁序。[E: codex-rs/thread-store/src/local/mod.rs:219][E: codex-rs/thread-store/src/local/mod.rs:229]

跨进程 file lock 现在适用于所有 history modes，实现位于 `codex-rs/rollout/src/writer_lock.rs`：create 在 recorder 创建前 acquire，resume 在打开 recorder 前 acquire；non-live threads 的 archive/delete/fork coordination 也可批量 acquire。guard 随 live recorder 持有，已有 active writer 时 `WouldBlock` 映射为 `ThreadStoreError::Conflict`；drop 时若拿到 coordination 独占锁则关闭并删除锁文件，否则只关闭、把文件留给后续清理。[E: codex-rs/thread-store/src/local/live_writer.rs:71][E: codex-rs/thread-store/src/local/live_writer.rs:74][E: codex-rs/thread-store/src/local/live_writer.rs:97][E: codex-rs/thread-store/src/local/live_writer.rs:99][E: codex-rs/rollout/src/writer_lock.rs:97][E: codex-rs/thread-store/src/local/mod.rs:482][E: codex-rs/rollout/src/writer_lock.rs:235][E: codex-rs/rollout/src/writer_lock.rs:225]

Paginated projection 只有在 state DB 存在时启用。projector 只读取 newline-terminated prefix；malformed/unknown lines 跳过并推进 byte checkpoint。ordinal 回退/重复记 anomaly 后跳过，不报错；forward gap 记成 `SkippedOrdinalRange`。对有缺失 item timestamp 的 change（或非 inherited RealtimeItem）才解析 line timestamp，接受的 skipped range 与 line step 一并推进 projection offset。[E: codex-rs/thread-store/src/local/thread_history_materialization.rs:129][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:241][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:269][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:284][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:321][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:341][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:369][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:407][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:421][E: codex-rs/thread-store/src/local/thread_history_materialization.rs:433]

Turn summary list now marks `items_view=Summary` and queries first/final summary items with the turn page；synthetic interrupted fork turns only fall back to inherited summary when the projected row has no items。[E: codex-rs/thread-store/src/local/thread_history/read.rs:126][E: codex-rs/thread-store/src/local/thread_history/read.rs:159][E: codex-rs/thread-store/src/local/thread_history/read.rs:170][E: codex-rs/thread-store/src/local/thread_history/segment_paging.rs:269][E: codex-rs/thread-store/src/local/thread_history/segment_paging.rs:335][E: codex-rs/thread-store/src/local/thread_history/segment_paging.rs:341]

## Persisted sections

Local store 的 section CRUD/move 由 state DB 支持，`StoredThread` 返回 section、sparse position 与 entered-at。Section support 和 paginated history list support 都以 `state_db.is_some()` 为 gate；没有 state DB 时，thread-history DB 与 paginated fork 返回 unsupported，而 durable JSONL create/resume/write 仍可工作。[E: codex-rs/thread-store/src/types.rs:820][E: codex-rs/thread-store/src/types.rs:823][E: codex-rs/thread-store/src/types.rs:826][E: codex-rs/thread-store/src/local/mod.rs:882][E: codex-rs/thread-store/src/local/mod.rs:1021][E: codex-rs/thread-store/src/local/paginated_fork.rs:44]

多 segment lineage 的 page/materialization 仍有严格边界：不能把“可分页读取继承 history”推广成任意 incremental item replay 都受支持。[U]

## Thread attachments

`ThreadStore` 默认不支持 attachments；`LocalThreadStore` 仅在 state DB 存在时 override `supports_thread_attachments` / `add` / `list` / `remove`。payload 存在 State DB，不是 JSONL rollout。RPC 入口是 `thread/attachment/{add,list,remove}`，变更后广播 `thread/attachment/updated`。[E: codex-rs/thread-store/src/store.rs:598][E: codex-rs/thread-store/src/local/mod.rs:914][E: codex-rs/thread-store/src/local/thread_attachments.rs:39][E: codex-rs/app-server/src/request_processors/thread_attachments.rs:41][E: codex-rs/app-server-protocol/src/protocol/common.rs:741][E: codex-rs/app-server-protocol/src/protocol/common.rs:2185]

这与 `codex-attachment-store` 的 image/data-URL `AttachmentStore` 不是同一条路径：后者挂在 `ThreadManagerState.image_store`，给模型看图；前者是 thread-owned 元数据 attachment。[E: codex-rs/attachment-store/src/lib.rs:51][E: codex-rs/core/src/thread_manager.rs:814]

## Reserved thread ID 与 pending metadata

`ThreadManager::reserve_thread_id` 在 startup 前分配 id，让 host 先挂自己的状态。`StartThreadOptions.reserved_thread_id` 只能用于 `New` / `Cleared` / `Forked`；`Resumed` 直接 `InvalidRequest`。[E: codex-rs/core/src/thread_manager.rs:1737][E: codex-rs/core/src/session/session.rs:1030][E: codex-rs/core/src/thread_manager.rs:3012]

`LocalThreadStore::stage_pending_thread_metadata` 要求 state DB，禁止 patch `rollout_path`，空 patch 与重复 stage 都是 `InvalidRequest`。条目只活在内存里：第一次成功的 metadata update、`discard_thread`、或 shutdown 时 rollout 文件并不存在，都会清掉它。[E: codex-rs/thread-store/src/local/mod.rs:728][E: codex-rs/thread-store/src/local/mod.rs:733][E: codex-rs/thread-store/src/local/pending_thread_metadata.rs:33][E: codex-rs/thread-store/src/local/pending_thread_metadata.rs:44][E: codex-rs/thread-store/src/local/live_writer.rs:370][E: codex-rs/thread-store/src/local/live_writer.rs:383]

app-server 的 `thread/start` 与 `thread/fork` 对非 ephemeral thread 会调用 `reserve_thread_id` + `stage_pending_thread_metadata`，暂存 `project_id`、`daybreak_enabled`（fork 另含 `preview`）。[E: codex-rs/app-server/src/request_processors/thread_processor.rs:104][E: codex-rs/app-server/src/request_processors/thread_processor.rs:106][E: codex-rs/app-server/src/request_processors/thread_processor.rs:1812][E: codex-rs/app-server/src/request_processors/thread_processor.rs:1815][E: codex-rs/app-server/src/request_processors/thread_processor.rs:6086][E: codex-rs/app-server/src/request_processors/thread_processor.rs:6090]

## Paginated revert

`Op::ThreadRollback` 已从 protocol `Op` 删除；`ThreadStore` 的磁盘撤销入口是 `revert_thread`。[E: codex-rs/protocol/src/protocol.rs:703][E: codex-rs/thread-store/src/store.rs:522] `LocalThreadStore::revert_thread` 委托 `revert_thread::revert`。[E: codex-rs/thread-store/src/local/mod.rs:862][E: codex-rs/thread-store/src/local/revert_thread.rs:19] 该路径要求 state DB、thread 未 live、history mode 是 Paginated。它 materialize lineage，按 `ForkBoundary::BeforeTurn` 取 retained prefix，创建带新 `rollout_id` 的 replacement JSONL，再用 `replace_rollout_path_if_current` CAS 切换指针。CAS 失败会删掉 replacement 文件并返回 `Conflict`。旧 rollout 文件保留。[E: codex-rs/thread-store/src/local/revert_thread.rs:28][E: codex-rs/thread-store/src/local/revert_thread.rs:36][E: codex-rs/thread-store/src/local/revert_thread.rs:66][E: codex-rs/thread-store/src/local/revert_thread.rs:85][E: codex-rs/thread-store/src/local/revert_thread.rs:140][E: codex-rs/thread-store/src/local/revert_thread.rs:149]

app-server `thread/revert` 是这条 store API 的 client RPC。没有 `thread/rollback` RPC。该路径只替换 persisted rollout / SQLite path，不回滚 workspace 文件改动。[I]

`ClientRequest::RolloutCompress` wire 名 `rollout/compress`；实现要求 experimentalApi，非 `LocalThreadStore` 返回 “rollout/compress is not supported yet”，local store 则启动后台 compression worker。[E: codex-rs/app-server-protocol/src/protocol/common.rs:806][E: codex-rs/app-server/src/request_processors/rollout.rs:14][E: codex-rs/app-server/src/request_processors/rollout.rs:18]

已写入 rollout 的 `EventMsg::ThreadRolledBack` 仍由 `user_message_positions_in_rollout` / `fork_turn_positions_in_rollout` 在读 history、fork 与 truncation 时应用，这是 replay，不是活 Op。[E: codex-rs/protocol/src/protocol.rs:1591][E: codex-rs/core/src/thread_rollout_truncation.rs:66]

## Persistent exec 的 paginated history

非 ephemeral `codex exec` 通过 app-server `thread/start` 时把 `history_mode` 设为 `Paginated`。若服务器拒绝 “paginated threads require thread/turns/list and thread/items/list support”，exec 去掉 `history_mode` 再试一次。resume 默认 `exclude_turns: true`，让客户端用 paginated list 补历史。[E: codex-rs/exec/src/lib.rs:1921][E: codex-rs/exec/src/lib.rs:1891][E: codex-rs/exec/src/lib.rs:2058]

## Gotcha

- Do not describe local create/resume/append/load-history as unsupported; current `LocalThreadStore` implements them through `live_writer` and `load_history`.[E: codex-rs/thread-store/src/local/mod.rs:702][E: codex-rs/thread-store/src/local/mod.rs:762][E: codex-rs/thread-store/src/local/mod.rs:769][E: codex-rs/thread-store/src/local/mod.rs:802]
- `LiveThread::append_items` passes raw items to the store but observes only canonical persisted items for metadata sync.[E: codex-rs/thread-store/src/live_thread.rs:302][E: codex-rs/thread-store/src/live_thread.rs:306][E: codex-rs/thread-store/src/live_thread.rs:315][E: codex-rs/thread-store/src/live_thread.rs:318]
- `list_turns` / `list_items` 不是 local unsupported：Local store 已 override；调用前会验证目标确为 Paginated thread。[E: codex-rs/thread-store/src/local/mod.rs:590][E: codex-rs/thread-store/src/local/mod.rs:618][E: codex-rs/thread-store/src/local/mod.rs:1031][E: codex-rs/thread-store/src/local/thread_history/read.rs:282]
- Git metadata patch is implemented for the local store: Paginated threads apply it to SQLite only; Legacy threads resolve it against existing DB metadata, rewrite the rollout `SessionMeta`, then apply SQLite git info.[E: codex-rs/thread-store/src/local/update_thread_metadata.rs:138][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:153][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:222][E: codex-rs/thread-store/src/local/update_thread_metadata.rs:289]

## Sources

- `codex-rs/thread-store/src/lib.rs`
- `codex-rs/thread-store/src/store.rs`
- `codex-rs/thread-store/src/live_thread.rs`
- `codex-rs/thread-store/src/types.rs`
- `codex-rs/thread-store/src/local/mod.rs`
- `codex-rs/thread-store/src/local/create_thread.rs`
- `codex-rs/thread-store/src/local/live_writer.rs`
- `codex-rs/thread-store/src/local/model_context.rs`
- `codex-rs/thread-store/src/local/paginated_fork.rs`
- `codex-rs/thread-store/src/local/rollout_lineage.rs`
- `codex-rs/rollout/src/writer_lock.rs`
- `codex-rs/thread-store/src/thread_attachments.rs`
- `codex-rs/thread-store/src/local/thread_attachments.rs`
- `codex-rs/thread-store/src/local/thread_sections.rs`
- `codex-rs/thread-store/src/local/move_thread_to_section.rs`
- `codex-rs/thread-store/src/local/thread_history/segment_paging.rs`
- `codex-rs/thread-store/src/local/thread_history_materialization.rs`
- `codex-rs/thread-store/src/local/thread_history/read.rs`
- `codex-rs/thread-store/src/local/thread_history/search.rs`
- `codex-rs/thread-store/src/local/read_thread.rs`
- `codex-rs/thread-store/src/local/list_threads.rs`
- `codex-rs/thread-store/src/local/helpers.rs`
- `codex-rs/thread-store/src/local/search_threads.rs`
- `codex-rs/thread-store/src/local/update_thread_metadata.rs`
- `codex-rs/thread-store/src/queue_store.rs`
- `codex-rs/thread-store/src/local/pending_thread_metadata.rs`
- `codex-rs/thread-store/src/local/revert_thread.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/core/src/session/session.rs`
- `codex-rs/core/src/thread_rollout_truncation.rs`
- `codex-rs/history/src/lib.rs`
- `codex-rs/rollout/src/lib.rs`
- `codex-rs/exec/src/lib.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/app-server/src/request_processors/thread_processor.rs`
- `codex-rs/app-server/src/request_processors/rollout.rs`
- `codex-rs/app-server/src/request_processors/thread_attachments.rs`
- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/attachment-store/src/lib.rs`

## 相关

- [Rollout persistence](rollout-persistence.md)
- [State DB](state-db.md)
- [Realtime conversation](realtime-conversation.md)
- [Thread queue](thread-queue.md)
- [Rollout migration](rollout-migration.md)
