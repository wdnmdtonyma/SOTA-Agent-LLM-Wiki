---
id: surface.modes.rpc-protocol
title: RPC 协议与传输
kind: surface
tier: T1
pkg: coding-agent
source:
 - packages/coding-agent/src/modes/rpc/rpc-types.ts
 - packages/coding-agent/src/modes/rpc/jsonl.ts
 - packages/coding-agent/src/modes/rpc/rpc-client.ts
 - packages/coding-agent/src/modes/rpc/rpc-mode.ts
 - packages/coding-agent/src/core/agent-session.ts
 - packages/coding-agent/src/modes/json-event.ts
 - packages/coding-agent/docs/rpc.md
 - packages/coding-agent/docs/json.md
 - packages/coding-agent/test/rpc-jsonl.test.ts
 - packages/coding-agent/test/rpc-prompt-response-semantics.test.ts
 - packages/coding-agent/test/rpc-client-clear-queue.test.ts
 - packages/coding-agent/test/suite/regressions/5868-rpc-unknown-command-id.test.ts
symbols:
 - RpcResponse
 - RpcExtensionUIRequest
 - RpcSessionState
 - RpcClient
 - PromptDisposition
 - QueuedInputDisposition
related:
 - surface.modes.rpc
 - ref.coding-agent.rpc-methods
 - ref.coding-agent.json-events
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> RPC protocol 是 pi-coding-agent 的无头 JSONL wire surface: client 在 stdin 逐行写 `RpcCommand`, runtime 在 stdout 逐行写 `RpcResponse`、agent events 和 extension UI requests。

## 能回答的问题

- RPC mode 的 stdin/stdout record framing 是什么, 为什么不能用 Node `readline`?
- `RpcResponse` 怎样用 `id`、`command`、`success`、`data` 或 `error` 表示同步 command 结果?
- 成功 `prompt` / `steer` / `follow_up` 的 `data.disposition` 分别是什么,`handled` 时 host 该怎么做?
- `prompt` 为什么先返回一次 acceptance response, 后续内容又从事件流继续出来?
- `RpcClient.prompt()` 怎样把 `streamingBehavior` 写进 wire?
- `RpcSessionState` 暴露哪些 session/model/queue/compaction 字段?
- extension UI 在 RPC mode 下怎样把 `select`、`confirm`、`input`、`editor` 和 fire-and-forget UI 操作转成协议消息?
- `RpcClient` 如何生成 request id、区分 response 与 event、处理进程退出和 response timeout?

## 1 协议边界

RPC mode 的协议包含三类 stdout 记录: `type: "response"` 的 command response、`AgentSessionEvent` 事件流、以及 extension UI request/response 子协议; 用户文档把它概括为 stdin 上的 commands、stdout 上的 responses 和 stdout 上的 events [E: packages/coding-agent/docs/rpc.md:20] [E: packages/coding-agent/docs/rpc.md:24] [E: packages/coding-agent/docs/rpc.md:24] [E: packages/coding-agent/docs/rpc.md:24]。服务端实现用 `output(obj)` 统一把 `RpcResponse | RpcExtensionUIRequest | object` 写成 stdout JSON line, 并把 session event subscription 直接转发到这个 output 函数 [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:61] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:62] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329]。用户文档把 RPC mode 定位为通过 stdin/stdout JSON protocol 嵌入 agent 到其它应用、IDE 或自定义 UI [E: packages/coding-agent/docs/rpc.md:3]。

每个 command 都可以带可选 `id`, 对应 response 会带回同一个 `id` 以便 request/response correlation [E: packages/coding-agent/docs/rpc.md:26]。服务端 `handleCommand()` 先取 `const id = command.id`, 再把这个 `id` 传入 success/error response helper [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:401] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:402] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:65] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:76]。未知 command 也保留原 request id: default branch 使用 `unknownCommand.type` 构造 `Unknown command: ...` error response [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:722] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:724], 回归测试固定了 `{ id: "test", type: "foobar" }` 会得到同 id 的 failure response [E: packages/coding-agent/test/suite/regressions/5868-rpc-unknown-command-id.test.ts:97] [E: packages/coding-agent/test/suite/regressions/5868-rpc-unknown-command-id.test.ts:100] [E: packages/coding-agent/test/suite/regressions/5868-rpc-unknown-command-id.test.ts:105]。

`surface.modes.rpc` 应覆盖 RPC mode 的进程入口、生命周期和命令分发全貌; 本节点只覆盖 wire protocol、JSONL framing、response/event shape、extension UI sub-protocol 和 typed client 行为 [I]。`ref.coding-agent.rpc-methods` 应逐项展开 `RpcCommand` union 和 `rpc-mode.ts` dispatch 的所有命令; 本节点只按协议形态分组说明, 不替代方法目录 [I]。

## 2 JSONL framing

RPC framing 是 strict JSONL: command、response 和 event 都是 JSON object, 每条记录以 LF `\n` 分隔 [E: packages/coding-agent/docs/rpc.md:24] [E: packages/coding-agent/docs/rpc.md:24] [E: packages/coding-agent/docs/rpc.md:24] [E: packages/coding-agent/docs/rpc.md:30]。client 必须只按 `\n` 切分记录, 输入端可以接受 CRLF, 但只剥掉 line 尾部的 `\r` [E: packages/coding-agent/docs/rpc.md:33] [E: packages/coding-agent/docs/rpc.md:37] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:25] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:26]。

`serializeJsonLine(value)` 的全部行为就是 `JSON.stringify(value)` 后追加一个 `\n` [E: packages/coding-agent/src/modes/rpc/jsonl.ts:10] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:11]。`attachJsonlLineReader(stream, onLine)` 使用 UTF-8 `StringDecoder`，在 `onData` 中只扫描新到达的 chunk（`text.indexOf("\n", start)`）而不重复扫描既有 buffer，逐段拼接 LF 前内容并交给 `emitLine()` [E: packages/coding-agent/src/modes/rpc/jsonl.ts:21] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:22] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:29] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:30] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:33] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:37]。stream end 时如果 buffer 里还有没有 trailing LF 的内容，reader 仍会 emit 最后一行 [E: packages/coding-agent/src/modes/rpc/jsonl.ts:42] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:43] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:45]。

协议显式禁止把 Node `readline` 当作 RPC line reader, 因为 `readline` 还会按 `U+2028` 和 `U+2029` 断行, 但这两个 Unicode separator 可以合法出现在 JSON string payload 中 [E: packages/coding-agent/docs/rpc.md:37]。`attachJsonlLineReader()` 的实现只搜索 `"\n"`, 这就是它保持 LF-only framing 的运行时依据 [E: packages/coding-agent/src/modes/rpc/jsonl.ts:21] [E: packages/coding-agent/src/modes/rpc/jsonl.ts:33]。测试覆盖了 `serializeJsonLine({ text: "a\u2028b\u2029c" })` 保留这些字符、reader 只产出一条 line、CRLF 输入会变成不带 `\r` 的两条 JSON line、无 trailing LF 的最终 line 也会 emit [E: packages/coding-agent/test/rpc-jsonl.test.ts:7] [E: packages/coding-agent/test/rpc-jsonl.test.ts:9] [E: packages/coding-agent/test/rpc-jsonl.test.ts:28] [E: packages/coding-agent/test/rpc-jsonl.test.ts:62] [E: packages/coding-agent/test/rpc-jsonl.test.ts:79]。

## 3 Command 与 response shape

`RpcCommand` 是 discriminated union, 以 `type` 字段覆盖 prompting、state、model、thinking、queue modes、compaction、retry、bash、session、messages 和 commands 这些命令组 [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:20] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:22] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:30] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:33] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:38] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:43] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:47] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:51] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:55] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:59] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:71] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:74]。每个 union member 都有可选 `id?: string`, 所以 correlation 是通用协议字段, 不是某个 command 的私有字段 [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:22] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:74]。

prompting 命令组新增 `clear_queue`：请求无额外字段，成功 response 的 `data` 是 `{ steering: string[]; followUp: string[] }` [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:26] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:131] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:133]。服务端调用 `session.clearQueue()` 并立刻 success [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:452] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:453]。typed client 暴露 `clearQueue()`,测试固定它发送 `{ type: "clear_queue" }` 并返回 `data` [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:233] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:234] [E: packages/coding-agent/test/rpc-client-clear-queue.test.ts:26]。用户文档说明 interactive Esc 应先 `clear_queue` 再 `abort`,再把返回文本写回 editor [E: packages/coding-agent/docs/rpc.md:139] [E: packages/coding-agent/docs/rpc.md:160]。

`steer` / `follow_up` 的 wire 仍是独立 command type,成功 response 带 `data: { disposition: QueuedInputDisposition }`(`"handled"` | `"queued"`)。服务端 `await session.steer` / `session.followUp(..., { source: "rpc" })`,再经 `_queueUserInput` → `_runInputHandlers` → `emitInput`,不再绕过 extension `input` handlers;`handled` 表示 input handler 丢弃了这条输入,没有入队。[E: packages/coding-agent/src/modes/rpc/rpc-types.ts:23] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:24] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:119] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:123] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:437] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:439] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:442] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:444] [E: packages/coding-agent/src/core/agent-session.ts:326] [E: packages/coding-agent/src/core/agent-session.ts:2445] [E: packages/coding-agent/src/core/agent-session.ts:2461] [E: packages/coding-agent/src/core/agent-session.ts:2471] [E: packages/coding-agent/src/core/agent-session.ts:2483] [E: packages/coding-agent/src/core/agent-session.ts:2499]

thinking 命令组含 `get_available_thinking_levels`：请求无额外字段，成功 response 的 `data.levels` 是当前模型可选的 `ThinkingLevel[]` [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:40] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:172] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:177]。服务端直接调用 `session.getAvailableThinkingLevels()` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:528] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:530]，typed client 也暴露同名 camelCase 方法 [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:302] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:304]。

`RpcResponse` 也是 union: success variants 固定 `type: "response"`、`command: "<command>"`、`success: true`, 并按命令选择是否带 `data`; failure variant 是任意 command 的 `{ type: "response"; command: string; success: false; error: string }` [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:116] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:118] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:138] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:146] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:193] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:245]。服务端 `success()` helper 在 `data === undefined` 时省略 data 字段, 否则写入 `data`, 这解释了为什么 `abort`/`set_*` 类命令通常只有 success flag, 而 `get_state`/`bash`/`export_html` 有 payload [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:65] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:70] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:73] [I]。

parse error 不属于某个有效 command, 因此服务端用 `id: undefined` 和 `command: "parse"` 写 failure response [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:759] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:762] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:764] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:767] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:768]。命令执行抛出的异常会在 `catch` 中转换为同 command/id 的 failure response [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:805] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:808] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:809] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:810]。

## 4 Prompt acceptance 与事件流

`prompt` command 是异步语义: 成功 `RpcResponse` 固定带 `data: { disposition: PromptDisposition }`,表示这条输入被 `"started"`(启动新 run)、`"queued"`(streaming 时入 steer/follow-up 队列)或 `"handled"`(extension command / `input` handler 吃掉,没有启动 run);它不表示整轮 agent 完成 [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:118] [E: packages/coding-agent/src/core/agent-session.ts:327] [E: packages/coding-agent/docs/rpc.md:60] [E: packages/coding-agent/docs/rpc.md:64] [E: packages/coding-agent/docs/rpc.md:67]。`runRpcMode()` 对 `prompt` 不等待整轮 agent 完成; 它调用 `session.prompt(..., { streamingBehavior, source: "rpc", preflightResult })`, 在 `preflightResult(disposition)` 首次触发时输出一次 `success(id, "prompt", { disposition })`, preflight 之前失败时输出一次 failure response [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:409] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:416] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:418] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:420] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:422] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:425] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:426]。`disposition === "handled"` 时文档明确告诉 host 不要等 `agent_settled` [E: packages/coding-agent/docs/rpc.md:67] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:204]。

测试把这条语义钉死为 "one response": preflight reject 时同一个 request id 只有一个 failure response, preflight success 时只有一个 success response, streaming 期间带 `streamingBehavior: "followUp"` 入队的 prompt 也只有一个 success response [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:210] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:214] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:219] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:235] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:239] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:244] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:295] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:306] [E: packages/coding-agent/test/rpc-prompt-response-semantics.test.ts:311]。

`session.subscribe()` 收到的每个 event 先经 `toJsonEvent()` 再 output 到 stdout JSONL [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:329] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:330] [E: packages/coding-agent/src/modes/json-event.ts:48]。**BREAKING:** `message_update` 只发 `usage` 与去掉 `partial` 的 `assistantMessageEvent` delta,不再带 cumulative `message` [E: packages/coding-agent/src/modes/json-event.ts:12] [E: packages/coding-agent/src/modes/json-event.ts:36] 。`agent_settled` 现携带 `aborted: boolean` 表示是否因中断结束 [E: packages/coding-agent/src/core/agent-session.ts:218] [E: packages/coding-agent/docs/json.md:56]；`tool_execution_end` 携带可选 `durationMs`（单调时钟测得的 `execute()` 耗时，未执行时省略） [E: packages/coding-agent/docs/json.md:107]。RPC docs 明确说明 event 一般不带 request `id`,但 `bash_execution_update` 可带发起 `bash` command 的 id 。`ref.coding-agent.json-events` 应覆盖 event payload catalog; 本节点只说明 RPC protocol 如何承载这些 events [I]。

## 5 RpcSessionState

`RpcSessionState` 是 `get_state` 的 response data shape: 它包含 `model`、`thinkingLevel`、`isStreaming`、`isCompacting`、`steeringMode`、`followUpMode`、`sessionFile`、`sessionId`、`sessionName`、`autoCompactionEnabled`、`messageCount` 和 `pendingMessageCount` [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:96] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:97] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:98] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:99] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:100] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:101] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:102] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:103] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:104] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:105] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:106] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:107] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:108]。

运行时构造 `get_state` payload 时逐项读取当前 `AgentSession`: `model` 来自 `session.model`, streaming/compacting flags 来自 session 状态, queue mode 来自 session queue settings, message count 来自 `session.messages.length`, pending count 来自 `session.pendingMessageCount` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:466] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:468] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:470] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:471] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:472] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:473] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:478] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:479]。docs 的示例也把这些字段作为 `get_state` response data 展示; 源码类型把 `model` 声明为可选完整 `Model` object, `sessionName` 也为可选字段, 运行时分别把 `session.model` 与 `session.sessionName` 放入 state [E: packages/coding-agent/docs/rpc.md:195] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:96] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:97] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:105] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:468] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:476]。

## 6 Extension UI sub-protocol

`RpcExtensionUIRequest` 是 stdout 上的 extension UI request union, method 覆盖 `select`、`confirm`、`input`、`editor`、`notify`、`setStatus`、`setWidget`、`setTitle` 和 `set_editor_text` [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:252] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:253] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:254] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:258] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:263] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:267] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:274] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:281] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:286] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:287]。对应 stdin response union 是 `{ value: string }`、`{ confirmed: boolean }` 或 `{ cancelled: true }`, 三种都带相同 `id` [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:294] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:295] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:296] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:297]。

dialog 类 UI 方法通过 `createDialogPromise()` 生成 UUID, 存入 `pendingExtensionRequests`, 然后输出 `extension_ui_request`; 收到 matching `extension_ui_response` 后 resolve 并 cleanup [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:96] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:104] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:127] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:128] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:130] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:134]。`select`、`confirm`、`input` 走这个 helper, 并分别把 cancelled/default case 转成 `undefined` 或 `false` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:142] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:144] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:147] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:149] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:152] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:154]。`editor` 也阻塞等待 response, 但它在自己的 promise 中解析 `value` 或 `cancelled` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:259] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:262] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:264] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:267] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:274]。

fire-and-forget UI 方法只 output request, 不等待 stdin response: `notify`、`setStatus`、`setWidget`、`setTitle` 和 `setEditorText` 都生成新 UUID 并写 `extension_ui_request` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:157] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:159] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:173] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:175] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:200] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:203] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:223] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:225] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:243] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:245]。docs 把 extension UI methods 分成 dialog methods 和 fire-and-forget methods, 并说明 dialog timeout 由 agent-side auto-resolve, client 不需要自己追踪 timeout 。

RPC mode 下部分 TUI 依赖能力是 degraded/no-op: `custom()` 返回 `undefined`, working indicator/footer/header/editor component/tools expanded 等无法提供真实 TUI 访问, `getEditorText()` 返回空字符串, `setTheme()` 返回不支持错误 。docs 仍明确 `ctx.mode === "rpc"` 且 `ctx.hasUI === true`, 因为 dialog 和 fire-and-forget methods 经 extension UI sub-protocol 可用 。

## 7 RpcClient 行为

`RpcClient.start()` 默认用 `node dist/cli.js --mode rpc` 启动子进程, 并按 options 追加 `--provider`、`--model` 和额外 args [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:74] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:81] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:82] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:84] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:88] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:91] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:94]。它把 child stdio 设成 pipe, 收集 stderr 供错误诊断, 并用同一个 strict JSONL reader 读 stdout [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:97] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:102] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:103] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:128] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:129]。

`RpcClient.send()` 为每个 public method 生成递增 id `req_N`, 把 command body 扩展成 `RpcCommand`, 在 `pendingRequests` 里注册 30 秒 timeout, 然后用 `serializeJsonLine(fullCommand)` 写 stdin [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:556] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:576] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:577] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:580] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:582] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:585] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:597]。stdout line 解析后, 如果 `data.type === "response"` 且 `data.id` 命中 pending map, client resolve 对应 request; 否则把这条 JSON 当作 `AgentEvent` 分发给所有 event listeners [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:523] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:525] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:528] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:530] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:531] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:529] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:529]。

`RpcClient` 的 public methods 基本是一层 typed wrapper: `prompt(message, images?, streamingBehavior?)` 把可选第三参写进 `{ type: "prompt", message, images, streamingBehavior }` 并返回 `PromptDisposition`;`steer()` / `followUp()` 同样返回 `QueuedInputDisposition`。`getState()` 发送 `get_state` 并返回 `RpcSessionState`, `bash()` 发送 `{ type: "bash", command }` 并返回 `BashResult`, `getCommands()` 返回 `RpcSlashCommand[]` [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:198] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:201] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:203] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:204] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:210] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:218] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:251] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:252]。`getData()` 对 `success: false` response 抛出 `error`, 对 success response 则信任 command-specific generic type 取 `data` [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:607] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:608] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:610] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:614] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:615]。

进程失败会传播给 pending requests: child exit、child error 和 stdin error 都设置 `exitError` 并调用 `rejectPendingRequests()` [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:107] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:110] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:111] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:113] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:116] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:117] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:119] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:123] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:124]。`stop()` 会 detach stdout reader、SIGTERM 子进程、最多等 1000ms, 超时后 SIGKILL, 最后清空 pendingRequests [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:145] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:148] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:150] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:154] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:155] [E: packages/coding-agent/src/modes/rpc/rpc-client.ts:166]。

## 8 服务端 stdout 与 backpressure

`runRpcMode()` 开始时调用 `takeOverStdout()`, 然后通过 `writeRawStdout(serializeJsonLine(obj))` 输出所有 response、event 和 extension UI request [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:55] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:56] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:61] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:62]。这表示 RPC stdout 是协议通道, 普通 UI/log output 不应混入 stdout [I]。

服务端在写出普通 command response 后会 `await waitForRawStdoutBackpressure()`, parse error 和 command exception path 也会等待 backpressure [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:800] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:802] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:771] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:813]。`session.agent.subscribe()` 也注册了 backpressure callback, agent event flow 可以等待 raw stdout backpressure [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:335] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:336]。这些代码只说明 RPC mode 尝试尊重 stdout backpressure; 具体 `output-guard` 实现属于 coding-agent 输出守卫子系统, 不在本节点展开 [I]。

## Sources

- packages/coding-agent/src/modes/rpc/rpc-types.ts
- packages/coding-agent/src/modes/rpc/jsonl.ts
- packages/coding-agent/src/modes/rpc/rpc-client.ts
- packages/coding-agent/src/modes/rpc/rpc-mode.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/modes/json-event.ts
- packages/coding-agent/docs/rpc.md
- packages/coding-agent/test/rpc-jsonl.test.ts
- packages/coding-agent/test/rpc-prompt-response-semantics.test.ts
- packages/coding-agent/test/rpc-client-clear-queue.test.ts
- packages/coding-agent/test/suite/regressions/5868-rpc-unknown-command-id.test.ts

## 相关

- [surface.modes.rpc](rpc.md): RPC 无头模式的启动入口、进程生命周期和 command dispatch 总览。
- [ref.coding-agent.rpc-methods](../../reference/rpc-methods.md): `RpcCommand` union 与 `rpc-mode.ts` dispatch 的逐命令 catalog。
- [ref.coding-agent.json-events](../../reference/json-events.md): `AgentSessionEvent`/JSON event payload 的 catalog; RPC protocol 只是承载这些 event。
