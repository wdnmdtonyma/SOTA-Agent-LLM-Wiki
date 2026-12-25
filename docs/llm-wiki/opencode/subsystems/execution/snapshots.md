---
id: execution.snapshots
title: 文件系统快照、回滚与轮次 Diff
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/snapshot.ts
  - packages/core/src/session/revert.ts
  - packages/core/src/session/diff.ts
symbols:
  - Snapshot.Service
  - Snapshot.ID
  - Snapshot.Error
  - Snapshot.noopLayer
  - SessionRevert.stage
  - SessionRevert.clear
  - SessionRevert.commit
  - SessionDiff.turn
  - SessionDiff.TurnRangeError
related:
  - execution.git
  - session-v2.search-revert-transfer
  - spine.v2-event-sourcing
  - persistence.database
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `Snapshot.Service` 为本地 Git 仓库维护一个与用户 `.git` 完全隔离的内容寻址对象库，在每步前后捕获文件树快照；`SessionRevert` 与 `SessionDiff.turn` 基于这些树 ID 实现会话级回滚暂存/恢复以及按轮次（turn）区间计算文件变更 diff。

## 能回答的问题

- 为什么快照存储放在 `<global.data>/snapshot/<projectID>/<hash(worktree)>`，以及在什么情况下快照会被自动关闭？
- `Snapshot.capture`、`files`、`diff` 和 `restore` 如何协同源仓库的 `.gitignore` 规则？
- `SessionRevert.stage`、`clear` 与 `commit` 如何在不丢失“撤销回滚前现场”的情况下反复调整回滚边界？
- `SessionDiff.turn` 如何划分 turn 边界（有无 `idle` marker 两种情况），为什么跨 Location 切换的区间会被拒绝？

## 职责边界

- `Snapshot.Service`（Location 级）是无会话语义的快照原语：在非本地环境（`!environment.local`）下直接退化为 `noop`；仅对 `location.vcs?.type === "git"` 且未通过 `State` 配置禁用时激活 [E: packages/core/src/snapshot.ts:86] [E: packages/core/src/snapshot.ts:131]。
- 底层 Git 索引/树/对象打包操作全部委托给 `Git.Service`（详见 [Git 与 VCS 适配](./git.md)） [E: packages/core/src/snapshot.ts:89]。
- `SessionRevert` 与 `SessionDiff` 是会话层编排模块：前者读写 `SessionMessageTable` 并发布 `SessionEvent.RevertEvent.*` 事件，后者只读 SQLite `seq` 与 JSON 提取字段定位快照区间并调用目标 Location 的 `Snapshot.Service` [E: packages/core/src/session/revert.ts:65] [E: packages/core/src/session/diff.ts:53] [E: packages/core/src/session/diff.ts:98]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/snapshot.ts` | `Snapshot.Service`、仓库懒初始化、过宽目录防护、定期对象打包、`capture`/`files`/`diff`/`restore` |
| `packages/core/src/session/revert.ts` | `SessionRevert.stage`、`clear`、`commit` 与 `plan()` 回滚文件规划 |
| `packages/core/src/session/diff.ts` | `SessionDiff.turn` 与 `TurnRangeError` |

## 核心设计

### 1. 隔离快照仓库与安全防护（`snapshot.ts`）

- **路径与初始化**：通过 `Effect.cached` 在 Location 的 `lifetime` scope 中缓存初始化 fiber（`uninterruptible`），确保单个调用方取消等待不会污染共享初始化 [E: packages/core/src/snapshot.ts:102]。仓库目录为 `<global.data>/snapshot/<project.id>/<Hash.fast(realWorktree)>`，若不存在 `HEAD` 则调 `git.repo.create({ worktree, gitDirectory, seed: source })`（通过 alternates 复用源对象库并拷贝索引） [E: packages/core/src/snapshot.ts:107] [E: packages/core/src/snapshot.ts:112]。
- **真实路径作用域（`scope`）**：将 `worktree` 与 `location.directory` 都做 `realPath` 解析后校验包含关系，避免 symlink 或大小写差异造成 pathspec 失效 [E: packages/core/src/snapshot.ts:122]。
- **过宽目录拒绝（`tooBroad`）**：若 `location.directory` 是文件系统根目录、用户 `home` 目录，或包含 OpenCode 自身的 `global.data`，自动关闭快照并记 warn，防止把整个主目录或快照库自身递归拷贝进去 [E: packages/core/src/snapshot.ts:135] [E: packages/core/src/snapshot.ts:135]。
- **捕获上限与异步打包**：`capture()` 以 `maximumUntrackedFileBytes: 2 MiB` 调用 `git.tree.capture`，失败时仅 warn 并返回 `undefined`（best-effort）；每 10 分钟在 `lifetime` scope 异步触发一次 `git.objects.pack()`（内部带跨进程锁） [E: packages/core/src/snapshot.ts:154] [E: packages/core/src/snapshot.ts:164]。
- **忽略规则分离**：快照库本身会按捕获时的 `ignores` 源仓库过滤；`files()` 与 `diff()` 拿到变更路径后再通过 `git.index.ignored({ repository: source, paths })` 剔除当前源仓库已忽略的路径，而只有显式 `input.paths` 才作为 pathspec 传入 Git [E: packages/core/src/snapshot.ts:192] [E: packages/core/src/snapshot.ts:212]。
- **恢复边界检查**：`restore()` 在执行前通过 `FSUtil.contains(worktree, path.resolve(worktree, file))` 逐个拒绝越界路径；不存在于目标树中的文件会被删除，未列出的文件保持原样 [E: packages/core/src/snapshot.ts:231] [E: packages/core/src/snapshot.ts:231]。

### 2. 会话回滚暂存（`session/revert.ts`）

- **`plan()`**：验证 `messageID` 存在后，扫描 `seq > boundary.seq` 的全部 `assistant` 消息，取每个被修改文件**最早**出现的 `message.snapshot.start` 作为其回滚目标树 ID [E: packages/core/src/session/revert.ts:98] [E: packages/core/src/session/revert.ts:124]。
- **`stage()`**：
  1. 若 `files !== false`，保留既有 `session.revert.snapshot` 或现拍一张作为 `original`（代表回滚前的最新现场）。
  2. 先把此前已暂存回滚的文件恢复到 `original`，再用 `next` 覆盖新的回滚目标，一次性调用 `snapshot.restore({ files: restore })`——这使得用户反复拖动回滚点时不会丢失中间修改 [E: packages/core/src/session/revert.ts:43] [E: packages/core/src/session/revert.ts:47]。
  3. 仅针对 `next.keys()` 与新捕获快照做 `snapshot.diff`，发布 `SessionEvent.RevertEvent.Staged` [E: packages/core/src/session/revert.ts:54] [E: packages/core/src/session/revert.ts:65]。
  4. 提供 `beforeRestore` 回调，在校验完 `messageID` 后、动磁盘前供调用方执行检查或中断运行 [E: packages/core/src/session/revert.ts:41]。
- **`clear()`**：按 `session.revert.files` 全部恢复回 `session.revert.snapshot` 并发布 `RevertEvent.Cleared` [E: packages/core/src/session/revert.ts:73]。
- **`commit()`**：不触碰文件，直接发布 `RevertEvent.Committed` 固化消息边界 [E: packages/core/src/session/revert.ts:90]。

### 3. 轮次文件 Diff（`session/diff.ts`）

- **索引友好查询**：只选 `seq` 字段利用 `(session_id, type, seq)` 索引扫描 `user` 与 `idle` 边界，避免读取可能数 MB 的消息 JSON；对 `assistant` 仅用 `json_extract` 取 `$.snapshot.start`、`$.snapshot.end` 与 `$.time.completed` [E: packages/core/src/session/diff.ts:53] [E: packages/core/src/session/diff.ts:98]。
- **轮次边界算法**：
  - 现代会话（存在 `idle` marker）：`start` 为 `anchor` 之前最近一次 `idle` 之后的首条 `user` 消息（因此忙碌期间 steer 进来的消息同属一轮），`end` 为 `last` 之后的下一条 `idle` marker [E: packages/core/src/session/diff.ts:96] [E: packages/core/src/session/diff.ts:97]。
  - 历史会话（无 `idle` marker）：回退为 `[anchor, 下一条 user)` [E: packages/core/src/session/diff.ts:93]。
- **跨 Location 保护**：查询 `type = "location-switched"` 记录；若区间内存在 Location 切换则抛出 `TurnRangeError`，因为快照树存放在捕获它们的 Location 对应仓库中；否则按该轮次生效的 `location` 获取对应 `Snapshot.Service` 执行 `diff` [E: packages/core/src/session/diff.ts:121] [E: packages/core/src/session/diff.ts:133] [E: packages/core/src/session/diff.ts:140]。
- **运行中轮次**：仅当 `input.active && final.completed === null` 时才现拍快照并与首个 `start` 对比，其余情况严格使用记录的最后一个 `end` 快照 [E: packages/core/src/session/diff.ts:140]。默认 `context` 为 `PATCH_CONTEXT_LINES`（全文件上下文） [E: packages/core/src/session/diff.ts:146]。

## Gotchas

- `Snapshot.capture()` 在失败时吞掉错误返回 `undefined`，但 `files()`、`diff()` 和 `restore()` 会显式失败为 `Snapshot.Error` [E: packages/core/src/snapshot.ts:164] [E: packages/core/src/snapshot.ts:202]。
- `Snapshot.restore()` 在快照关闭时直接抛 `Snapshot.Error("Snapshots are disabled")`，而 `noopLayer`（非本地环境）则静默成功 [E: packages/core/src/snapshot.ts:73] [E: packages/core/src/snapshot.ts:243]。
- `SessionRevert.stage` 传入 `files: false` 时不会捕获或恢复任何文件，只暂存消息边界并清除 `snapshot` 字段 [E: packages/core/src/session/revert.ts:23] [E: packages/core/src/session/revert.ts:60]。

## Sources

- `packages/core/src/snapshot.ts`
- `packages/core/src/session/revert.ts`
- `packages/core/src/session/diff.ts`

## 相关

- [Git 与 VCS 适配](./git.md)
- [会话搜索、回滚与转移](../session-v2/search-revert-transfer.md)
- [事件溯源](../../spine/v2-event-sourcing.md)
- [数据库与迁移](../persistence/database.md)
