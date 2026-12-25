---
id: persistence.filesystem-search
title: 文件系统访问、搜索后端（fff / Ripgrep）与文件监听
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/filesystem.ts
  - packages/core/src/filesystem/search.ts
  - packages/core/src/filesystem/fff.ts
  - packages/core/src/filesystem/fff.bun.ts
  - packages/core/src/filesystem/fff.node.ts
  - packages/core/src/filesystem/fff.workerd.ts
  - packages/core/src/filesystem/protected.ts
  - packages/core/src/filesystem/watcher.ts
  - packages/core/src/filesystem/watcher-binding.ts
  - packages/core/src/filesystem/file-watch.ts
  - packages/core/src/filesystem/location-watcher.ts
  - packages/core/src/filesystem/location-watcher-policy.ts
  - packages/core/src/ripgrep.ts
  - packages/core/src/ripgrep/binary.ts
  - packages/core/src/ripgrep/release.ts
  - packages/core/src/ripgrep/bundled.ts
symbols:
  - FileSystem.Service
  - FileSystem.DirectoryNotFoundError
  - FileSystem.DirectoryAccessDeniedError
  - FileSystemSearch.Service
  - FileSystemSearch.makeFffLayer
  - Fff.available
  - Fff.create
  - Protected.isHome
  - Protected.names
  - Watcher.Service
  - Watcher.nativeLayer
  - FileWatch.Service
  - LocationWatcher.Service
  - LocationWatcherPolicy.Service
  - Ripgrep.Service
  - RipgrepBinary.Service
  - RipgrepBinary.verify
related:
  - tool.glob
  - tool.grep
  - tool.read
  - execution.file-access-mutation
  - execution.machines-environments
  - persistence.config-loading
  - persistence.eventing
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的文件系统与搜索子系统围绕 `Environment.Service` 抽象运行：`FileSystem.Service` 提供受控读取、列目录、查找与非受限写入；`FileSystemSearch.Service` 在本地非 Windows VCS 仓库优先使用 `fff`（`#fff`）否则退回 `Ripgrep` + `fuzzysort`；`Watcher.Service` 组合 `fs.watch` 与 `@parcel/watcher` 服务于配置监听、`LocationWatcher` 与全局 `FileWatch`。

## 能回答的问题

- `FileSystem.read`、`list`、`write`、`find` 在本地与远程环境下的路径边界和错误语义有什么不同？
- `FileSystemSearch.Service` 如何选择 `fff` 还是 `Ripgrep` + `fuzzysort`？为什么主目录（home）和非 VCS 目录不启用 `fff`？
- `RipgrepBinary.Service` 如何按系统 `rg` → `OPENCODE_RIPGREP_PATH` → 内置资源 → SHA-256 校验下载的顺序获取可执行文件？
- `Ripgrep.Service` 如何处理非 UTF-8 字节、超长行预览、隐藏文件与退出码 2（invalid glob/pattern）？
- `Watcher`、`LocationWatcher`、`LocationWatcherPolicy` 和全局 `FileWatch` 各自承担什么监听范围？

## 职责边界

- `FileSystem.Service`（`@opencode/FileSystem`）是 Location 级服务，底层全部经由 `Environment.Service` 操作文件与进程，因此在无执行面的环境中统一返回 `UnavailableError` [E: packages/core/src/filesystem.ts:144] [E: packages/core/src/filesystem.ts:172]。工具层的文本格式化与权限检查见 [tool.read](../../surface/tools/read.md)、[tool.glob](../../surface/tools/glob.md)、[tool.grep](../../surface/tools/grep.md) 与 [execution.file-access-mutation](../execution/file-access-mutation.md)。
- `Ripgrep.Service` 只产出原始结构化 `Entry`/`Match` 行，不含模型文本裁剪与权限逻辑 [E: packages/core/src/ripgrep.ts:125]。

## `FileSystem.Service` 控制流

- **启动探测**：当 `environment.local` 为真时，启动阶段执行 `fs.realPath(location.directory)` 并显式 `fs.access(real, { readable: true })`（Linux 下 `realpath` 在不可读目录仍会成功），失败分别映射为 `DirectoryNotFoundError` 或 `DirectoryAccessDeniedError`；远程环境跳过宿主 `realpath` 探测，将隔离留给远端边界 [E: packages/core/src/filesystem.ts:156]。
- **`read(input)`**：拒绝含 `\u0000` 的路径；用 `FSUtil.contains(location.directory, absolute, envPath)` 做词法包含检查，本地环境额外做 `realpath` 符号链接越界检查；先发起 `offset: 0, length: 0` 的零字节探测以取得 `size`/`mtime` 而不提前搬运文件体，返回惰性 `stream()` [E: packages/core/src/filesystem.ts:175]。
- **`list(input)`**：解析 `input.path ?? "."`（允许导航离开 cwd 而不激活新 Location），仅返回 `file` 与 `directory` 条目，目录在前且追加路径分隔符 [E: packages/core/src/filesystem.ts:197]。
- **`write(input)`**：刻意**不限制**在 `location.directory` 内，以便客户端将文件暂存至环境临时目录（如 `/tmp`）供工具引用 [E: packages/core/src/filesystem.ts:218]。
- **`find(input)`**：直接委托 `FileSystemSearch.Service` [E: packages/core/src/filesystem.ts:172]。

## 搜索后端选择（`FileSystemSearch`）

### 路由规则

`FileSystemSearch.layer` 按以下条件决定后端 [E: packages/core/src/filesystem/search.ts:232]：

1. `!environment.local` → 必须走 `ripgrepLayer`（`fff` 只能进程内索引服务器本机磁盘）。
2. `options.fff === false` 或未指定且 `process.platform === "win32"` 或 `!Fff.available()` → `ripgrepLayer`。
3. `location.vcs && !Protected.isHome(location.directory)` → `fffLayer`；非 VCS 目录或主目录退回 `ripgrepLayer`，避免递归索引聚合大树或个人敏感目录。

### `fff` 适配层（`#fff`）

- `packages/core/package.json` 的 `imports.#fff` 将 `bun` 映射到 `fff.bun.ts`（`@ff-labs/fff-bun`）、`node` 映射到 `fff.node.ts`（动态 `import("@ff-labs/fff-node")` 失败退化）、`workerd` 映射到 `fff.workerd.ts`（恒不可用） [E: packages/core/src/filesystem/fff.bun.ts:1] [E: packages/core/src/filesystem/fff.node.ts:1] [E: packages/core/src/filesystem/fff.workerd.ts:1]。
- `makeFffLayer` **懒创建**原生 picker（首次搜索才启动扫描/监听/Git 线程），在 `Effect.uninterruptible` 内原子登记到 `state` 并挂 finalizer 调用 `destroy()`；首次等待扫描完成最多 3 秒（`FFF_SCAN_WAIT`），启用 `aiMode: true`、`disableMmapCache: true`、`disableContentIndexing: true` [E: packages/core/src/filesystem/search.ts:128]。
- 按 `type` 分别调用 `fileSearch`/`directorySearch`/`mixedSearch`，按 `score` 降序、路径长度升序排序，目录补齐 `path.sep` [E: packages/core/src/filesystem/search.ts:183]。

### `Ripgrep` + `fuzzysort` 适配层（`ripgrepLayer`）

- 维护进程内 `{ files, directories }` 两张 `fuzzysort.prepare` 缓存 Map；刷新间隔 `REFRESH_INTERVAL = 10 seconds`（首次阻塞等待 `Deferred`，后续后台刷新不阻塞当前搜索） [E: packages/core/src/filesystem/search.ts:26] [E: packages/core/src/filesystem/search.ts:95]。
- 主目录扫描时注入 `Protected.names()` 排除列表（macOS：`Music`/`Pictures`/`Movies`/`Downloads`/`Desktop`/`Documents`/`Public`/`Applications`/`Library`；Windows：`AppData`/`Downloads`/`Desktop`/`Documents`/`Pictures`/`Music`/`Videos`/`OneDrive`） [E: packages/core/src/filesystem/protected.ts:10] [E: packages/core/src/filesystem/search.ts:75]。
- 搜索上限：VCS 非主目录为 `Number.MAX_SAFE_INTEGER`，其它目录为 `100_000`；每次 `fuzzysort.go`（`all: true` 支持空查询列出）后立刻 `fuzzysort.cleanup()` 释放全局查询缓存 [E: packages/core/src/filesystem/search.ts:41] [E: packages/core/src/filesystem/search.ts:79]。

## `Ripgrep.Service` 与 `RipgrepBinary.Service`

### 1. 二进制定位与校验（`RipgrepBinary`）

- `VERSION = "16.0.0"`，内置 8 个目标平台（macOS/Linux gnu+musl/Windows arm64+ia32+x64）的固定 SHA-256 [E: packages/core/src/ripgrep/release.ts:3]。
- `filepath`（`Effect.cached`）查找顺序：系统 `PATH` 上的 `rg`/`rg.exe` → `OPENCODE_RIPGREP_PATH`（Node 构建释放的内置资源） → 若存在编译期 `bundled.ts` 资产则用 `install(..., replaceInvalid: true)` 校验并落盘到 `<global.bin>/ripgrep/<version>-<sha16>/rg` → 否则复用 `<global.bin>/ripgrep/16.0.0/rg` 或从 GitHub Releases 下载并做 SHA-256 验证 [E: packages/core/src/ripgrep/binary.ts:91]。
- Linux arm64 通过检测 `/lib/ld-musl-aarch64.so.1` 选择 musl 构建；Windows 解压调用 `%SystemRoot%\System32\tar.exe` 且只传相对 ASCII 文件名以规避 GNU tar 与 ANSI 代码页中文用户名问题 [E: packages/core/src/ripgrep/binary.ts:123] [E: packages/core/src/ripgrep/release.ts:54]。

### 2. 命令封装（`Ripgrep.Service`）

- 统一传 `--no-config` 和 `--glob=!**/.git/**`；支持 `glob`（非隐藏模式下额外加 `--glob=!**/.*` 防止正向 glob 绕过）、`find`（支持 `onEntry` 流式回调）与 `grep`（`--json --hidden --no-messages`） [E: packages/core/src/ripgrep.ts:215]。
- 每行最多保留 `MAX_SUBMATCHES = 100` 个子匹配；超过 `MAX_LINE_CHARS = 2_000` 字符时按首个匹配字节偏移居中截取并加 `...` [E: packages/core/src/ripgrep.ts:21] [E: packages/core/src/ripgrep.ts:49]。
- 非 UTF-8 字节以 base64 解码；通过 `Stream.take(input.limit + 1)` 提前截断并停止消费；`stderr` 上限 8KB；退出码 `1` 视为零结果，退出码 `2` 区分 `InvalidGlobError` 与 `InvalidPatternError`（按 stderr 关键词识别 regex 解析错误或大小超限） [E: packages/core/src/ripgrep.ts:136] [E: packages/core/src/ripgrep.ts:169]。

## 文件监听体系

- **`Watcher.Service`**：全局服务，组合 `nativeLayer` 的双后端——`type: "file" | "entries"` 走 Node `fs.watch({ recursive: false })`，`type: "directory"` 走 `@parcel/watcher`（由 `watcher-binding.ts` 动态按平台/arch/libc 或 `OPENCODE_PARCEL_WATCHER_PATH` 加载，超时 10 秒） [E: packages/core/src/filesystem/watcher.ts:15] [E: packages/core/src/filesystem/watcher.ts:462] [E: packages/core/src/filesystem/watcher-binding.ts:7]。利用 `directoryIdentity`（`dev:ino:birth:real`）检测目录被删除重建并在重订阅前先完成旧句柄 `unsubscribe`，避免 `@parcel/watcher` 去重到失效句柄而失明 [E: packages/core/src/filesystem/watcher.ts:34] [E: packages/core/src/filesystem/watcher.ts:125] [E: packages/core/src/filesystem/watcher.ts:375]。
- **`LocationWatcherPolicy.Service`**：以 `State.create` 保存 `watcher.ignore` 列表，由 `ConfigObservers.locationWatcher` 填充 [E: packages/core/src/filesystem/location-watcher-policy.ts:25]。
- **`LocationWatcher.Service`**：等 `Plugin.awaitActivation` 后，仅监听仓库 HEAD 元文件（Git 为 `<gitDirectory>/HEAD`，Hg 为 `<store>/branch`），跳过被 `LocationWatcherPolicy` 忽略的别名，并发布 `FileSystem.Event.Changed` [E: packages/core/src/filesystem/location-watcher.ts:28] [E: packages/core/src/filesystem/location-watcher.ts:56]。
- **`FileWatch.Service`**：全局单文件监听服务（跨闲置 Location 淘汰存活），TTL 24 小时、每 5 分钟清扫、每 Location 上限 256 个文件；监听回调探测文件存在性后以 `{ location }` 发布 `FileSystem.Event.Changed`（`change` / `unlink`） [E: packages/core/src/filesystem/file-watch.ts:24] [E: packages/core/src/filesystem/file-watch.ts:53]。

## Sources

- `packages/core/src/filesystem.ts`
- `packages/core/src/filesystem/search.ts`
- `packages/core/src/filesystem/fff.ts`
- `packages/core/src/filesystem/fff.bun.ts`
- `packages/core/src/filesystem/fff.node.ts`
- `packages/core/src/filesystem/fff.workerd.ts`
- `packages/core/src/filesystem/protected.ts`
- `packages/core/src/filesystem/watcher.ts`
- `packages/core/src/filesystem/watcher-binding.ts`
- `packages/core/src/filesystem/file-watch.ts`
- `packages/core/src/filesystem/location-watcher.ts`
- `packages/core/src/filesystem/location-watcher-policy.ts`
- `packages/core/src/ripgrep.ts`
- `packages/core/src/ripgrep/binary.ts`
- `packages/core/src/ripgrep/release.ts`
- `packages/core/src/ripgrep/bundled.ts`
- `packages/core/package.json`

## 相关

- [tool.glob](../../surface/tools/glob.md)
- [tool.grep](../../surface/tools/grep.md)
- [tool.read](../../surface/tools/read.md)
- [execution.file-access-mutation](../execution/file-access-mutation.md)
- [execution.machines-environments](../execution/machines-environments.md)
- [persistence.config-loading](./config-loading.md)
- [persistence.eventing](./eventing.md)
