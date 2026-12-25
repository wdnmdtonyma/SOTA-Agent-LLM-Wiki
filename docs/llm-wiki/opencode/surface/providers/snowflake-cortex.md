---
id: provider.snowflake-cortex
title: Snowflake Cortex Provider 插件
kind: surface
tier: T1
v: v2
source:
  - packages/core/src/plugin/provider/snowflake-cortex.ts
symbols:
  - SnowflakeCortexPlugin
related:
  - provider.resolution
  - provider.auth-accounts
  - provider.catalog
  - model-layer.auth
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# Snowflake Cortex Provider 插件

> `SnowflakeCortexPlugin`（`opencode.provider.snowflake.cortex`）是 OpenCode 2.x 针对 Snowflake Cortex Chat Completions 端点的内置插件，提供 PAT/环境变量/外部浏览器 OAuth PKCE 三种认证方式、账户域名规范化、Claude 显式缓存兼容声明、400 `"conversation complete"` SSE 归一化与一次性的 401 令牌刷新重试。

## 能回答的问题

- Snowflake Cortex 支持哪三种认证方式？`SNOWFLAKE_ACCOUNT` 为什么不算作令牌？
- 浏览器 OAuth 登录如何处理 PKCE、可选 `role` scope 以及无回调场景下的手动粘贴重定向？
- 插件对 `snowflake-cortex` 的 Provider `settings` 与模型 `compatibility` 做了哪些改写？
- 为什么插件需要拦截 HTTP 400 `"conversation complete"` 和 HTTP 401 重试？

## 1. 认证方法（`integrationID = "snowflake-cortex"`）

插件通过 `ctx.integration.transform` 注册三类认证入口 [E: packages/core/src/plugin/provider/snowflake-cortex.ts:81]：

| 方法类型 | ID / 环境变量 | 表单字段 | 行为要点 |
|---|---|---|---|
| `key` | 默认 key 方法 | `account`（必填，占位 `myorg-myaccount`） | 粘贴 PAT 或 bearer token，账户存入 `metadata.account` |
| `env` | `SNOWFLAKE_CORTEX_TOKEN`, `SNOWFLAKE_CORTEX_PAT` | 无 | 环境变量令牌优先于已保存凭证；`SNOWFLAKE_ACCOUNT` 仅用于拼接端点，不作为令牌 |
| `oauth` | `browser`（`Login with Snowflake (External Browser)`） | `account`（必填）+ `role`（可选） | `clientID = "LOCAL_APPLICATION"`，使用 `Basic` header（`clientID:clientID`）请求 `/oauth/token-request` [E: packages/core/src/plugin/provider/snowflake-cortex.ts:57] |

- **OAuth PKCE 与 Loopback**：使用 `OauthLoopback.pkce(48)` 与随机 `state` 在 `127.0.0.1:0` 监听回调；若传入 `role`，合规标识符（`/^[-_A-Za-z0-9]+$/`）编码为 `refresh_token session:role:<role>`，其余字符使用 `refresh_token session:role-encoded:<encodeURIComponent(role)>` [E: packages/core/src/plugin/provider/snowflake-cortex.ts:144]。同时挂接 `OauthRedirect.submit` 支持远端环境粘贴重定向 URL。
- **刷新策略**：令牌默认寿命 fallback 为 `600s`，响应缺失 `refresh_token` 时沿用请求里的旧值或直接报错 [E: packages/core/src/plugin/provider/snowflake-cortex.ts:68]。若检测到 `envToken()` 已设置，`refresh` 直接透传原凭证而不发起网络请求，确保环境变量覆盖不会因旧 OAuth 过期而阻断 [E: packages/core/src/plugin/provider/snowflake-cortex.ts:102]。

## 2. 账户规范化与端点改写

- **`normalizeAccount`**：去除首尾空白、`http(s)://` 协议、尾部斜杠及 `.snowflakecomputing.com` 后缀 [E: packages/core/src/plugin/provider/snowflake-cortex.ts:238]。
- **账户解析优先级**：`process.env.SNOWFLAKE_ACCOUNT ?? saved.value.metadata?.account ?? configured?.account` [E: packages/core/src/plugin/provider/snowflake-cortex.ts:171]；订阅 `ProviderRefresh.onSwitch(integrationID, ...)` 在账号切换导致 `account.value` 变化时重载 Provider。
- **Provider 与 Model 变换**：
  - 从 `provider.settings` 中剥离 `account` 与 `token`（防止作为原生 provider option 下发），将 `token` 字符串映射到 `apiKey`，并用 `endpoint()` 把 `${SNOWFLAKE_ACCOUNT}` 替换为规范化账户（默认模板 `https://${SNOWFLAKE_ACCOUNT}.snowflakecomputing.com/api/v2/cortex/v1`） [E: packages/core/src/plugin/provider/snowflake-cortex.ts:178]。
  - 为该 Provider 下所有模型默认设置 `compatibility.maxTokensField = "max_completion_tokens"`；对 ID 含 `"claude"` 的模型额外默认设置 `compatibility.cacheFormat = "anthropic"`（Cortex Chat Completions 仅通过显式 `cache_control` 断点缓存 Claude 请求），并同步替换模型级 `settings.baseURL` 占位符 [E: packages/core/src/plugin/provider/snowflake-cortex.ts:191]。

## 3. Session HTTP 与 Retry Hooks

三个 hook 均限定 `{ providerID: "snowflake-cortex" }`：

1. **`http.request`**：若存在 `SNOWFLAKE_CORTEX_TOKEN` / `SNOWFLAKE_CORTEX_PAT`，强制覆盖 `authorization: Bearer <token>`；并写入 `user-agent: App.useragent(ctx.app)` [E: packages/core/src/plugin/provider/snowflake-cortex.ts:204]。
2. **`http.response`**：当返回 HTTP `400` 且 JSON 错误体 `message` 或 `error`（忽略大小写）包含 `"conversation complete"` 时，将响应改写为合成的 SSE 终止流 `data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n`，避免已结束会话被当作错误中断 [E: packages/core/src/plugin/provider/snowflake-cortex.ts:215]。
3. **`retry`**：当遇到 HTTP `401`、处于 `attempt === 2` 且未设置 `envToken()`，同时活跃凭证为本插件的 `browser` OAuth 凭证时，立即刷新并写回 `credentials.update`，然后设置 `event.decision = { retry: true, delay: 0 }` 零延迟重试一次 [E: packages/core/src/plugin/provider/snowflake-cortex.ts:230]。

## Sources

- `packages/core/src/plugin/provider/snowflake-cortex.ts`

## 相关

- [Provider 与模型解析管线](resolution.md) (`provider.resolution`)
- [认证、多账号与 Identity](auth-accounts.md) (`provider.auth-accounts`)
- [Provider 内置目录](catalog.md) (`provider.catalog`)
- [Auth 原语与流程](../../subsystems/model-layer/auth.md) (`model-layer.auth`)
