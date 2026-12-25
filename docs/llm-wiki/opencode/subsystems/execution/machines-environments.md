---
id: execution.machines-environments
title: Machines 与 Environments
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/environments.ts
  - packages/core/src/environment/driver.ts
  - packages/core/src/environment/exec-defaults.ts
  - packages/core/src/environment/files.ts
  - packages/core/src/environment/host.ts
  - packages/core/src/environment/index.ts
  - packages/core/src/environment/local.ts
  - packages/core/src/environment/memory.ts
  - packages/core/src/environment/path.ts
  - packages/core/src/environment/workspace-connector.ts
  - packages/core/src/machine/driver.ts
  - packages/core/src/machine/frames.ts
  - packages/core/src/machine/identity.ts
  - packages/core/src/machine/index.ts
  - packages/core/src/machine/instructions.ts
  - packages/core/src/machine/iroh-binding.ts
  - packages/core/src/machine/iroh.ts
  - packages/core/src/machine/join.ts
  - packages/core/src/machine/link.ts
  - packages/core/src/machine/machines.ts
  - packages/core/src/machine/mux.ts
  - packages/core/src/machine/noise.ts
  - packages/core/src/machine/sql.ts
  - packages/core/src/machine/wire.ts
  - packages/core/src/machine/worker-client.ts
  - packages/core/src/machine/x25519.ts
  - packages/core/src/machine/x25519.workerd.ts
symbols:
  - Environments.Service
  - Environment.Service
  - Environment.local
  - Environment.bare
  - Environment.workspace
  - Environment.unavailable
  - Environment.CurrentWorkingDirectory
  - EnvironmentDriver.lazy
  - EnvironmentHost.Service
  - EnvironmentPath.parse
  - EnvironmentPath.typed
  - EnvironmentPath.resolvePrefixed
  - EnvironmentPath.resource
  - EnvironmentPath.local
  - WorkspaceConnector.Service
  - Machines.Service
  - Machines.relayPolicy
  - MachineTable
  - Identity.Service
  - Join.encode
  - Join.decode
  - Noise.handshake
  - Noise.restoreTransport
  - Frames.open
  - Frames.rekeying
  - Mux.open
  - Mux.encodeFrame
  - Mux.decodeFrame
  - Link.serve
  - Link.resume
  - Link.dial
  - Link.connectMux
  - Link.serveDirect
  - Iroh.listen
  - WorkerClient.dial
  - WorkerClient.stdio
  - MachineInstructions.Service
related:
  - tool.machine
  - execution.file-access-mutation
  - execution.worktree
  - execution.core-shell-v2
  - execution.permissions-v2
  - persistence.database
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `Environment` 与 `Environments` 为 OpenCode 2.x 抽象了统一的文件与进程执行平面（本地宿主、无 OS 的 workerd 裸宿主、按需唤醒的工作区沙箱，以及配对的远端机器）；`packages/core/src/machine/` 则实现基于 `Noise_XX_25519_AESGCM_SHA256`、`mux-v1`（协议 4）多路复用、WebSocket/Iroh QUIC/stdio 三传输模式的远端 worker 协议栈。

## 能回答的问题

- `Environments.Service` 如何统一分类 `local`、`wrk_...` 沙箱与 `<machine>` 配对机器，以及 `local` / `available` 两个布尔位如何防止远端驱动冒充宿主权限？
- `EnvironmentPath` 的路径前缀语法与安全校验如何区分 Windows 盘符、URL、拼写错误机器名、UNC 共享路径和本地同名目录？
- `Machines.Service` 如何用 Ed25519 主机密钥、一次性 `ocjoin_` 邀请哈希与 Noise XX 双向签名握手完成配对与重连，并支持 worker 间点对点 Iroh 文件拷贝/端口转发？
- 协议 3（`Frames` 分片 JSON）与协议 4（`mux-v1` 4 层 DRR 优先级通道复用与 `bulk` 流式读写）分别如何工作，以及如何支持 Durable Object 休眠恢复？
- `MachineDriver` 在同一 worker 实例重连时如何做 make-before-break 5 秒排空（`DRAIN_GRACE`）与 `output-file` 直写？

## 职责边界

- **`environment/` + `environments.ts`**：定义 `Files` / `spawner` / `spawnToFile` 接口与环境路由；提供本地 raw `node:fs` 驱动（`local.ts`）、内存驱动（`memory.ts`）、基于 GNU coreutils 的命令回退实现（`exec-defaults.ts`）、跨环境路径解析（`path.ts`）和惰性代理（`driver.ts`） [E: packages/core/src/environment/index.ts:89] [E: packages/core/src/environment/local.ts:26] [E: packages/core/src/environments.ts:57]。
- **`machine/`**：管理配对机器身份与密钥（`identity.ts` / `sql.ts` / `join.ts`）、加密传输（`noise.ts` / `x25519*.ts` / `frames.ts` / `mux.ts` / `link.ts` / `iroh*.ts`）、wire schema（`wire.ts`）、驱动与文件/进程状态机（`driver.ts`）、拉取/管道客户端（`worker-client.ts`）以及注入模型上下文的机器列表指令（`instructions.ts`）。

## 关键文件分组

| 分组 | 文件 | 职责 |
|---|---|---|
| 环境抽象 | `environments.ts`, `environment/{index,driver,files,host,local,memory,exec-defaults,path,workspace-connector}.ts` | 统一执行平面、`local`/`bare`/`workspace`/`unavailable` 构造、跨环境路径规则 |
| 身份与配对 | `machine/{identity,sql,join,machines,instructions}.ts` | Ed25519 home key（文件或 KV）、`machine` 表、`ocjoin_` 编码、P2P 链接管理、系统指令 |
| 加密与成帧 | `machine/{noise,x25519,x25519.workerd,frames,mux,wire}.ts` | Noise XX、X25519（含 workerd JS 实现）、v3 分片帧、v4 `mux-v1` 多路复用、wire v3/v4 schema |
| 传输与驱动 | `machine/{link,iroh,iroh-binding,driver,worker-client,index}.ts` | 握手与休眠恢复、Iroh QUIC、WebSocket/stdio pull/pipe 模式、RPC/流与排空状态机 |

## 一、Environments 与 Environment 抽象

- **三大目标分类**：`Environments.classify(id)` 将 `Environment.localID`（`"local"`）路由到宿主（`EnvironmentHost.available` 为真用 `local`，否则 `bare`），`Workspace.isID(id)`（`wrk_...`）路由到惰性沙箱句柄，其余路由到 `Machines.get(id)`（被删机器返回 `Environment.unavailable` 而非回落宿主） [E: packages/core/src/environments.ts:47] [E: packages/core/src/environments.ts:57]。
- **权限位隔离**：`Environment.make()` 强制以显式 `options.local === true` 和 `options.available !== false` 赋值，保证远端 driver 绝无法通过 `driver.options` 声明宿主权限 [E: packages/core/src/environment/index.ts:111]。
- **文件契约（`environment/files.ts`）**：`stat` 不跟随末级 symlink（返回 `"symlink"`），`read` / `list` 跟随末级 symlink；`localFiles` 特意绕开 Effect 的 `FileSystem`（其 `stat` 总是跟随 symlink）直调 `node:fs/promises`，其 `writeStream` 先以 `0o600` 写入同目录临时文件、保留既有文件低 `0o777` 权限位（不继承 setuid/setgid/sticky）后原子 `rename` [E: packages/core/src/environment/local.ts:26] [E: packages/core/src/environment/local.ts:104] [E: packages/core/src/environment/local.ts:129]。
- **进程回退（`exec-defaults.ts`）**：未提供原生 `overrides` 的驱动通过 `sh` + GNU coreutils/findutils 实现 8 个文件操作，用退出码 `44`（NotFound）/ `45`（WrongKind）/ `46`（Failed）避免解析本地化错误文案（单次整文件读取上限 `64 MiB`） [E: packages/core/src/environment/exec-defaults.ts:19] [E: packages/core/src/environment/exec-defaults.ts:21]。`execSpawnToFile` 以 `umask 077; set -C; exec >"$out" 2>&1` 直写输出文件，并拒绝以 `-` 开头的命令名 [E: packages/core/src/environment/exec-defaults.ts:142] [E: packages/core/src/environment/exec-defaults.ts:161]。
- **跨环境流读预取（`readAhead`）**：首块小读（`256 KiB`）独自发往链路降低首字节延迟，后续块翻倍至 `4 MiB`（最多 `READS_AHEAD = 3` 并发），支持按中继策略动态收窄块上限 [E: packages/core/src/environment/files.ts:118]。
- **路径规则（`environment/path.ts`）**：`typed()` 仅在前缀 ≥2 字符且非 URL（排除 `//`）时解析；大写/下划线等拼错前缀（`GPU:/work/x`）直接报错 `Machines.NotFound`，防止静默落回本地相对目录；`resolvePrefixed()` 按目标平台规则校验绝对性（Windows 下 `C:sub` 相对路径报错），可选拒绝 UNC 共享与设备路径（`rejectWindowsShare`），避免访问共享时触发 SMB 认证 [E: packages/core/src/environment/path.ts:57] [E: packages/core/src/environment/path.ts:145] [E: packages/core/src/environment/path.ts:154]。

## 二、配对、身份与 `Machines.Service`

- **主机身份（`Identity.Service`）**：原始 32 字节 Ed25519 seed 存于 `<global.state>/machine/home-key`（POSIX 强制拒读组/他人可读文件，同 `ssh` 规则），或通过 `kvNode` 以 base64url 存于 `KV` 的 `machine.home-key`（用于 workerd） [E: packages/core/src/machine/identity.ts:11] [E: packages/core/src/machine/identity.ts:132] [E: packages/core/src/machine/identity.ts:185]。
- **邀请与配对**：`Join.encode()` 生成 `ocjoin_<base64url JSON>`（版本 `1`，上限 `4_096` 字符，TTL `INVITE_TTL = 5 分钟`）；KV 键 `machine.invite:<id>` **只存 secret 的 SHA-256 哈希**，且兑换时无论成败立即删除（一次性消费） [E: packages/core/src/machine/join.ts:6] [E: packages/core/src/machine/machines.ts:189] [E: packages/core/src/machine/machines.ts:592]。`MachineTable` 持久化 `id` 与唯一索引的 worker 公钥 `key`（base64url） [E: packages/core/src/machine/sql.ts:4]。
- **P2P 链接（`copy` / `forward`）**：两台已配对 worker 可经 Iroh 建直连/中继对等链路，home 仅颁发一次性 `token` 执行 `peer-send`/`peer-receive`（原子文件拷贝）和 `peer-allow`/`peer-forward`（回环端口转发）；若任一机器被删除或换钥重配，记录 `endedLinks` 并在存活 worker 在线时或下次重连时回放 `peer-close` 直到确认 [E: packages/core/src/machine/machines.ts:365] [E: packages/core/src/machine/machines.ts:655] [E: packages/core/src/machine/machines.ts:670]。
- **中继限流策略（`relayPolicy`）**：直连 Iroh/WebSocket 用 `4 MiB` 分块不限并发；n0 公共中继用 `64 KiB` 分块 + 读写方向各 1 个全局 permit（防队头阻塞和 bufferbloat）；自定义 Iroh 中继用 `256 KiB` 分块 + 各 4 个全局 permit [E: packages/core/src/machine/machines.ts:105]。
- **机器指令（`MachineInstructions`）**：在 `machines` flag 开启且身处服务器 Location 时，以键 `core/machines/v2` 生成增量更新的系统指令，把机器分为 `usable`（含在线/离线）与 `needs-you`（未配对/不兼容）两档 [E: packages/core/src/machine/instructions.ts:12] [E: packages/core/src/machine/instructions.ts:90]。

## 三、加密握手、分帧与 `mux-v1` 多路复用

- **Noise XX 握手（`link.ts` + `noise.ts`）**：固定 `Noise_XX_25519_AESGCM_SHA256`、`PROLOGUE = "opencode-link-v1"`，3 条定长消息（32 / 192 / 193 字节）：home 先在 msg 2 签发 Ed25519 证明 `HOME || home static || h1`，worker 验证后才在 msg 3 发送自己的身份签名与 `hasSecret || secret`（未配对重连填全零防止中继按长度识别） [E: packages/core/src/machine/link.ts:44] [E: packages/core/src/machine/link.ts:46] [E: packages/core/src/machine/link.ts:480]。随后每方向每 `REKEY_INTERVAL = 2^20` 条消息自动调用 Noise `Rekey()` [E: packages/core/src/machine/link.ts:57] [E: packages/core/src/machine/frames.ts:187]。
- **workerd 密码兼容**：`#x25519` 在 Node/Bun 使用原生 `node:crypto`，在 workerd 切换为 TweetNaCl 常量时间纯 JS RFC 7748 实现（`x25519.workerd.ts`）；`noise.ts` 对空 AAD 和空明文跳过 `setAAD`/`update` 以规避 workerd AES-GCM 报错 [E: packages/core/src/machine/x25519.ts:5] [E: packages/core/src/machine/x25519.workerd.ts:34] [E: packages/core/src/machine/noise.ts:324]。
- **双协议协商（`PROTOCOL_MIN = 3`, `PROTOCOL_MAX = 4`）**：握手后首条帧总是以 wire-v3 发送 `Hello`；版本不匹配时 home 可尽力回传 `hello-refused` 提示升级 [E: packages/core/src/machine/wire.ts:43] [E: packages/core/src/machine/link.ts:248]。
  - **协议 3（`Frames`）**：`0x00`（FINAL）/ `0x01`（MORE，`65,518` 字节满片），单消息上限 `160 MiB`；支持 `prioritizeToWorker` 让控制消息抢占 >`16 KiB` 的文件写入 [E: packages/core/src/machine/frames.ts:17] [E: packages/core/src/machine/frames.ts:30] [E: packages/core/src/machine/link.ts:61]。
  - **协议 4（`mux-v1`）**：5 字节头 `(kind<<4)|flags` + `channelID(u32be)`，`kind` 为 `1..7`（首字节 `0x10..0x7F` 永不与 v3 的 `0x00`/`0x01` 冲突）。Channel 0 传 `SETTINGS`/`GOAWAY`，Channel 1（`control`，上限 `16 MiB`）严格 Tier 1 抢占传 JSON RPC，动态通道 `>= 2`（home 奇数、worker 偶数）按 Tier 2（`pty` 轮询）与 Tier 3（`mcp`/`forward`/`bulk` 加权 DRR）调度，最大并发 `256` 通道；受接收端信用窗口控制，并支持 `WORKERD_BUDGETS`（control `256 KiB`、bulk `2 MiB`） [E: packages/core/src/machine/mux.ts:22] [E: packages/core/src/machine/mux.ts:35] [E: packages/core/src/machine/mux.ts:169] [E: packages/core/src/machine/mux.ts:712]。
- **休眠恢复（`Resumable`）**：`Link.serve` / `Link.resume` 通过 `persist` 回调在每次帧收发同步保存 CipherState 密钥、decimal 字符串 nonce 与紧凑 `mux.ResumableState`（无半帧/无活跃动态通道时有效），供 Durable Object 休眠后零握手无缝恢复 [E: packages/core/src/machine/link.ts:75] [E: packages/core/src/machine/link.ts:398] [E: packages/core/src/machine/mux.ts:143]。

## 四、传输载体与 `MachineDriver`

- **Iroh QUIC（`iroh.ts`）**：ALPN `"opencode-link/1"`，密钥复用 home Ed25519 seed（因此 endpoint ID 即 home 公钥），每消息加 2 字节大端长度前缀跑在单条双向 QUIC 流上；`configureBuilder()` 强制先 `applyN0()` 再 `relayMode()`，否则自定义中继会被静默覆盖 [E: packages/core/src/machine/iroh.ts:16] [E: packages/core/src/machine/iroh.ts:105]。
- **Pull / Pipe 客户端（`worker-client.ts`）**：`WorkerClient.dial()` 通过 `Link.serveDirect` 连接固定公钥的 `opencode-worker serve`（WebSocket 等二进制载体）；`WorkerClient.stdio()` 用 4 字节大端长度前缀直接跑在 `ssh` 或容器 `exec` 已认证字节流上 [E: packages/core/src/machine/worker-client.ts:288] [E: packages/core/src/machine/worker-client.ts:316]。
- **`MachineDriver`（`driver.ts`）**：
  - 同一 `hello.instance` 重连且旧链接仍有在途 RPC 或动态通道时，旧链接进入 `drainLink`（发 `GOAWAY(Superseded)` 并保留最多 `DRAIN_GRACE = 5s` 接收晚到回复），新链接立刻接管新请求；`instance` 变化则立即判所有进程 `ProcessLost(Restarted)` [E: packages/core/src/machine/driver.ts:30] [E: packages/core/src/machine/driver.ts:378] [E: packages/core/src/machine/driver.ts:446]。
  - 协议 4 且文件 > `BULK_THRESHOLD = 64 KiB`（或无界 `read` / `stream` / `writeStream`）自动切换至 `mux-v1` `bulk-read` / `bulk-write` 二进制流（整文件缓存上限宿主 `64 MiB` / workerd `16 MiB`），避免 JSON base64 膨胀 [E: packages/core/src/machine/driver.ts:36] [E: packages/core/src/machine/driver.ts:38] [E: packages/core/src/machine/driver.ts:1253]。
  - 进程 `startProcess` 在收到 `outputFile` 时校验 `hello.capabilities?.includes("output-file")`；连接丢失时给予 `START_GRACE = 15s` 等待重连确认 pid 归属；stdin 单片上限 `64 KiB` [E: packages/core/src/machine/driver.ts:28] [E: packages/core/src/machine/driver.ts:34] [E: packages/core/src/machine/driver.ts:701]。

## Gotchas

- `Machines.Service` 启动时一次性把 `machine` 表加载到内存，注释注明另一进程对共享数据库做的增删需重启后才可见 [E: packages/core/src/machine/machines.ts:244]。
- `Iroh.serve` 中 `describe()` 会回退挑选非 relay 且 RTT 最低的路径，因为 Iroh 按 remote key 而非单条连接选路径，worker 重拨时新连接可能拿不到 `isSelected` [E: packages/core/src/machine/iroh.ts:142]。
- `MachineDriver` 的 `busy` 回调精准计数 `processes`、`pending`、`links`、`draining` 与 `mux.openChannels()`，供可休眠宿主判断何时允许挂起 [E: packages/core/src/machine/driver.ts:337]。
- `WorkerClient.fromWebSocket` 对已 `OPEN` 的 Cloudflare socket 须在 `accept()` 后无 `await` 立即调用，否则会错过 worker 的首条握手消息 [E: packages/core/src/machine/worker-client.ts:251]。

## Sources

- `packages/core/src/environments.ts`
- `packages/core/src/environment/driver.ts`
- `packages/core/src/environment/exec-defaults.ts`
- `packages/core/src/environment/files.ts`
- `packages/core/src/environment/host.ts`
- `packages/core/src/environment/index.ts`
- `packages/core/src/environment/local.ts`
- `packages/core/src/environment/memory.ts`
- `packages/core/src/environment/path.ts`
- `packages/core/src/environment/workspace-connector.ts`
- `packages/core/src/machine/driver.ts`
- `packages/core/src/machine/frames.ts`
- `packages/core/src/machine/identity.ts`
- `packages/core/src/machine/index.ts`
- `packages/core/src/machine/instructions.ts`
- `packages/core/src/machine/iroh-binding.ts`
- `packages/core/src/machine/iroh.ts`
- `packages/core/src/machine/join.ts`
- `packages/core/src/machine/link.ts`
- `packages/core/src/machine/machines.ts`
- `packages/core/src/machine/mux.ts`
- `packages/core/src/machine/noise.ts`
- `packages/core/src/machine/sql.ts`
- `packages/core/src/machine/wire.ts`
- `packages/core/src/machine/worker-client.ts`
- `packages/core/src/machine/x25519.ts`
- `packages/core/src/machine/x25519.workerd.ts`

## 相关

- [machine 工具](../../surface/tools/machine.md)
- [文件访问与变更](./file-access-mutation.md)
- [Worktree 与 Workspace 生命周期](./worktree.md)
- [Core Shell 运行时（V2）](./core-shell-v2.md)
- [权限系统（V2）](./permissions-v2.md)
- [数据库与迁移](../persistence/database.md)
