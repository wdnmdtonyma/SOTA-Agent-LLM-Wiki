---
id: subsys.tools.output-bounding
title: 工具输出截断与文件留存（ToolOutput）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/tool-output.ts
  - packages/core/src/file-retention.ts
  - packages/core/src/session/runner/step.ts
  - packages/core/src/codemode/job.ts
symbols:
  - ToolOutput.Service
  - ToolOutput.MAX_LINES
  - ToolOutput.MAX_BYTES
  - ToolOutput.RETENTION
  - ToolOutput.DIRECTORY
  - ToolOutput.textOf
  - ToolOutput.truncateText
  - ToolOutput.keepEnds
  - ToolOutput.cutNote
  - ToolOutput.splitCharacter
  - ToolOutput.newlinesIn
  - FileRetention.cleanup
related:
  - subsys.tools.v2
  - subsys.tools.codemode
  - tool.bash
  - tool.grep
  - tool.mcp-tools
  - spine.trace-tool-call
  - execution.background
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `ToolOutput.Service`（`packages/core/src/tool-output.ts`）在 Session runner 和 Code Mode 后台作业边界对模型可见文本应用统一的行数/字节上限（默认 2,000 行 / 50 KiB），采用头尾保留、中间省略并把完整输出写入 `<global.data>/tool-output/`（保留 7 天）的策略。

## 能回答的问题

- `ToolOutput.Service` 的默认行数、字节数、目录位置与留存时长分别是多少？配置如何热更新？
- 截断发生时，头尾字节/行切分与 UTF-8 多字节字符对齐算法如何工作？
- 完整输出落盘失败时，实际实现会失败中断还是降级放行？这与 `specs/v2/tools.md` 有何差异？
- 哪些消费者调用 `ToolOutput`（Session step、Code Mode job、MCP、`grep`、`shell`）？各自的幂等语义是什么？
- 清理任务 `ToolOutputCleanup` 如何避免空目录时持续唤醒定时器？

## 职责边界

- **ToolOutput 拥有**：全局可配置的行/字节阈值状态、文本拼接与头尾截断（`truncate` / `truncateText`）、非文本附件落盘（`save`）、`<global.data>/tool-output/tool_<id>` 留存与按 `mtime` 过期的后台清理 [E: packages/core/src/tool-output.ts:14-46] [E: packages/core/src/tool-output.ts:151-182]。
- **ToolOutput 不拥有**：工具执行期自身的数据采集上限（如 Shell 进程实时缓冲或 `grep` 自身按 `ToolOutput.MAX_BYTES` 限制渲染），也不负责图片缩放/格式归一化（该逻辑在 `Tool.Service` 的 `normalizeImages` 中完成）[E: packages/core/src/tool/AGENTS.md:59-61] [E: packages/core/src/tool.ts:205-238]。
- **文件留存通用 helper**：`FileRetention.cleanup` 按 `Date.now() - Duration.toMillis(retention)` 以并发度 `8` 扫描并删除 `mtime` 早于截止时间的文件；无法 `stat` 或缺少 `mtime` 的文件一律跳过不删 [E: packages/core/src/file-retention.ts:6-21]。

## 关键常量与数据模型

| 常量 / 类型 | 值 / 定义 | 说明 |
|---|---|---|
| `MAX_LINES` | `2_000` | 默认最大行数（不计末尾换行符后的空行）[E: packages/core/src/tool-output.ts:14] [E: packages/core/src/tool-output.ts:203-209] |
| `MAX_BYTES` | `50 * 1024`（50 KiB） | 默认最大 UTF-8 字节数 [E: packages/core/src/tool-output.ts:15] |
| `RETENTION` | `Duration.days(7)` | 留存文件过期时长 [E: packages/core/src/tool-output.ts:16] |
| `DIRECTORY` | `"tool-output"` | 位于 `global.data` 下的子目录 [E: packages/core/src/tool-output.ts:17] [E: packages/core/src/tool-output.ts:82] |
| `fileName()` | `"tool_" + Identifier.create(false, timestamp)` | 清理匹配正则 `/^tool_[0-9a-f]{12}/` [E: packages/core/src/tool-output.ts:19] [E: packages/core/src/tool-output.ts:53] |
| `Editor.configure` | `(limits: Partial<{ maxLines, maxBytes }>) => void` | 通过 `State.create` 支持配置插件覆盖阈值 [E: packages/core/src/tool-output.ts:28-29] [E: packages/core/src/tool-output.ts:83-87] |

服务拆分为两个节点：`cleanupNode` 是 `makeGlobalNode`（全进程唯一清理调度器），`node` 是 `makeLocationNode`（各 Location 拥有独立的阈值 `State`，但共享全局 `Cleanup` 唤醒队列）[E: packages/core/src/tool-output.ts:188-200]。

## 控制流

### 1. `truncate(result)` 流程

1. **幂等短路**：若 `result.metadata?.truncated !== undefined`，直接原样返回，避免二次截断生产者（如 Shell）已经截断过的结果 [E: packages/core/src/tool-output.ts:110]。
2. **仅拼接文本 part**：遍历 `result.content`，仅合并 `type === "text"` 的项（若前一段不以 `\n` 结尾则插入 `\n`）；文件/媒体 part 保持原位不动 [E: packages/core/src/tool-output.ts:113-121] [E: packages/core/src/tool-output.ts:134-142]。
3. **未超限路径**：若 `countLines(text) <= limits.maxLines` 且 `Buffer.byteLength(text, "utf-8") <= limits.maxBytes`，返回原结果并在 `metadata` 补写 `truncated: false` [E: packages/core/src/tool-output.ts:122-125]。
4. **落盘完整文本**：写入 `<global.data>/tool-output/tool_<id>` 并触发 `sweeper.wake()`；若写入失败，仅记录 `Effect.logWarning` 并把系统首行错误消息拼进提示文案（`full output could not be saved: ${failure}`），**不会**让工具调用失败 [E: packages/core/src/tool-output.ts:92-107] [E: packages/core/src/tool-output.ts:126]。
5. **头尾保留切分**：调用 `keepEnds(bytes, bytes, 0, bytes.length, limits.maxBytes, limits.maxLines)`，分别向开头与末尾分配 `Math.ceil(maxBytes / 2)` 与 `Math.floor(maxBytes / 2)` 字节（以及对应 `Math.ceil(maxLines / 2)` / `Math.floor(maxLines / 2)` 行）[E: packages/core/src/tool-output.ts:236-261]。
6. **边界对齐与省略标记**：
   - `startEnd` / `snapStart` 优先停在换行边界；若会丢弃超过一半头部预算，则退回 `\r\n` 之前或调用 `splitCharacter` 回退到完整 UTF-8 字符边界 [E: packages/core/src/tool-output.ts:287-309]。
   - `endStart` / `snapEnd` 对称处理尾部，避开截断多字节 UTF-8 序列 [E: packages/core/src/tool-output.ts:313-334]。
   - `cutNote` 生成 `[lines X-Y of Z cut (N KB); full output saved to <path>]`（行内切断时带 `part of `，无行数时只显示字节数）[E: packages/core/src/tool-output.ts:267-276]。
7. **内容回写**：所有文本 part 合并进首个文本 part 所在位置（无文本 part 时追加到末尾），并在 `metadata` 写入 `truncated: true` 及（仅落盘成功时）`outputPath` [E: packages/core/src/tool-output.ts:134-148]。

### 2. 调用方集成点

- **Session runner (`SessionStep.attempt`)**：每个工具调用 fiber 在 `executeTool` 返回后立刻经 `Effect.flatMap(toolOutput.truncate)` 截断；错误分支在 `catchTag("Tool.Error")` 中对 `toSessionError(error).message` 调用 `ToolOutput.truncateText` [E: packages/core/src/session/runner/step.ts:161-172]。
- **Code Mode 后台作业 (`CodeModeJob`)**：`finish()` 在单一文本 part 且未截断时复用 `output.truncate` 以避免重复落盘；否则对合并文本或错误 cause 调用 `ToolOutput.truncateText`，同时通过 `output.save` 把 base64 文件附件落盘并把路径追加到通知正文 [E: packages/core/src/codemode/job.ts:60-69] [E: packages/core/src/codemode/job.ts:92-109]。
- **MCP 与检索工具**：MCP 工具使用 `ToolOutput.Service` 保存二进制附件 [E: packages/core/src/tool/mcp.ts:73] [E: packages/core/src/tool/mcp.ts:295]；`grep` 复用 `ToolOutput.MAX_BYTES` 限制渲染 [E: packages/core/src/tool/plugin/grep.ts:57]；`shell` 在本地保留完整输出文件，只在模型视图上对齐 `ToolOutput` 阈值 [E: packages/core/src/tool/plugin/shell.ts:717]。

### 3. 按需唤醒的清理循环

`cleanupLayer` 启动时先执行一次 `sweep`。若清理后目录内仍剩文件，则等待 `Duration.hours(1)` 后再次扫描；若目录已清空（`remaining === 0`），则阻塞在容量为 1 的 sliding queue `Queue.take(wake)` 上，直到下一次 `write()` 或 `save()` 调用 `sweeper.wake()` [E: packages/core/src/tool-output.ts:168-188]。

## 设计动机、权衡与 Gotcha

- **与 `specs/v2/tools.md` 的差异**：`specs/v2/tools.md` 声称“若完整输出留存失败，执行应在运维层面失败，而不是发布有损成功结果” [E: specs/v2/tools.md:152]。当前源码 `tool-output.ts:92-107` 采取相反的降级策略：写入失败仅打警告并在截断说明中如实写明 `full output could not be saved: <reason>`，保证模型仍能看到头尾预览并继续决策。
- **元数据旁路**：`outputPath` 与 `truncated` 仅写在 `metadata` 里，不污染工具的 `output` schema，也不影响 Code Mode 收到的结构化 `output` [E: packages/core/src/tool/AGENTS.md:59-61] [E: packages/core/src/tool-output.ts:143-148]。
- **`save()` 会 die**：与 `truncate` 的容错写入不同，`save(bytes, extension)` 使用 `Effect.orDie` 直接抛出文件写入缺陷，供无法以文本内联返回的媒体/附件使用 [E: packages/core/src/tool-output.ts:151-156]。
- **纯函数复用**：`keepEnds`、`cutNote`、`splitCharacter` 与 `newlinesIn` 都导出给 `shell` 等生产者复用，`splitCharacter(bytes, cut, running)` 还支持流式读取末尾时识别尚未收齐的 UTF-8 前缀 [E: packages/core/src/tool-output.ts:212-224]。

## Sources

- `packages/core/src/tool-output.ts`
- `packages/core/src/file-retention.ts`
- `packages/core/src/session/runner/step.ts`
- `packages/core/src/codemode/job.ts`
- `packages/core/src/tool/mcp.ts`
- `packages/core/src/tool/plugin/grep.ts`
- `packages/core/src/tool/plugin/shell.ts`
- `packages/core/src/tool/AGENTS.md`
- `specs/v2/tools.md`

## 相关

- [Tool 注册与执行子系统（V2）](./v2.md)
- [Code Mode 子系统](./codemode.md)
- [Shell 工具](../../surface/tools/bash.md)
- [Grep 工具](../../surface/tools/grep.md)
- [MCP 工具](../../surface/tools/mcp-tools.md)
- [追踪：一次工具调用](../../spine/trace-tool-call.md)
- [后台作业子系统](../execution/background.md)
