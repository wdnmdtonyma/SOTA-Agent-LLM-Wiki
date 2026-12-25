---
id: spine.v2-context-epoch
title: 会话上下文、CWD 指令与 Epoch 生命周期
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session/context.ts
  - packages/core/src/session/instruction-state.ts
  - packages/core/src/session/instructions.ts
  - packages/core/src/session/cwd-instructions.ts
  - packages/core/src/session/system-prompt.ts
  - packages/core/src/session/runner/prompt/system.txt
  - packages/core/src/session/history.ts
  - packages/core/src/session/model-request.ts
symbols: [SessionContext, InstructionState, SessionInstructions, SessionCwdInstructions, SessionSystemPrompt]
related:
  - spine.v2-overview
  - spine.v2-provider-turn
  - session-v2.context-instructions
  - session-v2.history-selection
  - prompt.system-prompts
  - session-v2.compaction
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.6.7 的上下文装配把「内容寻址的指令值增量（`instruction_blob` + `instruction_state`）」「按缓存复用率排序的 `system` 前缀」与「按文件读取按需注入的嵌套 `AGENTS.md`」结合在一起：指令基线在整个 Epoch 内保持不变以最大化提示缓存命中，直到压缩完成后才推进 `epoch_start`。

## 能回答的问题

1. `SessionContext.select` 与 `SessionContext.load` 为什么拆成两个阶段？
2. `Instructions.combine` 的源排序遵循什么原则？
3. `instruction_blob` 与 `instruction_state` 如何存储和推进 Epoch 基线？
4. `SessionCwdInstructions` 与 `SessionInstructions.discover` 在什么场景下分别触发？
5. `SessionSystemPrompt` 如何根据可用工具与 `full_codemode` 动态渲染系统提示？
6. `compaction`、`move`、`revert` 与 `fork` 各自如何影响 `instruction_state`？

## 上下文与 Epoch 生命周期图

```mermaid
flowchart TD
  Select["SessionContext.select(sessionID)<br/>固定 session / agent / tools / instruction sources"]
  Combine["Instructions.combine()<br/>(高共享 → 低共享, 保护提示缓存前缀)"]
  Prepare["InstructionState.prepare()<br/>并发读源 → SHA-256 hash diff"]
  Initial{"首次同步 (无 row)?"}
  InitBlock["若源 unavailable:<br/>抛 InitializationBlocked (保留输入 pending)"]
  EmitInit["publish InstructionsUpdated(initial: true)<br/>+ insert instruction_blob (无更新正文)"]
  EmitDelta["若有变化:<br/>冻结 text → publish InstructionsUpdated<br/>投影为按时间序排列的 system 消息"]
  Load["SessionContext.load(selection)<br/>解析 model + 加载活跃历史 + attachmentPaths"]
  Assemble["SessionModelRequest.baseTranscript()<br/>system[0] = agent/base prompt<br/>system[1] = epoch baseline initial"]
  Compaction["Compaction.Ended(seq)<br/>advanceEpoch: epoch_start=seq, initial=current"]
  Revert["Revert.Committed(boundary)<br/>rewind: 保留存活增量或删行重建基线"]
  Fork["Session.Forked<br/>尝试 InstructionState.at(parent, copiedSeq)"]

  Select --> Combine --> Prepare --> Initial
  Initial -- "是且受阻" --> InitBlock
  Initial -- "是" --> EmitInit --> Load
  Initial -- "否" --> EmitDelta --> Load
  Load --> Assemble
  Compaction -. "推进 epoch" .-> Assemble
  Revert -. "回退/清空" .-> Assemble
  Fork -. "复用父基线保护缓存" .-> Assemble
```

## 端到端编号步骤

1. **两阶段解析（`SessionContext.select` → `load`）**（`packages/core/src/session/context.ts`）：
   - `select(sessionID)` 验证 Session 仍属于当前 `Location`（否则中断），`mcpTools.flush`，解析 `agent`、`Permission.Policy`、功能旗标（`full_codemode`、`codemode_repl`、`opencode_api`、`codemode_agents`）与 `modelTools` 策略 [E: packages/core/src/session/context.ts:203]。随后调用 `registry.snapshot` 生成工具快照并构造 Code Mode `opencode://` API 能力（仅限本地环境且旗标开启时启用）[E: packages/core/src/session/context.ts:237]。
   - 并发加载全部指令源：`builtins`、`cwd`、`discovery`、`skills`、`references`、`mcp`、`machines`、`entries` [E: packages/core/src/session/context.ts:250]。
   - `load(selection)` 再解析模型、读取活跃历史（`SessionHistory.entriesForRunner`）与 `attachmentPaths`（`media_blob` 开启时提供持久化附件路径以便跨请求保持缓存前缀一致）[E: packages/core/src/session/context.ts:317]。
2. **共享度排序保护前缀缓存**：`Instructions.combine` 按「跨会话共享程度从高到低」排列指令源：先 `CodeModeInstructions`、`CodeModeAgents`，再 `mcp`、`references`、`skills`、`machines`、`discovery`、`builtins`、`cwd`、`entries`，最后才是 `AgentInstructions`（用户切换 agent 时只失效尾部）[E: packages/core/src/session/context.ts:269]。
3. **内容寻址增量提交**（`InstructionState.prepare@packages/core/src/session/instruction-state.ts`）：每次进入模型执行前并发读取所有源并对比 `instruction_state.current_values` 中保存的 SHA-256 哈希 [E: packages/core/src/session/instruction-state.ts:21] [E: packages/core/src/session/instruction-state.ts:80]。
   - **首次基线（`initial`）**：不生成更新正文（仅附 `metadata: { instructions: { initial: true } }`），与新 `instruction_blob` 同事务落盘 [E: packages/core/src/session/instruction-state.ts:38] [E: packages/core/src/session/instruction-state.ts:58]。若任一源返回 `unavailable`，初始同步受阻并把用户输入留在 inbox 中。
   - **后续变更**：在提交当下利用原 Location 源渲染并把 `text` 冻结进耐久事件 `session.instructions.updated`，投影层在 `session_message` 中写入一条按时间序排列的 `system` 消息并更新 `current_values` [E: packages/core/src/session/instruction-state.ts:47]。
4. **CWD 指令加载**（`packages/core/src/session/cwd-instructions.ts`）：`core/cwd-instructions` 源负责在非本地 Location、或会话显式切换了 `cwd` 且不被本地 `InstructionDiscovery` 覆盖时向上查找 `AGENTS.md` / `CLAUDE.md` [E: packages/core/src/session/cwd-instructions.ts:18] [E: packages/core/src/session/cwd-instructions.ts:79]。若目标环境尚未 `Ready`（如冷沙箱），会直接保留已有指令（`unavailable`）或返回 `removed`，避免仅为了探针文件而唤醒休眠环境 [E: packages/core/src/session/cwd-instructions.ts:111]。
5. **按需祖先指令发现**（`packages/core/src/session/instructions.ts`）：当 `read` 等工具成功读取文件/目录后调用 `SessionInstructions.discover`，沿目标环境向上遍历直到当前工作目录/Location 根（配对机器上到其 home 为止）[E: packages/core/src/session/instructions.ts:129]。通过内存 `inFlight` 集合避免同一步并发读重复注入，并检查 `previouslyInjected` 跳过已注入文件（但仍会探测更高优先级文件名，如先注入了 `CLAUDE.md` 而目录新增了 `AGENTS.md`）[E: packages/core/src/session/instructions.ts:177]。命中的文件直接发布 `SessionEvent.Synthetic` 注入历史 [E: packages/core/src/session/instructions.ts:210]。
6. **系统提示渲染**（`packages/core/src/session/system-prompt.ts`）：`SessionSystemPrompt.make` 把 `runner/prompt/system.txt` 中的 `${OPENCODE_TOOL_GUIDANCE}` 替换为按当前工具集（`shell`、`write`、`edit`）裁剪的操作指引 [E: packages/core/src/session/system-prompt.ts:15]。随后在 `SessionModelRequest.baseTranscript` 中将 `[agent.system || SessionSystemPrompt, Instructions.join(initial)]` 装入 `system` 数组 [E: packages/core/src/session/model-request.ts:144]。若启用 `full_codemode` 且工具快照含 `execute`，`replaceCodeModeParallel` 会将并行工具调用指引替换为 Code Mode `Promise.allSettled` 批处理说明 [E: packages/core/src/session/system-prompt.ts:8] [E: packages/core/src/session/model-request.ts:471]。
7. **Epoch 推进、回退、移动与分叉**：
   - **Compaction**：`SessionEvent.Compaction.Ended` 投影调用 `InstructionState.advanceEpoch(db, sessionID, event.durable.seq)`，把 `epoch_start` 推进至压缩完成序号并将 `initial_values = current_values`，不重新读源也不写额外指令事件 [E: packages/core/src/session/projector.ts:1188] [E: packages/core/src/session/instruction-state.ts:128]。
   - **Move**：保留现有 `instruction_state`，目标目录的差异自然成为下一条时间序 `<system-update>` 消息。
   - **Revert**：`RevertEvent.Committed` 调用 `InstructionState.rewind`，尝试用 `InstructionState.at(db, sessionID, boundary - 1)` 保留基线以维持缓存；若回退删除了 `epoch_start` 或无法重建，则整行删除使下一步重建新基线 [E: packages/core/src/session/instruction-state.ts:150] [E: packages/core/src/session/projector.ts:1233]。
   - **Fork**：`projectFork` 优先用 `InstructionState.at(db, parentID, copiedSeq)` 复用父会话在分叉点处的基线与增量，让子会话首请求与父会话前缀完全一致以复用提示缓存；若分叉点早于父会话最后一次压缩则回退到父会话最新值 [E: packages/core/src/session/projector.ts:346]。

## 关键决策点

- **没有全局指令注册表**：`SessionContext.select` 显式列出并组合所有指令源，避免隐式全局注册导致的顺序漂移与缓存失效。
- **单文件大小上限**：`SessionInstructions.MAX_BYTES` 限制为 `512 * 1024`（512 KiB），超出体积的文件不被视作指导文件直接跳过 [E: packages/core/src/session/instructions.ts:23]。
- **切换模型不是指令源**：模型差异在请求装配阶段处理（例如 `toLLMMessages` 过滤凭据/模型专属原生状态与 `unsupportedParts`），不污染持久化的 `instruction_state`。

## 深入阅读

- 上下文与指令子系统：[context-instructions.md](../subsystems/session-v2/context-instructions.md)
- 历史选择与裁剪：[history-selection.md](../subsystems/session-v2/history-selection.md)
- 系统提示词详解：[system-prompts.md](../surface/prompts/system-prompts.md)
- 压缩子系统：[compaction.md](../subsystems/session-v2/compaction.md)

## Sources

- `packages/core/src/session/context.ts`
- `packages/core/src/session/instruction-state.ts`
- `packages/core/src/session/instructions.ts`
- `packages/core/src/session/cwd-instructions.ts`
- `packages/core/src/session/system-prompt.ts`
- `packages/core/src/session/runner/prompt/system.txt`
- `packages/core/src/session/history.ts`
- `packages/core/src/session/model-request.ts`
- `packages/core/src/session/projector.ts`

## 相关

- [v2-overview.md](./v2-overview.md)
- [v2-provider-turn.md](./v2-provider-turn.md)
- [context-instructions.md](../subsystems/session-v2/context-instructions.md)
- [history-selection.md](../subsystems/session-v2/history-selection.md)
- [system-prompts.md](../surface/prompts/system-prompts.md)
- [session-v2 compaction](../subsystems/session-v2/compaction.md)
