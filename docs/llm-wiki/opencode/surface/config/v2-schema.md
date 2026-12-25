---
id: config.v2-schema
title: OpenCode 2.x 核心配置 Schema
kind: surface
tier: T1
v: v2
source:
  - packages/schema/src/config.ts
  - packages/schema/src/config/agent.ts
  - packages/schema/src/config/compaction.ts
  - packages/schema/src/config/experimental.ts
  - packages/schema/src/config/flag.ts
  - packages/schema/src/config/media.ts
  - packages/schema/src/config/model.ts
  - packages/schema/src/config/shell.ts
  - packages/schema/src/config/tool-output.ts
  - packages/schema/src/config/warming.ts
  - packages/schema/src/config/watcher.ts
  - packages/schema/src/config/worktree.ts
  - packages/schema/src/permission.ts
  - packages/core/src/config.ts
  - packages/core/src/config/plugin/observers.ts
  - packages/core/src/automation.ts
symbols: [Config.Info, Config.Patch, Config.Service, ConfigCompaction.Info, ConfigExperimental.Info, ConfigFlag.registry, ConfigMedia.Info, ConfigModel.Selection, ConfigToolOutput.Info, ConfigWarming.Warming, ConfigWatcher.Info, ConfigWorktree.Info, ConfigObservers]
related: [config.v2-integrations, config.v1-core, config.migration, persistence.config-loading, session-v2.compaction, subsys.tools.output-bounding, integrations.artifacts-automations, ref.config-keys]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的顶层配置 Schema 定义在 `packages/schema/src/config.ts` 的 `Config.Info`（32 个顶层字段），由 `packages/core/src/config.ts` 的 `Config.Service` 统一加载、归一化（`ConfigNormalize`）与监听；核心运行域（压缩、快照、shell、工具输出、媒体、watcher、worktree）通过 `ConfigObservers` 实时推送到各内存态服务。

## 能回答的问题

- `Config.Info` 包含哪些核心顶层字段，各自的类型与默认值是什么？
- `Config.Service.update()` 如何就地更新 JSONC 而保留注释和兼容 V1 `agent`/`mode` 块？
- `compaction.buffer`、`warming`、`tool_output`、`media.image`、`worktree` 等子 schema 有哪些约束？
- `experimental` 中有哪些 feature flag，哪些属于 `optInOnly` 或 `localOnly`，哪些字段已弃用？
- `automations` 与 `snapshots`、`watcher` 在运行时由谁消费？

## 顶层配置总表（`packages/schema/src/config.ts`）

`Config.Info` 共 32 个字段（下方核心表列出 20 个，其余 12 个集成类字段 `providers`/`identities`/`mcp`/`policies`/`plugins`/`skills`/`commands`/`instructions`/`references`/`formatter`/`lsp`/`websearch` 详述于 [config.v2-integrations](./v2-integrations.md)） [E: packages/schema/src/config.ts:27]：

| 字段 | 类型 / Schema | 含义与默认 / 运行时消费 |
|---|---|---|
| `$schema` | `string?` | JSON Schema 校验引用 [E: packages/schema/src/config.ts:28] |
| `shell` | `string?` | 默认 shell 路径；由 `ConfigObservers.shell` 写入 `ShellSelect.Service` [E: packages/schema/src/config.ts:31] [E: packages/core/src/config/plugin/observers.ts:111] |
| `model` | `ConfigModel.Selection?` | 默认模型（`providerID/model[#variant]` 或 `{ providerID, model, variant? }`） [E: packages/schema/src/config.ts:34] [E: packages/schema/src/config/model.ts:23] |
| `default_agent` | `string?` | 默认主 Agent ID（缺省回退 `build`） [E: packages/schema/src/config.ts:37] |
| `update` | `"disable" \| "notify" \| "auto"?` | 更新策略 [E: packages/schema/src/config.ts:40] |
| `share` | `"manual" \| "auto" \| "disabled"?` | 会话分享策略 [E: packages/schema/src/config.ts:43] |
| `enterprise` | `{ url?: string }?` | 企业分享服务地址 [E: packages/schema/src/config.ts:46] |
| `username` | `string?` | 展示用户名与遥测身份 [E: packages/schema/src/config.ts:53] |
| `timezone` | `string?` | 定时任务 IANA 时区，默认服务端本地时区 [E: packages/schema/src/config.ts:56] |
| `automations` | `boolean?` | 定时/cron/MCP 推送自动化开关；默认 `true`（`Automation.Service` 读取 `Config.latest(entries, "automations") ?? true`） [E: packages/schema/src/config.ts:59] [E: packages/core/src/automation.ts:412] |
| `permissions` | `Permission.Ruleset?` | 有序规则数组 `{ action, resource, effect: "allow"\|"deny"\|"ask" }` [E: packages/schema/src/config.ts:63] [E: packages/schema/src/permission.ts:59] |
| `agents` | `Record<string, ConfigAgent.Info>?` | 内置 Agent 覆盖与自定义 Agent 定义（详见 [agent.config](../agents/config.md)） [E: packages/schema/src/config.ts:69] |
| `snapshots` | `boolean?` | Undo/revert 快照开关；由 `ConfigObservers.snapshot` 写入 `Snapshot.Service` [E: packages/schema/src/config.ts:72] [E: packages/core/src/config/plugin/observers.ts:100] |
| `watcher` | `{ ignore?: string[] }?` | 文件监视忽略 glob；由 `ConfigObservers.locationWatcher` **按文档累加** [E: packages/schema/src/config.ts:75] [E: packages/core/src/config/plugin/observers.ts:132] |
| `media` | `{ image?: ConfigMedia.Image }?` | 图片自动缩放与字节上限；由 `ConfigObservers.image` 合并（集成默认仅在无更高层设置时生效） [E: packages/schema/src/config.ts:84] [E: packages/core/src/config/plugin/observers.ts:50] |
| `tool_output` | `{ max_lines?, max_bytes? }?` | 工具输出截断阈值（均为 `PositiveInt`）；由 `ConfigObservers.toolOutput` 取 `Config.latest` [E: packages/schema/src/config.ts:87] [E: packages/schema/src/config/tool-output.ts:6] [E: packages/core/src/config/plugin/observers.ts:86] |
| `compaction` | `ConfigCompaction.Info?` | 自动压缩配置；由 `ConfigObservers.compaction` 逐字段合并 [E: packages/schema/src/config.ts:93] [E: packages/core/src/config/plugin/observers.ts:69] |
| `worktree` | `{ directory: string }?` | 新建 git worktree 父目录（`~/` 展开到 home，相对路径相对 `project.canonical`）；由 `ConfigObservers.worktree` 应用 [E: packages/schema/src/config.ts:114] [E: packages/schema/src/config/worktree.ts:5] [E: packages/core/src/config/plugin/observers.ts:144] |
| `warming` | `boolean \| ConfigWarming.Info?` | 保持近期活跃会话缓存温暖（默认 `false`） [E: packages/schema/src/config.ts:117] |
| `experimental` | `ConfigExperimental.Info?` | Feature flags 与实验配置 [E: packages/schema/src/config.ts:125] |

此外，`packages/schema/src/config/shell.ts` 仅定义 API 枚举项 `ConfigShell.Option`（`{ path, name, acceptable }`），并非顶层 config key [E: packages/schema/src/config/shell.ts:5]。

## 核心子 Schema 详情

### `compaction`（`packages/schema/src/config/compaction.ts`）

- `auto?: boolean`：是否自动压缩 [E: packages/schema/src/config/compaction.ts:17]。
- `background?: boolean`：接近阈值时后台预生成摘要（默认 `true`） [E: packages/schema/src/config/compaction.ts:18]。
- `keep?: { tokens?: NonNegativeInt }`：压缩时保留的近期 token 数 [E: packages/schema/src/config/compaction.ts:6] [E: packages/schema/src/config/compaction.ts:22]。
- `buffer?: Percent \| NonNegativeInt`：触发自动压缩前预留空间，接受 `"1%"`–`"99%"`（如 `"20%"` 表示 80% 满时触发）或整数 token [E: packages/schema/src/config/compaction.ts:11] [E: packages/schema/src/config/compaction.ts:23]。

### `media.image`（`packages/schema/src/config/media.ts`）

`auto_resize?: boolean`、`max_width?: PositiveInt`、`max_height?: PositiveInt`、`max_base64_bytes?: PositiveInt` [E: packages/schema/src/config/media.ts:6]。

### `warming`（`packages/schema/src/config/warming.ts`）

接受布尔值或 `{ prompt?: string, interval?: "auto" | DurationFromString, duration?: DurationFromString }`；`"auto"` 按模型 `cache.ttl` 的 90% 或 4 分钟执行，`duration` 默认 `"30 minutes"` [E: packages/schema/src/config/warming.ts:6] [E: packages/schema/src/config/warming.ts:21]。

### `experimental` 与 `ConfigFlag.registry`（`experimental.ts` + `flag.ts`）

`ConfigExperimental.Info` 展开全部 `ConfigFlag.registry` 键为可选布尔值（共 **21 个 flag**） [E: packages/schema/src/config/experimental.ts:24] [E: packages/schema/src/config/flag.ts:10]：

- **常规 flag**（local/dev 默认开启，release 默认关闭）：`media_blob`、`session_asset`、`artifacts`、`console_watches`、`model_promotions`、`full_codemode`、`codemode_repl`、`codemode_agents`、`machines`、`home_memory`、`project_overlay`、`sqlite_fts`、`portkey`、`bifrost`、`browser_stream_tunnel`、`rich_media`、`mcp_apps`、`sidebar_multi_select` [E: packages/schema/src/config/flag.ts:12]。
- **`optInOnly`**（即使在 local/dev 或 `all_flags: true` 下也默认关闭）：`todo`、`model_speeds` [E: packages/schema/src/config/flag.ts:54]。
- **`localOnly`**（release 构建强制关闭，忽略配置与 `OPENCODE_FLAGS`）：`opencode_api` [E: packages/schema/src/config/flag.ts:57]。
- **上报给客户端 UI 的子集（`ConfigFlag.ui`）**：`full_codemode`、`mcp_apps`、`sidebar_multi_select` [E: packages/schema/src/config/flag.ts:52]。
- **其他非 flag 字段**：`all_flags`、`video_generate`（`boolean \| { model?, duration? }`）、`part_rows`（默认 `true`）、`image_generate`（`boolean \| { model? }`）、`subagent_depth`（默认 `2`）、`location_idle_timeout`（默认 `"60 minutes"` 或 `false`）、`machine_relays`（`RelayUrl[] \| false`） [E: packages/schema/src/config/experimental.ts:20] [E: packages/schema/src/config/experimental.ts:32]。
- **已弃用字段**：`portable_shell_scanner`、`codemode_vm`、`session_tools`、`policies`（已提升为顶层 `policies`） [E: packages/schema/src/config/experimental.ts:11] [E: packages/schema/src/config/experimental.ts:83]。

## `Config.Service` 语义与增量更新（`packages/core/src/config.ts`）

- `entries()` 返回从低到高优先级的 `Document | Directory` 列表：托管策略（反序前置以保证最高否决权）→ 集成文档 → wellknown 文档 → global → explicit (`OPENCODE_CONFIG`) → direct → project → optional `project_overlay` → `OPENCODE_CONFIG_CONTENT` → 托管设置 [E: packages/core/src/config.ts:432] [E: packages/core/src/config.ts:441]。
- `Config.latest(entries, key)` 从后往前选取最后一个显式定义该键的 `Document` [E: packages/core/src/config.ts:35]。
- `parseInline(text)` 先做环境变量替换，允许 JSONC trailing comma，经 `ConfigNormalize.normalize` 后再按 `Config.Info` 解码 [E: packages/core/src/config.ts:41]。
- `update(patch)` 仅支持 `Config.Patch`（`shell`、`agents.<id>.model`、`experimental.mcp_apps`），使用 `jsonc-parser` 就地修改以保留注释；若某 Agent 尚无原生 `agents.<id>` 但存在旧版 `mode.<id>`/`agent.<id>`，会优先原地编辑 legacy 块以避免出现遮蔽阴影 [E: packages/schema/src/config.ts:128] [E: packages/core/src/config.ts:668] [E: packages/core/src/config.ts:668]。

## Sources

- `packages/schema/src/config.ts`
- `packages/schema/src/config/agent.ts`
- `packages/schema/src/config/compaction.ts`
- `packages/schema/src/config/experimental.ts`
- `packages/schema/src/config/flag.ts`
- `packages/schema/src/config/media.ts`
- `packages/schema/src/config/model.ts`
- `packages/schema/src/config/shell.ts`
- `packages/schema/src/config/tool-output.ts`
- `packages/schema/src/config/warming.ts`
- `packages/schema/src/config/watcher.ts`
- `packages/schema/src/config/worktree.ts`
- `packages/schema/src/permission.ts`
- `packages/core/src/config.ts`
- `packages/core/src/config/plugin/observers.ts`
- `packages/core/src/automation.ts`

## 相关

- [config.v2-integrations](./v2-integrations.md) — providers、MCP、plugins、policies 等集成类配置
- [config.v1-core](./v1-core.md) — V1 legacy schema 参考
- [config.migration](./migration.md) — V1→V2 归一化与迁移逻辑
- [persistence.config-loading](../../subsystems/persistence/config-loading.md) — 配置发现路径、MDM/注册表与监听机制
- [session-v2.compaction](../../subsystems/session-v2/compaction.md) — `compaction` 参数在压缩流程中的使用
- [subsys.tools.output-bounding](../../subsystems/tools/output-bounding.md) — `tool_output` 截断策略
- [integrations.artifacts-automations](../../subsystems/integrations/artifacts-automations.md) — `automations` 运行时
- [ref.config-keys](../../reference/config-keys.md) — 完整配置键速查表
