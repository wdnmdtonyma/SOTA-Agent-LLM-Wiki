---
id: subsys.tools.codemode
title: Code Mode 运行时子系统
kind: subsystem
tier: T2
v: v2
source:
  - packages/codemode/src/index.ts
  - packages/codemode/src/codemode/codemode.ts
  - packages/codemode/src/codemode/tool-runtime.ts
  - packages/codemode/src/codemode/extension.ts
  - packages/core/src/codemode/tool.ts
  - packages/core/src/codemode/catalog.ts
  - packages/core/src/codemode/repl.ts
  - packages/core/src/codemode/sql.ts
  - packages/core/src/codemode/snapshots.ts
  - packages/core/src/codemode/snapshot-file.ts
  - packages/core/src/codemode/snapshot-sweep.ts
  - packages/core/src/codemode/zstd.ts
  - packages/core/src/codemode/zstd.bun.ts
  - packages/core/src/codemode/fetch.ts
  - packages/core/src/codemode/api.ts
  - packages/core/src/codemode/bun.ts
  - packages/core/src/codemode/path.ts
  - packages/core/src/codemode/job.ts
  - packages/core/src/codemode/agents.ts
symbols:
  - CodeMode.make
  - CodeMode.execute
  - CodeMode.compile
  - CodeMode.warmup
  - CodeModeTool.create
  - CodeModeTool.suspend
  - CodeModeTool.discard
  - CodeModeCatalog.build
  - CodeModeRepl.Service
  - CodeModeSnapshots.Service
  - CodeModeSnapshotFile.node
  - CodeModeSnapshotSweep.sweep
  - CodeModeApi.allowed
  - CodeModeFetch.extension
  - CodeModeBun.extension
  - CodeModePath.extension
  - CodeModeJob.make
  - CodeModeAgents.Service
  - Zstd
related:
  - subsys.tools.v2
  - subsys.tools.output-bounding
  - tool.execute
  - execution.background
  - execution.permissions-v2
  - session-v2.subagents-background
  - ref.db-schema
  - ref.tool-catalog
  - ref.tool-interface
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> Code Mode 子系统由通用沙箱引擎封装 `@opencode/codemode`（`packages/codemode/src/`，基于 `psychoscript/effect`）与 Core 运行时集成层 `packages/core/src/codemode/` 构成，将大量工具收口到单一 `execute` 工具内的 JavaScript/TypeScript 运行时，并支持持久化 REPL、跨重启快照挂起/恢复、zstd 压缩存储、`fetch` / `opencode://` 受控访问、`Bun` 文件扩展与 `agent()` / `llm()` 编排。

## 能回答的问题

- `@opencode/codemode` 与 `packages/core/src/codemode/` 各自承担什么职责？支持哪些资源限制？
- Code Mode 目录渲染（`CodeModeCatalog`）与 `search()` 的 BM25 字段权重及 2,000-token 预算如何工作？
- 持久化 REPL 的热缓存上限、IDLE TTL、SQLite 表结构以及 zstd 压缩在 Node 与 Bun 上有何区别？
- 跨重启快照（`CodeModeSnapshotFile`）的二进制格式、64 MiB 上限、清理策略与 `RUN_STATE_FORMAT` 兼容性约束是什么？
- `fetch` 如何处理 `opencode://` 白名单（`CodeModeApi.allowed`）、重定向校验、权限检查以及挂起限制？
- `CodeModeJob` 与 `CodeModeAgents` 如何协作完成 2 分钟超时转后台与 `agent()` / `agent.start()` / `llm()`？

## 分层与关键文件

| 层 | 目录 / 文件 | 职责 |
|---|---|---|
| 通用包 | `packages/codemode/src/codemode/codemode.ts` | 封装 `psychoscript/effect` 的 `Runtime`，编译（`typescript: true`）、资源限制、扩展注入、一次性 program 与 `experimental.{session,restore,resume}` [E: packages/codemode/src/codemode/codemode.ts:27-30] [E: packages/codemode/src/codemode/codemode.ts:287-397] |
| 通用包 | `packages/codemode/src/codemode/tool-runtime.ts` | `tools` trie、`search()` 索引与 BM25 检索、`maxToolCalls` 按 `runId` 计费、`beforeOnce` 幂等重放、`unlisted` 隐藏解析 [E: packages/codemode/src/codemode/tool-runtime.ts:108-224] [E: packages/codemode/src/codemode/tool-runtime.ts:628-660] |
| 通用包 | `packages/codemode/src/codemode/extension.ts` | `Extension.make` 定义宿主全局对象与可 `import`/`require` 的模块映射，`StreamingResponse` 标记不可挂起响应体 [E: packages/codemode/src/codemode/extension.ts:28-59] |
| Core 集成 | `packages/core/src/codemode/tool.ts` | 构造 `execute` 工具（含 `freeform: { type: "text", field: "code" }`）、维护进程级 `runs` 表、`suspend`/`discard`/`resume`、`catalog` 构建（LRU 目录缓存位于 `core/src/tool.ts`） [E: packages/core/src/codemode/tool.ts:335] [E: packages/core/src/codemode/tool.ts:528-609] [E: packages/core/src/codemode/tool.ts:1092-1141] [E: packages/core/src/codemode/tool.ts:1224-1244] |
| Core 集成 | `packages/core/src/codemode/catalog.ts` | 按块生成 `CodeModeCatalog.Catalog`，置顶工具输出完整签名，未置顶顶层工具受 `BUDGET = 2_000` token 限制 [E: packages/core/src/codemode/catalog.ts:75-167] |
| Core 集成 | `packages/core/src/codemode/repl.ts` + `sql.ts` | 持久化 REPL 会话热缓存、IDLE 驱逐、SQLite 持久化与内容寻址 zstd blob 去重 [E: packages/core/src/codemode/repl.ts:21-45] [E: packages/core/src/codemode/sql.ts:14-45] |
| Core 集成 | `packages/core/src/codemode/snapshots.ts` / `snapshot-file.ts` / `snapshot-sweep.ts` | 挂起运行快照的抽象、磁盘原子写入（`0o700`/`0o600`）及每小时孤儿清理 [E: packages/core/src/codemode/snapshot-file.ts:11-20] [E: packages/core/src/codemode/snapshot-sweep.ts:54-79] |
| 压缩适配 | `packages/core/src/codemode/zstd.ts` / `zstd.bun.ts` | 条件导出 `#zstd`：Node 用 `node:zlib` 异步 zstd（含 `pledgedSrcSize`），Bun 用 `Bun.zstdCompress`/`zstdDecompress` 避免主线程阻塞 [E: packages/core/src/codemode/zstd.ts:10-26] [E: packages/core/src/codemode/zstd.bun.ts:6-8] |
| 扩展 | `packages/core/src/codemode/{fetch,api,bun,path,agents}.ts` | `fetch`（HTTP + `opencode://`）、`Bun`（`file`/`write`/`Glob`）、`path`（按 Location/远端路径规则解析）与 `agent()`/`agent.start()`/`llm()` [E: packages/core/src/codemode/tool.ts:211-214] |
| 后台作业 | `packages/core/src/codemode/job.ts` | `full_codemode` 下把每次 `execute` 包装为可超时转后台（默认 2 分钟）的 `Job` 并发送 `<background-result kind="codemode">` 通知 [E: packages/core/src/codemode/job.ts:22-36] [E: packages/core/src/codemode/job.ts:248-328] |

## 沙箱边界与资源限制

`@opencode/codemode` 将脚本交给 `psychoscript/effect` 执行，并在 `CodeMode.make` 固定以下边界：

- **语法与翻译**：开启 `typescript: true`（擦除类型语法），`maxValueDepth: 256`（防止可访问性树等深层 JSON 撞上 psychoscript 默认值 32），`translate: { functions: "drop", promises: "await", arrayBuffers: "preserve" }` [E: packages/codemode/src/codemode/codemode.ts:366-371]。
- **全局与模块白名单**：无 `import`/timer/Node `fs`；`plain` 模式仅注入 `fetch` 扩展；`full`（`full_codemode`）追加 `path` 与 `Bun`（`modules: { bun: "Bun" }`，仅含 `file`/`write`/`Glob`）；`agents`（`codemode_agents`）追加 `agent`/`agent.start`/`llm` [E: packages/core/src/codemode/tool.ts:211-214] [E: packages/core/src/codemode/bun.ts:593-613]。
- **禁止重名全局**：扩展全局名不可与 `psychoscript` `globalNames`、`"tools"`、`"search"` 或其他扩展冲突 [E: packages/codemode/src/codemode/codemode.ts:325-331]。
- **执行预算（`ExecutionLimits`）**：支持 `timeoutMs`（>= 1 的安全整数，仅计活跃时间，跨挂起累计）、`maxToolCalls`（>= 0，按逻辑 `runId` 计数，幂等重跑不重复扣减）、`maxOutputBytes`（>= 0，限制结果与日志 UTF-8 字节；warnings 另有等额预算）[E: packages/codemode/src/codemode/codemode.ts:60-73] [E: packages/codemode/src/codemode/tool-runtime.ts:628-635]。
- **输入块解析**：`full_codemode` 描述支持 `// @input: name <<'END'` 多行块（由 `CodeModeInputBlocks` 提取后注入 `inputs.<name>`）[E: packages/core/src/codemode/tool.ts:275-280]。
- **引擎内部限制**：`psychoscript` 内部字节码执行、堆内存上限与挂起序列化算法属于外部依赖，本仓源码未包含 `[U]`。

## 目录构建与 `search()` 检索

1. `CodeModeCatalog.build` 按块（`tool` / `namespace` / `unlisted` / `other` / `more`）渲染稳定文本，方便跨步骤做增量 diff [E: packages/codemode/src/codemode/tool-runtime.ts:152-179] [E: packages/core/src/codemode/catalog.ts:30-42]。
2. 置顶工具（`options.codemode.pinned === true` 或已弃用的 `options.pinned === true`）直接打印完整 TypeScript 签名；未置顶的顶层工具按注册顺序收入 `other`，累计估算超过 `BUDGET = 2_000` token 即截断并输出固定提示行 `More tools aren't listed here`（不含数量，以免工具增减破坏缓存前缀）[E: packages/core/src/codemode/catalog.ts:141-167]。
3. `search()` 使用字段加权 BM25（`k1 = 1.2`、`b = 0.75`）：权重 `name: 3`、`namespace: 2`、`description: 1`、`namespaceDescription: 0.4`、`parameters: 0.3`，叠加短名加成 `brevityBoost = 0.5` 与 ≥4 字符前缀匹配权重 `0.3`；词索引按目录内容哈希通过 `WeakRef` + `FinalizationRegistry` 跨 Location 共享 [E: packages/codemode/src/codemode/tool-runtime.ts:222-235] [E: packages/codemode/src/codemode/tool-runtime.ts:293-303]。

## 持久化 REPL 与 zstd 存储

`CodeModeRepl.Service` 在 `codemode_repl` 开启且处于 `full_codemode` 模式时，让同一会话的多次 `execute` 共享持久化 `globalThis`：

| 参数 / 表 | 值 / 主键 | 说明 |
|---|---|---|
| `MAX_WARM_SESSIONS` | `64` | 进程内最多保留的热解释器数量 [E: packages/core/src/codemode/repl.ts:21] |
| `MAX_WARM_BYTES` | `256 * 1024 * 1024`（256 MiB） | 热解释器估算总字节软上限（单空会话基础开销 `600 KiB`）[E: packages/core/src/codemode/repl.ts:23] [E: packages/core/src/codemode/repl.ts:30] |
| `IDLE_TTL_MS` / `SUBAGENT_IDLE_TTL_MS` | `30 min` / `5 min` | 主会话与子会话空闲驱逐回 SQLite 的 TTL [E: packages/core/src/codemode/repl.ts:25-27] |
| `ZSTD_LEVEL` | `1` | 所有根快照与 unloaded blob 使用 zstd 级别 1 压缩 [E: packages/core/src/codemode/repl.ts:45] |
| `codemode_repl_session` | `session_id`（PK, cascade） | 保存 `visible_seq`、`root_blob`、`bytes`、`metadata.{mode,build}`、`time_updated` [E: packages/core/src/codemode/sql.ts:14-23] |
| `codemode_repl_blob` | `hash`（PK，未压缩字节 SHA-256） | 内容寻址的 zstd 压缩 blob 表 [E: packages/core/src/codemode/sql.ts:27-30] |
| `codemode_repl_blob_ref` | `(session_id, hash)`（复合 PK） | 引用计数链接，支持会话 fork 零拷贝共享 blob [E: packages/core/src/codemode/sql.ts:34-45] |

- **Node vs Bun 压缩实现**：`#zstd` 导入在 Bun 下落到 `zstd.bun.ts`（调用 `Bun.zstdCompress` / `Bun.zstdDecompress` 原生线程池，注释记录 Bun 的 `node:zlib` 异步接口解压 26 MB 会阻塞主线程 220 ms）；其余运行时使用 `zstd.ts` 的 `node:zlib`（传入 `pledgedSrcSize`），两端产出兼容的标准 zstd 帧 [E: packages/core/src/codemode/zstd.ts:10-26] [E: packages/core/src/codemode/zstd.bun.ts:6-8]。
- **空 REPL 提示**：当历史出现已完成的 `execute` 或 compaction 但当前会话无可用 REPL 状态时，通过 `needsEmptyNotice` 注入 `EMPTY_NOTICE` [E: packages/core/src/codemode/repl.ts:32-61]。

## 快照挂起、恢复与清理

1. **格式与大小**：`CodeModeSnapshotFile` 将文件存于 `<global.cache>/codemode/<runID>.snapshot`（目录 `0o700`、临时文件与目标文件 `0o600`），写入头部 `OPENCODE_CODEMODE_SNAPSHOT` + 1 字节版本（`1`）+ 4 字节小端 JSON header 长度 + JSON header（含 `fingerprint`、`runID`、`sessionID`、`state`、`repl?`）+ 二进制 bytes；总上限 `MAX_BYTES = 64 MiB`，经同目录 `.tmp` `sync` 后原子 `rename` [E: packages/core/src/codemode/snapshot-file.ts:11-74]。
2. **宿主格式校验**：`RUN_STATE_FORMAT = "run-state/1"`。修改 `RunState`、`AgentData` 或任意 durable 工具的 `start` 数据都必须递增该值；不匹配的快照在 `read()` 中若能解码 `RunState`，则先 `cancel` 内部 durable 工作再删除 [E: packages/core/src/codemode/tool.ts:388] [E: packages/core/src/codemode/tool.ts:448-460]。
3. **挂起前提**：`CodeModeTool.suspend(runID)` 只能在脚本处于可挂起状态（无不可分离宿主调用、无仍存活的 `StreamingResponse` body）时成功；多 cell 共享同一 REPL 时会将同组活跃 sibling 一并纳入保存 [E: packages/core/src/codemode/tool.ts:528-609]。
4. **周期清理**：`CodeModeSnapshotSweep` 仅在 `full_codemode` 开启且 `EnvironmentHost.available` 为真时运行，启动即扫并每小时重复；保留仍在 `SessionTable` 挂起或 `JobTable`（`kind = 'codemode' AND status = 'running'`）引用的快照，其余文件满 `GRACE = 1h` 清除，保留中文件超 `RETENTION = 7d` 清除 [E: packages/core/src/codemode/snapshot-file.ts:16-18] [E: packages/core/src/codemode/snapshot-file.ts:109-127] [E: packages/core/src/codemode/snapshot-sweep.ts:19-79]。

## `fetch` 与 `CodeModeApi.allowed` 白名单

`CodeModeFetch.extension` 将 `fetch` 暴露为 `type: "async"` 扩展，仅在方法为 `GET` 或 `HEAD` 时声明 `idempotent: true`（写请求在途时禁止挂起）[E: packages/core/src/codemode/fetch.ts:251-269]。

- **普通 HTTP/HTTPS**：禁止 `file:` 协议及带 URL 凭据（`user:pass@`）的地址；去除 `#fragment` 后按 `action: "webfetch"` 调用 `permission.assert`；手动实现最多 `MAX_REDIRECTS = 20` 跳重定向，逐跳调用 `permission.assertNotDenied`，跨源剥离 `authorization`/`cookie`/`proxy-authorization`；默认 `TIMEOUT_MS = 30_000` [E: packages/core/src/codemode/fetch.ts:12] [E: packages/core/src/codemode/fetch.ts:47-112] [E: packages/core/src/codemode/fetch.ts:229-242]。
- **`opencode://` 本地 API**：仅接受规范化 `opencode:///api/...`（禁止主机名、`\`、`;`、编码后的 RFC 3986 unreserved 字符、`?auth_token=`），剥离 `authorization`/`cookie`/`host`/`origin`，拒绝在 `POST /api/session` 与 `PATCH /api/session/{id}` 请求体中写入 `permissions` 字段，并按 `action: "shell"` / `resources: ["opencode api <method> <path>"]` 检查权限 [E: packages/core/src/codemode/api.ts:164-195] [E: packages/core/src/codemode/fetch.ts:127-222]。
- **`CodeModeApi.allowed` 白名单**（仅允许 `GET`/`POST`/`PUT`/`PATCH`/`DELETE`，刻意排除 `HEAD` 与 `OPTIONS` 防绕过 `opencode api get` 规则）[E: packages/core/src/codemode/api.ts:34-92]：
  - **Session**：`GET/POST /api/session`、`GET /api/session/active`、`GET/PATCH/DELETE /api/session/{sessionID}`、`/fork`、`/agent`、`/model`、`/prompt`、`/command`、`/synthetic`、`/compact`、`/interrupt`、`/generate`、`POST /api/experimental/session/{sessionID}/wait`、`GET /context`、`GET /diff`、`* /inbox*`、`GET /message*`、`GET /form*`、`POST /form/{formID}/reply`、`GET /permission*`、`GET /api/form`、`GET /api/permission/request`。
  - **调度与作业**：`* /api/experimental/automation*`、`GET /api/experimental/job`、`POST /api/experimental/job/{id}/cancel`。
  - **环境与发现**：`* /api/location*`、`* /api/project*`、`* /api/worktree*`、`* /api/vcs*`、`GET /api/info`、`GET /api/agent*`、`GET /api/command`、`GET /api/skill`、`GET /api/model*`、`GET /api/provider*`、`GET /api/reference`、`GET /api/experimental/usage/limits`、`GET /api/mcp`、`GET /api/mcp/resource`、`POST /api/experimental/mcp/{server}/{connect,disconnect}`、`GET /api/plugin`、`POST /api/plugin/check`。
  - **生成与 Blob**：`* /api/experimental/generate/*`、`* /api/experimental/blob*`。

## `CodeModeJob` 与 `CodeModeAgents`

- **自动后台化（`CodeModeJob`）**：仅当 `full_codemode` 开启时生效，创建 `cm_<id>` 作业；默认等待 `BLOCK_TIMEOUT = "2 minutes"`（可被 `FullInput.timeout` 覆盖，或由 `background: true` 立即返回），超时后转入后台并通过 `deliver` 发送 `<background-result kind="codemode" id="..." state="...">` synthetic 通知，消息 ID 为 `msg_<id>` [E: packages/core/src/codemode/job.ts:22-38] [E: packages/core/src/codemode/job.ts:134-184] [E: packages/core/src/codemode/job.ts:248-328]。
- **多 Agent 编排（`CodeModeAgents`）**：在 `codemode_agents` 开启时注册实现；`agent()` 是 durable 调用（子会话元数据标记 `kind: "agent"` 与 `runID`，重启后可重连），`agent.start()` 是 worker 句柄（`kind: "worker"`，持久化 `closed` 标记防误唤醒），带 schema 的子会话仅通过 `structured_output` 工具返回结构化结果 [E: packages/core/src/codemode/agents.ts:23-41] [E: packages/core/src/codemode/agents.ts:203-214]。

## Sources

- `packages/codemode/src/index.ts`
- `packages/codemode/src/codemode/codemode.ts`
- `packages/codemode/src/codemode/tool-runtime.ts`
- `packages/codemode/src/codemode/extension.ts`
- `packages/core/src/codemode/tool.ts`
- `packages/core/src/codemode/catalog.ts`
- `packages/core/src/codemode/repl.ts`
- `packages/core/src/codemode/sql.ts`
- `packages/core/src/codemode/snapshots.ts`
- `packages/core/src/codemode/snapshot-file.ts`
- `packages/core/src/codemode/snapshot-sweep.ts`
- `packages/core/src/codemode/zstd.ts`
- `packages/core/src/codemode/zstd.bun.ts`
- `packages/core/src/codemode/fetch.ts`
- `packages/core/src/codemode/api.ts`
- `packages/core/src/codemode/bun.ts`
- `packages/core/src/codemode/path.ts`
- `packages/core/src/codemode/job.ts`
- `packages/core/src/codemode/agents.ts`

## 相关

- [Tool 注册与执行子系统（V2）](./v2.md)
- [工具输出截断与文件留存（ToolOutput）](./output-bounding.md)
- [Execute 工具](../../surface/tools/execute.md)
- [后台作业子系统](../execution/background.md)
- [权限子系统（V2）](../execution/permissions-v2.md)
- [子 Agent 与后台通知](../session-v2/subagents-background.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [工具接口规范](../../reference/tool-interface.md)
- [内置工具目录](../../reference/tool-catalog.md)
