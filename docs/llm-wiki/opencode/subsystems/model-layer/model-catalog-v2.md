---
id: model-layer.model-catalog-v2
title: 模型目录、解析器、models.dev v2、变体与 AI SDK 兼容层
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/provider.ts
  - packages/core/src/model.ts
  - packages/core/src/model-resolver.ts
  - packages/core/src/models-dev.ts
  - packages/core/src/variant.ts
  - packages/core/src/managed-policy.ts
  - packages/core/src/aisdk.ts
  - packages/core/src/aisdk-native.ts
  - packages/core/src/aisdk-provider.ts
  - specs/v2/provider-policy.md
  - specs/v2/gateway-model-discovery.md
  - specs/v2/catalog-config-plugin-lifecycle.md
symbols: [Provider, Model, ModelResolver, ModelsDev, Variant, ManagedPolicy, AISDK, AISDKNative, AISDKProvider, IDENTITY_KEY, builtinPackages, loadPackage, catalogPath, resolveRef, withVariant, fromCatalogModel, resolveModel, toolPolicy, saveDenied, integrationResource]
related: [model-layer.llm-protocol-engine, model-layer.credential-v2, model-layer.copilot, provider.resolution, provider.catalog, session-v2.model-resolution, ref.reasoning-variant-tables]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的模型目录与解析子系统（`packages/core/src/`）以可重放的 Location 级变换管线（`Provider.Service` → `Model.Service`）为核心，从 `models.dev` v2、插件与配置构建统一目录；再经 `ModelResolver` 叠加变体、策略校验（`ManagedPolicy`）、`AISDKNative` 原生包重写与 `AISDK` 桥接适配器，产出可执行的 `@opencode/ai` 运行时模型。

## 能回答的问题

- `Provider.Service`、`Model.Service` 与 `ModelResolver.Service` 如何分工，为何采用 Location 级可重放变换而非改写 Config？
- `models-dev.ts` 从哪个 URL 拉取目录，如何同时服务 `speeds`（service tier 变体模型）与 `promotions` 视图？
- `Provider.timeouts` 与 `Provider.CREDENTIAL_KEYS` 的默认值与特殊模型族覆盖规则是什么？
- `AISDKNative.rewrite` 如何将 `@ai-sdk/*` 包名重写为原生 `@opencode/ai/providers/*`？当回退到 `@ai-sdk/provider` V3 时，`AISDK` 如何注入 `IDENTITY_KEY` 并桥接 `Api.make`？
- `ManagedPolicy` 如何评估 `provider.use`、`integration.use`、`tool.use` 与 `experimental.permission.save`？
- `gateway-model-discovery.md`、`provider-policy.md` 与 `catalog-config-plugin-lifecycle.md` 三份 spec 的状态分别是什么？

## 核心服务与分工

| 模块 | 服务 / 导出 | 职责 |
|---|---|---|
| `packages/core/src/provider.ts` | `Provider.Service`（`@opencode/Provider`） | 维护可重放的 `State.Transformable<Editor>` provider 快照；提供 `loadPackage`（优先加载 `builtinPackages` 内置包，否则按需 npm 安装）、`timeouts`、`encoding`、`tls` 与 `CREDENTIAL_KEYS` [E: packages/core/src/provider.ts:43] |
| `packages/core/src/model.ts` | `Model.Service`（`@opencode/Model`） | 消费 `Provider.Service.snapshot()` 生成按类型隔离的模型目录（`available(types?)` 默认只返回 chat 模型）；支持 `OPENCODE_DISABLE_FREE_MODELS` 禁用免费模型与 `resolveRef` 解析 `"providerID/modelID#variant"` [E: packages/core/src/model.ts:95] |
| `packages/core/src/model-resolver.ts` | `ModelResolver.Service`（`@opencode/ModelResolver`） | 解析语言与多模态运行时模型（`resolve`、`resolveModel`、`resolveImage`/`Video`/`Decision`/`Transcription`/`Speech`），叠加变体（`withVariant`）、凭据/LiteLLM 绑定校验与原生/AI SDK 构造 [E: packages/core/src/model-resolver.ts:158] |
| `packages/core/src/models-dev.ts` | `ModelsDev.Service`（`@opencode/ModelsDev`） | 拉取并缓存 `https://models.opencode.ai` v2 目录，支持离线内置快照与 v1→v2 转换 [E: packages/core/src/models-dev.ts:914] |
| `packages/core/src/variant.ts` | `Variant.{supports, resolve, persistent}` | 把 models.dev v2 推理控制（`toggle`/`effort`/`budget_tokens`）翻译为各协议变体覆盖层（settings/body） [E: packages/core/src/variant.ts:31] |
| `packages/core/src/managed-policy.ts` | `ManagedPolicy` | 汇总配置与组织集成文档中的策略声明（最先加载的排在最后以便**最后匹配胜出**），评估 `provider.use`/`integration.use`/`tool.use`/`experimental.tool.auto`/`experimental.permission.save` [E: packages/core/src/managed-policy.ts:11] |
| `packages/core/src/aisdk-native.ts` | `AISDKNative` | 把 `aisdk:` 前缀与旧 `@opencode-ai/ai/` scope 归一化，通过 `rewrite` 将 `@ai-sdk/*` 包与选项重写为原生 `@opencode/ai/providers/*` [E: packages/core/src/aisdk-native.ts:17] |
| `packages/core/src/aisdk.ts`、`aisdk-provider.ts` | `AISDK.Service`（`@opencode/AISDK`）、`AISDKProvider.make` | 对无法重写为原生包的第三方 `LanguageModelV3` 提供适配器（通过 `Api.make` 包装成 `@opencode/ai` `LanguageModel`）及 `sdk`/`language` 插件钩子 [E: packages/core/src/aisdk.ts:142] |

## 架构决策：Location 级 Catalog Transform

`specs/v2/catalog-config-plugin-lifecycle.md` 为历史决策记录（`Historical decision record`）：方案 A（修改 Config 后全量 `Reload.all()`）被否决，选定并实现了**方案 B（Catalog Transforms）**——`Provider.Service` 与 `Model.Service` 均基于 `State.Transformable<Editor>`，在 Location 作用域内重放可逆的插件变换 [E: specs/v2/catalog-config-plugin-lifecycle.md:3]。

## `models-dev.ts` 与 `variant.ts`

- **实验性 v2 目录路径**：`defaultSource` 为 `https://models.opencode.ai`，请求路径为 `/experimental/v2.0/api.json?type=...&include=...`（含隐藏的 OpenAI subscription 列表）[E: packages/core/src/models-dev.ts:931]。
- **容错解码**：只解码 OpenCode 读取的字段，忽略未知键，单条模型或 API 解码失败仅跳过该条而不令整个目录失效 [E: packages/core/src/models-dev.ts:285] [E: packages/core/src/models-dev.ts:429]。
- **单缓存多视图**：`ModelsDev.view(snapshots, speeds, promotions)` 由同一份缓存派生不同视图——`speeds = true` 时把模型的 service tier 展开为独立速度模型，`promotions` 控制是否保留优惠信息 [E: packages/core/src/models-dev.ts:940]。
- **推理变体映射（`variant.ts`）**：`supports(reasoning)` 将 models.dev v2 推理能力拆为 `toggle`、`effort`（剔除 `"default"`）与 `budget_tokens` [E: packages/core/src/variant.ts:15]。`resolve(model, supports)` 生成变体并按 ID 去重（`none` 来自 `toggle`，主列表优先 `effort` → `budget_tokens` → `toggle`）[E: packages/core/src/variant.ts:31]。Alibaba thinking budget 上限钳位在 `64_000`，Anthropic 默认输出上限 `32_000` [E: packages/core/src/variant.ts:47]。

## `Provider` 包加载与默认超时

- **内置与动态包加载**：`loadPackage` 先做 `AISDKNative.packageName` 归一化（兼容旧 `@opencode-ai/ai/` 作用域并剥离 `aisdk:` 前缀），命中 `ProviderPackages.load` 内置表时直接导入，否则经 `import.meta.resolve` 或 `npm.add` 按需安装 [E: packages/core/src/provider.ts:53]。
- **凭据键隔离**：`CREDENTIAL_KEYS` 固定为 `["accessToken", "apiKey", "authToken", "gatewayApiKey"]`，从通用 `nativeSettings` 中拆出单独传给 provider 包 [E: packages/core/src/provider.ts:96]。
- **超时默认值**：`DEFAULT_TIMEOUT_MS = 300_000`（headers）、`DEFAULT_CHUNK_TIMEOUT_MS = 900_000`（chunk）、`timeout`（total）默认无上限；但对 `gemini` 与 `deepseek` 开头的模型族，`headerTimeout` 默认提升至 `LONG_HEADER_TIMEOUT_MS = 600_000`（长思考/排队期间可能数分钟不发响应头）[E: packages/core/src/provider.ts:101]。
- **mTLS 空文件保护**：`Provider.tls` 仅在 `cert` 与 `key` 均非空时生效（例如 `{file:}` 指向缺失文件时自动留空）[E: packages/core/src/provider.ts:146]。

## `ModelResolver` 错位防范与多模态解析

- `Model.resolveRef` 校验 `"providerID/modelID#variant"` 必须指向可用的 chat 模型；若命中 `image`/`video`/`decision` 模型或不存在的变体，则给出明确 `ResolveRefError` 指引 [E: packages/core/src/model.ts:111]。
- `ModelResolver.Service` 除 `resolve`/`resolveModel` 外，还提供 `resolveImage`、`resolveVideo`、`resolveDecision`、`resolveTranscription`、`resolveSpeech` 五个多模态入口 [E: packages/core/src/model-resolver.ts:164]。
- `ModelResolver` 内部集成 `acceptsLiteLLMToken`、`foreignConnectionKeys` 与 `Identity` 令牌解析，防止跨 proxy 泄露令牌或把 OpenCode 内部设置透传进原生选项 [E: packages/core/src/model-resolver.ts:26]。

## AI SDK 原生重写与 V3 适配器

### `AISDKNative`（`aisdk-native.ts`）

- `PACKAGES` 映射表直接覆盖 **20** 个常见 `@ai-sdk/*` 与社区包（包括 `@ai-sdk/amazon-bedrock`、`@ai-sdk/anthropic`、`@ai-sdk/azure`、`@ai-sdk/openai`、`@ai-sdk/openai-compatible`、`@ai-sdk/google`、`@ai-sdk/google-vertex`、`@ai-sdk/gateway`、`@openrouter/ai-sdk-provider`、`ai-gateway-provider`、`venice-ai-sdk-provider` 等），并辅以 `HOSTS` 按 `providerID`/`canonical` 做细粒度重写（如 `alibaba-*`、`fireworks-ai`、`deepseek`、`google-vertex` 等）[E: packages/core/src/aisdk-native.ts:117]。
- 当非内置 host 被重写为 `@opencode/ai/providers/openai-compatible` 时，显式注入 `provider: canonical ?? providerID`，避免元数据/日志统一坍缩成 `"openai-compatible"` [E: packages/core/src/aisdk-native.ts:97]。

### `AISDK` 与 `AISDKProvider`（`aisdk.ts`、`aisdk-provider.ts`）

- 当包无法重写为原生 `@opencode/ai` 路径（如第三方社区 provider 或 SAP AI Core）时，通过 `AISDKProvider.make(id, api)` 把 `Api.make` 包装成单语言 API 的 `@opencode/ai` `Provider` [E: packages/core/src/aisdk-provider.ts:7]。
- **`IDENTITY_KEY` 占位键机制**：对使用企业 `Identity` 令牌的 AI SDK 包，传入占位 API key `"opencode-identity-bearer"`；封装的 `fetch` 拦截器在出站时从 URL query 与 headers 中剥离该占位符，替换为真正的 `Authorization: Bearer <token>` [E: packages/core/src/aisdk.ts:73]。
- **body 覆盖**：`prepareOptions` 注入的 `options.fetch` 会对字符串 JSON body 深合并 `model.body` [E: packages/core/src/aisdk.ts:114]。

## 策略评估（`managed-policy.ts` 与 `specs/v2/provider-policy.md`）

- **声明顺序与覆盖**：`ManagedPolicy.statements` 将文档列表反转（最先加载/组织级排在最后），`match` 使用 `findLast` 通配符匹配，因此**越先加载（高优先级/组织托管）的声明最后匹配胜出** [E: packages/core/src/managed-policy.ts:11]。
- **`integration.use` 资源格式**：有已知账号时为 `<integrationID>#<account>`（使用 `#` 分隔因 integration ID 可能本身是 URL），无账号时为裸 `integrationID`；因此写裸 `opencode` 仅匹配无连接用法而不会误伤企业账号 [E: packages/core/src/managed-policy.ts:126]。
- **工具策略优先级**：`tool.use` 的 `deny` 高于 `experimental.tool.auto` 的 `deny`（后者降级为 `"ask"`）；对于无法被静态扫描器解析的 shell 命令，若 `shell` 存在未被后续宽泛 `allow` 覆盖的 `deny`，也强制降级为 `"ask"` [E: packages/core/src/managed-policy.ts:71]。
- **Spec 状态**：
  - `specs/v2/provider-policy.md`：**Implemented**（替代旧 `enabled_providers`/`disabled_providers`；`mcp:`/`skill:`/`plugin:` 前缀的旧 `integration.use` 声明在解码时自动迁移为 `*.use`）[E: specs/v2/provider-policy.md:3]。
  - `specs/v2/gateway-model-discovery.md`：**Shipped**（无 flag，`discovery: { format, path? }` 已支持 `openai`/`openrouter`/`litellm` 三格式，与 Identity 共用鉴权路径）[E: specs/v2/gateway-model-discovery.md:3]。
  - `specs/v2/catalog-config-plugin-lifecycle.md`：**Historical decision record**（记录 Option B 的选型依据）[E: specs/v2/catalog-config-plugin-lifecycle.md:3]。

## 设计动机与常见 Gotcha

- **变体不修改已提交快照**：`ModelResolver.withVariant` 在请求本地叠加变体字段，绝不回写 `Model.Service` 中的共享快照 [E: packages/core/src/model-resolver.ts:178]。
- **`Model.Info` 定义共享但不可变**：`Provider.Service` 用 `WeakMap`（`definitions`）为同一份不可变模型数组缓存按 `providerID` 的索引并 `freeze`，避免跨 Location 复制 [E: packages/core/src/provider.ts:214]。
- **AI SDK `provider.use` 策略与配置正交**：配置合法且有凭据的 provider 仍可能被 `ManagedPolicy` 拒绝；策略不会自动补齐缺失的端点或凭据 [E: specs/v2/provider-policy.md:36]。

## Sources

- `packages/core/src/provider.ts`
- `packages/core/src/model.ts`
- `packages/core/src/model-resolver.ts`
- `packages/core/src/models-dev.ts`
- `packages/core/src/variant.ts`
- `packages/core/src/managed-policy.ts`
- `packages/core/src/aisdk.ts`
- `packages/core/src/aisdk-native.ts`
- `packages/core/src/aisdk-provider.ts`
- `specs/v2/provider-policy.md`
- `specs/v2/gateway-model-discovery.md`
- `specs/v2/catalog-config-plugin-lifecycle.md`

## 相关

- [llm-protocol-engine.md](./llm-protocol-engine.md)
- [credential-v2.md](./credential-v2.md)
- [copilot.md](./copilot.md)
- [resolution.md](../../surface/providers/resolution.md)
- [catalog.md](../../surface/providers/catalog.md)
- [model-resolution.md](../session-v2/model-resolution.md)
- [reasoning-variant-tables.md](../../reference/reasoning-variant-tables.md)
