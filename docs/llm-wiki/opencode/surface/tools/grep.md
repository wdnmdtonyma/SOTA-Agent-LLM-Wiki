---
id: tool.grep
title: Grep 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/grep.ts
  - packages/core/src/tool/search.ts
symbols: [GrepTool, ToolSearch]
related: [subsys.tools.v2, subsys.tools.output-bounding, subsys.tools.codemode, tool.glob, execution.file-access-mutation, execution.permissions-v2, persistence.filesystem-search, ref.tool-catalog, ref.permission-actions, ref.config-keys]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `grep` 是 OpenCode 2.x 基于 `ripgrep` 的文件内容搜索工具，支持正则与字面量匹配、文件与目录双目标、动态字节预算截断，并在 `full_codemode` 开启时被隐藏。

## 能回答的问题

- `grep` 如何支持正则与字面量（`literal`）以及单文件搜索？
- `grep` 的行数上限、单行字符预览上限、子匹配上限和总字节预算分别是多少？
- `grep` 与 `config` 中的 `tool_output.max_bytes` 如何联动？
- `grep` 的权限资源和错误映射规则是什么？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `grep`（无 `namespace`） `[E: packages/core/src/tool/plugin/grep.ts:17]` |
| Plugin ID | `opencode.tool.grep`（导出 `GrepTool.Plugin`，在 `packages/core/src/plugin/internal.ts:247` 装配） `[E: packages/core/src/tool/plugin/grep.ts:83]` |
| `codemode` 选项 | `{ codemode: false }`（始终不进入 Code Mode） `[E: packages/core/src/tool/plugin/grep.ts:95]` |
| `options.permission` | 未显式设置，默认复用有效工具名 `grep` |
| 模型门控 | `full_codemode` 开启时，`modelTools()` 将 `glob` 与 `grep` 加入 `hidden` `[E: packages/core/src/tool/model-policy.ts:3]` |

## 2. 用途定位

`GrepTool` 与 [Glob 工具](./glob.md) 共用 `ToolSearch` 的可用性检查、路径类型探测和 30 秒超时/截断包装 `[E: packages/core/src/tool/search.ts:22]`，底层委托 `Ripgrep.Service.grep` 执行内容检索，并负责把匹配结果按文件分组并按字节预算裁剪。

## 3. 输入 Schema 表

`GrepTool.Input` `[E: packages/core/src/tool/plugin/grep.ts:19]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `pattern` | `string` | 是 | — | `minLength(1)`（空模式报错） | 正则表达式或字面量文本 |
| `path` | `RelativePath`（可选） | 否 | `"."` | 支持文件或目录 | 搜索范围 |
| `include` | `string`（可选） | 否 | — | 非法 glob 抛 `InvalidGlobError` | 过滤文件名的 glob（如 `*.{ts,tsx}`） |
| `literal` | `boolean`（可选） | 否 | `false` | — | 为 `true` 时按精确字面量匹配（不解析 `\|` 等正则符） |
| `caseSensitive` | `boolean`（可选） | 否 | `true` | — | 是否区分大小写 |
| `limit` | `PositiveInt`（可选） | 否 | `100` | `FileSystem.DEFAULT_SEARCH_LIMIT` | 最多返回的匹配行数 |

## 4. 输出 Schema 与大小/截断限制

- `Output`: `Schema.Array(FileSystem.Match)` `[E: packages/core/src/tool/plugin/grep.ts:43]`，每项含 `entry`（`{ path: RelativePath, type }`）、`line`、`offset`、`text` 与 `submatches: [{ text, start, end }]` `[E: packages/schema/src/filesystem.ts:31]`。
- 模型可见 `content`（`render`）按绝对文件路径分组，每条渲染为 `  Line <line>[ (N[+] matches, showing the first)]: <text>`；无结果返回 `"No matches found"`，有结果开头为 `Found <N> matches`。
- 截断与上限：
  - **条数与超时**：`ToolSearch.bounded` 多取 1 条判定截断，超时 `30_000` ms `[E: packages/core/src/filesystem.ts:69]`。
  - **单行预览与子匹配**：`Ripgrep.MAX_LINE_CHARS = 2_000`、`Ripgrep.MAX_SUBMATCHES = 100`；当某行被截短且包含 ≥ 2 个子匹配时，附加 `(N matches, showing the first)` 或 `(100+ matches, showing the first)` 注释 `[E: packages/core/src/ripgrep.ts:21]`。
  - **总字节预算**：取 `Config.latest(yield* config.entries(), "tool_output")?.max_bytes`，缺省为 `ToolOutput.MAX_BYTES`（`50 * 1024` = 50 KiB），先为截断提示预留空间，按完整匹配条累加直到超出预算 `[E: packages/core/src/tool-output.ts:15]`。
- `metadata`: `{ matches: matches.length, truncated }`（其中 `truncated` 为条数截断或字节预算截断任一成立）。

## 5. 权限

1. `access.authorizeExternal([target], context)` 检查搜索路径是否越出当前工作区。
2. `permission.assert({ action: "grep", resources: [input.pattern], save: ["*"], metadata: { root: ".", path: input.path, include: input.include, literal: input.literal, caseSensitive: input.caseSensitive, limit: input.limit }, ...Permission.invocation(context) })` `[E: packages/core/src/tool/plugin/grep.ts:106]`。

## 6. `execute()` 走读

1. `access.resolve({ path: input.path ?? "." })` 解析目标（不限定 `kind`，兼容单文件和目录）。
2. `ToolSearch.available(target.environment)` 检查 `environment.rg`。
3. 执行外目录审批和 `grep` 权限断言。
4. `ToolSearch.pathType` 获取实际类型：目录时 `cwd = root` 且 `file = undefined`；文件时 `cwd = path.dirname(root)` 且 `file = path.basename(root)`。
5. `ToolSearch.bounded` 调用 `ripgrep.grep`，再把匹配文件路径归一为相对 `location.directory` 的 `RelativePath`，并读取当前 `tool_output.max_bytes` 配置。
6. `render` 将路径还原为绝对路径并按字节预算生成 `content` 与 `metadata.truncated`。
7. 错误映射：`InvalidGlobError` → `Invalid glob in include ...`、`InvalidPatternError` → `Invalid regex pattern: ...`，其余非 `ToolFailure` 统一包装为 `Unable to grep for <pattern>`。

## 7. 设计动机、边界与细节

- **长行窗口化与隐蔽匹配提示**：`ripgrep` 对超长行以首个匹配为中心截取窗口，因此 `note()` 特意提醒模型“该行仍有其他匹配未显示”，避免模型漏改同一行的多处命中。
- **独立字节预算保护**：在 `render` 内提前按 `tool_output.max_bytes` 做整条匹配裁剪并保留提示文本，确保截断不会把单条结果拦腰劈成半行，也不丢失截断提示。

## Sources

- `packages/core/src/tool/plugin/grep.ts`
- `packages/core/src/tool/search.ts`
- `packages/core/src/filesystem.ts`
- `packages/core/src/ripgrep.ts`
- `packages/core/src/tool-output.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/schema/src/filesystem.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [工具输出边界](../../subsystems/tools/output-bounding.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [Glob 工具](./glob.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [文件系统搜索](../../subsystems/persistence/filesystem-search.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
- [配置键参考](../../reference/config-keys.md)
