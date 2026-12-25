---
id: subsys.coding-agent.system-prompt
title: 系统提示构建(coding-agent)
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/system-prompt.ts
  - packages/coding-agent/src/core/skills.ts
  - packages/coding-agent/src/core/prompt-templates.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/extensions/runner.ts
symbols:
  - buildSystemPrompt
  - buildSystemPromptSections
  - BuildSystemPromptOptions
  - SystemPromptModel
  - normalizeBuildSystemPromptOptions
  - diffSystemPromptSections
related:
  - subsys.coding-agent.agent-session
  - surface.skills.system
  - surface.prompt-templates.system
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.coding-agent.system-prompt` 描述 `pi-coding-agent` 产品层如何把默认 coding assistant 文案、tool snippets、prompt guidelines、project context、skills、当前 `model` 身份和 `cwd` 拼成 structured system prompt sections。实现只在 coding-agent;`packages/agent/src/harness/system-prompt.ts` 已删除。

## 能回答的问题

- `buildSystemPromptSections(input)` 默认会把哪些 named section 放进 system prompt?
- `hiddenTools` 如何影响 `tools`、`rules` 和 `skills` section?
- 为什么系统提示里新增了 `model` section, 且它如何跟随模型切换?
- `--system-prompt` / `customPrompt` 或 `forceSystemPrompt` 是否完全绕过 project context、skills 和 cwd?
- prompt templates 和 system prompt builder 的关系是什么?
- extension 的 `before_agent_start` 如何用 `forceSystemPrompt` 临时覆盖本 turn 的 request prompt?

## 职责边界

`packages/coding-agent/src/core/system-prompt.ts` 是 `pi-coding-agent` 的 system prompt builder: 它定义 `BuildSystemPromptOptions`、`SystemPromptModel`, 并导出 `normalizeBuildSystemPromptOptions`、`buildSystemPromptSections`、`buildSystemPromptState`、`buildSystemPrompt` 和 `diffSystemPromptSections` [E: packages/coding-agent/src/core/system-prompt.ts:9] [E: packages/coding-agent/src/core/system-prompt.ts:45] [E: packages/coding-agent/src/core/system-prompt.ts:72] [E: packages/coding-agent/src/core/system-prompt.ts:146] [E: packages/coding-agent/src/core/system-prompt.ts:219] [E: packages/coding-agent/src/core/system-prompt.ts:228] [E: packages/coding-agent/src/core/system-prompt.ts:237]。

`buildSystemPrompt` 接收的输入包含 `customPrompt`、`forceSystemPrompt`、`selectedTools`、`hiddenTools`、`toolSnippets`、`toolGuidelines`、`promptGuidelines`、`appendSystemPrompt`、`sections`、`model`、`cwd`、`contextFiles`、`skills`, 只消费已经准备好的资源, 不负责从磁盘加载 context files、skills 或 prompts [E: packages/coding-agent/src/core/system-prompt.ts:9] [E: packages/coding-agent/src/core/system-prompt.ts:20] [E: packages/coding-agent/src/core/system-prompt.ts:35] [E: packages/coding-agent/src/core/system-prompt.ts:41] [I]。

默认输出是 named sections: `preamble` 是 untagged 文本, 其它 key 会被包成同名 XML tag, 随后成为 transcript `SystemMessage.sections` [E: packages/coding-agent/src/core/system-prompt.ts:68] [E: packages/coding-agent/src/core/system-prompt.ts:208] [E: packages/coding-agent/src/core/system-prompt.ts:210]。`buildSystemPrompt()` 把 `buildSystemPromptState()` 交给 `getSystemMessageText()`, 因此渲染文本与 transcript replay 一致 [E: packages/coding-agent/src/core/system-prompt.ts:228] [E: packages/coding-agent/src/core/system-prompt.ts:229]。

`packages/coding-agent/src/core/prompt-templates.ts` 处理的是用户输入里的 `/template args` 展开, 不是 system prompt 构造; `parseCommandArgs()` 现保留引号内空串并支持反斜杠转义引号及未闭合引号回退为字面文本 [E: packages/coding-agent/src/core/prompt-templates.ts:25] [E: packages/coding-agent/src/core/prompt-templates.ts:38] [E: packages/coding-agent/src/core/prompt-templates.ts:47] [E: packages/coding-agent/src/core/prompt-templates.ts:63]。`AgentSession._preparePrompt()` 在进入 `before_agent_start` 之前调用 `expandPromptTemplate()` [E: packages/coding-agent/src/core/agent-session.ts:2338] [E: packages/coding-agent/src/core/agent-session.ts:2099]。

## 输入来源与 BuildSystemPromptOptions

`AgentSession._rebuildSystemPrompt(toolNames)` 汇总 registry 内合法工具的 `toolSnippets`(不在此处手动剔除 hidden, 而改由 `hiddenTools` 传入 builder)、tool prompt guidelines、resource loader 中的 custom prompt、append prompt、skills、context files 和当前 `_promptModel()`, 写入 `_baseSystemPromptOptions` [E: packages/coding-agent/src/core/agent-session.ts:1876] [E: packages/coding-agent/src/core/agent-session.ts:1893] [E: packages/coding-agent/src/core/agent-session.ts:1896] [E: packages/coding-agent/src/core/agent-session.ts:1897]。

`AgentSession.systemPrompt` getter 与 `_currentBaseSystemPromptOptions()` 在读取时总是把 `model` 刷新为 `this.agent.state.model`, 因为切换模型不会重建 `_baseSystemPromptOptions` [E: packages/coding-agent/src/core/agent-session.ts:1610] [E: packages/coding-agent/src/core/agent-session.ts:1617] [E: packages/coding-agent/src/core/agent-session.ts:1627]。`_preparePromptAndToolLoadout()` 同样更新 `options.hiddenTools` 和 `options.model`, 再用 `diffSystemPromptSections()` 生成 `SystemMessage.sections` patch [E: packages/coding-agent/src/core/agent-session.ts:1919] [E: packages/coding-agent/src/core/agent-session.ts:1921] [E: packages/coding-agent/src/core/agent-session.ts:1922]。

`setActiveToolsByName(toolNames)` 修改 active tools 后会重建 base system prompt, 因此模型看到的 tools section 与 active tools 同步到下一次 agent turn [E: packages/coding-agent/src/core/agent-session.ts:1678] [E: packages/coding-agent/src/core/agent-session.ts:1694]。

## 默认 system prompt sections

没有 `customPrompt` 时, `buildSystemPromptSections` 先计算 `declaredTools = selectedTools.filter((name) => !hiddenTools.includes(name))`, 将 `preamble` 设为 `"You are a coding assistant running inside pi, a coding agent harness. Help users inspect files, run commands, and modify code."` [E: packages/coding-agent/src/core/system-prompt.ts:169] [E: packages/coding-agent/src/core/system-prompt.ts:174] [E: packages/coding-agent/src/core/system-prompt.ts:175]。

`tools` section 基于 `declaredTools` 与 `toolSnippets` 生成(没有可见工具时为 `(none)`), 末尾附 `"Additional tools may be available."`; `rules` section 同样基于 `declaredTools`, 因此被 `prepareLoadout` 隐藏声明的工具不会出现在工具列表或规则里 [E: packages/coding-agent/src/core/system-prompt.ts:176] [E: packages/coding-agent/src/core/system-prompt.ts:179] [E: packages/coding-agent/src/core/system-prompt.ts:180]。默认 `docs` section 列出 `getReadmePath()`、`getDocsPath()`、`getExamplesPath()` 以及 extensions/themes/skills/prompt templates/TUI/MCP/codemode 等文档路径 [E: packages/coding-agent/src/core/system-prompt.ts:6] [E: packages/coding-agent/src/core/system-prompt.ts:181]。

## Custom prompt、append prompt 与 force prompt

传入 `customPrompt` 时, builder 不写入默认 `tools` / `rules` / `docs`, 而是把 `customPrompt` 作为 `preamble` [E: packages/coding-agent/src/core/system-prompt.ts:171] [E: packages/coding-agent/src/core/system-prompt.ts:172]。`appendSystemPrompt` 被写成 `addendum` section, 两条路径都会拼接 [E: packages/coding-agent/src/core/system-prompt.ts:190]。

`forceSystemPrompt` 走另一条路径: `buildSystemPromptState()` 若看到它, 就返回 `{ content: forceSystemPrompt }` 且没有 sections [E: packages/coding-agent/src/core/system-prompt.ts:219] [E: packages/coding-agent/src/core/system-prompt.ts:223] [I]。这是 extension `before_agent_start` 用来覆盖本次请求头部的 opaque replacement [E: packages/coding-agent/src/core/extensions/runner.ts:1440] [I]。

## Project context、skills、model 与 cwd

每个目录只加载一个 context 文件: `loadContextFileFromDir()` 按 `AGENTS.override.md`、`AGENTS.md`、`AGENTS.MD`、`CLAUDE.md`、`CLAUDE.MD` 顺序取第一个; `project_context` section 把每个文件包在 `<project_instructions path="...">...</project_instructions>` 中 [E: packages/coding-agent/src/core/system-prompt.ts:92] [E: packages/coding-agent/src/core/system-prompt.ts:96] [E: packages/coding-agent/src/core/system-prompt.ts:191]。

`skills` section 的 read/bash 门控区分直接声明与间接可达: 先在 `declaredTools` 里找 `"read"` 或 `"bash"`; 若二者都被隐藏但仍存在于 `selectedTools`(例如可经 codemode 调用), 则 `skillFileReadTool` 取 `"indirect"` [E: packages/coding-agent/src/core/system-prompt.ts:193] [E: packages/coding-agent/src/core/system-prompt.ts:194] [E: packages/coding-agent/src/core/system-prompt.ts:196]。`formatSkillsForPrompt(skills, fileReadTool)` 支持 `"read" | "bash" | "indirect"`, 在 `"indirect"` 分支输出 `"Load a skill's file when the task matches its description."` 而不明指具体工具名 [E: packages/coding-agent/src/core/skills.ts:364] [E: packages/coding-agent/src/core/skills.ts:373] [E: packages/coding-agent/src/core/skills.ts:375] [E: packages/coding-agent/src/core/skills.ts:377]。

若传入 `model`, builder 会写入 `model` section (`renderModel`: `You are powered by the model <name> (id: <id>, provider: <provider>).`, 若 `name === id` 则省略 `id`) [E: packages/coding-agent/src/core/system-prompt.ts:140] [E: packages/coding-agent/src/core/system-prompt.ts:141] [E: packages/coding-agent/src/core/system-prompt.ts:202]。末尾追加 `cwd` section(反斜杠替换为 `/`), 再追加通过 `sections` 注入的自定义 XML-wrapped section(名称须匹配 `^[a-z][a-z0-9_-]*$` 且不能为 `preamble`) [E: packages/coding-agent/src/core/system-prompt.ts:70] [E: packages/coding-agent/src/core/system-prompt.ts:203] [E: packages/coding-agent/src/core/system-prompt.ts:204]。

## Per-turn extension override

`AgentSession._prepareRun()` 在组装 starting messages 后把 `trigger` 和 `_currentBaseSystemPromptOptions()` 传给 `emitBeforeAgentStart()` [E: packages/coding-agent/src/core/agent-session.ts:2099]。`emitBeforeAgentStart()` 链式执行 handler; 若某个 handler 返回 `systemPrompt`, 就在 `currentOptions` 上设置 `forceSystemPrompt` [E: packages/coding-agent/src/core/extensions/runner.ts:1440] [E: packages/coding-agent/src/core/extensions/runner.ts:1445] [E: packages/coding-agent/src/core/extensions/runner.ts:1462]。

`AgentSession` 把 hook 结果存入 `_runSystemPromptOptions`, 用 `_preparePromptAndToolLoadout(result.systemPromptOptions)` 生成 transcript 的 structured section patch; forced text 不落盘, 而是由 `_installAgentForcedPromptProjection()` 在 `transformContext` 中投影到本次请求的 leading `SystemMessage` [E: packages/coding-agent/src/core/agent-session.ts:2137] [E: packages/coding-agent/src/core/agent-session.ts:2138] [E: packages/coding-agent/src/core/agent-session.ts:1964] [E: packages/coding-agent/src/core/agent-session.ts:1968] [E: packages/coding-agent/src/core/agent-session.ts:1977]。

## 跨包边界

[subsys.coding-agent.agent-session](./agent-session.md) 决定 active tools、hidden declarations、当前模型、资源加载结果和 `before_agent_start` 如何进入 system prompt state, 并把 section diff 写入 transcript system message [E: packages/coding-agent/src/core/agent-session.ts:1896] [E: packages/coding-agent/src/core/agent-session.ts:1922] [E: packages/coding-agent/src/core/agent-session.ts:2137]。

[surface.skills.system](../../surface/skills/system.md) 覆盖 `formatSkillsForPrompt()` 与 `/skill:name`; 本节点只说明 skills section 的门控与装配 [E: packages/coding-agent/src/core/system-prompt.ts:7] [E: packages/coding-agent/src/core/system-prompt.ts:198]。

## Gotcha

- `customPrompt` 替换默认 `preamble` / `tools` / `rules` / `docs`, 但 `addendum`、`project_context`、`skills`、`model` 和 `cwd` 仍会追加 [E: packages/coding-agent/src/core/system-prompt.ts:171] [E: packages/coding-agent/src/core/system-prompt.ts:190] [E: packages/coding-agent/src/core/system-prompt.ts:191] [E: packages/coding-agent/src/core/system-prompt.ts:202] [E: packages/coding-agent/src/core/system-prompt.ts:203]。
- `hiddenTools` 只从 `tools` 和 `rules` 移除对应声明, 不会阻止 `skills` section 注入(只要 `read` 或 `bash` 仍在 `selectedTools` 中, 会降级为 `"indirect"` 提示) [E: packages/coding-agent/src/core/system-prompt.ts:169] [E: packages/coding-agent/src/core/system-prompt.ts:196]。
- `forceSystemPrompt` 只影响本次请求的 leading system prompt 投影, structured sections 仍会 diff 并持久化 [E: packages/coding-agent/src/core/agent-session.ts:1968] [E: packages/coding-agent/src/core/agent-session.ts:2137]。
- `skills.ts` 中 `loadSkillFromFile()` 对 `name` 和 `description` 执行 `copyString()` 强制平坦拷贝, 避免 V8 字符串切片长期持有整份 `SKILL.md` (`#12649`) [E: packages/coding-agent/src/core/skills.ts:336] [E: packages/coding-agent/src/core/skills.ts:349]。

## Sources

- packages/coding-agent/src/core/system-prompt.ts
- packages/coding-agent/src/core/skills.ts
- packages/coding-agent/src/core/prompt-templates.ts
- packages/coding-agent/src/core/resource-loader.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/extensions/runner.ts

## 相关

- [subsys.coding-agent.agent-session](./agent-session.md) - coding-agent 产品会话核心; 负责把 active tools、loaded resources 和 extension hooks 接到 system prompt state。
- [surface.skills.system](../../surface/skills/system.md) - skill discovery 与 `formatSkillsForPrompt()`; 本节点只说明 skills section 的装配时机。
- [surface.prompt-templates.system](../../surface/prompts/system.md) - `/template` 展开的是 user prompt, 不是 system prompt append source。
