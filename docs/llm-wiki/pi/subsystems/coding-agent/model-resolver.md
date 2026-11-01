---
id: subsys.coding-agent.model-resolver
title: 模型解析(初始模型选择)
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/model-resolver.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/ai/src/models.ts
  - packages/coding-agent/src/modes/interactive/model-search.ts
  - packages/ai/src/types.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/cli/args.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts
  - packages/coding-agent/src/modes/interactive/components/model-selector.ts
  - packages/coding-agent/test/model-resolver.test.ts
symbols:
  - findInitialModel
  - getModelSearchText
related:
  - subsys.coding-agent.model-registry
evidence: explicit
status: verified
updated: b9ab918c62
---

> 模型解析子系统把 CLI/model scope/settings/session fallback 等输入解析成 `Model<Api>` 与 `ThinkingLevel`, 并给交互式 model selector 提供可搜索文本。

## 能回答的问题

- `--model provider/id`、`--provider p --model x`、`--model pattern:high` 分别如何解析?
- `--models` 或 settings 中的 enabled models 如何变成 Ctrl+P cycling scope?
- 初始模型 initial model 的优先级是什么, 何时跳过 scoped models?
- 为什么 OpenRouter-style model id 里的 `/` 或 `:exacto` 不一定被当成 provider/thinking 分隔符?
- 交互式 `/model` selector 与 scoped model selector 的 search text 为什么不同?
- 模型解析和 API key/auth 检查的边界在哪里?
- virtual model (`api: "pi-virtual"`) 会不会被当成普通 catalog 条目解析?

## 职责边界

`packages/coding-agent/src/core/model-resolver.ts` 负责 model reference matching、model pattern parsing、model scope resolution、CLI model resolution、initial model fallback 和 session model restore helper；它导入 `ModelRuntime` 作为模型清单与 auth 状态来源，自己不加载 `models.json` 或解析 API key [E: packages/coding-agent/src/core/model-resolver.ts:17] [E: packages/coding-agent/src/core/model-runtime.ts:441] [E: packages/coding-agent/src/core/model-runtime.ts:445] [E: packages/coding-agent/src/core/model-runtime.ts:481] [E: packages/coding-agent/src/core/model-runtime.ts:543]。resolver 不识别 `pi-virtual`：virtual model 已经 overlay 进 `getModels()` / `getAvailable()`，匹配规则与物理 chat 模型相同。路由发生在 `ModelRuntime.resolveModel()` / `streamSimple()`，不在本文件 [E: packages/coding-agent/src/core/model-runtime.ts:293] [E: packages/coding-agent/src/core/model-runtime.ts:717] [I]。

本节点的 index authority symbols 是 `findInitialModel` 与 `getModelSearchText`; 正文仍会说明同文件里的 `resolveCliModel`、`resolveModelScopeWithDiagnostics`、`resolveModelScope`、`parseModelPattern` 和 `restoreModelFromSession`, 因为它们是 `findInitialModel` 的前置/相邻控制流, 但这些 helper 未被 index 标为本节点权威 symbol [E: packages/coding-agent/src/core/model-resolver.ts:204] [E: packages/coding-agent/src/core/model-resolver.ts:364] [E: packages/coding-agent/src/core/model-resolver.ts:372] [E: packages/coding-agent/src/core/model-resolver.ts:406] [E: packages/coding-agent/src/core/model-resolver.ts:622] [E: packages/coding-agent/src/core/model-resolver.ts:714] [I]。

`packages/coding-agent/src/modes/interactive/model-search.ts` 只负责 selector fuzzy search 的 searchable string; 真正的 model list、scope toggle、selection UI 在 interactive components 内完成 [E: packages/coding-agent/src/modes/interactive/model-search.ts:7] [E: packages/coding-agent/src/modes/interactive/model-search.ts:17] [E: packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts:97] [E: packages/coding-agent/src/modes/interactive/components/model-selector.ts:279]。

## 关键文件

- `packages/coding-agent/src/core/model-resolver.ts`: 默认模型表 `defaultModelPerProvider`、exact/reference match、pattern/thinking parser、scope resolver with diagnostics、CLI resolver、initial model selection、session restore fallback [E: packages/coding-agent/src/core/model-resolver.ts:20] [E: packages/coding-agent/src/core/model-resolver.ts:88] [E: packages/coding-agent/src/core/model-resolver.ts:204] [E: packages/coding-agent/src/core/model-resolver.ts:364] [E: packages/coding-agent/src/core/model-resolver.ts:372] [E: packages/coding-agent/src/core/model-resolver.ts:406] [E: packages/coding-agent/src/core/model-resolver.ts:622] [E: packages/coding-agent/src/core/model-resolver.ts:714]。
- `defaultModelPerProvider` 的类型是 `Partial<Record<KnownProvider, string>>`，不是 exhaustive `Record`：没有 chat catalog 的 KnownProvider 可以没有 default。表里包括 `baseten: "zai-org/GLM-5.2"`、`radius: "balanced"`、以及 qwen-token-plan / xiaomi 等条目。测试要求：有 generated chat models 的 built-in provider 必须有一条存在于该 catalog 的 default；没有 chat models 的 provider default 必须是 `undefined`。全局 `findInitialModel()` 仍按该表 insertion order 扫描 snapshot 里的 available providers，不保证优先选 Baseten。[E: packages/coding-agent/src/core/model-resolver.ts:20] [E: packages/coding-agent/src/core/model-resolver.ts:27] [E: packages/coding-agent/src/core/model-resolver.ts:48] [E: packages/ai/src/types.ts:68] [E: packages/coding-agent/src/core/model-resolver.ts:691] [E: packages/coding-agent/src/core/model-resolver.ts:695] [E: packages/coding-agent/src/core/model-resolver.ts:699] [E: packages/coding-agent/src/core/model-resolver.ts:704] [E: packages/coding-agent/test/model-resolver.test.ts:723] [E: packages/coding-agent/test/model-resolver.test.ts:728] [E: packages/coding-agent/test/model-resolver.test.ts:732]
- `packages/coding-agent/src/modes/interactive/model-search.ts`: `getModelSearchText()` 将 `id provider provider/id provider id name` 拼成 scope selector 搜索文本, `getModelSelectorSearchText()` 将 provider 放在领先位置以改善 `/model` 排序 [E: packages/coding-agent/src/modes/interactive/model-search.ts:7] [E: packages/coding-agent/src/modes/interactive/model-search.ts:10] [E: packages/coding-agent/src/modes/interactive/model-search.ts:17] [E: packages/coding-agent/src/modes/interactive/model-search.ts:20]。
- `packages/coding-agent/src/main.ts`: startup runtime 在创建 session 前解析 `parsed.models ?? settingsManager.getEnabledModels()` 为 `scopedModels`, 并在 `buildSessionOptions()` 中把 CLI model、scoped model、thinking level 写入 `CreateAgentSessionOptions` [E: packages/coding-agent/src/main.ts:476] [E: packages/coding-agent/src/main.ts:493] [E: packages/coding-agent/src/main.ts:809] [E: packages/coding-agent/src/main.ts:818] [E: packages/coding-agent/src/main.ts:499] [E: packages/coding-agent/src/main.ts:530]。
- `packages/coding-agent/src/core/sdk.ts`: SDK session 用 `getBranchSelection()` 从 session 恢复 selection（可含 virtual model）；没有显式 `options.model` 且 restore 失败时才调用 `findInitialModel()` [E: packages/coding-agent/src/core/sdk.ts:203] [E: packages/coding-agent/src/core/sdk.ts:203] [E: packages/coding-agent/src/core/sdk.ts:208] [E: packages/coding-agent/src/core/sdk.ts:219] [E: packages/coding-agent/src/core/sdk.ts:220]。
- `packages/coding-agent/test/model-resolver.test.ts`: 行为测试覆盖 colon model id、provider/model ambiguity、custom fallback model id、`:thinking` suffix 和默认模型表 [E: packages/coding-agent/test/model-resolver.test.ts:150] [E: packages/coding-agent/test/model-resolver.test.ts:526] [E: packages/coding-agent/test/model-resolver.test.ts:616] [E: packages/coding-agent/test/model-resolver.test.ts:650] [E: packages/coding-agent/test/model-resolver.test.ts:710]。

## 数据模型与匹配规则

`ScopedModel` 是 model scope 的最小数据结构: 一个 `Model<Api>` 加一个可选 `thinkingLevel`; undefined 表示该 pattern 没有显式指定 thinking level, 后续 cycling 时可继承当前 session thinking level [E: packages/coding-agent/src/core/model-resolver.ts:64] [E: packages/coding-agent/src/core/model-resolver.ts:67] [E: packages/coding-agent/src/main.ts:530] [E: packages/coding-agent/src/main.ts:532]。

`findExactModelReferenceMatch()` 先匹配 canonical `provider/modelId`, 再匹配 slash split 后的 provider/id, 最后才用裸 model id; 裸 id 只有唯一匹配才返回, 多 provider 重名会返回 undefined [E: packages/coding-agent/src/core/model-resolver.ts:88] [E: packages/coding-agent/src/core/model-resolver.ts:99] [E: packages/coding-agent/src/core/model-resolver.ts:109] [E: packages/coding-agent/src/core/model-resolver.ts:128] [E: packages/coding-agent/src/core/model-resolver.ts:129]。

`tryMatchModel()` 在 exact reference 失败后做 partial matching: `model.id` 或 `model.name` 包含 pattern 即为候选; 候选里优先 alias-like id, 多个 alias 按 id 降序取第一个, 没有 alias 时对 dated versions 按 id 降序取第一个 [E: packages/coding-agent/src/core/model-resolver.ts:136] [E: packages/coding-agent/src/core/model-resolver.ts:143] [E: packages/coding-agent/src/core/model-resolver.ts:154] [E: packages/coding-agent/src/core/model-resolver.ts:159] [E: packages/coding-agent/src/core/model-resolver.ts:163]。

`parseModelPattern()` 的 colon 策略是先把完整 pattern 当 model 匹配; 匹配失败后才按最后一个 colon 拆 suffix, suffix 是 valid thinking level 时递归解析 prefix 并返回该 level, suffix 无效时默认 scope mode 会递归 prefix 并给 warning [E: packages/coding-agent/src/core/model-resolver.ts:210] [E: packages/coding-agent/src/core/model-resolver.ts:216] [E: packages/coding-agent/src/core/model-resolver.ts:225] [E: packages/coding-agent/src/core/model-resolver.ts:227] [E: packages/coding-agent/src/core/model-resolver.ts:239] [E: packages/coding-agent/src/core/model-resolver.ts:247] [E: packages/coding-agent/src/core/model-resolver.ts:252]。

CLI resolver 使用 strict colon fallback: `resolveCliModel()` 调 `parseModelPattern(pattern, candidates, { allowInvalidThinkingLevelFallback: false })`, 因此 `--model` 中的 invalid `:suffix` 不会被静默剥成 thinking level; 测试覆盖 `gpt-4o:extended` 与 custom `:banana` 作为 raw model id 的行为 [E: packages/coding-agent/src/core/model-resolver.ts:515] [E: packages/coding-agent/src/core/model-resolver.ts:516] [E: packages/coding-agent/test/model-resolver.test.ts:396] [E: packages/coding-agent/test/model-resolver.test.ts:667]。

## 控制流

1. CLI parser 把 `--provider`、`--model`、`--thinking` 和 `--models` 写进 `Args`; `--models` 是 comma-separated patterns, `--thinking` 只接受 `off|minimal|low|medium|high|xhigh|max` [E: packages/coding-agent/src/cli/args.ts:60] [E: packages/coding-agent/src/cli/args.ts:114] [E: packages/coding-agent/src/cli/args.ts:116] [E: packages/coding-agent/src/cli/args.ts:142] [E: packages/coding-agent/src/cli/args.ts:160] [E: packages/coding-agent/src/cli/args.ts:162]。
2. `main()` 取 `parsed.models ?? settingsManager.getEnabledModels()`，有 patterns 时调用 `resolveModelScope(patterns, modelRuntime)`；结果传入 `buildSessionOptions()` [E: packages/coding-agent/src/main.ts:809] [E: packages/coding-agent/src/main.ts:812] [E: packages/coding-agent/src/main.ts:818]。
3. `resolveModelScope()` 调用 `resolveModelScopeWithDiagnostics()` 并打印 diagnostics；真正 scope 解析只在 `modelRuntime.getAvailable()` 返回的 auth-configured models 内进行，因此 Ctrl+P cycling scope 不会包含当前无 auth 的模型 [E: packages/coding-agent/src/core/model-resolver.ts:372] [E: packages/coding-agent/src/core/model-resolver.ts:377] [E: packages/coding-agent/src/core/model-resolver.ts:364] [E: packages/coding-agent/src/core/model-resolver.ts:369] [E: packages/coding-agent/src/core/model-runtime.ts:481] [E: packages/coding-agent/src/core/model-runtime.ts:495]。
4. Scope pattern 含 `*`、`?` 或 `[` 时走 glob branch: 可从 suffix 解析 thinking level, 并用 `minimatch()` 同时匹配 `provider/modelId` 与裸 `model.id`; 无匹配时记录 diagnostic 后 continue, 最终由 `resolveModelScope()` wrapper 打印 warning [E: packages/coding-agent/src/core/model-resolver.ts:292] [E: packages/coding-agent/src/core/model-resolver.ts:298] [E: packages/coding-agent/src/core/model-resolver.ts:300] [E: packages/coding-agent/src/core/model-resolver.ts:317] [E: packages/coding-agent/src/core/model-resolver.ts:318] [E: packages/coding-agent/src/core/model-resolver.ts:321] [E: packages/coding-agent/src/core/model-resolver.ts:325] [E: packages/coding-agent/src/core/model-resolver.ts:379]。
5. Scope non-glob pattern 走 `parseModelPattern()`; 有 warning 或无 model 时记录 diagnostic, 有 model 时按 `modelsAreEqual()` 去重后 push 到 `scopedModels` [E: packages/coding-agent/src/core/model-resolver.ts:339] [E: packages/coding-agent/src/core/model-resolver.ts:341] [E: packages/coding-agent/src/core/model-resolver.ts:345] [E: packages/coding-agent/src/core/model-resolver.ts:356] [E: packages/coding-agent/src/core/model-resolver.ts:357]。
6. `buildSessionOptions()` 优先解析 CLI `parsed.model`: `resolveCliModel()` 可接收 optional `cliProvider` 与 `cliThinking`, warning/error 被转成 startup diagnostics, 成功时写 `options.model`; `--model pattern:thinking` 只有在没有显式 `--thinking` 时写入 `options.thinkingLevel` [E: packages/coding-agent/src/main.ts:475] [E: packages/coding-agent/src/main.ts:476] [E: packages/coding-agent/src/main.ts:482] [E: packages/coding-agent/src/main.ts:485] [E: packages/coding-agent/src/main.ts:488] [E: packages/coding-agent/src/main.ts:492] [E: packages/coding-agent/src/main.ts:493]。
7. 如果没有 CLI model 且有 scoped models 且 session 没有既有 messages, startup 会优先使用 saved default 中落在 scope 内的 model, 否则使用 scope 的第一个 model; scoped pattern 上的 thinking level 也只在没有 `--thinking` 时生效 [E: packages/coding-agent/src/main.ts:499] [E: packages/coding-agent/src/main.ts:499] [E: packages/coding-agent/src/main.ts:506] [E: packages/coding-agent/src/main.ts:513] [E: packages/coding-agent/src/main.ts:515] [E: packages/coding-agent/src/main.ts:522] [E: packages/coding-agent/src/main.ts:523]。
8. `findInitialModel()` 的 fallback 顺序是: `cliProvider && cliModel` 时解析 CLI 并可 `process.exit(1)`, 非 continuing 时取第一个 scoped model, settings default provider/model, 然后读 `getAvailableSnapshot()`（**不等** in-flight refresh）里 known-provider default, 最后 first snapshot 条目或 undefined [E: packages/coding-agent/src/core/model-resolver.ts:649] [E: packages/coding-agent/src/core/model-resolver.ts:665] [E: packages/coding-agent/src/core/model-resolver.ts:676] [E: packages/coding-agent/src/core/model-resolver.ts:691] [E: packages/coding-agent/src/core/model-resolver.ts:695] [E: packages/coding-agent/src/core/model-resolver.ts:704] [E: packages/coding-agent/src/core/model-resolver.ts:708]。
9. `restoreModelFromSession()` 不是 `findInitialModel()` 内部步骤；它单独用 `modelRuntime.getModel()` 和 `hasConfiguredAuth()` 验证 saved provider/modelId，失败时可回退到 current model 或 available models [E: packages/coding-agent/src/core/model-resolver.ts:714] [E: packages/coding-agent/src/core/model-resolver.ts:719] [E: packages/coding-agent/src/core/model-resolver.ts:721] [E: packages/coding-agent/src/core/model-resolver.ts:724] [E: packages/coding-agent/src/core/model-resolver.ts:726] [E: packages/coding-agent/src/core/model-resolver.ts:741] [E: packages/coding-agent/src/core/model-resolver.ts:734]。本文件不把旧 provider id `azure-openai-responses` 改写成 `azure`：`defaultModelPerProvider` 的键是 `azure`，`getModel(savedProvider, savedModelId)` 原样使用传入的 provider 字符串。`ModelRuntime.getModel` 再原样交给 `Models.getModel`，后者用这个 provider id 取 map；map 里没有该 id 时返回空列表，`getModel` 为 undefined，reason 为 `model no longer exists`。然后用 current model，或按 `defaultModelPerProvider` 在 available snapshot 里找，再不行用第一条 [E: packages/coding-agent/src/core/model-resolver.ts:25] [E: packages/coding-agent/src/core/model-resolver.ts:721] [E: packages/coding-agent/src/core/model-runtime.ts:446] [E: packages/ai/src/models.ts:431] [E: packages/ai/src/models.ts:432] [E: packages/ai/src/models.ts:478] [E: packages/coding-agent/src/core/model-resolver.ts:734] [E: packages/coding-agent/src/core/model-resolver.ts:741] [E: packages/coding-agent/src/core/model-resolver.ts:757] [E: packages/coding-agent/src/core/model-resolver.ts:768]。

## CLI provider/model 解析细节

`resolveCliModel()` 特意用 `modelRuntime.getModels()` 而不是 `getAvailable()`，因为 CLI 可以配合 `--api-key` 做 first-time setup；代码在读取 all models 后才处理 provider map、provider inference 与 fallback custom model [E: packages/coding-agent/src/core/model-resolver.ts:410] [E: packages/coding-agent/src/core/model-resolver.ts:412] [E: packages/coding-agent/src/core/model-resolver.ts:420] [E: packages/coding-agent/src/core/model-resolver.ts:430] [E: packages/coding-agent/src/core/model-resolver.ts:514]。

无显式 `--provider` 时, `resolveCliModel()` 先尝试把 `--model` 的第一个 slash 前缀当 known provider; 这让 `zai/glm-5` 优先解析为 provider `zai` + model `glm-5`, 而不是 gateway provider 下 id 为 `zai/glm-5` 的 raw model [E: packages/coding-agent/src/core/model-resolver.ts:452] [E: packages/coding-agent/src/core/model-resolver.ts:456] [E: packages/coding-agent/src/core/model-resolver.ts:458] [E: packages/coding-agent/test/model-resolver.test.ts:404] [E: packages/coding-agent/test/model-resolver.test.ts:526] [E: packages/coding-agent/test/model-resolver.test.ts:527]。

如果 slash provider inference 命中了一个 unauthenticated provider/model, 但完整 raw model id 存在且唯一 authenticated, resolver 会偏向 authenticated raw id; 这个例外用于处理 raw id 恰好以 known provider name 开头的模型 [E: packages/coding-agent/src/core/model-resolver.ts:525] [E: packages/coding-agent/src/core/model-resolver.ts:529] [E: packages/coding-agent/src/core/model-resolver.ts:531] [E: packages/coding-agent/test/model-resolver.test.ts:520] [E: packages/coding-agent/test/model-resolver.test.ts:566] [E: packages/coding-agent/test/model-resolver.test.ts:567]。

显式 provider 下找不到注册 model 时, `buildFallbackModel()` 会拿该 provider 的 default model 或第一个 provider model 作 base, 再替换成 requested custom model id/name; 如果 model pattern 带 valid `:thinking` 且没有显式 `--thinking`, fallback path 会剥掉 suffix 并在 requested thinking 不是 `off` 时把 fallback model 标为 `reasoning: true` [E: packages/coding-agent/src/core/model-resolver.ts:175] [E: packages/coding-agent/src/core/model-resolver.ts:179] [E: packages/coding-agent/src/core/model-resolver.ts:184] [E: packages/coding-agent/src/core/model-resolver.ts:587] [E: packages/coding-agent/src/core/model-resolver.ts:589] [E: packages/coding-agent/src/core/model-resolver.ts:591] [E: packages/coding-agent/test/model-resolver.test.ts:609] [E: packages/coding-agent/test/model-resolver.test.ts:616] [E: packages/coding-agent/test/model-resolver.test.ts:617] [E: packages/coding-agent/test/model-resolver.test.ts:618]。

## 搜索文本与交互入口

`getModelSearchText(item)` 返回 `${id} ${provider} ${provider}/${id} ${provider} ${id}${name}`, 所以 scoped model selector 支持先打 model id、provider、provider/id 或 display name; `ScopedModelsSelectorComponent.refresh()` 把这个函数交给 `fuzzyFilter()` [E: packages/coding-agent/src/modes/interactive/model-search.ts:7] [E: packages/coding-agent/src/modes/interactive/model-search.ts:10] [E: packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts:222] [E: packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts:220]。

`getModelSelectorSearchText(item)` 返回 `${provider} ${provider}/${id} ${provider} ${id}${name}`, 刻意不把 bare model id 放在 leading position; 其排序动机来自函数前注释, 代码层面可见 `/model` selector 使用该 searchable text [E: packages/coding-agent/src/modes/interactive/model-search.ts:17] [E: packages/coding-agent/src/modes/interactive/model-search.ts:20] [E: packages/coding-agent/src/modes/interactive/components/model-selector.ts:283] [E: packages/coding-agent/src/modes/interactive/components/model-selector.ts:281] [I]。

交互式 autocomplete 也使用 `getModelSearchText()` 过滤当前 session scope 或 available models, 并把候选 label 展示为 `provider/id`; 这条路径是输入框补全, 不是模型解析本身 [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:731] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:744] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:741] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:380] [I]。

## 设计动机与权衡

Colon parsing 的核心权衡是“完整 model id 优先, thinking suffix 其次”: 这样 `qwen/qwen3-coder:exacto` 与 `openai/gpt-4o:extended` 这类 provider-hosted model id 不会被误切成 invalid thinking, 同时 `sonnet:high` 仍能作为 thinking shorthand; 测试覆盖两类行为 [E: packages/coding-agent/src/core/model-resolver.ts:210] [E: packages/coding-agent/test/model-resolver.test.ts:150] [E: packages/coding-agent/test/model-resolver.test.ts:151] [E: packages/coding-agent/test/model-resolver.test.ts:165] [E: packages/coding-agent/test/model-resolver.test.ts:167] [E: packages/coding-agent/test/model-resolver.test.ts:180] [E: packages/coding-agent/test/model-resolver.test.ts:181] [E: packages/coding-agent/test/model-resolver.test.ts:359] [E: packages/coding-agent/test/model-resolver.test.ts:365] [I]。

Scope resolution 只使用 `getAvailable()`（会等 refresh）, CLI resolution 使用 `getModels()`（全部 catalog，含尚未持久化 auth 的模型，以便 `--api-key` first-time setup）。`findInitialModel()` 的 provider-default 扫描用 `getAvailableSnapshot()`，因此启动瞬间可能看不到仍在 refresh 的 provider [E: packages/coding-agent/src/core/model-resolver.ts:369] [E: packages/coding-agent/src/core/model-resolver.ts:420] [E: packages/coding-agent/src/core/model-resolver.ts:691] [I]。

`findInitialModel()` 的参数没有 saved session model，实际 restore helper 是 `restoreModelFromSession()`；SDK 则在 `findInitialModel()` 之前用 `getBranchSelection()` 单独恢复（可恢复 virtual selection）。应把 session restore 视为相邻流程而非 `findInitialModel()` 内部步骤 [E: packages/coding-agent/src/core/model-resolver.ts:622] [E: packages/coding-agent/src/core/model-resolver.ts:714] [E: packages/coding-agent/src/core/sdk.ts:203] [E: packages/coding-agent/src/core/sdk.ts:220] [I]。

## Gotcha

- `findInitialModel()` 的 CLI branch 只有 `cliProvider && cliModel` 同时存在才触发; app startup 的无 provider `--model provider/id` 解析由 `main.ts` 里的 `buildSessionOptions()` 直接调用 `resolveCliModel()` 完成 [E: packages/coding-agent/src/core/model-resolver.ts:649] [E: packages/coding-agent/src/main.ts:475] [E: packages/coding-agent/src/main.ts:476]。
- Scope glob pattern 的 invalid `:suffix` 不会 warning 成 invalid thinking level, 而是整个 suffix 留在 globPattern 里参与匹配; non-glob invalid suffix 才由 `parseModelPattern()` 产生 warning [E: packages/coding-agent/src/core/model-resolver.ts:298] [E: packages/coding-agent/src/core/model-resolver.ts:300] [E: packages/coding-agent/src/core/model-resolver.ts:302] [E: packages/coding-agent/src/core/model-resolver.ts:339] [E: packages/coding-agent/src/core/model-resolver.ts:341] [I]。
- `parseModelPattern("")` 会进入 partial matching, 因为空字符串包含于所有 model id; 现有测试命名覆盖“empty pattern matches via partial matching”, 但断言只排除 `null`, 不能证明不会返回 `undefined`, 因此调用方不应把空 pattern 自动理解为 no-op [E: packages/coding-agent/src/core/model-resolver.ts:143] [E: packages/coding-agent/src/core/model-resolver.ts:145] [E: packages/coding-agent/src/core/model-resolver.ts:154] [E: packages/coding-agent/src/core/model-resolver.ts:159] [E: packages/coding-agent/test/model-resolver.test.ts:206] [E: packages/coding-agent/test/model-resolver.test.ts:209] [I]。
- `defaultModelPerProvider` 是 hard-coded `Partial` map。测试抽查若干 provider 当前默认值，并对每个有 chat catalog 的 built-in 断言 default id 存在于 generated catalog；它仍不是运行时从 `models.generated.ts` 动态挑选“最新”模型 [E: packages/coding-agent/src/core/model-resolver.ts:20] [E: packages/coding-agent/test/model-resolver.test.ts:710] [E: packages/coding-agent/test/model-resolver.test.ts:723] [E: packages/coding-agent/test/model-resolver.test.ts:732] [I]。
- 会话恢复不认旧 Azure provider id。`defaultModelPerProvider` 写的是 `azure: "gpt-5.4"`，`restoreModelFromSession` 不把 `savedProvider` 改写成 `azure`。provider map 没有传入的 id 时 `getModel` 为 undefined，走上面的通用回落 [E: packages/coding-agent/src/core/model-resolver.ts:25] [E: packages/coding-agent/src/core/model-resolver.ts:721] [E: packages/coding-agent/src/core/model-runtime.ts:446] [E: packages/ai/src/models.ts:431] [E: packages/ai/src/models.ts:432] [E: packages/coding-agent/src/core/model-resolver.ts:734]。

## 跨包边界

[subsys.coding-agent.model-registry](model-registry.md) 覆盖 canonical `ModelRuntime`：它聚合 built-in/custom/virtual models，暴露 `getModels()`、`getAvailable()`、`getAvailableSnapshot()`、`getModel()` 与 `hasConfiguredAuth()`；model resolver 只消费这些查询结果做 selection，不负责 provider registry ground truth、virtual routing 或 request auth materialization [E: packages/coding-agent/src/core/model-runtime.ts:441] [E: packages/coding-agent/src/core/model-runtime.ts:445] [E: packages/coding-agent/src/core/model-runtime.ts:481] [E: packages/coding-agent/src/core/model-runtime.ts:499] [E: packages/coding-agent/src/core/model-runtime.ts:543] [I]。

`@earendil-works/pi-ai` 提供 `Model<Api>`、`KnownProvider` 与 `modelsAreEqual()` 类型/工具; resolver 依赖这些类型比较和 provider key 集合, 但 provider 集 ground truth 仍属于 `packages/ai/src/providers/all.ts` 及 generated model catalog, 不是本 coding-agent 节点 [E: packages/coding-agent/src/core/model-resolver.ts:6] [I]。

`@earendil-works/pi-agent-core` 提供 `ThinkingLevel`; resolver 只解析/传递 thinking level, 具体 provider 请求如何把 thinking effort 映射到 wire protocol 属于 agent/ai 层后续执行逻辑 [E: packages/coding-agent/src/core/model-resolver.ts:5] [I]。

## Sources

- packages/coding-agent/src/core/model-resolver.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/ai/src/models.ts
- packages/coding-agent/src/modes/interactive/model-search.ts
- packages/ai/src/types.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts
- packages/coding-agent/src/modes/interactive/components/model-selector.ts
- packages/coding-agent/test/model-resolver.test.ts

## 相关

- [subsys.coding-agent.model-registry](model-registry.md): `ModelRuntime` 的模型清单、custom models、auth configured 检查和请求鉴权；resolver 的可选模型集合来自这里。
