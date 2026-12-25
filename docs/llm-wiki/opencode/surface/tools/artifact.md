---
id: tool.artifact
title: Artifact 工具集（create / read / update / delete）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/artifact.ts
  - packages/core/src/artifact.ts
  - packages/schema/src/artifact.ts
  - packages/schema/src/config/flag.ts
symbols: [ArtifactTools, Artifact, CreateToolInput, ReadToolInput, UpdateToolInput, DeleteToolInput]
related: [subsys.tools.v2, integrations.artifacts-automations, execution.file-access-mutation, execution.permissions-v2, ref.permission-actions, ref.id-prefixes, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `opencode.artifact_{create,read,update,delete}` 是在 `artifacts` flag 启用时暴露的四个 Artifact 生命周期工具，支持从内联文件映射或本地/远端目录（含可选 `artifact.json` 全栈清单）发布、读取、更新与删除由可插拔 provider 托管的产物。

## 能回答的问题

- 这四个 Artifact 工具的 wire name、Code Mode 路径、`codemode` 幂等配置与动态描述刷新机制是什么？
- 传入 `files` 与传入 `directory` 在读取、符号链接防护、大小限制（25 MiB / 100 MiB）与更新删文件语义上有什么区别？
- `artifact_create` 与 `artifact_update` 触发了哪两类权限断言（`read` 与显式 `artifact_publish`）？
- `artifact.json` 支持哪些能力字段，`omitted` 字段在读和更新时如何避免误删二进制或大文件？

## 1. Identity

| Wire name | Namespace | Code Mode 路径 | `codemode` | 插件 ID | 门控条件 |
|---|---|---|---|---|---|
| `opencode_artifact_create` | `opencode` | `tools.opencode.artifact_create` [E: packages/core/src/tool/plugin/artifact.ts:208] | `true` | `opencode.tool.artifact` [E: packages/core/src/tool/plugin/artifact.ts:65] | `flags.current().artifacts.enabled` 为真 [E: packages/core/src/tool/plugin/artifact.ts:86] |
| `opencode_artifact_read` | `opencode` | `tools.opencode.artifact_read` [E: packages/core/src/tool/plugin/artifact.ts:240] | `{ idempotent: true }` | 同左 | 同左 |
| `opencode_artifact_update` | `opencode` | `tools.opencode.artifact_update` [E: packages/core/src/tool/plugin/artifact.ts:262] | `true` | 同左 | 同左 |
| `opencode_artifact_delete` | `opencode` | `tools.opencode.artifact_delete` [E: packages/core/src/tool/plugin/artifact.ts:289] | `true` | 同左 | 同左 |

`ArtifactTools.Plugin` 订阅 `Artifact.Event.Updated`，每当活跃 provider 集合变化时重新渲染 `artifact_create` 的描述（含默认 provider 及其他可用 provider 的能力与受众列表）并调用 `ctx.tool.reload()` [E: packages/core/src/tool/plugin/artifact.ts:80]。

## 2. 用途定位

- 将静态站点、SPA 或带 `artifact.json` 清单的轻量服务端应用（`static`、`spa`、`server-code`、`sqlite`、`kv`、`blob`、`cron`、`durable-objects`）发布到默认或指定的 Artifact provider [E: packages/schema/src/artifact.ts:24]。
- 读取已发布产物的元数据与文本文件以检查或迭代更新，或在不再需要时彻底删除。

## 3. 输入 Schema

### 3.1 `CreateToolInput` [E: packages/core/src/tool/plugin/artifact.ts:22]

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `title` | `string` | 是 | — | — | 人类可读标题 |
| `files` | `Record<string, string>` | 二选一 | — | 不可与 `directory` 同传 | UTF-8 相对路径 → 文件内容映射 |
| `directory` | `string` | 二选一 | — | 不可与 `files` 同传 | 待发布目录（自动跳过 dotfiles 与 `node_modules`） |
| `entry` | `string` | 否 | `index.html` / `index.md` / 唯一文件 | 相对路径 | 入口文件 |
| `provider` | `string` | 否 | 默认 provider | — | 覆盖目标 Artifact provider ID |
| `visibility` | `"local" \| "private" \| "public"` | 否 | provider 的 `defaultAudience` | 须在目标 provider 的 `audiences` 中 | 访问受众 [E: packages/schema/src/artifact.ts:39] |

### 3.2 `ReadToolInput` / `UpdateToolInput` / `DeleteToolInput`

- `ReadToolInput` [E: packages/core/src/tool/plugin/artifact.ts:41]：`{ id: Artifact.ID }`（`art_...` 前缀）[E: packages/schema/src/artifact.ts:9]。
- `UpdateToolInput` [E: packages/core/src/tool/plugin/artifact.ts:45]：`{ id: Artifact.ID, title?, files?, directory?, entry? }`（`files` 与 `directory` 仍须二选一；不修改 `visibility`）。
- `DeleteToolInput` [E: packages/core/src/tool/plugin/artifact.ts:55]：`{ id: Artifact.ID }`。

## 4. 输出 & 大小/截断限制

- **`artifact_create` / `artifact_update`**：输出 `Artifact.Info`（`{ id, provider, sessionID?, title, entry, url, visibility?, time: { created, updated } }`）[E: packages/schema/src/artifact.ts:89]。
- **`artifact_read`**：输出 `Artifact.Content`（`{ info, files, omitted, source: "live" \| "snapshot" }`）[E: packages/schema/src/artifact.ts:102]。二进制文件或超出 **单文件 64 KiB / 总计 256 KiB** 的文本文件不会内联进 `files`，而是记录到 `omitted: Record<path, bytes>`。
- **`artifact_delete`**：输出 `{ id: Artifact.ID, deleted: boolean }` [E: packages/core/src/tool/plugin/artifact.ts:59]。
- **目录发布硬上限**：单文件 `maxFileBytes = 25 * 1024 * 1024`（25 MiB），目录总大小 `maxTotalBytes = 100 * 1024 * 1024`（100 MiB）[E: packages/core/src/tool/plugin/artifact.ts:328]、[E: packages/core/src/tool/plugin/artifact.ts:329]。

## 5. 权限

- **读取本地目录**：通过 `access.authorizeRead(directory, context)` 授权目录；若为本机目录且 `realpath` 指向当前 cwd 与项目根目录之外，再对真实路径追加一次 `authorizeRead`。读取 `artifact.json` 以及扫描出的每个常规文件字节前，均通过 `permission.assert({ action: "read", resources, save: [FileAccess.always(folder)], ... })` 逐文件校验 [E: packages/core/src/tool/plugin/artifact.ts:125]。
- **外部发布授权**：向非本地目标发布前，`Artifact` 服务调用回调触发 `permission.assert({ action: "artifact_publish", resources: ["<destination>:<visibility>"], save: ["<destination>:<visibility>"], metadata: { title, ...target }, ... })` [E: packages/core/src/tool/plugin/artifact.ts:195]。注释明确指出泛化 `"permission": "allow"` 不会放行外部发布，必须显式 allow。
- **`artifact_read` / `artifact_delete`**：无额外 leaf 级 `permission.assert`，依赖注册表 whole-tool filtering。

## 6. `execute()` 走读

1. **来源归一化（`source`）**：校验 `files` 与 `directory` 严格互斥；`files` 模式标记 `complete: false`，`directory` 模式标记 `complete: true` 并调用 `readFolder`。
2. **`readFolder` 安全扫描**：解析并授权目录与真实路径 → 拒绝非目录 → 若存在 `artifact.json`，拒绝符号链接/特殊文件并校验 `read` 权限后交由 `Artifact.readManifest` 解析清单，仅遍历清单声明的 `assets`、`server` 与 `migrations`（无清单时遍历根目录）→ 跳过 dotfiles 与 `node_modules` → 拒绝目录内的任何符号链接或特殊文件 → 校验 25 MiB 单文件与 100 MiB 总大小上限 → 批量断言 `read` 权限后读取字节。
3. **服务调用**：
   - `artifact_create` 调用 `artifacts.create(..., publish(context, input.title))` [E: packages/core/src/tool/plugin/artifact.ts:217]。
   - `artifact_read` 调用 `artifacts.get(input.id)` 并格式化 `omitted` 提示 [E: packages/core/src/tool/plugin/artifact.ts:247]。
   - `artifact_update` 调用 `artifacts.update(input.id, ..., { ...publish(...), complete: from.complete })` [E: packages/core/src/tool/plugin/artifact.ts:272]。
   - `artifact_delete` 调用 `artifacts.remove(input.id)` [E: packages/core/src/tool/plugin/artifact.ts:295]。
4. **错误转换**：`Environment.NotFound/WrongKind/Failed` 与 `Artifact.*` 预期错误统一映射为 `ToolFailure`。

## 7. 设计动机、边缘情况与陷阱

- **`complete: false` vs `complete: true` 更新语义**：用 `files` 映射更新时，仅当 `sameLayout` 成立（且若声明了 `assets`，路径须位于 `${assets}/` 下）时，`artifact_read` 列在 `omitted` 中的二进制/超大文件会保留（可覆盖但不可删除），而曾展示过的文本文件若省略则被移除；用 `directory` 更新则视为整包替换，目录里缺失的任何旧文件都会被移除。
- **防符号链接逃逸**：无论根目录下的 `artifact.json` 还是子目录条目，凡不是普通文件或目录（包括 symlink）一律拒绝发布，防止把工作区外敏感文件打包上传。
- **描述热刷新**：因为 `provider` 的能力与 `audiences` 由运行时插件动态注册，`opencode.tool.artifact` 监听 `Artifact.Event.Updated` 原地刷新 `promptSnapshot.text` 并 reload 工具表。
- **`artifact.json` 字段约束**：`assets`、`server`、`migrations` 与 `artifact.json` 必须互不重叠，provider 会拒绝自身能力表缺失的特性。

## Sources

- `packages/core/src/tool/plugin/artifact.ts`
- `packages/core/src/artifact.ts`
- `packages/schema/src/artifact.ts`
- `packages/schema/src/config/flag.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Artifacts 与 Automations 子系统](../../subsystems/integrations/artifacts-automations.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [权限动作参考](../../reference/permission-actions.md)
- [ID 前缀参考](../../reference/id-prefixes.md)
- [工具目录](../../reference/tool-catalog.md)
