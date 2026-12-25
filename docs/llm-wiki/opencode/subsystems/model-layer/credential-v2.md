---
id: model-layer.credential-v2
title: Credential 存储与企业 Identity（OIDC / Command）子系统
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/credential.ts
  - packages/core/src/credential/sql.ts
  - packages/core/src/identity.ts
  - specs/v2/identities.md
symbols: [Credential, CredentialTable, Info, expiring, invalidated, isInvalidated, Identity, METHOD, integrationID, configured, referenced, bearer, requestHeaders, owns, expiry, signIn, providers, NotFoundError, SignInRequiredError, TokenError]
related: [model-layer.auth, model-layer.copilot, model-layer.model-catalog-v2, provider.auth-accounts, integrations.integration-v2, integrations.mcp-client]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `Credential.Service`（全局节点，SQLite `credential` 表）与 `Identity.Service`（Location 节点）分别承担持久化多账号凭据仓储与命名企业身份令牌（`oidc` / `command`）解析；前者通过进程内 Fiber 复用加跨进程 `EffectFlock` 锁保护 OAuth 令牌刷新，后者通过 `identity:<id>` 命名空间隔离凭据并支持 `{identity:<id>}` 请求头动态替换。

## 能回答的问题

- `credential` 表有哪些列，如何支持同一 integration 多账号存储、激活切换与旧格式兼容？
- `Credential.refresh` 如何防止同一进程或跨进程并发刷新同一 OAuth 令牌？
- 刷新被签发方拒绝时，`Credential.invalidated` 为何保留该凭据而不回退到其他账号？
- `Identity` 的 `oidc` 与 `command` 两种类型各自如何获取、缓存与提前刷新令牌？
- `Identity.owns` 如何防止同 ID 身份配置切换 issuer/client 后误发旧令牌？
- `specs/v2/identities.md` 中哪些能力已上线、哪些仍在规划中？

## 职责边界

- **全局 `Credential.Service` vs Location `Identity.Service`**：`Credential.node` 为全局节点（依赖 `Database.node`、`Bus.node`、`EffectFlock.node`），在所有 Location 间共享 SQLite 凭据行 [E: packages/core/src/credential.ts:373]。`Identity.node` 为 Location 节点（依赖 `Config.node`、`Credential.node`、`AppProcess.node`、`httpFetch`），因为不同 Location 的配置文档可能定义不同的 `identities` 映射 [E: packages/core/src/identity.ts:360]。
- **下层认证原语**：`Secret`、`AuthSource`、DPoP、PKCE 回环与 Console 请求封装见 [auth.md](./auth.md)。

## `Credential` 数据模型与仓储（`credential.ts`、`credential/sql.ts`）

### 数据库表结构（`credential/sql.ts`）

`CredentialTable`（表名 `credential`）包含：`id`（主键）、`integration_id`、`label`、`value`（JSON 模式存储 `Credential.Value`：`OAuth | Key | External`）、`connector_id`、`method_id`、`active`（布尔整数）与时间戳字段 [E: packages/core/src/credential/sql.ts:5]。读取时使用 `CredentialLegacy.Value` 解码以兼容 v2.1 之前写入的旧 key 结构 [E: packages/core/src/credential.ts:111]。

### 多账号激活与排序语义

- **查询排序**：`rows()` 按 `asc(active), asc(time_created), asc(id)` 排序，使活跃且最新的凭据落在数组末尾（供 `ManagedPolicy.accounts` 等直接建 `Map` 时自然胜出）[E: packages/core/src/credential.ts:130]。
- **`create` 事务**：默认 `activate !== false` 或当前无存量凭据时停用旧行并激活新行；若旧行没有 `active` 标记（legacy 行）且本次 `activate: false`，会先将原隐式活跃行钉住为 `active: true`，防止插入新行改变默认选择 [E: packages/core/src/credential.ts:228]。
- **`remove` 自动切换**：删除当前活跃凭据时，同一事务中按 `desc(time_created), desc(id)` 选择最新剩余行激活，并发布全局 `Event.Updated` 与 `Event.Switched` [E: packages/core/src/credential.ts:331]。

### 并发安全 OAuth 刷新（`Credential.refresh`）

1. **双层锁（`lock`）**：在 `Effect.uninterruptibleMask` 内，进程内先查 `pending: Map<ID, Fiber>`——命中则直接 `Fiber.join` 复用进行中的刷新及其结果/错误；未命中则在全局 `scope`（而非首个等待的 Session/Location scope）中 `forkIn` 新 Fiber 并挂载跨进程文件锁 `flock.withLock("credential-refresh:${id}")` [E: packages/core/src/credential.ts:157]。
2. **锁内重读与 `stale` 二次检查**：进入锁后重读数据库行，若 `!input.stale(current, now)` 说明已被另一进程/调用方刷新过，直接返回最新值 [E: packages/core/src/credential.ts:182]。
3. **30s 超时与乐观并发防覆盖**：`input.refresh` 限制 `"30 seconds"` 超时；完成后再次读取数据库，若 `access` 或 `refresh` 已在期间被外部修改（如用户重新登录），则**放弃写入**并返回库中较新的行 [E: packages/core/src/credential.ts:186]。
4. **原地失效语义（`invalidated`）**：当签发方拒绝刷新时，`Credential.invalidated` 清空 `access`/`refresh`、`expires` 置 `0` 并写入 `metadata.rejected = true`，**保持该凭据仍处于选中状态**（不自动切换到其他账号），同时发布 `Event.Updated` 通知 UI 提示重新登录 [E: packages/core/src/credential.ts:40]。
5. **默认过期窗口**：`expiring(value, now, margin)` 默认提前 `5 minutes` 判定过期；`expires === 0` 表示签发方未给出有效期 [E: packages/core/src/credential.ts:33]。

## 企业 `Identity` 子系统（`identity.ts`、`specs/v2/identities.md`）

### 命名空间隔离与配置合并

- **独立命名空间**：`Identity.integrationID(id)` 固定返回 `identity:${id}`，确保名为 `openai` 或 `litellm` 的企业身份永远不会读取或覆盖对应 provider/MCP 集成的凭据 [E: packages/core/src/identity.ts:24]。
- **配置覆盖规则**：`configured(entries)` 合并所有 `document` 条目中的 `identities`，后者覆盖前者同名 ID；`providers(entries)` 忽略 `ConfigIntegration.Document`（由集成下发的文档），收集配置中指定了 `identity` 的 provider [E: packages/core/src/identity.ts:79]。
- **错误类型**：定义 `NotFoundError`（未定义）、`SignInRequiredError`（需在 `/connect` 登录）与 `TokenError`（获取或续期失败）[E: packages/core/src/identity.ts:35]。

### `oidc` 类型：归属绑定与令牌刷新

- **`owns(identity, credential)` 强绑定**：仅当 `methodID === "oidc"`、去除尾部 `/` 后的 `metadata.issuer` 相等且 `metadata.client_id` 相等时，才视作当前身份的有效凭据；否则视为未登录，既不发送旧令牌也不使用其 `refresh_token` [E: packages/core/src/identity.ts:110]。
- **提前刷新与 ID Token 独立过期**：`REFRESH_AHEAD = 30s`（避免 Keycloak 5 分钟短期 token 每次请求都续期）；当 `identity.token === "id"` 时，同时校验 `metadata.idToken` 的 JWT `exp` 声明（`expiry` 仅解码不验签）[E: packages/core/src/identity.ts:28]。
- **拒绝刷新即原地失效**：在 `Credential.refresh` 锁内若捕获 `IdentityOidc.RefreshRejected`，仅将该版本调用 `Credential.invalidated` 失效 [E: packages/core/src/identity.ts:244]。
- **共享登录入口（`signIn`）**：按需懒加载 `./identity/oidc.js`；多个 provider 或远程 MCP 服务器引用同一 `oidc` identity 时共享同一份 `identity:<id>` 凭据，UI 标签显示 `<email|preferred_username|name> · <identity.name>` [E: packages/core/src/identity.ts:146]。

### `command` 类型：本地令牌命令

- 通过 `KeyedMutex` 按身份 ID 串行执行，使用 `AppProcess.run`（`extendEnv: true`, `stdin: "ignore"`, `timeout = 60s`, `maxOutputBytes = 1 MiB`）[E: packages/core/src/identity.ts:288]。
- 输出解析（`parseOutput`）：支持裸 token 字符串，或 `{ token, expires_at? }` JSON（`expires_at` 兼容 ISO 8601 与 Unix 秒）；未提供过期时间时默认缓存 `COMMAND_TTL = 5m`，提前 `REFRESH_AHEAD = 30s` 续期 [E: packages/core/src/identity.ts:349]。
- **脱敏报错**：命令失败时仅回报退出码或超限原因，绝不把 stdout 内容放进错误消息（可能包含凭据）[E: packages/core/src/identity.ts:294]。

### Header 模板替换（`Identity.headers` / `requestHeaders`）

- `{identity:<id>}` 占位符在**每次请求时**解析（不同于配置加载期展开的 `{env:...}`），以保证续期后的新令牌生效 [E: specs/v2/identities.md:110]。
- `requestHeaders` 规则：若 provider 的 `headers` 中已显式引用 `{identity:<id>}`，则只保留替换后的 headers 而**不**再注入 `Authorization: Bearer <token>`；否则强制覆写 `Authorization` 头为 bearer token [E: packages/core/src/identity.ts:100]。

## 实现状态（`specs/v2/identities.md`）

- **已实现（无 flag）**：`identities` 配置（`oidc`、`command`）、provider 与远程 MCP 的 `identity` 引用、`headers` 中的 `{identity:<id>}` 替换、`/connect` 下统一“Sign in with `<name>`”入口、PKCE 回环与粘贴重定向 URL、全局 `identity:<id>` 存储及 issuer/`client_id` 绑定 [E: specs/v2/identities.md:175]。
- **尚未实现**：按使用方覆盖 scope 的 `{ id, scope }` 对象形式、`/connect` 中展示 `command` 身份、OIDC 设备授权流、MCP server `headers` 内的 `{identity:<id>}` 替换、401 后自动刷新重试一次、以及 `/.well-known/opencode` 来源身份的信任与 RFC 8693 token exchange 规则 [E: specs/v2/identities.md:183]。

## 设计动机与常见 Gotcha

- **常规 OAuth 续期不发 `Event.Updated`**：`Credential.refresh` 仅在刷新后 `access` 与 `refresh` 均为空（即被签发方拒绝而失效）时发布 `Event.Updated`，避免日常静默续期扰动客户端 UI [E: packages/core/src/credential.ts:198]。
- **命令缓存键含序列化命令数组**：若配置改动了 `command` 参数，内存缓存自动失效重跑 [E: packages/core/src/identity.ts:280]。
- **Identity `command` 的 `expires_at` 必须是有效 ISO 8601 或有限 Unix 秒**：非法值被解析为 `NaN` 并明确报错拒绝使用 [E: packages/core/src/identity.ts:300]。

## Sources

- `packages/core/src/credential.ts`
- `packages/core/src/credential/sql.ts`
- `packages/core/src/identity.ts`
- `specs/v2/identities.md`

## 相关

- [auth.md](./auth.md)
- [copilot.md](./copilot.md)
- [model-catalog-v2.md](./model-catalog-v2.md)
- [auth-accounts.md](../../surface/providers/auth-accounts.md)
- [integration-v2.md](../integrations/integration-v2.md)
- [mcp-client.md](../integrations/mcp-client.md)
