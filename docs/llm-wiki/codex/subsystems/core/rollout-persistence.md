---
id: subsys.core.rollout-persistence
title: Rollout persistence 与 JSONL recorder
kind: subsystem
tier: T2
source: [codex-rs/rollout/src/recorder.rs, codex-rs/rollout/src/session_index.rs, codex-rs/rollout/src/policy.rs, codex-rs/rollout/src/state_db.rs, codex-rs/rollout/src/images.rs, codex-rs/rollout/src/lib.rs, codex-rs/history/src/lib.rs, codex-rs/history/src/rollout_payload.rs, codex-rs/state/src/runtime/threads.rs, codex-rs/state/src/extract.rs, codex-rs/app-server/src/request_processors/thread_goal_processor.rs, codex-rs/thread-store/src/local/revert_thread.rs]
symbols: [RolloutRecorder, RolloutRecorderParams, RolloutCmd, RolloutWriterTask, RolloutWriterState, persisted_rollout_items, is_persisted_rollout_item, should_persist_event_msg, load_rollout_items, list_threads_with_db_fallback, StateDbHandle, reconcile_rollout, RolloutItem, ResponseItemEnvelope]
related: [subsys.core.state-db, subsys.core.thread-store, subsys.core.rollout-migration, ref.protocol-op, ref.data-model]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Rollout persistence remains the durable JSONL replay layer。`RolloutItem` / `RolloutLine` / `InitialHistory` 的 payload 模型在 `codex-rs/history`，rollout crate re-export 它们。canonical filtering 仍按 `ThreadHistoryMode`：Legacy 记兼容事件，Paginated 记 completed `TurnItem`。[E: codex-rs/history/src/lib.rs:476][E: codex-rs/rollout/src/lib.rs:39]

## 能回答的问题

- recorder 的 create/resume 参数和 writer command 有哪些？
- 哪些 rollout item 会进入 durable JSONL？
- `persist`、`flush`、`shutdown` 对 lazy materialization 和 pending items 有什么语义？
- thread listing 如何在 filesystem scan、SQLite page、read-repair 之间切换？
- JSONL rollout 如何被 reconcile/apply 到 state DB metadata？
- `RolloutItem` 为什么定义在 history crate？
- `thread/revert` 如何换新 JSONL 而不改 thread id？

## 职责边界

- `RolloutRecorder` 只持有 command sender、writer task observability 和 rollout path；actual file I/O 由 `RolloutWriterState` 执行。[E: codex-rs/rollout/src/recorder.rs:86][E: codex-rs/rollout/src/recorder.rs:87][E: codex-rs/rollout/src/recorder.rs:88][E: codex-rs/rollout/src/recorder.rs:89][E: codex-rs/rollout/src/recorder.rs:1964]
- `RolloutRecorderParams` 只有 `Create` 和 `Resume` 两种形态；create carries thread/session metadata and dynamic tools, resume carries an existing path.[E: codex-rs/rollout/src/recorder.rs:117][E: codex-rs/rollout/src/recorder.rs:118][E: codex-rs/rollout/src/recorder.rs:119][E: codex-rs/rollout/src/recorder.rs:127][E: codex-rs/rollout/src/recorder.rs:139][E: codex-rs/rollout/src/recorder.rs:151][E: codex-rs/rollout/src/recorder.rs:152]
- `RolloutCmd` 的 command 是 `AddItems`、`ReadUnpersistedSessionMeta`、`Persist`、`Flush`、`Shutdown`、`Discard`，都经同一个 writer task 串行处理；`discard` 不会 materialize deferred items。[E: codex-rs/rollout/src/recorder.rs:157][E: codex-rs/rollout/src/recorder.rs:158][E: codex-rs/rollout/src/recorder.rs:159][E: codex-rs/rollout/src/recorder.rs:162][E: codex-rs/rollout/src/recorder.rs:166][E: codex-rs/rollout/src/recorder.rs:169][E: codex-rs/rollout/src/recorder.rs:172][E: codex-rs/rollout/src/recorder.rs:1355]
- Policy is mode-aware：`persisted_rollout_item` 返回 durable 表示（可能是改写过的 `Cow::Owned`）或 None。除 `CompactionTrigger`/`Other` 外的 response items、inter-agent 记录与 executive markers（含 `DynamicToolsUpdated`）在两种 mode 都保留，`RealtimeItem` 只在 Paginated 保留。`TokenCount`/`TurnStarted`/`TurnComplete`/`TurnAborted`/`ThreadGoalUpdated`/`ThreadRolledBack`/`ThreadSettingsApplied` 总是 durable；`RawResponseCompleted` 仅带 guardian 信息时保留。user/assistant/reasoning/review、`ContextCompacted`、`McpToolCallEnd`/`PatchApplyEnd`/`WebSearchEnd`/`ImageGenerationEnd` 以及非 Completed 的 `SubAgentActivity` 事件是 Legacy-only；`ExecCommandEnd` 两种 mode 都不持久化。[E: codex-rs/rollout/src/policy.rs:32][E: codex-rs/rollout/src/policy.rs:45][E: codex-rs/rollout/src/policy.rs:53][E: codex-rs/rollout/src/policy.rs:62][E: codex-rs/rollout/src/policy.rs:149][E: codex-rs/rollout/src/policy.rs:160][E: codex-rs/rollout/src/policy.rs:187][E: codex-rs/rollout/src/policy.rs:113][E: codex-rs/rollout/src/policy.rs:189][E: codex-rs/rollout/src/policy.rs:197]
- The rollout crate does not own SQLite schema details. Its state DB wrapper opens/gets a `codex_state::StateRuntime` handle and delegates list/reconcile/apply work to that runtime.[E: codex-rs/rollout/src/state_db.rs:31]
- `codex_history::RolloutItem` 用 `rollout_payload::RolloutItemWire` 做 tag=`type` 的 JSON；`ResponseItemEnvelope` 允许把 harness metadata 与 raw `ResponseItem` 分开存。[E: codex-rs/history/src/lib.rs:476][E: codex-rs/history/src/lib.rs:587][E: codex-rs/history/src/rollout_payload.rs:50][E: codex-rs/history/src/lib.rs:68]

## 关键文件

| 文件 | 角色 |
|---|---|
| `codex-rs/rollout/src/recorder.rs` | JSONL recorder, background writer, load/resume helpers, list fallback/repair path.[E: codex-rs/rollout/src/recorder.rs:86][E: codex-rs/rollout/src/recorder.rs:571][E: codex-rs/rollout/src/recorder.rs:1210][E: codex-rs/rollout/src/recorder.rs:1964] |
| `codex-rs/rollout/src/policy.rs` | Shared canonical persistence policy for `RolloutItem`, `ResponseItem`, memories, and `EventMsg`.[E: codex-rs/rollout/src/policy.rs:32][E: codex-rs/rollout/src/policy.rs:95][E: codex-rs/rollout/src/policy.rs:142] |
| `codex-rs/rollout/src/state_db.rs` | Core-facing wrapper for state runtime init/get/list/reconcile/apply/read-repair.[E: codex-rs/rollout/src/state_db.rs:47][E: codex-rs/rollout/src/state_db.rs:210][E: codex-rs/rollout/src/state_db.rs:298][E: codex-rs/rollout/src/state_db.rs:450][E: codex-rs/rollout/src/state_db.rs:562] |
| `codex-rs/state/src/runtime/threads.rs` | SQLite thread metadata listing and incremental `apply_rollout_items` target.[E: codex-rs/state/src/runtime/threads.rs:443][E: codex-rs/state/src/runtime/threads.rs:1126] |
| `codex-rs/state/src/extract.rs` | Per-item projection rules from rollout history into `ThreadMetadata`.[E: codex-rs/state/src/extract.rs:28][E: codex-rs/state/src/extract.rs:56] |

## 控制流：写入

1. `persisted_rollout_items(items, history_mode)` is the shared durable boundary；callers must supply the thread's persisted history mode before queueing canonical items。Legacy 的 `ItemCompleted` 只保留 `FunctionCallOutput`、`Plan`、`Sleep`、带 environment 的 `ImageView` 与 Completed `SubAgentActivity`；Paginated 全部保留，但 command output 与 MCP arguments/result/error 超限会截断（超限 arguments 置空（歧义账号只留 `link_id`），`persist_full_mcp_arguments` 时保留原值）。[E: codex-rs/rollout/src/policy.rs:68][E: codex-rs/rollout/src/policy.rs:276][E: codex-rs/rollout/src/policy.rs:279][E: codex-rs/rollout/src/policy.rs:280][E: codex-rs/rollout/src/policy.rs:289][E: codex-rs/rollout/src/policy.rs:20][E: codex-rs/rollout/src/policy.rs:21][E: codex-rs/rollout/src/policy.rs:26][E: codex-rs/rollout/src/policy.rs:27][E: codex-rs/rollout/src/policy.rs:286][E: codex-rs/rollout/src/policy.rs:301][E: codex-rs/rollout/src/policy.rs:322]
2. `persist` and `flush` use oneshot acknowledgements so callers wait for the writer's I/O result, not only for enqueue success.[E: codex-rs/rollout/src/recorder.rs:1171][E: codex-rs/rollout/src/recorder.rs:1172][E: codex-rs/rollout/src/recorder.rs:1174][E: codex-rs/rollout/src/recorder.rs:1192][E: codex-rs/rollout/src/recorder.rs:1193][E: codex-rs/rollout/src/recorder.rs:1195]
3. `shutdown` sends `RolloutCmd::Shutdown` and waits for the writer acknowledgement before returning.[E: codex-rs/rollout/src/recorder.rs:1327][E: codex-rs/rollout/src/recorder.rs:1328][E: codex-rs/rollout/src/recorder.rs:1329]
4. `RolloutWriterState` carries writer、deferred_creation 与 pending item 队列；`flush`/`shutdown` 只在仍 deferred 且无 pending item 时提前返回。pending item 成功 append 后才出队；inline image 在写引用前先尽力外置到 image DB，失败则保留内联。[E: codex-rs/rollout/src/recorder.rs:1964][E: codex-rs/rollout/src/recorder.rs:1968][E: codex-rs/rollout/src/recorder.rs:1969][E: codex-rs/rollout/src/recorder.rs:2043][E: codex-rs/rollout/src/recorder.rs:2064][E: codex-rs/rollout/src/recorder.rs:2174][E: codex-rs/rollout/src/recorder.rs:2179][E: codex-rs/rollout/src/recorder.rs:2192]
5. `load_rollout_items` reads JSONL line-by-line, skips blanks, counts parse errors, skips legacy `ghost_snapshot` lines, and treats the first `SessionMeta` as the canonical thread id.[E: codex-rs/rollout/src/recorder.rs:1210][E: codex-rs/rollout/src/recorder.rs:1249][E: codex-rs/rollout/src/recorder.rs:1257][E: codex-rs/rollout/src/recorder.rs:1261][E: codex-rs/rollout/src/recorder.rs:1284][E: codex-rs/rollout/src/recorder.rs:1287]
6. Unix 新建文件权限收紧为 owner-only：`open_log_file` 创建新父目录时使用 mode `0o700`、创建新 rollout JSONL 时使用 mode `0o600`（不修改既有目录/文件权限），`append_session_index_entry` 创建 `session_index.jsonl` 时同样使用 mode `0o600`。[E: codex-rs/rollout/src/recorder.rs:1937][E: codex-rs/rollout/src/recorder.rs:1938][E: codex-rs/rollout/src/session_index.rs:68]

## 控制流：list 与 SQLite mirror

1. `list_threads_with_db_fallback` 的 `StateDbOnly` repair mode 直接返回 DB page；DB listing 不可用时返回 error（不是空页）。空 page 默认值只用于非 `StateDbOnly` 路径里显式给出空 `cwd_filters` 的情况。[E: codex-rs/rollout/src/recorder.rs:595][E: codex-rs/rollout/src/recorder.rs:615][E: codex-rs/rollout/src/recorder.rs:617][E: codex-rs/rollout/src/recorder.rs:618]
2. Normal listing scans filesystem first, overfetching where needed, so it can repair stale/missing SQLite rows before returning DB-backed or filesystem-backed pages.[E: codex-rs/rollout/src/recorder.rs:621][E: codex-rs/rollout/src/recorder.rs:640][E: codex-rs/rollout/src/recorder.rs:782][E: codex-rs/rollout/src/recorder.rs:794]
3. SQLite page 成功时不一定返回 filesystem page：search（DB page 非空或带 cursor）reconcile 后返回 DB page；无 metadata filter 时返回 DB page；有 filter 且按 `RecencyAt` 排序也返回 DB page；其余带 filter 的情况才记录 fallback，返回用 state DB 补全的 filesystem page。[E: codex-rs/rollout/src/recorder.rs:738][E: codex-rs/rollout/src/recorder.rs:772][E: codex-rs/rollout/src/recorder.rs:774][E: codex-rs/rollout/src/recorder.rs:793][E: codex-rs/rollout/src/recorder.rs:815][E: codex-rs/rollout/src/recorder.rs:817][E: codex-rs/rollout/src/recorder.rs:823][E: codex-rs/rollout/src/recorder.rs:829]
4. SQLite listing 失败时记录 `db_error` fallback 并返回 filesystem page（带 metadata filter 时会尝试从 state DB 补全字段），list 不因此失败。[E: codex-rs/rollout/src/recorder.rs:831][E: codex-rs/rollout/src/recorder.rs:833][E: codex-rs/rollout/src/recorder.rs:845]
5. DB-only listing skips rows whose rollout file is missing but deliberately retains those SQLite rows；它继续从 next anchor 拉取，尽量填满 requested page，而不是因一个 stale path 提前返回短页。[E: codex-rs/rollout/src/state_db.rs:351][E: codex-rs/rollout/src/state_db.rs:354][E: codex-rs/rollout/src/state_db.rs:386][E: codex-rs/rollout/src/state_db.rs:393][E: codex-rs/rollout/src/state_db.rs:399][E: codex-rs/rollout/src/state_db.rs:403][E: codex-rs/rollout/src/state_db.rs:406]

## 控制流：state DB 投影

1. `state_db::reconcile_rollout` returns immediately without a runtime handle; with builder/items it delegates to incremental `apply_rollout_items`, otherwise it extracts metadata by scanning the rollout file.[E: codex-rs/rollout/src/state_db.rs:450][E: codex-rs/rollout/src/state_db.rs:459][E: codex-rs/rollout/src/state_db.rs:462][E: codex-rs/rollout/src/state_db.rs:494]
2. Full-file reconcile 不会改变已有行选定的 rollout path（`thread/revert` 后同一 thread 可能有多个不可变文件），path 不同直接返回；已有行在两种 history mode 下都保留 git info 与显式 title；Paginated 的 memory mode 以 SQLite 为准（rollout 只 seed 缺失行），Legacy 仍从 rollout 恢复。[E: codex-rs/rollout/src/state_db.rs:511][E: codex-rs/rollout/src/state_db.rs:513][E: codex-rs/rollout/src/state_db.rs:515][E: codex-rs/rollout/src/state_db.rs:519][E: codex-rs/rollout/src/state_db.rs:520][E: codex-rs/rollout/src/state_db.rs:522][E: codex-rs/rollout/src/state_db.rs:523]
3. Incremental apply requires either an explicit builder or a builder derived from the item batch; missing builder only warns and returns.[E: codex-rs/rollout/src/state_db.rs:669][E: codex-rs/rollout/src/state_db.rs:682][E: codex-rs/rollout/src/state_db.rs:684][E: codex-rs/rollout/src/state_db.rs:692]
4. `codex_state::StateRuntime::apply_rollout_items` reads or builds `ThreadMetadata`, applies each item via `apply_rollout_item`, preserves existing git info, then upserts metadata and memory mode.[E: codex-rs/state/src/runtime/threads.rs:1126][E: codex-rs/state/src/runtime/threads.rs:1137][E: codex-rs/state/src/runtime/threads.rs:1144][E: codex-rs/state/src/runtime/threads.rs:1147][E: codex-rs/state/src/runtime/threads.rs:1156][E: codex-rs/state/src/runtime/threads.rs:1160][E: codex-rs/state/src/runtime/threads.rs:1163]
5. read-repair fast path 只在已有行的 rollout path 一致时修 cwd normalization/archive state；path 不一致时仅处理归档移动后返回；只有 row missing/unreadable 或 upsert 失败才从 rollout 重建 metadata。[E: codex-rs/rollout/src/state_db.rs:574][E: codex-rs/rollout/src/state_db.rs:577][E: codex-rs/rollout/src/state_db.rs:580][E: codex-rs/rollout/src/state_db.rs:586][E: codex-rs/rollout/src/state_db.rs:587][E: codex-rs/rollout/src/state_db.rs:602][E: codex-rs/rollout/src/state_db.rs:620]
6. Thread-goal mutation first verifies that SQLite points to the same plain rollout path, that the file exists, and that `SessionMeta.id` matches；只有这些条件不满足时才 reconcile rollout, preventing needless replacement of SQLite-only metadata。[E: codex-rs/app-server/src/request_processors/thread_goal_processor.rs:416]
7. `thread/revert` 创建带新 `rollout_id` 的 Paginated JSONL，再用 CAS 改 SQLite path；旧文件留下。recorder `Create` params 因此允许 `rollout_id` 与 `conversation_id` 不同。[E: codex-rs/thread-store/src/local/revert_thread.rs:125][E: codex-rs/thread-store/src/local/revert_thread.rs:139]

## Gotcha

- `record_canonical_items` does not itself filter raw input; callers that accept raw `RolloutItem`s must use the shared policy before writing durable replay history.[E: codex-rs/rollout/src/recorder.rs:1153][E: codex-rs/rollout/src/recorder.rs:1158][E: codex-rs/rollout/src/policy.rs:68]
- `load_rollout_items` is best-effort for malformed lines: bad JSON increments `parse_errors` and replay continues.[E: codex-rs/rollout/src/recorder.rs:1253][E: codex-rs/rollout/src/recorder.rs:1257][E: codex-rs/rollout/src/recorder.rs:1258]
- `should_persist_event_msg` 必须与 `history_mode` 一起解读；不带 guardian 的 `RawResponseCompleted` 与 environment connect/disconnect 都属于 transient events，不进入 durable rollout。[E: codex-rs/rollout/src/policy.rs:148][E: codex-rs/rollout/src/policy.rs:222][E: codex-rs/rollout/src/policy.rs:223]

## Sources

- `codex-rs/rollout/src/recorder.rs`
- `codex-rs/rollout/src/session_index.rs`
- `codex-rs/rollout/src/policy.rs`
- `codex-rs/rollout/src/state_db.rs`
- `codex-rs/rollout/src/images.rs`
- `codex-rs/rollout/src/lib.rs`
- `codex-rs/history/src/lib.rs`
- `codex-rs/history/src/rollout_payload.rs`
- `codex-rs/thread-store/src/local/revert_thread.rs`
- `codex-rs/state/src/runtime/threads.rs`
- `codex-rs/state/src/extract.rs`
- `codex-rs/app-server/src/request_processors/thread_goal_processor.rs`

## 相关

- [State DB](state-db.md)
- [Thread store](thread-store.md)
- [Rollout migration](rollout-migration.md)
- 索引 id：`ref.protocol-op`
- 索引 id：`ref.data-model`
