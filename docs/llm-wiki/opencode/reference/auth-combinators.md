---
id: ref.auth-combinators
title: 鉴权组合子与 Credential/Integration/Connection/Identity Schema
kind: reference
tier: T3
v: v2
source:
  - packages/ai/src/auth-source.ts
  - packages/ai/src/route/auth.ts
  - packages/ai/src/route/credential.ts
  - packages/ai/src/route/endpoint.ts
  - packages/ai/src/route/client.ts
  - packages/schema/src/credential.ts
  - packages/schema/src/credential-legacy.ts
  - packages/schema/src/integration-id.ts
  - packages/schema/src/integration.ts
  - packages/schema/src/connection.ts
  - packages/schema/src/config/identity.ts
symbols:
  - AuthSource
  - Auth.Definition
  - Auth.Credential
  - Auth.ApiKey
  - Auth.fromAuthentication
  - Auth.needsBody
  - Credential.Value
  - Integration.Method
  - Connection.Info
  - ConfigIdentity.Info
related:
  - model-layer.auth
  - model-layer.credential-v2
  - provider.auth-accounts
  - integrations.integration-v2
  - ref.id-prefixes
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 在 `@opencode/ai` 中通过 `packages/ai/src/auth-source.ts` 与 `packages/ai/src/route/{auth,credential}.ts` 定义无状态凭据源与可组合 HTTP 鉴权管线（`bearer` / `header` / `apiKey` / `custom` / `andThen` / `orElse`），并在 `@opencode/schema` 中用 `Credential`、`Integration`、`Connection` 与 `ConfigIdentity` 统一描述持久凭据、登录方式与运行时连接状态。

## 能回答的问题

- `AuthSource` 有哪 4 种形态，自定义签名 handler 如何避免泄露进公共类型？
- `Auth.Credential` 与 `Auth.Definition` 组合子如何链接回退、头部渲染和请求体感知（`needsBody`）？
- `route/credential.ts` 如何将模型级 `AuthSource`、单次请求 `apiKey` 与 API 自身 `Auth.Authentication` 解析为实际请求鉴权？
- `Credential.Value`、`Integration.Method`、`Connection.Info`、`ConfigIdentity.Info` 各自支持哪些变体？

## 1. `AuthSource`（`packages/ai/src/auth-source.ts`）

> 在 `b1bb6ba41f` 快照中，`auth-source` 是单文件 `packages/ai/src/auth-source.ts` 而非目录。

```ts
export type AuthSource =
  | { readonly type: "env"; readonly vars: ReadonlyArray<string> }
  | { readonly type: "key"; readonly key: Secret }
  | { readonly type: "none" }
  | { readonly type: "custom" }
```
[E: packages/ai/src/auth-source.ts:12]

- 私有 `Symbol("opencode.ai.auth")` 将自定义签名/OAuth/SigV4 handler 藏在 `{ type: "custom", [HANDLER] }` 中，保持 `AuthSource` 在公共类型层为纯数据 [E: packages/ai/src/auth-source.ts:5] [E: packages/ai/src/auth-source.ts:19]。
- `handlerOf(source)` 提取自定义 handler；`sourceOf(auth)` 将 API 自身的 `Auth.Authentication | undefined` 转换为 `{ type: "none" }`、`{ type: "env", vars }` 或 `custom(auth)` [E: packages/ai/src/auth-source.ts:25] [E: packages/ai/src/auth-source.ts:31]。

## 2. `Auth` 组合子（`packages/ai/src/route/auth.ts`）

### 核心类型与错误

- `MissingCredentialError`（`_tag: "MissingCredentialError"`）与 `Config.ConfigError` 构成 `CredentialError`，再并上 `AIError` 构成 `AuthError` [E: packages/ai/src/route/auth.ts:6] [E: packages/ai/src/route/auth.ts:17]。
- `AuthInput`：`{ request: { http? }, method, url, body, headers }` [E: packages/ai/src/route/auth.ts:20]。
- `Credential` 接口：`.load`、`.orElse(that)`（仅捕获 `MissingCredentialError`）、`.bearer()`、`.header(name)`、`.pipe(f)` [E: packages/ai/src/route/auth.ts:28] [E: packages/ai/src/route/auth.ts:47]。
- `Definition` 接口：`.apply(input)`、`.withKey?`、`.andThen(that)`（顺序叠加 header）、`.orElse(that)`（仅捕获 `MissingCredentialError`）、`.pipe(f)` [E: packages/ai/src/route/auth.ts:36] [E: packages/ai/src/route/auth.ts:68]。
- `bodyless = new WeakSet<Definition>()` fail-closed 追踪无需读取 `AuthInput.body` 的内置定义；`needsBody(def)` 对 `Auth.custom`、外部对象或浅拷贝均返回 `true`（如 SigV4 需序列化请求体签名） [E: packages/ai/src/route/auth.ts:57] [E: packages/ai/src/route/auth.ts:92]。

### 构造函数目录

| 函数 | 签名摘要 | 行为 | 源码 |
|---|---|---|---|
| `optional(key, source?)` | `(ApiKeyInput \| undefined, string?) => Credential` | 空串与 JSON 脱敏占位符 `<redacted>` 均失败为 `MissingCredentialError` | [E: packages/ai/src/route/auth.ts:112] |
| `config(name)` | `(string) => Credential` | 每次请求时通过 `Config.option(Config.String(name))` 动态读取环境变量 | [E: packages/ai/src/route/auth.ts:115] |
| `effect(load)` | `(Effect<Secret, CredentialError>) => Credential` | 将任意 Effect 包装为凭据源 | [E: packages/ai/src/route/auth.ts:124] |
| `none` | `Definition` | 透传 `headers`（`ignoresBody = true`） | [E: packages/ai/src/route/auth.ts:126] |
| `remove(name)` | `(string) => Definition` | 删除指定 header（`ignoresBody = true`） | [E: packages/ai/src/route/auth.ts:128] |
| `custom(apply)` | `((AuthInput) => Effect<Headers, AIError>) => Definition` | 自定义签名/OAuth 注入；`needsBody` 为 `true` | [E: packages/ai/src/route/auth.ts:131] |
| `withKey(def, override)` | `(Definition, (Credential) => Definition) => Definition` | 附加调用方覆盖 key 时的重渲染钩子 | [E: packages/ai/src/route/auth.ts:133] |
| `fromCredential(source, render)` | `(Credential, (string) => Headers.Input) => Definition` | 加载秘密后合并渲染出的 header（`ignoresBody = true`） | [E: packages/ai/src/route/auth.ts:94] |
| `bearer(source)` | `(ApiKeyInput \| Credential) => Definition` | 生成 `authorization: Bearer <secret>` | [E: packages/ai/src/route/auth.ts:139] |
| `header(name, source?)` | 柯里化或双参 | 生成 `<name>: <secret>` | [E: packages/ai/src/route/auth.ts:144] |
| `apiKey(env, options?)` | `(string \| string[], { header?, prefix?, authToken? }) => ApiKey` | 纯数据描述符；默认 `header: "authorization"`、`prefix: "Bearer "`（非 authorization 默认空前缀） | [E: packages/ai/src/route/auth.ts:167] |
| `apiKeyCredential(env, key?)` | `(string[], ApiKeyInput?) => Credential` | 显式 `key` 优先，其次按序 `orElse(config(name))` | [E: packages/ai/src/route/auth.ts:187] |
| `fromApiKey(format, credential)` | `(ApiKey, Credential) => Definition` | 按 `format.header`/`format.prefix` 渲染 | [E: packages/ai/src/route/auth.ts:191] |
| `fromAuthentication(auth, key?)` | `(Authentication \| undefined, ApiKeyInput \| false) => Definition` | `key === false` 时发送无凭据（保留 `withKey`） | [E: packages/ai/src/route/auth.ts:198] |
| `toAIError` / `toEffect` | 错误归一化 | 将 `MissingCredentialError` 与 `ConfigError` 统一转为 `AIError.Authentication` | [E: packages/ai/src/route/auth.ts:206] [E: packages/ai/src/route/auth.ts:213] |

### 运行时解析（`packages/ai/src/route/credential.ts`）

- `resolve(api, source, key?)`：优先用调用方 `key`，再退回 `source`（`key` 或 `env`）；若 `api` 为自定义定义且带 `withKey` 则委托 `api.withKey(credential)`，否则使用 `fromApiKey`（API 未声明 auth 时默认为 `Authorization: Bearer`）；`source.type === "custom"` 时取出 `handlerOf(source)` [E: packages/ai/src/route/credential.ts:18]。
- `resolveApiKey(source, key?)`：只返回明文 key 或 `undefined`（`env` 缺失时返回 `undefined` 而非报错；`custom`/`none` 返回 `undefined`） [E: packages/ai/src/route/credential.ts:33]。

### 端点拼装（`packages/ai/src/route/endpoint.ts`）

`route/endpoint.ts` 提供 `Endpoint.path`、`Endpoint.resolve`、`Endpoint.trimBaseUrl`、`Endpoint.join`、`Endpoint.applyQuery`、`Endpoint.render` 与 `Endpoint.parse`，配合 `route/auth.ts` 完成签名 URL 与查询参数渲染 [E: packages/ai/src/route/endpoint.ts:37] [E: packages/ai/src/route/endpoint.ts:91]。

## 3. `@opencode/schema` 鉴权与身份模型

### `Credential`（`packages/schema/src/credential.ts` 与 `credential-legacy.ts`）

- `Credential.ID`：branded `"Credential.ID"`，生成前缀 `cred_` + `ascending()` [E: packages/schema/src/credential.ts:10]。
- `Credential.Event`：ephemeral `credential.updated` 与 `credential.switched` [E: packages/schema/src/credential.ts:26]。
- `Credential.Value`（tagged union on `type`） [E: packages/schema/src/credential.ts:57]：
  - `oauth` (`Credential.OAuth`): `methodID`, `refresh`, `access`, `expires`, `metadata?` [E: packages/schema/src/credential.ts:33]
  - `key` (`Credential.Key`): `key`, `metadata?` [E: packages/schema/src/credential.ts:43]
  - `external` (`Credential.External`): `methodID`, `metadata?`（秘密与续期由外部系统管理） [E: packages/schema/src/credential.ts:51]
- `Credential.Entry`（`id`, `integrationID`, `label`, `active`, `value`）与 `Credential.CreateInput` [E: packages/schema/src/credential.ts:63] [E: packages/schema/src/credential.ts:72]。
- `CredentialLegacy` 仅保留旧版 `Key` 形状兼容解码 [E: packages/schema/src/credential-legacy.ts:26]。

### `Integration`（`packages/schema/src/integration-id.ts` 与 `integration.ts`）

- `IntegrationID` / `IntegrationMethodID`：无前缀 branded string [E: packages/schema/src/integration-id.ts:3] [E: packages/schema/src/integration-id.ts:9]。
- `Integration.AttemptID`：生成前缀 `con_` + `ascending()` [E: packages/schema/src/integration.ts:91]。
- `Integration.Method`（5 种 `type`） [E: packages/schema/src/integration.ts:56]：
  - `oauth` (`id`, `label`, `form?`) [E: packages/schema/src/integration.ts:19]
  - `command` (`id`, `label`, `command: string[]`) [E: packages/schema/src/integration.ts:27]
  - `key` (`label?`, `form?`) [E: packages/schema/src/integration.ts:35]
  - `external` (`id`, `label`, `form?`) [E: packages/schema/src/integration.ts:43]
  - `env` (`names: string[]`) [E: packages/schema/src/integration.ts:51]
- `Integration.Attempt`（`mode: "auto" | "code"`, `paste?: true`, `notice?`）与 `AttemptStatus`（`pending | complete | failed | expired`）及 `CommandAttempt`/`CommandAttemptStatus` [E: packages/schema/src/integration.ts:103] [E: packages/schema/src/integration.ts:115] [E: packages/schema/src/integration.ts:131]。

### `Connection`（`packages/schema/src/connection.ts`）

- `Connection.Status`：`{ status: "needs_auth", message, url? }` [E: packages/schema/src/connection.ts:12]。
- `Connection.Info`（tagged union on `type`） [E: packages/schema/src/connection.ts:43]：
  - `credential` (`Connection.CredentialInfo`): `id`, `label`, `method: "key" | "oauth" | "external"`, `status?`, `experimental.identity?` [E: packages/schema/src/connection.ts:19]
  - `env` (`Connection.EnvInfo`): `name`, `status?` [E: packages/schema/src/connection.ts:37]

### `ConfigIdentity`（`packages/schema/src/config/identity.ts`）

配置键 `identities` 的企业 SSO 声明（无顶层 `identity*.ts`，实际位于 `config/identity.ts`）：

- `ConfigIdentity.Token`：`"access" | "id"`（默认 `"access"`） [E: packages/schema/src/config/identity.ts:6]。
- `ConfigIdentity.Info`（tagged union on `type`） [E: packages/schema/src/config/identity.ts:49]：
  - `oidc`：`name`, `issuer`, `client_id`, `client_secret?`, `scope?`, `token?`, `callback_port?`, `redirect_uri?` [E: packages/schema/src/config/identity.ts:13]
  - `command`：`name`, `command: string[]`（输出裸 token 或 `{ token, expires_at? }` JSON） [E: packages/schema/src/config/identity.ts:40]

## Sources

- `packages/ai/src/auth-source.ts`
- `packages/ai/src/route/auth.ts`
- `packages/ai/src/route/credential.ts`
- `packages/ai/src/route/endpoint.ts`
- `packages/schema/src/credential.ts`
- `packages/schema/src/credential-legacy.ts`
- `packages/schema/src/integration-id.ts`
- `packages/schema/src/integration.ts`
- `packages/schema/src/connection.ts`
- `packages/schema/src/config/identity.ts`

## 相关

- [鉴权子系统](../subsystems/model-layer/auth.md)
- [凭据存储 V2](../subsystems/model-layer/credential-v2.md)
- [Provider 鉴权与账号管理](../surface/providers/auth-accounts.md)
- [Integration 子系统 V2](../subsystems/integrations/integration-v2.md)
- [Branded ID 与前缀目录](./id-prefixes.md)
