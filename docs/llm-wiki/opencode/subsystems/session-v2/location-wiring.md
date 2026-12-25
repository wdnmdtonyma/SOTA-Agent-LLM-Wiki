---
id: session-v2.location-wiring
title: Location 服务图装配、生命周期与空闲回收
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/location.ts
  - packages/core/src/location-services.ts
  - packages/core/src/location-service-map.ts
  - packages/core/src/location-lifecycle.ts
  - packages/core/src/location-activity.ts
  - packages/core/src/session/environment.ts
  - packages/core/src/instance.ts
  - packages/core/src/instance/service.ts
  - packages/core/src/session/interaction-settlement.ts
symbols:
  - Location
  - Location.Service
  - Location.boundNode
  - Location.dependencies
  - Instance
  - Instance.Service
  - Instance.graph
  - Instance.globals
  - Instance.layer
  - LocationServiceMap
  - LocationServiceMap.Service
  - LocationServiceMap.key
  - LocationServiceMap.equal
  - LocationServiceMap.canonical
  - LocationServiceMap.settle
  - buildLocationServiceMap
  - selector
  - LocationLifecycle
  - LocationLifecycle.Service
  - LocationActivity
  - LocationActivity.Service
  - LocationActivity.layer
  - SessionEnvironment
  - SessionEnvironment.Service
  - InteractionSettlement
  - InteractionSettlement.settle
related:
  - spine.v2-coordinator
  - persistence.project-instance-location
  - persistence.project-directories
  - integrations.integration-v2
  - integrations.question
  - execution.permissions-v2
  - session-v2.search-revert-transfer
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 通过 `Location`、`Instance`、`LocationServiceMap`、`LocationLifecycle`、`LocationActivity` 与 `SessionEnvironment` 将每个规范化目录/workspace 装配为独立的 `LayerNode` 服务图，并实现两阶段全局构建、私有实例隔离、移动/关闭交互清理与 60 分钟空闲回收。

## 能回答的问题

- `buildLocationServiceMap` 如何在首次打开 Location 时懒加载并单次构建 Stage-1 全局依赖？
- 什么是 Location 的 default instance 与 `instances()` 注册的 private instance？
- `LocationLifecycle` 在会话移走（`session.moved`）或 Location 关闭时怎样清理表单、权限与 RPC？
- `LocationActivity` 依据什么条件判定一个 Location 空闲可回收，又在什么情况下跳过驱逐？
- `SessionEnvironment` 保存什么状态，为什么是 Global-scoped？

## 职责边界

- `Location`（`@opencode/Location`）：描述已解析的 `directory`、`workspaceID`、`project` 与可选 `vcs`；`boundNode(ref)` 在 `host.available` 且目录存在（或为远端 workspace）时才持久化项目行。[E: packages/core/src/location.ts:17] [E: packages/core/src/location.ts:31] [E: packages/core/src/location.ts:45]
- `Instance`（`instance.ts` / `instance/service.ts`）：定义完整的 Location-scoped `graph`（涵盖 Config、Agent、Provider、Model、ModelResolver、Plugin、MCP、Tool、Permission、Form、Snapshot、SessionRunnerLLM、CodeModeRepl、BlobStore、Vcs、LocationWatcher 等）以及 `Service.provide(session)` 选择器接口。[E: packages/core/src/instance.ts:69] [E: packages/core/src/instance.ts:137] [E: packages/core/src/instance/service.ts:11]
- `LocationServiceMap`（Global `@opencode/example/LocationServiceMap`）与 `buildLocationServiceMap`：以 `{ ref, instance }` 为键在 `LayerMap`（`idleTimeToLive: Duration.infinity`）中缓存 healthy 图，提供 `get`、`contextEffect`、`contextEffectOption`、`cachedContexts`、`invalidate`、`reload`、`keys`、`has`、`instances` 与 `onBoot`。[E: packages/core/src/location-service-map.ts:48] [E: packages/core/src/location-services.ts:171] [E: packages/core/src/location-services.ts:223]
- `LocationLifecycle`（Location-scoped `@opencode/LocationLifecycle`）：在启动时激活项目、监听本 Location 的持久化会话事件续活项目、响应 `SessionEvent.Moved` 清理遗留表单/权限，并提供幂等 `shutdown` 与连接级 `retain` 引用计数。[E: packages/core/src/location-lifecycle.ts:21] [E: packages/core/src/location-lifecycle.ts:45] [E: packages/core/src/location-lifecycle.ts:59] [E: packages/core/src/location-lifecycle.ts:69]
- `LocationActivity`（Global-scoped `@opencode/LocationActivity`）：周期性扫描空闲 Location 并调用 `locations.invalidate(ref)` 回收资源，替代了旧的 `LayerMap` 自动 TTL 驱逐。[E: packages/core/src/location-activity.ts:18] [E: packages/core/src/location-activity.ts:30] [E: packages/core/src/location-activity.ts:133]
- `SessionEnvironment`（Global-scoped `@opencode/SessionEnvironment`）：内存 `Map<SessionSchema.ID, Variables>`，按会话保存环境变量覆写（浅拷贝），不跨进程持久化。[E: packages/core/src/session/environment.ts:15] [E: packages/core/src/session/environment.ts:18]

## 数据模型与规范化键

| 结构/函数 | 位置 | 行为 |
|---|---|---|
| `LocationServiceMap.canonical(ref)` | `location-service-map.ts:78` | Windows 下非 `/` 开头路径用 `path.win32`，其余（含远端 POSIX workspace）用 `path.posix` 规范化并去掉尾部分隔符 |
| `LocationServiceMap.key(ref)` | `location-service-map.ts:67` | `${normalized.directory}\0${normalized.workspaceID ?? ""}` |
| `LocationServiceMap.Key` | `location-services.ts:34` | `{ ref: Location.Ref, instance: { owner: number; key: string } \| undefined }`，区分默认与私有实例 |
| `Instance.Options` | `instance.ts:140` | `plugins`、`discovery?: boolean`（`false` 关闭启动期项目/全局配置与 `AGENTS.md` 扫描，读文件时的懒发现仍保留）、`replacements`、`host` |
| `HELD_WARNING_AFTER` | `location-services.ts:29` | `"30 seconds"`，失效后仍有借用方持有该图时打告警日志 |

## 控制流

### 1. 两阶段启动与 `LayerMap` 缓存（`buildLocationServiceMap`）

1. 在宿主 `owner` scope 中首先 fork `globalScope`，确保所有默认/私有实例先关闭、Stage-1 全局服务最后关闭；使用动态 `lazy(() => import("./instance.js"))` 延迟加载 `instance.ts`。[E: packages/core/src/location-services.ts:31] [E: packages/core/src/location-services.ts:54]
2. **Stage 1（`host`）**：首次请求任意 Location 或私有实例时触发，在 `globalScope` 中构建 `globals(stage1)`（复用传入 `memoMap`），通过 `Deferred` 共享给并发等待者；若 Stage-1 构建 fiber 自身同步重入启动 Location，直接 `Effect.die` 防死锁。[E: packages/core/src/location-services.ts:67] [E: packages/core/src/location-services.ts:70] [E: packages/core/src/location-services.ts:273]
3. **Stage 2（`boot`）**：通过 `LayerNode.compileChild(graph, { host, replacements })` 构建默认实例，或通过 `privateBuilds[owner]` 构建共享同一 Location 生命周期的私有实例；仅 `FileSystem.DirectoryNotFoundError` 作为 typed error 抛出，其余启动失败均转成 defect。[E: packages/core/src/location-services.ts:109] [E: packages/core/src/instance.ts:138] [E: packages/core/src/instance.ts:194]
4. `LayerMap` 设 `idleTimeToLive: Duration.infinity` 长期保留健康图，但构建失败时 `onExit` 会立即在 `owner` 上 fork 清理并 `invalidate(key)`，避免失败状态被缓存（且不误驱逐已被替换的新构建）。[E: packages/core/src/location-services.ts:145] [E: packages/core/src/location-services.ts:158] [E: packages/core/src/location-services.ts:171]
5. `evict(key)` 先从 `builds` 摘除并调 `inner.invalidate(key)` 切断新路由，再运行 `build?.close`（即 `LocationLifecycle.shutdown`），若仍有借用方则在该条目 scope 内启动 30 秒告警定时器。[E: packages/core/src/location-services.ts:187] [E: packages/core/src/location-services.ts:203]
6. 宿主关闭时并发关闭 `live` 中全部活跃条目 scope（含失效后仍被借用或尚未完成的构建），早于 `RcMap` 默认的串行关闭；`Instance.layer` 的 finalizer 还会调用 `CodeModeRepl.Service.forgetLocation(ref)`。[E: packages/core/src/location-services.ts:176] [E: packages/core/src/instance.ts:212]

### 2. 生命周期与交互清理（`LocationLifecycle` / `InteractionSettlement`）

1. 启动时立即执行 `project.activate(location.project.id)`；订阅 `bus.listen`，当收到属于本 Location 的 `SessionEvent.Durable` 事件时在当前 `scope` 内异步 fork 续活项目，不阻塞事件发布路径。[E: packages/core/src/location-lifecycle.ts:45] [E: packages/core/src/location-lifecycle.ts:46] [E: packages/core/src/location-lifecycle.ts:51]
2. 订阅 `SessionEvent.Moved`：当目标 Location 不等于 `self`（意味着会话从此 Location 迁走）时，调用 `InteractionSettlement.settle` 取消所有待办 `forms` 并以 `"reject"` 回复待办 `permission` 请求，避免迁走后新路由无法结算旧内存状态。[E: packages/core/src/location-lifecycle.ts:59] [E: packages/core/src/location-lifecycle.ts:62] [E: packages/core/src/session/interaction-settlement.ts:13]
3. `shutdown` 以 `Effect.uninterruptible` 实现幂等单次关闭：依次关闭 `permission`、`forms`、`rpc`，发布 `LocationEvent.Shutdown`，并在 `ensuring` 中完成 `done` Deferred，供长生命周期持有方通过 `awaitShutdown` 及时释放图引用。[E: packages/core/src/location-lifecycle.ts:69] [E: packages/core/src/location-lifecycle.ts:73] [E: packages/core/src/location-lifecycle.ts:77]
4. `retain` 以 `acquireRelease` 增减 `retained` 计数，供打开的终端或客户端 MCP socket 阻止空闲驱逐。[E: packages/core/src/location-lifecycle.ts:83]

### 3. 空闲扫描与驱逐（`LocationActivity`）

1. 监听 `bus.listen` 中的持久化会话事件（仅针对已缓存 Location）与 `locations.onBoot`，更新 `entries` 中的 `touchedAt` 并向容量为 1 的 sliding queue `wake` 发送唤醒信号；没有缓存任何 Location 时，后台循环阻塞在 `Queue.take(wake)` 上不启动轮询定时器。[E: packages/core/src/location-activity.ts:84] [E: packages/core/src/location-activity.ts:90] [E: packages/core/src/location-activity.ts:145]
2. 默认 TTL `"60 minutes"`、默认扫描间隔 `"1 minute"`；`idleTimeout(ref)` 遍历该 Location 下**全部缓存实例**（默认与私有）的 `experimental.location_idle_timeout` 配置：任一实例设为 `false` 则永不驱逐，否则取最大值。[E: packages/core/src/location-activity.ts:30] [E: packages/core/src/location-activity.ts:41] [E: packages/core/src/location-activity.ts:58] [E: packages/core/src/location-activity.ts:149]
3. 驱逐前二次核验两个豁免条件，命中任一则续期 `touchedAt`：
   - **占用中（`occupied`）**：`execution.active` 或 `jobs.runningBackground` 归属会话（`subagent` 同时包含 `childSessionID` 与 `parentSessionID`）所在 Location。[E: packages/core/src/location-activity.ts:111] [E: packages/core/src/location-activity.ts:114]
   - **显式保留（`retained`）**：任一缓存实例的 `LocationLifecycle.isRetained()` 为 `true`。[E: packages/core/src/location-activity.ts:72] [E: packages/core/src/location-activity.ts:126]
4. 未豁免者删除记录并调用 `locations.invalidate(ref)`，同时驱逐默认与私有实例。[E: packages/core/src/location-activity.ts:133]

## 设计动机与权衡

- **关闭 `LayerMap` 内建 TTL、改用 `LocationActivity`**：因为提问等待、长工具调用与后台作业期间可能长期不产生新事件，内建 TTL 会误杀活跃目录，而外部 `LocationActivity` 可以综合 `execution.active`、`runningBackground`、终端/MCP `retain` 与配置项做精准判断。[E: packages/core/src/location-services.ts:171] [E: packages/core/src/location-activity.ts:111]
- **Stage-1 全局懒加载与隔离**：不打开任何 Location 的宿主进程可跳过 Location 专属全局依赖的启动成本；同时把 Stage-1 构建 fork 进 `globalScope`，避免单个 Location 请求被取消时中断共享全局初始化。[E: packages/core/src/location-services.ts:70]
- **故障隔离**：`cachedContexts` 逐 key 吞掉 `catchCause`，确保同 Location 下某个损坏的私有实例不会破坏空闲扫描或掩盖健康实例。[E: packages/core/src/location-services.ts:223] [E: packages/core/src/location-services.ts:231]

## gotcha

- `LocationServiceMap.Service` 的 Context tag 字符串依然是历史遗留的 `"@opencode/example/LocationServiceMap"`。[E: packages/core/src/location-service-map.ts:48]
- `Location.boundNode` 在本地路径不是目录时故意把 `persist` 设为 `false`，避免在 `FileSystem.node` 即将拒绝该路径之前误创建或取消归档 `Project` 行。[E: packages/core/src/location.ts:31]
- `LocationActivity.layer` 对默认 `cachedContexts` 与 `LocationLifecycle` 判断均基于 `locations.keys`；若某测试替身未实现可选的 `onBoot`，循环会退化为定时轮询。[E: packages/core/src/location-activity.ts:90]
- `Instance.layer` 中只有 `FileSystem.DirectoryNotFoundError` 会作为预期 error 返回，其余任何层启动错误都会 `Effect.die` 变为 defect。[E: packages/core/src/instance.ts:138]

## Sources

- `packages/core/src/location.ts`
- `packages/core/src/location-services.ts`
- `packages/core/src/location-service-map.ts`
- `packages/core/src/location-lifecycle.ts`
- `packages/core/src/location-activity.ts`
- `packages/core/src/session/environment.ts`
- `packages/core/src/instance.ts`
- `packages/core/src/instance/service.ts`
- `packages/core/src/session/interaction-settlement.ts`

## 相关

- [V2 Coordinator 脊柱](../../spine/v2-coordinator.md)
- [Project / Instance / Location 持久化](../persistence/project-instance-location.md)
- [项目目录管理](../persistence/project-directories.md)
- [Integration V2](../integrations/integration-v2.md)
- [Question 交互](../integrations/question.md)
- [V2 权限引擎](../execution/permissions-v2.md)
- [搜索、回滚、移动与传输](./search-revert-transfer.md)
