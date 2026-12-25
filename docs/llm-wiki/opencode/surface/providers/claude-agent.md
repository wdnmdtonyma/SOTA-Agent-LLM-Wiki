---
id: provider.claude-agent
title: Claude Agent、ChatGPT 与 OpenCode Console 插件
kind: surface
tier: T1
v: v2
source:
  - packages/core/src/plugin/provider/claude-agent/index.ts
  - packages/core/src/plugin/provider/claude-agent/provider.ts
  - packages/core/src/plugin/provider/claude-agent/integration.ts
  - packages/core/src/plugin/provider/claude-agent/aisdk.ts
  - packages/core/src/plugin/provider/claude-agent/session.ts
  - packages/core/src/plugin/provider/claude-agent/instructions.ts
  - packages/core/src/plugin/provider/claude-agent/websearch.ts
  - packages/core/src/plugin/provider/claude-agent/claude/io.ts
  - packages/core/src/plugin/provider/claude-agent/claude/accounts.ts
  - packages/core/src/plugin/provider/claude-agent/claude/sessions.ts
  - packages/core/src/plugin/provider/claude-agent/claude/query-options.ts
  - packages/core/src/plugin/provider/claude-agent/claude/agent-sdk.ts
  - packages/core/src/plugin/provider/claude-agent/claude/agent-sdk.workerd.ts
  - packages/core/src/plugin/provider/claude-agent/claude/claude-folder-worker.ts
  - packages/core/src/plugin/provider/claude-agent/language-model/claude-agent-language-model.ts
  - packages/core/src/plugin/provider/claude-agent/language-model/request-kind.ts
  - packages/core/src/plugin/provider/claude-agent/tools/server.ts
  - packages/core/src/plugin/provider/claude-agent/tools/hooks.ts
  - packages/core/src/plugin/provider/claude-agent/sync/decide.ts
  - packages/core/src/plugin/provider/claude-agent/sync/catch-up.ts
  - packages/core/src/plugin/provider/chatgpt.ts
  - packages/core/src/plugin/provider/opencode.ts
  - packages/core/src/plugin/provider/opencode-watches.ts
  - packages/core/src/plugin/provider/opencode-artifacts.ts
symbols:
  - ClaudeAgentPlugin
  - ClaudeProvider
  - ClaudeSessions
  - ClaudeAccounts
  - ClaudeQueryOptions
  - ToolServer
  - SyncDecision
  - ChatGPTPlugin
  - OpencodePlugin
  - OpencodeWatches
  - OpencodeArtifacts
related:
  - provider.resolution
  - provider.catalog
  - provider.auth-accounts
  - integrations.artifacts-automations
  - tool.websearch
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# Claude Agent、ChatGPT 与 OpenCode Console 插件

> OpenCode 2.x 的三大高阶宿主集成插件分别位于 `packages/core/src/plugin/provider/claude-agent/`（通过 `@anthropic-ai/claude-agent-sdk` 驱动本地 `claude` 进程与 MCP 工具桥）、`chatgpt.ts`（OpenAI ChatGPT Token Sharing OAuth 与账户级模型筛选）以及 `opencode.ts` / `opencode-watches.ts` / `opencode-artifacts.ts`（OpenCode Console 配置分层、事件订阅唤醒与 Artifact 发布）。

## 能回答的问题

- `ClaudeAgentPlugin` 如何把 OpenCode 的会话、工具、指令与分叉映射到长驻 `claude` 子进程？
- 多 `configDir` 账号轮换、历史指纹同步（`fresh` / `continue` / `catch-up` / `changed`）以及 `claude-folder-worker.ts` 各自解决什么问题？
- `ChatGPTPlugin` 的动态客户端注册、Token Sharing 校验、ID Token 验签与 `zstd` 编码约束有哪些？
- `OpencodePlugin` 如何同步 Console 远程配置/指令/技能，以及 `OpencodeWatches`（WebSocket + 长轮询防循环限流）和 `OpencodeArtifacts` 如何工作？

## 1. `ClaudeAgentPlugin`（`opencode.provider.claude-agent`）

### 1.1 运行门控与组件装配

- **非本地环境跳过**：若 `Environment.Service.local === false`（例如 `workerd` 无法拉起本地进程），插件直接 return [E: packages/core/src/plugin/provider/claude-agent/index.ts:26]；同时 `agent-sdk.workerd.ts` 显式抛错兜底 [E: packages/core/src/plugin/provider/claude-agent/claude/agent-sdk.workerd.ts:4]。
- **六大子模块**：`ClaudeProvider.register`（目录持久化与价格映射）、`ClaudeIntegration.register`（注册 `external` 方法 `claude-login` 并把 CLI 状态映射为 `needs_auth`）、`ClaudeAISDK.register`（拦截 `@opencode/claude-agent` 返回自定义 `LanguageModelV3`）、`ClaudeSessionHooks.register`（注入请求类型头、保留工具错误标记并关闭重复重试）、`ClaudeInstructions.register`（把 agent system 与剔除 `core/date`、`core/environment` 后的指令透传给 `providerOptions`）以及 `ClaudeWebSearchProvider.register`（仅显式选择时启用） [E: packages/core/src/plugin/provider/claude-agent/index.ts:63]。

### 1.2 进程池、MCP 工具桥与隔离环境

- **长驻进程复用与回收**：`ClaudeSessions.registry()` 在插件重载期间保留活跃进程（`HANDOVER_MS = 10_000` 交接窗口），空闲 `IDLE_MS = 5 * 60_000` 后停止；子代理在 `experimental.idle` 且无后台任务时立即 `retire` [E: packages/core/src/plugin/provider/claude-agent/claude/sessions.ts:25]。`model` 与 `effort` 可热切换，而 `maxOutputTokens`、`connection`、`system`、`tools` 变动会触发重启新进程。
- **隔离环境变量**：`ClaudeQueryOptions.base` 设置 `settingSources: []`、`settings: { disableAllHooks: true }`、`strictMcpConfig: true`、`permissionMode: "dontAsk"`、`allowedTools: ["mcp__opencode__*"]`、`verbatimPrompts: true` [E: packages/core/src/plugin/provider/claude-agent/claude/query-options.ts:90]，并注入 `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`、`DISABLE_AUTO_COMPACT=1`、`MAX_MCP_OUTPUT_TOKENS=200000`、`CLAUDE_CODE_POLISHED_DEWDROP=drop`（避免切换 prompt 时重放旧 thinking 报错）以及 `CLAUDE_CODE_ENTRYPOINT=opencode`（避免默认 `sdk-ts` 更快消耗 5 小时额度，同时显式 `CLAUDE_CODE_DISABLE_ARTIFACT=1`） [E: packages/core/src/plugin/provider/claude-agent/claude/query-options.ts:13]。
- **SDK 内嵌 MCP 工具桥**：`ToolServer.make` 懒加载 `@modelcontextprotocol/server` 暴露名称为 `"opencode"` 的 SDK MCP Server，所有工具标注 `readOnlyHint: false` 以令 Claude 串行调用，并通过 `ToolHooks` 的 `PreToolUse` / `PostToolUse` 钩子与 `PendingTools` 队列配对 `tool_use_id` [E: packages/core/src/plugin/provider/claude-agent/tools/server.ts:9] [E: packages/core/src/plugin/provider/claude-agent/tools/hooks.ts:6]。
- **多账号轮换与 Worker 隔离**：当 `configDir` 配置 ≥ 2 个目录且未使用 API Key/Auth Token 时，`ClaudeAccounts.run` 按 `accounts/<sessionID>` → `sourceID` 所属账号 → `last-account` 顺序起试；仅在触发限流且尚未输出任何可见内容时切换下一个目录 [E: packages/core/src/plugin/provider/claude-agent/claude/accounts.ts:26]。因 SDK 的 `fork`/`deleteSession` 只读 `process.env.CLAUDE_CONFIG_DIR`，`ClaudeIO.real` 通过 `node:worker_threads` 启动 `claude-folder-worker.ts` 传入独立 `env` 执行目录隔离操作 [E: packages/core/src/plugin/provider/claude-agent/claude/io.ts:75] [E: packages/core/src/plugin/provider/claude-agent/claude/claude-folder-worker.ts:4]。

### 1.3 历史指纹同步与 RequestKind

- **请求分类头**：`RequestKind` 定义 `x-opencode-claude-agent-kind`、`x-opencode-session-id` 与 `x-opencode-claude-agent-fork-source`；`primary` 绑定会话进程，`generate` 与 `compaction` 作为分支共享源会话前缀以复用 prompt cache，其余辅助调用使用临时进程 [E: packages/core/src/plugin/provider/claude-agent/language-model/claude-agent-language-model.ts:51]。
- **四态同步决策 `SyncDecision.decide`**：对比 `SessionRecord.history` 与 `Fingerprint.groups(prompt)`，输出 `fresh`（无记录或首组不匹配）、`changed`（前缀分叉，需经 `boundary()` 在无未闭合 tool-call 处 fork 或重建）、`continue`（仅追加 user 消息）或 `catch-up`（缺失非 user 历史，`CatchUp.content` 将漏掉片段包裹进 `<conversation-checkpoint>...</conversation-checkpoint>`） [E: packages/core/src/plugin/provider/claude-agent/sync/decide.ts:7] [E: packages/core/src/plugin/provider/claude-agent/sync/catch-up.ts:12]。
- **价格与隐藏模型**：`ClaudeProvider.PRICE_SOURCES` 将 `firstParty`/`anthropicAws`/`anthropicGoogleCloud`/`mantle` 映射到 `anthropic` 目录价、`bedrock`→`amazon-bedrock`、`vertex`→`google-vertex`、`foundry`→`azure`；订阅或自定义 `baseURL` 不显示费用。不再列出的历史模型标为 `status: "deprecated"` 而非删除，保障旧会话可继续打开 [E: packages/core/src/plugin/provider/claude-agent/provider.ts:35]。

## 2. `ChatGPTPlugin`（`opencode.provider.chatgpt`）

挂载在 `ProviderPlugins` 中紧跟 `OpenAIPlugin` 之后，向 `openai` integration 注册 `chatgpt-token-sharing` OAuth 方法 [E: packages/core/src/plugin/provider/chatgpt.ts:28]。

- **动态客户端注册与校验**：首次登录以 `client_id = "dynamic_agent_client"`、`agent_name_hint = "OpenCode"` 与持久化 `urn:uuid:...` `ext_agent_host_id` 访问 `https://auth.openai.com/api/accounts/authorize`；回调必须返回签发的 `client_id`、`chatgpt.tokens.use.direct` scope，并用 `jose` 从 `/.well-known/jwks.json` 验签 RS256 ID Token（校验 `exp`、`nonce`、`sub`）[E: packages/core/src/plugin/provider/chatgpt.ts:442]。被拒绝刷新的客户端 ID 记入 `chatgpt-expired-clients` 以便重连复用。
- **兼容与传输约束**：强制 `baseURL: "https://api.openai.com/v1"`、`transport: "http"`、`compaction: { type: "summary" }`（token sharing 不支持原生 `/responses/compact`）；未自定义 `baseURL` 时默认 `encoding: "zstd"`（拒绝 > ~1 MiB 未压缩请求体）；模型禁用 `supportsEffortUpdates`、禁用 `reasoning.mode === "pro"` 模型并清零 `cost` [E: packages/core/src/plugin/provider/chatgpt.ts:315]。
- **会话亲和与非重试码**：`model.request` 注入 `session-id`（取 `SessionAffinity.get`）、`thread-id` 与 `x-client-request-id`；`retry` 拦截 8 个 `nonRetryableSharingCodes`（如额度耗尽、无资格）直接停止重试 [E: packages/core/src/plugin/provider/chatgpt.ts:62]。模型列表优先取账号实时响应，回退 `models.dev` 的 `openai-chatgpt` 清单，再回退内置 22 项 `fallbackModels` 集合 [E: packages/core/src/plugin/provider/chatgpt.ts:33]。

## 3. `OpencodePlugin`（`opencode.provider.opencode`）

受 `PluginInternal.guarded` 保护，是 OpenCode Console 的核心入口 [E: packages/core/src/plugin/internal.ts:303]。

- **认证与免费模式**：注册 `device` OAuth（`client_id = "opencode-cli"`，支持组织作用域 `supports_org_scope: true`、`refresh` 轮转与 `revoke`）和 `key`（service account）；未连接且未设置 `OPENCODE_API_KEY` / `OPENCODE_DISABLE_FREE_MODELS` 时，以 `apiKey: "public"` 启用免费模型并禁用 `cost.input > 0` 的付费模型 [E: packages/core/src/plugin/provider/opencode.ts:506]。
- **远程配置、指令与技能同步**：以 5 分钟 + 1 分钟随机抖动轮询 `GET /api/v2/config`（5s 超时，经 `SharedCache` 按 workspace 共享），依据响应头 `x-opencode-instructions-skills`、`x-opencode-event-watches`、`x-opencode-artifacts` 分别启用指令/技能拉取、`OpencodeWatches` 与 `OpencodeArtifacts` [E: packages/core/src/plugin/provider/opencode.ts:71] [E: packages/core/src/plugin/provider/opencode.ts:661]。重定向经 `follow()` 手动限制 `MAX_REDIRECTS = 5` 并在跨域时剥离 `authorization`/`cookie`/`proxy-authorization`/`x-org-id`。
- **错误自愈**：拦截 `429` 且响应体含 `FreeLimitGoActiveError` 时（30s 冷却）立即强制刷新 Console 配置以拉取 OpenCode Go；拦截 `401`/`403` 时重新校验配置并把 `SsoRequired` / `SignedOut` 替换为可读 `authentication_error` [E: packages/core/src/plugin/provider/opencode.ts:596]。同时向 `ProviderRefresh` 注册 `"opencode"` 刷新钩子。

### 3.1 `OpencodeWatches`（`opencode-watches.ts`）

- **跨 Location 共享连接**：每个 Console workspace 在 `hubs` Map 维护单一连接，优先建立 WebSocket `/api/event-watches/stream`（9.5 分钟租约关闭码 `4401` 零退避重连，超时 `1009` 或静默 `11m` 退避），在升级失败（或 `workerd` 拒绝 header option 抛 `TypeError`）时自动降级到 `GET /api/event-watches/events?wait=25` 长轮询，每 `10m` 重试 WebSocket [E: packages/core/src/plugin/provider/opencode-watches.ts:16]。
- **状态合并与防死循环限流**：状态变更事件按 `SETTLE = 15s`（最长 `MAX_SETTLE = 30s`）聚合后唤醒；人工发言、MCP 自定义事件立即投递。普通会话受 `WINDOW_LIMIT = 5` 次 / 10 分钟与 `PROMPT_LIMIT = 20` 次 / 自用户上次 prompt 限制（CI 运行跳过 10 分钟窗口；`unattended: true` 跳过 20 次上限但仍受 5 次/10 分钟保护），用户本人发言或静默 30 分钟后计数清零 [E: packages/core/src/plugin/provider/opencode-watches.ts:36]。
- **工具集**：在 `console_watch` 命名空间注册 `watch`、`unwatch`、`watches`、`events` 四个工具，并在 `shell` 工具 `execute.after` 钩子中自动监听 `gh pr create`、`git push` 与 `opencode-console artifact share` 产出 [E: packages/core/src/plugin/provider/opencode-watches.ts:292]。

### 3.2 `OpencodeArtifacts`（`opencode-artifacts.ts`）

- 当 Console 响应头含 `x-opencode-artifacts` 且配置合并被允许时，注册 `console` Artifact Provider（默认私有 `audiences: ["private"]`），强制校验入口为 `index.html` 或 `index.md` [E: packages/core/src/plugin/provider/opencode-artifacts.ts:47]。
- 发布走内容寻址两步上传：`POST /api/artifacts/prepare` 计算缺失 sha256 列表 → 4 并发 `PUT /api/artifacts/blobs/:sha256` → `PUT /api/artifacts/:slug`；若同时启用事件监听，将评论路由回 `OpencodeWatches.rootSession`（用户直接对话的根会话而非子代理） [E: packages/core/src/plugin/provider/opencode-artifacts.ts:57]。

## Sources

- `packages/core/src/plugin/provider/claude-agent/index.ts`
- `packages/core/src/plugin/provider/claude-agent/provider.ts`
- `packages/core/src/plugin/provider/claude-agent/integration.ts`
- `packages/core/src/plugin/provider/claude-agent/aisdk.ts`
- `packages/core/src/plugin/provider/claude-agent/session.ts`
- `packages/core/src/plugin/provider/claude-agent/instructions.ts`
- `packages/core/src/plugin/provider/claude-agent/websearch.ts`
- `packages/core/src/plugin/provider/claude-agent/claude/io.ts`
- `packages/core/src/plugin/provider/claude-agent/claude/accounts.ts`
- `packages/core/src/plugin/provider/claude-agent/claude/sessions.ts`
- `packages/core/src/plugin/provider/claude-agent/claude/query-options.ts`
- `packages/core/src/plugin/provider/claude-agent/claude/agent-sdk.ts`
- `packages/core/src/plugin/provider/claude-agent/claude/agent-sdk.workerd.ts`
- `packages/core/src/plugin/provider/claude-agent/claude/claude-folder-worker.ts`
- `packages/core/src/plugin/provider/claude-agent/language-model/claude-agent-language-model.ts`
- `packages/core/src/plugin/provider/claude-agent/language-model/request-kind.ts`
- `packages/core/src/plugin/provider/claude-agent/tools/server.ts`
- `packages/core/src/plugin/provider/claude-agent/tools/hooks.ts`
- `packages/core/src/plugin/provider/claude-agent/sync/decide.ts`
- `packages/core/src/plugin/provider/claude-agent/sync/catch-up.ts`
- `packages/core/src/plugin/provider/chatgpt.ts`
- `packages/core/src/plugin/provider/opencode.ts`
- `packages/core/src/plugin/provider/opencode-watches.ts`
- `packages/core/src/plugin/provider/opencode-artifacts.ts`

## 相关

- [Provider 与模型解析管线](resolution.md) (`provider.resolution`)
- [Provider 内置目录](catalog.md) (`provider.catalog`)
- [认证、多账号与 Identity](auth-accounts.md) (`provider.auth-accounts`)
- [Artifacts 与 Automations](../../subsystems/integrations/artifacts-automations.md) (`integrations.artifacts-automations`)
- [WebSearch 工具](../tools/websearch.md) (`tool.websearch`)
