# L2 verification — 4c6fb7cfe8 → b9ab918c62

## Scope facts

- official default branch: `origin/main`
- base: `4c6fb7cfe8c538a668726f6f8b3554098c39faee`
- target: `b9ab918c626ad3dd5edb58de037540f9467def88`
- upstream span: 30 commits; 143 files; +4,870 / -674
- result: 195 verified nodes; 0 added / 0 retired
- upstream releases: v1.0.2 / v1.0.3（产品 **1.0.3** + Unreleased multiline syntax-highlight fix）

## Independent verifier matrix

| Area | Result | Notes |
|---|---|---|
| Azure / catalogs / env / resolver | PASS after L3 | 42 factories；id `azure`；Responses 在 `buildParams` 写 deployment，Completions 才走 `withDeploymentName`。缺 endpoint 是同步抛，不是 stream 返回之后。生成器不覆盖 `deepseek-v4-pro` 的 `api`。旧 provider id 不映射，回落字符串是 `model no longer exists`。 |
| sampling | PASS after L3 | 合并顺序 `model.samplingParams` → thinking-level map → request。Codex body 仍不写。`reasoningSummary` 只有 truthy 才取 `medium`，`null` 落到 `off`。 |
| OAuth | PASS after L3 | `signal` 只取消等锁；refresh 开始后用 15s timeout 并经 `modify` 落盘。`setRuntimeApiKey` 的 catalog refresh 是 `allowNetwork: false`。 |
| durable | PASS after L3 | progress 默认 100ms；read 仍是有界 `scanLines`；provider session UUID 按 conversation 新建。polling magic 补全到 12 项。`defineTask` 在 `tasks.ts`。 |
| output files / bash | PASS after L3 | `0o600` + `wx`。`image()` 路径插在 image block 前。非零退出返回 `isError`，`exitCode === null` 才 throw。 |
| keys / version / interactive | PASS after L3 | Home/End → editor line start/end；Ctrl+Home/End → transcript。死终端 `exit(129)` 不记 crash。公开包 1.0.3。 |

## Catalog audit

对照 `b9ab918c62`：

- runtime providers: **42**（`azureProvider()` 替换 `azureOpenAIResponsesProvider()`，调用数不变）
- static model buckets: **42**（shard 改为 `azure.models.ts`）
- env: **110**（`AZURE_OPENAI_*` 名字不变，读取改到 `azure-openai-config.ts`）
- keybindings: **90**
- built-in tools: 8

## Confirmed errors that L2 found (L3 re-checked against source)

- Responses 缺 endpoint 被写成 stream 返回之后才抛
- model catalog 把 `flattenChatModelCatalog` 写成 `flattenModelCatalog(provider, values)`
- `AZURE_OPENAI_API_KEY` 的 `[E]` 落在名字表或 `id: "azure"` 行
- `reasoningSummary: null` 被写成 thinking level `medium`
- durable polling 清单少了 Lustre / GPFS / Ceph / OpenAFS / kAFS / sdcardfs
- `defineTask` 被放进 `define.ts`
- bash 非零退出被写成 throw
- 若干 `[E]` 偏到相邻行（install `kind`、key modifier 常量、package.json 依赖行、experimental session 路径）
- Radius 过时注释不能当 `[E]`（块注释行）。L3 第二轮改成 `[I]`，代码证据改到 `export { radiusProvider }`

## Second pass

`_staging/l2-b9ab918c62-confirm.md`：12 条上一轮 FAIL 的修复 `l2_fixes_hold=true`。

## Remaining nits

- 机械 SHA 页未逐页 L2。精确 rebase 改了 3158 条行号相同的 `[E]`；240 条非精确匹配未自动改，其中行号真正移动的都落在本轮重写页里。
- 未安装上游 `node_modules`，未跑 runtime tests。
- `packages/ai/src/providers/data/azure.json` 被 gitignore，逐模型字段没有从生成 JSON 重读。
