---
id: provider.auth-accounts
title: 认证、多账号与 Identity
kind: surface
tier: T1
v: v2
source:
  - packages/core/src/credential.ts
  - packages/core/src/integration.ts
  - packages/core/src/identity.ts
  - packages/core/src/console-access.ts
  - packages/cli/src/commands/handlers/auth/account.ts
  - packages/cli/src/commands/handlers/auth/export.ts
  - packages/cli/src/commands/handlers/auth/form.ts
  - packages/cli/src/commands/handlers/auth/import.ts
  - packages/cli/src/commands/handlers/auth/list.ts
  - packages/cli/src/commands/handlers/auth/login.ts
  - packages/cli/src/commands/handlers/auth/logout.ts
  - packages/cli/src/commands/handlers/auth/shared.ts
  - packages/cli/src/commands/handlers/auth/switch.ts
symbols:
  - Credential
  - Integration
  - Identity
  - ConsoleAccess
  - Credential.refresh
  - Integration.oauth
  - Integration.command
  - Identity.signIn
related:
  - provider.resolution
  - model-layer.credential-v2
  - integrations.integration-v2
  - model-layer.auth
  - cli.commands
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# 认证、多账号与 Identity

> OpenCode 2.x 通过全局数据库表驱动的 `Credential.Service`（跨进程锁刷新与多账号激活切换）、Location 级的 `Integration.Service`（Key / External / OAuth / Command / Env 五类连接方式与共享登录态）、`Identity.Service`（OIDC 与 Command 命名身份令牌）以及 `ConsoleAccess` 统一管理所有模型与扩展认证，并由 `opencode auth` 子命令族暴露 CLI 工作流。

## 能回答的问题

- 同一 Provider 绑定多个账号时，如何存储、激活、切换以及在 OAuth 刷新失败时防止悄悄切到另一账号？
- `Integration.Service` 的五种方法（`key`、`external`、`oauth`、`command`、`env`）和 `attempt` 生命周期如何运作？
- 共享企业身份（`Identity` 的 `oidc` 与 `command`）如何跨多个 Provider 与 MCP 复用同一凭证而不污染同名 integration？
- `ConsoleAccess` 如何处理历史 `console.opencode.ai` 域名迁移和请求作用域？
- `opencode auth` CLI 子命令包含哪些能力与非交互参数约束？

## 1. `Credential.Service`：全局凭证与跨进程刷新锁

`Credential.Service` 是全局节点（`makeGlobalNode`），持久化在 `CredentialTable` 中，支持三种凭证类型：`key`、`oauth` 与 `external` [E: packages/core/src/credential.ts:24]。读取时使用 `CredentialLegacy.Value` 兼容 v2.1 之前的旧 key 结构 [E: packages/core/src/credential.ts:109]。

- **多账号与激活顺序**：查询按 `active ASC, time_created ASC, id ASC` 排序，`Integration.resolveConnections` 倒序压入连接列表，使当前活跃账号排在 `[0]` [E: packages/core/src/credential.ts:126]。`create()` 默认将其设为活跃（除非 `activate: false` 且已有凭证），事务内先清空同 `integration_id` 的 `active` 标记再激活新记录；删除当前活跃账号时自动回落到最新创建时间的一条记录 [E: packages/core/src/credential.ts:333]。
- **事件语义**：`create` 与 `remove` 发布全局 `Credential.Event.Updated`；激活对象变化时额外发布 `Credential.Event.Switched`。常规 OAuth token 续期不发 `Updated`，但若刷新结果清空了 `access` 与 `refresh`（如授权被吊销），则触发 `Updated` 以便界面提示重新登录 [E: packages/core/src/credential.ts:200]。
- **跨进程互斥刷新 `refresh()`**：
  - 进程内通过 `pending` Map 共享同一 `Fiber`（包括失败结果）；跨进程通过 `EffectFlock.withLock("credential-refresh:<id>")` 串行化 [E: packages/core/src/credential.ts:159]。
  - 拿锁后二次读库：若 `stale(current, now)` 已为 `false` 直接返回其他进程刚刷新的值；外部 `refresh` 调用限时 `30 seconds`；写回前再读库确认 `access`/`refresh` 未在期间被改写，防止覆盖新登录 [E: packages/core/src/credential.ts:175]。
- **失效锁定（`invalidated`）**：`expiring()` 默认提前 5 分钟判定过期（`expires === 0` 表示无到期时间） [E: packages/core/src/credential.ts:34]。刷新被签发方明确拒绝时，调用 `Credential.invalidated` 清空令牌并写入 `metadata.rejected: true`，**保留该账号为选中状态**，避免系统静默切回其他账号导致误计费或越权 [E: packages/core/src/credential.ts:41]。

## 2. `Integration.Service`：五种认证方法与 Attempt 状态机

`Integration.Service` 为每个 Location 维护插件注册的认证方式与运行时连接状态（`statuses` Map 仅驻留内存，不落库） [E: packages/core/src/integration.ts:329]。

| 方法类型 | 说明 | 落库形态 | 关键行为 |
|---|---|---|---|
| `key` | 粘贴 API Key / PAT，可带 `form` | `Credential.Key`（附 `metadata`） | 校验 `answerError(method.form, answer)` 后写入凭证 [E: packages/core/src/integration.ts:843] |
| `external` | 依赖外部 CLI/环境（如 AWS Profile、Claude Agent） | `Credential.External` | 保存 `methodID` 与表单元数据，不存密钥本体 [E: packages/core/src/integration.ts:875] |
| `oauth` | 交互式授权（`mode: "auto"` 本地回调或 `"code"` 手动输入） | `Credential.OAuth` | 维护 `attempts` 状态机；支持 `submit(redirect)` 粘贴重定向 URL [E: packages/core/src/integration.ts:627] |
| `command` | 执行外部命令获取密钥 stdout | `Credential.Key` | 维护 `commandAttempts` 状态机，收集 `stderr` 作为进度/错误文本 [E: packages/core/src/integration.ts:694] |
| `env` | 读取环境变量列表 `names` | 不落库 | 运行时 `resolve` 直接读取 `process.env[name]` [E: packages/core/src/integration.ts:828] |

- **Attempt 生命周期与惰性清理**：`attemptLifetime` 为 10 分钟，`terminalRetention` 为 1 分钟，`scrubInterval` 为 30 秒；只有存在未清理条目时才唤醒清理协程，空闲 Location 不挂起定时器 [E: packages/core/src/integration.ts:285]。正在落库（`persisting: true`）的 attempt 不可取消、过期或重复认领。
- **共享登录（`OAuthImplementation.identity`）**：多个 integration 可共享同一个 `identity.integrationID` 下存储的凭证；一旦某 integration 提供了共享登录或被 `editor.identity(id)` 标记，`offered()` 仅对外暴露该共享登录方式（或空列表），避免用户误存无人读取的独立 API key [E: packages/core/src/integration.ts:476]。
- **远端登出 `remove()`**：若删除的是 OAuth 凭证且实现注册了 `revoke`，先尝试远端吊销（失败仅记 warning），再删本地记录 [E: packages/core/src/integration.ts:886]。

## 3. `Identity.Service`：命名 OIDC 与 Command 身份

`Identity.Service` 支持配置级 `identities` 定义的两类令牌源：

- **命名空间隔离**：`Identity.integrationID(id)` 固定为 `identity:${id}`，避免名为 `openai` 或 `litellm` 的企业身份与同名 Provider/MCP 凭证冲突 [E: packages/core/src/identity.ts:24]。
- **占位符与 Bearer 注入**：`referenced()` 解析 header 值中的 `{identity:<id>}`；`requestHeaders()` 在请求头已引用该身份时仅做替换，否则用 `bearer()` 覆盖 `Authorization: Bearer <token>` [E: packages/core/src/identity.ts:99]。
- **OIDC 身份**：`owns()` 校验凭证的 `methodID === "oidc"`、`issuer`（去尾斜杠）和 `client_id` 均与当前配置匹配，防止更换 issuer 后继续发送旧令牌或旧 refresh token [E: packages/core/src/identity.ts:110]。提前 `REFRESH_AHEAD = 30s` 续期（支持 `token: "id"` 时单独检查 JWT `exp` 声明）；遇到 `IdentityOidc.RefreshRejected` 时调用 `Credential.invalidated` 置为失效 [E: packages/core/src/identity.ts:238]。
- **Command 身份**：通过 `AppProcess.run` 执行 `[program, ...args]`（超时 `60s`，最大输出 `1 MiB`），解析纯文本令牌或 `{ token, expires_at }` JSON（支持 ISO 8601 或 Unix 秒），无 `expires_at` 时默认缓存 `COMMAND_TTL = 5m`，并用 `KeyedMutex` 按身份 ID 串行防击穿 [E: packages/core/src/identity.ts:277]。报错时绝不回显 stdout，仅报告退出码，防止泄漏密钥。

## 4. `ConsoleAccess`：OpenCode Console 访问辅助

- 默认服务地址为 `https://opencode.ai/console`；`server()` 自动把 2026 年 8 月前保存的旧域名 `https://console.opencode.ai` 重写到默认地址，避免历史用户被迫重新登录 [E: packages/core/src/console-access.ts:7]。
- `headers()` 生成 `authorization: Bearer <token>` 并在存在 `metadata.orgID` 时附带 `x-org-id` [E: packages/core/src/console-access.ts:18]。
- `request()` 通过 `HttpClient.withScope(http)` 发送请求（`Uint8Array` 以 `application/octet-stream` 上传，对象以 JSON 发送），确保未读取 body 的响应随调用方 Scope 释放 [E: packages/core/src/console-access.ts:30]。

## 5. CLI `opencode auth` 处理器

位于 `packages/cli/src/commands/handlers/auth/`，通过 `OpenCode.make` 连接本地或远程 server 调用 `integration` 与 `credential` HttpApi：

| 文件 | 职责 | 关键细节 |
|---|---|---|
| `shared.ts` | 客户端初始化、加载 integration、目标解析 | `loadIntegrations` 先等待 `waitForPlugins`，并把 `opencode-go` 置顶排序 [E: packages/cli/src/commands/handlers/auth/shared.ts:19] |
| `login.ts` | 交互/非交互连接 integration | 支持传入 HTTP(S) URL 自动触发 `wellknown.add` 发现；交互菜单按 `opencode-go`、`opencode`、`google-ai-plan`、`openai`、`anthropic`、`claude-agent`、`github-copilot`、`google` 优先级排列（MCP 源优先）；`opencode-go` 仅对已保存 Go 密钥的用户展示 [E: packages/cli/src/commands/handlers/auth/login.ts:78] |
| `logout.ts` | 登出并吊销凭证 | 在删除前等待 `Global.Path.config` Location 的插件就绪，以便 OAuth 实现能执行远端 `revoke` [E: packages/cli/src/commands/handlers/auth/logout.ts:35] |
| `switch.ts` | 切换活跃账号 | 调用 `client.credential.activate` [E: packages/cli/src/commands/handlers/auth/switch.ts:34] |
| `list.ts` | 列出已认证 integration 与环境来源 | 支持 `--format json`；文本输出区分 `stored` 与 `environment` [E: packages/cli/src/commands/handlers/auth/list.ts:22] |
| `export.ts` | 导出凭证 JSON | 含敏感密钥，stdout 为 TTY 时向 stderr 输出警告；支持按目标筛选 [E: packages/cli/src/commands/handlers/auth/export.ts:18] |
| `import.ts` | 从 stdin 批量导入凭证 | 使用 `CredentialLegacy` 兼容解码，跳过冲突项 |
| `form.ts` | 渲染认证表单与 `--answer key=value` 解析 | 校验未知字段、未激活条件字段与值格式 [E: packages/cli/src/commands/handlers/auth/form.ts:18] |
| `account.ts` | 交互式选择 integration 与凭证 | 仅列出包含 `type === "credential"` 的 integration |

## Sources

- `packages/core/src/credential.ts`
- `packages/core/src/integration.ts`
- `packages/core/src/identity.ts`
- `packages/core/src/console-access.ts`
- `packages/cli/src/commands/handlers/auth/account.ts`
- `packages/cli/src/commands/handlers/auth/export.ts`
- `packages/cli/src/commands/handlers/auth/form.ts`
- `packages/cli/src/commands/handlers/auth/import.ts`
- `packages/cli/src/commands/handlers/auth/list.ts`
- `packages/cli/src/commands/handlers/auth/login.ts`
- `packages/cli/src/commands/handlers/auth/logout.ts`
- `packages/cli/src/commands/handlers/auth/shared.ts`
- `packages/cli/src/commands/handlers/auth/switch.ts`

## 相关

- [Provider 与模型解析管线](resolution.md) (`provider.resolution`)
- [Credential V2 子系统](../../subsystems/model-layer/credential-v2.md) (`model-layer.credential-v2`)
- [Integration V2 子系统](../../subsystems/integrations/integration-v2.md) (`integrations.integration-v2`)
- [Auth 原语与流程](../../subsystems/model-layer/auth.md) (`model-layer.auth`)
- [CLI 命令目录](../cli/commands.md) (`cli.commands`)
