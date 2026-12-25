---
id: ref.db-schema
title: SQLite Drizzle 表结构与迁移目录
kind: catalog
tier: T3
v: v2
source:
  - packages/core/src/database/schema.sql.ts
  - packages/core/src/database/migration
  - packages/core/src/account/sql.ts
  - packages/core/src/artifact/sql.ts
  - packages/core/src/automation/sql.ts
  - packages/core/src/blob-store/sql.ts
  - packages/core/src/codemode/sql.ts
  - packages/core/src/credential/sql.ts
  - packages/core/src/env-secret/sql.ts
  - packages/core/src/event/sql.ts
  - packages/core/src/job/sql.ts
  - packages/core/src/kv/sql.ts
  - packages/core/src/machine/sql.ts
  - packages/core/src/permission/sql.ts
  - packages/core/src/project/sql.ts
  - packages/core/src/session/sql.ts
  - packages/core/src/space/sql.ts
  - packages/core/src/workspace/sql.ts
  - packages/core/src/worktree/sql.ts
  - packages/core/src/session/search-index.ts
symbols:
  - Timestamps
  - SessionTable
  - SessionMessageTable
  - SessionPartTable
  - SessionInboxTable
  - BlobV2Table
  - EventTable
  - AutomationTable
  - ArtifactTable
  - CredentialTable
  - PermissionTable
  - SpaceTable
related:
  - persistence.database
  - persistence.eventing
  - persistence.project-instance-location
  - session-v2.projector
  - ref.id-prefixes
  - ref.permission-actions
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 在 `packages/core/src/**/sql.ts`（共 **17 个文件**）中用 Drizzle ORM 定义了 **33 张 SQLite 表**，并在 `packages/core/src/database/migration/` 下维护 **80 个增量迁移文件**（另有运行时 `SessionSearchIndex` 动态创建的 FTS5 虚表、视图与触发器）。

## 能回答的问题

- OpenCode 2.x 的 33 张 Drizzle `sqliteTable` 分布在哪些 `sql.ts` 文件，各自的主键、外键和关键索引是什么？
- 哪些表已被标记为 legacy / deprecated 仅保留用于降级兼容？
- 哪些索引是部分索引（`WHERE ...`），服务于哪条热点查询路径？
- `packages/core/src/database/migration/` 下 80 个迁移的起止时间与演进阶段是什么？

## 1. 公共时间戳列

`packages/core/src/database/schema.sql.ts` 导出 `Timestamps`（`time_created`、`time_updated`，均为非空毫秒 integer） [E: packages/core/src/database/schema.sql.ts:3]。

## 2. 全部 33 张 SQLite 表（17 个 `sql.ts` 文件）

| # | SQL 表名 | 导出符号 | 主键 | 外键 / 关键索引 | 状态 / 备注 | 源码 |
|---:|---|---|---|---|---|---|
| 1 | `account` | `AccountTable` | `id` | — | 账号 OAuth token | [E: packages/core/src/account/sql.ts:5] |
| 2 | `account_state` | `AccountStateTable` | `id` | FK `active_account_id -> account.id (set null)` | 当前激活账号/组织 | [E: packages/core/src/account/sql.ts:15] |
| 3 | `control_account` | `ControlAccountTable` | `(email, url)` | — | LEGACY 注释标记 | [E: packages/core/src/account/sql.ts:22] |
| 4 | `artifact` | `ArtifactTable` | `id` | `artifact_project_idx`, `artifact_session_idx`（`session_id` 无 FK） | 发布工件记录（含 `manifest`/`receipt` JSON） | [E: packages/core/src/artifact/sql.ts:8] |
| 5 | `automation` | `AutomationTable` | `id` | `automation_project_idx`, `automation_session_idx`, 部分索引 `automation_active_idx` (`status = 'active'`) | 定时/事件自动化任务 | [E: packages/core/src/automation/sql.ts:11] |
| 6 | `blob_v2` | `BlobV2Table` | `id` | `blob_v2_hash_idx`, `blob_v2_session_hash_idx`, 部分索引 `blob_v2_session_idx` (`session_id is not null`) | 内容寻址字节位于 `<data>/blobs/<hash>` | [E: packages/core/src/blob-store/sql.ts:13] |
| 7 | `codemode_repl_session` | `CodeModeReplSessionTable` | `session_id` | FK `session_id -> session_v2.id (cascade)` | REPL 根快照 `root_blob` | [E: packages/core/src/codemode/sql.ts:14] |
| 8 | `codemode_repl_blob` | `CodeModeReplBlobTable` | `hash` | — | SHA-256 压缩冷绑定 blob | [E: packages/core/src/codemode/sql.ts:27] |
| 9 | `codemode_repl_blob_ref` | `CodeModeReplBlobRefTable` | `(session_id, hash)` | FK `session_id -> session_v2.id (cascade)`, `codemode_repl_blob_ref_hash_idx` | REPL 快照引用计数 | [E: packages/core/src/codemode/sql.ts:34] |
| 10 | `credential` | `CredentialTable` | `id` | — | 集成凭据（`value` JSON、`active`） | [E: packages/core/src/credential/sql.ts:5] |
| 11 | `env_secret` | `EnvSecretTable` | `id` | FK `project_id -> project.id (cascade)`, 唯一索引 `env_secret_scope_key_name_idx` | Deprecated（保留兼容降级，已由末条迁移清空） | [E: packages/core/src/env-secret/sql.ts:7] |
| 12 | `event_sequence` | `EventSequenceTable` | `aggregate_id` | — | 每个聚合根的 `seq` 水位线 | [E: packages/core/src/event/sql.ts:4] |
| 13 | `event` | `EventTable` | `id` | FK `aggregate_id -> event_sequence.aggregate_id (cascade)`, 唯一索引 `event_aggregate_seq_idx`, `event_aggregate_type_seq_idx` | Event Sourcing 持久事件日志 | [E: packages/core/src/event/sql.ts:10] |
| 14 | `job` | `JobTable` | `notification_id` | `job_session_idx`, `job_child_session_idx`, `job_id_idx` | 后台任务与恢复元数据 | [E: packages/core/src/job/sql.ts:7] |
| 15 | `kv` | `KVTable` | `key` | — | 服务端内部 KV JSON | [E: packages/core/src/kv/sql.ts:5] |
| 16 | `machine` | `MachineTable` | `id` | 唯一索引 `machine_key_idx` | 配对远程机器公钥 | [E: packages/core/src/machine/sql.ts:4] |
| 17 | `permission` | `PermissionTable` | `id` | FK `project_id -> project.id (cascade)`, 唯一索引 `permission_project_action_resource_idx` | 项目级已保存 Allow always 规则 | [E: packages/core/src/permission/sql.ts:7] |
| 18 | `project` | `ProjectTable` | `id` | — | 项目元信息（`scratch-*` 隐藏） | [E: packages/core/src/project/sql.ts:12] |
| 19 | `project_directory` | `ProjectDirectoryTable` | `(project_id, directory)` | FK `project_id -> project.id (cascade)` | Deprecated（改用 `worktree` 表） | [E: packages/core/src/project/sql.ts:35] |
| 20 | `session_v2` | `SessionTable` | `id` | FK `project_id -> project.id (cascade)`, `session_v2_project_idx`, `session_v2_workspace_idx`, `session_v2_parent_time_updated_idx`, 部分索引 `session_v2_time_suspended_idx` & `session_v2_doorbell_idx` | 核心会话投影（含 `doorbell`、`time_suspended`、`cost`、`tokens_*`） | [E: packages/core/src/session/sql.ts:39] |
| 21 | `session_message` | `SessionMessageTable` | `id` | FK `session_id -> session_v2.id (cascade)`, 唯一索引 `session_message_session_seq_idx`, `session_message_session_type_seq_idx`, `session_message_session_time_created_id_idx`, `session_message_time_created_idx` | 会话消息投影 | [E: packages/core/src/session/sql.ts:102] |
| 22 | `session_part` | `SessionPartTable` | `(message_id, ordinal)` | FK `message_id -> session_message.id (cascade)`, FK `session_id -> session_v2.id (cascade)`, `session_part_session_message_idx` | 逐 part 存储 assistant 内容 | [E: packages/core/src/session/sql.ts:123] |
| 23 | `session_inbox` | `SessionInboxTable` | `id` | FK `session_id -> session_v2.id (cascade)`, `session_inbox_session_delivery_seq_idx`, 唯一索引 `session_inbox_session_enqueued_seq_idx` | 待消费入队指令（`wake_on_restart` 已废弃） | [E: packages/core/src/session/sql.ts:146] |
| 24 | `instruction_entry` | `InstructionEntryTable` | `(session_id, key)` | FK `session_id -> session_v2.id (cascade)` | 会话指令条目 | [E: packages/core/src/session/sql.ts:172] |
| 25 | `instruction_blob` | `InstructionBlobTable` | `hash` | — | 指令去重内容 | [E: packages/core/src/session/sql.ts:187] |
| 26 | `instruction_state` | `InstructionStateTable` | `session_id` | FK `session_id -> session_v2.id (cascade)` | 当前 epoch 指令状态 | [E: packages/core/src/session/sql.ts:192] |
| 27 | `blob` | `LegacyBlobTable` | `hash` | — | Legacy（`blob_v2` 之前的内联字节表） | [E: packages/core/src/session/sql.ts:207] |
| 28 | `blob_ref` | `LegacyBlobRefTable` | `(session_id, message_id, hash)` | FK `session_id -> session_v2.id (cascade)`, FK `hash -> blob.hash (cascade)`, `blob_ref_hash_idx`, `blob_ref_session_seq_idx` | Legacy（配套 `blob`） | [E: packages/core/src/session/sql.ts:220] |
| 29 | `blob_ref_v2` | `BlobRefTable` | `(session_id, message_id, blob_id)` | FK `session_id -> session_v2.id (cascade)`, FK `blob_id -> blob_v2.id (cascade)`, `blob_ref_v2_blob_idx`, `blob_ref_v2_session_seq_idx` | `blob_v2` 消息引用计数 | [E: packages/core/src/session/sql.ts:244] |
| 30 | `session_asset` | `SessionAssetTable` | `id` | FK `session_id -> session_v2.id (cascade)`, FK `blob_id -> blob_v2.id (set null)`, `session_asset_session_seq_idx`, `session_asset_session_key_idx`, `session_asset_blob_idx` | 会话媒体资产索引（`message_id` 无 FK） | [E: packages/core/src/session/sql.ts:271] |
| 31 | `space` | `SpaceTable` | `(space, key)` | `space_revision_idx`, 部分索引 `space_live_idx` (`value is not null`) & `space_tombstone_idx` (`value is null`) | 客户端状态空间（带 tombstone 修订号） | [E: packages/core/src/space/sql.ts:10] |
| 32 | `workspace` | `WorkspaceTable` | `id` | — | 远程/沙箱 workspace 绑定 | [E: packages/core/src/workspace/sql.ts:4] |
| 33 | `worktree` | `WorktreeTable` | `(project_id, directory)` | FK `project_id -> project.id (cascade)` | 项目 worktree 登记 | [E: packages/core/src/worktree/sql.ts:7] |

### 运行时非迁移 SQLite 对象

`packages/core/src/session/search-index.ts` 在启用 `sqlite_fts` 后于迁移体系之外动态创建视图 `session_search_source`、FTS5 虚表（`contentless_delete=1` 或外挂 `session_search_document`）及 `session_search*` 触发器 [E: packages/core/src/session/search-index.ts:256] [E: packages/core/src/session/search-index.ts:322] [E: packages/core/src/session/search-index.ts:415]。任何重建或重命名 `session_v2`/`session_message`/`session_part` 的迁移都必须先删掉这些触发器与视图 [E: packages/core/src/session/sql.ts:39]。

## 3. 全部 80 个增量迁移（`packages/core/src/database/migration/`）

时间跨度：`20260127222353_familiar_lady_ursula.ts` → `20261220221803_clear_env_secret.ts`（共 **80** 个 `.ts` 迁移，无非 `.ts` 文件）。

| 序号 | 文件名（不含 `.ts`） | 序号 | 文件名（不含 `.ts`） |
|---:|---|---:|---|
| 1 | `20260127222353_familiar_lady_ursula` | 41 | `20260808023530_workspace_domain` |
| 2 | `20260211171708_add_project_commands` | 42 | `20260811161259_execution_claim_attempts` |
| 3 | `20260213144116_wakeful_the_professor` | 43 | `20260812181746_session_inbox` |
| 4 | `20260225215848_workspace` | 44 | `20260812213948_worktree` |
| 5 | `20260227213759_add_session_workspace_id` | 45 | `20260819222447_session_viewed_state` |
| 6 | `20260228203230_blue_harpoon` | 46 | `20260823191254_nullable_workspace_binding` |
| 7 | `20260303231226_add_workspace_fields` | 47 | `20260910120000_clear_v1_session_permission` |
| 8 | `20260309230000_move_org_to_state` | 48 | `20260923013825_project_time_active` |
| 9 | `20260312043431_session_message_cursor` | 49 | `20261007190000_azure_cli_external_credential` |
| 10 | `20260323234822_events` | 50 | `20261010180456_project_time_archived` |
| 11 | `20260410174513_workspace-name` | 51 | `20261024002554_session_allowance` |
| 12 | `20260413175956_chief_energizer` | 52 | `20261024175301_drop_session_allowance` |
| 13 | `20260423070820_add_icon_url_override` | 53 | `20261025123711_blob` |
| 14 | `20260427172553_slow_nightmare` | 54 | `20261025154125_drop_session_pending` |
| 15 | `20260428004200_add_session_path` | 55 | `20261026223005_schedule` |
| 16 | `20260501142318_next_venus` | 56 | `20261029002625_session_part` |
| 17 | `20260504145000_add_sync_owner` | 57 | `20261029073502_session_time_busy` |
| 18 | `20260507164347_add_workspace_time` | 58 | `20261029165540_schedule_checks` |
| 19 | `20260510033149_session_usage` | 59 | `20261030054400_job` |
| 20 | `20260511000411_data_migration_state` | 60 | `20261116043204_automation` |
| 21 | `20260511173437_session-metadata` | 61 | `20261116181958_automation_event_position` |
| 22 | `20260601010001_normalize_storage_paths` | 62 | `20261116213417_automation_active_index` |
| 23 | `20260601202201_amazing_prowler` | 63 | `20261119211416_machine` |
| 24 | `20260602002951_lowly_union_jack` | 64 | `20261120004954_machine-key` |
| 25 | `20260602182828_add_project_directories` | 65 | `20261123115523_space` |
| 26 | `20260603001617_session_message_projection_indexes` | 66 | `20261125001949_artifact` |
| 27 | `20260603040000_session_message_projection_order` | 67 | `20261125002931_artifact-provider` |
| 28 | `20260603141458_session_input_inbox` | 68 | `20261130201611_blob_catalog` |
| 29 | `20260603160727_jittery_ezekiel_stane` | 69 | `20261201211559_inbox_wake_on_restart` |
| 30 | `20260604172448_event_sourced_session_input` | 70 | `20261202041631_blob_hash` |
| 31 | `20260605003541_add_session_context_snapshot` | 71 | `20261202051500_blob_hash_cleanup` |
| 32 | `20260605042240_add_context_epoch_agent` | 72 | `20261203211648_session_parent_time_updated` |
| 33 | `20260611035744_credential` | 73 | `20261206024613_codemode_repl` |
| 34 | `20260611192811_lush_chimera` | 74 | `20261206082423_codemode_repl_metadata` |
| 35 | `20260612174303_project_dir_strategy` | 75 | `20261209143635_add_env_secret` |
| 36 | `20260622142730_simplify_session_context_epoch` | 76 | `20261209191917_session_media_blobs` |
| 37 | `20260622170816_reset_v2_session_state` | 77 | `20261210063519_automation_timeout` |
| 38 | `20260622202450_simplify_session_input` | 78 | `20261211112203_session_asset` |
| 39 | `20260804233008_loose_psylocke` | 79 | `20261218030000_session_doorbell` |
| 40 | `20260805200742_import_legacy_credentials` | 80 | `20261220221803_clear_env_secret` |

## Sources

- `packages/core/src/database/schema.sql.ts`
- `packages/core/src/database/migration/`（80 个迁移文件）
- `packages/core/src/**/sql.ts`（17 个文件，33 张表）
- `packages/core/src/session/search-index.ts`

## 相关

- [数据库子系统](../subsystems/persistence/database.md)
- [事件持久化子系统](../subsystems/persistence/eventing.md)
- [项目、实例与 Location](../subsystems/persistence/project-instance-location.md)
- [Session V2 Projector](../subsystems/session-v2/projector.md)
- [Branded ID 与前缀目录](./id-prefixes.md)
- [权限 Action 目录](./permission-actions.md)
