---
id: tui.run-scrollback
title: opencode run 非交互流式输出与 opencode mini 滚屏模式
kind: subsystem
tier: T2
v: v2
source:
  - packages/cli/src/commands/handlers/run.ts
  - packages/cli/src/run/run.ts
  - packages/cli/src/run/noninteractive.ts
  - packages/cli/src/run/ui.ts
  - packages/cli/src/commands/handlers/mini.ts
  - packages/cli/src/mini.ts
  - packages/cli/src/mini-host.ts
  - packages/tui/src/mini/index.ts
  - packages/tui/src/mini/runtime.ts
  - packages/tui/src/mini/stream-v2.transport.ts
symbols: [runNonInteractive, runNonInteractivePrompt, reportRunError, mergeInput, parseRunModel, runMini, createMiniConnection, resolveMiniTarget, validateMiniTerminal, createMiniHost, resolveInteractiveStdin, usingInteractiveStdin, runMiniFrontend, runInteractiveDeferredMode, createSessionTransport]
related: [tui.architecture, tui.runtime-hosting, cli.run, cli.commands, spine.cli-to-session, execution.permissions-v2, ref.events]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 除了全屏 TUI，OpenCode `2.6.7` 提供两种轻量终端形态：`opencode run`（`packages/cli/src/run/`，非交互流式输出或 JSONL 事件模式，严格依赖首个 `idle` marker 决定退出码）与 `opencode mini`（`packages/cli/src/mini*.ts` + `packages/tui/src/mini/` 40 个文件，底栏交互输入、对话直接打印到终端 scrollback），两者均通过 `@opencode/tui/mini/tool` 与 `@opencode/client/promise` 复用同一服务端协议 [E: packages/cli/src/run/run.ts:11] [E: packages/cli/src/run/noninteractive.ts:343] [E: packages/cli/src/mini.ts:34] [E: packages/tui/src/mini/index.ts:1]。

## 能回答的问题

- `opencode run` 如何处理参数+管道 `stdin` 合并、文件附件（`10 MiB` 上限）、`--worktree` 与 `--archived`？
- `runNonInteractivePrompt()` 的生命周期如何覆盖后台任务等待、`--auto` 自动审批、表单取消、`reconcile` 补打与 `SIGINT`/`SIGTERM` 级联取消？
- `opencode run --format json` 的退出码与 `error` 输出由什么唯一决定？
- `opencode mini` 如何在管道 `stdin` 场景下打开 `/dev/tty`（Windows 为 `CONIN$`）维持交互输入？
- `mini-host.ts` 向 `packages/tui/src/mini/runtime.ts` 注入了哪些宿主能力（含 `OPENCODE_DIRECT_TRACE` 与 `OPENCODE_SHOW_TTFD`）？

## 职责边界

- **所属层**：轻量终端入口与非交互执行宿主层（`v: v2`）。命令参数表见 [cli.run](../../surface/cli/run.md) 与 [cli.commands](../../surface/cli/commands.md)；全屏 TUI 与后台服务选举见 [tui.runtime-hosting](./runtime-hosting.md)。
- **共享边界**：`packages/cli/src/mini.ts` 与 `mini-host.ts` 只持有 Node/Bun 宿主能力（TTY、`fs`、`process.stdout`、信号与 trace），渲染和交互循环位于 `@opencode/tui/mini`（`packages/tui/src/mini/`，共 `40` 个源文件）；`packages/cli/src/run/` 直接导入 `@opencode/tui/mini/tool` 的 `toolInlineInfo` 与 `toolOutputText` 复用工具摘要格式化 [E: packages/cli/src/mini-host.ts:129] [E: packages/cli/src/run/run.ts:11] [E: packages/cli/src/run/noninteractive.ts:17]。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/cli/src/commands/handlers/run.ts` | `run` 命令 handler，懒加载 `run/run.ts` [E: packages/cli/src/commands/handlers/run.ts:6] |
| `packages/cli/src/run/run.ts` | 242 行：参数校验、管道输入合并（`1000ms` 宽限）、附件校验/读取（`10 MiB` 上限）、worktree 创建、工具文本输出 [E: packages/cli/src/run/run.ts:46] |
| `packages/cli/src/run/noninteractive.ts` | 707 行：`runNonInteractivePrompt()` 状态机、权限/表单自动响应、后台 job 追踪、`reconcile` 与取消 [E: packages/cli/src/run/noninteractive.ts:70] |
| `packages/cli/src/run/ui.ts` | 27 行 ANSI 样式与 `stderr` 输出工具 `UI` [E: packages/cli/src/run/ui.ts:1] |
| `packages/cli/src/commands/handlers/mini.ts` | `mini` 命令 handler，懒加载 `mini.ts` [E: packages/cli/src/commands/handlers/mini.ts:9] |
| `packages/cli/src/mini.ts` | 219 行：`runMini()`、TTY 校验、`createMiniConnection()`、`resolveMiniTarget()` 断网重连循环 [E: packages/cli/src/mini.ts:34] |
| `packages/cli/src/mini-host.ts` | 172 行：`resolveInteractiveStdin()`、`usingInteractiveStdin()`、`createMiniHost()` 与诊断 trace [E: packages/cli/src/mini-host.ts:9] |
| `packages/tui/src/mini/index.ts` | 导出 `MiniFrontendInput` 与 `runMiniFrontend()` [E: packages/tui/src/mini/index.ts:1] |
| `packages/tui/src/mini/runtime.ts` | 1,117 行：`runInteractiveDeferredMode()` 主编排（先首绘再解析会话、配置、目录与事件流）[E: packages/tui/src/mini/runtime.ts:1088] |
| `packages/tui/src/mini/stream-v2.transport.ts` | `createSessionTransport()` 与 `formatUnknownError()` [E: packages/tui/src/mini/stream-v2.transport.ts:175] [E: packages/tui/src/mini/stream-v2.transport.ts:490] |

## 控制流

### A. `opencode run`（非交互执行）

1. **输入与附件准备（`run.ts`）**：
   - 校验 `--fork` 必须搭配 `--continue` 或 `--session`；`--worktree` 不能与 `--continue`/`--session` 组合 [E: packages/cli/src/run/run.ts:55]。
   - 有消息位置参数且 `stdin` 非 TTY 时，用 `readStdinIfReady(PIPED_INPUT_GRACE_MS, signal)`（`1000ms`）探测管道数据，避免子进程继承了静默开放的 `stdin` 导致永久挂起；无消息参数时则完整 `readStdin(signal)` [E: packages/cli/src/run/run.ts:60]。
   - 附件使用 `O_RDONLY | O_NONBLOCK` 打开以防 FIFO 阻塞，拒绝目录、特殊文件和超过 `10 MiB`（`10 * 1024 * 1024`）的文件；纯文本包裹为 `<file name="...">...</file>` 内联，图片/PDF/二进制转为 `data:<mime>;base64,...` 附件 [E: packages/cli/src/run/run.ts:51] [E: packages/cli/src/run/run.ts:163]。
   - 构造客户端时强制传入 `noTimeoutFetch`，防止 Bun 默认 5 分钟请求超时切断长会话 SSE 流 [E: packages/cli/src/run/run.ts:81]。
   - `--archived` 会在首条 prompt 入队**之前**设置，避免本次一次性运行以 working/finished 状态打扰 inbox [E: packages/cli/src/run/run.ts:125]。
2. **核心状态机（`noninteractive.ts`）**：`admitting → running → settling → waiting for this prompt's jobs → done`；任一状态收到 `SIGINT`/`SIGTERM` 转入 `cancelling → done` [E: packages/cli/src/run/noninteractive.ts:59]。
   - **归属与审批**：通过 `ownsSession()` 递归检查 `parentID` 仅响应本会话树内的 `permission.asked` 与 `form.created`；`--auto` 仅自动批准 `metadata.required !== true` 的权限请求，其余自动拒绝并附反馈文本；`question` 表单自动取消并提示模型合理假设继续，其它表单取消后记录失败 [E: packages/cli/src/run/noninteractive.ts:90]。`"global"` MCP elicitation 仅在 `standalone` 模式且目录匹配时由本 run 取消 [E: packages/cli/src/run/noninteractive.ts:123]。
   - **后台任务等待**：`background()` 过滤 `job.time.started >= since` 且排除 `persistent: true` 的 shell（但在 `finally` 里由 `stopPersistentShells()` 主动取消本 run 残留的持久 shell），再依次检查 `experimental.job.list` → `session.inbox.list` → `session.active`；未触发唤醒的剩余 inbox 项最多宽限 `INBOX_GRACE_MS = 2_000` [E: packages/cli/src/run/noninteractive.ts:56] [E: packages/cli/src/run/noninteractive.ts:192]。
   - **收敛与退出码**：运行结束后先用 `reconcile(settled.messages)` 补打漏掉的流式事件，再由 `finalError()` 判定退出码：仅检查本次 prompt 之后的第一个 `idle` marker（若等待过后台任务则检查其全部唤醒 outcome）[E: packages/cli/src/run/noninteractive.ts:343] [E: packages/cli/src/run/noninteractive.ts:622]。
   - **取消阶段**：`cancelling` 会持续监听新启动的 `session.execution.started` 并立即 interrupt，同时取消未 promoted 的 inbox 项、shell、subagent 与 codemode job；图片/视频任务因 API 不支持取消而不阻塞退出 [E: packages/cli/src/run/noninteractive.ts:288]。
3. **JSON 与默认输出**：`--format json` 向 `stdout` 按行发射 `step_start`、`step_finish`、`text`、`reasoning`、`tool_use`、`retry`、`background_wait`、`error` 事件；默认模式通过 `UI.println` 输出至 `stderr`（非 TTY 正文文本除外，写往 `stdout`）[E: packages/cli/src/run/ui.ts:10] [E: packages/cli/src/run/noninteractive.ts:435] [E: packages/cli/src/run/noninteractive.ts:496]。

### B. `opencode mini`（scrollback 交互底栏）

1. **终端与输入校验**：`validateMiniTerminal()` 要求 `stdout.isTTY`；`--replay-limit` 必须是正整数；`--fork` 必须搭配 `--continue` 或 `--session` [E: packages/cli/src/mini.ts:185]。
2. **控制终端恢复（`mini-host.ts`）**：若 `stdin` 非 TTY（如 `echo "fix it" | opencode mini`），`resolveInteractiveStdin()` 打开 `/dev/tty`（Windows 为 `CONIN$`）作为交互键盘输入流，并用 `usingInteractiveStdin()` 在退出时确保销毁；同时将管道内容与 `--prompt` 合并作为 `initialInput` [E: packages/cli/src/mini-host.ts:92] [E: packages/cli/src/mini.ts:38]。
3. **宿主能力注入**：`createMiniHost()` 装配 `terminal.stdin`、`stdout.write`、`files.readText`、懒加载 `@opencode/tui/editor` 的 `editor.open`、`SIGINT`/`SIGUSR2` 订阅、基于 `model.json` 的 variant 偏好仓库、TTFD 计时开关（`OPENCODE_SHOW_TTFD`）以及写入 `<log>/direct/<stamp>-<pid>.jsonl` 与 `latest.json` 的诊断 trace（`OPENCODE_DIRECT_TRACE`）[E: packages/cli/src/mini-host.ts:46] [E: packages/cli/src/mini-host.ts:129]。
4. **目标解析与重连**：`resolveMiniTarget()` 在遇到 `ClientError.reason === "Transport"` 且存在 `reconnect` 时每 `250ms` 重试重连并替换 `sdk` [E: packages/cli/src/mini.ts:160]。
5. **先绘后连**：`runInteractiveDeferredMode()` 先渲染底栏外壳再异步解析目标会话、TUI 配置、模型信息与历史，并懒启动 `createSessionTransport()` 订阅 SSE 事件，保持对话输出流式滚入终端 scrollback [E: packages/tui/src/mini/runtime.ts:1088] [E: packages/tui/src/mini/runtime.ts:1088]。

## 设计动机与权衡

- **无全屏备用屏占用**：`mini` 把历史消息直接写入主屏幕 scrollback，用户可沿用终端原生搜索、选中和滚动习惯，只把输入区与状态提示固定在底部 footer（`packages/tui/src/mini/footer.*.tsx`）。
- **流式 + 投影双保险**：`noninteractive.ts` 允许 SSE 事件与会话终态竞态到达，在结束时用 `projectedMessages()`（每页 `200` 条倒序翻页直到找到本次 `messageID`）执行 `reconcile()`，保证不会漏打最后几句输出 [E: packages/cli/src/run/noninteractive.ts:375] [E: packages/cli/src/run/noninteractive.ts:622]。

## Gotcha

- `opencode run` 的 `UI.println()` 默认把工具标题与错误信息写入 `stderr`，而 `text` 事件在非 TTY 环境下直接 `process.stdout.write`；脚本解析纯文本输出时需留意两者分流 [E: packages/cli/src/run/ui.ts:10] [E: packages/cli/src/run/noninteractive.ts:439]。
- `opencode run` 若检测到目标服务端较旧、`/experimental/job/list` 返回无 JSON 体的 404（`UnsupportedContentType`），会将其视为“无后台任务”并平滑退化 [E: packages/cli/src/run/noninteractive.ts:201]。
- `packages/cli/src/run/run.ts` 使用 `O_NONBLOCK` 防止 FIFO 阻塞，并把 `prepareFile()` 的 `text/plain` 判别限定为无 NUL 字节、控制字符占比不超过 `0.3` 且 UTF-8 往返无损的文件 [E: packages/cli/src/run/run.ts:197]。

## Sources

- `packages/cli/src/commands/handlers/run.ts`
- `packages/cli/src/run/run.ts`
- `packages/cli/src/run/noninteractive.ts`
- `packages/cli/src/run/ui.ts`
- `packages/cli/src/commands/handlers/mini.ts`
- `packages/cli/src/mini.ts`
- `packages/cli/src/mini-host.ts`
- `packages/tui/src/mini/index.ts`
- `packages/tui/src/mini/runtime.ts`
- `packages/tui/src/mini/stream-v2.transport.ts`

## 相关

- [tui.architecture](./architecture.md)
- [tui.runtime-hosting](./runtime-hosting.md)
- [cli.run](../../surface/cli/run.md)
- [cli.commands](../../surface/cli/commands.md)
- [spine.cli-to-session](../../spine/cli-to-session.md)
- [execution.permissions-v2](../execution/permissions-v2.md)
- [ref.events](../../reference/events.md)
