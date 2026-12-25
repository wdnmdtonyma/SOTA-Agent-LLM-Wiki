---
id: subsys.config-auth.credential-storage
title: 凭据存储
kind: subsystem
tier: T2
source: [codex-rs/login/src/auth/storage.rs, codex-rs/keyring-store/src/lib.rs, codex-rs/secrets/src/lib.rs, codex-rs/secrets/src/local.rs, codex-rs/secrets/src/sanitizer.rs, codex-rs/config/src/types.rs, codex-rs/core/src/config/auth_keyring.rs, codex-rs/core/src/config/mod.rs, codex-rs/login/src/auth/storage/saved_sessions.rs]
symbols: [AuthDotJson, AuthStorageBackend, FileAuthStorage, DirectKeyringAuthStorage, SecretsKeyringAuthStorage, AutoAuthStorage, EphemeralAuthStorage, AuthKeyringBackendKind, SecretsManager, LocalSecretsBackend, LocalSecretsNamespace]
related: [subsys.config-auth.auth-flows, config.auth-account, subsys.platform.agent-identity]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Codex 凭据存储由 login auth storage、keyring-store 和 secrets 三层组成：`AuthDotJson` 是 CLI auth schema，auth storage 可在 file、keyring、auto、ephemeral mode 间切换；keyring mode 再按 `AuthKeyringBackendKind` 选择直接 OS keyring 或本地加密 secrets 文件。[E: codex-rs/login/src/auth/storage.rs:64][E: codex-rs/config/src/types.rs:163][E: codex-rs/config/src/types.rs:163][E: codex-rs/config/src/types.rs:197][E: codex-rs/login/src/auth/storage.rs:1026]

## 能回答的问题

- `auth.json` 里保存哪些字段？
- file、direct keyring、secrets keyring、auto 和 ephemeral auth storage 的行为差异是什么？
- keyring service/account key 怎样计算？
- SecretAuthStorage feature 怎样切换 keyring backend？
- local secret store 怎样加密、写入和列举 secret？

## 职责边界

credential-storage 节点覆盖 secret material 的持久化和 backend fallback，不覆盖 OAuth/device-code/API key login 的控制流；login flow 由 `subsys.config-auth.auth-flows` 说明。`AuthDotJson` 是 login 层 schema，当前字段包含 `auth_mode`、序列化名为 `OPENAI_API_KEY` 的 API key、`tokens`、`last_refresh`、`agent_identity`、`personal_access_token`、`bedrock_api_key` 和 `bedrock_access_keys`；`agent_identity` 兼容 JWT 字符串或 record 形态。[E: codex-rs/login/src/auth/storage.rs:64][E: codex-rs/login/src/auth/storage.rs:66][E: codex-rs/login/src/auth/storage.rs:69][E: codex-rs/login/src/auth/storage.rs:72][E: codex-rs/login/src/auth/storage.rs:75][E: codex-rs/login/src/auth/storage.rs:78][E: codex-rs/login/src/auth/storage.rs:81][E: codex-rs/login/src/auth/storage.rs:84][E: codex-rs/login/src/auth/storage.rs:87][E: codex-rs/login/src/auth/storage.rs:92]

## AuthDotJson 与 auth storage

`auth.json` 路径固定为 `codex_home/auth.json`。[E: codex-rs/login/src/auth/storage.rs:178][E: codex-rs/login/src/auth/storage.rs:179] `AuthStorageBackend` 是同步 trait;基本操作是 `load`、`save`、`delete`/`delete_for_logout`,另有写锁 `lock_for_write`、整文档读写 `load_document`/`save_linked`、以及 refresh 提交用的 `compare_and_save`。[E: codex-rs/login/src/auth/storage.rs:200][E: codex-rs/login/src/auth/storage.rs:206][E: codex-rs/login/src/auth/storage.rs:226][E: codex-rs/login/src/auth/storage.rs:238][E: codex-rs/login/src/auth/storage.rs:239][E: codex-rs/login/src/auth/storage.rs:246][E: codex-rs/login/src/auth/storage.rs:273][E: codex-rs/login/src/auth/storage.rs:289]

`lock_for_write` 用进程内 mutex 加 `codex_home/auth.lock` 文件锁,把跨 manager、跨进程的 read/modify/write 串行化。[E: codex-rs/login/src/auth/storage.rs:192][E: codex-rs/login/src/auth/storage.rs:206][E: codex-rs/login/src/auth/storage.rs:217][E: codex-rs/login/src/auth/storage.rs:218] `compare_and_save` 在凭据已被别处改过时报 `Credentials changed before refresh commit.`。[E: codex-rs/login/src/auth/storage.rs:282][E: codex-rs/login/src/auth/storage.rs:284]

`FileAuthStorage` 读取时文件不存在返回 `Ok(None)`;写入时先写同目录的临时文件(Unix 上 0600)、`sync_all`,再 rename 覆盖,读者只会看到完整的旧文档或新文档。[E: codex-rs/login/src/auth/storage.rs:361][E: codex-rs/login/src/auth/storage.rs:365][E: codex-rs/login/src/auth/storage.rs:376][E: codex-rs/login/src/auth/storage.rs:381][E: codex-rs/login/src/auth/storage.rs:383][E: codex-rs/login/src/auth/storage.rs:389] `delete_file_if_exists` 对 NotFound 视为成功。[E: codex-rs/login/src/auth/storage.rs:182][E: codex-rs/login/src/auth/storage.rs:186]

`DirectKeyringAuthStorage` 使用 service 名 `Codex Auth`,并以 canonicalized `codex_home` 的 SHA-256 前 16 个 hex 字符生成 `cli|<hash>` store key。[E: codex-rs/login/src/auth/storage.rs:430][E: codex-rs/login/src/auth/storage.rs:433][E: codex-rs/login/src/auth/storage.rs:442][E: codex-rs/login/src/auth/storage.rs:443] 保存成功后删除 file fallback;logout 删除同时处理 keyring entry 和 `auth.json`。[E: codex-rs/login/src/auth/storage.rs:505][E: codex-rs/login/src/auth/storage.rs:515][E: codex-rs/login/src/auth/storage.rs:546][E: codex-rs/login/src/auth/storage.rs:564]

`SecretsKeyringAuthStorage` 用 `LocalSecretsNamespace::CodexAuth` 的 `SecretsManager`,把 serialized auth 存为 `SecretScope::Global` 下的 `CODEX_AUTH` secret;保存后删除 file fallback,logout 时还清理 direct keyring。[E: codex-rs/login/src/auth/storage.rs:426][E: codex-rs/login/src/auth/storage.rs:593][E: codex-rs/login/src/auth/storage.rs:597][E: codex-rs/login/src/auth/storage.rs:632][E: codex-rs/login/src/auth/storage.rs:648][E: codex-rs/login/src/auth/storage.rs:697]

`AutoAuthStorage` 读取时先读 keyring,为空或出错时 fallback 到 file;`save` 先写 keyring,失败则写 file。[E: codex-rs/login/src/auth/storage.rs:893][E: codex-rs/login/src/auth/storage.rs:900][E: codex-rs/login/src/auth/storage.rs:905][E: codex-rs/login/src/auth/storage.rs:908][E: codex-rs/login/src/auth/storage.rs:811][E: codex-rs/login/src/auth/storage.rs:821] 但 `load_account_grant` 在 keyring 读取出错时直接返回错误,不用较旧的 file 记录授权。[E: codex-rs/login/src/auth/storage.rs:235][E: codex-rs/login/src/auth/storage.rs:784][E: codex-rs/login/src/auth/storage.rs:785]

`EphemeralAuthStorage` 用进程内全局 map 按 `compute_store_key(codex_home)` 保存 auth,不写磁盘或 OS keyring。[E: codex-rs/login/src/auth/storage.rs:935][E: codex-rs/login/src/auth/storage.rs:952][E: codex-rs/login/src/auth/storage.rs:961][E: codex-rs/login/src/auth/storage.rs:965]

`create_auth_storage_with_store` 按 `AuthCredentialsStoreMode::{File,Keyring,Auto,Ephemeral}` 分派,外层再包上 telemetry 观测与 commit 包装;`create_keyring_auth_storage` 把 keyring mode 分派到 direct 或 secrets 实现。[E: codex-rs/login/src/auth/storage.rs:1002][E: codex-rs/login/src/auth/storage.rs:1003][E: codex-rs/login/src/auth/storage.rs:1006][E: codex-rs/login/src/auth/storage.rs:1011][E: codex-rs/login/src/auth/storage.rs:1013][E: codex-rs/login/src/auth/storage.rs:1014][E: codex-rs/login/src/auth/storage.rs:1026][E: codex-rs/login/src/auth/storage.rs:1027][E: codex-rs/login/src/auth/storage.rs:1032]

## 多账号文档

持久化文档类型是 `AuthDocument`:除当前 active grant 外,可带 `other_sessions` 保存另一个已登录账号;没有其他账号时按单一 `AuthDotJson` 写回。[E: codex-rs/login/src/auth/storage/saved_sessions.rs:16][E: codex-rs/login/src/auth/storage/saved_sessions.rs:20][E: codex-rs/login/src/auth/storage.rs:251][E: codex-rs/login/src/auth/storage.rs:252][E: codex-rs/login/src/auth/storage.rs:253][E: codex-rs/login/src/auth/storage.rs:255] 新登录可以替换任一已保存用户的 grant,但不能挤掉第三个用户。[E: codex-rs/login/src/auth/storage/saved_sessions.rs:173]

## Keyring store abstraction

`codex-rs/keyring-store` 把平台 keyring 封装成 `KeyringStore` trait，暴露 `load`、`save`、`delete` 三个操作。[E: codex-rs/keyring-store/src/lib.rs:92][E: codex-rs/keyring-store/src/lib.rs:93][E: codex-rs/keyring-store/src/lib.rs:95] `DefaultKeyringStore` 每次操作都创建 `keyring::Entry`，并在 trait 方法内部调用底层 `get_password`、`set_password`、`delete_credential`。[E: codex-rs/keyring-store/src/lib.rs:101][E: codex-rs/keyring-store/src/lib.rs:70][E: codex-rs/keyring-store/src/lib.rs:128][E: codex-rs/keyring-store/src/lib.rs:143]

`AuthKeyringBackendKind` 有 `Direct` 和 `Secrets` 两种；默认值在 Windows 上是 `Secrets`，其他平台是 `Direct`。[E: codex-rs/config/src/types.rs:197][E: codex-rs/config/src/types.rs:197][E: codex-rs/config/src/types.rs:199][E: codex-rs/config/src/types.rs:201][E: codex-rs/config/src/types.rs:204][E: codex-rs/config/src/types.rs:206][E: codex-rs/config/src/types.rs:209] runtime config 的 `auth_keyring_backend_kind()` 不直接用这个 default，而是由 `SecretAuthStorage` feature 决定：开启时返回 `Secrets`，关闭时返回 `Direct`。[E: codex-rs/core/src/config/auth_keyring.rs:11][E: codex-rs/core/src/config/auth_keyring.rs:14][E: codex-rs/core/src/config/auth_keyring.rs:16][E: codex-rs/core/src/config/auth_keyring.rs:54][E: codex-rs/core/src/config/auth_keyring.rs:57][E: codex-rs/core/src/config/auth_keyring.rs:60]

## Secrets subsystem

`SecretName::new` 要求 secret name 非空,并且每个字符只能是 `A-Z`、`0-9` 或 `_`。[E: codex-rs/secrets/src/lib.rs:32][E: codex-rs/secrets/src/lib.rs:38][E: codex-rs/secrets/src/lib.rs:39] `SecretScope` 支持 `Global` 和 `Environment(String)`,并通过 `SecretsManager` 委托给 backend。[E: codex-rs/secrets/src/lib.rs:57][E: codex-rs/secrets/src/lib.rs:58][E: codex-rs/secrets/src/lib.rs:102][E: codex-rs/secrets/src/lib.rs:130]

`LocalSecretsNamespace` 选择本地加密文件:managed secrets 写 `local.age`,CLI auth 写 `codex_auth.age`,MCP OAuth 写 `mcp_oauth.age`,gateway OAuth 写 `gateway_oauth.age`(与主 auth 的文件和加密 key 隔离)。[E: codex-rs/secrets/src/local.rs:42][E: codex-rs/secrets/src/local.rs:43][E: codex-rs/secrets/src/local.rs:44][E: codex-rs/secrets/src/local.rs:45][E: codex-rs/secrets/src/local.rs:60][E: codex-rs/secrets/src/local.rs:62][E: codex-rs/secrets/src/local.rs:64][E: codex-rs/secrets/src/local.rs:66][E: codex-rs/secrets/src/local.rs:66]

`LocalSecretsBackend` 的文件结构含 `version` 和 `secrets` map;`set`、`get`、`delete`、`list` 经 `read_snapshot` 读当前密文,再按 scope/name 读写。[E: codex-rs/secrets/src/local.rs:70][E: codex-rs/secrets/src/local.rs:71][E: codex-rs/secrets/src/local.rs:72][E: codex-rs/secrets/src/local.rs:155][E: codex-rs/secrets/src/local.rs:166][E: codex-rs/secrets/src/local.rs:173][E: codex-rs/secrets/src/local.rs:186][E: codex-rs/secrets/src/local.rs:234] 解密结果按 path、ciphertext hash 和 passphrase hash 缓存;即使命中缓存,读值仍需要当前 keyring passphrase。[E: codex-rs/secrets/src/local.rs:84][E: codex-rs/secrets/src/local.rs:84][E: codex-rs/secrets/src/local.rs:262][E: codex-rs/secrets/src/local.rs:263][E: codex-rs/secrets/src/local.rs:264][E: codex-rs/secrets/src/local.rs:265] 保存时 encrypt 后 atomic write;passphrase 从 keyring 读取或首次生成,是 32 bytes random。[E: codex-rs/secrets/src/local.rs:312][E: codex-rs/secrets/src/local.rs:314][E: codex-rs/secrets/src/local.rs:349][E: codex-rs/secrets/src/local.rs:356][E: codex-rs/secrets/src/local.rs:486][E: codex-rs/secrets/src/local.rs:487]

`environment_id_from_cwd` 优先使用 Git repo root 的目录名；没有 repo root/name 时，才用 canonicalized cwd 的 SHA-256 短 hash 生成 `cwd-<hash>`。[E: codex-rs/secrets/src/lib.rs:163][E: codex-rs/secrets/src/lib.rs:164][E: codex-rs/secrets/src/lib.rs:168][E: codex-rs/secrets/src/lib.rs:173][E: codex-rs/secrets/src/lib.rs:178][E: codex-rs/secrets/src/lib.rs:183] keyring account helpers 使用 `codex` service 和 `secrets|<hash>` account，`LocalSecretsBackend::load_or_create_passphrase` 会用这些 helper 保存 secret-store passphrase。[E: codex-rs/secrets/src/lib.rs:27][E: codex-rs/secrets/src/lib.rs:188][E: codex-rs/secrets/src/lib.rs:198][E: codex-rs/secrets/src/lib.rs:210][E: codex-rs/secrets/src/local.rs:349] sanitizer 会用 regex redact OpenAI key、AWS access key、bearer token 和常见 secret assignment pattern。[E: codex-rs/secrets/src/sanitizer.rs:4][E: codex-rs/secrets/src/sanitizer.rs:5][E: codex-rs/secrets/src/sanitizer.rs:7][E: codex-rs/secrets/src/sanitizer.rs:9][E: codex-rs/secrets/src/sanitizer.rs:16][E: codex-rs/secrets/src/sanitizer.rs:19]

## 设计动机与权衡

`AutoAuthStorage` 的 keyring-first/file-fallback 让支持 keyring 的平台优先走 OS credential store，同时保留无 keyring 环境的可用性。[I] 该行为由 `AutoAuthStorage::load_active` 和 `AutoAuthStorage::save` 中的 fallback 分支直接体现。[E: codex-rs/login/src/auth/storage.rs:900][E: codex-rs/login/src/auth/storage.rs:905][E: codex-rs/login/src/auth/storage.rs:819][E: codex-rs/login/src/auth/storage.rs:821]

`SecretsKeyringAuthStorage` 把 auth payload 放进 age 加密文件、只把 passphrase 放进 OS keyring，降低了直接在 keyring value 中保存整段 serialized auth 的依赖面；这是由 `AuthKeyringBackendKind::Secrets` 的注释、`SecretsKeyringAuthStorage::new` 的 namespace 选择和 `LocalSecretsBackend::load_or_create_passphrase` 的 keyring 用法共同支撑的推断。[I][E: codex-rs/config/src/types.rs:201][E: codex-rs/login/src/auth/storage.rs:593][E: codex-rs/login/src/auth/storage.rs:597][E: codex-rs/secrets/src/local.rs:349][E: codex-rs/secrets/src/local.rs:356]

## Gotchas

- keyring auth storage 的 account key 与 canonicalized `codex_home` 绑定；移动 `codex_home` 可能导致 keyring account key 变化。[I]
- `FileAuthStorage::save` 依赖临时文件的 0600 mode，但这只覆盖 Unix permissions 语义；跨平台权限细节由 Rust/OpenOptionsExt 条件编译和平台 filesystem 处理。[I]
- local dev build 会把 configured `Keyring`/`Auto` CLI auth storage 解析成 `File`，这会绕过 keyring 与 secrets backend。[E: codex-rs/core/src/config/mod.rs:324][E: codex-rs/core/src/config/mod.rs:331][E: codex-rs/core/src/config/mod.rs:332]
- `ChatgptAuthTokens` 形态会强制使用 `Ephemeral` storage，不跟随配置的 auth credentials store mode。[E: codex-rs/login/src/auth/manager.rs:2092][E: codex-rs/login/src/auth/manager.rs:2096]
- `secrets` local store 的 passphrase 会保存在 keyring；如果 keyring 不可用，local secret store 的具体失败行为要沿 `LocalSecretsBackend::load_or_create_passphrase` 调用链判断。[E: codex-rs/secrets/src/local.rs:335][E: codex-rs/secrets/src/local.rs:349][E: codex-rs/secrets/src/local.rs:356]

## Sources

- `codex-rs/login/src/auth/storage.rs`
- `codex-rs/login/src/auth/storage/saved_sessions.rs`
- `codex-rs/keyring-store/src/lib.rs`
- `codex-rs/secrets/src/lib.rs`
- `codex-rs/secrets/src/local.rs`
- `codex-rs/secrets/src/sanitizer.rs`
- `codex-rs/config/src/types.rs`
- `codex-rs/core/src/config/auth_keyring.rs`
- `codex-rs/core/src/config/mod.rs`

## 相关

- `subsys.config-auth.auth-flows`: auth storage 的写入来源。
- `config.auth-account`: auth storage mode 与 account restriction 配置。
- `subsys.platform.agent-identity`: agent identity 如何保存私钥材料并生成 assertion。
