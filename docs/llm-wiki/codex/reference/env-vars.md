---
id: ref.env-vars
title: 环境变量索引
kind: reference
tier: T3
source: [codex-rs/exec-server-cli/src/command.rs, codex-rs/app-server/src/request_processors/account_processor/bedrock_setup.rs, codex-rs/model-provider/src/gcp/mod.rs, codex-rs/app-server/src/request_processors/account_processor/gcp_setup.rs, codex-rs/login/src/auth/personal_access_token.rs, codex-rs/login/src/auth/agent_identity.rs, codex-rs/core/src/thread_manager.rs, codex-rs/connectors/src/lib.rs, codex-rs/message-board-mcp/src/main.rs, codex-rs/core/src/exec_env.rs, codex-rs/core/src/unified_exec/process_manager.rs, codex-rs/apply-patch/src/lib.rs, codex-rs/git-utils/src/apply.rs, codex-rs/network-proxy/src/upstream.rs, codex-rs/network-proxy/src/attribution.rs, codex-rs/core/src/shell_snapshot.rs, codex-rs/core/src/tools/runtimes/mod.rs, codex-rs/network-proxy/src/credential_broker/providers/openai.rs, codex-rs/exec-server/src/trace_context.rs, codex-rs/sandboxing/src/manager.rs, codex-rs/windows-sandbox-rs/src/service_identity.rs, codex-rs/rollout-trace/src/thread.rs, codex-rs/analytics/src/analytics_capture.rs, codex-rs/app-server/src/lib.rs, codex-rs/otel/src/metrics/client.rs, codex-rs/cli/src/doctor.rs, codex-rs/app-server-transport/src/daemon_shutdown.rs, codex-rs/app-server-transport/src/lib.rs, codex-rs/app-server-daemon/src/telemetry.rs, codex-rs/app-server-daemon/src/update_loop.rs, codex-rs/build-info/src/lib.rs, codex-rs/cli/src/doctor/runtime.rs, codex-rs/core/src/statsig.rs, codex-rs/bwrap/build.rs, codex-rs/linux-sandbox/src/bundled_bwrap.rs, codex-rs/plugin-materialization/src/remote_bundle.rs, codex-rs/app-server/src/request_processors/account_processor/rate_limit_resets.rs, codex-rs/app-server/src/bin/exec_server.rs, codex-rs/websocket-auth/src/lib.rs, codex-rs/login/src/auth/manager.rs, codex-rs/login/src/auth/workload_identity.rs, codex-rs/protocol/src/shell_environment.rs, codex-rs/workload-identity/src/lib.rs, codex-rs/model-provider-info/src/lib.rs, codex-rs/model-provider/src/amazon_bedrock/auth.rs, codex-rs/utils/home-dir/src/lib.rs, codex-rs/app-server/src/main.rs, codex-rs/app-server/src/request_processors/account_processor.rs, codex-rs/cli/src/main.rs, codex-rs/core/src/spawn.rs, codex-rs/exec-server/src/lib.rs, codex-rs/exec-server/src/environment.rs, codex-rs/exec-server/src/environment_provider.rs, codex-rs/http-client/src/custom_ca.rs, codex-rs/codex-mcp/src/mcp/mod.rs, codex-rs/codex-mcp/src/connection_manager.rs, codex-rs/rmcp-client/src/protocol_mode.rs, codex-rs/rmcp-client/src/rmcp_client.rs, codex-rs/network-proxy/src/proxy.rs, codex-rs/network-proxy/src/runtime.rs, codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs, codex-rs/terminal-detection/src/lib.rs, codex-rs/app-server/src/voice_backend.rs, codex-rs/plugin-materialization/src/reconcile.rs, codex-rs/shell-command/src/shell_detect.rs, codex-rs/codex-mcp/src/parent_socket.rs, codex-rs/ext/guardian-v2/src/async_scorer/startup.rs, codex-rs/tui/src/external_editor.rs, codex-rs/tui/src/clipboard_copy.rs, codex-rs/install-context/src/lib.rs, codex-rs/state/src/lib.rs, codex-rs/core/src/config/mod.rs, codex-rs/config/src/config_toml.rs, codex-rs/utils/absolute-path/src/lib.rs, codex-rs/utils/cargo-bin/src/lib.rs, codex-rs/otel/src/trace_context.rs]
symbols: [OPENAI_API_KEY_ENV_VAR, CODEX_API_KEY_ENV_VAR, CODEX_ACCESS_TOKEN_ENV_VAR, CLIENT_ID_OVERRIDE_ENV_VAR, REFRESH_TOKEN_URL_OVERRIDE_ENV_VAR, REVOKE_TOKEN_URL_OVERRIDE_ENV_VAR, AWS_BEARER_TOKEN_BEDROCK_ENV_VAR, AWS_REGION_ENV_VAR, AWS_DEFAULT_REGION_ENV_VAR, CODEX_SANDBOX_NETWORK_DISABLED_ENV_VAR, CODEX_SANDBOX_ENV_VAR, CODEX_EXEC_SERVER_URL_ENV_VAR, CODEX_EXEC_SERVER_NOISE_REGISTRY_URL_ENV_VAR, CODEX_EXEC_SERVER_NOISE_ENVIRONMENT_ID_ENV_VAR, CODEX_EXEC_SERVER_NOISE_AUTH_TOKEN_ENV_VAR, CODEX_EXEC_SERVER_NOISE_CHATGPT_ACCOUNT_ID_ENV_VAR, CODEX_EXEC_SERVER_EXIT_ON_STDIN_CLOSE_ENV_VAR, CODEX_CA_CERT_ENV, SSL_CERT_FILE_ENV, CODEX_CONNECTORS_TOKEN_ENV_VAR, PROXY_URL_ENV_KEYS, PROXY_ACTIVE_ENV_KEY, ALLOW_LOCAL_BINDING_ENV_KEY, SQLITE_HOME_ENV]
related: [config.auth-account, config.model-provider, config.approval-sandbox, subsys.platform.network-proxy, ref.crate-index]
evidence: explicit
status: verified
updated: c38deaad74
---

> 本节点列出 Codex 源码中对 runtime/config/debug/test 有可见行为的环境变量；每个变量行都标注读取或常量定义位置，debug-only/test-only 变量显式标明适用范围。[I]

WebSocket 入站鉴权在 crate `websocket-auth` 走 CLI flags（`--ws-auth` / `--ws-token-file`），不是环境变量。[E: codex-rs/websocket-auth/src/lib.rs:31][E: codex-rs/websocket-auth/src/lib.rs:34][E: codex-rs/websocket-auth/src/lib.rs:38]

## 能回答的问题

- Codex auth 和 provider 读取哪些 API key / organization / project 环境变量?
- `CODEX_HOME`、state DB、managed config 和 app-server debug hooks 如何工作?
- sandbox、exec-server、network proxy、custom CA、MCP connector token 使用哪些变量?
- keyboard enhancement、editor、terminal detection 读哪些变量?
- 哪些变量只用于 debug/test/build support?

## Auth / provider 环境变量

| Variable | Scope | 行为 | 定义/读取处 |
|---|---|---|---|
| `OPENAI_API_KEY` | Auth/API key | `read_openai_api_key_from_env()` 读取并 trim，空字符串被过滤。[E: codex-rs/login/src/auth/manager.rs:1070][E: codex-rs/login/src/auth/manager.rs:1074][E: codex-rs/login/src/auth/manager.rs:1075][E: codex-rs/login/src/auth/manager.rs:1077][E: codex-rs/login/src/auth/manager.rs:1078] | `login/src/auth/manager.rs` |
| `CODEX_API_KEY` | Auth/API key | `read_codex_api_key_from_env()` 读取 Codex-specific API key。[E: codex-rs/login/src/auth/manager.rs:1071][E: codex-rs/login/src/auth/manager.rs:1081][E: codex-rs/login/src/auth/manager.rs:1082] | `login/src/auth/manager.rs` |
| `CODEX_ACCESS_TOKEN` | Auth/API key | `read_codex_access_token_from_env()` 读取非空 Codex access token。[E: codex-rs/login/src/auth/manager.rs:1072][E: codex-rs/login/src/auth/manager.rs:1085][E: codex-rs/login/src/auth/manager.rs:1086] | `login/src/auth/manager.rs` |
| `CODEX_REFRESH_TOKEN_URL_OVERRIDE` | Auth debug/config override | 覆盖 OAuth refresh token endpoint；未设置时用账号 OAuth provenance 的 issuer 拼 `/oauth/token`，再回退默认 URL。[E: codex-rs/login/src/auth/manager.rs:263][E: codex-rs/login/src/auth/manager.rs:2032] | `codex-rs/login/src/auth/manager.rs` |
| `CODEX_REVOKE_TOKEN_URL_OVERRIDE` | Auth debug/config override | OAuth revoke token endpoint override constant。[E: codex-rs/login/src/auth/manager.rs:264] | `login/src/auth/manager.rs` |
| `CODEX_APP_SERVER_LOGIN_CLIENT_ID` | Auth/app-server login override | overrides the OAuth client id when set to a non-empty value。[E: codex-rs/login/src/auth/manager.rs:265][E: codex-rs/login/src/auth/manager.rs:2025][E: codex-rs/login/src/auth/manager.rs:2027] | `login/src/auth/manager.rs` |
| `OPENAI_ORGANIZATION` | OpenAI provider headers | mapped to `OpenAI-Organization` HTTP header in provider info。[E: codex-rs/model-provider-info/src/lib.rs:612] | `model-provider-info/src/lib.rs` |
| `OPENAI_PROJECT` | OpenAI provider headers | mapped to `openai-project` HTTP header (`OPENAI_PROJECT_HEADER`) in provider info。[E: codex-rs/model-provider-info/src/lib.rs:615][E: codex-rs/model-provider-info/src/lib.rs:616] | `codex-rs/model-provider-info/src/lib.rs` |
| `CODEX_OSS_PORT` | OSS provider experimental | used to build default OSS base URL port when non-empty and parseable; comment marks `CODEX_OSS_` variables experimental。[E: codex-rs/model-provider-info/src/lib.rs:935] | `model-provider-info/src/lib.rs` |
| `CODEX_OSS_BASE_URL` | OSS provider experimental | overrides default OSS base URL when non-empty。[E: codex-rs/model-provider-info/src/lib.rs:942] | `model-provider-info/src/lib.rs` |
| `AWS_BEARER_TOKEN_BEDROCK` | Amazon Bedrock provider | 在 managed Bedrock auth 未提供时读取非空 env bearer token；若两者都没有则回退 AWS SDK auth。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:29][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:82][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:140] | `model-provider/src/amazon_bedrock/auth.rs` |
| `AWS_REGION` | Amazon Bedrock provider | env bearer-token region fallback；优先级在 `model_providers.amazon-bedrock.aws.region` 之后、`AWS_DEFAULT_REGION` 之前。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:32][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:258] | `model-provider/src/amazon_bedrock/auth.rs` |
| `AWS_DEFAULT_REGION` | Amazon Bedrock provider | env bearer-token region 的末级 fallback；三处都缺失时返回 fatal configuration error。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:33][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:259][E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:263] | `model-provider/src/amazon_bedrock/auth.rs` |
| `OPENAI_FEDERATION_RULE_ID` | Workload identity | 与 `OPENAI_IDENTITY_TOKEN_FILE`、`OPENAI_IDENTITY_TOKEN_SOURCE`、`OPENAI_SPIFFE_AUDIENCE`、`OPENAI_SPIFFE_ID` 一起作为 process marker；任一 marker 选中 workload identity，部分配置会校验失败而不是回退。[E: codex-rs/protocol/src/shell_environment.rs:10][E: codex-rs/login/src/auth/workload_identity.rs:302][E: codex-rs/login/src/auth/workload_identity.rs:143] | `protocol/src/shell_environment.rs`, `login/src/auth/workload_identity.rs` |
| `OPENAI_IDENTITY_TOKEN_FILE` | Workload identity | workload identity assertion file 路径；必须是绝对路径。[E: codex-rs/protocol/src/shell_environment.rs:11][E: codex-rs/login/src/auth/workload_identity.rs:210] | `protocol/src/shell_environment.rs` |
| `OPENAI_WORKLOAD_IDENTITY_CONTEXT` | Workload identity | optional workload identity context；它本身不是选择 workload identity 的 marker。[E: codex-rs/protocol/src/shell_environment.rs:16][E: codex-rs/login/src/auth/workload_identity.rs:302] | `protocol/src/shell_environment.rs` |
| `OPENAI_IDENTITY_TOKEN_SOURCE`, `OPENAI_SPIFFE_AUDIENCE`, `OPENAI_SPIFFE_ID`, `SPIFFE_ENDPOINT_SOCKET` | Workload identity (SPIFFE) | workload identity 的 token source / SPIFFE 相关变量名；前三个在 `NON_INHERITABLE_ENV_VARS` 里，model-reachable 子进程不得继承（`SPIFFE_ENDPOINT_SOCKET` 不在该列表）。[E: codex-rs/protocol/src/shell_environment.rs:12][E: codex-rs/protocol/src/shell_environment.rs:13][E: codex-rs/protocol/src/shell_environment.rs:14][E: codex-rs/protocol/src/shell_environment.rs:15][E: codex-rs/protocol/src/shell_environment.rs:19] | `codex-rs/protocol/src/shell_environment.rs` |

## Home / app-server / plugin 环境变量

| Variable | Scope | 行为 | 定义/读取处 |
|---|---|---|---|
| `CODEX_HOME` | Config/storage root | `find_codex_home()` honors non-empty `CODEX_HOME`; set value must exist, be directory, and is canonicalized; unset defaults to `~/.codex` without existence check。[E: codex-rs/utils/home-dir/src/lib.rs:14][E: codex-rs/utils/home-dir/src/lib.rs:16][E: codex-rs/utils/home-dir/src/lib.rs:24][E: codex-rs/utils/home-dir/src/lib.rs:26][E: codex-rs/utils/home-dir/src/lib.rs:37][E: codex-rs/utils/home-dir/src/lib.rs:43][E: codex-rs/utils/home-dir/src/lib.rs:59] | `utils/home-dir/src/lib.rs` |
| `CODEX_APP_SERVER_MANAGED_CONFIG_PATH` | app-server debug-only test hook | debug builds can point app-server at a temporary managed config path。[E: codex-rs/app-server/src/main.rs:28][E: codex-rs/app-server/src/main.rs:110][E: codex-rs/app-server/src/main.rs:113][E: codex-rs/app-server/src/main.rs:114][E: codex-rs/app-server/src/main.rs:170][E: codex-rs/app-server/src/main.rs:171][E: codex-rs/app-server/src/main.rs:173][E: codex-rs/app-server/src/main.rs:177] | `app-server/src/main.rs` |
| `CODEX_APP_SERVER_DISABLE_MANAGED_CONFIG` | app-server debug-only test hook | debug builds treat `1/true/TRUE/yes/YES` as disabling managed config。[E: codex-rs/app-server/src/main.rs:29][E: codex-rs/app-server/src/main.rs:110][E: codex-rs/app-server/src/main.rs:159][E: codex-rs/app-server/src/main.rs:160][E: codex-rs/app-server/src/main.rs:162][E: codex-rs/app-server/src/main.rs:163] | `app-server/src/main.rs` |
| `CODEX_APP_SERVER_LOGIN_ISSUER` | app-server login issuer override (release-visible) | non-empty env value overrides the login issuer in all builds (not `debug_assertions`-gated)。[E: codex-rs/app-server/src/request_processors/account_processor.rs:51][E: codex-rs/app-server/src/request_processors/account_processor.rs:680] | `app-server/src/request_processors/account_processor.rs` |
| `CODEX_VOICE_BACKEND_URL` | app-server realtime voice | Voice Backend observer 的 endpoint 变量名。[E: codex-rs/app-server/src/voice_backend.rs:12] | `codex-rs/app-server/src/voice_backend.rs` |
| `CODEX_MAX_PARALLEL_PLUGIN_DOWNLOADS` | plugin materialization | 插件下载并发度；缺省或不可解析为 1，并 clamp 到 1–8。[E: codex-rs/plugin-materialization/src/reconcile.rs:46][E: codex-rs/plugin-materialization/src/reconcile.rs:50] | `codex-rs/plugin-materialization/src/reconcile.rs` |

## Execution / sandbox / network 环境变量

| Variable | Scope | 行为 | 定义/读取处 |
|---|---|---|---|
| `CODEX_SANDBOX_NETWORK_DISABLED` | spawned process sandbox marker | child process env marker for Codex-spawned shell calls with restricted network sandbox。[E: codex-rs/core/src/spawn.rs:21] | `core/src/spawn.rs` |
| `CODEX_SANDBOX` | spawned process sandbox marker | set when process runs under sandbox; comment states current macOS value is `seatbelt` but may change。[E: codex-rs/core/src/spawn.rs:26] | `core/src/spawn.rs` [I] |
| `CODEX_SESSION_ID`, `CODEX_THREAD_ID`, `CODEX_TOOL_CALL_ID` | spawned process identity | Codex 给子进程暴露 session / thread / tool call 标识时使用的变量名。[E: codex-rs/protocol/src/shell_environment.rs:6][E: codex-rs/protocol/src/shell_environment.rs:7][E: codex-rs/protocol/src/shell_environment.rs:8] | `codex-rs/protocol/src/shell_environment.rs` |
| `NODE_REPL_AUTH_TOKEN`, `CODEX_GUARDIAN_DECISIONS_API_KEY` | non-inheritable secrets | model-reachable 子进程不得继承；Guardian decisions 在 `CODEX_GUARDIAN_DECISIONS_API_KEY` 存在时把它当 API key 使用。[E: codex-rs/protocol/src/shell_environment.rs:21][E: codex-rs/protocol/src/shell_environment.rs:22][E: codex-rs/ext/guardian-v2/src/async_scorer/startup.rs:74] | `codex-rs/protocol/src/shell_environment.rs` |
| `CODEX_POWERSHELL_PATH` | shell detection (Windows) | Windows 上指定默认 user shell 的 PowerShell 路径。[E: codex-rs/shell-command/src/shell_detect.rs:372] | `codex-rs/shell-command/src/shell_detect.rs` |
| `CODEX_MCP_PARENT_PID`, `CODEX_MCP_PARENT_BINDING` | MCP parent socket | 只有 `CODEX_MCP_PARENT_PID` 指向直接父进程时，才解析继承来的 `CODEX_MCP_PARENT_BINDING` JSON。[E: codex-rs/codex-mcp/src/parent_socket.rs:33][E: codex-rs/codex-mcp/src/parent_socket.rs:35] | `codex-rs/codex-mcp/src/parent_socket.rs` |
| `CODEX_EXEC_SERVER_URL` | execution environments | websocket URL creates remote environment and makes it default; value `none` disables default environment access。[E: codex-rs/exec-server/src/environment.rs:65][E: codex-rs/exec-server/src/environment_provider.rs:74] | `exec-server/src/environment.rs`, `exec-server/src/environment_provider.rs` |
| `CODEX_EXEC_SERVER_NOISE_REGISTRY_URL` | Noise remote execution | Noise rendezvous registry URL；必须与 environment id、auth token 同时提供，否则 remote environment config fail closed。[E: codex-rs/exec-server/src/environment.rs:66][E: codex-rs/exec-server/src/environment.rs:687][E: codex-rs/exec-server/src/environment.rs:708] | `exec-server/src/environment.rs` |
| `CODEX_EXEC_SERVER_NOISE_ENVIRONMENT_ID` | Noise remote execution | Noise rendezvous environment identity；与 registry URL、auth token 构成 required triple。[E: codex-rs/exec-server/src/environment.rs:68][E: codex-rs/exec-server/src/environment.rs:688][E: codex-rs/exec-server/src/environment.rs:709] | `exec-server/src/environment.rs` |
| `CODEX_EXEC_SERVER_NOISE_AUTH_TOKEN` | Noise remote execution | Noise rendezvous registration token；required triple 缺一项就拒绝配置。[E: codex-rs/protocol/src/shell_environment.rs:9][E: codex-rs/exec-server/src/environment.rs:689][E: codex-rs/exec-server/src/environment.rs:710] | `exec-server/src/environment.rs` |
| `CODEX_EXEC_SERVER_NOISE_CHATGPT_ACCOUNT_ID` | Noise remote execution | optional ChatGPT account id，随 Noise rendezvous config 传入；不属于 required triple。[E: codex-rs/exec-server/src/environment.rs:70][E: codex-rs/exec-server/src/environment.rs:690] | `exec-server/src/environment.rs` |
| `CODEX_EXEC_SERVER_EXIT_ON_STDIN_CLOSE` | remote exec-server parent lifetime | `--exit-on-stdin-close` 的 env 形式；为 true 时要求 remote 模式，以 stdin 关闭作为父进程生命周期信号。[E: codex-rs/exec-server/src/lib.rs:70][E: codex-rs/exec-server/src/lib.rs:71][E: codex-rs/exec-server-cli/src/command.rs:181][E: codex-rs/exec-server-cli/src/command.rs:182][E: codex-rs/exec-server-cli/src/command.rs:246] | `exec-server/src/lib.rs`, `exec-server-cli/src/command.rs` |
| `CODEX_CA_CERTIFICATE` | TLS custom CA | Codex-specific CA bundle path; wins over `SSL_CERT_FILE`。[E: codex-rs/http-client/src/custom_ca.rs:63][E: codex-rs/http-client/src/custom_ca.rs:391][E: codex-rs/http-client/src/custom_ca.rs:394] | `http-client/src/custom_ca.rs` |
| `SSL_CERT_FILE` | TLS custom CA fallback | fallback CA bundle env when `CODEX_CA_CERTIFICATE` is unset/empty。[E: codex-rs/http-client/src/custom_ca.rs:64][E: codex-rs/http-client/src/custom_ca.rs:391][E: codex-rs/http-client/src/custom_ca.rs:394] | `http-client/src/custom_ca.rs` |
| `CODEX_CONNECTORS_TOKEN` | MCP apps connector auth | non-empty or non-Unicode value marks Codex apps MCP bearer token env var as present。[E: codex-rs/codex-mcp/src/mcp/mod.rs:75][E: codex-rs/codex-mcp/src/mcp/mod.rs:681][E: codex-rs/codex-mcp/src/mcp/mod.rs:682] | `codex-mcp/src/mcp/mod.rs` |
| `CODEX_MCP_PROTOCOL_VERSION` | configured stdio MCP server compatibility selector | 非 `Legacy` 模式下，精确值 `2026-07-28` 选 2026-07-28 lifecycle，其他值报 `InvalidInput`；缺失时 `V20260728` 回退 legacy，`DiscoverLocalStdio` 保持 discover；`Legacy` 模式不解释该值。[E: codex-rs/rmcp-client/src/protocol_mode.rs:48][E: codex-rs/rmcp-client/src/protocol_mode.rs:52][E: codex-rs/rmcp-client/src/protocol_mode.rs:51][E: codex-rs/rmcp-client/src/protocol_mode.rs:53][E: codex-rs/rmcp-client/src/rmcp_client.rs:718] | `codex-rs/rmcp-client/src/protocol_mode.rs` |
| `HTTP_PROXY`, `HTTPS_PROXY`, `WS_PROXY`, `WSS_PROXY`, `ALL_PROXY`, `FTP_PROXY`, `YARN_HTTP_PROXY`, `YARN_HTTPS_PROXY`, `NPM_CONFIG_HTTP_PROXY`, `NPM_CONFIG_HTTPS_PROXY`, `NPM_CONFIG_PROXY`, `BUNDLE_HTTP_PROXY`, `BUNDLE_HTTPS_PROXY`, `PIP_PROXY`, `DOCKER_HTTP_PROXY`, `DOCKER_HTTPS_PROXY` | managed network proxy | `PROXY_URL_ENV_KEYS` lists proxy URL vars; managed proxy code detects them and overrides HTTP/WS/no-proxy/all-proxy/FTP proxy variables for child process env。[E: codex-rs/network-proxy/src/proxy.rs:823][E: codex-rs/network-proxy/src/proxy.rs:824][E: codex-rs/network-proxy/src/proxy.rs:825][E: codex-rs/network-proxy/src/proxy.rs:828][E: codex-rs/network-proxy/src/proxy.rs:967] | `network-proxy/src/proxy.rs` |
| `ALL_PROXY`, `all_proxy` | managed network proxy | `ALL_PROXY_ENV_KEYS` captures uppercase/lowercase all-proxy variants。[E: codex-rs/network-proxy/src/proxy.rs:842] | `network-proxy/src/proxy.rs` |
| `CODEX_NETWORK_PROXY_ACTIVE` | managed network proxy marker | `PROXY_ACTIVE_ENV_KEY` marker inserted into proxy env key set and written as `"1"` in managed proxy env。[E: codex-rs/network-proxy/src/proxy.rs:843][E: codex-rs/network-proxy/src/proxy.rs:855][E: codex-rs/network-proxy/src/proxy.rs:999] | `network-proxy/src/proxy.rs` |
| `CODEX_NETWORK_ALLOW_LOCAL_BINDING` | managed network proxy marker | network proxy allow-local-binding env key。[E: codex-rs/network-proxy/src/proxy.rs:844][E: codex-rs/network-proxy/src/proxy.rs:858][E: codex-rs/network-proxy/src/proxy.rs:1001] | `network-proxy/src/proxy.rs` |
| `ELECTRON_GET_USE_PROXY` | managed network proxy / Electron integration | Electron proxy env key constant is part of proxy env handling and is written as `"true"` for managed proxy env。[E: codex-rs/network-proxy/src/proxy.rs:850][E: codex-rs/network-proxy/src/proxy.rs:862][E: codex-rs/network-proxy/src/proxy.rs:1047] | `network-proxy/src/proxy.rs` |
| `NODE_USE_ENV_PROXY` | managed network proxy / Node.js integration | Node.js built-in HTTP clients only honor proxy env vars when this marker is set, so managed proxy env writes it as `"1"`。[E: codex-rs/network-proxy/src/proxy.rs:851][E: codex-rs/network-proxy/src/proxy.rs:863][E: codex-rs/network-proxy/src/proxy.rs:1051] | `network-proxy/src/proxy.rs` |
| `GIT_SSH_COMMAND` | network proxy on macOS/test | macOS/test-specific Git SSH command env key constant。[E: codex-rs/network-proxy/src/proxy.rs:853][E: codex-rs/network-proxy/src/proxy.rs:927] | `network-proxy/src/proxy.rs` |
| `NO_PROXY`, `no_proxy`, `npm_config_noproxy`, `NPM_CONFIG_NOPROXY`, `YARN_NO_PROXY`, `BUNDLE_NO_PROXY` | managed network proxy exclusions | `NO_PROXY_ENV_KEYS` lists no-proxy exclusion variables。[E: codex-rs/network-proxy/src/proxy.rs:932][E: codex-rs/network-proxy/src/proxy.rs:933][E: codex-rs/network-proxy/src/proxy.rs:934][E: codex-rs/network-proxy/src/proxy.rs:887][E: codex-rs/network-proxy/src/proxy.rs:888][E: codex-rs/network-proxy/src/proxy.rs:889][E: codex-rs/network-proxy/src/proxy.rs:890] | `network-proxy/src/proxy.rs` |

## TUI / terminal 环境变量

| Variable | Scope | 行为 | 定义/读取处 |
|---|---|---|---|
| `CODEX_TUI_DISABLE_KEYBOARD_ENHANCEMENT` | TUI keyboard | `1/true/yes` 禁用、`0/false` 等显式保留 keyboard enhancement；未设置时 WSL 下检测到 VS Code 或无法判定也会禁用。[E: codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs:22][E: codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs:65][E: codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs:84] | `codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs` |
| `TERM_PROGRAM` | TUI terminal detection | 用于识别 VS Code 终端；WSL 下通过 `cmd.exe /c set TERM_PROGRAM` 探测 Windows 侧。[E: codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs:144][E: codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs:205] | `codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs` |
| `VISUAL`, `EDITOR` | external editor | external editor resolution prefers `VISUAL` over `EDITOR`。[E: codex-rs/tui/src/external_editor.rs:42][E: codex-rs/tui/src/external_editor.rs:43] | `tui/src/external_editor.rs` |
| `SSH_TTY`, `SSH_CONNECTION` | SSH detection | 任一变量存在即判定为 SSH session。[E: codex-rs/terminal-detection/src/lib.rs:270] | `codex-rs/terminal-detection/src/lib.rs` |

## Dev / test / build support 环境变量

| Variable | Scope | 行为 | 定义/读取处 |
|---|---|---|---|
| `CODEX_MANAGED_BY_VITE_PLUS` | install context | presence marks install context as managed by Vite+，优先级最高。[E: codex-rs/install-context/src/lib.rs:131] | `install-context/src/lib.rs` |
| `CODEX_MANAGED_BY_PNPM` | install context | presence marks install context as managed by pnpm；它优先于 npm/bun markers，但低于 `CODEX_MANAGED_BY_VITE_PLUS`。[E: codex-rs/install-context/src/lib.rs:133] | `install-context/src/lib.rs` |
| `CODEX_MANAGED_BY_NPM` | install context | presence marks install context as managed by npm。[E: codex-rs/install-context/src/lib.rs:135] | `install-context/src/lib.rs` |
| `CODEX_MANAGED_BY_BUN` | install context | presence marks install context as managed by bun。[E: codex-rs/install-context/src/lib.rs:137] | `install-context/src/lib.rs` |
| `CODEX_APP_SERVER_DEV_OPEN_APP_URL` | app-server login (debug only) | debug build 中覆盖 hosted login success page 的 open-app URL；空值忽略，非法 URL 作为 internal error 返回。[E: codex-rs/app-server/src/request_processors/account_processor.rs:53][E: codex-rs/app-server/src/request_processors/account_processor.rs:54] | `app-server/src/request_processors/account_processor.rs` |
| `CODEX_SQLITE_HOME` | state DB | overrides SQLite state database home directory when `config.toml` `sqlite_home` is absent; relative env value is resolved against cwd, otherwise default is `$CODEX_HOME`。[E: codex-rs/state/src/lib.rs:156][E: codex-rs/core/src/config/mod.rs:313][E: codex-rs/config/src/config_toml.rs:393] | `state/src/lib.rs`, `core/src/config/mod.rs`, `config/src/config_toml.rs` |
| `CODEX_ABSOLUTE_PATH_REMOVED_CWD_CHILD` | test-only absolute path utility | ignored test child process uses this variable in the removed-current-directory absolute path test。[E: codex-rs/utils/absolute-path/src/lib.rs:444][E: codex-rs/utils/absolute-path/src/lib.rs:455] | `utils/absolute-path/src/lib.rs` |
| `BAZEL_PACKAGE` | build/runfiles | compile-time env var used by Bazel runfile resolution。[E: codex-rs/utils/cargo-bin/src/lib.rs:150] | `utils/cargo-bin/src/lib.rs` |
| `CODEX_REPO_ROOT_MARKER` | build/runfiles | compile-time env var used to locate repo root marker under Bazel runfiles。[E: codex-rs/utils/cargo-bin/src/lib.rs:204][E: codex-rs/utils/cargo-bin/src/lib.rs:209] | `utils/cargo-bin/src/lib.rs` |
| `TRACEPARENT`, `TRACESTATE` | OpenTelemetry trace context | W3C trace context env variable names。[E: codex-rs/otel/src/trace_context.rs:21][E: codex-rs/otel/src/trace_context.rs:22] | `otel/src/trace_context.rs` |

## 其它 override / 内部传递 / 构建变量

下表不含 test server 二进制专用变量（如 `MCP_TEST_*`、`CODEX_WINE_*`）和通用 OS / 终端探测变量（`HOME`、`PATH`、`TERM`、`TMUX`、`WSL_DISTRO_NAME`、`WAYLAND_DISPLAY` 等）。

| Variable | Scope | 行为 | 定义/读取处 |
|---|---|---|---|
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Amazon Bedrock | 两者都非空且没有更高优先级的 bearer token 时，Bedrock auth 来源判为环境 AWS 凭证；app-server Bedrock setup 也据此报告可用凭证。[E: codex-rs/model-provider/src/amazon_bedrock/auth.rs:84][E: codex-rs/app-server/src/request_processors/account_processor/bedrock_setup.rs:45][E: codex-rs/app-server/src/request_processors/account_processor/bedrock_setup.rs:46] | `model-provider/src/amazon_bedrock/auth.rs`, `app-server/src/request_processors/account_processor/bedrock_setup.rs` |
| `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` | Google Cloud Vertex provider | project / location 来源；location 缺省常量为 `global`。[E: codex-rs/model-provider/src/gcp/mod.rs:31][E: codex-rs/model-provider/src/gcp/mod.rs:32][E: codex-rs/model-provider/src/gcp/mod.rs:33][E: codex-rs/model-provider/src/gcp/mod.rs:72][E: codex-rs/model-provider/src/gcp/mod.rs:73] | `model-provider/src/gcp/mod.rs` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Google Cloud setup | app-server GCP setup 在默认 gcloud 路径下用它定位 credential file。[E: codex-rs/app-server/src/request_processors/account_processor/gcp_setup.rs:160] | `app-server/src/request_processors/account_processor/gcp_setup.rs` |
| `CODEX_AUTHAPI_BASE_URL` | Auth override | 覆盖 personal access token whoami 使用的 AuthAPI base URL。[E: codex-rs/login/src/auth/personal_access_token.rs:12][E: codex-rs/login/src/auth/personal_access_token.rs:57] | `login/src/auth/personal_access_token.rs` |
| `CODEX_AGENT_IDENTITY_AUTHAPI_BASE_URL`, `CODEX_AGENT_IDENTITY_JWKS_BASE_URL` | Auth override | 覆盖 agent identity 的 AuthAPI / JWKS base URL。[E: codex-rs/login/src/auth/agent_identity.rs:29][E: codex-rs/login/src/auth/agent_identity.rs:30][E: codex-rs/login/src/auth/agent_identity.rs:33][E: codex-rs/login/src/auth/agent_identity.rs:51] | `login/src/auth/agent_identity.rs` |
| `CODEX_INTERNAL_ORIGINATOR_OVERRIDE` | internal | 覆盖请求 originator。[E: codex-rs/core/src/thread_manager.rs:2648] | `core/src/thread_manager.rs` |
| `CODEX_APP_SERVER_CHATGPT_BASE_URL` | connector install link | 生成 connector 安装链接时使用的 ChatGPT origin，缺省 `https://chatgpt.com`。[E: codex-rs/connectors/src/lib.rs:492][E: codex-rs/connectors/src/lib.rs:493] | `connectors/src/lib.rs` |
| `CODEX_MESSAGE_BOARD_TOKEN` | message board MCP | `message-board-mcp` 默认从该变量读取 trusted-host bearer token（变量名可用 flag 改）。[E: codex-rs/message-board-mcp/src/main.rs:30][E: codex-rs/message-board-mcp/src/main.rs:31] | `message-board-mcp/src/main.rs` |
| `CODEX_VERSION`, `CODEX_PERMISSION_PROFILE`, `CODEX_CI` | spawned process | 注入给子进程的版本号、当前 permission profile 名（仅信息用途，不是强制执行证明）和 unified exec 的 CI 标记。[E: codex-rs/core/src/exec_env.rs:16][E: codex-rs/core/src/exec_env.rs:20][E: codex-rs/core/src/exec_env.rs:47][E: codex-rs/core/src/exec_env.rs:67][E: codex-rs/core/src/unified_exec/process_manager.rs:105] | `core/src/exec_env.rs`, `core/src/unified_exec/process_manager.rs` |
| `CODEX_APPLY_PATCH_PRESERVE_LINE_ENDINGS` | apply_patch compatibility | 给旧的独立 `apply_patch` 可执行文件开启换行保留；当前实现总是保留。[E: codex-rs/apply-patch/src/lib.rs:58] | `apply-patch/src/lib.rs` |
| `CODEX_APPLY_GIT_CFG` | git apply | 逗号分隔的 `k=v`，作为额外 git config 传给 git apply。[E: codex-rs/git-utils/src/apply.rs:63][E: codex-rs/git-utils/src/apply.rs:64] | `git-utils/src/apply.rs` |
| `CODEX_TOOL_CALL_ATTRIBUTION_PROXY` | network proxy | 为 tool call 归因指定上游 proxy endpoint。[E: codex-rs/network-proxy/src/upstream.rs:85] | `network-proxy/src/upstream.rs` |
| `CODEX_NETWORK_PROXY_ATTRIBUTION`, `CODEX_WINDOWS_SANDBOX_PROXY_PORTS` | network proxy internal | Linux proxy bridge 的归因 token 交接；Windows offline sandbox setup 的 loopback proxy 端口列表。[E: codex-rs/network-proxy/src/attribution.rs:14][E: codex-rs/network-proxy/src/proxy.rs:849] | `network-proxy/src/attribution.rs`, `network-proxy/src/proxy.rs` |
| `CODEX_NETWORK_PROXY_BROKERED_CREDENTIALS`, `CODEX_NETWORK_PROXY_CREDENTIAL_BROKER_ACTIVE` | credential broker internal | brokered credential 相关的子进程 env 标记。[E: codex-rs/core/src/shell_snapshot.rs:717][E: codex-rs/core/src/tools/runtimes/mod.rs:545] | `core/src/shell_snapshot.rs`, `core/src/tools/runtimes/mod.rs` |
| `OPENAI_BASE_URL` | credential broker | broker 的 OpenAI provider 把它作为 context env var 读取。[E: codex-rs/network-proxy/src/credential_broker/providers/openai.rs:14][E: codex-rs/network-proxy/src/credential_broker/providers/openai.rs:19] | `network-proxy/src/credential_broker/providers/openai.rs` |
| `CODEX_EXEC_SERVER_PROXY_PRIVATE_IPS_VIA_UPSTREAM` | exec-server | `--proxy-private-ips-via-upstream` 的 env 形式。[E: codex-rs/exec-server-cli/src/command.rs:58] | `exec-server-cli/src/command.rs` |
| `OPENAI_CLUSTER`, `DD_SERVICE` | exec-server rendezvous | 非空时分别作为 `x-cluster-name`、`x-openai-internal-caller` header。[E: codex-rs/exec-server/src/trace_context.rs:7][E: codex-rs/exec-server/src/trace_context.rs:8][E: codex-rs/exec-server/src/trace_context.rs:10] | `exec-server/src/trace_context.rs` |
| `CODEX_WINDOWS_REGISTERED_CORE`, `CODEX_WINDOWS_SANDBOX_PACKAGE_FAMILY` | Windows sandbox internal | registered core 标记，以及 package family hint。[E: codex-rs/sandboxing/src/manager.rs:847][E: codex-rs/sandboxing/src/manager.rs:849][E: codex-rs/windows-sandbox-rs/src/service_identity.rs:37] | `sandboxing/src/manager.rs`, `windows-sandbox-rs/src/service_identity.rs` |
| `CODEX_MCP_PARENT_BINDING_ID` | MCP parent socket | 从 MCP server 的 env 表读取 binding id。[E: codex-rs/codex-mcp/src/parent_socket.rs:70] | `codex-mcp/src/parent_socket.rs` |
| `CODEX_ROLLOUT_TRACE_ROOT` | debug tracing | 设置后把 rollout trace bundle 写到该根目录；未设置则关闭。[E: codex-rs/rollout-trace/src/thread.rs:48][E: codex-rs/rollout-trace/src/thread.rs:110][E: codex-rs/rollout-trace/src/thread.rs:111] | `rollout-trace/src/thread.rs` |
| `CODEX_ANALYTICS_EVENTS_CAPTURE_FILE` | debug analytics | 把 analytics events 捕获到文件的变量名。[E: codex-rs/analytics/src/analytics_capture.rs:8][E: codex-rs/analytics/src/analytics_capture.rs:9] | `analytics/src/analytics_capture.rs` |
| `LOG_FORMAT`, `RUST_LOG` | app-server logging | `RUST_LOG` 控制日志级别，`LOG_FORMAT=json` 切换 JSON 日志。[E: codex-rs/app-server/src/lib.rs:176][E: codex-rs/app-server/src/lib.rs:449][E: codex-rs/app-server/src/lib.rs:756] | `app-server/src/lib.rs` |
| `OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE` | OpenTelemetry metrics | 选择 OTLP metrics temporality。[E: codex-rs/otel/src/metrics/client.rs:433] | `otel/src/metrics/client.rs` |
| `CODEX_MANAGED_PACKAGE_ROOT` | doctor | JS shim 提供的 package root，`codex doctor` 检查它。[E: codex-rs/cli/src/doctor.rs:952][E: codex-rs/cli/src/doctor.rs:975] | `cli/src/doctor.rs` |
| `CODEX_APP_SERVER_TEST_USER_CONFIG_FILE` | app-server debug-only | debug build 的测试用 user config 文件覆盖。[E: codex-rs/app-server/src/lib.rs:178][E: codex-rs/app-server/src/lib.rs:179][E: codex-rs/app-server/src/lib.rs:1548] | `app-server/src/lib.rs` |
| `CODEX_DAEMON_SHUTDOWN_FILE`, `CODEX_DAEMON_SHUTDOWN_SOCKET`, `CODEX_DAEMON_TELEMETRY_HANDOFF` | app-server daemon internal | daemon 与 app-server 之间的关停与 telemetry 交接。[E: codex-rs/app-server-transport/src/daemon_shutdown.rs:19][E: codex-rs/app-server-transport/src/lib.rs:9][E: codex-rs/app-server-daemon/src/telemetry.rs:186] | `app-server-transport/src/daemon_shutdown.rs`, `app-server-transport/src/lib.rs`, `app-server-daemon/src/telemetry.rs` |
| `CODEX_RELEASE`, `CODEX_NON_INTERACTIVE`, `CODEX_INSTALL_DEFER_SELECTION`, `CODEX_INSTALL_DAEMON_ONLY`, `CODEX_INSTALL_IF_LATEST`, `CODEX_INSTALL_IF_CURRENT`, `CODEX_UPDATE_FROM_RELEASE` | daemon updater | daemon 调用 installer 脚本时传入的控制变量。[E: codex-rs/app-server-daemon/src/update_loop.rs:846][E: codex-rs/app-server-daemon/src/update_loop.rs:851][E: codex-rs/app-server-daemon/src/update_loop.rs:852][E: codex-rs/app-server-daemon/src/update_loop.rs:853][E: codex-rs/app-server-daemon/src/update_loop.rs:854][E: codex-rs/app-server-daemon/src/update_loop.rs:855] | `app-server-daemon/src/update_loop.rs` |
| `CODEX_BUILD_TARGET`, `CODEX_BUILD_COMMIT`, `STABLE_GIT_COMMIT`, `CODEX_BUNDLED_STATSIG_CLIENT_KEY` | compile-time | 构建期注入的 build 信息和内置 Statsig client key。[E: codex-rs/build-info/src/lib.rs:23][E: codex-rs/build-info/src/lib.rs:113][E: codex-rs/cli/src/doctor/runtime.rs:142][E: codex-rs/core/src/statsig.rs:51] | `build-info/src/lib.rs`, `cli/src/doctor/runtime.rs`, `core/src/statsig.rs` |
| `CODEX_SKIP_BWRAP_BUILD`, `CODEX_BWRAP_SOURCE_DIR`, `CODEX_BWRAP_SHA256` | build (bubblewrap) | 跳过 bwrap 构建、指定源码目录、内置二进制摘要。[E: codex-rs/bwrap/build.rs:23][E: codex-rs/bwrap/build.rs:85][E: codex-rs/linux-sandbox/src/bundled_bwrap.rs:244] | `bwrap/build.rs`, `linux-sandbox/src/bundled_bwrap.rs` |
| `CODEX_TEST_ALLOW_HTTP_REMOTE_PLUGIN_BUNDLE_DOWNLOADS`, `CODEX_TEST_RATE_LIMIT_RESET_REQUEST_TIMEOUT_MS`, `CODEX_TEST_LINUX_SANDBOX_EXE` | test hooks | 测试钩子。[E: codex-rs/plugin-materialization/src/remote_bundle.rs:328][E: codex-rs/app-server/src/request_processors/account_processor/rate_limit_resets.rs:59][E: codex-rs/app-server/src/bin/exec_server.rs:31] | `plugin-materialization/src/remote_bundle.rs`, `app-server/src/request_processors/account_processor/rate_limit_resets.rs`, `app-server/src/bin/exec_server.rs` |

## 设计动机速记

- Codex-specific overrides often use `CODEX_` prefix (`CODEX_HOME`, `CODEX_CA_CERTIFICATE`, `CODEX_EXEC_SERVER_URL`, `CODEX_NETWORK_PROXY_ACTIVE`) while standard ecosystem variables (`OPENAI_API_KEY`, `HTTP_PROXY`, `NO_PROXY`, `VISUAL`, `EDITOR`, `TRACEPARENT`) are honored where they align with user expectations。[I]
- Debug-only app-server variables are guarded by `#[cfg(debug_assertions)]` at read sites, so release behavior should not be inferred from those hooks。[E: codex-rs/app-server/src/main.rs:160][E: codex-rs/app-server/src/main.rs:162][E: codex-rs/app-server/src/main.rs:171][E: codex-rs/app-server/src/request_processors/account_processor.rs:53]
- Env vars that alter security boundaries are modeled as markers or explicit URLs/paths; examples include sandbox markers, exec-server URL, custom CA path, connector token marker, network proxy markers。[E: codex-rs/core/src/spawn.rs:21][E: codex-rs/core/src/spawn.rs:26][E: codex-rs/exec-server/src/environment.rs:65][E: codex-rs/http-client/src/custom_ca.rs:63][E: codex-rs/codex-mcp/src/mcp/mod.rs:75][E: codex-rs/network-proxy/src/proxy.rs:843]

## Sources

- `codex-rs/websocket-auth/src/lib.rs`
- `codex-rs/login/src/auth/manager.rs`
- `codex-rs/login/src/auth/workload_identity.rs`
- `codex-rs/protocol/src/shell_environment.rs`
- `codex-rs/workload-identity/src/lib.rs`
- `codex-rs/model-provider-info/src/lib.rs`
- `codex-rs/model-provider/src/amazon_bedrock/auth.rs`
- `codex-rs/utils/home-dir/src/lib.rs`
- `codex-rs/app-server/src/main.rs`
- `codex-rs/app-server/src/request_processors/account_processor.rs`
- `codex-rs/cli/src/main.rs`
- `codex-rs/core/src/spawn.rs`
- `codex-rs/exec-server/src/lib.rs`
- `codex-rs/exec-server/src/environment.rs`
- `codex-rs/exec-server/src/environment_provider.rs`
- `codex-rs/http-client/src/custom_ca.rs`
- `codex-rs/codex-mcp/src/mcp/mod.rs`
- `codex-rs/codex-mcp/src/connection_manager.rs`
- `codex-rs/rmcp-client/src/protocol_mode.rs`
- `codex-rs/rmcp-client/src/rmcp_client.rs`
- `codex-rs/network-proxy/src/proxy.rs`
- `codex-rs/network-proxy/src/runtime.rs`
- `codex-rs/tui/src/terminal_capabilities/keyboard_modes.rs`
- `codex-rs/terminal-detection/src/lib.rs`
- `codex-rs/app-server/src/voice_backend.rs`
- `codex-rs/plugin-materialization/src/reconcile.rs`
- `codex-rs/shell-command/src/shell_detect.rs`
- `codex-rs/codex-mcp/src/parent_socket.rs`
- `codex-rs/ext/guardian-v2/src/async_scorer/startup.rs`
- `codex-rs/tui/src/external_editor.rs`
- `codex-rs/tui/src/clipboard_copy.rs`
- `codex-rs/install-context/src/lib.rs`
- `codex-rs/state/src/lib.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/config/src/config_toml.rs`
- `codex-rs/utils/absolute-path/src/lib.rs`
- `codex-rs/utils/cargo-bin/src/lib.rs`
- `codex-rs/otel/src/trace_context.rs`
- `codex-rs/exec-server-cli/src/command.rs`
- `codex-rs/app-server/src/request_processors/account_processor/bedrock_setup.rs`
- `codex-rs/model-provider/src/gcp/mod.rs`
- `codex-rs/app-server/src/request_processors/account_processor/gcp_setup.rs`
- `codex-rs/login/src/auth/personal_access_token.rs`
- `codex-rs/login/src/auth/agent_identity.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/connectors/src/lib.rs`
- `codex-rs/message-board-mcp/src/main.rs`
- `codex-rs/core/src/exec_env.rs`
- `codex-rs/core/src/unified_exec/process_manager.rs`
- `codex-rs/apply-patch/src/lib.rs`
- `codex-rs/git-utils/src/apply.rs`
- `codex-rs/network-proxy/src/upstream.rs`
- `codex-rs/network-proxy/src/attribution.rs`
- `codex-rs/core/src/shell_snapshot.rs`
- `codex-rs/core/src/tools/runtimes/mod.rs`
- `codex-rs/network-proxy/src/credential_broker/providers/openai.rs`
- `codex-rs/exec-server/src/trace_context.rs`
- `codex-rs/sandboxing/src/manager.rs`
- `codex-rs/windows-sandbox-rs/src/service_identity.rs`
- `codex-rs/rollout-trace/src/thread.rs`
- `codex-rs/analytics/src/analytics_capture.rs`
- `codex-rs/app-server/src/lib.rs`
- `codex-rs/otel/src/metrics/client.rs`
- `codex-rs/cli/src/doctor.rs`
- `codex-rs/app-server-transport/src/daemon_shutdown.rs`
- `codex-rs/app-server-transport/src/lib.rs`
- `codex-rs/app-server-daemon/src/telemetry.rs`
- `codex-rs/app-server-daemon/src/update_loop.rs`
- `codex-rs/build-info/src/lib.rs`
- `codex-rs/cli/src/doctor/runtime.rs`
- `codex-rs/core/src/statsig.rs`
- `codex-rs/bwrap/build.rs`
- `codex-rs/linux-sandbox/src/bundled_bwrap.rs`
- `codex-rs/plugin-materialization/src/remote_bundle.rs`
- `codex-rs/app-server/src/request_processors/account_processor/rate_limit_resets.rs`
- `codex-rs/app-server/src/bin/exec_server.rs`

## 相关

- [config.auth-account](../surface/config/auth-account.md)
- [config.model-provider](../surface/config/model-provider.md)
- [config.approval-sandbox](../surface/config/approval-sandbox.md)
- [subsys.platform.network-proxy](../subsystems/platform/network-proxy.md)
- [ref.crate-index](crate-index.md)
