---
id: session-v2.context-instructions
title: Session V2 上下文装配与指令发现
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/context.ts
  - packages/core/src/session/instructions.ts
  - packages/core/src/session/cwd-instructions.ts
  - packages/core/src/session/instruction-entry.ts
  - packages/core/src/session/instruction-state.ts
  - packages/core/src/session/cwd.ts
  - packages/core/src/session/cwd-store.ts
  - packages/core/src/instruction-discovery.ts
  - packages/core/src/instructions/index.ts
  - packages/core/src/session/sql.ts
symbols:
  - SessionContext
  - SessionInstructions
  - SessionCwdInstructions
  - InstructionEntry
  - InstructionState
  - SessionCwd
  - SessionCwdStore
  - InstructionDiscovery
  - Instructions
related:
  - spine.v2-context-epoch
  - spine.v2-provider-turn
  - session-v2.history-selection
  - session-v2.model-resolution
  - session-v2.message-lowering
  - session-v2.projector
  - session-v2.location-wiring
  - subsys.tools.codemode
  - execution.machines-environments
  - execution.permissions-v2
  - ref.db-schema
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的模型上下文与指令子系统：由 Location 级 `SessionContext` 分两阶段装配工具快照、指令源与活跃历史，依托 `Instructions` 内容寻址代数与 `InstructionState` epoch/delta 状态机维持 prompt cache 前缀稳定，并通过 `InstructionDiscovery`、`SessionInstructions` 与 `SessionCwdInstructions` 覆盖静态与懒加载目录指令。

## 能回答的问题

- `SessionContext.select` 按什么顺序组合 11 类指令源以最大化 prompt cache 命中率？
- `InstructionState` 如何区分 epoch baseline、增量 `delta` 与内容寻址 `instruction_blob`，并在 fork/revert 时重构任意时刻状态？
- 读文件时懒触发的 `SessionInstructions.discover` 如何防止并发重复注入并避免跳过新出现的 `AGENTS.md`？
- `InstructionEntry` 暴露给 API 的自定义上下文条目如何做软删除与大小限制？
- 实验性 `SessionCwd` 为何存在 `session_v2.metadata` 中且 `SessionCwdInstructions` 为何不会唤醒冷沙箱？

## 职责边界与关键文件

| 模块 | 作用域 | 职责 | 源文件 |
|---|---|---|---|
| `SessionContext` | Location | 两阶段装配 `select`/`load`，并提供 `replay`、`attachmentPaths`、`resolveModel`、`selectTitle` | `packages/core/src/session/context.ts` |
| `Instructions` | 纯库 | 组合式指令源代数、规范化 JSON 哈希、`Unavailable`/`Removed` 哨兵与 diff 渲染 | `packages/core/src/instructions/index.ts` |
| `InstructionState` | 纯函数/DB | 维护 `instruction_state` 与 `instruction_blob` 的 epoch、delta 提交、回滚与重放 | `packages/core/src/session/instruction-state.ts` |
| `InstructionEntry` | Global | 管理 `instruction_entry` 表中 API 写入的 `api/<key>` 上下文条目 | `packages/core/src/session/instruction-entry.ts` |
| `InstructionDiscovery` | Location | 可变换（`State.Transformable`）的项目/全局 `core/instructions` 源及 diff 增量渲染 | `packages/core/src/instruction-discovery.ts` |
| `SessionInstructions` | Location | 文件/目录读取时向上懒发现指令文件并发布 `SessionEvent.Synthetic` | `packages/core/src/session/instructions.ts` |
| `SessionCwd` / `SessionCwdStore` | Location / 纯函数 | 在 `machines` flag 下解析会话实验性 cwd，存于 `session_v2.metadata` | `packages/core/src/session/cwd.ts`、`packages/core/src/session/cwd-store.ts` |
| `SessionCwdInstructions` | Location | 加载会话当前工作目录自身的 `core/cwd-instructions` | `packages/core/src/session/cwd-instructions.ts` |

## 数据模型

### `Instructions` 代数与哨兵

每条指令源通过 `Instructions.make` 封装为统一的 `Source`（基于 `Schema.Codec<A, Schema.Json>`）[E: packages/core/src/instructions/index.ts:89]。两个特殊状态使用单例引用相等（`===`）而非结构判定，避免与源自身 JSON 形状冲突 [E: packages/core/src/instructions/index.ts:277]：

- `Instructions.unavailable`：读取暂时失败，保留先前已存哈希 [E: packages/core/src/instructions/index.ts:21]。
- `Instructions.removed`：明确观察到源已不存在，若此前存在则产生 `removed` delta [E: packages/core/src/instructions/index.ts:25] [E: packages/core/src/instructions/index.ts:151]。

值哈希采用 `sha256(canonicalJson(value))` [E: packages/core/src/instructions/index.ts:205]；`Instructions.combine` 在检测到重复 `key` 时直接抛 `DuplicateKeyError` [E: packages/core/src/instructions/index.ts:126] [E: packages/core/src/instructions/index.ts:130]。

### 数据库三表

- `instruction_state`：主键 `session_id`，记录 `epoch_start`、`through_seq`、`initial_values`（epoch 基线 key→hash）、`current_values`（当前 key→hash）[E: packages/core/src/session/sql.ts:192]。
- `instruction_blob`：主键 `hash`，内容寻址保存规范化 JSON 值 [E: packages/core/src/session/sql.ts:187]。
- `instruction_entry`：复合主键 `(session_id, key)`，存储 `value`、`removed`（软删除标记）与时间戳 [E: packages/core/src/session/sql.ts:172] [E: packages/core/src/session/sql.ts:184]。

## 控制流

### 1. 两阶段装配（`SessionContext`）

1. **`select(sessionID)`**：
   - 调用 `selectSession` 校验 `session.location` 匹配当前 `Location`，不匹配则 `Effect.interrupt` [E: packages/core/src/session/context.ts:192]。
   - 调用 `mcpTools.flush` 后选取 agent 并构建合并策略 `Permission.Policy.fromRules(agent.info.permissions, session.permissions ?? [])` [E: packages/core/src/session/context.ts:205] [E: packages/core/src/session/context.ts:208]。
   - 并发读取 `models.select`、`websearch.available`、`full_codemode`、`codemode_repl`、`opencode_api`、`codemode_agents` 与 `agentRunner.current` [E: packages/core/src/session/context.ts:214]。`codeModeAgents` 同时要求 flag 开启与运行时实现已注册 [E: packages/core/src/session/context.ts:223]。
   - 若 `subagent` 权限被拒或达到 `SubagentDepth.reached`，从可用工具集合隐藏 `subagent` [E: packages/core/src/session/context.ts:235]。
   - 构建 `Tool.Snapshot`：`CodeModeApi.Service` 仅在 `environment.id === Environment.localID` 且 `opencode_api` 开启时注入真实 `api`，否则注入 `disabled`（本地关 flag）或 `unavailable`（受限工作区环境）[E: packages/core/src/session/context.ts:243]。
   - 并发加载 `builtins`、`cwd`、`discovery`、`skills`、`references`、`mcp`、`machines`、`entries` 8 个源 [E: packages/core/src/session/context.ts:252]，再按**跨会话复用度从高到低**拼接 11 类源以保住 prompt cache 前缀 [E: packages/core/src/session/context.ts:269]：
     1. `CodeModeInstructions.make(tools.codeModeCatalog)`
     2. `CodeModeAgents.instructions(...)`
     3. `loaded.mcp`
     4. `loaded.references`
     5. `loaded.skills`
     6. `loaded.machines`
     7. `loaded.discovery`
     8. `loaded.builtins`
     9. `loaded.cwd`
     10. `loaded.entries`
     11. `AgentInstructions.make(agent.info)`（置末，切换 agent 时前方全部保留缓存）[E: packages/core/src/session/context.ts:281]
2. **`load(selection)`**：调用 `resolveModel`（经 `ThinkingSignature.apply` 增强）、`SessionHistory.entriesForRunner`（读取活跃历史与 `InstructionState.initial`），并在 `blobs.supported && media_blob` 开启时附加 `attachmentPaths` [E: packages/core/src/session/context.ts:142] [E: packages/core/src/session/context.ts:288] [E: packages/core/src/session/context.ts:317]。
3. **`replay(sessionID, checkpoint)`**：跳过工具与指令预检，仅当 `loaded.messages[0]?.id === checkpoint` 时调用 `SessionModelRequest.replay` [E: packages/core/src/session/context.ts:306]。
4. **`selectTitle(session)`**：若主模型使用 `variant: "persistent"` 先剥离以避免用持久化推理生成标题；若 `agent.model` 已配置则直接取该模型（不存在时不回退到 `model.small`），否则按 `model.small` → `lowerVariant` 顺序挑选更轻量模型/变体 [E: packages/core/src/session/context.ts:147] [E: packages/core/src/session/context.ts:152] [E: packages/core/src/session/context.ts:159] [E: packages/core/src/session/context.ts:164]。`MINIMAL_REASONING_VARIANTS` 为 `["none", "minimal", "low"]`，其中 `"low"` 仅在排名低于当前有效变体（默认取 `info.experimental?.defaultVariant`）时才选用，防止反向开启推理 [E: packages/core/src/session/context.ts:331] [E: packages/core/src/session/context.ts:341]。

### 2. Epoch 状态机（`InstructionState`）

1. `observe` 并发执行 `Instructions.read` 与查询 `instruction_state`，交由 `Instructions.diff` 计算增量；首次初始化（无已存状态）遇到任何 `unavailable` 源即失败于 `InitializationBlocked` [E: packages/core/src/session/instruction-state.ts:21] [E: packages/core/src/instructions/index.ts:144]。
2. `commit` 在非首次且 `delta` 为空时直接返回；否则除首次外先把更新文本冻结渲染进 `SessionEvent.InstructionsUpdated`（重放时不再需要原始 Location 作用域源），并在 `commit` 回调中写入 `instruction_blob` [E: packages/core/src/session/instruction-state.ts:38] [E: packages/core/src/session/instruction-state.ts:47]。首次同步附加 `metadata: { instructions: { initial: true } }` 且不生成时间线 `system` 消息 [E: packages/core/src/session/instruction-state.ts:57]。
3. `apply` 将哈希 delta 折叠进 `current_values`；`advanceEpoch`（由压缩结束触发）把 `current_values` 提拔为新 `initial_values` 并推进 `epoch_start` [E: packages/core/src/session/instruction-state.ts:89] [E: packages/core/src/session/instruction-state.ts:128]。
4. `at(db, sessionID, seq)` 通过回放 `[epoch_start, seq]` 区间内 `metadata.notice = 'instructions'` 系统消息记录的 `instructionDelta` 精确重建任意历史点状态 [E: packages/core/src/session/instruction-state.ts:176] [E: packages/core/src/session/instruction-state.ts:194]。
5. `rewind(db, sessionID, boundary)` 在 revert 提交后尝试调用 `at(..., boundary - 1)` 保留原 baseline；若 revert 删掉了 `epoch_start` 或某条历史消息缺失 delta，则整行删除 `instruction_state` 让下一步重建基线 [E: packages/core/src/session/instruction-state.ts:150]。
6. `loadBlobs` 按每批 `500` 个哈希、`concurrency: 4` 读取 `instruction_blob`，缺失任意哈希直接 `Effect.die` [E: packages/core/src/session/instruction-state.ts:288] [E: packages/core/src/session/instruction-state.ts:295] [E: packages/core/src/session/instruction-state.ts:299]。

### 3. `InstructionDiscovery`、`InstructionEntry` 与 `SessionInstructions`

- **`InstructionDiscovery`**：提供 `project`、`global`、`claude`（默认均为 `true`）策略字段；`filenames` 返回 `["AGENTS.md", "CLAUDE.md"]` 或 `["AGENTS.md"]` [E: packages/core/src/instruction-discovery.ts:102] [E: packages/core/src/instruction-discovery.ts:128]。`Map` 插入顺序决定渲染顺序；更新时 `renderUpdate` 以 `createPatch(..., { context: 3 })` 生成统一 diff，仅在 diff 长度短于全文替换时才使用 diff [E: packages/core/src/instruction-discovery.ts:136] [E: packages/core/src/instruction-discovery.ts:147]。
- **`InstructionEntry`**：`put` 检查 UTF-8 JSON 字节数不超过 `MaxValueBytes`，通过 `onConflictDoUpdate` 的 `setWhere` 在值变化或从软删除恢复时才更新 `time_updated`；`remove` 置 `value = null, removed = true` 保留软删除语义以便 `render.removed` 通知模型废弃该上下文 [E: packages/core/src/session/instruction-entry.ts:124] [E: packages/core/src/session/instruction-entry.ts:148] [E: packages/core/src/session/instruction-entry.ts:151]。`load` 为每条记录生成 `api/<key>` 指令源并包裹 `<context key="...">` 标签 [E: packages/core/src/session/instruction-entry.ts:94] [E: packages/core/src/session/instruction-entry.ts:163]。fork 时 `initialize` 以 `InsertBatchSize = 10` 批量拷贝 [E: packages/core/src/session/instruction-entry.ts:22] [E: packages/core/src/session/instruction-entry.ts:50]。
- **`SessionInstructions.discover`**（文件/目录读取懒发现）：
  1. 在本 Location 环境下跳过 `externalDirectory !== undefined` 的外部路径；配对机器读取则继续向上遍历，若位于其 `home` 目录内则停在 `home`（包含）[E: packages/core/src/session/instructions.ts:132] [E: packages/core/src/session/instructions.ts:150]。
  2. 本地环境下遇活跃 cwd 或 Location 根目录即排他停止；若被读文件本身正是该目录最高优先级指令文件（`names[0]`），跳过该目录以免重复注入或回退到同目录 `CLAUDE.md` [E: packages/core/src/session/instructions.ts:154] [E: packages/core/src/session/instructions.ts:172]。
  3. 用内存 `Ref<Map<SessionID, Set<string>>>`（`inFlight`）认领正在探测的目录键，在 `Effect.ensuring` 中释放，避免同一步并发读重复注入同时允许压缩/revert 后重新注入 [E: packages/core/src/session/instructions.ts:127] [E: packages/core/src/session/instructions.ts:177] [E: packages/core/src/session/instructions.ts:217]。
  4. 查询 `SessionHistory.synthetics` 提取已注入的 `metadata.instruction.paths`，仅跳过已注入及其更低优先级回退项，**仍会探测更高优先级文件名**（如在已注入的 `CLAUDE.md` 同级新建了 `AGENTS.md`）[E: packages/core/src/session/instructions.ts:188] [E: packages/core/src/session/instructions.ts:253]。单文件读上限 `MAX_BYTES = 512 * 1024` [E: packages/core/src/session/instructions.ts:23]。
  5. 通过 `bus.publish(SessionEvent.Synthetic, ...)` 直接发布，绕过 `Session.synthetic` 以避免 `LocationServiceMap` 层循环依赖 [E: packages/core/src/session/instructions.ts:210]。

### 4. `SessionCwd`、`SessionCwdStore` 与 `SessionCwdInstructions`

- `SessionCwdStore` 把实验性工作目录保存在 `session_v2.metadata["$opencode_experimental_cwd"]` 中（零 DB 迁移），对外读取 `Session.Info.metadata` 时剥离，在 `MetadataUpdated` 投影时保留 [E: packages/core/src/session/cwd-store.ts:12] [E: packages/core/src/session/cwd-store.ts:15]。
- `SessionCwd.make` 仅在 `machines` flag 开启时解析 stored cwd；若 cwd 所属环境不同于当前 Location，只有 `environment.id === Environment.localID` 的服务器主 Location 允许跨域解析，沙箱 Location 始终留在自身环境内 [E: packages/core/src/session/cwd.ts:43] [E: packages/core/src/session/cwd.ts:49]。
- `SessionCwdInstructions.load` 在 `!discovery.project`、本地 `InstructionDiscovery` 已覆盖或环境不可用时返回 `removed`；检查 `environments.availability(id)._tag !== "Ready"` 避免为了探针 `AGENTS.md` 而唤醒冷沙箱（此时若 `instruction_state` 已有该键则返回 `unavailable`，否则返回 `removed`）[E: packages/core/src/session/cwd-instructions.ts:108] [E: packages/core/src/session/cwd-instructions.ts:111]。瞬态读取失败仅在 `instruction_state` 已记录 `core/cwd-instructions` 时返回 `unavailable`，避免离线/抖动环境阻塞首步执行 [E: packages/core/src/session/cwd-instructions.ts:97]。

## 设计动机与 gotcha

- **渲染文本冻结**：`InstructionState.commit` 把增量更新文本直接存进事件而非重放时再渲染，解耦了持久历史与 Location 作用域插件状态 [E: packages/core/src/session/instruction-state.ts:47]。
- **首轮无噪与缓存友好**：初始基线不写时间线 `system` 消息，且 `SessionContext.select` 把最易变的 `AgentInstructions` 放最后，确保用户切 agent 不击穿前方 MCP/skills/project 指令缓存 [E: packages/core/src/session/context.ts:281]。
- **`instruction_entry` 的软删除陷阱**：不能物理删除 `instruction_entry` 行，否则 `InstructionEntry.load` 不会生成 `Instructions.removed` 通知模型忘记旧上下文 [E: packages/core/src/session/instruction-entry.ts:151] [E: packages/core/src/session/instruction-entry.ts:103]。
- **非幂等键冲突**：多个源若注册相同的 `Instructions.Key`，`Instructions.combine` 会直接抛 `DuplicateKeyError` [E: packages/core/src/instructions/index.ts:130]。

## Sources

- `packages/core/src/session/context.ts`
- `packages/core/src/session/instructions.ts`
- `packages/core/src/session/cwd-instructions.ts`
- `packages/core/src/session/instruction-entry.ts`
- `packages/core/src/session/instruction-state.ts`
- `packages/core/src/session/cwd.ts`
- `packages/core/src/session/cwd-store.ts`
- `packages/core/src/instruction-discovery.ts`
- `packages/core/src/instructions/index.ts`
- `packages/core/src/session/sql.ts`

## 相关

- [V2 上下文 Epoch](../../spine/v2-context-epoch.md)
- [V2 Provider 回合](../../spine/v2-provider-turn.md)
- [历史选择与存储](./history-selection.md)
- [模型解析](./model-resolution.md)
- [Message Lowering 与媒体子系统](./message-lowering.md)
- [Projector](./projector.md)
- [Location 装配](./location-wiring.md)
- [Code Mode](../tools/codemode.md)
- [Machines 与 Environments](../execution/machines-environments.md)
- [V2 权限系统](../execution/permissions-v2.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [事件清单参考](../../reference/events.md)
