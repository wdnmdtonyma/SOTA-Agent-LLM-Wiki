---
id: spine.trace-tool-call
title: 端到端走读：本地工具与 Code Mode 调用
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session/runner/step.ts
  - packages/core/src/session/runner/publish-stream-event.ts
  - packages/core/src/tool.ts
  - packages/core/src/tool/runtime.ts
  - packages/core/src/tool/plugin/read.ts
  - packages/core/src/tool/model-policy.ts
  - packages/core/src/tool-output.ts
  - packages/core/src/codemode/tool.ts
symbols: [SessionStep, Tool, ReadTool, ToolOutput, CodeModeTool, modelTools]
related:
  - spine.v2-provider-turn
  - subsys.tools.v2
  - subsys.tools.codemode
  - subsys.tools.output-bounding
  - tool.read
  - tool.execute
  - execution.permissions-v2
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 在 OpenCode 2.6.7 中，工具执行分为「直接工具（如 `read`、`edit`、`write`/`patch`、`shell`）」与「Code Mode 沙盒（`execute`）」。无论哪种路径，完整的 `tool-call` 都必须先落盘 `Tool.Called` 才启动副作用；所有调用统一经过 `tool.execute.before`、Schema 校验、权限断言、`tool.execute.after`、图片归一化与 `ToolOutput.truncate`（默认 2,000 行 / 50 KiB），完成后由下一 Step 重载历史继续推理。

## 能回答的问题

1. `Tool.snapshot` 如何决定哪些工具直接暴露给模型、哪些收进 Code Mode `execute`？
2. `SessionStep` 收到 `tool-call` 到启动本地 fiber 之间有怎样的持久化顺序不变量？
3. 一次直接 `read` 调用经过哪些权限、附件、大小限制与嵌套 `AGENTS.md` 发现步骤？
4. Code Mode `execute` 如何在受限 JS 运行时中调起嵌套工具（`tools.read(...)`）并支持持久 `durable` 跨重启？
5. 用户在权限弹窗拒绝某个工具调用时，同一 Step 里的并发兄弟调用会怎样处理？

## 工具执行双路径流程图

```mermaid
flowchart TD
  Event["llm.stream 产出 tool-call<br/>(providerExecuted = false)"]
  Called["publisher.publish(event)<br/>落盘 SessionEvent.Tool.Called"]
  Fork["forkScoped 并发工具 Fiber<br/>(uninterruptibleMask)"]
  Before["Tool.snapshot.execute()<br/>beforeExecute (tool.execute.before hook)<br/>支持参数修复与工具改名"]
  Branch{"目标工具为 execute 或<br/>未直出的 Code Mode 工具?"}
  Direct["直接工具 (如 ReadTool)<br/>decode → permission.assert<br/>→ execute → discover AGENTS.md"]
  CM["CodeModeTool (execute)<br/>prepare(输入块+编译) → runDurable(full_codemode)<br/>→ 受限 JS 调用 tools.read() (nested call)"]
  After["complete(): tool.execute.after<br/>+ normalizeImages"]
  Trunc["ToolOutput.truncate()<br/>(默认上限 2,000 行 / 50 KiB)"]
  Pub["publisher.toolExecution() → Tool.Success<br/>或 failTool() → Tool.Failed"]
  EndStep["全部 fiber raceAll 结算 → Step.Ended<br/>(needsContinuation = true)"]
  Next["下一 Step 从 SQLite 重载历史继续"]

  Event --> Called --> Fork --> Before --> Branch
  Branch -- 否 --> Direct --> After
  Branch -- 是 --> CM --> After
  After --> Trunc --> Pub --> EndStep --> Next
```

## 分步走读：路径 A（直接 `read` 工具）

1. **快照与工具策略**（`packages/core/src/tool.ts`、`packages/core/src/tool/model-policy.ts`）：`SessionContext.select` 先用 `modelTools` 根据模型与旗标过滤（如 GPT-5+ 用 `patch` 隐藏 `edit`/`write`，其余模型隐藏 `patch`；`full_codemode` 开启时隐藏 `glob`/`grep`）[E: packages/core/src/tool/model-policy.ts:10]。`Tool.snapshot` 将标记为默认 Code Mode 且未被 `keepDirect` 的工具装入 `codemodeEntries`（并按需缓存 catalog）[E: packages/core/src/tool.ts:633]。
2. **先落盘后执行**（`packages/core/src/session/runner/step.ts`）：`llm.stream` 产出完整 `tool-call` 后，`publisher.publish(event)` 先将 `SessionEvent.Tool.Called` 原子写入 SQLite（记录输入参数与 `executed: false`）[E: packages/core/src/session/runner/publish-stream-event.ts:523]。仅在此发布完成后，`SessionStep.attempt` 才 fork 工具 fiber [E: packages/core/src/session/runner/step.ts:146]。
3. **前置钩子与参数解码**（`packages/core/src/tool.ts`、`packages/core/src/tool/runtime.ts`）：`execute` 先触发 `tool.execute.before`（允许插件修改 `input` 或重定向 `event.tool`）[E: packages/core/src/tool.ts:258] [E: packages/core/src/tool.ts:375]。随后 `runtime.ts` 的 `execute` 调用 `decode`（支持 Effect Schema、JSON Schema 缓存和 Standard Schema）验证输入，并把任何插件异常规范化为 `Tool.Error`——而权限拒绝（`DeclinedError`/`CancelledError`）与提问取消刻意通过 defect 通道穿透 [E: packages/core/src/tool/runtime.ts:88] [E: packages/core/src/tool/runtime.ts:131]。
4. **执行 `ReadTool`**（`packages/core/src/tool/plugin/read.ts`）：
   - `access.authorizeRead(input.path, context)` 内部通过 `permission.assert` 完成路径授权；若为 `skill://` 虚拟 URI，则依次校验 `skill` 与 `read` 权限并挂载内存驱动读取 [E: packages/core/src/tool/plugin/read.ts:70] [E: packages/core/src/tool/plugin/read.ts:134]。
   - 调用 `ReadToolFileSystem.read` 读取文本/目录/图片/PDF（单页上限 `MAX_READ_LINES` / `MAX_READ_BYTES`）；若 `Environment.NotFound`，会尝试同目录下大小写不敏感的唯一匹配文件 [E: packages/core/src/tool/plugin/read.ts:111] [E: packages/core/src/tool/plugin/read.ts:209]。
   - 读取成功后顺带调用 `sessionInstructions.discover(...)` 向上探查嵌套 `AGENTS.md`/`CLAUDE.md` 并注入为 `SessionEvent.Synthetic`（失败不阻断 `read`）[E: packages/core/src/tool/plugin/read.ts:164]。
5. **后置钩子、截断与落盘**：工具返回后走 `complete()` 触发 `tool.execute.after` 并执行 `normalizeImages`（校验 base64/magic bytes、调用 `Image.Service.normalize`）[E: packages/core/src/tool.ts:280]。回到 `SessionStep` 后经过 `toolOutput.truncate`（默认 `MAX_LINES = 2_000`、`MAX_BYTES = 50 * 1024`，超限写入 `tool-output` 保留 7 天）[E: packages/core/src/session/runner/step.ts:163] [E: packages/core/src/tool-output.ts:14]。最后 `publisher.toolExecution` 发布 `SessionEvent.Tool.Success`（若 `Tool.Error` 则截断错误消息后发 `Tool.Failed`）[E: packages/core/src/session/runner/step.ts:166] [E: packages/core/src/session/runner/publish-stream-event.ts:616]。

## 分步走读：路径 B（Code Mode `execute` 调用）

1. **工具路由与 `handoff` 门禁**（`packages/core/src/tool.ts`）：当 `event.tool === "execute"`（或模型直接调用了一个只暴露在 Code Mode catalog 里的工具名）时，若 `full_codemode` 开启且正处于 `ServerHandoff`，直接拒绝新脚本启动以免在交接途中孤儿化 [E: packages/core/src/tool.ts:736]。随后在启动 `CodeModeJob` 之前先用 `CodeModeTool.prepare` 解析 `@input:` 文本块并编译 JS，语法错误即时失败不创建后台 job [E: packages/core/src/tool.ts:773]。
2. **持久三阶段执行（`full_codemode`）**：`CodeModeTool.create` 为 `execute` 提供 `start` / `wait` / `cancel` 三阶段（`Tool.durable`）[E: packages/core/src/codemode/tool.ts:1099]。`Tool.executeTool` 的 `runDurable` 在 `start` 返回 `runID` 后先发布 `SessionEvent.Tool.Durable` 把 `runID` 存进 running part，再进入可中断的 `wait`，若失败/非 handoff 中断则调 `cancel` [E: packages/core/src/tool.ts:338]。
3. **沙盒内嵌套工具调用**：脚本在受限运行时内经 `tools.<ns>.<tool>(input)` 调用注册工具（例如 `tools.read(...)`），通过 `adaptTool` 转发到 `Run.executeTool` [E: packages/core/src/codemode/tool.ts:1362]。每个嵌套调用分配独立 `call_...` ID，并调 `permission.nested(id, parent.id)` 让权限提示归属到外层 `execute` 调用上 [E: packages/core/src/tool.ts:389]。
4. **内层持久工具与幂等重放**：`durableRunner` 会把内层持久调用的 `{ callID, input, data }` 序列化进脚本快照，以便跨服务重启 `wait`；而标记了 `codemode.idempotent: true` 的调用（如 `read`）在中断恢复时可重跑，并复用首轮记录的 `tool.execute.before` 结果避免重复触发钩子 [E: packages/core/src/tool.ts:382] [E: packages/core/src/tool.ts:439]。
5. **结果聚合与 REPL 持久化**：`formatResult` 将返回值、警告、日志及内层 `toolCalls` 摘要（每个参数有 `16_000` 字符头与总计 `1_000_000` 字符显示预算）拼为 compact JSON [E: packages/core/src/codemode/tool.ts:1539]。若启用 `codemode_repl`，顶层变量/函数/类在 `CodeModeRepl`（进程上限 `64` 个暖会话 / `256 MiB` 软预算）中跨 `execute` 保留 [E: packages/core/src/codemode/repl.ts:21]。

## 并发失败与交互取消

- `SessionStep` 用 `raceAll` 监听全部本地工具 fiber：一旦某工具抛出未捕获缺陷或交互拒绝（`Permission.DeclinedError` / `QuestionTool.CancelledError`），立刻调用 `stopTools` 停止兄弟工具 [E: packages/core/src/session/runner/step.ts:206] [E: packages/core/src/session/runner/step.ts:227]。
- 若任一工具是用户主动拒绝，则发布 `"The user declined this tool call"` 失败事件、调用 `stopReason("user")` 并中断整个执行；否则若因 Location 关闭被取消，返回 `Outcome.Completed({ needsContinuation: true })` 交由新 Location 接续 [E: packages/core/src/session/runner/step.ts:408] [E: packages/core/src/session/runner/step.ts:411]。
- 所有本地调用结算完毕后，因 `needsContinuation === true`，下一轮 `advanceToStep` 会从 SQLite 重新读取含工具结果的新历史并再次发起 `llm.stream`。

## 深入阅读

- 单 Step 循环：[v2-provider-turn.md](./v2-provider-turn.md)
- Tools V2 子系统：[v2.md](../subsystems/tools/v2.md)
- Code Mode 子系统：[codemode.md](../subsystems/tools/codemode.md)
- 输出截断机制：[output-bounding.md](../subsystems/tools/output-bounding.md)
- Read 工具：[read.md](../surface/tools/read.md)
- Execute 工具：[execute.md](../surface/tools/execute.md)
- 权限 V2：[permissions-v2.md](../subsystems/execution/permissions-v2.md)

## Sources

- `packages/core/src/session/runner/step.ts`
- `packages/core/src/session/runner/publish-stream-event.ts`
- `packages/core/src/tool.ts`
- `packages/core/src/tool/runtime.ts`
- `packages/core/src/tool/plugin/read.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/core/src/tool-output.ts`
- `packages/core/src/codemode/tool.ts`
- `packages/core/src/codemode/repl.ts`

## 相关

- [v2-provider-turn.md](./v2-provider-turn.md)
- [v2.md](../subsystems/tools/v2.md)
- [codemode.md](../subsystems/tools/codemode.md)
- [output-bounding.md](../subsystems/tools/output-bounding.md)
- [read.md](../surface/tools/read.md)
- [execute.md](../surface/tools/execute.md)
- [permissions-v2.md](../subsystems/execution/permissions-v2.md)
