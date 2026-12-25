---
id: surface.tools.read
title: read 文件读取工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/core/tools/renderers/read.ts
  - packages/coding-agent/src/core/tools/path-utils.ts
  - packages/coding-agent/src/core/tools/truncate.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/extensions/wrapper.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/tools/render-utils.ts
  - packages/coding-agent/src/utils/mime.ts
  - packages/coding-agent/src/utils/image-process.ts
  - packages/coding-agent/src/utils/paths.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/agent-loop.ts
  - packages/agent/src/types.ts
symbols:
  - createReadTool
  - createReadToolDefinition
  - ReadToolInput
  - ReadToolOutput
  - ReadOperations
related:
  - subsys.coding-agent.path-resolution
  - subsys.coding-agent.output-truncation
  - ref.tools-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `read` 是 pi-coding-agent 暴露给模型的文件读取工具: 给定 path, 先通过 `findFile(readCandidates(...))` 定位文件（保留前导 `@` 与 Unicode 空格）, 对常规文本范围流式读取并按 2000 行 / 50KB 截断, 对图片返回带文件名的 text note 与 `ImageContent`, 同时输出 `structuredContent`。

## 能回答的问题

- `read` 的 wire name、工厂函数、输入 schema 与 `outputSchema` 是什么?
- `offset` / `limit` 怎样配合流式读取 (`createReadStream` / `selectLinesFromStream`) 与整文件回退?
- 文本输出的 2000 行 / 50KB 截断在哪里实现, `ReadToolDetails` 有哪些字段?
- 图片文件如何识别、命名、缩放, 当前模型不支持 vision 时如何记录 `imageUnsupportedByModel`?
- `read` 如何保留前导 `@` 和 Unicode 空格, 以及何时回退 macOS 变体?
- `ReadOperations` 如何替换为远程读取后端?

## 1 Identity

`read` 的模型可见工具名和 UI label 都是 `"read"`, 由 `createReadToolDefinition(cwd, options)` 生成 `ToolDefinition`, 再由 `createReadTool(cwd, options)` 经 `wrapToolDefinition(...)` 转为 `TypeBoxAgentTool<typeof readSchema>` [E: packages/coding-agent/src/core/tools/read.ts:232] [E: packages/coding-agent/src/core/tools/read.ts:240] [E: packages/coding-agent/src/core/tools/read.ts:241] [E: packages/coding-agent/src/core/tools/read.ts:371] [E: packages/coding-agent/src/core/tools/read.ts:372]。`ReadToolInput` 是 `readSchema` 的 `Static` 类型, `ReadToolOutput` 是 `readOutputSchema` 的 `Static` 类型 [E: packages/coding-agent/src/core/tools/read.ts:14] [E: packages/coding-agent/src/core/tools/read.ts:25] [E: packages/coding-agent/src/core/tools/read.ts:33] [E: packages/coding-agent/src/core/tools/read.ts:38]。

在 `packages/coding-agent/src/core/tools/index.ts` 中, `ToolName` 与 `allToolNames` 都包含 `"read"`, `createAllToolDefinitions()` 绑定 `createReadToolDefinition(cwd, options?.read)` [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:97] [E: packages/coding-agent/src/core/tools/index.ts:182] [E: packages/coding-agent/src/core/tools/index.ts:184]。

## 2 用途定位

`read` 的 description 说明支持文本文件与 jpg/png/gif/webp/bmp 图片, 文本在 2000 行或 50KB 先到者处截断, 大文件用 `offset` / `limit` 续读 [E: packages/coding-agent/src/core/tools/read.ts:242]。`promptSnippet` 为 `"Read file contents"`, guideline 提示优先用 `read` 而非 `cat` 或 `sed` [E: packages/coding-agent/src/core/tools/read.ts:20] [E: packages/coding-agent/src/core/tools/read.ts:21] [E: packages/coding-agent/src/core/tools/read.ts:22]。

路径查找现已改为 `findFile(readCandidates(path, ctx?.cwd || cwd), (c) => ops.access(c), options?.operations ? "custom" : "local", signal)`: 保留前导 `@`（如 `@types/global.d.ts`）和 Unicode 空格（如 `会議　メモ.md`）, 先试原拼写, 仅在路径不存在时依次试 macOS 变体、ASCII 空格版本及其变体 [E: packages/coding-agent/src/core/tools/read.ts:271] [E: packages/coding-agent/src/core/tools/read.ts:272] [E: packages/coding-agent/src/core/tools/path-utils.ts:42] [E: packages/coding-agent/src/core/tools/path-utils.ts:205]。完整策略见 [subsys.coding-agent.path-resolution](../../subsystems/coding-agent/path-resolution.md)。

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---:|---|---|---|
| `path` | `string` | 是 | 无 | TypeBox string; 保留前导 `@` 与 Unicode 空格 | 要读取的文件路径（相对 cwd 或绝对路径, 亦支持 `file://` URL） [E: packages/coding-agent/src/core/tools/read.ts:15]。 |
| `offset` | `number` | 否 | 第 1 行起 | 1-indexed 转 0-indexed, `offset ? Math.max(0, offset - 1) : 0` | 起始行号; 超过 `totalFileLines` 时抛 `Offset ... is beyond end of file` [E: packages/coding-agent/src/core/tools/read.ts:16] [E: packages/coding-agent/src/core/tools/read.ts:308] [E: packages/coding-agent/src/core/tools/read.ts:321]。 |
| `limit` | `number` | 否 | 无 | 常规非负整数走流式读取; 小数或负数回退整文件切片 | 最大读取行数; 若提前停止但文件仍有后续内容, 文本末尾追加剩余行数与下次 `offset` [E: packages/coding-agent/src/core/tools/read.ts:17] [E: packages/coding-agent/src/core/tools/read.ts:125] [E: packages/coding-agent/src/core/tools/read.ts:344] [E: packages/coding-agent/src/core/tools/read.ts:348]。 |

## 4 输出 & 截断 & `structuredContent`

文本读取在 `ops.createReadStream` 存在且 `isStreamableRange(offset, limit)` 为真时走 `selectLinesFromStream()`, 仅在内存保留 `truncateHead()` 可展示的行（及越界判断所需的一行）, 避免超大文件撑爆内存; 否则回退 `selectLinesFromBuffer(await ops.readFile(absolutePath), ...)` [E: packages/coding-agent/src/core/tools/read.ts:125] [E: packages/coding-agent/src/core/tools/read.ts:133] [E: packages/coding-agent/src/core/tools/read.ts:145] [E: packages/coding-agent/src/core/tools/read.ts:181] [E: packages/coding-agent/src/core/tools/read.ts:311] [E: packages/coding-agent/src/core/tools/read.ts:318]。

默认上限来自 `truncate.ts`（2000 行 / 50KB） [E: packages/coding-agent/src/core/tools/truncate.ts:11] [E: packages/coding-agent/src/core/tools/truncate.ts:12]。`ReadToolDetails` 含两个可选字段: `truncation?: TruncationResult` 与 `imageUnsupportedByModel?: string`（图片读取时若当前模型无 `"image"` input 则记录模型 ID, 供 UI 提示, 实际占位符由 `pi-ai` 按请求生成） [E: packages/coding-agent/src/core/tools/read.ts:40] [E: packages/coding-agent/src/core/tools/read.ts:41] [E: packages/coding-agent/src/core/tools/read.ts:46] [E: packages/coding-agent/src/core/tools/read.ts:302] [E: packages/coding-agent/src/core/tools/read.ts:303]。

首行超字节上限时输出 `sed -n '<line>p' <spelling> | head -c 51200` 提示（使用实际命中的 `lookup.candidate.spelling`）并置 `details = { truncation }`; 常规截断时按 `truncatedBy === "lines"` 或字节上限追加 continuation 提示 [E: packages/coding-agent/src/core/tools/read.ts:328] [E: packages/coding-agent/src/core/tools/read.ts:331] [E: packages/coding-agent/src/core/tools/read.ts:332] [E: packages/coding-agent/src/core/tools/read.ts:338] [E: packages/coding-agent/src/core/tools/read.ts:341] [E: packages/coding-agent/src/core/tools/read.ts:343]。

`outputSchema` 是 `readOutputSchema`: 文本（及处理失败的图片）返回 `string`, 成功图片返回 `{ type: "image", data, mimeType, note }`, 由 `toReadOutput()` 写入 `structuredContent`, 供 `codemode` 等 programmatic 调用方直接传给 `image()` [E: packages/coding-agent/src/core/tools/read.ts:33] [E: packages/coding-agent/src/core/tools/read.ts:35] [E: packages/coding-agent/src/core/tools/read.ts:107] [E: packages/coding-agent/src/core/tools/read.ts:246] [E: packages/coding-agent/src/core/tools/read.ts:365]。

TUI 渲染层: 未 expanded 且非 error 时仅显示可能的 `imageUnsupportedByModel` 警告; expanded 显示全部渲染行, 非 expanded 错误最多显示 10 行并附截断警告 [E: packages/coding-agent/src/core/tools/renderers/read.ts:109] [E: packages/coding-agent/src/core/tools/renderers/read.ts:118] [E: packages/coding-agent/src/core/tools/renderers/read.ts:122] [E: packages/coding-agent/src/core/tools/renderers/read.ts:131] [E: packages/coding-agent/src/core/tools/renderers/read.ts:140]。`formatReadLineRange()` 在 `offset == null && limit == null` 时返回空串（strict schema 下省略的可选字段常为 `null`） [E: packages/coding-agent/src/core/tools/render-utils.ts:33] [E: packages/coding-agent/src/core/tools/render-utils.ts:35]。

## 5 执行模式 executionMode

`createReadToolDefinition()` 设置 `constrainedSampling: { type: "json_schema", strict: "prefer" }`, 未声明 `executionMode` [E: packages/coding-agent/src/core/tools/read.ts:247]。`wrapToolDefinition()` 原样转发 `executionMode` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39]。agent-core `Agent` 默认 `toolExecution` 为 `"parallel"`, 仅在全局或批次中任一工具显式 `"sequential"` 时串行 [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。因此 `read` 默认可并行执行 [I]。

## 6 注册与装配

`tools/index.ts` 将 `read` 纳入 `createToolDefinition`、`createTool`、coding preset、read-only preset 与 `createAllToolDefinitions` / `createAllTools` [E: packages/coding-agent/src/core/tools/index.ts:120] [E: packages/coding-agent/src/core/tools/index.ts:143] [E: packages/coding-agent/src/core/tools/index.ts:166] [E: packages/coding-agent/src/core/tools/index.ts:175] [E: packages/coding-agent/src/core/tools/index.ts:184] [E: packages/coding-agent/src/core/tools/index.ts:197] [E: packages/coding-agent/src/core/tools/index.ts:206] [E: packages/coding-agent/src/core/tools/index.ts:215]。

`AgentSession._buildRuntime()` 读取 `getImageAutoResize()`（默认 true）并传入 `createAllToolDefinitions(this._cwd, { read: { autoResizeImages }, bash: ... })`, 默认 active set 包含 `"read"` [E: packages/coding-agent/src/core/agent-session.ts:3891] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3902] [E: packages/coding-agent/src/core/agent-session.ts:3932] [E: packages/coding-agent/src/core/settings-manager.ts:1332]。

## 7 execute() 走读

1. 注册 abort listener, 提前或中途 abort 均 reject `Operation aborted` [E: packages/coding-agent/src/core/tools/read.ts:257] [E: packages/coding-agent/src/core/tools/read.ts:262] [E: packages/coding-agent/src/core/tools/read.ts:266]。
2. 调用 `findFile(readCandidates(path, ctx?.cwd || cwd), (c) => ops.access(c), options?.operations ? "custom" : "local", signal)` 定位文件并校验可读性; 自定义 `operations.access` 需对不存在路径 reject 带 `code: "ENOENT"` 的错误才会尝试其它拼写 [E: packages/coding-agent/src/core/tools/read.ts:60] [E: packages/coding-agent/src/core/tools/read.ts:271] [E: packages/coding-agent/src/core/tools/read.ts:278]。
3. `ops.detectImageMimeType` 判定图片还是文本 [E: packages/coding-agent/src/core/tools/read.ts:280]。
4. 图片分支读取 Buffer 并调用 `processImage(buffer, mimeType, { autoResizeImages, resizeOptions: ctx?.model?.inputLimits?.images?.resize ?? fallbackResizeOptions })`; text note 现包含命中的文件名 `Read image file ${shown} [${mimeType}]`, 让模型在多张图读入后仍能区分来源 [E: packages/coding-agent/src/core/tools/read.ts:285] [E: packages/coding-agent/src/core/tools/read.ts:286] [E: packages/coding-agent/src/core/tools/read.ts:288] [E: packages/coding-agent/src/core/tools/read.ts:291] [E: packages/coding-agent/src/core/tools/read.ts:293] [E: packages/coding-agent/src/core/tools/read.ts:296]。
5. 文本分支在支持时流式读取 `ops.createReadStream(absolutePath, { signal })`, 否则用 `ops.readFile()`; 最后经 `.then((result) => ({ ...result, structuredContent: toReadOutput(result.content) }))` 附带结构化输出 [E: packages/coding-agent/src/core/tools/read.ts:68] [E: packages/coding-agent/src/core/tools/read.ts:311] [E: packages/coding-agent/src/core/tools/read.ts:318] [E: packages/coding-agent/src/core/tools/read.ts:365]。

默认 `defaultReadOperations` 包含 `readFile: fsReadFile`、`createReadStream: readLocalFileChunks`（常规文件按打开时的 `stats.size` 读取, `/proc` 等 size 0 文件读到 EOF, 且不把 signal 直接传给 `handle.createReadStream` 以避开 `#11956` 崩溃）、`access: fsAccess(R_OK)` 和 `detectImageMimeType: detectSupportedImageMimeTypeFromFile` [E: packages/coding-agent/src/core/tools/read.ts:71] [E: packages/coding-agent/src/core/tools/read.ts:73] [E: packages/coding-agent/src/core/tools/read.ts:84] [E: packages/coding-agent/src/core/tools/read.ts:88] [E: packages/coding-agent/src/core/tools/read.ts:91]。

## 8 设计动机与 edge

- 路径拼写: 前导 `@` 和 Unicode 空格（如 U+3000）不再被粗暴改写, 本地先 `lstat` 确保已有目录/只读文件/悬空链接按原拼写胜出并准确报错 [E: packages/coding-agent/src/core/tools/path-utils.ts:170] [E: packages/coding-agent/src/core/tools/path-utils.ts:205]。
- 图片 MIME: `detectSupportedImageMimeTypeFromFile()` 读取文件头魔数, GIF 要求完整 `GIF87a` / `GIF89a` 六字节签名 [E: packages/coding-agent/src/utils/mime.ts:13] [E: packages/coding-agent/src/utils/mime.ts:25] [E: packages/coding-agent/src/utils/mime.ts:110]。`processImage()` 支持转码（如 BMP→PNG 并附提示）与 `resizeImage()` 自动缩放 [E: packages/coding-agent/src/utils/image-process.ts:69] [E: packages/coding-agent/src/utils/image-process.ts:72] [E: packages/coding-agent/src/utils/image-process.ts:87]。
- UI compact: 折叠态下 `SKILL.md` 显示 `[skill] <dir>`, Pi 自身 `README.md`/`docs/*`/`examples/*` 显示 `read docs <label>`, `AGENTS.md`/`CLAUDE.md` 显示 `read resource <path>` [E: packages/coding-agent/src/core/tools/renderers/read.ts:64] [E: packages/coding-agent/src/core/tools/renderers/read.ts:73] [E: packages/coding-agent/src/core/tools/renderers/read.ts:86] [E: packages/coding-agent/src/core/tools/renderers/read.ts:94]。
- 全局 `images.blockImages` 边界: `read` 仍生成 image block, 真正屏蔽发生在 SDK `convertToLlmWithBlockImages()` 转换层 [E: packages/coding-agent/src/core/sdk.ts:288] [E: packages/coding-agent/src/core/settings-manager.ts:1345]。

## Sources

- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/core/tools/renderers/read.ts
- packages/coding-agent/src/core/tools/path-utils.ts
- packages/coding-agent/src/core/tools/truncate.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/extensions/wrapper.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/tools/render-utils.ts
- packages/coding-agent/src/utils/mime.ts
- packages/coding-agent/src/utils/image-process.ts
- packages/coding-agent/src/utils/paths.ts
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/agent/src/types.ts

## 相关

- [subsys.coding-agent.path-resolution](../../subsystems/coding-agent/path-resolution.md)
- [subsys.coding-agent.output-truncation](../../subsystems/coding-agent/output-truncation.md)
- [ref.tools-catalog](../../reference/tools-catalog.md)
