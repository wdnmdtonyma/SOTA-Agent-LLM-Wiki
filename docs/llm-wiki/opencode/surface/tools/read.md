---
id: tool.read
title: Read 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/read.ts
  - packages/core/src/tool/read-filesystem.ts
symbols: [ReadTool, ReadToolFileSystem]
related: [subsys.tools.v2, subsys.tools.output-bounding, subsys.tools.codemode, execution.file-access-mutation, execution.permissions-v2, execution.machines-environments, session-v2.context-instructions, integrations.skills, ref.tool-catalog, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `read` 是 OpenCode 2.x 的内置文件与目录读取工具，支持分页文本、目录清单、`skill://` 虚拟资源以及图片/PDF/音视频媒体附件，并在成功读取后沿祖先目录自动发现指令文件。

## 能回答的问题

- `read` 工具在直接调用与 `full_codemode` 模式下如何注册和切换描述？
- `read` 的输入/输出 Schema 与分页字节/行数上限是多少，超长单行和负 `offset` 如何处理？
- 读取 `skill://` 虚拟 URI 与普通本地/远端路径时，权限断言顺序有何不同？
- 路径不存在时，`alternatePath`、`reroot`、`missingFolder` 和 `similar` 如何恢复或提示候选路径？
- 读取成功后如何触发 `AGENTS.md` / `CLAUDE.md` 的自动发现，且为何不会拖垮读取结果？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `read`（无 `namespace`） `[E: packages/core/src/tool/plugin/read.ts:18]` |
| Plugin ID | `opencode.tool.read`（导出 `ReadTool.Plugin`，在 `packages/core/src/plugin/internal.ts:255` 装配） `[E: packages/core/src/tool/plugin/read.ts:46]` |
| `codemode` 选项 | `full_codemode.enabled === true` 时为 `{ codemode: { pinned: true, description: description(true), idempotent: true } }`；否则为 `{ codemode: false }` `[E: packages/core/src/tool/plugin/read.ts:61]` |
| `options.permission` | 未显式设置，目录可见性过滤默认复用有效工具名 `read` |
| Agent 门控 | 内置 `build`/`plan` 默认未显式限制 `read`（默认放行）；`explore` 先 `* deny` 再显式放行 `read`，并对 `*.env`、`*.env.*` 为 `ask`、对 `*.env.example` 为 `allow` `[E: packages/core/src/plugin/agent.ts:92]` |

## 2. 用途定位

`ReadTool` 只负责路径分支、权限断言、缺失诊断、指令发现以及模型内容渲染；真正的文件系统分页与媒体探测全部下沉到 `ReadToolFileSystem.read` `[E: packages/core/src/tool/read-filesystem.ts:103]`。两者都经由 `Environment.Files` 抽象读写，因此对本地路径、远端 paired machine 路径与内存 `skill://` 虚拟文件系统共用一套分页与错误模型 `[E: packages/core/src/tool/plugin/read.ts:92]`。

## 3. 输入 Schema 表

`Input` 为 `LocationInput` `[E: packages/core/src/tool/plugin/read.ts:28]`，分页字段复用了 `ReadToolFileSystem.PageInput` `[E: packages/core/src/tool/read-filesystem.ts:60]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `path` | `string` | 是 | — | 可为相对/绝对路径、机器前缀路径或 `skill://<id>/<file>` | 待读取的文件或目录 `[E: packages/core/src/tool/plugin/read.ts:19]` |
| `offset` | `Schema.Int`（可选） | 否 | `1`（缺省或 `0` 时视为第 1 行/项） | 目录不允许负数（抛 `DirectoryOffsetError`）；文件支持负偏移取末尾 | 起始行号或目录项序号（1-based） `[E: packages/core/src/tool/read-filesystem.ts:52]` |
| `limit` | `PositiveInt`（可选） | 否 | `2000` | 上限强制截断为 `MAX_READ_LINES`（`2_000`） | 最多返回的行数或目录项数 `[E: packages/core/src/tool/read-filesystem.ts:177]` |

## 4. 输出 Schema 与大小/截断限制

结构化 `Output` 是 `Schema.Union([TextContent, DirectoryContent, MediaContent])` `[E: packages/core/src/tool/read-filesystem.ts:97]`：

| 分支 | 字段 | 说明 |
|---|---|---|
| `TextContent` | `type: "text"`, `offset: PositiveInt`, `next?: PositiveInt`, `content: string` | 内部 `TextPage` 另带 `lineCount` 与 `oversized`，`toOutput` 会剥离它们以免污染结构化输出 `[E: packages/core/src/tool/read-filesystem.ts:66]` |
| `DirectoryContent` | `type: "directory"`, `next?: PositiveInt`, `entries: string[]` | 排除 `type === "other"`，按目录优先再字典序排列，目录名末尾附分隔符 `[E: packages/core/src/tool/read-filesystem.ts:349]` |
| `MediaContent` | `type: "media"`, `mime: string`, `name?: string`, `uri: string` | `bytes` 仅随内部 `Media` 对象传给 `toModelContent` 生成 `data:` URI，不写入结构化 `output` `[E: packages/core/src/tool/read-filesystem.ts:89]` |

核心常量与限制：

| 常量 | 数值 | 作用 |
|---|---|---|
| `MAX_READ_LINES` | `2_000` | 单页最大行数或目录项数 `[E: packages/core/src/tool/read-filesystem.ts:12]` |
| `MAX_READ_BYTES` | `50 * 1024`（50 KiB） | 单页文本最大字节数 `[E: packages/core/src/tool/read-filesystem.ts:13]` |
| `MAX_MEDIA_INGEST_BYTES` | `20 * 1024 * 1024`（20 MiB） | 媒体文件读取上限，超出抛 `MediaIngestLimitError` `[E: packages/core/src/tool/read-filesystem.ts:14]` |
| `FIRST_CHUNK` | `256 * 1024`（256 KiB） | 首次探测与常规分块读取大小 `[E: packages/core/src/tool/read-filesystem.ts:15]` |
| `MAX_SCAN_CHUNK` | `4 * 1024 * 1024`（4 MiB） | 跳过前序行或扫描超长行时的动态分块上限 `[E: packages/core/src/tool/read-filesystem.ts:16]` |
| `TAIL_LINES` | `100` | `offset` 超出文件总行数时返回的默认尾部行数上限 `[E: packages/core/src/tool/read-filesystem.ts:17]` |
| `EXCERPT_CHARS` | `2_000` | 直接模式下超长单行仅回显前 2,000 个字符摘要 `[E: packages/core/src/tool/read-filesystem.ts:18]` |
| `MEDIA_MIMES` | `image/png`、`image/jpeg`、`image/gif`、`image/webp`、`application/pdf` | 外加 `Mime.audioVideo` 集合均走媒体附件分支 `[E: packages/core/src/tool/read-filesystem.ts:21]` |

文本渲染由 `toModelContent` 负责 `[E: packages/core/src/tool/plugin/read.ts:388]`：

- 普通文本逐行加 `<line>: <content>` 前缀，头行写明 `Read file <path>, lines <start>-<total>`；若 `offset` 越界则回退到文件尾部并附注总行数 `[E: packages/core/src/tool/plugin/read.ts:416]`。
- 当出现单行超过 `MAX_READ_BYTES`（`page.oversized`）时：在 Code Mode（`context.codemode`）下直接返回 `ToolFailure`，因为脚本期望精确原文；在直接模式下返回带 `[line N is ...; only its first 2,000 characters are shown ...]` 提示的截取片段 `[E: packages/core/src/tool/plugin/read.ts:181]`。
- `metadata.truncated` 在非媒体分支且存在 `next` 或 `oversized` 时为 `true`。

## 5. 权限

1. **普通路径**：调用 `access.authorizeRead(input.path, context)`，内部先执行 `authorizeExternal([target], context)` 检查工作区外目录，再断言 `action: "read"`、`resources: [target.resource]`、`save: [always(target)]` 及 `aliases: aliases([target])` `[E: packages/core/src/file-access.ts:432]`。
2. **同目录形近名恢复（`alternatePath`）**：再次调用 `access.authorizeRead(alternate, context, { siblingOf: requested })`，跳过 `external_directory` 重复审批，但仍对恢复后的真实路径执行 `read` 权限断言 `[E: packages/core/src/file-access.ts:451]`。
3. **`skill://` 虚拟路径**：先断言 `action: "skill"`（资源与 `save` 取自 `skills.approval(skill.id)`）`[E: packages/core/src/tool/plugin/read.ts:79]`，再断言 `action: "read"`、`resources: [parsed.uri]`、`save: ["*"]` 且显式传 `{ aliases: {} }` `[E: packages/core/src/tool/plugin/read.ts:85]`。
4. **缺省建议 `reroot`**：在提示“是否想读 `<location>/...`”前，先用 `permission.allows` 检查候选路径是否可读，防止通过报错探测无权文件 `[E: packages/core/src/tool/plugin/read.ts:240]`。

## 6. `execute()` 走读

1. **解析当前工作目录**（`currentWorkingDirectory`）并判断 `Skill.isUri(input.path)`。
2. **`skill://` 分支**：用 `Skill.parseAddress` 解析并确认 `Skill.locate(skill)._tag === "virtual"`；依次通过 `skill` 与 `read` 权限断言；构建内存文件系统 `Environment.makeMemoryDriver()`，仅真正读取请求的那个文件字节（其余条目写空 `Uint8Array` 以支撑目录列表），随后交给 `ReadToolFileSystem.read` 读取 `[E: packages/core/src/tool/plugin/read.ts:111]`。
3. **常规分支**：调用 `access.authorizeRead` 得到 `requested` 并调用 `ReadToolFileSystem.read`。
   - 先读 `FIRST_CHUNK`（256 KiB）；若遇 `Environment.WrongKind` 且为目录，拦截负 `offset` 并调用 `list()`；若非目录则抛 `PathKindError`。
   - 检测 `Mime.detectMedia(first.bytes)`：命中 `MEDIA_MIMES` 或 `Mime.audioVideo` 时校验 20 MiB 上限并读取完整字节返回 `media`。
   - 小于等于 50 KiB 且无 `offset`/`limit` 的文件先检测 NUL 字节后一次性解码，且仅在物理行数 ≤ `MAX_READ_LINES` 且 UTF-8 字节数 ≤ `MAX_READ_BYTES` 时整文件返回；否则进入 `textPage` 流式 checkpoint 分页（仅记录含换行符块的起止行号，定位长行或负偏移时只回读目标块）`[E: packages/core/src/tool/read-filesystem.ts:169]`。
4. **缺失恢复与诊断**：若首读报 `Environment.NotFound`，先调用 `alternatePath` 在同目录内按 `canonical`（NFC 归一化、NBSP/窄空格→普通空格、弯引号→直引号）查找唯一匹配文件；仍失败则调用 `missing()`：本地环境尝试 `reroot`（将 `<parent-of-root>/foo` 重定根到 `<root>/foo`），若父目录缺失则由 `missingFolder` 向上定位最近存在的祖先目录，并由 `similar` 按大小写无关→同 stem 异扩展→包含关系→Levenshtein 距离排序返回最多 3 个建议 `[E: packages/core/src/tool/plugin/read.ts:209]`。
5. **指令发现**：普通路径成功读取后调用 `sessionInstructions.discover(...)`（`skill://` 分支提前返回，不触发发现）按 `InstructionDiscovery.filenames(discovery)` 向上收集 `AGENTS.md`/`CLAUDE.md` 作为持久 synthetic 指令；内部 `catch` 与 `catchDefect` 全吞，确保指令发现失败不影响读取成功 `[E: packages/core/src/tool/plugin/read.ts:164]`。
6. **错误映射**：仅将 `BinaryFileError`、`MediaIngestLimitError`、`PathKindError`、`DirectoryOffsetError` 与 `ToolFailure` 转为模型可读的 `ToolFailure`，其余异常统一包装为 `Unable to read <path>`，不捕获 defect（保留权限拒绝和中断）。

## 7. 设计动机、边界与细节

- **单行超大文件与脚本契约分离**：直接模型可从前 2,000 字符摘要继续用 `offset` 跳过超长行，而 Code Mode 宁可失败也不交付残缺文本，避免脚本误改源文件。
- **跨平台路径规则跟随目标环境**：`alternatePath`、`missingFolder` 和 `missing` 全部使用 `requested.environment.path`，确保服务器在 Linux/macOS 时也能正确拼接远端 Windows 路径；`reroot` 在跨环境时直接返回空数组，防止把远端文本误映射到本地 Location `[E: packages/core/src/tool/plugin/read.ts:230]`。
- **二进制探测只检查已消费字节**：`textPage` 在 `firstNul < consumed` 时才抛 `BinaryFileError` `[E: packages/core/src/tool/read-filesystem.ts:337]`，避免因文件末尾的 NUL 误伤前面的可读文本页。
- **保留尾随换行**：整文件模式保留末尾 `\n`，并用内部 `lineCount` 决定 `toModelContent` 输出多少物理行，避免多渲染一条虚假空行 `[E: packages/core/src/tool/plugin/read.ts:434]`。

## Sources

- `packages/core/src/tool/plugin/read.ts`
- `packages/core/src/tool/read-filesystem.ts`
- `packages/core/src/file-access.ts`
- `packages/core/src/plugin/agent.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [工具输出边界](../../subsystems/tools/output-bounding.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [Machines 与 Environments](../../subsystems/execution/machines-environments.md)
- [上下文与指令发现](../../subsystems/session-v2/context-instructions.md)
- [Skills 子系统](../../subsystems/integrations/skills.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
