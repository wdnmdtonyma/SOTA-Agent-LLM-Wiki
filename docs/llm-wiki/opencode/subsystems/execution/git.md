---
id: execution.git
title: Git 与 VCS 适配
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/git.ts
  - packages/core/src/vcs.ts
  - packages/core/src/vcs/patch.ts
  - packages/core/src/plugin/vcs/git.ts
  - packages/core/src/plugin/vcs/hg.ts
symbols:
  - Git.Service
  - Git.Repository
  - Git.TreeID
  - Git.OperationError
  - Git.CommandError
  - Git.WorktreeError
  - Vcs.Service
  - Vcs.DiffError
  - Vcs.InitializeError
  - VcsPatch.PATCH_CONTEXT_LINES
  - VcsPatch.MAX_PATCH_BYTES
  - VcsPatch.MAX_TOTAL_PATCH_BYTES
  - VcsPatch.splitGitPatch
  - VcsPatch.chunksByFile
  - VcsGitPlugin.Plugin
  - VcsHgPlugin.Plugin
related:
  - execution.snapshots
  - execution.worktree
  - tool.file-diff
  - persistence.project-instance-location
  - plugin-api.v2-hooks
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 将底层 Git 原语与面向 UI/API 的 VCS 视图解耦：`Git.Service` 是全局无状态/索引锁保护的 Git 对象与工作树操作引擎（支撑快照、项目发现与 worktree），`Vcs.Service` 是 Location 级可插拔 VCS 注册表，默认通过 `opencode.vcs.git` 与 `opencode.vcs.hg` 两个内置插件提供 Git 与 Mercurial 适配。

## 能回答的问题

- `Git.tree.capture` 为什么使用临时硬链接索引、并行 `diff-files` / `ls-files` 以及独立 `opencode.gitconfig`？
- 快照树没有 ref，为什么不能直接跑 `git gc`，`Git.objects.pack` 如何安全压缩松散对象和小 pack？
- `Git.repo.fingerprint` 如何在零子进程开销下感知外部 `git init`、首个提交或 `git remote` 变更？
- `VcsGitPlugin` 与 `VcsHgPlugin` 在评审基准（`base`）、未跟踪文件（`untracked`）和补丁字节预算上有什么差异？
- 为什么 `VcsPatch.PATCH_CONTEXT_LINES` 取 `1_000_000` 而不是更大的整数？

## 职责边界

- `Git.Service`（全局节点）提供 `repo`（`discover` / `fingerprint` / `clone` / `create`）、`remote.get`、`history`、`sync`、`worktree`、`index.ignored`、`tree`（`capture` / `files` / `diff` / `restore`）与 `objects.pack` [E: packages/core/src/git.ts:104] [E: packages/core/src/git.ts:1458]。
- `Vcs.Service`（Location 级，`State.Transformable<VcsEditor>`）维护插件注册的 `VcsDefinition` 映射，按 `selection ?? vcs?.type` 选中 provider；在本地环境下监听 `FileSystem.Event.Changed`（Git 盯 `HEAD`，Hg 盯 `branch`），自动刷新并发出 `VcsEvent.BranchUpdated` [E: packages/core/src/vcs.ts:58] [E: packages/core/src/vcs.ts:95] [E: packages/core/src/vcs.ts:156]。
- `VcsGitPlugin` 与 `VcsHgPlugin` 均在 `!environment.local` 时直接跳过；若 `location.vcs` 已存在则只注册匹配自身类型的 provider，无 VCS 标记目录则两者都会注册以支持 `Vcs.initialize()` [E: packages/core/src/plugin/vcs/git.ts:32] [E: packages/core/src/plugin/vcs/hg.ts:30]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/git.ts` | `Git.Service` 全量 Git 原语、临时索引捕获、批量恢复、无剪枝打包与 worktree 操作 |
| `packages/core/src/vcs.ts` | `Vcs.Service` provider 注册表、Schema 校验包装、分支监听与 `initialize()` |
| `packages/core/src/vcs/patch.ts` | `VcsPatch` 常量与 `git diff` 输出切分/计数/引号路径解析工具 |
| `packages/core/src/plugin/vcs/git.ts` | `opencode.vcs.git` 插件：reflog 推断评审基准、批量 diff、未跟踪目录扫描与预算裁剪 |
| `packages/core/src/plugin/vcs/hg.ts` | `opencode.vcs.hg` 插件：`hg diff --git` 与合成 `?` / `!` 补丁 |

## 核心机制

### 1. `Git.Service`（`packages/core/src/git.ts`）

- **快照专用配置**：`repo.create()` 在临时兄弟目录完成 `git init` 后原子 `rename` 到位（并发竞态下输家采用赢家），写入并 `[include]` 独立文件 `opencode.gitconfig`：`autocrlf = false`、`longpaths = true`、`symlinks = true`、`fsmonitor = false`、`untrackedCache = true`、`splitIndex = false`、`feature.manyFiles = true`、`index.version = 4`、`index.threads = true` [E: packages/core/src/git.ts:24] [E: packages/core/src/git.ts:445] [E: packages/core/src/git.ts:474]。若传入 `seed`，写入 `objects/info/alternates` 指向源仓库公共对象库并拷贝索引（自动处理 split index 的 `sharedindex.*` 文件） [E: packages/core/src/git.ts:503] [E: packages/core/src/git.ts:671]。
- **零 spawn 指纹（`repo.fingerprint`）**：只通过 `stat` 与读取文件拼接 `gitdir`、`commondir`、`HEAD`、当前引用、packed/reftable refs、`config.worktree`、`opencode` 缓存文件及全局/XDG/系统 gitconfig 的 `(type, ino, size, mtime)`，供项目发现缓存失效判断 [E: packages/core/src/git.ts:243]。
- **无锁临时索引捕获（`tree.capture`）**：
  - 同一请求键的并发调用通过 `pendingCaptures` 合并到下一轮捕获，保证每个调用方都能看到其发起前的全部改动 [E: packages/core/src/git.ts:747]。
  - 每次捕获用 `withTemporaryIndex()` 将主索引硬链接（失败则保时间戳拷贝）到 `index.opencode-<ts>-<rand>`，完全绕开 `index.lock` 竞争与遗留锁文件；写完 `write-tree` 后原子 `rename` 覆盖主索引（Windows 上对共享冲突重试 3 次），启动时清理超过 1 小时的残留临时索引 [E: packages/core/src/git.ts:699] [E: packages/core/src/git.ts:938]。
  - 并行运行 `git diff-files --name-only -z` 与 `git ls-files --others --exclude-standard -z`（注释指出双进程快于单进程 `ls-files -m -o`），随后通过 `update-index --stdin -z`（避免 `git add` 二次方 pathspec 匹配）更新，并对已被替换为嵌入式仓库的 tracked 路径二次写入记录 gitlink；超过 `maximumUntrackedFileBytes` 的未跟踪文件被跳过并记录 `oversizedFiles` 指纹 [E: packages/core/src/git.ts:522] [E: packages/core/src/git.ts:551] [E: packages/core/src/git.ts:794]。
  - 若索引损坏且探针 `ls-files` 非零退出（按退出码判断而非本地化文案），自动从源索引重建后再试一次 [E: packages/core/src/git.ts:889] [E: packages/core/src/git.ts:899]。
  - Windows 上并发写入相同松散对象偶发非零退出，通过 `retryConcurrentObjectWrite` 重试至多 2 次（间隔 50ms） [E: packages/core/src/git.ts:429]。
- **批量恢复（`tree.restore`）**：当所有路径都是可打印 ASCII、无 `\`/`:`、无尾随点或空格且小写折叠后不存在父子包含或重名冲突时（`canBatchRestore`），按源 `TreeID` 分组，每棵树只跑一次 `ls-tree` + 一次 `checkout --pathspec-from-file=- --pathspec-file-nul`，先检出再并行删除缺失文件（并发 16）；否则退化为逐文件恢复 [E: packages/core/src/git.ts:1124] [E: packages/core/src/git.ts:1538]。
- **无剪枝打包（`objects.pack`）**：松散对象达 `looseObjectLimit = 2048` 或本地非 `.keep`/非 `.promisor` pack 达 `packCountLimit = 16` 时，持跨进程排他锁文件 `opencode-pack.lock`（1 小时过期），显式列出全部松散 OID（及合包时的旧 pack OID，直接解析 v2 `.idx` 或回退 `git show-index`）喂给 `pack-objects -q --non-empty`，校验新 `.idx` 完整包含所有对象后才在 `uninterruptible` 块中删除旧松散对象和旧 pack（先删 `.idx`） [E: packages/core/src/git.ts:51] [E: packages/core/src/git.ts:1194] [E: packages/core/src/git.ts:1307] [E: packages/core/src/git.ts:1357]。
- **参数预算切分**：`pathGroups()` 按 `argumentBudget`（Windows `24_000`，类 Unix `128 KiB`）把长 pathspec 数组切成多组并按字节序排列拼接 [E: packages/core/src/git.ts:50] [E: packages/core/src/git.ts:1573]。

### 2. `VcsPatch`（`packages/core/src/vcs/patch.ts`）

- `PATCH_CONTEXT_LINES = 1_000_000`：作为“全文件上下文”默认值；注释解释 Git 合并相邻 hunk 时会将该值翻倍，在 Windows 32 位 `long` 下从 `2^30` 起会溢出，故需远低于该阈值 [E: packages/core/src/vcs/patch.ts:8]。
- `MAX_PATCH_BYTES = 10_000_000`、`MAX_TOTAL_PATCH_BYTES = 10_000_000` [E: packages/core/src/vcs/patch.ts:9]。
- `splitGitPatch()` 按 `diff --git ` 切分并在 `truncated` 为真时丢弃最后一个不完整块；`chunksByFile()` 解码 Git 引号路径并合并同文件块 [E: packages/core/src/vcs/patch.ts:92] [E: packages/core/src/vcs/patch.ts:102]。

### 3. `VcsGitPlugin` 与 `VcsHgPlugin`

- **Git 评审基准（`VcsGit.base`）**：若当前分支无重命名记录，检查最多 256 条 reflog 寻找 `"branch: Created from <origin>"`，并校验创建提交同时是 `HEAD` 与目标分支祖先（`source: "reflog"`）；否则若当前分支即默认分支（顺序：主远端 `HEAD` → `init.defaultBranch` → `main` → `master`），返回 `{ source: "default" }`，其余情况抛出 `DiffError("Choose a review base")` [E: packages/core/src/plugin/vcs/git.ts:288] [E: packages/core/src/plugin/vcs/git.ts:330]。
- **Git 批量 diff 与未跟踪文件**：用户检出命令保留用户自己的行尾和 symlink 配置（仅注入 `--no-optional-locks -c core.fsmonitor=false -c core.longpaths=true -c core.quotepath=false`） [E: packages/core/src/plugin/vcs/git.ts:173]。对 ≥2 个符合条件（普通文件且 ≤`MAX_TOTAL_PATCH_BYTES / 2`）的未跟踪文件，`untrackedBatch()` 使用临时空索引执行 `add --intent-to-add`，仅用 3 个 Git 进程替代每文件 2 进程 [E: packages/core/src/plugin/vcs/git.ts:536] [E: packages/core/src/plugin/vcs/git.ts:556]。`untracked === "folders"` 模式下逐批扫描上限 `MAX_FOLDER_ENTRIES = 500`、`MAX_FOLDER_SCAN = 5_000`、`MAX_FOLDER_SCAN_MS = 1_000`，截断时末尾追加 `more: true` 目录项 [E: packages/core/src/plugin/vcs/git.ts:604] [E: packages/core/src/plugin/vcs/git.ts:649]。
- **Mercurial 适配（`VcsHgPlugin`）**：仅支持 `working` diff 及相对 `ancestor(., default)` 的分支评审 diff，显式拒绝 `committed` 模式与自定义 `base`；`branches()` 返回空数组 [E: packages/core/src/plugin/vcs/hg.ts:124] [E: packages/core/src/plugin/vcs/hg.ts:140]。由于 `hg diff --git` 不含未跟踪（`?`）与缺失（`!`）文件，`patchFor()` 分别通过读文件调 `addPatch()` 与 `hg cat -r` 调 `deletePatch()` 合成补丁 [E: packages/core/src/plugin/vcs/hg.ts:82]。

## Gotchas

- `Vcs.Service.diff()` 在拿到 provider 返回结果后仍会二次累加 `Buffer.byteLength(row.patch)`，超出 `MAX_TOTAL_PATCH_BYTES` 的后续文件统一替换为 `emptyPatch(row.file)` [E: packages/core/src/vcs.ts:258]。
- `Vcs.Service.refresh()` 若检测到发布 `VcsEvent.BranchUpdated` 期间分支又变了（如旧监听器触发嵌套更新），会循环重新广播直到与 `current.info.branch.current` 一致 [E: packages/core/src/vcs.ts:149]。
- `Vcs.initialize()` 会先校验目录存在且 `Project.root()` 找不到现有仓库标记（否则返回 `kind: "conflict"`），且在 `!environment.available` 时返回 `kind: "unsupported"` [E: packages/core/src/vcs.ts:180] [E: packages/core/src/vcs.ts:190]。

## Sources

- `packages/core/src/git.ts`
- `packages/core/src/vcs.ts`
- `packages/core/src/vcs/patch.ts`
- `packages/core/src/plugin/vcs/git.ts`
- `packages/core/src/plugin/vcs/hg.ts`

## 相关

- [文件系统快照、回滚与轮次 Diff](./snapshots.md)
- [Worktree 与 Workspace 生命周期](./worktree.md)
- [file-diff 工具](../../surface/tools/file-diff.md)
- [项目、实例与 Location](../persistence/project-instance-location.md)
- [Plugin Hooks（V2）](../../surface/plugin-api/v2-hooks.md)
