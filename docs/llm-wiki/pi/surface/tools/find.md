---
id: surface.tools.find
title: find 文件查找工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/find.ts
  - packages/coding-agent/src/core/tools/renderers/find.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/tools/path-utils.ts
  - packages/coding-agent/src/core/tools/truncate.ts
  - packages/coding-agent/src/utils/tools-manager.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/types.ts
  - packages/agent/src/agent-loop.ts
  - packages/coding-agent/test/tools.test.ts
symbols:
  - createFindTool
  - createFindToolDefinition
  - relativizeFindResultPath
  - FindToolInput
  - FindToolDetails
  - FindOperations
related:
  - subsys.coding-agent.output-truncation
  - subsys.coding-agent.path-resolution
  - ref.tools-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `find` 是 pi-coding-agent 的内置文件路径搜索工具: 经 `findExisting(readCandidates(...))` 定位搜索根, 本地使用 `fd`（在 Windows 带 `/` 路径模式上改用 `minimatch` 客户端过滤, 受 `minimatch` 100,000 模式展开上限保护）, 按结果数（默认 1000）或 50KB 截断输出。

## 能回答的问题

- `find` 的 wire name、TypeBox input schema 与默认 limit 是什么?
- `find` 如何处理相对路径模式锚定、`./` 前缀、`.git` 边界和 `--max-results limit + 1`?
- 为什么 Windows 上的路径模式改用 `minimatch`, 模式展开上限是多少?
- `FindToolDetails` 字段与 `FindOperations.glob` 自定义后端有什么差异?

## 1 Identity

`createFindToolDefinition(cwd, options?)` 返回 `ToolDefinition<typeof findSchema, FindToolDetails | undefined>`, `name` 与 `label` 均为 `"find"` [E: packages/coding-agent/src/core/tools/find.ts:71] [E: packages/coding-agent/src/core/tools/find.ts:77] [E: packages/coding-agent/src/core/tools/find.ts:78]。`createFindTool()` 经 `wrapToolDefinition()` 返回 `TypeBoxAgentTool<typeof findSchema>` [E: packages/coding-agent/src/core/tools/find.ts:380] [E: packages/coding-agent/src/core/tools/find.ts:381]。

## 2 用途定位

`find` 按 glob pattern 搜索文件路径并返回相对搜索目录的 POSIX 路径列表, 遵守 `.gitignore`, 按 1000 条结果或 50KB 先到者截断 [E: packages/coding-agent/src/core/tools/find.ts:79]。默认通过 `ensureTool("fd")` 运行 `fd` [E: packages/coding-agent/src/core/tools/find.ts:191] [E: packages/coding-agent/src/utils/tools-manager.ts:339]。

## 3 输入 schema 表

`FindToolInput` 来自 `Static<typeof findSchema>` [E: packages/coding-agent/src/core/tools/find.ts:26] [E: packages/coding-agent/src/core/tools/find.ts:40]。

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---:|---|---|---|
| `pattern` | `string` | 是 | 无 | Windows 下 `\` 归一化为 `/`, 剥离前导 `./` | 相对搜索目录的 glob（无 `/` 时匹配任意深度的文件名） [E: packages/coding-agent/src/core/tools/find.ts:27] [E: packages/coding-agent/src/core/tools/find.ts:223] [E: packages/coding-agent/src/core/tools/find.ts:225]。 |
| `path` | `string` | 否 | `"."` | 经 `findExisting(readCandidates(searchDir || ".", ctx?.cwd || cwd), ...)` 查找 | 搜索目录; 保留前导 `@` 与 Unicode 空格 [E: packages/coding-agent/src/core/tools/find.ts:31] [E: packages/coding-agent/src/core/tools/find.ts:113] [E: packages/coding-agent/src/core/tools/find.ts:114]。 |
| `limit` | `number` | 否 | `1000` | `Math.max(1, Math.floor(limit ?? DEFAULT_LIMIT))`（防止 `fd --max-results 0` 变成无限制） | 最大结果数（`DEFAULT_LIMIT = 1000`） [E: packages/coding-agent/src/core/tools/find.ts:32] [E: packages/coding-agent/src/core/tools/find.ts:42] [E: packages/coding-agent/src/core/tools/find.ts:128]。 |

## 4 输出 & 截断

无匹配返回 `"No files found matching pattern"` 与 `details: undefined` [E: packages/coding-agent/src/core/tools/find.ts:153] [E: packages/coding-agent/src/core/tools/find.ts:328]。`FindToolDetails` 仅含可选 `truncation?: TruncationResult` 与 `resultLimitReached?: number`, 无 `fullOutputPath` [E: packages/coding-agent/src/core/tools/find.ts:44] [E: packages/coding-agent/src/core/tools/find.ts:45] [E: packages/coding-agent/src/core/tools/find.ts:46]。

`fd` 路径和自定义 `glob` 路径都请求 `effectiveLimit + 1` 条结果, 仅当真正出现第 `N+1` 条时才判定 `resultLimitReached = true`（`#7121`） [E: packages/coding-agent/src/core/tools/find.ts:142] [E: packages/coding-agent/src/core/tools/find.ts:160] [E: packages/coding-agent/src/core/tools/find.ts:252] [E: packages/coding-agent/src/core/tools/find.ts:298]。`fd` 路径在 `outputBytes - 1 <= DEFAULT_MAX_BYTES` 内才存入 `storedResults`, 最终调 `truncateHead(..., { maxLines: Number.MAX_SAFE_INTEGER })` 并回填真实 `totalLines` / `totalBytes` [E: packages/coding-agent/src/core/tools/find.ts:166] [E: packages/coding-agent/src/core/tools/find.ts:305] [E: packages/coding-agent/src/core/tools/find.ts:338]。

TUI `renderers/find.ts` 未 expanded 时最多显示 20 行 [E: packages/coding-agent/src/core/tools/renderers/find.ts:46]。

## 5 执行模式

`find` 未设置 `executionMode` 或 `constrainedSampling` [E: packages/coding-agent/src/core/tools/find.ts:76] [E: packages/coding-agent/src/core/tools/find.ts:81]。agent-core 默认 `toolExecution` 为 `"parallel"` [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。

## 6 注册与装配

`tools/index.ts` 将 `find` 纳入 `ToolName`、`allToolNames`、`ToolsOptions`、`createToolDefinition`、`createTool`、read-only preset 与 `createAllToolDefinitions` / `createAllTools`（不在 coding preset 与默认 active set） [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:103] [E: packages/coding-agent/src/core/tools/index.ts:114] [E: packages/coding-agent/src/core/tools/index.ts:132] [E: packages/coding-agent/src/core/tools/index.ts:155] [E: packages/coding-agent/src/core/tools/index.ts:177] [E: packages/coding-agent/src/core/tools/index.ts:190] [E: packages/coding-agent/src/core/tools/index.ts:208] [E: packages/coding-agent/src/core/tools/index.ts:221] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3932]。

## 7 execute() 走读

1. 检查并监听 `AbortSignal`, 取消时调用 `stopChild?.()` 并 reject `Operation aborted` [E: packages/coding-agent/src/core/tools/find.ts:90] [E: packages/coding-agent/src/core/tools/find.ts:104] [E: packages/coding-agent/src/core/tools/find.ts:108]。
2. 调用 `findExisting(readCandidates(searchDir || ".", ctx?.cwd || cwd), customOps ? existing((c) => ops.exists(c)) : localEntry, signal)` 定位搜索根; 自定义 `exists` 需返回 `false` 表示缺失 [E: packages/coding-agent/src/core/tools/find.ts:113] [E: packages/coding-agent/src/core/tools/find.ts:114] [E: packages/coding-agent/src/core/tools/find.ts:115] [E: packages/coding-agent/src/core/tools/find.ts:122]。
3. 若提供 `customOps?.glob`, 校验存在后调用 `ops.glob(pattern, searchPath, { ignore: ["**/node_modules/**", "**/.git/**"], limit: effectiveLimit + 1 })` 并相对化输出 [E: packages/coding-agent/src/core/tools/find.ts:53] [E: packages/coding-agent/src/core/tools/find.ts:131] [E: packages/coding-agent/src/core/tools/find.ts:142] [E: packages/coding-agent/src/core/tools/find.ts:164]。
4. 默认本地路径调用 `ensureTool("fd")`, 起始参数 `["--color=never", "--hidden"]`, 向上查找 `.git`; 若不在 git repo 内则追加 `--no-require-git` 以尊重 `.gitignore` 且不越过嵌套 repo 边界（`#5960`） [E: packages/coding-agent/src/core/tools/find.ts:191] [E: packages/coding-agent/src/core/tools/find.ts:201] [E: packages/coding-agent/src/core/tools/find.ts:209] [E: packages/coding-agent/src/core/tools/find.ts:217]。
5. Windows 且含 `/` 的路径模式改用 `new Minimatch(effectivePattern.replace(/\/\*\*$/, "/**/*"), { dot: true, noext: true, nocase: ignoreCase })`, 启动 `fd -- "" <searchPath>` 并在行回调中匹配与达到上限后 `stopChild()` [E: packages/coding-agent/src/core/tools/find.ts:240] [E: packages/coding-agent/src/core/tools/find.ts:242] [E: packages/coding-agent/src/core/tools/find.ts:249] [E: packages/coding-agent/src/core/tools/find.ts:297] [E: packages/coding-agent/src/core/tools/find.ts:301]。
6. 非 Windows（或无 `/` 模式）传 `--glob --max-results <effectiveLimit + 1>`; 含 `/` 时加 `--full-path`, 相对路径模式会前置转义后的 `searchPath` 以锚定搜索根（`#12066`）并按原 pattern 大小写显式决定 `--ignore-case`, 最后经 `--` 隔离 pattern [E: packages/coding-agent/src/core/tools/find.ts:226] [E: packages/coding-agent/src/core/tools/find.ts:228] [E: packages/coding-agent/src/core/tools/find.ts:232] [E: packages/coding-agent/src/core/tools/find.ts:252] [E: packages/coding-agent/src/core/tools/find.ts:253] [E: packages/coding-agent/src/core/tools/find.ts:258] [E: packages/coding-agent/src/core/tools/find.ts:260] [E: packages/coding-agent/src/core/tools/find.ts:262]。
7. `spawn(fdPath, args)` 收集并相对化结果（`relativizeFindResultPath()`）, 汇总 `resultLimitReached` / `truncation` notices [E: packages/coding-agent/src/core/tools/find.ts:14] [E: packages/coding-agent/src/core/tools/find.ts:268] [E: packages/coding-agent/src/core/tools/find.ts:320] [E: packages/coding-agent/src/core/tools/find.ts:325] [E: packages/coding-agent/src/core/tools/find.ts:345] [E: packages/coding-agent/src/core/tools/find.ts:351]。

## 8 设计动机与 edge

- `minimatch` 展开限制: `packages/coding-agent/package.json` 当前锁定 `"minimatch": "11.0.13"`（自 11.0.9 安全更新起, GHSA-cf2h-pxjq-68xw / GHSA-hqmv-qgp3-jx75 / GHSA-c859-jr93-m5j4）, Windows `find` 中展开超过 100,000 个模式的 glob 会直接报错而非挂起或缓存膨胀 [E: packages/coding-agent/package.json:60] [E: packages/coding-agent/CHANGELOG.md:196] [E: packages/coding-agent/src/core/tools/find.ts:242]。
- 相对路径锚定与 trailing `/**`: 非 Windows 将 `escapedRoot/` 拼在相对路径模式前, 让 `src/*.ts` 只匹配搜索根下的 `src/`; Windows 的 `minimatch` 改写末尾 `/**` 为 `/**/*` 以匹配 `fd` 不把 `src` 目录自身算作命中的语义 [E: packages/coding-agent/src/core/tools/find.ts:242] [E: packages/coding-agent/src/core/tools/find.ts:258]。
- Hidden / `.gitignore` / flag-like pattern / parse error 测试均由 `tools.test.ts` 覆盖 [E: packages/coding-agent/test/tools.test.ts:1267] [E: packages/coding-agent/test/tools.test.ts:1287] [E: packages/coding-agent/test/tools.test.ts:1304] [E: packages/coding-agent/test/tools.test.ts:1312]。

## Sources

- packages/coding-agent/src/core/tools/find.ts
- packages/coding-agent/src/core/tools/renderers/find.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/tools/path-utils.ts
- packages/coding-agent/src/core/tools/truncate.ts
- packages/coding-agent/src/utils/tools-manager.ts
- packages/coding-agent/package.json
- packages/coding-agent/CHANGELOG.md
- packages/agent/src/agent.ts
- packages/agent/src/types.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/test/tools.test.ts

## 相关

- [subsys.coding-agent.output-truncation](../../subsystems/coding-agent/output-truncation.md)
- [subsys.coding-agent.path-resolution](../../subsystems/coding-agent/path-resolution.md)
- [ref.tools-catalog](../../reference/tools-catalog.md)
