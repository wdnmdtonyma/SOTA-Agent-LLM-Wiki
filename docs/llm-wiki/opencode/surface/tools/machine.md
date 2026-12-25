---
id: tool.machine
title: Machine 工具集（list / copy / move / forward / unforward）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/machine.ts
  - packages/schema/src/config/flag.ts
symbols: [MachineTools]
related: [subsys.tools.v2, execution.machines-environments, execution.file-access-mutation, execution.permissions-v2, tool.session-control, ref.permission-actions, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `machine.{list,copy,move,forward,unforward}` 是在 `machines` flag 启用且处于服务端主环境（`Environment.localID`）时注册的一组多机器协作工具，用于查看配对机器状态、在机器间或机器与本机间安全传输单文件，以及建立/拆除 loopback 端口转发。

## 能回答的问题

- 5 个 `machine.*` 工具的 wire name、Code Mode 设置与启用条件是什么？
- `machine.copy` / `machine.move` 什么时候走机器直连 `machines.copy`，什么时候走服务端流式中继 `relayCopy`？
- `relayCopy` 如何通过临时文件、不可中断写入和 read-ahead 流水线保证跨机文件传输的原子性与性能？
- 哪些操作会触发 `read`、`edit`、`external_directory` 与 `machine_forward` 权限断言？

## 1. Identity

| Wire name | Namespace | Code Mode 路径 | `codemode` | 插件 ID |
|---|---|---|---|---|
| `machine_list` | `machine` [E: packages/core/src/tool/plugin/machine.ts:197] | `tools.machine.list` [E: packages/core/src/tool/plugin/machine.ts:202] | `{ idempotent: true }` | `opencode.tool.machine` [E: packages/core/src/tool/plugin/machine.ts:44] |
| `machine_copy` | `machine` | `tools.machine.copy` [E: packages/core/src/tool/plugin/machine.ts:211] | `true` | 同左 |
| `machine_move` | `machine` | `tools.machine.move` [E: packages/core/src/tool/plugin/machine.ts:220] | `true` | 同左 |
| `machine_forward` | `machine` | `tools.machine.forward` [E: packages/core/src/tool/plugin/machine.ts:229] | `true` | 同左 |
| `machine_unforward` | `machine` | `tools.machine.unforward` [E: packages/core/src/tool/plugin/machine.ts:253] | `true` | 同左 |

- **门控条件**：`Flag.enabled("machines")` 为真且 `environment.id === Environment.localID` [E: packages/core/src/tool/plugin/machine.ts:51]。
- 即使当前没有任何已配对机器，这 5 个工具仍会被注册，这样会话中途接入第一台机器时工具目录保持不变。

## 2. 用途定位

- **`machine.list`**：查看所有配对机器及其连接状态（`online`、`offline`、`unpaired`、`incompatible`）。
- **`machine.copy` / `move`**：跨机器或机器与本机之间的**单文件**复制/移动（不支持目录；同机操作应改用 `shell`）。
- **`machine.forward` / `unforward`**：将一台机器上的 loopback 端口映射到另一台机器上的 loopback 端口（连接在两台机器间直通，直至 `unforward` 或任一方断开）。

## 3. 输入 Schema

| 工具 | 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|---|
| `list` | — | `{}` [E: packages/core/src/tool/plugin/machine.ts:15] | — | — | 无参数 |
| `copy` / `move` | `from` | `string` [E: packages/core/src/tool/plugin/machine.ts:17] | 是 | — | 源文件路径（如 `gpu:~/data.bin` 或 `/tmp/data.bin`） |
| `copy` / `move` | `to` | `string` | 是 | 父目录必须存在 | 目标文件路径（支持 `local:...` 指代本机；已有文件会被覆盖） |
| `forward` | `from` | `{ machine: Machines.Name, port: int }` [E: packages/core/src/tool/plugin/machine.ts:29]、[E: packages/core/src/tool/plugin/machine.ts:33] | 是 | `port: 1..65535` | 监听端机器与 loopback 端口 |
| `forward` | `to` | `{ machine: Machines.Name, port: int }` | 是 | `port: 1..65535` | 目标端机器与 loopback 端口 |
| `unforward` | `id` | `string` [E: packages/core/src/tool/plugin/machine.ts:38] | 是 | — | `machine.forward` 返回的转发 ID |

## 4. 输出 & 大小/截断限制

- `machine.list`：`{ machines: Machines.Info[] }` [E: packages/core/src/tool/plugin/machine.ts:15]。
- `machine.copy` / `move`：`{ from: string, to: string }` [E: packages/core/src/tool/plugin/machine.ts:27]。
- `machine.forward`：`{ id: string }` [E: packages/core/src/tool/plugin/machine.ts:37]。
- `machine.unforward`：`{ removed: boolean }` [E: packages/core/src/tool/plugin/machine.ts:41]。
- 无硬性文件字节上限；流式中继对非 relay 远端源最多流水化 `3 * 1024 * 1024`（3 MiB）并发在途读取 [E: packages/core/src/tool/plugin/machine.ts:145]。

## 5. 权限

- **`copy` / `move`**：
  1. `access.authorizeExternal([source, target], context)`（越界时断言 `external_directory`）。
  2. `permission.assert({ action: "read", resources: [source.resource], save: [FileAccess.always(source)], ... })` [E: packages/core/src/tool/plugin/machine.ts:76]。
  3. `fileWrite.authorize(target, context)`（`edit` 授权）[E: packages/core/src/tool/plugin/machine.ts:83]。
  4. 仅 `move` 时额外执行 `fileWrite.authorize(source, context)`（因为完成后会删除源文件）[E: packages/core/src/tool/plugin/machine.ts:84]。
- **`forward`**：`permission.assert({ action: "machine_forward", resources: ["<from> <to>"], save: ["<from> <to>"], ... })`，其中 `<from>` / `<to>` 形如 `machine:port` [E: packages/core/src/tool/plugin/machine.ts:240]。
- **`list` / `unforward`**：无额外 leaf 级断言，依赖注册表 whole-tool filtering。

## 6. `execute()` 走读

### 6.1 `transfer`（`copy` 与 `move`）

1. 解析 `source`、`target`；拒绝两边都在本机（无 `machine`）、任一环境不可用（如 bare server 无本地文件系统）或 `source.environment.id === target.environment.id` 的调用。
2. 依次完成 `authorizeExternal`、源 `read`、目标 `edit`、以及 `move` 时的源 `edit` 授权。
3. **直连快路径**：当两边都是配对机器且**都不是** workspace 沙箱（`!Workspace.isID(...)`）时，直接调用 `machines.copy(...)`；若是 `move`，完成后调用 `source.environment.files.remove(source.absolute)` [E: packages/core/src/tool/plugin/machine.ts:97]。
4. **服务端中继（`relayCopy`）**：当任一端是本机或 workspace 沙箱时走流式中继 [E: packages/core/src/tool/plugin/machine.ts:104]、[E: packages/core/src/tool/plugin/machine.ts:117]：
   - 校验源为普通文件、目标父目录存在且为目录、目标自身不是目录。
   - 根据 `machines.transferPolicy` 决定流控与分块大小；若目标支持 `writeStream` 则优先直连流式写入。
   - 对于非 relay 远端源，使用 `Environment.readAhead(..., 3 * 1024 * 1024, policy.chunkBytes)` 预读以压满 Iroh/WebSocket 管道；否则使用 `Environment.paginate` [E: packages/core/src/tool/plugin/machine.ts:145]。
   - 非 `writeStream` 目标先在同目录写入临时文件 `.opencode-copy-<uuid>.tmp`（空文件也确保创建），每次写/追加/重命名均包裹 `Effect.uninterruptible`，全部字节到达后才 `move` 原子替换目标；失败或中断且未 move 时在 `onExit` 删除临时文件。
   - `move` 在目标落盘后删除源文件。

### 6.2 `forward` / `unforward` / `list`

- `list` 直接返回 `machines.list()`。
- `forward` 断言 `machine_forward` 后调用 `machines.forward` 返回转发 ID [E: packages/core/src/tool/plugin/machine.ts:245]。
- `unforward` 调用 `machines.unforward(input.id)` 返回 `{ removed }` [E: packages/core/src/tool/plugin/machine.ts:258]。

## 7. 设计动机、边缘情况与陷阱

- **Workspace 沙箱走中继**：注释指出 workspace 沙箱不属于当前 home 的配对 worker，因此即使两端都带远端前缀，只要含 `wrk_…` ID 就必须经服务端 `relayCopy` 转发而不能走 `machines.copy`。
- **防中断损坏目标**：`relayCopy` 的写/追加/移动使用 `Effect.uninterruptible`，保证在途操作完成后再执行 `onExit` 清理临时文件，防止并发删除或截断已有目标文件。
- **跨机目录拷贝拒绝**：`copy`/`move` 只接受常规单文件（且通过 `typeFollowing` 检查符号链接目标），传目录会报错。
- **空文件处理**：零字节文件在循环结束后仍会显式写入一次空 `Uint8Array(0)` 到临时文件并 `move` 到目标位置，保证空文件也能正常复制/覆盖。

## Sources

- `packages/core/src/tool/plugin/machine.ts`
- `packages/schema/src/config/flag.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [机器与环境](../../subsystems/execution/machines-environments.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [会话控制工具](./session-control.md)
- [权限动作参考](../../reference/permission-actions.md)
- [工具目录](../../reference/tool-catalog.md)
