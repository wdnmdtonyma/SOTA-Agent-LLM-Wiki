---
id: subsys.exec-sandbox.file-system
title: Executor file system
kind: subsystem
tier: T2
source: [codex-rs/file-system/src/lib.rs, codex-rs/file-system/src/metadata_batch.rs, codex-rs/exec-server/src/remote_file_system.rs, codex-rs/exec-server/src/local_file_system.rs, codex-rs/exec-server/src/capability_discovery.rs, codex-rs/exec-server/src/capability_discovery_cache.rs]
symbols: [ExecutorFileSystem, SelectedRootFileSystemLookup, FileSystemSandboxContext, ExecPermissionProfile, ExecManagedFileSystemPermissions, ExecFileSystemSandboxEntry, ExecFileSystemPath, FileSystemReadStream, FILE_READ_CHUNK_SIZE, CreateDirectoryOptions, RemoveOptions, CopyOptions, FileMetadata, ReadDirectoryEntry, WalkOptions, WalkOutcome, RemoteFileSystem, ExecutorCapabilityDiscoveryCache]
related: [subsys.exec-sandbox.overview, subsys.exec-sandbox.exec-server, spine.shell-exec-flow]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `file-system` defines the host-neutral filesystem boundary for execution components: callers use `PathUri` plus optional `FileSystemSandboxContext`, and implementations expose async file primitives, chunked reads, and a bounded recursive walk.[E: codex-rs/file-system/src/lib.rs:361][E: codex-rs/file-system/src/lib.rs:633][E: codex-rs/file-system/src/lib.rs:660][E: codex-rs/file-system/src/lib.rs:748]

## 能回答的问题

- `ExecutorFileSystem` 把哪些文件操作抽象成 async boundary？
- `FileSystemSandboxContext` 携带哪些 permission profile、cwd 与 executor-local 路径？
- 哪些 permission profile 需要真正跑 sandbox，哪些 cwd/workspace roots 可以被丢弃？
- read-stream chunk size、metadata、directory entry、walk option/outcome 的 public shape 是什么？
- remote backend 怎样保留 `PathUri`、隔离 sandboxed metadata，并执行 sandbox-aware capability discovery？

## 职责边界

本节点以 `codex-rs/file-system` trait/context/value types 为主，并补充 exec-server remote backend 对这一契约的关键安全语义。具体 JSON-RPC session lifecycle 仍归 `subsys.exec-sandbox.exec-server`，shell command argv 生成归各 OS sandbox 节点。[E: codex-rs/file-system/src/lib.rs:633][E: codex-rs/file-system/src/lib.rs:646][E: codex-rs/file-system/src/lib.rs:709][E: codex-rs/file-system/src/lib.rs:748]

## 关键 crate/文件

- `codex-rs/file-system/src/lib.rs`: option structs、metadata/directory-entry structs、walk structs、sandbox context、read stream wrapper、`ExecutorFileSystem` trait 全部集中在单文件。[E: codex-rs/file-system/src/lib.rs:105][E: codex-rs/file-system/src/lib.rs:124][E: codex-rs/file-system/src/lib.rs:144][E: codex-rs/file-system/src/lib.rs:185][E: codex-rs/file-system/src/lib.rs:361][E: codex-rs/file-system/src/lib.rs:610][E: codex-rs/file-system/src/lib.rs:633]
- `codex-rs/exec-server/src/remote_file_system.rs`: 把 trait primitive 映射为 remote RPC，并对 streaming、metadata sharing 和 mutations 施加额外边界。[E: codex-rs/exec-server/src/remote_file_system.rs:66][E: codex-rs/exec-server/src/remote_file_system.rs:106][E: codex-rs/exec-server/src/remote_file_system.rs:130][E: codex-rs/exec-server/src/remote_file_system.rs:192]
- `codex-rs/exec-server/src/capability_discovery.rs`: 在同一 sandbox context 下 bounded walk/read plugin 与 skill manifests。[E: codex-rs/exec-server/src/capability_discovery.rs:51][E: codex-rs/exec-server/src/capability_discovery.rs:64][E: codex-rs/exec-server/src/capability_discovery.rs:120][E: codex-rs/exec-server/src/capability_discovery.rs:170]

## 数据模型

- `FILE_READ_CHUNK_SIZE` 与 `FILE_WRITE_CHUNK_SIZE` 均为 1 MiB；`read_file_stream` 返回 `FileSystemReadStream`。[E: codex-rs/file-system/src/lib.rs:53][E: codex-rs/file-system/src/lib.rs:51][E: codex-rs/file-system/src/lib.rs:660][E: codex-rs/file-system/src/lib.rs:664]
- `CreateDirectoryOptions`, `RemoveOptions`, and `CopyOptions` carry only the recursive/force knobs needed by the trait methods.[E: codex-rs/file-system/src/lib.rs:105][E: codex-rs/file-system/src/lib.rs:111][E: codex-rs/file-system/src/lib.rs:118]
- `FileMetadata` records directory/file/symlink booleans, byte size, and creation/modification timestamps in milliseconds; `ReadDirectoryEntry` records file name plus directory/file booleans.[E: codex-rs/file-system/src/lib.rs:124][E: codex-rs/file-system/src/lib.rs:129][E: codex-rs/file-system/src/lib.rs:130][E: codex-rs/file-system/src/lib.rs:131][E: codex-rs/file-system/src/lib.rs:135]
- `WalkOptions`, `WalkEntryKind`, `WalkEntry`, `WalkError`, and `WalkOutcome` model bounded directory traversal, entry kind, recoverable errors, and truncation；`prune_hidden_directories=true` 会返回但不继续遍历名字以 `.` 开头的目录。[E: codex-rs/file-system/src/lib.rs:144][E: codex-rs/file-system/src/lib.rs:155][E: codex-rs/file-system/src/lib.rs:161][E: codex-rs/file-system/src/lib.rs:169][E: codex-rs/file-system/src/lib.rs:177][E: codex-rs/file-system/src/lib.rs:185]
- `FileSystemSandboxContext` 直接持有 `PermissionProfile`（经 `exec_permission_profile_serde` 序列化为 executor file URI），另有 `sandbox_override`、`cwd`、`workspace_roots`、`user_home_dir`、`temporary_directories`、Windows sandbox selection 与 `use_legacy_landlock`。`sandbox_override` 只用于观测，不能用来放宽权限。[E: codex-rs/file-system/src/lib.rs:361][E: codex-rs/file-system/src/lib.rs:364][E: codex-rs/file-system/src/lib.rs:367][E: codex-rs/file-system/src/lib.rs:367][E: codex-rs/file-system/src/lib.rs:370]

## 控制流

1. `from_permission_profile` 是构造入口：`workspace_roots` 初始为 cwd，`windows_sandbox_selection` 默认 `Disabled`，`use_legacy_landlock` 默认 false。legacy `SandboxPolicy` 的构造入口 `from_legacy_sandbox_policy` 已删除。[E: codex-rs/file-system/src/lib.rs:388][E: codex-rs/file-system/src/lib.rs:392][E: codex-rs/file-system/src/lib.rs:396][E: codex-rs/file-system/src/lib.rs:398]
2. `policy_context` 把 cwd、workspace roots、home 与 temporary directories 借给 policy 解析；`validate_file_system_paths_for_current_host` 拒绝本机无法解释的显式权限路径。[E: codex-rs/file-system/src/lib.rs:425][E: codex-rs/file-system/src/lib.rs:446]
3. `should_read_from_sandbox` / `should_write_into_sandbox` decide whether the selected executor needs a platform sandbox: each is true when the permission profile's filesystem policy lacks full-disk read or write for the cwd path convention.[E: codex-rs/file-system/src/lib.rs:403][E: codex-rs/file-system/src/lib.rs:403][E: codex-rs/file-system/src/lib.rs:411]
4. `WireFileSystemSandboxContext` compaction lives on `From<FileSystemSandboxContext>`: `legacy_needs_cwd` is true for relative globs (pattern cannot parse as an absolute URI) and `ProjectRoots` specials; only then does the wire keep legacy `cwd`/`workspace_roots`; 新客户端另外总是带 `policyContext`。[E: codex-rs/file-system/src/lib.rs:539] `requires_cwd` is the ingress check for relative globs / project-root specials. Host path validation is `validate_file_system_paths_for_current_host`, not cwd drop.[E: codex-rs/file-system/src/lib.rs:507][E: codex-rs/file-system/src/lib.rs:533][E: codex-rs/file-system/src/lib.rs:562][E: codex-rs/file-system/src/lib.rs:571][E: codex-rs/file-system/src/lib.rs:425]
5. `ExecutorFileSystem::walk` 现在是必实现 trait 方法，**没有** crate 内 `walk_via_directory_reads` 默认实现。本地 unsandboxed 实现是 `DirectFileSystem::sync_walk`：校验 depth/directory/entry 上限，`spawn_blocking` 跑同步 BFS，拒绝 sandbox context，可被 cancellation token 打断；`prune_hidden_directories` 仍返回 `.` 目录但不下降，超 count 或 4 MiB response budget 时设 `truncated`。[E: codex-rs/file-system/src/lib.rs:748][E: codex-rs/exec-server/src/local_file_system.rs:894][E: codex-rs/exec-server/src/local_file_system.rs:594][E: codex-rs/exec-server/src/local_file_system.rs:601][E: codex-rs/exec-server/src/local_file_system.rs:901][E: codex-rs/exec-server/src/local_file_system.rs:707][E: codex-rs/exec-server/src/local_file_system.rs:1006]

## Trait surface

- `SelectedRootFileSystemLookup<'a>` resolves the exact `Arc<dyn ExecutorFileSystem>` captured for a `SelectedCapabilityRoot` (re-exported by `codex-exec-server`), so plugin/MCP readers stay bound to the selected filesystem.[E: codex-rs/file-system/src/lib.rs:602]
- `ExecutorFileSystemFuture<'a, T>` is a pinned boxed send future returning `io::Result<T>`; `FileSystemReadStream` wraps a boxed send stream of immutable `Bytes` chunks and delegates `poll_next` to the inner stream.[E: codex-rs/file-system/src/lib.rs:606][E: codex-rs/file-system/src/lib.rs:610][E: codex-rs/file-system/src/lib.rs:611][E: codex-rs/file-system/src/lib.rs:616][E: codex-rs/file-system/src/lib.rs:623][E: codex-rs/file-system/src/lib.rs:627]
- The trait requires `canonicalize`, `read_file`, `read_file_stream`, `write_file`, `create_directory`, `get_metadata`, `read_directory`, `walk`, `remove`, and `copy`; these primitives receive an optional sandbox context.[E: codex-rs/file-system/src/lib.rs:646][E: codex-rs/file-system/src/lib.rs:652][E: codex-rs/file-system/src/lib.rs:660][E: codex-rs/file-system/src/lib.rs:709][E: codex-rs/file-system/src/lib.rs:717][E: codex-rs/file-system/src/lib.rs:724][E: codex-rs/file-system/src/lib.rs:741][E: codex-rs/file-system/src/lib.rs:748][E: codex-rs/file-system/src/lib.rs:755][E: codex-rs/file-system/src/lib.rs:762]
- `read_file_text` is the default helper: it awaits `read_file` and converts bytes with `String::from_utf8`, mapping invalid UTF-8 to `io::ErrorKind::InvalidData`.[E: codex-rs/file-system/src/lib.rs:697][E: codex-rs/file-system/src/lib.rs:703][E: codex-rs/file-system/src/lib.rs:704][E: codex-rs/file-system/src/lib.rs:705]
- 带默认实现的扩展方法有三个：`watch_missing`（默认返回 `None`）、`write_file_stream`（默认 `Unsupported`，失败或取消可能留下部分写入的目标）、`get_metadata_batch`（默认 `Unsupported`）。[E: codex-rs/file-system/src/lib.rs:637][E: codex-rs/file-system/src/lib.rs:681][E: codex-rs/file-system/src/lib.rs:732]
- batch metadata 上限为 1024 个路径、请求 1 MiB；`resolve_metadata_batch` 是按原顺序逐个调用 `get_metadata` 的回退实现（并发 256）。[E: codex-rs/file-system/src/metadata_batch.rs:10][E: codex-rs/file-system/src/metadata_batch.rs:11][E: codex-rs/file-system/src/metadata_batch.rs:28]
- `codex-file-system` 还导出 `LocalLogsDir`（延迟创建的本地诊断目录）和 `is_nfs`。[E: codex-rs/file-system/src/lib.rs:33][E: codex-rs/file-system/src/lib.rs:38]

## Remote backend 与 capability discovery

Remote backend 保留 `PathUri` 的 executor 语义，不会在 app host 上先把 foreign executor path 转为本机绝对路径；RPC params 用 `sandbox.cloned()` 原样带上 `FileSystemSandboxContext`。Cwd/workspace compaction 发生在 `WireFileSystemSandboxContext::from`（`legacy_needs_cwd`），不是 remote RPC 路径上的独立 helper。[E: codex-rs/exec-server/src/remote_file_system.rs:89][E: codex-rs/exec-server/src/remote_file_system.rs:97][E: codex-rs/exec-server/src/remote_file_system.rs:156][E: codex-rs/file-system/src/lib.rs:491][E: codex-rs/file-system/src/lib.rs:507]

Remote `read_file_stream` 经 `read_sandbox` 判断是否需要带 sandbox context，再用 `FileRegistration::open` 打开读句柄。[E: codex-rs/exec-server/src/remote_file_system.rs:137][E: codex-rs/exec-server/src/remote_file_system.rs:138][E: codex-rs/exec-server/src/remote_file_system.rs:639]本地 unsandboxed `DirectFileSystem` 在带 sandbox context 时经 `reject_sandbox_context` 返回 `InvalidInput`；需要 platform sandbox 的读会由 `LocalFileSystem::file_system_for_reads` 转给 sandboxed backend。Metadata sharing 只覆盖同一 URI、sandbox context 缺省、跟随 symlink 且尚未完成的 RPC；只要 context 存在就永远 fresh，完成后 entry 立即删除，write/create 等 mutation 也会清空 map。[E: codex-rs/exec-server/src/local_file_system.rs:99][E: codex-rs/exec-server/src/local_file_system.rs:1024][E: codex-rs/exec-server/src/local_file_system.rs:1026][E: codex-rs/exec-server/src/remote_file_system.rs:149][E: codex-rs/exec-server/src/remote_file_system.rs:159][E: codex-rs/exec-server/src/remote_file_system.rs:192]

Capability discovery request 逐 root 携带 sandbox context，metadata、walk 和 manifest read 复用它；Windows 上请求需要 sandbox 而 restricted-token backend disabled 时明确返回 unavailable。Caller cache identity 同时包含 selected root 与 sandbox，避免跨权限上下文复用结果。[E: codex-rs/exec-server/src/capability_discovery.rs:64][E: codex-rs/exec-server/src/capability_discovery.rs:87][E: codex-rs/exec-server/src/capability_discovery.rs:96][E: codex-rs/exec-server/src/capability_discovery.rs:120][E: codex-rs/exec-server/src/capability_discovery.rs:170][E: codex-rs/exec-server/src/capability_discovery_cache.rs:42][E: codex-rs/exec-server/src/capability_discovery_cache.rs:44][E: codex-rs/exec-server/src/capability_discovery_cache.rs:119]

## gotcha

- Read/write sandbox selection is `should_read_from_sandbox` / `should_write_into_sandbox` against full-disk access; there is no `should_run_in_sandbox` conversion-failure branch.[E: codex-rs/file-system/src/lib.rs:403][E: codex-rs/file-system/src/lib.rs:411]
- Wire conversion may omit legacy `cwd`/`workspace_roots` when `legacy_needs_cwd` is false; relative globs and `ProjectRoots` still need those fields for old executors. `requires_cwd` is the matching ingress predicate.[E: codex-rs/file-system/src/lib.rs:507][E: codex-rs/file-system/src/lib.rs:533][E: codex-rs/file-system/src/lib.rs:562]
- Walk response 仍受 entry/directory 上限和 4 MiB response byte cap（含 per-item overhead）约束，但执行逻辑在 `exec-server` 的 local/sandboxed/remote backend，不再在 `file-system` trait 默认方法里。[E: codex-rs/file-system/src/lib.rs:61][E: codex-rs/file-system/src/lib.rs:63][E: codex-rs/exec-server/src/local_file_system.rs:1006]

## Sources

- `codex-rs/file-system/src/lib.rs`
- `codex-rs/file-system/src/metadata_batch.rs`
- `codex-rs/exec-server/src/local_file_system.rs`
- `codex-rs/exec-server/src/remote_file_system.rs`
- `codex-rs/exec-server/src/capability_discovery.rs`
- `codex-rs/exec-server/src/capability_discovery_cache.rs`

## 相关

- `subsys.exec-sandbox.overview`
- `subsys.exec-sandbox.exec-server`
- `spine.shell-exec-flow`
