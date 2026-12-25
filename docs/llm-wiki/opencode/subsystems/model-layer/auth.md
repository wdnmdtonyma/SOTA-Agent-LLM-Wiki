---
id: model-layer.auth
title: 认证原语、OAuth 辅助流、Console 接入与遗留账号表
kind: subsystem
tier: T2
v: v2
source:
  - packages/ai/src/auth-source.ts
  - packages/ai/src/secret.ts
  - packages/ai/src/route/auth.ts
  - packages/core/src/oauth/dpop.ts
  - packages/core/src/oauth/loopback.ts
  - packages/core/src/oauth/redirect.ts
  - packages/core/src/oauth/litellm.ts
  - packages/core/src/oauth/page.ts
  - packages/core/src/account/sql.ts
  - packages/core/src/env-secret/sql.ts
  - packages/core/src/console-access.ts
symbols: [AuthSource, custom, handlerOf, sourceOf, Secret, ApiKeyInput, Auth, OauthDPoP, OauthLoopback, OauthRedirect, isLiteLLMProvider, acceptsLiteLLMToken, AccountTable, AccountStateTable, ControlAccountTable, EnvSecretTable, ConsoleAccess]
related: [model-layer.credential-v2, model-layer.llm-protocol-engine, model-layer.copilot, provider.auth-accounts, ref.auth-combinators, ref.env-vars]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的认证基础层横跨 `@opencode/ai` 与 `@opencode/core`：前者提供脱敏 `Secret`、`AuthSource` 与惰性 `Auth` 组合子（`packages/ai/src/`），后者提供 DPoP（RFC 9449）、PKCE 回环监听、粘贴回调 URL、LiteLLM 绑定校验、`ConsoleAccess` 与仅供兼容的 SQL 表定义（`account`/`env_secret`）。

## 能回答的问题

- `Secret` 与 `AuthSource` 如何防止凭据在日志、序列化与跨模型传递中泄露？
- `@opencode/core/src/oauth/` 包含哪些 OAuth 通用工具（DPoP、PKCE 回环监听、粘贴重定向 URL、LiteLLM proxy 归属校验）？
- `ConsoleAccess` 如何重写旧 `console.opencode.ai` 域名并携带工作区头 `x-org-id`？
- `account/sql.ts` 与 `env-secret/sql.ts` 中哪些表属于遗留或已弃用结构？
- `Auth.Definition` 如何判定某个鉴权实现是否需要提前序列化请求体？

## 职责边界

- **无状态原语 vs 凭据存储**：本文覆盖密钥封装、请求鉴权组合子、OAuth 浏览器流工具及 Console HTTP 封装；持久化凭据仓储与 Identity 模型归属 [credential-v2.md](./credential-v2.md)，面向用户的认证/账号管理表面见 [auth-accounts.md](../../surface/providers/auth-accounts.md)。
- **与 GitHub Copilot 协作**：Copilot 设备码 OAuth 与令牌复用逻辑位于 [copilot.md](./copilot.md)。

## `@opencode/ai` 凭据封装与请求鉴权

### `Secret`（`packages/ai/src/secret.ts`）

- **全渠道脱敏**：私有字段 `#value` 仅可通过 `Secret.value(key)` 读取；`toString()`、`toJSON()` 与 `Symbol.for("nodejs.util.inspect.custom")` 统一返回 `"<redacted>"` [E: packages/ai/src/secret.ts:10]。
- **占位符防御**：`Secret.isPlaceholder(secret)` 检测经 JSON 往返被打印成 `"<redacted>"` 的伪凭据，并在 `route/auth.ts` 的 `secretEffect` 中拒绝将其作为真实 API key 发送 [E: packages/ai/src/secret.ts:27]。

### `AuthSource`（`packages/ai/src/auth-source.ts`）

`AuthSource` 描述 provider 的凭据来源（作为纯数据保存在每个 `Model.auth` 上，同 provider 构建的所有模型共享），分为 4 种变体 [E: packages/ai/src/auth-source.ts:13]：

- `{ type: "env", vars }`：请求发送时才读取环境变量（避免构建期固化）。
- `{ type: "key", key: Secret }`：显式传入的脱敏密钥。
- `{ type: "none" }`：无鉴权。
- `{ type: "custom" }`：通过包私有 `Symbol("opencode.ai.auth")` 挂载自定义 `Auth.Definition`（如 Bedrock SigV4、Vertex 访问令牌/OAuth），不向公共类型泄漏处理器实现 [E: packages/ai/src/auth-source.ts:5]。

### `Auth` 组合子（`packages/ai/src/route/auth.ts`）

- 提供 `Credential`（`optional`、`config`、`effect`、`orElse`、`bearer`、`header`）与 `Definition`（`none`、`remove`、`custom`、`withKey`、`andThen`、`orElse`），以及纯数据描述符 `Auth.apiKey(env, { header, prefix, authToken })` [E: packages/ai/src/route/auth.ts:163]。
- **默认 header/prefix 规则**：未指定 `header` 时默认为 `"authorization"` 且 `prefix` 默认为 `"Bearer "`；若指定其他 header 名则默认无前缀 [E: packages/ai/src/route/auth.ts:169]。
- **Body 读取探测（Fail-Closed）**：模块内用 `WeakSet`（`bodyless`）登记不会读取 `AuthInput.body` 的内置实现；`Auth.custom`、外部对象或拷贝对象一律被 `Auth.needsBody` 视为需要 body，从而在签名鉴权前强制序列化 JSON 请求体 [E: packages/ai/src/route/auth.ts:57]。
- **统一错误转换**：`MissingCredentialError` 与 `Config.ConfigError` 经 `Auth.toAIError` 转为 `AIError.Authentication`；已是 `AIError` 的错误原样透传 [E: packages/ai/src/route/auth.ts:207]。

## `@opencode/core` OAuth 通用工具（`src/oauth/`）

| 文件 | 导出 | 关键机制 |
|---|---|---|
| `oauth/dpop.ts` | `OauthDPoP`（`Key`、`key`、`proof`） | 基于 WebCrypto ES256（P-256）生成 RFC 9449 `dpop+jwt` 证明；头中仅放 `kty`/`crv`/`x`/`y` 四个公开成员（剔除 `d`/`ext`/`key_ops`），`htu` 去掉 query 与 fragment，支持 `DPoP-Nonce` [E: packages/core/src/oauth/dpop.ts:31] |
| `oauth/loopback.ts` | `OauthLoopback`（`random`、`pkce`、`listenLoopback`、`answer`、`codeFlow`） | 懒加载 `node:http`（防止 `workerd` 等无回环环境加载即崩溃）；支持 `fallbackPort`、固定端口 `EADDRINUSE` 定制错误、`closeConnections`（调用 `server.closeAllConnections()` 解决 Bun 挂起连接），以及重复回调返回 `409` [E: packages/core/src/oauth/loopback.ts:46] |
| `oauth/redirect.ts` | `OauthRedirect`（`submit`、`pasted`） | 支持 SSH/远程桌面/容器环境下粘贴浏览器重定向 URL；强制校验 `state` 匹配，格式或 `state` 错误只拒绝当前粘贴而不中止等待 [E: packages/core/src/oauth/redirect.ts:29] |
| `oauth/litellm.ts` | `isLiteLLMProvider`、`acceptsLiteLLMToken`、`decodeSignIn` | 绑定 LiteLLM 浏览器 OAuth 令牌与其签发 proxy 的 `baseURL`；即便 provider 被重命名或改指 URL，其他目标也拒绝复用该令牌；元数据解码失败采用 fail-closed 返回 `false` [E: packages/core/src/oauth/litellm.ts:30] |
| `oauth/page.ts` | `OauthCallbackPage` | 渲染本地 OAuth 回调成功 / 错误 / 取消 HTML 页面（由 `OauthLoopback.answer` 与 `codeFlow` 调用） [E: packages/core/src/oauth/loopback.ts:81] |

- **PKCE `codeFlow` 细节**：`callback()` 会保持浏览器 GET 响应打开，直到令牌交换完成才回填 HTML 结果页面（成功 200 / 失败 400）；若在响应前发生中断则主动 `destroy()` 挂起连接 [E: packages/core/src/oauth/loopback.ts:165]。

## OpenCode Console 接入（`console-access.ts`）

`ConsoleAccess` 封装面向 OpenCode Console 的凭据选择与 HTTP 请求 [E: packages/core/src/console-access.ts:7]：

- **旧域名平滑迁移**：`defaultServer` 为 `https://opencode.ai/console`；`server(value)` 将 2026-08 之前保存的旧主机名 `https://console.opencode.ai` 按路径一对一重写到新域名，避免强制用户重新登录 [E: packages/core/src/console-access.ts:10]。
- **鉴权头构造**：`headers(value)` 对 `oauth` 取 `value.access`、对 `key` 取 `value.key` 组装 `authorization: Bearer ...`，并在 `metadata.orgID` 为字符串时附加 `x-org-id` [E: packages/core/src/console-access.ts:18]。
- **Scoped HTTP 请求**：`request(http, input)` 使用 `HttpClient.withScope(http)` 执行，保证 404/错误等未消费 body 的响应随调用方 scope 释放而非依赖 GC 中止；`Uint8Array` 以 `application/octet-stream` 上传，其余对象按 JSON 发送 [E: packages/core/src/console-access.ts:30]。

## 遗留与已弃用数据库表

| 模块 | 表名 | 当前状态 |
|---|---|---|
| `packages/core/src/account/sql.ts` | `account`、`account_state`、`control_account` | 保存账号 token 与激活组织 ID；其中 `ControlAccountTable`（`control_account`）明确标记 `// LEGACY` [E: packages/core/src/account/sql.ts:22] |
| `packages/core/src/env-secret/sql.ts` | `env_secret` | 明确标注 `@deprecated`：自 `env_secrets` 实验移除后已不再使用，仅为降级兼容保留表结构 [E: packages/core/src/env-secret/sql.ts:7] |

## 设计动机与常见 Gotcha

- **切勿依赖 `OauthLoopback` 顶层导入 `node:http`**：该模块刻意通过 `await import("node:http")` 动态加载，避免边缘运行时（如 `workerd`）在模块图评估阶段报错 [E: packages/core/src/oauth/loopback.ts:48]。
- **DPoP header 严格剔除多余 JWK 字段**：WebCrypto `exportKey("jwk")` 会附带 `d`/`ext`/`key_ops`，服务端会拒绝含这些字段的 header；因此 `OauthDPoP.proof` 显式重建只包含 `kty`/`crv`/`x`/`y` 的公开 JWK [E: packages/core/src/oauth/dpop.ts:33]。
- **`OauthRedirect.submit` 遇到 `provider error` 会终止等待**：粘贴 URL 若通过 `state` 校验但携带 `?error=...`，则会 `Deferred.fail` 结束整个登录流（与浏览器回调行为一致）[E: packages/core/src/oauth/redirect.ts:16]。

## Sources

- `packages/ai/src/auth-source.ts`
- `packages/ai/src/secret.ts`
- `packages/ai/src/route/auth.ts`
- `packages/core/src/oauth/dpop.ts`
- `packages/core/src/oauth/loopback.ts`
- `packages/core/src/oauth/redirect.ts`
- `packages/core/src/oauth/litellm.ts`
- `packages/core/src/oauth/page.ts`
- `packages/core/src/account/sql.ts`
- `packages/core/src/env-secret/sql.ts`
- `packages/core/src/console-access.ts`

## 相关

- [credential-v2.md](./credential-v2.md)
- [llm-protocol-engine.md](./llm-protocol-engine.md)
- [copilot.md](./copilot.md)
- [auth-accounts.md](../../surface/providers/auth-accounts.md)
- [auth-combinators.md](../../reference/auth-combinators.md)
- [env-vars.md](../../reference/env-vars.md)
