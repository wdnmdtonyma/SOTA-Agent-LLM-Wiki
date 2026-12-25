---
id: surface.sdk.embedding
title: SDK 嵌入(createAgentSession)
kind: surface
tier: T1
pkg: coding-agent
source:
 - packages/coding-agent/package.json
 - packages/coding-agent/src/core/sdk.ts
 - packages/coding-agent/src/core/agent-session.ts
 - packages/coding-agent/src/core/session-manager.ts
 - packages/coding-agent/src/core/model-runtime.ts
 - packages/coding-agent/src/index.ts
 - packages/coding-agent/docs/sdk.md
symbols:
 - createAgentSession
 - AgentSession
 - SessionManager
 - ModelRuntime
 - CompactionModelOverride
related:
 - subsys.coding-agent.agent-session
 - subsys.coding-agent.model-registry
 - surface.modes.rpc
 - subsys.coding-agent.http-dispatcher
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.sdk.embedding` 是 `@earendil-works/pi-coding-agent` 给外部应用嵌入 pi agent 的编程入口:调用方用 `createAgentSession()` 创建一个 `AgentSession`,再通过 `prompt()`、`subscribe()`、模型/工具/会话选项把 pi 接入自定义 UI、自动化流程或测试 harness。

## 能回答的问题

- `createAgentSession()` 默认会创建哪些 cwd、agentDir、auth、model、settings、session 和 resource loader 依赖?
- SDK 嵌入时怎样选择模型、thinking level、工具 allowlist/denylist 和自定义工具?
- `AgentSession` 暴露哪些面向嵌入方的 prompt、event、dispose API?
- `SessionManager.create()` 和 `SessionManager.inMemory()` 对持久化行为有什么区别,谁是 canonical context 源?
- `ModelRuntime.generateImages()` / `classify()` / `getModelsOfType()` 怎样走 request-time auth, 以及 `ModelRuntime.dispose()` 何时调用?
- SDK 嵌入和 RPC mode 的关系是什么,什么时候应选择 `AgentSessionRuntime` 或 RPC?
- `sdk.ts` 注释里的 `continueSession` 示例为什么不能直接当成当前 interface 字段?

## 包入口与导出面

SDK 被主包 `@earendil-works/pi-coding-agent` 直接导出（`exports` 仅声明 `.` 与 `./rpc-entry`，依赖已包含 `@earendil-works/pi-schema` 且 v1.2.0 起不再依赖 `@earendil-works/chord`）:开发文档的安装命令安装主包,并说明 SDK 包含在主包中。[E: packages/coding-agent/package.json:14] [E: packages/coding-agent/package.json:19] [E: packages/coding-agent/package.json:48] [E: packages/coding-agent/docs/sdk.md:3] [E: packages/coding-agent/docs/sdk.md:5] `packages/coding-agent/src/index.ts` 把 `createAgentSession`、`CreateAgentSessionOptions`、`CreateAgentSessionResult`、`AgentSessionRuntime`、`createAgentSessionRuntime`、`createAgentSessionServices`、工具 factory 和 `PromptTemplate` 从 `./core/sdk.ts` 重新导出。[E: packages/coding-agent/src/index.ts:258][E: packages/coding-agent/src/index.ts:263][E: packages/coding-agent/src/index.ts:264][E: packages/coding-agent/src/index.ts:269][E: packages/coding-agent/src/index.ts:271][E: packages/coding-agent/src/index.ts:272][E: packages/coding-agent/src/index.ts:273][E: packages/coding-agent/src/index.ts:284] 同一个入口也导出 `AgentSession`、`SessionManager` 和 `CompactionModelOverride`,所以 SDK 用户可以从主包同时拿到 factory、session class、session storage 管理器和 per-model compaction override 类型。[E: packages/coding-agent/src/index.ts:16][E: packages/coding-agent/src/index.ts:310][E: packages/coding-agent/src/index.ts:319]

开发文档把 SDK 定位为 in-process TypeScript integration:嵌入 Node.js 或 Bun 进程并直接访问 agent、sessions、tools、models 和 resources;跨语言或隔离进程集成则指向 CLI Integration。[E: packages/coding-agent/docs/sdk.md:3][E: packages/coding-agent/docs/sdk.md:5]

## createAgentSession 的输入选项

`CreateAgentSessionOptions` 是单 session factory 的主要配置面:它允许传入 `cwd`、`agentDir`、`modelRuntime`、`model`、`thinkingLevel`、`scopedModels`、`noTools`、`tools`、`excludeTools`、`customTools`、`resourceLoader`、`sessionManager`、`settingsManager` 和 `sessionStartEvent`。没有 `authStorage` / `modelRegistry` 字段。[E: packages/coding-agent/src/core/sdk.ts:49][E: packages/coding-agent/src/core/sdk.ts:51][E: packages/coding-agent/src/core/sdk.ts:53][E: packages/coding-agent/src/core/sdk.ts:56][E: packages/coding-agent/src/core/sdk.ts:59][E: packages/coding-agent/src/core/sdk.ts:61][E: packages/coding-agent/src/core/sdk.ts:63][E: packages/coding-agent/src/core/sdk.ts:72][E: packages/coding-agent/src/core/sdk.ts:88][E: packages/coding-agent/src/core/sdk.ts:93][E: packages/coding-agent/src/core/sdk.ts:95][E: packages/coding-agent/src/core/sdk.ts:98][E: packages/coding-agent/src/core/sdk.ts:101][E: packages/coding-agent/src/core/sdk.ts:104][E: packages/coding-agent/src/core/sdk.ts:106]

`createAgentSession(options = {})` 先解析 `cwd`:优先使用 `options.cwd`,否则用传入 `sessionManager.getCwd()`,再否则用 `process.cwd()`;`agentDir` 只有调用方显式传入 `options.agentDir` 时才 `resolvePath`,否则用默认 agent dir resolver。[E: packages/coding-agent/src/core/sdk.ts:193][E: packages/coding-agent/src/core/sdk.ts:194] 缺省 `modelRuntime` 时 factory 调 `ModelRuntime.create({ authPath, modelsPath })`;这两个 path 仅在显式传入 `agentDir` 时设为 `agentDir/auth.json` 与 `agentDir/models.json`,否则传 `undefined` 让 runtime 用自己的默认路径。[E: packages/coding-agent/src/core/sdk.ts:197][E: packages/coding-agent/src/core/sdk.ts:198][E: packages/coding-agent/src/core/sdk.ts:199]

settings/session/resource loading 也有默认构造:缺省 `SettingsManager.create(cwd, agentDir)`,缺省 `SessionManager.create(cwd, getDefaultSessionDir(cwd, agentDir))`,缺省 `DefaultResourceLoader({ cwd, agentDir, settingsManager })` 并立即 `reload()`。[E: packages/coding-agent/src/core/sdk.ts:201][E: packages/coding-agent/src/core/sdk.ts:202][E: packages/coding-agent/src/core/sdk.ts:204][E: packages/coding-agent/src/core/sdk.ts:205][E: packages/coding-agent/src/core/sdk.ts:206] 开发文档也把 `createAgentSession()` 描述为默认创建 `ModelRuntime`、file-backed `SettingsManager`、persistent `SessionManager`、`DefaultResourceLoader` 与默认工具,可通过 `resourceLoader` 自定义 extensions、skills、prompt templates、themes 与 context files。[E: packages/coding-agent/docs/sdk.md:98][E: packages/coding-agent/docs/sdk.md:105]

## 模型与 thinking 恢复

`createAgentSession()` 会先从 `SessionManager.buildSessionContext()` 判断是否已有消息,再检查当前 branch 是否包含 `thinking_level_change` entry。[E: packages/coding-agent/src/core/sdk.ts:211][E: packages/coding-agent/src/core/sdk.ts:212][E: packages/coding-agent/src/core/sdk.ts:213] 如果调用方未传 `model`,factory 用 `getBranchSelection()` 从 branch 的 `model_change` 条目解析 `sessionModel`（因为 assistant message 只记录实际应答的物理模型）,再统一交给 `findInitialModel({ scopedModels: [], isContinuing: hasExistingSession, sessionModel: hasExistingSession ? sessionModel : undefined, ... })` 处理恢复与回退;若仍无模型,会把 `fallbackMessage` 与 `formatNoModelsAvailableMessage()` 拼接。[E: packages/coding-agent/src/core/sdk.ts:220][E: packages/coding-agent/src/core/sdk.ts:224][E: packages/coding-agent/src/core/sdk.ts:225][E: packages/coding-agent/src/core/sdk.ts:228][E: packages/coding-agent/src/core/sdk.ts:235][E: packages/coding-agent/src/core/sdk.ts:236][E: packages/coding-agent/src/core/sdk.ts:238][E: packages/coding-agent/src/core/sdk.ts:240]

`thinkingLevel` 优先用显式 options;已有 session 时,如果 branch 有 thinking entry 就用 session context 中的 level,否则用 settings default 或 `DEFAULT_THINKING_LEVEL`。[E: packages/coding-agent/src/core/sdk.ts:244][E: packages/coding-agent/src/core/sdk.ts:247][E: packages/coding-agent/src/core/sdk.ts:248][E: packages/coding-agent/src/core/sdk.ts:250] 无 options 且无 existing-session 时,会先查 `settingsManager.getModelThinkingLevel(model.provider, model.id)` 的 per-model override,再回落到全局 default。[E: packages/coding-agent/src/core/sdk.ts:254][E: packages/coding-agent/src/core/sdk.ts:255][E: packages/coding-agent/src/core/sdk.ts:260] 最终按模型能力 clamp,无模型时强制 `"off"`。[E: packages/coding-agent/src/core/sdk.ts:265][E: packages/coding-agent/src/core/sdk.ts:266][E: packages/coding-agent/src/core/sdk.ts:268]

## 工具装配与门控

`options.tools` 与 `options.excludeTools` 均支持 `*` 通配符;`options.tools` 还支持全由 `+name`/`-name` 组成的 modifier 列表以在默认集合上增删（混用普通条目与 modifier 会经 `getToolListError()` 抛错）。[E: packages/coding-agent/src/core/sdk.ts:88][E: packages/coding-agent/src/core/sdk.ts:93][E: packages/coding-agent/src/core/sdk.ts:271][E: packages/coding-agent/src/core/sdk.ts:272][E: packages/coding-agent/src/core/sdk.ts:276][E: packages/coding-agent/src/core/sdk.ts:277] 默认候选为 `options.noTools ? [] : (settingsManager.getDefaultTools() ?? DEFAULT_TOOL_NAMES)`,再经 `createToolNameMatcher(excludedToolNames)` 过滤得到 `initialActiveToolNames`。[E: packages/coding-agent/src/core/sdk.ts:273][E: packages/coding-agent/src/core/sdk.ts:283][E: packages/coding-agent/src/core/sdk.ts:284][E: packages/coding-agent/src/core/sdk.ts:285] `noTools: "all"` 且无 modifier 时 `allowedToolNames` 为空数组;`noTools: "builtin"` 不设置 allowlist,但会让初始 built-ins 为空,随后 `AgentSession` 以 `includeAllExtensionTools: true` 刷新工具 registry 时把 extension/custom tools 加回 active names。[E: packages/coding-agent/src/core/sdk.ts:72][E: packages/coding-agent/src/core/sdk.ts:278][E: packages/coding-agent/src/core/sdk.ts:282][E: packages/coding-agent/src/core/agent-session.ts:581][E: packages/coding-agent/src/core/agent-session.ts:582][E: packages/coding-agent/src/core/agent-session.ts:583][E: packages/coding-agent/src/core/agent-session.ts:3775]

`AgentSession` 构造函数接收 `customTools`、`initialActiveToolNames`、`allowedToolNames`、`excludedToolNames` 等 config,保存后立即调用 `_buildRuntime({ activeToolNames, includeAllExtensionTools: true })`。[E: packages/coding-agent/src/core/agent-session.ts:545][E: packages/coding-agent/src/core/agent-session.ts:551][E: packages/coding-agent/src/core/agent-session.ts:559][E: packages/coding-agent/src/core/agent-session.ts:562][E: packages/coding-agent/src/core/agent-session.ts:567][E: packages/coding-agent/src/core/agent-session.ts:581][E: packages/coding-agent/src/core/agent-session.ts:583] `_buildRuntime()` 从 settings 读取 image auto resize、shell command prefix 和 shell path,然后用 `createAllToolDefinitions(this._cwd, { read, bash })` 创建 built-in tool definitions。[E: packages/coding-agent/src/core/agent-session.ts:3886][E: packages/coding-agent/src/core/agent-session.ts:3891][E: packages/coding-agent/src/core/agent-session.ts:3892][E: packages/coding-agent/src/core/agent-session.ts:3893][E: packages/coding-agent/src/core/agent-session.ts:3901][E: packages/coding-agent/src/core/agent-session.ts:3902][E: packages/coding-agent/src/core/agent-session.ts:3903]

`_refreshToolRegistry()` 会把 extension registered tools 与 SDK `customTools` 合并,并按 allowlist/denylist 过滤;之后 built-in 与 extension/custom tools 都通过 `wrapRegisteredTools()` 进入 agent tool registry。[E: packages/coding-agent/src/core/agent-session.ts:3775][E: packages/coding-agent/src/core/agent-session.ts:3827][E: packages/coding-agent/src/core/agent-session.ts:3828][E: packages/coding-agent/src/core/agent-session.ts:3840][E: packages/coding-agent/src/core/agent-session.ts:3841][E: packages/coding-agent/src/core/agent-session.ts:3844]

## AgentSession 运行边界

`createAgentSession()` 创建 `Agent` 时传入空 system prompt、选出的 model/thinking level、空 tools,并把 `convertToLlm`、`streamFn`、provider request/response extension hooks、session id、context transform、queue modes、transport、thinking budgets 和 retry delay 等运行参数绑定到 agent core。[E: packages/coding-agent/src/core/sdk.ts:326][E: packages/coding-agent/src/core/sdk.ts:397][E: packages/coding-agent/src/core/sdk.ts:398][E: packages/coding-agent/src/core/sdk.ts:399][E: packages/coding-agent/src/core/sdk.ts:400][E: packages/coding-agent/src/core/sdk.ts:401][E: packages/coding-agent/src/core/sdk.ts:404][E: packages/coding-agent/src/core/sdk.ts:405][E: packages/coding-agent/src/core/sdk.ts:357][E: packages/coding-agent/src/core/sdk.ts:365][E: packages/coding-agent/src/core/sdk.ts:420][E: packages/coding-agent/src/core/sdk.ts:421][E: packages/coding-agent/src/core/sdk.ts:426][E: packages/coding-agent/src/core/sdk.ts:427][E: packages/coding-agent/src/core/sdk.ts:428][E: packages/coding-agent/src/core/sdk.ts:429][E: packages/coding-agent/src/core/sdk.ts:430]

`streamFn` 走 `modelRuntime.streamSimple(model, context, ...)`,合并 provider retry、HTTP idle timeout、WebSocket connect timeout,注入 `identity: getClientIdentity()`,再由 `transformHeaders` 在扩展注册了 `before_provider_headers` 时叠加修改;同时在 `onResponse` 里执行 `handleBillingResponse()` 并触发 `after_provider_response`,并接入 `CacheWarmer` 与 `markRuntimeStreamFunction()`。[E: packages/coding-agent/src/core/sdk.ts:325][E: packages/coding-agent/src/core/sdk.ts:331][E: packages/coding-agent/src/core/sdk.ts:343][E: packages/coding-agent/src/core/sdk.ts:344][E: packages/coding-agent/src/core/sdk.ts:371][E: packages/coding-agent/src/core/sdk.ts:375][E: packages/coding-agent/src/core/sdk.ts:415][E: packages/coding-agent/src/core/sdk.ts:433] 这意味着 SDK 嵌入不是绕过 provider/auth/settings 的裸 `Agent`;它使用 coding-agent 的产品层默认运行策略来包住 `pi-agent-core` 的 `Agent`。[I]

同一份 `modelRuntime` 也是 image/classifier 入口与生命周期边界:`generateImages()` / `classify()` 先 `assertImageModel` / `assertClassifierModel`,再 `prepareRequest()` 做 request-time auth,最后委托拥有该 model 的 provider;`dispose()` 会 abort `this.lifetime` 以阻止旧 runtime 发起新的 catalog 或 OAuth refresh,并等待在途凭据写入 `this.credentials.settled()` 完成。[E: packages/coding-agent/src/core/model-runtime.ts:676][E: packages/coding-agent/src/core/model-runtime.ts:677][E: packages/coding-agent/src/core/model-runtime.ts:678][E: packages/coding-agent/src/core/model-runtime.ts:873][E: packages/coding-agent/src/core/model-runtime.ts:874][E: packages/coding-agent/src/core/model-runtime.ts:878][E: packages/coding-agent/src/core/model-runtime.ts:884][E: packages/coding-agent/src/core/model-runtime.ts:890][E: packages/coding-agent/src/core/model-runtime.ts:892][E: packages/coding-agent/src/core/model-runtime.ts:896][E: packages/coding-agent/src/index.ts:242]

`AgentSession` 是嵌入方拿到的主要对象:开发文档介绍 `prompt()`、`subscribe()`、`dispose()` 与只读状态访问（`messages`、`model`、`thinkingLevel`、`systemPrompt`、`getActiveToolNames()`）,以及 `agent_settled` 表示不再自动继续。[E: packages/coding-agent/docs/sdk.md:30][E: packages/coding-agent/docs/sdk.md:56][E: packages/coding-agent/docs/sdk.md:64][E: packages/coding-agent/docs/sdk.md:94] `navigateTree()` 在 agent 正在 response、manual/auto compaction 或另一次 tree navigation 进行中时 **reject**,即使 `summarize: false` 也不会排队或返回 `{ cancelled: true }`。[E: packages/coding-agent/src/core/agent-session.ts:4248][E: packages/coding-agent/src/core/agent-session.ts:4252][E: packages/coding-agent/src/core/agent-session.ts:4255] 源码里 `prompt()` 接收 `text` 与可选 `PromptOptions`,并先处理队列与扩展命令。[E: packages/coding-agent/src/core/agent-session.ts:2257]

`subscribe(listener)` 把 listener 加入 session event listeners 并返回针对该 listener 的 unsubscribe 函数;`dispose()` 会 abort retry/compaction/branch summary/bash/agent,使 extension runner 失效,断开 agent subscription,清空 listeners,并清理 session resources。[E: packages/coding-agent/src/core/agent-session.ts:1508][E: packages/coding-agent/src/core/agent-session.ts:1508][E: packages/coding-agent/src/core/agent-session.ts:1508][E: packages/coding-agent/src/core/agent-session.ts:1532][E: packages/coding-agent/src/core/agent-session.ts:1534][E: packages/coding-agent/src/core/agent-session.ts:1534][E: packages/coding-agent/src/core/agent-session.ts:1535][E: packages/coding-agent/src/core/agent-session.ts:1532][E: packages/coding-agent/src/core/agent-session.ts:1537][E: packages/coding-agent/src/core/agent-session.ts:1543][E: packages/coding-agent/src/core/agent-session.ts:1546][E: packages/coding-agent/src/core/agent-session.ts:1546][E: packages/coding-agent/src/core/agent-session.ts:1543]

## SessionManager 与持久化选择

SDK quick start 显式传入 `SessionManager.inMemory()` 以便示例不依赖默认 session manager。[E: packages/coding-agent/docs/sdk.md:47][E: packages/coding-agent/docs/sdk.md:48] `SessionManager` 的 factory 行为:`SessionManager.create(cwd, sessionDir?)` 使用传入 sessionDir 或默认 session dir 并启用 persist;`SessionManager.inMemory(cwd?, options?, entries?)` 用空 sessionDir 和 `persist=false` 创建内存会话,第三参 `entries` 可灌入外部 `FileEntry[]` 做 restore;`getCustomSessionDir()` 返回显式自定义目录,`usesDefaultSessionDir()` 判断是否使用 cwd 默认目录。[E: packages/coding-agent/src/core/session-manager.ts:1173][E: packages/coding-agent/src/core/session-manager.ts:1178][E: packages/coding-agent/src/core/session-manager.ts:1805][E: packages/coding-agent/src/core/session-manager.ts:1852]

`createAgentSession()` 根据 session 是否已有数据决定恢复或写入初始 model/thinking state:已有 session 时把 `sessionManager.buildSessionContext().messages`(投影后的 model-visible 消息,不是 raw `fileEntries`)放进 `agent.state.messages`,缺 thinking entry 时追加当前 thinking level;新 session 则在有 model 时追加 `model_change`,并追加 `thinking_level_change`。[E: packages/coding-agent/src/core/sdk.ts:211][E: packages/coding-agent/src/core/sdk.ts:402][E: packages/coding-agent/src/core/sdk.ts:436][E: packages/coding-agent/src/core/sdk.ts:437][E: packages/coding-agent/src/core/sdk.ts:438][E: packages/coding-agent/src/core/sdk.ts:442][E: packages/coding-agent/src/core/sdk.ts:443][E: packages/coding-agent/src/core/sdk.ts:445]

`SessionManager` 是 canonical context 源。`AgentSession` 在每次 provider 请求前用 `sessionManager.buildSessionProjection().messages` 覆盖 `prepareRequest` 的 `context.messages`,因此直接给 `session.agent.state.messages` 赋值不会改未来 request history;`refreshContext()` 只是把同一份投影写回 public `agent.state.messages`。[E: packages/coding-agent/src/core/agent-session.ts:900][E: packages/coding-agent/src/core/agent-session.ts:1055][E: packages/coding-agent/src/core/agent-session.ts:1560][E: packages/coding-agent/src/core/session-manager.ts:546][E: packages/coding-agent/src/core/session-manager.ts:584] 对嵌入方而言,传入 `SessionManager.inMemory()` 是无持久化运行,传入 `SessionManager.create()` 是使用 coding-agent JSONL session 格式运行;新 persist session 的文件仍要等到第一条 user/assistant 消息才会创建。[I][E: packages/coding-agent/src/core/session-manager.ts:1196]

## 返回值与 extension 结果

`CreateAgentSessionResult` 返回 `session`、`extensionsResult` 和可选 `modelFallbackMessage`。[E: packages/coding-agent/src/core/sdk.ts:112][E: packages/coding-agent/src/core/sdk.ts:114][E: packages/coding-agent/src/core/sdk.ts:116] factory 在构造 `AgentSession` 后从 `resourceLoader.getExtensions()` 取 `extensionsResult`,并把三项作为结果返回。[E: packages/coding-agent/src/core/sdk.ts:448][E: packages/coding-agent/src/core/sdk.ts:467][E: packages/coding-agent/src/core/sdk.ts:469][E: packages/coding-agent/src/core/sdk.ts:470][E: packages/coding-agent/src/core/sdk.ts:471][E: packages/coding-agent/src/core/sdk.ts:472] 开发文档的 quick start 只使用 `session`,但 `extensionsResult` 对需要把 extension UI context 或运行时诊断接到自定义宿主的嵌入方有用。[E: packages/coding-agent/docs/sdk.md:47][I]

## Runtime 与 RPC 的边界

开发文档明确说明 `newSession()`、`switchSession()`、`fork()` 与 `importFromJsonl()` 在 `AgentSessionRuntime` 上,不在 `AgentSession` 上;替换时会 dispose 旧的 `ModelRuntime`,所以 factory 必须每次返回新实例或始终复用同一实例,不可返回已退役的旧实例。[E: packages/coding-agent/docs/sdk.md:58][E: packages/coding-agent/docs/sdk.md:60]

`packages/coding-agent/package.json` 已移除 `./client` subpath（原 `src/client/index.ts` 与相关远程客户端/协议/服务端包均已删除）;当前公开 `exports` 只有 `.` 与 `./rpc-entry`。[E: packages/coding-agent/package.json:14][E: packages/coding-agent/package.json:19]

`surface.modes.rpc` 是这个 SDK/runtime 能力的无头 JSONL 控制面:RPC mode 使用 `AgentSessionRuntime` 管理当前 session,再把 prompt、state、session 操作、extension UI request/response 映射到 stdin/stdout 协议。[I] 如果宿主与 pi 在同一 Node 进程并想直接拿 TypeScript object,`createAgentSession()` 是最短路径;如果宿主要跨进程或跨语言驱动 pi,`surface.modes.rpc` 的 JSONL 协议更合适。[I]

`subsys.coding-agent.agent-session` 是 `AgentSession` 的权威子系统节点:它应覆盖 session event persistence、prompt expansion、compaction、retry、extension binding、tool registry 等内部机制。[I] `subsys.coding-agent.http-dispatcher` 与 SDK embedding 的关系是 provider HTTP 层的运行支撑:SDK factory 最终通过 `streamSimple()` 进入 provider stream,而 HTTP dispatcher 节点应覆盖 coding-agent 如何配置或替换底层 HTTP 发送策略。[I]

## Gotcha 与不确定性

`sdk.ts` 的 JSDoc 示例包含 `continueSession: true`,但这个事实来自注释示例,不作为 verified `[E]` 锚点;当前 `CreateAgentSessionOptions` interface 的可见字段列表里没有声明 `continueSession`,源码中可确认的 continuation 相关入口在 `SessionManager.open()`、`SessionManager.continueRecent()` 和 runtime replacement API 一侧,当前 SDK 文档没有把 `continueSession` 作为 `createAgentSession()` option 说明。[E: packages/coding-agent/src/core/sdk.ts:49][E: packages/coding-agent/src/core/sdk.ts:51][E: packages/coding-agent/src/core/sdk.ts:53][E: packages/coding-agent/src/core/sdk.ts:56][E: packages/coding-agent/src/core/sdk.ts:59][E: packages/coding-agent/src/core/sdk.ts:59][E: packages/coding-agent/src/core/sdk.ts:61][E: packages/coding-agent/src/core/sdk.ts:63][E: packages/coding-agent/src/core/sdk.ts:72][E: packages/coding-agent/src/core/sdk.ts:88][E: packages/coding-agent/src/core/sdk.ts:93][E: packages/coding-agent/src/core/sdk.ts:95][E: packages/coding-agent/src/core/sdk.ts:98][E: packages/coding-agent/src/core/sdk.ts:101][E: packages/coding-agent/src/core/sdk.ts:104][E: packages/coding-agent/src/core/sdk.ts:106][E: packages/coding-agent/src/core/session-manager.ts:1816][E: packages/coding-agent/src/core/session-manager.ts:1841][U] 因此写 SDK 嵌入代码时不要把 `continueSession` 当作已确认的 public option;更稳妥的做法是显式传入已打开或已 continue 的 `SessionManager`,或使用 `AgentSessionRuntime` 的 session replacement API。[I]

## Sources

- packages/coding-agent/package.json
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/index.ts
- packages/coding-agent/docs/sdk.md

## 相关

- [subsys.coding-agent.agent-session](../../subsystems/coding-agent/agent-session.md) - `AgentSession` 内部如何处理 prompt、事件、工具 registry、compaction、extension binding 和持久化。
- [subsys.coding-agent.model-registry](../../subsystems/coding-agent/model-registry.md) - `ModelRuntime.generateImages` / `classify` / `getModelsOfType` 与 chat-only `ModelRegistry` facade。
- [surface.modes.rpc](../modes/rpc.md) - 通过 JSONL stdin/stdout 把 `AgentSessionRuntime` 暴露给跨进程 host 的无头控制面。
- [subsys.coding-agent.http-dispatcher](../../subsystems/coding-agent/http-dispatcher.md) - coding-agent provider 请求的 HTTP dispatch 支撑层。
