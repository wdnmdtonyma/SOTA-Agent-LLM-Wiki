---
id: subsys.tui.terminal-capabilities
title: 终端能力检测(kitty 协议)
kind: subsystem
tier: T2
pkg: tui
source: [packages/tui/src/terminal.ts, packages/tui/src/program-status.ts, packages/tui/src/index.ts]
symbols: [queryAndEnableKittyProtocol, setKittyProtocolActive, setProgramStatus, restoreOnExit]
related: [subsys.tui.key-parsing, subsys.tui.terminal-image, subsys.tui.native-modifiers]
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `terminal-capabilities` 是 `ProcessTerminal` 在 TUI 启动和退出时协商 keyboard protocol 的能力层: 优先启用 Kitty keyboard protocol, 未收到 Kitty 支持信号时降级到 xterm `modifyOtherKeys`, 并把 active state 同步给 key parsing。

## 能回答的问题

- TUI 启动时如何探测 Kitty keyboard protocol?
- `queryAndEnableKittyProtocol()` 为什么同时发送 Kitty query 和 Device Attributes query?
- 什么时候会启用 `modifyOtherKeys` fallback?
- `setKittyProtocolActive(true/false)` 在终端生命周期中何时被调用?
- 退出或 drain input 时如何关闭 Kitty protocol, 避免 key release escape sequence 泄漏到 parent shell?
- hyperlink / image / truecolor 覆盖是本节点还是 `terminal-image`?

## 职责边界

本节点覆盖 `packages/tui/src/terminal.ts` 里的 terminal capability negotiation: raw mode 之后安装 stdin buffer、发送 Kitty keyboard protocol query、解析 negotiation response、维护 `_kittyProtocolActive` / `_modifyOtherKeysActive` state、退出时关闭 protocol。`subsys.tui.key-parsing` 覆盖 raw key sequence 如何被解析成 `KeyId`; 本节点只说明解析层所依赖的 protocol active state 如何建立和清理。

OSC 8 hyperlink、inline image protocol、truecolor（含 Rex 终端的 `images: "kitty"`、`trueColor: true`、`hyperlinks: true` 检测）**不是**本文件的 negotiation。它们由 `packages/tui/src/terminal-image.ts` 的 `detectCapabilities()` / `setCapabilityOverrides()` 与 env `PI_HYPERLINKS`、`PI_IMAGE_PROTOCOL`、`PI_TRUE_COLOR` 覆盖;权威节点是 [subsys.tui.terminal-image](terminal-image.md)。`ProcessTerminal.enableWindowsVTInput()` 用同一套 `getNativeModuleCandidates()` 加载 Win32 helper,路径解析见 [subsys.tui.native-modifiers](native-modifiers.md) [E: packages/tui/src/terminal.ts:434] [E: packages/tui/src/terminal.ts:437]。

`Terminal` interface 还暴露 OSC 7501 `setProgramStatus(status: ProgramStatus)` 与可选的退出同步恢复方法 `restoreOnExit?(before, after)` [E: packages/tui/src/terminal.ts:97] [E: packages/tui/src/terminal.ts:139]。OSC 7501 的协议编码与查询/应答判定位于 `packages/tui/src/program-status.ts` [E: packages/tui/src/program-status.ts:22] [E: packages/tui/src/program-status.ts:25] [E: packages/tui/src/program-status.ts:47];OSC 7577 program resume 协议（`takeProgramResumeToken` / `formatProgramResume` / `formatProgramResumeClear`）位于 `packages/tui/src/program-resume.ts`,由 package root 导出而不经 `ProcessTerminal` 协商 [E: packages/tui/src/index.ts:118]。

`Terminal` interface 把 `kittyProtocolActive` 暴露成只读 terminal capability, `ProcessTerminal` 用私有 `_kittyProtocolActive` 保存实际状态并通过 getter 返回 [E: packages/tui/src/terminal.ts:168]。`ProcessTerminal` 还跟踪 `_modifyOtherKeysActive`; fallback 启用路径会检查该状态、写入 `modifyOtherKeys` enable sequence, 再标记 active [E: packages/tui/src/terminal.ts:169] [E: packages/tui/src/terminal.ts:416] [E: packages/tui/src/terminal.ts:417] [E: packages/tui/src/terminal.ts:418] [E: packages/tui/src/terminal.ts:419]。

## 关键文件

- `packages/tui/src/terminal.ts`: 定义 `Terminal` / `ProcessTerminal`, 启动 raw terminal, 协商 Kitty keyboard protocol 与 OSC 7501 program status, 启用或禁用 `modifyOtherKeys`, 并在 `drainInput()` / `stop()` / `restoreOnExit()` 里恢复 terminal state。
- `packages/tui/src/program-status.ts`: 定义 `ProgramStatus`、`PROGRAM_STATUS_QUERY`、`isProgramStatusReply()` 与 `formatProgramStatus()`。

## 数据模型

`KeyboardProtocolNegotiationSequence` 只有两类输入: `{ type: "kitty-flags"; flags: number }` 表示 Kitty flag response, `{ type: "device-attributes" }` 表示 DA sentinel response [E: packages/tui/src/terminal.ts:24] [E: packages/tui/src/terminal.ts:25] [E: packages/tui/src/terminal.ts:26]。`parseKeyboardProtocolNegotiationSequence()` 把 `ESC[?<digits>u` 解析为 Kitty flags, 把 `ESC[?<digits-or-semicolons>c` 解析为 Device Attributes, 其他 sequence 返回 `undefined` [E: packages/tui/src/terminal.ts:31] [E: packages/tui/src/terminal.ts:33] [E: packages/tui/src/terminal.ts:35] [E: packages/tui/src/terminal.ts:36] [E: packages/tui/src/terminal.ts:38]。

Kitty query 常量与 DA sentinel 现已拆开: `KITTY_KEYBOARD_PROTOCOL_QUERY` 先请求 desired flags `7` 再查询当前 flags,`DEVICE_ATTRIBUTES_QUERY` 为 `\x1b[c` 作为 non-Kitty terminal 与 OSC 7501 probe 的共用 sentinel [E: packages/tui/src/terminal.ts:19] [E: packages/tui/src/terminal.ts:21] [E: packages/tui/src/terminal.ts:22]。常量 `7` 的 flags 语义在本节点中只作为 modified-key 与 release/repeat 支持的解读 [I]。

`ProcessTerminal` 还维护三个 OSC 7501 状态字段:`programStatus` 保存最新非 `clear` 状态并在 `stop()` 后保留,`programStatusSupported` 表示本次 `start()` 后终端是否确认支持(或 `PI_PROGRAM_STATUS=1`),`programStatusQueryPending` 标记 probe 已发出且 DA1 sentinel 尚未返回 [E: packages/tui/src/terminal.ts:179] [E: packages/tui/src/terminal.ts:181] [E: packages/tui/src/terminal.ts:183]。

## 控制流

1. `start@packages/tui/src/terminal.ts:207` 保存 input / resize handler, 开启 raw mode, 设置 stdin encoding 并 resume stdin [E: packages/tui/src/terminal.ts:208] [E: packages/tui/src/terminal.ts:209] [E: packages/tui/src/terminal.ts:212] [E: packages/tui/src/terminal.ts:214] [E: packages/tui/src/terminal.ts:216] [E: packages/tui/src/terminal.ts:217]。
2. `start()` 先启用 bracketed paste mode、注册 resize handler、刷新 terminal dimensions, 再调用 Windows VT input helper, 最后调用 `queryAndEnableKittyProtocol()` [E: packages/tui/src/terminal.ts:220] [E: packages/tui/src/terminal.ts:223] [E: packages/tui/src/terminal.ts:227] [E: packages/tui/src/terminal.ts:233] [E: packages/tui/src/terminal.ts:237]。
3. `queryAndEnableKittyProtocol@packages/tui/src/terminal.ts:302` 创建 `StdinBuffer`, 把 stdin data 接入 buffer, 标记 `keyboardProtocolPushed = true`, 递增 `pendingKeyboardProtocolDeviceAttributes`, 清空 negotiation buffer, 读取 `process.env.PI_PROGRAM_STATUS`(`"1"` 直接置 supported、`"0"` 跳过 probe、其余值插入 `PROGRAM_STATUS_QUERY`), 然后依次写入 `KITTY_KEYBOARD_PROTOCOL_QUERY`、可选 `programStatusQuery` 与 `DEVICE_ATTRIBUTES_QUERY`, 再调用 `writeProgramStatus()` [E: packages/tui/src/terminal.ts:303] [E: packages/tui/src/terminal.ts:304] [E: packages/tui/src/terminal.ts:305] [E: packages/tui/src/terminal.ts:306] [E: packages/tui/src/terminal.ts:307] [E: packages/tui/src/terminal.ts:308] [E: packages/tui/src/terminal.ts:309] [E: packages/tui/src/terminal.ts:310] [E: packages/tui/src/terminal.ts:312] [E: packages/tui/src/terminal.ts:313]。
4. `setupStdinBuffer@packages/tui/src/terminal.ts:248` 创建 `StdinBuffer`, 并让 stdin data 先进入 buffer; 每个 buffer 输出的 sequence 先用 `isProgramStatusReply()` 拦截 OSC 7501 应答（pending 时置 `programStatusSupported = true` 并调用 `writeProgramStatus()`）, 再经过 `readKeyboardProtocolNegotiationSequence()`, pending 时等待后续片段, recognized negotiation sequence 被 `handleKeyboardProtocolNegotiationSequence()` 消费, 其余 sequence 才转发到 `forwardInputSequence()` [E: packages/tui/src/terminal.ts:249] [E: packages/tui/src/terminal.ts:252] [E: packages/tui/src/terminal.ts:253] [E: packages/tui/src/terminal.ts:255] [E: packages/tui/src/terminal.ts:256] [E: packages/tui/src/terminal.ts:257] [E: packages/tui/src/terminal.ts:261] [E: packages/tui/src/terminal.ts:263] [E: packages/tui/src/terminal.ts:266] [E: packages/tui/src/terminal.ts:270]。
5. `readKeyboardProtocolNegotiationSequence@packages/tui/src/terminal.ts:347` 支持 response 被拆包, pending flush timer 为 150ms, 到时仍未补齐就把 buffer 转回 input [E: packages/tui/src/terminal.ts:20] [E: packages/tui/src/terminal.ts:387] [E: packages/tui/src/terminal.ts:390] [E: packages/tui/src/terminal.ts:392] [E: packages/tui/src/terminal.ts:394]。
6. `handleKeyboardProtocolNegotiationSequence@packages/tui/src/terminal.ts:316` 收到 DA 时递减 `pendingKeyboardProtocolDeviceAttributes`, 当归零时清掉 `programStatusQueryPending = false`（表明最新 query 未收到 OSC 7501 应答）[E: packages/tui/src/terminal.ts:320] [E: packages/tui/src/terminal.ts:322] [E: packages/tui/src/terminal.ts:325]。收到 non-zero Kitty flags 时关闭 `modifyOtherKeys`, 设置 `_kittyProtocolActive = true`, 并调用 `setKittyProtocolActive(true)` [E: packages/tui/src/terminal.ts:327] [E: packages/tui/src/terminal.ts:328] [E: packages/tui/src/terminal.ts:329] [E: packages/tui/src/terminal.ts:331] [E: packages/tui/src/terminal.ts:332]。
7. 如果 Kitty flags 为 `0`, 或先收到 Device Attributes 且 Kitty 还未 active, `ProcessTerminal` 调用 `enableModifyOtherKeys()` fallback [E: packages/tui/src/terminal.ts:334] [E: packages/tui/src/terminal.ts:335] [E: packages/tui/src/terminal.ts:340] [E: packages/tui/src/terminal.ts:341]。`enableModifyOtherKeys()` 在 Kitty 已 active 或 fallback 已 active 时直接返回, 否则写入 `ESC[>4;2m` 并标记 `_modifyOtherKeysActive = true` [E: packages/tui/src/terminal.ts:416] [E: packages/tui/src/terminal.ts:417] [E: packages/tui/src/terminal.ts:418] [E: packages/tui/src/terminal.ts:419]。
8. `drainInput@packages/tui/src/terminal.ts:443` 和 `stop@packages/tui/src/terminal.ts:481` 都会在需要时写入 `ESC[<u` 关闭 Kitty keyboard protocol, 清掉 `_kittyProtocolActive`, 并调用 `setKittyProtocolActive(false)` [E: packages/tui/src/terminal.ts:444] [E: packages/tui/src/terminal.ts:449] [E: packages/tui/src/terminal.ts:451] [E: packages/tui/src/terminal.ts:452] [E: packages/tui/src/terminal.ts:495] [E: packages/tui/src/terminal.ts:500] [E: packages/tui/src/terminal.ts:502] [E: packages/tui/src/terminal.ts:503]。`stop()` 还会对已支持的终端发送 `formatProgramStatus({ state: "clear" })` 并重置 `programStatusSupported` / `programStatusQueryPending` [E: packages/tui/src/terminal.ts:486] [E: packages/tui/src/terminal.ts:487] [E: packages/tui/src/terminal.ts:489] [E: packages/tui/src/terminal.ts:490]。若 `stop()` 未执行, `restoreOnExit(before, after)` 用 `fs.writeSync(process.stdout.fd, sequence)` 同步写回 progress clear、bracketed paste close、Kitty pop 与 `modifyOtherKeys` reset [E: packages/tui/src/terminal.ts:535] [E: packages/tui/src/terminal.ts:538] [E: packages/tui/src/terminal.ts:539] [E: packages/tui/src/terminal.ts:540] [E: packages/tui/src/terminal.ts:544]。

## 设计动机与权衡

Kitty negotiation 与 OSC 7501 probe 共用 "request/query + DA1 sentinel" 的 progressive enhancement pattern: query 序列依次发出 Kitty desired flags、Kitty flags query、可选 `PROGRAM_STATUS_QUERY` 与 `DEVICE_ATTRIBUTES_QUERY`;收到 DA 且 Kitty 还未 active 时会启用 `modifyOtherKeys` fallback, 且最后一次欠账 DA 返回时关闭 `programStatusQueryPending` [E: packages/tui/src/terminal.ts:21] [E: packages/tui/src/terminal.ts:22] [E: packages/tui/src/terminal.ts:312] [E: packages/tui/src/terminal.ts:325] [E: packages/tui/src/terminal.ts:340] [E: packages/tui/src/terminal.ts:341] [I]。

把 negotiation response 放在 `StdinBuffer` 之后处理, 是为了兼容 response 被拆成多个 input event 的情况;源码在 buffer handler 中专门处理 pending prefix, 并用 150ms timeout 防止不完整 prefix 永久截留用户输入 [E: packages/tui/src/terminal.ts:252] [E: packages/tui/src/terminal.ts:261] [E: packages/tui/src/terminal.ts:263] [E: packages/tui/src/terminal.ts:390] [E: packages/tui/src/terminal.ts:395] [I]。

`drainInput()` 先写入 Kitty protocol disable sequence 再等待 stdin 空闲;该函数还临时移除 input handler, 用 data listener 更新 `lastDataTime`, idle 达标或超过 max duration 后恢复 handler [E: packages/tui/src/terminal.ts:444] [E: packages/tui/src/terminal.ts:449] [E: packages/tui/src/terminal.ts:456] [E: packages/tui/src/terminal.ts:457] [E: packages/tui/src/terminal.ts:476] [E: packages/tui/src/terminal.ts:477]。

## Gotcha

- `queryAndEnableKittyProtocol()` 是 `ProcessTerminal` 的 private method, 不是 package export;索引把它列为 symbol, 是因为它是 capability negotiation 的负载点 [E: packages/tui/src/terminal.ts:302] [I]。
- `setKittyProtocolActive` 在 `terminal.ts` 中是 import 后调用的同步点, 定义位于 `./keys.ts` [E: packages/tui/src/terminal.ts:3] [E: packages/tui/src/terminal.ts:332] [E: packages/tui/src/terminal.ts:452] [E: packages/tui/src/terminal.ts:503]。
- `isNativeShiftEnterCandidate()` 在 Apple Terminal/Windows 上同时把 `\r` 和 `\x1b\r`（#11559）视作原生 Shift+Enter 候选 [E: packages/tui/src/terminal.ts:64] [E: packages/tui/src/terminal.ts:407]。
- `setTitle()` 先通过 `replaceControlCharacters(title)` 清洗控制字符, 防止会话名里的 `BEL` 或 `ESC` 提前截断 OSC 0 并注入 escape sequence [E: packages/tui/src/terminal.ts:600] [E: packages/tui/src/terminal.ts:603]。
- fallback `modifyOtherKeys` 与 Kitty protocol 互斥:启用 fallback 前会检查 `_kittyProtocolActive`, 收到 non-zero Kitty flags 时也会调用 `disableModifyOtherKeys()` [E: packages/tui/src/terminal.ts:329] [E: packages/tui/src/terminal.ts:417]。
- `stop()` 在关闭 protocol 后还销毁 `StdinBuffer`、移除 stdin/resize handler、pause stdin、恢复 raw mode;因此 terminal capability cleanup 是 terminal lifecycle cleanup 的一部分, 不是 key parsing 层单独完成的 [E: packages/tui/src/terminal.ts:508] [E: packages/tui/src/terminal.ts:509] [E: packages/tui/src/terminal.ts:515] [E: packages/tui/src/terminal.ts:520] [E: packages/tui/src/terminal.ts:527] [E: packages/tui/src/terminal.ts:531] [I]。

## 跨包边界

本节点属于 `pkg: tui`, 不跨到 `agent` 或 `coding-agent` runtime。它对 `subsys.tui.key-parsing` 的依赖是同包内状态传递: terminal negotiation 决定 Kitty protocol 是否 active, key parsing 再用该状态解释 ambiguous legacy sequences 和 modern CSI-u / `modifyOtherKeys` sequence [I]。

## Sources

- packages/tui/src/terminal.ts
- packages/tui/src/program-status.ts
- packages/tui/src/index.ts

## 相关

- [subsys.tui.key-parsing](key-parsing.md): 解释 `KeyId`、Kitty CSI-u、xterm `modifyOtherKeys` 和 legacy sequence 如何被解析与匹配。
- [subsys.tui.terminal-image](terminal-image.md): hyperlink / image / truecolor 检测与 `setCapabilityOverrides()` / `PI_*` env 覆盖。
- [subsys.tui.native-modifiers](native-modifiers.md): `getNativeModuleCandidates()` 解析 Darwin/Win32 `.node`,供 `enableWindowsVTInput()` 复用。
