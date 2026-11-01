---
id: surface.providers.auth
title: 认证与登录(OAuth/api-key)
kind: surface
tier: T1
pkg: cross
source:
 - packages/coding-agent/docs/providers.md
 - packages/coding-agent/src/modes/interactive/interactive-mode.ts
 - packages/coding-agent/src/core/model-runtime.ts
 - packages/coding-agent/src/core/model-resolver.ts
 - packages/coding-agent/src/core/runtime-credentials.ts
 - packages/coding-agent/src/core/auth-storage.ts
 - packages/coding-agent/src/core/model-registry.ts
 - packages/coding-agent/test/model-registry.test.ts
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
 - packages/ai/src/providers/kimi-coding.ts
 - packages/ai/src/providers/openrouter.ts
 - packages/ai/src/providers/meta.ts
 - packages/ai/src/providers/typesafe.ts
 - packages/ai/src/providers/openai.ts
 - packages/ai/src/providers/anthropic.ts
 - packages/ai/src/auth/oauth/kimi-coding.ts
 - packages/ai/src/auth/oauth/openrouter.ts
 - packages/ai/src/auth/oauth/meta.ts
 - packages/ai/src/auth/oauth/anthropic.ts
 - packages/ai/src/auth/oauth/openai-chatgpt.ts
 - packages/ai/src/auth/oauth/load.ts
 - packages/coding-agent/src/modes/interactive/components/login-dialog.ts
 - packages/coding-agent/src/modes/interactive/components/auth-url.ts
 - packages/coding-agent/src/modes/interactive/components/radius-login-selector.ts
 - packages/coding-agent/src/core/radius.ts
 - packages/coding-agent/src/cli/args.ts
 - packages/coding-agent/src/cli/auth-command.ts
 - packages/coding-agent/src/cli/auth-check.ts
 - packages/coding-agent/test/auth-check.test.ts
symbols:
 - ModelRuntime.login
 - ModelRuntime.logout
 - Models.login
 - resolveProviderAuth
 - parseAuthCommand
 - checkProviderAuth
related:
 - subsys.ai.auth-resolution
 - subsys.ai.oauth-flow
 - subsys.coding-agent.auth-storage
 - ref.ai.auth-types
evidence: explicit
status: verified
updated: b9ab918c62
---

> `surface.providers.auth` 把 coding-agent 的 `/login`、`/logout`、`pi auth check`、CLI `--api-key`、`auth.json` 与 `ModelRuntime`/`pi-ai Models` 的请求时认证连成一条当前可检索路径。

## 能回答的问题

- `/login [provider]` 怎样选择 account OAuth 或 API-key method?
- `/logout` 会删除哪些 credential，哪些 environment/models.json 配置不会动?
- `--api-key`、runtime override、`auth.json`、environment 与 request options 的优先级是什么?
- `AuthStorage`、`RuntimeCredentials`、`ModelRuntime` 和 `pi-ai Models` 分别负责哪一层?
- OAuth refresh 为什么能跨进程只刷新一次?
- 请求在 OAuth refresh 期间被取消时，已经轮换的 refresh token 还会留在 store 里吗?
- `ModelRegistry` 还是产品内部的 auth owner 吗?
- `pi auth check` 怎样做 provider/model credential preflight?
- Meta Muse OAuth 与 `META_API_KEY` 怎样并存?
- TypeSafe 用哪条环境变量,它有没有 `/login` OAuth?
- Anthropic `/login` 的 copy-code 与 browser login 有什么差别?
- OpenAI 的 “Sign in with ChatGPT” 和 Codex legacy 有什么关系?
- Anthropic workload identity federation 何时启用?
- `/login` 顶层为什么单独出现 “Sign in with Radius”?

## 用户入口

provider 文档把 subscription auth 与 API-key auth 都放进 `/login`：`/login [provider]` 查看该 provider 支持的 method；`/logout` 清理存入 `~/.pi/agent/auth.json` 的 credential，不 unset 环境变量、不改 `models.json`。[E: packages/coding-agent/docs/providers.md:12] [E: packages/coding-agent/docs/providers.md:18]

runtime provider contract 同时暴露 API-key 与 OAuth 的 provider 会在动态 `/login` selector 里出现两种 method。Kimi Coding、OpenRouter、Meta 都是这种双路径。[E: packages/ai/src/providers/kimi-coding.ts:13] [E: packages/ai/src/providers/kimi-coding.ts:14] [E: packages/ai/src/providers/openrouter.ts:16] [E: packages/ai/src/providers/openrouter.ts:17] [E: packages/ai/src/providers/meta.ts:13] [E: packages/ai/src/providers/meta.ts:14]

interactive parser 接受精确 `/login` 和 `/login <provider-ref>`；前者打开 method selector，后者把 ref 传给 `handleLoginCommand()` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3273] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3276]。`/logout` 走独立 logout selector [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3279] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:3280]。

登录候选不再来自 legacy `AuthStorage.getOAuthProviders()`：UI 遍历 `modelRuntime.getProviders()`，对每个 provider 分别检查 `provider.auth.oauth` 与 `provider.auth.apiKey`，因此同一 provider 可以同时出现两种 method [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5757] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5778] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5768] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5778]。候选还携带 runtime auth status，显示 OAuth/API-key 类型和 source label [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5760] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5764]。

`/login <provider-ref>` 同时匹配 provider id 与 display name；唯一 match 直接开始，相同 provider 有两种 auth method 时先让用户选 method，其余情况以输入作为 selector 初始搜索 [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5807] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5816] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5744] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5835] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5840]。

OAuth method 进入 `showLoginDialog()`；有 `apiKey.login` 的 provider 进入 API-key dialog；只有 ambient resolver、没有 login UI 的 provider 显示 ambient-auth guidance [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5844] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5845] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5847] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5850]。最终两种交互都调用 `modelRuntime.login(providerId, method, interaction)` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6284] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6289] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6164]。登录成功后,若当前模型仍是 unknown 且 catalog 还没有该 provider 的默认模型,UI 会 `deferSelection`、先 `modelRuntime.refresh()`(15s abort)再选模型;Radius 默认 id 是 `balanced`,没有则退到第一个可用 Radius 模型 [E: packages/coding-agent/src/core/model-resolver.ts:27] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6045] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6067] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6068] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6069] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6099] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6106] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6108] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6116]。

logout selector 只由 `modelRuntime.listCredentials()` 生成，所以只列 runtime/persistent store 可见的 credential；UI 文案明确 `/logout` 不改 environment variables 或 `models.json` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5792] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5800] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5990]。选择后调用 `modelRuntime.logout()` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6008]。

## Anthropic copy-code、ChatGPT、federation、Radius

顶层 `/login`（没有 provider-ref）先选 method：`Sign in with an account`、`Sign in with an API key`，并把 **Radius 作为最后一项** `Sign in with ${radiusOption.name}`（带当前 auth status）。Radius 选项用 `createLoginMenuSelector()` 做 logo 色 shimmer，不是普通 `ExtensionSelectorComponent` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5854] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5858] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5859] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5876] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5916] [E: packages/coding-agent/src/modes/interactive/components/radius-login-selector.ts:105] [E: packages/coding-agent/src/core/radius.ts:3]。选中 Radius 后 `startProviderLogin(radiusOption)`，取消登录会回到这个顶层 menu [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5897] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5898] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5844]。

Radius OAuth 成功后 `offerRadiusMcpServer()`：若全局 `mcp.json` 还没有指向同一 `RADIUS_MCP_URL` 且 `auth.provider === "radius"` 的 HTTP server，就提示把该 server 写进 `~/.pi/agent/mcp.json`（`auth: { provider: "radius" }`，并删掉 `oauth`），然后 `/reload` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6320] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6340] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6341] [E: packages/coding-agent/src/core/radius.ts:6] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6351] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6357] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6360] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6378]。已有相同 URL 且已绑 Radius login 则不问。

Anthropic OAuth `login()` 先 `select` 两种 method：`browser`（默认 loopback callback）与 `copy_code`（headless）。copy-code 把 `redirect_uri` 设成 `https://platform.claude.com/oauth/code/callback`，提示用户把 Anthropic 显示的 `code#state` 粘贴回来，不启动本地 callback server [E: packages/ai/src/auth/oauth/anthropic.ts:22] [E: packages/ai/src/auth/oauth/anthropic.ts:23] [E: packages/ai/src/auth/oauth/anthropic.ts:273] [E: packages/ai/src/auth/oauth/anthropic.ts:278] [E: packages/ai/src/auth/oauth/anthropic.ts:283] [E: packages/ai/src/auth/oauth/anthropic.ts:191] [E: packages/ai/src/auth/oauth/anthropic.ts:197] [E: packages/ai/src/auth/oauth/anthropic.ts:209]。browser 路径仍开 `127.0.0.1:53692` callback，并同时接受粘贴最终 redirect URL [E: packages/ai/src/auth/oauth/anthropic.ts:18] [E: packages/ai/src/auth/oauth/anthropic.ts:138] [E: packages/ai/src/auth/oauth/anthropic.ts:168]。OAuth 登录屏上的 URL 由 `LoginDialogComponent` 显示；`app.message.copy`（默认 `ctrl+x`）复制该 URL [E: packages/coding-agent/src/modes/interactive/components/login-dialog.ts:17] [E: packages/coding-agent/src/modes/interactive/components/login-dialog.ts:230] [E: packages/coding-agent/src/modes/interactive/components/auth-url.ts:22] [E: packages/coding-agent/src/modes/interactive/components/auth-url.ts:31]。

OpenAI 内置 provider 在 API-key 之外提供 lazy OAuth：`loginLabel: "Sign in with ChatGPT"`、`isSubscription: true`、`loadOpenAIChatGPTOAuth`。这是 `/login openai` 的 ChatGPT subscription 路径，credential 存成 OAuth access token 再当 Responses API key 用；它**不是** `openai-codex` 那条 ChatGPT Plus/Pro Codex device-code/browser 流 [E: packages/ai/src/providers/openai.ts:13] [E: packages/ai/src/providers/openai.ts:14] [E: packages/ai/src/providers/openai.ts:17] [E: packages/ai/src/providers/openai.ts:18] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:300] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:303]。ChatGPT 登录需要安装级 UUID：`loginProvider()` 把 `getDeviceId: () => settingsManager.getOrCreateDeviceId()` 传进 `Models.login`；缺 UUID 会抛错。callback 固定端口 `1455`；端口被占用（另一 pi 登录或 Codex CLI）时立刻失败，不再把 callback 交给错误的 state [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6289] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:6297] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:226] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:23] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:243] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:246]。ChatGPT 流同样 race loopback callback 与 `manual_code` 粘贴 redirect URL [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:271] [E: packages/ai/src/auth/oauth/openai-chatgpt.ts:282]。

Anthropic **ambient** 路径在没有 stored key / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_OAUTH_TOKEN` / `ANTHROPIC_API_KEY` 时，才尝试 workload identity federation：三个必填 env `ANTHROPIC_FEDERATION_RULE_ID`、`ANTHROPIC_ORGANIZATION_ID`、`ANTHROPIC_IDENTITY_TOKEN_FILE` 缺一则 `resolve` 返回 `undefined`；可选的 `ANTHROPIC_SERVICE_ACCOUNT_ID` / `ANTHROPIC_WORKSPACE_ID` 有值才写入 `env`。返回 `{ auth: {}, env: federation, source: "workload identity federation" }`，由 Anthropic SDK 自己换短时 token 并重读 identity token 文件。这不是 `/login` method，也不会写入 `auth.json` [E: packages/ai/src/providers/anthropic.ts:30] [E: packages/ai/src/providers/anthropic.ts:34] [E: packages/ai/src/providers/anthropic.ts:43] [E: packages/ai/src/providers/anthropic.ts:53] [E: packages/ai/src/providers/anthropic.ts:53] [E: packages/ai/src/providers/anthropic.ts:61] [E: packages/ai/src/providers/anthropic.ts:64] [E: packages/ai/src/providers/anthropic.ts:69] [E: packages/ai/src/env-api-keys.ts:32] [E: packages/coding-agent/docs/providers.md:69]。其它 `anthropic-messages` provider（如 Kimi Coding）没有这条 federation 分支。

## CLI `pi auth check` preflight

`args.ts` 把 `pi auth <command>` 列为 credential print 或 provider readiness 子命令；实际解析在 `parseAuthCommand()`：`auth check` / `auth print-api-key` / `auth print-bearer-token`。[E: packages/coding-agent/src/cli/args.ts:287] [E: packages/coding-agent/src/cli/auth-command.ts:51] [E: packages/coding-agent/src/cli/auth-command.ts:52] [E: packages/coding-agent/src/main.ts:133] [E: packages/coding-agent/src/main.ts:141] `check` 必须带 `--provider` 或 `--model`，可选 `--json`、`--credentials`、`--no-refresh`。[E: packages/coding-agent/src/cli/auth-command.ts:43] [E: packages/coding-agent/src/cli/auth-command.ts:83] [E: packages/coding-agent/src/cli/auth-command.ts:108] [E: packages/coding-agent/src/cli/auth-command.ts:110]

`main.ts` 的 `runAuthCommand()` 对 check 建 `createAuthCheckModelRuntime()`：`allowModelNetwork: false`、`refreshOnCreate: false`、内存 models store。默认用可写 `AuthStorage` 以便 refresh OAuth；`--no-refresh` 改用 `ReadOnlyAuthStorage`，不创建缺失的 `auth.json`。[E: packages/coding-agent/src/main.ts:181] [E: packages/coding-agent/src/main.ts:182] [E: packages/coding-agent/src/cli/auth-check.ts:66] [E: packages/coding-agent/src/cli/auth-check.ts:70] [E: packages/coding-agent/src/cli/auth-check.ts:71] [E: packages/coding-agent/test/auth-check.test.ts:136] [E: packages/coding-agent/test/auth-check.test.ts:144]

`checkProviderAuth()` 先从 `--model` 解析 provider，再 `modelRuntime.checkAuth(provider)`。结果三态：`ready`（exit 0）、`not_ready`（exit 1，`provider_not_found` / `credentials_not_configured` / `credential_not_available`）、`invalid`（exit 2，`invalid_state`）。函数参数默认 `refresh: false`；CLI 则传 `{ refresh: !command.noRefresh }`，因此未加 `--no-refresh` 时会再走 `getAuth()` 触发 OAuth refresh。[E: packages/coding-agent/src/cli/auth-check.ts:25] [E: packages/coding-agent/src/cli/auth-check.ts:29] [E: packages/coding-agent/src/cli/auth-check.ts:44] [E: packages/coding-agent/src/cli/auth-check.ts:46] [E: packages/coding-agent/src/cli/auth-check.ts:49] [E: packages/coding-agent/src/main.ts:183] [E: packages/coding-agent/src/main.ts:202] [E: packages/coding-agent/test/auth-check.test.ts:79] [E: packages/coding-agent/test/auth-check.test.ts:99] 文本输出默认只打 `ready`/`not_ready`/`invalid`；`--json` 打完整 result；`--credentials` 仅在 ready 时附带解析出的 secret。[E: packages/coding-agent/src/main.ts:183] [E: packages/coding-agent/src/main.ts:198] [E: packages/coding-agent/src/main.ts:200]

## 当前分层：store → overlay → runtime → pi-ai

`AuthStorage` 现在只实现 `CredentialStore`：公开面是 `read`、`modify`、`delete` 与只列 metadata 的 `list` [E: packages/coding-agent/src/core/auth-storage.ts:327] [E: packages/coding-agent/src/core/auth-storage.ts:441] [E: packages/coding-agent/src/core/auth-storage.ts:449] [E: packages/coding-agent/src/core/auth-storage.ts:473] [E: packages/coding-agent/src/core/auth-storage.ts:485]。它不再拥有 legacy OAuth provider registry、login callbacks、refresh policy 或 `getApiKey()` fallback。[I]

`ModelRuntime.create()` 默认用 file-backed `AuthStorage`，外层再包 `RuntimeCredentials`，并把该 composite store 交给 `createModels()` [E: packages/coding-agent/src/core/model-runtime.ts:215] [E: packages/coding-agent/src/core/model-runtime.ts:216] [E: packages/coding-agent/src/core/model-runtime.ts:211]。同一 factory 加载 `models.json`，建立 persistent models store，注册 builtin providers，并为非 Radius builtin 套 remote catalog overlay [E: packages/coding-agent/src/core/model-runtime.ts:218] [E: packages/coding-agent/src/core/model-runtime.ts:223] [E: packages/coding-agent/src/core/model-runtime.ts:226] [E: packages/coding-agent/src/core/model-runtime.ts:229]。

`RuntimeCredentials` 是不落盘的 API-key overlay：`setRuntimeApiKey()` 写内存 map；`read()` 命中时返回 synthetic API-key credential，否则委托底层 store；`delete()` 同时清 overlay 与 persistent store [E: packages/coding-agent/src/core/runtime-credentials.ts:12] [E: packages/coding-agent/src/core/runtime-credentials.ts:24] [E: packages/coding-agent/src/core/runtime-credentials.ts:26] [E: packages/coding-agent/src/core/runtime-credentials.ts:47] [E: packages/coding-agent/src/core/runtime-credentials.ts:49] [E: packages/coding-agent/src/core/runtime-credentials.ts:50]。

CLI `--api-key` 要求先选定 model，然后按该 model provider 调 `modelRuntime.setRuntimeApiKey()` 并刷新 availability [E: packages/coding-agent/src/main.ts:827] [E: packages/coding-agent/src/main.ts:831] [E: packages/coding-agent/src/main.ts:834]。`setRuntimeApiKey` 走 `synchronizeCredentialState`，后者调用 `models.refresh({ allowNetwork: false, providers: [providerId] })`，再 `updateModelSnapshot` 与 `refreshProviderAvailability`；值没有写进 `auth.json` [E: packages/coding-agent/src/core/model-runtime.ts:613] [E: packages/coding-agent/src/core/model-runtime.ts:602] [E: packages/coding-agent/src/core/model-runtime.ts:606] [E: packages/coding-agent/src/core/model-runtime.ts:380] [E: packages/coding-agent/src/core/runtime-credentials.ts:12] [E: packages/coding-agent/src/core/runtime-credentials.ts:13]。

`ModelRegistry` 在目标 commit 只保存一个 `ModelRuntime`，model/auth 查询与 provider registration 都转发给它 [E: packages/coding-agent/src/core/model-registry.ts:48] [E: packages/coding-agent/src/core/model-registry.ts:49] [E: packages/coding-agent/src/core/model-registry.ts:51] [E: packages/coding-agent/src/core/model-registry.ts:52] [E: packages/coding-agent/src/core/model-registry.ts:64] [E: packages/coding-agent/src/core/model-registry.ts:65] [E: packages/coding-agent/src/core/model-registry.ts:120] [E: packages/coding-agent/src/core/model-registry.ts:121] [E: packages/coding-agent/src/core/model-registry.ts:212] [E: packages/coding-agent/src/core/model-registry.ts:215] [E: packages/coding-agent/src/core/model-registry.ts:218]。扩展仍可通过这个 compatibility facade 操作 runtime，但不能再把它当成 credential owner。[I]

`ModelRuntime.getAuth()` 的 case-insensitive merge 会先移除同名旧 casing，再把 override value（包括 `null`）写回；compatibility facade 随后原样返回这些 `ProviderHeaders`，不再过滤 deletion markers。extension 把 auth result 传给 `complete()` 后，OpenAI adapter 继续把 `null` 留在 SDK `defaultHeaders`；结合 nullable header contract，这作为默认 `Authorization` / `x-api-key` suppression marker。[E: packages/coding-agent/src/core/model-runtime.ts:154] [E: packages/coding-agent/src/core/model-runtime.ts:160] [E: packages/coding-agent/src/core/model-runtime.ts:163] [E: packages/coding-agent/src/core/model-runtime.ts:165] [E: packages/coding-agent/src/core/model-runtime.ts:556] [E: packages/coding-agent/src/core/model-runtime.ts:566] [E: packages/coding-agent/src/core/model-registry.ts:89] [E: packages/coding-agent/src/core/model-registry.ts:102] [E: packages/ai/src/types.ts:168] [E: packages/ai/src/compat.ts:252] [E: packages/ai/src/compat.ts:260] [E: packages/ai/src/compat.ts:269] [E: packages/ai/src/compat.ts:274] [E: packages/ai/src/api/openai-completions.ts:789] [E: packages/ai/src/api/openai-completions.ts:790] [E: packages/ai/src/api/openai-completions.ts:798] [E: packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts:71] [E: packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts:88] [E: packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts:88] [E: packages/coding-agent/test/model-runtime-cloudflare-compat.test.ts:88] [I]

Baseten 是普通 API-key auth provider：支持 stored API-key credential 与 ambient `BASETEN_API_KEY`，没有 OAuth 或自定义 ambient resolver 分支。[E: packages/ai/src/providers/baseten.ts:6] [E: packages/ai/src/providers/baseten.ts:11] [E: packages/ai/src/auth/helpers.ts:9] [E: packages/ai/src/auth/helpers.ts:16] [E: packages/ai/src/auth/helpers.ts:26]

Meta 同时有 API-key 与 Muse subscription OAuth。`metaProvider()` 的 `apiKey` 走 `envApiKeyAuth("Meta Model API key", ["META_API_KEY"])`；`oauth` 是 `lazyOAuth({ name: "Meta (Muse subscription)", isSubscription: true, loginLabel: "Sign in with Meta", load: loadMetaOAuth })`。用户文档环境变量表列出 `META_API_KEY`。[E: packages/ai/src/providers/meta.ts:7] [E: packages/ai/src/providers/meta.ts:13] [E: packages/ai/src/providers/meta.ts:14] [E: packages/ai/src/providers/meta.ts:15] [E: packages/ai/src/providers/meta.ts:18] [E: packages/ai/src/env-api-keys.ts:116] [E: packages/coding-agent/docs/providers.md:56]

`loadMetaOAuth` 懒加载 `packages/ai/src/auth/oauth/meta.ts`。Muse 流对 `https://auth.meta.com` 做 device grant,再把 identity token mint 成 Model API key(`API_KEY_MINT_URL = "https://api.meta.ai/muse-code/key"`)。`metaOAuth.refresh` 调 `mintApiKey(credential.refresh, signal)`;`toAuth` 用 minted `credential.access` 当 apiKey。[E: packages/ai/src/auth/oauth/load.ts:63] [E: packages/ai/src/auth/oauth/meta.ts:24] [E: packages/ai/src/auth/oauth/meta.ts:197] [E: packages/ai/src/auth/oauth/meta.ts:203] [E: packages/ai/src/auth/oauth/meta.ts:206]

TypeSafe 只有 API-key auth:`typesafeProvider()` 用 `envApiKeyAuth("TypeSafe API key", ["TYPESAFE_API_KEY"])`,没有 `oauth` 分支,因此 `/login` selector 不会出现 Muse 式 subscription method。legacy env catalog 也映射 `typesafe: "TYPESAFE_API_KEY"`。[E: packages/ai/src/providers/typesafe.ts:6] [E: packages/ai/src/providers/typesafe.ts:10] [E: packages/ai/src/providers/typesafe.ts:11] [E: packages/ai/src/env-api-keys.ts:98]

## auth.json 形状、权限与锁

默认 auth path 是 `join(getAgentDir(), "auth.json")` [E: packages/coding-agent/src/core/auth-storage.ts:52]。父目录缺失时以 `0700` 创建；文件缺失时 `FileAuthStorageBackend.ensureFileExists()` 用 `writeFileSync(this.authPath, "{}", AUTH_FILE_WRITE_OPTIONS)` 写出空 object,其中 `AUTH_FILE_WRITE_OPTIONS` 是 `{ encoding: "utf-8", mode: 0o600 }`,没有单独 `chmod` [E: packages/coding-agent/src/core/auth-storage.ts:25] [E: packages/coding-agent/src/core/auth-storage.ts:56] [E: packages/coding-agent/src/core/auth-storage.ts:59] [E: packages/coding-agent/src/core/auth-storage.ts:63] [E: packages/coding-agent/src/core/auth-storage.ts:65]。文档允许 API-key credential 在 `auth.json` 里携带 provider-scoped `env`(例如 Cloudflare account/gateway ID)。[E: packages/coding-agent/docs/providers.md:163]

storage data 是 `Record<string, Credential>`，所以 `auth.json` 可同时持有 `{type:"api_key", key, env?}` 与 `{type:"oauth", ...}` [E: packages/coding-agent/src/core/auth-storage.ts:17]。`read()` 对 API-key credential 解析 command/`$ENV` config value，但 OAuth 或无 key credential 原样返回 [E: packages/coding-agent/src/core/auth-storage.ts:444] [E: packages/coding-agent/src/core/auth-storage.ts:445] [E: packages/coding-agent/src/core/auth-storage.ts:446]。

sync lock path 对 `ELOCKED` 最多尝试 10 次、每次 busy-wait 20ms，然后在锁内读写并保持 `0600` [E: packages/coding-agent/src/core/auth-storage.ts:69] [E: packages/coding-agent/src/core/auth-storage.ts:74] [E: packages/coding-agent/src/core/auth-storage.ts:82] [E: packages/coding-agent/src/core/auth-storage.ts:102] [E: packages/coding-agent/src/core/auth-storage.ts:102]。async path 使用 exponential retry、30s stale threshold 和 compromised callback，并在读后、写前、返回前检查 compromised 状态 [E: packages/coding-agent/src/core/auth-storage.ts:128] [E: packages/coding-agent/src/core/auth-storage.ts:136] [E: packages/coding-agent/src/core/auth-storage.ts:180] [E: packages/coding-agent/src/core/auth-storage.ts:189]。

`modify()` 在 async file lock 内重新 parse current file、运行 caller callback、merge provider credential 并更新 in-memory snapshot；callback 返回 `undefined` 表示不改写并返回锁内读到的 current credential [E: packages/coding-agent/src/core/auth-storage.ts:449] [E: packages/coding-agent/src/core/auth-storage.ts:458] [E: packages/coding-agent/src/core/auth-storage.ts:459] [E: packages/coding-agent/src/core/auth-storage.ts:467]。`delete()` 同样在锁内删除 provider key [E: packages/coding-agent/src/core/auth-storage.ts:473] [E: packages/coding-agent/src/core/auth-storage.ts:479]。

## 请求时优先级

产品层顺序需要拆成两段看：CLI `--api-key` 通过 `RuntimeCredentials` 伪装成 store credential,因此在 `resolveProviderAuth` 里表现为 stored API-key;environment 只在 store 完全没有 credential 时作为 ambient fallback;`models.json` 通过 `ModelRuntime` provider composition/headers 叠加,而不是 `AuthStorage` 自己查表。[E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:90] [I]

`resolveProviderAuth()` 先建立 request env overlay；若 request 明确带 `apiKey` 且 provider 支持 API-key auth，就直接解析该 override [E: packages/ai/src/auth/resolve.ts:54] [E: packages/ai/src/auth/resolve.ts:56] [E: packages/ai/src/auth/resolve.ts:64]。否则读取 composite credential store：stored OAuth 走 OAuth handler，stored API key 走 API-key handler，credential type 与 provider handler 不匹配时返回 `undefined` [E: packages/ai/src/auth/resolve.ts:47] [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:82] [E: packages/ai/src/auth/resolve.ts:86]。只有 store 完全没有 credential 时才尝试 ambient env/AWS/ADC path [E: packages/ai/src/auth/resolve.ts:90] [E: packages/ai/src/auth/resolve.ts:92]。

标准 `envApiKeyAuth()` 的 login 返回 API-key credential；resolve 时 credential key 优先，再按声明的 env var 顺序查询 `AuthContext` [E: packages/ai/src/auth/helpers.ts:9] [E: packages/ai/src/auth/helpers.ts:16] [E: packages/ai/src/auth/helpers.ts:16] [E: packages/ai/src/auth/helpers.ts:26]。legacy convenience catalog `env-api-keys.ts` 仍提供 provider→env mapping 与 ambient readiness detection，但实际 provider auth ground truth 是各 `Provider.auth` contract。[I]

## login/logout 与 OAuth refresh

`pi-ai Models.login()` 按 provider id 查 provider，再按 requested `AuthType` 取 `provider.auth.oauth` 或 `provider.auth.apiKey`；method 不支持 login 时抛 auth error，成功后通过 `CredentialStore.modify()` 持久化返回的 credential。`LoginOptions`（例如 ChatGPT 的 `getDeviceId`）原样传给 `method.login` [E: packages/ai/src/models.ts:761] [E: packages/ai/src/models.ts:770] [E: packages/ai/src/models.ts:771] [E: packages/ai/src/models.ts:772] [E: packages/ai/src/models.ts:775] [E: packages/ai/src/models.ts:782]。logout 则调用 store delete。

`ModelRuntime.login()`/`logout()` 只是产品层 orchestration：在 per-provider credential 队列里委托 `Models`，再 `synchronizeCredentialState()` 重组 provider 并 refresh availability [E: packages/coding-agent/src/core/model-runtime.ts:817] [E: packages/coding-agent/src/core/model-runtime.ts:824] [E: packages/coding-agent/src/core/model-runtime.ts:825] [E: packages/coding-agent/src/core/model-runtime.ts:826] [E: packages/coding-agent/src/core/model-runtime.ts:831] [E: packages/coding-agent/src/core/model-runtime.ts:835]。

OAuth token 剩余有效期大于 `max(5 分钟, minOAuthValidityMs)` 时直接使用；进入该窗口后，`resolveStoredOAuth()` 经 `refreshStoredOAuthCredential()` 在 `CredentialStore.modify()` 的锁内重新检查 credential 是否仍存在、是否已被别的 process/request 刷新，只让一个 caller 执行 `oauth.refresh()`，并把刷新结果从 `modify` 回调返回 [E: packages/ai/src/auth/resolve.ts:102] [E: packages/ai/src/auth/resolve.ts:169] [E: packages/ai/src/auth/resolve.ts:173] [E: packages/ai/src/auth/resolve.ts:132] [E: packages/ai/src/auth/resolve.ts:138] [E: packages/ai/src/auth/resolve.ts:140]。刷新后 `oauth.toAuth()` 生成 request auth；显式最小有效期仍不满足时会报错，refresh/toAuth error 都包装成 `ModelsError("oauth", ...)`，不会静默回落 environment [E: packages/ai/src/auth/resolve.ts:142] [E: packages/ai/src/auth/resolve.ts:181] [E: packages/ai/src/auth/resolve.ts:182] [E: packages/ai/src/auth/resolve.ts:187] [E: packages/ai/src/auth/resolve.ts:189]。

请求在 refresh 开始之后被取消，不会停掉这次 `oauth.refresh`。`refreshStoredOAuthCredential()` 里，调用方 `signal` 只用来 abort 等锁的 `lockWait`，`credentials.modify` 拿到的是 `lockWait.signal`；`oauth.refresh` 的 signal 是 `AbortSignal.timeout(DEFAULT_OAUTH_REFRESH_TIMEOUT_MS)`（15s），刷新得到的 credential 从 `modify` 回调返回。[E: packages/ai/src/auth/resolve.ts:128] [E: packages/ai/src/auth/resolve.ts:145] [E: packages/ai/src/auth/resolve.ts:140] [E: packages/ai/src/auth/resolve.ts:103] `resolveProviderAuth()` 外层仍 `raceWithAbortSignal` 与该 signal 竞速。[E: packages/ai/src/auth/resolve.ts:40] 函数注释把要修的问题写成：被取消的调用方会丢掉唯一有效的 refresh token。测试注释里的失败名是 `refresh_token_invalidated`。[I] 等锁、timeout 与落盘的逐步边界在 [subsys.ai.auth-resolution](../../subsystems/ai/auth-resolution.md)。

## 请求装配

`Models.applyAuth()` 要求 provider 存在且 auth resolution 非空；否则分别抛 provider/auth error [E: packages/ai/src/models.ts:842] [E: packages/ai/src/models.ts:852] [E: packages/ai/src/models.ts:853] [E: packages/ai/src/models.ts:858]。显式 request `apiKey` 覆盖 resolved key，headers 做 case-insensitive merge，request env 后写覆盖 resolved env，resolved `baseUrl` 复制到 request model [E: packages/ai/src/models.ts:864] [E: packages/ai/src/models.ts:865] [E: packages/ai/src/models.ts:867] [E: packages/ai/src/models.ts:868]。

coding-agent `ModelRuntime.getAuth(model)` 还把 `models.json`/extension configured model headers 合进 `pi-ai` resolution，并按 header name case-insensitive 覆盖 [E: packages/coding-agent/src/core/model-runtime.ts:549] [E: packages/coding-agent/src/core/model-runtime.ts:554] [E: packages/coding-agent/src/core/model-runtime.ts:556] [E: packages/coding-agent/src/core/model-runtime.ts:566]。

## Gotcha

- stored credential owns provider：错误类型的 stored credential 会阻断 ambient fallback；logout 或修正 store 才会重新暴露 environment path [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:86]。
- `/logout` 不会 unset environment、删除 `models.json` 或清远端 catalog cache [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:5990]。
- `AuthStorage.reload()` parse/lock 失败时保留上一份 valid in-memory snapshot，而不是清空 credentials [E: packages/coding-agent/src/core/auth-storage.ts:377] [E: packages/coding-agent/src/core/auth-storage.ts:352] [E: packages/coding-agent/src/core/auth-storage.ts:387]。
- `ModelRuntime.getProviderAuthStatus()` 的 source 顺序是 runtime、stored、configured request auth、environment check；它是 display/status snapshot，不返回 secret [E: packages/coding-agent/src/core/model-runtime.ts:638] [E: packages/coding-agent/src/core/model-runtime.ts:647]。

## 跨包关系

[subsys.ai.auth-resolution](../../subsystems/ai/auth-resolution.md) 深挖 `resolveProviderAuth()`、OAuth lock 和 request auth contract；本节点聚焦用户入口到请求装配。

[subsys.ai.oauth-flow](../../subsystems/ai/oauth-flow.md) 解释 provider lazy flow、Bun bundled loader、device-code poll 与 PKCE；本节点只说明 UI 怎样选择并调用 flow。

[subsys.coding-agent.auth-storage](../../subsystems/coding-agent/auth-storage.md) 深挖 file backend、locking 与 `CredentialStore`；本节点只说明其 surface-visible persistence 语义。

## Sources

- packages/coding-agent/docs/providers.md
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/model-resolver.ts
- packages/coding-agent/src/core/runtime-credentials.ts
- packages/coding-agent/src/core/auth-storage.ts
- packages/coding-agent/src/core/model-registry.ts
- packages/coding-agent/test/model-registry.test.ts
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
- packages/ai/src/providers/kimi-coding.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/meta.ts
- packages/ai/src/providers/typesafe.ts
- packages/ai/src/providers/openai.ts
- packages/ai/src/providers/anthropic.ts
- packages/ai/src/auth/oauth/kimi-coding.ts
- packages/ai/src/auth/oauth/openrouter.ts
- packages/ai/src/auth/oauth/meta.ts
- packages/ai/src/auth/oauth/anthropic.ts
- packages/ai/src/auth/oauth/openai-chatgpt.ts
- packages/ai/src/auth/oauth/load.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/cli/auth-command.ts
- packages/coding-agent/src/cli/auth-check.ts
- packages/coding-agent/test/auth-check.test.ts
- packages/coding-agent/src/modes/interactive/components/login-dialog.ts
- packages/coding-agent/src/modes/interactive/components/auth-url.ts
- packages/coding-agent/src/modes/interactive/components/radius-login-selector.ts
- packages/coding-agent/src/core/radius.ts

## 相关

- [subsys.ai.auth-resolution](../../subsystems/ai/auth-resolution.md): request override、stored credential、ambient auth 与 OAuth refresh。
- [subsys.ai.oauth-flow](../../subsystems/ai/oauth-flow.md): lazy flow、Bun bridge、device-code 与 PKCE。
- [subsys.coding-agent.auth-storage](../../subsystems/coding-agent/auth-storage.md): `auth.json` backend 与 lock。
- [ref.ai.auth-types](../../reference/auth-types.md): credential、auth result 与 provider auth 类型字段。
