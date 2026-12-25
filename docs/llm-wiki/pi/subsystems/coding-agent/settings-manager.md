---
id: subsys.coding-agent.settings-manager
title: 设置管理(读/合并/锁)
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/settings-schema.ts
  - packages/coding-agent/src/core/settings-defaults.ts
  - packages/coding-agent/src/core/settings-diagnostics.ts
  - packages/coding-agent/src/config.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/extensions/codemode/index.ts
  - packages/coding-agent/test/settings-manager.test.ts
symbols:
  - SettingsManager
  - SettingsStorage
  - FileSettingsStorage
  - InMemorySettingsStorage
  - getCompactionSettings
  - getRetrySettings
  - collectSettingsDiagnostics
  - deduplicateDiagnostics
  - QuietStartup
  - CodemodeSettings
  - DEFAULT_TOOL_NAMES
  - getTuiMode
  - getQuietStartup
  - getDefaultTools
related:
  - surface.config.settings
  - subsys.coding-agent.config-resolution
  - ref.coding-agent.config-keys
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.coding-agent.settings-manager` 描述 pi-coding-agent 的 settings manager: 它把 global `settings.json` 与 project `.pi/settings.json` 读入内存, 做 project-over-global merge, 通过 lockfile 和 write queue 保存局部修改, 并用 project trust 门控 project scope。

## 能回答的问题

- `SettingsManager` 从哪里读取 global settings 和 project settings?
- project settings 什么时候被跳过, 什么时候拒绝写入?
- `deepMergeSettings` 如何处理 nested object、primitive、array 和 `defaultTools` 的 `+/-`?
- `getTuiMode()` / `getQuietStartup()` / `getDefaultTools()` 的缺省与非法值回落是什么?
- `codemode` settings 有没有独立 accessor?
- `getCompactionSettings(model)` 如何把 `modelOverrides` 解析成三字段 settings?
- `getRetrySettings()` 怎样带上 `maxAgentDelayMs`, 它和 provider retry cap 有何区别?
- settings 写回时如何避免覆盖同文件里的并发改动?
- 旧配置键 `queueMode`、`websockets`、`showCacheMissNotices`、旧版 `skills`、`retry.maxDelayMs` 怎样迁移?
- storage abstraction、file backend 与 in-memory backend 分别怎样接入 manager?

## 职责边界

`packages/coding-agent/src/core/settings-manager.ts` 是 pi-coding-agent 的 settings storage 与 accessor 层: schema 类型定义已拆到 `settings-schema.ts`(`SettingsSchema` 含 `additionalProperties: true`), 运行时默认值集中到 `settings-defaults.ts`(`SETTINGS_DEFAULTS`), `settings-manager.ts` 重新导出这些类型并承载 `SettingsStorage` 抽象、file/in-memory storage、`SettingsManager` factory、migration、merge、project trust、write queue、error draining 以及 typed getters/setters。[E: packages/coding-agent/src/core/settings-manager.ts:12] [E: packages/coding-agent/src/core/settings-manager.ts:30] [E: packages/coding-agent/src/core/settings-schema.ts:234] [E: packages/coding-agent/src/core/settings-defaults.ts:4] [E: packages/coding-agent/src/core/settings-manager.ts:168] [E: packages/coding-agent/src/core/settings-manager.ts:257] [E: packages/coding-agent/src/core/settings-manager.ts:274]

本节点不权威枚举每个配置键的用户文档含义; `ref.coding-agent.config-keys` 应按 config-key catalog 形式覆盖所有 key, 而本节点只解释 settings manager 的读、合并、锁、迁移、写回和 trust 行为 [I]。

## 关键文件

- `packages/coding-agent/src/core/settings-manager.ts`: 覆盖 `SettingsManager`、`SettingsStorage`、`FileSettingsStorage`、`InMemorySettingsStorage`、`deepMergeSettings`、`isToolModifier`、`getToolListError`、`applyToolModifiers`、migration 和全部 public accessors。[E: packages/coding-agent/src/core/settings-manager.ts:90] [E: packages/coding-agent/src/core/settings-manager.ts:99] [E: packages/coding-agent/src/core/settings-manager.ts:112] [E: packages/coding-agent/src/core/settings-manager.ts:145] [E: packages/coding-agent/src/core/settings-manager.ts:168] [E: packages/coding-agent/src/core/settings-manager.ts:188] [E: packages/coding-agent/src/core/settings-manager.ts:257] [E: packages/coding-agent/src/core/settings-manager.ts:274]
- `packages/coding-agent/src/core/settings-schema.ts`: `SettingsSchema`(TypeBox schema, 用于导出 JSON Schema 与派生 `Settings` 等类型)。[E: packages/coding-agent/src/core/settings-schema.ts:234] [E: packages/coding-agent/src/core/settings-schema.ts:518]
- `packages/coding-agent/src/core/settings-defaults.ts`: `SETTINGS_DEFAULTS`, 由运行时 accessors 与发布的 JSON Schema 共享。[E: packages/coding-agent/src/core/settings-defaults.ts:4]
- `packages/coding-agent/src/core/settings-diagnostics.ts`: `collectSettingsDiagnostics` / `deduplicateDiagnostics`,把 `drainErrors()` 转成 TUI 可显示的 warning [E: packages/coding-agent/src/core/settings-diagnostics.ts:4] [E: packages/coding-agent/src/core/settings-diagnostics.ts:15]。

## 数据模型

`Settings` 是从 `SettingsSchema` 派生的宽接口, 覆盖 provider/model/thinking(含 `modelThinkingLevels`)、transport、`sessionShareDestination`、TUI theme、compaction(含 `modelOverrides`)、retry(含 `maxAgentDelayMs`)、shell/editor、`selfUpdateCommand`(仅全局, 被 `PI_SELF_UPDATE_COMMAND` 覆盖)、resource packages、extensions/skills/prompts/themes、terminal/image(含 hyperlinks/images/trueColor overrides)、`defaultTools`、`codemode`、tree/editor/`outputPad`/autocomplete、`markdown`(含 `codeBlockIndent`/`mermaid`/`showLinkUrls`)、`warnings`、`notices`(分项 transcript notice 开关)、`cacheWarming`(仅全局)、`deviceId`(仅全局)、`radiusIntroShown`、`extensionChangelogVersions`、sessionDir、network timeout/proxy, 以及 `quietStartup` / `tuiMode` / `fullscreenExitOutput` / `fullscreenScrollbar` / `fullscreenCopyOnSelect` / `fullscreenWheelScrollLines`。[E: packages/coding-agent/src/core/settings-schema.ts:234] [E: packages/coding-agent/src/core/settings-schema.ts:260] [E: packages/coding-agent/src/core/settings-schema.ts:311] [E: packages/coding-agent/src/core/settings-schema.ts:419] [E: packages/coding-agent/src/core/settings-schema.ts:434] [E: packages/coding-agent/src/core/settings-schema.ts:518] 旧键 `enableInstallTelemetry` 已在 v1.7.0 移除(不再存在 `SettingsManager.getEnableInstallTelemetry()`)。

`QuietStartup` 是 `boolean | "header"`;`true` 藏全部 startup output,`"header"` 只留 startup header。[E: packages/coding-agent/src/core/settings-schema.ts:290] [E: packages/coding-agent/src/core/settings-schema.ts:511] `CodemodeSettings` 有 `mode?: "on" | "only"`(默认 `"on"`)和 `inlineBudget?: number`(`SETTINGS_DEFAULTS.codemode.inlineBudget` 为 `0`)。[E: packages/coding-agent/src/core/settings-schema.ts:182] [E: packages/coding-agent/src/core/settings-defaults.ts:62] [E: packages/coding-agent/src/core/settings-defaults.ts:64] `DEFAULT_TOOL_NAMES` 是 `["read", "bash", "edit", "write"]`。[E: packages/coding-agent/src/core/settings-manager.ts:87]

`CompactionSettings` 有 `enabled`、`reserveTokens`、`keepRecentTokens` 和 `modelOverrides`。`CompactionModelOverride` 只有两个可选 number 字段,键必须是精确 `"provider/modelId"`。[E: packages/coding-agent/src/core/settings-schema.ts:13] [E: packages/coding-agent/src/core/settings-schema.ts:18] [E: packages/coding-agent/src/core/settings-schema.ts:22] `RetrySettings` 在 agent 层有 `enabled`/`maxRetries`/`baseDelayMs`/`maxAgentDelayMs`,另嵌 `provider: ProviderRetrySettings`。[E: packages/coding-agent/src/core/settings-schema.ts:44] [E: packages/coding-agent/src/core/settings-schema.ts:55]

`PackageSource` 支持 string 形式和 object 形式；object 形式包含 `source`、可选 `autoload`，以及可选的 `extensions`、`skills`、`prompts`、`themes` filter arrays。`autoload: false` 表示先禁用默认全量加载，再只应用显式 patterns。[E: packages/coding-agent/src/core/settings-schema.ts:199] [E: packages/coding-agent/src/core/settings-schema.ts:203] [E: packages/coding-agent/src/core/settings-schema.ts:204] [E: packages/coding-agent/src/core/settings-schema.ts:207] [E: packages/coding-agent/src/core/settings-schema.ts:208] [E: packages/coding-agent/src/core/settings-schema.ts:209] [E: packages/coding-agent/src/core/settings-schema.ts:210] [I]

`SettingsScope` 只有 `"global"` 和 `"project"` 两个 scope; `SettingsStorage.withLock(scope, fn)` 接收当前文件内容字符串或 `undefined`, 并用返回的 string 写回, 返回 `undefined` 表示不写 [E: packages/coding-agent/src/core/settings-manager.ts:162] [E: packages/coding-agent/src/core/settings-manager.ts:168] [E: packages/coding-agent/src/core/settings-manager.ts:169]。

`SettingsManager` 持有三份 settings: `globalSettings`、`projectSettings` 和合并后的 `settings`; 它还维护 global/project 各自的 modified fields、modified nested fields、load error、write queue 与 error list [E: packages/coding-agent/src/core/settings-manager.ts:287] [E: packages/coding-agent/src/core/settings-manager.ts:276] [E: packages/coding-agent/src/core/settings-manager.ts:277] [E: packages/coding-agent/src/core/settings-manager.ts:278] [E: packages/coding-agent/src/core/settings-manager.ts:280] [E: packages/coding-agent/src/core/settings-manager.ts:282] [E: packages/coding-agent/src/core/settings-manager.ts:284] [E: packages/coding-agent/src/core/settings-manager.ts:286] [E: packages/coding-agent/src/core/settings-manager.ts:287]。

## 存储路径与锁

`FileSettingsStorage` 在 constructor 里 resolve cwd 和 agentDir, 把 global path 设为 `<agentDir>/settings.json`, 把 project path 设为 `<cwd>/<CONFIG_DIR_NAME>/settings.json`; `CONFIG_DIR_NAME` 来自 `../config.ts`,默认 `".pi"` [E: packages/coding-agent/src/core/settings-manager.ts:192] [E: packages/coding-agent/src/core/settings-manager.ts:195] [E: packages/coding-agent/src/core/settings-manager.ts:196] [E: packages/coding-agent/src/config.ts:606]。

文件锁由 `proper-lockfile.lockSync(path, { realpath: false })` 获取; 遇到 `ELOCKED` 时最多重试 10 次, 每次 busy-wait 20ms, 非 `ELOCKED` 或最后一次失败会抛出原错误 [E: packages/coding-agent/src/core/settings-manager.ts:199] [E: packages/coding-agent/src/core/settings-manager.ts:212] [E: packages/coding-agent/src/core/settings-manager.ts:201] [E: packages/coding-agent/src/core/settings-manager.ts:204] [E: packages/coding-agent/src/core/settings-manager.ts:206] [E: packages/coding-agent/src/core/settings-manager.ts:212] [E: packages/coding-agent/src/core/settings-manager.ts:217]。

`FileSettingsStorage.withLock()` 只在文件已存在时先加锁读取; 如果 callback 要写入且之前没有锁, 它会先创建目录再对目标 path 加锁并写入 UTF-8 内容, finally 释放锁 [E: packages/coding-agent/src/core/settings-manager.ts:226] [E: packages/coding-agent/src/core/settings-manager.ts:245] [E: packages/coding-agent/src/core/settings-manager.ts:247] [E: packages/coding-agent/src/core/settings-manager.ts:237] [E: packages/coding-agent/src/core/settings-manager.ts:251] [E: packages/coding-agent/src/core/settings-manager.ts:242] [E: packages/coding-agent/src/core/settings-manager.ts:257] [E: packages/coding-agent/src/core/settings-manager.ts:259] [E: packages/coding-agent/src/core/settings-manager.ts:251]。

`InMemorySettingsStorage` 是同一 `SettingsStorage` 协议的测试/嵌入式后端: 它按 scope 读写两个内存 string slot, 不做文件 I/O 或 lockfile [E: packages/coding-agent/src/core/settings-manager.ts:257] [E: packages/coding-agent/src/core/settings-manager.ts:258] [E: packages/coding-agent/src/core/settings-manager.ts:259] [E: packages/coding-agent/src/core/settings-manager.ts:261] [E: packages/coding-agent/src/core/settings-manager.ts:277] [E: packages/coding-agent/src/core/settings-manager.ts:280]。

## 读取、迁移与合并

`SettingsManager.create(cwd, agentDir, options)` 创建 `FileSettingsStorage`, 然后委托 `fromStorageWithPaths()` 并传入 global/project 文件路径, 让 load error 能带上 path; 默认 agentDir 是 `getAgentDir()` [E: packages/coding-agent/src/core/settings-manager.ts:312] [E: packages/coding-agent/src/core/settings-manager.ts:319] [E: packages/coding-agent/src/core/settings-manager.ts:332] [E: packages/coding-agent/src/core/settings-manager.ts:321] [E: packages/coding-agent/src/core/settings-manager.ts:322]。`fromStorage()` 也转调 `fromStorageWithPaths()`, 但不传 `settingsPaths`, 因此这条路径上报的 storage error 没有文件路径 [E: packages/coding-agent/src/core/settings-manager.ts:339] [E: packages/coding-agent/src/core/settings-manager.ts:328] [E: packages/coding-agent/src/core/settings-manager.ts:332]。`inMemory()` 走 `fromStorage()`, 不是 `create()` 路径 [E: packages/coding-agent/src/core/settings-manager.ts:361] [E: packages/coding-agent/src/core/settings-manager.ts:365]。

`fromStorageWithPaths()` 默认 `projectTrusted` 为 true, 分别尝试读取 global 和 project scope; project 读取会接收 trust flag, load error 被收集进 initial errors, constructor 最终用 `deepMergeSettings(globalSettings, projectSettings)` 生成 effective settings [E: packages/coding-agent/src/core/settings-manager.ts:332] [E: packages/coding-agent/src/core/settings-manager.ts:337] [E: packages/coding-agent/src/core/settings-manager.ts:338] [E: packages/coding-agent/src/core/settings-manager.ts:339] [E: packages/coding-agent/src/core/settings-manager.ts:341] [E: packages/coding-agent/src/core/settings-manager.ts:348] [E: packages/coding-agent/src/core/settings-manager.ts:320]。

`loadFromStorage()` 在 project scope 且 `projectTrusted` 为 false 时直接返回 `{}`; 否则通过 storage 读 current content, 空内容返回 `{}`, 有内容则 `JSON.parse()` 后走 `migrateSettings()` [E: packages/coding-agent/src/core/settings-manager.ts:368] [E: packages/coding-agent/src/core/settings-manager.ts:369] [E: packages/coding-agent/src/core/settings-manager.ts:382] [E: packages/coding-agent/src/core/settings-manager.ts:386] [E: packages/coding-agent/src/core/settings-manager.ts:391] [E: packages/coding-agent/src/core/settings-manager.ts:394] [E: packages/coding-agent/src/core/settings-manager.ts:383]。

`tryLoadFromStorage()` 把 `loadFromStorage()` 包成 `{ settings, error }`; 读取或 parse 失败时返回空 settings 和 error, 让 manager 保留错误而不是在 factory 阶段抛出 [E: packages/coding-agent/src/core/settings-manager.ts:386] [E: packages/coding-agent/src/core/settings-manager.ts:392] [E: packages/coding-agent/src/core/settings-manager.ts:393] [E: packages/coding-agent/src/core/settings-manager.ts:394]。

`deepMergeSettings(base, overrides)` 先委托 `deepMergeObjects`:`isMergeableObject` 只认非 null 非 array object; override value 为 `undefined` 时跳过, base/override 两侧都可合并时**递归**合并, 其他 primitive 和 array 由 override 直接替换 [E: packages/coding-agent/src/core/settings-manager.ts:63] [E: packages/coding-agent/src/core/settings-manager.ts:67] [E: packages/coding-agent/src/core/settings-manager.ts:72] [E: packages/coding-agent/src/core/settings-manager.ts:77] [E: packages/coding-agent/src/core/settings-manager.ts:145]。随后 `mergeDefaultTools` 覆盖 `defaultTools`:项目层若 `every(isToolModifier)`(每项都是 `+name` 或 `-name`),就把这些 modifier **append** 到全局列表;否则项目 array 整表替换。非法/非 array 的 override 也走替换,不 throw [E: packages/coding-agent/src/core/settings-manager.ts:217] [E: packages/coding-agent/src/core/settings-manager.ts:128] [E: packages/coding-agent/src/core/settings-manager.ts:131] [E: packages/coding-agent/src/core/settings-manager.ts:147]。因此 `compaction.modelOverrides["provider/modelId"]` 与 `codemode` 会按字段合并,而 `defaultTools: ["+codemode"]` 不会丢掉全局已选工具 [E: packages/coding-agent/test/settings-manager.test.ts:744] [I]。

`getDefaultTools()` 在 merged list 上跑 `resolveDefaultTools`:plain names 替换 `DEFAULT_TOOL_NAMES`(空数组保留为空),然后按顺序 `+` 追加、`-` 删除;未设置时返回 `undefined` [E: packages/coding-agent/src/core/settings-manager.ts:139] [E: packages/coding-agent/src/core/settings-manager.ts:238] [E: packages/coding-agent/src/core/settings-manager.ts:1363] [E: packages/coding-agent/test/settings-manager.test.ts:731]。

`migrateSettings()` 当前迁移五类 legacy shape: `queueMode` 迁到 `steeringMode`, boolean `websockets` 迁到 `transport` 的 `"websocket"`/`"sse"`, boolean `showCacheMissNotices` 展开迁到 `notices`(`cacheMisses`/`cacheWarming`/`compactionCosts`/`reasoningDrops`, 已显式设置的 `notices` 键优先), 旧 object 形式 `skills` 拆出 `enableSkillCommands` 与 `customDirectories`, `retry.maxDelayMs` 迁到 `retry.provider.maxRetryDelayMs` 后删除旧键。[E: packages/coding-agent/src/core/settings-manager.ts:399] [E: packages/coding-agent/src/core/settings-manager.ts:401] [E: packages/coding-agent/src/core/settings-manager.ts:407] [E: packages/coding-agent/src/core/settings-manager.ts:413] [E: packages/coding-agent/src/core/settings-manager.ts:416] [E: packages/coding-agent/src/core/settings-manager.ts:424] [E: packages/coding-agent/src/core/settings-manager.ts:427] [E: packages/coding-agent/src/core/settings-manager.ts:448] `retry.maxDelayMs` 不会迁到 `retry.maxAgentDelayMs`。[I]

## Compaction 与 retry accessors

`getCompactionTokenSetting(field, model)` 先校验 ordinary `compaction.reserveTokens` / `keepRecentTokens` 必须是非负 safe integer(有值但非法则 throw,即使该模型有合法 override) [E: packages/coding-agent/src/core/settings-manager.ts:872] [E: packages/coding-agent/src/core/settings-manager.ts:877] [E: packages/coding-agent/src/core/settings-manager.ts:878]。有 model 时用 `` `${model.provider}/${model.id}` `` 精确查找 `compaction.modelOverrides`; entry 必须是 object, override 字段同样必须是非负 safe integer [E: packages/coding-agent/src/core/settings-manager.ts:884] [E: packages/coding-agent/src/core/settings-manager.ts:885] [E: packages/coding-agent/src/core/settings-manager.ts:886] [E: packages/coding-agent/src/core/settings-manager.ts:892]。返回值是 `override ?? ordinary ?? DEFAULT_COMPACTION_TOKEN_SETTINGS[field]`, 内置默认 `reserveTokens=16384`、`keepRecentTokens=20000` [E: packages/coding-agent/src/core/settings-manager.ts:58] [E: packages/coding-agent/src/core/settings-manager.ts:897]。

`getCompactionSettings(model?)` 把解析结果收成 `{ enabled, reserveTokens, keepRecentTokens }`,其中 `enabled` 永远走 `getCompactionEnabled()`(`?? true`),不能 per-model [E: packages/coding-agent/src/core/settings-manager.ts:859] [E: packages/coding-agent/src/core/settings-manager.ts:909] [E: packages/coding-agent/src/core/settings-manager.ts:915]。override 解析发生在 SettingsManager 内,调用方拿到的三字段对象不再带 `modelOverrides` [I]。

`getRetrySettings()` 返回 `{ enabled, maxRetries, baseDelayMs, maxAgentDelayMs }`,其中 `maxAgentDelayMs` 回落 `SETTINGS_DEFAULTS.retry.maxAgentDelayMs`(引自 `@earendil-works/pi-ai/utils/retry` 的 `DEFAULT_MAX_AGENT_RETRY_DELAY_MS`)。[E: packages/coding-agent/src/core/settings-defaults.ts:1] [E: packages/coding-agent/src/core/settings-defaults.ts:22] [E: packages/coding-agent/src/core/settings-manager.ts:945] `getProviderRetrySettings()` 另返回 `{ timeoutMs?, maxRetries?, maxRetryDelayMs }` ,`maxRetryDelayMs` 默认 60000。[E: packages/coding-agent/src/core/settings-defaults.ts:24] [E: packages/coding-agent/src/core/settings-manager.ts:979] 两套 cap 同名不同层: agent-level 封顶指数退避, provider-level 封顶服务端 `retry-after`。[I]

## Project Trust 门控

`projectTrusted` 控制 project settings 的读写: 初始读取时不 trusted 会使 project scope 返回 `{}`, `setProjectTrusted(false)` 会清空 `projectSettings`、清掉 project load error 并重新合并 effective settings [E: packages/coding-agent/src/core/settings-manager.ts:337] [E: packages/coding-agent/src/core/settings-manager.ts:369] [E: packages/coding-agent/src/core/settings-manager.ts:500] [E: packages/coding-agent/src/core/settings-manager.ts:513] [E: packages/coding-agent/src/core/settings-manager.ts:502] [E: packages/coding-agent/src/core/settings-manager.ts:503]。

`setProjectTrusted(true)` 会重新尝试读取 project scope, 保存新的 `projectSettings`/`projectSettingsLoadError`, 有错误则 recordError, 然后重新合并 global + project [E: packages/coding-agent/src/core/settings-manager.ts:507] [E: packages/coding-agent/src/core/settings-manager.ts:508] [E: packages/coding-agent/src/core/settings-manager.ts:509] [E: packages/coding-agent/src/core/settings-manager.ts:510] [E: packages/coding-agent/src/core/settings-manager.ts:511] [E: packages/coding-agent/src/core/settings-manager.ts:513]。

project 写入路径全部先过 `assertProjectTrustedForWrite()`; 未 trusted 时抛出 `"Project is not trusted; refusing to write project settings"` [E: packages/coding-agent/src/core/settings-manager.ts:571] [E: packages/coding-agent/src/core/settings-manager.ts:572] [E: packages/coding-agent/src/core/settings-manager.ts:573] [E: packages/coding-agent/src/core/settings-manager.ts:662] [E: packages/coding-agent/src/core/settings-manager.ts:691]。

## 写回策略与错误处理

global setter 修改 `globalSettings`, 调 `markModified()` 标记字段或 nested key, 再 `save()`; project setter 通过 `updateProjectSettings()` clone 当前 project settings、执行 update、标记 project modified field, 再 `saveProjectSettings()` [E: packages/coding-agent/src/core/settings-manager.ts:550] [E: packages/coding-agent/src/core/settings-manager.ts:690] [E: packages/coding-agent/src/core/settings-manager.ts:692] [E: packages/coding-agent/src/core/settings-manager.ts:681] [E: packages/coding-agent/src/core/settings-manager.ts:682] [E: packages/coding-agent/src/core/settings-manager.ts:683] [E: packages/coding-agent/src/core/settings-manager.ts:754] [E: packages/coding-agent/src/core/settings-manager.ts:744] [E: packages/coding-agent/src/core/settings-manager.ts:745] [E: packages/coding-agent/src/core/settings-manager.ts:1114] [E: packages/coding-agent/src/core/settings-manager.ts:1162]。

`save()` 和 `saveProjectSettings()` 都先更新 effective settings; 如果对应 scope 存在 load error, 它们直接返回, 因而不会把内存修改写进一个 parse 失败的 settings 文件 [E: packages/coding-agent/src/core/settings-manager.ts:645] [E: packages/coding-agent/src/core/settings-manager.ts:646] [E: packages/coding-agent/src/core/settings-manager.ts:648] [E: packages/coding-agent/src/core/settings-manager.ts:661] [E: packages/coding-agent/src/core/settings-manager.ts:664] [E: packages/coding-agent/src/core/settings-manager.ts:678]。

写入通过 `enqueueWrite()` 串到 `writeQueue`; task 执行前再次检查 project trust, 成功后清除对应 scope 的 modified field 集合, 失败时只 `recordError(scope, error)` 而不是向调用 setter 同步抛出 [E: packages/coding-agent/src/core/settings-manager.ts:592] [E: packages/coding-agent/src/core/settings-manager.ts:593] [E: packages/coding-agent/src/core/settings-manager.ts:595] [E: packages/coding-agent/src/core/settings-manager.ts:598] [E: packages/coding-agent/src/core/settings-manager.ts:599] [E: packages/coding-agent/src/core/settings-manager.ts:601] [E: packages/coding-agent/src/core/settings-manager.ts:614]。

`persistScopedSettings()` 在持锁 callback 内重新读取当前文件、再次运行 migration, 再只覆盖本次 snapshot 里标记过的 top-level field; 对标记了 nested key 的 object, 它从 current file nested object 起步, 只替换被修改的 nested key, 以降低覆盖同一 settings 文件内其它字段的风险 [E: packages/coding-agent/src/core/settings-manager.ts:614] [E: packages/coding-agent/src/core/settings-manager.ts:632] [E: packages/coding-agent/src/core/settings-manager.ts:633] [E: packages/coding-agent/src/core/settings-manager.ts:637] [E: packages/coding-agent/src/core/settings-manager.ts:626] [E: packages/coding-agent/src/core/settings-manager.ts:627] [E: packages/coding-agent/src/core/settings-manager.ts:632] [E: packages/coding-agent/src/core/settings-manager.ts:645] [I]。

`flush()` 等待 write queue 完成; `reload()` 也先等待 write queue, 然后重新读取 global/project 并清空 modified sets; `drainErrors()` 返回已收集错误并把 manager 内部 error list 清空 [E: packages/coding-agent/src/core/settings-manager.ts:516] [E: packages/coding-agent/src/core/settings-manager.ts:517] [E: packages/coding-agent/src/core/settings-manager.ts:527] [E: packages/coding-agent/src/core/settings-manager.ts:532] [E: packages/coding-agent/src/core/settings-manager.ts:541] [E: packages/coding-agent/src/core/settings-manager.ts:686] [E: packages/coding-agent/src/core/settings-manager.ts:687] [E: packages/coding-agent/src/core/settings-manager.ts:690] [E: packages/coding-agent/src/core/settings-manager.ts:691] [E: packages/coding-agent/src/core/settings-manager.ts:692]。

`collectSettingsDiagnostics` 把 `drainErrors()` 映射成 `type: "warning"` 的 runtime diagnostic,有 path 时 message 为 `Invalid settings file ${path}: ...` [E: packages/coding-agent/src/core/settings-diagnostics.ts:4] [E: packages/coding-agent/src/core/settings-diagnostics.ts:7]。`deduplicateDiagnostics` 按 `type\0message` 去重 [E: packages/coding-agent/src/core/settings-diagnostics.ts:15] [E: packages/coding-agent/src/core/settings-diagnostics.ts:20]。`main()` 在 startup 与 runtime 各收集一次,interactive 路径 `deduplicateDiagnostics` 后把结果交给 TUI `startupDiagnostics`;TUI 对 warning 调 `showWarning`,因此 invalid settings 会在启动界面显示带 path 的提示 [E: packages/coding-agent/src/main.ts:728] [E: packages/coding-agent/src/main.ts:879] [E: packages/coding-agent/src/main.ts:913] [E: packages/coding-agent/src/main.ts:1051] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1189] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:2327]。

## Public API 分组

model/provider/thinking/transport/share 相关 accessor 包括 `getDefaultProvider()`、`getDefaultModel()`、`setDefaultProvider()`、`setDefaultModel()`、`setDefaultModelAndProvider()`、`getDefaultThinkingLevel()`、`setDefaultThinkingLevel()`、`getTransport()`、`setTransport()`、`getSessionShareDestination()`、`setSessionShareDestination()`(`"auto" | "gist" | "radius"`, 默认 `"auto"`)。[E: packages/coding-agent/src/core/settings-manager.ts:734] [E: packages/coding-agent/src/core/settings-manager.ts:738] [E: packages/coding-agent/src/core/settings-manager.ts:742] [E: packages/coding-agent/src/core/settings-manager.ts:748] [E: packages/coding-agent/src/core/settings-manager.ts:754] [E: packages/coding-agent/src/core/settings-manager.ts:799] [E: packages/coding-agent/src/core/settings-manager.ts:836] [E: packages/coding-agent/src/core/settings-manager.ts:846] [E: packages/coding-agent/src/core/settings-manager.ts:853]

resource path accessor 分成 global setters 和 project setters: packages、extensions、skills、prompts、themes 都有 getter 与 global setter, 其中 project variants 通过 `setProject*` 写 project scope。[E: packages/coding-agent/src/core/settings-manager.ts:1110] [E: packages/coding-agent/src/core/settings-manager.ts:1114] [E: packages/coding-agent/src/core/settings-manager.ts:1120] [E: packages/coding-agent/src/core/settings-manager.ts:1126] [E: packages/coding-agent/src/core/settings-manager.ts:1130] [E: packages/coding-agent/src/core/settings-manager.ts:1136] [E: packages/coding-agent/src/core/settings-manager.ts:1142] [E: packages/coding-agent/src/core/settings-manager.ts:1146] [E: packages/coding-agent/src/core/settings-manager.ts:1153] [E: packages/coding-agent/src/core/settings-manager.ts:1164] [E: packages/coding-agent/src/core/settings-manager.ts:1169] [E: packages/coding-agent/src/core/settings-manager.ts:1180] [E: packages/coding-agent/src/core/settings-manager.ts:1185]

terminal/image accessor 提供 defaults 和 numeric clamping: `showImages` 默认 true, `imageWidthCells` 非 finite 时默认 60 且最小 1, `clearOnShrink` 可由 settings 覆盖否则读 `PI_CLEAR_ON_SHRINK`, `showTerminalProgress` 默认 false, image auto resize 默认 true, block images 默认 false。[E: packages/coding-agent/src/core/settings-manager.ts:1214] [E: packages/coding-agent/src/core/settings-manager.ts:1227] [E: packages/coding-agent/src/core/settings-manager.ts:1229] [E: packages/coding-agent/src/core/settings-manager.ts:1244] [E: packages/coding-agent/src/core/settings-manager.ts:1249] [E: packages/coding-agent/src/core/settings-manager.ts:1262] [E: packages/coding-agent/src/core/settings-manager.ts:1332] [E: packages/coding-agent/src/core/settings-manager.ts:1345] `getTerminalCapabilityOverrides()` 只在 `terminal.images` 为 `kitty`/`iterm2`/`false`、或 `trueColor`/`hyperlinks` 为 concrete boolean 时覆盖检测。[E: packages/coding-agent/src/core/settings-manager.ts:1204] [E: packages/coding-agent/src/core/settings-manager.ts:1208] [E: packages/coding-agent/src/core/settings-manager.ts:1209] [E: packages/coding-agent/src/core/settings-manager.ts:1210] `getTuiMode()` 仅当值为 `"regular"` 时返回 regular,否则 `"fullscreen"`。[E: packages/coding-agent/src/core/settings-manager.ts:1275] `getQuietStartup()` 只保留 `true` 与 `"header"`,其它回落 `false`。[E: packages/coding-agent/src/core/settings-manager.ts:1025] `getFullscreenCopyOnSelect()` 默认 `true`。[E: packages/coding-agent/src/core/settings-manager.ts:1308] `getFullscreenWheelScrollLines()` 把有限 number clamp 到 1..100,否则 `"auto"`。[E: packages/coding-agent/src/core/settings-manager.ts:1318] 没有 `getCodemode()`;消费者读 `getSettings().codemode`,内置 codemode 扩展走 `pi.getSettings().codemode`。[E: packages/coding-agent/src/core/settings-manager.ts:475] [E: packages/coding-agent/src/extensions/codemode/index.ts:26]

UI/editor/session accessor 包括 theme 过滤、external editor fallback、double escape action、tree filter validation、hardware cursor env fallback、editor padding clamp、`outputPad` 默认值与 setter、autocomplete max clamp、`markdown.codeBlockIndent`/`mermaid`/`showLinkUrls`(默认 `false`)、warnings clone、`notices`(`getNotices()` / `setNotice(key, shown)`) 和 sessionDir normalization。[E: packages/coding-agent/src/core/settings-manager.ts:729] [E: packages/coding-agent/src/core/settings-manager.ts:788] [E: packages/coding-agent/src/core/settings-manager.ts:996] [E: packages/coding-agent/src/core/settings-manager.ts:1375] [E: packages/coding-agent/src/core/settings-manager.ts:1385] [E: packages/coding-agent/src/core/settings-manager.ts:1397] [E: packages/coding-agent/src/core/settings-manager.ts:1407] [E: packages/coding-agent/src/core/settings-manager.ts:1417] [E: packages/coding-agent/src/core/settings-manager.ts:1421] [E: packages/coding-agent/src/core/settings-manager.ts:1427] [E: packages/coding-agent/src/core/settings-manager.ts:1437] [E: packages/coding-agent/src/core/settings-manager.ts:1441] [E: packages/coding-agent/src/core/settings-manager.ts:1453] [E: packages/coding-agent/src/core/settings-manager.ts:1457] [E: packages/coding-agent/src/core/settings-manager.ts:1464] [E: packages/coding-agent/src/core/settings-manager.ts:1475] [E: packages/coding-agent/src/core/settings-manager.ts:1480]

network/retry/cache-warming accessor 包括 retry enable/defaults(含 `maxAgentDelayMs`)、provider retry defaults、HTTP idle timeout parsing and validation、WebSocket connect timeout parsing, 以及全局 `getCacheWarmingMode()` / `setCacheWarmingMode()`(默认 `"idle"`, 忽略 project 层); invalid explicit timeout value 会由 `parseTimeoutSetting()` 抛出 `Invalid <settingName> setting`。[E: packages/coding-agent/src/core/settings-manager.ts:151] [E: packages/coding-agent/src/core/settings-manager.ts:945] [E: packages/coding-agent/src/core/settings-manager.ts:954] [E: packages/coding-agent/src/core/settings-manager.ts:968] [E: packages/coding-agent/src/core/settings-manager.ts:973] [E: packages/coding-agent/src/core/settings-manager.ts:979] [E: packages/coding-agent/src/core/settings-manager.ts:988]

analytics/changelog/identity accessor 包括 last changelog version、collapse changelog、radius intro shown、extension changelog version、analytics 默认 `false`、trackingId 与全局 `getOrCreateDeviceId()`(忽略 project 层防止克隆仓库共用 ID); 首次开启 analytics 且没有 trackingId 时会生成 `randomUUID()` 并标记 `trackingId` modified。install telemetry(`enableInstallTelemetry`)已移除。[E: packages/coding-agent/src/core/settings-manager.ts:696] [E: packages/coding-agent/src/core/settings-manager.ts:706] [E: packages/coding-agent/src/core/settings-manager.ts:716] [E: packages/coding-agent/src/core/settings-manager.ts:1067] [E: packages/coding-agent/src/core/settings-manager.ts:1077] [E: packages/coding-agent/src/core/settings-manager.ts:1081] [E: packages/coding-agent/src/core/settings-manager.ts:1089] [E: packages/coding-agent/src/core/settings-manager.ts:1090] [E: packages/coding-agent/src/core/settings-manager.ts:1091] [E: packages/coding-agent/src/core/settings-manager.ts:1101]

## 设计动机与权衡

settings manager 采用 effective settings 缓存: 读取阶段合并 global/project, setter 阶段先更新内存 effective settings, 写入阶段通过 `writeQueue` 异步串行化; 这让同步 setter API 可以快速返回, 但调用方若需要确认落盘必须调用 `flush()` [E: packages/coding-agent/src/core/settings-manager.ts:278] [E: packages/coding-agent/src/core/settings-manager.ts:645] [E: packages/coding-agent/src/core/settings-manager.ts:592] [E: packages/coding-agent/src/core/settings-manager.ts:686] [I]。

写回不是简单把整份 in-memory settings 覆盖到磁盘: `persistScopedSettings()` 在 lock 内重新读取当前文件, 只写 modified field 和 modified nested keys; 这保护同一 settings 文件中未被本 manager 修改的键。effective settings 的 `deepMergeObjects` 对 nested object 递归合并,但 persist 路径只替换被标记的 nested key,不会把整个深层 object 当作未修改字段保留 [E: packages/coding-agent/src/core/settings-manager.ts:632] [E: packages/coding-agent/src/core/settings-manager.ts:625] [E: packages/coding-agent/src/core/settings-manager.ts:626] [E: packages/coding-agent/src/core/settings-manager.ts:627] [E: packages/coding-agent/src/core/settings-manager.ts:632] [E: packages/coding-agent/src/core/settings-manager.ts:645] [E: packages/coding-agent/src/core/settings-manager.ts:78] [E: packages/coding-agent/src/core/settings-manager.ts:145] [I]。

parse error 的 scope 会被保护为 no-write: `save()` 和 `saveProjectSettings()` 在对应 load error 存在时直接返回, 因而不会用部分内存状态覆盖用户的损坏 JSON; 错误通过 `drainErrors()` 交给上层展示或处理 [E: packages/coding-agent/src/core/settings-manager.ts:648] [E: packages/coding-agent/src/core/settings-manager.ts:666] [E: packages/coding-agent/src/core/settings-manager.ts:690] [I]。

## Gotcha

- `applyOverrides()` 只修改 effective `settings`, 不更新 `globalSettings` 或 `projectSettings`, 也不触发 save; 它适合 runtime override, 不是持久化 setter [E: packages/coding-agent/src/core/settings-manager.ts:545] [E: packages/coding-agent/src/core/settings-manager.ts:546] [I]。
- `setProjectTrusted(false)` 会清空已加载 project settings 的内存副本, 但不会删除磁盘 project settings 文件; 这个节点只从代码确认内存行为和合并行为 [E: packages/coding-agent/src/core/settings-manager.ts:500] [E: packages/coding-agent/src/core/settings-manager.ts:501] [E: packages/coding-agent/src/core/settings-manager.ts:503] [I]。
- `getTheme()` 对包含 `/` 的 theme string 返回 `undefined`, 而 `getThemeSetting()` 仍返回原始 string; 这暗示 slash-containing theme value 可能被其他 resource path 机制处理, 但本文件没有展开该机制 [E: packages/coding-agent/src/core/settings-manager.ts:788] [E: packages/coding-agent/src/core/settings-manager.ts:790] [E: packages/coding-agent/src/core/settings-manager.ts:782] [I]。
- 非法 ordinary `compaction.reserveTokens` / `keepRecentTokens` 会在读时 throw,即使 matching model override 合法;只有 **省略** 的 ordinary 值才回落到 16384/20000 [E: packages/coding-agent/src/core/settings-manager.ts:877] [E: packages/coding-agent/src/core/settings-manager.ts:897]。

## 跨包边界

[surface.config.settings](../../surface/config/settings.md): 用户可见的 settings surface 应解释 settings 文件格式、CLI 或命令入口和用户行为; 本节点只解释 `SettingsManager` 如何读、合并、迁移、写回这些值 [I]。

[subsys.coding-agent.config-resolution](config-resolution.md): config value resolution 节点应解释 `$ENV`、`!cmd` 等动态值如何解析; 本节点只把 settings JSON 当作已经 parse 出来的 value graph, 只对 timeout 字段调用本文件引入的 `parseHttpIdleTimeoutMs()` [E: packages/coding-agent/src/core/settings-manager.ts:11] [E: packages/coding-agent/src/core/settings-manager.ts:151] [I]。

[ref.coding-agent.config-keys](../../reference/config-keys.md): config-key catalog 应逐 key 覆盖默认值、含义和来源; 本节点只把 `SettingsSchema` 与 getter/setter 分组, 不承担完整 key catalog 的全覆盖责任 [E: packages/coding-agent/src/core/settings-schema.ts:234] [I]。

`@earendil-works/pi-ai` 通过 `DEFAULT_MAX_AGENT_RETRY_DELAY_MS` 提供 agent retry cap 默认值(由 `settings-defaults.ts` 从 `@earendil-works/pi-ai/utils/retry` 导入); settings manager 本身属于 `@earendil-works/pi-coding-agent` 产品层 [E: packages/coding-agent/src/core/settings-defaults.ts:1] [E: packages/coding-agent/src/core/settings-defaults.ts:22] [I]。

## Sources

- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/core/settings-schema.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/src/core/settings-diagnostics.ts
- packages/coding-agent/src/config.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/extensions/codemode/index.ts
- packages/coding-agent/test/settings-manager.test.ts

## 相关

- [surface.config.settings](../../surface/config/settings.md): settings 的用户可见入口、文件格式和配置面说明。
- [subsys.coding-agent.config-resolution](config-resolution.md): `$ENV`、`!cmd` 等配置值解析规则。
- [ref.coding-agent.config-keys](../../reference/config-keys.md): 配置键完整目录和每个 key 的默认值/含义。
