---
id: prompt.system-prompts
title: 系统提示词与提示注入插件
kind: surface
tier: T1
v: v2
source:
  - packages/core/src/session/system-prompt.ts
  - packages/core/src/session/runner/prompt/system.txt
  - packages/core/src/plugin/optimize.ts
  - packages/core/src/plugin/identity.ts
  - packages/core/src/plugin/verbosity.ts
  - packages/core/src/plugin/plan.ts
  - packages/core/src/plugin/goal.ts
  - packages/core/src/plugin/home-memory.ts
  - packages/core/src/plugin/fork-notice.ts
  - packages/core/src/plugin/warming.ts
  - packages/core/src/plugin/internal.ts
  - packages/core/src/plugin/provider/claude-agent/instructions.ts
symbols: [SessionSystemPrompt.make, SessionSystemPrompt.render, OptimizePlugin.Plugins, OptimizePlugin.apply, IdentityPlugin.Plugin, VerbosityPlugin.Plugin, PlanPlugin.Plugin, GoalPlugin.Plugin, HomeMemoryPlugin.Plugin, ForkNoticePlugin.Plugin, WarmingPlugin.Plugin]
related: [agent.builtins, session-v2.context-instructions, session-v2.model-resolution, spine.v2-provider-turn, provider.claude-agent, tool.plan-goal]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的基础系统提示位于 `packages/core/src/session/runner/prompt/system.txt`，由 `SessionSystemPrompt.make(tools)` 按可用工具动态填充 `${OPENCODE_TOOL_GUIDANCE}` 占位符；随后由一组内置插件（`optimize.ts`、`identity.ts`、`verbosity.ts`、`plan.ts`、`goal.ts`、`home-memory.ts`、`fork-notice.ts`、`warming.ts`）通过会话 hook、参考源、合成消息或模型参数注入定向提示与行为约束。

## 能回答的问题

- 基础系统提示模板 `system.txt` 包含哪些段落，工具指南是如何按工具清单渲染的？
- `OptimizePlugin` 覆盖或追加系统提示时覆盖哪些模型家族，遵循什么合并模式？
- `IdentityPlugin` 与 `VerbosityPlugin` 各自注入什么内容、挂接哪些请求 hook？
- `plan`、`goal`、`home-memory`、`fork-notice` 与 `warming` 分别以什么载体（`instructions`、synthetic message、reference、background generate）注入提示？
- `claude-agent` provider 如何消费 `event.system` 数组？

## 基础模板与工具指南渲染

`packages/core/src/session/runner/prompt/system.txt` 是 16 行的默认提示模板，分为开场定位、`# Harness`（Markdown 渲染、`<system-update>`、`<background-result>` XML 边界、并行调用规则与 `${OPENCODE_TOOL_GUIDANCE}`）、`# Communication` 与 `# Working in codebases` 四段 [E: packages/core/src/session/runner/prompt/system.txt:1]。

`SessionSystemPrompt.render(prompt, tools)` 按实际可用工具名动态生成 `${OPENCODE_TOOL_GUIDANCE}` [E: packages/core/src/session/system-prompt.ts:19]：

- 含 `shell`：偏好专用工具、禁止用 `echo "====";` / `printf '---'` 拼接命令输出 [E: packages/core/src/session/system-prompt.ts:21]。
- 含 `write`：创建或整文件替换用 `write`，定点修改优先用 `edit` [E: packages/core/src/session/system-prompt.ts:27]。
- 含 `edit`：说明 `oldString`/`newString` 精确匹配、默认唯一与 `replaceAll` [E: packages/core/src/session/system-prompt.ts:32]。

在 `SessionModelRequest.baseTranscript` 中，若当前 Agent 未指定 `agent.system`，则调用 `SessionSystemPrompt.make(toolNames)` 作为 `system[0]`，并将渲染后的指令列表作为 `system[1]`（附带 `metadata.experimental.instructions`） [E: packages/core/src/session/model-request.ts:154]。启用 Code Mode 时，`replaceCodeModeParallel` 会把 `PARALLEL_TOOLS_LINE` 替换为 `CODEMODE_PARALLEL_LINE`（提示用 `Promise.allSettled` 批处理单回合脚本） [E: packages/core/src/session/model-request.ts:8] [E: packages/core/src/session/model-request.ts:471]。

## 模型家族提示词优化（`optimize.ts`）

`OptimizePlugin.Plugins` 注册了 5 个内部插件，均挂接 `context`、`compaction` 与 `generate` 三个 session hook [E: packages/core/src/plugin/optimize.ts:79] [E: packages/core/src/plugin/optimize.ts:135]。如果当前 Agent 已自定义 `agent.system`，这些插件会直接跳过，不改写用户自定义角色提示 [E: packages/core/src/plugin/optimize.ts:129]。

合并模式 `Mode` 支持 `"override"`（整段替换 `system[0]`）、`"append"`（空行后追加）和 `"after-first-line"`（插在首行之后） [E: packages/core/src/plugin/optimize.ts:21] [E: packages/core/src/plugin/optimize.ts:81]。

| 插件 ID | 模板文件（`packages/core/src/plugin/system-prompt/`） | 模式 | 匹配条件 |
|---|---|---|---|
| `opencode.prompt.openai` | `gpt-astra-6.3.txt` (67 行) / `gpt-6.2.txt` (71 行) / `gpt-astra.txt` (46 行) / `gpt.txt` (40 行) | `override` | 含 `gpt-astra-latest` 或 `gpt >= 6.3 astra` → `gpt-astra-6.3.txt`；匹配 `GPT_6_2` 列表（`gpt-6.2`/`gpt-6-2`/`gpt-62`/`gpt-latest`/`gpt-sol-latest`/`gpt-terra-latest`）→ `gpt-6.2.txt`；其余含 `gpt` 且含 `astra` → `gpt-astra.txt`；其余含 `gpt` → `gpt.txt` [E: packages/core/src/plugin/optimize.ts:19] [E: packages/core/src/plugin/optimize.ts:29] |
| `opencode.prompt.anthropic` | `anthropic.txt` (2 行) | `append` | model ID 含 `claude`，追加 `# Code comments` 稀疏注释原则 [E: packages/core/src/plugin/optimize.ts:43] [E: packages/core/src/plugin/system-prompt/anthropic.txt:1] |
| `opencode.prompt.arcee` | `trinity.txt` (98 行) | `override` | model ID 含 `trinity` [E: packages/core/src/plugin/optimize.ts:53] |
| `opencode.prompt.meta` | `meta-ember.txt` (7 行) + `meta.txt` (26 行) | `after-first-line` + `append` | 含 `muse-ember` 插入 `meta-ember.txt`；含 `muse` 追加 `meta.txt` [E: packages/core/src/plugin/optimize.ts:56] |
| `opencode.prompt.kimi` | `kimi.txt` (1 行) | `append` | 优先按 `model.family`（以 `kimi` 开头）判定；无 `family` 时才检查 `id + name` 是否含 `kimi`（避免误伤 `kimiko` 或漏掉 `k3`） [E: packages/core/src/plugin/optimize.ts:66] |

仓库内约定（`packages/core/src/plugin/system-prompt/AGENTS.md`）要求修改 `system.txt` 中的高层 harness 约束时同步更新所有 override 模板 [E: packages/core/src/plugin/system-prompt/AGENTS.md:3]。此外，`ClaudeInstructions.register` 会将 `event.system[0]` 视作 OpenCode 默认提示并用 Claude Code 自带提示替代，仅把 `event.system.slice(1)`（跳过 `core/date` 与 `core/environment`）传给 `ClaudeSystemPrompt.INSTRUCTIONS_OPTION` [E: packages/core/src/plugin/provider/claude-agent/instructions.ts:18] [E: packages/core/src/plugin/provider/claude-agent/instructions.ts:42]。

## 其他提示注入与会话调控插件

以下内置插件均在 `PluginInternal.pre` 中注册 [E: packages/core/src/plugin/internal.ts:219]：

| 插件 ID | 源码 | 注入时机与载体 | 核心内容与门控 |
|---|---|---|---|
| `opencode.prompt.identity` | `identity.ts` | `context` / `compaction` / `generate` hook，`event.system.splice(1, 0, ...)` | 在 `system[0]` 后插入 `# Your Model`（Name、Provider ID、Model ID） [E: packages/core/src/plugin/identity.ts:11] [E: packages/core/src/plugin/identity.ts:25] |
| `opencode.prompt.verbosity` | `verbosity.ts` | `context` / `compaction` / `generate` / `title` hook，修改 `event.options.textVerbosity` | 若未显式配置且模型属于直接 OpenAI/Azure、Bedrock Mantle `openai.` 或网关 `openai/` 路由的 GPT-5(.1–.6/mini/nano) / GPT-6（排除 `-chat`/`-image`），设为 `"low"` [E: packages/core/src/plugin/verbosity.ts:25] [E: packages/core/src/plugin/verbosity.ts:45] |
| `opencode.plan` | `plan.ts` | `Agent.Info.instructions` (`{ selected, unselected }`) | 选中时限定仅可在 `<home>/.opencode/plan` 写计划文件且不可改其他文件；离开时注入一次解除限制提示 [E: packages/core/src/plugin/plan.ts:13] [E: packages/core/src/plugin/plan.ts:32] |
| `opencode.goal` | `goal.ts` + `goal/*.txt` | `/goal` 命令、`experimental.idle`、`experimental.step`、`ctx.session.synthetic` / `generate` | 4 个模板：`kickoff.txt`（初始启动，包裹 `<untrusted_objective>`）、`continuation.txt`（后续回合）、`judge.txt`（idle 审查器，要求输出单行 JSON `done/continue/blocked/paused/wait`）、`reminder.txt`（压缩后若目标丢失则注入 `<system-update>` 提醒）；默认上限 `MAX_ROUNDS = 50`、`MAX_STALLS = 3`、`WAIT_LIMIT = 30m` [E: packages/core/src/plugin/goal.ts:22] [E: packages/core/src/plugin/goal.ts:173] [E: packages/core/src/plugin/goal.ts:294] |
| `opencode.home-memory` | `home-memory.ts` | `ctx.reference.transform` (`"files"`) + 每日维护 `session.prompt` | 仅在 `home_memory` flag 开启且为本地环境时生效；准备 `<data>/files/{memory,memory/projects,docs,scripts}` 与 `<config>/skills`，注册为 `files` 引用源，每小时检查一次、满 24h 将近期跨项目对话（总上限 `200_000` 字符、单会话 `40_000`、单条消息 `4_000` 截断为头 1500+尾 2500）投递给归档的 `Memory maintenance` 会话 [E: packages/core/src/plugin/home-memory.ts:17] [E: packages/core/src/plugin/home-memory.ts:74] [E: packages/core/src/plugin/home-memory.ts:106] |
| `opencode.fork-notice` | `fork-notice.ts` | `session.hook("fork")` → `ctx.session.synthetic`（`resume: false`） | 在新 fork 会话中写入 `<fork-notice>`，提醒 fork 之前的后台任务/子 Agent/定时器仍归属原会话，共享仓库改动前需检查状态 [E: packages/core/src/plugin/fork-notice.ts:7] [E: packages/core/src/plugin/fork-notice.ts:17] |
| `opencode.warming` | `warming.ts` | `context` / `compaction` / `generate` hook + 定时 `ctx.session.generate` | 按 top-level `warming` 或模型/provider `cache.warming` 定时发送保活提示（默认 `interval: "auto"` = TTL 的 90% 或 4 分钟，`duration: 30 minutes`，默认 prompt 要求仅回复 `OK`）；若 `cache.read < cache.write`（发生缓存未命中）或缓存 TTL 已覆盖整个窗口则停止保活 [E: packages/core/src/plugin/warming.ts:16] [E: packages/core/src/plugin/warming.ts:62] [E: packages/core/src/plugin/warming.ts:127] |

## Sources

- `packages/core/src/session/system-prompt.ts`
- `packages/core/src/session/runner/prompt/system.txt`
- `packages/core/src/session/model-request.ts`
- `packages/core/src/plugin/optimize.ts`
- `packages/core/src/plugin/system-prompt/AGENTS.md`
- `packages/core/src/plugin/system-prompt/anthropic.txt`
- `packages/core/src/plugin/system-prompt/kimi.txt`
- `packages/core/src/plugin/identity.ts`
- `packages/core/src/plugin/verbosity.ts`
- `packages/core/src/plugin/plan.ts`
- `packages/core/src/plugin/goal.ts`
- `packages/core/src/plugin/home-memory.ts`
- `packages/core/src/plugin/fork-notice.ts`
- `packages/core/src/plugin/warming.ts`
- `packages/core/src/plugin/internal.ts`
- `packages/core/src/plugin/provider/claude-agent/instructions.ts`

## 相关

- [agent.builtins](../agents/builtins.md) — `explore`/`title`/`summary` 专用 `system` 与 `plan` `instructions`
- [session-v2.context-instructions](../../subsystems/session-v2/context-instructions.md) — `AGENTS.md`/`CLAUDE.md` 指令发现与 `system[1]` 组装
- [session-v2.model-resolution](../../subsystems/session-v2/model-resolution.md) — 模型元数据与 `textVerbosity`/`cache.ttl` 来源
- [spine.v2-provider-turn](../../spine/v2-provider-turn.md) — `SessionModelRequest` 到 provider 调用的完整链路
- [provider.claude-agent](../providers/claude-agent.md) — `ClaudeInstructions` 的 `AGENT_OPTION`/`INSTRUCTIONS_OPTION` 传递
- [tool.plan-goal](../tools/plan-goal.md) — `/goal` 命令与状态 RPC 交互细节
