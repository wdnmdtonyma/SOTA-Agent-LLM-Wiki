---
id: persistence.repository-cache
title: 远端仓库引用缓存（Repository / RepositoryCache / Reference）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/repository.ts
  - packages/core/src/repository-cache.ts
  - packages/core/src/reference.ts
  - packages/core/src/reference/instructions.ts
symbols:
  - Repository.parse
  - Repository.parseRemote
  - Repository.validateBranch
  - Repository.cachePath
  - Repository.cacheIdentity
  - Repository.same
  - RepositoryCache.Service
  - RepositoryCache.isError
  - RepositoryCache.validateBranch
  - Reference.Service
  - ReferenceInstructions.Service
related:
  - persistence.project-instance-location
  - persistence.database
  - execution.git
  - prompt.system-prompts
  - ref.env-vars
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `Repository`、`RepositoryCache.Service` 与 `Reference.Service` 协同把用户或配置声明的远端 Git 仓库（及本地参考目录）物化到 `global.repos` 下的跨进程共享跟踪检出，并通过 `ReferenceInstructions.Service` 向会话注入 `<available_references>` 提示块。

## 能回答的问题

- `Repository.parse` 接受哪些仓库引用格式，如何防御路径穿越、危险分支名与 `file://` 本地引用？
- `Repository.cachePath` 如何同时按 remote 与 branch 分桶，避免无分支刷新覆盖固定分支检出？
- `RepositoryCache.ensure` 的跨进程锁（`EffectFlock`）、防向上发现伪装、`daily` 节流与自愈 hard-reset 流程是什么？
- `Reference.Service` 何时启动小时级轮询，为什么轮询间隔是 1 小时而缓存刷新间隔是 1 天？
- `ReferenceInstructions.Service` 在增删改参考目录时如何生成增量指导文本？

## 职责边界

- `packages/core/src/repository.ts` 是无 I/O 的纯解析与路径规范化模块，定义 `RemoteReference`、`FileReference` 和错误类型 [E: packages/core/src/repository.ts:14]。
- `packages/core/src/repository-cache.ts` 是全局服务（`@opencode/RepositoryCache`），依赖 `EffectFlock`、`FSUtil`、`Git`、`Global` 与 `KV`，负责物理克隆、校验复用、加锁与每日刷新节流 [E: packages/core/src/repository-cache.ts:103] [E: packages/core/src/repository-cache.ts:235]。
- `packages/core/src/reference.ts` 是 Location 级服务（`@opencode/Reference`），以 `State.create` 保存当前位置的 `local`/`git` 参考源集合，后台异步物化 Git 引用 [E: packages/core/src/reference.ts:38] [E: packages/core/src/reference.ts:109]。
- `packages/core/src/reference/instructions.ts` 将带 `description` 的参考目录渲染为 `Instructions` 条目 `core/reference-guidance` [E: packages/core/src/reference/instructions.ts:57]。

## 缓存标识与安全校验（`Repository`）

1. `normalizeInput` 去掉前后空白、`git+` 前缀、`#...` 片段与尾部斜杠 [E: packages/core/src/repository.ts:128]。
2. `parse` 支持四类输入：`github:owner/repo`、SCP 风格（`[user@]host:path`）、直接路径（含 `.`/`:`/`localhost` 的 `host/segments...` 或两段式 GitHub 简写）以及完整 URL（含 `file:`，其余解析为 `RemoteReference`） [E: packages/core/src/repository.ts:46]。
3. `parseRemote` 拒绝无法解析的输入（`RepositoryInvalidReferenceError`）与 `file:` 本地引用（`RepositoryUnsupportedLocalRepositoryError`） [E: packages/core/src/repository.ts:77]。
4. `safeHost` 与 `safeSegment` 禁止空值、`-` 开头、`.`/`..`、段内 `:` 及空白/斜杠，并将 host 按 `:` 拆分后逐段作为目录名 [E: packages/core/src/repository.ts:148]。
5. `validateBranch` 仅允许 `/^[A-Za-z0-9/_.-]+$/`，禁止 `-` 开头与 `..` [E: packages/core/src/repository.ts:94]。
6. `githubRemote` 读取 `OPENCODE_REPO_CLONE_GITHUB_BASE_URL` 环境变量覆盖默认的 `https://github.com/`（供测试/镜像重定向） [E: packages/core/src/repository.ts:164]。
7. `cachePath(root, reference, branch?)` 拼出 `<root>/<host parts>/<segments>`，若指定 `branch` 则追加 `@${encodeURIComponent(branch)}`（对含 `/` 的分支名做百分号编码） [E: packages/core/src/repository.ts:115]。`cacheIdentity` 与 `same` 仅基于 `${host}/${path}` 比较 [E: packages/core/src/repository.ts:120]。

## `RepositoryCache.ensure` 控制流

1. 若传入 `branch`，先执行 `validateBranch`，失败即抛 `RepositoryCacheInvalidBranchError` [E: packages/core/src/repository-cache.ts:126]。
2. 计算 `localPath = Repository.cachePath(global.repos, input.reference, input.branch)`，并使用同一个键 `repository-cache:${localPath}` 作为 `EffectFlock` 文件锁键和 `KV` 刷新记录键 [E: packages/core/src/repository-cache.ts:129]。
3. 锁内确保父目录存在，然后调用 `git.repo.discover(localPath)` 与 `git.remote.get(existing)` [E: packages/core/src/repository-cache.ts:134]。
4. **防止向上发现伪装**：`git.repo.discover` 会向上遍历父目录；因此只有当 `existing.worktree === fs.resolve(localPath)` 且 `origin` 与 `cloneTarget` 满足 `Repository.same` 时才判定 `reuse = true`。若不可复用但目录已存在，则递归删除旧目录 [E: packages/core/src/repository-cache.ts:134]。
5. 读取 `KV` 中 `{ attemptedAt }`：当 `refresh === "daily"` 时，仅在无记录或距上次尝试已满 24 小时（`Duration.days(1)`）时触发刷新；`refresh: true` 强制刷新 [E: packages/core/src/repository-cache.ts:20] [E: packages/core/src/repository-cache.ts:160]。
6. 若 `status !== "cached"`，在**发起网络操作之前**先写入 `kv.set(key, { attemptedAt: now })`，确保克隆或拉取失败也遵循相同的刷新节流窗口，不会在断网时反复锤击远端 [E: packages/core/src/repository-cache.ts:165]。
7. **`cloned` 分支**：调用 `git.repo.clone({ remote, directory: localPath, branch })`，失败映射为 `CloneFailedError` [E: packages/core/src/repository-cache.ts:158]。
8. **`refreshed` 分支**：执行 `fetchRemotes`，指定分支时额外 `fetchBranch`；随后先检出目标跟踪分支（指定分支或 `defaultRemoteBranch`）实现自愈，再 `resetHard` 到 `origin/${target}`（或 `HEAD`） [E: packages/core/src/repository-cache.ts:181]。
9. 最后重新 `discover` 读取并返回 `{ repository, host, remote, localPath, status, head, branch }` [E: packages/core/src/repository-cache.ts:204]。所有非 `RepositoryCache` 领域错误统一包进 `LockFailedError` [E: packages/core/src/repository-cache.ts:216]。

## `Reference` 集成与指令注入

- `Reference.Service` 暴露 `transform`、`reload` 与 `list()`。`list()` 对 `local` 源直接返回其 `path`；对 `git` 源通过 `Repository.parse` 与 `validateBranch` 计算预期的 `Repository.cachePath(global.repos, repository, source.branch)`（非法配置静默跳过） [E: packages/core/src/reference.ts:51]。
- `State.changes(list, ...)` 在列表投影变化时同步启停后台轮询（`syncPolling`）、异步 fork `refresh()`（并发度 4、`refresh: "daily"`、单条失败仅记 warning 不中断其它条目）并发布 `Reference.Event.Updated` [E: packages/core/src/reference.ts:76] [E: packages/core/src/reference.ts:116]。
- 存在任意 `git` 参考源时，`syncPolling` 以 `pollingLock` 串行化维护一个每小时触发一次 `refresh()` 的 `FiberHandle`；因为共享缓存本身按天节流，1 小时轮询只是让长时间存活且跨天的会话最终触发每日刷新，而不会每小时访问远端 [E: packages/core/src/reference.ts:92]。
- `ReferenceInstructions.load()` 仅筛选出 `description !== undefined` 的条目并按 `name` 排序，使用 `Instructions.listUpdate` 在 `<available_references>` 初始渲染、新增、变更与移除时产出最小化增量提示 [E: packages/core/src/reference/instructions.ts:14] [E: packages/core/src/reference/instructions.ts:57]。

## 错误类型与权衡

- `RepositoryCache.Error` 为 7 个 `Schema.TaggedError` 的联合：`InvalidBranchError`、`CloneFailedError`、`FetchFailedError`、`CheckoutFailedError`、`ResetFailedError`、`LockFailedError`、`CacheOperationError` [E: packages/core/src/repository-cache.ts:81]。
- 缓存语义显式选择“最新覆盖”（newest wins）：`refresh` 直接执行 `resetHard`，因此并发读者可能看到检出目录内容在下方切换，而不引入多版本快照目录开销 [E: packages/core/src/repository-cache.ts:206]。
- `Reference.list()` 只计算缓存目标路径而不会阻塞等待 clone/fetch 完成，因此引用就绪与否独立于列表读取；消费方在后台物化完成前读取该路径可能遇到尚不存在的目录 [I]。

## Sources

- `packages/core/src/repository.ts`
- `packages/core/src/repository-cache.ts`
- `packages/core/src/reference.ts`
- `packages/core/src/reference/instructions.ts`

## 相关

- [persistence.project-instance-location](./project-instance-location.md)
- [persistence.database](./database.md)
- [execution.git](../execution/git.md)
- [prompt.system-prompts](../../surface/prompts/system-prompts.md)
- [ref.env-vars](../../reference/env-vars.md)
