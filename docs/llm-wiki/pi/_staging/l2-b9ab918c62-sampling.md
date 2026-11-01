# L2 verifier — b9ab918c62 sampling

Independent check of the sampling-merge claims and a 6-cite `[E:]` sample per node. Source HEAD: `b9ab918c62` (`b9ab918c626ad3dd5edb58de037540f9467def88`). Did **not** edit the six nodes, `index.json`, or `llms.txt`.

Ground truth is `pi/packages/ai/src/api/simple-options.ts`, the three Responses-family builders, `packages/ai/src/types.ts`, `packages/coding-agent/src/core/model-config.ts`, `provider-composer.ts`, and `extensions/types.ts` at that checkout.

## Verdict

| node | result |
|---|---|
| `subsys.ai.openai-completions` | **FAIL** |
| `subsys.ai.openai-responses` | **FAIL** |
| `subsys.ai.openai-codex-responses` | **PASS** |
| `ref.ai.core-types` | **FAIL** |
| `subsys.coding-agent.model-registry` | **PASS** |
| `surface.providers.custom-provider` | **PASS** |

Sampling mechanism that survived the attempt to overturn it:

1. `resolveSamplingParams` (`simple-options.ts:29-33`) clamps, then spreads `model.samplingParams`, then `samplingParamsByThinkingLevel[effectiveLevel]`, then request `samplingParams`. Missing level is an empty spread. All three falsy returns `undefined`.
2. Completions `stream` (`openai-completions.ts:358`) calls `buildParams`, which calls that helper with `options?.reasoningEffort ?? "off"` and `Object.assign`s (`:1004-1006`). Responses `stream` (`openai-responses.ts:173`) and Azure `stream` (`azure-openai-responses.ts:76`) do the same inside their `buildParams` (`:383-385` and `:243-245`).
3. Codex `buildRequestBody` (`openai-codex-responses.ts:527-599`) still never reads `samplingParams`. The file has no `resolveSamplingParams`, no `samplingParams`, and no `Object.assign`. `streamSimple` still runs `buildBaseOptions` (`:511`); that merged object stays on options and is not copied into the JSON body. `Models.complete` is `stream().result()` (`models.ts:897`).
4. `samplingParamsByThinkingLevel` is on `ModelDefinitionSchema` (`model-config.ts:213`) and `ModelOverrideSchema` (`:237`). Keys are `off|minimal|low|medium|high|xhigh|max` (`:67-74`). `mergeSamplingParamsByThinkingLevel` (`provider-composer.ts:164-174`) keeps the base map when override is missing, and per level does `{ ...base[level], ...override[level] }`. `extensions/types.ts` `ProviderChatModelConfig` (`:1968-1984`) has `samplingParams` then `compat` and does **not** declare `samplingParamsByThinkingLevel` (file-wide search is empty). The composer interface at `provider-composer.ts:72` does declare it. `extensionModelFromDefinition` spreads definition (`:297`). `modelFromJson` copies both sampling fields as-is (`:244-245`).

What did not survive is below. Do not “fix” the mechanism sentences that match the lines above.

## `subsys.ai.openai-completions` — FAIL

Sampling order, Completions direct `stream`/`complete` (`reasoningEffort ?? "off"`, no `reasoningSummary` medium path), and Azure `Object.assign` are right. The node still fails other re-stamped `[E]` sentences.

### Fix

1. File `docs/llm-wiki/pi/subsystems/ai/openai-completions.md`, control-flow item 1. Prose still says 「299 声明、304 构造、728 return」. Source and the `[E]` tags disagree: `:304` is `export const stream`, `:309` is `new AssistantMessageEventStream()`, `:733` is `return stream`. Line 299 is `return "long"` inside `resolveCacheRetention`. Change the prose numbers to **304 声明、309 构造、733 return**. Leave the `[E]` tags.

2. Same file, `OpenAICompletionsOptions` sentence: 「`thinkingBudgets` 只在 compat `supportsThinkingTokenBudget` 时使用」. The comment on the cited field (`openai-completions.ts:157-158`) and `resolveThinkingTokenBudgetField` (`:1015-1016`) also use `thinkingTokenBudgetField`, and `{ "$var": "thinking.budget" }` (`:1069`) consumes the same budgets. Replace with: `thinkingBudgets` 在 `compat.thinkingTokenBudgetField`、`compat.supportsThinkingTokenBudget`，或 chat-template `$var: "thinking.budget"` 时使用。

3. Same file, control-flow item 5: 「缺失 finish reason 变成 thrown error」, with `[E:698]` duplicated. `:698` is `if (output.stopReason === "error")`. The missing-finish throw is `:701-702`, and only when `compat.supportsFinishReason && !hasFinishReason` or `stopReason === "pending"`. When finish reason is unsupported, `:695-696` sets `toolUse`/`stop` and does not throw. Replace the second `[E:698]` with `[E: openai-completions.ts:701]`, and say the throw is conditional; `:695-696` synthesizes a stop reason instead.

### Spot-check (6)

| cite | source line | |
|---|---|---|
| `simple-options.ts:32` | `? { ...model.samplingParams, ...thinkingLevelParams, ...requestParams }` | ok |
| `openai-completions.ts:1004` | `resolveSamplingParams(model, options?.reasoningEffort ?? "off", options?.samplingParams)` | ok |
| `openai-completions.ts:1006` | `Object.assign(params, samplingParams)` | ok |
| `openai-completions.ts:358` | `let params = buildParams(...)` inside `stream` | ok |
| `azure-openai-responses.ts:243` / `:245` | resolve, then `Object.assign` | ok |
| `openai-completions.ts:304` next to prose 「304 构造」 | `export const stream` — construction is `:309` | **miss** |

## `subsys.ai.openai-responses` — FAIL

Direct `stream`/`complete` does call `resolveSamplingParams` then `Object.assign`. The medium sentence over-reads the ternary. Azure uses the same ternary (`azure-openai-responses.ts:224`). Codex still does not.

### Fix

1. File `docs/llm-wiki/pi/subsystems/ai/openai-responses.md`, the direct-stream paragraph. 「只传了 `reasoningSummary` 时该变量是 `"medium"`」 is false for `reasoningSummary: null`. The same page documents `null` as legal (`openai-responses.ts:119`). The code is `options?.reasoningSummary ? "medium" : undefined` (`:363`). `null` is falsy, so the local is `undefined` and the lookup argument is `"off"`. Azure is the same (`:224`), not a special case. Replace with: `reasoningEffort` 缺省且 `reasoningSummary` 为 truthy（`auto` / `detailed` / `concise`）时，局部变量才是 `"medium"`；`null` 与未传一样是 `undefined`，传给 `resolveSamplingParams` 的 level 再用 `"off"`。实参进函数后仍走 `clampThinkingLevel`；非 reasoning 模型的 supported set 只有 `"off"`，`"medium"` 会被收到 `"off"` 再查 map。

2. Same file, service-tier sentence. `[E: openai-responses.ts:400]` was moved onto `return model.id === "gpt-5.5" ? 2.5 : 2`, which is the fall-through for both `case "priority"` (`:398`) and `case "fast"` (`:399`). Prose only names priority, so `fast` looks like the default `1`. Add: `fast` 与 `priority` 共用同一乘数。Cite `:399` as well.

### Spot-check (6)

| cite | source line | |
|---|---|---|
| `simple-options.ts:32` | three-layer spread, request last | ok |
| `openai-responses.ts:173` | `stream` calls `buildParams` | ok |
| `openai-responses.ts:363` | truthy `reasoningSummary` → `"medium"`, not any passed value | **claim miss** |
| `openai-responses.ts:383` / `:385` | resolve, then `Object.assign` | ok |
| `azure-openai-responses.ts:224` | same ternary as `:363` | ok for the code, same `null` overclaim |
| `openai-responses.ts:400` | shared `priority`/`fast` multiplier | **claim miss** (prose omits `fast`) |

`streamSimple` not passing `reasoningSummary`, clamp `"off"` → `reasoningEffort: undefined`, second lookup `"off"` (`:246-250`) matches.

## `subsys.ai.openai-codex-responses` — PASS

`buildRequestBody` returns at `:599` after temperature, service tier, tools, and reasoning. No sampling merge. `RequestBody` index signature is `:105`. `streamSimple` `:511` still calls `buildBaseOptions`, which merges into options (`simple-options.ts:42`) and then the body builder ignores it.

### Spot-check (6)

| cite | source line | |
|---|---|---|
| `openai-codex-responses.ts:79` | `OpenAICodexResponsesOptions extends StreamOptions` | ok |
| `openai-codex-responses.ts:105` | `[key: string]: unknown` | ok |
| `openai-codex-responses.ts:511` | `...buildBaseOptions(...)` | ok |
| `openai-codex-responses.ts:553` | `const body: RequestBody = {` | ok |
| `openai-codex-responses.ts:582` | `if (options?.reasoningEffort !== undefined)` | ok |
| `openai-codex-responses.ts:599` | `return body` | ok |

Also checked, not a miss: `"none"` uses `thinkingLevelMap.off` when that key is not `undefined`, and `effort !== null` gates `body.reasoning` (`:584-590`). Unset effort with `model.reasoning` writes `{ effort: thinkingLevelMap.off ?? "none" }` unless `off === null` (`:595-596`).

## `ref.ai.core-types` — FAIL

Sampling rows are fine. `SamplingParams` is `types.ts:88`, `SamplingParamsByThinkingLevel` is `:89`, `Model.samplingParams` is `:1131`, `samplingParamsByThinkingLevel` is `:1133`, spread order cite `simple-options.ts:32` matches. `StreamOptions.samplingParams` is `:209`. Those `[E]` stay.

The image block’s re-stamped `[E]` do not land on the names in the row, and the 「源码证据」 column is a stale line map (example: `TextSignatureV1` column `types.ts:345` is `AnthropicAllowedFallbackModel`; the type is `:391`, which the `[E]` already cites).

### Fix

1. File `docs/llm-wiki/pi/reference/core-types.md`, Image API table. Rename to the symbols that exist: `KnownImageApi` (`types.ts:31`), `ImageApi` (`:33`), `ImageModel` (`:1149`). Delete `KnownImagesProvider` and `ImagesProviderId`. There is no such export. `[E: types.ts:78]` is `| "xiaomi"` inside `KnownProvider`. `[E: types.ts:80]` is `| "xiaomi-token-plan-ams"`. `AssistantImages.provider` is `ProviderId` (`:625`). Point `ImageModel` at `[E: types.ts:1149]` and `[E: types.ts:1152]`. Drop `[E: types.ts:913]` (`sendSessionAffinityHeaders`) and `[E: types.ts:923]` (`supportsCacheControlOnTools`) from that row.

2. `ImagesFunction` row: replace `[E: types.ts:348]` (`cost: ModelCost` on `AnthropicAllowedFallbackModel`) with `[E: types.ts:379]` (`export type ImagesFunction`). `:383` is only the return line.

3. `ImagesOptions` row: replace `[E: types.ts:299]` (end of `ProviderStreams.fetchDeferred`) with `[E: types.ts:335]` (`export interface ImagesOptions`).

4. `OpenAIResponsesCompat` consumer cell cites `types.ts:1137`, which is `openai-responses | azure-openai-responses | openai-codex-responses`. Add `azure-openai-responses` to the sentence.

5. Rebuild or delete the 「源码证据」 column. Do not leave the old numbers next to updated `[E]` tags.

### Spot-check (6)

| cite | source line | |
|---|---|---|
| `types.ts:88` / `:89` | `SamplingParams`, `SamplingParamsByThinkingLevel` | ok |
| `types.ts:209` | `samplingParams?: SamplingParams` | ok |
| `types.ts:1133` | `samplingParamsByThinkingLevel?: ...` | ok |
| `types.ts:78` as `KnownImagesProvider` | `\| "xiaomi"` | **miss** |
| `types.ts:913` as `ImagesModel` | `sendSessionAffinityHeaders?: boolean` | **miss** |
| `types.ts:348` as `ImagesFunction` | `cost: ModelCost` | **miss** |

## `subsys.coding-agent.model-registry` — PASS

New sampling paragraphs match the composer. `applyModelOverride` is chat-only (`provider-composer.ts:573`). Per-key `samplingParams` merge is `:199-201`. Per-level merge is `:168-172`.

### Spot-check (6)

| cite | source line | |
|---|---|---|
| `model-config.ts:67` | `SamplingParamsByThinkingLevelSchema` | ok |
| `model-config.ts:213` | field on `ModelDefinitionSchema` | ok |
| `model-config.ts:237` | field on `ModelOverrideSchema` | ok |
| `provider-composer.ts:172` | `{ ...base?.[level], ...params }` | ok |
| `provider-composer.ts:245` | `modelFromJson` copies the map | ok |
| `provider-composer.ts:72` | composer `ProviderChatModelConfig` field | ok |

Residual wording, not a failed `[E]`: the sentence before those paragraphs still calls override 「metadata/cost/header/compat 的 partial layer」 while citing `model-config.ts:218` (`ModelOverrideSchema`). Add `samplingParams` / `samplingParamsByThinkingLevel` to that list so it does not read as closed.

## `surface.providers.custom-provider` — PASS

`extensions/types.ts:1981` is `samplingParams?: Record<string, unknown>`. The next field is `compat` at `:1983` (comment sits on `:1982`). Composer `:72` has the thinking-level field. `models.json` schema accepts it (`model-config.ts:213`). Merge and `modelFromJson` cites match the registry node.

### Spot-check (6)

| cite | source line | |
|---|---|---|
| `model-config.ts:68` | `off: Type.Optional(SamplingParamsSchema)` | ok |
| `model-config.ts:237` | override schema field | ok |
| `provider-composer.ts:164` | `function mergeSamplingParamsByThinkingLevel` | ok |
| `provider-composer.ts:245` | copy on `modelFromJson` | ok |
| `extensions/types.ts:1981` | `samplingParams` on the extension chat config | ok |
| `extensions/types.ts:1983` | `compat?: ...` — no thinking-level field between them | ok |

Also checked: `types.ts:748` is `TranscriptContext`; `models.ts:881` is `normalizeContext(context)`; `extensions/types.ts:1911` is `context: TranscriptContext` on `ProviderConfig.streamSimple`.
