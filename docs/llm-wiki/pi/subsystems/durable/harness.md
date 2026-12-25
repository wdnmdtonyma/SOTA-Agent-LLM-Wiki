---
id: subsys.durable.harness
title: Durable Harness / tasks / tools / codemode / images
kind: subsystem
tier: T2
pkg: durable
source:
  - packages/durable/package.json
  - packages/durable/README.md
  - packages/durable/src/index.ts
  - packages/durable/src/tasks.ts
  - packages/durable/src/errors.ts
  - packages/durable/src/types.ts
  - packages/durable/src/truncate.ts
  - packages/durable/src/session/forks.ts
  - packages/durable/src/harness/harness.ts
  - packages/durable/src/harness/types.ts
  - packages/durable/src/harness/define.ts
  - packages/durable/src/harness/agent.ts
  - packages/durable/src/harness/registry.ts
  - packages/durable/src/harness/scheduler.ts
  - packages/durable/src/harness/submissions.ts
  - packages/durable/src/harness/generation.ts
  - packages/durable/src/harness/provider.ts
  - packages/durable/src/harness/tool.ts
  - packages/durable/src/harness/compaction.ts
  - packages/durable/src/harness/inbox.ts
  - packages/durable/src/harness/live.ts
  - packages/durable/src/harness/view.ts
  - packages/durable/src/harness/transcript.ts
  - packages/durable/src/harness/telemetry.ts
  - packages/durable/src/harness/usage.ts
  - packages/durable/src/codemode/index.ts
  - packages/durable/src/tool-search/index.ts
  - packages/durable/src/images/index.ts
  - packages/durable/src/images/node.ts
  - packages/durable/src/images/pi-images/node.ts
  - packages/durable/src/tools/index.ts
  - packages/durable/src/tools/env.ts
  - packages/durable/src/tools/bash.ts
  - packages/durable/src/tools/read.ts
  - packages/durable/src/tools/edit.ts
  - packages/durable/src/tools/write.ts
  - packages/durable/src/tools/image.ts
  - packages/durable/src/tools/image-processor.ts
  - packages/durable/src/tools/file-mutation-queue.ts
  - packages/agent/package.json
  - packages/agent/src/index.ts
  - packages/agent/CHANGELOG.md
  - packages/coding-agent/package.json
  - packages/coding-agent/src/core/session-manager.ts
symbols:
  - Harness
  - DEFAULT_HARNESS_IDENTITY
  - DURABLE_TELEMETRY_SCHEMA
  - createRegistry
  - defineTool
  - defineExtension
  - hook
  - hookTask
  - section
  - wrapTool
  - wrapSection
  - defineTask
  - GenerationTask
  - ToolTask
  - NestedCallDoc
  - CompactionTask
  - ConversationTranscript
  - CodingTools
  - createCodingTools
  - createPowerShellTool
  - createCodemodeExtension
  - createToolSearchExtension
  - createPhotonImages
  - createNodePhotonImages
  - createNodePiImages
  - imageLimits
  - AgentDoc
  - LiveDoc
  - InboxDoc
  - UsageDoc
  - ProviderDoc
  - ProviderState
  - DEFAULT_PROGRESS_POLICY
  - DEFAULT_COMPACTION_POLICY
  - DEFAULT_RETRY_POLICY
  - DEFAULT_RESTART_LIMIT
related:
  - subsys.durable.runtime
  - subsys.durable.storage
  - subsys.roam.architecture
  - subsys.codemode.runtime
  - spine.layered-architecture
  - spine.agent-loop
  - ref.package-index
  - subsys.coding-agent.session-manager
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-durable`（v1.11.0）的 `Harness` 是可复用 durable agent harness：在一份 Session / Storage 上调度 conversation、generation、tool、compaction 与可休眠任务，并内置 `./codemode`、`./tool-search`、`./images` 与 `./tools` 扩展。它取代已从 `pi-agent-core` 删除的 `AgentHarness`，当前被 `apps/roam` 的会话 worker 实际采用，但**不是** `pi-coding-agent` 默认的 `SessionManager` JSONL CLI。

## 能回答的问题

- `Harness.open()`、`createRegistry()`、`DEFAULT_HARNESS_IDENTITY`、`DURABLE_TELEMETRY_SCHEMA` 各负责什么？
- 现行 `pi.*` 内置文档有哪些，`ProviderDoc` 在 fork 时如何隔离？
- `TaskScheduler` 如何处理崩溃恢复（`running` → `pending`）和 `sleeping` 休眠任务？
- `pi.generation`、`pi.tool`（含 `NestedCallDoc` 与 `OutputBuffer`）与 `pi.compaction` 怎样协同？
- `pi-durable` 内置了哪些可选扩展子路径（`./codemode`、`./tool-search`、`./images`、`./tools`）？
- `read` 工具现在支持图像了吗？`bash` / `powershell` 的 output window 与节流默认是多少？

## 职责边界

`@earendil-works/pi-durable` 根 barrel 导出 `Harness`、`DEFAULT_HARNESS_IDENTITY`、`DURABLE_TELEMETRY_SCHEMA`、`createRegistry`、`registryReader`、`configure`、`defineExtension` / `defineTool` / `hook` / `hookTask` / `section` / `wrapTool` / `wrapSection`、`defineTask`、内置 `GenerationTask` / `ToolTask` / `NestedCallDoc` / `CompactionTask`、`ConversationTranscript`，以及 `AgentDoc` / `LiveDoc` / `InboxDoc` / `UsageDoc` / `ProviderDoc` 和默认策略常量。[E: packages/durable/src/index.ts:24] [E: packages/durable/src/index.ts:25] [E: packages/durable/src/index.ts:26] [E: packages/durable/src/index.ts:29] [E: packages/durable/src/index.ts:34] [E: packages/durable/src/index.ts:39] [E: packages/durable/src/index.ts:40] [E: packages/durable/src/index.ts:49] [E: packages/durable/src/index.ts:55] [E: packages/durable/src/index.ts:56] [E: packages/durable/src/index.ts:60] [E: packages/durable/src/index.ts:62] [E: packages/durable/src/index.ts:70]

`@earendil-works/pi-agent-core` 1.0 已移除 `AgentHarness` 与 `./harness/*`，只保留 `Agent`、loop、proxy stream 与类型。[E: packages/agent/CHANGELOG.md:84] [E: packages/agent/src/index.ts:1] [E: packages/agent/package.json:8] `pi-durable` 不依赖 `pi-agent-core`。[E: packages/durable/package.json:186]

原先位于 `packages/durable/src/harness/` 的 `events.ts`（旧 `watchEvents()`）与 `output.ts` 已删除：`OutputBuffer`、`Progress`、`boundOutput` 与 `PROGRESS_BYTES_PER_SECOND` 已上移至 `@earendil-works/chord/output`。[E: packages/durable/src/harness/tool.ts:6] [E: packages/durable/src/harness/tool.ts:8] 转录消费改用 `ConversationTranscript` 与 `ConversationViews`。[E: packages/durable/src/harness/transcript.ts:61] [E: packages/durable/src/harness/view.ts:37] [E: packages/durable/src/harness/view.ts:150]

## 关键文件

- `packages/durable/src/harness/harness.ts`：`Harness.open()`、`HarnessImpl extends SessionImpl`、`DEFAULT_HARNESS_IDENTITY`。[E: packages/durable/src/harness/harness.ts:199] [E: packages/durable/src/harness/harness.ts:218] [E: packages/durable/src/harness/harness.ts:635]
- `packages/durable/src/harness/types.ts`：`Harness` / `Conversation` / `ConversationHandle` / `ToolRegistration` / `HarnessOptions` / `ProgressPolicy` / `CompactionReason`。[E: packages/durable/src/harness/types.ts:195] [E: packages/durable/src/harness/types.ts:465] [E: packages/durable/src/harness/types.ts:773] [E: packages/durable/src/harness/types.ts:787] [E: packages/durable/src/harness/types.ts:868] [E: packages/durable/src/harness/types.ts:988] [E: packages/durable/src/harness/types.ts:1064]
- `packages/durable/src/harness/define.ts` & `tasks.ts`：`defineExtension` / `defineTool` / `section` / `hook` / `hookTask` / `wrapTool` / `wrapSection` / `defineTask`。[E: packages/durable/src/harness/define.ts:15] [E: packages/durable/src/harness/define.ts:22] [E: packages/durable/src/harness/define.ts:45] [E: packages/durable/src/tasks.ts:5]
- `packages/durable/src/harness/registry.ts`：`BUILTIN_TASKS = [GenerationTask, ToolTask, CompactionTask]` 与 `createRegistry()`。[E: packages/durable/src/harness/registry.ts:8] [E: packages/durable/src/harness/registry.ts:119]
- `packages/durable/src/harness/scheduler.ts`：`TaskScheduler`（支持 `pending` / `running` / `waiting` / `sleeping` / `completing` / `terminal` 与 `onWake` 外部定时器）。[E: packages/durable/src/harness/scheduler.ts:82] [E: packages/durable/src/harness/scheduler.ts:240] [E: packages/durable/src/harness/scheduler.ts:322] [E: packages/durable/src/harness/scheduler.ts:512] [E: packages/durable/src/harness/scheduler.ts:533]
- `packages/durable/src/harness/generation.ts` / `tool.ts` / `compaction.ts`：内置任务 `GenerationTask`、`ToolTask`（及 `NestedCallDoc`）、`CompactionTask`。[E: packages/durable/src/harness/generation.ts:186] [E: packages/durable/src/harness/tool.ts:152] [E: packages/durable/src/harness/tool.ts:172] [E: packages/durable/src/harness/compaction.ts:115]
- `packages/durable/src/harness/telemetry.ts`：`DURABLE_TELEMETRY_SCHEMA`（`pi.durable.submit` / `phase` / `report` / `entry` / `submission` / `checkpoint` / `replay` 等 span/event/metric）。[E: packages/durable/src/harness/telemetry.ts:50] [E: packages/durable/README.md:82]
- `packages/durable/src/harness/transcript.ts`：`ConversationTranscript`。[E: packages/durable/src/harness/transcript.ts:61]

## 数据模型

### 内置 Documents

每个 conversation 创建或 fork 时，`HarnessImpl.conversationCreated()` 播种 `LiveDoc`、`InboxDoc`、`UsageDoc`、`ProviderDoc`，随后 `createAgent()` 写入 `AgentDoc`，最后执行宿主 `conversationCreated` 钩子。[E: packages/durable/src/harness/harness.ts:504] [E: packages/durable/src/harness/harness.ts:505] [E: packages/durable/src/harness/harness.ts:508] [E: packages/durable/src/harness/harness.ts:509]

| token | kind | version / 语义 |
| --- | --- | --- |
| `AgentDoc` | `pi.agent` | v1；rewindable + `fork: "asOf"` [E: packages/durable/src/harness/agent.ts:47] [E: packages/durable/src/harness/agent.ts:51] [E: packages/durable/src/harness/agent.ts:52] |
| `LiveDoc` | `pi.live` | v4；`history: "latest"`、`fork: "initial"`；`pi.live.run` 仅能由 `pi.generation` 持有 [E: packages/durable/src/harness/live.ts:215] [E: packages/durable/src/harness/live.ts:217] [E: packages/durable/src/harness/live.ts:275] |
| `InboxDoc` | `pi.inbox` | v1；`history: "latest"` [E: packages/durable/src/harness/inbox.ts:39] [E: packages/durable/src/harness/inbox.ts:41] |
| `UsageDoc` | `pi.usage` | v1；`history: "latest"` [E: packages/durable/src/harness/usage.ts:18] [E: packages/durable/src/harness/usage.ts:20] |
| `ProviderDoc` | `pi.provider` | v1；`history: "latest"`、`fork: "initial"`，`initial()` 生成新 `uuidv7()` [E: packages/durable/src/harness/provider.ts:12] [E: packages/durable/src/harness/provider.ts:17] [E: packages/durable/src/harness/provider.ts:18] |

`prepareForkDocumentCopies` 仅复制 `source.fork === policy`（`"asOf" | "current"`）的文档，因此 fork 后的子 conversation 不会继承父级 `ProviderState.sessionId`。[E: packages/durable/src/session/forks.ts:75] `GenerationTask` 的 `streamSimple` 与 `CompactionTask` 的 `completeSimple` 均通过 `ensureProviderSessionId()` 传入该 `sessionId`。[E: packages/durable/src/harness/generation.ts:322] [E: packages/durable/src/harness/compaction.ts:186]

### 默认策略与 Identity / Telemetry

- `DEFAULT_RETRY_POLICY`：`maxRetries: 3, baseDelayMs: 2000, maxAgentDelayMs: 60000`。[E: packages/durable/src/harness/agent.ts:23]
- `DEFAULT_COMPACTION_POLICY`：`enabled: true, reserveTokens: 16384, keepRecentTokens: 20000, backgroundTokens: 32768`。[E: packages/durable/src/harness/agent.ts:30]
- `DEFAULT_PROGRESS_POLICY`：`partialIntervalMs: 100`、`outputIntervalMs: 100`、**`persistWithinMs: 1_000`**（支持 deferred persistence）。[E: packages/durable/src/harness/agent.ts:37] [E: packages/durable/src/harness/agent.ts:40] [E: packages/durable/src/harness/live.ts:272]
- `DEFAULT_RESTART_LIMIT = 5`：重启后持续崩溃的请求在上限后停止无限重试。[E: packages/durable/src/harness/agent.ts:61]
- `DEFAULT_HARNESS_IDENTITY`：`{ attribution: PI_ATTRIBUTION, client: "pi-durable" }`，通过 `HarnessOptions.identity` 覆盖。[E: packages/durable/src/harness/harness.ts:199]
- `HarnessOptions.telemetry` 接收 `@earendil-works/pi-telemetry` 的 `TelemetryContext`（默认 no-op），配合 `DURABLE_TELEMETRY_SCHEMA` 输出结构化 span / event / metric 与跨重启 `trace` carrier 传播。[E: packages/durable/src/harness/telemetry.ts:50] [E: packages/durable/README.md:82]

## 控制流

1. 应用调用 `createRegistry()` 并安装扩展（如 `CodingTools`、`createCodemodeExtension`、`createToolSearchExtension`、`createFitImagesExtension`）。[E: packages/durable/src/harness/registry.ts:119] [E: packages/durable/src/tools/index.ts:34]
2. `Harness.open(storage, options, context)` 校验 registry 包含三个 `BUILTIN_TASKS`，然后执行 `openTasks()`；恢复时将 surviving `running` task 重写为 `pending` 保留 checkpoint。[E: packages/durable/src/harness/harness.ts:635] [E: packages/durable/src/harness/harness.ts:642] [E: packages/durable/src/harness/scheduler.ts:512]
3. `root()` / `createConversation()` / `fork()` 创建会话并播种内置文档；`submit()` 走 `admitSubmission()`：`whenBusy: "reject"` 抛 `ConversationBusy`，`whenIdle: "reject"` 或 busy `continue` 分别抛 `ConversationIdle` / `ConversationBusy`。[E: packages/durable/src/harness/harness.ts:439] [E: packages/durable/src/harness/harness.ts:452] [E: packages/durable/src/harness/submissions.ts:66] [E: packages/durable/src/harness/submissions.ts:221] [E: packages/durable/src/harness/submissions.ts:265] [E: packages/durable/src/harness/submissions.ts:266] [E: packages/durable/src/harness/submissions.ts:269]
4. `GenerationTask` 调用 `runtime.models.streamSimple()`（直接对接 `pi-ai`，不经过 `pi-agent-core`），按 `partialIntervalMs` 刷写 `LiveDoc`；遇 `toolUse` 经 `startToolRound()` 并发或串行派发（任一工具 `executionMode === "sequential"` 或设置要求则整轮串行）。[E: packages/durable/src/harness/generation.ts:780] [E: packages/durable/src/harness/generation.ts:822] [E: packages/durable/src/harness/generation.ts:1217]
5. 遇 context overflow（`stopReason === "error" && isContextOverflow(message)`）且尚未压缩、策略启用且有可切分点时，创建 task-owned blocking `CompactionTask` 并等待，不走重试。[E: packages/durable/src/harness/generation.ts:884] [E: packages/durable/src/harness/generation.ts:897]
6. `ToolTask` 在执行前持久化 intent（`replay` 默认 `"unsafe"`），仅当存储记录与当前注册都是 `"safe"` 时恢复才重跑 `execute()`；嵌套工具调用结果记入 `NestedCallDoc` 并支持重放（触发 `pi.durable.replay` 事件）。[E: packages/durable/src/harness/tool.ts:152] [E: packages/durable/src/harness/tool.ts:231] [E: packages/durable/src/harness/tool.ts:281] [E: packages/durable/src/harness/tool.ts:1524]
7. `createCompaction()` 在传入 `owner` 时为 task-owned blocking；无 `owner` 时为 conversation-owned，非 `"manual"` 触发标记 `background: true`；`CompactionTask` 经 `completeSimple()` 生成摘要。[E: packages/durable/src/harness/compaction.ts:189] [E: packages/durable/src/harness/compaction.ts:253]
8. `Conversation.abort()` 调用 `abortConversation()` 并按 `background` 开关决定是否穿过 background 边界；`withdrawQueuedInputs()` 撤回排队输入；`close()` 在 `beforeClose()` 中 `this.#tasks.join()` 后再清理 provider 会话资源并关库。[E: packages/durable/src/harness/harness.ts:180] [E: packages/durable/src/harness/harness.ts:466] [E: packages/durable/src/harness/harness.ts:467] [E: packages/durable/src/harness/inbox.ts:199]

## 内置扩展子路径：`./codemode`、`./tool-search`、`./images`、`./tools`

| subpath | 核心导出 | 作用 |
| --- | --- | --- |
| `./codemode` | `createCodemodeExtension`、`createCodemodeTool`、`CODEMODE_TOOL_NAME`、`CodemodeStoreDoc`、`discoveryCatalog`、`namespacesOf` | 将 Durable 工具与命名空间暴露给 `pi-codemode` 沙箱脚本执行 [E: packages/durable/package.json:27] [E: packages/durable/src/codemode/index.ts:1] |
| `./tool-search` | `createToolSearchExtension`、`createToolSearchTool`、`TOOL_SEARCH_TOOL_NAME`、`DEFAULT_TOOL_SEARCH_LIMIT` | 按需检索注册工具并动态激活 [E: packages/durable/package.json:33] [E: packages/durable/src/tool-search/index.ts:1] |
| `./images` / `./images/node` / `./images/cloudflare` | `createPhotonImages`、`createNodePhotonImages` | 基于 `@silvia-odwyer/photon`（WASM）的 EXIF 旋正与压缩 `ImageProcessor` [E: packages/durable/package.json:45] [E: packages/durable/src/images/index.ts:30] [E: packages/durable/src/images/node.ts:26] |
| `./images/pi-images` / `node` / `cloudflare` | `createNodePiImages` | 可按 burst 释放实例的 `@earendil-works/pi-images` 处理器（Pi Roam worker 使用） [E: packages/durable/package.json:69] [E: packages/durable/src/images/pi-images/node.ts:25] |
| `./images/fit` | `createFitImagesExtension`、`fitImages` | 按模型图片上限自动适配输入图像 [E: packages/durable/package.json:51] |
| `./tools` | `CodingTools`、`createCodingTools`、`createReadTool`、`createWriteTool`、`createEditTool`、`createBashTool`、`createPowerShellTool`、`imageLimits` | 可选编码工具扩展（默认不自动安装） [E: packages/durable/package.json:39] [E: packages/durable/src/tools/index.ts:34] [E: packages/durable/src/tools/index.ts:46] |

### `./tools` 行为要点

- `read`（`createReadTool`）：默认值 `DEFAULT_MAX_LINES = 2000`、`DEFAULT_MAX_BYTES = 50 * 1024`。[E: packages/durable/src/truncate.ts:12] [E: packages/durable/src/truncate.ts:13] **已支持图像读取**（`jpg, png, gif, webp`，传入 `options.images` 时加 `bmp`）：按 magic 检测后走 `readImage()` 适配并作为 `ImageContent` 返回；无法内联或超限则返回 `unsupported_image` 错误诊断。[E: packages/durable/src/tools/read.ts:119] [E: packages/durable/src/tools/read.ts:150] [E: packages/durable/src/tools/read.ts:177] [E: packages/durable/src/tools/read.ts:250]
- `write` / `edit`（`createWriteTool` / `createEditTool`）：经 `withFileMutationQueue` 在进程内按 `env.id` + canonical path 串行化写入，并申报 `subject: ({ path }) => ({ path })` 供 code mode 摘要显示。[E: packages/durable/src/tools/write.ts:19] [E: packages/durable/src/tools/write.ts:31] [E: packages/durable/src/tools/edit.ts:96] [E: packages/durable/src/tools/edit.ts:110] [E: packages/durable/src/tools/file-mutation-queue.ts:33]
- `bash` / `powershell`（`createBashTool` / `createPowerShellTool`）：`outputLimits` 设 `retain: "tail"`，`onOutput` 将 `info.skipped` 透传给 `api.output()`，并按 `api.outputWindow`（含 `PROGRESS_BYTES_PER_SECOND` 与 `settings.progress.outputIntervalMs`）控制输出采样窗口。[E: packages/durable/src/tools/bash.ts:137] [E: packages/durable/src/tools/bash.ts:140] [E: packages/durable/src/tools/bash.ts:189] [E: packages/durable/src/tools/bash.ts:196] [E: packages/durable/src/harness/tool.ts:816] [E: packages/durable/src/harness/tool.ts:822] [E: packages/durable/src/harness/tool.ts:1142]
- 所有文件与命令工具均经 `requireEnv(api)` 访问 `ExecutionEnv`，未配置 `HarnessOptions.env` 时抛 `No execution environment is configured`。[E: packages/durable/src/tools/env.ts:5] [E: packages/durable/src/tools/env.ts:6]

## gotcha

- **不要**再引用已删除的 `packages/durable/src/harness/events.ts`、`packages/durable/src/harness/output.ts`、`packages/coding-agent/src/experimental/**` 或 `packages/agent/src/harness/**`。
- `pi-coding-agent` 仍不依赖 `pi-durable`，产品 CLI 默认路径依然是 `SessionManager` v3 JSONL。[E: packages/coding-agent/package.json:44] [E: packages/coding-agent/src/core/session-manager.ts:41] 默认 `pi` CLI 未来是否迁移到 `Harness`：`[U]`。
- `Harness.open()` 必须传入含三个 `BUILTIN_TASKS` 的 registry（即 `createRegistry()` 产物）。[E: packages/durable/src/harness/harness.ts:642]
- `read` 工具的图像支持只有在格式为内联且符合限制（或传入 `options.images` 处理器）时才成功，否则仍报 `unsupported_image`。[E: packages/durable/src/tools/read.ts:150] [E: packages/durable/src/tools/read.ts:250]
- `tool.replay` 默认 `"unsafe"`，崩溃恢复不自动重跑带副作用的工具。[E: packages/durable/src/harness/tool.ts:231]

## 跨包边界

- **依赖** [subsys.durable.runtime](runtime.md)（`HarnessImpl extends SessionImpl`）与 [subsys.durable.storage](storage.md)（任意 `Storage`）。
- **依赖** Chord（含 `@earendil-works/chord/output`）、`pi-ai`、[subsys.codemode.runtime](../codemode/runtime.md)、`pi-images`、`pi-schema`、`pi-telemetry`、`@silvia-odwyer/photon`。[E: packages/durable/package.json:186]
- **被依赖**：`apps/roam` 会话 worker（见 [subsys.roam.architecture](../roam/architecture.md)）通过 `pi.harness` 插件运行 `Harness` + `StoreStorage` + `createCodemodeExtension` + `createNodePiImages`。
- **对照** [spine.agent-loop](../../spine/agent-loop.md)：`GenerationTask` 与 `pi-agent-core` 的 `runAgentLoop` 平行，互不调用。

## Sources

- packages/durable/package.json
- packages/durable/README.md
- packages/durable/src/index.ts
- packages/durable/src/tasks.ts
- packages/durable/src/errors.ts
- packages/durable/src/types.ts
- packages/durable/src/truncate.ts
- packages/durable/src/session/forks.ts
- packages/durable/src/harness/harness.ts
- packages/durable/src/harness/types.ts
- packages/durable/src/harness/define.ts
- packages/durable/src/harness/agent.ts
- packages/durable/src/harness/registry.ts
- packages/durable/src/harness/scheduler.ts
- packages/durable/src/harness/submissions.ts
- packages/durable/src/harness/generation.ts
- packages/durable/src/harness/provider.ts
- packages/durable/src/harness/tool.ts
- packages/durable/src/harness/compaction.ts
- packages/durable/src/harness/inbox.ts
- packages/durable/src/harness/live.ts
- packages/durable/src/harness/view.ts
- packages/durable/src/harness/transcript.ts
- packages/durable/src/harness/telemetry.ts
- packages/durable/src/harness/usage.ts
- packages/durable/src/codemode/index.ts
- packages/durable/src/tool-search/index.ts
- packages/durable/src/images/index.ts
- packages/durable/src/images/node.ts
- packages/durable/src/images/pi-images/node.ts
- packages/durable/src/tools/index.ts
- packages/durable/src/tools/env.ts
- packages/durable/src/tools/bash.ts
- packages/durable/src/tools/read.ts
- packages/durable/src/tools/edit.ts
- packages/durable/src/tools/write.ts
- packages/durable/src/tools/image.ts
- packages/durable/src/tools/image-processor.ts
- packages/durable/src/tools/file-mutation-queue.ts
- packages/agent/package.json
- packages/agent/src/index.ts
- packages/agent/CHANGELOG.md
- packages/coding-agent/package.json
- packages/coding-agent/src/core/session-manager.ts

## 相关

- [subsys.durable.runtime](runtime.md) - Session kernel、document tokens、signals 与 `./env`。
- [subsys.durable.storage](storage.md) - Memory / IndexedDB / JSONL / SQLite / Cloudflare DO / `StoreStorage`。
- [subsys.roam.architecture](../roam/architecture.md) - Pi Roam worker 如何集成 `Harness`、`StoreStorage` 与 code mode。
- [subsys.codemode.runtime](../codemode/runtime.md) - QuickJS WASM sandbox。
- [spine.layered-architecture](../../spine/layered-architecture.md) - 可复用 harness 位于 `pi-durable`。
- [spine.agent-loop](../../spine/agent-loop.md) - 与 `GenerationTask` 平行的 `runAgentLoop`。
- [ref.package-index](../../reference/package-index.md) - 包与导出清单。
- [subsys.coding-agent.session-manager](../coding-agent/session-manager.md) - 产品 JSONL `SessionManager` v3。
