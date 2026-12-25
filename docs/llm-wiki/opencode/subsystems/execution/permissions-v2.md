---
id: execution.permissions-v2
title: 权限系统（V2）
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/permission.ts
  - packages/core/src/permission/policy.ts
  - packages/core/src/permission/saved.ts
  - packages/core/src/permission/sql.ts
  - packages/core/src/managed-policy.ts
symbols:
  - Permission.Service
  - Permission.Unattended
  - Permission.evaluate
  - Permission.site
  - Permission.isActionDenied
  - PermissionPolicy.Policy
  - PermissionPolicy.override
  - PermissionPolicy.fallback
  - PermissionPolicy.evaluateAll
  - PermissionPolicy.reachableEffects
  - PermissionSaved.Service
  - PermissionTable
  - ManagedPolicy.statements
  - ManagedPolicy.toolPolicy
  - ManagedPolicy.saveDenied
  - ManagedPolicy.integrationResource
related:
  - ref.permission-actions
  - execution.shell-v2
  - execution.file-access-mutation
  - spine.trace-tool-call
  - persistence.database
  - plugin-api.v2-hooks
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的权限子系统由 Location 级运行时服务 `Permission.Service`、纯函数组合策略代数 `PermissionPolicy`、全局 SQLite 持久化白名单 `PermissionSaved.Service`，以及组织/配置级策略门控 `ManagedPolicy` 组成；它在每一次工具调用或资源访问前按 `deny > ask > allow` 格序裁决，并在需要用户确认时挂起当前 fiber 等待回复或无人值守规则结算。

## 能回答的问题

- 一次 `Permission.assert` 从读取配置到返回、抛出拒绝错误或挂起等待用户回复经历了哪些精确层级？
- `PermissionPolicy` 中 `override` 与 `fallback` 两种组合语义有什么区别，为什么“允许始终”（`always`）不能覆盖显式 `deny`？
- `ManagedPolicy` 的 `tool.use`、`experimental.tool.auto` 和 `experimental.permission.save` 如何介入评估，以及组织策略与本地配置策略的优先级顺序是什么？
- 路径大小写敏感性、相对路径别名（`aliases`）与跨机器/沙箱前缀（`local:`、`wrk_...:`、`<machine>:`）如何影响规则匹配？
- 平行权限请求被拒绝（带或不带反馈消息）以及选择 `always` 后，等待队列中的其他挂起请求会如何联动结算？

## 职责边界

- `Permission.Service`（Location 级节点）负责实时评估、维护挂起请求表 `pending`、管理嵌套工具调用的父行映射 `parents`、发布 `Permission.Event.Asked` / `Replied` 事件，并订阅 `SessionEvent.Deleted` 清理悬空请求 [E: packages/core/src/permission.ts:206] [E: packages/core/src/permission.ts:528] [E: packages/core/src/permission.ts:581]。
- `PermissionPolicy` 是无副作用的纯策略引擎，定义 `rules` / `override` / `fallback` 三元代数、`reachableEffects` 可达性过近似分析、大小写判定和路径通配匹配 [E: packages/core/src/permission/policy.ts:96] [E: packages/core/src/permission/policy.ts:200]。
- `PermissionSaved.Service`（全局节点）只存储项目级“始终允许”记录（SQLite `permission` 表），不承载 `deny` 或 `ask` [E: packages/core/src/permission/saved.ts:51] [E: packages/core/src/permission/saved.ts:129] [E: packages/core/src/permission/sql.ts:7]。
- `ManagedPolicy` 从 `Config.Service` 的文档条目提取 `policies`，提供不可被用户允许覆盖的硬性 `deny`、强制询问的 `experimental.tool.auto`、禁存/禁回放开关 `experimental.permission.save` 以及 `integration.use` 资源格式 [E: packages/core/src/managed-policy.ts:11] [E: packages/core/src/managed-policy.ts:71] [E: packages/core/src/managed-policy.ts:104]。

## 关键文件

| 文件 | 角色 |
|---|---|
| `packages/core/src/permission.ts` | `Permission.Service` 运行时、`Unattended` 上下文引用、`site()` URL 归一化、错误类型与挂起结算 |
| `packages/core/src/permission/policy.ts` | `PermissionPolicy.Policy` 组合代数、`ignoresCase()`、`explicitActions`、`evaluateAll()` 与可达性分析 |
| `packages/core/src/permission/saved.ts` | `PermissionSaved.Service` CRUD（`list` / `add` / `update` / `remove`）及唯一键冲突映射 |
| `packages/core/src/permission/sql.ts` | Drizzle `PermissionTable`（`permission` 表），带 `(project_id, action, resource)` 唯一索引 |
| `packages/core/src/managed-policy.ts` | `statements()`、`match()`、`decision()`、`toolPolicy()`、`saveDenied()` 与 `integrationResource()` |

## 数据模型

### Policy 代数（`PermissionPolicy`）

`Policy` 是 Effect `Data.TaggedEnum`，显式区分两类语义 [E: packages/core/src/permission/policy.ts:96]：

- `rules`: 有序规则数组，采用 **last-match-wins**（`rules.findLast(...)`）匹配 [E: packages/core/src/permission/policy.ts:135]。
- `override`: 在 `base` 上叠加 `next`，`next` 命中即返回，否则回落到 `base` [E: packages/core/src/permission/policy.ts:151]。
- `fallback`: 先评估 `base`；只有当 `base` 未命中或结果为 `ask` 时，才使用 `secondary`（例如 `PermissionSaved` 保存的白名单）结算，`base` 中的 `deny` 与 `allow` 保持不变 [E: packages/core/src/permission/policy.ts:153]。

未命中任何规则时，`evaluate()` 默认返回 `{ action, resource: "*", effect: "ask" }` [E: packages/core/src/permission/policy.ts:161]。多资源请求通过 `evaluateAll()` 按 `deny > ask > allow` 格序归并 [E: packages/core/src/permission/policy.ts:166]。

对于 `explicitActions`（目前仅含 `["artifact_publish"]`），通配 `allow`（`rule.action !== action`）不会授予许可，只有具名 `allow` 规则才能放行；任意通配的 `deny` 或 `ask` 依然生效 [E: packages/core/src/permission/policy.ts:84]。

### SQLite 持久化表（`permission`）

`PermissionTable` 按项目级联删除并约束 `(project_id, action, resource)` 唯一 [E: packages/core/src/permission/sql.ts:7]：

- `id`: 主键（`PermissionSaved.ID`）。
- `project_id`: 外键引用 `ProjectTable.id`（`onDelete: "cascade"`）。
- `action`、`resource`: 文本字段，配合 `uniqueIndex("permission_project_action_resource_idx")` 去重 [E: packages/core/src/permission/sql.ts:19]。
- `Timestamps`: `time_created` / `time_updated`。

### 运行时错误与上下文

- `BlockedError`: 规则或策略拒绝，携带 `relevant(policy, action)` 诊断规则列表、`permission`、`resources` 与可选 `reason` [E: packages/core/src/permission.ts:104]。
- `CorrectedError`: 用户拒绝并附带反馈文本 `feedback`，保持为 typed error 返回给模型作为纠正信号 [E: packages/core/src/permission.ts:96]。
- `DeclinedError` / `CancelledError`: 用户无反馈拒绝或 Location 关闭导致取消；在 `assert()` 内通过 `Effect.catchTag(..., Effect.die)` 转为 defect，防止工具层的 `mapError` 把终止信号吞成普通工具结果，由 `SessionModelRequest` 统一恢复 [E: packages/core/src/permission.ts:88] [E: packages/core/src/permission.ts:424]。
- `Unattended`: `Context.Reference<Permission.Ruleset | undefined>`，用于定时任务等无人值守场景；仅在本来要 `ask` 时介入，未能显式 `allow` 的一律转为 `deny` [E: packages/core/src/permission.ts:84]。

## 控制流：`evaluateInput`、`assert` 与 `reply`

1. **别名与大小写解析**：`evaluateOptions` 根据 `Environment.Service`、`Location.Service` 与 `Machines.Service` 计算 `caseInsensitive` 和按机器名查询的 `machineCaseInsensitive` 回调 [E: packages/core/src/permission.ts:132]。对于 `read`/`edit`，若调用方未显式传入 `assertOptions.aliases`，`resolveAliases()` 通过 `pathAliases()` 生成相对路径的词法绝对路径别名，确保相对规则和绝对规则都能命中而不污染请求上展示的相对资源名 [E: packages/core/src/permission.ts:284] [E: packages/core/src/permission.ts:550]。
2. **加载托管策略与基础规则**：`ManagedPolicy.statements(config.entries())` 过滤出 `Document` 并执行 `.toReversed()`，让最先加载（优先级最高）的配置文档排在末尾，使 `findLast()` 优先命中高优先级策略；来自 `ConfigIntegration.Document` 的拒绝会展示组织名 [E: packages/core/src/managed-policy.ts:11] [E: packages/core/src/managed-policy.ts:20]。`configured()` 读取会话和 agent 权限（agent 不存在时使用全拒绝兜底 `missingAgentPermissions`）并构造 `base` [E: packages/core/src/permission.ts:32] [E: packages/core/src/permission.ts:261]。
3. **硬拒绝短路**：若 `base` 对任一资源给出 `deny`，直接返回 `deny` [E: packages/core/src/permission.ts:304]。随后评估 `ManagedPolicy.toolPolicy()`：`tool.use` 的 `deny` 优先于 `experimental.tool.auto` 的 `deny`；若 `action === "shell"` 且 `metadata.reason` 为字符串（即扫描器判为 opaque 无法分析），并且存在未被后续宽泛 `allow`（`*` 或 `shell:*`）解除的 shell 策略 `deny`，则强制降级为 `ask` [E: packages/core/src/managed-policy.ts:71] [E: packages/core/src/managed-policy.ts:85] [E: packages/core/src/managed-policy.ts:92]。
4. **融合已保存白名单**：调用 `ManagedPolicy.saveDenied()` 同时检查 `request.resources`（含别名）与 `request.save`（不带别名，因为保存的是通配模式）；命中 `experimental.permission.save` 拒绝时，既不叠加 `savedPolicy()`，也清空 `save` 字段禁止“始终允许” [E: packages/core/src/permission.ts:308] [E: packages/core/src/managed-policy.ts:104]。否则用 `PermissionPolicy.fallback(base, savedPolicy())` 叠加项目白名单 [E: packages/core/src/permission.ts:309]。
5. **插件 Hook 干预**：触发 `permission` / `evaluate` hook，传递 `effect`、`source`（经 `row()` 折叠到嵌套父调用 ID）与 `metadata` [E: packages/core/src/permission.ts:311]。
6. **强制审批与无人值守结算**：
   - 若 hook 未拒绝且 `policy.effect === "ask"`，交互模式下返回 `{ effect: "ask", required: true }`（会在 `metadata` 中写入 `required: true`，防止后续其他请求的 `always` 回复顺带放行该请求）；无人值守模式直接 `deny` [E: packages/core/src/permission.ts:323] [E: packages/core/src/permission.ts:496]。
   - 若最终为 `ask` 且 `Unattended` 已设置：当 hook 将原本 `allow` 降级为 `ask` 时，只允许 `unattended` 自身显式 `allow` 才放行（`PermissionPolicy.fromRules(unattended)`）；否则用 `PermissionPolicy.override(effective, unattended)` 结算，未获 `allow` 即拒绝 [E: packages/core/src/permission.ts:335]。
7. **请求创建与挂起**：`assert()` 在 `ask` 分支下以 `uninterruptibleMask` 创建 `Pending` 条目并发布 `Permission.Event.Asked`，随后 `restore(Deferred.await(item.deferred))` 可中断地挂起当前 fiber；`finally` 清理 `pending` [E: packages/core/src/permission.ts:409]。`ask()` 则只发布请求不阻塞 fiber，供独立交互场景使用；`assertNotDenied()` 仅在 `deny` 时报错；`allows()` 仅返回布尔值且绝不弹窗 [E: packages/core/src/permission.ts:401] [E: packages/core/src/permission.ts:436] [E: packages/core/src/permission.ts:445]。
8. **回复与批量联动（`reply`）**：
   - `reply === "reject"`：拒绝目标请求并联动拒绝同一 `sessionID` 且同一 `source.messageID` 下的所有其它挂起请求，使并行 ask 批量生效；带 `message` 时发出 `CorrectedError` 否则发出 `DeclinedError` [E: packages/core/src/permission.ts:460]。
   - `reply === "always"`：若存在 `existing.request.save` 则写入 `PermissionSaved`，放行当前请求后遍历 `pending` 中非 `metadata.required === true` 的其它等待请求，用它们各自保存的 `aliases` 与 `agent` 重新执行 `evaluateInput()`，新变为 `allow` 的立即一并放行并发布 `Replied("always")` [E: packages/core/src/permission.ts:484] [E: packages/core/src/permission.ts:496]。

## 设计动机与权衡

- **两套组合算子而非拍平数组**：`fallback` 语义无法无损压扁为单个 last-match-wins 数组，因此 `PermissionPolicy` 保留显式树结构；`relevant()` 仅用于报错诊断并在注释中明确提示这一点 [E: packages/core/src/permission/policy.ts:236]。
- **可达性过近似（`reachableEffects`）**：`isActionDenied` 与 `hasDeny` 通过遍历 `rules` 集合并用 `isUniversalPattern`（匹配 `/^\*+(?: \*)?$/`）判定是否全覆盖重置集合，确保不会因窄范围 `deny` 误判整个动作不可用，也不会让窄 `deny` 撤销全局 `deny` [E: packages/core/src/permission/policy.ts:76] [E: packages/core/src/permission/policy.ts:200]。
- **跨平台大小写防御**：Windows 路径（`C:/...`、`//server/...`、`\\server\...`）与带 `local:` / `wrk_...:` / `<machine>:` 前缀的 Windows 路径在任意宿主上都强制忽略大小写；POSIX 沙箱（`wrk_...:/...`）则始终区分大小写 [E: packages/core/src/permission/policy.ts:22]。
- **`site()` 防通配逃逸**：对网页 URL 生成“始终允许”模式时，只取 `origin` 与 `origin/*`；遇到含 `\`、凭据 `@`、空白或通配符 `*`/`?` 的异常 URL，拒绝泛化（含 `*`/`?` 直接返回空数组禁止“始终允许”）[E: packages/core/src/permission.ts:163]。
- **`withoutUndefined()` 清理 metadata**：工具常将可选参数原样拷贝进 `metadata`，`undefined` 会导致 HttpApi JSON 响应编码失败，因此构造 `Request` 时递归剔除 `undefined` 键 [E: packages/core/src/permission.ts:573]。
- **`nested()` 折叠 Code Mode 子调用**：在 `Scope` 生命周期内将内部子调用 ID 映射到最外层有 UI 行的父调用 ID，让权限弹窗正确归属到外层工具行 [E: packages/core/src/permission.ts:268]。

## Gotchas

- `Permission.Service` 是 Location 级，而 `PermissionSaved.Service` 是全局级；但 `saved.list()` 总是按当前 `location.project.id` 过滤 [E: packages/core/src/permission.ts:249] [E: packages/core/src/permission/saved.ts:129]。
- `Permission.close()` 会拒绝全部未决请求并失败为 `CancelledError`；但正在运行中的 `assert()` 在 Location reload 后仍可借用旧 `Location` 调用 `evaluateInput`，仅当需要弹出新请求时才受 `closed` 拦截 [E: packages/core/src/permission.ts:234] [E: packages/core/src/permission.ts:409]。
- `integrationResource(integrationID, account)` 用 `#` 拼接账号而非 `:` 或 `/`，因为 `integrationID` 本身可能是 URL；无账号时只返回裸 ID，避免通配误匹配组织账号 [E: packages/core/src/managed-policy.ts:126]。
- `pathAliases()` 对已带 `environment` 前缀的跨环境路径直接返回空数组，防止在 `machines` 开启时把远端路径按本地目录拼错 [E: packages/core/src/permission.ts:550]。
- 唯一索引冲突在 `PermissionSaved.add()` 中静默忽略（`onConflictDoNothing`），而在 `PermissionSaved.update()` 中转为 `ConflictError` [E: packages/core/src/permission/saved.ts:80] [E: packages/core/src/permission/saved.ts:103]。

## Sources

- `packages/core/src/permission.ts`
- `packages/core/src/permission/policy.ts`
- `packages/core/src/permission/saved.ts`
- `packages/core/src/permission/sql.ts`
- `packages/core/src/managed-policy.ts`

## 相关

- [权限动作参考](../../reference/permission-actions.md)
- [Shell 工具执行（V2）](./shell-v2.md)
- [文件访问与变更](./file-access-mutation.md)
- [单次工具调用追踪](../../spine/trace-tool-call.md)
- [数据库与迁移](../persistence/database.md)
- [Plugin Hooks（V2）](../../surface/plugin-api/v2-hooks.md)
