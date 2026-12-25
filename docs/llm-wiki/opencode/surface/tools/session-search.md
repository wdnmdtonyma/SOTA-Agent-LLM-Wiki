---
id: tool.session-search
title: 会话检索与读取工具（opencode.session.search / read）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/session-search.ts
  - packages/core/src/session/search.ts
  - packages/schema/src/config/flag.ts
symbols: [SessionSearchTools, SessionSearch, SearchInput, ReadInput, SearchOutput, ReadOutput]
related: [subsys.tools.v2, session-v2.search-revert-transfer, persistence.database, tool.session-control, tool.opencode, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `opencode.session.search` 与 `opencode.session.read` 是受 `sqlite_fts` flag 门控的一对只读幂等工具，用于在 SQLite FTS5 全文索引上检索/列出历史会话并分页读取压缩前的完整消息历史。

## 能回答的问题

- `opencode.session.search` 与 `opencode.session.read` 的 wire name、Code Mode 幂等配置与 `sqlite_fts` 门控行为是什么？
- 检索模式与列表模式（省略 `query`）在默认 `limit`、`subagents` 与排序上有什么差异？
- `SearchOutput` / `ReadOutput` 的字段顺序与分页游标（`older` / `newer` / `next`）为什么这样设计？
- 工具调用摘要在 `full: false` 与 `full: true` 下的输出差别是什么？

## 1. Identity

| 属性 | `search` | `read` |
|---|---|---|
| Wire name | `opencode_session_search` | `opencode_session_read` |
| Namespace | `opencode.session` [E: packages/core/src/tool/plugin/session-search.ts:78] | `opencode.session` [E: packages/core/src/tool/plugin/session-search.ts:93] |
| Code Mode 路径 | `tools.opencode.session.search` | `tools.opencode.session.read` |
| Code Mode 设置 | `{ idempotent: true }` [E: packages/core/src/tool/plugin/session-search.ts:78] | `{ idempotent: true }` [E: packages/core/src/tool/plugin/session-search.ts:93] |
| 插件 ID | `opencode.tool.session-search` [E: packages/core/src/tool/plugin/session-search.ts:62] | 同左 |
| 门控条件 | `flags.current().sqlite_fts.enabled` 为真 [E: packages/core/src/tool/plugin/session-search.ts:66] | 同左 |

`sqlite_fts` flag 在后台构建跨全库的 SQLite FTS5 索引（覆盖会话标题与消息文本）；只要任一已加载 Location 开启它索引即会启动并由 SQLite 持续维护，即使之后关闭 flag 也会保持更新 [E: packages/schema/src/config/flag.ts:34]。

## 2. 用途定位

- **`opencode.session.search`**：按关键词、短语（`"exact phrase"`）或前缀（`prefix*`）检索历史会话标题、用户/助手消息及 compaction 摘要；省略 `query` 时退化为按更新时间倒序枚举会话列表 [E: packages/core/src/tool/plugin/session-search.ts:73]。
- **`opencode.session.read`**：根据 `sessionID` 与可选锚点 `messageID` 分页读取单个会话的历史消息（包含 compaction 之前的消息）[E: packages/core/src/tool/plugin/session-search.ts:88]。

## 3. 输入 Schema

### 3.1 `SearchInput` [E: packages/core/src/tool/plugin/session-search.ts:11]

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `query` | `string` | 否 | — | — | 关键词/短语/前缀；省略则进入列表模式 |
| `scope` | `"all" \| "project"` | 否 | `"all"` | 传 `sessionID` 或 `directory` 时忽略 | `"project"` 注入 `ctx.location.project.id` 限定当前项目 [E: packages/core/src/tool/plugin/session-search.ts:81] |
| `sessionID` | `Session.ID` | 否 | — | — | 限定单一会话（列表模式下会强制包含 subagent） |
| `directory` | `string` | 否 | — | — | 限定该目录或其子目录 |
| `subagents` | `boolean` | 否 | 检索 `true` / 列表 `false` | — | 是否包含 subagent 会话 |
| `sort` | `"relevance" \| "recent"` | 否 | `"relevance"` | — | 搜索排序方式（`recent` 按最新命中消息排） |
| `since` | `string` | 否 | — | UTC ISO 8601 | 起始时间（含） |
| `until` | `string` | 否 | — | UTC ISO 8601 | 截止时间（日期字符串含全天） |
| `limit` | `int` | 否 | 检索 `5` / 列表 `20` | 检索 `1..20`、列表 `1..100` | 在 `SessionSearch` 服务层 clamp [E: packages/core/src/session/search.ts:191]、[E: packages/core/src/session/search.ts:226] |
| `offset` | `int` | 否 | `0` | `>= 0` | 列表模式偏移量 |

### 3.2 `ReadInput` [E: packages/core/src/tool/plugin/session-search.ts:44]

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `sessionID` | `Session.ID` | 是 | — | — | 要读取的会话 ID |
| `messageID` | `SessionMessage.ID` | 否 | — | — | 锚点消息；省略时 `around`/`before` 读最新、`after` 读最旧 |
| `direction` | `"around" \| "before" \| "after"` | 否 | `"around"` | — | 相对锚点的读取方向 |
| `limit` | `int` | 否 | `7` | `1..50` | 读取消息条数，服务端 clamp [E: packages/core/src/session/search.ts:369] |
| `full` | `boolean` | 否 | `false` | — | `true` 时输出完整工具 input/output/error 并纳入 `system` 消息 |

## 4. 输出 & 大小/截断限制

- **`SearchOutput`**：`{ partial?, next?, items }`（`partial` 与 `next` 刻意排在 `items` 前，确保响应被工具输出上限截断时状态和翻页游标不丢失）[E: packages/core/src/session/search.ts:94]。
  - 每个 `item` 含 `{ sessionID, title, directory, created, updated, parentID?, matches? }`，每条 `match` 为 `{ messageID?, type, time, snippet }`。
  - 每个会话最多返回 `MAX_MATCHES_PER_SESSION = 3` 条命中片段 [E: packages/core/src/session/search.ts:22]、[E: packages/core/src/session/search.ts:283]。
  - 命中片段每侧上下文 `SNIPPET_CONTEXT = 120` 字符 [E: packages/core/src/session/search.ts:19]、[E: packages/core/src/session/search.ts:741]、[E: packages/core/src/session/search.ts:742]。
  - `partial: true` 表示索引仍在后台构建中或未完成（结果可能不全）。
- **`ReadOutput`**：`{ session, older?, newer?, messages }`（游标同样置于 `messages` 前，且分页永不重复）[E: packages/core/src/session/search.ts:122]。
  - 默认可见消息类型为 `VISIBLE_TYPES = ["user", "assistant", "compaction", "shell", "synthetic", "skill"]`；`full: true` 切换为 `VISIBLE_WITH_SYSTEM`（额外含 `"system"`）[E: packages/core/src/session/search.ts:24]、[E: packages/core/src/session/search.ts:25]、[E: packages/core/src/session/search.ts:367]。
  - `full: false` 时工具调用渲染为单行摘要字符串，输入摘要最多截断到 `TOOL_SUMMARY_INPUT = 120` 字符 [E: packages/core/src/session/search.ts:21]、[E: packages/core/src/session/search.ts:541]；`full: true` 返回 `{ name, status, error?, input?, output? }` 对象。

## 5. 权限

两个工具均为纯本地数据库只读查询，插件内部不调用 `permission.assert`，仅依赖工具注册表默认的 whole-tool filtering（action 分别为 `opencode_session_search` 与 `opencode_session_read`）。

## 6. `execute()` 走读

1. **插件门控**：`SessionSearchTools.Plugin` 获取 `SessionSearch.Service` 与 `Flag.Service`；每次工具重建时检查 `flags.current().sqlite_fts.enabled`，关闭时不注册工具。
2. **`search` 流程**：把 `scope === "project"` 映射为 `projectID: ctx.location.project.id` 后调用 `search.search(...)` [E: packages/core/src/tool/plugin/session-search.ts:81]。`SessionSearch` 解析时间范围（非法抛 `InvalidDateError`）；空 `query` 走 `listSessions` 直查 `SessionTable`；非空 `query` 剔除 `\0` 字节防止 SQLite FTS5 `MATCH` 解析器截断，构造折叠后的 FTS 查询，先读取索引状态（避免查询中途完成构建隐藏 `partial`），再按 `relevance` 或 `recent` 返回聚合结果。
3. **`read` 流程**：直接委托 `search.read(input)` 读取 `SessionTable` 与 `SessionMessageTable` 并附带 `older` / `newer` 游标；`IndexUnavailableError` / `InvalidDateError` / `SessionNotFoundError` / `MessageNotFoundError` 均映射为 `ToolFailure`。

## 7. 设计动机、边缘情况与陷阱

- **状态前置防截断**：`partial` / `next` / `older` / `newer` 均放在数组字段之前，是为了兼容外层按字节/字符截断输出时模型仍能判断是否需翻页或等待索引完成。
- **跨项目全局可见**：默认 `scope: "all"` 会跨所有项目检索同一数据库中的历史会话；若只关心当前仓库需显式传 `scope: "project"`。
- **NUL 字符清洗**：SQLite FTS5 对引号内的 `\0` 会截断导致未闭合引号错误，因此在进入 `matchQuery` 前先 `.replaceAll("\0", " ")`。
- **命中总数上限**：`searchSessions` 内按 `hitLimit = Math.min(400, Math.max(100, limit * 20))` 抓取候选行后再按会话去重聚合，避免极端高频词扫描过大。
- **相关度查询免 JOIN**：默认的 `relevance` 排序且未指定 `since`/`until` 时不关联 `session_message` 表，以降低查询开销。

## Sources

- `packages/core/src/tool/plugin/session-search.ts`
- `packages/core/src/session/search.ts`
- `packages/schema/src/config/flag.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [会话检索、回滚与传输](../../subsystems/session-v2/search-revert-transfer.md)
- [数据库与持久化](../../subsystems/persistence/database.md)
- [会话控制工具](./session-control.md)
- [OpenCode 工具](./opencode.md)
- [工具目录](../../reference/tool-catalog.md)
