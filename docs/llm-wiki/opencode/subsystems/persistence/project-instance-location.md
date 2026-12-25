---
id: persistence.project-instance-location
title: Project、Instance 与 Location 生命周期模型
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/project.ts
  - packages/core/src/project/schema.ts
  - packages/core/src/project/sql.ts
  - packages/core/src/project/icon.ts
  - packages/core/src/instance.ts
  - packages/core/src/instance/service.ts
  - packages/core/src/location.ts
  - packages/core/src/location-service-map.ts
  - packages/core/src/location-services.ts
symbols:
  - Project.Service
  - Project.root
  - Project.parseRemote
  - Project.remoteID
  - Project.cachedID
  - Project.sweepNode
  - Project.ACTIVATE_INTERVAL
  - ProjectTable
  - upsertProject
  - visibleProject
  - ProjectIcon.refresh
  - ProjectIcon.refreshStale
  - Instance.graph
  - Instance.globals
  - Instance.layer
  - Instance.Service
  - Location.Service
  - Location.boundNode
  - LocationServiceMap.Service
  - LocationServiceMap.canonical
  - LocationServiceMap.key
  - buildLocationServiceMap
  - selector
related:
  - persistence.project-directories
  - session-v2.location-wiring
  - execution.worktree
  - execution.git
  - persistence.database
  - persistence.eventing
  - persistence.filesystem-search
  - execution.machines-environments
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 用三层模型管理运行时作用域：`Project.Service` 负责跨克隆/跨工作树的持久化项目身份与归档，`Location.Service` 绑定单个 `(directory, workspaceID)`，`Instance.layer` + `buildLocationServiceMap` 按 Location 懒构建 Stage-1 全局服务并缓存隔离的 Stage-2 位置服务图。

## 能回答的问题

- `Project.resolve` 如何针对本地 Git、Mercurial、远端 workspace、scratch 目录与普通目录计算稳定 `Project.ID`？
- `Project` 持久化时为何要发布 `worktree.resolved` 并在事务 `commit` 钩子中写入 `worktree` 表？
- 后台 `Project.sweepNode` 如何在不误伤临时不可读路径或链接工作树的前提下归档旧项目并切换 canonical 目录？
- `Location.Ref` 规范化规则是什么？`buildLocationServiceMap` 的 Stage-1 惰性构建、重入防护、私有实例与优雅逐出如何工作？
- `Instance.layer` 的 `discovery: false`（vanilla）模式屏蔽了哪些发现能力，保留了哪些行为？

## 职责边界

- `Project.Service` 是全局服务（`@opencode/Project`），拥有 `project` 表的读写、远端与本地 VCS 身份探测、活动时间戳节流（60 秒）与小时级归档清扫 [E: packages/core/src/project.ts:170] [E: packages/core/src/project.ts:891]。
- `Location.Service` 是每个位置图内的根绑定（`@opencode/Location`），调用 `project.resolve` 并把 `{ directory, workspaceID, project, vcs }` 暴露给同一位置的所有服务 [E: packages/core/src/location.ts:17]。
- `Instance.Service`（`@opencode/Instance`）是全局选择器接口，决定某个 `Session` 复用哪个 `Instance.Services` 图；默认 `selector()` 让所有会话共享其 Location 的默认实例 [E: packages/core/src/instance/service.ts:11] [E: packages/core/src/location-services.ts:40]。
- `LocationServiceMap.Service` 缓存并管理所有已启动的默认与私有 Location 实例，负责热重载与淘汰 [E: packages/core/src/location-service-map.ts:9]。目录/工作树清单与策略细节见 [persistence.project-directories](./project-directories.md)。

## 数据模型

- `ProjectTable`（表 `project`）：主键 `id`、`worktree`（`absoluteColumn`，存 canonical 目录）、`vcs`、`name`、`icon_url`/`icon_url_override`/`icon_color`、`time_created`/`time_updated`/`time_active`/`time_archived`、`sandboxes`（`absoluteArrayColumn`）与 JSON `commands` [E: packages/core/src/project/sql.ts:12]。`visibleProject` 过滤掉 `scratch-%` 前缀的临时项目 [E: packages/core/src/project/sql.ts:32]。
- `Project.Resolved` 区分两个路径：`directory` 是当前 checkout 根目录，`canonical` 是该仓库主目录（数据库存的 `project.worktree` 可能是另一份克隆） [E: packages/core/src/project.ts:46]。
- `Project.Vcs` 为 `{ type: string, store: AbsolutePath }`，其中 `store` 在 Git 下是 `commonDirectory`、在 Mercurial 下是 `.hg` [E: packages/core/src/project/schema.ts:21] [E: packages/core/src/project.ts:588] [E: packages/core/src/project.ts:766]。
- `Location.Service` 在构建时仅当 `workspaceID !== undefined` 或本地路径确为目录时才允许 `persist = true`，防止为随后会被 `FileSystem.node` 拒绝的不存在本地路径提前建档或取消归档 [E: packages/core/src/location.ts:28]。

## Project 解析与身份控制流

### 1. 远端解析（`local = false`）

1. 当 `host.available` 为假或 `options.local === false` 时走远端分支；有 `workspaceID` 时先调用 `remoteResolve` [E: packages/core/src/project.ts:772]。
2. 若远端工作区未连接（`!connector.connected`），绝不唤醒冷工作区，转而查询 `session_v2` 表中该 `(workspaceID, directory)` 最近使用的非目录级 `project_id` 作为记忆结果（`rememberedRemote`） [E: packages/core/src/project.ts:706]。
3. 已连接时通过 `remoteCache`（容量 512，成功 TTL 5 分钟、失败 TTL 30 秒、`cold` TTL 0）执行 `git rev-parse --show-toplevel`、`git remote get-url origin` 及（无 origin 时）`git rev-list --max-parents=0 HEAD`；单次命令超时 5 秒、输出上限 64KB [E: packages/core/src/project.ts:75] [E: packages/core/src/project.ts:627]。
4. 远端发现拿到真实 `project.id` 后，`persist` 会把该工作区路径前缀下仍挂在旧目录 ID 或 `ID.global` 上的 `session_v2` 行迁移到新 `project_id` 并重算相对 `path`，再归档已无会话引用的旧无 VCS 项目 [E: packages/core/src/project.ts:241]。

### 2. 本地解析（`local = true`）

1. 先经 `fs.resolve(input)`；若位于 `<global.data>/scratch/<uuid-v4>` 则直接返回 `scratch-<uuid>` 项目 [E: packages/core/src/project.ts:801]。
2. 用 `fs.up({ targets: [".git", ".hg"], mode: "first" })` 向上查找 VCS 标记 [E: packages/core/src/project.ts:808]。
3. **Git 分支**：以 `${dotGit}\0${fingerprint}` 为键查 `gitCache`（容量 512）；指纹不变则不 spawn git。`gitDiscover` 依次读取 `commonDirectory/opencode` 缓存 ID、`origin` 归一化 URL 哈希（`git-remote:${normalized}`，对 `github.com`/`gitlab.com`/`bitbucket.org`/Azure DevOps 等 host 忽略大小写）、以及无 origin 或无用户名 SCP 时的首个根提交哈希，按 `origin.id ?? cachedID ?? root ?? directoryID(resolvedCanonical)` 选择 ID [E: packages/core/src/project.ts:80] [E: packages/core/src/project.ts:547] [E: packages/core/src/project.ts:812]。失败的结果标记 `cacheable: false` 并在查找后立刻从缓存驱逐 [E: packages/core/src/project.ts:816]。
4. **Mercurial 分支**：读取 `.hg/opencode` 缓存 ID 或执行 `hg log -r "roots(all())" -T "{node}\n"` 取首个根 changeset，失败则回退 `directoryID` [E: packages/core/src/project.ts:743]。
5. 无 VCS 标记时返回 `directoryID(directory)`（`Hash.fast("directory:${directory}")`）[E: packages/core/src/project.ts:212] [E: packages/core/src/project.ts:832]。

### 3. 本地持久化、图标刷新与 `worktree.resolved`

1. `upsertProject` 插入或仅在 `vcs` 发生变化时更新 `project.vcs`；若存在 `legacy` 行且新项目不存在则继承其元数据与时间戳 [E: packages/core/src/project/sql.ts:52] [E: packages/core/src/project.ts:307]。
2. 已归档项目被重新解析时自动清空 `time_archived`（保持 `time_updated` 不变）并发布 `project.updated`；若现有 `canonical` 目录已消失则替换为本次新克隆的 `canonical` [E: packages/core/src/project.ts:336]。
3. 后台 fork `ProjectIcon.refresh`，先探测 `project.worktree`（避免多工作树并发 ping-pong 覆盖 `icon_url`），缺失时再探测当前 `directory` [E: packages/core/src/project.ts:357] [E: packages/core/src/project/icon.ts:198]。
4. 对有 VCS 的项目，为 `canonical` 及当前不同路径的 linked `directory` 检查 `worktree` 表：缺行时收集同目录前缀下已无 VCS 标记的历史目录项目 ID，通过 `bus.publish(Worktree.Event.Resolved, ..., { commit })` 原子写入 `worktree` 行并迁移旧 `snapshot` 目录；`announcing` 内存集合防止并发 resolve 重复发布 [E: packages/core/src/project.ts:367]。
5. `Project.activate` 对非 `scratch-` 项目按 `ACTIVATE_INTERVAL`（60,000ms）节流更新 `time_active`（不改动 `time_updated`），可选 `forkIn` 异步落库 [E: packages/core/src/project.ts:73] [E: packages/core/src/project.ts:514]。
6. `Project.sweepNode` 在本地宿主上每小时执行 `project.sweep()`：仅扫描超过 1 小时未更新且未活跃的未归档非全局项目；若 `canonical` 与已知工作树均不可见（I/O 错误视作存在以防误归档）则归档，若只剩另一个无 `strategy` 的主克隆则把 `worktree` 切过去；同时启动一次 `ProjectIcon.refreshStale`（由 `KV` 键 `project.icon.discovery_version` 控制版本 `DISCOVERY_VERSION = 2`）[E: packages/core/src/project.ts:840] [E: packages/core/src/project.ts:908] [E: packages/core/src/project/icon.ts:14] [E: packages/core/src/project/icon.ts:223]。

## Instance 与 LocationServiceMap 控制流

1. `Instance.graph` 是 `LayerNode.group(nodes)` 定义的 Location 服务图（包含 `App`、`Location`、`LocationLifecycle`、`Environment`、`Config`、`Flag`、`Agent`、`Provider`、`Model`、`Plugin`、`FileSystem`、`Shell`、`Mcp`、`Permission`、`Tool`、`Session*`、`Vcs`、`LocationWatcher` 等） [E: packages/core/src/instance.ts:69]。
2. `buildLocationServiceMap` 维护独立的 `globalScope`（先 fork、最后关闭），把 Stage-1 全局服务推迟到首次 Location 或私有实例启动时才构建，使从不打开 Location 的宿主跳过这些全局服务 [E: packages/core/src/location-services.ts:54] [E: packages/core/src/location-services.ts:273]。
3. Stage-1 构建期间记录 `buildingFiber`：同一 Fiber 同步重入 `get`/`contextEffect` 会立刻 `die`，防止死锁；并发或后台 Fiber 则等待共享 `Deferred` [E: packages/core/src/location-services.ts:67]。
4. `LayerMap` 以 `{ ref: canonical(ref), instance }` 为键、`idleTimeToLive: Duration.infinity` 长期保留健康图；`LocationServiceMap.canonical` 在 Windows 非 `/` 开头路径用 `path.win32`、其余（含远程 POSIX 路径）用 `path.posix` 规范化并去掉多余尾斜杠 [E: packages/core/src/location-services.ts:171] [E: packages/core/src/location-service-map.ts:74]。
5. 启动失败时在 `owner` 作用域异步调用 `inner.invalidate(key)` 清除失败缓存条目，并保护不被已失效旧构建误删替换者 [E: packages/core/src/location-services.ts:145]。
6. `invalidate` / `reload` 先摘除路由键再调 `LocationLifecycle.shutdown`；若仍有借用者持有旧图，会在 `held.scope` 上挂 30 秒定时器记录 `"location still held after shutdown"` warning [E: packages/core/src/location-services.ts:29] [E: packages/core/src/location-services.ts:190]。宿主关闭时会并发关闭 `live` 集合中的全部作用域（含已脱离路由但尚在排空的实例） [E: packages/core/src/location-services.ts:175]。
7. `instances(build)` 允许子系统为同一 Location 注册带 `(owner, key)` 隔离的私有实例，与默认实例共享 Stage-1 全局和失效/关闭生命周期 [E: packages/core/src/location-services.ts:252]。
8. `Instance.layer(ref, { discovery: false })` 会前置注入 `vanillaReplacements`（关闭 `Config` 与 `InstructionDiscovery` 的项目/全局扫描），但保留调用方显式替换与 `Location`/`InstancePlugins` 绑定在最后覆盖 [E: packages/core/src/instance.ts:176]。

## Gotchas

- `Project.root()` 是纯文件系统探测函数（仅查 `.git`/`.hg`），专门供权限检查使用，绝不 spawn VCS 命令 [E: packages/core/src/project.ts:56]。
- Mercurial 分支目前只读取缓存 ID 或根 changeset，注释说明远端 URL 派生的 ID 尚未实现 [E: packages/core/src/project.ts:748]。
- `LocationServiceMap.Service` 的 Service Tag 字符串在源码中仍写作 `"@opencode/example/LocationServiceMap"` [E: packages/core/src/location-service-map.ts:48]。
- `Instance.layer` 把 `FileSystem.DirectoryNotFoundError` 当作可预期类型化错误透传，其余所有 Location 启动失败都会转换为 defect [E: packages/core/src/instance.ts:198]。

## Sources

- `packages/core/src/project.ts`
- `packages/core/src/project/schema.ts`
- `packages/core/src/project/sql.ts`
- `packages/core/src/project/icon.ts`
- `packages/core/src/instance.ts`
- `packages/core/src/instance/service.ts`
- `packages/core/src/location.ts`
- `packages/core/src/location-service-map.ts`
- `packages/core/src/location-services.ts`

## 相关

- [persistence.project-directories](./project-directories.md)
- [session-v2.location-wiring](../session-v2/location-wiring.md)
- [execution.worktree](../execution/worktree.md)
- [execution.git](../execution/git.md)
- [persistence.database](./database.md)
- [persistence.eventing](./eventing.md)
- [persistence.filesystem-search](./filesystem-search.md)
- [execution.machines-environments](../execution/machines-environments.md)
