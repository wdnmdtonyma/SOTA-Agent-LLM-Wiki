---
id: execution.pty
title: PTY 与持久化终端守护
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/pty.ts
  - packages/core/src/pty/protocol.ts
  - packages/core/src/pty/pty.ts
  - packages/core/src/pty/pty.bun.ts
  - packages/core/src/pty/pty.node.ts
  - packages/core/src/pty/pty.workerd.ts
  - packages/core/src/pty/ticket.ts
  - packages/core/src/persistent-pty.ts
  - packages/core/src/persistent-pty/index.ts
  - packages/core/src/persistent-pty/daemon.ts
  - packages/core/src/persistent-pty/binary.bun.ts
  - packages/core/src/persistent-pty/binary.node.ts
  - packages/core/src/persistent-pty/binary.workerd.ts
  - packages/core/src/persistent-pty/pty-binding.ts
  - packages/client/src/pty-handoff.ts
symbols:
  - Pty.Service
  - PtyProtocol.metaFrame
  - PtyProtocol.chunks
  - PtyProtocol.decodeInput
  - PtyTicket.Service
  - PtyTicket.make
  - PersistentPty.Service
  - PersistentPty.UnavailableError
  - PersistentPty.RequestError
  - PersistentPty.configured
  - makeDaemonTransport
  - DaemonError
  - PtyHandoff.prepare
  - PtyHandoff.environment
  - PtyHandoff.complete
  - PtyHandoff.clear
related:
  - execution.core-shell-v2
  - peripheral.process-daemon
  - server.http-server
  - server-api.v2-routes-ext
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 提供两套互补的终端能力：进程内 Location 级 `Pty.Service`（基于 `bun-pty` / `@lydell/node-pty`，配合 `PtyProtocol` 与一次性升级票据 `PtyTicket` 服务 WebSocket 终端），以及全局级 `PersistentPty.Service`（通过 Unix socket / 命名管道协议 9 驱动独立的 Rust `opencode-pty` 守护进程，同时托管交互式终端与非交互 `pipe` 命令，并借 `PtyHandoff` 实现服务热重启零中断交接）。

## 能回答的问题

- `Pty.Service` 如何在 Bun、Node 与 Cloudflare workerd 上差异化绑定原生 PTY，以及 `attach` / `activate` 两阶段订阅如何避免回放与实时输出竞态？
- `PtyProtocol` 的 WebSocket 帧格式与 `PtyTicket` 的单次票据机制如何配合鉴权升级？
- `PersistentPty.Service` 与 `opencode-pty` 守护进程的协议 9 通信模型、所有权认领（`own`）、`controller` / `observer` 角色与 `pipe` 模式是如何设计的？
- 服务热重启时，`PtyHandoff` 如何发布交接票据、传递给新进程并让 `makeDaemonTransport` 接管原守护进程？

## 职责边界

- `Pty.Service`（Location 级）管理随服务进程生死存亡的交互式终端（最多保留 `EXITED_LIMIT = 25` 个已退出会话、滚动回放缓冲 `BUFFER_LIMIT = 2 MiB`），在 `!host.available || !environment.local` 时返回 `UnavailableError` [E: packages/core/src/pty.ts:14] [E: packages/core/src/pty.ts:17] [E: packages/core/src/pty.ts:176]。
- `PtyTicket.Service`（全局节点）为 WebSocket 升级签发一次性短期令牌（默认 `TTL = 60s`、容量 `10_000`），同时支持 `pty:<ptyID>` 与 `mcp:<mcpClient>` 两类目标，并绑定 `directory` 与 `workspaceID` [E: packages/core/src/pty/ticket.ts:9] [E: packages/core/src/pty/ticket.ts:15] [E: packages/core/src/pty/ticket.ts:37]。
- `PersistentPty.Service`（全局节点）是 `opencode-pty` 守护进程（源码见 `packages/process-daemon`，相关说明见 [Process Daemon](../peripheral/process-daemon.md)）的客户端，对外暴露交互终端（ID 形如 `pty_persistent_<n>`）和非交互管道进程（`createPipe` / `waitPipe` / `signalPipe` / `setPipeMetadata` / `terminatePipe` / `listPipes`），并订阅 `SessionEvent.Deleted` 自动回收被删会话的终端 [E: packages/core/src/persistent-pty/index.ts:416] [E: packages/core/src/persistent-pty/index.ts:627]。
- `packages/client/src/pty-handoff.ts` 负责在后台服务替换前向旧服务请求 handoff 票据并写入 `<file>.pty-handoff` sidecar 文件，供新服务启动环境变量 `OPENCODE_PTY_HANDOFF` 消费 [E: packages/client/src/pty-handoff.ts:21] [E: packages/client/src/pty-handoff.ts:61] [E: packages/client/src/pty-handoff.ts:75]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/pty.ts` | 进程内 `Pty.Service`、2 MiB 滚动缓冲与 `attach`/`activate` 订阅机制 |
| `packages/core/src/pty/protocol.ts` | WebSocket 二进制控制帧 `0x00 + JSON({ cursor })`、`64 KiB` 分块与 UTF-8 解码 |
| `packages/core/src/pty/pty.{bun,node,workerd}.ts` | `#pty` 条件导出适配器（Bun `bun-pty` + Windows Ctrl+C 恢复、Node `@lydell/node-pty`、workerd 抛错桩） |
| `packages/core/src/pty/ticket.ts` | `PtyTicket.Service` 基于 `Cache.invalidateWhen` 的原子一次性票据 |
| `packages/core/src/persistent-pty/index.ts` | `PersistentPty.Service`、终端与 `pipe` 门面、当前焦点终端追踪与会话删除清理 |
| `packages/core/src/persistent-pty/daemon.ts` | `makeDaemonTransport`、协议 9 长度前缀 JSON/二进制帧、所有权连接、订阅流与 handoff 认领 |
| `packages/core/src/persistent-pty/binary.{bun,node,workerd}.ts` | `#persistent-pty-binary` 解析（支持内嵌资产解压安装与 `OPENCODE_PTY_BIN`） |
| `packages/core/src/persistent-pty/pty-binding.ts` | 从 `@opencode/pty` 读取 `binaryPath` |
| `packages/client/src/pty-handoff.ts` | 服务热重启 sidecar 协议：`prepare` / `environment` / `complete` / `clear` |

## 核心机制

### 1. 进程内 `Pty.Service`、`PtyProtocol` 与 `PtyTicket`

- **运行时适配**：
  - Bun（`pty.bun.ts`）：在 Windows 上加载 `kernel32.dll` 调用 `SetConsoleCtrlHandler(null, 0)`，修复后台服务启动时忽略 Ctrl+C 导致 ConPTY 子 shell 继承忽略属性的问题 [E: packages/core/src/pty/pty.bun.ts:8] [E: packages/core/src/pty/pty.bun.ts:15]。
  - Node（`pty.node.ts`）：支持 `OPENCODE_NODE_PTY_PATH` 覆盖，在 Windows SEA 打包环境下启用 `useConptyDll: true` [E: packages/core/src/pty/pty.node.ts:8] [E: packages/core/src/pty/pty.node.ts:13]。
  - workerd（`pty.workerd.ts`）：`available` 语义上由 `EnvironmentHost` 拦在 `Pty.create` 之前，桩函数直接抛错 [E: packages/core/src/pty/pty.workerd.ts:7]。
- **无竞态回放订阅**：`attach()` 立即将订阅者以 `active: false` 注册进 `subscribers` Map，同步截取 `replay` 与 `cursor`；期间到达的新输出暂存 `subscriber.pending`（结束事件暂存 `subscriber.end`）；调用方应用完回放后再调 `activate()` 才依次冲刷 `pending` 并切换为直推模式 [E: packages/core/src/pty.ts:221] [E: packages/core/src/pty.ts:270] [E: packages/core/src/pty.ts:296]。
- **WebSocket 协议（`PtyProtocol`）**：出站文本为终端 UTF-8 切片（回放每片上限 `REPLAY_CHUNK = 64 KiB`）；唯一控制帧以 `0x00` 字节开头后接 UTF-8 JSON `{ cursor }`；入站二进制以 fatal UTF-8 解码，非法字节直接丢弃 [E: packages/core/src/pty/protocol.ts:13] [E: packages/core/src/pty/protocol.ts:15] [E: packages/core/src/pty/protocol.ts:30]。
- **一次性票据（`PtyTicket`）**：通过 `Cache.set` 写入并使用 `Cache.invalidateWhen` 原子核销与删除（`lookup` 固定 `Effect.die` 防止误调用 `get`） [E: packages/core/src/pty/ticket.ts:53] [E: packages/core/src/pty/ticket.ts:67]。
- **环境注入**：`Pty.create` 注入 `TERM=xterm-256color` 与 `OPENCODE_TERMINAL=1`，Windows 下额外设为 `C.UTF-8`；若 `ShellSelect.login(command)` 为真自动追加 `-l` [E: packages/core/src/pty.ts:182] [E: packages/core/src/pty.ts:187]。

### 2. 守护进程传输与协议 9（`persistent-pty/daemon.ts`）

- **分帧与校验**：4 字节大端长度前缀（上限 `MaxFrameBytes = 8 MiB`），每帧附带 `token` 鉴权；`ProtocolVersion = 9`；订阅输出流中首字节 `0x00` 表示二进制输出帧（`1` 字节 tag + `8` 字节大端 `start` + `8` 字节大端 `end` + raw bytes），其余为 JSON 事件帧（`resized` / `controller_changed` / `title_changed` / `foreground_process_changed` / `exited`） [E: packages/core/src/persistent-pty/daemon.ts:8] [E: packages/core/src/persistent-pty/daemon.ts:619] [E: packages/core/src/persistent-pty/daemon.ts:721]。
- **发现、拉起与防锁死重试**：运行时目录默认为 `<global.state>/pty/<id>`，通过读取 `service.json` 并 `oneShot({ op: "ping" })` 核对 `instance_id`、`pid` 与 `protocol`。若需要启动且未出现 `spawn` 错误或已知 `protocol` 不兼容，首次拉起失败后（例如旧进程占用锁）会调用 `abandon()` 换一个全新 UUID 目录重试一次 [E: packages/core/src/persistent-pty/daemon.ts:243] [E: packages/core/src/persistent-pty/daemon.ts:324] [E: packages/core/src/persistent-pty/index.ts:194]。
- **所有权连接（`own`）**：客户端与守护进程保持一条长连接并执行 `socket.unref()`，发送 `{ op: "own", instance_id, ticket }` 宣示归属；`prepare_handoff` 与重启交接均走这条连接 [E: packages/core/src/persistent-pty/daemon.ts:486]。
- **双错误语义（`pipeError`）**：`connect` / `spawn` / `registration` / `protocol` 映射为 `PersistentPty.UnavailableError`（请求确定未发出，上层 `Shell` 可安全回退）；`request` / `response` 映射为 `PersistentPty.RequestError`（请求可能已发出，绝不能重试） [E: packages/core/src/persistent-pty/index.ts:559]。
- **只读不拉起**：`list()`、`get()`、`listPipes()` 使用 `requestIfRunning()`，绝不为了查询列表而冷启动守护进程 [E: packages/core/src/persistent-pty/index.ts:210] [E: packages/core/src/persistent-pty/index.ts:489]。
- **终端焦点与可见退出清理**：`resize` / `control` / `input` 及 `controller` 角色 `attach` 会将该终端设为会话当前焦点（供 `read()` 无参读取屏幕）；订阅流收到 `exited` 事件时触发 `removeVisibleExit()` 自动回收终端 [E: packages/core/src/persistent-pty/index.ts:269] [E: packages/core/src/persistent-pty/index.ts:374] [E: packages/core/src/persistent-pty/index.ts:430]。

### 3. 服务热重启交接（`PtyHandoff` + `daemon.ts`）

1. **旧服务发布票据**：升级/重启前调用 `PtyHandoff.prepare(file, info, timeout)`，通过 SDK 调 `experimental.persistentPty.handoff()`（超时下界 `HANDOFF_TIMEOUT = 3_000ms`；注释指出 handoff 会先保存运行中的 Code Mode 脚本）；若旧服务不支持则回退调用 `shutdown()`；最终以 `0o600` 原子写入 `<file>.pty-handoff` sidecar（含 `source: { id, pid, url }`、`handoff` 与 `expiresAt`） [E: packages/client/src/pty-handoff.ts:15] [E: packages/client/src/pty-handoff.ts:21] [E: packages/client/src/pty-handoff.ts:61]。
2. **传递给新服务**：`PtyHandoff.environment()` 校验 sidecar 未过期且与当前 service file 一致后，注入环境变量 `OPENCODE_PTY_HANDOFF` [E: packages/client/src/pty-handoff.ts:75]。
3. **新服务认领**：`makeDaemonTransport()` 若收到 `inherited`，在服务就绪前核对 `expiresAt` 与 `instanceID`，并通过 `claim(found, inherited.ticket)` 接管原守护进程；任何失败都记录 warn、尝试关闭旧守护进程并调用 `abandon()` 干净重来，保证重启本身永不失败 [E: packages/core/src/persistent-pty/daemon.ts:459]。
4. **清理 sidecar**：新服务上线后调 `PtyHandoff.complete()`，仅当 sidecar 的 `source` 不再匹配自己时才删除它 [E: packages/client/src/pty-handoff.ts:87]。

## Gotchas

- `PersistentPty.create()` 提前检查 `stat(cwd).isDirectory()`，因为底层 `opencode-pty` 的 PTY 库在 cwd 非目录时会静默回退到 `$HOME` [E: packages/core/src/persistent-pty/index.ts:240]。
- `PersistentPty.read()` 的 `lines` 受 `ReadLines` schema 约束（`1..65535` 整数），不传时由守护进程在同一快照内决定当前屏幕高度 [E: packages/core/src/persistent-pty/index.ts:319] [E: packages/core/src/persistent-pty/index.ts:329]。
- `PersistentPty` 的 `handoffPrepared()` 仅检查 `Date.now() < handoffExpiresAt`，调用 `shutdown()` 会立即将 `handoffExpiresAt` 归零 [E: packages/core/src/persistent-pty/index.ts:359] [E: packages/core/src/persistent-pty/index.ts:509]。
- `packages/core/src/persistent-pty/index.ts` 仅包含 TS 客户端协议实现；Rust 守护进程内部线程/ConPTY/屏缓冲实现位于 `packages/process-daemon`，不在本节点源文件范围 `[U]`。

## Sources

- `packages/core/src/pty.ts`
- `packages/core/src/pty/protocol.ts`
- `packages/core/src/pty/pty.ts`
- `packages/core/src/pty/pty.bun.ts`
- `packages/core/src/pty/pty.node.ts`
- `packages/core/src/pty/pty.workerd.ts`
- `packages/core/src/pty/ticket.ts`
- `packages/core/src/persistent-pty.ts`
- `packages/core/src/persistent-pty/index.ts`
- `packages/core/src/persistent-pty/daemon.ts`
- `packages/core/src/persistent-pty/binary.bun.ts`
- `packages/core/src/persistent-pty/binary.node.ts`
- `packages/core/src/persistent-pty/binary.workerd.ts`
- `packages/core/src/persistent-pty/pty-binding.ts`
- `packages/client/src/pty-handoff.ts`

## 相关

- [Core Shell 运行时（V2）](./core-shell-v2.md)
- [Process Daemon](../peripheral/process-daemon.md)
- [HTTP Server](../server/http-server.md)
- [V2 Server 扩展路由](../../surface/server-api/v2-routes-ext.md)
