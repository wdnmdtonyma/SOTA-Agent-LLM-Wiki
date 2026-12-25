---
id: server.plugin-system
title: Plugin System 运行时（激活、Host、Hooks、模块与 GUI 资源）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/plugin.ts
  - packages/core/src/plugin/host.ts
  - packages/core/src/plugin/internal.ts
  - packages/core/src/plugin/module.ts
  - packages/core/src/plugin/hooks.ts
  - packages/core/src/plugin/persistent.ts
  - packages/core/src/plugin/promise.ts
  - packages/core/src/plugin/gui.ts
  - packages/plugin/src/host.ts
  - packages/plugin/src/effect/plugin.ts
  - packages/plugin/src/promise/adapter.ts
symbols:
  - Plugin
  - PluginHost
  - PluginInternal
  - PluginModule
  - PluginHooks
  - PersistentPlugin
  - PluginPromise
  - readGuiFiles
related:
  - plugin-api.v2-hooks
  - plugin-api.official-plugins
  - plugin-api.tui
  - server.http-server
  - server.control-plane
  - integrations.push-voice
  - clients.desktop
  - persistence.config-loading
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的插件系统是核心运行时的统一装配总线：内置工具、配置观察者、Provider、VCS 与外部 npm/本地插件都以 `Plugin` 定义按 `pre → 外部/SDK → post` 顺序在每个 `Location` 内激活；`Plugin.Service` 维护前缀对齐槽位与失败回退，`PluginHost` 构造受隔离的 `Plugin.Context`（含按插件 ID 十六进制编码的 KV 存储），`PluginHooks` 承载 6 大 hook 域，`PluginModule` 负责策略校验、模块热监听与 Psychoscript `./gui-experimental` 资源打包。

## 能回答的问题

- `Plugin.activate()` 的前缀差异（prefix diff）、逆序卸载、失败回滚与运行期 `State.transform` 失败自动禁用机制如何工作？
- `PluginInternal` 如何区分 `pre`、`post` 两组内置插件，以及 `guarded` 保护了哪两个不可被仓库配置移除的插件？
- `PluginHost.makeFactory()` 暴露了哪些服务域、如何按 `pluginID` 隔离 `ctx.storage`、为何屏蔽非公开事件？
- `PluginHooks` 涵盖哪六个域，以及只有哪个 hook 允许失败 channel 拒绝调用？
- `PluginModule` 如何执行 `plugin.use` 托管策略检查（含 URL/Git 通配符边界）、兼容 Promise 插件（`setup`）并加载/监听 `./gui-experimental` 文件？
- `PersistentPlugin` 的实验性实现（`openai.persistent-mode`）当前如何工作？

## 职责边界

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/plugin.ts` | Location 服务：激活状态机、前缀 diff、`awaitActivation` 栅栏、失败隔离 worker 与 `gui()` 读取 | `Plugin.Service`, `awaitActivation`, `node` |
| `packages/core/src/plugin/host.ts` | 为每个插件组装 `Plugin.Context`、`storage` 命名空间隔离与 `event.subscribe` 过滤 | `PluginHost.makeFactory`, `make`, `requirements`, `storage` |
| `packages/core/src/plugin/internal.ts` | 内置 `pre` 与 `post` 插件清单、`guarded` 不可移除集合与 `BrowserTunnelHost` 上下文注入 | `PluginInternal.requirements`, `list`, `guarded` |
| `packages/core/src/plugin/module.ts` | 托管策略 `plugin.use` 校验、本地/npm 加载、文件 watch、Effect/Promise 双格式适配与 GUI 校验 | `PluginModule.make`, `source`, `LoadError` |
| `packages/core/src/plugin/hooks.ts` | Location 级 6 域 hook 注册与顺序触发服务 | `PluginHooks.Service`, `Domains`, `node` |
| `packages/core/src/plugin/gui.ts` | 安全遍历 `./gui-experimental` 目录并读取 UTF-8 文件清单 | `readGuiFiles` |
| `packages/core/src/plugin/promise.ts` | 重导出 `@opencode/plugin/promise/adapter` 的 `fromPromise` | `PluginPromise.fromPromise` |
| `packages/core/src/plugin/persistent.ts` | OpenAI `gpt-6.3-astra` 的 Persistent 模式实验插件 | `PersistentPlugin` |
| `packages/plugin/src/` | 公共插件 SDK（`effect/*`、`promise/*`、`tui/*`、`host.ts`、`source*.ts`、`rpc.ts`、`runtime*.ts`） | `Host`, `fromPromise`, `define`, `createPluginSources` |

## 数据模型与扩展面

### 1. 六大 Hook 域（`PluginHooks.Domains`）

`PluginHooks` 维护 `aisdk`、`session`、`permission`、`push`、`shell`、`tool` 六个域 [E: packages/core/src/plugin/hooks.ts:15-21]。除 `tool`（允许 `execute.before` 返回 `Tool.Error` 拒绝调用）外，其余五个域的失败类型均为 `never`（不可抛出预期业务失败）[E: packages/core/src/plugin/hooks.ts:27-33]。对 `session` 的 `context`、`compaction`、`generate`、`title` 四个消息 hook，每次回调执行后都会调用 `SessionHookMessage.toHook` 保留 `providerMetadata` [E: packages/core/src/plugin/hooks.ts:36] [E: packages/core/src/plugin/hooks.ts:95-98]。

### 2. 插件命名空间存储（`PluginHost.storage`）

`storage(kv, pluginID)` 将 `pluginID` 的每个 UTF-16 字符编码为 4 位十六进制组成前缀 `plugin:<hex>:`，确保含特殊字符或分隔符的插件 ID 绝不会发生 KV 前缀碰撞 [E: packages/core/src/plugin/host.ts:772-792]。

### 3. GUI Bundle 约束（`packages/core/src/plugin/gui.ts`）

`readGuiFiles()` 与原生桌面端 `opencode_plugin_runtime::sources::kept` 保持一致 [E: packages/core/src/plugin/gui.ts:14]：
- 上限：深度 `16`、文件数 `512`、单文件 `2 MiB`、总计 `16 MiB`，忽略 `.git`/`node_modules`/`target`/点目录与 `.d.ts`；仅接受 `plugin.toml`、`icons/**/*.svg`（深度 ≤ 3）以及 `.js/.jsx/.ts/.tsx/.json/.html/.css/.wgsl` 的合法 UTF-8 文本 [E: packages/core/src/plugin/gui.ts:6-30]。
- 拒绝符号链接越界出包根目录（`FSUtil.contains(rootDir, resolved)`）[E: packages/core/src/plugin/gui.ts:55-64]。
- 拒绝已废弃的旧 Electron `.cjs` GUI bundle（记 warning 跳过），仅支持 Psychoscript `plugin.toml` [E: packages/core/src/plugin/module.ts:183-189]。

## 控制流

### 1. 激活、前缀 Diff 与故障回滚（`Plugin.Service.activate`）

1. 校验无重复插件 ID，获取 `hold()` 关闭 `ready` Latch（阻塞 `awaitActivation`）并拿 `lock` 串行化 [E: packages/core/src/plugin.ts:109-123]。
2. 从左到右计算 `(id, revision)` 与 `active` Map 一致的最长**未变前缀** `prefix`；前缀本身原地保留不卸载 [E: packages/core/src/plugin.ts:127-141]。
3. 在 `State.batch` 内，先对 `prefix` 之后的旧槽位**逆序**关闭 `activation.scope`（单个插件清理失败只记 error，不阻断后续卸载与重载）[E: packages/core/src/plugin.ts:144-158]。
4. 顺序加载新插件：若某插件此前因 `transform` 失败且 `revision` 未变，跳过重试；若新 `revision` 加载失败但存在健康的旧 `fallback` 激活，尝试恢复旧版并在 `slot.error` 保留错误原因 [E: packages/core/src/plugin.ts:161-190]。
5. 每个插件通过 `State.group` 隔离其 `transform` 失败：运行期一旦某插件的 `State.transform` 抛出异常，记录 `err_<8位uuid>` 并投入 `pendingFailures` 队列；后台 worker 在释放 `lock` 与 `hold` 之外**异步**清理其 scope（防用户 finalizer 等待 `awaitActivation` 导致死锁）[E: packages/core/src/plugin.ts:74-90] [E: packages/core/src/plugin.ts:202-249]。
6. `load()` 仅向插件传入含 `Scope`、`Logger`、`MinimumLogLevel`、`Tracer` 的干净 `Context`（剥离内部服务，防止第三方插件私自读取未授权核心服务）[E: packages/core/src/plugin.ts:91-97]。
7. `Plugin.Event.Updated` 的变更检测同时包含 `inventory` 与每个插件的 `gui.revision`，因此单独编辑本地 `./gui-experimental` 文件即可通知客户端刷新 GUI 而无需重启服务端逻辑 [E: packages/core/src/plugin.ts:43-48]。

### 2. 内置插件分层（`PluginInternal`）

- **`pre` 组**：工具输入修复、ConfigMcp、McpCodeModeDefaults、WellKnown、VcsGit/Hg、Agent/ForkNotice/HomeMemory/Plan/Command/Goal/Skill、ModelsDev、`ProviderPlugins`、`WebSearchPlugins`、全部内置工具插件与 Warming [E: packages/core/src/plugin/internal.ts:212-261]。
- **`post` 组**：ConfigInstruction/Reference/Agent/Command/Formatter/Skill/Compatibility/SessionSearch/Identity/Provider、`BrowserPlugin`（单独注入 `BrowserTunnelHost.Reference`）、`McpSkillPlugin`、`GatewayDiscoveryPlugin`、`DynamicProviderPlugin`（在外部/SDK 插件注册 `sdk` hook 之后执行），以及最后收尾的 `ConfigPolicyPlugin` [E: packages/core/src/plugin/internal.ts:263-286] [E: packages/core/src/plugin/internal.ts:297-299]。
- **`guarded` 保护集合**：`OpencodePlugin.id`（Console 连接与组织策略下发）与 `ConfigPolicyPlugin.Plugin.id`（策略执行），禁止仓库配置移除 [E: packages/core/src/plugin/internal.ts:288-290]。

### 3. 外部模块加载与策略校验（`PluginModule`）

1. **策略校验**：把本地路径 `resolve()` 规范化后，针对 `ManagedPolicy.statements` 中 `action === "plugin.use"` 取最后一条匹配规则；npm 无法解析的目标遇到任意 `plugin.use: deny` 即阻断；对 Git/URL 来源（含 `:` 且非绝对路径），`allow` 规则仅接受精确匹配或裸 `*`（通配符 URL 不是安全边界）[E: packages/core/src/plugin/module.ts:47-67]。
2. **双格式入口**：通过 `Host.resolve()` 识别 `server` / `tui` / `rpc` / `gui-experimental` 四类导出；仅含 GUI 的包无需服务端入口（以包名作 ID，effect 为空）[E: packages/core/src/plugin/module.ts:128-159]。服务端模块默认导出须满足 `{ id, effect }`（Effect 插件）或 `{ id, setup }`（经 `PluginPromise.fromPromise` 适配）[E: packages/core/src/plugin/module.ts:100-109] [E: packages/core/src/plugin/module.ts:276]。
3. **本地热监听**：本地插件通过 `createPluginSources` 监听服务端 import 图，并额外监听 `./gui-experimental` 目录（忽略 `.git`/`node_modules`/`target`）；GUI 选项必须符合 JSON schema 才能跨端传递 [E: packages/core/src/plugin/module.ts:31-41] [E: packages/core/src/plugin/module.ts:212-235]。

### 4. `PluginHost` 公开上下文与事件隔离

- `PluginHost.makeFactory()` 为插件暴露 `app`、`location`、`options`、`rpc`、`agent`、`aisdk`、`provider`、`model`、`command`、`credential`、`experimental.{terminal,generate,artifact,automation,push}`、`generate`、`integration`、`mcp`、`permission`、`plugin`、`reference`、`skill`、`shell`、`tool`、`vcs`、`websearch`、`worktree`、`session`（含 `form` 与 `instructions.entry`）、`event` 与 `storage` [E: packages/core/src/plugin/host.ts:160-726]。
- `event.subscribe()` 仅转发 `EventManifest.isServer(event)` 与 `rpc.*` 事件；未知事件类型记 warning 并忽略 [E: packages/core/src/plugin/host.ts:60-61] [E: packages/core/src/plugin/host.ts:706-722]。
- `experimental.automation.create` 在插件侧传入空 `Permission.Unattended = []` 并用 `Schema.toType(Automation.CreateInput)` 校验 JS 插件入参 [E: packages/core/src/plugin/host.ts:328-334]。

### 5. `PersistentPlugin`（实验性特例）

`opencode.provider.openai.persistent-reminders` 为 OpenAI `gpt-6.3-astra`（非 `chat-completions`）注入 `persistent` 变体；启用时通过会话指令 `openai.persistent-mode` 写入持续模式提示，并在 `experimental.step` hook 里以 `openai.persistent-reminder` synthetic 消息记录 24 小时预算（每 12 小时续期）与秒级时钟，最后在 `context`/`compaction`/`generate` 三个 hook 里重写为 `role: "system"`（源码标注为临时 hack，待历史读取 API 落地后替换）[E: packages/core/src/plugin/persistent.ts:13-39] [E: packages/core/src/plugin/persistent.ts:89-171]。

## 设计动机与权衡

- **前缀对齐而不是全量重启**：变更末尾插件时无需重启前面已稳定的内置工具与 provider，显著缩短热重载耗时 [E: packages/core/src/plugin.ts:127-146]。
- **失败插件在锁外清理**：`pendingFailures` worker 释放 `lock` 和 `hold` 后再 `Scope.close(item.scope)`，避免插件 finalizer 内部调用 `awaitActivation` 触发自死锁 [E: packages/core/src/plugin.ts:226-237]。
- **内置插件保留 `Context` 访问**：`PluginInternal.list()` 把全量 `nodes` 注入内置插件，而第三方插件经 `Plugin.load()` 剥离环境后只能使用 `PluginHost` 授权的 `ctx` API [E: packages/core/src/plugin.ts:91-97] [E: packages/core/src/plugin/internal.ts:292-308]。

## Gotchas

- `PluginHost` 中 `ctx.skill.transform` 的 `add` 仅接收 `Skill.Info`，不支持传虚拟文件映射 `files`（内置 `SkillPlugin` 为此直接依赖 `Skill.Service`）[E: packages/core/src/plugin/host.ts:535-545]。
- `PluginHost` 的 `ctx.permission.assert()` 仅以 `location.directory` 作为目录上下文，不读取会话的 `CurrentWorkingDirectory` [E: packages/core/src/plugin/host.ts:502-507]。
- `PluginHost` 的 `ctx.session.form` 操作会自动路由到目标会话所属 `Location`（跨 Location 亦可），而 `ctx.permission.{get,reply}` 直接查当前 Location [E: packages/core/src/plugin/host.ts:120-136] [E: packages/core/src/plugin/host.ts:490-497]。
- `PluginModule` 中 `Plugin.Source` 区分本地包（目录或独立文件）与 npm 包；纯 TUI 包不由服务端列出 [E: packages/core/src/plugin/module.ts:138]。

## Sources

- `packages/core/src/plugin.ts`
- `packages/core/src/plugin/host.ts`
- `packages/core/src/plugin/internal.ts`
- `packages/core/src/plugin/module.ts`
- `packages/core/src/plugin/hooks.ts`
- `packages/core/src/plugin/persistent.ts`
- `packages/core/src/plugin/promise.ts`
- `packages/core/src/plugin/gui.ts`
- `packages/plugin/src/host.ts`
- `packages/plugin/src/effect/plugin.ts`
- `packages/plugin/src/promise/adapter.ts`

## 相关

- [Plugin API v2 Hooks](../../surface/plugin-api/v2-hooks.md)
- [官方插件概览](../../surface/plugin-api/official-plugins.md)
- [TUI Plugin API](../../surface/plugin-api/tui.md)
- [HTTP Server](http-server.md)
- [Control Plane & Workerd](control-plane.md)
- [Push & Voice](../integrations/push-voice.md)
- [Desktop Client (Rune)](../clients/desktop.md)
- [Config Loading](../persistence/config-loading.md)
