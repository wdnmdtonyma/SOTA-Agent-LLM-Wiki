---
id: session-v2.compaction
title: V2 自动/溢出/后台压缩与上下文用量分析
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/compaction.ts
  - packages/core/src/session/compaction-background.ts
  - packages/core/src/session/compaction-subagents.ts
  - packages/core/src/session/context-usage.ts
  - packages/core/src/session/context-usage-classify.ts
  - packages/core/src/session/recent-text.ts
symbols:
  - SessionCompaction
  - SessionCompaction.Service
  - SessionCompaction.buildPrompt
  - SessionCompaction.recentUserMessages
  - SessionCompaction.estimateContext
  - SessionCompaction.estimatePrompt
  - SessionCompaction.calculateCeiling
  - SessionCompaction.inputWindow
  - SessionCompaction.promptTokens
  - SessionCompaction.estimatePart
  - SessionCompaction.estimateMedia
  - SessionCompactionBackground
  - SessionCompactionBackground.collect
  - SessionCompactionBackground.format
  - SessionCompactionSubagents
  - SessionCompactionSubagents.collect
  - SessionCompactionSubagents.format
  - SessionContextUsage
  - SessionContextUsage.get
  - SessionContextUsage.raw
  - estimateTokens
  - promptCharsPerToken
  - isGlobalAgentsPath
  - bucketForSource
  - classifyToolCall
  - classifySynthetic
  - routeSystemUpdate
related:
  - spine.trace-compaction-overflow
  - spine.v2-context-epoch
  - session-v2.history-selection
  - session-v2.model-resolution
  - session-v2.subagents-background
  - session-v2.usage-stats-errors
  - session-v2.projector
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `SessionCompaction`（Location-scoped 服务）统一管理自动/手动/溢出压缩、原生压缩（`endpoint` 与 `trigger`）、后台预计算摘要及逐级降级缩短；同时通过 `compaction-background` / `compaction-subagents` 在 checkpoint 元数据中记录在途后台任务与子代理，并由 `SessionContextUsage` 提供上下文桶归因与原始 wire 索引。

## 能回答的问题

- `SessionCompaction` 的阈值（`calculateCeiling`）和保留尾部（`keep`）如何计算，何时启动后台预计算（`precompute`）？
- 摘要压缩与原生压缩（`endpoint` / `trigger`）在发送与历史替换上有何区别？
- 压缩请求被 provider 拒绝为 `ContextOverflow` / `PayloadTooLarge` / `MediaLimit` 时怎样逐级缩减？
- 后台任务与直接子代理状态怎样写入 checkpoint 元数据？
- `SessionContextUsage.get` / `raw` 如何将 system、tools、消息与媒体归入用量桶并按真实 prompt delta 自动校准？

## 职责边界

- `SessionCompaction`（`@opencode/SessionCompaction`，Location-scoped）：提供 `compact(trigger)`（`auto` | `overflow` | `manual`）、`precompute(load, estimate)` 与 `State.Transformable<Editor>` 配置接口，默认 `{ auto: true, keep: 15_000, background: true }`。[E: packages/core/src/session/compaction.ts:57] [E: packages/core/src/session/compaction.ts:69] [E: packages/core/src/session/compaction.ts:272] [E: packages/core/src/session/compaction.ts:1012]
- `SessionCompactionBackground` 与 `SessionCompactionSubagents`：在 `Compaction.Ended` 落盘瞬间采集仍在运行的后台任务与直接子代理快照，分别格式化为 `<background-work>` 和 `<subagents>` 块。[E: packages/core/src/session/compaction.ts:972] [E: packages/core/src/session/compaction-background.ts:21] [E: packages/core/src/session/compaction-subagents.ts:34]
- `SessionContextUsage` 与 `context-usage-classify`：只读分析器，从数据库读取活跃 epoch 与指令/媒体元数据，输出聚合桶视图（`get`）或按 wire 顺序排列的轻量部件索引（`raw`），不修改会话状态。[E: packages/core/src/session/context-usage.ts:924] [E: packages/core/src/session/context-usage.ts:960] [E: packages/core/src/session/context-usage-classify.ts:40]

## 数据模型与核心常量

### 压缩设置与预算阈值

| 常量/字段 | 值 | 位置 | 说明 |
|---|---|---|---|
| 默认 `Settings` | `auto: true, keep: 15_000, background: true` | `compaction.ts:272` | `buffer` 未设时预留 15% 且至少 16k |
| `RESERVE_MIN` / `RESERVE_SHARE` | `16_000` / `0.15` | `compaction.ts:125` | 触发线与摘要输出之间的安全裕量 |
| `SHRINK_STEPS` | `[0.85, 0.7, 0.5, 0.35]` | `compaction.ts:123` | 每次 `too long` 拒绝后对首次被拒大小的目标比例 |
| `UNKNOWN_WINDOW` / `SUMMARY_OUTPUT_FLOOR` | `200_000` / `32_000` | `compaction.ts:133` | 未知窗口的压缩目标假设与摘要输出下限保障 |
| `TRANSCRIPT_LEVELS` / `TRANSCRIPT_CLIP` | `[0, 1, 2, 3, 4]` / `2_000` | `compaction.ts:144` | 全量 → 截输出 → 去输出截输入 → 仅截用户文本 → 省略 |
| `PRECOMPUTE_LEAD` | `60_000` | `compaction.ts:159` | 距上限 60k tokens（小窗口取半幅）时启动后台预摘要 |
| `CACHE_LIFETIME` / `CACHE_MARGIN` | `5m` / `30s` | `compaction.ts:161` | 仅在 prompt cache 未过期前启动后台预摘要 |
| `PRECOMPUTED_TAIL_SHARE` | `0.4` | `compaction.ts:170` | 预摘要可容忍的最大尾部比例，超过则丢弃重算 |
| `PRECOMPUTE_MAX_FAILURES` | `2` | `compaction.ts:172` | 连续失败 2 次后在下次压缩前暂停后台预摘要 |
| `IMAGE_TOKEN_ESTIMATE` / `PDF_TOKEN_ESTIMATE` | `1_500` / `2_000` | `compaction.ts:147` | 图片与 PDF 固定估算；音频按 base64 长度÷650、视频按÷500（视频下限 1500）估算 |

### 摘要模板与历史升级

`SUMMARY_TEMPLATE` 固定包含 `Objective`、`Requirements`、`Decisions`、`Work State`（`Completed`/`Active`/`Blocked`）、`Next Move`、`Relevant Files`（最多 15 项）与 `Important Context`；`buildPrompt(update, legacy)` 在检测到旧模板标题 `## Additional Context`（`LEGACY_HEADING`）时插入一次重写提示。[E: packages/core/src/session/compaction.ts:174] [E: packages/core/src/session/compaction.ts:215] [E: packages/core/src/session/compaction.ts:252]

### Checkpoint 附带快照

- `SessionCompactionBackground.collect` 收集**当前会话自身**仍在运行的非 `subagent` 后台任务（最多 `MAX = 20`），`shell` 命令清洗并截断至 `MAX_COMMAND_CHARS = 200`，`video` 仅保留 `kind`/`sessionID`/`path`；格式化为 `<background-work>` 块。[E: packages/core/src/session/compaction-background.ts:11] [E: packages/core/src/session/compaction-background.ts:13] [E: packages/core/src/session/compaction-background.ts:21] [E: packages/core/src/session/compaction-background.ts:46]
- `SessionCompactionSubagents.collect` 收集直接未归档子代理，通过 `SessionBackground.outstanding` 将自身仍有后台任务的 idle 子代理也视作 `running`；过滤掉无回报的 automation run 与 Code Mode `agent()` 子会话（除非作为 delegated subagent 继续运行），按运行中优先保留最多 `MAX_IDLE = 10` 个 idle 子代理、总计 `MAX = 20` 个，标题截断至 120 字符，格式化为 `<subagents>` 块。[E: packages/core/src/session/compaction-subagents.ts:14] [E: packages/core/src/session/compaction-subagents.ts:16] [E: packages/core/src/session/compaction-subagents.ts:42] [E: packages/core/src/session/compaction-subagents.ts:53] [E: packages/core/src/session/compaction-subagents.ts:66] [E: packages/core/src/session/compaction-subagents.ts:75]

## 控制流

### 1. 压缩触发与模型选择（`compact`）

1. `trigger.reason !== "manual"` 且 `settings.auto === false` 时直接返回 `{ status: "skipped" }`（overflow 也不例外）；`auto` 还会经 `due()` 检查最后一条消息不是刚完成的 compaction、已测量响应不在最新原生压缩之前、且总估算 ≥ `calculateCeiling`。[E: packages/core/src/session/compaction.ts:304] [E: packages/core/src/session/compaction.ts:309] [E: packages/core/src/session/compaction.ts:474] [E: packages/core/src/session/compaction.ts:481]
2. 取出并删除该会话的 `precomputed` 缓存句柄；非原生压缩时 `selectModel` 优先使用 `compaction` agent 的模型，否则回落到会话当前模型。[E: packages/core/src/session/compaction.ts:281] [E: packages/core/src/session/compaction.ts:315]
3. `overflow` 时首轮目标预算取 `min(model.cap, floor(total(estimate) * SHRINK_STEPS[0]))`（0.85）；非 `manual` 触发在等待后台预摘要前即发布 `SessionEvent.Compaction.Started`。[E: packages/core/src/session/compaction.ts:320] [E: packages/core/src/session/compaction.ts:328]
4. 若 `usePrecomputed` 命中且未切到原生压缩、历史起点未变、尾部估算 ≤ `budget * 0.4`，直接复用该预计算结果（将预计算账单并入 `spent`）；否则中断丢弃并按 `native` 分支进入 `compactNatively` 或 `summarize`。[E: packages/core/src/session/compaction.ts:442] [E: packages/core/src/session/compaction.ts:470] [E: packages/core/src/session/compaction.ts:471]

### 2. 后台预计算（`precompute` / `startSummary`）

- 仅在 `background && auto` 且非原生压缩下加载 context；当 `total(estimate) >= ceiling - min(PRECOMPUTE_LEAD, (ceiling - cycleStart) / 2)` 时，以最后一个同 provider 已测量 assistant 消息 `anchor` 为界（`messages.slice(0, anchorIndex)`），确认 `anchor` 的 model/variant 匹配当前模型且距创建未超过 `cacheLifetime(cache.ttl) - 30s`，在 `Scope` 内 fork `summarize` 后台 fiber。[E: packages/core/src/session/compaction.ts:356] [E: packages/core/src/session/compaction.ts:361] [E: packages/core/src/session/compaction.ts:370] [E: packages/core/src/session/compaction.ts:374] [E: packages/core/src/session/compaction.ts:400] [E: packages/core/src/session/compaction.ts:407] [E: packages/core/src/session/compaction.ts:424]
- 后台调用不发 delta 事件、独立记录 `usage` 并在落账时发 `UsageRecorded(source: "compaction")`；一旦 `usePrecomputed` 成功取用，会通过 `addSpent` 把总花费累加到本次 compaction 消息。[E: packages/core/src/session/compaction.ts:846] [E: packages/core/src/session/compaction.ts:939] [E: packages/core/src/session/compaction.ts:470]

### 3. 摘要与原生压缩两条执行路径

- **摘要路径（`summarize`）**：用 `splitConversation` 计算保留尾部起点 `keepID`；请求发送整段会话（含尾部）加 `buildPrompt` 以复用 prompt cache；若回复不包含任何模板 `##` 标题，追加一次 `NUDGE` 重试；成功则写入 `metadata.keepID`（不把尾部正文直接复制进事件）。[E: packages/core/src/session/compaction.ts:505] [E: packages/core/src/session/compaction.ts:513] [E: packages/core/src/session/compaction.ts:519] [E: packages/core/src/session/compaction.ts:538]
- **原生路径（`compactNatively`）**：若 `ai.canCompact(request, { mechanism: "trigger" })` 成立，则从 DB 读取本地历史并保留 `recentUserMessages`（用户消息与 automation 任务，排除其他 synthetic），调 `llm.compact(..., { mechanism: "trigger" })` 并拼成 `[...retained, Message.assistant(checkpoint)]`；否则若支持 `endpoint` 机制则直接使用 `response.replacement`；均以 plain JSON 存入 `native.messages`（避免 schema encoder 拒绝 provider metadata 里的 `undefined`）。[E: packages/core/src/session/compaction.ts:599] [E: packages/core/src/session/compaction.ts:615] [E: packages/core/src/session/compaction.ts:620] [E: packages/core/src/session/compaction.ts:630]
- **插件短路**：若 `compaction` hook 设置了 `prepared.event.result`，`deliver` 直接走 `fromHook`，跳过模型调用。[E: packages/core/src/session/compaction.ts:654] [E: packages/core/src/session/compaction.ts:671]

### 4. `deliver` 退避与 `flattenAndDropOldest`

1. 按 `asText`、`measured`、估算与 `fit`/`target` 决定发送原请求、`withoutTail` 历史还是纯文本转录；`PayloadTooLarge` / `MediaLimit` 在原请求或去尾历史时先切纯文本（去掉工具定义、推理、媒体与指令更新）重试且不计入 `rejections`。[E: packages/core/src/session/compaction.ts:715]
2. `ContextOverflow` 或纯文本下的 `PayloadTooLarge` 依次按 `SHRINK_STEPS`（85% → 70% → 50% → 35%）基于首次被拒规模重算目标并调用 `flattenAndDropOldest`；四档耗尽则失败。[E: packages/core/src/session/compaction.ts:723]
3. `flattenAndDropOldest` 将前次压缩后的历史切分为 exchange，**全局逐级统一升档**：所有 exchange 先到 level 1（截输出至前后各 1000 字符，总约 2000 字符）再进 level 2（去输出并截输入）、level 3（仅留用户文本）、level 4（省略），但**永不省略最新 exchange**。[E: packages/core/src/session/compaction.ts:760] [E: packages/core/src/session/compaction.ts:811] [E: packages/core/src/session/compaction.ts:814]
4. 非溢出/非尺寸类 `AIError` 走 `SessionRunnerRetry.policy` 重试；`stream` 中每次 `finish` 立即计费写入 `UsageRecorded`，保证中断或失败的压缩同样入账；`length` 或 `content-filter` 直接返回不可重试的 `Failure`。[E: packages/core/src/session/compaction.ts:735] [E: packages/core/src/session/compaction.ts:830] [E: packages/core/src/session/compaction.ts:850] [E: packages/core/src/session/compaction.ts:869] [E: packages/core/src/session/compaction.ts:874]
5. `publish` 在成功落盘前现采 `subagents` 与 `background` 快照（避免使用后台预摘要时的陈旧列表），发布 `SessionEvent.Compaction.Ended`；若 `native !== undefined`，归属模型使用原始 `trigger.context` 而非 `compaction` agent 模型。[E: packages/core/src/session/compaction.ts:340] [E: packages/core/src/session/compaction.ts:950] [E: packages/core/src/session/compaction.ts:972]

### 5. 上下文用量归因（`SessionContextUsage`）

1. `loadAndPrepare` 以 `max(seq)` 为 watermark，从最新可回放的已完成 compaction 起加载活跃 epoch（原生压缩需 `sameModel` 且通过 `NativeWindow` 解码），使用 `hydrateRecentText` 回填 `keepID` 对应近期文本，并结合 `InstructionStateTable`/`InstructionBlobTable` 与 `SessionBlob.loadMeta` 解析提示词与媒体元信息。[E: packages/core/src/session/context-usage.ts:789] [E: packages/core/src/session/context-usage.ts:823] [E: packages/core/src/session/context-usage.ts:856] [E: packages/core/src/session/context-usage.ts:881] [E: packages/core/src/session/context-usage.ts:892]
2. `resolvePrompt` 若发现当前进程已挂载同目录/workspace 的 `SessionContext.Service`，标 `source: "live"` 读取真实系统提示与工具定义；否则按存储指令快照标 `source: "estimated"`。[E: packages/core/src/session/context-usage.ts:149] [E: packages/core/src/session/context-usage.ts:164] [E: packages/core/src/session/context-usage.ts:263]
3. `projectMessages` + `context-usage-classify.ts` 按桶分类（`baseline`、`agents_global`、`agents_local`、`mcp`、`skills`、`cm_catalog`、`codemode`、`files`、`shell`、`agents`、`media`、`chat`、`reasoning`、`notices`、`compaction`）；代码/工具/Code Mode 默认 3.5 chars/tok，散文 4.0，`<recent-context>` 3.1；`execute` 若内部全为文件操作或全为 shell 则重归类到 `files`/`shell`。[E: packages/core/src/session/context-usage-classify.ts:18] [E: packages/core/src/session/context-usage-classify.ts:20] [E: packages/core/src/session/context-usage-classify.ts:42] [E: packages/core/src/session/context-usage-classify.ts:48] [E: packages/core/src/session/context-usage.ts:465]
4. `attributeEpoch` 在最后一个已测量 step 处收口，当相邻 step 同模型且 `delta / estSum` 落在 `[0.3, 3.0]` 时，按真实 provider prompt delta 自动比例校准待归因项；若出现负 delta（provider 丢弃前轮思考），等比缩减 `reasoning` 桶；`cache.misses` 统计非首步同模型下 `cacheRead / prompt < 0.5` 的步数，并最多保留最近 200 步。[E: packages/core/src/session/context-usage.ts:580] [E: packages/core/src/session/context-usage.ts:684] [E: packages/core/src/session/context-usage.ts:699] [E: packages/core/src/session/context-usage.ts:725] [E: packages/core/src/session/context-usage.ts:766]

## 设计动机与权衡

- **以引用代替正文拷贝**：摘要路径只持久化 `metadata.keepID`，由 `SessionHistory` 动态重建 `<recent-context>`，降低事件体积并避免与主消息重复。[E: packages/core/src/session/compaction.ts:584] [E: packages/core/src/session/recent-text.ts:12]
- **预计算不提前替换前缀**：后台预摘要在到达上限前 60k tokens 悄悄完成并暂存，绝不提前换入主上下文，防止破坏当前周期剩余步骤的 prompt cache。[E: packages/core/src/session/compaction.ts:370]
- **手动与自动中断语义分离**：`manual` 压缩由 `/compact` inbox 项持有并在 runner 层收尾，因此 `compact` 的 `onInterrupt` 对 `manual` 不重复发 `Compaction.Failed`。[E: packages/core/src/session/compaction.ts:1001]

## gotcha

- `flattenAndDropOldest` 目前无法从 hooked request 中分离出合并后的前次摘要与近期文本，而是重新从存储读取原 compaction 消息，这会丢弃 hook 对前次 checkpoint 消息的改写（源码有待办注释）。[E: packages/core/src/session/compaction.ts:771]
- `estimatePrompt` 与 `recentUserMessages` 重复执行了 runner 的 `unsupportedParts` 与 `boundMedia`，且前者只看 `anchor` 之后的图像，图像密集会话可能高估（源码有待办注释）。[E: packages/core/src/session/compaction.ts:1194] [E: packages/core/src/session/compaction.ts:1210]
- `inputWindow` 取 `min(limit.input, limit.context)`，避免目录或配置中 `limit.input > limit.context` 时高估可用窗口。[E: packages/core/src/session/compaction.ts:1252]
- `SessionContextUsage.get` 的 `limit` 同样来自 `SessionCompaction.inputWindow`，而 `compactionTrigger` 会从 `Config.Service` 读取 `compaction.buffer`，但并不直接调用 `SessionCompaction.Service` 实例状态。[E: packages/core/src/session/context-usage.ts:772] [E: packages/core/src/session/context-usage.ts:775] [E: packages/core/src/session/context-usage.ts:781]

## Sources

- `packages/core/src/session/compaction.ts`
- `packages/core/src/session/compaction-background.ts`
- `packages/core/src/session/compaction-subagents.ts`
- `packages/core/src/session/context-usage.ts`
- `packages/core/src/session/context-usage-classify.ts`
- `packages/core/src/session/recent-text.ts`

## 相关

- [压缩与溢出追踪](../../spine/trace-compaction-overflow.md)
- [V2 Context Epoch](../../spine/v2-context-epoch.md)
- [历史选择](./history-selection.md)
- [Runner 模型解析、请求构建、传输与重试](./model-resolution.md)
- [子代理作业与后台任务协调](./subagents-background.md)
- [用量、统计、标题与错误归一](./usage-stats-errors.md)
- [Session Projector](./projector.md)
