---
id: tool.glob
title: Glob 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/glob.ts
  - packages/core/src/tool/search.ts
symbols: [GlobTool, ToolSearch]
related: [subsys.tools.v2, subsys.tools.codemode, tool.grep, execution.file-access-mutation, execution.permissions-v2, persistence.filesystem-search, ref.tool-catalog, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `glob` 是 OpenCode 2.x 基于 `ripgrep` 的文件路径匹配工具，默认禁用 Code Mode 并在 `full_codemode` 开启时由 `modelTools` 隐藏。

## 能回答的问题

- `glob` 的输入参数、默认限制和超时时间是多少？
- 为什么 `glob` 在 `full_codemode` 下被隐藏？
- `glob` 的结构化 `output` 路径与模型可见 `content` 路径有何差异？
- 权限校验如何同时覆盖搜索目录（`external_directory`）和匹配模式（`glob`）？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `glob`（无 `namespace`） `[E: packages/core/src/tool/plugin/glob.ts:16]` |
| Plugin ID | `opencode.tool.glob`（导出 `GlobTool.Plugin`，在 `packages/core/src/plugin/internal.ts:246` 装配） `[E: packages/core/src/tool/plugin/glob.ts:47]` |
| `codemode` 选项 | `{ codemode: false }`（始终不进入 Code Mode） `[E: packages/core/src/tool/plugin/glob.ts:58]` |
| `options.permission` | 未显式设置，默认复用有效工具名 `glob` |
| 模型门控 | `full_codemode` 开启时，`modelTools()` 将 `glob` 与 `grep` 加入 `hidden`（脚本改通过 `shell` 搜索） `[E: packages/core/src/tool/model-policy.ts:3]` |

## 2. 用途定位

`GlobTool` 复用 `ToolSearch` 辅助模块进行环境可用性检查、目录存在性校验与带超时的 `limit + 1` 截断探测 `[E: packages/core/src/tool/search.ts:22]`，底层委托 `Ripgrep.Service.glob` 执行匹配。

## 3. 输入 Schema 表

`GlobTool.Input` `[E: packages/core/src/tool/plugin/glob.ts:18]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `pattern` | `string` | 是 | — | 非法 glob 会抛 `Ripgrep.InvalidGlobError` | 待匹配的 glob 模式（如 `**/*.ts`） |
| `path` | `RelativePath`（可选） | 否 | `"."` | 目标必须为目录 | 搜索根目录 |
| `hidden` | `boolean`（可选） | 否 | `false` | — | 是否包含隐藏文件与目录 |
| `limit` | `PositiveInt`（可选） | 否 | `100` | `FileSystem.DEFAULT_SEARCH_LIMIT` | 最多返回的匹配路径数 |

## 4. 输出 Schema 与大小/截断限制

- `Output`: `Schema.Array(FileSystem.Entry)` `[E: packages/core/src/tool/plugin/glob.ts:31]`，每项含 `{ path: RelativePath, type: "file" | "directory" }`（相对 `location.directory`） `[E: packages/schema/src/filesystem.ts:18]`。
- 模型可见 `content`（`toModelContent`）将每条路径 `path.resolve(location.directory, entry.path)` 转回绝对路径按行输出；空结果为 `"No files found"`；截断时追加 `(Results are truncated: showing first <N> results. Consider using a more specific path or pattern.)` `[E: packages/core/src/tool/plugin/glob.ts:35]`。
- `metadata`: `{ count: entries.length, truncated }`。
- 超时限制：`ToolSearch.bounded` 对 `limit + 1` 次结果施加 `FileSystem.DEFAULT_SEARCH_TIMEOUT_MS`（`30_000` ms），超时转 `ToolFailure` `[E: packages/core/src/filesystem.ts:69]`。

## 5. 权限

1. `access.authorizeExternal([target], context)` 检查搜索根目录是否越界。
2. `permission.assert({ action: "glob", resources: [input.pattern], save: ["*"], metadata: { root: searchPath, path: input.path, hidden: input.hidden, limit: input.limit }, ...Permission.invocation(context) })` `[E: packages/core/src/tool/plugin/glob.ts:69]`。

## 6. `execute()` 走读

1. `access.resolve({ path: input.path ?? ".", kind: "directory" })` 解析目录目标。
2. `ToolSearch.available(target.environment)` 检查 `environment.rg` 是否存在，缺失则直接返回 `ToolFailure`（不支持搜索的环境） `[E: packages/core/src/tool/search.ts:9]`。
3. 执行外目录审批和 `glob` 权限断言。
4. `ToolSearch.pathType` 跟随符号链接确认目标存在且为 `"directory"`，否则报错 `[E: packages/core/src/tool/search.ts:14]`。
5. `ToolSearch.bounded(limit, (n) => ripgrep.glob({ environment, cwd: root, pattern, hidden, limit: n }))` 多取 1 条以判定 `truncated`，无须二次搜索。
6. 把结果归一化为相对 `location.directory` 的 `FileSystem.Entry` 存入 `output`，并渲染绝对路径文本作为 `content`。
7. `Ripgrep.InvalidGlobError` 被映射为 `Invalid glob in pattern <message>`；其余错误经 `toolFailure` 包装。

## 7. 设计动机、边界与细节

- **结构化相对路径 vs 模型绝对路径**：`output` 保持 `RelativePath` 契约，而 `content` 展开为绝对路径，便于模型在后续 `read`/`edit` 中直接复用。
- **`limit + 1` 截断探测**：通过请求多 1 条记录精确判断是否存在更多结果，避免误报截断或浪费额外进程启动。

## Sources

- `packages/core/src/tool/plugin/glob.ts`
- `packages/core/src/tool/search.ts`
- `packages/core/src/filesystem.ts`
- `packages/schema/src/filesystem.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [Grep 工具](./grep.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [文件系统搜索](../../subsystems/persistence/filesystem-search.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
