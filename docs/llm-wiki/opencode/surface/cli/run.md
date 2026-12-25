---
id: cli.run
title: 非交互 run 与极简交互 mini 前端
kind: surface
tier: T1
v: v2
source:
  - packages/cli/src/run/run.ts
  - packages/cli/src/run/noninteractive.ts
  - packages/cli/src/run/ui.ts
  - packages/cli/src/mini.ts
  - packages/cli/src/mini-host.ts
  - packages/cli/src/commands/handlers/run.ts
  - packages/cli/src/commands/handlers/mini.ts
symbols: [runNonInteractive, runNonInteractivePrompt, UI, runMini, createMiniConnection, resolveMiniTarget, createMiniHost, usingInteractiveStdin]
related: [cli.commands, cli.lildax-framework, tui.run-scrollback, spine.cli-to-session, execution.permissions-v2]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/cli/src/run/` 实现 `opencode run` 的一次性非交互执行（文件附件、stdin 合并、事件流消费、自动拒绝/批准权限、后台作业等待与取消、JSONL/文本双输出）；`packages/cli/src/mini.ts` 与 `mini-host.ts` 实现 `opencode mini` 极简交互终端宿主页，将终端 I/O、编辑器、信号、模型偏好与诊断跟踪注入 `@opencode/tui/mini`。

## 能回答的问题

- `opencode run` 如何处理位置参数与管道 stdin 的同时存在，附件文件有什么大小与类型限制？
- `runNonInteractivePrompt` 如何实现 `admitting → running → settling → waiting for jobs → done` 状态机并决定退出码？
- 非交互模式下遇到权限请求、`question` 表单与 MCP elicitation 表单时分别怎么处理？
- 为什么 `opencode run` 用 `autostart: false`，而 `opencode mini` 用 `mismatch: "replace"`？
- 当管道占用 `process.stdin` 时，`opencode mini` 如何重新打开控制终端进行交互输入？

## `opencode run` 入口与输入准备（`run/run.ts`）

`handlers/run.ts` 调用 `ServerConnection.resolve({ autostart: false })`：若后台服务已在运行则复用，否则拉起一次性私有 standalone 服务，避免残留新的后台进程 [E: packages/cli/src/commands/handlers/run.ts:10]。`SIGINT`/`SIGTERM` 通过 `AbortSignal` 传给 `runNonInteractive`，等待会话和后台作业取消完毕后再退出 [E: packages/cli/src/commands/handlers/run.ts:17]。

- **参数校验**：`--fork` 必须搭配 `--continue` 或 `--session`；`--worktree` 创建新会话且与 `--continue`/`--session` 互斥 [E: packages/cli/src/run/run.ts:56] [E: packages/cli/src/run/run.ts:61]。
- **stdin 合并**：非 TTY 时，若无位置参数则完整读取 `readStdin`；若有位置参数则调用 `readStdinIfReady(1000ms)` 防止 spawn 默认打开的静默管道挂住进程 [E: packages/cli/src/run/run.ts:52] [E: packages/cli/src/run/run.ts:62]。
- **附件处理（`prepareFile`）**：用 `O_RDONLY | O_NONBLOCK` 打开防止 FIFO 阻塞；仅接受普通文件且上限 `10 MiB` [E: packages/cli/src/run/run.ts:51] [E: packages/cli/src/run/run.ts:156] [E: packages/cli/src/run/run.ts:163]。图片与 PDF 转为 `data:<mime>;base64,...` 附件，有效 UTF-8 文本以 `<file name="...">...</file>` 内联拼接到消息正文 [E: packages/cli/src/run/run.ts:174] [E: packages/cli/src/run/run.ts:182]。
- **Client 与目标解析**：创建带 `noTimeoutFetch` 的 `OpenCode` 客户端（规避 Bun 默认 5 分钟超时断流）；可选创建 git worktree 后调用 `resolveSessionTarget`，若带 `--archived` 则在首条 prompt 前归档新会话或 fork 会话 [E: packages/cli/src/run/run.ts:80] [E: packages/cli/src/run/run.ts:121]。
- **终端输出**：`run/ui.ts` 向 **stderr** 输出文本进度、工具行和错误（`format: "json"` 时错误与事件走 stdout JSONL），`UI.empty()` 用模块级 `blank` 标记避免连续空行 [E: packages/cli/src/run/ui.ts:10] [E: packages/cli/src/run/run.ts:219]。

## 非交互执行状态机（`run/noninteractive.ts`）

`runNonInteractivePrompt` 先订阅 SSE 事件流，再按固定阶段驱动单条 prompt（`delivery: "steer"`）[E: packages/cli/src/run/noninteractive.ts:61] [E: packages/cli/src/run/noninteractive.ts:227]：

1. **Admitting**：若指定 `agent`/`model` 先执行切换；启动事件消费循环 `consume()` 并投递消息（ID 预生成以便精确匹配 `session.inbox.delivered`）[E: packages/cli/src/run/noninteractive.ts:167] [E: packages/cli/src/run/noninteractive.ts:218]。同时主动拉取已积压的 pending permissions、session forms 与（仅 `standalone` 模式下）global forms [E: packages/cli/src/run/noninteractive.ts:231]。
2. **权限与表单自动处理**：
   - 权限询问（仅限本会话及其子孙树）：若 `auto`（含 `--yolo`/`--dangerously-skip-permissions`）且 `request.metadata?.required !== true`，回复 `once`；否则打印告警并 `reject`（附带提示反馈文本）[E: packages/cli/src/run/noninteractive.ts:53] [E: packages/cli/src/run/noninteractive.ts:96]。
   - 表单请求：`metadata.kind === "question"` 时取消并回传 `QUESTION_CANCELLED_FEEDBACK` 允许模型合理假设并继续；其他表单（如 MCP elicitation）仅在 `standalone` 且同目录时取消，并记为 `state.failure` 令 run 失败 [E: packages/cli/src/run/noninteractive.ts:50] [E: packages/cli/src/run/noninteractive.ts:117] [E: packages/cli/src/run/noninteractive.ts:123]。
3. **Running → Settling → Background Wait**：等待 `experimental.session.wait` 返回并检查投影消息中是否出现本 prompt 之后的 `idle` 标记或终局事件 [E: packages/cli/src/run/noninteractive.ts:246]。随后扫描 `experimental.job.list({ descendants: true })` 中启动时间晚于 admission 的**非持久**任务（忽略 `kind === "shell" && persistent === true`）；若任务已清但 inbox 仍有项且无活动会话，最多等待 `INBOX_GRACE_MS = 2000ms` 观察是否唤醒 [E: packages/cli/src/run/noninteractive.ts:48] [E: packages/cli/src/run/noninteractive.ts:184] [E: packages/cli/src/run/noninteractive.ts:199]。
4. **Abort / Cancelling**：收到 abort 后置 `phase = "cancelling"`，若消息尚未晋升则取消 inbox 项，并发中断当前会话及全部 `shell`/`subagent`/`codemode` 任务，并在循环内持续中断被取消通知重新唤醒的新执行（忽略无法通过 API 取消的 `image`/`video` 任务）[E: packages/cli/src/run/noninteractive.ts:268] [E: packages/cli/src/run/noninteractive.ts:271] [E: packages/cli/src/run/noninteractive.ts:288]。
5. **Reconcile 与退出码**：在 `finally` 中停止本轮启动的持久 shell [E: packages/cli/src/run/noninteractive.ts:206] [E: packages/cli/src/run/noninteractive.ts:312]。调用 `render.reconcile(settled.messages)` 补打最后可能漏掉的实时事件；退出码严格依据 `finalError`（优先 `state.failure`，其次本 prompt 后首条 `idle` 标记，若等待过后台作业则扩展到后续被唤醒回合中的首个非 `succeeded` 结果）[E: packages/cli/src/run/noninteractive.ts:318] [E: packages/cli/src/run/noninteractive.ts:327]。

### JSON 事件输出类型

`format: "json"` 时 stdout 逐行输出带 `type`、`timestamp`、`sessionID` 的 JSON 对象：`step_start`、`step_finish`、`text`、`reasoning`（仅 `--thinking`）、`tool_use`、`retry`、`background_wait`、`error` [E: packages/cli/src/run/noninteractive.ts:375] [E: packages/cli/src/run/noninteractive.ts:413] [E: packages/cli/src/run/noninteractive.ts:446] [E: packages/cli/src/run/noninteractive.ts:465]。

## `opencode mini` 与宿主能力（`mini.ts` + `mini-host.ts`）

`handlers/mini.ts` 要求 stdout 必须是 TTY，随后以 `mismatch: "replace"` 解析后台服务，并把 TUI 配置中 `mini.replay`（默认 `true`）与 `mini.replay_limit` 合并进 `runMini` [E: packages/cli/src/commands/handlers/mini.ts:12] [E: packages/cli/src/commands/handlers/mini.ts:31]。

- **控制终端抢救（`resolveInteractiveStdin`）**：当 `process.stdin` 被管道占用（非 TTY）时，先读取管道内容合并为 `initialInput`，再打开 `/dev/tty`（Windows 为 `CONIN$`）作为真正的交互 `ReadStream`，退出时由 `usingInteractiveStdin` 清理销毁 [E: packages/cli/src/mini.ts:38] [E: packages/cli/src/mini-host.ts:95] [E: packages/cli/src/mini-host.ts:118]。
- **断线重连（`resolveMiniTarget`）**：仅当存在托管服务 `reconnect` 且抛出 `ClientError`（`reason === "Transport"`）时，以 250ms 间隔重连并重新解析目标会话 [E: packages/cli/src/mini.ts:160] [E: packages/cli/src/mini.ts:171]。
- **宿主能力对象（`createMiniHost`）**：向 `@opencode/tui/mini` 提供版本、终端 `stdin`/`stdout`、文件读取、按需导入 `@opencode/tui/editor`、用户主目录、`SIGINT`/`SIGUSR2` 订阅、TTFD 计时（`OPENCODE_SHOW_TTFD`）、直连跟踪日志（`OPENCODE_DIRECT_TRACE` 写入 `<log>/direct/*.jsonl`）以及持久化在 `<state>/model.json` 的模型 variant 偏好仓储 [E: packages/cli/src/mini-host.ts:18] [E: packages/cli/src/mini-host.ts:47] [E: packages/cli/src/mini-host.ts:130]。

## Sources

- `packages/cli/src/run/run.ts`
- `packages/cli/src/run/noninteractive.ts`
- `packages/cli/src/run/ui.ts`
- `packages/cli/src/mini.ts`
- `packages/cli/src/mini-host.ts`
- `packages/cli/src/commands/handlers/run.ts`
- `packages/cli/src/commands/handlers/mini.ts`

## 相关

- [cli.commands](./commands.md) — `run` 与 `mini` 参数目录
- [cli.lildax-framework](./lildax-framework.md) — `ServerConnection`、`Standalone` 与退出截止时间
- [tui.run-scrollback](../../subsystems/tui/run-scrollback.md) — `@opencode/tui/mini` 滚动回放与渲染器
- [spine.cli-to-session](../../spine/cli-to-session.md) — CLI 到会话执行的完整链路
- [execution.permissions-v2](../../subsystems/execution/permissions-v2.md) — 权限请求、`required` 标记与回复语义
