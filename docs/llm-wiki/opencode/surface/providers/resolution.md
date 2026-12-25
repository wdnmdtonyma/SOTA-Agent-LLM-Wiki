---
id: provider.resolution
title: Provider 与模型解析管线
kind: surface
tier: T1
v: v2
source:
  - packages/core/src/provider.ts
  - packages/core/src/model.ts
  - packages/core/src/model-resolver.ts
  - packages/core/src/provider-packages.ts
  - packages/core/src/plugin/provider/discovery.ts
  - packages/core/src/plugin/provider/dynamic.ts
  - packages/core/src/plugin/provider/configured.ts
  - packages/core/src/plugin/provider/refresh.ts
  - packages/core/src/plugin/provider/sdk-factory.ts
symbols:
  - Provider
  - Model
  - ModelResolver
  - ProviderPackages
  - GatewayDiscoveryPlugin
  - DynamicProviderPlugin
  - ProviderRefresh
  - loadSDKFactory
  - foldProvider
related:
  - provider.catalog
  - provider.auth-accounts
  - model-layer.model-catalog-v2
  - model-layer.ai-multimodal
  - spine.v2-provider-turn
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# Provider 与模型解析管线

> OpenCode 2.x 的 Provider 与模型解析管线以 Location 作用域内的 `Provider.Service` → `Model.Service` → `ModelResolver.Service` 三级响应式状态链为核心，结合 `ProviderPackages` 内置懒加载注册表、`GatewayDiscoveryPlugin` 网关模型发现与 `DynamicProviderPlugin` 动态 npm `@ai-sdk/*` 加载，将配置、凭证、Identity 令牌与变体叠加为可执行的 `@opencode/ai` 或 AI SDK v6 运行时模型实例。

## 能回答的问题

- 一个 `providerID/modelID#variant` 字符串是如何解析成最终 `LanguageModel` 或媒体模型的？
- Provider 何时被视为 `available`？账号切换后如何防止新账号复用旧账号发现的模型列表？
- 模型的 `settings`、`headers`、`body`、`compatibility` 与超时参数按什么优先级合并？
- 无密钥（keyless）本地或网关 Provider 如何跳过凭证检查？
- `ProviderPackages`、`GatewayDiscoveryPlugin`、`DynamicProviderPlugin` 与 `ProviderRefresh` 各自承担什么职责？

## 分层职责与数据流

| 层 | 服务/插件 | 职责 | 源文件 |
|---|---|---|---|
| Provider 注册表 | `Provider.Service` | 维护 `Provider.Definition`（元数据、`models` 索引、`sourceConnection`）；结合 `Integration` 连接存在性与 `activation` 计算 `available` 快照 | `packages/core/src/provider.ts` |
| 模型目录 | `Model.Service` | 消费 `Provider.Snapshot`，按 `model.type` 拆分 `chat` 与非聊天模型，执行继承合并、免费模型排序与 `OPENCODE_DISABLE_FREE_MODELS` 过滤 | `packages/core/src/model.ts` |
| 运行时解析 | `ModelResolver.Service` | 解析 `variant` 叠加、读取 `Identity` 或 `Integration` 凭证、展开 `${ENV}`、加载原生包或 AI SDK v6 工厂、注入传输策略（超时、编码、TLS） | `packages/core/src/model-resolver.ts` |
| 内置包索引 | `ProviderPackages` | 提供 133 个生成的 `@opencode/ai/providers/*` 懒加载入口与 1 条历史别名，并导出 `usesAPIKeyAuth`、`oauthTokenKey` 规则 | `packages/core/src/provider-packages.ts` |
| 网关模型发现 | `GatewayDiscoveryPlugin` | 针对配置了 `discovery` 的自定义网关（`openai` / `openrouter` / `litellm` 格式）轮询并增量更新模型目录 | `packages/core/src/plugin/provider/discovery.ts` |
| 配置折叠辅助 | `configured.ts` | 跨所有 config `document` 合并 `settings`、`headers`、`env` 与末位覆盖的 `canonical`/`discovery`/`identity`/`package` | `packages/core/src/plugin/provider/configured.ts` |
| 刷新协调 | `ProviderRefresh` | 注册后台刷新回调、响应 `Credential.Event.Switched`、实现缓存优先叠加后台强制刷新的切换策略 | `packages/core/src/plugin/provider/refresh.ts` |
| 动态 SDK 加载 | `DynamicProviderPlugin` + `loadSDKFactory` | 在 `aisdk` `sdk` hook 无人认领时按 npm 安装并查找 `create*` 工厂导出（`@ai-sdk/*` 未指定版本时固定 `@ai-sdk/*@ai-v6`） | `packages/core/src/plugin/provider/dynamic.ts` |

## 1. `Provider.Service`：可用性与快照缓存

- **包加载与缓存**：`Provider.loadPackage` 先通过 `AISDKNative.packageName` 规范化包名，再优先命中 `ProviderPackages.load(specifier)` 内置懒加载表；否则尝试 `import.meta.resolve` 或 `npm.add(root)` 并调用 `resolveModule` 加载导出 `model(modelID, settings)` 的模块，加载失败会从 `packages` 缓存 Map 中移除以便后续重试 [E: packages/core/src/provider.ts:53]。
- **超时与传输默认值**：`DEFAULT_TIMEOUT_MS = 300_000`（5 分钟响应头默认超时）、`LONG_HEADER_TIMEOUT_MS = 600_000`（对 `family` 以 `gemini` 或 `deepseek` 开头的模型放宽至 10 分钟）、`DEFAULT_CHUNK_TIMEOUT_MS = 900_000`（15 分钟流式 chunk 默认超时）；`timeout` 总超时默认无上限 [E: packages/core/src/provider.ts:101]。`tls` 仅当 `cert` 与 `key` 均非空时生效 [E: packages/core/src/provider.ts:146]。
- **共享不可变索引**：`Provider.index` 使用 `WeakMap` 按 `(models数组引用, providerID)` 缓存冻结后的 `ReadonlyMap<Model.ID, Model.Info>`，跨 Location 共享同一份定义；若定义数组中的模型 `providerID` 与宿主不一致，在此处克隆改写归属 [E: packages/core/src/provider.ts:214]。
- **可用性判定（`snapshot()`）**：逐条检查 `State` 记录 [E: packages/core/src/provider.ts:333]：
  1. 若 `activation === "disabled"`，直接过滤；
  2. 若存在 `sourceConnection`（如 ChatGPT/Copilot/发现列表绑定了特定账号），且与活跃连接的 `IntegrationConnection.key` 不一致，过滤掉——防止新账号误用旧账号发现的模型与端点；
  3. 若 `activation === "enabled"`，直接保留；
  4. 若关联的 `integration` 存在至少一条 `connections`，保留；
  5. 若 `integrationID === undefined` 且没有同名 integration，保留（无认证依赖的纯自定义或本地 Provider）。
- **事件去重与订阅**：`Provider.Service` 订阅 `Integration.Event.Updated` 与 `Credential.Event.Switched`，仅当 `available` 记录引用或展示名实际变化时才发布 `Provider.Event.Updated` [E: packages/core/src/provider.ts:393]。

## 2. `Model.Service`：继承合并与模型分类

- **引用校验 `Model.resolveRef`**：解析 `"providerID/modelID"` 或 `"providerID/modelID#variant"`；若目标是 `image`、`video`、`decision` 等非 chat 模型，会返回明确的 `ResolveRefError` 提示子代理必须使用 chat 模型 [E: packages/core/src/model.ts:111]。
- **类型默认包解析 `resolveTypeDefault`**：当模型未显式指定 `package` 时，`chat` 默认落回 `provider?.package || "@opencode/ai/providers/openai-compatible"`；非聊天类型（`decision`/`embedding`/`image`/`speech`/`transcription`/`video`）先校验 Provider 包的 `kind` 是否匹配，不匹配则统计同类型已启用兄弟模型出现频率最高的包（结合 `ProviderPackages.comparePackage` 偏好与同源 Provider）及最常见 `baseURL`，最后回退到 `OPENAI_COMPATIBLE_BY_TYPE` 映射 [E: packages/core/src/model.ts:497]。`realtime` 类型返回空对象。
- **字段叠加顺序**：`compatibility` 为 `{ ...provider.compatibility, ...model.compatibility }`；`settings` 通过 `inheritedSettings(provider, effectivePackage)` 与 `modelSettings` 执行 `Provider.mergeOverlay`；`headers` 通过 `Provider.mergeHeaders` 合并；`body` 通过 `Provider.mergeOverlay` 合并 [E: packages/core/src/model.ts:289]。
- **环境变量 `OPENCODE_DISABLE_FREE_MODELS`**：设为 `1`/`true` 时移除 `opencode` 与 `opencode-go` 下所有 `cost.input <= 0` 的免费模型 [E: packages/core/src/model.ts:307]。
- **速度变体联动与类型隔离**：若某模型带 `experimental.speed.base`，在其基础模型被禁用或移除时自动禁用该速度变体 [E: packages/core/src/model.ts:316]；非 `chat` 模型从 `byProvider` 移出存入 `other` Map，确保默认选择器与会话解析不会误选媒体模型 [E: packages/core/src/model.ts:322]。
- **免费模型默认排序 `preferFree`**：当可用模型**全部**是 `opencode` 的免费模型时，按 `PREFERRED_FREE = ["big-pickle", "deepseek-v4.1-flash-free", "muse-spark-1.3-contributor-free"]` 置顶，其余按发布时间倒序 [E: packages/core/src/model.ts:434]。
- **默认模型与小模型选取**：`Model.default()` 依次尝试配置的 `defaultModel`、数据库 `SessionTable` 最近更新的未归档顶层会话模型、首个支持文本输入输出的可用模型 [E: packages/core/src/model.ts:386]；`Model.small(providerID)` 按 `["gpt-luna", "gemini-flash-lite", "gemini-flash", "claude-haiku"]` 家族优先级在活跃文本模型中选取 [E: packages/core/src/model.ts:409]。

## 3. `ModelResolver.Service`：运行时模型构建

### 3.1 `prepare` 与凭证优先级

`ModelResolver.prepare` 在每次解析时实时读取凭证（不在配置加载期固化），确保短期令牌及时生效 [E: packages/core/src/model-resolver.ts:596]：

1. **命名 Identity 优先**：若 `provider.experimental.identity` 已设置，直接调用 `identities.token(named)` 并在 `headers` 中替换 `{identity:<id>}` 占位符；若该身份未定义或未登录，直接返回 `Integration.AuthorizationError`，不会回退到其他凭证。对于 AI SDK 包，填入占位符 `AISDK.IDENTITY_KEY`（请求离开前由传输层剥离）；原生包设为 `apiKey: false` [E: packages/core/src/model-resolver.ts:635]。
2. **Integration 活跃连接**：未指定 `identity` 时读取 `integrations.connection.active(provider.integrationID ?? providerID)` 并调用 `resolve(connection)`（含 OAuth 自动刷新）。
3. **Variant 局部叠加**：`withVariant` 在请求级叠加 `settings`（刻意剔除 `cache`，禁止 variant 改动 prompt cache）、`headers`、`body`，不会污染已提交的 `Model` 快照 [E: packages/core/src/model-resolver.ts:178]。
4. **LiteLLM 浏览器令牌域校验**：若目标属于 LiteLLM 且使用 `browser` OAuth 登录，在展开 `${VAR}` 占位符后校验 `acceptsLiteLLMToken` 是否匹配该代理 URL [E: packages/core/src/model-resolver.ts:642]。

### 3.2 原生包构建与环境变量展开

- **变量展开与校验**：`prepareProviderURL` 在 `baseURL` 中替换 `${VAR}`（`AWS_REGION` 优先取 `settings.region`），若仍有未解析占位符则抛出 `UnresolvedProviderVariablesError` [E: packages/core/src/model-resolver.ts:505]。
- **原生包 `fromCatalogModel`**：
  - 将 config `compatibility` 里的 `supportsPromptCacheKey`、`streamUsage`、`supportsEffortUpdates`、`supportsSystemUpdates`、`supportsThinkingBlockBinding`、`cacheFormat` 提升为 `@opencode/ai` 的 `LanguageModel.capabilities`（`cacheFormat: "anthropic"` 标记 `["tools", "system", "messages"]`，`"alibaba"` 标记 `["system", "messages"]`） [E: packages/core/src/model-resolver.ts:305]。
  - 对 `opencode` / `opencode-go` 且指向 `https://opencode.ai` 或 `*.opencode.ai` 的请求默认启用 `gzip` 编码，可通过 `OPENCODE_DISABLE_GZIP=1/true` 关闭 [E: packages/core/src/model-resolver.ts:355]。
  - 若 `settings.compaction.type === "native"` 而路由不支持 `ai.canCompact`，在请求发起前即抛出 `UnsupportedCompactionError` [E: packages/core/src/model-resolver.ts:229]。
  - 若配置了 `tls` 客户端证书，因 WebSocket 传输不支持 mTLS，强制降级 `transport: "http"` [E: packages/core/src/model-resolver.ts:679]。
- **无密钥放行 `withKeylessAuth`**：仅当 `provider.activation === "enabled"`、无活跃凭证、无 `CREDENTIAL_KEYS` 配置，且 `ProviderPackages.usesAPIKeyAuth(model.package)` 返回 `true` 时注入 `apiKey: false` [E: packages/core/src/model-resolver.ts:741]。
- **媒体模型解析**：`resolveImage`、`resolveVideo`、`resolveDecision`、`resolveTranscription`、`resolveSpeech` 共用 `loadMedia` → `fromCatalogMedia`，强制校验返回模型的 `kind` 字段与预期一致，且拒绝未导出入口的 `@opencode/ai/protocols/*` 包名 [E: packages/core/src/model-resolver.ts:684]。

### 3.3 `ProviderPackages`：键位与无密钥白名单

- `GENERATED_PROVIDER_PACKAGES` 提供 133 个 `@opencode/ai/providers/*` 懒加载模块，并外加 1 条历史别名 `@opencode/ai/providers/openai-compatible-responses` → `@opencode/ai/providers/openai-compatible/responses`（共 134 项） [E: packages/core/src/provider-packages.ts:18]。
- `oauthTokenKey` 根据生成的 `auth` 元数据把 OAuth 令牌映射到 `authToken`（`anthropic*`）、`accessToken`（`google-vertex*`，但历史特例 `google-vertex-messages` 仍映射为 `apiKey`）或 `apiKey` [E: packages/core/src/provider-packages.ts:83]。
- `usesAPIKeyAuth` 对 `openai`、`azure`、`openai-compatible` 放行全部子路径，对其他 Provider 仅放行显式 `KEYLESS_ALLOWLIST`（20 项），确保 Bedrock（`sigv4`）与 Vertex（`access-token`）永不被误判为 keyless [E: packages/core/src/provider-packages.ts:45]。

## 4. 网关模型发现、动态 SDK 与刷新机制

- **`GatewayDiscoveryPlugin`（`opencode.provider.discovery`）**：
  - 忽略已由专属插件接管的 `bifrost`、`kong`、`litellm`、`portkey`（含 `canonical === "litellm"` 的命名网关） [E: packages/core/src/plugin/provider/discovery.ts:34]。
  - 安全约束 `listURL`：自定义 `path` 解析后必须与 `baseURL` 同源（`url.origin === baseURL.origin`），防止将凭证发送到其它主机 [E: packages/core/src/plugin/provider/discovery.ts:344]。默认路径：`litellm` 为 `/v1/model/info`，其余为 `${base}/models`。
  - 支持 `openai`（`after` 游标分页，上限 `maxPages = 50`）、`openrouter`（`page_token` 分页并解析模态、推理努力、定价）与 `litellm`（读取部署列表并按 `model_name` 取最保守能力与最小限制；非瞬态错误时回退 `/models` 简化列表） [E: packages/core/src/plugin/provider/discovery.ts:352]。
  - 若网关返回 `Rejected`（且非命名 `identity`），会标记连接状态为 `needs_auth` 并移除旧模型列表；否则保留缓存列表避免瞬态抖动 [E: packages/core/src/plugin/provider/discovery.ts:279]。
- **`DynamicProviderPlugin`（`opencode.provider.dynamic`）**：挂载在插件 `post` 阶段末尾，若前置内置/外部插件均未在 `aisdk` `sdk` hook 中填充 `evt.sdk`，则调用 `loadSDKFactory(npm, evt.package)`；对未带版本号的官方 `@ai-sdk/<name>` 包自动追加 `@ai-v6` dist-tag（AI SDK v6 兼容线），再查找首个以 `create` 开头的函数导出执行初始化 [E: packages/core/src/plugin/provider/sdk-factory.ts:26]。
- **`ProviderRefresh`**：为跨模块触发（如用量查询发现 Workspace 已开通 OpenCode Go）提供非阻塞 `request(integrationID)`；其 `start()` 助手以 `Semaphore(1)` + `FiberHandle` 管理启动加载、周期轮询与 `Credential.Event.Switched` 切换时的“先立即应用旧缓存、并发强制拉新后再覆盖”流程（`switched()`） [E: packages/core/src/plugin/provider/refresh.ts:74]。

## Sources

- `packages/core/src/provider.ts`
- `packages/core/src/model.ts`
- `packages/core/src/model-resolver.ts`
- `packages/core/src/provider-packages.ts`
- `packages/core/src/provider-packages.generated.ts`
- `packages/core/src/plugin/provider/discovery.ts`
- `packages/core/src/plugin/provider/dynamic.ts`
- `packages/core/src/plugin/provider/configured.ts`
- `packages/core/src/plugin/provider/refresh.ts`
- `packages/core/src/plugin/provider/sdk-factory.ts`

## 相关

- [Provider 内置目录](catalog.md) (`provider.catalog`)
- [认证、多账号与 Identity](auth-accounts.md) (`provider.auth-accounts`)
- [Model Catalog V2](../../subsystems/model-layer/model-catalog-v2.md) (`model-layer.model-catalog-v2`)
- [AI 多模态包](../../subsystems/model-layer/ai-multimodal.md) (`model-layer.ai-multimodal`)
- [V2 Provider Turn 流程](../../spine/v2-provider-turn.md) (`spine.v2-provider-turn`)
