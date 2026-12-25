---
id: cli.commands
title: CLI 子命令与参数目录
kind: catalog
tier: T1
v: v2
source:
  - packages/cli/src/commands/commands.ts
  - packages/cli/src/index.ts
  - packages/cli/src/commands/handlers/acp.ts
  - packages/cli/src/commands/handlers/api.ts
  - packages/cli/src/commands/handlers/default.ts
  - packages/cli/src/commands/handlers/mini.ts
  - packages/cli/src/commands/handlers/models.ts
  - packages/cli/src/commands/handlers/reload.ts
  - packages/cli/src/commands/handlers/run.ts
  - packages/cli/src/commands/handlers/serve.ts
  - packages/cli/src/commands/handlers/service/set.ts
symbols: [Commands, PrintLogs, Standalone, Server]
related: [cli.lildax-framework, cli.run, server-api.overview, integrations.acp, tui.runtime-hosting, ref.env-vars]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/cli/src/commands/commands.ts` 通过 `Spec.make` 定义了 OpenCode 2.6.7 的完整 CLI 命令树：1 个根命令（默认启动 TUI）、19 个顶层子命令（含 7 个命令组与 1 个隐藏别名 `login`）以及 34 个嵌套叶子命令（合计 54 个 `Spec.make` 节点、47 个可执行 handler 映射，另有 `upgrade` 的别名 `update`）。

## 能回答的问题

- OpenCode 2.x 的 CLI 有哪些全局 flag，哪些命令支持 `--server` / `--standalone`？
- `opencode run`、`opencode mini`、`opencode serve`、`opencode acp`、`opencode api` 的参数与默认值分别是什么？
- `debug`、`auth`、`mcp`、`plugin`、`session`、`service`、`machine` 各自包含哪些子命令？
- 哪些 flag 或命令是隐藏的（例如 `--yolo`、`--dangerously-skip-permissions`、`--demo`、`login`）？

## 全局与共享参数

- **`--print-logs`**（`PrintLogs`，根命令全局 flag，默认 `false`）：打印日志到 stderr（服务端日志需配合 `--standalone`） [E: packages/cli/src/commands/commands.ts:8] [E: packages/cli/src/framework/runtime.ts:81]。
- **`--standalone`**（`Standalone`，默认 `false`）：使用私有 stdio 子进程服务端，不连接后台服务 [E: packages/cli/src/commands/commands.ts:15]。
- **`--server <url>`**（`Server`，可选）：连接指定 URL 或 host（裸 host 经 `inferServerURL` 补全协议） [E: packages/cli/src/commands/commands.ts:22]。
- **`PermissionParams`**（根命令与 `run` 复用）：`--auto`（默认 `false`）、隐藏的 `--yolo`（默认 `false`）与 `--dangerously-skip-permissions`（默认 `false`） [E: packages/cli/src/commands/commands.ts:49]。
- **`LoginParams`**（`auth login` 与隐藏命令 `login` 复用）：位置参数 `[target]`、`--method`、`--answer <key=value>`（最多重复 100 次） [E: packages/cli/src/commands/commands.ts:61]。

## 根命令（默认启动 TUI）

- `opencode [directory]`（可由编译期 `OPENCODE_CLI_NAME` 定制二进制名） [E: packages/cli/src/commands/commands.ts:73]
  - 参数：`[directory]`（校验为真实目录，否则输出帮助而非 ENOENT [E: packages/cli/src/commands/handlers/default.ts:24]）、`--standalone`、`--server`、`--auto` / `--yolo` / `--dangerously-skip-permissions`、`-c, --continue`、`--session, -s <id>`、`--prompt, -p <text>` [E: packages/cli/src/commands/commands.ts:76]。

## 顶层独立命令（12 个，含 1 个隐藏别名）

| 命令（别名） | ServerFlags | 位置参数与 Flag（含默认/约束） | Handler 与要点 |
|---|---|---|---|
| `upgrade`（`update`） | 否 | `[target]`（版本号，可带/不带前导 `v`）；`-m, --method`（`curl\|npm\|pnpm\|bun\|yarn\|vp\|brew\|winget`） [E: packages/cli/src/commands/commands.ts:95] | `handlers/upgrade.ts` |
| `uninstall` | 否 | `--dry-run`（默认 `false`）；`-f, --force`（默认 `false`） [E: packages/cli/src/commands/commands.ts:110] | `handlers/uninstall.ts`；保留会话数据、配置与状态 |
| `acp` | 否 | `--login`（默认 `false`） [E: packages/cli/src/commands/commands.ts:124] | `handlers/acp.ts`；置 `OPENCODE_CLIENT=acp` 并启动独立服务端通过 ndJSON 接入 ACP [E: packages/cli/src/commands/handlers/acp.ts:24] |
| `api` | 是 | `<operation \| method path>`（1–2 个位置参数）；`-d, --data`；`-H, --header <name:value>`（≤100）；`--param <k=v>` [E: packages/cli/src/commands/commands.ts:133] | `handlers/api.ts`；单参数时拉 `/openapi.json` 解析 `operationId`，双参数直接发原始 HTTP 请求 [E: packages/cli/src/commands/handlers/api.ts:90] |
| `login`（**hidden**） | 是 | 复用 `LoginParams`（`[target]`、`--method`、`--answer`） [E: packages/cli/src/commands/commands.ts:252] | 复用 `handlers/auth/login.ts` |
| `models` | 是 | 无 [E: packages/cli/src/commands/commands.ts:349] | `handlers/models.ts`；等待插件激活后排序打印 `providerID/modelID` [E: packages/cli/src/commands/handlers/models.ts:19] |
| `stats` | 是 | `--days <N≥0>`、`--year <1970..9999>`、`--all`、`--project <id\|.>`、`--models`、`--tools`、`--cost`、`--full`、`--limit <N≥1, 默认 5>`、`--json` [E: packages/cli/src/commands/commands.ts:353] | `handlers/stats.ts` |
| `mini` | 是 | `-c, --continue`、`-s, --session`、`--fork`、`--replay`（可用 `--no-replay` 关闭）、`--replay-limit <N>`（默认 200）、`-m, --model`、`--agent`、`-p, --prompt`、隐藏 `--demo` [E: packages/cli/src/commands/commands.ts:384] | `handlers/mini.ts` → `mini.ts` |
| `run` | 是 | `[message...]`（0+ 位置参数）、`-c, --continue`、`-s, --session`、`--fork`、`-w, --worktree[=name]`（可选值 flag）、`-m, --model`、`--agent`、`--format <default\|json>`（默认 `default`）、`-f, --file`（≤100）、`--title`、`--archived`、`--thinking`、`--auto` / `--yolo` / `--dangerously-skip-permissions` [E: packages/cli/src/commands/commands.ts:420] | `handlers/run.ts` → `run/run.ts`（`autostart: false`） [E: packages/cli/src/commands/handlers/run.ts:10] |
| `reload` | 是 | 无 [E: packages/cli/src/commands/commands.ts:564] | `handlers/reload.ts`；调用 `client.location.reload()` [E: packages/cli/src/commands/handlers/reload.ts:14] |
| `pair` | 否 | `--url <http(s)>`、`--remote`、`-y, --yes` [E: packages/cli/src/commands/commands.ts:615] | `handlers/pair.ts`；打印一次性连接链接，必要时启用 OpenTunnel |
| `serve` | 否 | `--hostname`、`--port <0..65535>`、`--cors <origin>`（可重复，0+）、`--service`、`--stdio` [E: packages/cli/src/commands/commands.ts:634] | `handlers/serve.ts`；`--service` 与 `--stdio` 互斥 [E: packages/cli/src/commands/handlers/serve.ts:9] |

## 嵌套命令组（7 组，共 34 个叶子命令）

### `debug`（4 个）

| 子命令 | ServerFlags | 参数 | 说明 |
|---|---|---|---|
| `debug agents` | 是 | 无 | 列出所有 Agent [E: packages/cli/src/commands/commands.ts:153] |
| `debug config` | 是 | 无 | 列出配置来源 [E: packages/cli/src/commands/commands.ts:154] |
| `debug heap-dump` | 仅 `--server` | `--directory <dir>` | 触发运行中服务端写入 heap snapshot 并输出路径 [E: packages/cli/src/commands/commands.ts:155] |
| `debug paths` | 否 | `[name]`（`db\|home\|data\|config\|cache\|state\|tmp\|bin\|log\|repos`） | 输出全局路径或单个路径 [E: packages/cli/src/commands/commands.ts:165] |

### `auth`（6 个，组级挂载 `ServerFlags`）

| 子命令 | 参数 | 说明 |
|---|---|---|
| `auth list` | `--format <default\|json>`（默认 `default`） | 列出集成与凭据 [E: packages/cli/src/commands/commands.ts:193] |
| `auth login` | 复用 `LoginParams`（`[target]`、`--method`、`--answer`） | 连接集成 [E: packages/cli/src/commands/commands.ts:202] |
| `auth logout` | `[target]`、`[credential]` | 退出已保存账号（缺省时弹出选择器） [E: packages/cli/src/commands/commands.ts:206] |
| `auth export` | `[target]` | 以 JSON 打印存储的凭据（含密钥） [E: packages/cli/src/commands/commands.ts:219] |
| `auth import` | `[file]`（缺省读 stdin） | 导入 `auth export` 导出的凭据 [E: packages/cli/src/commands/commands.ts:228] |
| `auth switch` | `[target]`、`[credential]` | 切换某集成的激活账号 [E: packages/cli/src/commands/commands.ts:237] |

### `mcp`（4 个）

| 子命令 | ServerFlags | 参数 | 说明 |
|---|---|---|---|
| `mcp list` | 是 | 无 | 列出已配置 MCP 服务器及状态 [E: packages/cli/src/commands/commands.ts:261] |
| `mcp add` | 否 | `<name>`、`[command...]`（位于 `--` 之后）、`--url`、`--header <k=v>`、`--env <k=v>`、`--global`（默认 `false`） | 写入项目或全局配置 [E: packages/cli/src/commands/commands.ts:265] |
| `mcp auth` | 是 | `[name]` | OAuth 远端 MCP 服务器认证 [E: packages/cli/src/commands/commands.ts:288] |
| `mcp logout` | 是 | `<name>` | 删除 MCP 服务器 OAuth 凭据 [E: packages/cli/src/commands/commands.ts:295] |

### `plugin`（5 个）

| 子命令 | ServerFlags | 参数 | 说明 |
|---|---|---|---|
| `plugin list` | 是 | `--builtin`（默认 `false`） | 列出插件（可选包含内置服务端插件） [E: packages/cli/src/commands/commands.ts:305] |
| `plugin add` | 否 | `<package>` | 安装 npm 或 Git 插件并加入全局配置 [E: packages/cli/src/commands/commands.ts:315] |
| `plugin check` | 是 | `[target]` | 检查包插件更新 [E: packages/cli/src/commands/commands.ts:321] |
| `plugin update` | 是 | `[target]`（缺省更新全部过期插件） | 更新包插件 [E: packages/cli/src/commands/commands.ts:331] |
| `plugin remove` | 否 | `<package>` | 从全局配置移除插件 [E: packages/cli/src/commands/commands.ts:341] |

### `session`（4 个，组级挂载 `ServerFlags`）

| 子命令 | 参数 | 说明 |
|---|---|---|
| `session list` | `-n, --max-count <N≥1>`（默认 100）、`--format <table\|json>`（默认 `table`） | 列出当前项目顶层会话（最新优先） [E: packages/cli/src/commands/commands.ts:476] |
| `session delete` | `<sessionID>` | 删除指定会话及其子会话 [E: packages/cli/src/commands/commands.ts:491] |
| `session export` | `[session]`、`--sanitize`（默认 `false`） | 导出会话 JSON（可选脱敏） [E: packages/cli/src/commands/commands.ts:497] |
| `session import` | `<file>`（文件或 URL）、`--directory <dir>` | 导入会话 JSON [E: packages/cli/src/commands/commands.ts:510] |

### `service`（7 个）

| 子命令 | 参数 | 说明 |
|---|---|---|
| `service start` | 无 | 启动后台服务 [E: packages/cli/src/commands/commands.ts:525] |
| `service restart` | 无 | 重启后台服务 [E: packages/cli/src/commands/commands.ts:526] |
| `service status` | 无 | 查看后台服务状态 [E: packages/cli/src/commands/commands.ts:527] |
| `service stop` | 无 | 停止后台服务 [E: packages/cli/src/commands/commands.ts:528] |
| `service get` | `[key]`、`[name]` | 读取 `disabled\|remote\|hostname\|port\|password\|cors\|env` [E: packages/cli/src/commands/commands.ts:529] [E: packages/cli/src/services/service-config.ts:41] |
| `service set` | `<key>`、`<value>`、`[env-value]` | 写入配置；`remote true` 会先调用 `assertRemoteAllowed()` 校验策略 [E: packages/cli/src/commands/commands.ts:539] [E: packages/cli/src/commands/handlers/service/set.ts:10] |
| `service unset` | `<key>`、`[name]` | 清除配置项或环境变量 [E: packages/cli/src/commands/commands.ts:552] |

### `machine`（4 个，组级挂载 `ServerFlags`）

| 子命令 | 参数 | 说明 |
|---|---|---|
| `machine add` | `<name>`、`--url <http(s)>`、`--replace`（默认 `false`） | 添加远端机器并打印一次性 join 字符串 [E: packages/cli/src/commands/commands.ts:572] |
| `machine list` | 无 | 列出机器 [E: packages/cli/src/commands/commands.ts:583] |
| `machine remove` | `<name>` | 移除机器 [E: packages/cli/src/commands/commands.ts:586] |
| `machine update` | `[name]`、`--all`、`--to <version>`、`--force`、`--wait` | 更新机器 worker 版本 [E: packages/cli/src/commands/commands.ts:592] |

## Sources

- `packages/cli/src/commands/commands.ts`
- `packages/cli/src/index.ts`
- `packages/cli/src/commands/handlers/acp.ts`
- `packages/cli/src/commands/handlers/api.ts`
- `packages/cli/src/commands/handlers/default.ts`
- `packages/cli/src/commands/handlers/mini.ts`
- `packages/cli/src/commands/handlers/models.ts`
- `packages/cli/src/commands/handlers/reload.ts`
- `packages/cli/src/commands/handlers/run.ts`
- `packages/cli/src/commands/handlers/serve.ts`
- `packages/cli/src/commands/handlers/service/set.ts`
- `packages/cli/src/services/service-config.ts`
- `packages/cli/src/framework/runtime.ts`

## 相关

- [cli.lildax-framework](./lildax-framework.md) — `Spec`/`Runtime` 框架与后台服务实现
- [cli.run](./run.md) — `run` 非交互执行与 `mini` 终端前端
- [server-api.overview](../server-api/overview.md) — `opencode api` 所调用的 V2 OpenAPI
- [integrations.acp](../../subsystems/integrations/acp.md) — `opencode acp` 对接的 ACP 协议实现
- [tui.runtime-hosting](../../subsystems/tui/runtime-hosting.md) — 根命令默认加载的 TUI 运行时
- [ref.env-vars](../../reference/env-vars.md) — CLI 环境变量总表
