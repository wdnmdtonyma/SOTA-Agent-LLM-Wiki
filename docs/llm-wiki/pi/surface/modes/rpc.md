---
id: surface.modes.rpc
title: RPC 无头模式
kind: surface
tier: T1
pkg: coding-agent
source:
 - packages/coding-agent/src/modes/rpc/rpc-mode.ts
 - packages/coding-agent/src/rpc-entry.ts
 - packages/coding-agent/src/core/agent-session.ts
 - packages/coding-agent/src/core/extensions/runner.ts
 - packages/coding-agent/docs/rpc.md
symbols:
 - runRpcMode
 - RpcCommand
 - PromptDisposition
 - QueuedInputDisposition
related:
 - surface.modes.rpc-protocol
 - ref.coding-agent.rpc-methods
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.modes.rpc` 是 `pi-coding-agent` 的无头 stdin/stdout JSONL 控制面:host 向 stdin 写 JSON command,从 stdout 读 command response、agent events 和 extension UI request;`runRpcMode(runtimeHost)` 负责把这些协议对象接到当前 `AgentSessionRuntime` 的 session、extension、命令分发和关闭流程上。[E: packages/coding-agent/docs/rpc.md:3][E: packages/coding-agent/docs/rpc.md:20][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:55][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:61][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:62][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:338][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:823][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:824]

## 能回答的问题

- `pi --mode rpc` 和 `rpc-entry` 分别怎样进入 RPC mode?
- RPC mode 的 stdin/stdout 数据边界是什么,哪些输出走 response,哪些输出走 event?
- `runRpcMode` 在哪里 dispatch command,并怎样返回 response?
- 成功 `prompt` / `steer` / `follow_up` 的 `data.disposition` 有哪些值,host 何时不该等 `agent_settled`?
- RPC mode 如何把 extension UI 交给 headless host 实现?
- session 切换、fork、clone 后为什么需要重新绑定 session?
- RPC mode 的关闭路径如何处理 stdin end、signal 和 extension shutdown request?

## 入口与模式选择

开发文档把启动方式写成 `pi --mode rpc [options]`,并把 RPC mode 定义为通过 stdin/stdout JSON protocol 嵌入 agent 的 headless operation。[E: packages/coding-agent/docs/rpc.md:3][E: packages/coding-agent/docs/rpc.md:7][E: packages/coding-agent/docs/rpc.md:14][E: packages/coding-agent/docs/rpc.md:10] `packages/coding-agent/src/rpc-entry.ts` 是专用进程入口:它设置进程标题、设置 `PI_CODING_AGENT=true`,屏蔽 `process.emitWarning`,配置 HTTP dispatcher,然后调用 `main(["--mode", "rpc", ...process.argv.slice(2)])`。[E: packages/coding-agent/src/rpc-entry.ts:6][E: packages/coding-agent/src/rpc-entry.ts:7][E: packages/coding-agent/src/rpc-entry.ts:9][E: packages/coding-agent/src/rpc-entry.ts:11][E: packages/coding-agent/src/rpc-entry.ts:13] 在 index source 范围内,可以确认 `rpc-entry` 是把普通 `main()` 强制带入 RPC mode 的 thin wrapper;`main.ts` 的 mode 解析细节不属于本节点 source。[I]

`runRpcMode(runtimeHost)` 是运行时入口,函数体先接管 stdout,随后用 `output(...)` 写 JSONL 输出,并在底部把 stdin JSONL reader 接到 `handleInputLine(line)`。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:55][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:56][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:61][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:62][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:823][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:824]

## I/O 与 JSONL 协议边界

`runRpcMode` 进入后先 `takeOverStdout()`,保存当前 `runtimeHost.session`,并把所有协议输出收敛到 `output(obj)`,由 `writeRawStdout(serializeJsonLine(obj))` 写出。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:55][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:56][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:57][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:61][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:62] 开发文档把 wire protocol 分成 commands、responses、events,并说明 command 可带可选 `id`,对应 response 会带同一个 `id`。[E: packages/coding-agent/docs/rpc.md:20][E: packages/coding-agent/docs/rpc.md:24][E: packages/coding-agent/docs/rpc.md:24][E: packages/coding-agent/docs/rpc.md:24][E: packages/coding-agent/docs/rpc.md:26]

framing 采用 strict JSONL:只用 LF (`\n`) 作为 record delimiter,client 应只按 `\n` 分割、可剥离输入端尾随 `\r`,且不要使用会把 `U+2028`/`U+2029` 当换行的 generic line reader。[E: packages/coding-agent/docs/rpc.md:28][E: packages/coding-agent/docs/rpc.md:30][E: packages/coding-agent/docs/rpc.md:33][E: packages/coding-agent/docs/rpc.md:37][E: packages/coding-agent/docs/rpc.md:37][E: packages/coding-agent/docs/rpc.md:37] `attachJsonlLineReader(process.stdin, ...)` 在进程 stdin 上接线,每条 line 交给 `handleInputLine(line)`。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:823][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:824]

## Dispatch 与 response 语义

`handleInputLine` 先 `JSON.parse(line)`,parse 失败时输出 `command:"parse"` 的 error response;parse 成功后先处理 `type:"extension_ui_response"`,普通 command 才 cast 成 `RpcCommand` 并进入 `handleCommand(command)`。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:759][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:762][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:764][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:767][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:776][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:780][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:782][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:791][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:784] 失败 command response 的 shape 也在文档中示例为 `type:"response"`,带 `command`、`success:false`、`error`。[E: packages/coding-agent/docs/rpc.md:83]

`handleCommand` 是实际 dispatch 点:它对 `command.type` 做 switch,按源码 case 覆盖 prompting、state、model、thinking、queue modes、compaction、retry、bash、session、messages、commands,未知 command 返回 `Unknown command` error。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:401][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:404][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:409][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:466][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:488][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:515][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:537][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:551][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:565][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:579][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:611][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:681][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:689][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:722][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:724] 逐命令字段和 response payload 的完整目录属于 `ref.coding-agent.rpc-methods`;本节点只按 `runRpcMode` 的 dispatch 区块归纳命令面。[I]

`steer` / `follow_up` 不再绕过 extension `input` handlers:`handleCommand` 调用 `session.steer` / `session.followUp(..., { source: "rpc" })`,二者都走 `_queueUserInput` → `_runInputHandlers` → `emitInput`,并返回 `QueuedInputDisposition`(`"handled"` | `"queued"`) 作为 success `data.disposition`。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:437] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:438] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:439] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:442] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:443] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:444] [E: packages/coding-agent/src/core/agent-session.ts:326] [E: packages/coding-agent/src/core/agent-session.ts:2445] [E: packages/coding-agent/src/core/agent-session.ts:2461] [E: packages/coding-agent/src/core/agent-session.ts:2471] [E: packages/coding-agent/src/core/agent-session.ts:2483] [E: packages/coding-agent/src/core/agent-session.ts:2499] prompting dispatch 另有 `clear_queue`：`handleCommand` 调用 `session.clearQueue()` 并把 `{ steering, followUp }` 文本数组作为 success `data` 回传;用户文档把 interactive Esc 写成先 `clear_queue` 再 `abort` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:452] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:453] [E: packages/coding-agent/docs/rpc.md:139] [E: packages/coding-agent/docs/rpc.md:160]。thinking 组仍含 `get_available_thinking_levels`,把当前 session 的可用 thinking levels 回传给 host；它与 `set_thinking_level`、`cycle_thinking_level` 同属无头控制面，不依赖 interactive selector [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:515] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:528] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:530]。

大多数 command branch 返回 `success(id, command, data?)`,随后 `handleInputLine` 输出 response 并等待 stdout backpressure。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:65][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:71][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:73][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:784][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:800][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:801][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:802] `prompt` 是特殊 branch:它 fire-and-catch 调用 `session.prompt(...)`,把 `streamingBehavior` 原样传入,并在 `preflightResult(disposition)` 首次触发时输出一次 `{ command:"prompt", success:true, data:{ disposition } }`,随后 `handleCommand` 返回 `undefined`。`PromptDisposition` 是 `"handled"` | `"queued"` | `"started"`;`handled` 表示 extension command 或 `input` handler 吃掉了这条 prompt,没有启动 agent run,host 不应再等 `agent_settled`。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:409][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:416][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:418][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:420][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:422][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:425][E: packages/coding-agent/src/core/agent-session.ts:327][E: packages/coding-agent/src/core/agent-session.ts:2270][E: packages/coding-agent/src/core/agent-session.ts:2329][E: packages/coding-agent/src/core/agent-session.ts:1977][E: packages/coding-agent/src/core/agent-session.ts:2306][E: packages/coding-agent/docs/rpc.md:60][E: packages/coding-agent/docs/rpc.md:64][E: packages/coding-agent/docs/rpc.md:67] acceptance 后的失败走 normal event/message stream,不会为同一个 request id 再发第二个 response。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:426][E: packages/coding-agent/docs/rpc.md:46]

## Session rebind 与 event 输出

`runRpcMode` 把 `runtimeHost.session` 保存到局部 `session`,并通过 `runtimeHost.setRebindSession()` 暴露重新绑定回调。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:57][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:318][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:319] `rebindSession()` 重新读取 `runtimeHost.session`，**先**取消旧订阅并订阅新 session events（把每个 event 交给 `output(toJsonEvent(event))`），**再**以 `{ uiContext, mode:"rpc", commandContextActions, shutdownHandler, onError }` 绑定 extensions，使 `session_start` 期间发出的事件（如 appended entries）也能到达客户端；`runtimeHost.setRebindSession()` 在 rebind 后还把未报告的诊断经 `writeDiagnosticsToStderr()` 写往 stderr 而非 stdout [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:318] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:321] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:324] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:327] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:331] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:340] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:341] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:342]。

`new_session`、`switch_session`、`fork`、`clone` 委托给 `runtimeHost` 的对应方法，不再手动调用 `rebindSession()`，由 `runtimeHost` 替换完成后统一回调已注册的 rebind hook [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:456] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:458] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:621] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:622] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:626] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:627] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:631] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:636] [I]。

RPC mode 的 event 一般不带 request `id`,但 `bash_execution_update` 是明确例外：`bash` command 的 envelope id 会传入 `executeBash`,后续 update event 可用同一可选 `id` 做 streaming correlation。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:594][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:596][E: packages/coding-agent/src/core/agent-session.ts:252] 其它异步生命周期仍由 response `id` 关联 command 接受/失败，再由无 id 的 event stream 观察。[I]

## Extension UI bridge

RPC mode 为 extensions 提供专用 `ExtensionUIContext`:select/confirm/input 通过 `createDialogPromise(...)` 建 pending request、输出 `extension_ui_request`,再等待 host 写回 matching `extension_ui_response`;editor 也创建 pending request 并输出 `method:"editor"` request。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:81][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:96][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:104][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:127][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:134][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:141][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:142][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:147][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:152][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:259][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:262][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:274] 文档把这些称为 dialog methods:stdout 发 `extension_ui_request`,并阻塞到 client 以相同 `id` 发回 `extension_ui_response`。

notify/status/widget/title/editor-text 这类方法直接发 `extension_ui_request`,文档称为 fire-and-forget methods,host 可以展示也可以忽略。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:157][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:159][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:173][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:175][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:200][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:203][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:223][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:225][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:243][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:245] 部分 TUI-only 能力在 RPC mode 明确不可用或降级,包括 custom UI、working indicators、footer/header、editor component、tool expansion、theme switching 等。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:168][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:184][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:192][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:196][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:215][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:219][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:233][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:303][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:308][E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:313]

## 生命周期与关闭

RPC mode 在全平台注册 `SIGTERM` 与 `SIGHUP`（不再跳过 Windows）；handler 递增 `signalCount` 并先 `killTrackedDetachedChildren()`，首个信号启动有序 `shutdown()`（`SIGHUP` 映射 exit code 129，`SIGTERM` 映射 exit code 143），shutdown 进行中收到第二个信号才立即 `process.exit(exitCode)`，使进程管理器同时关闭 stdin 与发送 `SIGTERM` 时不中断清理 [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:377] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:379] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:383] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:385] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:386] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:388] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:391]。`shutdown()` 幂等执行一次（`if (shuttingDown) return`），保持 signal handler 注册直到退出，取消 session subscriptions、dispose `runtimeHost`、detach 并 pause stdin、在非 `SIGTERM` 路径 flush stdout，并在最后一次 await 之后再次 `killTrackedDetachedChildren()` 后 `process.exit(exitCode)` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:733] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:734] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:736] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:738] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:739] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:741] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:745] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:746]。

stdin `end` 也触发 `shutdown()`；扩展通过 `ctx.shutdown()` 置位 `shutdownRequested`，`checkShutdownRequested()` 只在 `inputReady && activeCommands === 0 && session.isIdle && !shuttingDown` 时触发关闭（`prompt` 在整个 settle 期间保持 `activeCommands++`，常规命令在 `handleCommand` 的 `finally` 递减），且 `agent_settled` 与 stdin 挂载完毕都会再次检查 [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:327] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:365] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:368] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:414] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:431] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:754] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:755] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:792] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:798] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:817] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:831] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:833]。

## 跨包关系

开发文档的 Python client 示例通过 `subprocess.Popen(["pi", "--mode", "rpc", "--no-session"], stdin=PIPE, stdout=PIPE, text=True)` 启动 RPC 子进程,说明 RPC mode 的公开嵌入面仍是 stdin/stdout 子进程协议,不是 server package 的 listener/service。[E: packages/coding-agent/docs/rpc.md:108][E: packages/coding-agent/docs/rpc.md:109][E: packages/coding-agent/docs/rpc.md:110]

`surface.modes.rpc-protocol` 应负责 JSONL framing、response/event shape、extension UI request/response 与 typed client 的字段语义;本节点只覆盖 `runRpcMode` 作为 mode surface 的启动、dispatch、绑定与生命周期。[I] `ref.coding-agent.rpc-methods` 应负责逐项列出 `RpcCommand` 和 `RpcResponse` shape;本节点只把命令面按 `runRpcMode` 的源码区块归纳。[I]

## Sources

- packages/coding-agent/src/modes/rpc/rpc-mode.ts
- packages/coding-agent/src/rpc-entry.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/docs/rpc.md

## 相关

- [surface.modes.rpc-protocol](rpc-protocol.md) - RPC JSONL framing、response/event shape 与 extension UI request/response 的协议层。
- [ref.coding-agent.rpc-methods](../../reference/rpc-methods.md) - `RpcCommand` 和 `RpcResponse` 的逐命令目录。
