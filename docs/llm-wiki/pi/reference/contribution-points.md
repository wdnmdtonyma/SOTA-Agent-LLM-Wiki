---
id: ref.coding-agent.contribution-points
title: 扩展贡献点与动作目录(36)
kind: catalog
tier: T3
pkg: coding-agent
source:
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/docs/extensions.md
symbols:
  - ExtensionAPI
  - registerTool
  - registerCommand
  - registerProvider
  - registerToolRenderer
  - appendUsage
  - registerPendingNamespace
  - getPendingNamespaces
  - MarkdownTransformContext
  - ExtensionUIDialogOptions
evidence: explicit
status: verified
updated: cd9c7cd4bc
related:
  - surface.extensions.contribution-points
---

> `ref.coding-agent.contribution-points` 是 `ExtensionAPI` 上 extension 可调用入口的逐实例 catalog:完整枚举 **36** 个 `pi.*` 方法与属性,覆盖事件订阅、注册型贡献点、消息/用量/session/tool/namespace/model/provider/MCP/virtual-model 动作、共享事件总线,以及 `ToolDefinition`、`MarkdownTransformContext`、`ExtensionUIDialogOptions` 和 `custom()` UI 上的关键字段。

## 能回答的问题

- `ExtensionAPI` 当前暴露哪些 `pi.*` 方法和属性,一共几个?
- 哪些入口会注册可被 runner 聚合的贡献物,哪些只是当前 session 动作?
- `registerTool()`、`registerCommand()`、`registerProvider()`、`registerPendingNamespace()` 的参数形状是什么?
- `appendUsage()` 如何把外部模型用量记入会话统计而不污染 LLM context?
- `ToolDefinition.reachesTools`、`ToolDefinition.directCallError` 与 `ToolNamespace.aliases` 各自做什么?
- `MarkdownTransformContext.{messageId,timestamp}` 与 `ExtensionUIDialogOptions.blockedKind` / `custom()` 的 `blocked` 分别在什么场景生效?

## Catalog 口径

本页以 `packages/coding-agent/src/core/extensions/types.ts` 的 `ExtensionAPI` interface 为完整清单 ground truth,并用 `packages/coding-agent/docs/extensions.md` 补充公开语义 [E: packages/coding-agent/src/core/extensions/types.ts:1675]。`on(event, handler)` 的 **41** 个事件名实例由 [ref.coding-agent.extension-events](extension-events.md) 逐项展开;本页只把 `on` 作为订阅型 contribution point 列一行 [E: packages/coding-agent/src/core/extensions/types.ts:1680] [E: packages/coding-agent/src/core/extensions/types.ts:1747] [I]。

当前逐实例表按 `ExtensionAPI` 声明顺序枚举全部 **36** 个 `pi.*` 成员(35 个方法 + `events` 属性),补齐了旧目录遗漏的 `registerToolRenderer`、`appendUsage`、`registerPendingNamespace`、`getPendingNamespaces`、`getSettings`、`registerMcpServer`、`unregisterMcpServer`、`getMcpServers`、`registerVirtualModel` 与 `unregisterVirtualModel` [E: packages/coding-agent/src/core/extensions/types.ts:1680] [E: packages/coding-agent/src/core/extensions/types.ts:1810] [E: packages/coding-agent/src/core/extensions/types.ts:1839] [E: packages/coding-agent/src/core/extensions/types.ts:1870] [E: packages/coding-agent/src/core/extensions/types.ts:1873] [E: packages/coding-agent/src/core/extensions/types.ts:1876] [E: packages/coding-agent/src/core/extensions/types.ts:1998] [E: packages/coding-agent/src/core/extensions/types.ts:2018] [E: packages/coding-agent/src/core/extensions/types.ts:2021]。

“注册型贡献点”指 extension 把工具、命令、快捷键、CLI flag、renderer、transformer、provider、MCP server 或 virtual model 挂进 pi 的扩展系统;“动作入口”指直接修改当前 session、工具集、模型状态或查询运行时状态 [I]。这个分类是 catalog 口径,不是源码中的 discriminated union [I]。

## ExtensionAPI 逐实例目录(36)

| # | API | 类别 | 签名 / 参数形状 | 默认 / 返回 | 含义与使用时机 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `pi.on(event, handler)` | event handler contribution | `event` 为 41 个事件名之一,`handler` 为 `ExtensionHandler<E, R>` 或 `ProjectTrustHandler` | `() => void` | 订阅 extension lifecycle、session、agent、model、tool、input、MCP server 变更等事件;返回 unsubscribe。 | [E: packages/coding-agent/src/core/extensions/types.ts:1680] [E: packages/coding-agent/src/core/extensions/types.ts:1702] [E: packages/coding-agent/src/core/extensions/types.ts:1747] |
| 2 | `pi.registerTool(definition)` | tool contribution | `definition: ToolDefinition<TParams, TDetails, TState>` | `void` | 注册 LLM 可调用 custom tool;支持 `outputSchema`、`exposure`、`namespace`、`reachesTools`、`defaultActive`、`prepareLoadout`、`directCallError` 等字段。 | [E: packages/coding-agent/src/core/extensions/types.ts:1754] [E: packages/coding-agent/src/core/extensions/types.ts:623] |
| 3 | `pi.registerCommand(name, options)` | command contribution | `name: string`, `options: Omit<RegisteredCommand, "name" \| "sourceInfo">` | `void` | 注册 slash command;同名命令不互相覆盖,runner 按 load order 分配 `name:occurrence` invocation name。 | [E: packages/coding-agent/src/core/extensions/types.ts:1763] [E: packages/coding-agent/src/core/extensions/types.ts:1654] [E: packages/coding-agent/src/core/extensions/runner.ts:845] |
| 4 | `pi.registerShortcut(shortcut, options)` | keyboard contribution | `shortcut: KeyId`, `options.description?`, `options.handler(ctx)` | `void` | 注册交互模式键盘快捷键;handler 接收 `ExtensionContext`。 | [E: packages/coding-agent/src/core/extensions/types.ts:1766] [E: packages/coding-agent/src/core/extensions/types.ts:1770] |
| 5 | `pi.registerFlag(name, options)` | CLI flag contribution | `name: string`, `options.type: "boolean" \| "string"`, `options.default?` | `void` | 注册 extension CLI flag;注册后用 `pi.getFlag(name)` 读取。 | [E: packages/coding-agent/src/core/extensions/types.ts:1775] |
| 6 | `pi.getFlag(name)` | flag action | `name: string` | `boolean \| string \| undefined` | 读取 extension flag value;`registerFlag()` 的配套查询入口。 | [E: packages/coding-agent/src/core/extensions/types.ts:1791] |
| 7 | `pi.registerMessageRenderer(customType, renderer)` | message renderer contribution | `customType: string`, `renderer: MessageRenderer<T>` | `void` | 为 `CustomMessageEntry` 注册 TUI renderer,通过 `customType` 与 `pi.sendMessage()` 对齐。 | [E: packages/coding-agent/src/core/extensions/types.ts:1798] [E: packages/coding-agent/src/core/extensions/runner.ts:788] |
| 8 | `pi.registerMarkdownTransformer(transformer, options?)` | transcript Markdown contribution | `transformer: (markdown, ctx: MarkdownTransformContext) => string`, `options?: { messageTypes?: readonly MarkdownMessageType[] }` | `void` | 同步改写交互模式渲染前的 Markdown;默认 `messageTypes` 为 `["user", "assistant", "assistant-thinking"]`,也支持 `"custom"`、`"summary"`、`"changelog"`。每个 extension 只保留一个 transformer,按 load order 串联。 | [E: packages/coding-agent/src/core/extensions/types.ts:1609] [E: packages/coding-agent/src/core/extensions/types.ts:1621] [E: packages/coding-agent/src/core/extensions/types.ts:1804] [E: packages/coding-agent/src/core/extensions/loader.ts:377] [E: packages/coding-agent/src/core/extensions/runner.ts:799] |
| 9 | `pi.registerEntryRenderer(customType, renderer)` | entry renderer contribution | `customType: string`, `renderer: EntryRenderer<T>` | `void` | 为不进入 LLM context 的 `CustomEntry` 注册 TUI renderer。 | [E: packages/coding-agent/src/core/extensions/types.ts:1807] [E: packages/coding-agent/src/core/extensions/loader.ts:385] [E: packages/coding-agent/src/core/extensions/runner.ts:817] |
| 10 | `pi.registerToolRenderer(resolver)` | tool renderer contribution | `resolver: (toolName, next) => ToolRenderers \| undefined` | `void` | 按 extension load order 决定任意工具调用(含未注册工具)的 `renderShell` / `renderCall` / `renderResult`;调用 `next()` 委托后续 resolver 或工具自身定义。 | [E: packages/coding-agent/src/core/extensions/types.ts:735] [E: packages/coding-agent/src/core/extensions/types.ts:1810] [E: packages/coding-agent/src/core/extensions/loader.ts:391] [E: packages/coding-agent/src/core/extensions/runner.ts:810] |
| 11 | `pi.sendMessage(message, options?)` | message action | `message: Pick<CustomMessage<T>, "customType" \| "content" \| "display" \| "details">`, `options?: { triggerTurn?; deliverAs?: "steer" \| "followUp" \| "nextTurn" }` | `void` | 向 session 注入 custom message;空闲时 `triggerTurn: true` 也会触发 `before_agent_start`(`messageType: "custom"`)。 | [E: packages/coding-agent/src/core/extensions/types.ts:1817] [E: packages/coding-agent/src/core/extensions/types.ts:1008] |
| 12 | `pi.sendUserMessage(content, options?)` | prompt action | `content: string \| (TextContent \| ImageContent)[]`, `options?: { deliverAs?: "steer" \| "followUp"; expandPromptTemplates?: boolean }` | `void` | 像用户输入一样发送 user message,总是触发 turn;`expandPromptTemplates` 默认 false。 | [E: packages/coding-agent/src/core/extensions/types.ts:1827] |
| 13 | `pi.appendEntry(customType, data?)` | session persistence action | `customType: string`, `data?: T` | `void` | 持久化 extension state 到 `custom` entry,不进入 LLM context。 | [E: packages/coding-agent/src/core/extensions/types.ts:1833] |
| 14 | `pi.appendUsage(record)` | usage accounting action | `record: UsageRecord` (`Pick<UsageEntry, "kind" \| "provider" \| "model" \| "usage" \| "note">`) | `void` | 记录会话自身消息未携带的模型用量(例如子代理在独立会话中的运行);计入 session totals 和 footer,不发给 LLM,经 `SessionManager.appendUsage()` 写入 `usage` entry 并发 `entry_appended`。 | [E: packages/coding-agent/src/core/extensions/types.ts:1839] [E: packages/coding-agent/src/core/extensions/types.ts:2177] [E: packages/coding-agent/src/core/extensions/loader.ts:420] [E: packages/coding-agent/src/core/agent-session.ts:3689] |
| 15 | `pi.setSessionName(name)` | session metadata action | `name: string` | `void` | 设置 session selector 中展示的 session display name。 | [E: packages/coding-agent/src/core/extensions/types.ts:1846] |
| 16 | `pi.getSessionName()` | session metadata action | 无参数 | `string \| undefined` | 读取当前 session name。 | [E: packages/coding-agent/src/core/extensions/types.ts:1849] |
| 17 | `pi.setLabel(entryId, label)` | session tree action | `entryId: string`, `label: string \| undefined` | `void` | 设置或清除 session tree entry label。 | [E: packages/coding-agent/src/core/extensions/types.ts:1852] |
| 18 | `pi.exec(command, args, options?)` | process action | `command: string`, `args: string[]`, `options?: ExecOptions` | `Promise<ExecResult>` | 执行子进程并返回 stdout、stderr、exit code 等结果。 | [E: packages/coding-agent/src/core/extensions/types.ts:1855] |
| 19 | `pi.getActiveTools()` | tool state action | 无参数 | `string[]` | 读取当前声明给模型的 active tool names。 | [E: packages/coding-agent/src/core/extensions/types.ts:1858] |
| 20 | `pi.getAllTools()` | tool catalog action | 无参数 | `ToolInfo[]` | 读取所有已配置工具的 `name`、`description`、`parameters`、`outputSchema`、`promptGuidelines`、`reachesTools`、`exposure`、`namespace`、`annotations` 与 `sourceInfo`。 | [E: packages/coding-agent/src/core/extensions/types.ts:1861] [E: packages/coding-agent/src/core/extensions/types.ts:2189] |
| 21 | `pi.registerPendingNamespace(namespace, ready)` | tool namespace contribution | `namespace: ToolNamespace`, `ready: Promise<unknown>` | `void` | 声明工具尚未就绪的命名空间(如首次连接中的 MCP server),直到 `ready` settle。`codemode` 在工具未到达时把它标为 connecting,脚本调用会等待最多一分钟;同名重注册替换旧声明。 | [E: packages/coding-agent/src/core/extensions/types.ts:1870] [E: packages/coding-agent/src/core/extensions/loader.ts:455] [E: packages/coding-agent/src/core/extensions/types.ts:586] |
| 22 | `pi.getPendingNamespaces()` | tool namespace query | 无参数 | `PendingNamespace[]` | 返回经 `registerPendingNamespace()` 声明且仍处于 pending 状态的命名空间列表。 | [E: packages/coding-agent/src/core/extensions/types.ts:1873] [E: packages/coding-agent/src/core/extensions/loader.ts:467] |
| 23 | `pi.getSettings()` | config query | 无参数 | `Settings` | 返回当前合并后的有效 settings 副本(global + project + overrides)。 | [E: packages/coding-agent/src/core/extensions/types.ts:1876] |
| 24 | `pi.setActiveTools(toolNames)` | tool state action | `toolNames: string[]` | `void` | 设置 active tools;忽略未知与 `hidden` 工具;`codemode`/`deferred` 暴露工具不管是否 active 仍可从 codemode 脚本调用。 | [E: packages/coding-agent/src/core/extensions/types.ts:1882] |
| 25 | `pi.getCommands()` | command catalog action | 无参数 | `SlashCommandInfo[]` | 读取当前可通过 prompt 调用的 extension、prompt、skill slash commands;不含内置 TUI 命令。 | [E: packages/coding-agent/src/core/extensions/types.ts:1885] |
| 26 | `pi.setModel(model)` | model action | `model: Model<any>` | `Promise<boolean>` | 为当前 session 设置模型(不改启动默认);无可用认证时返回 `false`。 | [E: packages/coding-agent/src/core/extensions/types.ts:1895] |
| 27 | `pi.getThinkingLevel()` | thinking action | 无参数 | `ThinkingLevel` | 读取当前 thinking level。 | [E: packages/coding-agent/src/core/extensions/types.ts:1898] |
| 28 | `pi.setThinkingLevel(level)` | thinking action | `level: ThinkingLevel` | `void` | 设置当前 session thinking level(会 clamp 到模型能力,不改启动默认)。 | [E: packages/coding-agent/src/core/extensions/types.ts:1904] |
| 29 | `pi.registerProvider(provider)` / `pi.registerProvider(name, config)` | provider contribution | `provider: Provider` 或 `name: string`, `config: ProviderConfig` | `void` | 注册或覆盖 model provider;initial load 期间排队,runner bind 后应用,运行期即时生效。 | [E: packages/coding-agent/src/core/extensions/types.ts:1962] [E: packages/coding-agent/src/core/extensions/types.ts:1963] [E: packages/coding-agent/src/core/extensions/types.ts:2035] |
| 30 | `pi.unregisterProvider(name)` | provider action | `name: string` | `void` | 移除已注册 provider 及其模型并恢复被覆盖的内置模型;不存在时无效果。 | [E: packages/coding-agent/src/core/extensions/types.ts:1978] |
| 31 | `pi.registerMcpServer(name, config)` | MCP server contribution | `name: string`, `config: McpServerConfig` | `void` | 为本会话注册 MCP server(不落盘);load 阶段登记的在 `session_start` 连接,运行期登记立即触发 `mcp_servers_change`。`mcp.json` 同名优先;无扩展处理 `mcp_servers_change` 时报 extension error。 | [E: packages/coding-agent/src/core/extensions/types.ts:1998] [E: packages/coding-agent/src/core/extensions/types.ts:799] |
| 32 | `pi.unregisterMcpServer(name)` | MCP server action | `name: string` | `void` | 注销本扩展登记的 MCP server 并关闭连接。 | [E: packages/coding-agent/src/core/extensions/types.ts:2001] |
| 33 | `pi.getMcpServers()` | MCP server query | 无参数 | `RegisteredMcpServer[]` | 返回所有扩展登记的 MCP server;供负责连接 MCP server 的扩展在 `session_start` 读取。 | [E: packages/coding-agent/src/core/extensions/types.ts:2004] |
| 34 | `pi.registerVirtualModel(model)` | virtual model contribution | `model: ExtensionVirtualModel<TState>` | `void` | 注册可选虚拟模型条目,每次请求由 `route(request, ctx)` 路由到物理模型;同 `(provider, id)` 重复注册会覆盖。 | [E: packages/coding-agent/src/core/extensions/types.ts:2015] [E: packages/coding-agent/src/core/extensions/types.ts:2029] |
| 35 | `pi.unregisterVirtualModel(provider, id)` | virtual model action | `provider: string`, `id: string` | `void` | 移除经 `registerVirtualModel()` 注册的虚拟模型。 | [E: packages/coding-agent/src/core/extensions/types.ts:2018] |
| 36 | `pi.events` | extension bus | `EventBus` 属性 | shared bus | extension 间共享事件总线,用于自定义跨扩展通信。 | [E: packages/coding-agent/src/core/extensions/types.ts:2021] |

## 关键参数与 UI 契约增量

### `ToolDefinition` 与 `ToolNamespace`

`ToolDefinition` 除必填 `name`、`label`、`description`、`parameters`、`execute()` 外,还包含以下关键扩展字段 [E: packages/coding-agent/src/core/extensions/types.ts:623] [E: packages/coding-agent/src/core/extensions/types.ts:653] [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:684] [E: packages/coding-agent/src/core/extensions/types.ts:693]:

- `namespace?: ToolNamespace`:`ToolNamespace` 含 `name`、可选 `aliases?: readonly string[]`(供 codemode `api()`、`describeNamespace()` 和 `searchTools({ namespace })` 查找的别名,例如 `docs` 指向 `mcp__docs`)、`description?` 和 `instructions?` [E: packages/coding-agent/src/core/extensions/types.ts:565] [E: packages/coding-agent/src/core/extensions/types.ts:572]。
- `reachesTools?: (input: Record<string, unknown>) => "all" | readonly string[]`:声明某工具(如 `codemode`、`tool_search`)在本次调用中可能触及哪些工具;扩展可在 `tool_call` handler 中据此先完成延迟注册。自行等待 `pi.getPendingNamespaces()` 的工具(如 `codemode`)返回 `[]` [E: packages/coding-agent/src/core/extensions/types.ts:667]。
- `directCallError?: (toolName: string, loadout: ToolLoadout) => string | undefined`:模型直接调用当前 turn 未声明的工具时,首个返回非 `undefined` 的 active 工具提供更明确的错误文案(取代 `Tool <name> not found`);对于已在 `loadout.declared` 中的工具应返回 `undefined` [E: packages/coding-agent/src/core/extensions/types.ts:693]。
- `prepareLoadout?: (loadout: ToolLoadout) => ToolLoadoutChanges | undefined`:active tools 变化时调整展示给模型的工具描述与 `hiddenDeclarations` [E: packages/coding-agent/src/core/extensions/types.ts:684]。
- `outputSchema?`、`exposure?`(默认 `"direct"`)、`annotations?`、`defaultActive?`、`constrainedSampling?`、`renderShell?`、`prepareArguments?`、`executionMode?`、`renderCall?`、`renderResult?` [E: packages/coding-agent/src/core/extensions/types.ts:635] [E: packages/coding-agent/src/core/extensions/types.ts:648] [E: packages/coding-agent/src/core/extensions/types.ts:653] [E: packages/coding-agent/src/core/extensions/types.ts:677] [E: packages/coding-agent/src/core/extensions/types.ts:702]。

`ToolInfo`(`pi.getAllTools()` 返回项)也同步暴露 `outputSchema`、`reachesTools`、`exposure`、`namespace`、`annotations` 与 `sourceInfo` [E: packages/coding-agent/src/core/extensions/types.ts:2189]。

### `MarkdownTransformContext`

`MarkdownTransformContext` 字段如下 [E: packages/coding-agent/src/core/extensions/types.ts:1609]:

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `messageType` | `MarkdownMessageType` | `"user" \| "assistant" \| "assistant-thinking" \| "custom" \| "summary" \| "changelog"` [E: packages/coding-agent/src/core/extensions/types.ts:1607] |
| `isStreaming` | `boolean` | 是否处于流式渲染中 [E: packages/coding-agent/src/core/extensions/types.ts:1611] |
| `availableWidth` | `number` | 当前可用终端宽度 [E: packages/coding-agent/src/core/extensions/types.ts:1612] |
| `messageId?` | `string` | 持久化的 session-entry id;live 消息/渲染时为 `undefined`,从已持久化 session entry 渲染时可用 [E: packages/coding-agent/src/core/extensions/types.ts:1614] |
| `timestamp?` | `string` | 持久化的 session-entry ISO 时间戳;live 消息/渲染时为 `undefined`,从已持久化 session entry 渲染时可用 [E: packages/coding-agent/src/core/extensions/types.ts:1616] |

### OSC 7501 阻塞状态:`blockedKind` 与 `blocked`

- `ExtensionUIDialogOptions.blockedKind?: NonNullable<ProgramStatus["kind"]>`:供 `select()`、`confirm()`、`input()` 上报 OSC 7501 `blocked` 程序状态(连同 title 第一行)。默认:`confirm()` 为 `"permission"`,`select()` 与 `input()` 为 `"question"` [E: packages/coding-agent/src/core/extensions/types.ts:121] [E: packages/coding-agent/src/core/extensions/types.ts:130]。
- `ExtensionUIContext.custom(..., options?)` 的 `options.blocked?: { kind: NonNullable<ProgramStatus["kind"]>; message: string }`:自定义组件等待用户输入时上报 OSC 7501 `blocked` 状态。inline 组件仅在可见期间上报;overlay 组件一直上报到 `done()` 被调用(即使被 `setHidden()` 隐藏) [E: packages/coding-agent/src/core/extensions/types.ts:257]。

### `RegisteredCommand` 与 `ProviderConfig`

`RegisteredCommand` 保存 `name`、`sourceInfo`、可选 `description`、可选 `getArgumentCompletions()` 和必填 `handler(args, ctx)`;`registerCommand()` 排除 `name` 与 `sourceInfo` [E: packages/coding-agent/src/core/extensions/types.ts:1652] [E: packages/coding-agent/src/core/extensions/types.ts:1763]。

`ProviderConfig` 支持 `name`、`baseUrl`、`apiKey`、`api`、`streamSimple`、`images`、`classifiers`、`headers`、`authHeader`、`models`、`refreshModels`、`getDefaultModelId` 与 `oauth` [E: packages/coding-agent/src/core/extensions/types.ts:2035] [E: packages/coding-agent/src/core/extensions/types.ts:2054] [E: packages/coding-agent/src/core/extensions/types.ts:2060] [E: packages/coding-agent/src/core/extensions/types.ts:2062] [E: packages/coding-agent/src/core/extensions/types.ts:2073] [E: packages/coding-agent/src/core/extensions/types.ts:2078] [E: packages/coding-agent/src/core/extensions/types.ts:2080]。

## 边界与相邻节点

[surface.extensions.contribution-points](../surface/extensions/contribution-points.md) 是作者面向的总览节点,解释主要注册型贡献点如何被 loader/runner 接入;本 catalog 只做逐实例索引和参数口径 [I]。事件名全集由 [ref.coding-agent.extension-events](extension-events.md) 逐事件覆盖 [I]。

## Sources

- `packages/coding-agent/src/core/extensions/types.ts`
- `packages/coding-agent/src/core/extensions/loader.ts`
- `packages/coding-agent/src/core/extensions/runner.ts`
- `packages/coding-agent/src/core/agent-session.ts`
- `packages/coding-agent/docs/extensions.md`

## 相关

- [surface.extensions.contribution-points](../surface/extensions/contribution-points.md): extension 作者能注册工具、命令、快捷键、renderer、provider 和 MCP server 的用户可见总览。
- [ref.coding-agent.extension-events](extension-events.md): `pi.on()` 41 个事件的逐实例 catalog。
