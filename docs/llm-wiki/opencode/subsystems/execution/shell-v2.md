---
id: execution.shell-v2
title: Shell 工具执行（V2）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/tool/plugin/shell.ts
  - packages/core/src/session/shell.ts
symbols:
  - ShellTool.name
  - ShellTool.Plugin
  - ShellTool.Input
  - ShellTool.DEFAULT_TIMEOUT_MS
  - ShellTool.CODEMODE_TIMEOUT_MS
  - ShellTool.CODEMODE_MAX_BYTES
  - ShellTool.BACKGROUND_INSTRUCTION
  - ShellTool.backgroundToolResult
  - ShellTool.reattach
  - SessionShell.start
related:
  - tool.bash
  - execution.core-shell-v2
  - execution.permissions-v2
  - execution.background
  - subsys.tools.output-bounding
  - subsys.tools.codemode
  - execution.file-access-mutation
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `shell` 工具由插件 `ShellTool.Plugin`（wire name `"shell"`）注册为可跨进程重启恢复的 durable 工具，将权限分析（`ShellPermissions`）、进程生命周期（`Shell.Service`）、作业追踪（`Job.Service`）、持久化 shell（`ShellPersistent`）与 Code Mode 执行模式统一编排；用户侧直接执行的终端命令则走轻量入口 `SessionShell.start`。

## 能回答的问题

- `shell` 工具的 `start` / `wait` / `cancel` 三阶段 durable 协议如何保证进程重启和中断时命令不孤儿化？
- 直接前台、显式 `background: true`、持久化 `ShellPersistent`、Code Mode 与自动化（automation）五种调用模式下，超时和后台化行为分别是什么？
- `ShellTool.prepare` 如何处理 `shell.create.before` hook 改写工作目录、权限请求以及配对机器（paired machine）的延迟目录校验？
- 后台命令结束后，`notify()` 和 `reattach()` 如何向会话注入 `<background-result>` 并避免重复注册或向已关闭 worker 发通知？
- `SessionShell.start` 与 `ShellTool.Plugin` 有何职责区分？

## 职责边界

- `ShellTool.Plugin`（`id: "opencode.tool.shell"`）负责注册工具 schema、权限断言、启动前 env 注入、作业（`Job`）绑定、后台转交、超时策略、中断收尾、输出裁剪与 Code Mode 二次放大读取 [E: packages/core/src/tool/plugin/shell.ts:394]。
- 它不直接 spawn 进程或管理输出文件，而是全部委托给 `Shell.Service`（详见 [Core Shell 运行时（V2）](./core-shell-v2.md)）；作业持久化与通知排期委托给 `Job.Service`（详见 [后台作业系统](./background.md)） [E: packages/core/src/tool/plugin/shell.ts:398] [E: packages/core/src/tool/plugin/shell.ts:401]。
- `SessionShell.start` 面向会话内由用户发起的 shell 命令：它跳过 `ShellTool` 的权限弹窗与 `Job` 编排，直接以 `timeout: 0`、`metadata: { sessionID, background: true }` 在当前会话工作目录创建后台 shell，并返回 `{ info, result, output }`（输出读取上限 `1 MiB`） [E: packages/core/src/session/shell.ts:11] [E: packages/core/src/session/shell.ts:24] [E: packages/core/src/session/shell.ts:32]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/tool/plugin/shell.ts` | `ShellTool.Plugin`、`Tool.durable` 三段式执行、`reattach()`、`startJob()`、`notify()` 与 schema 装配 |
| `packages/core/src/session/shell.ts` | `SessionShell.start` 供用户触发命令使用，绑定会话原 Location 的 `Shell.Service` |

## 数据模型与运行模式

### 输入与 Durable 状态

- `Input` 字段为 `command`、`workdir`（可选）、`timeout`（可选非负整数）、`background`（可选布尔）；通过 `withPersistent()` 混入 `ShellPersistent.inputFields` 组成 `PersistentInput` [E: packages/core/src/tool/plugin/shell.ts:75] [E: packages/core/src/tool/plugin/shell.ts:90]。
- `CodeModeInput` 省略 `background`，并将 `timeout` 描述为“超时即终止并抛错”（默认 `CODEMODE_TIMEOUT_MS = 10 分钟`，`0` 为无超时），同样混入 `ShellPersistent.inputFields` [E: packages/core/src/tool/plugin/shell.ts:38] [E: packages/core/src/tool/plugin/shell.ts:92]。
- `StructuredOutput` 统一返回 `exitCode`（`null` 表示仍在运行或被信号终止）、`signal`、`killed`、`truncated`、`fullOutputPath`、`pid`、`wallTimeSeconds`、`output` 及仅后台运行期间存在的 `shellID` [E: packages/core/src/tool/plugin/shell.ts:103]。
- `DurableData` 持久化 `shellID`、`command`、`timeout`、`background`、`automation`、`timeoutBackgrounds` 及 `ShellPersistent.fields`，使 `wait` 与 `cancel` 在另一进程恢复时仍可凭 JSON 决策工作 [E: packages/core/src/tool/plugin/shell.ts:132]。

### 五种调用模式矩阵

| 模式 | 默认超时 / 上限 | `0` 含义 | 超时行为 | `Job` / 通知 |
|---|---|---|---|---|
| 直接前台 | `2 分钟` / `10 分钟` | 回落默认 `2 分钟` | 自动转后台并清零超时 | 有 `Job`，转后台后发通知 |
| 显式 `background: true` | `0` / 无上限 | 无超时 | 停止命令并上报失败 | 立即 `jobs.background()` 并通知 |
| 持久化（`ShellPersistent`） | hook 后强制钳为 `0` | 无超时 | 不超时（automation 下禁止） | 隐含 `background: true`，不阻塞会话空闲 |
| Code Mode（`full_codemode`） | `10 分钟` / 无上限 | 无超时 | 停止命令并抛 `ToolFailure` | 结构化输出可重读至 `1 MiB` |
| Automation | 同前台或显式 `background` | 前台回落默认 | 停止命令并抛 `ToolFailure`（`timeoutBackgrounds = false`） | 无 `Job`，无人接收后台通知 |

以上规则见 `start()` 与 `settle()` [E: packages/core/src/tool/plugin/shell.ts:543] [E: packages/core/src/tool/plugin/shell.ts:552] [E: packages/core/src/tool/plugin/shell.ts:566] [E: packages/core/src/tool/plugin/shell.ts:751]。

## 控制流

1. **工具注册与动态刷新**：`ShellTool.Plugin` 在 `full_codemode.enabled` 开启时将 `shell` 以 `codemode: { pinned: true, description, input: CodeModePersistentInput, output: StructuredOutput }` 暴露给 Code Mode，否则 `codemode: false`；同时订阅 `ShellSelect.Event.Updated` 调用 `ctx.tool.reload()`，让工具描述中的 shell 名称始终最新 [E: packages/core/src/tool/plugin/shell.ts:895] [E: packages/core/src/tool/plugin/shell.ts:908]。
2. **`start()`（不可中断保护窗）**：
   - 拒绝在 automation 中启动 `ShellPersistent` [E: packages/core/src/tool/plugin/shell.ts:545]。
   - 在 `uninterruptibleMask` 内先启动 `context.cancel` 监听 fiber（`stopped` Deferred），与 `access.resolve` 和 `prepare` 做 `raceFirst`，确保用户在启动或审批等待期间按停止能立即终止 [E: packages/core/src/tool/plugin/shell.ts:584] [E: packages/core/src/tool/plugin/shell.ts:593]。
   - 本地目标若已安装 `ripgrep.installed`，将其目录追加到 `PATH` 尾部（不覆盖用户自带 `rg`），并注入 `AGENT=1`、`OPENCODE=1`、`AI_AGENT ||= "opencode"` 与 `OPENCODE_SESSION_ID` [E: packages/core/src/tool/plugin/shell.ts:604] [E: packages/core/src/tool/plugin/shell.ts:633]。
   - 调用 `prepare()`：若 `shell.create.before` hook 改写了 `invocation.cwd`，以原目标环境为基准重新 `access.resolve`；调用 `ShellPermissions.requests()` 收集 `external_directory` 与 `shell` 请求并逐一 `permission.assert()` [E: packages/core/src/tool/plugin/shell.ts:438] [E: packages/core/src/tool/plugin/shell.ts:451]。
   - 本地与沙箱目标启动前即 `validateWorkdir()`；配对机器（`target.machine !== undefined && !Workspace.isID(target.machine)`）跳过前置 stat RPC 以节省 1 次 RTT，仅在 spawn 报错时补 stat 还原准确目录错误信息 [E: packages/core/src/tool/plugin/shell.ts:409] [E: packages/core/src/tool/plugin/shell.ts:469] [E: packages/core/src/tool/plugin/shell.ts:666]。
   - hook 返回后对 `timeoutBackgrounds` 分支将 `invocation.timeout` 归零（改由 `wait` 阶段的 `jobs.block` 超时触发转后台，而非直接杀死子进程）；若为持久化 shell 则同样归零 [E: packages/core/src/tool/plugin/shell.ts:652]。
   - 创建进程后上报 `context.progress({ shellID })`，非 automation 场景下调用 `startJob()`（以 `info.id` 作为 job ID，防止 Code Mode 多个子 shell 共用 tool-call ID 时相互覆盖），并在出错时释放并杀死进程 [E: packages/core/src/tool/plugin/shell.ts:298] [E: packages/core/src/tool/plugin/shell.ts:672]。
   - 将 `{ info, stopped, listener, started, timeout }` 存入进程内 `running` Map，并返回 JSON `DurableData`；若退出前已生成 `data` 且 Exit 失败，自动触发 `cancel(data)` [E: packages/core/src/tool/plugin/shell.ts:690] [E: packages/core/src/tool/plugin/shell.ts:708]。
3. **`wait()`（本进程 `settle` 或跨进程 `reconnect`）**：
   - 本进程命中 `running` Map 时进入 `settle()`：若 `data.background` 为真则立刻 `jobs.background(job.id)`、`notifyWhenDone()` 并返回 `running` 句柄；否则调用 `jobs.block()`（若 `timeoutBackgrounds` 且 `finalTimeout.value > 0`，包一层 `Effect.timeoutOption` 并在超时后执行 `jobs.background(job.id)` + `shell.timeout(info.id, 0)`）并与 `stopped` 竞速 [E: packages/core/src/tool/plugin/shell.ts:768] [E: packages/core/src/tool/plugin/shell.ts:776] [E: packages/core/src/tool/plugin/shell.ts:793]。
   - 用户主动停止触发 `cancelled()`：发 `shell.stop(id, "killed")`、最多等 `INTERRUPT_WAIT = "500 millis"` 读取当前输出、取消作业并抛出带 `metadata.interrupted: true` 的 `ToolFailure` [E: packages/core/src/tool/plugin/shell.ts:41] [E: packages/core/src/tool/plugin/shell.ts:501]。
   - 在另一进程恢复时 `running` 未命中，进入 `reconnect()`：按 `data.shellID` 调 `shell.get(id)`；若为持久化 shell，确保已通过 `reattach()` 挂回 `Job` 后直接返回仍在运行的句柄，否则等待 `finished(shell, info)` 返回结果 [E: packages/core/src/tool/plugin/shell.ts:823] [E: packages/core/src/tool/plugin/shell.ts:838]。
   - 输出放大：在 `resolveOutput()` 中，模型可见的 `content`/`metadata` 始终保持 `ToolOutput` 默认上限；仅当调用来自 Code Mode、未超时且默认结果被截断时，才向 `finished()` 重读最多 `CODEMODE_MAX_BYTES = 1 MiB`（`maxLines: null`）作为返回给脚本的结构化 `output` [E: packages/core/src/tool/plugin/shell.ts:717]。
4. **`cancel()` 与进程交接（Handoff）**：
   - 若 `!data.automation && shell.handoffPrepared(data.shellID)` 为真（服务器正在将守护进程交接给新实例），`cancel()` 直接返回不杀死命令 [E: packages/core/src/tool/plugin/shell.ts:868]。
   - 否则释放保留标记 `shell.release()`，automation 直接 `shell.stop()`，普通调用先 `jobs.cancel(shellID)`（若当前进程无 job 记录再直接 `shell.stop()`） [E: packages/core/src/tool/plugin/shell.ts:873]。
5. **`notify()` 与 `reattach()`**：
   - `notifyWhenDone()` 通过 `shell.watch()` 在服务器级作用域运行，确保 Location 关闭后仍能投递完成通知 [E: packages/core/src/tool/plugin/shell.ts:475]。
   - `notify()` 等待作业结算；对于已停止的 Code Mode worker（`CodeModeAgents.isStopping` 或 `!isOpenWorker`）或 teardown 取消且非主动取消的 worker 作业，静默确认并释放 shell 而不发射通知 [E: packages/core/src/tool/plugin/shell.ts:229]。
   - `reattach()` 使用 `WeakMap<Job.Interface, Set<ShellSchema.ID>>` 去重，防止重启恢复扫描与重连同时为同一 shell 注册两个 watcher [E: packages/core/src/tool/plugin/shell.ts:352] [E: packages/core/src/tool/plugin/shell.ts:359]。

## 设计动机与权衡

- **hook 无法切换环境**：`shell.create` 在 hook 运行前就依据请求的 `workdir` 确定了 `target.environment`；若 hook 修改了 `cwd`，`prepare()` 只在该同一环境内重新解析相对路径，源码注释明确指出当前设计不支持 hook 跨环境迁移 [E: packages/core/src/tool/plugin/shell.ts:612]。
- **持久化 shell 保留标记（`retain`）**：在 `full_codemode.enabled` 或 `context.codemode === true` 时给 `shell.create` 传入 `retain: true`，避免已退出命令在调用方读取结果前被 `Shell` 的已退出上限（25 个）淘汰；读取完毕后由 `resolveOutput()` 或 `notify()` 调用 `shell.release()` [E: packages/core/src/tool/plugin/shell.ts:624] [E: packages/core/src/tool/plugin/shell.ts:725]。
- **不轮询指令**：后台结果文本内嵌 `BACKGROUND_INSTRUCTION`，明确告知模型禁止反复 sleep 读取输出文件轮询，系统会在命令结束后自动唤醒会话 [E: packages/core/src/tool/plugin/shell.ts:43]。

## Gotchas

- `startJob()` 内在 `Effect.onInterrupt` 时同样检查 `shell.handoffPrepared(info.id)`，防止服务热重启中断 job fiber 时误杀待交接的守护进程命令 [E: packages/core/src/tool/plugin/shell.ts:321]。
- `start()` 内 `validateWorkdir` 对配对机器的失败补查中，`Environment.Failed` 会被吞掉并回退抛出原 `AppProcessError`，避免网络瞬断遮蔽真实启动错误 [E: packages/core/src/tool/plugin/shell.ts:666]。
- `SessionShell.start` 显式用 `instances.provide(input.session)` 在创建时绑定原 `Shell.Service`，即使会话之后切换 Location，完成监听与输出读取仍指向原始 shell [E: packages/core/src/session/shell.ts:19] [E: packages/core/src/session/shell.ts:28]。

## Sources

- `packages/core/src/tool/plugin/shell.ts`
- `packages/core/src/session/shell.ts`

## 相关

- [Bash/Shell 工具](../../surface/tools/bash.md)
- [Core Shell 运行时（V2）](./core-shell-v2.md)
- [权限系统（V2）](./permissions-v2.md)
- [后台作业系统](./background.md)
- [工具输出边界与截断](../tools/output-bounding.md)
- [Code Mode](../tools/codemode.md)
- [文件访问与变更](./file-access-mutation.md)
