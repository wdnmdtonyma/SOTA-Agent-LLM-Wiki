---
id: subsys.tools.input-repair-policy
title: 工具输入修复、模型策略与错误边界
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/plugin/tool-input-repair.ts
  - packages/core/src/tool/model-policy.ts
  - packages/core/src/session/model-request.ts
  - packages/core/src/session/runner/step.ts
  - packages/core/src/session/to-session-error.ts
  - packages/core/src/tool/runtime.ts
  - packages/core/src/permission.ts
symbols:
  - ToolInputRepairPlugin.Plugin
  - modelTools
  - ModelTools
  - SessionModelRequest.Service
  - SessionModelRequest.ExecuteError
  - SessionModelRequest.InteractionError
  - ToolFailureWithNote
  - toSessionError
  - settleError
  - Permission.BlockedError
  - Permission.CorrectedError
  - Permission.DeclinedError
  - Permission.CancelledError
related:
  - subsys.tools.v2
  - subsys.tools.codemode
  - execution.permissions-v2
  - session-v2.usage-stats-errors
  - plugin-api.v2-hooks
  - spine.trace-tool-call
  - tool.apply-patch
  - tool.edit
  - tool.write
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 工具调用在到达叶子执行器前依次经过 `ToolInputRepairPlugin` 的确定性参数修复与别名重定向、`modelTools` 的模型级隐藏/直调裁剪，并在返回时由 `settleError`、`SessionModelRequest.executeTool` 与 `SessionStep.attempt` 严格区分可恢复工具错误（`Permission.BlockedError` / `Permission.CorrectedError`）与终止步骤的交互 defect（`Permission.DeclinedError` / `Permission.CancelledError` / `QuestionTool.CancelledError`）。

## 能回答的问题

- `ToolInputRepairPlugin` 会对哪些输入形状做 schema 驱动的修复，又会在何时插入 `<tool-repair>` 提示？
- 哪些工具别名（如 `bash` → `shell`）和参数重命名（如 `cwd` → `workdir`）会被自动修正？
- `modelTools` 如何按模型决定 `patch` vs `edit`/`write`、`glob`/`grep` 与 `websearch` 的可见性？
- `Permission.BlockedError` 与 `Permission.CorrectedError` 即使被叶子包进 `Tool.Error`，为何仍能把原始原因透传给模型？
- 用户拒绝权限（`Permission.DeclinedError`）或关闭提问弹窗（`QuestionTool.CancelledError`）为何作为 defect 穿透叶子并在 `SessionModelRequest.executeTool` 浮出？

## 1. 输入修复插件（`ToolInputRepairPlugin`）

`ToolInputRepairPlugin.Plugin`（ID `opencode.tool.input.repair`）在 `PluginInternal` 的 `pre` 队列最前加载，注册 `tool.execute.before` 与 `tool.execute.after` 钩子 [E: packages/core/src/plugin/tool-input-repair.ts:31] [E: packages/core/src/plugin/internal.ts:224]。

### 别名与参数修正

1. 跳过顶层 `execute`（其 `{ code }` 参数极简，内部工具调用会独立进入修复钩子）[E: packages/core/src/plugin/tool-input-repair.ts:45]。
2. **跨 harness 别名**：仅当注册表中不存在同名工具时，把 `"bash"` 与 `"Bash"` 重定向到 `"shell"`，并修改 `event.tool` [E: packages/core/src/plugin/tool-input-repair.ts:26-28] [E: packages/core/src/plugin/tool-input-repair.ts:46-55]。
3. **`shell` 的 `cwd` → `workdir`**：若调用 `shell` 时携带 `cwd` 且没有 `workdir`，先将 `cwd` 重命名为 `workdir`，避免后续 closed-object 修复直接把 `cwd` 当多余键删掉 [E: packages/core/src/plugin/tool-input-repair.ts:57] [E: packages/core/src/plugin/tool-input-repair.ts:224-225]。
4. **Schema 驱动递归修复（上限 `maxDepth = 6`）**：仅当 `definition(tool, event.codemode).inputSchema.type === "object"` 且结构无歧义时执行 [E: packages/core/src/plugin/tool-input-repair.ts:23] [E: packages/core/src/plugin/tool-input-repair.ts:56-58]：
   - 预编译的节点事实缓存在 `WeakMap<JsonSchema, Node>` 中，避免重复解析 [E: packages/core/src/plugin/tool-input-repair.ts:126] [E: packages/core/src/plugin/tool-input-repair.ts:130]。
   - **字符串化 JSON**：根对象、嵌套对象或数组若是 JSON 字符串，先用 `Schema.fromJsonString(Schema.Unknown)` 解析 [E: packages/core/src/plugin/tool-input-repair.ts:22] [E: packages/core/src/plugin/tool-input-repair.ts:162] [E: packages/core/src/plugin/tool-input-repair.ts:193]。
   - **闭合对象丢多余键**：当 `additionalProperties === false`、无 `patternProperties` 且无 `allOf`/`anyOf`/`oneOf`，同时所有 `required` 键已齐备时，剔除未声明的多余键 [E: packages/core/src/plugin/tool-input-repair.ts:166-174] [E: packages/core/src/plugin/tool-input-repair.ts:294-298]。
   - **丢弃可选 `null` 与空对象 `{}`**：仅对非必填、裸单一类型（无 `anyOf`/`oneOf`/`allOf`/`enum`/`const`/`$ref`/`nullable`）属性丢弃 `null`；非 `object` 类型还丢弃 `{}` [E: packages/core/src/plugin/tool-input-repair.ts:286-292]。
   - **标量字符串强制**：`number`/`integer` 将非空有限（安全整数）数字字符串转为数值；`boolean` 将 `"true"`/`"false"` 转为布尔值 [E: packages/core/src/plugin/tool-input-repair.ts:145-150]。
   - **可空类型与联合**：对 `type: [T, "null"]` 或仅含一个非 `null` 分支的 `anyOf`/`oneOf` 向下递归修复 [E: packages/core/src/plugin/tool-input-repair.ts:138-144] [E: packages/core/src/plugin/tool-input-repair.ts:253-267]。
   - **单值包裹数组与元组**：元素位置按 `prefixItems`/`items`/`additionalItems` 递归；非数组值在满足 `items` 类型时包为单元素数组 [E: packages/core/src/plugin/tool-input-repair.ts:196-219]。
   - **本地 `$ref`**：支持 `#/$defs/<name>` 与 `#/definitions/<name>` 并反转 JSON Pointer 转义（`~1`/`~0`）[E: packages/core/src/plugin/tool-input-repair.ts:239-250]。
5. **`<tool-repair>` 反馈注记**：通过 `WeakMap<object, ...>` 以浅拷贝后的 `event.input` 为键记录重路由信息（未真正执行的调用不泄漏内存）；`execute.after` 仅在走了 Code Mode 顶层误调或触发别名时，把 `<tool-repair>` 文本**前置**在内容开头（防止被 `ToolOutput` 尾部截断抹除），失败分支则包装为 `ToolFailureWithNote` [E: packages/core/src/plugin/tool-input-repair.ts:37-40] [E: packages/core/src/plugin/tool-input-repair.ts:70-90] [E: packages/core/src/session/to-session-error.ts:47-54]。

## 2. 模型级工具策略（`modelTools`）

`packages/core/src/tool/model-policy.ts` 的 `modelTools` 按请求决定 `hidden` 与 `direct` 集合，随后传入 `Tool.Service.snapshot(policy, { tools })` [E: packages/core/src/tool/model-policy.ts:10-25] [E: packages/core/src/tool/AGENTS.md:65]：

| 条件 | 放入 `hidden` 的工具 | 动机 |
|---|---|---|
| `!input.websearch` | `websearch` | 当前配置/环境未启用网络搜索 [E: packages/core/src/tool/model-policy.ts:16] |
| `input.fullCodeMode` | `glob`、`grep` | Full Code Mode 下脚本直接走 `shell` 检索，隐藏独立工具降噪 [E: packages/core/src/tool/model-policy.ts:3] [E: packages/core/src/tool/model-policy.ts:18] |
| `usesPatch(input.model)` 为真 | `edit`、`write` | GPT-5+（匹配 `gpt-` 且非 `oss`/`gpt-4`）走 `patch` [E: packages/core/src/tool/model-policy.ts:21-22] [E: packages/core/src/tool/model-policy.ts:28-36] |
| `usesPatch(input.model)` 为假 | `patch` | 其余模型走 `edit` + `write` [E: packages/core/src/tool/model-policy.ts:21-22] |

- 当前版本 `direct` 恒返回空集合 `new Set<string>()`（是否进 Code Mode 完全取决于各内置注册项的 `codemode` 选项）[E: packages/core/src/tool/model-policy.ts:25]。
- `usesPatch` 同时检查 `id` 与 `modelID`：要求两者之一包含 `"gpt-"`，且两者均不含 `"oss"` 与 `"gpt-4"` [E: packages/core/src/tool/model-policy.ts:28-38]。

## 3. 错误与 Defect 边界

OpenCode 2.x 通过 typed error channel 与 defect 通道把“模型可自愈的工具失败”与“终止步骤的交互/中断”彻底分离：

| 错误类型 | 产生位置 | 传播通道 | 边界转换 | 最终行为 |
|---|---|---|---|---|
| `Permission.BlockedError` | `Permission.assert` / `assertNotDenied`（策略拒绝）[E: packages/core/src/permission.ts:104-111] | Typed error（可被叶子包进 `Tool.Error.error`） | `settleError` 递归解包 `findSettlement`，以原始 `error.message` 覆盖叶子通用消息 [E: packages/core/src/tool/runtime.ts:100-127] | `toSessionError` 映射为 `{ type: "permission.rejected", message }`，作为工具错误回传模型自修正 [E: packages/core/src/session/to-session-error.ts:90] |
| `Permission.CorrectedError` | 用户在权限弹窗中带反馈拒绝 [E: packages/core/src/permission.ts:96-100] | Typed error（可被叶子包进 `Tool.Error.error`） | `settleError` 提取原始 `error.feedback` [E: packages/core/src/tool/runtime.ts:117-127] | `toSessionError` 映射为 `{ type: "permission.rejected", message: feedback }`，回传给模型 [E: packages/core/src/session/to-session-error.ts:91] |
| `Tool.Error` / `ToolFailure` | 叶子工具预期错误或 schema 校验失败 | Typed error | 若内含机器故障（`Machine.NotSent` / `Unknown` / `ProcessLost` 等），`toSessionError` 提取机器错误消息；否则递归解包 `cause.error` 并保留非空回退文本 [E: packages/core/src/session/to-session-error.ts:92-100] | `type: "tool.execution"`，经 `ToolOutput.truncateText` 截断后回传模型 [E: packages/core/src/session/runner/step.ts:169-172] |
| `Permission.DeclinedError` | 用户直接拒绝权限请求 [E: packages/core/src/permission.ts:88] | **Defect**（穿透叶子 `mapError`）[E: packages/core/src/tool/AGENTS.md:30] | `SessionModelRequest.executeTool` 的 `catchCauseFilter` 从 die reason（或 Promise 插件重抛的 `Tool.Error.error`）捕回并提升为 typed `InteractionError` [E: packages/core/src/session/model-request.ts:626-640] | `SessionStep.attempt` 标记 `user: true`，将工具记为 `aborted: "The user declined this tool call"`，停止兄弟工具并中断本轮执行 [E: packages/core/src/session/runner/step.ts:408-412] [E: packages/core/src/session/runner/step.ts:432-437] |
| `Permission.CancelledError` | Location 关闭时取消挂起权限请求 [E: packages/core/src/permission.ts:90-92] | **Defect** | 同上由 `catchCauseFilter` 捕回为 `InteractionError` [E: packages/core/src/session/model-request.ts:626-640] | `user: false`；若 Location 已关闭则交接续跑（`Outcome.Completed({ needsContinuation: true })`），否则中断 [E: packages/core/src/session/runner/step.ts:432-437] |
| `QuestionTool.CancelledError` | 用户关闭提问表单或关闭 Location | **Defect** | 同上由 `catchCauseFilter` 捕回 [E: packages/core/src/session/model-request.ts:626-640] | Location 关闭时 `user: false`，否则 `user: true` 停止会话 [E: packages/core/src/session/runner/step.ts:432-437] |
| Effect Interruption | 取消/停止信号 | Interrupt cause | 叶子**严禁**使用 `catchCause` 吞掉 [E: packages/core/src/tool/AGENTS.md:30] | 由 `SessionStep.attempt` 协同停止或终止 |

- **非预期 Foreign Typed Error 防护**：`tool/runtime.ts:execute` 在 `tool.execute` 外挂了 `Effect.mapError(settleError)`，防止插件在运行时抛出未声明的 typed error 漏过下游 `catchTag("Tool.Error")` 而令工具调用永久悬空 [E: packages/core/src/tool/runtime.ts:88-97]。
- **Promise 插件兼容**：`SessionModelRequest.executeTool` 的 `catchCauseFilter` 同时检查 `Cause.isDieReason(r)` 与 `Cause.isFailReason(r) ? r.error.error : undefined`，因此 Promise 插件即便把交互错误包进 `Tool.Error` 抛出，依然能正确触发步骤中断 [E: packages/core/src/session/model-request.ts:626-640]。

## 设计动机与 Gotcha

- **`<tool-repair>` 必须置顶**：因为 `ToolOutput.truncate` 只保证头尾各留一半且可能省略中间段，放在最前的 `<tool-repair>` 能确保模型在截断结果中仍然看到正确调用方式 [E: packages/core/src/plugin/tool-input-repair.ts:85-90]。
- **`event.input` 浅拷贝契约**：`ToolInputRepairPlugin` 用 `WeakMap` 按对象引用关联 `execute.before` 与 `execute.after`；如果后续其它 `execute.before` 钩子再次克隆并替换了 `event.input` 对象，`<tool-repair>` 提示会被静默跳过（这是安全退化，不会错配到其他调用）[E: packages/core/src/plugin/tool-input-repair.ts:59-72]。
- **`PlanPlugin` 覆写消息**：`PlanPlugin` 注册在 `execute.after`，当 `plan` agent 因 `Permission.BlockedError` 无法修改目录外文件时，将错误改为更友好的 `Cannot use <tool> to modify files outside the Plan directory: ...` [E: packages/core/src/plugin/plan.ts:39-47]。

## Sources

- `packages/core/src/plugin/tool-input-repair.ts`
- `packages/core/src/plugin/internal.ts`
- `packages/core/src/plugin/plan.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/core/src/tool/runtime.ts`
- `packages/core/src/tool/AGENTS.md`
- `packages/core/src/session/model-request.ts`
- `packages/core/src/session/runner/step.ts`
- `packages/core/src/session/to-session-error.ts`
- `packages/core/src/permission.ts`

## 相关

- [Tool 注册与执行子系统（V2）](./v2.md)
- [Code Mode 子系统](./codemode.md)
- [权限子系统（V2）](../execution/permissions-v2.md)
- [用量统计与错误映射](../session-v2/usage-stats-errors.md)
- [Plugin Hooks（V2）](../../surface/plugin-api/v2-hooks.md)
- [追踪：一次工具调用](../../spine/trace-tool-call.md)
- [Apply Patch 工具](../../surface/tools/apply-patch.md)
- [Edit 工具](../../surface/tools/edit.md)
- [Write 工具](../../surface/tools/write.md)
