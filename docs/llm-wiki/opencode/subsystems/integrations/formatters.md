---
id: integrations.formatters
title: Formatters 自动格式化管线
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/formatter.ts
  - packages/core/src/formatter/builtins.ts
  - packages/core/src/config/plugin/formatter.ts
symbols:
  - Formatter
  - ConfigFormatterPlugin
  - Info
  - make
related:
  - ref.formatters
  - execution.file-access-mutation
  - config.v2-integrations
  - persistence.config-loading
  - server.plugin-system
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `Formatter`（`@opencode/v2/Formatter`）是一个按 `Location` 隔离的文件后格式化服务，配合 `ConfigFormatterPlugin`（`opencode.config.formatter`）与 26 个内置格式化器定义，在本地文件写入/修改后执行首个匹配且可用的格式化命令。

## 能回答的问题

- `Formatter.file()` 的匹配、缓存与短路执行规则是什么？
- 为什么远程环境（`!target.environment.local`）会被直接跳过？
- `ConfigFormatterPlugin` 如何按优先级合并布尔值与对象形式的 `formatter` 配置？
- 内置 26 个格式化器的启用探测策略有哪些典型模式（`which`、向上找配置文件、`package.json`/`composer.json` 依赖、`--help` 嗅探）？

## 职责边界

- **`Formatter.Service`**（Location 级节点）[E: packages/core/src/formatter.ts:104-107]：保存当前活跃的 `Info[]` 格式化器列表，缓存每个对象实例的 `enabled` 探测结果（`WeakMap`），并对本地 `FileAccess.Target` 按扩展名匹配执行 [E: packages/core/src/formatter.ts:31-97]。
- **`formatter/builtins.ts`**：通过工厂函数 `make()` 构造全部 26 个内置 `Info`（完整清单见 [Formatters 参考表](../../reference/formatters.md)）[E: packages/core/src/formatter/builtins.ts:46-247]。
- **`ConfigFormatterPlugin`**（`opencode.config.formatter`）[E: packages/core/src/config/plugin/formatter.ts:17-18]：监听 `ConfigEntryObserver` 触发的 `formatter.reload()`，根据合并后的 `info.formatter` 字段注册内置 formatter、覆盖字段或按 `disabled: true` 移除 [E: packages/core/src/config/plugin/formatter.ts:27-56]。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/formatter.ts` | Location 服务、命令缓存与子进程调用 | `Service`, `Editor`, `Interface`, `node` |
| `packages/core/src/formatter/builtins.ts` | 26 个内置格式化器定义 | `Info`, `make` |
| `packages/core/src/config/plugin/formatter.ts` | 配置合并与注册表变换插件 | `ConfigFormatterPlugin.Plugin` |

## 数据模型

`Info`（`packages/core/src/formatter/builtins.ts`）包含四个字段 [E: packages/core/src/formatter/builtins.ts:9-13]：

- `name: string`：唯一名称，`editor.set()` 按 `name` 原地替换或追加 [E: packages/core/src/formatter.ts:38-41]。
- `environment?: Record<string, string>`：传给子进程的附加环境变量（如 `prettier` / `oxfmt` / `biome` 设置 `BUN_BE_BUN: "1"`）[E: packages/core/src/formatter/builtins.ts:79] [E: packages/core/src/formatter/builtins.ts:92] [E: packages/core/src/formatter/builtins.ts:106]。
- `extensions: readonly string[]`：带点号扩展名列表（如 `[".ts", ".tsx"]`）。
- `enabled: Effect.Effect<string[] | false>`：惰性启用探测；返回含 `$FILE` 占位符的参数数组或 `false`。

## 控制流

### 1. 配置合并（`ConfigFormatterPlugin.resolve`）

1. `entries` 按从低到高优先级归约 [E: packages/core/src/config/plugin/formatter.ts:64-76]。
2. 若某文档的 `info.formatter` 为布尔值（`true`/`false`），直接重置此前所有结果 [E: packages/core/src/config/plugin/formatter.ts:66]。
3. 若为对象，则将各同名条目的字段浅合并，其中 `environment` 单独再做一层浅合并 [E: packages/core/src/config/plugin/formatter.ts:68-73]。
4. 若最终结果为假值（`undefined` 或 `false`），直接返回且不注册任何内置 formatter；为 `true` 时仅注册全部 26 个内置 formatter；为对象时先注册全部内置 formatter，再对配置项执行 `disabled` 移除或覆盖 `extensions` / `environment` / `command`（未指定 `command` 且有内置同名项时复用 `builtIn.enabled`）[E: packages/core/src/config/plugin/formatter.ts:29-56]。

### 2. 文件格式化执行（`Formatter.file`）

1. 若 `!target.environment.local`，立即返回 `false`——formatter 是服务端自身子进程，只操作服务端磁盘 [E: packages/core/src/formatter.ts:57-59]。
2. 使用 `path.extname(target.absolute)` 筛选 `formatter.extensions.includes(extension)` 的格式化器 [E: packages/core/src/formatter.ts:60-61]。
3. 逐个调用 `command(formatter)`：结果非 `false` 时缓存进 `WeakMap<Info, string[] | false>`；返回 `false` 则不缓存（允许后续工具安装后生效） [E: packages/core/src/formatter.ts:49-54]。
4. 将命令参数中首个 `$FILE` 替换为 `target.absolute`（`argument.replace("$FILE", filepath)`），在 `cwd: location.directory` 下运行子进程（`stdin/stdout/stderr` 全为 `"ignore"`）[E: packages/core/src/formatter.ts:66-77]。
5. 只要某格式化器退出码为 `0` 即**短路返回 `true`**；执行抛错或非零退出码仅记日志并继续尝试下一个匹配格式化器 [E: packages/core/src/formatter.ts:80-97]。

### 3. 内置格式化器探测模式

26 个内置格式化器按固定顺序返回（例如 `oxfmt` 在 `prettier` 与 `biome` 之前，`ruff` 在 `uv` 之前）[E: packages/core/src/formatter/builtins.ts:219-244]：

- **直接可执行文件探测**（`executable()` 经 `which(name, undefined, input.bin)`）：`gofmt`、`mix`、`zig`、`ktlint`、`rubocop`、`standardrb`、`htmlbeautifier`、`dart`、`terraform`、`latexindent`、`gleam`、`shfmt`、`nixfmt`、`rustfmt`、`ormolu`、`cljfmt`、`dfmt`。
- **向上查找配置 + 可执行文件**：`clang-format`（`.clang-format`）、`ocamlformat`（`.ocamlformat`）、`biome`（`biome.json` / `biome.jsonc` + `npm.which("@biomejs/biome")`）。
- **向上查找依赖清单**：`prettier` / `oxfmt`（`package.json` 的 `dependencies` / `devDependencies` + `npm.which`）、`pint`（`composer.json` 的 `laravel/pint` → `./vendor/bin/pint`）。
- **内容嗅探 + `--help` 探测**：`ruff`（检查 `pyproject.toml` 含 `[tool.ruff]`、独立 ruff 配置或依赖文本）、`air`（跑 `air --help` 校验首行含 `R language` 和 `formatter`）、`uv`（跑 `uv format --help` 确认退出码 0）。

## 设计动机与权衡

- **默认不启用内置 formatter**：只有当配置中显式设置了 `formatter: true` 或对象时才挂载内置列表 [E: packages/core/src/config/plugin/formatter.ts:29-31]，避免未预期修改用户仓库格式。
- **只缓存成功探测结果**：`command()` 仅在 `result !== false` 时写入 `WeakMap` [E: packages/core/src/formatter.ts:53]，且每次配置重载会重建 `Info` 对象自然失效旧缓存。
- **首个成功即短路**：像 `oxfmt` / `prettier` / `biome` 或 `ruff` / `uv` 重叠扩展名时只跑排在前面的首个可用工具，避免双倍子进程开销与互相覆盖格式 [E: packages/core/src/formatter.ts:89-90]。

## Gotchas

- `argument.replace("$FILE", filepath)` 只替换单个参数字符串里**第一次**出现的 `$FILE` [E: packages/core/src/formatter.ts:66]。
- `path.extname()` 只返回最后一段扩展名（例如 `.html.erb` 返回 `.erb`），尽管 `htmlbeautifier` 列表同时写了 `".erb"` 和 `".html.erb"`，实际匹配靠的是 `".erb"` [E: packages/core/src/formatter.ts:60] [E: packages/core/src/formatter/builtins.ts:173]。
- `pint` 返回相对路径 `./vendor/bin/pint` 并依赖 `cwd: location.directory`，若文件位于子包而 `location.directory` 是仓库根且无根级 `vendor/bin/pint`，会执行失败 [E: packages/core/src/formatter/builtins.ts:206] [E: packages/core/src/formatter.ts:71]。
- 仅 `ruff` / `prettier` / `oxfmt` / `biome` / `clang-format` / `ocamlformat` / `pint` 会向上查找到 `worktree` 根；其余工具只要 `PATH` 或 `global.bin` 中存在即生效。

## Sources

- `packages/core/src/formatter.ts`
- `packages/core/src/formatter/builtins.ts`
- `packages/core/src/config/plugin/formatter.ts`

## 相关

- [Formatters 参考表](../../reference/formatters.md)
- [File Access & Mutation](../execution/file-access-mutation.md)
- [Config v2 Integrations](../../surface/config/v2-integrations.md)
- [Config Loading](../persistence/config-loading.md)
- [Plugin System](../server/plugin-system.md)
