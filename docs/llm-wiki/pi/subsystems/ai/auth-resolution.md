---
id: subsys.ai.auth-resolution
title: 认证解析引擎
kind: subsystem
tier: T2
pkg: ai
source:
 - packages/ai/src/auth/resolve.ts
 - packages/ai/src/auth/context.ts
 - packages/ai/test/models-runtime.test.ts
symbols:
 - resolveProviderAuth
 - AuthResult
 - refreshStoredOAuthCredential
related:
 - surface.providers.auth
 - subsys.ai.credential-store
 - ref.ai.auth-types
evidence: explicit
status: verified
updated: b9ab918c62
---

> `subsys.ai.auth-resolution` 是 `pi-ai` 的 provider auth 决策层: 它把 provider 的 auth contract、credential store、`AuthContext` 和 request override 解析成可用于模型请求的 `AuthResult | undefined`；OAuth token 默认在剩余有效期不足五分钟时提前刷新。调用方 `signal` 只取消这次刷新的等锁；refresh 一开始就改用 15s timeout，刷新结果从 `modify` 回调返回。

## 能回答的问题

- `resolveProviderAuth()` 的输入分别控制哪一段认证解析?
- request 级 `apiKey` override 和 credential store 谁优先?
- 已保存 OAuth 凭证在过期前多久刷新，caller 如何要求更长的剩余有效期，失败时是否回退到环境变量?
- 已保存 api-key 凭证如何与 request 级 env override 合并?
- 没有保存凭证时,环境变量、ADC 文件或 AWS profile 这类 ambient auth 从哪里进入?
- 调用方取消请求时，`signal` 停在 OAuth refresh 的哪一步，轮换后的 refresh token 会不会写回 credential store?
- `AuthContext` 在 Node 与 browser-like runtime 中的边界是什么?

## 职责边界

`resolveProviderAuth()` 是认证解析入口,输入包括 provider id/auth contract、`CredentialStore`、`AuthContext` 和可选 `AuthResolutionOverrides`;返回值类型是 `Promise<AuthResult | undefined>` [E: packages/ai/src/auth/resolve.ts:33] [E: packages/ai/src/auth/resolve.ts:34] [E: packages/ai/src/auth/resolve.ts:35] [E: packages/ai/src/auth/resolve.ts:36] [E: packages/ai/src/auth/resolve.ts:37] [E: packages/ai/src/auth/resolve.ts:38]。

本节点只覆盖 auth resolution 的调度和边界: provider-specific api-key 解析在 `apiKey.resolve({ ctx, credential, signal })` 中执行。已保存 OAuth 的刷新由 `refreshStoredOAuthCredential()` 在锁内调用 `oauth.refresh(current, AbortSignal.timeout(...))`，request auth 仍由 `oauth.toAuth(...)` 派生 [E: packages/ai/src/auth/resolve.ts:201] [E: packages/ai/src/auth/resolve.ts:119] [E: packages/ai/src/auth/resolve.ts:140] [E: packages/ai/src/auth/resolve.ts:187]。[ref.ai.auth-types](../../reference/auth-types.md) 应定义 `AuthResult`、credential 和 provider auth 类型的完整字段语义 [I]。

## 关键文件

- `packages/ai/src/auth/resolve.ts`: 定义 `AuthResolutionOverrides`、`ModelsError`、`resolveProviderAuth()`、credential lookup wrapper、api-key wrapper、`refreshStoredOAuthCredential()` 与 `resolveStoredOAuth()` [E: packages/ai/src/auth/resolve.ts:19] [E: packages/ai/src/auth/resolve.ts:5] [E: packages/ai/src/auth/resolve.ts:33] [E: packages/ai/src/auth/resolve.ts:207] [E: packages/ai/src/auth/resolve.ts:193] [E: packages/ai/src/auth/resolve.ts:119] [E: packages/ai/src/auth/resolve.ts:161]。
- `packages/ai/src/auth/context.ts`: 定义默认 `AuthContext`,从 `process.env` 读取非空环境变量,并用 Node `fs.access()` 判断文件存在;运行时没有 Node builtin 或访问失败时 `fileExists()` 返回 `false` [E: packages/ai/src/auth/context.ts:23] [E: packages/ai/src/auth/context.ts:25] [E: packages/ai/src/auth/context.ts:26] [E: packages/ai/src/auth/context.ts:27] [E: packages/ai/src/auth/context.ts:30] [E: packages/ai/src/auth/context.ts:32] [E: packages/ai/src/auth/context.ts:38] [E: packages/ai/src/auth/context.ts:40] [E: packages/ai/src/auth/context.ts:41]。

## 数据模型

`AuthResolutionOverrides` 有 request 级 `apiKey?: string`、`env?: ProviderEnv`、`minOAuthValidityMs?: number` 与 `signal?: AbortSignal`;`env` 会先被叠加到 `AuthContext`,`apiKey` 只在 provider 声明 `auth.apiKey` 时触发 direct api-key resolution，`minOAuthValidityMs` 则向 stored OAuth path 传递 caller 所需的最小剩余有效期。`resolveProviderAuth()` 用 `operationSignal(overrides?.signal)` 得到 operation signal，再 `raceWithAbortSignal` 与 inner `resolveProviderAuthWithSignal(...)` 竞速。[E: packages/ai/src/auth/resolve.ts:19] [E: packages/ai/src/auth/resolve.ts:20] [E: packages/ai/src/auth/resolve.ts:21] [E: packages/ai/src/auth/resolve.ts:23] [E: packages/ai/src/auth/resolve.ts:24] [E: packages/ai/src/auth/resolve.ts:39] [E: packages/ai/src/auth/resolve.ts:40] [E: packages/ai/src/auth/resolve.ts:54] [E: packages/ai/src/auth/resolve.ts:56] [E: packages/ai/src/auth/resolve.ts:79]。

当前 `resolveProviderAuth()` 不接收 model 参数；文字与图片 collection 可以共用该 provider-scoped auth resolver，但 model-specific auth 选择不属于本函数输入。[E: packages/ai/src/auth/resolve.ts:33] [E: packages/ai/src/auth/resolve.ts:34] [E: packages/ai/src/auth/resolve.ts:37]。

`AuthResult` 在本文件中表现为 `resolveProviderAuth()`、`resolveStoredOAuth()` 和 `resolveApiKey()` 的返回类型;OAuth 成功路径构造 `{ auth: await oauth.toAuth(credential), source: "OAuth" }`,api-key 路径直接返回 provider-specific `apiKey.resolve(...)` 的结果 [E: packages/ai/src/auth/resolve.ts:38] [E: packages/ai/src/auth/resolve.ts:168] [E: packages/ai/src/auth/resolve.ts:187] [E: packages/ai/src/auth/resolve.ts:193] [E: packages/ai/src/auth/resolve.ts:199] [E: packages/ai/src/auth/resolve.ts:201]。

`AuthContext` 的默认实现只有两个能力: `env(name)` 读取 trimmed non-empty `process.env[name]`,`fileExists(path)` 动态 import Node `fs/promises` 并支持 `~` 展开到 `os.homedir()` [E: packages/ai/src/auth/context.ts:23] [E: packages/ai/src/auth/context.ts:25] [E: packages/ai/src/auth/context.ts:26] [E: packages/ai/src/auth/context.ts:27] [E: packages/ai/src/auth/context.ts:30] [E: packages/ai/src/auth/context.ts:32] [E: packages/ai/src/auth/context.ts:34] [E: packages/ai/src/auth/context.ts:35] [E: packages/ai/src/auth/context.ts:36]。

## 控制流

1. `resolveProviderAuth@packages/ai/src/auth/resolve.ts:40` 先构造 request auth context: 有 `overrides.env` 时调用 `overlayEnvAuthContext(authContext, overrides.env)`,否则沿用传入的 `authContext` [E: packages/ai/src/auth/resolve.ts:54]。
2. Request-level api-key override 最高优先级: 只要 `overrides.apiKey !== undefined` 且 provider 支持 `auth.apiKey`,入口立即调用 `resolveApiKey(...)`,并把 credential 形状设为 `{ type: "api_key", key: overrides.apiKey, env: overrides.env }` [E: packages/ai/src/auth/resolve.ts:56] [E: packages/ai/src/auth/resolve.ts:64] [E: packages/ai/src/auth/resolve.ts:62] [E: packages/ai/src/auth/resolve.ts:63] [E: packages/ai/src/auth/resolve.ts:64]。
3. 没有 direct api-key override 时,入口通过 `readCredential(credentials, provider.id, signal)` 从 credential store 读取 provider-scoped credential;读取异常被包装成 `ModelsError("auth", "Credential store read failed ...")` [E: packages/ai/src/auth/resolve.ts:70] [E: packages/ai/src/auth/resolve.ts:213] [E: packages/ai/src/auth/resolve.ts:215]。
4. 读到 OAuth credential 且 provider 支持 `auth.oauth` 时,解析进入 `resolveStoredOAuth(credentials, provider.id, provider.auth.oauth, stored, signal, overrides?.minOAuthValidityMs)`;第五参是 `AbortSignal`,这条路径不会把 `AuthContext` 传给 OAuth refresh 或 toAuth [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:72] [E: packages/ai/src/auth/resolve.ts:73] [E: packages/ai/src/auth/resolve.ts:74] [E: packages/ai/src/auth/resolve.ts:78] [E: packages/ai/src/auth/resolve.ts:161] [E: packages/ai/src/auth/resolve.ts:166] [E: packages/ai/src/auth/resolve.ts:187]。
5. 读到 api-key credential 且 provider 支持 `auth.apiKey` 时,解析进入 `resolveApiKey(...)`;若 request 带 `overrides.env`,存储 credential 的 `env` 会与 override env 合并,且 override env 后写入覆盖同名 key [E: packages/ai/src/auth/resolve.ts:82] [E: packages/ai/src/auth/resolve.ts:83]。
6. 读到 credential 但类型与 provider 支持的 auth handler 不匹配时,入口返回 `undefined`;这意味着已保存但不可处理的 credential 不会自动回落到 ambient env [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:72] [E: packages/ai/src/auth/resolve.ts:82] [E: packages/ai/src/auth/resolve.ts:86] [I]。
7. Credential store 没有记录时,入口才尝试 ambient api-key path: provider 支持 `auth.apiKey` 时调用 `resolveApiKey(requestAuthContext, provider.auth.apiKey, provider.id, undefined)`,否则返回 `undefined` [E: packages/ai/src/auth/resolve.ts:90] [E: packages/ai/src/auth/resolve.ts:92]。

## OAuth 刷新与错误语义

`resolveStoredOAuth()` 不再等到 token 已过期才刷新：默认 minimum validity 是五分钟，实际窗口取 `max(5 分钟, minOAuthValidityMs ?? 0)`；`Date.now() + minimumValidityMs >= expires` 即视为即将过期，未命中窗口才直接走 `oauth.toAuth(credential)`。[E: packages/ai/src/auth/resolve.ts:102] [E: packages/ai/src/auth/resolve.ts:161] [E: packages/ai/src/auth/resolve.ts:167] [E: packages/ai/src/auth/resolve.ts:169] [E: packages/ai/src/auth/resolve.ts:170] [E: packages/ai/src/auth/resolve.ts:173] [E: packages/ai/src/auth/resolve.ts:186] [E: packages/ai/src/auth/resolve.ts:187]。

即将过期时，`resolveStoredOAuth()` 调用 `refreshStoredOAuthCredential()`，并把同一个 `signal` 传进去。`credentials.modify` 回调里会再确认 current 仍是 OAuth，且 `needsRefresh`（对这条路径就是同一个 validity window）仍为真；否则返回 `undefined`，表示期间已登出，或别的 process/request 已经刷新过。通过这两次检查之后，回调里唯一的刷新调用才是 `oauth.refresh`。[E: packages/ai/src/auth/resolve.ts:175] [E: packages/ai/src/auth/resolve.ts:132] [E: packages/ai/src/auth/resolve.ts:137] [E: packages/ai/src/auth/resolve.ts:138] [E: packages/ai/src/auth/resolve.ts:140]

调用方 `signal` 只取消等锁。`refreshStoredOAuthCredential()` 另建 `lockWait`：`signal` abort 时执行 `lockWait.abort(signal.reason)`，调用前已经 abort 也会立刻取消等锁；传给 `credentials.modify` 的是 `{ signal: lockWait.signal }`。[E: packages/ai/src/auth/resolve.ts:127] [E: packages/ai/src/auth/resolve.ts:128] [E: packages/ai/src/auth/resolve.ts:129] [E: packages/ai/src/auth/resolve.ts:130] [E: packages/ai/src/auth/resolve.ts:145]

回调开始后先卸掉这个 abort 监听，再 `signal.throwIfAborted()`。此时若调用方已经取消，则不会调用 `oauth.refresh`。refresh 一旦开始就忽略调用方 `signal`：`oauth.refresh` 只接收 `AbortSignal.timeout(DEFAULT_OAUTH_REFRESH_TIMEOUT_MS)`，超时为 15s。回调把 `oauth.refresh` 的返回值交回 `modify`；`post` 仍是 OAuth credential 时，函数把这份 credential 返回给 `resolveStoredOAuth()`。[E: packages/ai/src/auth/resolve.ts:135] [E: packages/ai/src/auth/resolve.ts:136] [E: packages/ai/src/auth/resolve.ts:140] [E: packages/ai/src/auth/resolve.ts:103] [E: packages/ai/src/auth/resolve.ts:154]

函数注释写明原因：refresh 一开始，provider 可能已经轮换 refresh token，所以这次 refresh 和它的持久化都忽略 `signal`，只用 timeout 封顶；否则被取消的调用方会丢掉唯一有效的 refresh token。需要在取消后马上返回的调用方，应自己把该 promise 与 `signal` 竞速。[I]

`resolveProviderAuth()` 用 `operationSignal(overrides?.signal)` 得到 signal，再 `raceWithAbortSignal` 与内层解析竞速；已开始的 `oauth.refresh` 使用的是 timeout signal。[E: packages/ai/src/auth/resolve.ts:39] [E: packages/ai/src/auth/resolve.ts:40] [E: packages/ai/src/auth/resolve.ts:140]

`packages/ai/test/models-runtime.test.ts` 在 provider `refresh` 回调里 abort 请求：`getAuth` 以 `AbortError` 拒绝，credential store 随后仍读到 `refresh: "new-refresh"`。[E: packages/ai/test/models-runtime.test.ts:781] [E: packages/ai/test/models-runtime.test.ts:798] [E: packages/ai/test/models-runtime.test.ts:806] [E: packages/ai/test/models-runtime.test.ts:808] 测试注释把同一次失败称为 `refresh_token_invalidated`。这个错误名不在 `refreshStoredOAuthCredential` 里。[I]

OAuth refresh 抛错会被包装成 `ModelsError("oauth", "OAuth refresh failed ...")`。`credentials.modify` 抛出的其它异常若是 `ModelsError` 会原样再抛；否则先 `signal.throwIfAborted()`，等锁被取消时 abort 直接抛出，其余情况才包成 `ModelsError("auth", "Credential store modify failed ...")`。[E: packages/ai/src/auth/resolve.ts:141] [E: packages/ai/src/auth/resolve.ts:142] [E: packages/ai/src/auth/resolve.ts:148] [E: packages/ai/src/auth/resolve.ts:149] [E: packages/ai/src/auth/resolve.ts:150]

`refreshStoredOAuthCredential()` 在 post 不是 OAuth credential 时返回 `undefined`，`resolveStoredOAuth()` 因此返回 `undefined`；刷新成功后把 post 作为新 credential 传入 `oauth.toAuth(...)`。[E: packages/ai/src/auth/resolve.ts:154] [E: packages/ai/src/auth/resolve.ts:176] [E: packages/ai/src/auth/resolve.ts:177] [E: packages/ai/src/auth/resolve.ts:187]

默认五分钟窗口只触发提前刷新，不要求 provider 返回的新 token 一定还有五分钟；但 caller 显式传入 `minOAuthValidityMs` 时，刷新后若 token 仍落在 `expiresSoon` 使用的 `max(5 分钟, minOAuthValidityMs)` 窗口，resolver 会抛 `ModelsError("oauth", "OAuth refresh returned a token that expires too soon ...")`。[E: packages/ai/src/auth/resolve.ts:169] [E: packages/ai/src/auth/resolve.ts:181] [E: packages/ai/src/auth/resolve.ts:182]

`oauth.toAuth(...)` 抛错会被包装成 `ModelsError("oauth", "OAuth auth derivation failed ...")`,并且该错误路径不再尝试 ambient env 或 api-key fallback [E: packages/ai/src/auth/resolve.ts:186] [E: packages/ai/src/auth/resolve.ts:187] [E: packages/ai/src/auth/resolve.ts:188] [E: packages/ai/src/auth/resolve.ts:189] [I]。

## Env、api-key 与 AuthContext 边界

`overlayEnvAuthContext()` 只覆盖 `env(name)`: 它先读 `overrides.env[name]`,该值 falsy 时才调用 base `authContext.env(name)`;`fileExists(path)` 始终委托给 base `authContext.fileExists(path)` [E: packages/ai/src/auth/resolve.ts:95] [E: packages/ai/src/auth/resolve.ts:97] [E: packages/ai/src/auth/resolve.ts:98]。

默认 `env(name)` 只返回非空字符串: `process.env` 不存在、变量不存在、变量不是字符串或 trim 后为空时都会返回 `undefined` [E: packages/ai/src/auth/context.ts:14] [E: packages/ai/src/auth/context.ts:15] [E: packages/ai/src/auth/context.ts:16] [E: packages/ai/src/auth/context.ts:25] [E: packages/ai/src/auth/context.ts:26] [E: packages/ai/src/auth/context.ts:27]。

默认 `fileExists(path)` 在 Node 中动态导入 `node:fs/promises`;以 `~` 开头的 path 会动态导入 `node:os` 并拼接 `homedir()`,任何 import、homedir、access 或权限错误都会落入 catch 并返回 `false` [E: packages/ai/src/auth/context.ts:12] [E: packages/ai/src/auth/context.ts:30] [E: packages/ai/src/auth/context.ts:32] [E: packages/ai/src/auth/context.ts:34] [E: packages/ai/src/auth/context.ts:35] [E: packages/ai/src/auth/context.ts:36] [E: packages/ai/src/auth/context.ts:38] [E: packages/ai/src/auth/context.ts:40] [E: packages/ai/src/auth/context.ts:41]。

api-key provider 的具体环境变量、文件探测或 ambient credential 判断不在 `resolveProviderAuth()` 中硬编码;该入口只把 `{ ctx: authContext, credential, signal }` 传给 provider 的 `apiKey.resolve(...)` [E: packages/ai/src/auth/resolve.ts:193] [E: packages/ai/src/auth/resolve.ts:201] [I]。

## 设计动机与权衡

Stored credential owns the provider: `resolveProviderAuth()` 只有在 credential store 没有记录时才走 ambient api-key path;读到不匹配的 credential、OAuth refresh 失败或 OAuth auth derivation 失败都不会静默回退到 env [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:86] [E: packages/ai/src/auth/resolve.ts:90] [E: packages/ai/src/auth/resolve.ts:142] [E: packages/ai/src/auth/resolve.ts:189] [I]。

OAuth refresh 使用 `CredentialStore.modify(...)` 包住二次检查和 refresh;本节点不能证明具体锁实现,只能证明 resolver 把并发控制所需的 read-modify-write 边界交给 `modify()` [E: packages/ai/src/auth/resolve.ts:132] [E: packages/ai/src/auth/resolve.ts:137] [E: packages/ai/src/auth/resolve.ts:138] [E: packages/ai/src/auth/resolve.ts:140] [I]。

`AuthContext` 把 ambient auth 探测限制成 `env` 和 `fileExists` 两个抽象能力;这让 provider api-key resolver 可以在 Node 与 browser-like runtime 中复用同一接口,同时默认 browser-like runtime 会因为 Node builtin import 失败而把文件存在性视为 `false` [E: packages/ai/src/auth/context.ts:12] [E: packages/ai/src/auth/context.ts:23] [E: packages/ai/src/auth/context.ts:25] [E: packages/ai/src/auth/context.ts:30] [E: packages/ai/src/auth/context.ts:40] [E: packages/ai/src/auth/context.ts:41] [I]。

## Gotcha

- `overrides.apiKey` 即使是空字符串也会触发 direct api-key resolution,因为判断条件是 `overrides.apiKey !== undefined`;空值是否被接受由 provider 的 `apiKey.resolve(...)` 决定 [E: packages/ai/src/auth/resolve.ts:56] [E: packages/ai/src/auth/resolve.ts:63] [E: packages/ai/src/auth/resolve.ts:201] [I]。
- `overrides.env` 里的空字符串不会遮蔽 base env,因为 overlay 使用 `env[name] || await base.env(name)` 而不是 nullish coalescing [E: packages/ai/src/auth/resolve.ts:97] [I]。
- 保存的 api-key credential 合并 request env 时用 object spread,所以同名 env key 由 request override 覆盖 stored credential env [E: packages/ai/src/auth/resolve.ts:83] [I]。
- OAuth path 不接收 `AuthContext`;如果某个 OAuth provider 的 `toAuth()` 需要额外 ambient state,本解析器源码没有把 `ctx` 传进去 [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:161] [E: packages/ai/src/auth/resolve.ts:164] [E: packages/ai/src/auth/resolve.ts:187] [I]。
- 调用方 `signal` 只 abort 等锁用的 `lockWait`。回调入口若发现 `signal` 已 abort，会在调用 `oauth.refresh` 之前 `throwIfAborted`。refresh 开始后只用 15s `AbortSignal.timeout`，`oauth.refresh` 的返回值从 `modify` 回调返回。[E: packages/ai/src/auth/resolve.ts:128] [E: packages/ai/src/auth/resolve.ts:135] [E: packages/ai/src/auth/resolve.ts:136] [E: packages/ai/src/auth/resolve.ts:140] [E: packages/ai/src/auth/resolve.ts:103]
- Credential store read failure、api-key resolver failure、OAuth refresh failure 和 OAuth auth derivation failure 都会被包装成 `ModelsError`,但 code 分别可能是 `"auth"` 或 `"oauth"` [E: packages/ai/src/auth/resolve.ts:142] [E: packages/ai/src/auth/resolve.ts:189] [E: packages/ai/src/auth/resolve.ts:203] [E: packages/ai/src/auth/resolve.ts:215]。

## 跨包边界

[surface.providers.auth](../../surface/providers/auth.md) 应说明登录、OAuth/api-key 选择和用户可见认证入口;本节点只说明 provider auth contract 被运行时解析成 request auth 的顺序和失败语义 [I]。

[subsys.ai.credential-store](credential-store.md) 应说明 `CredentialStore.read()` 与 `CredentialStore.modify()` 的持久化/并发语义;本节点只依赖这两个方法的调用边界和 resolver 侧错误包装 [E: packages/ai/src/auth/resolve.ts:132] [E: packages/ai/src/auth/resolve.ts:213] [E: packages/ai/src/auth/resolve.ts:150] [E: packages/ai/src/auth/resolve.ts:215] [I]。

[ref.ai.auth-types](../../reference/auth-types.md) 应是 `AuthResult`、`ProviderAuth`、`ApiKeyAuth`、`OAuthAuth` 和 credential shapes 的类型目录;本节点只覆盖 `resolve.ts` 中实际执行的控制流 [E: packages/ai/src/auth/resolve.ts:7] [E: packages/ai/src/auth/resolve.ts:8] [E: packages/ai/src/auth/resolve.ts:11] [E: packages/ai/src/auth/resolve.ts:14] [E: packages/ai/src/auth/resolve.ts:16] [I]。

## Sources

- packages/ai/src/auth/resolve.ts
- packages/ai/src/auth/context.ts
- packages/ai/test/models-runtime.test.ts

## 相关

- [surface.providers.auth](../../surface/providers/auth.md): 认证与登录的用户可见入口。
- [subsys.ai.credential-store](credential-store.md): credential store 的读写、modify 和持久化边界。
- [ref.ai.auth-types](../../reference/auth-types.md): auth/credential/provider auth 类型目录。
