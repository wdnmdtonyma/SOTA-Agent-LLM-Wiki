# L2 verifier — b9ab918c62 oauth

Independent read of three draft nodes against `pi` HEAD. Nodes were not edited.

HEAD: `b9ab918c62` (`b9ab918c626ad3dd5edb58de037540f9467def88`), subject `fix(coding-agent): keep syntax colors on multiline tokens (#10356)`.

Ground truth: `packages/ai/src/auth/resolve.ts`, `packages/ai/src/utils/abort.ts`, `packages/ai/src/auth/credential-store.ts`, `packages/ai/src/auth/types.ts`, `packages/ai/src/models.ts`, `packages/ai/test/models-runtime.test.ts`, plus the other files named by failing `[E]`s below.

Every `[E]` path exists and every cited line is inside the file (auth-resolution 192 cites / 106 unique, providers/auth 290 / 263, security 236 / 217; out of range = 0). Failures below are lines that exist and belong to a different statement.

## Verdict

| check | result |
|---|---|
| 1. caller `signal` vs 15s timeout | **PASS** |
| 2. return value handed to `modify`; prose does not say always-disk / ignore-all-cancel | **PASS** |
| 3. `raceWithAbortSignal` returns early while an in-flight refresh still finishes and is stored | **PASS** |
| 4. `security.md` `models.ts:842` is `applyAuth` | **PASS** |
| `subsystems/ai/auth-resolution.md` spot-check | **FAIL** |
| `surface/providers/auth.md` spot-check | **FAIL** |
| `surface/misc/security.md` spot-check | **FAIL** |

Overall **FAIL**. Keep the OAuth mechanism paragraphs. Retarget the bad `[E]`s and the one false catalog-refresh sentence. Do not add 「一定会写盘」 or 「忽略所有取消」.

## 1. signal 与 15s timeout — PASS

`refreshStoredOAuthCredential` (`resolve.ts:119-155`):

- `:127-:130` builds `lockWait`. Caller abort runs `lockWait.abort(signal.reason)`. An already-aborted signal cancels the wait immediately.
- `:145` passes `{ signal: lockWait.signal }` into `credentials.modify`.
- `:135` removes that listener at callback entry. `:136` `signal.throwIfAborted()` runs before `oauth.refresh`. An abort that is already visible here skips refresh.
- `:140` calls `oauth.refresh(current, AbortSignal.timeout(DEFAULT_OAUTH_REFRESH_TIMEOUT_MS))`.
- `:103` is `const DEFAULT_OAUTH_REFRESH_TIMEOUT_MS = 15_000`. `AbortSignal.timeout` takes milliseconds, so the cap is 15s. Constant name in the wiki matches.

The listener only aborts the lock wait. The callback-entry `throwIfAborted` is a second gate, and the node states it (`auth-resolution.md` OAuth section and the Gotcha bullet). After `:136` passes, `oauth.refresh` does not receive the caller signal.

Source comment `:110-:114` uses the same scope: `signal` cancels only the wait for the lock; once refresh starts, refresh and persistence ignore `signal` and are bounded by the timeout.

## 2. 返回值交给 `modify`，正文没有写过头 — PASS

`:140` `return await oauth.refresh(...)` is the `modify` callback's return value. `CredentialStore.modify` (`types.ts:78-84`) says: return the new credential, or `undefined` to leave the entry unchanged; the method resolves with the post-write credential.

Stores then persist a defined return only if their modify signal is still live:

- `InMemoryCredentialStore.modify` (`credential-store.ts:49-51`) checks `options.signal` after `fn` returns, then `credentials.set` when `next !== undefined`.
- `AuthStorage.modify` (`auth-storage.ts:458-467`) returns `{ result: next, next: JSON.stringify(...) }` when `next !== undefined`. `FileAuthStorageBackend.withLockAsync` (`:185-:187`) checks `options.signal` and only then `writeFileSync`.

That signal is `lockWait.signal`. The caller listener is removed at `:135`, before refresh, so a caller abort during `oauth.refresh` does not trip the post-callback check. The in-memory test aborts inside `refresh` and still reads `refresh: "new-refresh"` (`models-runtime.test.ts:798`, `:806`, `:808`).

A caller abort that hits `:136`, or that aborts `lockWait` before the callback runs, never calls `oauth.refresh`, so no new credential is stored. `InMemoryCredentialStore.enqueue` (`credential-store.ts:19`) throws on `lockWait` before `fn`.

The three nodes do not say 「一定会写盘」 or 「忽略所有取消」. They say the refresh result is returned from the `modify` callback, and that an abort already set at callback entry skips `oauth.refresh`. `auth-resolution.md` also says this node cannot prove the lock implementation. That matches the code. Do not tighten it.

## 3. 提前返回与 refresh 跑完同时成立 — PASS

`resolveProviderAuth` (`:39-:42`) does `raceWithAbortSignal(resolveProviderAuthWithSignal(...), signal)`.

`raceWithAbortSignal` (`utils/abort.ts:13-48`) rejects the waiter when the signal aborts and keeps a `catch` on the abandoned promise so a later rejection is handled. It does not abort `lockWait` and does not replace the timeout signal inside `oauth.refresh`.

After refresh has started, both hold together:

- the caller of `resolveProviderAuth` / `getAuth` rejects with `AbortError`;
- the inner `modify` callback continues, returns the new credential, and the store writes it because `lockWait` is no longer tied to the caller.

The test is that pair: `getAuth` rejects `{ name: "AbortError" }` (`:806`) and the store later has `refresh: "new-refresh"` (`:808`). Abort is inside the provider `refresh` callback (`:798`), which is after `:136`.

During lock wait the caller also rejects, and refresh does not start. The wiki limits 「不会停掉这次 oauth.refresh」 to after refresh has started (`surface/providers/auth.md` login/refresh section; `auth-resolution.md` callback paragraph). Those two scopes are both accurate.

## 4. `security.md` 的 `models.ts` 行 — PASS

The only `packages/ai/src/models.ts` cite in `surface/misc/security.md` is `:842`.

`:389` is `class ModelsImpl`. `:842` is `private async applyAuth<`. The body continues with `requireProvider` (`:852`), `getAuth` (`:853`), and the missing-resolution throw (`:859`). It is `applyAuth`.

`surface/providers/auth.md` uses the same function at `:842`, `:852`, `:853`, `:858`, `:864`, `:865`, `:867`, `:868`. Those lines are the `applyAuth` parameter list, `requireProvider`, `getAuth`, `if (!resolution)`, `apiKey ??`, `mergeHeaders`, env spread, and `baseUrl` copy.

## Spot-check

`ok` = the line is the claimed statement (or the start of that function/object). `fail` = the line is a different statement. Claim text can still be true when an extra cite fails.

### `subsystems/ai/auth-resolution.md`

| claim | cite | source line | |
|---|---|---|---|
| timeout constant | `resolve.ts:103` | `const DEFAULT_OAUTH_REFRESH_TIMEOUT_MS = 15_000` | ok |
| refresh signal | `resolve.ts:140` | `return await oauth.refresh(current, AbortSignal.timeout(...))` | ok |
| lock-wait abort | `resolve.ts:128` | `const cancelLockWait = () => lockWait.abort(signal.reason)` | ok |
| modify signal | `resolve.ts:145` | `{ signal: lockWait.signal }` | ok |
| outer race | `resolve.ts:40` | `return raceWithAbortSignal(` | ok |
| skip refresh if already aborted | `resolve.ts:136` | `signal.throwIfAborted()` | ok |
| cancelled refresh still stored | `models-runtime.test.ts:798` / `:806` / `:808` | `controller.abort()` inside `refresh`; `AbortError`; `refresh: "new-refresh"` | ok |
| stored api-key env merge, override wins | `resolve.ts:60` | `provider.id,` inside the direct `overrides.apiKey` branch | **fail** |
| ambient path when nothing is stored | `resolve.ts:66` | `signal,` in that same direct-override call | **fail** |
| ambient path | `resolve.ts:47` | parameter of `resolveProviderAuthWithSignal` | **fail** |
| no silent env fallback | `resolve.ts:95` | `function overlayEnvAuthContext` | **fail** |

The env-merge sentence is true at `:82-:83` (`{ ...stored.env, ...overrides.env }`). The ambient branch is `:90-:92`. No-fallback is `:86` (`return undefined`), `:142`, and `:189`.

### `surface/providers/auth.md`

| claim | cite | source line | |
|---|---|---|---|
| 15s refresh timeout | `resolve.ts:103` | `DEFAULT_OAUTH_REFRESH_TIMEOUT_MS = 15_000` | ok |
| refresh uses timeout signal | `resolve.ts:140` | `AbortSignal.timeout(...)` | ok |
| outer race | `resolve.ts:40` | `raceWithAbortSignal` | ok |
| `applyAuth` | `models.ts:842` | `private async applyAuth` | ok |
| request apiKey wins | `models.ts:864` | `options?.apiKey ?? auth.apiKey` | ok |
| Radius default id | `model-resolver.ts:27` | `radius: "balanced"` | ok |
| `--api-key` calls `setRuntimeApiKey` | `main.ts:775` (cited twice) | `return trusted;` in the project-trust callback | **fail** |
| snapshot update / catalog refresh / not written to `auth.json` | `model-runtime.ts:511` | `getError()` return | **fail** |
| same sentence | `model-runtime.ts:514` | `getRegisteredProviderConfig` | **fail** |
| same sentence | `model-runtime.ts:915` | `available:` filter inside `markProvisionallyConfigured` | **fail** |
| `delete()` clears overlay and store | `runtime-credentials.ts:44` (cited twice) | `return this.store.modify(...)` | **fail** |
| `AuthStorage` public `list` | `auth-storage.ts:273` | `type: credential.type` inside `ReadOnlyAuthStorage.list` | **fail** |
| `AuthStorage` `modify`/`delete` surface | `auth-storage.ts:304` / `:315` | `InMemoryAuthStorageBackend.withLockAsync`; `this.value = next` | **fail** |
| undefined callback means do not write | `auth-storage.ts:393` | `reloadFromStorageAsync`'s `withLockAsync` | **fail** |

`--api-key` behavior itself is at `main.ts:827` (`if (parsed.apiKey)`), `:831` (model required), `:834` (`setRuntimeApiKey`). Login persistence is `models.ts:782` (`this.credentials.modify`); `:775` is only `method.login`.

False sentence, not only a bad line: 「`ModelRuntime` 同步更新 auth/configured snapshot，再按 network policy refresh catalog」. `setRuntimeApiKey` (`model-runtime.ts:613`) calls `synchronizeCredentialState` (`:591`), which calls `this.models.refresh({ allowNetwork: false, providers: [providerId], signal })` at `:602`, then `updateModelSnapshot` (`:606`) and `refreshProviderAvailability` (`:380`, snapshot write `:413`). The network-policy expression `allowNetwork ?? this.modelNetworkEnabled` is the public `refresh()` at `:850`, and this path does not use it.

`delete()` does clear both layers at `runtime-credentials.ts:47-50`. `AuthStorage` methods are `read` `:441`, `modify` `:449`, `delete` `:473`, `list` `:485`. Undefined callback skip is `:459-:462`.

Post-login `modelRuntime.refresh` 15s timer is `interactive-mode.ts:6106` (`setTimeout(() => controller.abort(), 15_000)`). The node cites `:6108` (the `refresh({ signal })` call) and does not cite `:6106`. The number is real; add `:6106`.

### `surface/misc/security.md`

| claim | cite | source line | |
|---|---|---|---|
| local user trust boundary | `SECURITY.md:6` | coding agent runs within the user who started it | ok |
| `ToolName` eight names | `tools/index.ts:95` | `"read" \| "bash" \| "powershell" \| ... \| "ls"` | ok |
| all eight definitions | `tools/index.ts:182` | `export function createAllToolDefinitions` | ok |
| sequential vs parallel | `agent-loop.ts:519` | `if (config.toolExecution === "sequential" \|\| hasSequentialToolCall)` | ok |
| real execute | `agent-loop.ts:829` | `prepared.tool.execute(...)` | ok |
| idle timeout constant | `http-dispatcher.ts:4` | `DEFAULT_HTTP_IDLE_TIMEOUT_MS = 300_000` | ok |
| `resolveProjectTrusted` starts with override | `project-trust.ts:46` | `export async function resolveProjectTrusted` | ok |
| `applyAuth` | `models.ts:842` | `private async applyAuth` | ok |
| `prepareRequest` puts baseUrl/apiKey/headers/env on the request | `model-runtime.ts:531` | `this.extensionProviders.get(model.provider)` inside `getCompatibilityRequestConfig` | **fail** |
| same sentence | `model-runtime.ts:539` | `isUsingSubscription` | **fail** |
| same sentence | `model-runtime.ts:540` | `isUsingOAuth && ... isSubscription` | **fail** |
| apiKey priority inside that sentence | `model-runtime.ts:626` | `removeRuntimeApiKey` | **fail** |
| `setRuntimeApiKey` updates snapshot then refreshes | `model-runtime.ts:511` / `:514` / `:911` | `getError` return; `getRegisteredProviderConfig`; `markProvisionallyConfigured` snapshot | **fail** |
| file lock wraps sync and async IO | `auth-storage.ts:301` | `return result` in `InMemoryAuthStorageBackend.withLock` | **fail** |
| no handler ⇒ `_installAgentToolHooks()` returns undefined | `agent-session.ts:533` | `this._modelRuntime.isUsingOAuth(model.provider)` | **fail** |
| `tool_call` handlers run in order and return on `block` | `runner.ts:811` | `for (const ext of this.extensions)` in `resolveRegisteredCommands` | **fail** |

`prepareRequest` is `:650`. Header merge `:672`, env `:674`, `baseUrl` `:678`, `apiKey: providerOptions.apiKey ?? resolution.auth.apiKey` `:684`. Those four claims are true at those lines. `:616` (`this.credentials.setRuntimeApiKey`) is a valid cite for the overlay write; keep it.

`_installAgentToolHooks` (`agent-session.ts:624-626`) only assigns `this.agent.beforeToolCall` to `_beforeToolCall`. `hasHandlers("tool_call")` and `runner.emitToolCall({ toolName, toolCallId, input })` are `_beforeToolCall` `:635-:645`. The `return undefined` is `:636`. `emitToolCall`'s ordered loop and `result.block` return are `runner.ts:1242` and `:1246-:1253`.

`TRUST_REQUIRING_PROJECT_CONFIG_RESOURCES` (`trust-manager.ts:30-39`) also contains `mcp.json` at `:32`. The prose lists `settings.json`, `extensions`, `skills`, `prompts`, `themes`, `SYSTEM.md`, `APPEND_SYSTEM.md` and the cites jump from `:31` to `:33`.

`createAllToolDefinitions(this._cwd, { read, bash })` is `agent-session.ts:3573-:3575`. `:3565` is `const shellPath = ...` in the same function.

## Fixes

Apply only these. Leave the OAuth signal / timeout / `modify` / `raceWithAbortSignal` paragraphs as they are.

### `docs/llm-wiki/pi/subsystems/ai/auth-resolution.md`

1. Control-flow step 5: delete `[E: packages/ai/src/auth/resolve.ts:60]`. Keep `:82` and `:83`.
2. Control-flow step 7: delete `[E: packages/ai/src/auth/resolve.ts:47]` and `[E: packages/ai/src/auth/resolve.ts:66]`. Keep `:90` and `:92`.
3. 「Stored credential owns the provider」: delete `[E: packages/ai/src/auth/resolve.ts:95]`. Keep `:71`, `:86`, `:142`, `:189`. Add `:90` if that sentence should also show the ambient branch.

Optional, not a fail: the post-refresh throw (`:181-:182`) reuses `expiresSoon`, whose window is `max(5 minutes, minOAuthValidityMs)` from `:169`. Repeat that `max(...)` in the sentence that says 「仍落在该窗口」, so a reader does not treat the raw caller value as the check when it is below five minutes.

### `docs/llm-wiki/pi/surface/providers/auth.md`

1. CLI `--api-key` sentence: replace both `[E: packages/coding-agent/src/main.ts:775]` with `:827`, `:831`, and `:834`.
2. Replace 「再按 network policy refresh catalog」 with: `setRuntimeApiKey` runs `synchronizeCredentialState`, which calls `models.refresh({ allowNetwork: false, providers: [providerId] })`, then `updateModelSnapshot` and `refreshProviderAvailability`. Delete `[E: packages/coding-agent/src/core/model-runtime.ts:511]`, `:514`, and `:915`. Cite `:613`, `:602`, `:606`, `:380`.
3. 「值没有写进 auth.json」: cite `packages/coding-agent/src/core/runtime-credentials.ts:12` and `:13` (in-memory `overrides.set`).
4. `RuntimeCredentials.delete`: replace both `[E: packages/coding-agent/src/core/runtime-credentials.ts:44]` with `:47`, `:49`, `:50`.
5. `AuthStorage` public surface: replace `:273`, `:304`, `:315` with `:441` (`read`), `:449` (`modify`), `:473` (`delete`), `:485` (`list`). Keep `:327`.
6. `read()` resolves api-key command/`$ENV`: delete `:273`. Cite `:444`, `:445`, `:446`.
7. undefined `modify` callback does not rewrite: delete `:393`. Cite `:459`. Keep `:449`, `:458`, `:467`.
8. `Models.login` persist: add `[E: packages/ai/src/models.ts:782]`. `:775` stays as the `method.login` call.
9. Post-login 15s abort: add `[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6106]`.

### `docs/llm-wiki/pi/surface/misc/security.md`

1. Keep `[E: packages/ai/src/models.ts:842]`.
2. `prepareRequest` sentence: delete `[E: packages/coding-agent/src/core/model-runtime.ts:531]`, `:539`, `:540`, and `:626`. Cite `:650`, `:672`, `:674`, `:678`, `:684`.
3. `setRuntimeApiKey` sentence: delete `:511`, `:514`, `:911`. Keep `:616`. Add `:602`, `:606`, `:413` for the forced `allowNetwork: false` refresh and the availability snapshot.
4. Lockfile sentence: delete `[E: packages/coding-agent/src/core/auth-storage.ts:301]`. File-lock writes are `:96`, `:102`, `:106`, `:128`, `:186`.
5. Tool-hook sentence: say `_installAgentToolHooks` (`:624-:626`) assigns `beforeToolCall` to `_beforeToolCall`, and `_beforeToolCall` (`:635-:645`) returns undefined at `:636` when there is no `tool_call` handler, otherwise `emitToolCall`. Delete `[E: packages/coding-agent/src/core/agent-session.ts:533]`.
6. Runner sentence: delete `[E: packages/coding-agent/src/core/extensions/runner.ts:811]`. Keep `:1242`, `:1247`, `:1248`, `:1250`, `:1252`, `:1253`.
7. Add `mcp.json` to the `TRUST_REQUIRING_PROJECT_CONFIG_RESOURCES` list and cite `packages/coding-agent/src/core/trust-manager.ts:32`.
8. `_buildRuntime` factory call: cite `agent-session.ts:3573`. `:3565` is `shellPath`.
