---
id: surface.codemode.overview
title: Codemode 脚本工具
kind: surface
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/extensions/codemode/index.ts
  - packages/coding-agent/src/extensions/codemode/tool.ts
  - packages/coding-agent/src/extensions/codemode/execute.ts
  - packages/coding-agent/src/extensions/codemode/execute.lazy.ts
  - packages/coding-agent/src/extensions/codemode/renderer.ts
  - packages/coding-agent/src/extensions/codemode/worker.ts
  - packages/coding-agent/src/utils/output-files.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/docs/codemode.md
  - packages/coding-agent/src/core/settings-schema.ts
  - packages/coding-agent/src/core/settings-defaults.ts
  - packages/coding-agent/src/extensions/index.ts
  - packages/coding-agent/src/extensions/tool-search/index.ts
  - packages/coding-agent/src/extensions/tool-search/tool.ts
  - packages/coding-agent/src/extensions/mcp/index.ts
  - packages/coding-agent/src/extensions/mcp/tools.ts
  - packages/coding-agent/src/core/mcp-servers.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/nested-tool-calls.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/read.ts
  - packages/ai/src/types.ts
  - packages/ai/src/api/openrouter-images.ts
  - packages/ai/src/providers/radius.ts
  - packages/codemode/src/discovery.ts
  - packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts
  - packages/coding-agent/test/suite/agent-session-mcp.test.ts
symbols:
  - createCodemodeExtension
  - createCodemodeToolDefinition
  - createCodemodeTool
  - createCodemodeSection
  - executeCodemode
  - CODEMODE_TOOL_NAME
  - CodemodeSettings
  - CodemodeMode
  - CodemodeToolInput
  - createToolSearchExtension
  - TOOL_SEARCH_TOOL_NAME
related:
  - subsys.coding-agent.codemode
  - subsys.codemode.runtime
  - surface.mcp.overview
  - surface.tools.bash
  - ref.coding-agent.config-keys
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.codemode.overview` 是 pi-coding-agent 的 **codemode** 可见面：模型写一段 JavaScript，在 QuickJS sandbox 里调用其它 tools（含返回图片块的 `tools.read()`）以及 `models.classify()` / `models.generateImages()`，只有脚本输出进入 LLM context。v1.11.0 改用稳定短描述（`CODEMODE_DESCRIPTION`）+ 动态 `codemode` 系统提示段（`inlineBudget` 默认 `0`），以 `api()` 作为统一工具查询入口，并在工具行显示 `Elapsed`/`Took` 耗时与在误用直调时返回 `directCallError` 提示。[E: packages/coding-agent/src/extensions/codemode/tool.ts:137] [E: packages/coding-agent/src/extensions/codemode/tool.ts:249] [E: packages/coding-agent/src/core/settings-defaults.ts:64] [E: packages/coding-agent/src/extensions/codemode/renderer.ts:107]

## 能回答的问题

- `codemode` 的 wire name、参数、固定短描述与动态 `codemode` section 是什么？
- `settings.codemode.mode`（`on` / `only`）与 `inlineBudget`（默认 `0`）怎样控制模型看到的声明？
- 脚本里有哪些 globals（`api()`、`tools.read()` 图片块、`image()` 落盘、`store()`/`load()`、`models.*`）？
- `models.classify()`（`images` / `responseId`）与 `models.generateImages()`（`{ aspectRatio, size }`、Radius / OpenRouter `/images`）怎么用？
- 误把仅脚本可达工具当直调发出时模型看到什么报错？`PI_CODEMODE_MAX_WORKERS` 控制什么？
- 默认 MCP `exposure: "codemode"` 如何与 `codemode` 和 `tool_search` 协作？

## 1 Identity

模型看到的 tool name 为 `codemode`（`CODEMODE_TOOL_NAME`），唯一参数为 `code: string`（`"Raw JavaScript source."`）。[E: packages/coding-agent/src/extensions/codemode/tool.ts:48] [E: packages/coding-agent/src/extensions/codemode/tool.ts:96]

`createCodemodeToolDefinition()` 设置 `exposure: "model-only"`、`reachesTools: () => []`（脚本自己等待 pending namespace）、`directCallError`（把误直调指向 ``await tools.<id>(args)``）、`prepareLoadout`、`constrainedSampling`（`CODEMODE_SOURCE_GRAMMAR`），并经 `loadCodemodeExecutor()` 懒加载沙箱。[E: packages/coding-agent/src/extensions/codemode/tool.ts:249] [E: packages/coding-agent/src/extensions/codemode/tool.ts:255] [E: packages/coding-agent/src/extensions/codemode/tool.ts:266] [E: packages/coding-agent/src/extensions/codemode/tool.ts:271] [E: packages/coding-agent/src/extensions/codemode/tool.ts:273] [E: packages/coding-agent/src/extensions/codemode/execute.lazy.ts:2] `createCodemodeTool()` 封装为普通 `AgentTool`。[E: packages/coding-agent/src/extensions/codemode/tool.ts:282]

## 2 入口与装配

`builtInExtensions` 中 `codemode`、`tool-search`、`mcp` 为 `replaceable: true, builtin: true`。[E: packages/coding-agent/src/extensions/index.ts:11] [E: packages/coding-agent/src/extensions/index.ts:12] [E: packages/coding-agent/src/extensions/index.ts:13] `createCodemodeExtension()` 默认 `defaultActive: false`，可通过 `--tools`、`defaultTools`、`setActiveTools()` 或 MCP 扩展自动激活。[E: packages/coding-agent/src/extensions/codemode/index.ts:37] [E: packages/coding-agent/src/extensions/codemode/index.ts:53] [E: packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts:168] [E: packages/coding-agent/src/extensions/mcp/index.ts:552]

会话运行中若安装被更新或删除，interactive mode 的 `maybeShowInstallChangeWarning()` 会在错误上提示重启。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:2440]

## 3 输入、短描述与脚本面

`code` 为 raw JavaScript，可选首行 `// @options:` 指定 `max_output_tokens`（默认 `10_000`）与 `timeout_ms`（默认 `Infinity`）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:348] [E: packages/coding-agent/src/extensions/codemode/execute.ts:605] VM heap 上限 `256 MiB`，全局并发 worker 队列默认 `2`（可用 `PI_CODEMODE_MAX_WORKERS` 覆盖，排队上限 `60_000` ms）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:65] [E: packages/coding-agent/src/extensions/codemode/execute.ts:67] [E: packages/coding-agent/src/extensions/codemode/execute.ts:70] [E: packages/coding-agent/src/extensions/codemode/execute.ts:78]

Tool description 现固定复用短文本 `CODEMODE_DESCRIPTION`（跨会话稳定，不列工具），引导模型先用 `api(...)` 查询，再附 `models` 与 `docs/codemode.md` 路径；待调用工具与命名空间改为写入动态 `codemode` 系统提示段（`createCodemodeSection()`）。[E: packages/coding-agent/src/extensions/codemode/tool.ts:134] [E: packages/coding-agent/src/extensions/codemode/tool.ts:137] [E: packages/coding-agent/src/extensions/codemode/index.ts:62] [E: packages/codemode/src/discovery.ts:69]

脚本可用 globals：
- **`api(...args)`**（主推）：一次查询多个 namespace（支持 `aliases`）、工具名（宽松拼写）或 `{ query, namespace?, limit? }`，返回紧凑 TypeScript；`searchTools()`、`describeTool()`、`describeNamespace()` 仍继续兼容。[E: packages/codemode/src/discovery.ts:42] [E: packages/coding-agent/src/extensions/codemode/execute.ts:841]
- **`tools.<name>(args)`**（含 pending namespace：对仍在连接的 MCP server 按名调用会等待其就绪，最长 60s）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:731] [E: packages/coding-agent/src/extensions/codemode/execute.ts:759]
- **`text()` / `image()` / `console.*` / `exit()` / `return` / `store()` / `load()` / `ALL_TOOLS`**。[E: packages/codemode/src/discovery.ts:69]

## 4 settings.codemode

`CodemodeSettings` 定义在 `core/settings-schema.ts`，完整目录见 [ref.coding-agent.config-keys](../../reference/config-keys.md)：[E: packages/coding-agent/src/core/settings-schema.ts:182]

| 键 | 代码默认 | 行为 |
|---|---|---|
| `codemode.mode` | `"on"` | `on`：为返回非纯文本输出且已声明的 callable 工具追加 `Codemode: tools.<id>(args) resolves to ...`；`only`：隐藏上一份 `codemode` section 已列出的 active direct 工具声明，改为在 `codemode` section 内联列出。[E: packages/coding-agent/src/core/settings-defaults.ts:63] [E: packages/coding-agent/src/extensions/codemode/tool.ts:222] [E: packages/coding-agent/src/extensions/codemode/tool.ts:226] |
| `codemode.inlineBudget` | **`0`** | `codemode` section 工具声明的估算 token 预算（v1.11.0 默认为 `0`，只列命名空间与未分组工具名，按需 `api()` 查询）。[E: packages/coding-agent/src/core/settings-defaults.ts:64] [E: packages/coding-agent/src/extensions/codemode/index.ts:31] |

## 5 Nested tools、`tools.read()` 图片与 LLM context

脚本调用经 `ctx.executeTool()` 走完整 tool pipeline；有 `outputSchema` 且带 `structuredContent` 的工具返回结构化对象，否则返回文本。[E: packages/coding-agent/src/extensions/codemode/execute.ts:522] [E: packages/coding-agent/src/extensions/codemode/execute.ts:578]
- [surface.tools.bash](../tools/bash.md) 返回 `bashOutputSchema` 对象。[E: packages/coding-agent/src/core/tools/bash.ts:57] [E: packages/coding-agent/src/core/tools/bash.ts:308]
- **`tools.read()` 读取图片文件**返回 `{ type: "image", data, mimeType, note }`（`readOutputSchema` 联合 `string` 与 image 对象），可直接传入 `image()`、`models.classify()` 或 `models.generateImages()`。[E: packages/coding-agent/src/core/tools/read.ts:33] [E: packages/coding-agent/src/core/tools/read.ts:298]

LLM context 只接收脚本主动输出与 `return` 值；nested 调用记在 parent `toolResult.nestedCalls`，不含 result payload。[E: packages/coding-agent/src/core/agent-session.ts:1228] [E: packages/coding-agent/src/core/nested-tool-calls.ts:61]

## 6 `models.classify` 与 `models.generateImages`

- `models.getModelsOfType` / `getAvailableOfType` / `getModelOfType` / `classify` / `generateImages` 由 `createModelGlobals()` 注入（每脚本并发上限 `4`；`toModelInfo()` 剔除 `headers`）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:59] [E: packages/coding-agent/src/extensions/codemode/execute.ts:157] [E: packages/coding-agent/src/extensions/codemode/execute.ts:883]
- **`models.classify(model, context)`**：`context` 支持可选 `images: ImageContent[]`；结果可选返回 `responseId`。[E: packages/coding-agent/src/extensions/codemode/execute.ts:185] [E: packages/ai/src/types.ts:740] [E: packages/ai/src/types.ts:776]
- **`models.generateImages(model, context, options?)`**：新增第三参数校验，只接受 `{ aspectRatio?, size? }`（如 `"16:9"`、`"1K"`/`"2K"`/`"4K"`，未知字段报错）。[E: packages/coding-agent/src/extensions/codemode/execute.ts:272] [E: packages/coding-agent/src/extensions/codemode/execute.ts:978] 底层支持 Radius（`pi-image`）与 OpenRouter 的两种图片 API：`openrouter-images`（`POST /api/v1/images`）与旧 chat-completions 版 `openrouter-chat-images`。[E: packages/ai/src/types.ts:82] [E: packages/ai/src/api/openrouter-images.ts:13] [E: packages/ai/src/providers/radius.ts:27]
- `image()` 落盘：每张图经 `writeOutputFile("pi-codemode", ext, bytes)`（mode `0o600`、`flag: "wx"`）保存为临时文件并在 image block 前插入 `[Image saved to <path> (<mime>, <size>)]`；写失败仅改变标签不丢脚本结果。[E: packages/coding-agent/src/extensions/codemode/execute.ts:456] [E: packages/coding-agent/src/utils/output-files.ts:15] [E: packages/coding-agent/src/utils/output-files.ts:26] [E: packages/coding-agent/test/suite/agent-session-mcp.test.ts:369]

## 7 与 MCP、`tool_search` 的协作

MCP 默认 `exposure: "codemode"` 被 `toToolExposure()` 映成 tool-level `"deferred"`，不列单工具名，仅在 `codemode` section 中以 namespace（含 `aliases`）呈现；MCP 扩展在存在 `codemode` server 时激活 `codemode`（除非 `autoEnableCodemode: false`）。[E: packages/coding-agent/src/extensions/mcp/tools.ts:47] [E: packages/coding-agent/src/extensions/mcp/index.ts:258] [E: packages/coding-agent/src/extensions/mcp/index.ts:552]

`tool_search` 声明 `reachesTools: () => "all"`，以 `searchCatalog()` 排序并通过 `isMcpInputSchemaDeclarable()` 过滤后加载匹配工具进下一轮模型声明；而脚本内 `api()` / `searchTools()` 不改变 active set。[E: packages/coding-agent/src/extensions/tool-search/tool.ts:67] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:78] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:104]

## 8 输出、计时器 renderer 与 store

`codemodeRenderers` 折叠展示最多 10 行高亮脚本、最近 8 条 nested calls 与 5 行输出，并在结果行尾部通过 `startToolTimer()` / `toolTimerText()` 显示实时 `Elapsed` 与完成后 `Took` 总耗时。[E: packages/coding-agent/src/extensions/codemode/renderer.ts:18] [E: packages/coding-agent/src/extensions/codemode/renderer.ts:19] [E: packages/coding-agent/src/extensions/codemode/renderer.ts:20] [E: packages/coding-agent/src/extensions/codemode/renderer.ts:76] [E: packages/coding-agent/src/extensions/codemode/renderer.ts:107]

`store()`/`load()` 按分支 `codemode-store` custom entry 持久化，仅在脚本成功时写入。[E: packages/coding-agent/src/extensions/codemode/tool.ts:51] [E: packages/coding-agent/src/extensions/codemode/execute.ts:335]

## 跨包关系

- [subsys.coding-agent.codemode](../../subsystems/coding-agent/codemode.md)：T2 内部装配、worker 排队与 pending namespace。
- [subsys.codemode.runtime](../../subsystems/codemode/runtime.md)：`@earendil-works/pi-codemode` 沙箱、discovery 与 declarations。
- [surface.mcp.overview](../mcp/overview.md)：MCP 配置与默认 exposure。
- [surface.tools.bash](../tools/bash.md)：返回 `bashOutputSchema` 结构化对象。
- [ref.coding-agent.config-keys](../../reference/config-keys.md)：`codemode.mode` 与 `codemode.inlineBudget`。

## Gotcha

- 原独立 `tool_search` 单测文件已移除，不再引用。
- `inlineBudget` 默认已改为 `0`；需要内联声明须显式配置。[E: packages/coding-agent/src/core/settings-defaults.ts:64]
- 若模型直接调用未声明但脚本可达的工具，`directCallError` 会提示改用 `codemode`；同批刚被 `tool_search` 激活的工具不触发此提示。[E: packages/coding-agent/src/extensions/codemode/tool.ts:249]
- `models.generateImages()` 的 `options` 不支持像素尺寸（如 `"1024x1536"`），文档要求 `"1K"` / `"2K"` / `"4K"`。[E: packages/coding-agent/docs/codemode.md:213]

## Sources

- packages/coding-agent/src/extensions/codemode/index.ts
- packages/coding-agent/src/extensions/codemode/tool.ts
- packages/coding-agent/src/extensions/codemode/execute.ts
- packages/coding-agent/src/extensions/codemode/execute.lazy.ts
- packages/coding-agent/src/extensions/codemode/renderer.ts
- packages/coding-agent/src/extensions/codemode/worker.ts
- packages/coding-agent/src/utils/output-files.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/docs/codemode.md
- packages/coding-agent/src/core/settings-schema.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/src/extensions/index.ts
- packages/coding-agent/src/extensions/tool-search/index.ts
- packages/coding-agent/src/extensions/tool-search/tool.ts
- packages/coding-agent/src/extensions/mcp/index.ts
- packages/coding-agent/src/extensions/mcp/tools.ts
- packages/coding-agent/src/core/mcp-servers.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/nested-tool-calls.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/ai/src/types.ts
- packages/ai/src/api/openrouter-images.ts
- packages/ai/src/providers/radius.ts
- packages/codemode/src/discovery.ts
- packages/coding-agent/test/suite/agent-session-tool-orchestration.test.ts
- packages/coding-agent/test/suite/agent-session-mcp.test.ts

## 相关

- [subsys.coding-agent.codemode](../../subsystems/coding-agent/codemode.md): coding-agent 内置 `codemode` 扩展与 `tool_search` 协作的 T2 走读。
- [subsys.codemode.runtime](../../subsystems/codemode/runtime.md): `@earendil-works/pi-codemode` QuickJS WASM sandbox。
- [surface.mcp.overview](../mcp/overview.md): MCP 用户面；`exposure` 默认 `codemode`。
- [surface.tools.bash](../tools/bash.md): 可被脚本 nested 调用的 `bash` tool 与 `outputSchema`。
- [ref.coding-agent.config-keys](../../reference/config-keys.md): `codemode.mode` / `codemode.inlineBudget` 的配置键目录。
