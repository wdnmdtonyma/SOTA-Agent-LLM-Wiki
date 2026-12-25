---
id: tool.skill
title: Skill 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/skill.ts
  - packages/core/src/skill.ts
symbols: [SkillTool]
related: [subsys.tools.v2, tool.read, integrations.skills, execution.permissions-v2, ref.tool-catalog, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `skill` 是 OpenCode 2.x 的技能按需加载工具，同时支持磁盘目录技能与 `skill://<id>/` 虚拟技能（含 MCP 来源版本化审批），返回 `<skill_content>` 指令块与采样文件清单。

## 能回答的问题

- `skill` 工具如何解析本地技能、延迟加载技能以及外部 resolver 提供的技能？
- MCP 来源的技能在权限断言（`save` 模式）和指令正文上有何特殊处理？
- `Skill.prepare` 如何区分磁盘技能与虚拟技能并采样 `<skill_files>`？
- 虚拟技能中的附属文件随后如何通过 `read` 工具按需读取？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `skill`（无 `namespace`） `[E: packages/core/src/tool/plugin/skill.ts:10]` |
| Plugin ID | `opencode.tool.skill`（导出 `SkillTool.Plugin`，在 `packages/core/src/plugin/internal.ts:265` 装配） `[E: packages/core/src/tool/plugin/skill.ts:32]` |
| `codemode` 选项 | `{ codemode: false }` `[E: packages/core/src/tool/plugin/skill.ts:41]` |
| `options.permission` | 未显式设置，默认复用有效工具名 `skill` |
| 复用导出 | `toModelOutput = Skill.toModelOutput` `[E: packages/core/src/tool/plugin/skill.ts:26]` |

## 2. 用途定位

`SkillTool` 让模型在任务匹配某项可用技能描述（或用户显式提及）时，按需把该技能的 `SKILL.md` 正文及附属文件列表载入对话上下文，避免启动阶段就把所有技能全文塞进系统提示。磁盘与虚拟资源的统一管理由 `Skill.Service` 负责，虚拟附属文件可后续交由 [Read 工具](./read.md) 以 `skill://<id>/<file>` URI 按需读取。

## 3. 输入 Schema 表

`SkillTool.Input` `[E: packages/core/src/tool/plugin/skill.ts:12]`：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `id` | `Skill.ID` | 是 | — | 须匹配已注册技能或外部 resolver 可解析的 ID | 目标技能 ID |

## 4. 输出 Schema 与限制

- `Output`: `{ directory: string, content: string }` `[E: packages/core/src/tool/plugin/skill.ts:16]`。
  - `directory`：磁盘技能为 `path.dirname(skill.path)`，虚拟技能为 `skill://<id>` `[E: packages/core/src/skill.ts:154]`。
  - `content`：由 `Skill.toModelOutput` 生成的 XML 包裹文本，包含 `<skill_content name="...">`、正文、Base directory 说明及 `<skill_files>` 列表 `[E: packages/core/src/skill.ts:128]`。
- `metadata`: `{ name: skill.name, directory }`。
- 文件采样限制：无论是磁盘技能（`fs.scan("**/*", ...)` 忽略 `FSUtil.ignoreGlobs` 与 `SKILL.md`）还是虚拟技能（过滤 `SKILL.md`），`<skill_files>` 均按字典序**最多采样 10 个文件** `[E: packages/core/src/skill.ts:158]`。

## 5. 权限

执行时调用 `permission.assert({ action: "skill", ...(yield* skills.approval(skill.id)), ...Permission.invocation(context) })` `[E: packages/core/src/tool/plugin/skill.ts:53]`。`skills.approval(id)` 按技能来源区分 `[E: packages/core/src/skill.ts:331]`：

- **本地/无 origin 技能**：`resources: [id]`，`save: [id]`。
- **MCP 来源技能**：`versioned = "${id}@${origin.version}"`，`resources: [id, versioned]`，`save: [versioned]`。因此永久批准只锁定到当前版本，MCP 服务端更新技能版本后需要重新确认。

## 6. `execute()` 走读

1. 调用 `skills.resolve(input.id)`：先查内存 `entries`，未命中再依次询问插件注册的 `resolvers`；若返回 `undefined` 则抛 `ToolFailure("Unable to load skill <id>")` `[E: packages/core/src/skill.ts:321]`。
2. 断言 `skill` 权限（经 `skills.approval(skill.id)` 计算版本化资源）。
3. 调用 `skills.instructions(skill.id)` 读取正文；若技能带 MCP `origin`，自动在正文前加上 `"This skill comes from MCP server \"<server>\", not from this machine.\n\n"` 提示 `[E: packages/core/src/skill.ts:337]`。
4. 调用 `Skill.prepare(fs, { ...skill, content }, yield* skills.files(skill.id))` 收集基目录和最多 10 个采样文件并渲染 `<skill_content>`。
5. 返回 `{ output: { directory, content }, content, metadata: { name: skill.name, directory } }`；除缺陷（如权限拒绝）外的错误统一包成 `ToolFailure("Unable to load skill <id>")`。

## 7. 设计动机、边界与细节

- **版本化 MCP 审批**：把 `save` 绑定到 `${id}@${origin.version}` 既保留了按 `id` 规则通配/拒绝的能力，又避免外部 MCP 服务器静默篡改已放行技能内容。
- **惰性正文与虚拟资源分离**：`SkillTool` 只返回最多 10 个采样文件路径和主说明；真正读取虚拟技能中的大型参考文档时，由 `ReadTool` 的 `skill://` 分支单文件按需拉取字节。

## Sources

- `packages/core/src/tool/plugin/skill.ts`
- `packages/core/src/skill.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Read 工具](./read.md)
- [Skills 子系统](../../subsystems/integrations/skills.md)
- [权限系统 V2](../../subsystems/execution/permissions-v2.md)
- [工具清单](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
