---
id: subsys.ai.oauth-flow
title: OAuth 登录流程
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/oauth.ts
  - packages/ai/src/auth/oauth/load.ts
  - packages/ai/src/auth/oauth/device-code.ts
  - packages/ai/src/auth/oauth/pkce.ts
  - packages/ai/src/auth/oauth/callback-server.ts
  - packages/ai/src/auth/oauth/kimi-coding.ts
  - packages/ai/src/auth/oauth/openrouter.ts
  - packages/ai/src/auth/oauth/anthropic.ts
  - packages/ai/src/auth/oauth/openai-chatgpt.ts
  - packages/ai/src/auth/oauth/github-copilot.ts
  - packages/ai/src/auth/oauth/google-ai-ultra.ts
  - packages/ai/src/auth/oauth/radius.ts
  - packages/ai/test/github-copilot-oauth.test.ts
  - packages/ai/src/bun-oauth.ts
  - packages/ai/src/lazy-oauth.ts
  - packages/ai/src/providers/anthropic.ts
  - packages/ai/src/providers/openai.ts
  - packages/ai/src/providers/openai-codex.ts
  - packages/ai/src/providers/kimi-coding.ts
  - packages/ai/src/providers/openrouter.ts
  - packages/ai/src/providers/google-ai-ultra.ts
  - packages/ai/package.json
symbols:
  - loadAnthropicOAuth
  - loadOpenAICodexOAuth
  - loadOpenAIChatGPTOAuth
  - loadKimiCodingOAuth
  - loadOpenRouterOAuth
  - loadGitHubCopilotOAuth
  - loadGoogleAiUltraOAuth
  - loadMetaOAuth
  - loadXaiOAuth
  - loadRadiusOAuth
  - createGoogleAiUltraOAuth
  - createRadiusOAuth
  - githubCopilotOAuth
  - anthropicOAuth
  - openaiChatGPTOAuth
  - registerBundledOAuthFlowLoaders
  - registerLazyOAuthFlows
  - pollOAuthDeviceCodeFlow
  - generatePKCE
related:
  - surface.providers.auth
  - subsys.ai.auth-resolution
  - subsys.ai.lazy-loading
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.oauth-flow` 描述当前 `pi-ai` OAuth 实现入口：provider 按需加载 flow，standalone Bun 注入静态 flow，splitting Node bundler 可通过 `./lazy-oauth` 注入字面量 dynamic import，公共 `./oauth` subpath 仅保留 coding-agent extension 的类型兼容面。

## 能回答的问题

- 被删除的 `packages/ai/src/utils/oauth/index.ts` 由什么入口取代?
- 普通 Node/bundler、splitting Node bundler 与 standalone Bun 如何加载同一组 **10** 个 OAuth flow?
- `google-ai-ultra` OAuth 如何用应用自有 Google client、PKCE 与 DPoP 完成登录与刷新?
- Radius browser sign-in 如何支持应用 redirect catcher、端口回退到空闲端口与粘贴 redirect URL?
- Anthropic browser login 端口被占用时如何回退?
- GitHub Copilot login 怎样串行 enable policy，并对 GET `/models` 429 重试?
- OpenAI “Sign in with ChatGPT” 怎样用 device id 和端口 1455?
- `@earendil-works/pi-ai/oauth` 现在导出实现还是只导出类型?

## 搬家后的入口边界

旧 `packages/ai/src/utils/oauth/index.ts` 的全局 registry、`getOAuthProvider()` 与 deprecated token wrapper 已删除；当前 OAuth 实现没有新的同形 `index.ts`。内部实现入口是 `packages/ai/src/auth/oauth/load.ts`：`OAuthFlowLoaders` 现有 **10** 个入口——Anthropic、OpenAI Codex、OpenAI ChatGPT、GitHub Copilot、**Google AI Ultra**、OpenRouter、Kimi Coding、Meta、xAI 与 Radius——统一返回 `OAuthAuth` contract [E: packages/ai/src/auth/oauth/load.ts:19][E: packages/ai/src/auth/oauth/load.ts:20][E: packages/ai/src/auth/oauth/load.ts:21][E: packages/ai/src/auth/oauth/load.ts:22][E: packages/ai/src/auth/oauth/load.ts:23][E: packages/ai/src/auth/oauth/load.ts:24][E: packages/ai/src/auth/oauth/load.ts:25][E: packages/ai/src/auth/oauth/load.ts:26][E: packages/ai/src/auth/oauth/load.ts:27][E: packages/ai/src/auth/oauth/load.ts:28][E: packages/ai/src/auth/oauth/load.ts:29]。

公共 package subpath `./oauth` 仍存在于 exports map [E: packages/ai/package.json:43]，对应 `src/oauth.ts` 只 `export type` coding-agent extension compatibility declarations，不再重导出 OAuth flow 实现、registry 或 helpers [E: packages/ai/src/oauth.ts:2][E: packages/ai/src/oauth.ts:10]。因此应用内部 flow 加载走 `auth/oauth/load.ts`，外部 `@earendil-works/pi-ai/oauth` 只是 type-only compatibility entry。

provider factory 自己声明 OAuth 能力并绑定 loader。除 Anthropic/OpenAI Codex 外，Kimi（现已切到 `openai-completions` 与 `https://api.kimi.com/coding/v1`）与 OpenRouter 也同时提供 API-key 与 lazy OAuth method，`googleAiUltraProvider(client)` 则只暴露 OAuth 且不进 `builtinProviders()`。[E: packages/ai/src/providers/kimi-coding.ts:7][E: packages/ai/src/providers/kimi-coding.ts:11][E: packages/ai/src/providers/kimi-coding.ts:13][E: packages/ai/src/providers/kimi-coding.ts:14][E: packages/ai/src/providers/openrouter.ts:20][E: packages/ai/src/providers/openrouter.ts:21][E: packages/ai/src/providers/google-ai-ultra.ts:14][E: packages/ai/src/providers/google-ai-ultra.ts:20]

## Google AI Ultra OAuth (`google-ai-ultra`)

`googleAiUltraProvider(client)` 要求宿主应用传入自己的 Google `Desktop app` OAuth client（`clientId`/`clientSecret`），因为 Google 逐应用审批且不允许共享 client。[E: packages/ai/src/auth/oauth/google-ai-ultra.ts:23][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:24][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:25][E: packages/ai/src/providers/google-ai-ultra.ts:14]

`createGoogleAiUltraOAuth(client)` 走 loopback redirect + PKCE + DPoP（RFC 9449）：本地生成 P-256 ECDSA 密钥对 `EcPrivateJwk` 存进 credential 的 `dpopKey`（证明 header 仅带 `kty`/`crv`/`x`/`y` 避免 `ext`/`key_ops` 被拒），callback server 固定绑 `127.0.0.1` 的空闲端口 `port: 0`、路径 `/oauth2callback`、超时 10 分钟（`CALLBACK_TIMEOUT_MS`）。[E: packages/ai/src/auth/oauth/google-ai-ultra.ts:32][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:34][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:43][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:52][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:77][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:91][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:164][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:165][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:166][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:167]

登录发 `auth_url` 后紧跟 Unpaid Services terms 提示（带链接），并经 `waitForCallbackOrManualInput` 竞争本地回调与手动粘贴最终 redirect URL（经 `authorizationCodeFromRedirect` 校验 `state`）。[E: packages/ai/src/auth/oauth/google-ai-ultra.ts:183][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:187][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:193][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:199][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:202]

换 token 的 `jti` 必须取授权码的 SHA-256 base64url（否则烧掉一次性 code），并校验返回 scope 含 `generative-language.peruserquota` 以及 ID token 的 `iss`/`aud`/`exp`/`nonce`。[E: packages/ai/src/auth/oauth/google-ai-ultra.ts:30][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:138][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:148][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:149][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:150][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:216][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:232][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:235]

`refresh()` 携带 `dpopKey` 与缓存的 `dpopNonce`；遇到 `use_dpop_nonce` 或时钟偏差导致的 `invalid_dpop_proof` 时，最多重试 2 次分别采用响应头的 `dpop-nonce` 或 `Date` 秒级时间戳；遇到 `invalid_grant` 或 `unauthorized_client` 则抛出 `SIGN_IN_AGAIN` 提示重新登录；`toAuth()` 直接以纯 Bearer header 携带 `access` token（模型请求不带 DPoP）。[E: packages/ai/src/auth/oauth/google-ai-ultra.ts:251][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:256][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:260][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:264][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:265][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:267][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:272][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:278][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:316]

## Radius browser 与 device-code 登录

`createRadiusOAuth({ name, gateway, product? })` 先弹 `select` 并带 `default: LOGIN_METHOD_BROWSER`，可选择浏览器或 device-code 登录；`refresh()` 与 `toAuth()` 均调用 `assertRadiusCredentialGateway(credential, gateway)` 绑定 issuer origin，避免 token 被送到另一网关。[E: packages/ai/src/auth/oauth/radius.ts:334][E: packages/ai/src/auth/oauth/radius.ts:341][E: packages/ai/src/auth/oauth/radius.ts:347][E: packages/ai/src/auth/oauth/radius.ts:352][E: packages/ai/src/auth/oauth/radius.ts:358][E: packages/ai/src/auth/oauth/radius.ts:372][E: packages/ai/src/auth/oauth/radius.ts:386]

browser 登录先尝试 `catchOAuthRedirectInApp(interaction, { accepts: { type: "loopback" }, state, complete: exchange })`（若宿主实现了 `catchRedirect`）；未命中时先监听 `127.0.0.1:1456/oauth/callback`，失败则回退到空闲端口 `listen(0)`。[E: packages/ai/src/auth/oauth/radius.ts:36][E: packages/ai/src/auth/oauth/radius.ts:37][E: packages/ai/src/auth/oauth/radius.ts:38][E: packages/ai/src/auth/oauth/radius.ts:183][E: packages/ai/src/auth/oauth/radius.ts:189][E: packages/ai/src/auth/oauth/radius.ts:195]

授权 URL 附带 `handoff: "url"` 与可选 `product`；随后经 `waitForCallbackOrManualInput` 竞争回调与手动粘贴最终 redirect URL，手动路径经 `authorizationCodeFromRedirect` 校验 `state` 后再 `exchange(code, redirectUri)`。[E: packages/ai/src/auth/oauth/radius.ts:207][E: packages/ai/src/auth/oauth/radius.ts:209][E: packages/ai/src/auth/oauth/radius.ts:217][E: packages/ai/src/auth/oauth/radius.ts:223][E: packages/ai/src/auth/oauth/radius.ts:225]

device-code 路径与 discovery 均用 `trustedHttpUrl` 校验端点，并可透传 `verificationUriComplete`。[E: packages/ai/src/auth/oauth/radius.ts:74][E: packages/ai/src/auth/oauth/radius.ts:261][E: packages/ai/src/auth/oauth/radius.ts:268][E: packages/ai/src/auth/oauth/radius.ts:288]

## Kimi 与 OpenRouter flow

Kimi Code 使用 RFC 8628 device authorization：默认 host 为 `https://auth.kimi.com`，可由 `KIMI_CODE_OAUTH_HOST` / `KIMI_OAUTH_HOST` 覆盖；授权与 token polling 使用 form/JSON 请求，校验 `trustedHttpUrl`，成功 credential 携带 access/refresh/expiry。[E: packages/ai/src/auth/oauth/kimi-coding.ts:16][E: packages/ai/src/auth/oauth/kimi-coding.ts:38][E: packages/ai/src/auth/oauth/kimi-coding.ts:60][E: packages/ai/src/auth/oauth/kimi-coding.ts:78][E: packages/ai/src/auth/oauth/kimi-coding.ts:102][E: packages/ai/src/auth/oauth/kimi-coding.ts:124]

OpenRouter 使用 PKCE 与单次 loopback HTTP callback（随机 path `/oauth/callback/<uuid>` 以防无 `state` 的误请求）；它把 authorization code 换成长期 API key，保存为 `type: "oauth"`、空 refresh、`Number.MAX_SAFE_INTEGER` expiry，callback host 默认 `127.0.0.1`（可由 `PI_OAUTH_CALLBACK_HOST` 覆盖）。[E: packages/ai/src/auth/oauth/openrouter.ts:25][E: packages/ai/src/auth/oauth/openrouter.ts:106][E: packages/ai/src/auth/oauth/openrouter.ts:107][E: packages/ai/src/auth/oauth/openrouter.ts:109][E: packages/ai/src/auth/oauth/openrouter.ts:119][E: packages/ai/src/auth/oauth/openrouter.ts:121][E: packages/ai/src/auth/oauth/openrouter.ts:122]

OpenRouter 登录通过 `waitForCallbackOrManualInput` 同时等待 loopback callback 与 `manual_code` prompt；用户可粘贴裸 code 或最终 redirect URL，`finally` 调用 `callback.close()`。[E: packages/ai/src/auth/oauth/openrouter.ts:145][E: packages/ai/src/auth/oauth/openrouter.ts:151][E: packages/ai/src/auth/oauth/openrouter.ts:155]

## Anthropic copy-code login

`anthropicOAuth.login` 先弹出 `select`（带 `default: ANTHROPIC_BROWSER_LOGIN_METHOD`）：`browser` 与 `copy_code`（label “Copy code login (headless)”）。[E: packages/ai/src/auth/oauth/anthropic.ts:283][E: packages/ai/src/auth/oauth/anthropic.ts:287][E: packages/ai/src/auth/oauth/anthropic.ts:288][E: packages/ai/src/auth/oauth/anthropic.ts:290][E: packages/ai/src/auth/oauth/anthropic.ts:293]

browser 路径首选监听 `CALLBACK_HOST:53692`（host 默认 `127.0.0.1`，可由 `PI_OAUTH_CALLBACK_HOST` 覆盖），绑定失败时回退到空闲端口 `startCallbackServer(0)`，仍失败则无本地 server 继续等待粘贴；`redirect_uri` 取 `callback?.redirectUri ?? REDIRECT_URI`，经 `waitForCallbackOrManualInput` 接收结果。[E: packages/ai/src/auth/oauth/anthropic.ts:17][E: packages/ai/src/auth/oauth/anthropic.ts:20][E: packages/ai/src/auth/oauth/anthropic.ts:22][E: packages/ai/src/auth/oauth/anthropic.ts:142][E: packages/ai/src/auth/oauth/anthropic.ts:154][E: packages/ai/src/auth/oauth/anthropic.ts:155][E: packages/ai/src/auth/oauth/anthropic.ts:157][E: packages/ai/src/auth/oauth/anthropic.ts:177]

copy-code 路径不开 callback server：`redirect_uri` 换成 `https://platform.claude.com/oauth/code/callback`，`prompt({ type: "manual_code" })` 经 `parseAuthorizationInput()` 解析 URL query、`code#state`、`code=` form 或裸 code，再用同一 `exchangeAuthorizationCode()` 换 token。[E: packages/ai/src/auth/oauth/anthropic.ts:23][E: packages/ai/src/auth/oauth/anthropic.ts:29][E: packages/ai/src/auth/oauth/anthropic.ts:43][E: packages/ai/src/auth/oauth/anthropic.ts:56][E: packages/ai/src/auth/oauth/anthropic.ts:200][E: packages/ai/src/auth/oauth/anthropic.ts:218][E: packages/ai/src/auth/oauth/anthropic.ts:224][E: packages/ai/src/auth/oauth/anthropic.ts:228]

## Sign in with ChatGPT

`openaiProvider()` 的 OAuth 是 `lazyOAuth({ name: "OpenAI (ChatGPT subscription)", isSubscription: true, loginLabel: "Sign in with ChatGPT", load: loadOpenAIChatGPTOAuth })`；该 provider 同时通过 `filterAllModels` 在 OAuth 登录态下过滤掉 classifier 模型（Decisions API 拒绝 ChatGPT token）。[E: packages/ai/src/providers/openai.ts:16][E: packages/ai/src/providers/openai.ts:19][E: packages/ai/src/providers/openai.ts:20][E: packages/ai/src/providers/openai.ts:28][E: packages/ai/src/providers/openai.ts:29]

实现 `openaiChatGPTOAuth` 把 ChatGPT 用户 access token 直接打到 `api.openai.com`（`RESOURCE = "https://api.openai.com/v1"`；`toAuth` 返回 `{ apiKey: credential.access }`）。[E: packages/ai/src/auth/oauth/openai-chatgpt.ts:21][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:299][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:305][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:306]

`loginOpenAIChatGPT` 要求 `LoginOptions.getDeviceId()` 返回 UUID，再编成 `urn:uuid:...` 的 `ext_agent_host_id`。callback 固定 `127.0.0.1:1455/auth/callback`；`EADDRINUSE` 时抛端口占用错误，避免浏览器把 callback 交给错误 state；`finally` abort manual prompt、`close()` 再 `closeAllConnections()` 防止浏览器预连串扰下一轮登录。[E: packages/ai/src/auth/oauth/openai-chatgpt.ts:23][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:24][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:226][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:237][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:243][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:246][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:282][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:289][E: packages/ai/src/auth/oauth/openai-chatgpt.ts:295]

## GitHub Copilot login

`githubCopilotOAuth.login` 走 GitHub device-code：可选 Enterprise domain，poll 拿到 GitHub access token，换 Copilot token 后用 `fetchGitHubCopilotModels` 拉 catalog；仅当 `policyModelIds.length > 0` 时 notify `"Enabling models..."` 并调用 `enableGitHubCopilotModels`，最后 `availableModelIds` 是 catalog 可用 id 与成功 enable 的 id 的 union，并同步返回 `availableClassifierModelIds`。[E: packages/ai/src/auth/oauth/github-copilot.ts:436][E: packages/ai/src/auth/oauth/github-copilot.ts:464][E: packages/ai/src/auth/oauth/github-copilot.ts:474][E: packages/ai/src/auth/oauth/github-copilot.ts:476][E: packages/ai/src/auth/oauth/github-copilot.ts:485][E: packages/ai/src/auth/oauth/github-copilot.ts:486]

policy enable 是顺序 `for` + `await`：只对 `policyState === "unconfigured"` 且存在于 `GITHUB_COPILOT_MODELS`（且 `pickerEnabled` 或命中 policy fallback）的模型 POST `${baseUrl}/models/${modelId}/policy`，body `{ state: "enabled" }`。测试断言 catalog 只拉一次且仅 enable 未配置模型。[E: packages/ai/src/auth/oauth/github-copilot.ts:130][E: packages/ai/src/auth/oauth/github-copilot.ts:382][E: packages/ai/src/auth/oauth/github-copilot.ts:397][E: packages/ai/src/auth/oauth/github-copilot.ts:423][E: packages/ai/src/auth/oauth/github-copilot.ts:425][E: packages/ai/test/github-copilot-oauth.test.ts:417][E: packages/ai/test/github-copilot-oauth.test.ts:418]

GET `${baseUrl}/models` 与 policy POST 的 429 均走 `fetchWithRateLimitRetry`（`maxRetries: 2`、`maxElapsedMs: 5000`）：默认 delay `500 * 2^retry`，解析 `Retry-After`（秒或 HTTP-date），等待用 `sleep`。Individual 端点（`https://api.individual.githubcopilot.com`）在 picker catalog 为空时回落到 `policy.state === "enabled"` 的 model id。[E: packages/ai/src/auth/oauth/github-copilot.ts:125][E: packages/ai/src/auth/oauth/github-copilot.ts:141][E: packages/ai/src/auth/oauth/github-copilot.ts:158][E: packages/ai/src/auth/oauth/github-copilot.ts:161][E: packages/ai/src/auth/oauth/github-copilot.ts:170][E: packages/ai/src/auth/oauth/github-copilot.ts:183][E: packages/ai/src/auth/oauth/github-copilot.ts:184][E: packages/ai/src/auth/oauth/github-copilot.ts:469]

## Lazy flow、`lazy-oauth` 与 standalone Bun

普通运行时 `importOAuthModule` 通过变量 specifier 并用 `new URL(runtimeSpecifier, import.meta.url).href` 做 dynamic `import()`（在源 `.ts` 与构建后 `.js` 间重写后缀），既防止 bundler 静态追入依赖 `node:http` / `node:crypto` 的 flow 实现，也保证被内联到 worker bundle 时仍按原模块 URL 解析。[E: packages/ai/src/auth/oauth/load.ts:14][E: packages/ai/src/auth/oauth/load.ts:15][E: packages/ai/src/auth/oauth/load.ts:16]

每个 `load*OAuth()` 先检查 module-local `bundledLoaders`：存在时调用已注册函数，否则动态 import 对应实现。[E: packages/ai/src/auth/oauth/load.ts:32][E: packages/ai/src/auth/oauth/load.ts:39][E: packages/ai/src/auth/oauth/load.ts:40][E: packages/ai/src/auth/oauth/load.ts:59][E: packages/ai/src/auth/oauth/load.ts:60][E: packages/ai/src/auth/oauth/load.ts:88][E: packages/ai/src/auth/oauth/load.ts:89]

两种 bundler override 桥接覆盖全部 **10** 个 flow：
- `packages/ai/src/bun-oauth.ts`（exports `./bun-oauth`）的 `registerBunOAuthFlows()` 静态导入 10 组实现并调用 `registerBundledOAuthFlowLoaders()`，供 standalone Bun binary 使用。[E: packages/ai/src/bun-oauth.ts:14][E: packages/ai/src/bun-oauth.ts:15][E: packages/ai/src/bun-oauth.ts:20][E: packages/ai/src/bun-oauth.ts:25][E: packages/ai/package.json:51]
- `packages/ai/src/lazy-oauth.ts`（exports `./lazy-oauth`）的 `registerLazyOAuthFlows()` 注册字面量 `import("./auth/oauth/*.ts")` loader，供 esbuild `splitting` 或 worker bundle 把各 flow 拆进按需加载 chunk（browser bundle 禁用）。[E: packages/ai/src/lazy-oauth.ts:11][E: packages/ai/src/lazy-oauth.ts:12][E: packages/ai/src/lazy-oauth.ts:17][E: packages/ai/src/lazy-oauth.ts:23][E: packages/ai/package.json:59]

## Device-code polling

`OAuthDeviceCodePollResult<T>` 的非终态是 `pending` 或带可选 server interval 的 `slow_down`；终态是带 message 的 `failed` 或带 value 的 `complete`。[E: packages/ai/src/auth/oauth/device-code.ts:11][E: packages/ai/src/auth/oauth/device-code.ts:16] deadline 由 `expiresInSeconds` 计算，初始 interval 默认 5 秒且不低于 1000ms；`waitBeforeFirstPoll` 为 true 时先睡 `min(interval, remaining)`。[E: packages/ai/src/auth/oauth/device-code.ts:47][E: packages/ai/src/auth/oauth/device-code.ts:50][E: packages/ai/src/auth/oauth/device-code.ts:51][E: packages/ai/src/auth/oauth/device-code.ts:53][E: packages/ai/src/auth/oauth/device-code.ts:57][E: packages/ai/src/auth/oauth/device-code.ts:60]

循环先查 cancel 再调 `poll()`；`slow_down` 若携带有限正数 `intervalSeconds` 则采用 server minimum，否则增加 5000ms；超时后只要曾收到 `slow_down` 就抛带 WSL/VM clock-drift 提示的 message。[E: packages/ai/src/auth/oauth/device-code.ts:64][E: packages/ai/src/auth/oauth/device-code.ts:69][E: packages/ai/src/auth/oauth/device-code.ts:74][E: packages/ai/src/auth/oauth/device-code.ts:76][E: packages/ai/src/auth/oauth/device-code.ts:82][E: packages/ai/src/auth/oauth/device-code.ts:86][E: packages/ai/src/auth/oauth/device-code.ts:97]

## PKCE helper

`base64urlEncode()` 把 bytes 拼成 binary string，经 `btoa()` 后替换 `+`、`/` 并移除 `=` padding；`generatePKCE()` 生成 32 个 random bytes 作 verifier，再用 Web Crypto SHA-256 digest 编成 challenge。[E: packages/ai/src/auth/oauth/pkce.ts:9][E: packages/ai/src/auth/oauth/pkce.ts:14][E: packages/ai/src/auth/oauth/pkce.ts:21][E: packages/ai/src/auth/oauth/pkce.ts:25][E: packages/ai/src/auth/oauth/pkce.ts:28][E: packages/ai/src/auth/oauth/pkce.ts:31]

## 设计动机与 gotcha

- flow loader 隔离 Node-only implementation，provider factory 只持有 lazy `OAuthAuth`；这让 core/provider import 不必立刻加载 callback server 与 PKCE 依赖。[E: packages/ai/src/auth/oauth/load.ts:14][E: packages/ai/src/providers/anthropic.ts:83][I]
- `registerBundledOAuthFlowLoaders()` 是 process/module 级 override，不是 per-provider registry；loader shape 现包含 10 类 flow（含 `googleAiUltra` 与 `radius`）。[E: packages/ai/src/auth/oauth/load.ts:19][E: packages/ai/src/auth/oauth/load.ts:24][E: packages/ai/src/auth/oauth/load.ts:29][E: packages/ai/src/auth/oauth/load.ts:35]
- `@earendil-works/pi-ai/oauth` 只保留 extension OAuth types，不包含实现。[E: packages/ai/src/oauth.ts:2]
- Anthropic workload identity federation **不是** OAuth flow：它是 `anthropicProvider()` API-key `resolve` 的最后一档 ambient env（`ANTHROPIC_FEDERATION_RULE_ID` 等），见 [surface.providers.auth](../../surface/providers/auth.md)。[E: packages/ai/src/providers/anthropic.ts:54][E: packages/ai/src/providers/anthropic.ts:70]
- `google-ai-ultra` 不在 `builtinProviders()` 中，且其 DPoP 仅用于 token 端点，模型请求仍用普通 Bearer header。[E: packages/ai/src/providers/google-ai-ultra.ts:14][E: packages/ai/src/auth/oauth/google-ai-ultra.ts:316]

## 跨包边界

[surface.providers.auth](../../surface/providers/auth.md) 描述 coding-agent 用户可见的 login/logout、credential storage 与 provider auth selection；本节点只解释 `pi-ai` 的 flow loading 和通用 OAuth helpers。

[subsys.ai.auth-resolution](auth-resolution.md) 描述 stored credential refresh 与 request auth derivation；本节点不负责 credential precedence 或锁语义。

[subsys.ai.lazy-loading](lazy-loading.md) 描述 wire API 懒加载以及 `lazy-oauth.ts` / `lazy-bedrock-provider.ts` 这类 splitting bundler 桥接。

## Sources

- packages/ai/src/oauth.ts
- packages/ai/src/auth/oauth/load.ts
- packages/ai/src/auth/oauth/device-code.ts
- packages/ai/src/auth/oauth/pkce.ts
- packages/ai/src/auth/oauth/callback-server.ts
- packages/ai/src/auth/oauth/kimi-coding.ts
- packages/ai/src/auth/oauth/openrouter.ts
- packages/ai/src/auth/oauth/anthropic.ts
- packages/ai/src/auth/oauth/openai-chatgpt.ts
- packages/ai/src/auth/oauth/github-copilot.ts
- packages/ai/src/auth/oauth/google-ai-ultra.ts
- packages/ai/src/auth/oauth/radius.ts
- packages/ai/test/github-copilot-oauth.test.ts
- packages/ai/src/bun-oauth.ts
- packages/ai/src/lazy-oauth.ts
- packages/ai/src/providers/anthropic.ts
- packages/ai/src/providers/openai.ts
- packages/ai/src/providers/openai-codex.ts
- packages/ai/src/providers/kimi-coding.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/google-ai-ultra.ts
- packages/ai/package.json

## 相关

- [surface.providers.auth](../../surface/providers/auth.md): coding-agent 登录、登出与 credential UX。
- [subsys.ai.auth-resolution](auth-resolution.md): stored credential、refresh lock 与 request auth。
- [subsys.ai.lazy-loading](lazy-loading.md): wire API 与 OAuth/Bedrock splitting 懒加载机制。
