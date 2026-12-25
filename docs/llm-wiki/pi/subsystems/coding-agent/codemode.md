---
id: subsys.coding-agent.codemode
title: coding-agent Codemode 与 tool_search
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/extensions/index.ts
  - packages/coding-agent/src/extensions/codemode/index.ts
  - packages/coding-agent/src/extensions/codemode/tool.ts
  - packages/coding-agent/src/extensions/codemode/execute.ts
  - packages/coding-agent/src/extensions/codemode/execute.lazy.ts
  - packages/coding-agent/src/extensions/codemode/renderer.ts
  - packages/coding-agent/src/extensions/codemode/worker.ts
  - packages/coding-agent/src/extensions/tool-search/index.ts
  - packages/coding-agent/src/extensions/tool-search/tool.ts
  - packages/coding-agent/src/extensions/mcp/index.ts
  - packages/coding-agent/src/extensions/mcp/tools.ts
  - packages/coding-agent/src/core/mcp-servers.ts
  - packages/coding-agent/src/core/nested-tool-calls.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/core/extensions/wrapper.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/settings-schema.ts
  - packages/coding-agent/src/core/settings-defaults.ts
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/utils/output-files.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/config.ts
  - packages/coding-agent/src/main.ts
  - packages/ai/src/types.ts
  - packages/ai/src/api/openrouter-images.ts
  - packages/ai/src/providers/radius.ts
  - packages/codemode/src/runtime/execution.ts
  - packages/codemode/src/runtime/prelude-source.ts
  - packages/codemode/src/discovery.ts
  - packages/coding-agent/test/codemode-worker-config.test.ts
  - packages/coding-agent/test/codemode-worker-admission.test.ts
  - packages/coding-agent/test/suite/agent-session-codemode.test.ts
  - packages/coding-agent/test/suite/agent-session-mcp.test.ts
  - packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts
symbols:
  - builtInExtensions
  - createCodemodeExtension
  - createCodemodeToolDefinition
  - createCodemodeTool
  - createCodemodeSection
  - executeCodemode
  - loadCodemodeExecutor
  - readCodemodeStore
  - createToolSearchExtension
  - createToolSearchToolDefinition
  - NestedToolCallRunner
  - getCodemodeWorkerSpecifier
  - resolveCodemodeWorkerSpecifier
  - CODEMODE_TOOL_NAME
  - TOOL_SEARCH_TOOL_NAME
related:
  - surface.codemode.overview
  - subsys.codemode.runtime
  - subsys.coding-agent.mcp
  - surface.extensions.api
  - ref.tools-catalog
  - subsys.coding-agent.agent-session
  - subsys.coding-agent.extension-runner
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> coding-agent 的 Codemode / `tool_search` 子系统将独立包 `@earendil-works/pi-codemode` 的 `CodemodeSandbox` 接到产品会话：内置 replaceable 扩展注册 `codemode` 与 `tool_search` 两个 `model-only` 工具（均 `defaultActive: false`）。v1.11.0 采用固定精简描述（`CODEMODE_DESCRIPTION`）+ 动态 `codemode` 系统提示段，引入 `api()` 统一查询、namespace `aliases`、`pi.registerPendingNamespace()`/`pi.getPendingNamespaces()` 延迟等待、`reachesTools`、`directCallError`、worker 池排队（`PI_CODEMODE_MAX_WORKERS`）、工具行计时器、`tools.read()` 图片返回与落盘、`models.classify()` 图片与 `responseId`，以及 `models.generateImages()` `{ aspectRatio, size }`。[E: packages/coding-agent/src/extensions/codemode/tool.ts:266] [E: packages/coding-agent/src/extensions/codemode/tool.ts:271] [E: packages/coding-agent/src/extensions/codemode/tool.ts:273] [E: packages/coding-agent/src/extensions/codemode/execute.ts:70] [E: packages/coding-agent/src/core/tools/read.ts:33]

## 能回答的问题

- CLI 怎样把 `codemode` / `tool-search` 装成 replaceable builtin，第三方扩展怎样顶替它们？
- `codemode` 描述与动态 `codemode` 系统提示段如何协作，`inlineBudget` 默认值现在是多少？
- `reachesTools`、`directCallError`、`aliases`、`getPendingNamespaces()` 各自解决什么问题？
- `PI_CODEMODE_MAX_WORKERS` 排队与 `acquireWorker` 怎样避免并发 worker 失控？
- `tools.read()`、`image()` 落盘、`models.classify()`、`models.generateImages()` 的 v1.11.0 契约是什么？
- `tool_search` 怎样用 `searchCatalog()` 与 `isMcpInputSchemaDeclarable()` 加载可声明的 deferred 工具？

## 职责边界

本节点覆盖 **coding-agent 产品装配**：扩展注册、动态 `codemode` prompt section、`prepareCodemodeLoadout`、`directCallError`、worker 准入队列、pending namespace 协调、`models.*` 桥接、`tool_search` 激活与 `NestedToolCallRunner`。QuickJS VM / `discovery.ts` / `ranking.ts` / `names.ts` 的权威节点是 [subsys.codemode.runtime](../codemode/runtime.md)；MCP 连接与 `/mcp` 权威在 [subsys.coding-agent.mcp](mcp.md)；8 个内置工具仍以 [ref.tools-catalog](../../reference/tools-catalog.md) 为准。

`codemode` 与 `tool_search` 均为 `exposure: "model-only"`、`defaultActive: false`。[E: packages/coding-agent/src/extensions/codemode/tool.ts:266] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:102] [E: packages/coding-agent/src/extensions/codemode/index.ts:53] [E: packages/coding-agent/src/extensions/tool-search/index.ts:14] [E: packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts:168]

## 关键文件

- `packages/coding-agent/src/extensions/index.ts`：`builtInExtensions` 中 `codemode`、`tool-search`、`mcp` 均为 `replaceable: true, builtin: true`。[E: packages/coding-agent/src/extensions/index.ts:11] [E: packages/coding-agent/src/extensions/index.ts:12] [E: packages/coding-agent/src/extensions/index.ts:13]
- `packages/coding-agent/src/extensions/codemode/index.ts`：`createCodemodeExtension()`，在 `before_agent_start` 写入 `sections.codemode` 并快照 `listed` direct 工具。[E: packages/coding-agent/src/extensions/codemode/index.ts:37] [E: packages/coding-agent/src/extensions/codemode/index.ts:55] [E: packages/coding-agent/src/extensions/codemode/index.ts:59] [E: packages/coding-agent/src/extensions/codemode/index.ts:62]
- `packages/coding-agent/src/extensions/codemode/tool.ts`：`createCodemodeToolDefinition()`、`createCodemodeSection()`、`prepareCodemodeLoadout()`、`directCallError()`。[E: packages/coding-agent/src/extensions/codemode/tool.ts:175] [E: packages/coding-agent/src/extensions/codemode/tool.ts:222] [E: packages/coding-agent/src/extensions/codemode/tool.ts:249] [E: packages/coding-agent/src/extensions/codemode/tool.ts:255]
- `packages/coding-agent/src/extensions/codemode/execute.lazy.ts` + `execute.ts`：懒加载沙箱执行器、worker 准入队列、pending namespace 等待、`api()`/`searchTools()`/`describeTool()`/`describeNamespace()`、`models.*`、`saveImages()` 与 `truncateOutput()`。[E: packages/coding-agent/src/extensions/codemode/execute.lazy.ts:2] [E: packages/coding-agent/src/extensions/codemode/execute.ts:70] [E: packages/coding-agent/src/extensions/codemode/execute.ts:534] [E: packages/coding-agent/src/extensions/codemode/execute.ts:759] [E: packages/coding-agent/src/extensions/codemode/execute.ts:841] [E: packages/coding-agent/src/extensions/codemode/execute.ts:883]
- `packages/coding-agent/src/extensions/codemode/renderer.ts`：高亮脚本、折叠 nested 行与调用耗时计时器（`startToolTimer` / `toolTimerText`）。[E: packages/coding-agent/src/extensions/codemode/renderer.ts:76] [E: packages/coding-agent/src/extensions/codemode/renderer.ts:107]
- `packages/coding-agent/src/extensions/codemode/worker.ts`：bundled 构建 worker 入口，仅 `import "@earendil-works/pi-codemode/worker"`。[E: packages/coding-agent/src/extensions/codemode/worker.ts:6]
- `packages/coding-agent/src/extensions/tool-search/tool.ts`：`createToolSearchToolDefinition()`，直接调用 `@earendil-works/pi-codemode/discovery` 的 `searchCatalog()` 并过滤 `isMcpInputSchemaDeclarable()`。[E: packages/coding-agent/src/extensions/tool-search/tool.ts:12] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:67] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:78]
- `packages/coding-agent/src/core/nested-tool-calls.ts`：`NestedToolCallRunner` 与 `NESTED_CALL_LIMITS`。[E: packages/coding-agent/src/core/nested-tool-calls.ts:26] [E: packages/coding-agent/src/core/nested-tool-calls.ts:189]
- `packages/coding-agent/src/config.ts`：`getQuickJSWasmPath()`、`resolveCodemodeWorkerSpecifier()`、`getCodemodeWorkerSpecifier()`。[E: packages/coding-agent/src/config.ts:519] [E: packages/coding-agent/src/config.ts:525] [E: packages/coding-agent/src/config.ts:543]

## 数据模型

- `CODEMODE_TOOL_NAME = "codemode"`、`TOOL_SEARCH_TOOL_NAME = "tool_search"`（扩展名为 `"tool-search"`）。[E: packages/coding-agent/src/extensions/codemode/tool.ts:48] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:17] [E: packages/coding-agent/src/extensions/index.ts:12]
- `CodemodeSettings`（定义在 `core/settings-schema.ts`）：`mode: "on" | "only"`，默认 `"on"`；`inlineBudget: number`，**v1.11.0 `SETTINGS_DEFAULTS.codemode.inlineBudget` 默认已改为 `0`**（不再是旧的 `3000`）。[E: packages/coding-agent/src/core/settings-schema.ts:182] [E: packages/coding-agent/src/core/settings-defaults.ts:62] [E: packages/coding-agent/src/core/settings-defaults.ts:63] [E: packages/coding-agent/src/core/settings-defaults.ts:64]
- `ToolNamespace` 支持 `aliases?: readonly string[]`（例如 MCP 的 `mcp__docs` 配 `aliases: ["docs"]`），供 `api()`、`describeNamespace()`、`searchTools()` 按短名查找。[E: packages/coding-agent/src/core/extensions/types.ts:565] [E: packages/coding-agent/src/core/extensions/types.ts:572]
- `PendingNamespace = { namespace: ToolNamespace; ready: Promise<void> }`：扩展经 `pi.registerPendingNamespace(ns, ready)` 登记，由 `pi.getPendingNamespaces()` 读取并在 `ready` settle 时自动移除。[E: packages/coding-agent/src/core/extensions/types.ts:586] [E: packages/coding-agent/src/core/extensions/loader.ts:455] [E: packages/coding-agent/src/core/extensions/loader.ts:467]
- `ToolDefinition.reachesTools?: (input) => "all" | readonly string[]`：`codemode` 返回 `[]`（脚本自己等待 pending namespace），`tool_search` 返回 `"all"`（MCP 扩展的 `tool_call` hook 据此等待所有 server）。[E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/extensions/codemode/tool.ts:271] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:104]
- `ToolDefinition.directCallError?: (toolName, loadout) => string | undefined`：`AgentSession` 把 `agent.missingToolError` 接到 `_directCallError()`；若模型把只能脚本调用的工具当直调发出，`codemode` 返回提示 ``await tools.<id>(args)``，而已在 `loadout.declared` 中的工具返回 `undefined`（防同批 `tool_search` 后误报）。[E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:750] [E: packages/coding-agent/src/extensions/codemode/tool.ts:249]
- `CodemodeStoreEntryData`（`customType: "codemode-store"`）在分支上从根 replay。[E: packages/coding-agent/src/extensions/codemode/tool.ts:51] [E: packages/coding-agent/src/extensions/codemode/execute.ts:335]

## 控制流

### 1. 扩展装配与 replaceable 规则

CLI `main()` 把 `builtInExtensions` 放在用户 `extensionFactories` 前面。[E: packages/coding-agent/src/main.ts:622] `omitReplacedExtensions()` 在非 replaceable 扩展注册同名 tool/command/flag 时丢弃 replaceable builtin。[E: packages/coding-agent/src/core/resource-loader.ts:150] [E: packages/coding-agent/src/core/resource-loader.ts:165]

### 2. 固定短描述与动态 `codemode` section

`describeScripts()` 直接复用 `pi-codemode/discovery` 的固定短文本 `CODEMODE_DESCRIPTION`（不再把工具列表拼进 tool description），仅附加 `models` 与 `CODEMODE_DOCS_PATH` 说明。[E: packages/coding-agent/src/extensions/codemode/tool.ts:134] [E: packages/coding-agent/src/extensions/codemode/tool.ts:137]

每次 `before_agent_start`：`createCodemodeExtension()` 快照当前 active `direct` 工具到 `listed`，并在 `codemode` 激活时调 `createCodemodeSection()` 写入 `event.systemPromptOptions.sections["codemode"]`（含 pending namespace 标记为 connecting；`deferred` 工具不列单工具名，仅列 namespace；`mode === "only"` 时同时强制内联 `listed` 中的 active direct 工具）。[E: packages/coding-agent/src/extensions/codemode/index.ts:55] [E: packages/coding-agent/src/extensions/codemode/index.ts:59] [E: packages/coding-agent/src/extensions/codemode/index.ts:62] [E: packages/coding-agent/src/extensions/codemode/tool.ts:175]

`prepareCodemodeLoadout()`：
- `mode === "on"`：仅给返回非纯文本输出（`describeToolOutput()` 非 `undefined`）的已声明 callable 工具追加 `Codemode: tools.<id>(args) resolves to ...`。[E: packages/coding-agent/src/extensions/codemode/tool.ts:222] [E: packages/coding-agent/src/extensions/codemode/tool.ts:238]
- `mode === "only"`：把 `listed` 中的 active `direct` 工具放入 `hiddenDeclarations`（未进入上一份 `codemode` section 的新增 direct 工具不会被隐藏）。[E: packages/coding-agent/src/extensions/codemode/tool.ts:226] [E: packages/coding-agent/src/extensions/codemode/tool.ts:228]

### 3. Worker 池排队与 `CodemodeSandbox`

1. `executeCodemode()`@`packages/coding-agent/src/extensions/codemode/execute.ts:534` 先 `parseCodemodeSource()`，再按 `Math.min(deadline, CODEMODE_WORKER_WAIT_MS)`（`CODEMODE_WORKER_WAIT_MS = 60_000`）调 `reserveCodemodeWorker()` 在全局 FIFO 队列申请槽位。[E: packages/coding-agent/src/extensions/codemode/execute.ts:78] [E: packages/coding-agent/src/extensions/codemode/execute.ts:87] [E: packages/coding-agent/src/extensions/codemode/execute.ts:607]
2. 全局并发上限由 `maxCodemodeWorkers()` 每次调用时读取环境变量 `PI_CODEMODE_MAX_WORKERS`（正整数），默认 `DEFAULT_MAX_CODEMODE_WORKERS = 2`（跨会话共享，允许取消旧 worker 未退出时起一个替补）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:67] [E: packages/coding-agent/src/extensions/codemode/execute.ts:70]
3. `new CodemodeSandbox({ ..., memoryLimitBytes: 256 MiB, wasm, workerUrl, acquireWorker })` 把槽位释放移交给 `acquireWorker` 返回的 `releaseCodemodeWorker`（在 worker 真实退出时才释放，而非结果 settle 时）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:65] [E: packages/coding-agent/src/extensions/codemode/execute.ts:654] 准入回归见 `test/codemode-worker-admission.test.ts`。[E: packages/coding-agent/test/codemode-worker-admission.test.ts:1]
4. 沙箱注入两类 globals：`createDiscoveryGlobals()`（包装 `DISCOVERY_GLOBALS = ["api", "searchTools", "describeTool", "describeNamespace"]`，按 `namedNamespaces()` 自动等待对应的 pending namespace，最长 `PENDING_WAIT_MS = 60_000`）与可选 `createModelGlobals()`。[E: packages/coding-agent/src/extensions/codemode/execute.ts:731] [E: packages/coding-agent/src/extensions/codemode/execute.ts:841] [E: packages/coding-agent/src/extensions/codemode/execute.ts:883]
5. `createPendingCalls()` 将 `pi.getPendingNamespaces()` 的名字传入 `pendingNamespaces`；脚本直接调未登记成员时先显示 running 行、等待 `ready`（最长 60s），再用 `findToolNamed()` 查找并执行。[E: packages/coding-agent/src/extensions/codemode/execute.ts:759]

### 4. `tools.read()` 图片返回、`models.*` 与输出落盘

- **`tools.read()` 图片块**：`core/tools/read.ts` 的 `readOutputSchema` 改为 `string | { type: "image", data, mimeType, note }`，脚本读取图片文件时通过 `structuredContent` 拿到可直接交给 `image()` 或 `models.classify()` / `models.generateImages()` 的图片块。[E: packages/coding-agent/src/core/tools/read.ts:33] [E: packages/coding-agent/src/core/tools/read.ts:298]
- **`image()` 落盘**：`saveImages()` 在 `truncateOutput()`（默认 `DEFAULT_MAX_OUTPUT_TOKENS = 10_000`）之后运行，按 `image/png|jpeg|gif|webp` 用 `writeOutputFile("pi-codemode", ext, bytes)`（mode `0o600`、`flag: "wx"`）写临时文件，相同 base64 只写一次，并在 image block 前插 `[Image saved to <path> (<mime>, <size>)]`；写失败只改标签为 `could not be saved` 不丢脚本结果。[E: packages/coding-agent/src/extensions/codemode/execute.ts:348] [E: packages/coding-agent/src/extensions/codemode/execute.ts:444] [E: packages/coding-agent/src/extensions/codemode/execute.ts:456] [E: packages/coding-agent/src/extensions/codemode/execute.ts:491] [E: packages/coding-agent/src/utils/output-files.ts:15] [E: packages/coding-agent/src/utils/output-files.ts:26]
- **`models.classify()`**：`checkClassifierContext()` 支持可选 `context.images`（image block 数组）；底层 `ClassifierResult` 携带可选 `responseId`（如 OpenRouter generation ID）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:185] [E: packages/coding-agent/src/extensions/codemode/execute.ts:974] [E: packages/ai/src/types.ts:740] [E: packages/ai/src/types.ts:776]
- **`models.generateImages()`**：新增第三参数选项校验 `checkImagesOptions()`，仅放行 `{ aspectRatio?, size? }`（未知键直接报错防 `apiKey` 透传）；并发上限 `MAX_CONCURRENT_MODEL_CALLS = 4`；`toModelInfo()` 会 `delete info.headers`。[E: packages/coding-agent/src/extensions/codemode/execute.ts:59] [E: packages/coding-agent/src/extensions/codemode/execute.ts:155] [E: packages/coding-agent/src/extensions/codemode/execute.ts:157] [E: packages/coding-agent/src/extensions/codemode/execute.ts:272] [E: packages/coding-agent/src/extensions/codemode/execute.ts:978] 底层 `pi-ai` 的 `KnownImageApi` 包含 `pi-image`（Radius `radiusProvider` 使用）、`openrouter-images`（`POST /api/v1/images`）与重命名后的 `openrouter-chat-images`。[E: packages/ai/src/types.ts:82] [E: packages/ai/src/api/openrouter-images.ts:13] [E: packages/ai/src/providers/radius.ts:27]

### 5. `tool_search`、nested 记录与行内计时

- `tool_search` 使用 `searchCatalog()` 排序 `codemode` / `deferred` 且尚未 active 的候选，并用 `isMcpInputSchemaDeclarable()` 排除属性名不合 provider 要求的工具。[E: packages/coding-agent/src/extensions/tool-search/tool.ts:67] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:78]
- `NestedToolCallRunner` 将 nested 调用记在 parent `toolResult.nestedCalls`（上限 256 次 / 单调用 8 KiB / 总 32 KiB / error 500 字）。[E: packages/coding-agent/src/core/nested-tool-calls.ts:26] [E: packages/coding-agent/src/core/agent-session.ts:1228]
- `renderer.ts` 通过 `startToolTimer(context)` / `toolTimerText(context, options.isPartial)` 在 codemode 工具行底部展示 `Elapsed` / `Took` 总耗时。[E: packages/coding-agent/src/extensions/codemode/renderer.ts:76] [E: packages/coding-agent/src/extensions/codemode/renderer.ts:107]

## Windows worker 加载

`getCodemodeWorkerSpecifier()` 调用 `resolveCodemodeWorkerSpecifier()`：`bun-binary` 返回相对 `"./src/extensions/codemode/worker.ts"`（回归 `#10204`）；`bundled-node` 读出 `./codemode-worker.js` 缓存为 `data:text/javascript;base64,...`（`#10439`）；`unbundled` 返回 `undefined` 回落到 `pi-codemode` 默认 worker。[E: packages/coding-agent/src/config.ts:525] [E: packages/coding-agent/src/config.ts:543] [E: packages/coding-agent/test/codemode-worker-config.test.ts:7]

## Gotcha

- 原独立 `tool_search` 单测文件已移除，不再引用。
- `SETTINGS_DEFAULTS.codemode.inlineBudget` 现为 `0`（仅列命名空间与未分组工具名，按需 `api()` 查询），不是旧的 `3000`。[E: packages/coding-agent/src/core/settings-defaults.ts:64]
- `mode: "only"` 只隐藏上一份 `codemode` section 中已列出的 active direct 工具，防止运行中新增的 direct 工具在没有声明处被意外藏掉。[E: packages/coding-agent/src/extensions/codemode/tool.ts:226]
- `models.generateImages()` 未通过 `image(block)` 显示生成图片时，结果尾部追加提示。[E: packages/coding-agent/src/extensions/codemode/execute.ts:694]
- 失败脚本保留 partial output 并追加 `Script error:` 及失败前 nested call 摘要（不会回滚）；准入排队超时（60s）则报告 `The script did not start.`。[E: packages/coding-agent/src/extensions/codemode/execute.ts:421] [E: packages/coding-agent/src/extensions/codemode/execute.ts:617]

## 跨包边界

- **pi-codemode**（[subsys.codemode.runtime](../codemode/runtime.md)）：`CodemodeSandbox`、`discovery.ts`、`names.ts`、`MAX_OUTPUT_*`、`parseCodemodeSource`。
- **pi-mcp**（[subsys.mcp.client](../mcp/client.md)）与 [subsys.coding-agent.mcp](mcp.md)：`isMcpInputSchemaDeclarable`、`registerPendingNamespace`、`reachesTools` 与 `aliases`。
- **pi-ai**：`KnownImageApi`（`openrouter-images` / `openrouter-chat-images` / `pi-image`）、`ClassifierContext.images`、`ClassifierResult.responseId`。[E: packages/ai/src/types.ts:82] [E: packages/ai/src/types.ts:740] [E: packages/ai/src/types.ts:776]
- **Extension API**（[surface.extensions.api](../../surface/extensions/api.md)）与 [subsys.coding-agent.agent-session](agent-session.md)：`registerPendingNamespace`、`directCallError`、`reachesTools`、`createToolContext`。

## Sources

- packages/coding-agent/src/extensions/index.ts
- packages/coding-agent/src/extensions/codemode/index.ts
- packages/coding-agent/src/extensions/codemode/tool.ts
- packages/coding-agent/src/extensions/codemode/execute.ts
- packages/coding-agent/src/extensions/codemode/execute.lazy.ts
- packages/coding-agent/src/extensions/codemode/renderer.ts
- packages/coding-agent/src/extensions/codemode/worker.ts
- packages/coding-agent/src/extensions/tool-search/index.ts
- packages/coding-agent/src/extensions/tool-search/tool.ts
- packages/coding-agent/src/extensions/mcp/index.ts
- packages/coding-agent/src/extensions/mcp/tools.ts
- packages/coding-agent/src/core/mcp-servers.ts
- packages/coding-agent/src/core/nested-tool-calls.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/core/extensions/wrapper.ts
- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/resource-loader.ts
- packages/coding-agent/src/core/settings-schema.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/utils/output-files.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/config.ts
- packages/coding-agent/src/main.ts
- packages/ai/src/types.ts
- packages/ai/src/api/openrouter-images.ts
- packages/ai/src/providers/radius.ts
- packages/codemode/src/runtime/execution.ts
- packages/codemode/src/runtime/prelude-source.ts
- packages/codemode/src/discovery.ts
- packages/coding-agent/test/codemode-worker-config.test.ts
- packages/coding-agent/test/codemode-worker-admission.test.ts
- packages/coding-agent/test/suite/agent-session-codemode.test.ts
- packages/coding-agent/test/suite/agent-session-mcp.test.ts
- packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts

## 相关

- [surface.codemode.overview](../../surface/codemode/overview.md)
- [subsys.codemode.runtime](../codemode/runtime.md)
- [subsys.coding-agent.mcp](mcp.md)
- [surface.extensions.api](../../surface/extensions/api.md)
- [ref.tools-catalog](../../reference/tools-catalog.md)
- [subsys.coding-agent.agent-session](agent-session.md)
- [subsys.coding-agent.extension-runner](extension-runner.md)
