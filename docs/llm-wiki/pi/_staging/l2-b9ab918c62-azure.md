# L2 verify `b9ab918c62` Azure

Pi HEAD: `b9ab918c62`（`git -C pi rev-parse --short=10 HEAD`）。只读对照，未改节点。全页 `[E:]` 机械扫描：没有落在空行、纯注释或纯括号上。下面的 FAIL 是断言与那一行代码不一致，或偏到相邻语句。

## `docs/llm-wiki/pi/subsystems/ai/azure-openai-responses.md` — FAIL

成立、不要改：provider id 是 `"azure"`（`azure.ts:46`），不是 `azure-openai-responses`。`builtinProviders()` 返回数组是 42 次 factory 调用，其中一次是 `azureProvider()`（`all.ts:141`）。`api` map 同时注册 `"azure-openai-responses": azureOpenAIResponsesApi()` 与 `"openai-completions": azureStreams(openAICompletionsApi())`（`azure.ts:51-52`）。Responses 的 `buildParams` 写 `model: deploymentName`（`azure-openai-responses.ts:199`）。Chat Completions 才走 `withDeploymentName` 的 `onPayload`（`azure.ts:15-22`），共享 builder 先把 `params.model` 设成 `model.id`（`openai-completions.ts:823`），返回后才 `await options?.onPayload`（`openai-completions.ts:366`）。`azureStreams` 只包 completions。`samplingParamsByThinkingLevel` 的合并与正文一致：`resolveSamplingParams` 先 `clampThinkingLevel`，再按 `model.samplingParams`、thinking-level map、request `samplingParams` 展开（`simple-options.ts:29-32`）；Azure Responses `buildParams` 在具名字段之后用 `reasoningEffort ?? "off"` 调用并 `Object.assign`（`azure-openai-responses.ts:243-245`）。endpoint / deployment / api-version 的解析在 `azure-openai-config.ts`。

### 1. Responses 缺 endpoint 的时序写反

原句：Responses 路径在 `createClient` 里调用 `resolveAzureConfig()`，这个调用位于 `stream()` 已返回之后的 async 闭包 `try` 中，抛错进入同一闭包的 `catch`，格式化后推 `error`。

错误行：`packages/ai/src/api/azure-openai-responses.ts:71`（以及用来支撑「已返回之后」的 `:129`）。

该行实际代码：`const client = createClient(model, apiKey, options);`。`createClient` 在 `:162` 同步调用 `resolveAzureConfig`。这条语句前面没有 `await`（第一个 `await` 在 `:77` 的 `onPayload`）。async IIFE 会同步跑到第一个 `await`，所以缺 endpoint 时 `throw` 和 `:115` 的 `catch`（`:123-124` 推 `error`）都发生在 `:129` `return stream` 之前。

应改：删掉「`stream()` 已返回之后」。写成：`resolveAzureConfig()` 在 `stream()` 的 async IIFE 里、第一个 `await` 之前同步抛出，同一 `try/catch` 在 `return stream` 之前就把 `error` 推进去。两条路径没有对调函数：Completions 仍是 `azureStreams` 的 `lazyStream` 回调里 `resolveAzureModel` → `resolveAzureBaseUrl`（`azure.ts:34-35`、`:11`），错误事件在 `lazyStream` 返回之后的 microtask 里推送。

### 2. Completions 缺 endpoint 的 push/end 偏到前一行

原句：`lazyStream` 捕获后推 `error` 事件并 `end`。

错误行：`packages/ai/src/api/lazy.ts:55`。

该行实际代码：`const message = createSetupErrorMessage(model, error);`

应改到：`:56` `outer.push({ type: "error", reason: "error", error: message });` 与 `:57` `outer.end(message);`。`:54` 的 `.catch` 可以留。

### 3. `input_image` 偏一行

原句：user 文本写成 `input_text`，图片写成 `input_image`。

错误行：`packages/ai/src/api/openai-responses-shared.ts:243`。`:239` 的 `type: "input_text"` 是对的。

该行实际代码：`return {`

应改到：`:244` `type: "input_image",`

### 4. `type: "message"` 偏一行

原句：assistant 的 thinking signature 解析成 reasoning item，文本写成 `type: "message"`。

错误行：`packages/ai/src/api/openai-responses-shared.ts:264` 与 `:282`。`:320` 的 `type: "function_call"` 和 `:344` 的 `type: "function_call_output"` 是对的。

该行实际代码：

- `:264` `if (block.type === "thinking") {`
- `:282` `output.push({`

应改到：`:266` `const reasoningItem = JSON.parse(block.thinkingSignature) as ResponseReasoningItem;`，以及 `:283` `type: "message",`

## `docs/llm-wiki/pi/reference/provider-catalog.md` — FAIL

成立、不要改：return array 仍是 42 次调用，`azureProvider()` 在 `anthropicProvider()` 与 `basetenProvider()` 之间，没有把旧工厂加成第 43 次。`azure` 的 `api` map 与 `azureStreams` 只包 completions 的说法与 `azure.ts:44-52` 一致。`MODELS` value 面是 L91–L132，42 个键。

### 过时注释的行号指到下一句

原句：`all.ts` 在 `BuiltinProvider` 上方仍写着 Radius 没有 static catalog 的过时注释；以 `MODELS["radius"]` 与 `RADIUS_MODELS` 为准。

错误行：`packages/ai/src/providers/all.ts:53`。同句里的 `models.generated.ts:79`（`readonly "radius"`）不要改。

该行实际代码：`export type BuiltinProvider = keyof typeof MODELS;`

应改到：`all.ts:51` `* includes purely dynamic providers (e.g. "radius") that have no static`（`:52` 是 `catalog entry. */`）。`:53` 只留给「`BuiltinProvider = keyof typeof MODELS`」这句。

同段另一处：type 面「从 `"amazon-bedrock"`」用了 `models.generated.ts:47`。`:47` 实际是 `export const MODELS: {`。第一个 bucket 在 `:48` `readonly "amazon-bedrock": typeof AMAZON_BEDROCK_MODELS;`。把 `:47` 改成 `:48`。type 面最后一键是 `:89`，不是 value 面的 `:132`。

## `docs/llm-wiki/pi/reference/model-catalog.md` — FAIL

成立、不要改：42 个 structural bucket；azure shard 是 `packages/ai/src/providers/azure.models.ts`，import `./data/azure.json`。`pi/.gitignore:11` 是 `packages/ai/src/providers/data/`，本 checkout 没有 `azure.json`。生成器「不覆盖 `api`」能成立，不要降成 `[U]`：硬编码行 `api: "openai-completions"`、`provider: "deepseek"`（`generate-models.ts:3136-3138`），克隆只展开后改 `provider` / `baseUrl` / `cost` / `compat`（`:3461-3471`），没有 `api:` 赋值；后续也没有 `model.api =`。`groupProviderModelData`（`scripts/model-data.ts:324-330`）按已有 `model.api` 分组并原样放入 JSON。因此 Azure 行是 `azure` / `deepseek-v4-pro` / `openai-completions` 是生成器能证明的，不依赖 gitignored `azure.json`。

### 1. shard 调用的函数名写错，并且「只保留」过满

原句：每个 shard 只保留 `import values from "./data/<provider>.json"` 和 `flattenModelCatalog(provider, values)`。

错误行：`qwen-token-plan-individual.models.ts:8`、`amazon-bedrock.models.ts:8`、`model-catalog.ts:62`。`:4` 的 import 可以留，但实际还有 `with { type: "json" }`。

该行实际代码：

- shard `:8` `flattenChatModelCatalog("…", values);`
- `model-catalog.ts:62` `export function flattenChatModelCatalog<...>(`

应改：正文改成 chat/image/classifier 三个导出，分别是 `flattenChatModelCatalog`、`flattenImageModelCatalog`、`flattenClassifierModelCatalog`（shard `:8`、`:11`、`:14`）。删掉「只保留」。不要把 `:62` 说成 `flattenModelCatalog(provider, values)`。私有 `flattenModelCatalog` 在 `model-catalog.ts:53`，签名是 `(groups, type)`，shard 不调用它。这是改名，不是降成 `[I]`。

### 2. `deepseek-flash` 的 `input` 偏一行

原句：`deepseek-flash`（DeepSeek V4.1 Flash，`openai-completions`，`input: ["text", "image"]`）与 `deepseek-v4-pro` 写在生成器里。

错误行：`packages/ai/scripts/generate-models.ts:3120`。`:3114`（id）和 `:3116`（api）是对的。

该行实际代码：`thinkingLevelMap: DEEPSEEK_V4_FLASH_THINKING_LEVEL_MAP,`

应改到：`:3121` `input: ["text", "image"],`

## `docs/llm-wiki/pi/reference/env-vars.md` — FAIL

成立、不要改：endpoint / deployment / api-version 都在 `azure-openai-config.ts`。下面四个源列就是读变量的那一行：

- `AZURE_OPENAI_BASE_URL` → `:74` `getProviderEnvValue("AZURE_OPENAI_BASE_URL", options?.env)`
- `AZURE_OPENAI_RESOURCE_NAME` → `:75` `getProviderEnvValue("AZURE_OPENAI_RESOURCE_NAME", options?.env)`
- `AZURE_OPENAI_API_VERSION` → `:104` `getProviderEnvValue("AZURE_OPENAI_API_VERSION", options?.env)`
- `AZURE_OPENAI_DEPLOYMENT_NAME_MAP` → `:32` `getProviderEnvValue("AZURE_OPENAI_DEPLOYMENT_NAME_MAP", options?.env)`

### `AZURE_OPENAI_API_KEY` 的源列不是取值

原句：内置 provider `azure` 的 API key…… `[E: packages/ai/src/env-api-keys.ts:90][E: packages/ai/src/providers/azure.ts:46][E: packages/ai/src/providers/azure.ts:48]`，源列 `packages/ai/src/env-api-keys.ts:90`。

错误行：`env-api-keys.ts:90` 与 `azure.ts:46`。

该行实际代码：

- `:90` `azure: "AZURE_OPENAI_API_KEY",`（名字表，不读值）
- `azure.ts:46` `id: "azure",`

应改：源列改成取值行 `packages/ai/src/env-api-keys.ts:142`（`getProviderEnvValue(envVar, env)`，名字来自 `:90` 的 map）以及 request auth 的 `packages/ai/src/auth/helpers.ts:24`（`const value = await ctx.env(envVar);`）。`:90` 若保留，只能标成名字映射，不能当「读变量」。删掉 `[E: azure.ts:46]`；变量名字面量在 `azure.ts:48`。

## `docs/llm-wiki/pi/surface/providers/overview.md` — FAIL

成立、不要改：`builtinProviders()` 42 个、`builtinModels()` 把它们全部 `setProvider`（`all.ts:184-188`）、generated `MODELS` 42 个 bucket 含 radius/meta/typesafe。

### 同一处过时注释行号

原句：`all.ts` 在 `BuiltinProvider = keyof typeof MODELS` 上方仍有一句过时注释，说 Radius 没有 static catalog entry。

错误行：`packages/ai/src/providers/all.ts:53`。`models.generated.ts:79` 的 `"radius"` 键不要改。

该行实际代码：`export type BuiltinProvider = keyof typeof MODELS;`

应改到：`all.ts:51`（注释里的 `"radius"` / `no static`）。`:53` 是注释下面的类型别名。

## `docs/llm-wiki/pi/subsystems/ai/provider-registry.md` — FAIL

成立、不要改：42 次 factory 调用；`azureProvider()` 的 id 是 `azure`，两条 chat API 是 `azure-openai-responses` 与 `openai-completions`（`azure.ts:46`、`:51-52`）。

### 同一处过时注释行号

原句：`BuiltinProvider` 上方的注释仍把 Radius 说成没有 static catalog entry，和 `MODELS` 的 `"radius"` 键不一致。

错误行：`packages/ai/src/providers/all.ts:53` 被用来覆盖这句注释。同组里的 `:94`、`:95`、`models.generated.ts:79`、`:122` 分别对得上 `getBuiltinProviders`、`Object.keys(MODELS)` 和 radius 键，不要动。

该行实际代码：`export type BuiltinProvider = keyof typeof MODELS;`

应改：注释断言另加 `[E: packages/ai/src/providers/all.ts:51]`。`:53` 只保留给 `BuiltinProvider = keyof typeof MODELS`。

## `docs/llm-wiki/pi/subsystems/coding-agent/model-resolver.md` — FAIL

成立、不要改：`restoreModelFromSession` 不把 `azure-openai-responses` 改写成 `azure`。`defaultModelPerProvider` 的键是 `azure: "gpt-5.4"`（`model-resolver.ts:25`）。`getModel(savedProvider, savedModelId)` 原样下传（`:721` → `model-runtime.ts:445-446` → `models.ts:477-478`）。provider map 没有该 id 时 `getModels` 返回 `[]`（`models.ts:431-432`），`getModel` 为 `undefined`。回落原因就是源码字符串 `model no longer exists`（`model-resolver.ts:734`：`const reason = !restoredModel ? "model no longer exists" : "no auth configured";`）。不要改这句，也不要降成 `[I]`。

### 1. scope selector 的 `getModelSearchText` 指到 query 赋值

原句：`ScopedModelsSelectorComponent.refresh()` 把这个函数交给 `fuzzyFilter()`。

错误行：`packages/coding-agent/src/modes/interactive/components/scoped-models-selector.ts:217`。`:220` 的 `fuzzyFilter` 可以留。

该行实际代码：`const query = this.searchInput.getValue();`

应改到：`:222` `getModelSearchText({ id: item.model.id, provider: item.model.provider, name: item.model.name })`

### 2. `/model` selector 的 searchable text 指到函数头

原句：代码层面可见 `/model` selector 使用该 searchable text。

错误行：`packages/coding-agent/src/modes/interactive/components/model-selector.ts:279`。

该行实际代码：`private filterModels(query: string): void {`

应改到：`:283` `` return `${getModelSelectorSearchText({ id: item.id, provider: item.provider, name: item.model.name })}${defaultText}`; ``。`:281` 是 `fuzzyFilter` 调用的开头，可留。

### 3. 输入框补全把 `getModelSearchText` 指到组 item 的那一行

原句：交互式 autocomplete 也使用 `getModelSearchText()` 过滤当前 session scope 或 available models。

错误行：`packages/coding-agent/src/modes/interactive/interactive-mode.ts:737`。`:731`（scope 或 `getAvailableSnapshot`）和 `:741`（`label: provider/id`）不要改。`:380` 是通用 `fuzzyFilter(items, prefix, getSearchText)`，不是 `getModelSearchText` 的传入点。

该行实际代码：`const items = models.map((m) => ({`

应改到：`:744` `return createFuzzyAutocompleteItems(items, prefix, getModelSearchText, (item) => ({`

## 总判

七页都是 FAIL：42 个 factory、`azure` id、双 wire、deployment 写入位置、四个 `AZURE_OPENAI_*` 配置变量的读行、生成器不覆盖 `deepseek-v4-pro` 的 `api`、以及 model-resolver 不把旧 id 映射成 `azure` 且回落字符串就是 `model no longer exists`，这些论断成立；FAIL 来自 Responses 缺 endpoint 被写成「`stream()` 已返回之后」、shard 函数名 `flattenModelCatalog`、以及多处 `[E:]` 偏到相邻语句。
