---
id: subsys.platform.agent-identity
title: Agent identity
kind: subsystem
tier: T2
source: [codex-rs/agent-identity/src/lib.rs, codex-rs/http-client/src/chatgpt_hosts.rs, codex-rs/install-context/src/lib.rs]
symbols: [AgentIdentityKey, ChatGptEnvironment, AgentIdentityJwtClaims, AgentBillOfMaterials, authorization_header_for_agent_task, fetch_agent_identity_jwks, decode_agent_identity_jwt, register_agent_task, register_agent_identity, generate_agent_key_material, InstallContext, InstallMethod]
related: [subsys.config-auth.auth-flows, subsys.config-auth.credential-storage, subsys.cloud.cloud-tasks]
evidence: explicit
status: verified
updated: c38deaad74
---

> Agent identity 子系统生成 Ed25519 agent key material，构造 task-scoped `AgentAssertion` authorization header，拉取并验证 agent identity JWT/JWKS，注册 agent/task，解密 encrypted task id，并通过 install context 判断 Codex binary 的安装来源与 bundled `rg` 选择。[E: codex-rs/agent-identity/src/lib.rs:233][E: codex-rs/agent-identity/src/lib.rs:248][E: codex-rs/agent-identity/src/lib.rs:267][E: codex-rs/agent-identity/src/lib.rs:316][E: codex-rs/agent-identity/src/lib.rs:359][E: codex-rs/agent-identity/src/lib.rs:412][E: codex-rs/agent-identity/src/lib.rs:426][E: codex-rs/install-context/src/lib.rs:79][E: codex-rs/install-context/src/lib.rs:159]

## 能回答的问题

- `AgentAssertion` header 的 payload、envelope 和签名覆盖哪些字段？
- agent task registration request/URL/timeout 怎样构造？
- agent private key material 怎样生成、编码和推导 SSH public key？
- Agent identity JWT 怎样按 ChatGPT environment、JWKS、audience 和 issuer 处理？
- encrypted task id 怎样由 Ed25519 signing key 派生 Curve25519 secret key 后解密？
- agent URLs 和 install context detection 的精确规则是什么？

## Agent identity 数据模型

`ChatGptEnvironment` 只有 Production 与 Staging；`from_chatgpt_base_url` 不再匹配固定 URL 列表：URL 先经 `codex_http_client::validate_endpoint_url` 校验，再要求 host 通过 `is_allowed_chatgpt_host`（`chatgpt.com`、`chat.openai.com`、`chatgpt-staging.com` 以及 `.chatgpt.com` / `.chatgpt-staging.com` 子域）、端口为 443、无 query，且 path 是空、`/backend-api`、`/codex` 或 `/backend-api/codex`。staging host 映射为 Staging，其余为 Production。`chatgpt_base_url()` 返回对应 backend-api base URL（子域名不会保留），`agent_identity_authapi_base_url()` 返回 auth API account base URL。[E: codex-rs/agent-identity/src/lib.rs:49][E: codex-rs/agent-identity/src/lib.rs:56][E: codex-rs/agent-identity/src/lib.rs:57][E: codex-rs/agent-identity/src/lib.rs:61][E: codex-rs/agent-identity/src/lib.rs:62][E: codex-rs/agent-identity/src/lib.rs:66][E: codex-rs/agent-identity/src/lib.rs:70][E: codex-rs/agent-identity/src/lib.rs:77][E: codex-rs/agent-identity/src/lib.rs:84][E: codex-rs/http-client/src/chatgpt_hosts.rs:4][E: codex-rs/http-client/src/chatgpt_hosts.rs:5]

`AgentIdentityKey` 字段是 agent_runtime_id 和 private_key_pkcs8_base64；该 struct 不包含 task id。[E: codex-rs/agent-identity/src/lib.rs:98][E: codex-rs/agent-identity/src/lib.rs:99][E: codex-rs/agent-identity/src/lib.rs:100]

`AgentBillOfMaterials` 字段是 agent_version、agent_harness_id 和 running_location；`GeneratedAgentKeyMaterial` 字段是 private_key_pkcs8_base64 和 public_key_ssh。[E: codex-rs/agent-identity/src/lib.rs:104][E: codex-rs/agent-identity/src/lib.rs:105][E: codex-rs/agent-identity/src/lib.rs:106][E: codex-rs/agent-identity/src/lib.rs:110][E: codex-rs/agent-identity/src/lib.rs:111][E: codex-rs/agent-identity/src/lib.rs:112]

`AgentIdentityJwtClaims` 字段覆盖 issuer/audience/time claims、agent runtime/private key、account/user/email/plan 和 FedRAMP account flag。[E: codex-rs/agent-identity/src/lib.rs:117][E: codex-rs/agent-identity/src/lib.rs:118][E: codex-rs/agent-identity/src/lib.rs:119][E: codex-rs/agent-identity/src/lib.rs:122][E: codex-rs/agent-identity/src/lib.rs:123][E: codex-rs/agent-identity/src/lib.rs:124][E: codex-rs/agent-identity/src/lib.rs:127][E: codex-rs/agent-identity/src/lib.rs:128]

`AgentAssertionEnvelope` 内部字段是 agent_runtime_id、task_id、timestamp 和 signature；serialize 时写出同名 JSON keys 并使用 URL-safe no-pad base64 编码。[E: codex-rs/agent-identity/src/lib.rs:132][E: codex-rs/agent-identity/src/lib.rs:133][E: codex-rs/agent-identity/src/lib.rs:134][E: codex-rs/agent-identity/src/lib.rs:135][E: codex-rs/agent-identity/src/lib.rs:532][E: codex-rs/agent-identity/src/lib.rs:533][E: codex-rs/agent-identity/src/lib.rs:534][E: codex-rs/agent-identity/src/lib.rs:535][E: codex-rs/agent-identity/src/lib.rs:536][E: codex-rs/agent-identity/src/lib.rs:537][E: codex-rs/agent-identity/src/lib.rs:540]

## Assertion 与 task registration

`authorization_header_for_agent_task` 接受 `AgentIdentityKey` 和 task id，生成 RFC3339 seconds timestamp、构造 envelope、签名 payload `agent_runtime_id:task_id:timestamp`，并返回 `AgentAssertion <base64url-json>` header；当前函数没有单独的 target runtime id 参数，也不执行 runtime id mismatch 校验。[E: codex-rs/agent-identity/src/lib.rs:233][E: codex-rs/agent-identity/src/lib.rs:234][E: codex-rs/agent-identity/src/lib.rs:235][E: codex-rs/agent-identity/src/lib.rs:237][E: codex-rs/agent-identity/src/lib.rs:238][E: codex-rs/agent-identity/src/lib.rs:242][E: codex-rs/agent-identity/src/lib.rs:244][E: codex-rs/agent-identity/src/lib.rs:245][E: codex-rs/agent-identity/src/lib.rs:522][E: codex-rs/agent-identity/src/lib.rs:528][E: codex-rs/agent-identity/src/lib.rs:529]

`fetch_agent_identity_jwks` 对 `agent_identity_jwks_url(base)` 发 GET、设置 10 秒 timeout、要求 successful status，并把响应 JSON 解成 `JwkSet`。[E: codex-rs/agent-identity/src/lib.rs:39][E: codex-rs/agent-identity/src/lib.rs:248][E: codex-rs/agent-identity/src/lib.rs:253][E: codex-rs/agent-identity/src/lib.rs:254][E: codex-rs/agent-identity/src/lib.rs:258][E: codex-rs/agent-identity/src/lib.rs:262][E: codex-rs/agent-identity/src/lib.rs:264] `decode_agent_identity_jwt` 在有 JWKS 时读取 JWT header kid、查 trusted JWK、用 RS256 validation 设置 audience `codex-app-server` 和 issuer `https://chatgpt.com/codex-backend/agent-identity`；没有 JWKS 时只 base64url decode payload JSON。[E: codex-rs/agent-identity/src/lib.rs:40][E: codex-rs/agent-identity/src/lib.rs:41][E: codex-rs/agent-identity/src/lib.rs:267][E: codex-rs/agent-identity/src/lib.rs:271][E: codex-rs/agent-identity/src/lib.rs:275][E: codex-rs/agent-identity/src/lib.rs:283][E: codex-rs/agent-identity/src/lib.rs:284][E: codex-rs/agent-identity/src/lib.rs:285][E: codex-rs/agent-identity/src/lib.rs:288][E: codex-rs/agent-identity/src/lib.rs:293][E: codex-rs/agent-identity/src/lib.rs:301][E: codex-rs/agent-identity/src/lib.rs:304]

`register_agent_task` 构造 timestamp/signature request body，POST 到 `agent_task_registration_url(agent_identity_authapi_base_url, key.agent_runtime_id)`，设置 30 秒 timeout，并以 JSON body 发送；registration signature payload 是 `agent_runtime_id:timestamp`。[E: codex-rs/agent-identity/src/lib.rs:38][E: codex-rs/agent-identity/src/lib.rs:307][E: codex-rs/agent-identity/src/lib.rs:312][E: codex-rs/agent-identity/src/lib.rs:313][E: codex-rs/agent-identity/src/lib.rs:316][E: codex-rs/agent-identity/src/lib.rs:321][E: codex-rs/agent-identity/src/lib.rs:322][E: codex-rs/agent-identity/src/lib.rs:323][E: codex-rs/agent-identity/src/lib.rs:326][E: codex-rs/agent-identity/src/lib.rs:328][E: codex-rs/agent-identity/src/lib.rs:330][E: codex-rs/agent-identity/src/lib.rs:331]

`register_agent_identity` POST 到 agent registration URL，body 包含 ABOM、public key、capabilities 和 `ttl: None`，使用 bearer token，FedRAMP account 时加 `X-OpenAI-Fedramp: true`，timeout 是 15 秒。[E: codex-rs/agent-identity/src/lib.rs:42][E: codex-rs/agent-identity/src/lib.rs:359][E: codex-rs/agent-identity/src/lib.rs:368][E: codex-rs/agent-identity/src/lib.rs:369][E: codex-rs/agent-identity/src/lib.rs:371][E: codex-rs/agent-identity/src/lib.rs:372][E: codex-rs/agent-identity/src/lib.rs:373][E: codex-rs/agent-identity/src/lib.rs:376][E: codex-rs/agent-identity/src/lib.rs:378][E: codex-rs/agent-identity/src/lib.rs:380][E: codex-rs/agent-identity/src/lib.rs:381][E: codex-rs/agent-identity/src/lib.rs:382]

registration response 优先接受 `task_id` 或 `taskId`；没有直接 task id 时读取 `encrypted_task_id` 或 `encryptedTaskId`，然后调用 decrypt path。[E: codex-rs/agent-identity/src/lib.rs:146][E: codex-rs/agent-identity/src/lib.rs:148][E: codex-rs/agent-identity/src/lib.rs:150][E: codex-rs/agent-identity/src/lib.rs:152][E: codex-rs/agent-identity/src/lib.rs:154][E: codex-rs/agent-identity/src/lib.rs:398][E: codex-rs/agent-identity/src/lib.rs:402][E: codex-rs/agent-identity/src/lib.rs:405][E: codex-rs/agent-identity/src/lib.rs:407][E: codex-rs/agent-identity/src/lib.rs:409]

encrypted task id decrypt path 会 base64 decode ciphertext，使用 signing key 派生的 Curve25519 secret key unseal ciphertext，再要求 plaintext 是 UTF-8；Curve25519 derivation 对 SHA-512 digest 前 32 bytes 做 Ed25519-to-X25519 clamping。[E: codex-rs/agent-identity/src/lib.rs:412][E: codex-rs/agent-identity/src/lib.rs:416][E: codex-rs/agent-identity/src/lib.rs:417][E: codex-rs/agent-identity/src/lib.rs:420][E: codex-rs/agent-identity/src/lib.rs:421][E: codex-rs/agent-identity/src/lib.rs:423][E: codex-rs/agent-identity/src/lib.rs:543][E: codex-rs/agent-identity/src/lib.rs:544][E: codex-rs/agent-identity/src/lib.rs:546][E: codex-rs/agent-identity/src/lib.rs:547][E: codex-rs/agent-identity/src/lib.rs:548][E: codex-rs/agent-identity/src/lib.rs:549]

## Key material 与 URLs

`generate_agent_key_material` 使用 OS RNG 填充 64 字节 seed material，再把 derivation context 与 seed material 经 SHA-512 派生 Ed25519 的 32 字节 seed；随后构造 signing key、编码 PKCS#8 DER 为 standard base64，并生成 SSH ed25519 public key。[E: codex-rs/agent-identity/src/lib.rs:45][E: codex-rs/agent-identity/src/lib.rs:46][E: codex-rs/agent-identity/src/lib.rs:426][E: codex-rs/agent-identity/src/lib.rs:427][E: codex-rs/agent-identity/src/lib.rs:429][E: codex-rs/agent-identity/src/lib.rs:432][E: codex-rs/agent-identity/src/lib.rs:433][E: codex-rs/agent-identity/src/lib.rs:434][E: codex-rs/agent-identity/src/lib.rs:436][E: codex-rs/agent-identity/src/lib.rs:438][E: codex-rs/agent-identity/src/lib.rs:444][E: codex-rs/agent-identity/src/lib.rs:445] public/verifying key helpers 都从 PKCS#8 base64 private key 恢复 signing key 后导出 public material。[E: codex-rs/agent-identity/src/lib.rs:449][E: codex-rs/agent-identity/src/lib.rs:452][E: codex-rs/agent-identity/src/lib.rs:453][E: codex-rs/agent-identity/src/lib.rs:456][E: codex-rs/agent-identity/src/lib.rs:459][E: codex-rs/agent-identity/src/lib.rs:460]

URL helpers 通过 trim trailing slash 后 format：agent registration 是 `/v1/agent/register`，agent task registration 是 `/v1/agent/{agent_runtime_id}/task/register`；JWKS URL 在 base 包含 `/backend-api` 时追加 `/wham/agent-identities/jwks`，否则追加 `/agent-identities/jwks`。[E: codex-rs/agent-identity/src/lib.rs:470][E: codex-rs/agent-identity/src/lib.rs:471][E: codex-rs/agent-identity/src/lib.rs:474][E: codex-rs/agent-identity/src/lib.rs:478][E: codex-rs/agent-identity/src/lib.rs:480][E: codex-rs/agent-identity/src/lib.rs:484][E: codex-rs/agent-identity/src/lib.rs:485][E: codex-rs/agent-identity/src/lib.rs:486][E: codex-rs/agent-identity/src/lib.rs:487][E: codex-rs/agent-identity/src/lib.rs:489][E: codex-rs/agent-identity/src/lib.rs:493][E: codex-rs/agent-identity/src/lib.rs:494][E: codex-rs/agent-identity/src/lib.rs:495]

`build_abom` 把 `SessionSource::VSCode` 映射成 `codex-app`，CLI/Exec/MCP/Custom/Internal/SubAgent/Unknown 映射成 `codex-cli`，running_location 是 session source 与 OS 的组合。[E: codex-rs/agent-identity/src/lib.rs:498][E: codex-rs/agent-identity/src/lib.rs:499][E: codex-rs/agent-identity/src/lib.rs:501][E: codex-rs/agent-identity/src/lib.rs:502][E: codex-rs/agent-identity/src/lib.rs:503][E: codex-rs/agent-identity/src/lib.rs:507][E: codex-rs/agent-identity/src/lib.rs:508][E: codex-rs/agent-identity/src/lib.rs:509][E: codex-rs/agent-identity/src/lib.rs:511]

## InstallContext

`InstallContext` 是 struct，字段是 `method: InstallMethod`、optional `package_layout: CodexPackageLayout` 与 `executable_stamp`（创建时 executable 的大小和修改时间，`matches_executable_stamp` 用它判断某 path 是否仍是同一份二进制）；`CodexPackageLayout` 记录 package/bin/resources/path dirs，`InstallMethod` variants 是 Standalone、Npm、Bun、VitePlus、Pnpm、Brew 和 Other；Standalone 记录 release_dir、resources_dir 和 platform。[E: codex-rs/install-context/src/lib.rs:31][E: codex-rs/install-context/src/lib.rs:49][E: codex-rs/install-context/src/lib.rs:50][E: codex-rs/install-context/src/lib.rs:51][E: codex-rs/install-context/src/lib.rs:53][E: codex-rs/install-context/src/lib.rs:57][E: codex-rs/install-context/src/lib.rs:71][E: codex-rs/install-context/src/lib.rs:73][E: codex-rs/install-context/src/lib.rs:77][E: codex-rs/install-context/src/lib.rs:75][E: codex-rs/install-context/src/lib.rs:79][E: codex-rs/install-context/src/lib.rs:124]

`InstallContext::from_exe` 先独立识别 optional package layout；`method_override` 若存在直接决定 install method，否则才按 executable/codex-home layout 识别 standalone、macOS Homebrew 或 Other。[E: codex-rs/install-context/src/lib.rs:88][E: codex-rs/install-context/src/lib.rs:108][E: codex-rs/install-context/src/lib.rs:109][E: codex-rs/install-context/src/lib.rs:112]

`InstallContext::current` 用 `OnceLock` cache，读取 `current_exe()`，并按 `CODEX_MANAGED_BY_VITE_PLUS` → `CODEX_MANAGED_BY_PNPM` → `CODEX_MANAGED_BY_NPM` → `CODEX_MANAGED_BY_BUN` 优先级形成 method override 后调用 `from_exe`。[E: codex-rs/install-context/src/lib.rs:128][E: codex-rs/install-context/src/lib.rs:131][E: codex-rs/install-context/src/lib.rs:133][E: codex-rs/install-context/src/lib.rs:135][E: codex-rs/install-context/src/lib.rs:137]

`rg_command` 优先在 package layout 的 `path_dir` 查 bundled `default_rg_command()`；其次在 Standalone `resources_dir` 查 bundled rg；都不存在时落到 default `rg`/`rg.exe`。`bundled_resource` 对任意资源文件做同样的 package-layout → standalone 查找，`code_mode_host_program` 优先用 bundled resource，再退回 executable 目录。[E: codex-rs/install-context/src/lib.rs:159][E: codex-rs/install-context/src/lib.rs:163][E: codex-rs/install-context/src/lib.rs:174][E: codex-rs/install-context/src/lib.rs:180][E: codex-rs/install-context/src/lib.rs:183][E: codex-rs/install-context/src/lib.rs:215]

standalone layout detection canonicalizes codex_home；有 package layout 时 release_dir 使用 package_dir，否则使用 executable parent；它要求 release_dir under `packages/standalone/releases`，然后用 `codex-resources` 常量拼出 resources_dir，并只在该 path 是目录时保存 resources_dir。[E: codex-rs/install-context/src/lib.rs:20][E: codex-rs/install-context/src/lib.rs:317][E: codex-rs/install-context/src/lib.rs:322][E: codex-rs/install-context/src/lib.rs:324][E: codex-rs/install-context/src/lib.rs:326][E: codex-rs/install-context/src/lib.rs:328][E: codex-rs/install-context/src/lib.rs:330][E: codex-rs/install-context/src/lib.rs:332][E: codex-rs/install-context/src/lib.rs:336][E: codex-rs/install-context/src/lib.rs:339]

## 设计动机与权衡

Agent assertion 使用 timestamp、runtime id 和 task id 签名，并在 header 中携带 JSON envelope，是为了让 backend 验证 agent runtime 与具体 task 的绑定，而不是只验证一个长期 bearer token。[I] 该设计由 assertion payload 和 envelope fields 支撑。[E: codex-rs/agent-identity/src/lib.rs:237][E: codex-rs/agent-identity/src/lib.rs:238][E: codex-rs/agent-identity/src/lib.rs:242][E: codex-rs/agent-identity/src/lib.rs:522][E: codex-rs/agent-identity/src/lib.rs:528][E: codex-rs/agent-identity/src/lib.rs:532][E: codex-rs/agent-identity/src/lib.rs:534]

InstallContext 把 package layout、managed standalone resources 与 npm/bun/vite-plus/pnpm/brew/other 区分开，使同一 Codex binary 能在 managed package 中优先使用 bundled dependencies，同时在开发或包管理器环境中使用 PATH 上的默认工具。[I] 该结论由 package layout detection、standalone detection、resources/path dirs 和 `rg_command` fallback branches 支撑。[E: codex-rs/install-context/src/lib.rs:108][E: codex-rs/install-context/src/lib.rs:159][E: codex-rs/install-context/src/lib.rs:180][E: codex-rs/install-context/src/lib.rs:317]

## Gotchas

- `authorization_header_for_agent_task` 当前不会单独接收 target runtime id，因此 runtime-id policy 必须由调用方/后端协议保证，不能把本地 mismatch check 当成事实。[E: codex-rs/agent-identity/src/lib.rs:233][E: codex-rs/agent-identity/src/lib.rs:234][E: codex-rs/agent-identity/src/lib.rs:235][E: codex-rs/agent-identity/src/lib.rs:242]
- Agent identity JWT 在没有 JWKS 时走 payload-only decode helper；这条路径不能提供 signature trust，只能解出 payload JSON。[I][E: codex-rs/agent-identity/src/lib.rs:267][E: codex-rs/agent-identity/src/lib.rs:271][E: codex-rs/agent-identity/src/lib.rs:293][E: codex-rs/agent-identity/src/lib.rs:301][E: codex-rs/agent-identity/src/lib.rs:304]
- standalone detection 要求 release_dir 位于 canonical codex_home 的 `packages/standalone/releases` 下；不满足该 layout 会返回 `None` 并继续后续 install context detection。[E: codex-rs/install-context/src/lib.rs:317][E: codex-rs/install-context/src/lib.rs:332][E: codex-rs/install-context/src/lib.rs:307]

## Sources

- `codex-rs/agent-identity/src/lib.rs`
- `codex-rs/install-context/src/lib.rs`
- `codex-rs/http-client/src/chatgpt_hosts.rs`

## 相关

- `subsys.config-auth.auth-flows`: agent identity auth 是 `CodexAuth` 的一种 runtime auth 形态。
- `subsys.config-auth.credential-storage`: agent identity private key material 的持久化上下文。
- `subsys.cloud.cloud-tasks`: cloud backend task/account 操作与 agent task identity 相邻。
