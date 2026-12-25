---
id: spine.trace-compaction-overflow
title: 端到端走读：上下文归类、压缩与溢出恢复
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session/context-usage.ts
  - packages/core/src/session/context-usage-classify.ts
  - packages/core/src/session/compaction.ts
  - packages/core/src/session/compaction-background.ts
  - packages/core/src/session/runner/llm.ts
  - packages/core/src/session/runner/step.ts
  - packages/core/src/session/projector.ts
symbols: [SessionContextUsage, SessionCompaction, SessionCompactionBackground, classifyToolCall, attributeEpoch]
related:
  - spine.v2-provider-turn
  - spine.v2-context-epoch
  - session-v2.compaction
  - session-v2.usage-stats-errors
  - session-v2.history-selection
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.6.7 通过三道防线管理上下文窗口：① `SessionContextUsage`（按桶归类并向 provider 实测 delta 自动校准）；② `SessionCompaction` 的阈值自动压缩与提前 `60,000` token 启动的后台预计算摘要（`precompute`）；③ 当估计偏低触发 `ContextOverflow`/`PayloadTooLarge` 时，在产生可见输出前执行单次溢出压缩并以 `[0.85, 0.7, 0.5, 0.35]` 阶梯缩减后重建同一逻辑 Step。

## 能回答的问题

1. `SessionContextUsage.get` / `raw` 如何把系统提示、工具定义、消息、媒体与 Code Mode 归类到各个 bucket 并校准 token？
2. 自动压缩的触发天花板（`calculateCeiling`）和预计算领先量（`PRECOMPUTE_LEAD`）是如何计算的？
3. 后台预计算摘要（`precompute`）何时启动、何时被换入、何时被丢弃？
4. 压缩请求本身超出上下文窗口时，`deliver` 与 `flattenAndDropOldest` 怎样逐级裁剪？
5. Provider 返回 `ContextOverflow` 后，溢出恢复允许几次、在什么条件下直接终态失败？

## 上下文压缩与溢出恢复流程图

```mermaid
flowchart TD
  Pre["runStep(): estimatePrompt(loaded)<br/>(measured + estimated)"]
  Auto{"reason='auto':<br/>auto=true 且 total >= ceiling?"}
  BgSwap{"持有 precomputed 摘要?<br/>(非 native + 历史未变 + tail <= 40% budget)"}
  UseBg["等待/换入后台摘要<br/>(保留 keepID..latest 原文)"]
  FreshCmp["summarize() 或 compactNatively()<br/>(shrink steps: 0.85, 0.7, 0.5, 0.35)"]
  CommitCmp["publish Compaction.Ended<br/>+ subagents / background 列表<br/>+ advanceEpoch(seq)"]
  Precomp["若距 ceiling < 60k 且缓存未过期:<br/>fork 后台 precompute() 摘要"]
  Send["SessionStep.attempt() → llm.stream()"]
  Err{"未产生可见输出且<br/>ContextOverflow / PayloadTooLarge?"}
  RetryMedia["先尝试 TrimMedia (最多 4 次)"]
  Overflow{"recoverOverflow=true<br/>且 auto=true?"}
  RunOv["compaction.compact(reason='overflow')<br/>(直接 asText=true, 首轮按 0.85 缩放)"]
  Rebuild["设 recoverOverflow=false<br/>换新 assistantMessageID<br/>重建同一逻辑 Step"]
  Fail["终态失败 (StepFailedError)"]

  Pre --> Auto
  Auto -- 是 --> BgSwap
  BgSwap -- 可用 --> UseBg --> CommitCmp --> Pre
  BgSwap -- 不可用 --> FreshCmp --> CommitCmp
  Auto -- 否 --> Precomp --> Send --> Err
  Err -- 媒体超限 --> RetryMedia --> Send
  Err -- 是 --> Overflow
  Overflow -- 是 --> RunOv
  RunOv -- completed --> Rebuild --> Pre
  RunOv -- skipped/failed --> Fail
  Overflow -- 否 --> Fail
```

## 分步走读：阶段 1（上下文用量归类与校准）

1. **装配活跃 Epoch 视图**（`packages/core/src/session/context-usage.ts`）：`SessionContextUsage.get` / `raw` 先读取 `session_v2`、`instruction_state` 与最近一次对当前模型可回放的 completed compaction 之后的消息，过滤掉已折叠的 `instruction` 通知 [E: packages/core/src/session/context-usage.ts:789] [E: packages/core/src/session/context-usage.ts:794]；再调用 `resolvePrompt`（目标 Location 已活则实时 `SessionContext.select`，否则由保存的 `instruction_blob` 估算）[E: packages/core/src/session/context-usage.ts:149]。
2. **分桶归类规则**（`packages/core/src/session/context-usage-classify.ts`）：
   - 按字符估算系数区分密度：普通散文 `4.0 chars/tok`，`core/codemode`、`tool/*`、`api/*` 与 tool I/O 用 `3.5 chars/tok` [E: packages/core/src/session/context-usage-classify.ts:18]。
   - `classifyToolCall` 会拆解 `execute` 的 `metadata.toolCalls`：若全部为文件操作则归 `files`，全部为 shell 则归 `shell`，混合或其他则归 `codemode` [E: packages/core/src/session/context-usage-classify.ts:42]。
   - `classifySynthetic` 按 `metadata.instruction.paths` 区分 `agents_global` 与 `agents_local`，其余按 `subagent`/`codemode`/`shell`/`notices` 归桶 [E: packages/core/src/session/context-usage-classify.ts:82]。
3. **Provider 实测 Delta 自动校准**（`attributeEpoch`）：在每次 `step` 节点处，若与上一实测同模型且 `delta / estSum` 落在 `[0.3, 3.0]` 区间内，就按比例把本步新增条目校准到精确的 provider prompt token 差值；若因服务端丢弃跨回合 reasoning 导致 `delta < 0`，则先等比缩减 `reasoning` 桶 [E: packages/core/src/session/context-usage.ts:684] [E: packages/core/src/session/context-usage.ts:699]。

## 分步走读：阶段 2（自动阈值与后台预计算压缩）

1. **天花板与预算公式**（`packages/core/src/session/compaction.ts`）：`inputWindow` 取 `min(limit.input, limit.context)`（未知字段回落到另一个）[E: packages/core/src/session/compaction.ts:1252]。`calculateCeiling` 在未配置 `buffer` 时预留 `max(floor(window * 0.15), window >= 32_000 ? 16_000 : 0)`；配置了百分比或 token `buffer` 且小于窗口时取 `window - tokens` [E: packages/core/src/session/compaction.ts:1230]。
2. **后台预计算（`precompute`）**：每当请求通过阈值检查或会话将要空闲时，`SessionRunnerLLM` 调用 `compaction.precompute` [E: packages/core/src/session/runner/llm.ts:348]。在非 native 压缩且 `total(estimate) >= ceiling - min(60_000, (ceiling - cycleStart) / 2)`、模型未刚切换且最新响应距今仍在缓存生命周期（默认 `5 min - 30 s` 余量）内时，后台 fork 一个协程把 `anchor` 之前的全部消息总结出来（复用 prompt cache），结果暂存于内存 `precomputed` map 而不立刻替换前缀 [E: packages/core/src/session/compaction.ts:159] [E: packages/core/src/session/compaction.ts:356] [E: packages/core/src/session/compaction.ts:374]。同一锚点连续失败 `PRECOMPUTE_MAX_FAILURES = 2` 次后停止重试直至下次真正压缩 [E: packages/core/src/session/compaction.ts:172]。
3. **换入或重新总结**：当 `auto` 检查命中 `due` 时，先发布 `Compaction.Started { reason: "auto" }`。若存在匹配的 `precomputed` 摘要且 `tailTokens <= budget * 0.4`（`PRECOMPUTED_TAIL_SHARE`）同时非 native 模式，则等待并直接换入，把 `keepID` 之后的原文保留在 `<recent-context>` 中；否则取消后台协程并执行常规 `summarize` 或 `compactNatively` [E: packages/core/src/session/compaction.ts:170] [E: packages/core/src/session/compaction.ts:330] [E: packages/core/src/session/compaction.ts:442]。
4. **模板与多级缩减（`deliver` / `flattenAndDropOldest`）**：摘要采用固定 Markdown 模板（Objective / Requirements / Decisions / Work State / Next Move / Relevant Files / Important Context），若首轮未包含模板标题则追加一次 `NUDGE` 重试 [E: packages/core/src/session/compaction.ts:174] [E: packages/core/src/session/compaction.ts:519]。若压缩请求本身超限，按 `SHRINK_STEPS = [0.85, 0.7, 0.5, 0.35]` 依次重试，并按 `TRANSCRIPT_LEVELS`（`whole → OUTPUTS_CLIPPED → OUTPUTS_REMOVED → USER_ONLY → OMITTED`，截断长度 `2_000` 字符）从最旧对话开始降级，绝不丢弃最新一轮交互 [E: packages/core/src/session/compaction.ts:123] [E: packages/core/src/session/compaction.ts:140] [E: packages/core/src/session/compaction.ts:760]。
5. **检查点落盘与 Epoch 推进**：压缩完成后在 `metadata` 记录当时仍在运行的 `subagents` 与 `background` 作业（最多 `20` 个，shell 命令截断 `200` 字符）[E: packages/core/src/session/compaction-background.ts:11]，发布 `SessionEvent.Compaction.Ended`，投影层同步调用 `InstructionState.advanceEpoch` 把 `epoch_start` 推到当前序号并清零 `mediaLimits` [E: packages/core/src/session/compaction.ts:972] [E: packages/core/src/session/projector.ts:1185] [E: packages/core/src/session/runner/llm.ts:335]。

## 分步走读：阶段 3（溢出恢复）

1. **前置媒体裁剪优先**：当 `llm.stream` 在产生可见输出前抛出 `MediaLimit` 或 `PayloadTooLarge` 时，`SessionStep.attempt` 会先尝试 `recoverMedia`（最多 `MAX_MEDIA_RECOVERIES = 4` 次），通过收紧学到的媒体数量/字节上限重发请求 [E: packages/core/src/session/runner/step.ts:246] [E: packages/core/src/session/runner/llm.ts:46]。
2. **单次溢出压缩**：若媒体裁剪不适用或返回 false，且错误为 `ContextOverflow` 或 `PayloadTooLarge` 并且**尚未产生任何可见输出**，则调用 `recoverOverflow` → `compaction.compact({ reason: "overflow", context: loaded, estimate })` [E: packages/core/src/session/runner/step.ts:262] [E: packages/core/src/session/runner/llm.ts:425]。
   - 若自动压缩已关闭（`!settings.auto`），`compact` 立刻返回 `{ status: "skipped" }`，本次溢出成为终态错误 [E: packages/core/src/session/compaction.ts:309]。
   - 若开启，`overflow` 路径一开始就把预算乘以 `SHRINK_STEPS[0] = 0.85` 且强制 `asText: true`（跳过带媒体原样重发，避免再次被拒）[E: packages/core/src/session/compaction.ts:321] [E: packages/core/src/session/compaction.ts:578]。
3. **重建同一逻辑 Step**：压缩返回 `completed` 后，`SessionRunnerLLM` 把 `recoverOverflow` 设为 `false`（**每个 Step 最多只允许一次溢出恢复**）、清空 `mediaLimits`、换发新 `assistantMessageID` 并重新进入 `runStep` 循环（不重新提升输入、不增加逻辑步号）[E: packages/core/src/session/runner/llm.ts:531]。二次溢出、已产出可见输出后的溢出或压缩自身失败均会终态失败并上报 `StepFailedError`。

## 关键决策点

- **为什么后台摘要不立刻替换前缀**：在真正触达天花板之前就把摘要换入对话会立刻击穿提示缓存；将其暂存在内存中直到 `due` 再换入，既能利用热缓存生成摘要，又能避免无谓重写前缀 [E: packages/core/src/session/compaction.ts:356]。
- **为什么 `native` 压缩不走后台预计算**：加密的 native replacement window 无法在本地精确估算或自由拼接后续原文，只在真正到达阈值或手动触发时调 `llm.compact`（支持 `trigger` 与 `endpoint` 两种机制）[E: packages/core/src/session/compaction.ts:620]。

## 深入阅读

- 单 Step 执行与重试：[v2-provider-turn.md](./v2-provider-turn.md)
- 上下文与 Epoch：[v2-context-epoch.md](./v2-context-epoch.md)
- 压缩子系统：[compaction.md](../subsystems/session-v2/compaction.md)
- 用量、统计与错误：[usage-stats-errors.md](../subsystems/session-v2/usage-stats-errors.md)
- 历史选择与回放：[history-selection.md](../subsystems/session-v2/history-selection.md)

## Sources

- `packages/core/src/session/context-usage.ts`
- `packages/core/src/session/context-usage-classify.ts`
- `packages/core/src/session/compaction.ts`
- `packages/core/src/session/compaction-background.ts`
- `packages/core/src/session/runner/llm.ts`
- `packages/core/src/session/runner/step.ts`
- `packages/core/src/session/projector.ts`

## 相关

- [v2-provider-turn.md](./v2-provider-turn.md)
- [v2-context-epoch.md](./v2-context-epoch.md)
- [compaction.md](../subsystems/session-v2/compaction.md)
- [usage-stats-errors.md](../subsystems/session-v2/usage-stats-errors.md)
- [history-selection.md](../subsystems/session-v2/history-selection.md)
