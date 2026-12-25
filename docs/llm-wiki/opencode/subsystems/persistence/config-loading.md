---
id: persistence.config-loading
title: 配置发现、分层合并、变量替换与托管策略
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/config.ts
  - packages/core/src/config/discovery.ts
  - packages/core/src/config/host.ts
  - packages/core/src/config/host.bun.ts
  - packages/core/src/config/normalize.ts
  - packages/core/src/config/integration.ts
  - packages/core/src/config/variable.ts
  - packages/core/src/config/watch.ts
  - packages/core/src/config/markdown.ts
  - packages/core/src/config/plugin/entry-observer.ts
  - packages/core/src/config/plugin/observers.ts
  - packages/core/src/plugin/internal.ts
symbols:
  - Config.Service
  - Config.layer
  - Config.parseInline
  - Config.latest
  - ConfigDiscovery.discover
  - ConfigDiscovery.overlay
  - ConfigHost.registryConfig
  - ConfigHost.windowsDirectory
  - ConfigHost.userName
  - ConfigNormalize.normalize
  - ConfigIntegration.Remote
  - ConfigIntegration.Document
  - ConfigIntegration.WellKnownDocument
  - ConfigVariable.substitute
  - ConfigVariable.substituteEnv
  - ConfigWatch.inputs
  - ConfigWatch.plan
  - ConfigMarkdown.parse
  - ConfigEntryObserver.observe
  - ConfigEntryObserver.observeSources
  - ConfigObservers
related:
  - config.v2-schema
  - config.v2-integrations
  - config.v1-core
  - config.migration
  - persistence.eventing
  - persistence.filesystem-search
  - execution.worktree
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `Config.Service` 是 OpenCode 2.x 运行时唯一的 Location 级配置加载器：它按优先级发现系统/MDM/注册表、集成与 well-known、全局、显式文件、项目 `.opencode` 目录及个人 project overlay，完成 `{env:}`/`{file:}` 变量替换与 JSONC/V1 归一化，维护增量文件监听并在变更时发布 `config.updated`。

## 能回答的问题

- 配置来源的完整优先级顺序是什么？为什么托管策略 (`managedPolicies`) 与托管设置 (`managedSettings`) 会被拆开放在最前和最后？
- macOS MDM plist、Windows 组策略注册表以及 Bun/Node 宿主的 `#config-host` 拆分分别怎么读取？
- `{env:VAR}` 和 `{file:path}` 替换在 JSON 转义、注释跳过和文件缺失时如何表现？
- `ConfigNormalize.normalize` 如何把 V1 遗留键归一化为规范 2.x 配置，哪些遗留键会报错或丢弃？
- 配置文件热重载如何计划监听目标（`ConfigWatch.plan`）、判断有效输入（`ConfigWatch.inputs`）并通过 `ConfigObservers` 驱动各领域？
- `Config.update` 如何用 `jsonc-parser` 保留注释地回写全局配置（含 V1 `agent`/`mode` 兼容逻辑）？

## 职责边界

- `Config.Service` 负责发现来源路径、读取/替换/解析/归一化 JSONC、合并远端集成与 well-known 文档、监听根路径与 `{file:}` 引用并发布 `Event.Updated`（`config.updated`）。它不直接持有各子域的运行时状态，而是通过 `entries()` 与 `changes()` 把配置条目与原始文件系统更新交给 `ConfigEntryObserver` 和内置 `ConfigObservers` 插件消费 [E: packages/core/src/config.ts:52] [E: packages/core/src/config/plugin/observers.ts:28]。
- `#config-host` 通过 `packages/core/package.json` 的条件导入在 Bun 运行时路由至 `config/host.bun.ts`（走 `bun:ffi`），其它运行时回退至 `config/host.ts`（Node API 与 `reg.exe`）。
- 权限/策略求值由 `ManagedPolicy` 负责；`Config` 仅利用 `ManagedPolicy.decision(lockdown, "integration.use", ...)` 决定集成或 well-known 文档是否可以下发非 `policies` 设置 [E: packages/core/src/config.ts:274]。

## 关键文件

| 文件 | 作用 |
| --- | --- |
| `packages/core/src/config.ts` | `Config.Service`、`Config.layer`、`Config.configured`、`Config.testLayer`、`parseInline`、`latest`、`update` |
| `packages/core/src/config/discovery.ts` | 跨平台系统目录、macOS MDM plist、Windows 注册表标记、向上遍历、去重及 `overlay` |
| `packages/core/src/config/host.ts` / `host.bun.ts` | `#config-host` 的 Node 回退实现与 Bun FFI 实现（`windowsDirectory`、`userName`、`registryConfig`） |
| `packages/core/src/config/normalize.ts` | `ConfigNormalize.normalize`：将 V1 键与原生 2.x 键统一归一化为规范结构并输出 `Diagnostic[]` |
| `packages/core/src/config/integration.ts` | 远端配置白名单 `Remote`、`Document`、`WellKnownDocument`、凭据字段剥离 |
| `packages/core/src/config/variable.ts` | `{env:VAR}` 与 `{file:path}` 替换及按需 JSON 转义 |
| `packages/core/src/config/watch.ts` | `ConfigWatch.inputs`（判定影响配置的变更路径）与 `ConfigWatch.plan`（目录/父目录监听计划） |
| `packages/core/src/config/markdown.ts` | `gray-matter` 包装、禁用其全局缓存 poison 的选项及容错 YAML frontmatter 清洗 |
| `packages/core/src/config/plugin/entry-observer.ts` | 订阅 `config.updated` 与 `config.changes()` 的共享观察器原语 |
| `packages/core/src/config/plugin/observers.ts` | 8 个单键内置配置观察插件（`image`、`compaction`、`toolOutput`、`snapshot`、`shell`、`websearch`、`locationWatcher`、`worktree`） |

## 数据模型

- `Config.Service` 的服务标识为 `@opencode/Config`，作为 Location 节点装配，依赖 `Watcher`、`Bus`、`EnvironmentHost`、`FSUtil`、`Global`、`Location`、`Credential`、`WellKnown`、`AppProcess` 和 `App` [E: packages/core/src/config.ts:93] [E: packages/core/src/config.ts:635]。
- `Config.Options` 支持 `project`、`global`、`system`（布尔或自定义目录字符串）、`claude`、`file`、`content` 与 `debounce`（`DurationFromString`）[E: packages/core/src/config.ts:79]。`global: false` 会跳过系统目录、全局配置目录、`~/.claude` 与 `~/.agents`，但仍加载 well-known、`file` 与 `content` [E: packages/core/src/config.ts:83]。
- `ConfigDiscovery.Sources` 描述按优先级排列的候选源：`system`、`preferences`、`registry`、`global`、`explicit`、`direct`、`project`、`claude`、`agents`，其中目录项携带 `present` 标志以便后续出现时仍可被监听 [E: packages/core/src/config/discovery.ts:16]。
- `ConfigIntegration.Document` 继承 `Config.Document`，附加 `integrationID`、`connection` 与可选 `organization`；`WellKnownDocument` 仅附加 `integrationID`（值为 origin）[E: packages/core/src/config/integration.ts:93] [E: packages/core/src/config/integration.ts:118]。
- `ConfigNormalize.Result` 为 `{ type: "normalized", encoded, diagnostics }` 或 `{ type: "rejected", diagnostics }`；诊断 `kind` 分四类：`conflict`、`invalid`、`removed`、`unsupported` [E: packages/core/src/config/normalize.ts:31]。

## 控制流

### 1. 发现（`ConfigDiscovery.discover`）

1. 系统目录由 `systemDirectory` 决定：macOS 为 `/Library/Application Support/opencode`，Linux 为 `/etc/opencode`，Windows 用 `ConfigHost.windowsDirectory()` 取系统盘根拼接 `ProgramData\opencode` 而非读取 `%ProgramData%` 环境变量，避免启动方篡改托管策略路径 [E: packages/core/src/config/discovery.ts:31]。
2. 当 `options.system` 为自定义字符串时，跳过宿主 MDM preferences 与 Windows 注册表读取，仅把该目录当作系统目录 [E: packages/core/src/config/discovery.ts:86] [E: packages/core/src/config/discovery.ts:156]。
3. macOS 下 `preferencePaths(ConfigHost.userName())` 先检查 `/Library/Managed Preferences/<user>/ai.opencode.managed.plist`，再检查机器级 `/Library/Managed Preferences/ai.opencode.managed.plist`，并校验用户名不包含 `/`、`\0` 或 `.`/`..` [E: packages/core/src/config/discovery.ts:44] [E: packages/core/src/config/discovery.ts:156]。
4. 项目扫描通过 `fs.up({ targets: ["."], start: location.directory })` 向上遍历，但若当前目录本身是系统/全局配置目录（作为 server 的基础配置位置），只检查自身而不遍历祖先 [E: packages/core/src/config/discovery.ts:99]。每层目录先尝试一次 `readDirectory` 跳过不存在的候选（`.claude`、`.agents`、`.opencode`、`opencode.jsonc`、`opencode.json`），遇到沙箱拒绝列目录时回退到逐个探测 [E: packages/core/src/config/discovery.ts:107]。
5. 解析后的 realpath 若与全局根或全局文件重合，会被 `visibleEntries` 过滤掉，防止全局配置从项目遍历路径重入 [E: packages/core/src/config/discovery.ts:144]。
6. `ConfigDiscovery.overlay` 在 `global !== false && project !== false` 且非全局项目时，额外探测 `<global.config>/project/<location.project.id>` 作为个人 project overlay [E: packages/core/src/config/discovery.ts:72]。

### 2. 分层加载与优先级（`Config.load`）

`Config.load` 返回的 `configs` 数组按**从低到高**优先级排列（普通配置后者覆盖前者；策略按**先加载者优先**求值）[E: packages/core/src/config.ts:54] [E: packages/core/src/config.ts:375]：

1. `managedPolicies`：从 `system`、`preferences`（macOS `/usr/bin/plutil -convert json` 并用 `stripPreferenceMetadata` 剥离 `Payload*` 与 `_manualProfile` 键）[E: packages/core/src/config.ts:292] [E: packages/core/src/config/discovery.ts:52] 和 `registry`（Windows `HKLM\SOFTWARE\Policies\opencode` 的 `Config` 字符串值）[E: packages/core/src/config/discovery.ts:69] 抽取 `policies` 并 `toReversed()` 放在最前，确保 MDM/组策略高于系统目录且高于所有后续层 [E: packages/core/src/config.ts:375]。
2. `integrated`：内存注入的 `ConfigIntegration.Document`（由 `Config.integration()` 写入），紧随托管策略之后，使普通用户/项目层能覆盖其设置，而其 `policies` 仅次于托管策略；若 `supplies()` 拒绝 `integration.use`，调用 `ConfigIntegration.result(document, false)` 返回 `Withheld`，仅保留 `policies` [E: packages/core/src/config.ts:392] [E: packages/core/src/config/integration.ts:106]。
3. `wellknownDocuments`：从 `WellKnown.Service` 拉取（缺少对应 key 凭据时清除缓存；拉取失败时保留上次缓存） [E: packages/core/src/config.ts:218]。若 `integration.use` 被拒绝，同样剥离为仅保留 `policies` [E: packages/core/src/config.ts:411]。
4. `globalSupplementary`：全局配置目录的 `opencode.json`、`opencode.jsonc` 及 `Directory` 条目 [E: packages/core/src/config.ts:335] [E: packages/core/src/config.ts:401]。
5. `explicit`（`options.file`）与 `direct`（向上遍历找到的直接配置文件） [E: packages/core/src/config.ts:346] [E: packages/core/src/config.ts:432]。
6. `projectSupplementary`（向上遍历发现的 `.opencode` 目录，自根到当前目录） [E: packages/core/src/config.ts:401] [E: packages/core/src/config.ts:433]。
7. `overlay`：因 `Flag` 服务本身依赖 `Config`，`Config.load` 直接调用 `FlagResolve.resolve` 在不含 overlay 的配置集合上检查 `project_overlay.enabled`，开启时把 `<global.config>/project/<projectID>` 插入到项目层与 `content` 之间 [E: packages/core/src/config.ts:444]。
8. `content`（`options.content`，`source: "OPENCODE_CONFIG_CONTENT"`）与 `managedSettings`（剥离了 `policies` 的托管配置项，居于最高覆盖位） [E: packages/core/src/config.ts:358] [E: packages/core/src/config.ts:392] [E: packages/core/src/config.ts:436]。

### 3. 变量替换、解析与归一化

- `ConfigVariable.substitute` 先处理无 `{file:}` 的快速路径 `substituteEnv`；存在 `{file:}` 时在单次正则扫描中同时构建 `raw` 与 `escaped` 两个候选字符串，避免替换结果再次触发二次展开 [E: packages/core/src/config/variable.ts:44] [E: packages/core/src/config/variable.ts:63]。
- `{file:}` 若位于 `//` 注释行中则原样保留；支持嵌套 `{env:}` 和 `~/` 展开，解析后的绝对路径写入 `references` 集合以便监听热重载；读取失败时记录 warning 并替换为空串，避免单个过期秘密引用拖垮整个 Location [E: packages/core/src/config/variable.ts:78]。
- `parse` 使用 `jsonc-parser`（`allowTrailingComma: true`），随后送入 `ConfigNormalize.normalize` 并将诊断打日志：rejected、`invalid`、`removed` 使用 warning，其余使用 debug [E: packages/core/src/config.ts:165]。
- `ConfigNormalize.normalize` 校验根对象，拒绝非对象输入；将 V1 遗留键（如 `snapshot`→`snapshots`、`autoupdate`→`update`、`autoshare: true`→`share: "auto"`、`attachment`→`media`、`agent`/`mode`/`small_model`→`agents`、`command`→`commands`、`provider`→`providers`、`reference`→`references`、`tools`/`permission`→`permissions`、`plugin`→`plugins`、`enabled_providers`/`disabled_providers`/`experimental.policies`→`policies`、`mcp.<name>` 展开及 `oauth` snake_case 转 camelCase、`compaction.preserve_recent_tokens`→`compaction.keep.tokens`、`compaction.reserved`→`compaction.buffer`）映射为规范结构并在原生键与遗留键冲突时保留原生值并记 `conflict` 诊断 [E: packages/core/src/config/normalize.ts:58] [E: packages/core/src/config/normalize.ts:310] [E: packages/core/src/config/normalize.ts:392]。
- 不再支持的顶层键（`logLevel`、`server`、`subagent_depth`、`layout`）、实验键（`disable_paste_summary`、`batch_tool`、`openTelemetry`、`primary_tools`、`continue_loop_on_deny`）及已移除键（`experimental.automations`、`experimental.schedules`）只输出诊断并忽略 [E: packages/core/src/config/normalize.ts:47] [E: packages/core/src/config/normalize.ts:476]。

### 4. Bun 与 Node 宿主原语（`#config-host`）

| 能力 | `config/host.bun.ts`（Bun） | `config/host.ts`（Node/default） |
| --- | --- | --- |
| `windowsDirectory()` | `dlopen("kernel32.dll")` 调 `GetSystemWindowsDirectoryW` 并缓存 [E: packages/core/src/config/host.bun.ts:10] | 返回固定 `"C:\\Windows"` [E: packages/core/src/config/host.ts:10] |
| `registryConfig()` | `dlopen("advapi32.dll")` 调 `RegGetValueW`（`RRF_RT_REG_SZ \| RRF_SUBKEY_WOW6464KEY`）读取 UTF-16LE [E: packages/core/src/config/host.bun.ts:31] | 执行 `System32\reg.exe query ... /v Config /reg:64`，退出码 1 视作未配置 [E: packages/core/src/config/host.ts:19] |
| `userName()` | `dlopen("/usr/lib/libSystem.B.dylib")` 调 `getpwuid(process.geteuid!())` 读取 `pw_name`（规避 Bun `os.userInfo()` 返回 `$USER`） [E: packages/core/src/config/host.bun.ts:59] | 返回 `os.userInfo().username` [E: packages/core/src/config/host.ts:13] |

### 5. 热重载与观察者插件

- `ConfigWatch.plan` 为已存在的系统/全局/项目配置目录创建 `type: "directory"` 监听（携带 `FSUtil.ignoreGlobs`），并为所有候选目录/文件不在已监听目录内的父目录创建 `type: "entries"` 监听，保证文件删除后重建也能被观测 [E: packages/core/src/config/watch.ts:40]。
- `ConfigWatch.inputs` 将所有根目录及其 `opencode.json`/`opencode.jsonc`、`direct`、`claude`、`agents`、`explicit` 以及 `{file:}` 的原始与 realpath 归一化为小写集合，判定变更是否触发重加载 [E: packages/core/src/config/watch.ts:15]。
- 重加载通过 `PubSub.sliding(1)` + `Stream.debounce(options?.debounce ?? "100 millis")` 合并并由 `reloadLock` 串行化；仅在 `configs` 或兼容性目录（`claude`/`agents`）变化时发布 `config.updated` [E: packages/core/src/config.ts:464]。同时订阅 `Credential.Event.Switched` 与 `WellKnown.Event.Updated`，并在存在 well-known 源时以 10 分钟间隔轮询 `wellknown.refresh()` [E: packages/core/src/config.ts:530]。
- `ConfigEntryObserver.observe` 在 `config.updated` 到达时重读 `config.entries()`（可选按 `select` 深比较）；`observeSources` 额外订阅 `config.changes()` 并用 `isDirectorySource` 过滤 `<root>/<name>` 子目录变更，共享 100ms 去抖窗口 [E: packages/core/src/config/plugin/entry-observer.ts:11]。
- `ConfigObservers` 生成 8 个单键内置插件并在 `plugin/internal.ts` 注册：`worktree`、`compaction`、`image`、`locationWatcher`、`shell`、`snapshot`、`toolOutput`、`websearch` [E: packages/core/src/config/plugin/observers.ts:50] [E: packages/core/src/plugin/internal.ts:225]。

### 6. 写路径 `Config.update` 与集成文档热更新

- `Config.update(patch)` 由 `updateLock` 串行化，优先编辑全局配置目录已存在的最后一个 `opencode.json`/`opencode.jsonc`，否则创建 `opencode.jsonc`，使用 `jsonc-parser` 的 `modify`+`applyEdits` 局部改写 `shell`、`agents.<id>.model` 与 `experimental.mcp_apps`，随后立即调用 `reload()` [E: packages/core/src/config.ts:573] [E: packages/core/src/config.ts:655]。当不存在原生 `agents.<id>` 但存在 V1 `mode.<id>` 或 `agent.<id>` 时原地修改遗留节点并拆解 `#variant`，避免生成静默遮蔽旧项的原生块 [E: packages/core/src/config.ts:665]。
- `Config.integration(id, doc)` 在 `reloadLock` 内更新 `integrations` Map；若重载失败则回滚 Map 并返回剥离为仅 `policies` 的 `Withheld` 结果（fail-closed），绝不注册被拒的 provider [E: packages/core/src/config.ts:606]。
- `ConfigIntegration.make` 仅允许白名单字段 `Remote` 进入远端文档（拒绝 `plugins`、`commands`、`shell`、顶层 `permissions` 等），剥离 `env`、`apiKey`/`authToken`/`accessToken`/`gatewayApiKey`、`allow` 权限规则及 `local` MCP 服务器 [E: packages/core/src/config/integration.ts:71] [E: packages/core/src/config/integration.ts:137]。

## 设计动机与权衡

- **策略/设置双向拆分**：让托管配置在 `configs` 首部放 `policies`、尾部放普通设置，用统一数组同时表达“先加载者策略优先”和“后加载者设置覆盖”，避免多套合并器。
- **不信任环境变量定位托管策略**：Windows 下用 `GetSystemWindowsDirectoryW` 而非 `%ProgramData%`，macOS Bun 下用 `getpwuid` 而非 `$USER`，堵死子进程环境注入绕过 MDM/组策略的路径。
- **容错的 Markdown frontmatter 解析**：`ConfigMarkdown.parse` 向 `gray-matter` 传递 `{}` 以绕过 `jonschlinkert/gray-matter#166` 的全局缓存污染，失败时再用 `sanitize` 把带未引号冒号或尾部字符的标量改写为 YAML `|-` 块标量 [E: packages/core/src/config/markdown.ts:4] [E: packages/core/src/config/markdown.ts:41]。

## Gotchas

- `Config.node` 与 `FileSystem.node` 并发构建；当本地 Location 目录不存在时，`reconcile` 主动跳过监听挂载以免在 `FileSystem` 报 `DirectoryNotFoundError` 前挂上无效监听 [E: packages/core/src/config.ts:471]。
- `Config.parseInline` 只做 `substituteEnv`，不读文件系统也不展开 `{file:}` [E: packages/core/src/config.ts:41]。
- `ConfigObservers.image` 与 `compaction` 过滤 `ConfigIntegration.Document` 时只保留最后一个定义了该键的层，而普通文件仍逐字段合并 [E: packages/core/src/config/plugin/observers.ts:45]。
- macOS 以外的 `ConfigHost.userName()` 在 Node 构建下依赖 `os.userInfo().username`，Windows 的 Node 构建下 `reg.exe` 输出受控制台代码页影响，非 ASCII 字符可能损坏 [E: packages/core/src/config/host.ts:19]。

## Sources

- `packages/core/src/config.ts`
- `packages/core/src/config/discovery.ts`
- `packages/core/src/config/host.ts`
- `packages/core/src/config/host.bun.ts`
- `packages/core/src/config/normalize.ts`
- `packages/core/src/config/integration.ts`
- `packages/core/src/config/variable.ts`
- `packages/core/src/config/watch.ts`
- `packages/core/src/config/markdown.ts`
- `packages/core/src/config/plugin/entry-observer.ts`
- `packages/core/src/config/plugin/observers.ts`
- `packages/core/src/plugin/internal.ts`
- `packages/core/package.json`

## 相关

- [config.v2-schema](../../surface/config/v2-schema.md)
- [config.v2-integrations](../../surface/config/v2-integrations.md)
- [config.v1-core](../../surface/config/v1-core.md)
- [config.migration](../../surface/config/migration.md)
- [persistence.eventing](./eventing.md)
- [persistence.filesystem-search](./filesystem-search.md)
- [execution.worktree](../execution/worktree.md)
