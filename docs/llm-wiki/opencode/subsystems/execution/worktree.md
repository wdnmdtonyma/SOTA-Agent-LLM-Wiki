---
id: execution.worktree
title: Worktree 与 Workspace 生命周期
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/worktree.ts
  - packages/core/src/worktree/directory.ts
  - packages/core/src/worktree/git.ts
  - packages/core/src/worktree/sql.ts
  - packages/core/src/worktree/strategies.ts
  - packages/core/src/workspace.ts
  - packages/core/src/workspace/driver.ts
  - packages/core/src/workspace/provider.ts
  - packages/core/src/workspace/sql.ts
symbols:
  - Worktree.Service
  - WorktreeStrategies.Service
  - WorktreeGit.make
  - WorktreeTable
  - WorktreeDirectory.canonical
  - Workspace.Service
  - Workspace.decideIdle
  - Workspace.decideAlarm
  - Workspace.configured
  - Workspace.connectorNode
  - WorkspaceProvider.RegistryService
  - WorkspaceProvider.define
  - WorkspaceDriver.toProvider
  - WorkspaceTable
related:
  - execution.git
  - execution.machines-environments
  - persistence.project-instance-location
  - persistence.database
  - server.control-plane
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 并行维护两套工作隔离机制：`Worktree.Service` 管理本地文件系统上的多策略工作树（默认 Git detached worktree，写入 `worktree` 表），`Workspace.Service` 管理可按需创建/休眠/销毁的远程或沙箱逻辑工作区（写入 `workspace` 表，并通过 `WorkspaceProvider` / `EnvironmentDriver.lazy` 按操作唤醒）。

## 能回答的问题

- `Worktree.create` / `remove` / `refresh` 如何在多策略插件（`WorktreeStrategies`）与 `worktree` SQL 表之间维持所有权，以及启动命令失败时如何回滚？
- `Workspace.Service` 如何把“提交逻辑 ID（`create`）”、“幂等供给（`provision`）”与“惰性按需连接（`connect`）”解耦？
- `decideIdle` 与 `decideAlarm` 状态机如何协调 `keepWarm`（如 Durable Objects 的 `0`）与 `idleThreshold`（默认 20 分钟）？
- `saveBinding` 代际隔离（`generations`）与 `destroy` 取消并发 `provision` 是如何防死锁和防脏写的？

## 职责边界

- `Worktree.Service`（全局节点）依赖 `EnvironmentHost.available` 为真，只面向本地磁盘项目目录管理 worktree 目录与策略归属 [E: packages/core/src/worktree.ts:116] [E: packages/core/src/worktree.ts:379]。
- `Workspace.Service`（全局节点）面向无本地依赖的远程/云端/容器沙箱，既可跑在宿主进程（默认每 1 分钟轮询 `suspendIdle`），也可配置 `pollInterval: null` + `keepWarm: 0` + `onIdleScheduled` / `onIdleCleared` 跑在 Cloudflare Durable Objects 上 [E: packages/core/src/workspace.ts:151] [E: packages/core/src/workspace.ts:644]。
- `Workspace.connectorNode` 将 `Workspace.Service` 适配到 `WorkspaceConnector.Service`，供 `Environment.node` 透明挂载沙箱 Location [E: packages/core/src/workspace.ts:807]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/worktree.ts` | `Worktree.Service`：`list`、`create`、`remove`、`refresh` 与 `commands.start` 钩子 |
| `packages/core/src/worktree/strategies.ts` | `WorktreeStrategies.Service`（Location 级 `State.Transformable`），默认注册 `WorktreeGit` |
| `packages/core/src/worktree/git.ts` | 内置 `"git"` worktree 策略，委托 `Git.worktree.*` |
| `packages/core/src/worktree/directory.ts` | `canonical()`（`fs.resolve` + `isDir` 检查）与 `DirectoryUnavailableError` |
| `packages/core/src/worktree/sql.ts` | `WorktreeTable`（复合主键 `(project_id, directory)`） |
| `packages/core/src/workspace.ts` | `Workspace.Service`、`decideIdle`、`decideAlarm`、`configured()`、`connectorNode` |
| `packages/core/src/workspace/provider.ts` | `WorkspaceProvider.Interface`（接收受限 `HostIdentity` 签名能力而非私钥 seed） |
| `packages/core/src/workspace/driver.ts` | 已弃用兼容层 `WorkspaceDriver`，通过 `toProvider()` 适配为 `WorkspaceProvider` |
| `packages/core/src/workspace/sql.ts` | `WorkspaceTable`（`id`, `provider`, JSON `binding`, `created_at`, `last_used_at`） |

## 核心机制

### 1. 本地 `Worktree` 子系统

- **默认目录与策略选择**：`WorktreeStrategies` 将默认父目录设为 `<global.data>/worktree/<projectID.slice(0, 6)>`，初始只含 `"git"` 策略；后注册的插件策略通过 `editor.add()` 覆盖并自动成为 `selected` [E: packages/core/src/worktree/strategies.ts:51] [E: packages/core/src/worktree/strategies.ts:62]。
- **创建与启动命令回滚**：`create()` 校验 `from`（默认为 `row.worktree`）必须在 `worktree` 表中已登记，生成 `Slug.create()` 名称（冲突时加 `-2`..`-10` 后缀），调用策略创建并记录所有权（`replace: true`）。若项目配置了 `commands.start`，通过 `bash -lc`（Windows 用 `shell: true`）注入 `OPENCODE_WORKTREE_BASE` 与 `OPENCODE_WORKTREE_PATH` 执行；若启动命令失败，自动 `selected.remove({ force: true })` 并删表回滚 [E: packages/core/src/worktree.ts:209] [E: packages/core/src/worktree.ts:241] [E: packages/core/src/worktree.ts:261]。
- **删除与缺失仓库降级**：`remove()` 只允许删除带 `strategy` 所有权的行（否则报 `InvalidDirectoryError`）；若项目主检出已不存在或策略找不到仓库，普通删除会抛 `OperationError({ forceRequired: true })`，仅 `force: true` 时直接 `fs.remove` 并删表 [E: packages/core/src/worktree.ts:275] [E: packages/core/src/worktree.ts:278]。
- **发现与合并所有权**：`refresh()` 扫描主检出及所有无 `strategy` 的现存行，逆序调用已注册策略 `list()`；写入时 SQL `setWhere` 只允许认领 `strategy IS NULL` 的行，绝不抢占其他策略的归属；最后在事务内批量插入更新与剔除磁盘已消失的行 [E: packages/core/src/worktree.ts:173] [E: packages/core/src/worktree.ts:326] [E: packages/core/src/worktree.ts:354]。

### 2. 逻辑 `Workspace` 子系统

- **最小权限身份传递**：`WorkspaceProvider` 仅收到 `{ publicKey, sign }`（`HostIdentity`），私钥 `seed` 绝不跨出 `Workspace.Service` 边界；旧 `WorkspaceDriver` 也由 `restrictedIdentity()` 隔离 `seed()` [E: packages/core/src/workspace.ts:201] [E: packages/core/src/workspace/driver.ts:55] [E: packages/core/src/workspace/provider.ts:20]。
- **分离的创建 / 供给 / 惰性连接**：
  - `create()` 只插入 `binding: null` 的行，不调用 provider（同 provider 重复创建幂等，跨 provider 报 `CreateConflict`） [E: packages/core/src/workspace.ts:653]。
  - `attach()` 直接注册既有 `binding`（不调 `provider.create()`）；同 ID 重复 attach 会失效旧代际、标记旧连接待回收、覆写 `binding` 并清理旧空闲计时 [E: packages/core/src/workspace.ts:671]。
  - `provision()` 通过 `attempts: Map<ID, Deferred>` 让并发调用共享同一次供给尝试 [E: packages/core/src/workspace.ts:437]。
  - `connect()` 不唤醒冷沙箱，而是返回 `EnvironmentDriver.lazy(...)`；每次文件或进程操作通过 `acquireRelease` 获取引用（`active += 1`），若未绑定则在锁外调用 `provision()` 后重试循环，并在释放归零时更新 `last_used_at`、刷新 KV `workspace.idle:<id>` 截止时间；若 `keepWarm === 0` 则立刻 `dropConnection()` [E: packages/core/src/workspace.ts:752] [E: packages/core/src/workspace.ts:747]。
- **空闲状态机（`decideIdle` + `decideAlarm`）**：
  - `active > 0`：若 `now >= dueAt` 返回 `PushDeadline` 顺延 `idleThreshold`（默认 20 分钟），否则 `Keep` [E: packages/core/src/workspace.ts:64] [E: packages/core/src/workspace.ts:233]。
  - `active === 0` 且已达 `dueAt`：返回 `Due`，加锁调用 `provider.suspendForIdle()`（失败则丢弃连接并将截止时间推迟一个 `idleThreshold` 防抖风暴） [E: packages/core/src/workspace.ts:73] [E: packages/core/src/workspace.ts:593] [E: packages/core/src/workspace.ts:620]。
  - `active === 0` 且已达 `keepWarm`：返回 `DropWarm` 关闭热连接但保留远端状态（必要时补写 `dueAt`） [E: packages/core/src/workspace.ts:75]。
  - `decideAlarm()` 取 `earliestIdleAt` 与 `earliestWarmDropAt` 较小值决定 `Arm` / `Clear` / `None`；外部调度失败按 `1s * 2^attempt` 指数退避重试至多 4 次 [E: packages/core/src/workspace.ts:96] [E: packages/core/src/workspace.ts:363]。
- **代际围栏与并发销毁**：`open()` 为每条连接创建 `closed` Deferred 存入 `generations`，传给 `provider.connect` 的 `saveBinding` 在写库前校验代际并竞速 `closed`，防止已失效连接的 finalizer 或滞后回调死锁或覆盖新绑定 [E: packages/core/src/workspace.ts:486] [E: packages/core/src/workspace.ts:503]。`destroy()` 立即向进行中的 `attempts` 注入 `NotFound` 取消供给，随后加锁清理连接、调用 `provider.destroy({ binding })`（即使 `binding === null` 也要调用以回收中断遗留的远端资源）并删库 [E: packages/core/src/workspace.ts:772] [E: packages/core/src/workspace.ts:788]。

## Gotchas

- `Workspace.ts` 尾部记录了 3 条显式 `TODO(workspace-plan)`：boot janitor 与约 23h 安全快照轮转、冷唤醒可中断 re-pin 循环，以及抽离通用 keyed shared-attempt helper（并说明为何 `RcMap` / `Cache` / `Semaphore` 不适用） （见 `packages/core/src/workspace.ts` 第 818–825 行注释）。
- `Workspace.open()` 若 `provider.options` 未声明静态 `home`，首次连接后会缓存环境解析出的 `home` 到内存 `homes` Map，使 `wrk_...:~/...` 在 `keepWarm: 0` 断连后依然稳定 [E: packages/core/src/workspace.ts:222] [E: packages/core/src/workspace.ts:530]。
- `Worktree.load()` 为加载项目的策略插件会通过 `locations.contextEffect` 启动主目录 Location 并等待 `Plugin.Service.awaitActivation`；若外部传入的 `current.directory` 匹配则直接复用 [E: packages/core/src/worktree.ts:125]。

## Sources

- `packages/core/src/worktree.ts`
- `packages/core/src/worktree/directory.ts`
- `packages/core/src/worktree/git.ts`
- `packages/core/src/worktree/sql.ts`
- `packages/core/src/worktree/strategies.ts`
- `packages/core/src/workspace.ts`
- `packages/core/src/workspace/driver.ts`
- `packages/core/src/workspace/provider.ts`
- `packages/core/src/workspace/sql.ts`

## 相关

- [Git 与 VCS 适配](./git.md)
- [Machines 与 Environments](./machines-environments.md)
- [项目、实例与 Location](../persistence/project-instance-location.md)
- [数据库与迁移](../persistence/database.md)
- [Control Plane](../server/control-plane.md)
