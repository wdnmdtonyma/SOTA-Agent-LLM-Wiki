---
id: integrations.integration-v2
title: Integration v2 与 WellKnown 发现
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/integration.ts
  - packages/core/src/integration/access.ts
  - packages/core/src/integration/connection.ts
  - packages/core/src/wellknown.ts
  - packages/core/src/wellknown/plugin.ts
symbols:
  - Integration
  - IntegrationConnection
  - WellKnown
  - WellKnownPlugin
  - providerAccess
  - CodeRequiredError
  - AuthorizationError
  - AttemptNotFoundError
related:
  - model-layer.credential-v2
  - model-layer.auth
  - provider.auth-accounts
  - provider.resolution
  - integrations.question
  - server.plugin-system
  - persistence.eventing
  - config.v2-integrations
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `Integration`（`@opencode/Integration`）是每个 `Location` 内的统一身份与连接注册表，将 provider/plugin 的认证方式（`oauth` / `command` / `key` / `external` / `env`）与 `Credential.Service` 存储解耦，并配合全局服务 `WellKnown`（`@opencode/WellKnown`）实现 `/.well-known/opencode` manifest 与远程配置发现。

## 能回答的问题

- `Integration.Service` 支持哪五种认证方法，以及它们如何映射到 `Credential` 与环境变量连接？
- OAuth 授权尝试（`auto` 与 `code` 模式）与 `command` 认证尝试的状态机、过期清理和取消机制如何工作？
- 共享身份（`OAuthImplementation.identity`）如何让多个 integration 复用同一份凭据并限制可提供的方法？
- `providerAccess` WeakMap 的用途是什么，为什么不把它暴露在 `Integration.Interface` 上？
- `WellKnown.Service` 如何拉取、缓存和刷新 `/.well-known/opencode` manifest 与 `remote_config`？
- `WellKnownPlugin` 如何把 manifest 的 `auth` 命令动态注入 `Integration`？

## 职责边界

- **`Integration.Service`**（Location 级节点）[E: packages/core/src/integration.ts:274]：管理 integration 元数据（`Ref`）、认证方法（`Method`）与 OAuth 实现（`OAuthImplementation`）；持有内存态 OAuth/command 授权尝试（`attempts` / `commandAttempts`）与进程内连接状态映射（`statuses`）[E: packages/core/src/integration.ts:319-324]。凭据值本身的持久化与刷新锁由 `Credential.Service` 负责 [E: packages/core/src/integration.ts:197]。
- **`IntegrationConnection`**（`packages/core/src/integration/connection.ts`）：重导出 `@opencode/schema/connection` 中的 `CredentialInfo`、`EnvInfo`、`Info`、`Status`，并提供 `key()` 生成稳定连接标识（`credential:<id>` 或 `env:<name>`），使标签变更或 token 刷新不改变连接身份 [E: packages/core/src/integration/connection.ts:18-25]。
- **`providerAccess`**（`packages/core/src/integration/access.ts`）：Core 私有的 `WeakMap<Integration.Interface, Effect.Effect<Access[]>>`，供 provider 层读取当前 integration 及其连接列表而不扩大公开接口 [E: packages/core/src/integration/access.ts:7]。
- **`WellKnown.Service`**（Global 级节点）[E: packages/core/src/wellknown.ts:230]：管理外部 origin 的 `/.well-known/opencode` manifest 发现、KV 持久化缓存（`wellknown:sources` / `wellknown:manifest:<origin>` / `wellknown:config:<origin>`）、环境变量插值与 `remote_config` 拉取 [E: packages/core/src/wellknown.ts:110-114]。
- **`WellKnownPlugin`**（`opencode.wellknown`）[E: packages/core/src/wellknown/plugin.ts:8-9]：在插件初始化时把 `wellknown.snapshot()` 中包含 `auth` 的条目注册为 `command` 类型登录方法（`id: "login"`），并订阅 `WellKnown.Event.Updated` 触发 `ctx.integration.reload()` [E: packages/core/src/wellknown/plugin.ts:13-33]。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/integration.ts` | Location 服务，注册表、连接解析、OAuth/command 尝试生命周期 | `Service`, `layer`, `node`, `OAuthAuthorization`, `OAuthImplementation`, `CodeRequiredError`, `AuthorizationError`, `AttemptNotFoundError` |
| `packages/core/src/integration/access.ts` | Core 私有 WeakMap 通道 | `providerAccess` |
| `packages/core/src/integration/connection.ts` | 连接 schema 重导出与身份键函数 | `IntegrationConnection.key`, `CredentialInfo`, `EnvInfo`, `Info`, `Status` |
| `packages/core/src/wellknown.ts` | Global 服务，发现与缓存 `/.well-known/opencode` | `Service`, `Manifest`, `Auth`, `RemoteConfig`, `Config`, `inspect`, `resolve`, `Event`, `node` |
| `packages/core/src/wellknown/plugin.ts` | 内置插件 `opencode.wellknown` | `WellKnownPlugin.Plugin` |

## 数据模型

### 五种认证方法与实现

`Integration` 导出五种方法 schema（来自 `@opencode/schema/integration`）及对应实现类型 [E: packages/core/src/integration.ts:43-56]：[E: packages/core/src/integration.ts:127-132]

| 方法类型 | 实现接口 | 特殊字段 / 行为 |
|---|---|---|
| `oauth` | `OAuthImplementation` | 唯一存入 `entry.implementations` 的实现 [E: packages/core/src/integration.ts:353-354]；支持 `identity` 共享登录、`authorize(answer)`、`refresh`、`revoke`、`label` [E: packages/core/src/integration.ts:81-102] |
| `command` | `CommandImplementation` | 通过 `AppProcess.Service` 启动外部命令，收集 `stdout` 作为 key 凭据，流式累积 `stderr` 到 `attempt.message` [E: packages/core/src/integration.ts:747-783] |
| `key` | `KeyImplementation` | 直接通过 `connection.key()` 校验可选表单后写入 `Credential.Key`（表单答案存入 `metadata`）[E: packages/core/src/integration.ts:843-858] |
| `external` | `ExternalImplementation` | 通过 `connection.external()` 校验表单后写入仅含 `methodID` 与 `metadata` 的 `Credential.External` 引用 [E: packages/core/src/integration.ts:862-878] |
| `env` | `EnvImplementation` | 不落盘；在 `resolveConnections()` 时扫描 `method.names` 中非空的 `process.env[name]` 动态投影为 `{ type: "env", name }` [E: packages/core/src/integration.ts:435-439] |

### 错误类型

- `CodeRequiredError`（`Integration.CodeRequired`）：`mode === "code"` 的 OAuth 尝试在 `complete()` 未提供 `code` 时返回 [E: packages/core/src/integration.ts:145]。
- `AuthorizationError`（`Integration.Authorization`）：包装 `authorize()`、表单校验或 `refresh()` 的失败原因 [E: packages/core/src/integration.ts:148-155]。
- `AttemptNotFoundError`（`Integration.AttemptNotFound`）：`attemptID` 不存在或 `integrationID` 不匹配时返回 [E: packages/core/src/integration.ts:157-160]。

### 尝试时间窗口常量

- `attemptLifetime`: `10 minutes`（若 `authorization.expiresAt` 存在则优先使用）[E: packages/core/src/integration.ts:275]。
- `terminalRetention`: `1 minute`（终态 `complete` / `failed` / `expired` 保留 1 分钟供轮询读取）[E: packages/core/src/integration.ts:279]。
- `scrubInterval`: `30 seconds`（清理循环间隔）[E: packages/core/src/integration.ts:279]。

### WellKnown Manifest Schema

`WellKnown.Manifest` 包含三个可选字段 [E: packages/core/src/wellknown.ts:28-32]：

- `auth`: `{ command: string[], env: string }` [E: packages/core/src/wellknown.ts:13-16]。
- `config`: `Record<string, Json> | null` [E: packages/core/src/wellknown.ts:24-25]。
- `remote_config`: `{ url: string, headers?: Record<string, string> }` [E: packages/core/src/wellknown.ts:18-22]。

## 控制流

### 1. 注册表变换与通知

1. `State.create` 创建 `integration` 状态，初始含 `validated: false`、`integrations: Map` 与 `identities: Set` [E: packages/core/src/integration.ts:325-327]。
2. `editor.method.update(implementation, { first })` 按 `sameMethod` 去重替换或插入（`first: true` 插在队首），仅当 `"authorize" in implementation` 时写入 `implementations` Map [E: packages/core/src/integration.ts:346-355]。
3. `notify` 回调使用 `State.changes` 对投影后并按 `name` 排序的条目做变更检测，首次调用把 `data.validated` 置为 `true`，变化时发布 `Integration.Event.Updated` [E: packages/core/src/integration.ts:367-372]。

### 2. 连接解析与共享身份（`identity`）

1. `savedFor(id, entry)` 同时读取自身凭据 `credentials.list(id)` 和该 integration 下所有 `implementation.identity.integrationID` 的共享凭据 [E: packages/core/src/integration.ts:403-407]。
2. `resolveConnections()` 先按存储顺序运行共享身份的 `identity.status(item.value)` 回调，再**倒序**（让最新激活账户排最前）推入共享连接与自身连接，最后附加当前有值的 `env` 连接 [E: packages/core/src/integration.ts:412-441]。
3. `offered(data, entry)` 决定对外展示的方法：若存在带 `identity` 的 OAuth 方法或 `data.identities.has(entry.ref.id)`（该 provider 直接发送某个共享身份或命令身份的 token），则只返回带 `identity` 的方法（无则返回空数组），避免用户保存不会被使用的独立凭据；旧连接仍保留在 `connections` 中便于移除 [E: packages/core/src/integration.ts:468-471]。
4. `connection.active(id)` 返回 `resolveConnections()[0]` [E: packages/core/src/integration.ts:825-828]。
5. `connection.resolve(connection)` 对 `env` 读取 `process.env[name]` 构造 `Credential.Key`；对 `oauth` 在 `Credential.expiring()` 为真且找到 `refresh` 实现时，委托 `credentials.refresh(credential.id, { stale: Credential.expiring, refresh })` 并发去重刷新 [E: packages/core/src/integration.ts:830-841]。
6. `connection.remove(credentialID)` 先尝试调用 OAuth 实现的 `revoke(value)`；远端登出失败仅记录 warning，随后仍删除本地凭据 [E: packages/core/src/integration.ts:883-899]。

### 3. OAuth 授权尝试状态机

1. `oauth.connect()` 查找实现并用 `answerError()` 校验方法 `form` 定义与答案 [E: packages/core/src/integration.ts:654-660]；注意无 `form` 的 `key`/`external` 会拒绝非空答案，而无 `form` 的 OAuth 会忽略答案 [E: packages/core/src/integration.ts:990]。
2. 派生独立 `attemptScope = Scope.fork(scope)` 并运行 `method.authorize(answer)`；失败立即关闭该 scope [E: packages/core/src/integration.ts:661-665]。
3. 生成 `AttemptID`，写入 `pending` 状态并调用 `wakeOAuth()` 唤醒惰性清理协程 [E: packages/core/src/integration.ts:666-682]。
4. 若 `authorization.mode === "auto"`，立即在 `attemptScope` 内 fork `authorization.callback` 并以 `settle()` 收尾；若同时提供 `authorization.submit`，返回 `paste: true` 供无本地回调环境粘贴重定向 URL [E: packages/core/src/integration.ts:683-697]。
5. `oauth.complete()` 使用 `SynchronizedRef.modify` 原子地将 `completing` 置为 `true`（`auto` 且带 `submit` 与 `input.code` 时直接转发给 `submit(input.code)` 并让原 `callback` 继续结算；`code` 模式缺 `code` 时抛 `CodeRequiredError`）[E: packages/core/src/integration.ts:919-941]。
6. `settle()` 为 `Effect.uninterruptible`：先用 `claim()` 标记 `persisting: true`（此后无法 cancel 或 expire），写入新凭据（共享身份或 `Credential.isInvalidated` 的旧账户会被替换并继承失效账户的 label），再用 `record()` 写入终态并在 `Effect.ensuring` 中关闭 `attemptScope` [E: packages/core/src/integration.ts:520-557]。
7. `startScrubber()` 使用 `Queue.sliding<void>(1)` 实现**空闲零定时器**：`ref` 为空时阻塞等待 `wake()`，仅在有活跃或终态条目时每 30 秒执行 `scrub()` [E: packages/core/src/integration.ts:625-644]。

### 4. Command 授权尝试

1. `command.connect()` 找到对应 `type: "command"` 方法，建立 `attemptScope` 并在其中 `processes.spawn` [E: packages/core/src/integration.ts:710-747]。
2. `stdout` 由 `AppProcess.collectStream` 收集，`stderr` 逐块追加到 `attempt.message` 供 `command.status()` 实时展示 [E: packages/core/src/integration.ts:748-761]。
3. 非零退出码或空 stdout 视为失败；成功则去除首尾空白并调用 `settleCommand()` 存为 `Credential.Key` [E: packages/core/src/integration.ts:764-775]。

### 5. `WellKnown` 发现与缓存

1. `inspect(origin)` 请求 `${origin}/.well-known/opencode`（15 秒超时），用 `Manifest` schema 解码 [E: packages/core/src/wellknown.ts:67-73]。
2. `loadEntry(origin)` 成功后写入 `kv.set("wellknown:manifest:<origin>", manifest)`；请求失败时回退读取 KV 缓存的旧 manifest，保证离线重启后仍能尝试加载 `remote_config` [E: packages/core/src/wellknown.ts:122-141]。
3. `resolveEntry(entry, variables)` 收集内联 `manifest.config`，若存在 `manifest.remote_config`，对 URL 和 headers 执行 `{env:NAME}` 替换（优先 `variables[name]` 再回退 `process.env[name]`），请求远程 JSON；若响应体包含合法 `remote.config` 对象则取该字段，否则把整份 JSON 作为配置追加 [E: packages/core/src/wellknown.ts:86-108]。
4. `refresh()`、`add()`、`remove()` 通过 `Semaphore.makeUnsafe(1)` 串行化；`refresh()` 仅在 `isDeepStrictEqual(Ref.getUnsafe(cache), next)` 为假时更新缓存并发布全局事件 `WellKnown.Event.Updated` [E: packages/core/src/wellknown.ts:163-212]。

## 设计动机与权衡

- **注册表与凭据存储分离**：`Integration.revision()` 只追踪定义变更而不随 token 刷新自增，避免下游高频无效重建 [E: packages/core/src/integration.ts:197]。
- **私有 `providerAccess` WeakMap**：provider 批量读取连接时可能早于 `validated`，`providerAccess` 在未校验或存在连接/OAuth 实现时返回完整投影，否则返回精简 `{ id, name, connections }`，既避免循环依赖又减少无谓字段开销 [E: packages/core/src/integration.ts:972-979]。
- **进程内 `statuses` 不落盘**：运行时连接故障（如上游拒绝）由 `connection.status()` 保存在内存 `Map` 中并通过 `Integration.Event.Updated` 通知 UI，重启后自然重新探测 [E: packages/core/src/integration.ts:322-324]。
- **空闲零定时器清理器**：大量 idle `Location` 常驻进程时，`Queue.sliding(1)` 门控保证没有活跃尝试的 `Location` 不会挂着 30 秒周期定时器 [E: packages/core/src/integration.ts:625-639]。

## Gotchas

- `connection.key()` 与 `connection.external()` 在找不到对应方法时走 `Effect.die`（`key`）或 `AuthorizationError`（`external`），调用方需区分契约错误与可恢复授权错误 [E: packages/core/src/integration.ts:848] [E: packages/core/src/integration.ts:868]。
- `oauth.connect()` 在方法不存在时同样 `Effect.die`，且 `command.connect()` 在 `method.command[0]` 为空时 `Effect.die` [E: packages/core/src/integration.ts:655-657] [E: packages/core/src/integration.ts:719-720]。
- `WellKnown.add()` 强制要求 `entry.manifest.auth` 存在，仅提供 `config` 或 `remote_config` 的 origin 会被拒绝添加 [E: packages/core/src/wellknown.ts:183]。
- `WellKnown.Event.Updated` 是 `Bus.ephemeral` 且带 `{ global: true }` 发布，只在当前进程内存总线广播，不会持久化进事件日志 [E: packages/core/src/wellknown.ts:61-62] [E: packages/core/src/wellknown.ts:171]。

## Sources

- `packages/core/src/integration.ts`
- `packages/core/src/integration/access.ts`
- `packages/core/src/integration/connection.ts`
- `packages/core/src/wellknown.ts`
- `packages/core/src/wellknown/plugin.ts`

## 相关

- [Credential v2](../model-layer/credential-v2.md)
- [Auth](../model-layer/auth.md)
- [Provider Auth & Accounts](../../surface/providers/auth-accounts.md)
- [Provider Resolution](../../surface/providers/resolution.md)
- [Question / Form](question.md)
- [Plugin System](../server/plugin-system.md)
- [Eventing](../persistence/eventing.md)
- [Config v2 Integrations](../../surface/config/v2-integrations.md)
