---
id: subsys.ai.lazy-loading
title: wire 客户端懒加载
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/lazy.ts
  - packages/ai/src/api/anthropic-messages.lazy.ts
  - packages/ai/src/api/bedrock-converse-stream.lazy.ts
  - packages/ai/src/api/google-interactions.lazy.ts
  - packages/ai/src/api/openai-decisions.lazy.ts
  - packages/ai/src/api/openrouter-chat-images.lazy.ts
  - packages/ai/src/api/pi-decision.lazy.ts
  - packages/ai/src/api/pi-image.lazy.ts
  - packages/ai/src/lazy-bedrock-provider.ts
  - packages/ai/src/lazy-oauth.ts
  - packages/ai/package.json
symbols:
  - lazyApi
  - lazyStream
  - LazyStreamObserver
  - LazyApiCapabilities
  - registerLazyBedrockProvider
  - registerLazyOAuthFlows
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.oauth-flow
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.lazy-loading` 描述 `pi-ai` 的 wire API 懒加载薄层: `lazyApi(load, capabilities?)` 把异步 API module loader 包装成 `ProviderStreams`, `lazyStream(model, setup, observer?, signal?)` 先同步返回外层 assistant event stream 并支持只读观察与 abort 分类, 另覆盖各新 `.lazy.ts` wrapper 与面向 splitting bundler 的 `lazy-bedrock-provider` / `lazy-oauth` 桥接。

## 能回答的问题

- `lazyApi` 返回的 `ProviderStreams` 有哪些字段, 何时透传 `options?.signal`?
- `lazyStream` 的 `observer?: LazyStreamObserver` 与 `signal?: AbortSignal` 各自控制什么行为?
- setup、auth 或 lazy module loading 失败时如何区分为 `"aborted"` 与 `"error"`?
- 新增了哪些 `.lazy.ts` wrapper 覆盖 text / classifier / image API?
- `lazy-bedrock-provider.ts` 与 `lazy-oauth.ts` 为什么存在?

## 职责边界

`packages/ai/src/api/lazy.ts` 提供通用包装器与观察接口: `lazyStream` 接收会产出 inner assistant event iterable 的 async `setup`、可选 `LazyStreamObserver` 和可选 `AbortSignal`; `lazyApi` 接收产出 `ProviderStreams` 的 async `load` 和可选 `LazyApiCapabilities`。[E: packages/ai/src/api/lazy.ts:37][E: packages/ai/src/api/lazy.ts:65][E: packages/ai/src/api/lazy.ts:67][E: packages/ai/src/api/lazy.ts:68][E: packages/ai/src/api/lazy.ts:69][E: packages/ai/src/api/lazy.ts:100][E: packages/ai/src/api/lazy.ts:105] 它没有 provider-specific payload builder 或 event normalization 分支。[I]

`lazyApi` 自身不选择 provider 或 wire protocol; wire protocol dispatch 属于 `subsys.ai.wire-protocol-dispatch`, 本节点只说明选中某个 `ProviderStreams` / `ProviderClassifier` / `ProviderImages` 后如何按需加载目标模块并处理 setup 失败。

## 关键文件

- `packages/ai/src/api/lazy.ts`: 定义 `createSetupErrorMessage`、`LazyStreamObserver`、`forwardStream`、`lazyStream`、`LazyApiCapabilities` 与 `lazyApi`。[E: packages/ai/src/api/lazy.ts:4][E: packages/ai/src/api/lazy.ts:37][E: packages/ai/src/api/lazy.ts:42][E: packages/ai/src/api/lazy.ts:65][E: packages/ai/src/api/lazy.ts:100][E: packages/ai/src/api/lazy.ts:105]
- `packages/ai/src/api/anthropic-messages.lazy.ts`: 支持可选 `settings?: AnthropicMessagesSettings` 并按实例缓存 `anthropicMessagesStreams(settings)`。[E: packages/ai/src/api/anthropic-messages.lazy.ts:6][E: packages/ai/src/api/anthropic-messages.lazy.ts:7][E: packages/ai/src/api/anthropic-messages.lazy.ts:8][E: packages/ai/src/api/anthropic-messages.lazy.ts:10]
- `packages/ai/src/api/bedrock-converse-stream.lazy.ts`: 变量 specifier 相对 `import.meta.url` 解析, 并导出 `setBedrockProviderModule` 与 `setBedrockProviderLoader` 供 bundler 覆写。[E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:12][E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:14][E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:24][E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:34][E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:38]
- `packages/ai/src/lazy-bedrock-provider.ts`（exports `./lazy-bedrock-provider`）: `registerLazyBedrockProvider()` 注入字面量 `import("./api/bedrock-converse-stream.ts")`。[E: packages/ai/src/lazy-bedrock-provider.ts:11][E: packages/ai/src/lazy-bedrock-provider.ts:12][E: packages/ai/package.json:55]
- `packages/ai/src/lazy-oauth.ts`（exports `./lazy-oauth`）: `registerLazyOAuthFlows()` 为 10 个 OAuth flow 注册字面量 dynamic import loader。[E: packages/ai/src/lazy-oauth.ts:11][E: packages/ai/src/lazy-oauth.ts:12][E: packages/ai/src/lazy-oauth.ts:17][E: packages/ai/src/lazy-oauth.ts:23][E: packages/ai/package.json:59]

## 数据模型

`LazyStreamObserver` 是同步、只读的转发观察钩子, 包含可选 `onEvent?(event)` 与 `onResult?(result)`。[E: packages/ai/src/api/lazy.ts:37][E: packages/ai/src/api/lazy.ts:38][E: packages/ai/src/api/lazy.ts:39]

`createSetupErrorMessage(model, error, timestamp, stopReason)` 保留 `model.api`、`model.provider` 和 `model.id`, usage/cost 全写零值, `stopReason` 为传入的 `"error" | "aborted"`, `timestamp` 使用 `lazyStream` 创建时刻捕获的 `startedAt`（以便 `AssistantMessageEventStream` 计时口径一致）, 并把 unknown error 转为 `errorMessage` 字符串。[E: packages/ai/src/api/lazy.ts:4][E: packages/ai/src/api/lazy.ts:8][E: packages/ai/src/api/lazy.ts:13][E: packages/ai/src/api/lazy.ts:14][E: packages/ai/src/api/lazy.ts:15][E: packages/ai/src/api/lazy.ts:24][E: packages/ai/src/api/lazy.ts:25][E: packages/ai/src/api/lazy.ts:26][E: packages/ai/src/api/lazy.ts:71]

`lazyApi(load, capabilities?)` 返回含 `stream` 和 `streamSimple` 的 `ProviderStreams` 对象, 两者均向 `lazyStream` 传入 `options?.signal`; 当 `LazyApiCapabilities` 的 `fetchDeferred` / `cancelDeferred` 为真时会额外挂上对应方法（`fetchDeferred` 同样传入 `options?.signal`）, 若 loaded module 缺少对应实现则抛错。[E: packages/ai/src/api/lazy.ts:100][E: packages/ai/src/api/lazy.ts:105][E: packages/ai/src/api/lazy.ts:107][E: packages/ai/src/api/lazy.ts:108][E: packages/ai/src/api/lazy.ts:109][E: packages/ai/src/api/lazy.ts:114][E: packages/ai/src/api/lazy.ts:118][E: packages/ai/src/api/lazy.ts:119][E: packages/ai/src/api/lazy.ts:124][E: packages/ai/src/api/lazy.ts:128][E: packages/ai/src/api/lazy.ts:131][E: packages/ai/src/api/lazy.ts:134]

## 新增的 lazy API wrapper

| 文件 | 导出工厂 | 返回类型 | 目标实现 | 证据 |
|---|---|---|---|---|
| `packages/ai/src/api/google-interactions.lazy.ts` | `googleInteractionsApi` | `ProviderStreams`（经 `lazyApi`） | `./google-interactions.ts` | [E: packages/ai/src/api/google-interactions.lazy.ts:4] |
| `packages/ai/src/api/openai-decisions.lazy.ts` | `openAIDecisionsApi` | `ProviderClassifier` | `./openai-decisions.ts` `.classify` | [E: packages/ai/src/api/openai-decisions.lazy.ts:3] |
| `packages/ai/src/api/openrouter-chat-images.lazy.ts` | `openrouterChatImagesApi` | `ProviderImages` | `./openrouter-chat-images.ts` `.generateImages` | [E: packages/ai/src/api/openrouter-chat-images.lazy.ts:3] |
| `packages/ai/src/api/pi-decision.lazy.ts` | `piDecisionApi` | `ProviderClassifier` | `./pi-decision.ts` `.classify` | [E: packages/ai/src/api/pi-decision.lazy.ts:3] |
| `packages/ai/src/api/pi-image.lazy.ts` | `piImageApi` | `ProviderImages` | `./pi-image.ts` `.generateImages` | [E: packages/ai/src/api/pi-image.lazy.ts:3] |

classifier 与 image wrapper 不经 `lazyStream`, 而是直接在 `async` 方法里 `await import(...)` 后转调目标函数。

## 控制流

1. `lazyStream@packages/ai/src/api/lazy.ts:65` 先记录 `startedAt = Date.now()`, 创建 `outer = new AssistantMessageEventStream()` 与防重的 `observeResult` 闭包, 不等待 `setup` 完成即返回 `outer`。[E: packages/ai/src/api/lazy.ts:71][E: packages/ai/src/api/lazy.ts:72][E: packages/ai/src/api/lazy.ts:73][E: packages/ai/src/api/lazy.ts:74][E: packages/ai/src/api/lazy.ts:77][E: packages/ai/src/api/lazy.ts:92]
2. `setup()` resolve 为 `inner` 后调用 `forwardStream(outer, inner, observer, observeResult)`; `for await` 逐条 `target.push(event)` 并回调 `observer?.onEvent?.(event)`, 同时追踪 `done` / `error` 的消息作 `result`。[E: packages/ai/src/api/lazy.ts:42][E: packages/ai/src/api/lazy.ts:48][E: packages/ai/src/api/lazy.ts:49][E: packages/ai/src/api/lazy.ts:50][E: packages/ai/src/api/lazy.ts:51][E: packages/ai/src/api/lazy.ts:52][E: packages/ai/src/api/lazy.ts:53][E: packages/ai/src/api/lazy.ts:81]
3. `inner` 结束后若 `hasResult(source)` 为真则 `result = await source.result()`, 随后 `target.end(result)` 并调用 `observeResult(result)`。[E: packages/ai/src/api/lazy.ts:55][E: packages/ai/src/api/lazy.ts:56][E: packages/ai/src/api/lazy.ts:57]
4. `setup()` reject 时, `reason` 取 `signal?.aborted ? "aborted" : "error"`, 构造 `createSetupErrorMessage(model, error, startedAt, reason)`, 构造 `{ type: "error", reason, error: message }` 依次执行 `outer.push(event)`、`observer?.onEvent?.(event)`、`outer.end(message)` 与 `observeResult(message)`。[E: packages/ai/src/api/lazy.ts:82][E: packages/ai/src/api/lazy.ts:83][E: packages/ai/src/api/lazy.ts:84][E: packages/ai/src/api/lazy.ts:85][E: packages/ai/src/api/lazy.ts:86][E: packages/ai/src/api/lazy.ts:87][E: packages/ai/src/api/lazy.ts:88][E: packages/ai/src/api/lazy.ts:89]
5. `lazyApi` 的 `stream` / `streamSimple` / `fetchDeferred` 都在 `lazyStream` 的 async setup 内 `await load()` 后转调目标方法, 并传入 `options?.signal`。[E: packages/ai/src/api/lazy.ts:107][E: packages/ai/src/api/lazy.ts:108][E: packages/ai/src/api/lazy.ts:109][E: packages/ai/src/api/lazy.ts:110][E: packages/ai/src/api/lazy.ts:118][E: packages/ai/src/api/lazy.ts:120][E: packages/ai/src/api/lazy.ts:128]

## error / edge

- `observeResult` 用 `observedResult` 布尔锁保证 `observer.onResult` 最多触发一次。[E: packages/ai/src/api/lazy.ts:73][E: packages/ai/src/api/lazy.ts:74][E: packages/ai/src/api/lazy.ts:75][E: packages/ai/src/api/lazy.ts:76][E: packages/ai/src/api/lazy.ts:77]
- `lazy.ts` 没有手写 module memoization state, 每次 stream call 都会 `await load()`; load dedupe 依赖宿主 ES module cache。[E: packages/ai/src/api/lazy.ts:105][E: packages/ai/src/api/lazy.ts:108][E: packages/ai/src/api/lazy.ts:112][I]
- `lazy-bedrock-provider.ts` 与 `lazy-oauth.ts` 仅供支持 dynamic import splitting 的 Node bundle 使用; browser bundle 不得导入它们, 因为目标实现依赖 Node-only API 或 AWS SDK。[E: packages/ai/src/lazy-bedrock-provider.ts:11][E: packages/ai/src/lazy-oauth.ts:11][I]

## 跨包边界

`subsys.ai.wire-protocol-dispatch` 覆盖 `Model.api` 如何选中 `ProviderStreams` implementation; `subsys.ai.lazy-loading` 覆盖选中后的延迟加载、setup error/abort 编码与 `LazyStreamObserver` 观察钩子。

`subsys.ai.oauth-flow` 描述 10 个 OAuth flow 本身与 standalone Bun 的 `bun-oauth.ts`; `lazy-oauth.ts` 与之共用 `registerBundledOAuthFlowLoaders()`。

## Sources

- packages/ai/src/api/lazy.ts
- packages/ai/src/api/anthropic-messages.lazy.ts
- packages/ai/src/api/bedrock-converse-stream.lazy.ts
- packages/ai/src/api/google-interactions.lazy.ts
- packages/ai/src/api/openai-decisions.lazy.ts
- packages/ai/src/api/openrouter-chat-images.lazy.ts
- packages/ai/src/api/pi-decision.lazy.ts
- packages/ai/src/api/pi-image.lazy.ts
- packages/ai/src/lazy-bedrock-provider.ts
- packages/ai/src/lazy-oauth.ts
- packages/ai/package.json

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `Model.api` 到 `ProviderStreams` implementation 的选择层。
- [subsys.ai.oauth-flow](oauth-flow.md) - OAuth flow 加载入口与 standalone Bun / splitting bundler 注册机制。
