---
id: persistence.project-directories
title: 项目目录与 Worktree 表映射（替代已退役 ProjectDirectory）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/project.ts
  - packages/core/src/project/sql.ts
  - packages/core/src/worktree.ts
  - packages/core/src/worktree/sql.ts
  - packages/core/src/worktree/directory.ts
  - packages/core/src/worktree/git.ts
  - packages/core/src/worktree/strategies.ts
  - packages/core/src/database/migration/20260602182828_add_project_directories.ts
  - packages/core/src/database/migration/20260612174303_project_dir_strategy.ts
  - packages/core/src/database/migration/20260812213948_worktree.ts
  - packages/schema/src/worktree.ts
  - packages/protocol/src/groups/worktree.ts
  - packages/server/src/handlers/worktree.ts
symbols:
  - ProjectDirectoryTable
  - WorktreeTable
  - Worktree.Service
  - WorktreeStrategies.Service
  - WorktreeGit.make
  - WorktreeDirectory.canonical
  - WorktreeGroup
  - WorktreeHandler
  - Worktree.adopt
related:
  - persistence.project-instance-location
  - execution.worktree
  - execution.git
  - session-v2.location-wiring
  - persistence.database
  - persistence.eventing
  - server-api.v2-routes
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 在 OpenCode 2.6.7 中，旧的 `project_directory`（`ProjectDirectoryTable`）已标记 `@deprecated` 且不再由运行时代码读写；项目的多目录、主克隆与链接工作树追踪已统一收敛到 `WorktreeTable`（表 `worktree`）、`Worktree.Service` 与可插拔的 `WorktreeStrategies.Service`。

## 能回答的问题

- `project_directory` 表在当前代码中处于什么状态，数据是如何迁移到 `worktree` 表的？
- 一个项目的多个目录（主克隆 `canonical`、额外根 checkout 与受管 linked worktree）在 `worktree` 表里如何区分所有权？
- `Project.resolve`、`Worktree.create`、`Worktree.remove`、`Worktree.refresh` 各自如何维护 `worktree` 表并发布事件？
- `worktree.resolved` 耐久事件与 `Worktree.adopt` 如何接管历史目录级或全局级会话？
- Worktree 管理的 HTTP API 路由和错误处理映射在哪？

## 职责边界

- 本节点聚焦**项目与多目录/工作树之间的持久化映射**、从 `project_directory` 到 `worktree` 的演进，以及目录发现/接管/清扫约束；Git worktree 命令细节与可插拔策略协议详述见 [execution.worktree](../execution/worktree.md) 与 [execution.git](../execution/git.md)，项目 ID 推导与 Location 缓存见 [persistence.project-instance-location](./project-instance-location.md)。
- `ProjectDirectoryTable` 仍保留在 `packages/core/src/project/sql.ts` 与 `schema.gen.ts` 中用于历史迁移和测试，但标注了 `@deprecated Use WorktreeTable from worktree/sql instead` [E: packages/core/src/project/sql.ts:35]。

## 数据模型与迁移演进

### `project_directory` → `worktree` 三次迁移

1. `20260602182828_add_project_directories.ts` 创建 `project_directory(project_id, directory, type, time_created)`，主键为 `(project_id, directory)` 并外键级联引用 `project(id)` [E: packages/core/src/database/migration/20260602182828_add_project_directories.ts:4]。
2. `20260612174303_project_dir_strategy.ts`（`foreignKeys: false`）重建该表，新增可空 `strategy` 列并将 `type` 改为可空 [E: packages/core/src/database/migration/20260612174303_project_dir_strategy.ts:4]。
3. `20260812213948_worktree.ts` 创建新表 `worktree(project_id, directory, strategy, time_created)` 并搬迁全部行：把旧 `strategy = 'git_worktree'` 或 `type = 'git_worktree'` 规范化为 `'git'`，保留其它自定义 `strategy`，主目录/普通根的 `strategy` 置为 `NULL` [E: packages/core/src/database/migration/20260812213948_worktree.ts:4]。

### 当前 `WorktreeTable`

`WorktreeTable`（表 `worktree`）仅含 4 列：`project_id`（外键 `ON DELETE CASCADE` 至 `project.id`）、`directory`（`absoluteColumn`）、`strategy`（可空 `Worktree.StrategyID`）与 `time_created`，联合主键 `(project_id, directory)` [E: packages/core/src/worktree/sql.ts:7]。

- `strategy === NULL` 表示**未托管的 checkout/发现根**（主克隆或额外独立克隆）。`Project.sweep` 仅允许把 `canonical` 切换到另一个无 `strategy` 的存活行，绝不把 linked worktree 晋升为 `canonical` [E: packages/core/src/project.ts:866]。
- `strategy !== NULL`（如 `'git'`）表示由对应策略托管的 **linked worktree**；只有这种行可以被 `Worktree.remove` 删除 [E: packages/core/src/worktree.ts:273]。

## 写入、发现与接管控制流

### 1. `Project.resolve` 自动登记与 `worktree.resolved`

1. 本地 VCS 项目持久化时，至少登记 `canonical`（`strategy: undefined`）；若当前 `project.directory !== project.canonical`，额外登记当前目录（Git 项目标 `strategy: "git"`） [E: packages/core/src/project.ts:367]。
2. 若 `WorktreeTable` 尚无 `(projectID, directory)` 行，则扫描同目录前缀下已无 VCS 标记的历史目录项目（`adopted`），连同 `previous` 通过 `bus.publish(Worktree.Event.Resolved, ..., { commit })` 原子插入 `WorktreeTable` 行（`onConflictDoNothing`） [E: packages/core/src/project.ts:382]。
3. `Worktree.Event.Resolved` 是按 `projectID` 聚合的耐久事件；`Worktree.adopt(session, event)` 根据路径规范化与前缀匹配（Windows 下忽略盘符路径大小写）判断历史会话是否应归入新的 `projectID` 并计算相对 `subpath` [E: packages/schema/src/worktree.ts:57]。

### 2. `Worktree.Service` 目录库存操作

- `list({ projectID })`：校验项目存在后直接读取 `WorktreeTable`（按 `time_created DESC, directory ASC`），**不加载**项目配置也不运行策略发现 [E: packages/core/src/worktree.ts:139] [E: packages/core/src/worktree.ts:364] [E: packages/protocol/src/groups/worktree.ts:23]。
- `create(input, current?)`：加载 canonical 项目配置与 `WorktreeStrategies`（默认目录为 `<global.data>/worktree/<projectID前6位>` [E: packages/core/src/worktree/strategies.ts:52]），校验源目录 `input.from ?? row.worktree` 已在 `WorktreeTable` 中登记；冲突时最多追加 `-2`..`-10` 后缀，调用策略创建后以 `replace: true` 写入 `WorktreeTable` 并发布 `worktree.updated` [E: packages/core/src/worktree.ts:209]。若项目配置了 `commands.start`，则在新建目录内注入 `OPENCODE_WORKTREE_BASE`/`OPENCODE_WORKTREE_PATH` 执行脚本，失败则回滚删除刚创建的目录和数据库行 [E: packages/core/src/worktree.ts:238]。
- `remove(input, current?)`：要求 `stored.strategy` 存在；若主仓库目录已消失或策略报 `DirectoryUnavailableError`，非 `force` 返回 `OperationError({ forceRequired: true })`，`force: true` 时直接递归删除目录并移除数据库行 [E: packages/core/src/worktree.ts:270]。
- `refresh({ projectID }, current?)`：检查所有已存行是否存在；以 `row.worktree` 与所有存活的无 `strategy` 行作为发现根，逆序调用各策略 `list(root)` 并把结果归一到 `canonical(fs, entry.directory)`；在单事务内 upsert 新发现行（发现只允许认领 `strategy IS NULL` 的行，绝不覆盖别的策略所有权）并删除磁盘上已不存在的行 [E: packages/core/src/worktree.ts:165] [E: packages/core/src/worktree.ts:306]。

### 3. 默认 Git 策略（`WorktreeGit.make`）

- `WorktreeStrategies.Service` 默认预装 `git` 策略（`WorktreeGit.make`），其 `create`/`remove`/`list` 全部委托 `Git.Service` 的 `worktree` API 并通过 `WorktreeDirectory.canonical` 校验目录真实存在且为目录 [E: packages/core/src/worktree/git.ts:10] [E: packages/core/src/worktree/directory.ts:13]。
- `ConfigObservers.worktree` 监听 `worktree.directory` 配置键，支持 `~/` 展开或相对 `location.project.canonical` 解析 [E: packages/core/src/config/plugin/observers.ts:144]。

## HTTP API 入口

`WorktreeGroup` 与 `WorktreeHandler` 在 `/api/worktree` 暴露 4 条路由 [E: packages/protocol/src/groups/worktree.ts:7] [E: packages/server/src/handlers/worktree.ts:10]：

| 方法与路径 | Endpoint ID | 说明 |
| --- | --- | --- |
| `GET /api/worktree?projectID=...` | `worktree.list` | 返回已存目录库存 |
| `POST /api/worktree` | `worktree.create` | 加载 canonical 配置、创建 worktree 并运行 `commands.start` |
| `DELETE /api/worktree` | `worktree.remove` | 按记录的 `strategy` 删除受管 worktree |
| `POST /api/worktree/refresh` | `worktree.refresh` | 跨存活根 checkout 发现并同步数据库行 |

所有非 `Project.NotFoundError` 的错误在 `WorktreeHandler` 中统一映射为 HTTP 400 `WorktreeError`，并在合适时透传 `forceRequired` [E: packages/server/src/handlers/worktree.ts:27]。

## Gotchas

- `Worktree.Service` 要求 `EnvironmentHost.available` 为真（本地执行环境）；远程/无宿主环境调用 `create`/`remove`/`refresh` 均返回 `"Worktrees require a local environment"` [E: packages/core/src/worktree.ts:119] [E: packages/core/src/worktree.ts:127] [E: packages/core/src/worktree.ts:272] [E: packages/core/src/worktree.ts:311]。
- `Worktree.load` 在未传入当前 `WorktreeStrategies.Interface` 时，会通过 `locations.contextEffect` 启动 canonical 目录的 Location 并等待 `Plugin.Service.awaitActivation` 完成，确保插件注册的自定义策略已生效 [E: packages/core/src/worktree.ts:126]。
- `project.sandboxes` 列仍保留在 `ProjectTable` 中，但 `upsertProject` 插入新项目时固定写入空数组 `[]` [E: packages/core/src/project/sql.ts:57]。

## Sources

- `packages/core/src/project.ts`
- `packages/core/src/project/sql.ts`
- `packages/core/src/worktree.ts`
- `packages/core/src/worktree/sql.ts`
- `packages/core/src/worktree/directory.ts`
- `packages/core/src/worktree/git.ts`
- `packages/core/src/worktree/strategies.ts`
- `packages/core/src/config/plugin/observers.ts`
- `packages/core/src/database/migration/20260602182828_add_project_directories.ts`
- `packages/core/src/database/migration/20260612174303_project_dir_strategy.ts`
- `packages/core/src/database/migration/20260812213948_worktree.ts`
- `packages/schema/src/worktree.ts`
- `packages/protocol/src/groups/worktree.ts`
- `packages/server/src/handlers/worktree.ts`

## 相关

- [persistence.project-instance-location](./project-instance-location.md)
- [execution.worktree](../execution/worktree.md)
- [execution.git](../execution/git.md)
- [session-v2.location-wiring](../session-v2/location-wiring.md)
- [persistence.database](./database.md)
- [persistence.eventing](./eventing.md)
- [server-api.v2-routes](../../surface/server-api/v2-routes.md)
