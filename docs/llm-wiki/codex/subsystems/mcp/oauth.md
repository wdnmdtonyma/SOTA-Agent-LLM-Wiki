---
id: subsys.mcp.oauth
title: MCP OAuth
kind: subsystem
tier: T2
source: [codex-rs/config/src/mcp_types.rs, codex-rs/config/src/types.rs, codex-rs/rmcp-client/src/lib.rs, codex-rs/rmcp-client/src/oauth_refresh_mode.rs, codex-rs/rmcp-client/src/oauth/runtime.rs, codex-rs/rmcp-client/src/oauth.rs, codex-rs/rmcp-client/src/oauth/resolved_store.rs, codex-rs/rmcp-client/src/oauth/refresh_transaction.rs, codex-rs/rmcp-client/src/oauth/store_lock.rs, codex-rs/rmcp-client/src/auth_status.rs, codex-rs/rmcp-client/src/oauth_http_client.rs, codex-rs/rmcp-client/src/oauth_client_registration.rs, codex-rs/rmcp-client/src/perform_oauth_login.rs, codex-rs/rmcp-client/src/rmcp_client.rs, codex-rs/codex-mcp/src/mcp/auth.rs, codex-rs/codex-mcp/src/rmcp_client.rs]
symbols: [StoredOAuthTokens, OAuthPersistor, ResolvedOAuthCredentialStore, resolve_oauth_tokens_from_store_policy, refresh_if_needed, OAuthStoreLock, save_oauth_tokens, delete_oauth_tokens, determine_streamable_http_auth_status, determine_streamable_http_auth_status_from_credentials, OauthLoginFlow, oauth_login_support, compute_auth_statuses, McpOAuthClientRegistration, start_authorization]
related: [subsys.mcp.client, subsys.mcp.transports, subsys.config-auth.auth-flows, config.mcp-tools]
evidence: explicit
status: verified
updated: f8cc658d46
---

> MCP OAuth is the auth layer for streamable HTTP MCP servers: Codex classifies bearer/header/stored-token/discovery status, performs browser callback login, persists tokens to keyring/secrets/file depending on configuration, and refreshes/persists runtime OAuth credentials around RMCP operations.[E: codex-rs/rmcp-client/src/auth_status.rs:83][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:121][E: codex-rs/rmcp-client/src/oauth.rs:141][E: codex-rs/rmcp-client/src/rmcp_client.rs:1744]

## 能回答的问题

- streamable HTTP MCP server 什么时候是 BearerToken、OAuth、NotLoggedIn、Unsupported？
- `codex mcp login` 支持哪些 transport？
- OAuth scopes 的 explicit/configured/discovered/empty 优先级是什么？
- token 存在哪里，什么时候 fallback 到文件？
- runtime 何时 refresh 或 persist OAuth tokens？
- MCP OAuth login 怎样在 CIMD 与 Dynamic Client Registration 之间选择？

## 职责边界

`rmcp-client` owns token persistence, auth status discovery, browser callback login, OAuth transport creation, and runtime refresh/persist hooks; `codex-mcp/src/mcp/auth.rs` maps configured servers into CLI-facing login support, scope resolution, and auth-status aggregation.[E: codex-rs/rmcp-client/src/oauth.rs:141][E: codex-rs/rmcp-client/src/auth_status.rs:83][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:121][E: codex-rs/rmcp-client/src/rmcp_client.rs:1744][E: codex-rs/codex-mcp/src/mcp/auth.rs:98][E: codex-rs/codex-mcp/src/mcp/auth.rs:162][E: codex-rs/codex-mcp/src/mcp/auth.rs:201]

Tool approval, connector discoverability, and app policy are outside OAuth; those belong to tool/app policy layers.[I]

## 关键文件

- `codex-rs/rmcp-client/src/oauth.rs` plus `oauth/{resolved_store,refresh_transaction,store_lock}.rs`: token format/login cleanup, concrete-store pinning, cross-process store coordination, and serialized refresh transactions。[E: codex-rs/rmcp-client/src/oauth.rs:141][E: codex-rs/rmcp-client/src/oauth.rs:821][E: codex-rs/rmcp-client/src/oauth/refresh_transaction.rs:36]
- `codex-rs/rmcp-client/src/auth_status.rs`: streamable HTTP auth classification and OAuth discovery via well-known endpoints.[E: codex-rs/rmcp-client/src/auth_status.rs:83][E: codex-rs/rmcp-client/src/auth_status.rs:149][E: codex-rs/rmcp-client/src/auth_status.rs:158][E: codex-rs/rmcp-client/src/auth_status.rs:171][E: codex-rs/rmcp-client/src/auth_status.rs:186]
- `codex-rs/rmcp-client/src/oauth_client_registration.rs`: CIMD vs DCR client-registration strategy for interactive HTTP MCP login。[E: codex-rs/rmcp-client/src/oauth_client_registration.rs:20][E: codex-rs/rmcp-client/src/oauth_client_registration.rs:37]
- `codex-rs/rmcp-client/src/perform_oauth_login.rs`: callback listener, redirect URI/callback id handling, auth URL launch, callback wait, token save。[E: codex-rs/rmcp-client/src/perform_oauth_login.rs:121][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:245][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:370][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:524][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:562][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:614][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:759][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:848][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:879][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:898]
- `codex-rs/codex-mcp/src/mcp/auth.rs`: login support gate, scope resolution, discovered-scope retry policy, auth-status aggregation.[E: codex-rs/codex-mcp/src/mcp/auth.rs:98][E: codex-rs/codex-mcp/src/mcp/auth.rs:162][E: codex-rs/codex-mcp/src/mcp/auth.rs:196][E: codex-rs/codex-mcp/src/mcp/auth.rs:201]

## Auth status

- If a streamable HTTP config uses `bearer_token_env_var`, status is `BearerToken` without probing OAuth.[E: codex-rs/rmcp-client/src/auth_status.rs:158][E: codex-rs/rmcp-client/src/auth_status.rs:159]
- Static or env-derived default HTTP headers containing `Authorization` also classify as `BearerToken`.[E: codex-rs/rmcp-client/src/auth_status.rs:162][E: codex-rs/rmcp-client/src/auth_status.rs:163][E: codex-rs/rmcp-client/src/auth_status.rs:164]
- `mcp_oauth_credentials_store = "disabled"` 让 Codex 跳过本地 MCP OAuth 凭据存储与登录：在上述两种显式凭据检查之后 auth status 直接是 `Unsupported`，login flow 经 `ensure_oauth_storage_enabled` 提前报错，runtime 也不读取已存 token。[E: codex-rs/config/src/types.rs:191][E: codex-rs/rmcp-client/src/auth_status.rs:167][E: codex-rs/rmcp-client/src/oauth.rs:110][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:661][E: codex-rs/rmcp-client/src/rmcp_client.rs:1821]
- `McpServerAuth::EmaAuth`（配置值 `ema_auth`）走独立的 enterprise 路径：用企业 IdP 的 refresh token（没有时用当前 ID token）换取资源级授权，不允许 alternate credentials 或普通 OAuth fallback。实现位于 `rmcp-client` 的 `ema_*.rs` 与 `enterprise_oauth_login.rs`。[E: codex-rs/config/src/mcp_types.rs:212][E: codex-rs/codex-mcp/src/mcp/auth.rs:283][E: codex-rs/rmcp-client/src/lib.rs:4]
- Stored usable OAuth tokens classify as `OAuth`; stored but unusable/refresh-needed-without-valid-refresh-token classify as `LoggedOut(Reauthentication)`, which maps to protocol `NotLoggedIn`; missing tokens fall through to discovery.[E: codex-rs/rmcp-client/src/auth_status.rs:60][E: codex-rs/rmcp-client/src/auth_status.rs:171][E: codex-rs/rmcp-client/src/auth_status.rs:173][E: codex-rs/rmcp-client/src/auth_status.rs:176][E: codex-rs/rmcp-client/src/auth_status.rs:171][E: codex-rs/rmcp-client/src/oauth.rs:323]
- Discovery returns `LoggedOut(Login)` when OAuth metadata is found, `Unsupported` when metadata is missing (`Ok(None)`), and debug-logs then **returns the error** on discovery failure; only missing metadata is `Unsupported`. `LoggedOut` maps to protocol `NotLoggedIn`.[E: codex-rs/rmcp-client/src/auth_status.rs:60][E: codex-rs/rmcp-client/src/auth_status.rs:186][E: codex-rs/rmcp-client/src/auth_status.rs:192][E: codex-rs/rmcp-client/src/auth_status.rs:193][E: codex-rs/rmcp-client/src/auth_status.rs:198]

## Login support and scopes

- `oauth_login_support` supports only `StreamableHttp` transports and rejects configs that use bearer-token env vars.[E: codex-rs/codex-mcp/src/mcp/auth.rs:98][E: codex-rs/codex-mcp/src/mcp/auth.rs:127][E: codex-rs/codex-mcp/src/mcp/auth.rs:138]
- Scope resolution precedence is explicit scopes, configured scopes, non-empty discovered scopes, then empty scopes.[E: codex-rs/codex-mcp/src/mcp/auth.rs:162][E: codex-rs/codex-mcp/src/mcp/auth.rs:167][E: codex-rs/codex-mcp/src/mcp/auth.rs:174][E: codex-rs/codex-mcp/src/mcp/auth.rs:181][E: codex-rs/codex-mcp/src/mcp/auth.rs:190]
- If discovered scopes cause an `OAuthProviderError`, `should_retry_without_scopes` allows retrying without scopes only for the discovered-scope case.[E: codex-rs/codex-mcp/src/mcp/auth.rs:196]

## Client registration

`McpOAuthClientRegistration` 控制一次 interactive HTTP MCP login 的 client identifier 策略：`Auto`（默认）在授权服务器广告 CIMD、token endpoint 支持 `none`、且 native loopback redirect 路径匹配 callback mode（IssuerBound 用 `/callback`，否则 `/callback/{id}`）时 offer CIMD，否则让 rmcp 走 Dynamic Client Registration；`Cimd` 强制这三项条件，缺一则失败；`Dcr` 永不 offer CIMD。[E: codex-rs/rmcp-client/src/oauth_client_registration.rs:20][E: codex-rs/rmcp-client/src/oauth_client_registration.rs:23][E: codex-rs/rmcp-client/src/oauth_client_registration.rs:62][E: codex-rs/rmcp-client/src/oauth_client_registration.rs:69][E: codex-rs/rmcp-client/src/oauth_client_registration.rs:90][E: codex-rs/rmcp-client/src/oauth_client_registration.rs:106]

CIMD client metadata URL 在 shared/IssuerBound callback 下是 `https://chatgpt.com/oauth/codex/client.json`，否则是 `https://chatgpt.com/oauth/codex/{callback_id}/client.json`。Pre-registered clients（zip of client id + registered authorization）走 `start_authorization`；CIMD/DCR 走 `start_client_registration`。[E: codex-rs/rmcp-client/src/oauth_client_registration.rs:117][E: codex-rs/rmcp-client/src/oauth_client_registration.rs:120][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:800][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:814][E: codex-rs/rmcp-client/src/perform_oauth_login.rs:826]

## Token persistence

- Credential identity is environment-aware: local servers retain legacy names (with `local:` escaping for names that already look executor-owned), while non-local servers use `executor:<base64url environment id>:<base64url server name>`。The fallback file also stores an `executor_owned` marker；executor lookups require it and host lookups reject it, so legacy host credentials do not silently authorize an executor server。[E: codex-rs/config/src/mcp_types.rs:349][E: codex-rs/config/src/mcp_types.rs:351][E: codex-rs/config/src/mcp_types.rs:362][E: codex-rs/rmcp-client/src/oauth.rs:1073][E: codex-rs/rmcp-client/src/oauth.rs:1102][E: codex-rs/rmcp-client/src/oauth.rs:1156]
- `StoredOAuthTokens` stores server name, URL, optional `issuer`, client id, wrapped token response, and optional `expires_at` timestamp.[E: codex-rs/rmcp-client/src/oauth.rs:141][E: codex-rs/rmcp-client/src/oauth.rs:145][E: codex-rs/rmcp-client/src/oauth.rs:149]
- Store mode `Auto` resolves keyring-first with file fallback only at lifecycle start, while `File` and `Keyring` choose exact stores（`Disabled` 不解析任何 store）；the resolved source is then pinned for reread/refresh/save/delete, and a mid-lifecycle backend failure is surfaced instead of switching to a possibly stale token source。[E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:47][E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:160][E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:351][E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:391][E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:396][E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:449][E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:458][E: codex-rs/rmcp-client/src/rmcp_client.rs:1840]
- Login-time keyring writes can clean up the fallback file, but exact-store runtime writes never mutate the other authority；aggregate File/Secrets read-modify-write operations hold a bounded cross-process lock。[E: codex-rs/rmcp-client/src/oauth.rs:648][E: codex-rs/rmcp-client/src/oauth/resolved_store.rs:167][E: codex-rs/rmcp-client/src/oauth/store_lock.rs:21]
- Refresh is an owned, serialized read-refresh-write transaction: after acquiring the credential lock it rereads the pinned authority, adopts a newer winner, enforces an independent 45-second provider bound, persists before exposing the rotated credential, and fails closed on persistence errors。[E: codex-rs/rmcp-client/src/oauth/refresh_transaction.rs:36][E: codex-rs/rmcp-client/src/oauth/refresh_transaction.rs:59][E: codex-rs/rmcp-client/src/oauth/refresh_transaction.rs:104][E: codex-rs/rmcp-client/src/oauth/refresh_transaction.rs:109][E: codex-rs/rmcp-client/src/oauth/refresh_transaction.rs:255]

## Runtime hooks

- Auth-status discovery resolves the environment-specific HTTP client first；local discovery uses a capped timeout, executor-owned discovery can request its environment timeout。A non-local server configured with hosted ChatGPT auth is `Unsupported` unless it also provides explicit HTTP authorization, preventing host session credentials from crossing the environment boundary。[E: codex-rs/codex-mcp/src/mcp/auth.rs:268][E: codex-rs/codex-mcp/src/mcp/auth.rs:352][E: codex-rs/codex-mcp/src/mcp/auth.rs:356]
- Streamable HTTP pending transport loads stored tokens only when the credential store is not `Disabled` and no configured bearer token, runtime auth provider, or Authorization header is present；transport rebuilds reread only the lifecycle-pinned store instead of reevaluating `Auto`。[E: codex-rs/rmcp-client/src/rmcp_client.rs:1765][E: codex-rs/rmcp-client/src/rmcp_client.rs:1821][E: codex-rs/rmcp-client/src/rmcp_client.rs:1822][E: codex-rs/rmcp-client/src/rmcp_client.rs:1823][E: codex-rs/rmcp-client/src/rmcp_client.rs:1824][E: codex-rs/rmcp-client/src/rmcp_client.rs:1837][E: codex-rs/rmcp-client/src/rmcp_client.rs:1847]
- Stored tokens create an OAuth transport plus an OAuth runtime; if metadata discovery reports `NoAuthorizationSupport`, Codex falls back to bearer-token auth using the stored access token.[E: codex-rs/rmcp-client/src/rmcp_client.rs:1888][E: codex-rs/rmcp-client/src/rmcp_client.rs:1908][E: codex-rs/rmcp-client/src/rmcp_client.rs:1918]
- 刷新所有权在连接生命周期内固定：`McpOAuthRefreshMode::Legacy`（默认）沿用 Codex 自己的 `OAuthPersistor`，`Coordinated` 让 RMCP 通过 Codex 的 credential store 协调刷新。[E: codex-rs/rmcp-client/src/oauth_refresh_mode.rs:8][E: codex-rs/rmcp-client/src/oauth_refresh_mode.rs:10][E: codex-rs/rmcp-client/src/oauth/runtime.rs:26][E: codex-rs/rmcp-client/src/rmcp_client.rs:2555]
- RMCP operations await `refresh_oauth_if_needed` before their active-time operation timeout begins；refresh failures propagate (for tool calls, as an authentication-required result), while successful operations run `persist_oauth_tokens` afterward（仅 `Legacy` runtime 需要）。[E: codex-rs/rmcp-client/src/rmcp_client.rs:960][E: codex-rs/rmcp-client/src/rmcp_client.rs:1020][E: codex-rs/rmcp-client/src/rmcp_client.rs:1347][E: codex-rs/rmcp-client/src/rmcp_client.rs:1348][E: codex-rs/rmcp-client/src/rmcp_client.rs:1735][E: codex-rs/rmcp-client/src/rmcp_client.rs:1744][E: codex-rs/rmcp-client/src/rmcp_client.rs:1746]

## Sources

- codex-rs/rmcp-client/src/oauth.rs
- codex-rs/config/src/mcp_types.rs
- codex-rs/config/src/types.rs
- codex-rs/rmcp-client/src/lib.rs
- codex-rs/rmcp-client/src/oauth_refresh_mode.rs
- codex-rs/rmcp-client/src/oauth/runtime.rs
- codex-rs/rmcp-client/src/oauth/resolved_store.rs
- codex-rs/rmcp-client/src/oauth/refresh_transaction.rs
- codex-rs/rmcp-client/src/oauth/store_lock.rs
- codex-rs/rmcp-client/src/auth_status.rs
- codex-rs/rmcp-client/src/oauth_http_client.rs
- codex-rs/rmcp-client/src/oauth_client_registration.rs
- codex-rs/rmcp-client/src/perform_oauth_login.rs
- codex-rs/rmcp-client/src/rmcp_client.rs
- codex-rs/codex-mcp/src/mcp/auth.rs
- codex-rs/codex-mcp/src/rmcp_client.rs

## 相关

- [MCP client runtime](client.md)
- [MCP transports](transports.md)
- [认证流程](../config-auth/auth-flows.md)
- [MCP 与工具设置](../../surface/config/mcp-tools.md)
