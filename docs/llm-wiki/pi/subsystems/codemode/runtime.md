---
id: subsys.codemode.runtime
title: pi-codemode QuickJS WASM sandbox
kind: subsystem
tier: T2
pkg: codemode
source:
  - packages/codemode/package.json
  - packages/codemode/README.md
  - packages/codemode/src/index.ts
  - packages/codemode/src/types.ts
  - packages/codemode/src/source.ts
  - packages/codemode/src/names.ts
  - packages/codemode/src/discovery.ts
  - packages/codemode/src/ranking.ts
  - packages/codemode/src/declarations.ts
  - packages/codemode/src/portable.ts
  - packages/codemode/src/cloudflare.ts
  - packages/codemode/src/wasm.ts
  - packages/codemode/src/runtime/execution.ts
  - packages/codemode/src/runtime/host.ts
  - packages/codemode/src/runtime/inline.ts
  - packages/codemode/src/runtime/remote.ts
  - packages/codemode/src/runtime/vm.ts
  - packages/codemode/src/runtime/worker.ts
  - packages/codemode/src/runtime/prelude-source.ts
  - packages/codemode/src/runtime/protocol.ts
  - packages/codemode/test/sandbox.test.ts
  - packages/codemode/test/source.test.ts
  - package.json
  - packages/coding-agent/package.json
symbols:
  - CodemodeSandbox
  - CodemodeSandboxBase
  - InlineCodemodeSandbox
  - RemoteCodemodeSandbox
  - CodemodeSandboxDurableObject
  - createInlineCodemodeSandbox
  - serveCodemodeRemote
  - startVm
  - CodemodeSandboxOptions
  - CodemodeSandboxBaseOptions
  - CodemodeExecuteOptions
  - CodemodeRunOptions
  - CodemodeRun
  - CodemodeResult
  - CodemodeTool
  - CodemodeToolContext
  - CodemodeOutputItem
  - CodemodeCall
  - CodemodeError
  - CodemodeErrorKind
  - CodemodeStoreWrites
  - parseCodemodeSource
  - ParsedCodemodeSource
  - CodemodeSourceOptions
  - CodemodeSourceError
  - CODEMODE_OPTIONS_PREFIX
  - CODEMODE_SOURCE_GRAMMAR
  - toCodemodeIdentifier
  - comparableName
  - findToolNamed
  - pendingNamespaceOf
  - DISCOVERY_GLOBALS
  - CODEMODE_DESCRIPTION
  - discover
  - codemodeSection
  - namedNamespaces
  - offeredToolsLine
  - searchCatalog
  - rankDocuments
  - MAX_OUTPUT_CHARS
  - MAX_OUTPUT_ITEMS
  - MAX_STORE_VALUE_CHARS
  - MAX_STORE_TOTAL_CHARS
  - DEFAULT_INTERRUPT_BUDGET
  - INLINE_MAX_STACK_SIZE
  - loadQuickJSWasm
  - renderDeclarations
  - renderToolSignature
  - renderToolSample
  - describeToolOutput
  - resolveSchemaRef
  - schemaToType
related:
  - spine.layered-architecture
  - ref.package-index
  - surface.codemode.overview
  - subsys.coding-agent.codemode
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-codemode`（**1.11.0**）在 QuickJS WASM VM 中执行模型写的 JavaScript：脚本仅能使用注入的 `tools` / globals，以及 `ALL_TOOLS`、`text`、`image`、`exit`、`store`、`load`、`console.*`。v1.11.0 抽离出共享宿主层 `runtime/execution.ts` 与共享 VM 驱动 `runtime/vm.ts`，提供三种沙箱：`CodemodeSandbox`（Node/Bun worker 线程）、`InlineCodemodeSandbox`（调用线程，`./portable`）与 `RemoteCodemodeSandbox`（远端 Durable Object / RPC，`./portable` + `./cloudflare`）。本包 `dependencies` 只有 `quickjs-wasi`，零其它 Pi workspace 依赖。[E: packages/codemode/package.json:2] [E: packages/codemode/package.json:3] [E: packages/codemode/package.json:79]

## 能回答的问题

- `CodemodeSandbox`、`InlineCodemodeSandbox`、`RemoteCodemodeSandbox` 怎样共享 `runtime/execution.ts` 与 `runtime/vm.ts`？
- `names.ts`、`discovery.ts`、`ranking.ts`、`portable.ts`、`cloudflare.ts` 各自负责什么？原标识符转换逻辑迁到了哪里？
- 脚本里的 `tools`、`ALL_TOOLS`、`text`、`image`、`exit`、`store`、`load`、`console.*` 以及 `pendingNamespaces` 行为是什么？
- `acquireWorker` / `onWorkerStarted` 怎样协助宿主做 worker 准入与生命周期追踪？
- `renderDeclarations()` / `schemaToType()` 如何输出 JSON Schema 约束 `@` 标签并展开本地 `$ref`（含 MCP `CallToolResult`）？
- `sandbox.start()` 的确定性回放模式固定了哪些环境来源？

## 职责边界

`@earendil-works/pi-codemode` 描述为 sandboxed JavaScript，唯一能力是调用注入的 tools。[E: packages/codemode/package.json:2] [E: packages/codemode/package.json:4] npm `exports` 现包含 **8** 个子路径：[E: packages/codemode/package.json:8]

| subpath | 源 | 角色 |
|---|---|---|
| `.` | `src/index.ts` | `CodemodeSandbox`、`CodemodeSandboxBase`、`InlineCodemodeSandbox`、`RemoteCodemodeSandbox`、`names`/`declarations`/`source`/limits/`loadQuickJSWasm` |
| `./declarations` | `src/declarations.ts` | `renderDeclarations()`、`renderToolSample()`、`describeToolOutput()`、`resolveSchemaRef()`、`schemaToType()` |
| `./names` | `src/names.ts` | `toCodemodeIdentifier()`、`comparableName()`、`findToolNamed()`、`pendingNamespaceOf()`（取代已移除的旧标识符模块） |
| `./discovery` | `src/discovery.ts` | `DISCOVERY_GLOBALS`、`CODEMODE_DESCRIPTION`、`discover()`、`codemodeSection()`、`namedNamespaces()`、`offeredToolsLine()`、`searchCatalog()` |
| `./source` | `src/source.ts` | `parseCodemodeSource()` / `CODEMODE_SOURCE_GRAMMAR`，不拉 WASM |
| `./portable` | `src/portable.ts` | 零 `node:*` 依赖入口：`InlineCodemodeSandbox`、`RemoteCodemodeSandbox`、`serveCodemodeRemote`、`CodemodeSandboxBase` |
| `./cloudflare` | `src/cloudflare.ts` | Wrangler `CompiledWasm` 入口：`CodemodeSandboxDurableObject`、`createInlineCodemodeSandbox`、`cloudflareQuickJSWasm` |
| `./worker` | `src/runtime/worker.ts` | Node/Bun worker 入口；import 即启动 |

[E: packages/codemode/package.json:9] [E: packages/codemode/package.json:14] [E: packages/codemode/package.json:19] [E: packages/codemode/package.json:24] [E: packages/codemode/package.json:29] [E: packages/codemode/package.json:34] [E: packages/codemode/package.json:39] [E: packages/codemode/package.json:44]

`dependencies` 只有 `quickjs-wasi` `3.6.2`，无 `@earendil-works/*`。[E: packages/codemode/package.json:79] [E: packages/codemode/package.json:80] 根 build 把本包排在 `tui` 与 `mcp` 之间。[E: package.json:14] coding-agent 依赖 `@earendil-works/pi-codemode` 并提供产品工具、settings 与 worker 池，详见 [subsys.coding-agent.codemode](../coding-agent/codemode.md)。

本包不解析 `// @options:` 后自动改 `timeoutMs`，也不把结果写成 provider 消息。[E: packages/codemode/src/source.ts:101] [E: packages/codemode/src/runtime/execution.ts:461]

## 关键文件

- `packages/codemode/src/runtime/execution.ts`：`CodemodeSandboxBase`、每轮 `Execution`、tool/pending 调度、确定性 `start()`、超时 / abort / `close()`。[E: packages/codemode/src/runtime/execution.ts:193] [E: packages/codemode/src/runtime/execution.ts:476] [E: packages/codemode/src/runtime/execution.ts:517] [E: packages/codemode/src/runtime/execution.ts:547]
- `packages/codemode/src/runtime/vm.ts`：`startVm()` 统一驱动 QuickJS 实例、WASI 丢输出 / 确定性时钟与 PRNG、逐批 promise job 中断检查与 prelude/script 求值。[E: packages/codemode/src/runtime/vm.ts:160]
- `packages/codemode/src/runtime/host.ts`：`CodemodeSandbox` + `workerLauncher()`，处理 `wasm` 加载、`acquireWorker`、`onWorkerStarted`、中断标志与 `worker.terminate()` + `unref()`。[E: packages/codemode/src/runtime/host.ts:20] [E: packages/codemode/src/runtime/host.ts:84]
- `packages/codemode/src/runtime/inline.ts`：`InlineCodemodeSandbox` + `inlineLauncher()`，引入 `DEFAULT_INTERRUPT_BUDGET = 100_000` 与 `INLINE_MAX_STACK_SIZE = 256 * 1024`。[E: packages/codemode/src/runtime/inline.ts:39] [E: packages/codemode/src/runtime/inline.ts:42] [E: packages/codemode/src/runtime/inline.ts:122]
- `packages/codemode/src/runtime/remote.ts`：`RemoteCodemodeSandbox` + `serveCodemodeRemote()`，经 `exchange` RPC 回调运行工具，批量缓冲输出（`FLUSH_ITEMS = 1_000`、`FLUSH_CHARS = 1 << 20`）。[E: packages/codemode/src/runtime/remote.ts:88] [E: packages/codemode/src/runtime/remote.ts:104] [E: packages/codemode/src/runtime/remote.ts:273]
- `packages/codemode/src/runtime/worker.ts`：worker 入口，读取 `workerData` 并调 `startVm()`。[E: packages/codemode/src/runtime/worker.ts:21]
- `packages/codemode/src/runtime/prelude-source.ts`：VM 内 `PRELUDE_SOURCE`、built-in lockdown、输出与 store 上限常量。[E: packages/codemode/src/runtime/prelude-source.ts:42] [E: packages/codemode/src/runtime/prelude-source.ts:50] [E: packages/codemode/src/runtime/prelude-source.ts:56]
- `packages/codemode/src/runtime/protocol.ts`：`VmStartData`、`WorkerData`、`WorkerToHostMessage`、`HostToWorkerMessage`。[E: packages/codemode/src/runtime/protocol.ts:14] [E: packages/codemode/src/runtime/protocol.ts:32] [E: packages/codemode/src/runtime/protocol.ts:45] [E: packages/codemode/src/runtime/protocol.ts:62]
- `packages/codemode/src/names.ts`：`toCodemodeIdentifier()`、`comparableName()`、`findToolNamed()`、`pendingNamespaceOf()`。[E: packages/codemode/src/names.ts:7] [E: packages/codemode/src/names.ts:21] [E: packages/codemode/src/names.ts:26] [E: packages/codemode/src/names.ts:38]
- `packages/codemode/src/discovery.ts` 与 `src/ranking.ts`：`api()` / `searchTools()` / `describeTool()` / `describeNamespace()`、`codemodeSection()`、`offeredToolsLine()` 及带 Unicode 分词的 Okapi BM25。[E: packages/codemode/src/discovery.ts:42] [E: packages/codemode/src/discovery.ts:94] [E: packages/codemode/src/ranking.ts:32]
- `packages/codemode/src/cloudflare.ts`：`CodemodeSandboxDurableObject`（默认 `maxMemoryLimitBytes = 32 MiB`、`maxInterruptBudget = DEFAULT_INTERRUPT_BUDGET`）与 `createInlineCodemodeSandbox()`。[E: packages/codemode/src/cloudflare.ts:32] [E: packages/codemode/src/cloudflare.ts:38] [E: packages/codemode/src/cloudflare.ts:61]
- `packages/codemode/src/declarations.ts`：`renderDeclarations()`、`describeToolOutput()`、`resolveSchemaRef()`、`schemaToType()` 与约束 `@` 标签。[E: packages/codemode/src/declarations.ts:14] [E: packages/codemode/src/declarations.ts:45] [E: packages/codemode/src/declarations.ts:111] [E: packages/codemode/src/declarations.ts:212]
- `packages/codemode/src/source.ts`、`src/wasm.ts`：`parseCodemodeSource()`、`CODEMODE_SOURCE_GRAMMAR`、`loadQuickJSWasm()`。[E: packages/codemode/src/source.ts:22] [E: packages/codemode/src/source.ts:101] [E: packages/codemode/src/wasm.ts:21]

## 数据模型

### 沙箱选项与 worker 准入

`CodemodeSandboxBaseOptions` 提供 `tools`、`globals`、`timeoutMs`（默认 `DEFAULT_TIMEOUT_MS = 300_000`；非有限值不设 timer）与 `memoryLimitBytes`。[E: packages/codemode/src/runtime/execution.ts:49] [E: packages/codemode/src/runtime/execution.ts:217] [E: packages/codemode/src/types.ts:112]

`globals` 名必须是 identifier 或恰好一段 `ns.member`；首段不得落在保留名 `tools` / `ALL_TOOLS` / `console` / `text` / `image` / `exit` / `globalThis` / `store` / `load`。[E: packages/codemode/src/runtime/execution.ts:51] [E: packages/codemode/src/runtime/execution.ts:152] `spread: true` 时 host 将全部参数数组传入 `execute`。[E: packages/codemode/src/types.ts:29] [E: packages/codemode/test/sandbox.test.ts:669]

`CodemodeSandboxOptions` 新增两个 worker 生命周期钩子：[E: packages/codemode/src/types.ts:135]
- `acquireWorker?(): () => void`：在 WASM 加载完成后、创建 `new Worker(...)` 前同步预留槽位；抛错则拒启 worker，返回的 release 在 worker 真实 `exit`（或构造失败）时调用一次，而不是脚本结果 settle 时。[E: packages/codemode/src/runtime/host.ts:30] [E: packages/codemode/src/runtime/host.ts:38]
- `onWorkerStarted?(exited: Promise<void>): void`：每次启动 worker 回调一次，`exited` 在 worker 实际退出时 resolve（Bun 上非可中断内置函数可能使退出晚于结果 settle）。[E: packages/codemode/src/runtime/host.ts:68] [E: packages/codemode/src/types.ts:162]

`CodemodeExecuteOptions` 除 `signal`、`timeoutMs`、`store` 外，还支持 `pendingNamespaces` 与 `executePending(name, args, ctx)`：脚本访问尚未注册的 pending namespace 成员时（例如 `tools.mcp__docs__search`、`tools.MCP.Docs.Search`），prelude 将其交给 `executePending`，最长匹配前缀由 `pendingNamespaceOf()` 决定。[E: packages/codemode/src/types.ts:247] [E: packages/codemode/src/names.ts:38] [E: packages/codemode/src/runtime/execution.ts:390]

### `CodemodeResult` / `CodemodeCall` / 错误 kind

`execute()` 对脚本失败 **resolve** `{ ok: false }`；已 `close()` 的 sandbox 对后续 `execute()` **reject** `Sandbox is closed`。[E: packages/codemode/src/runtime/execution.ts:500] [E: packages/codemode/test/sandbox.test.ts:832]

| `ok` | 字段 | 含义 |
|---|---|---|
| `true` | `value`、`output`、`calls`、`storeWrites`、`during?` | 脚本 settle 或 `exit()`（`value` 为 `undefined`） |
| `false` | `error`、`output`、`calls`、`during?` | **没有** `storeWrites` |

[E: packages/codemode/src/types.ts:94] [E: packages/codemode/src/types.ts:104]

`CodemodeCall` 为 `{ name, status: "ok" | "error" | "cancelled", durationMs }`，不含参数和返回值；globals 调用不记入 `calls`。[E: packages/codemode/src/types.ts:53] [E: packages/codemode/src/runtime/execution.ts:380] [E: packages/codemode/test/sandbox.test.ts:660]

`CodemodeErrorKind` 含 `script`、`timeout`（总时限到或 inline/remote interrupt budget 用尽）、`aborted`、`sandbox`（wasm trap、缺 worker 文件、remote 失败或 bridge JSON 被篡改）。[E: packages/codemode/src/types.ts:59] [E: packages/codemode/src/runtime/execution.ts:313]

`CodemodeOutputItem` 为 `{ type: "text"; text; console?: true }` 或 `{ type: "image"; data; mimeType }`（`console.*` 带 `console: true`）。[E: packages/codemode/src/types.ts:47] [E: packages/codemode/src/runtime/vm.ts:268]

### 命名、发现与 BM25 排序

`packages/codemode/src/names.ts` 取代了旧的标识符转换模块：
- `toCodemodeIdentifier(name)` 将非 JS identifier 字符替换为 `_`，空串返回 `"_"`；`my-tool` 变 `my_tool`、`mcp__docs__search` 保持不变。[E: packages/codemode/src/names.ts:7]
- `comparableName(name)` 转小写并去掉非 `[a-z0-9]`，使 `Delete-File`、`delete_file`、`deleteFile` 等价；prelude 的 `guard()` 对单义近似拼写直接放行（如 `tools.Bash` → `tools.bash`）。[E: packages/codemode/src/names.ts:21] [E: packages/codemode/src/runtime/prelude-source.ts:251]
- `findToolNamed(tools, name)` 先精确匹配，否则在 `comparableName` 唯一匹配时返回。[E: packages/codemode/src/names.ts:26]
- `pendingNamespaceOf(name, namespaces)` 找最长的 `<ns>__` 前缀。[E: packages/codemode/src/names.ts:38]

`discovery.ts` 与 `ranking.ts` 为宿主提供统一目录与搜索：
- `DISCOVERY_GLOBALS = ["api", "searchTools", "describeTool", "describeNamespace"]`。[E: packages/codemode/src/discovery.ts:42]
- `api(...args)` 接收 namespace 名、工具名（任意拼写，最多列 `MAX_NAME_MATCHES = 5` 个近似后缀）或 `{ query, namespace?, limit? }`（默认 `API_SEARCH_LIMIT = 6`），返回紧凑 TypeScript；超过 `NAMESPACE_BUDGET = 6000` 字符的 namespace 退化为工具名索引；带 `title` 的嵌套对象类型每次回答只声明一次；前 `FULL_SEARCH_HITS = 2` 条命中显示最多 `HIT_DESCRIPTION_CHARS = 600` 字符完整描述。[E: packages/codemode/src/discovery.ts:318] [E: packages/codemode/src/discovery.ts:341] [E: packages/codemode/src/discovery.ts:342] [E: packages/codemode/src/discovery.ts:387]
- `CODEMODE_DESCRIPTION` 是跨会话稳定的工具描述文本；`codemodeSection(catalog, budget, inline?)` 生成 `codemode` 系统提示段，命名空间行合计上限 `NAMESPACE_LINES_CHARS = 4096`，按估算 token（`CHARS_PER_TOKEN = 4`）轮询塞入工具声明，`inline` 中的工具无视预算强制内联。[E: packages/codemode/src/discovery.ts:69] [E: packages/codemode/src/discovery.ts:77] [E: packages/codemode/src/discovery.ts:83] [E: packages/codemode/src/discovery.ts:94]
- `namedNamespaces(catalog, global, args)` 返回某次 discovery 调用点名的 namespace，供宿主等待仍在连接的 pending namespace。[E: packages/codemode/src/discovery.ts:149]
- `offeredToolsLine(tools)` 生成一行例外说明，列出输出非纯文本的已声明工具形状。[E: packages/codemode/src/discovery.ts:189]
- `rankDocuments()` 实现 Okapi BM25（`K1 = 1.2`、`B = 0.75`、`NAME_WEIGHT = 3`、`NAMESPACE_WEIGHT = 0.5`），优先按精确名匹配 → 命中词覆盖数 → 分数排序；纯 ASCII 走空格切分，非 ASCII（如无空格中文）走 `Intl.Segmenter`。[E: packages/codemode/src/ranking.ts:32] [E: packages/codemode/src/ranking.ts:76] [E: packages/codemode/src/ranking.ts:84] [E: packages/codemode/src/ranking.ts:149]

### 输出、store 上限与 `// @options:`

常量在 `prelude-source.ts` 定义并从 `.` 与 `./portable` 再导出：[E: packages/codemode/src/index.ts:20] [E: packages/codemode/src/portable.ts:14]

| 常量 | 值 | 作用 |
|---|---|---|
| `MAX_OUTPUT_CHARS` | `16 * 1024 * 1024`（16 Mi） | `text`/`image`/`console` 的 text 与 base64 字符合计 |
| `MAX_OUTPUT_ITEMS` | `100_000` | 上述调用次数（含空字符串） |
| `MAX_STORE_VALUE_CHARS` | `256 * 1024`（256 Ki） | 单个 `store()` 值的 JSON 字符 |
| `MAX_STORE_TOTAL_CHARS` | `1024 * 1024`（1 Mi） | 全部 key+JSON 合计 |

[E: packages/codemode/src/runtime/prelude-source.ts:42] [E: packages/codemode/src/runtime/prelude-source.ts:43] [E: packages/codemode/src/runtime/prelude-source.ts:50] [E: packages/codemode/src/runtime/prelude-source.ts:51]

输出超限时 prelude 先 `done(false, …)` 再抛 `RangeError`，脚本 `catch` 无法恢复。[E: packages/codemode/src/runtime/prelude-source.ts:446] [E: packages/codemode/src/runtime/prelude-source.ts:451] [E: packages/codemode/test/sandbox.test.ts:800] `store()`/`load()` 不持久化；成功结果通过 `storeWrites.{ set, delete }` 交回。[E: packages/codemode/src/runtime/execution.ts:440]

`parseCodemodeSource()` 只接受第一行 `// @options:`（含 `max_output_tokens`、`timeout_ms`），剥离时保留前导换行保持行号不变；非法 JSON、未知字段、非首行 options、仅 options 无代码、`timeout_ms === 0` 或 `> 2_147_483_647` 抛 `CodemodeSourceError`。[E: packages/codemode/src/source.ts:11] [E: packages/codemode/src/source.ts:16] [E: packages/codemode/src/source.ts:101] [E: packages/codemode/src/source.ts:119] `CODEMODE_SOURCE_GRAMMAR` 是对应的 Lark 文法。[E: packages/codemode/src/source.ts:22]

### `renderDeclarations` 与 schema `@` 标签

`schemaToType(schema, { maxChars })` 将 JSON Schema 转为 TypeScript 类型，本地 `$ref`（`#`、`#/$defs/...`、`#/definitions/...`）经 `resolveSchemaRef()` 展开（单 schema 最多 `MAX_REF_EXPANSIONS = 32` 次，递归/远端为 `unknown`）。[E: packages/codemode/src/declarations.ts:12] [E: packages/codemode/src/declarations.ts:212] [E: packages/codemode/src/declarations.ts:231]

属性约束无法由 TS 类型表达时以 `// @keyword value` 标签输出（含 `minimum`、`exclusiveMinimum`、`maximum`、`exclusiveMaximum`、`multipleOf`、`minLength`、`maxLength`、`pattern`、`format`、`minItems`、`maxItems`、`@integer`、`@uniqueItems`、`@default`、`@deprecated`，超 `MAX_TAG_CHARS = 80` 省略），且超 `maxChars`（默认 `DEFAULT_INPUT_SCHEMA_MAX_CHARS = 16_000`）时先去标签重试，仍超则回退为 `unknown`。[E: packages/codemode/src/declarations.ts:10] [E: packages/codemode/src/declarations.ts:14] [E: packages/codemode/src/declarations.ts:31] [E: packages/codemode/src/declarations.ts:215] `describeToolOutput()` 生成单行输出摘要或指向 `await api("...")`。[E: packages/codemode/src/declarations.ts:115]

## 控制流

```mermaid
flowchart LR
  subgraph Host["CodemodeSandboxBase (Execution)"]
    E["execute() / start()"]
  end
  E --> W["CodemodeSandbox (worker.ts)"]
  E --> I["InlineCodemodeSandbox (calling thread)"]
  E --> R["RemoteCodemodeSandbox (RPC exchange)"]
  W --> VM["startVm() + QuickJS WASM"]
  I --> VM
  R --> DO["serveCodemodeRemote / CodemodeSandboxDurableObject"] --> VM
```

1. `CodemodeSandboxBase.execute()`@`packages/codemode/src/runtime/execution.ts:500` 建 `Execution`，序列化 `store`，把 `tools`、`globals`、`pendingNamespaces` 编进 `VmStartData`，启动 `VmLauncher`。
2. `CodemodeSandbox` 的 `workerLauncher()`@`packages/codemode/src/runtime/host.ts:20` 加载 `wasm`（默认 `loadQuickJSWasm()`），分配 4 字节 `SharedArrayBuffer` interrupt 标志，调用 `acquireWorker?.()` 后 `new Worker(...)`，并在 `exit` 事件释放槽位。`stop()` 置 `Atomics.store(interrupt, 0, 1)`、异步 `worker.terminate()` 并 `worker.unref()`。[E: packages/codemode/src/runtime/host.ts:28] [E: packages/codemode/src/runtime/host.ts:38] [E: packages/codemode/src/runtime/host.ts:60] [E: packages/codemode/src/runtime/host.ts:65]
3. `startVm()`@`packages/codemode/src/runtime/vm.ts:160` 调用 `QuickJS.create({ wasm, memoryLimit, maxStackSize, interruptHandler, wasi })`，WASI 默认丢弃 `fd_write` 防污染宿主 stdout/TUI。[E: packages/codemode/src/runtime/vm.ts:133] [E: packages/codemode/src/runtime/vm.ts:170] `evalCode(PRELUDE_SOURCE, "codemode-prelude.js")` 执行 built-in lockdown，挂上 `tools`、`ALL_TOOLS`、`console`、`text`、`image`、`exit`、`store`、`load` 与 globals。[E: packages/codemode/src/runtime/prelude-source.ts:66] [E: packages/codemode/src/runtime/prelude-source.ts:551]
4. 脚本被包为 `(async () => {${code}\n})` 编译为 `"codemode.js"`，共享第 1 行保证栈行号准确。[E: packages/codemode/src/runtime/vm.ts:328]
5. `drain()` 每执行 `JOBS_PER_POLL = 50` 个 promise job 检查一次 `shouldInterrupt()`，排空后调用 prelude `stalled()`，在无未决 host call 时立即报 `kind: "script"`。[E: packages/codemode/src/runtime/vm.ts:154] [E: packages/codemode/src/runtime/vm.ts:242] [E: packages/codemode/src/runtime/prelude-source.ts:609]
6. `Execution.handleCall()`@`packages/codemode/src/runtime/execution.ts:386` 在宿主线程跑 `tool.execute()`，或对 `pendingNamespaceOf(name, pendingNamespaces)` 命中的未登记工具调用 `executePending()`。
7. 确定性模式 `sandbox.start(code, options)`@`packages/codemode/src/runtime/execution.ts:535`：禁用 `WeakRef`/`FinalizationRegistry`（`Intrinsics.ALL & ~Intrinsics.WEAK_REF`）、固定 UTC（`timezoneOffset: 0`）、用 `startedAt` + 结果 `now` 驱动单调虚拟时钟、用 mulberry32 PRNG + `seed` 驱动 `random_get` 与初始时钟种子，并按 `seq`（1, 2, …）严格有序应用结果；启动前发出含 `PRELUDE_HASH` 与引擎版本的 `started` fingerprint，每次排空发出 `idle`。[E: packages/codemode/src/runtime/vm.ts:86] [E: packages/codemode/src/runtime/vm.ts:181] [E: packages/codemode/src/runtime/vm.ts:206] [E: packages/codemode/src/runtime/vm.ts:316]

## 设计动机与权衡

- **统一 `VmLauncher` 与 `startVm()`**：worker 线程、调用线程、Cloudflare Durable Object 共享一套 prelude、桥协议与错误模型，只替换传输与停止方式。[E: packages/codemode/src/runtime/execution.ts:476] [E: packages/codemode/src/runtime/vm.ts:160]
- **Cloudflare 分离 Worker**：QuickJS 同步执行会在计算期阻塞所在线程（README 记录在会话 DO 或 Dynamic Worker 中 10 秒计算会阻塞其它请求 10 秒，而在独立 Worker 的 DO 中延迟约 50 ms），因此 `RemoteCodemodeSandbox` 把 VM 放到独立 Worker 的 Durable Object。[E: packages/codemode/README.md:145]
- **Interrupt budget 与 `INLINE_MAX_STACK_SIZE`**：调用线程上没有事件循环运行 timer，故 `inlineLauncher()` 按 QuickJS interrupt poll 计数（默认 100,000）触发 `timeout`，并把栈守卫降到 256 KiB 以适应主线程较小原生栈。[E: packages/codemode/src/runtime/inline.ts:39] [E: packages/codemode/src/runtime/inline.ts:42]
- **Worker `unref()` 与 `acquireWorker`**：Bun 上部分内置函数（如长 `indexOf`）不轮询中断标志，`terminate()` 内部会 ref worker，因此 `stop()` 立即异步终止并 `unref()`，宿主借 `acquireWorker` 按真实退出时间限流。[E: packages/codemode/src/runtime/host.ts:63] [E: packages/codemode/src/runtime/host.ts:65]
- **Prelude lockdown**：脚本与 prelude 共享 VM 内建原型，若不冻结，篡改 `Array.prototype.toJSON` 可破坏桥消息；宿主侧 `BridgeError` 亦把畸形载荷转成 `kind: "sandbox"`。[E: packages/codemode/src/runtime/prelude-source.ts:66] [E: packages/codemode/src/runtime/execution.ts:102] [E: packages/codemode/src/runtime/execution.ts:313]

## gotcha

- 原标识符转换模块已迁出并删除，导入请用 `@earendil-works/pi-codemode/names` 或包根导出。[E: packages/codemode/package.json:19]
- 缺少工具成员时，prelude 会按 `globalsJson` 是否含 `api` 在错误信息里提示 `await api("...")` 或 `ALL_TOOLS lists every tool.`（不再硬编码 `searchTools(query)`）。[E: packages/codemode/src/runtime/prelude-source.ts:275] [E: packages/codemode/src/runtime/prelude-source.ts:277]
- 嵌套工具调用默认不进 LLM context，参数与结果只在 VM↔host JSON 通道往返；`CodemodeCall` 无 payload。[E: packages/codemode/README.md:3] [E: packages/codemode/src/types.ts:53]
- `exit()` 抛内部 `EXIT` 哨兵；`try { exit(); } catch {}` 不会恢复输出或返回值。[E: packages/codemode/src/runtime/prelude-source.ts:539] [E: packages/codemode/test/sandbox.test.ts:239]
- `tools` / `ALL_TOOLS` / `console` 冻结；同 identifier 先登记的赢。[E: packages/codemode/src/runtime/prelude-source.ts:238] [E: packages/codemode/src/runtime/prelude-source.ts:244] [E: packages/codemode/test/sandbox.test.ts:969]
- 打包环境须显式传 `wasm`（`loadQuickJSWasm(path)` 或 Wrangler compiled module）和 `workerUrl`。[E: packages/codemode/src/types.ts:141] [E: packages/codemode/src/types.ts:148]
- `parseCodemodeSource()` 与沙箱本身互不调用，传原文进 `execute()` 不会应用 `timeout_ms`。[E: packages/codemode/src/source.ts:101]

## 跨包边界

- 分层位置：[spine.layered-architecture](../../spine/layered-architecture.md) 与 [ref.package-index](../../reference/package-index.md)。本包版本 **1.11.0**，根 build 位于 `tui` 与 `mcp` 之间，不依赖其它 pi 包。[E: packages/codemode/package.json:3] [E: package.json:14]
- 产品面与装配：[surface.codemode.overview](../../surface/codemode/overview.md) 与 [subsys.coding-agent.codemode](../coding-agent/codemode.md)。coding-agent 依赖本包并实现 `PI_CODEMODE_MAX_WORKERS` 排队、图片落盘与 `models.*` 桥接。
- 未安装上游 `node_modules`，本页未在本机运行 `packages/codemode` 的 vitest。[U]

## Sources

- packages/codemode/package.json
- packages/codemode/README.md
- packages/codemode/src/index.ts
- packages/codemode/src/types.ts
- packages/codemode/src/source.ts
- packages/codemode/src/names.ts
- packages/codemode/src/discovery.ts
- packages/codemode/src/ranking.ts
- packages/codemode/src/declarations.ts
- packages/codemode/src/portable.ts
- packages/codemode/src/cloudflare.ts
- packages/codemode/src/wasm.ts
- packages/codemode/src/runtime/execution.ts
- packages/codemode/src/runtime/host.ts
- packages/codemode/src/runtime/inline.ts
- packages/codemode/src/runtime/remote.ts
- packages/codemode/src/runtime/vm.ts
- packages/codemode/src/runtime/worker.ts
- packages/codemode/src/runtime/prelude-source.ts
- packages/codemode/src/runtime/protocol.ts
- packages/codemode/test/sandbox.test.ts
- packages/codemode/test/source.test.ts
- package.json
- packages/coding-agent/package.json

## 相关

- [spine.layered-architecture](../../spine/layered-architecture.md) — monorepo 分层与根 build 顺序。
- [ref.package-index](../../reference/package-index.md) — workspace / exports / 依赖清单。
- [surface.codemode.overview](../../surface/codemode/overview.md) — coding-agent 的 `codemode` 工具、`// @options:` 与 settings。
- [subsys.coding-agent.codemode](../coding-agent/codemode.md) — 内置 `codemode` 扩展、worker 池与 `tool_search` 协作。
