---
id: subsys.coding-agent.keybindings
title: 键位加载与冲突检测
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/keybindings.ts
  - packages/coding-agent/src/core/key-id-schema.ts
  - packages/coding-agent/src/core/keybindings-schema.ts
  - packages/tui/src/keybindings.ts
symbols:
  - KEYBINDINGS
  - KeybindingsManager
  - migrateKeybindingsConfig
  - AppKeybindings
  - useWindowsKeybindings
related:
  - surface.config.keybindings
  - ref.coding-agent.default-keybindings
  - subsys.tui.keybinding-matching
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `keybindings.ts` 是 pi-coding-agent 的 product-level keybinding layer: 它将 `pi-tui` 的 47 个默认键位与 coding-agent 的 43 个 `app.*` action 合并为 90 项 `KEYBINDINGS`, 从 `keybindings.json` 读取用户覆盖, 迁移 legacy action names, 通过 TypeBox schema 校验键值并记录加载错误, 再交给 `pi-tui` 的 `KeybindingsManager` 做匹配与解析。

## 能回答的问题

- coding-agent 自己新增了哪些 `app.*` action(43 项), 它们和 `pi-tui` 的 47 项 action 怎样合并?
- 用户的 `keybindings.json` 什么时候读取, reload 后怎样更新 effective config 和 `loadError`?
- legacy keybinding names 怎样迁移到新的 namespaced action id?
- `key-id-schema.ts` 与 `keybindings-schema.ts` 如何校验 `keybindings.json` 键值并生成 JSON Schema?
- 无效 JSON、数组/非对象配置、非合法 `KeyId` binding 会怎样处理?
- `KeybindingsManager` 的职责到哪里结束, 真实 key matching 在哪个包里?

## 职责边界

`packages/coding-agent/src/core/keybindings.ts` 负责 coding-agent 层的 `APP_KEYBINDINGS` 定义、合并后的 `KEYBINDINGS`、legacy migration、config validation 与 manager subclass; 它导入 `pi-tui` 的 `TUI_KEYBINDINGS` 与 `KeybindingsManager` 并复用底层匹配实现。[E: packages/coding-agent/src/core/keybindings.ts:6] [E: packages/coding-agent/src/core/keybindings.ts:7] [E: packages/coding-agent/src/core/keybindings.ts:26] [E: packages/coding-agent/src/core/keybindings.ts:181] `KEYBINDINGS` 先展开 `TUI_KEYBINDINGS`(47 项), 再覆盖 `tui.editor.undo` 与三条 `tui.altScreen.*` 默认键, 最后展开 `APP_KEYBINDINGS`(43 项), 共计 **90** 个 action id。[E: packages/coding-agent/src/core/keybindings.ts:182] [E: packages/coding-agent/src/core/keybindings.ts:183] [E: packages/coding-agent/src/core/keybindings.ts:187] [E: packages/coding-agent/src/core/keybindings.ts:191] [E: packages/coding-agent/src/core/keybindings.ts:195] [E: packages/coding-agent/src/core/keybindings.ts:199]

本节点不逐项枚举全部 90 个默认键位; 逐项 catalog 由 [ref.coding-agent.default-keybindings](../../reference/default-keybindings.md) 覆盖。[I] 本节点也不定义 key press matching semantics; `KeybindingsManager` 继承自 `pi-tui` manager, matching 语义属于 [subsys.tui.keybinding-matching](../tui/keybinding-matching.md)。[E: packages/coding-agent/src/core/keybindings.ts:337] [I]

当前源码与 index 已统一到 `KEYBINDINGS`、`migrateKeybindingsConfig`、`KeybindingsManager`、`AppKeybindings` 和 `useWindowsKeybindings`; 旧名 `DEFAULT_APP_KEYBINDINGS` / `DEFAULT_EDITOR_KEYBINDINGS` 不再存在。[E: packages/coding-agent/src/core/keybindings.ts:17] [E: packages/coding-agent/src/core/keybindings.ts:175] [E: packages/coding-agent/src/core/keybindings.ts:181] [E: packages/coding-agent/src/core/keybindings.ts:279] [E: packages/coding-agent/src/core/keybindings.ts:337]

## 关键文件

- `packages/coding-agent/src/core/keybindings.ts`: 定义 `APP_KEYBINDINGS`、`AppKeybinding`、`AppKeybindings`、合并后的 `KEYBINDINGS`、`KEYBINDING_NAME_MIGRATIONS`、schema 校验、文件加载与 `KeybindingsManager` subclass。[E: packages/coding-agent/src/core/keybindings.ts:26] [E: packages/coding-agent/src/core/keybindings.ts:174] [E: packages/coding-agent/src/core/keybindings.ts:181] [E: packages/coding-agent/src/core/keybindings.ts:202] [E: packages/coding-agent/src/core/keybindings.ts:270] [E: packages/coding-agent/src/core/keybindings.ts:324] [E: packages/coding-agent/src/core/keybindings.ts:337]
- `packages/coding-agent/src/core/key-id-schema.ts`: 定义 `KeyIdSchema`、`keybindingValueSchema()` 与 `KeybindingValueSchema`, 正则约束修饰键不重复且基础键合法。[E: packages/coding-agent/src/core/key-id-schema.ts:10] [E: packages/coding-agent/src/core/key-id-schema.ts:17] [E: packages/coding-agent/src/core/key-id-schema.ts:21]
- `packages/coding-agent/src/core/keybindings-schema.ts`: 从 `KEYBINDINGS` 动态生成 `KeybindingsSchema`(含 `$schema` 与 `additionalProperties: KeybindingValueSchema`), 用于 JSON Schema 发布。[E: packages/coding-agent/src/core/keybindings-schema.ts:7] [E: packages/coding-agent/src/core/keybindings-schema.ts:11] [E: packages/coding-agent/src/core/keybindings-schema.ts:19]
- `packages/tui/src/keybindings.ts`: 定义 47 项 `TUI_KEYBINDINGS`(`tui.editor.deleteCharBackward` 含 `shift+backspace`, `tui.editor.deleteCharForward` 含 `shift+delete`)以及 `getSelectPageIndex()`。[E: packages/tui/src/keybindings.ts:117] [E: packages/tui/src/keybindings.ts:121] [E: packages/tui/src/keybindings.ts:327]

## 数据模型

`APP_KEYBINDINGS` 是 43 个 `app.*` action 的 `as const satisfies KeybindingDefinitions` 定义表; `AppKeybinding` 为其 key union, `AppKeybindings` 为 `{ [K in AppKeybinding]: true }`, 再经 `declare module "@earendil-works/pi-tui"` 并入 `pi-tui` 的 `Keybindings` interface。[E: packages/coding-agent/src/core/keybindings.ts:26] [E: packages/coding-agent/src/core/keybindings.ts:174] [E: packages/coding-agent/src/core/keybindings.ts:175] [E: packages/coding-agent/src/core/keybindings.ts:177]

`KEYBINDINGS` 合并 `TUI_KEYBINDINGS`(47) 与 `APP_KEYBINDINGS`(43), 共 90 项。默认键可以是 string、string array 或空 array; 例如 `app.tree.foldOrUp` 含两个默认组合键, `app.session.new` 默认 `[]`。[E: packages/coding-agent/src/core/keybindings.ts:80] [E: packages/coding-agent/src/core/keybindings.ts:84] [E: packages/coding-agent/src/core/keybindings.ts:181]

`useWindowsKeybindings()` 复用 `isWSL(platform, env)`(`../utils/wsl.ts`), 在 `win32` 或 WSL 时为真。[E: packages/coding-agent/src/core/keybindings.ts:14] [E: packages/coding-agent/src/core/keybindings.ts:17] [E: packages/coding-agent/src/core/keybindings.ts:21] 平台避让键包括: `tui.editor.undo`(`win32` 用 `ctrl+z`、WSL 用 `alt+z`、其余 `ctrl+-`), `tui.altScreen.previousPrompt`/`nextPrompt`/`search`, `app.model.cycleBackward`, `app.message.followUp`, `app.message.dequeue`, 以及 `app.clipboard.pasteImage`(Windows/WSL 默认 `["alt+v", "ctrl+v"]`, 其余 `"ctrl+v"`)。[E: packages/coding-agent/src/core/keybindings.ts:46] [E: packages/coding-agent/src/core/keybindings.ts:68] [E: packages/coding-agent/src/core/keybindings.ts:72] [E: packages/coding-agent/src/core/keybindings.ts:76] [E: packages/coding-agent/src/core/keybindings.ts:183] [E: packages/coding-agent/src/core/keybindings.ts:187] [E: packages/coding-agent/src/core/keybindings.ts:191] [E: packages/coding-agent/src/core/keybindings.ts:195] `app.suspend` 仅在 native `win32` 默认禁用, WSL 保留 `ctrl+z`。[E: packages/coding-agent/src/core/keybindings.ts:30] [E: packages/coding-agent/src/core/keybindings.ts:31]

`KEYBINDING_NAME_MIGRATIONS` 映射旧 editor/select/input/app 名称到 namespaced action id, 只迁移 key 名而不修改 chord 字符串。[E: packages/coding-agent/src/core/keybindings.ts:202] [E: packages/coding-agent/src/core/keybindings.ts:262] [E: packages/coding-agent/src/core/keybindings.ts:286]

`toKeybindingsConfig(value)` 跳过 `"$schema"` 字段, 使用 `Compile(KeybindingValueSchema)` 校验每个 binding 是否符合 `KeyId | KeyId[]`; 不符合的条目会被静默丢弃。[E: packages/coding-agent/src/core/keybindings.ts:11] [E: packages/coding-agent/src/core/keybindings.ts:268] [E: packages/coding-agent/src/core/keybindings.ts:270] [E: packages/coding-agent/src/core/keybindings.ts:273] [E: packages/coding-agent/src/core/keybindings.ts:274]

`RawConfigLoadResult` 为 `{ config?: Record<string, unknown>; error?: string }`。[E: packages/coding-agent/src/core/keybindings.ts:319]

## 控制流

1. `KeybindingsManager.create(agentDir = getAgentDir())` 计算 `<agentDir>/keybindings.json`, 调 `loadFromFile(configPath)` 读取 `{ bindings, error }`, 再构造 manager 并保存 `loadError`。[E: packages/coding-agent/src/core/keybindings.ts:341] [E: packages/coding-agent/src/core/keybindings.ts:347] [E: packages/coding-agent/src/core/keybindings.ts:348] [E: packages/coding-agent/src/core/keybindings.ts:349] [E: packages/coding-agent/src/core/keybindings.ts:350]
2. `loadRawConfig(path)` 在文件不存在时返回 `{}`; 解析结果不是非 null 非数组 object 时返回 `{ error: "expected a JSON object" }`; JSON parse 抛出时捕获为 `{ error }`。[E: packages/coding-agent/src/core/keybindings.ts:324] [E: packages/coding-agent/src/core/keybindings.ts:325] [E: packages/coding-agent/src/core/keybindings.ts:328] [E: packages/coding-agent/src/core/keybindings.ts:333]
3. `loadFromFile(path)` 遇到 `error` 时返回 `{ bindings: {}, error: "Invalid keybindings file <path>: <error>" }`; 没有 `config` 时返回空 bindings; 否则经 `migrateKeybindingsConfig(config).config` 与 `toKeybindingsConfig()` 产出有效 bindings。[E: packages/coding-agent/src/core/keybindings.ts:369] [E: packages/coding-agent/src/core/keybindings.ts:371] [E: packages/coding-agent/src/core/keybindings.ts:372] [E: packages/coding-agent/src/core/keybindings.ts:373]
4. `migrateKeybindingsConfig(rawConfig)` 将 legacy key 替换为 `KEYBINDING_NAME_MIGRATIONS[key]` 并置 `migrated = true`; 若新旧 key 同时存在, 跳过 legacy value 让显式新 key 优先。[E: packages/coding-agent/src/core/keybindings.ts:279] [E: packages/coding-agent/src/core/keybindings.ts:286] [E: packages/coding-agent/src/core/keybindings.ts:291]
5. `orderKeybindingsConfig(config)` 先按 `Object.keys(KEYBINDINGS)` 顺序输出已知 key, 再按字典序追加未知 extra keys。[E: packages/coding-agent/src/core/keybindings.ts:301] [E: packages/coding-agent/src/core/keybindings.ts:303] [E: packages/coding-agent/src/core/keybindings.ts:310] [E: packages/coding-agent/src/core/keybindings.ts:313]
6. `KeybindingsManager` 构造函数调 `super(KEYBINDINGS, userBindings)`, 记录 `configPath` 与 `loadError`; `reload()` 重读文件、更新 `loadError` 并调 `setUserBindings(bindings)`; `getLoadError()` 返回最近一次文件级警告; `getEffectiveConfig()` 返回 `this.getResolvedBindings()`。[E: packages/coding-agent/src/core/keybindings.ts:341] [E: packages/coding-agent/src/core/keybindings.ts:354] [E: packages/coding-agent/src/core/keybindings.ts:356] [E: packages/coding-agent/src/core/keybindings.ts:357] [E: packages/coding-agent/src/core/keybindings.ts:361] [E: packages/coding-agent/src/core/keybindings.ts:365]

## 设计动机与权衡

Action id 采用 `tui.*` / `app.*` namespaced strings, 使 TUI 基础动作与 coding-agent 产品动作共享同一个 manager。[E: packages/coding-agent/src/core/keybindings.ts:181] [E: packages/coding-agent/src/core/keybindings.ts:202] [I]

`KeyIdSchema` / `KeybindingValueSchema` 同时服务 JSON Schema 发布(`KeybindingsSchema`)和运行时 `typebox/compile` 校验, 保证文档提示与实际接受的键值格式一致。[E: packages/coding-agent/src/core/key-id-schema.ts:10] [E: packages/coding-agent/src/core/keybindings-schema.ts:19] [E: packages/coding-agent/src/core/keybindings.ts:268] [I]

损坏的 `keybindings.json` 不阻塞启动: 文件级 parse/非对象错误回落为空 bindings, 同时通过 `getLoadError()` 暴露带路径的警告供上层展示。[E: packages/coding-agent/src/core/keybindings.ts:361] [E: packages/coding-agent/src/core/keybindings.ts:371] [I]

## Gotcha

- `KEYBINDINGS` 允许多个 action 共用相同默认 chord, 例如 `ctrl+p` 同时用于 `app.model.cycleForward`、`app.session.togglePath` 与 `app.models.toggleProvider`; 是否冲突由 UI context 与 `pi-tui` 分发规则决定。[E: packages/coding-agent/src/core/keybindings.ts:42] [E: packages/coding-agent/src/core/keybindings.ts:100] [E: packages/coding-agent/src/core/keybindings.ts:132] [I]
- `migrateKeybindingsConfig()` 返回 `migrated`, 但 `loadFromFile()` 只读取 `.config`, 不会自动把迁移结果写回磁盘。[E: packages/coding-agent/src/core/keybindings.ts:279] [E: packages/coding-agent/src/core/keybindings.ts:373] [I]
- `toKeybindingsConfig()` 校验键值格式并忽略 `$schema`, 但不拒绝未知 action id; 未知 key 会保留在 config 中。[E: packages/coding-agent/src/core/keybindings.ts:270] [E: packages/coding-agent/src/core/keybindings.ts:273] [E: packages/coding-agent/src/core/keybindings.ts:274] [I]
- `loadFromFile()` 仍只报告文件级错误(JSON 语法错误或顶层非对象/数组); 单个非法键值会被 `validateKeybindingValue.Check(binding)` 过滤掉而不触发 `loadError`。[E: packages/coding-agent/src/core/keybindings.ts:274] [E: packages/coding-agent/src/core/keybindings.ts:328] [E: packages/coding-agent/src/core/keybindings.ts:371] [I]

## 跨包边界

[surface.config.keybindings](../../surface/config/keybindings.md) 覆盖用户可见配置入口与自定义体验; 本节点只覆盖源码层的加载、校验、迁移与 manager 行为。[I]

[ref.coding-agent.default-keybindings](../../reference/default-keybindings.md) 逐项列出默认 keybinding catalog; 本节点说明其来源是 47 项 `TUI_KEYBINDINGS` + 43 项 `APP_KEYBINDINGS` = 90 项 `KEYBINDINGS`。[E: packages/coding-agent/src/core/keybindings.ts:181]

[subsys.tui.keybinding-matching](../tui/keybinding-matching.md) 是 `pi-tui` 的匹配子系统; `coding-agent` 的 `KeybindingsManager` 继承 `TuiKeybindingsManager`。[E: packages/coding-agent/src/core/keybindings.ts:7] [E: packages/coding-agent/src/core/keybindings.ts:337] [I]

## Sources

- packages/coding-agent/src/core/keybindings.ts
- packages/coding-agent/src/core/key-id-schema.ts
- packages/coding-agent/src/core/keybindings-schema.ts
- packages/tui/src/keybindings.ts

## 相关

- [surface.config.keybindings](../../surface/config/keybindings.md): 用户可见的 keybindings 配置入口、文档语法和自定义说明。
- [ref.coding-agent.default-keybindings](../../reference/default-keybindings.md): 默认键位逐项 catalog, 包括 TUI defaults 与 coding-agent app defaults。
- [subsys.tui.keybinding-matching](../tui/keybinding-matching.md): pi-tui 的 key parsing、matching 和 resolved bindings 语义。
