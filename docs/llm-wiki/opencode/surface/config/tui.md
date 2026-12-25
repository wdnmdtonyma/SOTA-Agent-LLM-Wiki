---
id: config.tui
title: CLI 与 TUI 本地配置（cli.json / TUI Config / V1 tui.json 迁移）
kind: surface
tier: T1
v: na
source:
  - packages/cli/src/config/config.ts
  - packages/cli/src/config/schema.ts
  - packages/cli/src/config/migrate.ts
  - packages/cli/src/config/index.ts
  - packages/tui/src/config/index.tsx
  - packages/tui/src/config/flag.ts
  - packages/tui/src/config/new-session-location.ts
  - packages/tui/src/config/keybind.ts
  - packages/tui/src/config/v1/index.tsx
  - packages/tui/src/config/v1/keybind.ts
symbols: [Config.layer, Config.Service, SchemaURL, ConfigMigration.run, ConfigMigration.migrateV1, normalizeLegacyTabs, Config.Info, Config.resolve, ConfigProvider, copyMode, flagEnabled, flagState, useRichMedia, useTranscriptMedia, newSessionLocation, TuiConfigV1.Info]
related: [tui.architecture, tui.keybindings, ref.keybinds, ref.themes, plugin-api.tui, config.v2-schema]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> CLI/TUI 本地配置独立于服务端 `opencode.json`，持久化在 `<global.config>/cli.json`（Schema URL `https://opencode.ai/v2/cli.json`），支持 `OPENCODE_CLI_CONFIG_CONTENT` 覆盖、基于 `Flock` 的并发读写锁、热重载监听，以及从 V1 `tui.json` + `state/kv.json` 自动迁移。

## 能回答的问题

- `cli.json` 存放在哪里，并发更新如何加锁并保留 JSONC 注释？
- `packages/tui/src/config/index.tsx` 包含哪些顶层分组与默认值？
- 旧版 `tui.json`、`state/kv.json`、`terminal.copy_on_select`、`tabs.enabled` 和 V1 keybind 名称如何自动迁移？
- 为什么 TUI 的 feature flag（`flag.ts`）可能与服务端配置不一致？

## CLI 配置持久化层（`packages/cli/src/config/`）

- **路径与覆盖**：配置文件为 `path.join(global.config, "cli.json")`，Schema URL 为 `https://opencode.ai/v2/cli.json`；环境变量 `OPENCODE_CLI_CONFIG_CONTENT` 经深度合并覆盖文件值 [E: packages/cli/src/config/config.ts:31] [E: packages/cli/src/config/config.ts:32] [E: packages/cli/src/config/schema.ts:4]。
- **文件锁与原子写**：`get()` 与 `update()` 均通过 `Flock.acquire(file, { dir: path.join(global.state, "locks") })` 串行化；`update()` 使用 `immer` 计算草稿差异并经 `jsonc-parser` 定点修改以保留注释，写回前先写入 `.tmp`（权限 `0o600`）再 `rename` [E: packages/cli/src/config/config.ts:41] [E: packages/cli/src/config/config.ts:55] [E: packages/cli/src/config/config.ts:95]。
- **Legacy tab 归一化**：`normalizeLegacyTabs` 在合并前将旧字段 `tabs.enabled` 转为 `tabs.mode`（`true → "on"`，`false → "off"`）并删除 `enabled` [E: packages/cli/src/config/schema.ts:12]。

## 自动迁移（`packages/cli/src/config/migrate.ts`）

`ConfigMigration.run` 覆盖两条迁移路径：

1. **存量 `cli.json` 原地升级**：
   - 将 `terminal.copy_on_select`（boolean）转为 `terminal.copy`（`true → "select"`，`false → "manual"`）并移除旧键 [E: packages/cli/src/config/migrate.ts:45]。
   - 将 `keybinds` 中所有 V1 命令名（经 `TuiKeybind.CommandMap` 映射）重命名为 V2 ID，移除重复/废弃项并合并重复的 `keybinds` 对象 [E: packages/cli/src/config/migrate.ts:62] [E: packages/cli/src/config/migrate.ts:74]。
2. **首次从 V1 迁入**：若 `cli.json` 不存在，读取 `<config>/tui.json`（按 `TuiConfigV1.Info` 解码）与 `<state>/kv.json`，由 `migrateV1` 迁移：`plugin`/`plugin_enabled` → `plugins`（`false` 转为 `"-id"`）、`leader_timeout` → `leader.timeout`、`scroll_speed`/`scroll_acceleration.enabled` → `scroll`、`diff_style` + `kv.diff_*` → `diffs`、`kv.thinking_*`/`sidebar`/`scrollbar_visible`/`exploration_grouping` → `session`、`kv.file_context_enabled`/`paste_summary_enabled` → `prompt`、`kv.terminal_title_enabled` → `terminal.title`、`kv.animations_enabled` → `animations`、`mouse`/`cursor`/`attention` 保留并合入 `kv.attention_sound_pack` [E: packages/cli/src/config/migrate.ts:100] [E: packages/cli/src/config/migrate.ts:154] [E: packages/cli/src/config/migrate.ts:184]。

## TUI Config Schema（`packages/tui/src/config/index.tsx`）

`Config.Info` 共包含 18 个顶层字段（外加 `cli.json` 包装的 `$schema`）：

| 分组 | 子字段与说明 | `resolve()` 默认值 / 平台行为 |
|---|---|---|
| `theme` | `{ name?, mode?: "system" \| "dark" \| "light" }` [E: packages/tui/src/config/index.tsx:82] | 按主题系统默认解析 |
| `keybinds` | `TuiKeybind.KeybindOverrides`（完整定义见 `keybind.ts`，共 373 行；V1 映射见 `v1/keybind.ts`，共 464 行） [E: packages/tui/src/config/index.tsx:90] | 不支持 terminal suspend 的平台把 `terminal.suspend` 置 `"none"` 并将 `ctrl+z` 补入 `input.undo` [E: packages/tui/src/config/index.tsx:313] |
| `plugins` | `(string \| { package, options? })[]` [E: packages/tui/src/config/index.tsx:89] | TUI 插件启停与包声明 |
| `leader` | `{ timeout?: number }` [E: packages/tui/src/config/index.tsx:94] | `timeout: 2000` [E: packages/tui/src/config/index.tsx:335] |
| `scroll` | `{ speed?: number (>=0.001), acceleration?: boolean }` [E: packages/tui/src/config/index.tsx:99] | 滚动速度与加速 |
| `attention` | `{ notifications?, sound?, volume? (0..1), sound_pack?, sounds? }` [E: packages/tui/src/config/index.tsx:108] | `notifications: false`、`sound: false`、`volume: 0.4`、`sound_pack: "opencode.default"`、`sounds: {}` [E: packages/tui/src/config/index.tsx:324] |
| `diffs` | `{ source? ("turn"\|Vcs.Mode), wrap? ("word"\|"none"), tree?, single?, fullscreen?, view? ("auto"\|"split"\|"unified") }` [E: packages/tui/src/config/index.tsx:121] | 初始 diff 默认 `'branch'` |
| `terminal` | `{ title?, copy?: "manual" \| "select" \| "primary" \| "both" }` [E: packages/tui/src/config/index.tsx:140] | `copyMode()`：Windows 默认 `"manual"`，Linux 默认 `"both"`，macOS 等默认 `"select"` [E: packages/tui/src/config/index.tsx:64] |
| `prompt` | `{ editor?, paste? ("compact"\|"full"), image_preview?, hints? }` [E: packages/tui/src/config/index.tsx:150] | 输入区行为 |
| `session` | `{ sidebar?, scrollbar?, submit_scroll?, thinking?, grouping?, verbosity?, image_preview?, tps?, markdown?, new_location?, permissions? }` [E: packages/tui/src/config/index.tsx:165] | `new_location: "launch"`、`permissions: "prompt"`、`tps: true` [E: packages/tui/src/config/index.tsx:341] |
| `tabs` | `{ mode? ("auto"\|"on"\|"off"), enabled? (legacy), scope? ("global"\|"cwd"), layout? ("horizontal"\|"vertical"), indicators? ("status"\|"numbers") }` [E: packages/tui/src/config/index.tsx:202] | `mode: "auto"`（`HERDR_ENV === "1"` 或存在 `HC_TERMINAL_ID` 时自动禁用）、`scope: "cwd"`、`layout: "horizontal"`、`indicators: "status"` [E: packages/tui/src/config/index.tsx:347] |
| `mini` | `{ thinking?, tools?, shell_output?, turn_summary?, footer?, splash?, work_spinner?, mono?, replay?, replay_limit? }` [E: packages/tui/src/config/index.tsx:221] | `work_spinner` 含 14 种枚举（默认 `block-soft-slide`） [E: packages/tui/src/config/index.tsx:30] [E: packages/tui/src/config/index.tsx:241] |
| `debug` | `{ devtools?, timing?, turn_tokens?: boolean \| "verbose" }` [E: packages/tui/src/config/index.tsx:257] | 调试面板与 token 统计 |
| `experimental` | `Record<string, boolean>` [E: packages/tui/src/config/index.tsx:264] | 含 `new-designs`（默认开）、`session-find`、`compaction_fold`、`client-mcp` 等临时 UI 开关 [E: packages/tui/src/config/index.tsx:444] |
| `animations` / `highlights` / `mouse` / `cursor` | 布尔值与 `{ style?: "block"\|"underline"\|"line"\|"default", blinking?: boolean }` [E: packages/tui/src/config/index.tsx:269] | `mouse: true`、`cursor: { style: "block", blinking: true }` [E: packages/tui/src/config/index.tsx:336] [E: packages/tui/src/config/index.tsx:337] |

`ConfigProvider` 通过序列化 Promise 队列执行写入，仅应用最新一次 save/reload 结果以避免界面回跳，并监听配置文件及其符号链接目标目录实现外部修改热重载 [E: packages/tui/src/config/index.tsx:374] [E: packages/tui/src/config/index.tsx:419]。

## 辅助模块：`flag.ts` 与 `new-session-location.ts`

- **`packages/tui/src/config/flag.ts`**：为避免 `mini` 打包整个 Core，flag 读取单独拆出，调用 `FlagResolve.resolve` 时仅传入 **`cli.json` 自己的 `experimental`** 与 `OPENCODE_FLAGS`（不读服务端 `opencode.json`），因此 TUI 与服务端的 flag 状态可以不同 [E: packages/tui/src/config/flag.ts:16]。基于此派生 `useRichMedia()` 与 `useTranscriptMedia()` [E: packages/tui/src/config/flag.ts:25] [E: packages/tui/src/config/flag.ts:35]。
- **`packages/tui/src/config/new-session-location.ts`**：根据 `session.new_location`（`"launch"` 或 `"inherit"`）决定新建会话目录，若目标等于 `unavailable` 则退回 `launchDirectory` [E: packages/tui/src/config/new-session-location.ts:3]。

## Sources

- `packages/cli/src/config/config.ts`
- `packages/cli/src/config/schema.ts`
- `packages/cli/src/config/migrate.ts`
- `packages/cli/src/config/index.ts`
- `packages/tui/src/config/index.tsx`
- `packages/tui/src/config/flag.ts`
- `packages/tui/src/config/new-session-location.ts`
- `packages/tui/src/config/keybind.ts`
- `packages/tui/src/config/v1/index.tsx`
- `packages/tui/src/config/v1/keybind.ts`

## 相关

- [tui.architecture](../../subsystems/tui/architecture.md) — TUI 运行架构与上下文 Provider
- [tui.keybindings](../../subsystems/tui/keybindings.md) — 键位解析与 leader 机制
- [ref.keybinds](../../reference/keybinds.md) — 默认键位完整目录
- [ref.themes](../../reference/themes.md) — 内置主题目录
- [plugin-api.tui](../plugin-api/tui.md) — TUI 插件配置入口
- [config.v2-schema](./v2-schema.md) — 服务端 `opencode.json` Schema 对比
