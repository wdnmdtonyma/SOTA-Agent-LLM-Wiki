---
id: subsys.coding-agent.virtual-models
title: Virtual models 路由
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/virtual-models.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/model-registry.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/agent-session-services.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/core/model-resolver.ts
  - packages/coding-agent/src/core/usage-totals.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/index.ts
  - packages/coding-agent/src/modes/interactive/components/footer.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/test/virtual-models.test.ts
  - packages/coding-agent/test/suite/virtual-models.test.ts
  - packages/agent/src/agent-loop.ts
  - packages/ai/src/types.ts
  - packages/ai/src/api/transform-messages.ts
  - packages/ai/src/utils/model-operations.ts
symbols:
  - VIRTUAL_MODEL_API
  - VIRTUAL_MODEL_STATE_ENTRY
  - isVirtualModel
  - createVirtualModel
  - withVirtualModels
  - getBranchSelection
  - getVirtualModelState
  - findLatestResponse
  - ModelRouteReason
  - ModelRouteRequest
  - ModelRoute
  - VirtualModelDefinition
  - VirtualModelStateData
  - ModelRuntime.registerVirtualModel
  - ModelRuntime.resolveModel
  - ModelRuntime.streamSimple
related:
  - subsys.coding-agent.model-registry
  - subsys.coding-agent.model-resolver
  - surface.providers.overview
  - ref.ai.model-catalog
  - subsys.coding-agent.agent-session
  - subsys.coding-agent.session-manager
  - surface.extensions.contribution-points
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> Virtual model 是 coding-agent catalog 里可选的 `api: "pi-virtual"` 条目: selection(`model_change`、`agent.state.model`、`ctx.model`)可以叫它; 每次请求由 `route()` 映射到有凭证的物理模型。Providers 只 stream 物理模型; routing 之后 `pi-virtual` 永远不会到达 provider。

## 能回答的问题

- `VIRTUAL_MODEL_API` / `VIRTUAL_MODEL_STATE_ENTRY` 各写在哪、谁消费?
- `ModelRuntime` 怎样把 virtual model 装进 provider catalog(`withVirtualModels`, 含透传 `getDefaultModelId`)?
- selection 与 dispatch 分别记在 session 的什么 entry 上, 以及 `responseModel` 如何参与成本归桶?
- `route()` 的 `user` / `continuation` / `retry` / `direct` 何时触发?
- session branch 上的 router state 何时写入、fork/`/tree` 会不会跟错枝?
- 为什么 `stream()` 打 virtual model 会失败, 而 `streamSimple()` 会先 route?
- resume 如何恢复 virtual selection, 注销后又怎样 fallback 到最后一次物理回答?

## 职责边界

`packages/coding-agent/src/core/virtual-models.ts` 定义 catalog 形态、session 上的 selection/state lookup, 以及把 virtual 条目叠进 `Provider` 的 `withVirtualModels()` [E: packages/coding-agent/src/core/virtual-models.ts:29] [E: packages/coding-agent/src/core/virtual-models.ts:32] [E: packages/coding-agent/src/core/virtual-models.ts:201]。

`ModelRuntime` 是唯一持有 `route` 闭包的地方: `registerVirtualModel()` 写入 `virtualModels` map, `recomposeProvider()` 用 `withVirtualModels()` 叠进 `pi-ai` `Models`, `resolveModel()` 调 router 并校验目标是有凭证的物理 chat model [E: packages/coding-agent/src/core/model-runtime.ts:183] [E: packages/coding-agent/src/core/model-runtime.ts:308] [E: packages/coding-agent/src/core/model-runtime.ts:1044] [E: packages/coding-agent/src/core/model-runtime.ts:1083]。

`ModelRegistry` 只把 `registerVirtualModel` / `unregisterVirtualModel` / `stream` / `streamSimple` 转给 `ModelRuntime`, 给 extension 同步 facade [E: packages/coding-agent/src/core/model-registry.ts:225] [E: packages/coding-agent/src/core/model-registry.ts:229] [E: packages/coding-agent/src/core/model-registry.ts:129] [E: packages/coding-agent/src/core/model-registry.ts:138]。

`AgentSession._installAgentRequestProjection()` 在 agent loop 的 `prepareRequest` 里做 per-request 路由, selection 留在 `agent.state.model`; assistant message 记下物理 `provider` / `api` / `model`(以及服务端返回的 `responseModel`) [E: packages/coding-agent/src/core/agent-session.ts:930] [E: packages/coding-agent/src/core/agent-session.ts:938] [E: packages/coding-agent/src/core/agent-session.ts:958]。

本节点不枚举 built-in provider 或 generated chat catalog: 那是 [surface.providers.overview](../../surface/providers/overview.md) 与 [ref.ai.model-catalog](../../reference/model-catalog.md)。Virtual model **不在** `KnownApi` 十一个 wire API 里; `Api` 允许任意 string, `pi-virtual` 是 coding-agent 自己的 sentinel [E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:80] [E: packages/coding-agent/src/core/virtual-models.ts:29]。

## 关键文件

- `packages/coding-agent/src/core/virtual-models.ts`: `VIRTUAL_MODEL_API`、`VIRTUAL_MODEL_STATE_ENTRY`、`createVirtualModel`、`withVirtualModels`、`getBranchSelection`、`getVirtualModelState`、`isVirtualModel`。
- `packages/coding-agent/src/core/model-runtime.ts`: `virtualModels` map、`registerVirtualModel`、`resolveModel`、`streamSimple` 的 `direct` 路由、`getPhysicalModel`。
- `packages/coding-agent/src/core/agent-session.ts`: agent-loop `prepareRequest` 路由、branch state、`routedModel`、compaction 对 routed model 的检查。
- `packages/coding-agent/src/core/sdk.ts`: resume 用 `getBranchSelection` 恢复 selection 后交给 `findInitialModel({ sessionModel })`。
- `packages/coding-agent/src/modes/interactive/components/footer.ts`: footer 显示 `selection → routed`。

## 数据模型

`VIRTUAL_MODEL_API` 是 `"pi-virtual"`; `isVirtualModel(model)` 只看 `model.api === VIRTUAL_MODEL_API` [E: packages/coding-agent/src/core/virtual-models.ts:29] [E: packages/coding-agent/src/core/virtual-models.ts:105] [E: packages/coding-agent/src/core/virtual-models.ts:106]。

`VIRTUAL_MODEL_STATE_ENTRY` 是 `"pi.virtual-model-state"`; 对应 custom entry 的 `data` 是 `VirtualModelStateData`: `{ provider, modelId, state }` [E: packages/coding-agent/src/core/virtual-models.ts:32] [E: packages/coding-agent/src/core/virtual-models.ts:35] [E: packages/coding-agent/src/core/session-manager.ts:1333] [E: packages/coding-agent/src/core/session-manager.ts:1336]。

`createVirtualModel()` 造出的 catalog 条目: `api: "pi-virtual"`、`baseUrl: ""`、`cost` 全 0、`contextWindow` / `maxTokens` 默认 0(unset = unknown)、`input` 默认 `["text", "image"]`、`thinkingLevels` 默认 `["off"]`; `reasoning` 在任一 offered level 不是 `"off"` 时为 true [E: packages/coding-agent/src/core/virtual-models.ts:171] [E: packages/coding-agent/src/core/virtual-models.ts:177] [E: packages/coding-agent/src/core/virtual-models.ts:180] [E: packages/coding-agent/src/core/virtual-models.ts:182] [E: packages/coding-agent/src/core/virtual-models.ts:183] [E: packages/coding-agent/src/core/virtual-models.ts:184] [E: packages/coding-agent/src/core/virtual-models.ts:185]。

`VirtualModelDefinition.route` 接收 `ModelRouteRequest`, 返回 `ModelRoute`(物理 `model` + `thinkingLevel` + 可选 `state`); `ModelRouteReason` 是 `"user" | "continuation" | "retry" | "direct"` [E: packages/coding-agent/src/core/virtual-models.ts:50] [E: packages/coding-agent/src/core/virtual-models.ts:52] [E: packages/coding-agent/src/core/virtual-models.ts:73] [E: packages/coding-agent/src/core/virtual-models.ts:101]。

`withVirtualModels(providerId, provider, virtualModels)`: 没有底层 provider 时造一个 keyless provider(`auth.apiKey.resolve` 返回 `{ auth: {}, source: "virtual" }`), `stream` / `streamSimple` 都是 `unroutedStream` [E: packages/coding-agent/src/core/virtual-models.ts:206] [E: packages/coding-agent/src/core/virtual-models.ts:210]。有底层 provider 时: virtual id 会藏掉同 id 的物理 **chat** 模型, 并通过 `provider.getDefaultModelId?.bind(provider)` 透传动态默认推荐方法; `stream` / `streamSimple` 在 `isVirtualModel(model)` 时仍走 `unroutedStream`, 物理模型才交给原 provider [E: packages/coding-agent/src/core/virtual-models.ts:218] [E: packages/coding-agent/src/core/virtual-models.ts:226] [E: packages/coding-agent/src/core/virtual-models.ts:235] [E: packages/coding-agent/src/core/virtual-models.ts:237] [E: packages/coding-agent/src/core/virtual-models.ts:192]。

`getBranchSelection(branch, getModel)` 从 leaf 往根扫: 遇到 `model_change` 就把它当 selection; 遇到非 virtual 的 assistant message 时, 若它之前最近一次 `model_change` 在 catalog 里仍是 virtual model, 则继续持有该 virtual selection, 否则用这条物理回答 [E: packages/coding-agent/src/core/virtual-models.ts:134] [E: packages/coding-agent/src/core/virtual-models.ts:137] [E: packages/coding-agent/src/core/virtual-models.ts:141] [E: packages/coding-agent/src/core/virtual-models.ts:105]。

`findLatestResponse()` 从后往前找 `stopReason` 既不是 `"error"` 也不是 `"aborted"` 的 assistant, 所以失败/中止不进入 `previous` [E: packages/coding-agent/src/core/virtual-models.ts:110] [E: packages/coding-agent/src/core/virtual-models.ts:113]。

## 控制流

1. `pi.registerVirtualModel()` 在 bindCore 之前写入 `pendingVirtualModelRegistrations`; `createAgentSessionServices()` 与 `ExtensionRunner.bindCore()` 都会 flush 到 `ModelRuntime.registerVirtualModel()` [E: packages/coding-agent/src/core/agent-session-services.ts:182] [E: packages/coding-agent/src/core/agent-session-services.ts:184] [E: packages/coding-agent/src/core/model-runtime.ts:1044]。
2. `ModelRuntime.registerVirtualModel()` 拒绝空 provider/id 与同名物理模型冲突, 写入 `virtualModels` 并调用 `recomposeProvider()` 触发 `withVirtualModels()`; 纯 virtual provider 立即把 auth snapshot 标成 `source: "virtual"` [E: packages/coding-agent/src/core/model-runtime.ts:1046] [E: packages/coding-agent/src/core/model-runtime.ts:1048] [E: packages/coding-agent/src/core/model-runtime.ts:1054] [E: packages/coding-agent/src/core/model-runtime.ts:1057] [E: packages/coding-agent/src/core/model-runtime.ts:308]。
3. `unregisterProvider()` 不动 `virtualModels`; 卸 virtual 必须调 `unregisterVirtualModel()` [E: packages/coding-agent/src/core/model-runtime.ts:1031] [E: packages/coding-agent/src/core/model-runtime.ts:1032] [E: packages/coding-agent/src/core/model-runtime.ts:1065] [E: packages/coding-agent/src/core/model-runtime.ts:1067]。
4. Selection 把 virtual model 当普通 catalog 条目: [subsys.coding-agent.model-resolver](model-resolver.md) 的 `findInitialModel` / `resolveCliModel` 读 `ModelRuntime.getModels()` / `getAvailable()`, 不区分 `pi-virtual` [E: packages/coding-agent/src/core/model-resolver.ts:458] [E: packages/coding-agent/src/core/model-runtime.ts:468]。
5. Resume: `createAgentSession()` 用 `getBranchSelection(sessionManager.getBranch(), ...)` 得到 `sessionModel`, 然后传进 `findInitialModel({ scopedModels: [], isContinuing: hasExistingSession, sessionModel: hasExistingSession ? sessionModel : undefined, ... })`; 若 virtual 已注销, `getBranchSelection` 回落到最后一次物理回答或由 `findInitialModel` 输出 `Could not restore model …` 警告并选替代模型 [E: packages/coding-agent/src/core/sdk.ts:220] [E: packages/coding-agent/src/core/sdk.ts:225] [E: packages/coding-agent/src/core/sdk.ts:228] [E: packages/coding-agent/src/core/model-resolver.ts:622] [E: packages/coding-agent/src/core/model-resolver.ts:625]。
6. `_startRun()` 调用 `_recordSelection()`: 若当前 branch 隐含的 selection 与 `this.model` 不一致且至少一侧是 virtual, 才 `appendModelChange` [E: packages/coding-agent/src/core/agent-session.ts:2058] [E: packages/coding-agent/src/core/agent-session.ts:685]。
7. `AgentSession` 的 `prepareRequest` wrapper 在 virtual selection 上调用 `resolveModel()`, **不**改 `agent.state.model`; reason 为有 `_failedResponse` → `"retry"`, last assistant 之后存在 `role === "user"` → `"user"`, 否则 `"continuation"` [E: packages/coding-agent/src/core/agent-session.ts:930] [E: packages/coding-agent/src/core/agent-session.ts:938] [E: packages/coding-agent/src/core/agent-session.ts:939] [E: packages/coding-agent/src/core/agent-session.ts:958] [E: packages/coding-agent/test/suite/virtual-models.test.ts:92] [E: packages/coding-agent/test/suite/virtual-models.test.ts:96] [E: packages/coding-agent/test/suite/virtual-models.test.ts:170]。
8. `ModelRuntime.resolveModel()` 要求目标命中 `getPhysicalModel()` 且有 configured auth, 并 clamp thinking level; 否则 throw, 该轮以携带 virtual `provider/id` 的 error assistant 结束且物理 provider 零次调用 [E: packages/coding-agent/src/core/model-runtime.ts:1095] [E: packages/coding-agent/src/core/model-runtime.ts:1109] [E: packages/coding-agent/src/core/model-runtime.ts:1111] [E: packages/coding-agent/src/core/model-runtime.ts:1112] [E: packages/coding-agent/src/core/model-runtime.ts:1113] [E: packages/coding-agent/test/suite/virtual-models.test.ts:205] [E: packages/coding-agent/test/suite/virtual-models.test.ts:212]。
9. Router `state`: `getVirtualModelState()` 从当前 branch 由新到旧找 matching custom entry; 仅当 `route.state !== undefined && route.state !== state`(引用不等)时 `appendCustomEntry(VIRTUAL_MODEL_STATE_ENTRY, ...)` [E: packages/coding-agent/src/core/virtual-models.ts:159] [E: packages/coding-agent/src/core/virtual-models.ts:162] [E: packages/coding-agent/src/core/agent-session.ts:937] [E: packages/coding-agent/src/core/agent-session.ts:945] [E: packages/coding-agent/src/core/agent-session.ts:948] [E: packages/coding-agent/test/suite/virtual-models.test.ts:334]。
10. Compaction: next-turn `_compactBeforeNextAssistantResponse()` 跳过 virtual selection, threshold 检查在 `prepareRequest` 选出 `route.model` 之后进行; overflow compact-and-retry 把失败 assistant 写入 `_failedResponse`, 下一轮 reason 为 `"retry"` [E: packages/coding-agent/src/core/agent-session.ts:896] [E: packages/coding-agent/src/core/agent-session.ts:954] [E: packages/coding-agent/src/core/agent-session.ts:3320] [E: packages/coding-agent/test/suite/virtual-models.test.ts:144] [E: packages/coding-agent/test/suite/virtual-models.test.ts:254]。
11. `streamSimple()` 对 loop 外的 virtual model 调用先走 `reason: "direct"` 路由, 把 `maxTokens` cap 到 routed `maxTokens`, 并在跨 provider 时丢弃 caller 的 `apiKey` / `headers` / `env`, 同时把 `options?.signal` 透传给 `lazyStream` [E: packages/coding-agent/src/core/model-runtime.ts:785] [E: packages/coding-agent/src/core/model-runtime.ts:791] [E: packages/coding-agent/src/core/model-runtime.ts:798] [E: packages/coding-agent/src/core/model-runtime.ts:802] [E: packages/coding-agent/src/core/model-runtime.ts:803] [E: packages/coding-agent/src/core/model-runtime.ts:807]。
12. `ModelRuntime.stream()` 没有 virtual 分支, 直接命中 `unroutedStream` 抛 `must be routed before streaming` [E: packages/coding-agent/src/core/model-runtime.ts:760] [E: packages/coding-agent/src/core/model-runtime.ts:768] [E: packages/coding-agent/src/core/virtual-models.ts:192]。

## 选择 vs 派发

| 层 | 记在哪 | 用户/extension 看见 |
|---|---|---|
| Selection | `model_change`、`agent.state.model`、`ctx.model`、`PI_MODEL` | `/model`、footer 左侧 id、settings |
| Dispatch | 每条成功 assistant: `provider`、`api`、`model`、`responseModel`、`thinkingLevel` | footer `→ routed.id`、`/session` 按物理 `provider/(responseModel ?? model)` 拆 cost |

`AgentSession.routedModel` 仅在当前 selection 是 virtual 时, 用 `findLatestResponse` + `getPhysicalModel` 给出最近一次成功物理模型; `_limitsModel()` 使用 `routedModel?.model ?? this.model` [E: packages/coding-agent/src/core/agent-session.ts:728] [E: packages/coding-agent/src/core/agent-session.ts:1591] [E: packages/coding-agent/src/core/agent-session.ts:1594] [E: packages/coding-agent/src/core/agent-session.ts:4512]。`/session` 的 cost 拆分走 `getUsageCostBreakdown()`, 优先使用 assistant 上的 `responseModel`, 因此即使底层物理路由或代理模型继续把请求转发到具体后端模型, 成本也会归到实际响应模型 [E: packages/coding-agent/src/core/usage-totals.ts:72] [E: packages/coding-agent/src/core/usage-totals.ts:73] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7128]。

## 设计动机与权衡

Virtual model 把“用户选一个名字”和“这一请求打哪个 vendor/api”拆开, 不把 `pi-virtual` 送进任何 wire implementation [E: packages/coding-agent/src/core/virtual-models.ts:29] [E: packages/coding-agent/src/core/model-runtime.ts:1111] [I]。Assistant 记录物理模型(与服务端 `responseModel`), 所以 resume 必须从 `model_change` 还原 virtual selection [E: packages/coding-agent/src/core/sdk.ts:220] [E: packages/coding-agent/src/core/virtual-models.ts:134] [I]。

## Gotcha

- Catalog refresh 后若物理 chat 模型撞上已注册 virtual id, `withVirtualModels` 隐藏物理条目; 注册当时若物理模型已存在则直接 throw [E: packages/coding-agent/src/core/virtual-models.ts:218] [E: packages/coding-agent/src/core/model-runtime.ts:1048]。
- `withVirtualModels` 保留了 `provider.getDefaultModelId?.bind(provider)`, 确保叠加了 virtual model 的动态 provider(如 Radius)在 `findProviderDefault()` 里仍能推荐默认模型 [E: packages/coding-agent/src/core/virtual-models.ts:226] [E: packages/coding-agent/src/core/model-resolver.ts:542]。
- `stream()` 打 virtual 必失败; extension 应使用 `ctx.modelRegistry.streamSimple()` [E: packages/coding-agent/src/core/model-registry.ts:138] [E: packages/coding-agent/src/core/model-runtime.ts:768]。
- `ctx.model.input` 默认含 image, 真正发给 vendor 时 `downgradeUnsupportedImages` 看的是物理 model 的 `input` [E: packages/coding-agent/src/core/virtual-models.ts:182] [E: packages/coding-agent/src/core/tools/read.ts:60] [E: packages/ai/src/api/transform-messages.ts:62]。
- `generateImages` / `classify` 要求 image/classifier 类型, virtual catalog 条目是 chat sentinel [E: packages/coding-agent/src/core/model-runtime.ts:873] [E: packages/coding-agent/src/core/model-runtime.ts:890] [E: packages/ai/src/utils/model-operations.ts:33]。

## 跨包边界

[subsys.coding-agent.model-registry](model-registry.md) 拥有 `ModelRuntime` 的 provider 合成、auth snapshot 与 `stream`/`streamSimple`; [subsys.coding-agent.model-resolver](model-resolver.md) 把 catalog 条目(含 virtual)解析成初始 selection [I]。

[surface.providers.overview](../../surface/providers/overview.md) / [ref.ai.model-catalog](../../reference/model-catalog.md) 描述 `pi-ai` 的 43 个 built-in provider(另加独立导出的 `googleAiUltraProvider`)与 generated shards; `pi-virtual` 不在 `KnownApi` 11 个 wire API 中 [E: packages/ai/src/types.ts:67] [E: packages/ai/src/providers/all.ts:49] [I]。

[subsys.coding-agent.agent-session](agent-session.md) 负责 `prepareRequest` 路由与 `routedModel`; [subsys.coding-agent.session-manager](session-manager.md) 提供 `model_change` 与 `pi.virtual-model-state` 存储 [E: packages/coding-agent/src/core/session-manager.ts:1333] [E: packages/coding-agent/test/suite/virtual-models.test.ts:346]。

## Sources

- packages/coding-agent/src/core/virtual-models.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/model-registry.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/agent-session-services.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/core/model-resolver.ts
- packages/coding-agent/src/core/usage-totals.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/index.ts
- packages/coding-agent/src/modes/interactive/components/footer.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/test/virtual-models.test.ts
- packages/coding-agent/test/suite/virtual-models.test.ts
- packages/agent/src/agent-loop.ts
- packages/ai/src/types.ts
- packages/ai/src/api/transform-messages.ts
- packages/ai/src/utils/model-operations.ts

## 相关

- [subsys.coding-agent.model-registry](model-registry.md): `ModelRuntime` catalog/auth 与 `ModelRegistry` facade; virtual 注册与 `resolveModel` 挂在这层。
- [subsys.coding-agent.model-resolver](model-resolver.md): `--model` / settings / scope 如何把 catalog 条目(含 virtual)解析成初始 selection。
- [surface.providers.overview](../../surface/providers/overview.md): 用户可见的 provider 选择; virtual 可挂在任一 provider id 下。
- [ref.ai.model-catalog](../../reference/model-catalog.md): generated 物理 chat catalog; `pi-virtual` 不在此目录。
- [subsys.coding-agent.agent-session](agent-session.md): `prepareRequest` 路由、retry、compaction 与 `routedModel`。
- [subsys.coding-agent.session-manager](session-manager.md): `model_change` 与 `pi.virtual-model-state` custom entry 的 JSONL tree。
- [surface.extensions.contribution-points](../../surface/extensions/contribution-points.md): `pi.registerVirtualModel()` / `unregisterVirtualModel()` 作为 extension API。
