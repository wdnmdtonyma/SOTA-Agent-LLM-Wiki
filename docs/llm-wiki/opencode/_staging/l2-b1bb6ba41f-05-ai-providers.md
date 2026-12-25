# L2 Source-Falsification Audit: `l2-05-ai-providers` (`b1bb6ba41f`)

Verified directly against `opencode/` HEAD `b1bb6ba41f926619750a446c864d70b92dbdc26c` without consulting staging instructions or writer summaries.

## Summary

| Page | `[E:]` Anchors (post-edit) | Issues Found & Fixed |
|---|---:|---:|
| `subsystems/model-layer/llm-protocol-engine.md` | 64 | 11 |
| `subsystems/model-layer/llm-protocols.md` | 51 | 6 |
| `subsystems/model-layer/ai-rs.md` | 34 | 4 |
| `subsystems/model-layer/model-catalog-v2.md` | 36 | 2 |
| `surface/providers/resolution.md` | 35 | 19 |
| `surface/providers/claude-agent.md` | 30 | 2 |
| **Total** | **250** | **44** |

No `[U]` uncertainty items remain; `uncertainty-2x-l2-05-ai-providers.md` was not created.

## Key Count & Invariant Checks (Verified Against Source)

- Core language wire protocols (`Protocol.make` in `packages/ai/src/protocols/` excluding `shared.ts`): **9** (verified).
- Derived vendor/region language protocols (`Protocol.extend` or `venice-chat`): **9** (verified).
- Public APIs re-exported by `packages/ai/src/apis.ts`: **11** (verified).
- `Intentionally strict` decoders in `packages/ai/`: **3** (`OpenResponses.MessagePhase`, `responses-compaction.ts` `MessageFields.phase`, `gemini.ts` response content `role`; grep confirmed zero other occurrences).
- `packages/ai-rs`: **3** workspace member crates (`opencode-ai`, `opencode-ai-replay`, `opencode-ai-bench`), **1** excluded fuzz package with **15** `[[bin]]` targets, **55** `.rs` examples, **3** bundled catalog JSON files (`anthropic.json`, `openai.json`, `opencode.json`), **10** AWS event-stream header types (`0..=9`), **38** `all-providers` Cargo features, **2** Divan bench files (`pipeline.rs`, `responses.rs`).
- `packages/core/src/aisdk-native.ts`: `PACKAGES` contains **20** entries (verified).
- `packages/core/src/provider-packages.generated.ts`: **133** entries + **1** legacy alias in `provider-packages.ts` (`134` total in `all`); `KEYLESS_ALLOWLIST` contains **20** entries (verified).
- `packages/core/src/plugin/provider/chatgpt.ts`: `fallbackModels` contains **22** entries; `nonRetryableSharingCodes` contains **8** entries (verified).
- Spec headers: `provider-policy.md` (**Implemented.**), `gateway-model-discovery.md` (**Shipped**), `catalog-config-plugin-lifecycle.md` (**Historical decision record.**) (verified).
- `AIErrorReason` / `AiErrorReason`: no numeric count is claimed in the 6 assigned pages.

## Issues Found & Fixed

### 1. `subsystems/model-layer/llm-protocol-engine.md` (11 fixes)
- `packages/ai/AGENTS.md:27` -> `:25` ("Independent of Session.").
- `packages/ai/AGENTS.md:29` -> `:28` ("One API, two runtimes.").
- `packages/ai/src/index.ts:535` (was `>,`) -> `:539` (`export const ai`).
- `packages/ai/AGENTS.md:31` (was `## Code style`, cited twice for `RequestExecutor` / `HttpClient` lint rule) -> `:29` in both places.
- `runWeb` `failures` described as `WeakMap`/`Map` -> fixed to `Map` (`fetch-middleware.ts:62`).
- `toWebResponse` anchor `fetch-middleware.ts:75` (`streamToWebResponse`) -> `:85` (`export const toWebResponse`).
- `includeRaw` frame check described as plain object or primitive -> updated to include arrays and `null` per `isProviderFrame` (`route/client.ts:218-222`).
- `textOperations().compact` custom API anchor `route/client.ts:470` -> `:483`.
- `packages/ai/AGENTS.md:24` (was `One error.`) -> `:22` ("Models come from providers.").
- Word cleanup: `系统消息新增工具` -> `系统消息 tools.add 追加的工具`.

### 2. `subsystems/model-layer/llm-protocols.md` (6 fixes)
- `openai-chat.ts:1522` (`toolIndexAliases`) -> `:1523` (`requireFinishReason`).
- `google-interactions.ts:959` (`sanitizer` only) -> split `:959` (`sanitizer`) and `:439` (`toolUpdates`).
- `cohere-chat.ts:340` (`kind: "language"`) -> `:343` (`framing: Framing.sse`).
- `packages/ai/AGENTS.md:19` (`Tolerate unknowns.`) -> `:18` ("Unknown `native` keys pass through.").
- `packages/ai/AGENTS.md:22` (`Models come from providers.`) -> `:20` (`Intentionally strict` rule).
- `packages/ai/AGENTS.md:29` (`One way to hook HTTP.`) -> `:27` ("Reuse protocols.").

### 3. `subsystems/model-layer/ai-rs.md` (4 fixes)
- `packages/ai-rs/AGENTS.md:9` split into `:9` (changelogs) and `:11` (14 extra per-provider examples).
- `packages/ai-rs/AGENTS.md:48` split into `:48` (hot-path allocations) and `:50` (never hold a lock across `.await`).
- `packages/ai-rs/AGENTS.md:42` (`Explicit state machines.`) -> `:43` ("No `unwrap`/`expect` outside tests.").
- Word cleanup: `当前均包含` -> `均包含`.

### 4. `subsystems/model-layer/model-catalog-v2.md` (2 fixes)
- `packages/core/src/models-dev.ts:26` (`const Price`) -> `:25` (lenient skip comment).
- Word cleanup: `当前状态` -> `状态`.

### 5. `surface/providers/resolution.md` (19 fixes)
- `provider.ts:208` -> `:214` (`definitions` `WeakMap` / `index`).
- `provider.ts:363` -> `:393` (`Integration.Event.Updated` / `Credential.Event.Switched` subscription).
- `model.ts:487` -> `:497` (`resolveTypeDefault`).
- `model.ts:278` -> `:289` (`compatibility`/`settings`/`headers`/`body` overlay).
- `model.ts:310` -> `:316` (`experimental.speed.base`联动).
- `model.ts:316` -> `:322` (non-chat `other` Map isolation).
- `model.ts:365` -> `:386` (`Model.default()`).
- `model.ts:390` -> `:409` (`Model.small()`).
- `model-resolver.ts:535` -> `:596` (`ModelResolver.prepare`).
- `model-resolver.ts:575` -> `:642` (`acceptsLiteLLMToken` / `isLiteLLMProvider`).
- `model-resolver.ts:448` -> `:505` (`prepareProviderURL`).
- `model-resolver.ts:289` -> `:305` (`CAPABILITY_KEYS` / `capabilities`).
- `model-resolver.ts:327` -> `:355` (`defaultEncoding` / `gzipProviders`).
- `model-resolver.ts:217` -> `:229` (`compaction?.type !== "native"` / `UnsupportedCompactionError`).
- `model-resolver.ts:615` -> `:679` (`Provider.tls(...) ? "http" : ...`).
- `model-resolver.ts:686` -> `:741` (`withKeylessAuth`).
- `model-resolver.ts:624` -> `:684` (`loadMedia`).
- `plugin/provider/discovery.ts:357` -> `:352` (`fetchModels` signature).
- Word cleanup: removed `当前` (3 occurrences) and `之前` (1 occurrence).

### 6. `surface/providers/claude-agent.md` (2 fixes)
- `claude-agent/index.ts:64` (`ClaudeIntegration.register`) -> `:63` (`ClaudeProvider.register`, start of the 6-module block).
- `ClaudeQueryOptions.base`: fixed `disableAllHooks: true` -> `settings: { disableAllHooks: true }` and added `[E: packages/core/src/plugin/provider/claude-agent/claude/query-options.ts:90]` (keeping `:13` on `ISOLATION_ENV`).
