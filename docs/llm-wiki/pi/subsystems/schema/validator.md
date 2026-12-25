---
id: subsys.schema.validator
title: pi-schema 无 eval JSON Schema 构建器与校验器
kind: subsystem
tier: T2
pkg: schema
source:
  - packages/schema/package.json
  - packages/schema/README.md
  - packages/schema/src/index.ts
  - packages/schema/src/types.ts
  - packages/schema/src/builders.ts
  - packages/schema/src/typebox-static.ts
  - packages/schema/src/validator.ts
  - packages/schema/src/compiler.ts
  - packages/schema/src/checks.ts
  - packages/schema/src/annotations.ts
  - packages/schema/src/resolver.ts
  - packages/schema/src/shared.ts
  - packages/schema/src/explain.ts
  - packages/schema/src/coerce.ts
  - packages/schema/src/formats/index.ts
  - packages/chord/src/data/validator.ts
  - packages/ai/src/utils/validation.ts
  - packages/agent/src/types.ts
  - packages/mcp/src/config-schema.ts
  - packages/durable/src/harness/tool.ts
  - packages/coding-agent/src/core/mcp-config-schema.ts
  - apps/roam/src/api/v1/index.ts
symbols:
  - obj
  - str
  - num
  - int
  - bool
  - nul
  - lit
  - arr
  - tuple
  - union
  - oneOf
  - opt
  - Optional
  - map
  - nullable
  - recursive
  - bytes
  - bigint
  - unknown
  - unsafe
  - Static
  - StaticObject
  - compile
  - Validator
  - CoercingValidator
  - equal
  - formats
  - CompileOptions
  - ValidationError
  - ParseResult
  - JsonSchema
  - Check
  - FormatCheck
related:
  - spine.layered-architecture
  - subsys.chord.runtime
  - ref.package-index
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/pi-schema` 是零运行时依赖、无 `eval` 的 JSON Schema（Draft 2020-12 与 Draft 7）构建器与校验器：每个 schema 在 `compile()` 时一次编译为纯 JavaScript 闭包，既可在严格 CSP 下运行，也能直接为 TypeBox 1.x 与普通 JSON Schema 提供快速布尔校验、惰性错误解释与三遍式类型强转。[E: packages/schema/package.json:2][E: packages/schema/src/validator.ts:14][E: packages/schema/src/compiler.ts:75][E: packages/schema/src/builders.ts:19]

## 能回答的问题

- `pi-schema` 为什么不依赖 `new Function` / `eval`，它如何同时保证严格 CSP 兼容性与热路径性能？
- `obj` / `union` / `recursive` / `bytes` / `bigint` 这些构建器生成的 schema 与 TypeBox 1.x 在 `Static<S>` 上如何互通？
- `Validator.check()`、`errors()`、`validate()` 与 `CoercingValidator.coerce()` / `parse()` 的成本与触发时机有何不同？
- `compile()` 如何处理 `$ref`、`$dynamicRef`、`unevaluatedProperties` / `unevaluatedItems` 以及不可信外部 schema 的悬空引用？
- 三遍强转（`dropOptionalNulls` → TypeBox `Value.Convert` → Ajv 风格 `coerceTypes`）分别解决什么问题，冲突时谁优先？
- monorepo 里哪些包消费 `@earendil-works/pi-schema`，各自用来校验什么？

## 职责边界

`@earendil-works/pi-schema`（`1.11.0`）只有两个导出入口：根入口 `.`（构建器、`compile`、`Validator`、`CoercingValidator`、`equal`）和可选入口 `./formats`（21 个 `format` 检查函数），且声明 `sideEffects: false`、无 `dependencies`。[E: packages/schema/package.json:2][E: packages/schema/package.json:3][E: packages/schema/package.json:8][E: packages/schema/package.json:14][E: packages/schema/package.json:20] 不需要 `format` 校验的调用方不会打进正则与 IDNA 检查代码。[E: packages/schema/src/formats/index.ts:31]

覆盖范围是 JSON Schema Draft 2020-12（默认）与 Draft 7 的全部校验关键字，外加三个面向非 JSON 运行时值的扩展类型：`bytes`（`Uint8Array`）、`bigint`（`bigint`）和 `undefined`（匹配 TypeBox `Type.Undefined`）。[E: packages/schema/src/types.ts:15][E: packages/schema/src/checks.ts:31][E: packages/schema/src/builders.ts:82][E: packages/schema/src/builders.ts:182] 不支持的 spec 可选项包括 `$vocabulary` 词汇开关、`contentMediaType` / `contentEncoding` 断言，以及 Draft 2019-09 的 `$recursiveRef`；`default` 仅作注解，校验器从不向对象写入默认值。[E: packages/schema/src/compiler.ts:516][E: packages/schema/src/builders.ts:34][E: packages/schema/README.md:201]

## 关键文件

- `packages/schema/src/index.ts`：根入口导出所有构建器、`equal`、类型与 `compile` / `Validator` / `CoercingValidator`。[E: packages/schema/src/index.ts:4][E: packages/schema/src/index.ts:34][E: packages/schema/src/index.ts:36]
- `packages/schema/src/types.ts`：`JsonSchema`、`FormatCheck`、`CompileOptions`、`ParseResult`、`ValidationError`、`SchemaObject`、`Check`。[E: packages/schema/src/types.ts:7][E: packages/schema/src/types.ts:13][E: packages/schema/src/types.ts:34][E: packages/schema/src/types.ts:39][E: packages/schema/src/types.ts:49]
- `packages/schema/src/builders.ts`：生成纯 JSON Schema 数据对象的构建器与 `Static<S>` / `StaticObject<P>` / `Optional`。[E: packages/schema/src/builders.ts:11][E: packages/schema/src/builders.ts:19][E: packages/schema/src/builders.ts:187][E: packages/schema/src/builders.ts:219]
- `packages/schema/src/typebox-static.ts`：零导入读取 TypeBox 1.x 的 `'~kind'` / `'~optional'` / `'~readonly'` / `'~unsafe'` 类型形状。[E: packages/schema/src/typebox-static.ts:10][E: packages/schema/src/typebox-static.ts:28][E: packages/schema/src/typebox-static.ts:62]
- `packages/schema/src/validator.ts`：`compile()` 工厂、`Validator`（惰性构建 `Explainer`）、`CoercingValidator`（惰性构建 `Coercer`）以及带 `RESTART` 重编译的 `compiler()`。[E: packages/schema/src/validator.ts:14][E: packages/schema/src/validator.ts:32][E: packages/schema/src/validator.ts:70][E: packages/schema/src/validator.ts:95]
- `packages/schema/src/compiler.ts`：把 schema 树编成单个闭合检查函数，含 `bareType` 共享叶、类型分组、tagged union 分派与 `annotating()` 分支。[E: packages/schema/src/compiler.ts:75][E: packages/schema/src/compiler.ts:131][E: packages/schema/src/compiler.ts:252][E: packages/schema/src/compiler.ts:401]
- `packages/schema/src/checks.ts`：无编译期状态泄漏的闭合检查工厂、叶检查编码表 `leafOk`、`declaredObject` / `openObject` / `listCheck` / `deepEqual`。[E: packages/schema/src/checks.ts:30][E: packages/schema/src/checks.ts:84][E: packages/schema/src/checks.ts:350][E: packages/schema/src/checks.ts:467][E: packages/schema/src/checks.ts:580]
- `packages/schema/src/annotations.ts`：仅在使用 `unevaluatedProperties` / `unevaluatedItems` 时启用的注解追踪闭包。[E: packages/schema/src/annotations.ts:8][E: packages/schema/src/annotations.ts:56][E: packages/schema/src/annotations.ts:186][E: packages/schema/src/annotations.ts:195]
- `packages/schema/src/resolver.ts`：惰性索引 `$id` / `$anchor` / `$dynamicAnchor` / JSON Pointer 与外部 `schemas` 文档。[E: packages/schema/src/resolver.ts:13][E: packages/schema/src/resolver.ts:19][E: packages/schema/src/resolver.ts:64][E: packages/schema/src/resolver.ts:79]
- `packages/schema/src/shared.ts`：跨 schema 共享正则的 `WeakRef` + `FinalizationRegistry` 缓存。[E: packages/schema/src/shared.ts:10][E: packages/schema/src/shared.ts:24][E: packages/schema/src/shared.ts:26]
- `packages/schema/src/explain.ts`：失败路径遍历器 `Explainer`，生成 JSON Pointer 路径与可读错误，并缓存 `$ref` 子对象错误。[E: packages/schema/src/explain.ts:23][E: packages/schema/src/explain.ts:39][E: packages/schema/src/explain.ts:106][E: packages/schema/src/explain.ts:372]
- `packages/schema/src/coerce.ts`：三遍写时复制强转器 `Coercer`。[E: packages/schema/src/coerce.ts:26][E: packages/schema/src/coerce.ts:47][E: packages/schema/src/coerce.ts:115][E: packages/schema/src/coerce.ts:318]
- `packages/schema/src/formats/index.ts`：21 个标准/常用格式检查的冻结映射（改编自 TypeBox 1.3.27，含 `url` 与 `json-pointer-uri-fragment`）。[E: packages/schema/src/formats/index.ts:31]

## 数据模型

### 构建器与静态类型

所有构建器只返回普通 JSON Schema 对象（运行时无品牌字段，可直接 `JSON.stringify` 或冻结传入 `compile()`），`Schema<T>` 仅通过 `unique symbol` 类型品牌携带值类型。[E: packages/schema/src/builders.ts:7][E: packages/schema/src/builders.ts:11]

| 构建器 | 产出 JSON Schema | `Static<S>` |
| --- | --- | --- |
| `str(options?)` | `{ type: "string", ... }` | `string` |
| `num(options?)` / `int(options?)` | `{ type: "number" }` / `{ type: "integer" }` | `number` |
| `bool()` / `nul()` / `unknown()` | `{ type: "boolean" }` / `{ type: "null" }` / `{}` | `boolean` / `null` / `unknown` |
| `lit(v)` / `oneOf(vs)` | `{ const: v }` / `{ enum: vs }` | 字面量 / 枚举联合 |
| `obj(props, { open? })` | 闭对象（默认 `additionalProperties: false`）；`open: true` 省略 | `StaticObject<P>` |
| `opt(schema)` | `Optional` 实例，仅在 `obj()` 内识别为可选字段 | 属性标为 `?:` |
| `arr(items, opts?)` / `tuple(items)` | `{ type: "array", items }` / `{ prefixItems, items: false, minItems }` | `T[]` / 定长元组 |
| `map(value)` | `{ type: "object", additionalProperties: value }` | `Record<string, T>` |
| `union(schemas)` / `nullable(schema)` | `{ anyOf: [...] }` / `{ anyOf: [schema, { type: "null" }] }` | 联合 / `T \| null` |
| `bytes(opts?)` / `bigint(opts?)` | `{ type: "bytes" }` / `{ type: "bigint" }` | `Uint8Array` / `bigint` |
| `unsafe<T>(schema?)` | 原样返回 `schema`（默认 `{}`） | `T`（不校验） |
| `recursive<T>(id, build)` | `{ ...build({ $ref: id }), $id: id }` | 显式传入的 `T` |

[E: packages/schema/src/builders.ts:44][E: packages/schema/src/builders.ts:60][E: packages/schema/src/builders.ts:65][E: packages/schema/src/builders.ts:82][E: packages/schema/src/builders.ts:87][E: packages/schema/src/builders.ts:92][E: packages/schema/src/builders.ts:97][E: packages/schema/src/builders.ts:102][E: packages/schema/src/builders.ts:110][E: packages/schema/src/builders.ts:121][E: packages/schema/src/builders.ts:129][E: packages/schema/src/builders.ts:134][E: packages/schema/src/builders.ts:146][E: packages/schema/src/builders.ts:154][E: packages/schema/src/builders.ts:162][E: packages/schema/src/builders.ts:177][E: packages/schema/src/builders.ts:182][E: packages/schema/src/builders.ts:187][E: packages/schema/src/builders.ts:197][E: packages/schema/src/builders.ts:219]

`Static<S>` 先检测 `'~kind'` / `'~unsafe'` 以支持 TypeBox 1.x 的常见类型（`String`、`Number`、`Integer`、`Boolean`、`Null`、`BigInt`、`Undefined`、`Unknown`、`Any`、`Literal`、`Array`、`Object` 含 `Optional`/`Readonly`、`Union`、`Record`、`Enum`、`Tuple`），其余 TypeBox 类型退化为 `unknown`；`RecordKey` 识别 TypeBox 的整数/数字键正则并把键推成 `number`。[E: packages/schema/src/builders.ts:19][E: packages/schema/src/typebox-static.ts:10][E: packages/schema/src/typebox-static.ts:16][E: packages/schema/src/typebox-static.ts:28][E: packages/schema/src/typebox-static.ts:62][E: packages/schema/src/typebox-static.ts:83]

### 校验器与选项

`CompileOptions` 接受 `draft`（`"2020-12"` 默认或 `"7"`）、`formats`、`schemas`（跨文档 URI 映射）、`coerce`（布尔，决定返回 `CoercingValidator` 还是 `Validator`）以及 `unresolvedRefs`（`"throw"` 默认或 `"reject"`，后者把悬空 `$ref` 编译为 `false` 并在错误中报 `unresolved reference <ref>`）。[E: packages/schema/src/types.ts:13][E: packages/schema/src/types.ts:15][E: packages/schema/src/types.ts:20][E: packages/schema/src/types.ts:22][E: packages/schema/src/types.ts:24][E: packages/schema/src/types.ts:30][E: packages/schema/src/resolver.ts:79][E: packages/schema/src/explain.ts:108]

`ValidationError` 为 `{ path, keyword, message }`，`path` 是 RFC 6901 JSON Pointer（根为 `""`，`~` 与 `/` 分别转义为 `~0` 与 `~1`）；`ParseResult<T>` 为 `{ ok: true, value }` 或 `{ ok: false, errors }`。[E: packages/schema/src/types.ts:34][E: packages/schema/src/types.ts:39][E: packages/schema/src/explain.ts:372]

## 控制流

### 编译与双模式动态作用域

1. `compile@packages/schema/src/validator.ts:14` 调用 `compileCheck` → `compiler(schema, options)`。[E: packages/schema/src/validator.ts:22][E: packages/schema/src/validator.ts:90]
2. `compiler@packages/schema/src/validator.ts:95` 先以 `dynamic = false` 构造 `Compiler` 并运行 `plain.root()`；大多数 schema 无需维护动态作用域栈。一旦遇到带成对 `$dynamicAnchor` 的 bookended `$dynamicRef`，`bookended()` 抛出模块哨兵 `RESTART`，`compiler()` 立即以 `dynamic = true` 重编。[E: packages/schema/src/validator.ts:96][E: packages/schema/src/validator.ts:101][E: packages/schema/src/compiler.ts:72][E: packages/schema/src/compiler.ts:223]
3. `Compiler.check@packages/schema/src/compiler.ts:101` 按对象引用缓存已编译闭包；仅含 `type` 与中性注解关键字（`NEUTRAL_KEYWORDS`）的子 schema 通过 `bareType()` 直接复用模块级单例闭包；递归环通过 `indirect(slot)` 间接跳转后在缓存中回填真实闭包。[E: packages/schema/src/compiler.ts:105][E: packages/schema/src/compiler.ts:107][E: packages/schema/src/compiler.ts:110][E: packages/schema/src/compiler.ts:131]
4. `Compiler.build@packages/schema/src/compiler.ts:117`：Draft 7 下若节点含 `$ref`，所有同级关键字视为惰性，直接只编译 `$ref`；Draft 2020-12 下若含 `unevaluatedProperties` 或 `unevaluatedItems`，转入 `annotating()` 闭包并外包 `withFreshAnnotations`。[E: packages/schema/src/compiler.ts:118][E: packages/schema/src/compiler.ts:119][E: packages/schema/src/annotations.ts:56]
5. `Compiler.plain@packages/schema/src/compiler.ts:142` 按类型分组编译 `bytes` / `string` / `number|integer|bigint` / `object` / `array`，再由 `inPlace()` 追加 `enum`、`const`、`allOf`、`anyOf`、`oneOf`、`not`、`if`/`then`/`else`、`$ref`、`$dynamicRef`。[E: packages/schema/src/compiler.ts:147][E: packages/schema/src/compiler.ts:165][E: packages/schema/src/compiler.ts:173]
6. 若 `anyOf` / `oneOf` 所有分支都是 `{ const: primitive }`，`constUnion()` 折叠为 `enumCheck`；若所有分支都是具名必填 `const` 标签的对象，`tagged()` 生成按标签直达单分支的 `taggedCheck`；`anyOf()` 还通过 `maskedAnyCheck(typeMask(types), rest)` 把纯类型分支合并进一次 `typeBits` 位掩码测试（`typeBits` 定义于 `checks.ts`）。[E: packages/schema/src/compiler.ts:194][E: packages/schema/src/compiler.ts:252][E: packages/schema/src/compiler.ts:570][E: packages/schema/src/compiler.ts:583][E: packages/schema/src/compiler.ts:591][E: packages/schema/src/checks.ts:198]
7. `Resolver@packages/schema/src/resolver.ts:19` 采用惰性索引：只有首次遇到 `$ref` 或 `$id` 时才遍历 schema 建立 `resources` / `anchors` / `dynamicAnchors`，默认根 base 为 `https://json-schema.invalid/root.json`。[E: packages/schema/src/resolver.ts:13][E: packages/schema/src/resolver.ts:64][E: packages/schema/src/resolver.ts:114]

### 校验热路径与叶检查内联

1. `checks.ts` 的 `TYPE_CHECKS` 与 `leaf()` 把常见叶检查（裸类型、字面量 `const`、≤8 个基本类型 `enum`、类型位掩码、数值/整数区间、字符串长度、正则）登记进 `WeakMap<Check, Leaf>`。[E: packages/schema/src/checks.ts:30][E: packages/schema/src/checks.ts:47][E: packages/schema/src/checks.ts:63]
2. 核心闭/开对象（无 `propertyNames` / `minProperties` / `maxProperties` / `dependent*`）编译为单个 `declaredObject` 闭包：用 `for...in` 枚举键（利用 V8 enum cache）并按声明顺序预测下一槽位 `next`，叶检查通过 `switch` 内联的 `leafOk()` 执行而非间接函数调用。[E: packages/schema/src/checks.ts:84][E: packages/schema/src/checks.ts:350][E: packages/schema/src/compiler.ts:299][E: packages/schema/src/compiler.ts:356]
3. 常见数组（无 `contains` / `uniqueItems`）编译为单个 `listCheck` 闭包，同时做类型守卫、长度边界、`prefixItems` 与 `items` 叶检查。[E: packages/schema/src/checks.ts:467][E: packages/schema/src/compiler.ts:375]
4. `isMultiple()` 对浮点小数转成 `BigInt` 十进制尾数/指数做精确整除判定（避开 `0.0075 / 0.0001` 浮点误差），对 `bigint` 与非整数/0 除数直接返回 `false` 而不抛异常。[E: packages/schema/src/checks.ts:313][E: packages/schema/src/checks.ts:315]

### 惰性错误解释（`Explainer`）

1. `Validator.errors(value)@packages/schema/src/validator.ts:50` 先跑 `this.check(value)`；通过直接返回 `[]`。
2. 首次失败时才构造 `new Explainer(compiler(this.schema, this.options), this.schema)` 并缓存；始终合法的 schema 永不承担解释器开销。[E: packages/schema/src/validator.ts:52]
3. `Explainer.walk@packages/schema/src/explain.ts:55` 按失败路径递归收集 `{ path, keyword, message }`。对 `anyOf`/`oneOf`，标签联合只解释标签命中的分支（标签不合法则报在标签字段路径）；普通联合先挑“声明最多输入对象键”的分支，再按首错路径深度决胜。[E: packages/schema/src/explain.ts:271][E: packages/schema/src/explain.ts:276][E: packages/schema/src/explain.ts:290]
4. `walkRef@packages/schema/src/explain.ts:106` 对 `(target.node, value)` 做单次调用内的错误记忆化（`memo`），防止递归联合对同一子树指数级重复解释；`enum` 错误超过 `LISTED_VALUES = 20` 项时会截断摘要。[E: packages/schema/src/explain.ts:106][E: packages/schema/src/explain.ts:368]

### 三遍写时复制强转（`Coercer`）

`CoercingValidator.coerce(value)` 首次调用时惰性构造 `Coercer`，`parse(value)` 等价于 `validate(coerce(value))`；每遍均按需浅拷贝，无变化时原样返回输入引用。[E: packages/schema/src/validator.ts:79][E: packages/schema/src/validator.ts:85][E: packages/schema/src/coerce.ts:47]

1. **Pass 1 `dropOptionalNulls`**（`coerce.ts:115`）：删除非 `required`、非 `$ref`、且属性 schema 拒绝 `null` 的可选属性上的 `null`（递归覆盖 `properties`、`patternProperties`、`additionalProperties` 的值，但从不删除动态键自身）。[E: packages/schema/src/coerce.ts:115][E: packages/schema/src/coerce.ts:127]
2. **Pass 2 `convertOnly` / `convertNode`**（`coerce.ts:58` / `184`）：移植自 TypeBox 1.3.27 `Value.Convert`，按 `$ref` → `const` → `enum` → `anyOf`/`oneOf` → `allOf` → `type` 顺序取第一个命中的关键字做转换（字符串/数字/整数截断/布尔/`null`/`bigint`/`undefined`/单值包成数组而元组不包/对象属性递归）。`$ref` 与单值包裹数组入口经 `reenter()` 防环并在无截断时按 `(node, value)` 记忆化。[E: packages/schema/src/coerce.ts:68][E: packages/schema/src/coerce.ts:184][E: packages/schema/src/coerce.ts:249]
3. **Pass 3 `coerceTypes`**（`coerce.ts:318`）：补足 Pass 2 遗留的 Ajv `coerceTypes` 风格转换（如 `["integer", "null"]` 联合类型数组）；若值已匹配联合中的某个类型则保持不变。[E: packages/schema/src/coerce.ts:318][E: packages/schema/src/coerce.ts:325]

## 设计动机与权衡

- **无 `eval` 换取普适运行时**：通过闭包组合与叶检查 `switch` 内联，避免 `new Function` 在浏览器 CSP、Edge Worker 与 `--disallow-code-generation-from-strings` 下失效，同时保持编译成本约 20 µs、3,200 个独立 schema 仅占 7.1 MB、浏览器包 gzip 后 8.5 KB（README 基准）。[E: packages/schema/README.md:12][E: packages/schema/README.md:201][E: packages/schema/src/checks.ts:84]
- **与 `build-time standalone` 互补**：构建期生成代码无法验证运行期才出现的 MCP 工具 schema、扩展与用户输入；`pi-schema` 在运行期统一覆盖静态与动态 schema。[E: packages/schema/README.md:296]
- **编译期缓存即丢弃**：检查闭包只捕获各自参数而不持有 `Compiler` 实例，正则走全局 `WeakRef` + `FinalizationRegistry` 缓存（优先 `u` 标志，失败回退无 `u`），长期运行不会泄漏 schema 对象或正则内存。[E: packages/schema/src/shared.ts:10][E: packages/schema/src/shared.ts:24][E: packages/schema/src/compiler.ts:75]
- **Pass 2 先于 Pass 3**：两者冲突时 TypeBox 转换规则胜出，例如必填字符串的 `null` 转为 `"null"` 而非 `""`。[E: packages/schema/src/coerce.ts:440][E: packages/schema/src/coerce.ts:578]
- **不导入 TypeBox**：仅在 `typebox-static.ts` 匹配结构类型，使 `@earendil-works/pi-schema` 保持零运行时依赖，同时平滑承接尚未迁出 TypeBox 的调用方。[E: packages/schema/package.json:2][E: packages/schema/src/typebox-static.ts:10]

## Gotcha

- **可选 `undefined` vs 必填 `undefined`**：`declaredObject` 将可选属性值为 `undefined` 视同缺席；但必填属性若值为 `undefined` 仍算存在，只有其 schema 允许 `undefined`（如 `Type.Undefined()` / `unknown()`）才通过，否则 `Explainer` 报 `missing`。[E: packages/schema/src/checks.ts:350][E: packages/schema/src/explain.ts:183]
- **Draft 7 的 `$ref` 吞没同级关键字**：`draft: "7"` 下只要节点有 `$ref`，`$id` 与其它同级断言关键字全部忽略。[E: packages/schema/src/compiler.ts:118][E: packages/schema/src/resolver.ts:118]
- **`$dynamicRef` 的错误定位是近似值**：`Explainer.walk()` 在原始动态作用域之外检查 `$dynamicRef` 节点，若子步骤未产出明细错误则退回通用的 `$dynamicRef` 失败项。[E: packages/schema/src/explain.ts:55][E: packages/schema/src/explain.ts:101][E: packages/schema/src/explain.ts:102]
- **Draft 7 `items` 数组越界项（`additionalItems`）不参与强转**：`Coercer` 的三遍 `itemSchemaAt()` 均不覆盖 `additionalItems`。[E: packages/schema/src/coerce.ts:393]
- **`number` 只接受有限数值**：`IS_NUMBER` 使用 `Number.isFinite(v)`，拒绝 `NaN` 与 `Infinity`（与 TypeBox 一致）。[E: packages/schema/src/checks.ts:10]
- **无 `format` map 时 `format` 纯属注解**：必须从 `@earendil-works/pi-schema/formats` 导入 `formats` 并传给 `compile(schema, { formats })` 才会校验格式。[E: packages/schema/src/compiler.ts:276][E: packages/schema/src/types.ts:20]
- **`unresolvedRefs: "throw"` 是默认值**：校验来自 MCP server 等外部系统的 schema 时若允许局部引用悬空，应显式传 `unresolvedRefs: "reject"`。[E: packages/schema/src/types.ts:30][E: packages/schema/src/resolver.ts:79]
- **`recursive()` 的 `id` 必须唯一**：同一 schema 树内多个递归定义不能共用 `id`，否则在 `Resolver.resources` 中相互覆盖。[E: packages/schema/src/builders.ts:177]
- **非 JSON 类型需注意序列化边界**：`bytes`、`bigint`、`undefined` 仅用于不经过 JSON 的内存校验，不能直接经 `JSON.stringify` 往返。[E: packages/schema/src/builders.ts:82][E: packages/schema/src/builders.ts:182]
- **单条官方测试差异**：README 记录通过了官方测试集 Draft 2020-12 core 的 1,297/1,298 与 Draft 7 core 的 925/925，带 `formats` 通过 2020-12 format 的 895/895。[E: packages/schema/README.md:7][E: packages/schema/README.md:201]

## 跨包边界

`@earendil-works/pi-schema` 在根构建顺序中位于 `telemetry` 之后、`chord` 之前，零 workspace 依赖，被以下 7 个一阶包/应用直接依赖：

- **`@earendil-works/chord`**：[subsys.chord.runtime](../chord/runtime.md) 的 contract schema 构建器与 `data/validator.ts`（`compile`）基于它实现，消息信封 `link/message.ts` 与 `store/json-column.ts` 也直接复用其类型。[E: packages/chord/src/data/validator.ts:3]
- **`@earendil-works/pi-ai`**：`utils/validation.ts` 使用 `compile(..., { coerce: true, formats })` 与 `CoercingValidator` 强转并校验模型工具调用参数；`providers/{schema-builders,model-schema,compat-schema}.ts` 用构建器描述模型与 compat schema。[E: packages/ai/src/utils/validation.ts:1][E: packages/ai/src/utils/validation.ts:2]
- **`@earendil-works/pi-agent-core`**：`src/types.ts` 引入 `Static` 推导工具参数类型。[E: packages/agent/src/types.ts:17]
- **`@earendil-works/pi-mcp`**：`src/config-schema.ts` 用构建器定义共享 `mcpServers` schema（与消费方共用同一个 `@earendil-works/pi-schema` 实例，因为 `obj()` 按类识别 `Optional`）。[E: packages/mcp/src/config-schema.ts:30]
- **`@earendil-works/pi-durable`**：`src/harness/tool.ts` 用 `compile` + `formats` 校验工具参数，内置工具 `tools/{read,edit,bash,write}.ts` 与 `codemode/` / `signals.ts` 用构建器声明参数与信号 schema。[E: packages/durable/src/harness/tool.ts:15][E: packages/durable/src/harness/tool.ts:16]
- **`@earendil-works/pi-coding-agent`**：`src/core/mcp-config-schema.ts` 基于构建器组合 MCP 配置 schema（v1.2.0 起不再依赖 Chord，但新增了 `pi-schema` 依赖）。[E: packages/coding-agent/src/core/mcp-config-schema.ts:45]
- **`apps/roam`**：`src/api/v1/index.ts` 直接 re-export `* from "@earendil-works/pi-schema"` 供插件使用，`src/config/` 与 `src/plugin-manifest.ts` 用 `compile` 与 `equal` 做配置与清单校验。[E: apps/roam/src/api/v1/index.ts:519]

## Sources

- packages/schema/package.json
- packages/schema/README.md
- packages/schema/src/index.ts
- packages/schema/src/types.ts
- packages/schema/src/builders.ts
- packages/schema/src/typebox-static.ts
- packages/schema/src/validator.ts
- packages/schema/src/compiler.ts
- packages/schema/src/checks.ts
- packages/schema/src/annotations.ts
- packages/schema/src/resolver.ts
- packages/schema/src/shared.ts
- packages/schema/src/explain.ts
- packages/schema/src/coerce.ts
- packages/schema/src/formats/index.ts
- packages/chord/src/data/validator.ts
- packages/ai/src/utils/validation.ts
- packages/agent/src/types.ts
- packages/mcp/src/config-schema.ts
- packages/durable/src/harness/tool.ts
- packages/coding-agent/src/core/mcp-config-schema.ts
- apps/roam/src/api/v1/index.ts

## 相关

- [spine.layered-architecture](../../spine/layered-architecture.md): Pi monorepo 分层与构建顺序，`pi-schema` 位于基础层。
- [subsys.chord.runtime](../chord/runtime.md): Chord contracts 与消息校验基于 `pi-schema` 构建器与 `compile()`。
- [ref.package-index](../../reference/package-index.md): monorepo 各包锁步版本（`1.11.0`）与依赖边界。
