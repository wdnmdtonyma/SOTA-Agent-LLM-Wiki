---
id: config.v2-integrations
title: OpenCode 2.x 集成配置 Schema（Providers / MCP / Plugins / Skills / Policies / LSP）
kind: surface
tier: T1
v: v2
source:
  - packages/schema/src/config/provider.ts
  - packages/schema/src/config/identity.ts
  - packages/schema/src/config/mcp.ts
  - packages/schema/src/mcp.ts
  - packages/schema/src/config/plugin.ts
  - packages/schema/src/config/command.ts
  - packages/schema/src/config/formatter.ts
  - packages/schema/src/config/reference.ts
  - packages/schema/src/config/policy.ts
  - packages/schema/src/config/websearch.ts
  - packages/schema/src/config/lsp.ts
  - packages/core/src/config/plugin/provider.ts
  - packages/core/src/config/plugin/identity.ts
  - packages/core/src/config/plugin/mcp.ts
  - packages/core/src/config/plugin/source.ts
  - packages/core/src/config/plugin/skill.ts
  - packages/core/src/config/plugin/command.ts
  - packages/core/src/config/plugin/formatter.ts
  - packages/core/src/config/plugin/reference.ts
  - packages/core/src/config/plugin/policy.ts
  - packages/core/src/config/plugin/instruction.ts
  - packages/core/src/config/plugin/entry-observer.ts
symbols: [ConfigProvider.Info, ConfigIdentity.Info, ConfigMCP.Info, ConfigPlugin.Plugins, ConfigCommand.Info, ConfigFormatter.Info, ConfigReference.Info, ConfigPolicy.Info, ConfigWebSearch.Selection, ConfigLSP.Info, ConfigPluginSource.Service, ConfigPolicyPlugin.Plugin, ConfigProviderPlugin.Plugin, ConfigMcpPlugin.Plugin, ConfigSkillPlugin.Plugin, ConfigSkillPlugin.CompatibilityPlugin, ConfigCommandPlugin.Plugin, ConfigFormatterPlugin.Plugin, ConfigReferencePlugin.Plugin, ConfigInstructionPlugin.Plugin, ConfigIdentityPlugin.Plugin]
related: [config.v2-schema, provider.resolution, integrations.mcp-client, integrations.skills, integrations.commands, integrations.formatters, server.plugin-system, ref.formatters, ref.config-keys]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的集成类配置覆盖 `providers`、`identities`、`mcp`、`plugins`、`skills`、`commands`、`formatters`、`references`、`policies`、`instructions`、`websearch` 与 schema 仍保留但无运行时的 `lsp`，全部通过 `packages/core/src/config/plugin/` 下的独立配置插件与 `ConfigEntryObserver` 响应式应用到各自核心服务。

## 能回答的问题

- `providers`、`identities` 与 `mcp` 在 2.x 中的完整字段结构与连接池/协议协商默认值是什么？
- `plugins` 数组如何支持启停指令（`"-pkg"`）、目录自动发现与 nested git worktree 遮蔽？
- `policies` 的 11 种 `action` 与逆序评估优先级如何决定企业/组织管控？
- `skills`、`commands`、`instructions`、`formatter` 与 `references` 的配置格式与热更新机制各是什么？
- `lsp` 在 OpenCode 2.6.7 中还有运行时吗？

## 集成配置 Schema 与插件总览

| 顶层键 | Schema | 消费者插件（ID） | 核心语义 |
|---|---|---|---|
| `providers` | `ConfigProvider.Info` | `opencode.config.provider` | 自定义/覆盖 provider、`env`、`package`、`compatibility`、`settings`/`headers`/`body` 叠加、`identity`、`discovery`（`openai`/`openrouter`/`litellm`）、`models` 与 `variants`（禁止在 variant 内覆盖 `cache`） [E: packages/schema/src/config/provider.ts:75] [E: packages/schema/src/config/provider.ts:119] [E: packages/schema/src/config/provider.ts:130] |
| `identities` | `ConfigIdentity.Info` | `opencode.config.identity` | 命名企业身份源，按 `type` 区分 `"oidc"`（PKCE/issuer/`token: "access"\|"id"`/`callback_port`/`redirect_uri`）与 `"command"`（子进程打印裸 token 或 JSON） [E: packages/schema/src/config/identity.ts:13] [E: packages/schema/src/config/identity.ts:40] [E: packages/core/src/config/plugin/identity.ts:16] |
| `mcp` | `ConfigMCP.Info` | `opencode.config.mcp` | `{ timeout?: { startup, catalog, execution }, servers?: Record<string, ServerConfig> }`；支持 `local`（`pool` 默认 `false`）与 `remote`（`pool` 默认 `true`，支持 `oauth \| false` 或 `identity`）；`protocol` 为 `"auto"\|"legacy"\|"2026-07-28"` [E: packages/schema/src/config/mcp.ts:19] [E: packages/schema/src/mcp.ts:20] [E: packages/schema/src/mcp.ts:41] [E: packages/schema/src/mcp.ts:71] |
| `plugins` | `ConfigPlugin.Plugins` | `ConfigPluginSource.Service` | 数组元素为字符串（`"pkg"` 添加、`"-pkg"` 移除）或 `{ package, options? }` [E: packages/schema/src/config/plugin.ts:6] [E: packages/core/src/config/plugin/source.ts:118] |
| `skills` | `string[]` | `opencode.config.skill` + `opencode.config.compatibility` | 额外技能目录路径或 URL；兼容插件另扫描 `.claude/skills` 与 `.agents/skills` [E: packages/schema/src/config.ts:96] [E: packages/core/src/config/plugin/skill.ts:274] |
| `commands` | `Record<string, ConfigCommand.Info>` | `opencode.config.command` | 斜杠命令定义（`template`、`description`、`agent`、`model`、`subagent` 与弃用别名 `subtask`），亦发现 `{command,commands}/**/*.md` [E: packages/schema/src/config/command.ts:7] [E: packages/core/src/config/plugin/command.ts:119] |
| `formatter` | `boolean \| Record<string, Entry>` | `opencode.config.formatter` | 布尔值会重置先前的对象合并；对象逐名覆盖 `disabled`/`command`/`environment`/`extensions` [E: packages/schema/src/config/formatter.ts:6] [E: packages/core/src/config/plugin/formatter.ts:64] |
| `references` | `Record<string, string \| Git \| Local>` | `opencode.config.reference` | 外部本地目录或 Git 仓库上下文；字符串以 `.`/`/`/`~` 开头视作本地路径，否则视作 Git 仓库 [E: packages/schema/src/config/reference.ts:6] [E: packages/core/src/config/plugin/reference.ts:58] |
| `policies` | `ConfigPolicy.Info[]` | `opencode.config.policy` | 访问管控策略数组 `{ action, resource, effect: "allow"\|"deny" }` [E: packages/schema/src/config/policy.ts:39] [E: packages/core/src/config/plugin/policy.ts:15] |
| `instructions` | `string[]` | `opencode.config.instruction` | 额外全局/相对 glob 或 URL 指令源，与自动发现的 `AGENTS.md`/`CLAUDE.md` 并存 [E: packages/schema/src/config.ts:102] [E: packages/core/src/config/plugin/instruction.ts:24] |
| `websearch` | `false \| { provider: "random" \| ID }` | `ConfigObservers.websearch` | 禁用或选择默认 Web 搜索 provider [E: packages/schema/src/config/websearch.ts:6] [E: packages/core/src/config/plugin/observers.ts:121] |
| `lsp` | `boolean \| Record<string, Disabled \| Server>` | **无（仅保留 Schema 与归一化）** | `packages/schema/src/config/lsp.ts` 与 `normalize.ts:541` 仍校验 `lsp` 字段，但 `packages/core/src/` 与 `packages/server/src/` 中已无 LSP 运行时或观察插件 [E: packages/schema/src/config/lsp.ts:10] [E: packages/core/src/config/normalize.ts:541] |

## 关键实现机制

### `providers` 与 `identities` 协作

`ConfigProviderPlugin` 在 `integration.transform` 中为无内置集成的 provider 自动补齐 `key` 方法，若设置了 `env` 则补充环境变量方法；但若声明了 `identity` 且本身无集成条目，则跳过默认 key 方法，交由 `ConfigIdentityPlugin` 注册 `"Sign in with <identity>"`（仅 `oidc` 类型，复用身份凭据；`command` 类型无需登录 UI） [E: packages/core/src/config/plugin/provider.ts:28] [E: packages/core/src/config/plugin/identity.ts:26]。在模型折叠时，若 provider 级设置了 `settings.baseURL`，会清除目录自带的 per-model `baseURL`，再叠加用户模型级设置 [E: packages/core/src/config/plugin/provider.ts:86]。`capabilities.reasoning` 会重新派生模型 variants，随后再叠加显式 `variants` 数组 [E: packages/core/src/config/plugin/provider.ts:346]。

### `mcp` 合并与共享连接

`ConfigMcpPlugin` 按文档顺序合并全局 `mcp.timeout`，然后按服务器名覆盖并把全局默认 timeout 填入未指定的子字段 [E: packages/core/src/config/plugin/mcp.ts:16] [E: packages/core/src/config/plugin/mcp.ts:28]。已由插件显式注册的同名 MCP 服务器（`editor.get(name)` 存在）不会被配置覆盖 [E: packages/core/src/config/plugin/mcp.ts:27]。

### `policies` 的 11 种 Action 与逆序优先级

`ConfigPolicy.Action` 包含：`provider.use`、`tool.use`、`experimental.tool.auto`、`experimental.permission.save`、`experimental.server.pair`、`integration.connect`、`integration.use`、`mcp.use`、`skill.use`、`plugin.use`、`websearch.use` [E: packages/schema/src/config/policy.ts:24]。Schema 解码时会自动将旧式 `integration.use` 携带的 `mcp:` / `skill:` / `plugin:` 前缀改写为对应独立 action [E: packages/schema/src/config/policy.ts:48]。

`ConfigPolicyPlugin` 通过 `ManagedPolicy.statements` 逆序求值，因此先加载的托管策略与组织 Console 配置优先于用户/项目配置；并监听 `Credential.Event.Updated`/`Switched` 在账号切换时重算 `integration.use`（`<integration>#<account>`） [E: packages/core/src/config/plugin/policy.ts:29] [E: packages/core/src/config/plugin/policy.ts:33]。被策略拒绝的 provider、websearch、MCP 或 skill 会从各自注册表中直接移除。

### `plugins` 发现、绝对路径监听与嵌套 Worktree 遮蔽

`ConfigPluginSource.Service` 合并目录自动发现（`{plugin,plugins}`）与显式 `config.plugins` 数组（显式条目排在末尾，从而允许 `"-target"` 禁用自动发现插件） [E: packages/core/src/config/plugin/source.ts:166]。若绝对路径插件位于配置目录之外，会额外登记文件/目录 watcher；在嵌套 git worktree 中，当前 worktree `.opencode/` 下的同相对路径插件会遮蔽 canonical checkout 中的副本 [E: packages/core/src/config/plugin/source.ts:52] [E: packages/core/src/config/plugin/source.ts:209]。同时，`PluginInternal.guarded` 保护 `opencode` 与 `opencode.config.policy`，禁止被移除指令关闭 [E: packages/core/src/plugin/internal.ts:303]。

### `commands` 模板插值与 `ConfigEntryObserver`

`ConfigCommandPlugin` 支持 `$ARGUMENTS`、`$1..$N`（最后占位符吸收剩余参数）与 `` !`cmd` `` shell 插值——shell 块仅从原始模板提取，参数在块边界确定后再代入，防止参数注入新的 shell 块 [E: packages/core/src/config/plugin/command.ts:168] [E: packages/core/src/config/plugin/command.ts:192]。所有配置插件均基于 `ConfigEntryObserver.observe` / `observeSources`（独立 fiber 订阅 + 100ms debounce）监听 `config.updated` 与源码目录变动 [E: packages/core/src/config/plugin/entry-observer.ts:11] [E: packages/core/src/config/plugin/entry-observer.ts:68]。

## Sources

- `packages/schema/src/config/provider.ts`
- `packages/schema/src/config/identity.ts`
- `packages/schema/src/config/mcp.ts`
- `packages/schema/src/mcp.ts`
- `packages/schema/src/config/plugin.ts`
- `packages/schema/src/config/command.ts`
- `packages/schema/src/config/formatter.ts`
- `packages/schema/src/config/reference.ts`
- `packages/schema/src/config/policy.ts`
- `packages/schema/src/config/websearch.ts`
- `packages/schema/src/config/lsp.ts`
- `packages/core/src/config/plugin/provider.ts`
- `packages/core/src/config/plugin/identity.ts`
- `packages/core/src/config/plugin/mcp.ts`
- `packages/core/src/config/plugin/source.ts`
- `packages/core/src/config/plugin/skill.ts`
- `packages/core/src/config/plugin/command.ts`
- `packages/core/src/config/plugin/formatter.ts`
- `packages/core/src/config/plugin/reference.ts`
- `packages/core/src/config/plugin/policy.ts`
- `packages/core/src/config/plugin/instruction.ts`
- `packages/core/src/config/plugin/entry-observer.ts`
- `packages/core/src/config/normalize.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [config.v2-schema](./v2-schema.md) — 核心配置字段与 `Config.Service`
- [provider.resolution](../providers/resolution.md) — provider 与模型解析链路
- [integrations.mcp-client](../../subsystems/integrations/mcp-client.md) — MCP 连接池与 2026-07-28 协议
- [integrations.skills](../../subsystems/integrations/skills.md) — Skills 发现与兼容性
- [integrations.commands](../../subsystems/integrations/commands.md) — 斜杠命令运行时
- [integrations.formatters](../../subsystems/integrations/formatters.md) — 内置格式化器
- [server.plugin-system](../../subsystems/server/plugin-system.md) — 插件加载生命周期
- [ref.formatters](../../reference/formatters.md) — 内置 formatter 名录
- [ref.config-keys](../../reference/config-keys.md) — 配置键速查
