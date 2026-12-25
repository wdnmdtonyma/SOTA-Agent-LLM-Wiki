---
id: ref.formatters
title: Built-in Formatter Catalog
kind: catalog
tier: T3
v: v2
source:
  - packages/core/src/formatter/builtins.ts
  - packages/core/src/formatter.ts
symbols:
  - make
  - Info
  - Formatter
related:
  - integrations.formatters
  - execution.file-access-mutation
  - ref.config-keys
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 运行时 `packages/core/src/formatter/builtins.ts` 在 `make()` 中内置注册 **26** 个文件格式化器；`Formatter`（`packages/core/src/formatter.ts`）按扩展名匹配、仅对本地环境目标执行，并以首个退出码为 `0` 的启用格式化器终止。

## 能回答的问题

- OpenCode 2.x 一共内置了哪些格式化器，各自覆盖哪些扩展名？
- `prettier`、`oxfmt`、`biome`、`ruff`、`clang-format`、`ocamlformat`、`pint` 等格式化器的启用探测逻辑有何差异？
- 哪些格式化器会注入 `BUN_BE_BUN: "1"` 环境变量？
- `Formatter.file()` 如何执行匹配到的格式化器，以及对远程 `Machine` 目标如何处理？

## 运行时契约

- 接口 `Info` 定义四个字段：`name`、`environment?`、`extensions`、`enabled: Effect.Effect<string[] | false>` [E: packages/core/src/formatter/builtins.ts:9]。
- `Formatter.Service` 的 service tag 为 `@opencode/v2/Formatter`，暴露 `transform`、`reload`、`file` [E: packages/core/src/formatter.ts:26]。
- `Formatter.file(target)` 首先检查 `if (!target.environment.local) return false`，因为格式化器作为服务端自身子进程运行，仅操作服务端本地磁盘 [E: packages/core/src/formatter.ts:59]。
- `enabled` 结果通过 `WeakMap<Info, string[] | false>` 缓存，但仅当结果非 `false` 时才写入缓存 [E: packages/core/src/formatter.ts:51]。
- 匹配规则为 `formatter.extensions.includes(path.extname(filepath))`；参数数组中的 `"$FILE"` 被替换为绝对路径 `filepath`，按顺序执行，遇到首个 `result.exitCode === 0` 即返回 `true` [E: packages/core/src/formatter.ts:62]。
- `WEB_EXTENSIONS` 共享常量包含 26 个 Web 相关扩展名，供 `prettier` 与 `biome` 复用 [E: packages/core/src/formatter/builtins.ts:17]。

## 全部 26 个内置格式化器

返回数组顺序与 `builtins.ts` 第 213–240 行一致 [E: packages/core/src/formatter/builtins.ts:213]。

| # | `name` | 扩展名 | 执行命令 | 额外 env | 启用探测规则 | 定义行 |
|---|---|---|---|---|---|---|
| 1 | `gofmt` | `.go` | `[gofmt, "-w", "$FILE"]` | — | `which("gofmt", undefined, input.bin)` | [E: packages/core/src/formatter/builtins.ts:69] |
| 2 | `mix` | `.ex`, `.exs`, `.eex`, `.heex`, `.leex`, `.neex`, `.sface` | `[mix, "format", "$FILE"]` | — | `which("mix", ...)` | [E: packages/core/src/formatter/builtins.ts:71] |
| 3 | `oxfmt` | `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts` | `[bin, "$FILE"]` | `BUN_BE_BUN: "1"` | 向上查 `package.json` 含 `oxfmt` 依赖，再经 `input.npm.which("oxfmt")` 定位 | [E: packages/core/src/formatter/builtins.ts:92] |
| 4 | `prettier` | `WEB_EXTENSIONS`（26 个） | `[bin, "--write", "$FILE"]` | `BUN_BE_BUN: "1"` | 向上查 `package.json` 含 `prettier` 依赖，再经 `input.npm.which("prettier")` 定位 | [E: packages/core/src/formatter/builtins.ts:78] |
| 5 | `biome` | `WEB_EXTENSIONS`（26 个） | `[bin, "format", "--write", "$FILE"]` | `BUN_BE_BUN: "1"` | 并发向上查 `biome.json` 或 `biome.jsonc`，命中后再经 `input.npm.which("@biomejs/biome")` 定位 | [E: packages/core/src/formatter/builtins.ts:106] |
| 6 | `zig` | `.zig`, `.zon` | `[zig, "fmt", "$FILE"]` | — | `which("zig", ...)` | [E: packages/core/src/formatter/builtins.ts:118] |
| 7 | `clang-format` | `.c`, `.cc`, `.cpp`, `.cxx`, `.c++`, `.h`, `.hh`, `.hpp`, `.hxx`, `.h++`, `.ino`, `.C`, `.H` | `[clang-format, "-i", "$FILE"]` | — | 须先向上找到 `.clang-format`，再 `which("clang-format", ...)` | [E: packages/core/src/formatter/builtins.ts:120] |
| 8 | `ktlint` | `.kt`, `.kts` | `[ktlint, "-F", "$FILE"]` | — | `which("ktlint", ...)` | [E: packages/core/src/formatter/builtins.ts:130] |
| 9 | `ruff` | `.py`, `.pyi` | `[ruff, "format", "$FILE"]` | — | 需 `which("ruff")` 且向上命中 `ruff.toml`/`.ruff.toml`、含 `[tool.ruff]` 的 `pyproject.toml`，或在 `requirements.txt`/`pyproject.toml`/`Pipfile` 文本中含 `"ruff"` | [E: packages/core/src/formatter/builtins.ts:132] |
| 10 | `air` | `.R` | `[air, "format", "$FILE"]` | — | 需 `which("air")` 且 `air --help` 首行同时含 `"R language"` 与 `"formatter"`（避免与 Go 的 live-reload `air` 冲突） | [E: packages/core/src/formatter/builtins.ts:153] |
| 11 | `uv` | `.py`, `.pyi` | `[uv, "format", "--", "$FILE"]` | — | 需 `which("uv")` 且 `uv format --help` 退出码为 `0` | [E: packages/core/src/formatter/builtins.ts:166] |
| 12 | `rubocop` | `.rb`, `.rake`, `.gemspec`, `.ru` | `[rubocop, "--autocorrect", "$FILE"]` | — | `which("rubocop", ...)` | [E: packages/core/src/formatter/builtins.ts:177] |
| 13 | `standardrb` | `.rb`, `.rake`, `.gemspec`, `.ru` | `[standardrb, "--fix", "$FILE"]` | — | `which("standardrb", ...)` | [E: packages/core/src/formatter/builtins.ts:178] |
| 14 | `htmlbeautifier` | `.erb`, `.html.erb` | `[htmlbeautifier, "$FILE"]` | — | `which("htmlbeautifier", ...)` | [E: packages/core/src/formatter/builtins.ts:179] |
| 15 | `dart` | `.dart` | `[dart, "format", "$FILE"]` | — | `which("dart", ...)` | [E: packages/core/src/formatter/builtins.ts:180] |
| 16 | `ocamlformat` | `.ml`, `.mli` | `[ocamlformat, "-i", "$FILE"]` | — | 须先向上找到 `.ocamlformat`，再 `which("ocamlformat", ...)` | [E: packages/core/src/formatter/builtins.ts:182] |
| 17 | `terraform` | `.tf`, `.tfvars` | `[terraform, "fmt", "$FILE"]` | — | `which("terraform", ...)` | [E: packages/core/src/formatter/builtins.ts:192] |
| 18 | `latexindent` | `.tex` | `[latexindent, "-w", "-s", "$FILE"]` | — | `which("latexindent", ...)` | [E: packages/core/src/formatter/builtins.ts:193] |
| 19 | `gleam` | `.gleam` | `[gleam, "format", "$FILE"]` | — | `which("gleam", ...)` | [E: packages/core/src/formatter/builtins.ts:194] |
| 20 | `shfmt` | `.sh`, `.bash` | `[shfmt, "-w", "$FILE"]` | — | `which("shfmt", ...)` | [E: packages/core/src/formatter/builtins.ts:195] |
| 21 | `nixfmt` | `.nix` | `[nixfmt, "$FILE"]` | — | `which("nixfmt", ...)` | [E: packages/core/src/formatter/builtins.ts:196] |
| 22 | `rustfmt` | `.rs` | `[rustfmt, "$FILE"]` | — | `which("rustfmt", ...)` | [E: packages/core/src/formatter/builtins.ts:197] |
| 23 | `pint` | `.php` | `["./vendor/bin/pint", "$FILE"]` | — | 向上查 `composer.json` 的 `require` 或 `require-dev` 含 `"laravel/pint"`（不调用 `which`） | [E: packages/core/src/formatter/builtins.ts:199] |
| 24 | `ormolu` | `.hs` | `[ormolu, "-i", "$FILE"]` | — | `which("ormolu", ...)` | [E: packages/core/src/formatter/builtins.ts:213] |
| 25 | `cljfmt` | `.clj`, `.cljs`, `.cljc`, `.edn` | `[cljfmt, "fix", "--quiet", "$FILE"]` | — | `which("cljfmt", ...)` | [E: packages/core/src/formatter/builtins.ts:214] |
| 26 | `dfmt` | `.d` | `[dfmt, "-i", "$FILE"]` | — | `which("dfmt", ...)` | [E: packages/core/src/formatter/builtins.ts:215] |

## 扩展名与匹配细节

- `WEB_EXTENSIONS` 完整列表：`.js`、`.jsx`、`.mjs`、`.cjs`、`.ts`、`.tsx`、`.mts`、`.cts`、`.html`、`.htm`、`.css`、`.scss`、`.sass`、`.less`、`.vue`、`.svelte`、`.json`、`.jsonc`、`.yaml`、`.yml`、`.toml`、`.xml`、`.md`、`.mdx`、`.graphql`、`.gql` [E: packages/core/src/formatter/builtins.ts:17]。
- **优先级细节**：在返回的数组中，`oxfmt` 排在 `prettier` 与 `biome` 之前，`ruff` 排在 `uv` 之前，`rubocop` 排在 `standardrb` 之前；首个成功退出的格式化器会终止后续格式化 [E: packages/core/src/formatter/builtins.ts:213]。
- **复合扩展名 caveat**：`htmlbeautifier` 注册了 `".html.erb"`，但 `Formatter.file()` 使用 `path.extname(filepath)`，对 `foo.html.erb` 只返回 `".erb"`（仍能命中 `".erb"` 项）[E: packages/core/src/formatter.ts:61]。
- **`air` 与 `uv` 额外子进程探测**：两者在 `enabled` 阶段通过 `commandOutput()` 调用 `--help`，且在 `input.directory` 下运行并忽略 stdin [E: packages/core/src/formatter/builtins.ts:57]。
- **错误吞并**：所有 `findUp` / `readJson` 探测类格式化器（`prettier`、`oxfmt`、`biome`、`clang-format`、`ruff`、`ocamlformat`、`pint`）在尾部用 `Effect.orElseSucceed(() => disabled)` 处理读取失败 [E: packages/core/src/formatter/builtins.ts:88]。
- **`hasDependency()`** 只检查 `package.json` 的 `dependencies` 与 `devDependencies` 两个字段 [E: packages/core/src/formatter/builtins.ts:255]。

## Sources

- `packages/core/src/formatter/builtins.ts`
- `packages/core/src/formatter.ts`

## 相关

- [integrations.formatters](../subsystems/integrations/formatters.md) — 格式化器子系统装配与触发时机
- [execution.file-access-mutation](../subsystems/execution/file-access-mutation.md) — 本地/远程文件写入目标抽象
- [ref.config-keys](config-keys.md) — `formatter` 配置键覆盖与禁用
