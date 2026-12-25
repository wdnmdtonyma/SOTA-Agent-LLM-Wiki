---
id: surface.providers.auth
title: 认证与登录(OAuth/api-key)
kind: surface
tier: T1
pkg: cross
source:
  - packages/coding-agent/docs/providers.md
  - packages/coding-agent/docs/subscriptions.md
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/model-resolver.ts
  - packages/coding-agent/src/core/runtime-credentials.ts
  - packages/coding-agent/src/core/auth-storage.ts
  - packages/coding-agent/src/core/model-registry.ts
  - packages/coding-agent/src/core/client-identity.ts
  - packages/coding-agent/src/core/billing.ts
  - packages/coding-agent/src/core/radius.ts
  - packages/coding-agent/src/core/radius-mcp.ts
  - packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts
  - packages/coding-agent/src/main.ts
  - packages/ai/src/models.ts
  - packages/ai/src/types.ts
  - packages/ai/src/compat.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/auth/resolve.ts
  - packages/ai/src/auth/helpers.ts
  - packages/ai/src/env-api-keys.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/src/providers/baseten.ts
  - packages/ai/src/providers/google-ai-ultra.ts
  - packages/ai/src/providers/kimi-coding.ts
  - packages/ai/src/providers/openrouter.ts
  - packages/ai/src/providers/meta.ts
  - packages/ai/src/providers/typesafe.ts
  - packages/ai/src/providers/openai.ts
  - packages/ai/src/providers/anthropic.ts
  - packages/ai/src/auth/oauth/google-ai-ultra.ts
  - packages/ai/src/auth/oauth/kimi-coding.ts
  - packages/ai/src/auth/oauth/openrouter.ts
  - packages/ai/src/auth/oauth/meta.ts
  - packages/ai/src/auth/oauth/anthropic.ts
  - packages/ai/src/auth/oauth/openai-chatgpt.ts
  - packages/ai/src/auth/oauth/radius.ts
  - packages/ai/src/auth/oauth/load.ts
  - packages/coding-agent/src/modes/interactive/components/login-dialog.ts
  - packages/coding-agent/src/modes/interactive/components/auth-url.ts
  - packages/coding-agent/src/modes/interactive/components/radius-login-selector.ts
  - packages/coding-agent/src/modes/interactive/components/footer.ts
  - packages/coding-agent/src/cli/args.ts
  - packages/coding-agent/src/cli/auth-command.ts
  - packages/coding-agent/src/cli/auth-login.ts
  - packages/coding-agent/src/cli/auth-logout.ts
  - packages/coding-agent/src/cli/auth-check.ts
  - packages/coding-agent/test/auth-check.test.ts
symbols:
  - ModelRuntime.login
  - ModelRuntime.logout
  - Models.login
  - resolveProviderAuth
  - parseAuthCommand
  - checkProviderAuth
  - runAuthLogin
  - runAuthLogout
related:
  - subsys.ai.auth-resolution
  - subsys.ai.oauth-flow
  - subsys.coding-agent.auth-storage
  - ref.ai.auth-types
  - subsys.ai.google-interactions
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.providers.auth` 把 coding-agent 的 `/login`、`/logout`、`pi auth login|logout|check|print-*`、CLI `--api-key`、`auth.json` 与 `ModelRuntime` / `pi-ai Models` 请求时认证连成一条完整路径。

## 能回答的问题

- `/login [provider]` 与 CLI `pi auth login|logout <provider>` 如何选择 OAuth 或 API-key method?
- `/login google-ai-ultra` 的 DPoP + PKCE 流程和 client 配置落在哪?
- Radius 登录怎样支持 `catchRedirect`、loopback 回调、粘贴 redirect URL、MCP 配置以及 footer `(sub)` / `(payg)` 计费标识?
- `--api-key`、runtime override、`auth.json`、environment 与 request options 的优先级是什么?
- OAuth refresh 为何跨进程只刷新一次，且请求取消后仍会落盘已轮换的 refresh token?
- `pi auth check` 怎样做无联网 preflight?

## 交互式 `/login` 与 `/logout`

provider 文档把 subscription auth 与 API-key auth 都放进 `/login`；`/logout` 清理 `~/.pi/agent/auth.json` 中的 credential，不 unset 环境变量、不改 `models.json` [E: packages/coding-agent/docs/providers.md:12] [E: packages/coding-agent/docs/providers.md:18]。Kimi Coding、OpenRouter、Meta、OpenAI、Anthropic、xAI、GitHub Copilot、Radius 均同时提供 API-key 与 OAuth 双路径 [E: packages/ai/src/providers/kimi-coding.ts:13] [E: packages/ai/src/providers/openrouter.ts:20] [E: packages/ai/src/providers/meta.ts:13]。

interactive parser 识别 `/login` 与 `/login <provider-ref>` 并调用 `handleLoginCommand()`；`/logout` 打开独立 logout selector [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3545] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3546] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3548] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3551]。UI 遍历 `modelRuntime.getProviders()`，对每个 provider 分别检查 `provider.auth.oauth` 与 `provider.auth.apiKey` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6194] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6204] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6214]。

OAuth 进入 `showLoginDialog()`，有 `apiKey.login` 的进入 `showApiKeyLoginDialog()`，否则进入 `showAmbientAuthDialog()`；均经 `loginProvider()` 调用 `modelRuntime.login(providerId, method, interaction, { getDeviceId })` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6270] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6272] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6274] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6615] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6738] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6746] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6754] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6761]。登录后，若当前模型仍是 unknown 且需等待推荐目录或默认模型尚未出现，UI 置 `deferSelection` 并调用 `modelRuntime.refresh()`（15s abort），之后按 `findProviderDefault()` 选模型，对于 `accountDefault` 或 `radius` 无默认时回退第一个可用模型 [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6481] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6515] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6516] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6550] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6559]。

logout selector 由 `modelRuntime.listCredentials()` 生成，提示不改动环境变量或 `models.json`，选中后调用 `modelRuntime.logout()` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6230] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6415] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6433] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6440]。

## CLI `pi auth login|logout|check|print-*`

`pi auth` 现提供五条子命令 [E: packages/coding-agent/src/cli/auth-command.ts:40] [E: packages/coding-agent/src/cli/auth-command.ts:41] [E: packages/coding-agent/src/cli/args.ts:346]：

- `pi auth login <provider> [--api-key] [--no-browser]`：在 `main.ts` 直接派发至 `runAuthLogin()`，终端交互完成登录、写入 `auth.json`、刷新该 provider 目录，若为 `radius` 还会执行 `configureRadiusMcpServer()` [E: packages/coding-agent/src/main.ts:171] [E: packages/coding-agent/src/main.ts:173] [E: packages/coding-agent/src/cli/auth-login.ts:24] [E: packages/coding-agent/src/cli/auth-login.ts:36] [E: packages/coding-agent/src/cli/auth-login.ts:91]。
- `pi auth logout <provider>`：派发至 `runAuthLogout()`，仅移除 `auth.json` 中存储的凭证，环境变量与 `models.json` 保持不变 [E: packages/coding-agent/src/main.ts:176] [E: packages/coding-agent/src/main.ts:177] [E: packages/coding-agent/src/cli/auth-logout.ts:21] [E: packages/coding-agent/src/cli/auth-logout.ts:54]。
- `pi auth print-api-key` / `print-bearer-token`：通过 `parseAuthCommand()` 解析并在 `main.ts` 调用 `ModelRuntime.create({ allowModelNetwork: false })` 输出解析后的密钥或 bearer token [E: packages/coding-agent/src/cli/auth-command.ts:75] [E: packages/coding-agent/src/main.ts:183] [E: packages/coding-agent/src/main.ts:206]。
- `pi auth check [--provider|--model] [--json] [--credentials] [--no-refresh]`：建 `createAuthCheckModelRuntime()`（无网络、内存 models store）；默认可写 `AuthStorage` 以刷新过期 OAuth，`--no-refresh` 改用 `ReadOnlyAuthStorage` 不创建文件。输出 `ready`(0) / `not_ready`(1) / `invalid`(2) [E: packages/coding-agent/src/main.ts:222] [E: packages/coding-agent/src/main.ts:223] [E: packages/coding-agent/src/main.ts:224] [E: packages/coding-agent/src/main.ts:240] [E: packages/coding-agent/src/main.ts:244] [E: packages/coding-agent/src/cli/auth-check.ts:22] [E: packages/coding-agent/src/cli/auth-check.ts:66] [E: packages/coding-agent/test/auth-check.test.ts:79] [E: packages/coding-agent/test/auth-check.test.ts:136]。

## `/login google-ai-ultra`、Radius、Anthropic、ChatGPT

- **Google AI Ultra (`/login google-ai-ultra`)**：`googleAiUltraProvider(PI_GOOGLE_AI_ULTRA_CLIENT)` 在 `ModelRuntime.create()` 中独立注册（不进入 `builtinProviders()`），采用 Google `Desktop app` loopback redirect + PKCE + **DPoP**（RFC 9449，`ES256` 绑定 refresh token，模型请求仅带 Bearer token）；`signedInLabel` 为 `"Google AI Ultra plan connected"` [E: packages/coding-agent/src/core/model-runtime.ts:234] [E: packages/coding-agent/src/core/client-identity.ts:12] [E: packages/ai/src/providers/google-ai-ultra.ts:14] [E: packages/ai/src/providers/google-ai-ultra.ts:24] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:314] [E: packages/coding-agent/docs/subscriptions.md:64]。
- **Radius (`/login radius`)**：顶层 `/login` 菜单将 Radius 放为最后一项，并使用 `createLoginMenuSelector()` 渲染 [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6280] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6341] [E: packages/coding-agent/src/modes/interactive/components/radius-login-selector.ts:74]。浏览器登录优先使用宿主的 `AuthInteraction.catchRedirect`，否则监听 `127.0.0.1:1456/oauth/callback`（占用时退到随机端口），并支持直接**粘贴最终 redirect URL**（适合远程/headless 环境）[E: packages/ai/src/auth/oauth/radius.ts:188] [E: packages/ai/src/auth/oauth/radius.ts:194] [E: packages/ai/src/auth/oauth/radius.ts:217] [E: packages/ai/src/auth/oauth/radius.ts:223]。登录成功后 `offerRadiusMcpServer()` / `planRadiusMcpServer()` 会询问是否写入 `~/.pi/agent/mcp.json`（`auth: { provider: "radius" }` 并移除 `oauth`）[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6788] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6808] [E: packages/coding-agent/src/core/radius-mcp.ts:18] [E: packages/coding-agent/src/core/radius-mcp.ts:42]。计费响应头 `x-radius-credit-pool` 驱动 footer 显示 `"(sub)"` 或 `"(payg)"`，并从 `plan` 切换至 `payg` 时给出提示 [E: packages/coding-agent/src/core/radius.ts:20] [E: packages/coding-agent/src/core/radius.ts:29] [E: packages/coding-agent/src/core/billing.ts:20] [E: packages/coding-agent/src/core/billing.ts:22] [E: packages/coding-agent/src/modes/interactive/components/footer.ts:190]。
- **Anthropic copy-code 与 federation**：OAuth `login()` 经 `select`（`default: "browser"`）提供 `browser`（`127.0.0.1:53692` 回调并支持粘贴 redirect URL）与 `copy_code`（`https://platform.claude.com/oauth/code/callback`，粘贴 `code#state`）[E: packages/ai/src/auth/oauth/anthropic.ts:20] [E: packages/ai/src/auth/oauth/anthropic.ts:23] [E: packages/ai/src/auth/oauth/anthropic.ts:287] [E: packages/ai/src/auth/oauth/anthropic.ts:290] [E: packages/ai/src/auth/oauth/anthropic.ts:293]。无 stored key / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_OAUTH_TOKEN` / `ANTHROPIC_API_KEY` 时，若设齐 `ANTHROPIC_FEDERATION_RULE_ID`、`ANTHROPIC_ORGANIZATION_ID`、`ANTHROPIC_IDENTITY_TOKEN_FILE`，则返回 workload identity federation [E: packages/ai/src/providers/anthropic.ts:54] [E: packages/ai/src/providers/anthropic.ts:70] [E: packages/coding-agent/docs/providers.md:73]。`LoginDialogComponent` 通过 `app.message.copy` 复制登录 URL [E: packages/coding-agent/src/modes/interactive/components/login-dialog.ts:307] [E: packages/coding-agent/src/modes/interactive/components/auth-url.ts:22]。
- **OpenAI ChatGPT vs Codex**：`openai` 另提供 `loginLabel: "Sign in with ChatGPT"`，需要安装级 device UUID（`getDeviceId`），回调固定端口 `1455` 且竞速 `manual_code` 粘贴 redirect URL；它与 `openai-codex` 独立 [E: packages/ai/src/providers/openai.ts:16] [E: packages/ai/src/providers/openai.ts:19] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:23] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:237] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:274] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:299]。注意 OpenAI Decisions API 拒绝 ChatGPT OAuth token，`openaiProvider()` 的 `filterAllModels` 会隐藏 classifier 模型 [E: packages/ai/src/providers/openai.ts:28]。
- **Meta Muse 与 TypeSafe**：`meta` 通过 `auth.meta.com` device grant + `https://api.meta.ai/muse-code/key` mint API key（不可自动续签）[E: packages/ai/src/auth/oauth/meta.ts:22] [E: packages/ai/src/auth/oauth/meta.ts:25] [E: packages/ai/src/auth/oauth/meta.ts:192] [E: packages/ai/src/auth/oauth/load.ts:78]；`typesafe` 仅支持 `TYPESAFE_API_KEY` [E: packages/ai/src/providers/typesafe.ts:11] [E: packages/ai/src/env-api-keys.ts:101]。

## 当前分层、锁与请求时优先级

`AuthStorage` 只实现 `CredentialStore`（`read` / `modify` / `delete` / `list`），默认路径 `join(getAgentDir(), "auth.json")`，缺失时以 `0o600` 创建 `{}`，异步锁 `staleMs = 30_000` 并带 compromised 检测 [E: packages/coding-agent/src/core/auth-storage.ts:37] [E: packages/coding-agent/src/core/auth-storage.ts:64] [E: packages/coding-agent/src/core/auth-storage.ts:75] [E: packages/coding-agent/src/core/auth-storage.ts:77] [E: packages/coding-agent/src/core/auth-storage.ts:122] [E: packages/coding-agent/src/core/auth-storage.ts:132] [E: packages/coding-agent/src/core/auth-storage.ts:329] [E: packages/coding-agent/src/core/auth-storage.ts:443] [E: packages/coding-agent/src/core/auth-storage.ts:451] [E: packages/coding-agent/src/core/auth-storage.ts:480] [E: packages/coding-agent/src/core/auth-storage.ts:492]。

`ModelRuntime.create()` 在 `AuthStorage` 外层包内存 `RuntimeCredentials`（CLI `--api-key` 写入此层，不落盘；`settled()` 等待飞行中的 OAuth refresh 写完再退出）[E: packages/coding-agent/src/core/model-runtime.ts:221] [E: packages/coding-agent/src/core/model-runtime.ts:222] [E: packages/coding-agent/src/core/runtime-credentials.ts:14] [E: packages/coding-agent/src/core/runtime-credentials.ts:61] [E: packages/coding-agent/src/main.ts:920]。`ModelRegistry` 仅是委托 `ModelRuntime` 的兼容门面 [E: packages/coding-agent/src/core/model-registry.ts:48] [E: packages/coding-agent/src/core/model-registry.ts:49] [E: packages/coding-agent/src/core/model-registry.ts:89] [E: packages/coding-agent/src/core/model-registry.ts:212]。

`ModelRuntime.getAuth()` 与 `Models.applyAuth()` 均按 header 名称大小写无关合并并保留 `null` suppression marker（供 OpenAI adapter 删除默认 `Authorization` / `x-api-key`）[E: packages/coding-agent/src/core/model-runtime.ts:158] [E: packages/coding-agent/src/core/model-runtime.ts:576] [E: packages/coding-agent/src/core/model-runtime.ts:595] [E: packages/ai/src/api/openai-completions.ts:715] [E: packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts:76] [E: packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts:88]。

优先级与 OAuth refresh：`resolveProviderAuth()` 中显式 request `apiKey` 优先，其次 stored credential（含 `RuntimeCredentials`），只有无 stored credential 时才回退 ambient env/AWS/ADC [E: packages/ai/src/auth/resolve.ts:56] [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:90]。OAuth 剩余有效期 ≤ `max(5m, minOAuthValidityMs)` 时在 `modify()` 锁内双重检查刷新；caller `signal` 只取消等锁，不取消已开始的 `oauth.refresh()`（改由 15s 超时保护已轮换的 refresh token）[E: packages/ai/src/auth/resolve.ts:103] [E: packages/ai/src/auth/resolve.ts:128] [E: packages/ai/src/auth/resolve.ts:140] [E: packages/ai/src/auth/resolve.ts:169]。`ModelRuntime.login()` / `logout()` 串行入队并调 `synchronizeCredentialState()` 同步可用模型 [E: packages/coding-agent/src/core/model-runtime.ts:620] [E: packages/coding-agent/src/core/model-runtime.ts:902] [E: packages/coding-agent/src/core/model-runtime.ts:911] [E: packages/coding-agent/src/core/model-runtime.ts:920]。

`ModelRuntime.getProviderAuthStatus()` 顺序为 runtime → stored → configured request auth → environment check，仅返回非密钥状态 [E: packages/coding-agent/src/core/model-runtime.ts:689]。

## Gotcha

- stored credential 独占 provider：类型不匹配的 stored credential 会阻断 ambient fallback [E: packages/ai/src/auth/resolve.ts:71]。
- `/logout` 与 `pi auth logout` 都不 unset 环境变量、不修改 `models.json` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6415] [E: packages/coding-agent/src/cli/auth-logout.ts:54]。
- `AuthStorage.reload()` 在解析或锁失败时保留上一份内存快照 [E: packages/coding-agent/src/core/auth-storage.ts:379]。
- `Models.login()` 会把 `interaction.catchRedirect` 绑定后传给登录流，并将 `LoginOptions` 原样透传 [E: packages/ai/src/models.ts:837] [E: packages/ai/src/models.ts:847] [E: packages/ai/src/models.ts:862]。

## Sources

- packages/coding-agent/docs/providers.md
- packages/coding-agent/docs/subscriptions.md
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/model-resolver.ts
- packages/coding-agent/src/core/runtime-credentials.ts
- packages/coding-agent/src/core/auth-storage.ts
- packages/coding-agent/src/core/model-registry.ts
- packages/coding-agent/src/core/client-identity.ts
- packages/coding-agent/src/core/billing.ts
- packages/coding-agent/src/core/radius.ts
- packages/coding-agent/src/core/radius-mcp.ts
- packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts
- packages/coding-agent/src/main.ts
- packages/ai/src/models.ts
- packages/ai/src/types.ts
- packages/ai/src/compat.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/auth/resolve.ts
- packages/ai/src/auth/helpers.ts
- packages/ai/src/env-api-keys.ts
- packages/ai/src/providers/all.ts
- packages/ai/src/providers/baseten.ts
- packages/ai/src/providers/google-ai-ultra.ts
- packages/ai/src/providers/kimi-coding.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/meta.ts
- packages/ai/src/providers/typesafe.ts
- packages/ai/src/providers/openai.ts
- packages/ai/src/providers/anthropic.ts
- packages/ai/src/auth/oauth/google-ai-ultra.ts
- packages/ai/src/auth/oauth/kimi-coding.ts
- packages/ai/src/auth/oauth/openrouter.ts
- packages/ai/src/auth/oauth/meta.ts
- packages/ai/src/auth/oauth/anthropic.ts
- packages/ai/src/auth/oauth/openai-chatgpt.ts
- packages/ai/src/auth/oauth/radius.ts
- packages/ai/src/auth/oauth/load.ts
- packages/coding-agent/src/modes/interactive/components/login-dialog.ts
- packages/coding-agent/src/modes/interactive/components/auth-url.ts
- packages/coding-agent/src/modes/interactive/components/radius-login-selector.ts
- packages/coding-agent/src/modes/interactive/components/footer.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/cli/auth-command.ts
- packages/coding-agent/src/cli/auth-login.ts
- packages/coding-agent/src/cli/auth-logout.ts
- packages/coding-agent/src/cli/auth-check.ts
- packages/coding-agent/test/auth-check.test.ts

## 相关

- [subsys.ai.auth-resolution](../../subsystems/ai/auth-resolution.md): request override、stored credential、ambient auth 与 OAuth refresh。
- [subsys.ai.oauth-flow](../../subsystems/ai/oauth-flow.md): lazy flow、Bun bridge、device-code 与 PKCE。
- [subsys.coding-agent.auth-storage](../../subsystems/coding-agent/auth-storage.md): `auth.json` backend 与 lock。
- [ref.ai.auth-types](../../reference/auth-types.md): credential、redirect catching、`LoginOptions` 与 provider auth 类型字段。
- [subsys.ai.google-interactions](../../subsystems/ai/google-interactions.md): `google-ai-ultra` 使用的 `google-interactions` 协议。
