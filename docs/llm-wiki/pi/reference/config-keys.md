---
id: ref.coding-agent.config-keys
title: 配置键完整目录(101)
kind: catalog
tier: T3
pkg: coding-agent
source:
  - packages/coding-agent/src/core/settings-schema.ts
  - packages/coding-agent/src/core/settings-defaults.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/defaults.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/model-config.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/extensions/codemode/index.ts
  - packages/coding-agent/src/extensions/codemode/tool.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/test/settings-manager.test.ts
  - packages/tui/src/components/markdown.ts
symbols:
  - Settings
  - SettingsSchema
  - SETTINGS_DEFAULTS
  - CacheWarmingMode
  - TuiMode
  - FullscreenExitOutput
  - MermaidRenderingMode
  - CompactionModelOverride
  - CompactionSettings
  - RetrySettings
  - NoticeSettings
  - SessionShareDestination
  - CodemodeSettings
  - CodemodeMode
  - QuietStartup
  - DEFAULT_TOOL_NAMES
  - PackageSource
evidence: explicit
status: verified
updated: cd9c7cd4bc
related:
  - surface.config.settings
  - subsys.coding-agent.settings-manager
---

> `ref.coding-agent.config-keys` 是 pi coding-agent `settings.json` 键的逐实例目录:以 `SettingsSchema`、`SETTINGS_DEFAULTS` 与 `Settings` 类型为 schema ground truth,对照 runtime getter 默认值、`defaults.ts` 产品 fallback 与 `docs/settings.md`。当前 **101** 个活跃配置实例(**59** top-level + **36** nested leaf + **6** `packages[]` object 字段);`enableInstallTelemetry` 与 `models.json` `compat.allowedFallbackModels` 已移除,`showCacheMissNotices` 已迁入 `notices.*`。

## 能回答的问题

- `~/.pi/agent/settings.json` 和 `.pi/settings.json` 当前支持哪些 JSON key,一共几个?
- 每个配置键的 TypeScript 类型、默认值和用户含义是什么?
- 哪些键是 global-only,哪些键可由项目设置覆盖?`defaultTools` 的 `+name`/`-name` 与普通 array 覆盖有何不同?
- `compaction`、`retry`、`terminal`、`images`、`markdown`、`warnings`、`notices`、`codemode` 等嵌套对象有哪些 leaf key?
- `cacheWarming` 与 `codemode.inlineBudget` 的当前默认值分别是什么?
- `enableInstallTelemetry`、`showCacheMissNotices`、`queueMode`、`websockets`、`retry.maxDelayMs` 的去向是什么?

## Catalog 口径

全局配置文件位于 `~/.pi/agent/settings.json`,项目配置文件位于 `.pi/settings.json`,项目设置覆盖全局设置(`docs/settings.md` 把文件路径与 trust 说明委派给 `docs/configuration.md`) [E: packages/coding-agent/docs/settings.md:3] [E: packages/coding-agent/docs/configuration.md:13] [E: packages/coding-agent/docs/configuration.md:31]。`FileSettingsStorage` 把 global path 设为 `<agentDir>/settings.json`,project path 设为 `<cwd>/<CONFIG_DIR_NAME>/settings.json` [E: packages/coding-agent/src/core/settings-manager.ts:195] [E: packages/coding-agent/src/core/settings-manager.ts:196]。`SettingsManager` 构造时通过 `deepMergeSettings` 合并 global 与 project settings [E: packages/coding-agent/src/core/settings-manager.ts:308]。

`deepMergeObjects` 对 nested object 递归合并,primitive 与 array 由 override 整段覆盖 [E: packages/coding-agent/src/core/settings-manager.ts:67] [E: packages/coding-agent/src/core/settings-manager.ts:79]。`deepMergeSettings` 调用 `mergeDefaultTools` 对 `defaultTools` 做特例:全为 `+name`/`-name` modifier 的 override 追加到继承列表,含纯名字的 override 则整段替换 [E: packages/coding-agent/src/core/settings-manager.ts:128] [E: packages/coding-agent/src/core/settings-manager.ts:145] [E: packages/coding-agent/src/core/settings-manager.ts:147]。

Pi `cd9c7cd4bc` 把 schema 与默认值拆到 `settings-schema.ts`(`SettingsSchema` + 类型)和 `settings-defaults.ts`(`SETTINGS_DEFAULTS`) [E: packages/coding-agent/src/core/settings-schema.ts:234] [E: packages/coding-agent/src/core/settings-defaults.ts:4]。本页按 `Settings` 类型枚举全部活跃实例:**59** 个 top-level 字段(`SettingsSchema` 共 62 项,剔除 `Omit` 掉的 3 个 deprecated 迁移源 `queueMode`、`websockets`、`showCacheMissNotices`)、**36** 个 nested leaf 字段、**6** 个 `PackageSource` object 字段,合计 **101** [E: packages/coding-agent/src/core/settings-schema.ts:518]。

较上一轮(93 = 55 + 31 + 6 + 1)的净变化:
- 删除:`enableInstallTelemetry`(v1.7.0 随 install telemetry 移除)、`models.json` 的 `compat.allowedFallbackModels`(已从 `coding-agent/src/core/model-config.ts` 与 `pi-ai-schemas.ts` 移除,仅 `packages/ai/src/api/anthropic-messages.ts` 仍保留类型/字段读取);`showCacheMissNotices` 退为 deprecated 迁移源。
- 新增 top-level:`$schema`、`radiusIntroShown`、`extensionChangelogVersions`、`sessionShareDestination`、`selfUpdateCommand`、`notices`(+6)。
- 新增 nested leaf:`markdown.showLinkUrls`、`notices.cacheMisses`、`notices.cacheWarming`、`notices.compactionCosts`、`notices.reasoningDrops`(+5)。
- 默认值变更:`cacheWarming` 默认改为 **`"idle"`**(原 `"streaming"`);`codemode.inlineBudget` 默认改为 **`0`**(原 `3000`);`httpIdleTimeoutMs` 与 `websocketConnectTimeoutMs` 支持 `number | "disabled"`。

`defaults.ts` 只导出 `DEFAULT_THINKING_LEVEL = "medium"` 与 `THINKING_LEVEL_OPTIONS` [E: packages/coding-agent/src/core/defaults.ts:3] [E: packages/coding-agent/src/core/defaults.ts:4]。内置工具底表 `DEFAULT_TOOL_NAMES` 在 `settings-manager.ts` [E: packages/coding-agent/src/core/settings-manager.ts:87]。TUI markdown 的 LaTeX 渲染由 `@earendil-works/pi-tui` 的 Markdown 组件 option 负责,不是 `Settings` 键 [E: packages/tui/src/components/markdown.ts:381] [I]。

## Top-level settings keys(59)

| key | type | default / fallback | 含义与作用域 | 源码证据 |
| --- | --- | --- | --- | --- |
| `$schema` | `string` | unset | JSON Schema 引用字段。 | [E: packages/coding-agent/src/core/settings-schema.ts:236] |
| `lastChangelogVersion` | `string` | unset | 记录已展示过的 changelog version;由 manager 读写 global settings。 | [E: packages/coding-agent/src/core/settings-schema.ts:237] [E: packages/coding-agent/src/core/settings-manager.ts:696] |
| `radiusIntroShown` | `boolean` | `false` | Pi → Radius 启动动画是否已播放;移除可重播。 | [E: packages/coding-agent/src/core/settings-schema.ts:238] [E: packages/coding-agent/src/core/settings-manager.ts:706] [E: packages/coding-agent/src/core/settings-manager.ts:707] |
| `extensionChangelogVersions` | `Record<string, string>` | unset | 每个扩展包上次已读的 changelog version。 | [E: packages/coding-agent/src/core/settings-schema.ts:241] [E: packages/coding-agent/src/core/settings-manager.ts:717] |
| `defaultProvider` | `string` | unset | 默认 provider id;setter 写 global settings。 | [E: packages/coding-agent/src/core/settings-schema.ts:246] [E: packages/coding-agent/src/core/settings-manager.ts:734] |
| `defaultModel` | `string` | unset | 默认 model id;setter 写 global settings。 | [E: packages/coding-agent/src/core/settings-schema.ts:247] [E: packages/coding-agent/src/core/settings-manager.ts:738] |
| `defaultThinkingLevel` | `ModelThinkingLevel` | unset;产品层 fallback 为 `DEFAULT_THINKING_LEVEL = "medium"` | 默认 thinking level;可由 `/thinking` picker 保存。 | [E: packages/coding-agent/src/core/settings-schema.ts:248] [E: packages/coding-agent/src/core/settings-manager.ts:799] [E: packages/coding-agent/src/core/defaults.ts:3] |
| `modelThinkingLevels` | `Record<string, ModelThinkingLevel>` | unset | 按 `"provider/modelId"` 覆盖启动 thinking level。 | [E: packages/coding-agent/src/core/settings-schema.ts:249] [E: packages/coding-agent/src/core/settings-manager.ts:809] |
| `transport` | `TransportSetting` (`"auto" \| "sse" \| "websocket" \| "websocket-cached"`) | `"auto"` | provider transport 偏好。 | [E: packages/coding-agent/src/core/settings-schema.ts:254] [E: packages/coding-agent/src/core/settings-defaults.ts:5] [E: packages/coding-agent/src/core/settings-manager.ts:836] |
| `sessionShareDestination` | `SessionShareDestination` (`"auto" \| "gist" \| "radius"`) | `"auto"` | `/share` 目标;`"auto"` 在已登录 Radius 时上传到 Radius,否则创建 GitHub gist。 | [E: packages/coding-agent/src/core/settings-schema.ts:260] [E: packages/coding-agent/src/core/settings-defaults.ts:6] [E: packages/coding-agent/src/core/settings-manager.ts:846] |
| `steeringMode` | `"all" \| "one-at-a-time"` | `"one-at-a-time"` | steering messages 投递模式。 | [E: packages/coding-agent/src/core/settings-schema.ts:267] [E: packages/coding-agent/src/core/settings-defaults.ts:7] [E: packages/coding-agent/src/core/settings-manager.ts:762] |
| `followUpMode` | `"all" \| "one-at-a-time"` | `"one-at-a-time"` | follow-up messages 投递模式。 | [E: packages/coding-agent/src/core/settings-schema.ts:272] [E: packages/coding-agent/src/core/settings-defaults.ts:8] [E: packages/coding-agent/src/core/settings-manager.ts:772] |
| `theme` | `string` | unset(docs: `"system"`) | TUI theme 名;含 `/` 的自动主题不作为固定主题返回。 | [E: packages/coding-agent/src/core/settings-schema.ts:277] [E: packages/coding-agent/src/core/settings-manager.ts:782] [E: packages/coding-agent/src/core/settings-manager.ts:788] |
| `compaction` | `CompactionSettings` object | `{ enabled: true, reserveTokens: 16384, keepRecentTokens: 20000 }` | auto-compaction 复合配置;leaf key 见嵌套表。 | [E: packages/coding-agent/src/core/settings-schema.ts:278] [E: packages/coding-agent/src/core/settings-defaults.ts:9] [E: packages/coding-agent/src/core/settings-manager.ts:909] |
| `branchSummary` | `BranchSummarySettings` object | `{ reserveTokens: 16384, skipPrompt: false }` | `/tree` branch summary 复合配置;leaf key 见嵌套表。 | [E: packages/coding-agent/src/core/settings-schema.ts:279] [E: packages/coding-agent/src/core/settings-defaults.ts:14] |
| `retry` | `RetrySettings` object | `{ enabled: true, maxRetries: 3, baseDelayMs: 2000, maxAgentDelayMs: DEFAULT_MAX_AGENT_RETRY_DELAY_MS }`;`provider.maxRetryDelayMs: 60000` | agent-level 与 provider-level retry 复合配置;leaf key 见嵌套表。 | [E: packages/coding-agent/src/core/settings-schema.ts:280] [E: packages/coding-agent/src/core/settings-defaults.ts:18] [E: packages/coding-agent/src/core/settings-manager.ts:945] |
| `hideThinkingBlock` | `boolean` | `false` | 隐藏 output 中的 thinking blocks。 | [E: packages/coding-agent/src/core/settings-schema.ts:281] [E: packages/coding-agent/src/core/settings-defaults.ts:27] [E: packages/coding-agent/src/core/settings-manager.ts:992] |
| `externalEditor` | `string` | `$VISUAL` → `$EDITOR` → Windows `notepad` / 其它 `nano` | Ctrl+G 外部编辑器命令;显式设置优先于环境变量。 | [E: packages/coding-agent/src/core/settings-schema.ts:282] [E: packages/coding-agent/src/core/settings-manager.ts:996] [E: packages/coding-agent/src/core/settings-manager.ts:1001] [E: packages/coding-agent/src/core/settings-manager.ts:1005] |
| `shellPath` | `string` | unset | 自定义 shell path;支持 leading `~` 展开。 | [E: packages/coding-agent/src/core/settings-schema.ts:285] [E: packages/coding-agent/src/core/settings-manager.ts:1014] |
| `quietStartup` | `QuietStartup` (`boolean \| "header"`) | `false` | `true` 隐藏全部 startup 输出;`"header"` 仅保留启动 header。`--verbose` 覆盖。 | [E: packages/coding-agent/src/core/settings-schema.ts:290] [E: packages/coding-agent/src/core/settings-defaults.ts:28] [E: packages/coding-agent/src/core/settings-manager.ts:1025] |
| `defaultProjectTrust` | `DefaultProjectTrust` (`"ask" \| "always" \| "never"`) | `"ask"` | **global-only** project trust fallback;非法值回落 `"ask"`。 | [E: packages/coding-agent/src/core/settings-schema.ts:296] [E: packages/coding-agent/src/core/settings-defaults.ts:29] [E: packages/coding-agent/src/core/settings-manager.ts:1036] |
| `shellCommandPrefix` | `string` | unset | 拼在每条 bash command 前的前缀。 | [E: packages/coding-agent/src/core/settings-schema.ts:302] [E: packages/coding-agent/src/core/settings-manager.ts:1047] |
| `npmCommand` | `string[]` | unset | npm package lookup/install 的 argv 命令。 | [E: packages/coding-agent/src/core/settings-schema.ts:305] [E: packages/coding-agent/src/core/settings-manager.ts:1057] |
| `selfUpdateCommand` | `string[]` (`minItems: 1`) | unset | **global-only** `pi update` 自更新 argv 命令,支持 `{packageName}`、`{version}`、`{installSpec}` 占位符;`PI_SELF_UPDATE_COMMAND` 优先。 | [E: packages/coding-agent/src/core/settings-schema.ts:311] [E: packages/coding-agent/src/config.ts:341] |
| `collapseChangelog` | `boolean` | `false` | 更新后展示 condensed changelog。 | [E: packages/coding-agent/src/core/settings-schema.ts:318] [E: packages/coding-agent/src/core/settings-defaults.ts:30] [E: packages/coding-agent/src/core/settings-manager.ts:1067] |
| `enableAnalytics` | `boolean` | `false` | opt-in analytics 数据共享开关。 | [E: packages/coding-agent/src/core/settings-schema.ts:324] [E: packages/coding-agent/src/core/settings-defaults.ts:31] [E: packages/coding-agent/src/core/settings-manager.ts:1077] |
| `trackingId` | `string` | unset | analytics tracking UUID;启用时自动生成。 | [E: packages/coding-agent/src/core/settings-schema.ts:330] [E: packages/coding-agent/src/core/settings-manager.ts:1081] |
| `packages` | `PackageSource[]` | `[]` | npm/git package sources;string 或 object form。 | [E: packages/coding-agent/src/core/settings-schema.ts:333] [E: packages/coding-agent/src/core/settings-manager.ts:1110] |
| `extensions` | `string[]` | `[]` | 本地 extension 文件或目录路径(也接受 `-builtin:<name>`)。 | [E: packages/coding-agent/src/core/settings-schema.ts:338] [E: packages/coding-agent/src/core/settings-manager.ts:1126] |
| `deviceId` | `string` | unset;首次 `getOrCreateDeviceId()` 写入 global | **global-only** 稳定安装 UUID(bug report 会剥离)。 | [E: packages/coding-agent/src/core/settings-schema.ts:341] [E: packages/coding-agent/src/core/settings-manager.ts:1101] [E: packages/coding-agent/src/core/bug-report.ts:62] |
| `skills` | `string[]` | `[]` | 本地 skill 文件或目录路径(legacy object 形态见 Legacy migrations)。 | [E: packages/coding-agent/src/core/settings-schema.ts:346] [E: packages/coding-agent/src/core/settings-manager.ts:1142] |
| `prompts` | `string[]` | `[]` | 本地 prompt template 路径。 | [E: packages/coding-agent/src/core/settings-schema.ts:347] [E: packages/coding-agent/src/core/settings-manager.ts:1158] |
| `themes` | `string[]` | `[]` | 本地 theme 路径。 | [E: packages/coding-agent/src/core/settings-schema.ts:350] [E: packages/coding-agent/src/core/settings-manager.ts:1174] |
| `enableSkillCommands` | `boolean` | `true` | 是否把 skills 注册成 `/skill:name` commands。 | [E: packages/coding-agent/src/core/settings-schema.ts:351] [E: packages/coding-agent/src/core/settings-defaults.ts:32] [E: packages/coding-agent/src/core/settings-manager.ts:1190] |
| `terminal` | `TerminalSettings` object | 见嵌套表 | terminal display 与 capability 覆盖复合配置。 | [E: packages/coding-agent/src/core/settings-schema.ts:357] [E: packages/coding-agent/src/core/settings-defaults.ts:33] |
| `images` | `ImageSettings` object | `{ autoResize: true, blockImages: false }` | 图片发送/缩放复合配置。 | [E: packages/coding-agent/src/core/settings-schema.ts:358] [E: packages/coding-agent/src/core/settings-defaults.ts:39] |
| `enabledModels` | `string[]` | unset | Ctrl+P model cycling patterns,格式同 `--models`。 | [E: packages/coding-agent/src/core/settings-schema.ts:359] [E: packages/coding-agent/src/core/settings-manager.ts:1358] |
| `defaultTools` | `string[]` | unset;默认用 `DEFAULT_TOOL_NAMES` (`read`,`bash`,`edit`,`write`) | 启动 tool 选择;纯名字替换继承集合,全为 `+name`/`-name` 则叠加到继承集合。 | [E: packages/coding-agent/src/core/settings-schema.ts:364] [E: packages/coding-agent/src/core/settings-manager.ts:87] [E: packages/coding-agent/src/core/settings-manager.ts:128] [E: packages/coding-agent/src/core/settings-manager.ts:139] [E: packages/coding-agent/src/core/settings-manager.ts:1363] |
| `doubleEscapeAction` | `"fork" \| "tree" \| "none"` | `"tree"` | 空编辑器时双击 Escape 动作。 | [E: packages/coding-agent/src/core/settings-schema.ts:370] [E: packages/coding-agent/src/core/settings-defaults.ts:43] [E: packages/coding-agent/src/core/settings-manager.ts:1375] |
| `treeFilterMode` | `"default" \| "no-tools" \| "user-only" \| "labeled-only" \| "all"` | `"default"` | `/tree` 默认过滤模式。 | [E: packages/coding-agent/src/core/settings-schema.ts:376] [E: packages/coding-agent/src/core/settings-defaults.ts:44] [E: packages/coding-agent/src/core/settings-manager.ts:1385] |
| `thinkingBudgets` | `ThinkingBudgetsSettings` object | unset | 自定义 thinking token budgets(仅 `minimal`/`low`/`medium`/`high`)。 | [E: packages/coding-agent/src/core/settings-schema.ts:391] [E: packages/coding-agent/src/core/settings-manager.ts:1200] |
| `editorPaddingX` | `number` | `0` | input editor 横向 padding(setter clamp 到 0–3)。 | [E: packages/coding-agent/src/core/settings-schema.ts:396] [E: packages/coding-agent/src/core/settings-defaults.ts:45] [E: packages/coding-agent/src/core/settings-manager.ts:1407] |
| `outputPad` | `0 \| 1` | `1` | transcript 内容横向 padding(非 `0` 视作 `1`)。 | [E: packages/coding-agent/src/core/settings-schema.ts:402] [E: packages/coding-agent/src/core/settings-defaults.ts:46] [E: packages/coding-agent/src/core/settings-manager.ts:1417] |
| `autocompleteMaxVisible` | `number` | `5` | autocomplete dropdown 最大可见项(setter clamp 到 3–20)。 | [E: packages/coding-agent/src/core/settings-schema.ts:408] [E: packages/coding-agent/src/core/settings-defaults.ts:47] [E: packages/coding-agent/src/core/settings-manager.ts:1427] |
| `showHardwareCursor` | `boolean` | `false`,除非 `PI_HARDWARE_CURSOR=1` | IME 定位时仍显示终端光标。 | [E: packages/coding-agent/src/core/settings-schema.ts:414] [E: packages/coding-agent/src/core/settings-manager.ts:1397] [E: packages/coding-agent/src/core/settings-manager.ts:1398] |
| `markdown` | `MarkdownSettings` object | `{ codeBlockIndent: "  ", mermaid: "streaming", showLinkUrls: false }` | markdown 渲染复合配置。 | [E: packages/coding-agent/src/core/settings-schema.ts:417] [E: packages/coding-agent/src/core/settings-defaults.ts:48] |
| `warnings` | `WarningSettings` object | `{ anthropicExtraUsage: true }` | warning 开关复合配置。 | [E: packages/coding-agent/src/core/settings-schema.ts:418] [E: packages/coding-agent/src/core/settings-defaults.ts:53] [E: packages/coding-agent/src/core/settings-manager.ts:1464] |
| `notices` | `NoticeSettings` object | 全部 leaf 默认 `false` | 分项 transcript notice 复合配置(替代旧 `showCacheMissNotices`)。 | [E: packages/coding-agent/src/core/settings-schema.ts:419] [E: packages/coding-agent/src/core/settings-defaults.ts:56] [E: packages/coding-agent/src/core/settings-manager.ts:1475] |
| `codemode` | `CodemodeSettings` object | `{ mode: "on", inlineBudget: 0 }` | 内置 `codemode` 工具呈现与预算配置;extension 直接读 `pi.getSettings().codemode`。 | [E: packages/coding-agent/src/core/settings-schema.ts:420] [E: packages/coding-agent/src/core/settings-defaults.ts:62] [E: packages/coding-agent/src/extensions/codemode/index.ts:27] [E: packages/coding-agent/src/extensions/codemode/index.ts:31] |
| `sessionDir` | `string` | unset | 自定义 session 存储目录(格式同 `--session-dir`)。 | [E: packages/coding-agent/src/core/settings-schema.ts:421] [E: packages/coding-agent/src/core/settings-manager.ts:729] |
| `httpProxy` | `string` | unset | **global-only** HTTP proxy URL,经 `getGlobalSettings().httpProxy` 应用到 `HTTP_PROXY`/`HTTPS_PROXY`。 | [E: packages/coding-agent/src/core/settings-schema.ts:426] [E: packages/coding-agent/src/main.ts:652] |
| `httpIdleTimeoutMs` | `number \| "disabled"` | `300000` (`DEFAULT_HTTP_IDLE_TIMEOUT_MS`) | HTTP header/body idle timeout;`0` 或 `"disabled"` 关闭。 | [E: packages/coding-agent/src/core/settings-schema.ts:429] [E: packages/coding-agent/src/core/settings-manager.ts:954] |
| `cacheWarming` | `CacheWarmingMode` (`"off" \| "streaming" \| "idle"`) | **`"idle"`** | **global-only** prompt cache 预热策略;`"idle"` 在 agent runs 之间也预热。非法值回落 `SETTINGS_DEFAULTS.cacheWarming`(`"idle"`)。 | [E: packages/coding-agent/src/core/settings-schema.ts:434] [E: packages/coding-agent/src/core/settings-defaults.ts:66] [E: packages/coding-agent/src/core/settings-manager.ts:968] [E: packages/coding-agent/src/core/settings-manager.ts:969] |
| `websocketConnectTimeoutMs` | `number \| "disabled"` | unset(Codex WS 默认 15000) | WebSocket 握手超时;`0` 或 `"disabled"` 关闭。 | [E: packages/coding-agent/src/core/settings-schema.ts:441] [E: packages/coding-agent/src/core/settings-manager.ts:988] |
| `tuiMode` | `TuiMode` (`"regular" \| "fullscreen"`) | `"fullscreen"` | 交互 TUI mode;只有 `"regular"` 为 regular,其它回落 `"fullscreen"`。 | [E: packages/coding-agent/src/core/settings-schema.ts:446] [E: packages/coding-agent/src/core/settings-defaults.ts:67] [E: packages/coding-agent/src/core/settings-manager.ts:1275] [E: packages/coding-agent/src/core/settings-manager.ts:1276] |
| `fullscreenExitOutput` | `FullscreenExitOutput` (`"transcript" \| "resume-hint"`) | `"transcript"` | fullscreen 退出输出策略;regular mode 无效果。 | [E: packages/coding-agent/src/core/settings-schema.ts:451] [E: packages/coding-agent/src/core/settings-defaults.ts:68] [E: packages/coding-agent/src/core/settings-manager.ts:1285] |
| `fullscreenScrollbar` | `"auto" \| "always" \| "hidden"` | `"auto"` | fullscreen transcript 滚动条策略;regular mode 无效果。 | [E: packages/coding-agent/src/core/settings-schema.ts:457] [E: packages/coding-agent/src/core/settings-defaults.ts:69] [E: packages/coding-agent/src/core/settings-manager.ts:1297] |
| `fullscreenCopyOnSelect` | `boolean` | `true` | fullscreen 下选区自动复制;regular mode 无效果。 | [E: packages/coding-agent/src/core/settings-schema.ts:463] [E: packages/coding-agent/src/core/settings-defaults.ts:70] [E: packages/coding-agent/src/core/settings-manager.ts:1308] |
| `fullscreenWheelScrollLines` | `WheelScrollLines` (`number \| "auto"`) | `"auto"` | fullscreen 滚轮行数(数字 clamp 到 1–100);regular mode 无效果。 | [E: packages/coding-agent/src/core/settings-schema.ts:469] [E: packages/coding-agent/src/core/settings-defaults.ts:71] [E: packages/coding-agent/src/core/settings-manager.ts:1318] |

## Nested settings leaf keys(36)

| dot key | type | default / fallback | 含义 | 源码证据 |
| --- | --- | --- | --- | --- |
| `compaction.enabled` | `boolean` | `true` | 启用 auto-compaction(不可 per-model)。 | [E: packages/coding-agent/src/core/settings-schema.ts:19] [E: packages/coding-agent/src/core/settings-defaults.ts:10] [E: packages/coding-agent/src/core/settings-manager.ts:859] |
| `compaction.reserveTokens` | `number` | `16384` | compaction 预留响应 token(可被 `modelOverrides` 覆盖)。 | [E: packages/coding-agent/src/core/settings-schema.ts:20] [E: packages/coding-agent/src/core/settings-defaults.ts:11] [E: packages/coding-agent/src/core/settings-manager.ts:900] |
| `compaction.keepRecentTokens` | `number` | `20000` | compaction 保留的最近 token 数(可被 `modelOverrides` 覆盖)。 | [E: packages/coding-agent/src/core/settings-schema.ts:21] [E: packages/coding-agent/src/core/settings-defaults.ts:12] [E: packages/coding-agent/src/core/settings-manager.ts:904] |
| `compaction.modelOverrides` | `Record<string, CompactionModelOverride>` | unset | 按精确 `"provider/modelId"` 覆盖 `reserveTokens`/`keepRecentTokens`。 | [E: packages/coding-agent/src/core/settings-schema.ts:22] [E: packages/coding-agent/src/core/settings-manager.ts:909] |
| `branchSummary.reserveTokens` | `number` | `16384` | branch summarization token reserve。 | [E: packages/coding-agent/src/core/settings-schema.ts:30] [E: packages/coding-agent/src/core/settings-defaults.ts:15] |
| `branchSummary.skipPrompt` | `boolean` | `false` | `true` 时 `/tree` 跳过 "Summarize branch?" 提示并默认不生成摘要。 | [E: packages/coding-agent/src/core/settings-schema.ts:36] [E: packages/coding-agent/src/core/settings-defaults.ts:16] [E: packages/coding-agent/src/core/settings-manager.ts:928] |
| `retry.enabled` | `boolean` | `true` | 启用 agent-level 自动重试。 | [E: packages/coding-agent/src/core/settings-schema.ts:56] [E: packages/coding-agent/src/core/settings-defaults.ts:19] [E: packages/coding-agent/src/core/settings-manager.ts:932] |
| `retry.maxRetries` | `number` | `3` | agent-level 最大重试次数。 | [E: packages/coding-agent/src/core/settings-schema.ts:57] [E: packages/coding-agent/src/core/settings-defaults.ts:20] |
| `retry.baseDelayMs` | `number` | `2000` | agent-level 指数退避基数(ms)。 | [E: packages/coding-agent/src/core/settings-schema.ts:58] [E: packages/coding-agent/src/core/settings-defaults.ts:21] |
| `retry.maxAgentDelayMs` | `number` | `DEFAULT_MAX_AGENT_RETRY_DELAY_MS` | agent-level 指数退避上限(与 `retry.provider.maxRetryDelayMs` 分离)。 | [E: packages/coding-agent/src/core/settings-schema.ts:64] [E: packages/coding-agent/src/core/settings-defaults.ts:22] |
| `retry.provider.timeoutMs` | `number` | unset(回落 `httpIdleTimeoutMs`) | SDK/provider 请求超时(ms)。 | [E: packages/coding-agent/src/core/settings-schema.ts:45] [E: packages/coding-agent/src/core/settings-manager.ts:981] |
| `retry.provider.maxRetries` | `number` | unset | SDK/provider 重试次数。 | [E: packages/coding-agent/src/core/settings-schema.ts:46] [E: packages/coding-agent/src/core/settings-manager.ts:982] |
| `retry.provider.maxRetryDelayMs` | `number` | `60000` | 服务端请求延迟上限(ms);`0` 关闭上限。 | [E: packages/coding-agent/src/core/settings-schema.ts:47] [E: packages/coding-agent/src/core/settings-defaults.ts:24] |
| `terminal.showImages` | `boolean` | `true` | 终端支持时显示图片。 | [E: packages/coding-agent/src/core/settings-schema.ts:75] [E: packages/coding-agent/src/core/settings-defaults.ts:34] [E: packages/coding-agent/src/core/settings-manager.ts:1214] |
| `terminal.imageWidthCells` | `number` | `60` | 终端内联图片目标宽度(cells)。 | [E: packages/coding-agent/src/core/settings-schema.ts:81] [E: packages/coding-agent/src/core/settings-defaults.ts:35] [E: packages/coding-agent/src/core/settings-manager.ts:1227] |
| `terminal.clearOnShrink` | `boolean` | `false`,除非 `PI_CLEAR_ON_SHRINK=1` | 内容收缩时清空空行。 | [E: packages/coding-agent/src/core/settings-schema.ts:87] [E: packages/coding-agent/src/core/settings-defaults.ts:36] [E: packages/coding-agent/src/core/settings-manager.ts:1244] [E: packages/coding-agent/src/core/settings-manager.ts:1249] |
| `terminal.showTerminalProgress` | `boolean` | `false` | OSC 9;4 终端进度指示。 | [E: packages/coding-agent/src/core/settings-schema.ts:93] [E: packages/coding-agent/src/core/settings-defaults.ts:37] [E: packages/coding-agent/src/core/settings-manager.ts:1262] |
| `terminal.hyperlinks` | `boolean \| "auto"` | `"auto"` | 覆盖 OSC 8 hyperlink 探测。 | [E: packages/coding-agent/src/core/settings-schema.ts:99] [E: packages/coding-agent/src/core/settings-manager.ts:1204] |
| `terminal.images` | `"kitty" \| "iterm2" \| "auto" \| false` | `"auto"` | 覆盖图片协议探测。 | [E: packages/coding-agent/src/core/settings-schema.ts:100] [E: packages/coding-agent/src/core/settings-manager.ts:1204] |
| `terminal.trueColor` | `boolean \| "auto"` | `"auto"` | 覆盖 truecolor 探测。 | [E: packages/coding-agent/src/core/settings-schema.ts:103] [E: packages/coding-agent/src/core/settings-manager.ts:1204] |
| `images.autoResize` | `boolean` | `true` | 发送前将图片缩放至最大 2000×2000。 | [E: packages/coding-agent/src/core/settings-schema.ts:107] [E: packages/coding-agent/src/core/settings-defaults.ts:40] [E: packages/coding-agent/src/core/settings-manager.ts:1332] |
| `images.blockImages` | `boolean` | `false` | 阻止所有图片发给 LLM providers。 | [E: packages/coding-agent/src/core/settings-schema.ts:113] [E: packages/coding-agent/src/core/settings-defaults.ts:41] [E: packages/coding-agent/src/core/settings-manager.ts:1345] |
| `thinkingBudgets.minimal` | `number` | unset | `minimal` thinking level 自定义 token budget。 | [E: packages/coding-agent/src/core/settings-schema.ts:124] |
| `thinkingBudgets.low` | `number` | unset | `low` thinking level 自定义 token budget。 | [E: packages/coding-agent/src/core/settings-schema.ts:125] |
| `thinkingBudgets.medium` | `number` | unset | `medium` thinking level 自定义 token budget。 | [E: packages/coding-agent/src/core/settings-schema.ts:126] |
| `thinkingBudgets.high` | `number` | unset | `high` thinking level 自定义 token budget。 | [E: packages/coding-agent/src/core/settings-schema.ts:127] |
| `markdown.codeBlockIndent` | `string` | `"  "`(两空格) | 代码块缩进字符串。 | [E: packages/coding-agent/src/core/settings-schema.ts:136] [E: packages/coding-agent/src/core/settings-defaults.ts:49] [E: packages/coding-agent/src/core/settings-manager.ts:1437] |
| `markdown.mermaid` | `MermaidRenderingMode` (`"off" \| "final" \| "streaming"`) | `"streaming"` | Mermaid 图渲染模式。 | [E: packages/coding-agent/src/core/settings-schema.ts:137] [E: packages/coding-agent/src/core/settings-defaults.ts:50] [E: packages/coding-agent/src/core/settings-manager.ts:1441] |
| `markdown.showLinkUrls` | `boolean` | `false` | 是否在终端 markdown 中显示链接 URL。 | [E: packages/coding-agent/src/core/settings-schema.ts:142] [E: packages/coding-agent/src/core/settings-defaults.ts:51] [E: packages/coding-agent/src/core/settings-manager.ts:1453] |
| `warnings.anthropicExtraUsage` | `boolean` | `true` | Anthropic 订阅可能产生额外付费时显示警告。 | [E: packages/coding-agent/src/core/settings-schema.ts:146] [E: packages/coding-agent/src/core/settings-defaults.ts:54] |
| `notices.cacheMisses` | `boolean` | `false` | 响应重计费大量 prompt cache 时显示 notice。 | [E: packages/coding-agent/src/core/settings-schema.ts:150] [E: packages/coding-agent/src/core/settings-defaults.ts:57] [E: packages/coding-agent/src/core/settings-manager.ts:1475] |
| `notices.cacheWarming` | `boolean` | `false` | 显示 cache warming 请求成本 notice。 | [E: packages/coding-agent/src/core/settings-schema.ts:156] [E: packages/coding-agent/src/core/settings-defaults.ts:58] [E: packages/coding-agent/src/core/settings-manager.ts:1475] |
| `notices.compactionCosts` | `boolean` | `false` | 显示 compaction 与 branch summary 成本 notice。 | [E: packages/coding-agent/src/core/settings-schema.ts:162] [E: packages/coding-agent/src/core/settings-defaults.ts:59] [E: packages/coding-agent/src/core/settings-manager.ts:1475] |
| `notices.reasoningDrops` | `boolean` | `false` | provider 从请求中丢弃 reasoning items 时显示 notice。 | [E: packages/coding-agent/src/core/settings-schema.ts:168] [E: packages/coding-agent/src/core/settings-defaults.ts:60] [E: packages/coding-agent/src/core/settings-manager.ts:1475] |
| `codemode.mode` | `CodemodeMode` (`"on" \| "only"`) | `"on"` | `codemode` 激活时如何呈现其它工具;只有 `"only"` 为 only。 | [E: packages/coding-agent/src/core/settings-schema.ts:183] [E: packages/coding-agent/src/core/settings-defaults.ts:63] [E: packages/coding-agent/src/extensions/codemode/index.ts:27] |
| `codemode.inlineBudget` | `number` (`minimum: 0`) | **`0`** | codemode 内联工具声明预算(估计 token);`0` 只列出 namespaces。 | [E: packages/coding-agent/src/core/settings-schema.ts:190] [E: packages/coding-agent/src/core/settings-defaults.ts:64] [E: packages/coding-agent/src/extensions/codemode/index.ts:31] |

## `packages[]` object form keys(6)

`PackageSource` 支持 string 或 object form;object 形态含以下 6 个字段 [E: packages/coding-agent/src/core/settings-schema.ts:199]:

| object key | type | required | 含义 | 源码证据 |
| --- | --- | --- | --- | --- |
| `packages[].source` | `string` | yes | npm/git package source。 | [E: packages/coding-agent/src/core/settings-schema.ts:203] |
| `packages[].autoload` | `boolean` | `true` by omission | `false` 时从空集合开始,只应用显式 resource patterns。 | [E: packages/coding-agent/src/core/settings-schema.ts:204] |
| `packages[].extensions` | `string[]` | no | 只加载指定 extensions;空数组禁用 extensions。 | [E: packages/coding-agent/src/core/settings-schema.ts:207] |
| `packages[].skills` | `string[]` | no | 只加载指定 skills。 | [E: packages/coding-agent/src/core/settings-schema.ts:208] |
| `packages[].prompts` | `string[]` | no | 只加载指定 prompts。 | [E: packages/coding-agent/src/core/settings-schema.ts:209] |
| `packages[].themes` | `string[]` | no | 只加载指定 themes。 | [E: packages/coding-agent/src/core/settings-schema.ts:210] |

## Legacy migrations 与已移除键

- `queueMode` → `steeringMode`(仅当尚无 `steeringMode`) [E: packages/coding-agent/src/core/settings-manager.ts:401] [E: packages/coding-agent/src/core/settings-manager.ts:402] [E: packages/coding-agent/src/core/settings-manager.ts:403]。
- `websockets`(boolean)→ `transport`(`"websocket"` / `"sse"`) [E: packages/coding-agent/src/core/settings-manager.ts:407] [E: packages/coding-agent/src/core/settings-manager.ts:408] [E: packages/coding-agent/src/core/settings-manager.ts:409]。
- `showCacheMissNotices`(boolean)→ `notices.{cacheMisses,cacheWarming,compactionCosts,reasoningDrops}`,随后删除旧键;已在 `notices` 设置的字段优先 [E: packages/coding-agent/src/core/settings-manager.ts:413] [E: packages/coding-agent/src/core/settings-manager.ts:417] [E: packages/coding-agent/src/core/settings-manager.ts:424]。
- 旧 object-form `skills` → 迁出 `enableSkillCommands` 与 `customDirectories` [E: packages/coding-agent/src/core/settings-manager.ts:437] [E: packages/coding-agent/src/core/settings-manager.ts:438]。
- `retry.maxDelayMs` → `retry.provider.maxRetryDelayMs`,随后删除旧字段(不迁到 `retry.maxAgentDelayMs`) [E: packages/coding-agent/src/core/settings-manager.ts:460] [E: packages/coding-agent/src/core/settings-manager.ts:468]。
- `enableInstallTelemetry`:已在 v1.7.0 随 install telemetry 移除,不再出现在 schema 或 `SettingsManager` 中 [I]。
- `uiMode`:不迁移;`tuiMode` 默认 `"fullscreen"` [E: packages/coding-agent/src/core/settings-manager.ts:1276]。
- `models.json` 的 `compat.allowedFallbackModels`:已从 `packages/coding-agent/src/core/model-config.ts` 与 `pi-ai-schemas.ts` 移除,不再计入本 catalog(`packages/ai/src/api/anthropic-messages.ts:232` 仍读取 `model.compat?.allowedFallbackModels`) [E: packages/ai/src/api/anthropic-messages.ts:232] [I]。

## Sources

- `packages/coding-agent/src/core/settings-schema.ts`
- `packages/coding-agent/src/core/settings-defaults.ts`
- `packages/coding-agent/src/core/settings-manager.ts`
- `packages/coding-agent/src/core/defaults.ts`
- `packages/coding-agent/src/core/agent-session.ts`
- `packages/coding-agent/src/core/model-config.ts`
- `packages/coding-agent/src/core/bug-report.ts`
- `packages/coding-agent/src/config.ts`
- `packages/coding-agent/src/extensions/codemode/index.ts`
- `packages/coding-agent/src/extensions/codemode/tool.ts`
- `packages/coding-agent/src/main.ts`
- `packages/coding-agent/docs/settings.md`
- `packages/coding-agent/docs/configuration.md`
- `packages/ai/src/api/anthropic-messages.ts`
- `packages/tui/src/components/markdown.ts`

## 相关

- [surface.config.settings](../surface/config/settings.md): 用户可见的 settings schema、scope、merge 与 trust 行为入口。
- [subsys.coding-agent.settings-manager](../subsystems/coding-agent/settings-manager.md): `SettingsManager` 的加载、迁移、合并、写回与错误处理实现。
