---
id: plugin-api.v2-hooks
title: Plugin API V2 Hooks 与 Domain 目录
kind: catalog
tier: T1
v: v2
source:
  - packages/plugin/src/host.ts
  - packages/plugin/src/runtime.ts
  - packages/plugin/src/effect/plugin.ts
  - packages/plugin/src/promise/plugin.ts
  - packages/plugin/src/promise/adapter.ts
  - packages/plugin/src/effect/agent.ts
  - packages/plugin/src/effect/aisdk.ts
  - packages/plugin/src/effect/artifact.ts
  - packages/plugin/src/effect/command.ts
  - packages/plugin/src/effect/event.ts
  - packages/plugin/src/effect/integration.ts
  - packages/plugin/src/effect/mcp.ts
  - packages/plugin/src/effect/model.ts
  - packages/plugin/src/effect/permission.ts
  - packages/plugin/src/effect/provider.ts
  - packages/plugin/src/effect/push.ts
  - packages/plugin/src/effect/reference.ts
  - packages/plugin/src/effect/rpc.ts
  - packages/plugin/src/effect/session.ts
  - packages/plugin/src/effect/shell.ts
  - packages/plugin/src/effect/skill.ts
  - packages/plugin/src/effect/storage.ts
  - packages/plugin/src/effect/tool.ts
  - packages/plugin/src/effect/vcs.ts
  - packages/plugin/src/effect/websearch.ts
  - packages/plugin/src/effect/worktree.ts
symbols:
  - define
  - Context
  - Host
  - ensurePluginRuntime
  - SessionHooks
  - ToolHooks
  - AISDKHooks
  - PermissionHooks
  - PushHooks
  - ShellHooks
related:
  - server.plugin-system
  - plugin-api.tui
  - plugin-api.official-plugins
  - sdk.overview
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# Plugin API V2 Hooks 与 Domain 目录

> `@opencode/plugin` 为 OpenCode 2.x 插件提供双轨同构 API：`packages/plugin/src/effect/`（24 个文件，原生 Effect/Scope）与 `packages/plugin/src/promise/`（25 个文件，额外含 `adapter.ts` 将 Promise `setup()` 适配为 Effect `define()`）。整个 `Context` 表面暴露 **13** 个可变换（`transform`）Domain、**23** 个强类型 Hook（覆盖 6 个 Domain）以及 `event`/`credential`/`plugin`/`rpc`/`storage`/`experimental.*` 辅助能力；宿主模块解析与 Bun 运行时模块隔离由 `host.ts` 与 `runtime.ts` 负责。

## 能回答的问题

- `@opencode/plugin` 的 Effect 与 Promise 双套入口在结构与适配上有什么关系？
- `Context` 暴露的全部 Domain、13 个 `transform` 编辑器以及 23 个强类型 Hook 分别有哪些？
- `host.ts` 如何解析插件包的 `server`、`tui`、`rpc` 与 `./gui-experimental`（含 Psychoscript `plugin.toml` vs 原生 TUI `2.x` 清单）入口？
- `runtime.ts` 如何通过 `Bun.plugin` 强制插件使用宿主提供的 `effect` 与 `@opencode/plugin` 实例？

## 1. 插件宿主解析与运行时隔离

- **入口解析 `Host.resolve`**（`packages/plugin/src/host.ts`）：按 `package.json` 的 `exports`（或无 `exports` 时的根目录约定文件名）依次解析 `server`（`["server", ""]`）、`tui`、`rpc` 与 `gui`（`./gui-experimental`） [E: packages/plugin/src/host.ts:50]。
  - `gui` 支持两种格式：`psychoscript`（`plugin.toml` 清单）与 `legacy-cjs`（`.cjs`/`.js` 预构建 bundle） [E: packages/plugin/src/host.ts:15]。
  - `isNativeTuiManifest` 识别声明了 `contract = "2.x"` 的根目录 `plugin.toml`，将其归给原生 TUI 脚本宿主而非桌面 GUI [E: packages/plugin/src/host.ts:163]。
- **模块单例隔离 `ensurePluginRuntime`**（`packages/plugin/src/runtime.ts`）：在 Bun 运行时注册 `opencode-plugin-runtime` `Bun.plugin`，把 `effect` 与 `@opencode/plugin` 重定向到宿主提供的内存模块表，并在 `onLoad` 拦截来自插件自身 `node_modules` 的重复副本，避免 `Context.Service` 或 `Schema` 跨实例失配 [E: packages/plugin/src/runtime.ts:12]。

## 2. `Context` Domain 总表（Effect / Promise 对称）

Effect `Plugin.define({ id, effect })`（`packages/plugin/src/effect/plugin.ts`）与 Promise `Plugin.define({ id, setup })`（`packages/plugin/src/promise/plugin.ts`）共享同一组字段 [E: packages/plugin/src/effect/plugin.ts:28] [E: packages/plugin/src/promise/plugin.ts:28]（Promise 返回可选 `Cleanup` 回调）：

| Domain 属性 | 接口 | `transform` | `hook` | 其他方法/API | 源文件 |
|---|---|---:|---:|---|---|
| `app` / `location` / `options` | 元数据字段 | — | — | `App`、`Location.Info`、`PluginOptions` | `effect/plugin.ts` |
| `agent` | `AgentDomain` | ✓ | — | `reload` + `AgentApi` | `effect/agent.ts` |
| `aisdk` | `AISDKDomain` | — | 2 | — | `effect/aisdk.ts` |
| `command` | `CommandDomain` | ✓ | — | `reload` + `CommandApi.list` | `effect/command.ts` |
| `credential` | `Pick<CredentialApi, "activate">` | — | — | `activate` | `effect/plugin.ts` |
| `event` | `EventDomain` | — | — | `subscribe({ types? })`（`Stream` / `AsyncIterable`） | `effect/event.ts` |
| `integration` | `IntegrationDomain` | ✓ | — | `reload` + `connection.{active,resolve,status}` + `IntegrationApi`（不含 `wellknown`） | `effect/integration.ts` |
| `mcp` | `MCPDomain` | ✓ | — | `reload` + `McpApi.list` | `effect/mcp.ts` |
| `model` | `ModelDomain` | ✓ | — | `reload` + `ModelApi` | `effect/model.ts` |
| `permission` | `PermissionDomain` | — | 1 | `assert(input)` + `PermissionApi.{list,get,reply}` | `effect/permission.ts` |
| `plugin` | `Pick<PluginApi, "list">` | — | — | `list` | `effect/plugin.ts` |
| `provider` | `ProviderDomain` | ✓ | — | `reload` + `ProviderApi` | `effect/provider.ts` |
| `reference` | `ReferenceDomain` | ✓ | — | `reload` + `ReferenceApi` | `effect/reference.ts` |
| `rpc` | `RpcDomain` | — | — | `register(definition, handlers)`（含 `events.emit`）+ `RpcApi` | `effect/rpc.ts` |
| `session` | `SessionDomain` | — | 16 | `list`/`create`/`get`/`remove`/`switchAgent`/`switchModel`/`prompt`/`generate`/`command`/`compact`/`synthetic`/`interrupt`/`update`/`move`/`context`/`form`/`wait`/`instructions` | `effect/session.ts` |
| `shell` | `ShellDomain` | — | 1 | — | `effect/shell.ts` |
| `skill` | `SkillDomain` | ✓ | — | `reload` + `SkillApi` | `effect/skill.ts` |
| `storage` | `StorageDomain` | — | — | `get`, `set`, `remove`, `scan`（JSON 持久化） | `effect/storage.ts` |
| `tool` | `ToolDomain` | ✓ | 2 | `reload`, `list` | `effect/tool.ts` |
| `vcs` | `VcsDomain` | ✓ | — | `reload` + `VcsApi`（不含 `init`） | `effect/vcs.ts` |
| `websearch` | `WebSearchDomain` | ✓ | — | `reload` + `WebSearchApi` | `effect/websearch.ts` |
| `worktree` | `WorktreeDomain` | ✓ | — | `reload` + `WorktreeApi` | `effect/worktree.ts` |
| `experimental.artifact` | `ExperimentalArtifactDomain` | ✓ | — | `reload`（`add`/`remove`/`default.{get,set}`） | `effect/artifact.ts` |
| `experimental.automation` | `Pick<..., "create"\|"list"\|"delete">` | — | — | `create`, `list`, `delete` | `effect/plugin.ts` |
| `experimental.generate` | `Omit<ExperimentalGenerateApi, "video"\|"speech">` | — | — | 无状态文本/图像/转写/决策生成 | `effect/plugin.ts` |
| `experimental.push` | `ExperimentalPushDomain` | — | 1 | `send(notification)`, `clear(ids)` | `effect/push.ts` |
| `experimental.terminal` | `Pick<persistentPty, "read">` | — | — | `read` | `effect/plugin.ts` |
| `generate`（已弃用） | `Pick<ExperimentalGenerateApi, "text">` | — | — | 改用 `experimental.generate.text` | `effect/plugin.ts` |

## 3. 全部 23 个强类型 Hook 清单

### 3.1 `session.hook`（16 个，[E: packages/plugin/src/effect/session.ts:223]）

| Hook 名称 | 触发时机与可修改字段 | 过滤粒度 |
|---|---|---|
| `fork` | 会话分叉时触发，携带 `{ sessionID }` | `ModelHooks` |
| `prompt` | 用户 prompt 入站时，可改写 `prompt`、`metadata`、`delivery` | `ModelHooks` |
| `context` | 主循环构造请求前，可改写 `system`、`messages`、`options`、`tools` | `ModelHooks` |
| `compaction` | 压缩前，可改写请求或写入 `result`（`summary` + 可选 `native` 替换窗口）跳过模型调用 | `ModelHooks` |
| `generate` | `session.generate` 辅助生成前，可改写上下文与选项 | `ModelHooks` |
| `title` | 自动标题生成前，可写入 `result` 直接覆盖标题 | `ModelHooks` |
| `experimental.model.resolve` | 每次解析模型前，可改写 `model` 指向同 Provider 的其他模型（含隐藏路由模型如 Copilot Auto） | `ModelHooks` |
| `model.request` | 模型请求构造前，可改写 `baseURL` 与 `headers` | `ModelHooks` |
| `http.request` | HTTP 请求发出前，可替换 `request` 或直接设置 `response` 短路返回 | `ModelHooks` |
| `http.response` | 收到 HTTP 响应后，可替换 `response`（如错误归一化/重试改写） | `ModelHooks` |
| `experimental.ws.handshake` | WebSocket 握手前，可改写 `url` 与 `headers` | `ModelHooks` |
| `experimental.ws.send` | 发送 WebSocket 帧前，可替换 `frame` 字符串 | `ModelHooks` |
| `experimental.ws.receive` | 读取 WebSocket 帧后，可替换 `frame` 字符串 | `ModelHooks` |
| `retry` | 模型请求失败后，可设置 `decision = { retry: false }` 或 `{ retry: true, delay }` | `ModelHooks` |
| `experimental.step` | 每个模型步前（及步内压缩后），携带 `first` 并可向 `messages` 追加跳过 Inbox 的系统注入 | `ModelHooks` |
| `experimental.idle` | 会话无待办输入即将进入 idle 前，携带 `background` 列表（`codemode`/`shell`/`subagent`/`image`/`video`） | `ModelHooks` |

### 3.2 其他 5 个 Domain 的 Hook（7 个）

| Domain | Hook 名称 | 关键语义 | 定义位置 |
|---|---|---|---|
| `aisdk` | `sdk` | 按包创建或拦截 AI SDK 工厂（写入 `evt.sdk`），未填则落入 `DynamicProviderPlugin` | [E: packages/plugin/src/effect/aisdk.ts:5] |
| `aisdk` | `language` | 拦截并替换 `LanguageModelV3` 实例（写入 `evt.language`） | [E: packages/plugin/src/effect/aisdk.ts:12] |
| `tool` | `execute.before` | 可改写 `tool` 与 `input`，且**唯一允许**失败返回 `Tool.Error` 以在执行前拦截调用 | [E: packages/plugin/src/effect/tool.ts:26] |
| `tool` | `execute.after` | 不可失败（`never`）；成功时可替换 `result`，失败时仅观察 `error` | [E: packages/plugin/src/effect/tool.ts:36] |
| `permission` | `evaluate` | 权限求值后、询问用户前，可改写 `effect` 与 `message` | [E: packages/plugin/src/effect/permission.ts:21] |
| `push` | `send` | 手机推送发送前，仅允许改写 `title`、`body`、`attention`、`data`、`skip` | [E: packages/plugin/src/effect/push.ts:33] |
| `shell` | `create.before` | Shell 创建前，可改写 `command`、`cwd`、`timeout`、`shell`、`env` | [E: packages/plugin/src/effect/shell.ts:11] |

## 4. `transform` 编辑器要点

- **Provider 与 Model**：`ProviderEditor` 提供 `add({ info, models, sourceConnection })`、`update`、`remove` 与 `models.{set,update,remove}` [E: packages/plugin/src/effect/provider.ts:15]；`ModelEditor` 只能修改已可用 Provider 下的模型且暴露只读 `provider.{list,get}` 原始输入 [E: packages/plugin/src/effect/model.ts:7]。
- **Integration**：支持 `oauth`、`command`、`key`、`external`、`env` 五类方法注册；`oauth` 可提供 `authorize`（含可选 `submit(redirect)`）、`refresh`、`revoke` 与 `label` [E: packages/plugin/src/effect/integration.ts:71]。
- **Tool**：`ToolEditor` 支持 `namespace`、`add`、`update`（忽略不存在 ID）、`remove` [E: packages/plugin/src/effect/tool.ts:8]。
- **扩展后端**：`experimental.artifact`（`ArtifactProviderDefinition`：`destination`/`create`/`update`/`read?`/`delete`）、`vcs`、`websearch`、`worktree`（后注册的默认实现覆盖前者）、`mcp`、`command`、`agent`、`skill`、`reference` 均遵循 `transform` + `reload` 模式。

## Sources

- `packages/plugin/src/host.ts`
- `packages/plugin/src/runtime.ts`
- `packages/plugin/src/effect/plugin.ts`
- `packages/plugin/src/promise/plugin.ts`
- `packages/plugin/src/promise/adapter.ts`
- `packages/plugin/src/effect/agent.ts`
- `packages/plugin/src/effect/aisdk.ts`
- `packages/plugin/src/effect/artifact.ts`
- `packages/plugin/src/effect/command.ts`
- `packages/plugin/src/effect/event.ts`
- `packages/plugin/src/effect/integration.ts`
- `packages/plugin/src/effect/mcp.ts`
- `packages/plugin/src/effect/model.ts`
- `packages/plugin/src/effect/permission.ts`
- `packages/plugin/src/effect/provider.ts`
- `packages/plugin/src/effect/push.ts`
- `packages/plugin/src/effect/reference.ts`
- `packages/plugin/src/effect/rpc.ts`
- `packages/plugin/src/effect/session.ts`
- `packages/plugin/src/effect/shell.ts`
- `packages/plugin/src/effect/skill.ts`
- `packages/plugin/src/effect/storage.ts`
- `packages/plugin/src/effect/tool.ts`
- `packages/plugin/src/effect/vcs.ts`
- `packages/plugin/src/effect/websearch.ts`
- `packages/plugin/src/effect/worktree.ts`

## 相关

- [Server 插件系统](../../subsystems/server/plugin-system.md) (`server.plugin-system`)
- [TUI 插件 API](tui.md) (`plugin-api.tui`)
- [官方插件包](official-plugins.md) (`plugin-api.official-plugins`)
- [SDK 与 Client 总览](../sdk/overview.md) (`sdk.overview`)
