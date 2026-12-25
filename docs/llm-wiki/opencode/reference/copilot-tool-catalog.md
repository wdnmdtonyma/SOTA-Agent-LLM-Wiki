---
id: ref.copilot-tool-catalog
title: Copilot 模型/路由与 Claude Agent 工具桥接目录
kind: catalog
tier: T3
v: v2
source:
  - packages/core/src/github-copilot/models.ts
  - packages/core/src/plugin/provider/github-copilot.ts
  - packages/ai/src/protocols/utils/responses-hosted-tools.ts
  - packages/core/src/plugin/provider/claude-agent/tools/names.ts
  - packages/core/src/plugin/provider/claude-agent/tools/server.ts
  - packages/core/src/plugin/provider/claude-agent/tools/hooks.ts
  - packages/core/src/plugin/provider/claude-agent/tools/pending.ts
  - packages/core/src/plugin/provider/claude-agent/tools/result.ts
symbols:
  - CopilotModels
  - GithubCopilotPlugin
  - ResponsesHostedTools
  - ToolNames
  - ToolServer
  - ToolHooks
  - PendingTools
  - ToolResult
related:
  - model-layer.copilot
  - provider.claude-agent
  - ref.tool-catalog
  - ref.llm-protocol-catalog
  - ref.reasoning-variant-tables
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 在 `b1bb6ba41f` 快照中，`packages/core/src/github-copilot/` 仅含 `models.ts`（负责 Copilot 端点路由、`/models` 发现、`/auto` 分层与变体生成，不包含独立 hosted tool 注册表）；通用 Responses 宿主托管工具集中定义在 `packages/ai/src/protocols/utils/responses-hosted-tools.ts`，而 `packages/core/src/plugin/provider/claude-agent/tools/` 负责把 OpenCode 工具通过进程内 MCP SDK Server 桥接给 Claude Agent SDK。

## 能回答的问题

- `packages/core/src/github-copilot/` 在 OpenCode 2.x 中实际包含哪些模块与路由规则？
- Copilot 如何为不同模型选择 `/v1/messages`、`/responses`、`/chat/completions` 与 `/v1/images/generations`？
- `@opencode/ai` 的 `ResponsesHostedTools.common` 注册了哪 4 类宿主托管工具？
- `claude-agent/tools/` 下 5 个文件如何协同完成工具名哈希、MCP server 注册、`PreToolUse`/`PostToolUse` 关联与多模态结果回传？

## 1. GitHub Copilot 目录（`packages/core/src/github-copilot/models.ts`）

`packages/core/src/github-copilot/` 仅存在 `models.ts` [E: packages/core/src/github-copilot/models.ts:1]（无单独 tool 文件），配合插件 `packages/core/src/plugin/provider/github-copilot.ts` 工作 [E: packages/core/src/plugin/provider/github-copilot.ts:168]。

### 端点与原生包路由（`CopilotModels.routeFor`）

| `Endpoint` | 触发条件（按优先级） | 目标 `@opencode/ai` 包 | `baseURL` 规则 |
|---|---|---|---|
| `images` | `capabilities.type === "image"` 且包含 `/v1/images/generations` [E: packages/core/src/github-copilot/models.ts:192] | `@opencode/ai/providers/openai-compatible/images` | `${root}/v1` |
| `messages` | `supported_endpoints` 含 `/v1/messages` [E: packages/core/src/github-copilot/models.ts:344] | `@opencode/ai/providers/anthropic` | `${root}/v1` |
| `responses` | `supported_endpoints` 含 `/responses`；缺省回退：`gpt-5+`（不含 `gpt-5-mini`）、`grok-*`、`mai-code-*` [E: packages/core/src/github-copilot/models.ts:352] | `@opencode/ai/providers/openai-compatible-responses` | `${root}` |
| `chat` | `supported_endpoints` 含 `/chat/completions` 或默认回退 [E: packages/core/src/github-copilot/models.ts:347] | `@opencode/ai/providers/openai-compatible` | `${root}` |

`PACKAGES` 映射表位于 [E: packages/core/src/github-copilot/models.ts:326]。

### 发现、Auto 路由与关键请求头

- **标准 Auto tiers**：`standardTiers = ["efficiency", "balance", "intelligence"]`（当 `/meta` 返回 404/405 时回退） [E: packages/core/src/github-copilot/models.ts:76] [E: packages/core/src/github-copilot/models.ts:88]。
- **Auto 虚拟模型**：`auto = Model.ID.make("auto")`，取 Auto pool 中各模型最小 `context`/`input`/`output` 限制 [E: packages/core/src/github-copilot/models.ts:166] [E: packages/core/src/github-copilot/models.ts:183]。
- **PDF 限制**：Copilot `/chat/completions` 不接受 PDF，故仅 `messages` 与 `responses` 路由保留 `application/pdf` 输入能力 [E: packages/core/src/github-copilot/models.ts:283]。
- **OAuth 与 API 版本**：设备流 `clientID = "Ov23li8tweQw6odWQebz"`，`apiVersion = "2026-08-01"`，`userApiVersion = "2025-04-01"` [E: packages/core/src/plugin/provider/github-copilot.ts:22]；环境变量仅使用 `COPILOT_GITHUB_TOKEN`（移除 `key` 方式与通用 `GITHUB_TOKEN`） [E: packages/core/src/plugin/provider/github-copilot.ts:302]。
- **Copilot 专有请求头**：`X-Interaction-Type`（`conversation-agent`/`conversation-subagent`/`conversation-background`/`conversation-compaction`）、`X-Interaction-Id`、`x-initiator`（`user`/`agent`，只升不降）、`Copilot-Session-Token`、`Copilot-Vision-Request: true`、`Openai-Intent: conversation-edits` [E: packages/core/src/plugin/provider/github-copilot.ts:375] [E: packages/core/src/plugin/provider/github-copilot.ts:661]。
- **Utility title**：独立调用 `/chat/completions`（硬编码 `utilityTitleModels = ["gpt-4o-mini"]`，`X-Interaction-Type: agent-session-name-generation`），不消耗账单也不经 `http.*` hook [E: packages/core/src/plugin/provider/github-copilot.ts:599] [E: packages/core/src/plugin/provider/github-copilot.ts:614]。

## 2. Responses 宿主托管工具（`ResponsesHostedTools.common`）

OpenCode 2.x 的 Responses 协议宿主托管工具定义位于 `packages/ai/src/protocols/utils/responses-hosted-tools.ts` [E: packages/ai/src/protocols/utils/responses-hosted-tools.ts:30]（当 `response.output_item.done` 到达时直接合成为带 `providerExecuted: true` 的 `tool-call` + `tool-result` [E: packages/ai/src/protocols/utils/responses-hosted-tools.ts:64]）：

| Wire Item `type` | 归一化工具名 `name` | `input` 提取规则 | 默认 `result` |
|---|---|---|---|
| `web_search_call` | `web_search` | `item.action ?? {}` | `item.error` 存在则为 `error`，否则 `{ type: "json", value: item }` |
| `file_search_call` | `file_search` | `{ queries: item.queries ?? [] }` | 同上 |
| `code_interpreter_call` | `code_interpreter` | `{ code: item.code, container_id: item.container_id }` | 同上 |
| `mcp_call` | `mcp` | `{ server_label: item.server_label, name: item.name, arguments: item.arguments }` | 同上 |

另见 `packages/ai/src/providers/alibaba.ts`（`webSearch`、`webExtractor`、`codeInterpreter`）、`meta.ts`（`webSearch`、`imageGeneration`）与 `openai.ts`（`imageGeneration`、`videoRead`）等 provider 专有托管工具辅助函数（参见 [Provider Facade 目录](./llm-provider-facade-catalog.md)）。

## 3. Claude Agent 工具桥接（`packages/core/src/plugin/provider/claude-agent/tools/`）

该目录共有 **5** 个文件，把 OpenCode 传给 Claude Agent SDK 的工具包装成进程内 MCP SDK Server `opencode`：

| 文件 | 行数 | 关键符号 | 职责与核心约束 |
|---|---:|---|---|
| `names.ts` | 18 | `PREFIX`, `short`, `original` [E: packages/core/src/plugin/provider/claude-agent/tools/names.ts:6] | 统一前缀 `mcp__opencode__`；`short()` 保证总长 ≤64 且仅含 `[a-zA-Z0-9_-]`，超长或含非法字符时截断并拼接 10 位 SHA-256 哈希；`original()` 反查原工具名（未匹配的工具交由 Claude Code 内建处理） |
| `server.ts` | 38 | `ToolServer.make` [E: packages/core/src/plugin/provider/claude-agent/tools/server.ts:9] | 懒加载 `@modelcontextprotocol/server`；每个工具强制 `annotations: { readOnlyHint: false }` 以确保 Claude 串行调用从而对齐 `PreToolUse` ID；设置 `_meta: { "anthropic/alwaysLoad": true, "anthropic/maxResultSizeChars": 500_000 }` [E: packages/core/src/plugin/provider/claude-agent/tools/server.ts:22] |
| `hooks.ts` | 23 | `ToolHooks.make` [E: packages/core/src/plugin/provider/claude-agent/tools/hooks.ts:6] | 注册 `PreToolUse`（记录 `tool_use_id`/`tool_name`）与 `PostToolUse`（在含文档/非 base64 图片时通过 `updatedMCPToolOutput` 替换返回内容块） [E: packages/core/src/plugin/provider/claude-agent/tools/hooks.ts:12] |
| `pending.ts` | 72 | `PendingTools.make` [E: packages/core/src/plugin/provider/claude-agent/tools/pending.ts:20] | 用 `Map<id, Call>` 与 `Promise.withResolvers` 挂起 MCP `tools/call`，等待 OpenCode 工具执行结束后由 `resolve(id, result)` 放行；`clear()` 仅在 interrupt-and-drain 后调用并回填 `"Cancelled by user."` [E: packages/core/src/plugin/provider/claude-agent/tools/pending.ts:60] |
| `result.ts` | 110 | `ToolResult.convert`, `ToolResult.collect` [E: packages/core/src/plugin/provider/claude-agent/tools/result.ts:19] [E: packages/core/src/plugin/provider/claude-agent/tools/result.ts:78] | 将 AI SDK `LanguageModelV3ToolResultOutput`（`text`/`error-text`/`json`/`error-json`/`execution-denied`/`content`）转为 MCP `CallToolResult` + 可选 `replacement` 内容块；非 base64 图片与文档经 `PostToolUse` 注入原生 block；`collect()` 把同组尾随 user 消息里的 `file` part 挂到该组最后一个工具结果上 |

## Sources

- `packages/core/src/github-copilot/models.ts`
- `packages/core/src/plugin/provider/github-copilot.ts`
- `packages/ai/src/protocols/utils/responses-hosted-tools.ts`
- `packages/core/src/plugin/provider/claude-agent/tools/names.ts`
- `packages/core/src/plugin/provider/claude-agent/tools/server.ts`
- `packages/core/src/plugin/provider/claude-agent/tools/hooks.ts`
- `packages/core/src/plugin/provider/claude-agent/tools/pending.ts`
- `packages/core/src/plugin/provider/claude-agent/tools/result.ts`

## 相关

- [GitHub Copilot 集成](../subsystems/model-layer/copilot.md)
- [Claude Agent Provider](../surface/providers/claude-agent.md)
- [工具目录](./tool-catalog.md)
- [`@opencode/ai` 协议模块目录](./llm-protocol-catalog.md)
- [推理变体表与 Effort 更新机制](./reasoning-variant-tables.md)
