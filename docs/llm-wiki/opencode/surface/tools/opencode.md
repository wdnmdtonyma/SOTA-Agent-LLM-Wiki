---
id: tool.opencode
title: OpenCode 自管理工具集（session rename/move、worktree_*、models）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/opencode.ts
symbols: [OpenCodeTools, RenameInput, MoveInput, WorktreeCreateInput, WorktreeRemoveInput, ModelsInput, Plugin]
related: [subsys.tools.v2, execution.worktree, execution.file-access-mutation, execution.permissions-v2, model-layer.model-catalog-v2, tool.session-control, ref.permission-actions, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `OpenCodeTools`（插件 ID `opencode.tools`）定义 `opencode` 命名空间及其 6 个自管理工具：跨环境可用的 `opencode.session.rename` 与 `opencode.models`，以及仅在宿主机本地环境（`environment.local`）注册的 `opencode.session.move` 与 `opencode.worktree_{create,list,remove}`。

## 能回答的问题

- `opencode.tools` 注册的 6 个工具各自的 wire name、Code Mode 位置、`pinned`/幂等设置与 `environment.local` 门控是什么？
- `opencode.session.move` 为什么禁止移动带 `workspaceID` 的会话，以及如何对项目 worktree 免除 `external_directory` 审批？
- `opencode.worktree_remove` 的权限动作、错误翻译策略是什么？
- `opencode.models` 的排序优先级、旧版本折叠规则与 `type` 参数取值是什么？

## 1. Identity

| Wire name | Namespace | Code Mode 路径 | `codemode` | `permission` | 门控条件 |
|---|---|---|---|---|---|
| `opencode_session_rename` | `opencode.session` | `tools.opencode.session.rename` [E: packages/core/src/tool/plugin/opencode.ts:127] | `true` | 默认 | 始终注册 |
| `opencode_session_move` | `opencode.session` | `tools.opencode.session.move` [E: packages/core/src/tool/plugin/opencode.ts:150] | `{ pinned: true }` | 默认 | `environment.local` [E: packages/core/src/tool/plugin/opencode.ts:148] |
| `opencode_worktree_create` | `opencode` | `tools.opencode.worktree_create` [E: packages/core/src/tool/plugin/opencode.ts:189] | `{ pinned: true }` | 默认 | `environment.local` [E: packages/core/src/tool/plugin/opencode.ts:148] |
| `opencode_worktree_list` | `opencode` | `tools.opencode.worktree_list` [E: packages/core/src/tool/plugin/opencode.ts:203] | `{ pinned: true, idempotent: true }` | 默认 | `environment.local` [E: packages/core/src/tool/plugin/opencode.ts:148] |
| `opencode_worktree_remove` | `opencode` | `tools.opencode.worktree_remove` [E: packages/core/src/tool/plugin/opencode.ts:218] | `{ pinned: true }` | `"edit"` [E: packages/core/src/tool/plugin/opencode.ts:223] | `environment.local` [E: packages/core/src/tool/plugin/opencode.ts:148] |
| `opencode_models` | `opencode` | `tools.opencode.models` [E: packages/core/src/tool/plugin/opencode.ts:252] | `{ idempotent: true }` | 默认 | 始终注册 |

插件同时注册了 `opencode` 命名空间说明（`id: "opencode.tools"`）[E: packages/core/src/tool/plugin/opencode.ts:100]、[E: packages/core/src/tool/plugin/opencode.ts:122]，以及在 `context`/`compaction`/`generate` hook 中向系统提示追加使用 `opencode.session.move` 切换至新建 worktree 的建议（按当前请求是否暴露 `execute` 区分调用写法）。

## 2. 用途定位

- **`rename` / `move`**：重命名会话标题，或在宿主机不同目录（尤其是新创建的 git worktree）间迁移会话。
- **`worktree_{create,list,remove}`**：管理项目仓库的 Git worktree。
- **`models`**：按关键词、provider 与类型（`chat` / `image` / `video` / `decision`）搜索可用模型，供 `subagent`、`generate_image`、`generate_video`、`classify` 等工具获取精确 `providerID/modelID`。

## 3. 输入 Schema

| 工具 | 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|---|
| `rename` [E: packages/core/src/tool/plugin/opencode.ts:18] | `sessionID` | `Session.ID` | 否 | 当前会话 | — |
| `rename` | `title` | `string` | 是 | — | `minLength(1)`（执行时 trim 后仍不可为空） |
| `move` [E: packages/core/src/tool/plugin/opencode.ts:25] | `sessionID` | `Session.ID` | 否 | 当前会话 | — |
| `move` | `directory` | `AbsolutePath` | 是 | — | 相对目标会话目录或绝对路径，支持 `~` |
| `worktree_create` [E: packages/core/src/tool/plugin/opencode.ts:34] | `name` | `Trim(NonEmpty)` | 是 | — | worktree 名称 |
| `worktree_remove` [E: packages/core/src/tool/plugin/opencode.ts:38] | `directory` | `AbsolutePath` | 是 | — | 待移除 worktree 绝对路径 |
| `worktree_remove` | `force` | `boolean` | 否 | `false` | 强制丢弃修改/未跟踪文件（须经用户确认） |
| `models` [E: packages/core/src/tool/plugin/opencode.ts:49] | `query` | `string` | 否 | — | 空格分词 AND 匹配 `providerID/modelID name` |
| `models` | `provider` | `string` | 否 | — | 按 provider ID 或名称忽略大小写过滤 |
| `models` | `type` | `"chat" \| "image" \| "video" \| "decision"` | 否 | `"chat"` | 模型类别 |
| `models` | `all` | `boolean` | 否 | `false` | 是否展示同 family 的历史旧版本 |
| `models` | `limit` | `int` | 否 | `20` | `1..100` |
| `models` | `offset` | `int` | 否 | `0` | `>= 0` |

## 4. 输出 & 大小/截断限制

- `rename`：`{ sessionID, title }` [E: packages/core/src/tool/plugin/opencode.ts:23]。
- `move`：`{ sessionID, directory }` [E: packages/core/src/tool/plugin/opencode.ts:32]。
- `worktree_create`：`Worktree.Info`（含 `directory` 等）。
- `worktree_list`：`{ worktrees: Worktree.List }`。
- `worktree_remove`：`{ directory, removed: boolean }` [E: packages/core/src/tool/plugin/opencode.ts:47]。
- `models`：`{ total, next: number | null, providers: [{ id, name, models: [{ id, name, released, variants, cost, status }] }] }` [E: packages/core/src/tool/plugin/opencode.ts:76]、[E: packages/core/src/tool/plugin/opencode.ts:87]。默认每页最多 20 条，最大 100 条。

## 5. 权限

- **`opencode.session.move`**：当目标目录解析为 `externalDirectory` 且不属于本项目任何 worktree 时，调用 `access.authorizeExternal([target], context)`。
- **`opencode.worktree_remove`**：whole-tool 过滤使用 `permission: "edit"` [E: packages/core/src/tool/plugin/opencode.ts:223]，执行前断言 `permission.assert({ action: "edit", resources: [target.resource], save: [FileAccess.always(target)], ... })` [E: packages/core/src/tool/plugin/opencode.ts:230]。
- **其余 4 个工具**：无额外 leaf 级 `permission.assert`，依赖注册表默认 whole-tool filtering。

## 6. `execute()` 走读

1. **`rename`**：`title.trim()` 非空后调用 `ctx.session.update({ sessionID, title })`。
2. **`move`**：若目标会话 `session.location.workspaceID !== undefined` 直接拒绝（防止剥离工作区沙箱隔离）[E: packages/core/src/tool/plugin/opencode.ts:162]；解析目标目录并对非项目 worktree 做外部授权；调用 `ctx.session.move({ sessionID, directory, delivery: "steer" })` 在下一安全边界迁移。
3. **`worktree_create` / `worktree_list`**：`create` 直接调用 `ctx.worktree.create`；`list` 先 `ctx.worktree.refresh` 再 `ctx.worktree.list`。
4. **`worktree_remove`**：解析目录 → 断言 `edit` 权限 → 调用 `ctx.worktree.remove(..., { force: input.force ?? false })`；错误交由 `removeFailure` 改写 [E: packages/core/src/tool/plugin/opencode.ts:243]、[E: packages/core/src/tool/plugin/opencode.ts:322]。
5. **`models`**：按 `provider` 与分词 `query` 过滤后排序：当前会话自身 provider 优先 → `providerID` 字典序 → `time.released` 降序；浏览模式（`!input.all && terms.length === 0`）按 `(providerID, family)` 只保留与最新发布日期相同的模型（同日兄弟如 free/paid 版本均保留），搜索模式则列出全部匹配。

## 7. 设计动机、边缘情况与陷阱

- **`removeFailure` 屏蔽 git 引导**：Git 自身的报错文案会直接建议加 `--force` 强制删除，易诱导模型擅自丢弃未提交改动；`removeFailure` 将其改写为客观陈述 `"it has modified or untracked files."` [E: packages/core/src/tool/plugin/opencode.ts:322]。
- **`move` 与并发调用**：工具描述提醒模型，当前会话的迁移在下一个安全边界生效，不要在同一段 `execute` 脚本里立即执行依赖新目录的工具。
- **非本地环境精简**：在 workspace 沙箱或无本地文件系统运行时中，依赖宿主目录的 4 个工具（`move`、`worktree_*`）不会注册，也不会注入 system prompt 建议。

## Sources

- `packages/core/src/tool/plugin/opencode.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Worktree 子系统](../../subsystems/execution/worktree.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [模型目录 V2](../../subsystems/model-layer/model-catalog-v2.md)
- [会话控制工具](./session-control.md)
- [权限动作参考](../../reference/permission-actions.md)
- [工具目录](../../reference/tool-catalog.md)
