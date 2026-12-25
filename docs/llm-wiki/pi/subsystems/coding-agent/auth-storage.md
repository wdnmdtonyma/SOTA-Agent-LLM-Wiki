---
id: subsys.coding-agent.auth-storage
title: 凭证持久化与运行时覆盖
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/auth-storage.ts
  - packages/coding-agent/src/core/runtime-credentials.ts
  - packages/ai/src/auth/types.ts
symbols:
  - AuthStorage
  - FileAuthStorageBackend
  - RuntimeCredentials
  - readStoredCredential
related:
  - surface.providers.auth
  - subsys.coding-agent.model-registry
  - subsys.ai.credential-store
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `AuthStorage` 是 coding-agent 对 `pi-ai` `CredentialStore` 的持久化实现；临时 `--api-key` 已拆到 `RuntimeCredentials`，provider auth 解析、OAuth 刷新与登录编排则属于 `ModelRuntime`/`pi-ai Models`。

## 能回答的问题

- `auth.json` 保存什么，默认在哪里，权限与跨进程锁是什么？
- `CredentialStore.modify()` 为何是唯一写入入口？
- stored API key 中的命令/环境模板何时解析？
- runtime API key 是否写入 `auth.json`？
- 哪些旧 `AuthStorage` API 已从当前实现移走？

## 数据与接口边界

`auth.json` 是以 provider id 为 key、每个 provider 一个 type-tagged credential 的对象；`Credential` 是 `ApiKeyCredential | OAuthCredential`，前者可带 `key` 与 provider-scoped `env`，后者带 refresh/access/expiry 字段 [E: packages/ai/src/auth/types.ts:17] [E: packages/ai/src/auth/types.ts:18] [E: packages/ai/src/auth/types.ts:20] [E: packages/ai/src/auth/types.ts:24] [E: packages/ai/src/auth/types.ts:25] [E: packages/ai/src/auth/types.ts:26] [E: packages/ai/src/auth/types.ts:27] [E: packages/ai/src/auth/types.ts:32] [E: packages/ai/src/auth/types.ts:33] [E: packages/ai/src/auth/types.ts:37]。

`CredentialStore` 暴露 `read`、不泄露 secret 的 `list`、序列化 read-modify-write 的 `modify` 和删除 credential 的 `delete` [E: packages/ai/src/auth/types.ts:65] [E: packages/ai/src/auth/types.ts:65] [E: packages/ai/src/auth/types.ts:70] [E: packages/ai/src/auth/types.ts:86] [E: packages/ai/src/auth/types.ts:90] [E: packages/ai/src/auth/types.ts:87]。OAuth refresh 需要在 `modify` 锁内重读当前 credential，因而持久层只提供原子存储原语，不再自己实现 provider-specific refresh [I]。

## 文件后端

`FileAuthStorageBackend` 默认把路径设为 `getAgentDir()/auth.json` 并规范化；创建父目录时使用 `0o700`。[E: packages/coding-agent/src/core/auth-storage.ts:61] [E: packages/coding-agent/src/core/auth-storage.ts:64] [E: packages/coding-agent/src/core/auth-storage.ts:68] [E: packages/coding-agent/src/core/auth-storage.ts:71] `AUTH_FILE_WRITE_OPTIONS` 带 `mode: 0o600`, 但这个 mode **只在创建文件时生效**; 之后 `writeFileSync` 不再 `chmodSync`, 以免覆盖管理员设好的权限和 ACL。[E: packages/coding-agent/src/core/auth-storage.ts:37] [E: packages/coding-agent/src/core/auth-storage.ts:37] [E: packages/coding-agent/src/core/auth-storage.ts:77] [E: packages/coding-agent/src/core/auth-storage.ts:108] 读回 JSON 时用 `stripBom()`, 避免 UTF-8 BOM 让 parse 失败。[E: packages/coding-agent/src/core/auth-storage.ts:368] [E: packages/coding-agent/src/core/auth-storage.ts:508]

同步路径通过 `getRetryableLockErrorCode()` 重试 `ELOCKED`(以及 Windows 上短暂 delete-pending 触发的 `EPERM`), 最多 10 次、间隔 20ms, 并调用 `lockfile.lockSync(path)`(不再传 `realpath: false`, 让 symlink 指向同一 `auth.json` 的别名共用一把锁, `#11655`); 拿到锁后读取当前 JSON，由 callback 返回 `{ result, next }`，只有 `next` 存在时才写回，并在 `finally` 释放锁。[E: packages/coding-agent/src/core/auth-storage.ts:24] [E: packages/coding-agent/src/core/auth-storage.ts:75] [E: packages/coding-agent/src/core/auth-storage.ts:81] [E: packages/coding-agent/src/core/auth-storage.ts:87] [E: packages/coding-agent/src/core/auth-storage.ts:89] [E: packages/coding-agent/src/core/auth-storage.ts:98] [E: packages/coding-agent/src/core/auth-storage.ts:104] [E: packages/coding-agent/src/core/auth-storage.ts:108] [E: packages/coding-agent/src/core/auth-storage.ts:113]

异步路径同样不传 `realpath: false`, 使用 retry/backoff、30 秒 stale threshold 与 compromised callback, 并对 Windows `EPERM` 另设 `MAX_EPERM_RETRIES = 5` 上限; 读前、写前、返回前都会检查 lock 是否已 compromised。[E: packages/coding-agent/src/core/auth-storage.ts:22] [E: packages/coding-agent/src/core/auth-storage.ts:125] [E: packages/coding-agent/src/core/auth-storage.ts:132] [E: packages/coding-agent/src/core/auth-storage.ts:139] [E: packages/coding-agent/src/core/auth-storage.ts:143] [E: packages/coding-agent/src/core/auth-storage.ts:178] [E: packages/coding-agent/src/core/auth-storage.ts:182] [E: packages/coding-agent/src/core/auth-storage.ts:186] [E: packages/coding-agent/src/core/auth-storage.ts:191] `InMemoryAuthStorageBackend` 提供相同接口，适合 SDK/tests 注入。[E: packages/coding-agent/src/core/auth-storage.ts:294] [E: packages/coding-agent/src/core/auth-storage.ts:298]

## AuthStorage 控制流

`AuthStorage.create()` 选择文件后端，`fromStorage()` 接受任意 backend，`inMemory()` 先写入初始 JSON 再复用 `fromStorage()` [E: packages/coding-agent/src/core/auth-storage.ts:349] [E: packages/coding-agent/src/core/auth-storage.ts:354] [E: packages/coding-agent/src/core/auth-storage.ts:358] [E: packages/coding-agent/src/core/auth-storage.ts:361]。constructor 并不总是 `reload()`: 当 `authPath` 已设且 `getFileRevision(authPath)` 与共享 `AuthFileReadState.revision` 相等时直接 return; 否则才 `reload()`。reload 失败时保留上一个有效的内存快照 [E: packages/coding-agent/src/core/auth-storage.ts:334] [E: packages/coding-agent/src/core/auth-storage.ts:342] [E: packages/coding-agent/src/core/auth-storage.ts:343] [E: packages/coding-agent/src/core/auth-storage.ts:344] [E: packages/coding-agent/src/core/auth-storage.ts:346] [E: packages/coding-agent/src/core/auth-storage.ts:379] [E: packages/coding-agent/src/core/auth-storage.ts:389]。

`read(provider)` 走 `readLatestData()`: 无 `authPath` 时总是从 storage reload; 有 path 时仅当 file revision 与缓存不同才 reload。API-key credential 会在返回前通过 `resolveConfigValue(key, env)` 展开命令/环境配置，OAuth credential 原样返回 [E: packages/coding-agent/src/core/auth-storage.ts:403] [E: packages/coding-agent/src/core/auth-storage.ts:405] [E: packages/coding-agent/src/core/auth-storage.ts:409] [E: packages/coding-agent/src/core/auth-storage.ts:410] [E: packages/coding-agent/src/core/auth-storage.ts:443] [E: packages/coding-agent/src/core/auth-storage.ts:444] [E: packages/coding-agent/src/core/auth-storage.ts:446] [E: packages/coding-agent/src/core/auth-storage.ts:448]。

`modify(provider, fn)` 在异步锁内重读全量 JSON，把当前 provider 交给 callback；callback 返回 `undefined` 表示不改，返回 credential 才合并并写回 pretty JSON；写入 `api_key` 且带 `key` 时调用 `clearConfigValueCacheEntry(written.key)`，让重新保存的 `!command` 键下次解析时重跑命令。[E: packages/coding-agent/src/core/auth-storage.ts:451] [E: packages/coding-agent/src/core/auth-storage.ts:460] [E: packages/coding-agent/src/core/auth-storage.ts:468] [E: packages/coding-agent/src/core/auth-storage.ts:471] [E: packages/coding-agent/src/core/auth-storage.ts:476] `delete()` 同样在锁内重读、删除单个 provider 并写回；`list()` 只返回 provider id 与 credential type。[E: packages/coding-agent/src/core/auth-storage.ts:482] [E: packages/coding-agent/src/core/auth-storage.ts:484] [E: packages/coding-agent/src/core/auth-storage.ts:486] [E: packages/coding-agent/src/core/auth-storage.ts:317] [E: packages/coding-agent/src/core/auth-storage.ts:396]

`readStoredCredential()` 是无需构造 store 的一次性同步读取，它不解析配置值，读文件或 JSON 失败时返回 `undefined` [E: packages/coding-agent/src/core/auth-storage.ts:503] [E: packages/coding-agent/src/core/auth-storage.ts:505] [E: packages/coding-agent/src/core/auth-storage.ts:508] [E: packages/coding-agent/src/core/auth-storage.ts:509] [E: packages/coding-agent/src/core/auth-storage.ts:511]。

## 运行时覆盖与迁移结论

`RuntimeCredentials` 把底层 store 与内存 `overrides` map 组合：`setRuntimeApiKey()` 只写 map，`read()` 优先返回 runtime key，否则委托底层 store；`list()` 会把 runtime provider 覆盖成非 secret metadata；`modify()` 追踪 `pendingModifications`，新增 `settled()` 等待在途修改（如已消耗一次性 refresh token 的 OAuth 刷新）落盘或失败后再退出。[E: packages/coding-agent/src/core/runtime-credentials.ts:4] [E: packages/coding-agent/src/core/runtime-credentials.ts:8] [E: packages/coding-agent/src/core/runtime-credentials.ts:14] [E: packages/coding-agent/src/core/runtime-credentials.ts:26] [E: packages/coding-agent/src/core/runtime-credentials.ts:32] [E: packages/coding-agent/src/core/runtime-credentials.ts:46] [E: packages/coding-agent/src/core/runtime-credentials.ts:61] 因此 CLI `--api-key` 不会持久化；`delete()` 同时清掉 runtime override 与 stored credential。[E: packages/coding-agent/src/core/runtime-credentials.ts:65] [E: packages/coding-agent/src/core/runtime-credentials.ts:68]

相对旧版本，`setRuntimeApiKey`、`getApiKey`、`getAuthStatus`、OAuth login/refresh 和 environment fallback 已不在 `AuthStorage`。当前边界是：storage 管原子 credential persistence，runtime overlay 管临时 key，`pi-ai Models`/`ModelRuntime` 管 auth 解析与刷新 [I]。写入 `auth.json` 不再在每次 write 后 `chmod 0o600`；已存在文件的 mode/ACL 保持原样，只有新建时带 `mode: 0o600`。[E: packages/coding-agent/src/core/auth-storage.ts:37] [E: packages/coding-agent/src/core/auth-storage.ts:77] [E: packages/coding-agent/src/core/auth-storage.ts:108]

## Sources

- `packages/coding-agent/src/core/auth-storage.ts`
- `packages/coding-agent/src/core/runtime-credentials.ts`
- `packages/ai/src/auth/types.ts`

## 相关

- [surface.providers.auth](../../surface/providers/auth.md) - 用户可见的 `/login`、`/logout`、认证方式选择与请求优先级。
- [subsys.coding-agent.model-registry](model-registry.md) - `ModelRuntime` 如何消费 store、合成 provider、刷新 availability 并准备请求。
- [subsys.ai.credential-store](../ai/credential-store.md) - `CredentialStore` 与 OAuth refresh 的 ai 层协议。
