---
id: rpc.thread-methods
title: thread 方法
kind: rpc
tier: T1
source: [codex-rs/app-server-protocol/src/protocol/v2/turn_metadata.rs, codex-rs/app-server-protocol/src/protocol/v2/memory.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_prediction.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_sample.rs, codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/thread.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs, codex-rs/app-server-protocol/src/protocol/v2/account.rs, codex-rs/app-server-protocol/src/protocol/v2/thread_usage.rs, codex-rs/app-server-protocol/src/protocol/v2/rollout.rs, codex-rs/app-server/src/request_processors/thread_sections.rs, codex-rs/app-server/src/request_processors/thread_processor.rs, codex-rs/app-server/src/request_processors/thread_queue_processor.rs, codex-rs/app-server/src/request_processors/thread_attachments.rs, codex-rs/app-server/src/request_processors/rollout.rs, codex-rs/app-server/src/request_processors/turn_processor.rs, codex-rs/thread-store/src/local/paginated_fork.rs, codex-rs/thread-store/src/local/revert_thread.rs, codex-rs/thread-store/src/local/thread_attachments.rs, codex-rs/thread-store/src/local/thread_history/search.rs]
symbols: [ThreadStartParams, ThreadStartResponse, ThreadResumeParams, ThreadForkParams, ThreadMetadataUpdateParams, ThreadSection, ThreadSectionMoveParams, ThreadSectionListParams, ThreadSectionCreateParams, ThreadSectionUpdateParams, ThreadSectionDeleteParams, ThreadArchiveParams, ThreadDeleteParams, ThreadListParams, ThreadSearchOccurrencesParams, ThreadSearchOccurrence, ThreadReadParams, ThreadTurnsListParams, ThreadItemsListParams, ThreadInjectItemsParams, ThreadQueueAddParams, ThreadRevertParams, ThreadSettingsUpdateParams, ThreadAttachmentAddParams, ThreadAttachmentListParams, ThreadAttachmentRemoveParams, RolloutCompress]
related: [rpc.overview, rpc.turn-methods, rpc.notifications-thread, rpc.mcp-skills-plugin-methods, subsys.app-server.message-processor, subsys.core.session-lifecycle, subsys.core.thread-store, subsys.core.thread-queue]
evidence: explicit
status: verified
updated: c38deaad74
---

> thread 方法是 app-server v2 管理 Codex thread 生命周期、订阅、目标、队列、设置、附件、历史读取和 thread-local 操作的 client request catalog。

## 能回答的问题

- thread/memory client request 当前有哪些 wire method？
- 哪些 thread 方法是 experimental 或按 params 字段检查 experimental gate？
- `thread/queue/*`、`thread/revert`、`thread/settings/update`、`thread/attachment/*` 分别做什么？`thread/rollback` 是否还在？
- thread usage 走哪条 account RPC？
- `memory/reset` 与 `memory/status` 为什么归到 thread catalog？

## 字段模型

`ThreadStartParams` 定义在 v2 thread 模块，`ThreadStartResponse` 同模块返回 thread runtime 侧信息；`ThreadResumeParams` 与 `ThreadListParams` 也在同一文件。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:66][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:213][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:416][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1535]

本 catalog 中带 experimental 标记的方法以下表 Gate 列为准（40 个）。`thread/queue/*`、`thread/settings/update`、`thread/sample*`、`thread/search*`、`project/*`、`thread/timeline/list` 等属于这一类；`thread/revert`、`thread/turns/list`、`thread/items/list` 与三个 `thread/attachment/*` 是稳定 wire。没有 `thread/rollback`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:700][E: codex-rs/app-server-protocol/src/protocol/common.rs:774][E: codex-rs/app-server-protocol/src/protocol/common.rs:626][E: codex-rs/app-server-protocol/src/protocol/common.rs:923][E: codex-rs/app-server-protocol/src/protocol/common.rs:861][E: codex-rs/app-server-protocol/src/protocol/common.rs:849][E: codex-rs/app-server-protocol/src/protocol/common.rs:974][E: codex-rs/app-server-protocol/src/protocol/common.rs:989][E: codex-rs/app-server-protocol/src/protocol/common.rs:741][E: codex-rs/app-server-protocol/src/protocol/common.rs:1256]

`thread/searchOccurrences` 在单个 thread 的可见 user message 与 final assistant message 中做 case-insensitive literal substring 搜索（匹配前做 lowercase + case fold，assistant markdown 先转成可搜索文本）；该 request 明确 `serialization: None`，可并发读 persisted paginated history。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1795][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1799][E: codex-rs/thread-store/src/local/thread_history/search.rs:135][E: codex-rs/thread-store/src/local/thread_history/search.rs:137][E: codex-rs/thread-store/src/local/thread_history/search.rs:138][E: codex-rs/thread-store/src/local/thread_history/search.rs:386][E: codex-rs/thread-store/src/local/thread_history/search.rs:431][E: codex-rs/app-server-protocol/src/protocol/common.rs:951][E: codex-rs/app-server-protocol/src/protocol/common.rs:955]

pinning 已从独立 `isPinned` patch/filter 迁移为通用 section 模型：`Thread` 返回 optional `section` 与 `sectionEnteredAt`，`thread/list.sectionId` 是三态筛选——省略表示全部 section，`null` 表示未分组，字符串表示指定 section。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:232][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:236][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1591]

Paginated `thread/fork` 不再等同于复制一段内存 history：store 先冻结 source lineage，按 `Latest` / `ThroughTurn` / `BeforeTurn` 解析 durable boundary。[E: codex-rs/thread-store/src/local/paginated_fork.rs:26][E: codex-rs/thread-store/src/local/paginated_fork.rs:139][E: codex-rs/thread-store/src/local/paginated_fork.rs:140][E: codex-rs/thread-store/src/local/paginated_fork.rs:164]

三个 `thread/attachment/{add,list,remove}` 是稳定 client RPC。params/response 在 `v2/thread_attachment.rs`；processor 调 `thread-store` local adapter 写 SQLite，`add` 在 `Created`、`remove` 在 `Removed` 之后发 `thread/attachment/updated`。`list` 是分页读，`serialization: None`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:741][E: codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs:26][E: codex-rs/app-server/src/request_processors/thread_attachments.rs:41][E: codex-rs/app-server/src/request_processors/thread_attachments.rs:98][E: codex-rs/thread-store/src/local/thread_attachments.rs:35][E: codex-rs/thread-store/src/local/thread_attachments.rs:55][E: codex-rs/thread-store/src/local/thread_attachments.rs:83]

`memory/status` 与 `memory/reset` 在 `client_request_definitions!` 里相邻，都走 `serialization: global("memory")`，因此本表保留 catalog 行；`MemoryStatusParams` 字段与 readiness 语义的权威行在 `rpc.mcp-skills-plugin-methods`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:792][E: codex-rs/app-server-protocol/src/protocol/common.rs:795][E: codex-rs/app-server-protocol/src/protocol/common.rs:798][E: codex-rs/app-server-protocol/src/protocol/common.rs:801]

## Queue / revert / settings

六个 `thread/queue/{add,list,update,delete,reorder,start}` 是 durable per-thread user submission queue 的 experimental RPC。语义与门控见 `subsys.core.thread-queue`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:700]

`thread/rollback` 已从 `client_request_definitions!` 删除，不再是 client RPC；catalog 在 `thread/backgroundTerminals/terminate` 之后直接进入 `thread/revert`。没有单独的 deprecation notice handler。[E: codex-rs/app-server-protocol/src/protocol/common.rs:844][E: codex-rs/app-server-protocol/src/protocol/common.rs:849] `ThreadRollbackParams` / `ThreadRollbackResponse` schema 也不存在。错误枚举 `CodexErrorInfo::ThreadRollbackFailed` 仍在，只为反序列化旧 rollout，不是活 RPC。[I]

`thread/revert` 是 Paginated 磁盘安全路径：processor 先确认 `ThreadHistoryMode::Paginated`，关停并卸下 live thread，store 锁 live writer 后按 `before_turn_id` 写新 immutable rollout，CAS 替换 SQLite path，再内部 reload 同一 thread id。[E: codex-rs/app-server-protocol/src/protocol/common.rs:849][E: codex-rs/app-server/src/request_processors/thread_processor.rs:2481][E: codex-rs/app-server/src/request_processors/thread_processor.rs:2522][E: codex-rs/thread-store/src/local/revert_thread.rs:19][E: codex-rs/thread-store/src/local/revert_thread.rs:140][E: codex-rs/app-server/src/request_processors/thread_processor.rs:2662] `ThreadRevertResponse.thread.turns` 按 `Thread` 约定为空，用 `turns_backwards_cursor` / `items_backwards_cursor` 再拉 history。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1429][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1432][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1437][E: codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs:304] 该方法不带 `#[experimental]`。它只替换 persisted history，不回滚 workspace 文件改动。[I]

`thread/settings/update` 是 experimental 且 `inspect_params: true`。processor 把 overrides 编成 `Op::ThreadSettings` 入 submission queue，response 为空；生效快照走 `thread/settings/updated`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:773][E: codex-rs/app-server-protocol/src/protocol/common.rs:776]

`account/usage/read` 不是 thread method，但 `GetAccountTokenUsageParams.thread_id` 存在时改读 backend thread usage，返回 `GetAccountTokenUsageResponse.thread_usage`。字段模型见 `subsys.core.token-budget`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1556]

## 新增的 thread 方法

- `thread/sample`：对已加载 thread 的指定 turn 做旁路采样，`expected_turn_id` 默认必须是已结束的最新 turn；`stream: true` 时先推 `thread/sample/textDelta`；`thread/sample/cancel` 取消。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_sample.rs:15][E: codex-rs/app-server-protocol/src/protocol/common.rs:626][E: codex-rs/app-server-protocol/src/protocol/common.rs:633]
- `thread/prediction/request`：以 `source_turn_id` 请求预测，结果走 `thread/prediction/updated`。后半句的配对关系由命名推断。[I][E: codex-rs/app-server-protocol/src/protocol/v2/thread_prediction.rs:11]
- `thread/attachmentOwner/list`：按 `attachmentType` + `identityKey` 反查拥有该 attachment 的 thread，分页。[E: codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs:113]
- `thread/environment/attach`：在指定 active turn 期间给 thread 挂一个已准备好的 environment。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:344]
- `thread/search/stream` 复用 `ThreadSearchParams`；`thread/search/cancel` 与 `thread/search/stream/cancel` 按原 `request_id` 取消，取消是幂等的。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1782][E: codex-rs/app-server-protocol/src/protocol/common.rs:931][E: codex-rs/app-server-protocol/src/protocol/common.rs:938][E: codex-rs/app-server-protocol/src/protocol/common.rs:945]
- `thread/readState/update` 带 `expected_revision` 做冲突检测。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2502]
- `thread/metadata/list`（按 thread 或单个 turn 分页，上限 128）、`thread/items/read`（单个 turn 内取 1 到 100 个 item，可延后图片和输出）、`thread/images/read`（读单张图片）。[E: codex-rs/app-server-protocol/src/protocol/v2/turn_metadata.rs:441][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2237][E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2262]
- `thread/guardianReview`：让 Guardian 按 idle thread 的历史评审一个 tool call，该调用既不写入历史也不执行。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:1922]
- `thread/prepareApprovedPlan`：为全新 thread 的首个 turn 准备已批准的 plan markdown。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2002]
- `thread/memory/read`：读取已启动或已恢复 thread 的 memory。[E: codex-rs/app-server-protocol/src/protocol/v2/memory.rs:11]
- `thread/turns/list` 与 `thread/items/list` 的 response 现在是泛型 page（`ThreadTurnsListPage<ThreadTurnRows>`、`ThreadItemsListPage<ThreadItemRows>`），page 带 thread 持久化 item 的 opaque revision，客户端可据此复用缓存。[E: codex-rs/app-server-protocol/src/protocol/v2/thread.rs:2078]

## 方法 catalog

新增方法的要点如下，字段见各自的 params struct。


| Variant | Wire method | Params type | Response type | Gate | Evidence |
|---|---|---|---|---|---|
| `ThreadStart` | `thread/start` | `v2::ThreadStartParams` | `v2::ThreadStartResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:607] |
| `ThreadResume` | `thread/resume` | `v2::ThreadResumeParams` | `v2::ThreadResumeResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:613] |
| `ThreadFork` | `thread/fork` | `v2::ThreadForkParams` | `v2::ThreadForkResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:619] |
| `ThreadSample` | `thread/sample` | `v2::ThreadSampleParams` | `v2::ThreadSampleResponse` | experimental: thread/sample | [E: codex-rs/app-server-protocol/src/protocol/common.rs:626] |
| `ThreadSampleCancel` | `thread/sample/cancel` | `v2::ThreadSampleCancelParams` | `v2::ThreadSampleCancelResponse` | experimental: thread/sample/cancel | [E: codex-rs/app-server-protocol/src/protocol/common.rs:633] |
| `ThreadArchive` | `thread/archive` | `v2::ThreadArchiveParams` | `v2::ThreadArchiveResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:638] |
| `ThreadDelete` | `thread/delete` | `v2::ThreadDeleteParams` | `v2::ThreadDeleteResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:643] |
| `ThreadUnsubscribe` | `thread/unsubscribe` | `v2::ThreadUnsubscribeParams` | `v2::ThreadUnsubscribeResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:649] |
| `ThreadIncrementElicitation` | `thread/increment_elicitation` | `v2::ThreadIncrementElicitationParams` | `v2::ThreadIncrementElicitationResponse` | experimental: thread/increment_elicitation | [E: codex-rs/app-server-protocol/src/protocol/common.rs:659] |
| `ThreadDecrementElicitation` | `thread/decrement_elicitation` | `v2::ThreadDecrementElicitationParams` | `v2::ThreadDecrementElicitationResponse` | experimental: thread/decrement_elicitation | [E: codex-rs/app-server-protocol/src/protocol/common.rs:668] |
| `ThreadSetName` | `thread/name/set` | `v2::ThreadSetNameParams` | `v2::ThreadSetNameResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:673] |
| `ThreadPredictionRequest` | `thread/prediction/request` | `v2::ThreadPredictionRequestParams` | `v2::ThreadPredictionRequestResponse` | experimental: thread/prediction/request | [E: codex-rs/app-server-protocol/src/protocol/common.rs:679] |
| `ThreadGoalSet` | `thread/goal/set` | `v2::ThreadGoalSetParams` | `v2::ThreadGoalSetResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:684] |
| `ThreadGoalGet` | `thread/goal/get` | `v2::ThreadGoalGetParams` | `v2::ThreadGoalGetResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:689] |
| `ThreadGoalClear` | `thread/goal/clear` | `v2::ThreadGoalClearParams` | `v2::ThreadGoalClearResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:694] |
| `ThreadQueueAdd` | `thread/queue/add` | `v2::ThreadQueueAddParams` | `v2::ThreadQueueAddResponse` | experimental: thread/queue/add | [E: codex-rs/app-server-protocol/src/protocol/common.rs:700] |
| `ThreadQueueList` | `thread/queue/list` | `v2::ThreadQueueListParams` | `v2::ThreadQueueListResponse` | experimental: thread/queue/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:706] |
| `ThreadQueueUpdate` | `thread/queue/update` | `v2::ThreadQueueUpdateParams` | `v2::ThreadQueueUpdateResponse` | experimental: thread/queue/update | [E: codex-rs/app-server-protocol/src/protocol/common.rs:712] |
| `ThreadQueueDelete` | `thread/queue/delete` | `v2::ThreadQueueDeleteParams` | `v2::ThreadQueueDeleteResponse` | experimental: thread/queue/delete | [E: codex-rs/app-server-protocol/src/protocol/common.rs:718] |
| `ThreadQueueReorder` | `thread/queue/reorder` | `v2::ThreadQueueReorderParams` | `v2::ThreadQueueReorderResponse` | experimental: thread/queue/reorder | [E: codex-rs/app-server-protocol/src/protocol/common.rs:724] |
| `ThreadQueueStart` | `thread/queue/start` | `v2::ThreadQueueStartParams` | `v2::ThreadQueueStartResponse` | experimental: thread/queue/start | [E: codex-rs/app-server-protocol/src/protocol/common.rs:730] |
| `ThreadMetadataUpdate` | `thread/metadata/update` | `v2::ThreadMetadataUpdateParams` | `v2::ThreadMetadataUpdateResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:735] |
| `ThreadAttachmentAdd` | `thread/attachment/add` | `v2::ThreadAttachmentAddParams` | `v2::ThreadAttachmentAddResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:741] |
| `ThreadAttachmentList` | `thread/attachment/list` | `v2::ThreadAttachmentListParams` | `v2::ThreadAttachmentListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:746] |
| `ThreadAttachmentOwnerList` | `thread/attachmentOwner/list` | `v2::ThreadAttachmentOwnerListParams` | `v2::ThreadAttachmentOwnerListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:751] |
| `ThreadAttachmentRemove` | `thread/attachment/remove` | `v2::ThreadAttachmentRemoveParams` | `v2::ThreadAttachmentRemoveResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:756] |
| `ThreadSectionMove` | `thread/section/move` | `v2::ThreadSectionMoveParams` | `v2::ThreadSectionMoveResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:761] |
| `ThreadEnvironmentAttach` | `thread/environment/attach` | `v2::ThreadEnvironmentAttachParams` | `v2::ThreadEnvironmentAttachResponse` | experimental: thread/environment/attach | [E: codex-rs/app-server-protocol/src/protocol/common.rs:768] |
| `ThreadSettingsUpdate` | `thread/settings/update` | `v2::ThreadSettingsUpdateParams` | `v2::ThreadSettingsUpdateResponse` | experimental: thread/settings/update + inspect_params | [E: codex-rs/app-server-protocol/src/protocol/common.rs:774] |
| `ThreadMemoryModeSet` | `thread/memoryMode/set` | `v2::ThreadMemoryModeSetParams` | `v2::ThreadMemoryModeSetResponse` | experimental: thread/memoryMode/set | [E: codex-rs/app-server-protocol/src/protocol/common.rs:781] |
| `ThreadMemoryRead` | `thread/memory/read` | `v2::ThreadMemoryReadParams` | `v2::ThreadMemoryReadResponse` | experimental: thread/memory/read | [E: codex-rs/app-server-protocol/src/protocol/common.rs:787] |
| `MemoryStatus` | `memory/status` | `v2::MemoryStatusParams` | `v2::MemoryStatusResponse` | experimental: memory/status | [E: codex-rs/app-server-protocol/src/protocol/common.rs:793] |
| `MemoryReset` | `memory/reset` | `Option<()>` | `v2::MemoryResetResponse` | experimental: memory/reset | [E: codex-rs/app-server-protocol/src/protocol/common.rs:799] |
| `RolloutCompress` | `rollout/compress` | `Option<()>` | `v2::RolloutCompressResponse` | experimental: rollout/compress | [E: codex-rs/app-server-protocol/src/protocol/common.rs:806] |
| `ThreadUnarchive` | `thread/unarchive` | `v2::ThreadUnarchiveParams` | `v2::ThreadUnarchiveResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:811] |
| `ThreadCompactStart` | `thread/compact/start` | `v2::ThreadCompactStartParams` | `v2::ThreadCompactStartResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:816] |
| `ThreadShellCommand` | `thread/shellCommand` | `v2::ThreadShellCommandParams` | `v2::ThreadShellCommandResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:821] |
| `ThreadApproveGuardianDeniedAction` | `thread/approveGuardianDeniedAction` | `v2::ThreadApproveGuardianDeniedActionParams` | `v2::ThreadApproveGuardianDeniedActionResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:826] |
| `ThreadBackgroundTerminalsClean` | `thread/backgroundTerminals/clean` | `v2::ThreadBackgroundTerminalsCleanParams` | `v2::ThreadBackgroundTerminalsCleanResponse` | experimental: thread/backgroundTerminals/clean | [E: codex-rs/app-server-protocol/src/protocol/common.rs:832] |
| `ThreadBackgroundTerminalsList` | `thread/backgroundTerminals/list` | `v2::ThreadBackgroundTerminalsListParams` | `v2::ThreadBackgroundTerminalsListResponse` | experimental: thread/backgroundTerminals/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:838] |
| `ThreadBackgroundTerminalsTerminate` | `thread/backgroundTerminals/terminate` | `v2::ThreadBackgroundTerminalsTerminateParams` | `v2::ThreadBackgroundTerminalsTerminateResponse` | experimental: thread/backgroundTerminals/terminate | [E: codex-rs/app-server-protocol/src/protocol/common.rs:844] |
| `ThreadRevert` | `thread/revert` | `v2::ThreadRevertParams` | `v2::ThreadRevertResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:849] |
| `ThreadList` | `thread/list` | `v2::ThreadListParams` | `v2::ThreadListResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:854] |
| `ProjectList` | `project/list` | `v2::ProjectListParams` | `v2::ProjectListResponse` | experimental: project/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:861] |
| `ProjectRead` | `project/read` | `v2::ProjectReadParams` | `v2::ProjectReadResponse` | experimental: project/read | [E: codex-rs/app-server-protocol/src/protocol/common.rs:867] |
| `ProjectCreate` | `project/create` | `v2::ProjectCreateParams` | `v2::ProjectCreateResponse` | experimental: project/create | [E: codex-rs/app-server-protocol/src/protocol/common.rs:873] |
| `ProjectImport` | `project/import` | `v2::ProjectImportParams` | `v2::ProjectImportResponse` | experimental: project/import | [E: codex-rs/app-server-protocol/src/protocol/common.rs:879] |
| `ProjectUpdate` | `project/update` | `v2::ProjectUpdateParams` | `v2::ProjectUpdateResponse` | experimental: project/update | [E: codex-rs/app-server-protocol/src/protocol/common.rs:885] |
| `ProjectMove` | `project/move` | `v2::ProjectMoveParams` | `v2::ProjectMoveResponse` | experimental: project/move | [E: codex-rs/app-server-protocol/src/protocol/common.rs:891] |
| `ProjectDelete` | `project/delete` | `v2::ProjectDeleteParams` | `v2::ProjectDeleteResponse` | experimental: project/delete | [E: codex-rs/app-server-protocol/src/protocol/common.rs:897] |
| `ThreadSectionList` | `threadSection/list` | `v2::ThreadSectionListParams` | `v2::ThreadSectionListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:902] |
| `ThreadSectionCreate` | `threadSection/create` | `v2::ThreadSectionCreateParams` | `v2::ThreadSectionCreateResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:907] |
| `ThreadSectionUpdate` | `threadSection/update` | `v2::ThreadSectionUpdateParams` | `v2::ThreadSectionUpdateResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:912] |
| `ThreadSectionDelete` | `threadSection/delete` | `v2::ThreadSectionDeleteParams` | `v2::ThreadSectionDeleteResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:917] |
| `ThreadSearch` | `thread/search` | `v2::ThreadSearchParams` | `v2::ThreadSearchResponse` | experimental: thread/search | [E: codex-rs/app-server-protocol/src/protocol/common.rs:923] |
| `ThreadSearchStream` | `thread/search/stream` | `v2::ThreadSearchParams` | `v2::ThreadSearchResponse` | experimental: thread/search/stream | [E: codex-rs/app-server-protocol/src/protocol/common.rs:931] |
| `ThreadSearchCancel` | `thread/search/cancel` | `v2::ThreadSearchCancelParams` | `v2::ThreadSearchCancelResponse` | experimental: thread/search/cancel | [E: codex-rs/app-server-protocol/src/protocol/common.rs:938] |
| `ThreadSearchStreamCancel` | `thread/search/stream/cancel` | `v2::ThreadSearchCancelParams` | `v2::ThreadSearchCancelResponse` | experimental: thread/search/stream/cancel | [E: codex-rs/app-server-protocol/src/protocol/common.rs:945] |
| `ThreadSearchOccurrences` | `thread/searchOccurrences` | `v2::ThreadSearchOccurrencesParams` | `v2::ThreadSearchOccurrencesResponse` | experimental: thread/searchOccurrences | [E: codex-rs/app-server-protocol/src/protocol/common.rs:952] |
| `ThreadLoadedList` | `thread/loaded/list` | `v2::ThreadLoadedListParams` | `v2::ThreadLoadedListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:958] |
| `ThreadRead` | `thread/read` | `v2::ThreadReadParams` | `v2::ThreadReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:963] |
| `ThreadReadStateUpdate` | `thread/readState/update` | `v2::ThreadReadStateUpdateParams` | `v2::ThreadReadStateUpdateResponse` | experimental: thread/readState/update | [E: codex-rs/app-server-protocol/src/protocol/common.rs:969] |
| `ThreadTurnsList` | `thread/turns/list` | `v2::ThreadTurnsListParams` | `v2::ThreadTurnsListPage<v2::ThreadTurnRows>` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:974] |
| `ThreadMetadataList` | `thread/metadata/list` | `v2::ThreadMetadataListParams` | `v2::ThreadMetadataListResponse` | experimental: thread/metadata/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:984] |
| `ThreadItemsList` | `thread/items/list` | `v2::ThreadItemsListParams` | `v2::ThreadItemsListPage<v2::ThreadItemRows>` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:989] |
| `ThreadItemsRead` | `thread/items/read` | `v2::ThreadItemsReadParams` | `v2::ThreadItemsReadResponse<v2::ThreadItemRows>` | experimental: thread/items/read | [E: codex-rs/app-server-protocol/src/protocol/common.rs:999] |
| `ThreadImageRead` | `thread/images/read` | `v2::ThreadImageReadParams` | `v2::ThreadImageReadResponse` | experimental: thread/images/read | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1008] |
| `ThreadGuardianReview` | `thread/guardianReview` | `v2::ThreadGuardianReviewParams` | `v2::ThreadGuardianReviewResponse` | experimental: thread/guardianReview | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1015] |
| `ThreadInjectItems` | `thread/inject_items` | `v2::ThreadInjectItemsParams` | `v2::ThreadInjectItemsResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1021] |
| `ThreadPrepareApprovedPlan` | `thread/prepareApprovedPlan` | `v2::ThreadPrepareApprovedPlanParams` | `v2::ThreadPrepareApprovedPlanResponse` | experimental: thread/prepareApprovedPlan | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1027] |
| `ThreadTimelineList` | `thread/timeline/list` | `v2::ThreadTimelineListParams` | `v2::ThreadTimelineListResponse` | experimental: thread/timeline/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1256] |

本表共 **71** 个 thread/memory/section/project/timeline/attachment/rollout 方法（含与 mcp/skills/plugin catalog 重复列出的 `memory/status`）。`thread/realtime/*` 收在 turn catalog。`account/usage/read` 不在本表，但是 thread usage 的读取入口。[E: codex-rs/app-server-protocol/src/protocol/common.rs:607][E: codex-rs/app-server-protocol/src/protocol/common.rs:1256][E: codex-rs/app-server-protocol/src/protocol/common.rs:1556]

`rollout/compress` 无 params；processor 仅在 local thread store 上 `spawn_rollout_compression_worker(..., RolloutCompressionTrigger::Rpc)`，不阻塞等待压缩完成。非 local store 返回 unsupported。[E: codex-rs/app-server/src/request_processors/rollout.rs:11][E: codex-rs/app-server/src/request_processors/rollout.rs:14][E: codex-rs/app-server/src/request_processors/rollout.rs:18][E: codex-rs/app-server/src/request_processors/rollout.rs:20]

## Sources

- `codex-rs/app-server-protocol/src/protocol/v2/turn_metadata.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/memory.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_prediction.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_sample.rs`
- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_data.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_attachment.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/account.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread_usage.rs`
- `codex-rs/app-server/src/request_processors/thread_sections.rs`
- `codex-rs/app-server/src/request_processors/thread_processor.rs`
- `codex-rs/app-server/src/request_processors/thread_queue_processor.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/rollout.rs`
- `codex-rs/app-server/src/request_processors/thread_attachments.rs`
- `codex-rs/app-server/src/request_processors/rollout.rs`
- `codex-rs/app-server/src/request_processors/turn_processor.rs`
- `codex-rs/thread-store/src/local/paginated_fork.rs`
- `codex-rs/thread-store/src/local/revert_thread.rs`
- `codex-rs/thread-store/src/local/thread_attachments.rs`
- `codex-rs/thread-store/src/local/thread_history/search.rs`

## 相关

- `rpc.overview` -> [App-Server 协议总览](overview.md)
- `rpc.turn-methods` -> [turn 方法](turn-methods.md)
- `rpc.notifications-thread` -> [server notifications: thread/turn/item](notifications-thread.md)
- `rpc.mcp-skills-plugin-methods` -> [mcp/skills/plugin 方法](mcp-skills-plugin-methods.md)
- `subsys.core.thread-queue` -> [Thread queue](../../subsystems/core/thread-queue.md)
