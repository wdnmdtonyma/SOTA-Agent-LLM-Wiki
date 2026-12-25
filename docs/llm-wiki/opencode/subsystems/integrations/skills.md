---
id: integrations.skills
title: Skills 注册、发现与指令注入
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/skill.ts
  - packages/core/src/skill/discovery.ts
  - packages/core/src/skill/instructions.ts
  - packages/core/src/plugin/skill.ts
  - packages/core/src/config/plugin/skill.ts
  - packages/core/src/config/plugin/skill-file.ts
  - packages/core/src/config/plugin/skill-scan.ts
symbols:
  - Skill
  - SkillDiscovery
  - SkillInstructions
  - SkillPlugin
  - ConfigSkillPlugin
  - SkillFile
  - SkillScan
related:
  - tool.skill
  - session-v2.context-instructions
  - execution.permissions-v2
  - persistence.config-loading
  - server.plugin-system
  - integrations.mcp-client
  - config.v2-integrations
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `Skill`（`@opencode/Skill`）是一个按 `Location` 隔离的技能注册表，统一承载磁盘技能、远程 HTTP `index.json` 拉取的缓存技能、内置虚拟技能（`skill://<id>/`）以及按需延迟加载的 MCP 技能，并通过 `SkillInstructions` 将受权限过滤的技能摘要注入模型指令。

## 能回答的问题

- `Skill.Service` 如何统一抽象磁盘技能与虚拟技能（`skill://<id>/<file>`），以及延迟加载与虚拟文件读取如何工作？
- `SkillDiscovery.pull()` 如何从远程 `index.json` 拉取并原子替换版本化技能目录？
- `SkillScan.scan()` 与 `SkillFile.parse()` 的目录遍历上限、命名规则与 `autoinvoke` 判定逻辑是什么？
- `ConfigSkillPlugin` 与 `CompatibilityPlugin`（`.claude`/`.agents`）如何防抖监听文件变更并序列化重扫？
- `SkillInstructions` 如何按会话权限策略过滤技能并生成增量列表更新文本？
- 内置 `opencode.skill` 插件注册了哪两个技能，以及 `opencode_api` flag 如何改变 `opencode` 技能内容？

## 职责边界

- **`Skill.Service`**（Location 级节点）[E: packages/core/src/skill.ts:346]：存储 `Skill.Info`、可选惰性加载器 `load`、虚拟文件映射 `files`、外部来源 `origin`（目前为 `{ type: "mcp", server, version }`）与动态 `resolvers` [E: packages/core/src/skill.ts:85] [E: packages/core/src/skill.ts:186-195]。
- **`SkillDiscovery.Service`**（Global 级节点）[E: packages/core/src/skill/discovery.ts:205]：下载远程 `index.json` 指定的技能文件至 `<cache>/skills/<hash>`，并校验相对路径与同源限制 [E: packages/core/src/skill/discovery.ts:104-137]。
- **`SkillInstructions.Service`**（Location 级节点）[E: packages/core/src/skill/instructions.ts:84]：将权限未 `deny` 且 `description` 存在、`autoinvoke !== false` 的技能生成 `Instructions.List`（key 为 `core/skill-guidance`）[E: packages/core/src/skill/instructions.ts:62-71]。
- **`SkillPlugin`**（`opencode.skill`）：注册内置虚拟技能 `opencode` 与 `report` [E: packages/core/src/plugin/skill.ts:29-57]。
- **`ConfigSkillPlugin`**（`opencode.config.skill`）与 **`CompatibilityPlugin`**（`opencode.config.compatibility`）：前者加载配置目录里的 `skill`/`skills` 子目录与 `info.skills` 路径或 HTTP URL；后者扫描 `.claude/skills` 与 `.agents/skills` [E: packages/core/src/config/plugin/skill.ts:109-178] [E: packages/core/src/config/plugin/skill.ts:273-289]。
- **`SkillScan` / `SkillFile`**：无状态扫描与 Markdown frontmatter 解析助手 [E: packages/core/src/config/plugin/skill-scan.ts:11] [E: packages/core/src/config/plugin/skill-file.ts:38]。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/skill.ts` | Location 服务、URI 解析、审批与输出格式化 | `Service`, `prepare`, `toModelOutput`, `parseAddress`, `parseFilePath`, `available`, `LoadError`, `LoadReason`, `node` |
| `packages/core/src/skill/discovery.ts` | Global 服务、远程技能包下载与原子更新 | `Service`, `isSafeSegment`, `isSafeRelativePath`, `node` |
| `packages/core/src/skill/instructions.ts` | Location 服务、`core/skill-guidance` 指令列表 | `Service`, `node` |
| `packages/core/src/plugin/skill.ts` | 内置 `opencode` 与 `report` 技能插件 | `Plugin`, `OpencodeContent`, `ReportContent`, `OpencodeDescription` |
| `packages/core/src/config/plugin/skill.ts` | 配置源与 `.claude`/`.agents` 兼容源插件 | `Plugin`, `CompatibilityPlugin` |
| `packages/core/src/config/plugin/skill-file.ts` | frontmatter 校验与 ID 推导 | `SkillFile.parse`, `ParseResult` |
| `packages/core/src/config/plugin/skill-scan.ts` | 目录 BFS 扫描 | `SkillScan.scan`, `SkillScan.ignore` |

## 数据模型

- **位置分类 `Skill.Location`**：`path` 以 `skill://` 开头时为 `{ _tag: "virtual" }`，否则为 `{ _tag: "disk", directory: path.dirname(skill.path) }` [E: packages/core/src/skill.ts:90-95]。
- **安全地址 `Skill.Address` 与 `Skill.FilePath`**：`FilePath` 为 branded 字符串，仅由 `parseFilePath()` 通过 `SkillDiscovery.isSafeRelativePath()` 校验后产出（禁止 `\`、`\0`、`?`、`#`、绝对路径、URL 形式、`decodeURIComponent` 后为 `.`/`..` 或含分隔符）[E: packages/core/src/skill.ts:101-104] [E: packages/core/src/skill/discovery.ts:16-42]。`parseAddress()` 还会去除末尾斜杠并返回规范化 `uri`，防止 `skill://id/file/` 绕过权限规则 [E: packages/core/src/skill.ts:110-121]。
- **`LoadError` / `LoadReason`**：区分三类失败原因——`Unavailable`（远端不可达或失败）、`Mismatch`（`unlisted` / `size` / `digest` / `frontmatter` 校验不一致）、`NotConfirmed`（MCP server 未确认按地址请求的技能）[E: packages/core/src/skill.ts:44-54]。
- **`Origin`**：标记外部技能来源 `{ type: "mcp", server, version }`；`approval(id)` 在存在 `origin` 时返回 `resources: [id, "<id>@<version>"]`、`save: ["<id>@<version>"]`，确保技能任意文件变更（导致 `version` 变化）后重新询问授权 [E: packages/core/src/skill.ts:330-334]。
- **权限过滤 `Skill.available()`**：排除 `PermissionPolicy.evaluate(policy, "skill", skill.id).effect === "deny"` 的技能 [E: packages/core/src/skill.ts:87]。

## 控制流

### 1. 注册、惰性加载与按地址解析

1. `editor.add(skill, files, origin)`：若 `skill.content` 是 `Effect`，注册表内 `info.content` 先置空并存入 `entry.load`；同时过滤 `files` 中不安全路径或 `SKILL.md` 本身并按键排序 [E: packages/core/src/skill.ts:252-264]。
2. `content(id)`：若插件通过 `update` 设置了 `entry.info.content`，以插件覆盖为准，否则执行 `entry.load` [E: packages/core/src/skill.ts:292-296]。
3. `read(id, file)`：请求 `SKILL.md` 时返回 `content(id)`（不含 frontmatter 正文）；其他文件从 `entry.files` 读取并按需执行 `Effect`，统一编码为 `Uint8Array` [E: packages/core/src/skill.ts:310-316]。
4. `resolve(id)`：先查本地 `entries`，未命中时顺序调用 `state.get().resolvers`，命中后返回新注册的 `Info` [E: packages/core/src/skill.ts:321-328]。
5. `instructions(id)`：若存在 `origin`，在正文前加上来自 MCP server 的来源声明提示 [E: packages/core/src/skill.ts:336-340]。
6. `prepare(fs, skill, virtualFiles)`：虚拟技能取最多 10 个排序后的 `skill://<id>/<file>`；磁盘技能仅在文件名是 `SKILL.md` 时扫描同目录（最多 10 个），用 `toModelOutput()` 渲染 `<skill_content>` 块 [E: packages/core/src/skill.ts:123-181]。

### 2. 远程技能发现（`SkillDiscovery.pull`）

1. 请求 `<url>/index.json`（带指数退避重试 2 次 + jitter），以 `Index` schema 解码 [E: packages/core/src/skill/discovery.ts:69-75] [E: packages/core/src/skill/discovery.ts:95-101]。
2. 对每个技能校验 `isSafeSegment(skill.name)`，要求 `files` 至少包含 `SKILL.md` 或 `<name>.md`；逐个文件校验 `isSafeRelativePath`、同源 `resource.origin === source.origin` 及 `FSUtil.contains(root, destination)` [E: packages/core/src/skill/discovery.ts:109-137]。
3. 若无 `version` 或 `.opencode-version` 已匹配，并发（文件并发 8，技能并发 4）增量下载缺失文件 [E: packages/core/src/skill/discovery.ts:13-14] [E: packages/core/src/skill/discovery.ts:145-152]。
4. 若 `version` 变化，下载至 `<root>.tmp-<uuid>`，全部成功且确认主文件存在后写入 `.opencode-version`，在 `Effect.uninterruptible` 内将旧目录移为 `.old-<uuid>`、staging 改名为 `root`，失败时回滚，最后清理 backup 与 staging [E: packages/core/src/skill/discovery.ts:154-189]。

### 3. 本地扫描、解析与监听重扫

1. `SkillScan.scan(root)` 使用 BFS 遍历，最大深度 `MAX_DEPTH = 6`，跳过点文件/目录与 `FSUtil.ignoredDirectories`，跟随符号链接做 `stat` [E: packages/core/src/config/plugin/skill-scan.ts:7-30]。若目录内发现 `SKILL.md`，立即停止向该目录的子目录深入；仅在 `depth === 0` 时接受顶层裸 `*.md` 文件 [E: packages/core/src/config/plugin/skill-scan.ts:31-42]。
2. `SkillFile.parse(directory, filepath, content)` 解析 frontmatter：顶层裸 `*.md` 以文件名去 `.md` 作为 `id`，其余以父目录名作为 `id` [E: packages/core/src/config/plugin/skill-file.ts:44-47]。`autoinvoke` 优先取 `metadata["opencode/autoinvoke"]`，缺省时若 `disable-model-invocation` 为真则为 `false` [E: packages/core/src/config/plugin/skill-file.ts:48-50]。
3. `sourceWatches()` 维护 `FiberMap` 监听器与 `PubSub.sliding<string>(1)`，经 `Stream.debounce("100 millis")` 合并突发编辑事件，通过 `Semaphore.makeUnsafe(1)` 序列化每次重扫，并用 `sync()` 保留本轮记录的 watch、移除过期 watch [E: packages/core/src/config/plugin/skill.ts:25-101]。
4. `watchDirectory()` 对真实目录建 `directory` watch（符号链接指向异处时额外 watch 链接路径）；对尚不存在的目录向上寻找首个缺失祖先 `firstMissing()` 建 `file` watch，再做一次 `realPath` 二次检查防止建 watch 期间目录恰好创建 [E: packages/core/src/config/plugin/skill.ts:129-148]。
5. `ConfigSkillPlugin` 忽略未发生源集合变化的 `config.updated`（除非上次有远程源失败导致 `loaded.complete === false`）[E: packages/core/src/config/plugin/skill.ts:228-231]；`CompatibilityPlugin` 订阅 `config.changes()` 仅过滤 `.claude` / `.agents` 相关变更 [E: packages/core/src/config/plugin/skill.ts:305-311]。

### 4. 内置技能与指令注入

1. `SkillPlugin` 直接通过 `Skill.Service`（而非 `ctx.skill`，因为后者 editor 不支持传虚拟 `files`）注册 `opencode` 和 `report` [E: packages/core/src/plugin/skill.ts:35-57]。当环境为 `Environment.localID` 且启用 `opencode_api` flag 时，用 `opencode-api.md` 替换 `opencode.md` 中的 `## [API]` 段落并附带 `skill/opencode/api.ts` 导出的虚拟文件 [E: packages/core/src/plugin/skill.ts:34-49]。
2. `report` 技能在注册时刻采集版本、渠道、OS/架构（含 Windows ARM64 仿真检测）、终端、Shell、已配置插件列表与日志目录附加在正文尾部 [E: packages/core/src/plugin/skill.ts:65-85]。
3. `SkillInstructions.load(policy)` 按 `id` 排序，构造 `Instructions.make`（key `core/skill-guidance`）；当无可用技能时返回 `Instructions.removed` 并生成移除提示 [E: packages/core/src/skill/instructions.ts:60-76]。

## 设计动机与权衡

- **按版本审批外部技能**：`Skill.approval()` 对带 `origin` 的技能保存 `<id>@<version>`，既保留通配/ID 级 deny 规则，又防止远端 MCP 技能静默篡改内容后继续自动获批 [E: packages/core/src/skill.ts:330-334]。
- **目录存在 `SKILL.md` 即剪枝**：避免把技能附带的 `references/*.md` 或子目录误判为独立技能，同时仍允许顶层裸 `*.md` 快速定义单文件技能 [E: packages/core/src/config/plugin/skill-scan.ts:31-38]。
- **先行订阅再读配置**：`ConfigSkillPlugin` 在首次 `refresh()` 前就启动 `config.updated` 订阅，避免启动窗口期内的配置变更被漏掉 [E: packages/core/src/config/plugin/skill.ts:253-260]。

## Gotchas

- `Skill.Service` 注册表本身不做 `SKILL.md` 读取错误兜底，`config.plugin.skill` 读取空文件或解析失败会静默 skip 并记 debug 日志 [E: packages/core/src/config/plugin/skill.ts:199-208]。
- `ConfigSkillPlugin` 把远程 URL 拉取返回空数组与拉取失败同等处理，均将 `loaded.complete = false` 以便下次 `config.updated` 重试 [E: packages/core/src/config/plugin/skill.ts:194]。
- `SkillPlugin` 中的 `report` 运行时诊断快照是在插件注册时捕获的，并非用户每次调用技能时动态刷新 [E: packages/core/src/plugin/skill.ts:74]。
- 技能目录内的符号链接文件若指向根目录之外，`ConfigSkillPlugin` 会单独给真实目标文件加 `file` watch [E: packages/core/src/config/plugin/skill.ts:196-197]。

## Sources

- `packages/core/src/skill.ts`
- `packages/core/src/skill/discovery.ts`
- `packages/core/src/skill/instructions.ts`
- `packages/core/src/plugin/skill.ts`
- `packages/core/src/config/plugin/skill.ts`
- `packages/core/src/config/plugin/skill-file.ts`
- `packages/core/src/config/plugin/skill-scan.ts`

## 相关

- [Skill 工具](../../surface/tools/skill.md)
- [Context Instructions](../session-v2/context-instructions.md)
- [Permissions v2](../execution/permissions-v2.md)
- [Config Loading](../persistence/config-loading.md)
- [Plugin System](../server/plugin-system.md)
- [MCP Client](mcp-client.md)
- [Config v2 Integrations](../../surface/config/v2-integrations.md)
