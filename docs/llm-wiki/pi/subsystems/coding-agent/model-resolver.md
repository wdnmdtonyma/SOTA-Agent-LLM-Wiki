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
  - findProviderDefault
  - resolveModelReference
  - resolveModelScopeFromModels
  - getModelSearchText
related:
  - subsys.coding-agent.model-registry
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 模型解析子系统通过统一的 `resolveModelReference()` 解析 CLI/scope/settings 引用, 并由 `findInitialModel()` 结合动态 `provider.getDefaultModelId()`(如 Radius 推荐模型)与 `defaultModelPerProvider` 选择初始 `Model<Api>` 和 `ThinkingLevel`, 同时给交互式 selector 提供带 `rank` 惩罚的搜索文本。

## 能回答的问题

- `resolveModelReference()` 如何处理 `provider/id`、`:thinking` 后缀、fuzzy 匹配与跨 provider 歧义?
- `--models` 或 `enabledModels` 如何变成 Ctrl+P cycling scope?
- `findInitialModel()` 的新优先级是什么, 以及它如何按需触发带 `getDefaultModelId` 的 provider catalog 发现?
- 为什么 `defaultModelPerProvider` 含 `google-ai-ultra`、`qwen-token-plan-individual-cn` 和更新后的 Radius 默认模型?
- 交互式 `/model` selector 与 scoped model selector 的搜索文本与 `rank` 惩罚如何工作?
- virtual model (`api: "pi-virtual"`) 会不会被当成普通 catalog 条目解析?

## 职责边界

`packages/coding-agent/src/core/model-resolver.ts` 负责 model reference matching、model scope resolution、CLI model resolution、provider 推荐默认解析(`findProviderDefault`)以及初始模型选择(`findInitialModel`) [E: packages/coding-agent/src/core/model-resolver.ts:150] [E: packages/coding-agent/src/core/model-resolver.ts:336] [E: packages/coding-agent/src/core/model-resolver.ts:442] [E: packages/coding-agent/src/core/model-resolver.ts:535] [E: packages/coding-agent/src/core/model-resolver.ts:558]。它消费 `ModelRuntime`, 不加载 `models.json` 或解析凭证; 对 virtual model 也不做特殊分支, 因为 virtual 条目已通过 `withVirtualModels()` 叠加进 `getModels()` / `getAvailable()` [E: packages/coding-agent/src/core/model-runtime.ts:308] [E: packages/coding-agent/src/core/model-runtime.ts:785] [I]。

旧的 `restoreModelFromSession()` 与 `parseModelPattern()` 已整合进 `resolveModelReference()` 和 `findInitialModel()` 的 `options.sessionModel` 分支 [E: packages/coding-agent/src/core/model-resolver.ts:150] [E: packages/coding-agent/src/core/model-resolver.ts:561] [E: packages/coding-agent/src/core/model-resolver.ts:622]。

`packages/coding-agent/src/modes/interactive/model-search.ts` 只负责 fuzzy search 的 searchable string 与 `getModelSearchPenalty()`; UI 列表和交互在 selector 组件中完成 [E: packages/coding-agent/src/modes/interactive/model-search.ts:8] [E: packages/coding-agent/src/modes/interactive/model-search.ts:25] [E: packages/coding-agent/src/modes/interactive/model-search.ts:56]。

## 关键文件

- `packages/coding-agent/src/core/model-resolver.ts`: `defaultModelPerProvider`、`resolveModelReference()`、`findExactModelReferenceMatch()`、`resolveModelScopeFromModels()`、`resolveModelScopeWithDiagnostics()`、`resolveCliModel()`、`findProviderDefault()`、`findInitialModel()` [E: packages/coding-agent/src/core/model-resolver.ts:19] [E: packages/coding-agent/src/core/model-resolver.ts:150] [E: packages/coding-agent/src/core/model-resolver.ts:180] [E: packages/coding-agent/src/core/model-resolver.ts:336] [E: packages/coding-agent/src/core/model-resolver.ts:412] [E: packages/coding-agent/src/core/model-resolver.ts:442] [E: packages/coding-agent/src/core/model-resolver.ts:535] [E: packages/coding-agent/src/core/model-resolver.ts:558]。
- `packages/coding-agent/src/modes/interactive/model-search.ts`: `getModelSearchText()`、`getModelSelectorSearchText()`、`getModelSearchPenalty()` 与 `getDistinctModelName()` [E: packages/coding-agent/src/modes/interactive/model-search.ts:25] [E: packages/coding-agent/src/modes/interactive/model-search.ts:41] [E: packages/coding-agent/src/modes/interactive/model-search.ts:56]。
- `packages/coding-agent/src/main.ts` 与 `packages/coding-agent/src/core/sdk.ts`: 分别在 CLI 启动和 SDK 会话初始化中调用 `resolveModelScopeWithDiagnostics()`、`resolveCliModel()`、`getBranchSelection()` 和 `findInitialModel()` [E: packages/coding-agent/src/main.ts:523] [E: packages/coding-agent/src/main.ts:893] [E: packages/coding-agent/src/core/sdk.ts:220] [E: packages/coding-agent/src/core/sdk.ts:225]。
- `packages/coding-agent/test/model-resolver.test.ts`: 覆盖 `resolveModelReference`、`resolveModelScopeWithDiagnostics`、`resolveCliModel` 和 `defaultModelPerProvider` 与 generated catalog 一致性 [E: packages/coding-agent/test/model-resolver.test.ts:329] [E: packages/coding-agent/test/model-resolver.test.ts:477] [E: packages/coding-agent/test/model-resolver.test.ts:693] [E: packages/coding-agent/test/model-resolver.test.ts:708]。

## 默认模型表与动态推荐

`defaultModelPerProvider` 是 `Partial<Record<KnownProvider, string>>`, 现含 `radius: "deepseek-v4.1-flash"`、`google-ai-ultra: "gemini-helium"`、`qwen-token-plan-individual-cn: "qwen3.8-max"`、`openai: "gpt-6.2-sol"`、`azure: "gpt-6.2-sol"`、`anthropic: "claude-opus-5-5"` 等条目; 测试断言每个有 generated chat catalog 的内置 provider 都有有效默认值, 无 chat 模型的 provider 为 `undefined` [E: packages/coding-agent/src/core/model-resolver.ts:19] [E: packages/coding-agent/src/core/model-resolver.ts:23] [E: packages/coding-agent/src/core/model-resolver.ts:24] [E: packages/coding-agent/src/core/model-resolver.ts:26] [E: packages/coding-agent/src/core/model-resolver.ts:31] [E: packages/coding-agent/src/core/model-resolver.ts:58] [E: packages/coding-agent/test/model-resolver.test.ts:708] [E: packages/coding-agent/test/model-resolver.test.ts:713] [E: packages/coding-agent/test/model-resolver.test.ts:717]。

`findProviderDefault(runtime, provider, models)` 先调用 `runtime.getProvider(provider)?.getDefaultModelId?.()`(如 Radius 基于远程元数据返回动态推荐 id; 异常视为无推荐), 在 `models` 中命中则返回, 否则回退到 `defaultModelPerProvider[provider]` [E: packages/coding-agent/src/core/model-resolver.ts:535] [E: packages/coding-agent/src/core/model-resolver.ts:542] [E: packages/coding-agent/src/core/model-resolver.ts:547] [E: packages/coding-agent/src/core/model-resolver.ts:548]。

## 统一引用解析与匹配规则

`resolveModelReference(request, models, usable)` 接收 `{ text, provider?, thinkingSuffix: "none" | "strict" | "lenient", fuzzy }`, 返回判别联合 `status: "resolved" | "ambiguous" | "not-found"` [E: packages/coding-agent/src/core/model-resolver.ts:77] [E: packages/coding-agent/src/core/model-resolver.ts:89] [E: packages/coding-agent/src/core/model-resolver.ts:94] [E: packages/coding-agent/src/core/model-resolver.ts:150]。它先收集所有候选再挑 provider, 因此 catalog 顺序不再决定结果, 多个 provider 都有同一 id 时会显式报 `ambiguous` [E: packages/coding-agent/src/core/model-resolver.ts:259] [E: packages/coding-agent/src/core/model-resolver.ts:265]。

- `splitProviderPrefix()` 按已知 provider id 最长前缀匹配, 兼容自身含 `/` 的 provider id [E: packages/coding-agent/src/core/model-resolver.ts:128] [E: packages/coding-agent/src/core/model-resolver.ts:133]。
- `selectReference()` 让该 provider 自己的字面 id(如 OpenRouter 的 `openrouter/free`)优先于其模糊匹配, 并仅用 `usable(provider)` 在跨 provider 重名间打破平局 [E: packages/coding-agent/src/core/model-resolver.ts:250] [E: packages/coding-agent/src/core/model-resolver.ts:261] [E: packages/coding-agent/src/core/model-resolver.ts:263]。
- `bestFuzzyMatch()` 先按最低 `model.rank ?? 0` 过滤, 再优先 alias(非 `-YYYYMMDD` 或 `-latest`), 最后按 id 降序 [E: packages/coding-agent/src/core/model-resolver.ts:293] [E: packages/coding-agent/src/core/model-resolver.ts:295] [E: packages/coding-agent/src/core/model-resolver.ts:297] [E: packages/coding-agent/src/core/model-resolver.ts:298] [E: packages/coding-agent/src/core/model-resolver.ts:301]。
- 仅在完整文本无匹配时才拆尾部 `:<thinking>` 后缀, 避免误拆 `qwen/qwen3-coder:exacto` 等含冒号 id; `strict` 保留无效后缀作为 id(CLI 使用), `lenient` 剥离并产生 warning(scope 使用), `none` 不拆 [E: packages/coding-agent/src/core/model-resolver.ts:180] [E: packages/coding-agent/src/core/model-resolver.ts:206] [E: packages/coding-agent/src/core/model-resolver.ts:207] [E: packages/coding-agent/src/core/model-resolver.ts:479]。

## 控制流

1. CLI 解析 `--provider`、`--model`、`--thinking`、`--models` 后, `main.ts` 取 `parsed.models ?? settingsManager.getEnabledModels()` 调用 `resolveModelScopeWithDiagnostics(modelPatterns, modelRuntime, { signal: AbortSignal.timeout(15_000) })`, 该函数再经 `modelRuntime.getAvailable()` 委托 `resolveModelScopeFromModels()` [E: packages/coding-agent/src/main.ts:890] [E: packages/coding-agent/src/main.ts:893] [E: packages/coding-agent/src/core/model-resolver.ts:412] [E: packages/coding-agent/src/core/model-resolver.ts:417]。
2. `resolveModelScopeFromModels()` 对含 `*` / `?` / `[` 的 pattern 先试 exact 匹配(兼容 `bracketed-model[1m]`), 未命中再走 `minimatch()` 匹配 `provider/id` 或裸 `id`; 非 glob pattern 走 `resolveModelReference({ thinkingSuffix: "lenient", fuzzy: true })`, 若 `ambiguous` 则全部加入并附 warning [E: packages/coding-agent/src/core/model-resolver.ts:361] [E: packages/coding-agent/src/core/model-resolver.ts:368] [E: packages/coding-agent/src/core/model-resolver.ts:381] [E: packages/coding-agent/src/core/model-resolver.ts:392] [E: packages/coding-agent/src/core/model-resolver.ts:404] [E: packages/coding-agent/src/core/model-resolver.ts:406]。
3. `buildSessionOptions()` 优先调 `resolveCliModel()`: 在 `modelRuntime.getModels()`(全量 catalog, 便于 `--api-key` 首次配置)上以 `thinkingSuffix: "strict"` 调用 `resolveModelReference()`; 传入 `inlineApiKey` 时 `usable` 恒为 `false`, 防止已存凭证代为消歧 [E: packages/coding-agent/src/main.ts:523] [E: packages/coding-agent/src/core/model-resolver.ts:442] [E: packages/coding-agent/src/core/model-resolver.ts:458] [E: packages/coding-agent/src/core/model-resolver.ts:479] [E: packages/coding-agent/src/core/model-resolver.ts:482]。未找到但带目标 provider 时 `buildFallbackModel()` 构造自定义 model id [E: packages/coding-agent/src/core/model-resolver.ts:305] [E: packages/coding-agent/src/core/model-resolver.ts:516] [E: packages/coding-agent/src/core/model-resolver.ts:518]。
4. 无 CLI model 且有 scoped models 且非已有会话时, `buildSessionOptions()` 优先取落在 scope 内的 saved default, 否则取第一个 scoped model [E: packages/coding-agent/src/main.ts:542] [E: packages/coding-agent/src/main.ts:549] [E: packages/coding-agent/src/main.ts:556]。
5. `sdk.ts` 先用 `getBranchSelection()` 取会话保存的 `sessionModel`, 再调用 `findInitialModel()` [E: packages/coding-agent/src/core/sdk.ts:220] [E: packages/coding-agent/src/core/sdk.ts:225]。`findInitialModel()` 按以下顺序选模:
   - 非 `isContinuing` 且 `scopedModels` 非空时取第一项 [E: packages/coding-agent/src/core/model-resolver.ts:581]。
   - 在非 `PI_OFFLINE` 时, 为所有同时具有 `getDefaultModelId`、`refreshModels` 且已配置 auth 的 provider(如 Radius)建 `pending` 表, 共享一个 5s 超时 `AbortSignal` 按需触发单次 `modelRuntime.refresh({ providers: [id], signal })` [E: packages/coding-agent/src/core/model-resolver.ts:594] [E: packages/coding-agent/src/core/model-resolver.ts:595] [E: packages/coding-agent/src/core/model-resolver.ts:597] [E: packages/coding-agent/src/core/model-resolver.ts:608] [E: packages/coding-agent/src/core/model-resolver.ts:609]。
   - 依次尝试恢复 `options.sessionModel`、settings `defaultProvider`/`defaultModelId`; 缓存未命中且在 `pending` 中时会触发 `discover(provider)` [E: packages/coding-agent/src/core/model-resolver.ts:614] [E: packages/coding-agent/src/core/model-resolver.ts:622] [E: packages/coding-agent/src/core/model-resolver.ts:627]。
   - 否则按 `defaultModelPerProvider`、`byProvider` 和 `pending` 的并集扫描可用快照, 调用 `findProviderDefault(modelRuntime, id, models)` 取推荐或内置默认, 最后兜底到 `getAvailableSnapshot()[0]` [E: packages/coding-agent/src/core/model-resolver.ts:630] [E: packages/coding-agent/src/core/model-resolver.ts:631] [E: packages/coding-agent/src/core/model-resolver.ts:639] [E: packages/coding-agent/src/core/model-resolver.ts:642]。
   - `thinkingLevel` 优先取 `modelThinkingLevels["provider/id"]`, 再回退 `defaultThinkingLevel` / `DEFAULT_THINKING_LEVEL` [E: packages/coding-agent/src/core/model-resolver.ts:644] [E: packages/coding-agent/src/core/model-resolver.ts:647]。

## 搜索文本与交互入口

`getModelSearchText(item)` 拼出 `${id} ${provider} ${provider}/${id} ${provider} ${id}${searchSuffix(item)}`(suffix 含 `name` 和 `label`), 供 scope selector 与 autocomplete 使用 [E: packages/coding-agent/src/modes/interactive/model-search.ts:8] [E: packages/coding-agent/src/modes/interactive/model-search.ts:13]。`getModelSelectorSearchText(item)` 省略前导裸 id 以便 `/model` 优先匹配 `provider/` 前缀 [E: packages/coding-agent/src/modes/interactive/model-search.ts:56] [E: packages/coding-agent/src/modes/interactive/model-search.ts:58]。`getModelSearchPenalty(model)` 返回 `(model.rank ?? 0) * 5`, 让较低 `rank` 在相近模糊匹配中胜出而不盖过明显更佳的文本匹配 [E: packages/coding-agent/src/modes/interactive/model-search.ts:22] [E: packages/coding-agent/src/modes/interactive/model-search.ts:25]。

## 设计动机与权衡

- 统一的 `resolveModelReference()` 消除早期多个 helper 之间不一致的 catalog 顺序依赖, 并显式区分 `resolved` / `ambiguous` / `not-found` [E: packages/coding-agent/src/core/model-resolver.ts:150] [E: packages/coding-agent/src/core/model-resolver.ts:94]。
- `findInitialModel()` 仅对声明了 `getDefaultModelId` 且已认证的动态 provider 执行按需 5s 刷新, 避免为静态 provider 阻塞启动 [E: packages/coding-agent/src/core/model-resolver.ts:594] [E: packages/coding-agent/src/core/model-resolver.ts:597] [E: packages/coding-agent/src/core/model-resolver.ts:608]。

## Gotcha

- `resolveCliModel()` 在 `inlineApiKey` 为真时禁用凭据消歧, 因此 `--api-key` 配合多 provider 同名模型会报 `ambiguous` 提示改用 `--provider` 或 `provider/model` [E: packages/coding-agent/src/core/model-resolver.ts:482] [E: packages/coding-agent/src/core/model-resolver.ts:492] [E: packages/coding-agent/src/core/model-resolver.ts:500]。
- `defaultModelPerProvider` 对 `azure` 使用新 id `azure`, 不再兼容旧的 `azure-openai-responses` 字符串; `restore()` 直接按原样调用 `modelRuntime.getModel(provider, id)` [E: packages/coding-agent/src/core/model-resolver.ts:24] [E: packages/coding-agent/src/core/model-resolver.ts:616]。
- `findProviderDefault()` 捕获 `getDefaultModelId()` 的异常并回退到静态默认, 因此坏掉的扩展推荐不会隐藏内置默认模型 [E: packages/coding-agent/src/core/model-resolver.ts:541] [E: packages/coding-agent/src/core/model-resolver.ts:543] [E: packages/coding-agent/src/core/model-resolver.ts:548]。
- `resolveModelReference()` 对空/纯空白文本直接返回 `{ status: "not-found" }`, 不再退化为匹配任意模型 [E: packages/coding-agent/src/core/model-resolver.ts:155] [E: packages/coding-agent/src/core/model-resolver.ts:156]。

## 跨包边界

[subsys.coding-agent.model-registry](model-registry.md) 覆盖 canonical `ModelRuntime`(含 `getModels()`、`getAvailable()`、`getAvailableSnapshot()`、`getProvider()` 与 `hasConfiguredAuth()`); 本节点只消费这些接口做选择与推荐 [E: packages/coding-agent/src/core/model-runtime.ts:468] [E: packages/coding-agent/src/core/model-runtime.ts:472] [I]。

`@earendil-works/pi-ai` 提供 `Model<Api>`、`KnownProvider` 与 `modelsAreEqual()`; `@earendil-works/pi-agent-core` 提供 `ThinkingLevel` [E: packages/coding-agent/src/core/model-resolver.ts:5] [E: packages/coding-agent/src/core/model-resolver.ts:6] [I]。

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

- [subsys.coding-agent.model-registry](model-registry.md): `ModelRuntime` 的模型清单、custom models、auth configured 检查和请求鉴权; resolver 的可选模型集合来自这里。
