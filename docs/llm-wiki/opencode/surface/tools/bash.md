---
id: tool.bash
title: Shell 工具（原 Bash）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/shell.ts
  - packages/core/src/shell/permissions.ts
  - packages/core/src/shell/result.ts
  - packages/schema/src/shell-persistent.ts
symbols: [ShellTool, ShellPermissions, ShellResult, ShellPersistent]
related: [subsys.tools.v2, subsys.tools.output-bounding, subsys.tools.codemode, execution.shell-v2, execution.core-shell-v2, execution.permissions-v2, execution.background, execution.machines-environments, ref.tool-catalog, ref.permission-actions, ref.env-vars]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 中命令执行工具的 wire name 已从 `bash` 改为 `shell`，支持跨进程 `Tool.durable` 恢复、后台作业自动通知、`persistent` 常驻进程标记以及与 Code Mode 区分的超时语义。

## 能回答的问题

- OpenCode 2.x 的 shell 工具 wire name 是什么，直接模式与 Code Mode 下的输入/超时行为有哪些关键差异？
- `persistent: true` 在普通会话、Code Mode 和 automation 中分别如何生效？
- `shell` 如何通过 `ShellParse.scan` 与 `ShellPermissions.requests` 构造权限请求，解析失败时怎样处理？
- 后台命令、进程重启/handoff 接管（`reattach` / `reconnect`）与用户中断（`cancelled`）如何协同？
- 环境变量（`AGENT`、`OPENCODE`、`AI_AGENT`、`OPENCODE_SESSION_ID`）与 `rg` 路径如何注入？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | **`shell`**（无 `namespace`；已非 `bash`） `[E: packages/core/src/tool/plugin/shell.ts:34]` |
| Plugin ID | `opencode.tool.shell`（导出 `ShellTool.Plugin`，在 `packages/core/src/plugin/internal.ts:264` 装配） `[E: packages/core/src/tool/plugin/shell.ts:395]` |
| `codemode` 选项 | `full_codemode.enabled === true` 时为 `{ codemode: { pinned: true, description: description(shellName, true), input: CodeModePersistentInput, output: StructuredOutput } }`；否则为 `{ codemode: false }` `[E: packages/core/src/tool/plugin/shell.ts:908]` |
| `options.permission` | 未显式设置，默认复用有效工具名 `shell` |
| 动态刷新 | 订阅 `ShellSelect.Event.Updated` 后触发 `ctx.tool.reload()`，实时更新描述里的兼容 shell 名 `[E: packages/core/src/tool/plugin/shell.ts:895]` |
| 其它导出 | `DEFAULT_TIMEOUT_MS`、`CODEMODE_TIMEOUT_MS`、`CODEMODE_MAX_BYTES`、`BACKGROUND_INSTRUCTION`、`backgroundToolResult`、`reattach` `[E: packages/core/src/tool/plugin/shell.ts:359]` |

## 2. 用途定位

`ShellTool` 是模型执行命令的唯一内置入口，兼容本地与远端 paired machine 的 `Environment`。它基于 `Tool.durable` 拆分为 `start` / `wait` / `cancel` 三阶段 `[E: packages/core/src/tool/plugin/shell.ts:879]`，把命令生命周期绑定到 `Shell.Service` 与 `Job.Service`，既支持前台命令超时后无缝转为后台通知，也支持服务器重启交接后重新接管仍在运行的 daemon 进程。

## 3. 输入 Schema 表

直接模式使用 `PersistentInput`（`Input` + `ShellPersistent.inputFields`）`[E: packages/core/src/tool/plugin/shell.ts:75]`；Code Mode 使用 `CodeModePersistentInput`（省略 `background` 并覆盖 `timeout` 语义）`[E: packages/core/src/tool/plugin/shell.ts:92]`：

| 字段 | 类型 | 必填 | 默认 | 约束/差异 | 说明 |
|---|---|---|---|---|---|
| `command` | `string` | 是 | — | — | 要执行的 shell 命令 |
| `workdir` | `string`（可选） | 否 | 当前工作目录 | `kind: "directory"`，支持机器前缀 | 执行命令的工作目录 |
| `timeout` | `NonNegativeInt`（可选） | 否 | 直接前台 `120_000` ms；直接后台 `0`；Code Mode `600_000` ms | 直接前台上限 `600_000` ms 且 `0` 回退默认值；直接前台超时转为后台；`background: true` 或 Code Mode 超时会停止命令；Code Mode 下 `0` 表示不超时且无上限 | 超时时间（毫秒） `[E: packages/core/src/tool/plugin/shell.ts:557]` |
| `background` | `boolean`（可选） | 否 | `false` | 仅直接模式暴露，Code Mode schema 中已省略 | 立即转后台并在完成时自动通知 |
| `persistent` | `boolean`（可选） | 否 | `false` | 来自 `ShellPersistent.inputFields`；双模式都隐含 `background: true` 且强制把最终超时钳制为 `0`；在 `context.automation !== undefined` 时拒绝执行 | 仅当任务结束后仍需保留该进程时设为 `true` `[E: packages/schema/src/shell-persistent.ts:9]` |

## 4. 输出 Schema 与大小/截断限制

`StructuredOutput` `[E: packages/core/src/tool/plugin/shell.ts:103]`：

| 字段 | 类型 | 说明 |
|---|---|---|
| `shellID` | `string?` | 仅后台运行中出现；缺少即代表终态结果 |
| `exitCode` | `number \| null` | 退出码（`0` 成功）；运行中或被信号终止时为 `null` |
| `signal` | `string?` | 终止命令的信号名 |
| `killed` | `string?` | 无退出码时的已知原因（如 worker 重启或本地 daemon 停止） |
| `truncated` | `boolean` | 捕获输出是否被截断 |
| `fullOutputPath` | `string?` | 截断或后台流式输出时保存完整输出的文件路径 |
| `pid` | `NonNegativeInt?` | 后台运行中的进程 ID |
| `wallTimeSeconds` | `number` | 从启动起经过的秒数 |
| `output` | `string` | 合并的 stdout+stderr；后台运行中时为提示文本 |

输出上限与通知：

- 默认模型可见 `content` 与 `metadata` 保持在 `ToolOutput` 的常规上限；在 Code Mode 下，若快照发生截断且并非超时停止，`resolveOutput` 会最多按 `CODEMODE_MAX_BYTES`（`1024 * 1024`，1 MiB、`maxLines: null`）额外重读输出填充结构化 `output` `[E: packages/core/src/tool/plugin/shell.ts:717]`。
- 当 `full_codemode.enabled` 或 `context.codemode === true` 时创建 shell 会设 `retain: true`，确保已退出进程的输出在重读或重启恢复前不被回收 `[E: packages/core/src/tool/plugin/shell.ts:624]`。
- `ShellResult.notice` 按 `killed` / `timeout` / `signal`（按 `128 + signalNumber` 显示）/ 非零退出码附加提示；空输出时显示 `(no output, exit code 0)` 或 `(no output)` `[E: packages/core/src/shell/result.ts:54]`。

## 5. 权限

权限检查在 `shell.create` 的 hook 回调 `prepare` 内完成（因此能覆盖 `ShellCreateBefore` hook 改写后的 `cwd` 与 `command`）`[E: packages/core/src/tool/plugin/shell.ts:430]`：

1. 调用 `ShellPermissions.requests(access, { command, program: invocation.shell, target, policy })` `[E: packages/core/src/tool/plugin/shell.ts:451]`。
2. `ShellParse.scan` 解析命令里的子命令和目录参数 `[E: packages/core/src/shell/permissions.ts:28]`：
   - **解析成功**：生成 `external_directory` 请求（覆盖 `[target, ...directories]`）与 `shell` 请求（每个子命令一条 `resource` 和对应 `save` 模式）。
   - **解析失败**：若 agent 或 session 策略含任一 `shell` deny 规则，则直接抛 `UnverifiableError` 拒绝（防止 `eval`/动态执行绕过 deny）；否则降级为 `external_directory: ["*"]` 与 `shell: [command]`，两者 `save` 均为 `undefined`（禁止保存为永久规则） `[E: packages/core/src/shell/permissions.ts:35]`。
3. 依次对生成的每条请求执行 `permission.assert({ ...request, ...Permission.invocation(context) })`。

## 6. `execute()` 走读（`Tool.durable` 三阶段）

1. **`start`** `[E: packages/core/src/tool/plugin/shell.ts:543]`：
   - 在 `uninterruptibleMask` 内先注册 `context.cancel` 监听协程（防止启动阶段被中断导致进程孤儿化）。
   - 解析 `workdir`；对非 paired machine 在 `prepare` 中提前校验目录存在且为目录，而 paired machine 跳过预检省一次 RPC，仅在启动失败（`AppProcessError`）后补做校验 `[E: packages/core/src/tool/plugin/shell.ts:469]`。
   - 调用 `shell.create` 前注入 `AGENT=1`、`OPENCODE=1`、`AI_AGENT ||= "opencode"`、`OPENCODE_SESSION_ID = context.sessionID`；本地环境若已安装 `ripgrep`，将其目录追加到 `PATH` 末尾（不覆盖用户自有 `rg`）`[E: packages/core/src/tool/plugin/shell.ts:635]`。
   - 上报 `context.progress({ shellID: info.id })`，非 automation 场景通过 `startJob` 创建以 `shellID` 为 ID 的 `Job` 并登记到进程内 `running` Map；返回可序列化的 `DurableData`（`shellID`、`command`、`timeout`、`background`、`persistent?`、`automation`、`timeoutBackgrounds`）。
2. **`wait`** `[E: packages/core/src/tool/plugin/shell.ts:729]`：
   - 进程内命中 `running` Map 时走 `settle` `[E: packages/core/src/tool/plugin/shell.ts:751]`：
     - `background: true` 时立刻调用 `jobs.background(job.id)` 并挂载 `notifyWhenDone`，返回 `backgroundResult`。
     - 前台等待通过 `jobs.block` 与 `stopped` 竞速；若 `timeoutBackgrounds` 且超时到期，则把作业转为后台、把 shell 超时清零并挂载 `notifyWhenDone`。
     - 若用户主动中断，走 `cancelled()` 终止进程并在 `INTERRUPT_WAIT = "500 millis"` 内等待残留输出，返回带 `metadata.interrupted: true` 的 `ToolFailure` `[E: packages/core/src/tool/plugin/shell.ts:501]`。
   - 跨进程恢复（`running` Map 未命中）走 `reconnect` `[E: packages/core/src/tool/plugin/shell.ts:823]`：`persistent` 命令确保挂回后台 job 后立刻返回句柄；普通命令读取最终输出后返回。
   - Code Mode 或 automation 中若以 `timeout` 结束，抛带输出摘要与 `fullOutputPath` 的 `ToolFailure`。
3. **`cancel`** `[E: packages/core/src/tool/plugin/shell.ts:863]`：
   - 释放进程内监听协程；若 `!data.automation && shell.handoffPrepared(data.shellID)` 则保留命令供新服务器接管；否则释放保留标记并取消 job / 终止进程。

## 7. 设计动机、边界与细节

- **通知去重与 Worker 隔离**：`reattach` 通过 `WeakMap<Job.Interface, Set<ShellSchema.ID>>` 防止重连与启动清扫对同一 shell 重复注册监听 `[E: packages/core/src/tool/plugin/shell.ts:352]`；`notify` 在 Code Mode worker 关闭或会话正在停止时不发送完成通知，避免干扰已结束会话 `[E: packages/core/src/tool/plugin/shell.ts:212]`。
- **不绑定 Location 作用域的完成监听**：`notifyWhenDone` 通过 `shell.watch(...)` 挂载，即使 Location 在 daemon 命令执行期间关闭，所属会话仍能收到结束通知。
- **后台结果边界防护**：`ShellResult.notification` 对带 `jobID` 且含 `output` 的通知记录 `outputLength` 元数据，并用 `BackgroundResult.render` 包裹输出，防止命令打印伪造的退出提示 `[E: packages/core/src/shell/result.ts:82]`。

## Sources

- `packages/core/src/tool/plugin/shell.ts`
- `packages/core/src/shell/permissions.ts`
- `packages/core/src/shell/result.ts`
- `packages/schema/src/shell-persistent.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [工具输出边界](../../subsystems/tools/output-bounding.md)
- [Code Mode](../../subsystems/tools/codemode.md)
- [Shell 子系统 V2](../../subsystems/execution/shell-v2.md)
- [Core Shell 运行时 V2](../../subsystems/execution/core-shell-v2.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [后台作业子系统](../../subsystems/execution/background.md)
- [Machines 与 Environments](../../subsystems/execution/machines-environments.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
- [环境变量参考](../../reference/env-vars.md)
