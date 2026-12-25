---
id: agent.config
title: Agent 配置与 Markdown 发现
kind: surface
tier: T1
v: v2
source:
  - packages/core/src/agent.ts
  - packages/core/src/config/plugin/agent.ts
  - packages/core/src/config/markdown.ts
  - packages/schema/src/config/agent.ts
  - packages/schema/src/agent.ts
  - packages/core/src/generate.ts
symbols: [ConfigAgentPlugin.Plugin, ConfigAgent.Info, ConfigMarkdown.parse, ConfigMarkdown.sources, ConfigMarkdown.joinLegacyVariant, Generate.Service]
related: [agent.builtins, config.v2-schema, config.v1-core, config.migration, execution.permissions-v2, persistence.config-loading]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `opencode.config.agent`（`packages/core/src/config/plugin/agent.ts`）将配置文档中的 `default_agent`、`permissions`、`agents` 与配置目录下的 `{agent,agents}/**/*.md`、`{mode,modes}/*.md` 文件合并进 `Agent.Service` 注册表，并同时兼容 V2 原生与 V1 legacy frontmatter；`packages/core/src/generate.ts` 则是无状态多模态生成服务（`Generate.Service`），与 Agent 配置无关。

## 能回答的问题

- 自定义 Agent 可以放在哪些目录，命名规则是什么？
- `opencode.config.agent` 如何区分 Markdown Agent 文件是 V2 原生还是 V1 legacy 格式？
- 顶层 `permissions` 与 `agents.<id>.permissions` 如何合并与展开 `~`/`$HOME`？
- `disabled: true` 的 Agent 为什么仍然先合并字段，最后才调用 `editor.remove(agentID)`？
- `ConfigAgent.Info` 的 `color` 字段为什么对非法值静默回退而不是丢弃整个 Agent？

## ConfigAgent.Info Schema

`packages/schema/src/config/agent.ts` 定义单个 Agent 的配置结构 [E: packages/schema/src/config/agent.ts:12]：

| 字段 | 类型 | 说明 |
|---|---|---|
| `model` | `ConfigModel.Selection` | `provider/model[#variant]` 短格式或 `{ providerID, model, variant? }` 对象 [E: packages/schema/src/config/agent.ts:13] |
| `request` | `ConfigProvider.Request` | 仅包含 `headers` 与 `body` 叠加项 [E: packages/schema/src/config/agent.ts:14] |
| `system` | `string` | 替换默认系统提示的自定义文本 [E: packages/schema/src/config/agent.ts:15] |
| `description` | `string` | Agent 用途描述 [E: packages/schema/src/config/agent.ts:16] |
| `mode` | `"subagent" \| "primary" \| "all"` | 可用模式 [E: packages/schema/src/config/agent.ts:10] |
| `hidden` | `boolean` | 是否在选择器中隐藏 [E: packages/schema/src/config/agent.ts:18] |
| `color` | `/^#[0-9a-fA-F]{6}$/u` | 6 位十六进制颜色；解码失败经 `Schema.catchDecoding(() => Effect.succeedNone)` 吞掉，避免 V1 主题名等非法颜色导致整个 Agent 被丢弃 [E: packages/schema/src/config/agent.ts:9] [E: packages/schema/src/config/agent.ts:20] |
| `steps` | `PositiveInt` | 最大步数限制 [E: packages/schema/src/config/agent.ts:24] |
| `disabled` | `boolean` | 是否移除该 Agent [E: packages/schema/src/config/agent.ts:25] |
| `permissions` | `Permission.Ruleset` | 有序权限规则数组 [E: packages/schema/src/config/agent.ts:26] |

运行时 `Agent.Info` 另含插件专属字段 `instructions`（字符串或 `{ selected, unselected }`），但该字段不暴露于 `ConfigAgent.Info` [E: packages/schema/src/agent.ts:35]。

## 发现与观察机制

`ConfigAgentPlugin.Plugin` 依赖 `ConfigEntryObserver.observeSources` 监听配置变更及以下目录 [E: packages/core/src/config/plugin/agent.ts:22] [E: packages/core/src/config/plugin/agent.ts:57]：

- `agent` 与 `agents` 目录，匹配模式 `{agent,agents}/**/*.md`（`primary: false`）[E: packages/core/src/config/plugin/agent.ts:22] [E: packages/core/src/config/markdown.ts:26]。
- `mode` 与 `modes` 目录，匹配模式 `{mode,modes}/*.md`（`primary: true`，解码后强制 `mode: "primary"`）[E: packages/core/src/config/plugin/agent.ts:23] [E: packages/core/src/config/plugin/agent.ts:200]。

扫描使用 `FSUtil.scan` 并启用 `dot: true`、`symlink: true` 与 `FSUtil.ignoreGlobs` 忽略规则，按路径字典序稳定合并 [E: packages/core/src/config/plugin/agent.ts:138]。Agent ID 优先取 frontmatter 的 `name` 字段；缺失时取相对目录路径并剥离源目录前缀与 `.md` 后缀 [E: packages/core/src/config/plugin/agent.ts:156]。

### Frontmatter 容错与 V1/V2 判别

`ConfigMarkdown.parse` 传入空选项对象 `{}` 以绕过 `gray-matter` 全局缓存毒化 bug（`jonschlinkert/gray-matter#166`），失败时调用 `sanitize()` 将含未加引号冒号或尾随内容的标量改写为 YAML block scalar 后重试 [E: packages/core/src/config/markdown.ts:10] [E: packages/core/src/config/markdown.ts:41]。

判别规则如下 [E: packages/core/src/config/plugin/agent.ts:33] [E: packages/core/src/config/plugin/agent.ts:165]：

- 合法原生键集合 `agentKeys` = `["name", "variant", ...Object.keys(ConfigAgent.Info.fields)]`。
- V2 专属键 `nativeKeys` = `["permissions", "request", "system"]`。
- 当出现 `agentKeys` 之外的字段且**不含任何** `nativeKeys` 时，视为 V1 legacy 文件：将 `disabled` 复制到 `disable`，通过 `ConfigAgentV1.Info` 解码后再调用 `ConfigMigrateV1.migrateAgent` 转换（markdown 正文写入 `prompt`） [E: packages/core/src/config/plugin/agent.ts:171] [E: packages/core/src/config/plugin/agent.ts:176]。
- 否则视为 V2 原生文件：若有独立 `variant` 且 `model` 为不含 `#` 的字符串，先用 `ConfigMarkdown.joinLegacyVariant` 拼接为 `model#variant`，再将正文作为 `system` 经 `ConfigAgent.Info` 解码 [E: packages/core/src/config/markdown.ts:32] [E: packages/core/src/config/plugin/agent.ts:182]。
- 即使在 V2 原生文件中，也会对 `permissions` 里的 `action` 调用 `ConfigMigrateV1.renamedTool`（把旧名 `experimental_image_generate`/`experimental_video_generate` 映射为新名） [E: packages/core/src/config/plugin/agent.ts:197]。

## 合并顺序与路径展开

`ctx.agent.transform` 在 `opencode.agent`、`opencode.plan` 等内置插件之后（`post` 阶段）执行 [E: packages/core/src/config/plugin/agent.ts:64]：

1. 将所有文档的顶层 `permissions` 按文档优先级扁平拼接并展开路径，通过 `editor.default` 应用最新 `default_agent` [E: packages/core/src/config/plugin/agent.ts:65] [E: packages/core/src/config/plugin/agent.ts:69]。
2. 先把顶层 `permissions` 追加到所有已存在 Agent [E: packages/core/src/config/plugin/agent.ts:71]。
3. 按文档顺序遍历 `document.info.agents`：新建的 Agent 同样先追加顶层 `permissions`；`request.headers` 与 `request.body` 执行 `Object.assign` 浅合并；`permissions` 追加在末尾 [E: packages/core/src/config/plugin/agent.ts:77] [E: packages/core/src/config/plugin/agent.ts:90]。
4. **延迟移除**：`disabled` 状态记入 `disabled` Map，所有层合并完毕后再统一调用 `editor.remove(agentID)`，确保后层设置 `disabled: false` 时仍保留前层合并的字段 [E: packages/core/src/config/plugin/agent.ts:107]。

### `expandPermissions` 只展开路径型 action

`expandPermissions` 只对 `Permission.pathActions`（`external_directory`、`read`、`edit`）把 `~`、`~/...`、`$HOME`、`$HOME/...` 展开为 `global.home` [E: packages/core/src/config/plugin/agent.ts:114] [E: packages/core/src/permission/policy.ts:10]。`shell` 等原始命令文本不会被改写，避免破坏含 `$HOME` 变量的 shell 模式匹配 [E: packages/core/src/config/plugin/agent.ts:114]。

## 关于 `packages/core/src/generate.ts`

`packages/core/src/generate.ts` 定义的是 `@opencode/Generate` 服务，提供无状态的 `text`、`image`、`decisions`、`transcription`、`speech` 及异步 `video`（`start`/`status`/`result`/`cancel`）接口，并与 Code Mode 的 `llm()` 共用 `Generate.text` 辅助函数 [E: packages/core/src/generate.ts:147] [E: packages/core/src/generate.ts:158] [E: packages/core/src/generate.ts:191]。它不参与 Agent 配置解析或生成；Agent 的默认创建/配置均由 `Agent.Service` 与 `opencode.config.agent` 负责。

## Sources

- `packages/core/src/agent.ts`
- `packages/core/src/config/plugin/agent.ts`
- `packages/core/src/config/markdown.ts`
- `packages/schema/src/config/agent.ts`
- `packages/schema/src/agent.ts`
- `packages/core/src/permission/policy.ts`
- `packages/core/src/generate.ts`

## 相关

- [agent.builtins](./builtins.md) — 7 个内置 Agent 及其默认权限
- [config.v2-schema](../config/v2-schema.md) — `agents`、`default_agent`、`permissions` 在 2.x 配置树中的位置
- [config.v1-core](../config/v1-core.md) — V1 `ConfigAgentV1.Info` legacy schema
- [config.migration](../config/migration.md) — `ConfigMigrateV1.migrateAgent` 与工具名映射
- [execution.permissions-v2](../../subsystems/execution/permissions-v2.md) — `pathActions` 与规则求值
- [persistence.config-loading](../../subsystems/persistence/config-loading.md) — 配置源发现顺序与文件观察
