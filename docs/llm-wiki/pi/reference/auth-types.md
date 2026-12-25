---
id: ref.ai.auth-types
title: 认证与凭证类型
kind: reference
tier: T3
pkg: ai
source:
  - packages/ai/src/auth/types.ts
symbols:
  - ModelAuth
  - ApiKeyCredential
  - OAuthCredentials
  - OAuthCredential
  - Credential
  - CredentialStore
  - AuthContext
  - AuthResult
  - AuthPrompt
  - AuthEvent
  - AuthInfoLink
  - AuthRedirectAccepts
  - AuthRedirectRequest
  - AuthRedirect
  - AuthInteraction
  - ProviderAuthInteraction
  - CredentialInfo
  - AuthOperationOptions
  - AuthCheck
  - AuthType
  - LoginOptions
  - ApiKeyAuth
  - OAuthAuth
  - ProviderAuth
related:
  - subsys.ai.auth-resolution
  - subsys.ai.credential-store
  - ref.ai.core-types
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.ai.auth-types` 是 `packages/ai/src/auth/types.ts` 中 auth、credential、redirect catching、login options 与 credential store 全部导出类型的字段目录。

## 能回答的问题

- `ModelAuth`、`AuthResult` 与持久化 `Credential` 的边界是什么?
- api-key credential 与 OAuth credential 在类型层如何区分?
- `CredentialStore` 最小实现需要哪些方法签名?
- `AuthRedirectAccepts` / `AuthRedirectRequest` / `AuthRedirect` / `AuthInteraction.catchRedirect` 如何让宿主接管 OAuth 浏览器回调?
- `LoginOptions`、`AuthPrompt.default`、`OAuthAuth.signedInLabel` 与 `AuthEvent` device_code 字段各表达什么?

## 类型目录

| 类型/接口名 | 字段/签名 | 语义 | 使用边界 | 源码证据 |
| --- | --- | --- | --- | --- |
| `ModelAuth` | `apiKey?: string`; `headers?: ProviderHeaders`; `baseUrl?: string` | 单次 model request auth material，仅含 api key、headers、base URL 三类字段 | 用作 `AuthResult.auth` 和 `OAuthAuth.toAuth()` 返回形状；持久化 credential 不直接等同于 request auth | [E: packages/ai/src/auth/types.ts:7] [E: packages/ai/src/auth/types.ts:8] [E: packages/ai/src/auth/types.ts:9] [E: packages/ai/src/auth/types.ts:10] |
| `ApiKeyCredential` | `type: "api_key"`; `key?: string`; `env?: ProviderEnv` | 存储的 api-key credential，可只保存 provider-scoped `env`（如 Cloudflare account/gateway id）而省略 `key` | 作为 `Credential` union 成员写入 store | [E: packages/ai/src/auth/types.ts:17] [E: packages/ai/src/auth/types.ts:18] [E: packages/ai/src/auth/types.ts:19] [E: packages/ai/src/auth/types.ts:20] |
| `OAuthCredentials` | `refresh: string`; `access: string`; `expires: number`; `[key: string]: unknown` | 扩展兼容流程返回的 OAuth token 数据 | 被 `OAuthCredential` 继承 | [E: packages/ai/src/auth/types.ts:24] [E: packages/ai/src/auth/types.ts:25] [E: packages/ai/src/auth/types.ts:26] [E: packages/ai/src/auth/types.ts:27] |
| `OAuthCredential` | `extends OAuthCredentials`; `type: "oauth"` | 存储的 canonical OAuth credential | 作为 `Credential` union 成员写入 store | [E: packages/ai/src/auth/types.ts:32] [E: packages/ai/src/auth/types.ts:33] |
| `Credential` | `ApiKeyCredential \| OAuthCredential` | `auth.json` 与 `CredentialStore` 中每个 provider 存一条的带 tag credential union | handler 选择由 `resolveProviderAuth` 执行 | [E: packages/ai/src/auth/types.ts:37] |
| `CredentialInfo` | `providerId: string`; `type: Credential["type"]` | 非密钥的 credential 元数据，供 list/status 枚举 | `CredentialStore.list()` 返回元素 | [E: packages/ai/src/auth/types.ts:40] [E: packages/ai/src/auth/types.ts:41] [E: packages/ai/src/auth/types.ts:42] |
| `AuthOperationOptions` | `signal?: AbortSignal` | 公开 auth/credential 操作的可选取消信号 | `CredentialStore` 四个方法均接受 | [E: packages/ai/src/auth/types.ts:46] [E: packages/ai/src/auth/types.ts:47] |
| `CredentialStore` | `read(providerId, options?)`; `list(options?)`; `modify(providerId, fn, options?)`; `delete(providerId, options?)` | 串行化 credential 存储契约；`modify` 是唯一写路径，并发与跨进程锁内运行 OAuth refresh | `list` 不得执行 `!command` 解析密钥 | [E: packages/ai/src/auth/types.ts:65] [E: packages/ai/src/auth/types.ts:70] [E: packages/ai/src/auth/types.ts:76] [E: packages/ai/src/auth/types.ts:86] [E: packages/ai/src/auth/types.ts:93] |
| `AuthContext` | `env(name: string): Promise<string \| undefined>`; `fileExists(path: string): Promise<boolean>` | 可注入的环境读取与文件存在性检查 host 抽象（浏览器 `fileExists` 恒 false） | 传给 `ApiKeyAuth.check()` 与 `resolve()` | [E: packages/ai/src/auth/types.ts:97] [E: packages/ai/src/auth/types.ts:98] [E: packages/ai/src/auth/types.ts:100] |
| `AuthResult` | `auth: ModelAuth`; `env?: ProviderEnv`; `source?: string` | 单次解析结果：必填 `auth`，可选 provider-scoped `env` 与展示标签 `source` | `Models.getAuth()` 返回值 | [E: packages/ai/src/auth/types.ts:104] [E: packages/ai/src/auth/types.ts:105] [E: packages/ai/src/auth/types.ts:107] [E: packages/ai/src/auth/types.ts:109] |
| `AuthCheck` | `source?: string`; `type: "api_key" \| "oauth"` | 无副作用可用性检查结果 | `ApiKeyAuth.check()` 与 `Models.checkAuth()` 返回 | [E: packages/ai/src/auth/types.ts:112] [E: packages/ai/src/auth/types.ts:113] [E: packages/ai/src/auth/types.ts:114] |
| `AuthType` | `"api_key" \| "oauth"` | 登录方法区分字面量 | `Models.login()` 参数 | [E: packages/ai/src/auth/types.ts:117] |
| `AuthPrompt` | `{ signal?: AbortSignal } & (text \| secret \| select \| manual_code)`；`select` 新增可选 `default?: string` | 登录提示 union；`select.default` 声明宿主可默认选中或免问的 option id（如浏览器登录优先于 headless） | `AuthInteraction.prompt()` 参数 | [E: packages/ai/src/auth/types.ts:125] [E: packages/ai/src/auth/types.ts:126] [E: packages/ai/src/auth/types.ts:127] [E: packages/ai/src/auth/types.ts:128] [E: packages/ai/src/auth/types.ts:136] [E: packages/ai/src/auth/types.ts:138] |
| `AuthInfoLink` | `url: string`; `label?: string` | `AuthEvent` 的 `info` 成员可附带的链接 | `AuthEvent.info.links?` | [E: packages/ai/src/auth/types.ts:141] [E: packages/ai/src/auth/types.ts:142] [E: packages/ai/src/auth/types.ts:143] |
| `AuthEvent` | `info`、`auth_url`、`device_code`（含 `verificationUriComplete?`、`openBrowserOnConfirm?`、`copyCodeOnConfirm?`）、`progress` | 登录流程发往 UI 的通知事件 union；`openBrowserOnConfirm`/`copyCodeOnConfirm` 默认 true | `AuthInteraction.notify()` 参数 | [E: packages/ai/src/auth/types.ts:146] [E: packages/ai/src/auth/types.ts:147] [E: packages/ai/src/auth/types.ts:148] [E: packages/ai/src/auth/types.ts:152] [E: packages/ai/src/auth/types.ts:154] [E: packages/ai/src/auth/types.ts:156] [E: packages/ai/src/auth/types.ts:160] |
| `AuthRedirectAccepts` | `{ type: "exact"; uri }` \| `{ type: "loopback"; path? }` \| `{ type: "any" }` | 声明 OAuth 登录流接受的浏览器 redirect 地址约束 | `AuthRedirectRequest.accepts` | [E: packages/ai/src/auth/types.ts:165] |
| `AuthRedirectRequest` | `accepts: AuthRedirectAccepts`; `state?: string`; `signal: AbortSignal` | 登录流请求宿主代为捕获浏览器 redirect（例如 Web 服务场景） | `AuthInteraction.catchRedirect()` 参数 | [E: packages/ai/src/auth/types.ts:174] |
| `AuthRedirect` | `uri: string`; `wait(): Promise<string>` | 宿主接管 redirect 后的句柄；`uri` 填入 authorize 请求，`wait()` 返回完整回调 URL | `AuthInteraction.catchRedirect()` 返回 `Promise<AuthRedirect \| undefined>` | [E: packages/ai/src/auth/types.ts:189] |
| `AuthInteraction` | `signal?: AbortSignal`; `prompt()`; `notify()`; `catchRedirect?(request)` | 登录交互回调；`catchRedirect` 可选，返回 `undefined` 时登录流回退到自带 loopback listener | `Models.login()` 参数 | [E: packages/ai/src/auth/types.ts:206] [E: packages/ai/src/auth/types.ts:217] |
| `ProviderAuthInteraction` | `AuthInteraction & { signal: AbortSignal }` | 传给 provider login 实现的规范化 interaction，`signal` 必填 | `ApiKeyAuth.login?` 与 `OAuthAuth.login` 参数 | [E: packages/ai/src/auth/types.ts:221] |
| `ApiKeyAuth` | `name`; `login?`; `check?`; `resolve({ ctx, credential?, signal })` | API-key auth 契约；`resolve` 返回 `undefined` 表示未配置，`login` 缺席表示 ambient-only | `ProviderAuth.apiKey` | [E: packages/ai/src/auth/types.ts:227] [E: packages/ai/src/auth/types.ts:232] [E: packages/ai/src/auth/types.ts:239] [E: packages/ai/src/auth/types.ts:251] |
| `LoginOptions` | `getDeviceId?: () => string`; `agentName?: string` | 宿主传给 `Models.login()` 的安装标识与代理名称（如 OpenAI ChatGPT / Codex 登录） | `OAuthAuth.login(interaction, options?)` 第二参数 | [E: packages/ai/src/auth/types.ts:259] |
| `OAuthAuth` | `name`; `isSubscription?`; `loginLabel?`; `signedInLabel?`; `login(interaction, options?)`; `refresh(credential, signal)`; `toAuth(credential)` | OAuth auth 契约；新增 `signedInLabel` 自定义登录成功提示（如 `"Google AI Ultra plan connected"`） | `ProviderAuth.oauth` | [E: packages/ai/src/auth/types.ts:278] [E: packages/ai/src/auth/types.ts:289] [E: packages/ai/src/auth/types.ts:297] [E: packages/ai/src/auth/types.ts:304] |
| `ProviderAuth` | `apiKey?: ApiKeyAuth`; `oauth?: OAuthAuth` | provider 级认证声明；运行时约定至少提供其一 | `Provider.auth` 字段类型 | [E: packages/ai/src/auth/types.ts:312] [E: packages/ai/src/auth/types.ts:313] [E: packages/ai/src/auth/types.ts:314] |

## 边界速记

`Credential` 是 store 持久化的 provider-scoped credential；`ModelAuth` 是单次请求交给 model API 的材料；`AuthResult` 包装 `auth`、可选 `env` 与 `source` [E: packages/ai/src/auth/types.ts:7] [E: packages/ai/src/auth/types.ts:37] [E: packages/ai/src/auth/types.ts:104] [I]。请求身份标识（`ClientIdentity`）不属于 auth 类型，而是在 `packages/ai/src/utils/identity.ts` 定义并通过 `ProviderRequestOptions.identity` 传递，详见 [ref.ai.core-types](core-types.md)。

`AuthInteraction`、`AuthPrompt`、`AuthEvent`、`AuthRedirect*` 与 `LoginOptions` 只定义登录流与宿主之间的契约；具体 PKCE、device-code 轮询、loopback server 和 DPoP 证明在 `packages/ai/src/auth/oauth/` 实现 [E: packages/ai/src/auth/types.ts:125] [E: packages/ai/src/auth/types.ts:146] [E: packages/ai/src/auth/types.ts:174] [E: packages/ai/src/auth/types.ts:206] [E: packages/ai/src/auth/types.ts:259] [I]。

## Sources

- packages/ai/src/auth/types.ts

## 相关

- [subsys.ai.auth-resolution](../subsystems/ai/auth-resolution.md): provider auth metadata、ambient context、stored credential 与 request override 如何解析成 `AuthResult`。
- [subsys.ai.credential-store](../subsystems/ai/credential-store.md): `CredentialStore` 契约与默认 store 实现的读写/并发边界。
- [ref.ai.core-types](core-types.md): `ProviderRequestOptions.identity`、`ClientIdentity`、`Usage`、`Model` 与 `compat` 类型目录。
