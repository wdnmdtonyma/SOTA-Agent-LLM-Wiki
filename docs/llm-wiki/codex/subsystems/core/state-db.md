---
id: subsys.core.state-db
title: State DB runtime
kind: subsystem
tier: T2
source: [codex-rs/state/src/lib.rs, codex-rs/state/src/sqlite.rs, codex-rs/state/src/runtime.rs, codex-rs/state/src/runtime/threads.rs, codex-rs/state/src/runtime/thread_sections.rs, codex-rs/state/src/runtime/thread_section_order.rs, codex-rs/state/src/runtime/backfill.rs, codex-rs/state/src/runtime/logs.rs, codex-rs/state/src/runtime/logs_maintenance.rs, codex-rs/state/src/sqlite/rollout_images.rs, codex-rs/state/src/runtime/queued_items.rs, codex-rs/state/src/extract.rs, codex-rs/state/src/model/thread_metadata.rs, codex-rs/state/src/model/thread_metadata_builder.rs, codex-rs/state/queue_migrations/0001_queued_items.sql, codex-rs/state/migrations/0042_drop_agent_jobs.sql, codex-rs/state/migrations/0045_threads_section.sql, codex-rs/state/migrations/0046_threads_section_order.sql, codex-rs/rollout/src/state_db.rs]
symbols: [StateRuntime, RuntimeDbSpec, ThreadMetadata, ThreadMetadataBuilder, ThreadsPage, ExtractionOutcome, apply_rollout_item, rollout_item_affects_thread_metadata, BackfillState, state-db::SqliteQueueStore, QUEUE_DB_FILENAME, STATE_DB_FILENAME, THREAD_HISTORY_DB_FILENAME, open_thread_history_db, StateRuntime::move_thread_to_section]
related: [subsys.core.rollout-persistence, subsys.core.thread-store, subsys.core.session-lifecycle, subsys.core.thread-queue, subsys.core.rollout-migration]
evidence: explicit
status: verified
updated: c38deaad74
---

> Codex 的 `RUNTIME_DBS` 有七个 SQLite path specs：metadata、logs、goals、memories、`memories_v2_1.sqlite`、queue，以及 rebuildable paginated history (`thread_history_1.sqlite`)。`StateRuntime::init` 打开 state/goals/memories/queue 与（尽力而为的）logs；memories v2 仅在文件已存在时于 init 末尾打开；thread-history DB 按需打开。另有一个不在 `RUNTIME_DBS` 里的 rollout image DB（`<codex_home>/rollout-images/images_1.sqlite`），跟随 Codex home 而非 SQLite home，懒打开且损坏时绝不重建。[E: codex-rs/state/src/sqlite.rs:159][E: codex-rs/state/src/sqlite.rs:134][E: codex-rs/state/src/runtime.rs:154][E: codex-rs/state/src/runtime.rs:165][E: codex-rs/state/src/runtime.rs:182][E: codex-rs/state/src/runtime.rs:193][E: codex-rs/state/src/runtime.rs:212][E: codex-rs/state/src/runtime.rs:296][E: codex-rs/state/src/runtime.rs:298][E: codex-rs/state/src/sqlite/rollout_images.rs:27][E: codex-rs/state/src/sqlite/rollout_images.rs:24][E: codex-rs/state/src/sqlite/rollout_images.rs:28]

## 能回答的问题

- `StateRuntime::init` 会打开哪些 SQLite 文件？
- user-message queue 存在哪个库？
- rollout item 哪些会影响 thread metadata？
- thread list/search/filter 的 SQLite page 如何构造？
- built-in/custom thread sections 与 section-local ordering 如何持久化？
- backfill lease、checkpoint、complete 状态在哪里维护？
- logs DB 为什么独立，retention 怎么做？

## 职责边界

- `codex-rs/state` exports local state types and database path helpers; rollout/core code accesses it through `codex-rs/rollout/src/state_db.rs` rather than owning SQLite details in the recorder.[E: codex-rs/state/src/lib.rs:27][E: codex-rs/state/src/lib.rs:132][E: codex-rs/state/src/lib.rs:161][E: codex-rs/rollout/src/state_db.rs:31]
- `StateRuntime` owns the state pool、可选 logs pool（附 `diagnostic_logs_error`）、goal store、memory store、`SqliteQueueStore`、reclamation worker，以及 process-local thread timestamp high-water marks。[E: codex-rs/state/src/runtime.rs:102][E: codex-rs/state/src/runtime.rs:105][E: codex-rs/state/src/runtime.rs:106][E: codex-rs/state/src/runtime.rs:107][E: codex-rs/state/src/runtime.rs:108][E: codex-rs/state/src/runtime.rs:109][E: codex-rs/state/src/runtime.rs:111][E: codex-rs/state/src/runtime.rs:112][E: codex-rs/state/src/runtime.rs:114]
- `codex-rs/rollout/src/state_db.rs` is the rollout/core-facing wrapper; it initializes or optionally opens the runtime and reconciles rollout files into it.[E: codex-rs/rollout/src/state_db.rs:47][E: codex-rs/rollout/src/state_db.rs:210][E: codex-rs/rollout/src/state_db.rs:450]

## 关键文件

| 文件 | 角色 |
|---|---|
| `codex-rs/state/src/lib.rs` | Public exports, `MAX_QUEUE_ITEMS`, metrics constants。[E: codex-rs/state/src/lib.rs:132] |
| `codex-rs/state/src/sqlite.rs` | 七个 `RuntimeDbSpec` 与 filename 常量（含 memories v2）。[E: codex-rs/state/src/sqlite.rs:54][E: codex-rs/state/src/sqlite.rs:134][E: codex-rs/state/src/sqlite.rs:159] |
| `codex-rs/state/src/runtime.rs` | `StateRuntime` 打开 state/logs/goals/memories/queue。[E: codex-rs/state/src/runtime.rs:102][E: codex-rs/state/src/runtime.rs:137] |
| `codex-rs/state/src/runtime/queued_items.rs` | `queue_1.sqlite` 上的 `queued_items` CRUD。[E: codex-rs/state/src/runtime/queued_items.rs:12] |
| `codex-rs/state/src/runtime/threads.rs` | Thread metadata reads/lists/upserts and incremental rollout item application.[E: codex-rs/state/src/runtime/threads.rs:536][E: codex-rs/state/src/runtime/threads.rs:445][E: codex-rs/state/src/runtime/threads.rs:1126] |
| `thread_sections.rs` / `thread_section_order.rs` | Section CRUD、cursor list、thread move、sparse position 与 renumber transaction。[E: codex-rs/state/src/runtime/thread_sections.rs:11][E: codex-rs/state/src/runtime/thread_sections.rs:26][E: codex-rs/state/src/runtime/thread_sections.rs:46][E: codex-rs/state/src/runtime/thread_section_order.rs:65][E: codex-rs/state/src/runtime/thread_section_order.rs:105][E: codex-rs/state/src/runtime/thread_section_order.rs:194] |
| `codex-rs/state/src/extract.rs` | Field projection from rollout items into `ThreadMetadata`.[E: codex-rs/state/src/extract.rs:28][E: codex-rs/state/src/extract.rs:56] |
| `codex-rs/state/src/runtime/backfill.rs` | Backfill state row, lease claim, checkpoint, completion.[E: codex-rs/state/src/runtime/backfill.rs:5][E: codex-rs/state/src/runtime/backfill.rs:24][E: codex-rs/state/src/runtime/backfill.rs:65][E: codex-rs/state/src/runtime/backfill.rs:83] |
| `codex-rs/state/src/runtime/logs.rs` / `logs_maintenance.rs` | Logs insert、partition pruning；周期性按时间与总大小清理。[E: codex-rs/state/src/runtime/logs.rs:10][E: codex-rs/state/src/runtime/logs.rs:58][E: codex-rs/state/src/runtime/logs_maintenance.rs:15][E: codex-rs/state/src/runtime/logs_maintenance.rs:72] |

## 数据模型

| 实体 | 字段/状态 | 说明 |
|---|---|---|
| runtime DB paths | `state_5.sqlite`, `logs_2.sqlite`, `goals_1.sqlite`, `memories_1.sqlite`, `memories_v2_1.sqlite`, `queue_1.sqlite`, `thread_history_1.sqlite` | Seven `RuntimeDbSpec`s in `RUNTIME_DBS`；thread-history 仍不是 `StateRuntime` 字段；memories v2 是 `OnceCell`。[E: codex-rs/state/src/sqlite.rs:57][E: codex-rs/state/src/sqlite.rs:58][E: codex-rs/state/src/sqlite.rs:134][E: codex-rs/state/src/sqlite.rs:159] |
| `StateRuntime` | sqlite config, default provider, pools/stores, `memories_v2` OnceCell, `thread_queue`, timestamp counters | 打开 state/logs/goals/memories/queue；logs 可缺省。[E: codex-rs/state/src/runtime.rs:102][E: codex-rs/state/src/runtime.rs:110][E: codex-rs/state/src/runtime.rs:111][E: codex-rs/state/src/runtime.rs:280] |
| `ThreadMetadata` | attached parent id, originator, creator identity, project id, daybreak flag, id, rollout path, timestamps, source, model, cwd, title/preview, sandbox/approval, tokens, archive, optional section + sparse position + entered-at, git | Canonical SQLite representation combines rollout-derived fields with SQLite-only organization metadata。[E: codex-rs/state/src/model/thread_metadata.rs:126][E: codex-rs/state/src/model/thread_metadata.rs:136][E: codex-rs/state/src/model/thread_metadata.rs:138][E: codex-rs/state/src/model/thread_metadata.rs:146][E: codex-rs/state/src/model/thread_metadata.rs:164][E: codex-rs/state/src/model/thread_metadata.rs:168][E: codex-rs/state/src/model/thread_metadata.rs:172][E: codex-rs/state/src/model/thread_metadata.rs:174][E: codex-rs/state/src/model/thread_metadata.rs:176][E: codex-rs/state/src/model/thread_metadata.rs:182][E: codex-rs/state/src/model/thread_metadata.rs:184][E: codex-rs/state/src/model/thread_metadata.rs:186][E: codex-rs/state/src/model/thread_metadata.rs:188][E: codex-rs/state/src/model/thread_metadata.rs:194] |
| `ThreadMetadataBuilder` | id, rollout path, timestamps, source, originator/creator identity, history mode 等 | 定义在 `model/thread_metadata_builder.rs`，应用 item batch 时的 builder input。[E: codex-rs/state/src/model/thread_metadata_builder.rs:18][E: codex-rs/state/src/model/thread_metadata_builder.rs:23][E: codex-rs/state/src/model/thread_metadata_builder.rs:26] |
| `ThreadsPage` | items, parent ids, next anchor | SQLite listing returns keyset pagination metadata and parent-thread mapping.[E: codex-rs/state/src/model/thread_metadata.rs:102][E: codex-rs/state/src/model/thread_metadata.rs:104][E: codex-rs/state/src/model/thread_metadata.rs:106][E: codex-rs/state/src/model/thread_metadata.rs:108] |

## 控制流：初始化

1. `StateRuntime::init` 创建 SQLite home，构造 state/logs/goals/memories/queue 五个 migrator 并依次打开；它不主动打开 thread-history DB。若 `memories_v2_1.sqlite` 已存在，init 末尾会 `memories_for_version(V2)` 参与 corruption recovery。迁移在单个事务内执行并按 busy 重试。[E: codex-rs/state/src/runtime.rs:143][E: codex-rs/state/src/runtime.rs:147][E: codex-rs/state/src/runtime.rs:154][E: codex-rs/state/src/runtime.rs:212][E: codex-rs/state/src/runtime.rs:296][E: codex-rs/state/src/runtime.rs:298][E: codex-rs/state/src/sqlite.rs:181][E: codex-rs/state/src/sqlite.rs:186]
2. state/goals/memories/queue 打开失败会关闭已开的 pool 并返回错误；logs DB 只有 corruption 错误才让 init 失败，其他错误降级为无 diagnostic logs。[E: codex-rs/state/src/runtime.rs:165][E: codex-rs/state/src/runtime.rs:171][E: codex-rs/state/src/runtime.rs:173][E: codex-rs/state/src/runtime.rs:188]
3. After DB open, init ensures the backfill row, reads thread timestamp high-water marks, builds the stores, spawns the reclamation worker, and starts 30-minute periodic logs maintenance.[E: codex-rs/state/src/runtime.rs:229][E: codex-rs/state/src/runtime.rs:281][E: codex-rs/state/src/runtime.rs:304]
4. `thread_queue()` 暴露 durable user-message queue；thread 删除时 `delete_thread_queue`。[E: codex-rs/state/src/runtime.rs:322][E: codex-rs/state/src/runtime/threads.rs:1272]

迁移 0042 会删除旧 `agent_job_items` 与 `agent_jobs` 表；当前 state runtime 不再导出 agent-jobs runtime API。[E: codex-rs/state/migrations/0042_drop_agent_jobs.sql:1][E: codex-rs/state/migrations/0042_drop_agent_jobs.sql:2][I]

## 控制流：rollout 投影

1. `rollout_item_affects_thread_metadata` accepts `SessionMeta`/`TurnContext`、token/user/goal/`ThreadSettingsApplied` events，以及 `ItemCompleted` 的 `UserMessage` 或 `FunctionCallOutput`。[E: codex-rs/state/src/extract.rs:56][E: codex-rs/state/src/extract.rs:58][E: codex-rs/state/src/extract.rs:61][E: codex-rs/state/src/extract.rs:62][E: codex-rs/state/src/extract.rs:63][E: codex-rs/state/src/extract.rs:64][E: codex-rs/state/src/extract.rs:72]
2. `apply_rollout_item` dispatches by rollout item type, and response items currently do not mutate metadata.[E: codex-rs/state/src/extract.rs:28][E: codex-rs/state/src/extract.rs:33][E: codex-rs/state/src/extract.rs:39]
3. `TurnContext` updates cwd fallback, model, reasoning effort, sandbox policy, and approval mode.[E: codex-rs/state/src/extract.rs:135][E: codex-rs/state/src/extract.rs:137][E: codex-rs/state/src/extract.rs:139][E: codex-rs/state/src/extract.rs:140][E: codex-rs/state/src/extract.rs:141][E: codex-rs/state/src/extract.rs:143]
4. `UserMessage` initializes first-user-message/preview/title; `ThreadGoalUpdated` can fill preview; `TokenCount` records total tokens.[E: codex-rs/state/src/extract.rs:146][E: codex-rs/state/src/extract.rs:170][E: codex-rs/state/src/extract.rs:150][E: codex-rs/state/src/extract.rs:198][E: codex-rs/state/src/extract.rs:204][E: codex-rs/state/src/extract.rs:160][E: codex-rs/state/src/extract.rs:170]
5. `StateRuntime::apply_rollout_items` reads existing metadata or builds defaults, applies each item, preserves existing git info, updates `updated_at`, then upserts metadata and memory mode.[E: codex-rs/state/src/runtime/threads.rs:1126][E: codex-rs/state/src/runtime/threads.rs:1137][E: codex-rs/state/src/runtime/threads.rs:1144][E: codex-rs/state/src/runtime/threads.rs:1147][E: codex-rs/state/src/runtime/threads.rs:1154][E: codex-rs/state/src/runtime/threads.rs:1156][E: codex-rs/state/src/runtime/threads.rs:1160][E: codex-rs/state/src/runtime/threads.rs:1163]

## 控制流：query/backfill/logs

1. `list_threads` and relationship listing both call `list_threads_matching`, centralizing SQLite thread pagination and filters.[E: codex-rs/state/src/runtime/threads.rs:536][E: codex-rs/state/src/runtime/threads.rs:414][E: codex-rs/state/src/runtime/threads.rs:422][E: codex-rs/state/src/runtime/threads.rs:439][E: codex-rs/state/src/runtime/threads.rs:445]
2. Migration 0045 creates independently persisted `thread_sections`, seeds immutable built-in `Pinned`, and attaches threads with `ON DELETE SET NULL`; migration 0046 adds sparse position/entered-at fields and backfills one-million-step ranks。[E: codex-rs/state/migrations/0045_threads_section.sql:1][E: codex-rs/state/migrations/0045_threads_section.sql:6][E: codex-rs/state/migrations/0045_threads_section.sql:9][E: codex-rs/state/migrations/0046_threads_section_order.sql:1][E: codex-rs/state/migrations/0046_threads_section_order.sql:4][E: codex-rs/state/migrations/0046_threads_section_order.sql:12]
3. Custom section uses UUIDv7 identity；built-in Pinned cannot be renamed/deleted。Delete custom section transaction clears ordering fields before deleting the section。[E: codex-rs/state/src/runtime/thread_sections.rs:11][E: codex-rs/state/src/runtime/thread_sections.rs:12][E: codex-rs/state/src/runtime/thread_sections.rs:30][E: codex-rs/state/src/runtime/thread_sections.rs:46][E: codex-rs/state/src/runtime/thread_sections.rs:54][E: codex-rs/state/src/runtime/thread_sections.rs:54][E: codex-rs/state/src/runtime/thread_sections.rs:60]
4. Section list is stable ID cursor pagination；thread move validates destination and `before_thread_id`, uses midpoint/gap positions, and renumbers once when no gap remains。[E: codex-rs/state/src/runtime/thread_section_order.rs:65][E: codex-rs/state/src/runtime/thread_section_order.rs:76][E: codex-rs/state/src/runtime/thread_section_order.rs:105][E: codex-rs/state/src/runtime/thread_section_order.rs:111][E: codex-rs/state/src/runtime/thread_section_order.rs:139][E: codex-rs/state/src/runtime/thread_section_order.rs:155][E: codex-rs/state/src/runtime/thread_section_order.rs:169][E: codex-rs/state/src/runtime/thread_section_order.rs:194][E: codex-rs/state/src/runtime/thread_section_order.rs:222][E: codex-rs/state/src/runtime/thread_section_order.rs:251]
5. `try_claim_backfill` updates the single backfill row only when backfill is not complete and the running lease is absent or expired.[E: codex-rs/state/src/runtime/backfill.rs:24][E: codex-rs/state/src/runtime/backfill.rs:28][E: codex-rs/state/src/runtime/backfill.rs:33][E: codex-rs/state/src/runtime/backfill.rs:40]
6. `checkpoint_backfill` stores `Running` plus `last_watermark`; `mark_backfill_complete` stores `Complete`, `last_success_at`, and `updated_at`.[E: codex-rs/state/src/runtime/backfill.rs:65][E: codex-rs/state/src/runtime/backfill.rs:69][E: codex-rs/state/src/runtime/backfill.rs:83][E: codex-rs/state/src/runtime/backfill.rs:88]
7. Logs insert uses a logs pool transaction and prunes within the same transaction; logs DB 不可用时返回诊断错误。[E: codex-rs/state/src/runtime/logs.rs:10][E: codex-rs/state/src/runtime/logs.rs:15][E: codex-rs/state/src/runtime/logs.rs:38]
8. 周期维护先删 10 天前的行，若占用超过 64 MiB 预算则不断减半保留窗口；首轮做 passive WAL checkpoint，同时清理旧位置的 legacy logs DB。[E: codex-rs/state/src/runtime/logs_maintenance.rs:11][E: codex-rs/state/src/runtime/logs_maintenance.rs:12][E: codex-rs/state/src/runtime/logs_maintenance.rs:36][E: codex-rs/state/src/runtime/logs_maintenance.rs:55][E: codex-rs/state/src/runtime/logs_maintenance.rs:79][E: codex-rs/state/src/runtime/logs_maintenance.rs:90][E: codex-rs/state/src/runtime/logs_maintenance.rs:94]

## Gotcha

- 不要把 `RUNTIME_DBS` 的七个 path specs 误写成 `StateRuntime` 同时持有七个 pool：runtime 打开五个主库（含 `queue_1.sqlite`），memories v2 是条件 lazy，thread-history SQLite 仍是 thread-store-owned、可重建的 lazy projection。[E: codex-rs/state/src/sqlite.rs:159][E: codex-rs/state/src/runtime.rs:102][E: codex-rs/state/src/runtime.rs:110]
- `get_state_db` in the rollout wrapper is optional and read-oriented: it requires the DB file to exist, opens the runtime, then requires startup backfill completion.[E: codex-rs/rollout/src/state_db.rs:212][E: codex-rs/rollout/src/state_db.rs:220][E: codex-rs/rollout/src/state_db.rs:244]
- `ResponseItem`s are still accepted by `apply_rollout_item`, but the current response projection function is empty.[E: codex-rs/state/src/extract.rs:39][E: codex-rs/state/src/extract.rs:189]

## Sources

- `codex-rs/state/src/lib.rs`
- `codex-rs/state/src/sqlite.rs`
- `codex-rs/state/src/runtime.rs`
- `codex-rs/state/src/runtime/queued_items.rs`
- `codex-rs/state/queue_migrations/0001_queued_items.sql`
- `codex-rs/state/src/runtime/threads.rs`
- `codex-rs/state/src/runtime/thread_sections.rs`
- `codex-rs/state/src/runtime/thread_section_order.rs`
- `codex-rs/state/src/runtime/backfill.rs`
- `codex-rs/state/src/runtime/logs.rs`
- `codex-rs/state/src/runtime/logs_maintenance.rs`
- `codex-rs/state/src/sqlite/rollout_images.rs`
- `codex-rs/state/src/extract.rs`
- `codex-rs/state/src/model/thread_metadata.rs`
- `codex-rs/state/src/model/thread_metadata_builder.rs`
- `codex-rs/state/migrations/0042_drop_agent_jobs.sql`
- `codex-rs/state/migrations/0045_threads_section.sql`
- `codex-rs/state/migrations/0046_threads_section_order.sql`
- `codex-rs/rollout/src/state_db.rs`

## 相关

- [Rollout persistence](rollout-persistence.md)
- [Thread store](thread-store.md)
- [Thread queue](thread-queue.md)
- [Rollout migration](rollout-migration.md)
- 索引 id：`subsys.core.session-lifecycle`
