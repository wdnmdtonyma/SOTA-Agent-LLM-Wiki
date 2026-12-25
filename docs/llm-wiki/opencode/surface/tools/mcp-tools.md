---
id: tool.mcp-tools
title: MCP 工具桥接、资源与事件工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/mcp.ts
  - packages/core/src/tool/plugin/mcp-resource.ts
  - packages/core/src/tool/plugin/mcp-events.ts
  - packages/schema/src/config/flag.ts
symbols: [McpTool, McpResourceTools, McpEventTools, AppRefusedError, namespace, name]
related: [subsys.tools.v2, integrations.mcp-client, tool.automation, tool.read, execution.permissions-v2, ref.permission-actions, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本页覆盖 MCP 协议接入工具层的三块能力：动态注册远端 MCP server 工具及 MCP Apps 宿主桥接的 `McpTool` 服务，以及内置的 `opencode.list_mcp_resources`、`opencode.read_mcp_resource` 与 `opencode.list_mcp_events` 三个元工具。

## 能回答的问题

- 动态发现的 MCP server 工具如何映射到命名空间、wire name、`codemode` 幂等标志与权限动作？
- `McpTool` 在 `mcp_apps` flag 下如何处理 `visibility`（`model` / `app`）、`_meta.ui.resourceUri`、`appResource` 与 `appCall`？
- `list_mcp_resources` / `read_mcp_resource` 如何过滤 `ui://` 视图、拦截误传的 `skill://` 路径以及转换媒体/二进制内容？
- `list_mcp_events` 为什么过滤掉纯 webhook 事件？

## 1. Identity

| Wire name | Namespace | Code Mode 路径 | `codemode` | 插件 / 服务 ID | 门控条件 |
|---|---|---|---|---|---|
| `<server>_<tool>`（规范化后） | `normalizedName({ name: server })` [E: packages/core/src/tool/mcp.ts:28]、[E: packages/core/src/tool/mcp.ts:29] | `tools.<server>.<tool>` | `tool.codemode === false` → `false`；`readOnlyHint \|\| idempotentHint` → `{ idempotent: true }`；否则 `true` [E: packages/core/src/tool/mcp.ts:96] | `McpTool.Service`（Location 级）[E: packages/core/src/tool/mcp.ts:64]、[E: packages/core/src/tool/mcp.ts:313] | 若启用 `mcp_apps`，跳过 `visibility` 不含 `"model"` 的 app-only 工具 [E: packages/core/src/tool/mcp.ts:74] |
| `opencode_list_mcp_resources` | `opencode` | `tools.opencode.list_mcp_resources` | `{ idempotent: true }` [E: packages/core/src/tool/plugin/mcp-resource.ts:22] | `opencode.tools.mcp-resources` [E: packages/core/src/tool/plugin/mcp-resource.ts:13] | 始终注册 |
| `opencode_read_mcp_resource` | `opencode` | `tools.opencode.read_mcp_resource` | `{ idempotent: true }` [E: packages/core/src/tool/plugin/mcp-resource.ts:59] | `opencode.tools.mcp-resources` [E: packages/core/src/tool/plugin/mcp-resource.ts:13] | 始终注册 |
| `opencode_list_mcp_events` | `opencode` | `tools.opencode.list_mcp_events` | `{ idempotent: true }` [E: packages/core/src/tool/plugin/mcp-events.ts:34] | `opencode.tools.mcp-events` [E: packages/core/src/tool/plugin/mcp-events.ts:26] | 始终注册 |

## 2. 用途定位

- **`McpTool` 动态工具**：把所有已连接 MCP server 暴露的远端工具以稳定单个 `tools.transform` 注册进 `Tool.Service`；列表变更时只替换内部 `discovered` 数组并触发 `tools.reload()`，保留后续插件的覆盖优先级。
- **`list_mcp_resources` / `read_mcp_resource`**：发现并读取 MCP server 暴露的非本地资源（含 URI template）。
- **`list_mcp_events`**：查询 MCP server 支持推送或轮询的事件类型及其参数/载荷 JSON Schema，供 [Automation 工具](./automation.md) 的 `event` 触发器使用。

## 3. 输入 Schema

### 3.1 动态 MCP 工具

直接透传远端声明的 `tool.inputSchema` 与 `tool.outputSchema ?? {}` 作为 JSON Schema；描述取 `tool.description ?? ""`。

### 3.2 内置 MCP 元工具

| 工具 | 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `list_mcp_resources` | `server` | `string` | 否 | 已配置 MCP server 名；省略则枚举全部 server |
| `read_mcp_resource` | `server` | `string` | 是 | 来源 MCP server 名 |
| `read_mcp_resource` | `uri` | `string` | 是 | 精确资源 URI（或展开后的 `uriTemplate`） |
| `list_mcp_events` | `server` | `string` | 是 | 已配置 MCP server 名 [E: packages/core/src/tool/plugin/mcp-events.ts:34] |

## 4. 输出 & 大小/截断限制

- **动态 MCP 工具**：
  - `isError` 为真时抛 `ToolFailure`；若存在 `structured` 且（处于 `codemode` 或无文本内容），返回 `JSON.stringify(result.structured)`。
  - 成功时：`output` 优先取 `result.structured`；无文本时为 `null`；若 server 未声明 `outputSchema` 且文本以 `{` 或 `[` 开头，会尝试 JSON 解析为对象/数组返回。
  - 媒体转换（`toContent`）：属于 `ReadToolFileSystem.MEDIA_MIMES` 的二进制内容内联为裸 `data:<mime>;base64,...` 文件部件 [E: packages/core/src/tool/mcp.ts:298]；文本 MIME 内联为 `[Resource ...]` 文本；其余二进制写入 `toolOutput.save` 临时文件并返回路径文本。
  - 若 `mcp_apps` 开启且工具声明了 `ui://` `resourceUri`，结果 `metadata.mcpApp` 携带 `{ server, resourceUri, content (仅 text/resource_link/text resource), structuredContent?, meta? }`（模型不可见，专供桌面端沙箱 iframe 渲染）。
- **`list_mcp_resources`**：`{ resources: Mcp.Resource[], templates: Mcp.ResourceTemplate[] }`，自动剔除所有 `ui://` 开头的 MCP App 视图资源/模板 [E: packages/core/src/tool/plugin/mcp-resource.ts:52]、[E: packages/core/src/tool/plugin/mcp-resource.ts:53]。
- **`read_mcp_resource`**：`output` 为 `Mcp.ResourceContent`（剔除每个 part 的 `_meta`）；若含 `ReadToolFileSystem.MEDIA_MIMES` 媒体文件，则 `content` 同时带回文本与 `file` 部件，否则留空由框架序列化 `output` [E: packages/core/src/tool/plugin/mcp-resource.ts:98]。
- **`list_mcp_events`**：`{ events: EventType[] }`，每项为 `{ server, event, title?, description?, args?, data? }` [E: packages/core/src/tool/plugin/mcp-events.ts:10]。

## 5. 权限

| 工具 | `action` | `resources` | `save` | 说明 |
|---|---|---|---|---|
| 动态 MCP 工具 | `name(tool.server, tool.name)` [E: packages/core/src/tool/mcp.ts:106] | `["*"]` | `["*"]` | `metadata: { input: input ?? {} }`；`appCall` 额外附加 `app: true` [E: packages/core/src/tool/mcp.ts:248] |
| `list_mcp_resources` | `"opencode_list_mcp_resources"` | 指定 `[server]` 或全部 server 名列表 | 同 `resources` | 确保省略 `server` 时仍逐 server 执行规则 |
| `read_mcp_resource` | `"opencode_read_mcp_resource"` [E: packages/core/src/tool/plugin/mcp-resource.ts:82] | `["<server>:<uri>"]` | `["<server>:*"]` | `appResource` 读非 `ui://` 资源时复用同一动作 |
| `list_mcp_events` | `"opencode_list_mcp_events"` [E: packages/core/src/tool/plugin/mcp-events.ts:44] | `[server]` | `[server]` | — |

## 6. `execute()` 走读

### 6.1 `McpTool` 服务 [E: packages/core/src/tool/mcp.ts:66]

1. **初次注册与去抖刷新**：启动时异步 `forkScoped` 执行首次 `mcp.tools()` 发现并注册单一 `tools.transform`。监听 `McpEvent.ToolsChanged` 并写入容量 1 的滑动 `PubSub`，经 `Stream.debounce("100 millis")` 合并突发变更后调用 `reconcile`（重读列表 + `tools.reload()`）[E: packages/core/src/tool/mcp.ts:204]。`flush` 供首轮请求等待初始化完成并校对对象引用差异。
2. **工具调用**：断言权限 → 调用 `mcp.callTool` → 处理 `isError` / `structured` / JSON 字符串反序列化 / 媒体落盘 → 可选写入 `metadata.mcpApp`。`BlockedError` / `CorrectedError` 保留原始原因/反馈包装为 `ToolFailure`。
3. **MCP Apps 宿主方法**（需 `mcp_apps` flag 为真）：
   - `appView` 读取 `_meta.ui.resourceUri`（兼容已弃用的 `_meta["ui/resourceUri"]`）与 `visibility`（默认 `["model", "app"]`）[E: packages/core/src/tool/mcp.ts:284]、[E: packages/core/src/tool/mcp.ts:287]。
   - `appResource`：允许视图自由读取同 server 的 `ui://` 资源，其他 URI 走 `opencode_read_mcp_resource` 权限审批 [E: packages/core/src/tool/mcp.ts:225]。
   - `appCall`：仅允许调用同 server 且 `visibility` 含 `"app"` 的工具，权限被拒或用户取消转为 `AppRefusedError`（不终止 session step）；工具执行错误转为 `{ isError: true, content: [...] }` [E: packages/core/src/tool/mcp.ts:33]、[E: packages/core/src/tool/mcp.ts:241]。

### 6.2 `read_mcp_resource` 与 `list_mcp_events`

1. `read_mcp_resource` 在权限断言之前先用 `Skill.parseAddress(input.uri)` 检查是否为虚拟 skill 地址（`skill://<id>/<file>`）；命中则直接失败并指引模型改用 `read` 工具 [E: packages/core/src/tool/plugin/mcp-resource.ts:75]。
2. `list_mcp_events` 过滤出 `type.delivery` 包含 `"push"` 或 `"poll"` 的事件类型，剔除需要外部回调 URL 的纯 webhook 事件 [E: packages/core/src/tool/plugin/mcp-events.ts:57]。

## 7. 设计动机、边缘情况与陷阱

- **稳定 transform 保优先级**：若每次 MCP 刷新都追加新 transform，新发现的 MCP 工具会覆盖用户或插件先前注册的同名 override；复用单一 transform + `reload()` 保证了注册顺序不变。
- **读/写幂等推断**：MCP 规范仅对写工具定义 `idempotentHint`，因此 `McpTool` 同时把 `readOnlyHint === true` 标记为 Code Mode `{ idempotent: true }`，使其在脚本挂起恢复时可安全重跑。
- **裸 MIME 必要性**：`toContent` 调用 `Mime.essence(part.mimeType)` 剥离参数，因为下游请求 lowering 和模型能力检查严格按裸 MIME 匹配。
- **`content` 与 `output` 互斥呈现**：`read_mcp_resource` 仅在含媒体文件时填充 `content`（同时携带文本），避免只传文件而丢掉同响应里的文本说明；无媒体时传空数组让框架直接序列化结构化 `output`。

## Sources

- `packages/core/src/tool/mcp.ts`
- `packages/core/src/tool/plugin/mcp-resource.ts`
- `packages/core/src/tool/plugin/mcp-events.ts`
- `packages/schema/src/config/flag.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [MCP 客户端子系统](../../subsystems/integrations/mcp-client.md)
- [Automation 工具](./automation.md)
- [Read 工具](./read.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [权限动作参考](../../reference/permission-actions.md)
- [工具目录](../../reference/tool-catalog.md)
