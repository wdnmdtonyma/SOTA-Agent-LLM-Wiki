---
id: ref.permission-actions
title: 2.x 权限 Action、Policy 声明与 Saved Rules 目录
kind: catalog
tier: T3
v: v2
source:
  - packages/core/src/permission.ts
  - packages/core/src/permission/policy.ts
  - packages/core/src/permission/saved.ts
  - packages/core/src/managed-policy.ts
  - packages/schema/src/permission.ts
  - packages/schema/src/permission-saved.ts
  - packages/schema/src/config/policy.ts
  - packages/core/src/plugin/agent.ts
  - packages/core/src/plugin/plan.ts
  - packages/core/src/shell/permissions.ts
symbols:
  - Permission.Service
  - PermissionPolicy
  - PermissionSaved.Service
  - ManagedPolicy
  - ConfigPolicy.Action
  - pathActions
  - explicitActions
related:
  - execution.permissions-v2
  - execution.shell-v2
  - config.v2-schema
  - ref.config-keys
  - ref.db-schema
  - ref.id-prefixes
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的授权体系由三层构成：运行期工具/资源权限（`Permission.Service` + `PermissionPolicy` 格模型 `deny > ask > allow`）、组织/配置级受管策略（`ManagedPolicy` 与 11 种 `ConfigPolicy.Action`）以及按项目持久化的已保存批准规则（`PermissionSaved.Service` 写入 SQLite `permission` 表）。

## 能回答的问题

- OpenCode 2.x 中各内置工具与子系统会断言哪些 `permission` action 名称，哪些属于 `pathActions` 或 `explicitActions`？
- `PermissionPolicy` 的 `override` 与 `fallback` 语义、`Unattended` 与 `permission.evaluate` hook 如何协同？
- `ConfigPolicy.Action` 有哪 11 个策略动作，与 `integration.use` 的旧前缀迁移规则是什么？
- `PermissionSaved` 的 `"Allow always"` 存储与去重约束是什么，哪些情况下会被 `experimental.permission.save` 屏蔽？

## 1. 运行期权限 Action 目录

### 基础契约（`packages/schema/src/permission.ts`）

- `Permission.ID`：校验以 `per` 开头，生成前缀 `per_` + `ascending()` [E: packages/schema/src/permission.ts:10]。
- `Permission.Effect`：`"allow" | "deny" | "ask"`；`Permission.Reply`：`"once" | "always" | "reject"` [E: packages/schema/src/permission.ts:43] [E: packages/schema/src/permission.ts:57]。
- `Permission.Rule`：`{ action: string, resource: string, effect: Effect }` [E: packages/schema/src/permission.ts:60]。
- `pathActions = ["external_directory", "read", "edit"]`：启用跨平台/大小写不敏感路径规则判定（含 Windows 盘符/UNC、`wrk_…:` POSIX 区分大小写、配对机器 hello 属性） [E: packages/core/src/permission/policy.ts:10] [E: packages/core/src/permission/policy.ts:22]。
- `explicitActions = ["artifact_publish"]`：通配 `allow`（如 `action: "*"`）不会自动授予此类动作，必须由同名 `allow` 规则显式放行（`deny`/`ask` 通配仍生效） [E: packages/core/src/permission/policy.ts:84]。

### 全仓已核实的 2.x `action` 列表

| `action` | 特殊类别 | 主要触发位置 |
|---|---|---|
| `read` | `pathActions` | `read.ts` [E: packages/core/src/tool/plugin/read.ts:85]、`edit.ts` [E: packages/core/src/tool/plugin/edit.ts:361]、`artifact.ts` [E: packages/core/src/tool/plugin/artifact.ts:125]、`machine.ts` [E: packages/core/src/tool/plugin/machine.ts:76]、`codemode/bun.ts`、`file-access.ts` |
| `edit` | `pathActions` | `edit.ts` [E: packages/core/src/tool/plugin/edit.ts:301]、`write.ts` [E: packages/core/src/tool/plugin/write.ts:50]、`patch.ts` [E: packages/core/src/tool/plugin/patch.ts:71]、`file-write.ts`、`image-generate.ts`、`video-generate.ts`、`opencode.ts`、`plan.ts` |
| `external_directory` | `pathActions` | `cd.ts` [E: packages/core/src/tool/plugin/cd.ts:66]、`glob.ts` [E: packages/core/src/tool/plugin/glob.ts:67]、`grep.ts` [E: packages/core/src/tool/plugin/grep.ts:104]、`shell/permissions.ts` [E: packages/core/src/shell/permissions.ts:43]、`patch.ts`、`image-generate.ts`、`video-generate.ts`、`machine.ts`、`opencode.ts` |
| `shell` | 命令扫描 | `shell/permissions.ts` [E: packages/core/src/shell/permissions.ts:55]、`codemode/fetch.ts`；若扫描器无法解析且存在 `shell` deny 规则，直接抛出 `ShellPermissions.UnverifiableError` [E: packages/core/src/shell/permissions.ts:37] |
| `glob` | 工具同名 | `glob.ts` [E: packages/core/src/tool/plugin/glob.ts:69] |
| `grep` | 工具同名 | `grep.ts` [E: packages/core/src/tool/plugin/grep.ts:106] |
| `execute` | Code Mode | `agent.ts`（`explore` 仅在 `full_codemode` 开启时允许 `execute`） [E: packages/core/src/plugin/agent.ts:101]、`tool.ts` |
| `webfetch` | 站点级 `save` | `image-generate.ts` [E: packages/core/src/tool/plugin/image-generate.ts:136]、`video-generate.ts` [E: packages/core/src/tool/plugin/video-generate.ts:266]、`codemode/fetch.ts`；`Permission.site(url)` 仅允许保存 origin（含 `/*`），含凭据/通配符/空白的 URL 禁止保存 [E: packages/core/src/permission.ts:163] |
| `websearch` | 工具同名 | `websearch.ts` [E: packages/core/src/tool/plugin/websearch.ts:61] |
| `skill` | 技能读取 | `read.ts` [E: packages/core/src/tool/plugin/read.ts:79]、`skill.ts` [E: packages/core/src/tool/plugin/skill.ts:53] |
| `subagent` | 子代理派发 | `subagent.ts` [E: packages/core/src/tool/plugin/subagent.ts:105]、`codemode-agents.ts` [E: packages/core/src/tool/plugin/codemode-agents.ts:395]、`automation.ts` |
| `question` | 用户交互 | `question.ts` [E: packages/core/src/tool/plugin/question.ts:66]；`build`/`plan` 默认 allow，`general` 默认 deny |
| `todowrite` | 实验工具 | `todo.ts` [E: packages/core/src/tool/plugin/todo.ts:61] |
| `generate_image` | 媒体生成 | `image-generate.ts` [E: packages/core/src/tool/plugin/image-generate.ts:253] |
| `generate_video` | 媒体生成 | `video-generate.ts` [E: packages/core/src/tool/plugin/video-generate.ts:342] |
| `artifact_publish` | `explicitActions` | `artifact.ts` [E: packages/core/src/tool/plugin/artifact.ts:195]（禁止通配 `allow`） |
| `machine_forward` | 远程端口转发 | `machine.ts` [E: packages/core/src/tool/plugin/machine.ts:240] |
| `opencode_list_mcp_events` | MCP 事件 | `mcp-events.ts` [E: packages/core/src/tool/plugin/mcp-events.ts:44] |
| `opencode_list_mcp_resources` | MCP 资源 | `mcp-resource.ts` [E: packages/core/src/tool/plugin/mcp-resource.ts:41] |
| `opencode_read_mcp_resource` | MCP 资源 | `mcp-resource.ts` [E: packages/core/src/tool/plugin/mcp-resource.ts:82] |
| `opencode_watch_mcp_event` | MCP 监听 | `automation.ts` [E: packages/core/src/automation.ts:1509] |

> 注：V1 迁移（`packages/core/src/v1/config/migrate.ts`）会把旧动作名 `write`/`patch`/`apply_patch` 折叠为 `edit`，`task` → `subagent`，`bash` → `shell`，`experimental_image_generate` → `generate_image`，`experimental_video_generate` → `generate_video` [E: packages/core/src/v1/config/migrate.ts:29]。

### 内置 Agent 默认权限

- `build`：`question: * -> allow` [E: packages/core/src/plugin/agent.ts:67]。
- `general`：`question: * -> deny` [E: packages/core/src/plugin/agent.ts:75]。
- `explore`：`* -> deny`，显式 allow `shell`/`grep`/`glob`/`webfetch`/`websearch`/`read`/`external_directory`（`*.env`、`*.env.*` 为 `ask`，`*.env.example` 为 `allow`），`subagent -> deny`；仅 `full_codemode` 开启时允许 `execute` [E: packages/core/src/plugin/agent.ts:85]。
- `plan`：`question -> allow`，`edit: * -> deny`，仅 `~/.opencode/plan/* -> allow` [E: packages/core/src/plugin/plan.ts:33]。
- `title`、`summary`、`compaction`：`title`/`summary` 均为 `* -> deny` [E: packages/core/src/plugin/agent.ts:110]。
- 缺失 agent 时的兜底：`missingAgentPermissions = [{ action: "*", resource: "*", effect: "deny" }]` [E: packages/core/src/permission.ts:31]。

## 2. 评估管线与 `PermissionPolicy`

`Permission.Service.evaluateInput()` 严格按如下顺序裁决 [E: packages/core/src/permission.ts:298]：

1. **Base policy**：`PermissionPolicy.fromRules(agent.permissions, session.permissions)`（last-match-wins）；若任意资源判为 `deny` 直接拒绝 [E: packages/core/src/permission.ts:302]。
2. **ManagedPolicy `tool.use` / `experimental.tool.auto`**：`tool.use` 的 `deny` 直接拒绝并附组织提示消息；`experimental.tool.auto` 的 `deny` 降级为强制 `ask`（`required: true`，不可被 saved rules 跳过） [E: packages/core/src/permission.ts:304] [E: packages/core/src/managed-policy.ts:71]。
3. **Saved approvals 回退**：若未被 `experimental.permission.save` 禁用，用 `PermissionPolicy.fallback(base, savedPolicy)` 仅结算 `ask`（不覆盖 `deny`/`allow`） [E: packages/core/src/permission.ts:308]。
4. **插件 Hook**：触发 `permission` / `evaluate` hook [E: packages/core/src/permission.ts:310]。
5. **无人值守模式 (`Unattended`)**：若存在 `Permission.Unattended` 上下文规则，强制 `ask` 直接转为 `deny`；普通 `ask` 必须被 `Unattended` 显式 `allow` 才放行 [E: packages/core/src/permission.ts:320]。

其他关键行为：
- 多资源组合遵循格优先级 `deny > ask > allow` [E: packages/core/src/permission/policy.ts:169]。
- `reply({ reply: "reject", message })` 会拒绝同 `sessionID` + 同 `source.messageID` 批次内所有挂起请求，有 `message` 时以 `CorrectedError` 反馈模型而非终止步骤 [E: packages/core/src/permission.ts:449]。
- `nested(call, parent)` 让 Code Mode 内部子调用显示在父工具行上 [E: packages/core/src/permission.ts:268]。

## 3. 受管策略 `ConfigPolicy.Action`（11 项）

定义在 `packages/schema/src/config/policy.ts` [E: packages/schema/src/config/policy.ts:24]，`effect` 仅允许 `"allow" | "deny"` [E: packages/schema/src/config/policy.ts:5]。`ManagedPolicy.statements()` 将多份配置按「最早加载的优先级最高（放末尾 last-match-wins）」展开 [E: packages/core/src/managed-policy.ts:11]。

| `action` | `resource` 格式 | `deny` 效果 |
|---|---|---|
| `provider.use` | provider ID | 禁用对应 provider |
| `tool.use` | `<tool>:<input>`（如 `shell:git *`） | 硬拒绝工具调用（无法被用户覆盖） |
| `experimental.tool.auto` | `<tool>:<input>` | 强制每次人工确认（禁用 Allow always 与自动放行） |
| `experimental.permission.save` | `<tool>:<input>` | 禁止写入 Allow always 并忽略已有保存批准 |
| `experimental.server.pair` | `*` | 关闭远程配对、已配对设备与远程访问隧道 |
| `integration.connect` | integration ID | 禁止列出与连接该 integration |
| `integration.use` | `<integration>#<account>` 或裸 ID | 控制账号/无账号来源的 integration 使用 [E: packages/core/src/managed-policy.ts:127] |
| `mcp.use` | MCP server 名称 | 禁止使用指定 MCP server |
| `skill.use` | skill ID | 禁止使用指定 skill |
| `plugin.use` | plugin target | 禁止加载指定插件 |
| `websearch.use` | web search provider ID（如 `opencode`/`exa`） | 禁止使用指定搜索后端 |

兼容解码：旧版 `integration.use` 带 `mcp:` / `skill:` / `plugin:` 前缀时，在 Schema 解码阶段自动映射为 `mcp.use` / `skill.use` / `plugin.use` [E: packages/schema/src/config/policy.ts:48]。

## 4. Saved Rules（`PermissionSaved.Service`）

- 存储在 SQLite `permission` 表，主键 `id` 前缀 `psv_` [E: packages/schema/src/permission-saved.ts:8] [E: packages/core/src/permission/sql.ts:7]。
- 唯一索引 `permission_project_action_resource_idx`（`(project_id, action, resource)`）；`add()` 使用 `onConflictDoNothing()`，`update()` 捕获唯一冲突抛出 `PermissionSaved.ConflictError` [E: packages/core/src/permission/saved.ts:68] [E: packages/core/src/permission/saved.ts:94]。
- 当用户以 `"always"` 回复某请求时，若 `request.save` 非空则批量入库，并自动放行所有其他满足新规则且 `metadata.required !== true` 的挂起请求 [E: packages/core/src/permission.ts:472]。

## Sources

- `packages/core/src/permission.ts`
- `packages/core/src/permission/policy.ts`
- `packages/core/src/permission/saved.ts`
- `packages/core/src/managed-policy.ts`
- `packages/schema/src/permission.ts`
- `packages/schema/src/permission-saved.ts`
- `packages/schema/src/config/policy.ts`
- `packages/core/src/plugin/agent.ts`
- `packages/core/src/plugin/plan.ts`
- `packages/core/src/shell/permissions.ts`
- `packages/core/src/v1/config/migrate.ts`

## 相关

- [权限子系统 V2](../subsystems/execution/permissions-v2.md)
- [Shell 执行 V2](../subsystems/execution/shell-v2.md)
- [V2 配置 Schema](../surface/config/v2-schema.md)
- [配置键全集目录](./config-keys.md)
- [SQLite Drizzle 表与迁移目录](./db-schema.md)
- [Branded ID 与前缀目录](./id-prefixes.md)
