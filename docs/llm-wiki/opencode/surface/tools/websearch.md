---
id: tool.websearch
title: WebSearch 工具与内置搜索 Provider
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/websearch.ts
  - packages/core/src/websearch.ts
  - packages/core/src/plugin/websearch/index.ts
  - packages/core/src/plugin/websearch/provider.ts
  - packages/core/src/plugin/websearch/mcp.ts
  - packages/core/src/plugin/websearch/exa.ts
  - packages/core/src/plugin/websearch/firecrawl.ts
  - packages/core/src/plugin/websearch/parallel.ts
  - packages/core/src/plugin/websearch/perplexity.ts
  - packages/core/src/plugin/websearch/tavily.ts
  - packages/core/src/plugin/websearch/tinyfish.ts
  - packages/core/src/tool/model-policy.ts
symbols: [WebSearchTool, WebSearch, WebSearchPlugins, WebSearchProvider, WebSearchMcp, NO_RESULTS, ProviderKey, Selection]
related: [subsys.tools.v2, execution.permissions-v2, integrations.question, ref.permission-actions, ref.env-vars, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `websearch` 是通过可插拔 `WebSearch.Service` 统一接入 6 个内置搜索 provider（Exa、Firecrawl、Parallel、Perplexity、Tavily、TinyFish）及外部集成的联网检索工具，支持首次使用交互式同意/选择表单以及 `random` 模式下的限流/配额故障转移与会话亲和性。

## 能回答的问题

- `websearch` 的 `codemode` 配置如何随 `full_codemode` 切换，以及在模型策略层如何被隐藏？
- 首次调用尚未选定 provider 时，交互式同意弹窗（`forms.ask`）与锁/超时机制如何工作？
- `WebSearch.Service` 在 `random` 模式下如何做会话粘性、冷却时间（429 / 402 / 432 / MCP `ToolError`）与自动 failover？
- 6 个内置搜索 provider 各自的协议（MCP vs REST）、端点、环境变量与 keyless 支持情况如何？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `websearch` [E: packages/core/src/tool/plugin/websearch.ts:13] |
| Namespace | 无（顶层） |
| Code Mode | `full_codemode` 开启时为 `{ pinned: true, idempotent: true }`，否则为 `false`（直连）[E: packages/core/src/tool/plugin/websearch.ts:52]、[E: packages/core/src/tool/plugin/websearch.ts:53]、[E: packages/core/src/tool/plugin/websearch.ts:54] |
| 插件 ID | `opencode.tool.websearch` [E: packages/core/src/tool/plugin/websearch.ts:40] |
| 门控条件 | 插件始终注册；`modelTools` 在 `input.websearch === false` 时从请求工具表中隐藏 `websearch` [E: packages/core/src/tool/model-policy.ts:10] |

工具 `description` 动态拼入 `new Date().getFullYear()` 以提示模型检索近期信息 [E: packages/core/src/tool/plugin/websearch.ts:23]。

## 2. 用途定位

- 为超出训练截止期的事实、文档与实时事件提供联网检索。
- 后端抽象为 Location 级 `WebSearch.Service`（`@opencode/WebSearch`）[E: packages/core/src/websearch.ts:72]、[E: packages/core/src/websearch.ts:248]，持久化选择保存在 KV 键 `websearch:provider`（支持具体 provider ID、`"random"` 或 `false` 禁用）[E: packages/core/src/websearch.ts:32]、[E: packages/core/src/websearch.ts:33]。

### 内置搜索 Provider 一览（`WebSearchPlugins`）[E: packages/core/src/plugin/websearch/index.ts:8]

| Provider ID | 名称 | 协议 / 端点 | 环境变量 | 必须配置 Key | Keyless / 特殊行为 |
|---|---|---|---|---|---|
| `exa` | Exa | MCP `web_search_exa` (`https://mcp.exa.ai/mcp`) | `EXA_API_KEY` | 否 | Key 通过 URL query `exaApiKey` 传递；`numResults: 8` |
| `firecrawl` | Firecrawl | MCP `firecrawl_search` (`https://mcp.firecrawl.dev/v2/mcp`) | `FIRECRAWL_API_KEY` | 否 | Bearer Key；`limit: 8` |
| `parallel` | Parallel | MCP `web_search` (`https://search.parallel.ai/mcp`) | `PARALLEL_API_KEY` | 否 | Bearer Key；读取 `structuredContent.results` |
| `perplexity` | Perplexity | REST POST (`https://api.perplexity.ai/search`) | `PERPLEXITY_API_KEY` | **是** (`requiresKey: true`) | 仅在有有效 API key 时列出；`max_results: 8` |
| `tavily` | Tavily | REST POST (`https://api.tavily.com/search`) | `TAVILY_API_KEY` | 否 | 无 key 时发 `X-Tavily-Access-Mode: keyless` |
| `tinyfish` | TinyFish | MCP `search` (`https://agent.tinyfish.ai/mcp`) | `TINYFISH_API_KEY` | 否 | 有 key 时需先 `initialize` 换取 `Mcp-Session-Id`；无 key 时发 `X-TinyFish-Access-Mode: keyless` |

统一注册器 `WebSearchProvider.register` / `definePlugin` 负责把每个 provider 同时接入 `ctx.integration`（`key` 与 `env` 认证方式），并在 `requiresKey: true` 时订阅 `credential.switched` 动态 reload 列表 [E: packages/core/src/plugin/websearch/provider.ts:11]、[E: packages/core/src/plugin/websearch/provider.ts:18]、[E: packages/core/src/plugin/websearch/provider.ts:44]、[E: packages/core/src/plugin/websearch/provider.ts:59]、[E: packages/core/src/plugin/websearch/provider.ts:60]、[E: packages/core/src/plugin/websearch/provider.ts:75]。

## 3. 输入 Schema

定义于 `WebSearchTool.Input` [E: packages/core/src/tool/plugin/websearch.ts:27]：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `query` | `string` | 是 | 搜索查询词 |

## 4. 输出 & 大小/截断限制

- **`Output`**：数组 `[{ url, title?, published?, content? }]` [E: packages/core/src/tool/plugin/websearch.ts:31]。
- **`content`**：无结果时返回常量 `NO_RESULTS = "No search results found. Please try a different query."` [E: packages/core/src/tool/plugin/websearch.ts:14]；有结果时格式化为 `## [title](url)` + 可选 `Published: <ISO>` + 正文片段，并用空行连接。
- **`metadata`**：`{ provider: result.providerID }`（请求失败时亦附带 `metadata: { provider }`）。
- **响应与超时限制（`WebSearchMcp`）**：单次响应体上限 `MAX_RESPONSE_BYTES = 256 * 1024`（256 KiB）[E: packages/core/src/plugin/websearch/mcp.ts:9]，单次请求超时 `25s` [E: packages/core/src/plugin/websearch/mcp.ts:80]、[E: packages/core/src/plugin/websearch/mcp.ts:86]。

## 5. 权限

执行前调用 `permission.assert({ action: "websearch", resources: [input.query], save: ["*"], metadata: input, ...Permission.invocation(context) })` [E: packages/core/src/tool/plugin/websearch.ts:61]。

## 6. `execute()` 走读

1. **权限断言**：按 `input.query` 断言 `websearch` 权限。
2. **执行搜索与 provider 选择回调**：调用 `websearch.query({ ...input, providerID }, { sessionID, onProvider })`，并通过 `context.progress({ provider })` 实时上报选中的搜索源。
3. **未配置时交互式授权（`WebSearch.ProviderRequired`）**：[E: packages/core/src/tool/plugin/websearch.ts:76]
   - 使用进程级 `providerSelectionLock`（信号量 1）串行化并发请求，避免同时弹出多个询问框 [E: packages/core/src/tool/plugin/websearch.ts:15]。
   - 若他人已选好默认 provider 则直接重查；否则调用 `forms.ask` 询问允许（默认写入 `"random"`）、选择特定 provider（二次 `forms.ask`）或禁用（写入 `false` 并抛 `WebSearch.DisabledError`）[E: packages/core/src/tool/plugin/websearch.ts:84]、[E: packages/core/src/tool/plugin/websearch.ts:117]。
   - 整段选择流程限时 `"1 minute"`，超时或取消按 `"Web search cancelled"` 失败。
4. **`WebSearch.Service.query` 故障转移**：[E: packages/core/src/websearch.ts:162]、[E: packages/core/src/websearch.ts:198]
   - 当 `choice === "random"` 时，按 `sessionID` 维护会话亲和性 `preferred`（订阅 `SessionEvent.Deleted` / `Moved` 清理）。
   - 若发生 HTTP `429`（按 `retry-after` 秒数/日期，默认 `60s`）、HTTP `402`/`432`（`QUOTA_COOLDOWN = 15 min`）或 `WebSearchMcp.ToolError`（HTTP 200 但 MCP `isError: true`，如 keyless 配额耗尽，冷却 `15 min`），记录冷却并无缝切换到其他未尝试的 provider [E: packages/core/src/websearch.ts:205]、[E: packages/core/src/websearch.ts:215]、[E: packages/core/src/websearch.ts:228]、[E: packages/core/src/websearch.ts:232]、[E: packages/core/src/websearch.ts:240]。
   - `401`/`403` 认证失败不会触发 failover，直接暴露错误。
5. **错误文案映射**：`402` 且 `providerID === "opencode"` 返回专属充值提示 `hostedPaymentRequired` [E: packages/core/src/tool/plugin/websearch.ts:20]、[E: packages/core/src/tool/plugin/websearch.ts:196]；`429` / `401` 查 `httpErrors` 表 [E: packages/core/src/tool/plugin/websearch.ts:16]；`WebSearchMcp.ToolError` 直接保留 provider 错误文本 [E: packages/core/src/tool/plugin/websearch.ts:192]。

## 7. 设计动机、边缘情况与陷阱

- **HTTP 200 隐藏配额错误**：MCP 协议把 keyless 配额耗尽等工具错误包在 HTTP 200 + `isError: true` 中；`WebSearchMcp.call` 将其转为 `WebSearchMcp.ToolError` 以便 `random` 模式识别并进入 15 分钟冷却与 failover [E: packages/core/src/plugin/websearch/mcp.ts:18]、[E: packages/core/src/plugin/websearch/mcp.ts:91]。
- **SSE 混杂通知解析**：部分 MCP 搜索端点会在同一流先发送通知或请求，`extractResult` 只采纳含 `id` 且不含 `method` 的 JSON-RPC 响应，并补发 `\n\n` 处理缺少结尾分隔符的响应体。
- **并发请求不重复弹窗**：`providerSelectionLock` 与锁内的二次 `websearch.default()` 检查确保并行发起的多个 `websearch` 调用只向用户弹一次许可表单。
- **Code Mode 置顶**：在 `full_codemode` 下将 `websearch` 设为 `{ pinned: true, idempotent: true }`，让简单问题无需先搜索 catalog 就能直接调用。

## Sources

- `packages/core/src/tool/plugin/websearch.ts`
- `packages/core/src/websearch.ts`
- `packages/core/src/plugin/websearch/index.ts`
- `packages/core/src/plugin/websearch/provider.ts`
- `packages/core/src/plugin/websearch/mcp.ts`
- `packages/core/src/plugin/websearch/exa.ts`
- `packages/core/src/plugin/websearch/firecrawl.ts`
- `packages/core/src/plugin/websearch/parallel.ts`
- `packages/core/src/plugin/websearch/perplexity.ts`
- `packages/core/src/plugin/websearch/tavily.ts`
- `packages/core/src/plugin/websearch/tinyfish.ts`
- `packages/core/src/tool/model-policy.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [Question 与 Form 子系统](../../subsystems/integrations/question.md)
- [权限动作参考](../../reference/permission-actions.md)
- [环境变量参考](../../reference/env-vars.md)
- [工具目录](../../reference/tool-catalog.md)
