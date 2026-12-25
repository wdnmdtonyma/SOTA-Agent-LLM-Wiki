---
id: subsys.ai.model-catalog-publication
title: 模型目录生成与发布管线
kind: subsystem
tier: T2
pkg: ai
source:
 - packages/ai/catalog/generate.ts
 - packages/ai/scripts/model-data.ts
 - packages/ai/scripts/check-model-data.ts
 - scripts/diff-model-catalog.mjs
 - scripts/publish-model-catalog.mjs
 - scripts/model-catalog-protocol.ts
 - scripts/model-catalog-minimum-version.mjs
 - scripts/update-model-catalog-pin.mjs
 - nix/model-catalog.json
 - .github/workflows/publish-model-catalog.yml
 - package.json
 - packages/ai/package.json
 - packages/ai/src/models.generated.ts
symbols:
 - validateBundle
 - buildIndex
 - MODEL_DATA_SCHEMA_VERSION
 - MODEL_CATALOG_SCHEMA_VERSION
 - MINIMUM_PI_VERSION
 - updateModelCatalogPin
related:
 - ref.ai.model-catalog
 - subsys.ai.model-discovery
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.model-catalog-publication` 是独立于 npm package release 的 artifact pipeline：由 `packages/ai/catalog/generate.ts` 生成完整 JSON model bundle（含 typed `.all.json`），经结构校验与最新 release 兼容性检查后，以内容 hash 建不可变 revision 并发布到 S3-compatible R2。同时维护 `nix/model-catalog.json` pin 与本地 schema **v6** 的 `hydrate:model-data`。

## 能回答的问题

- model catalog artifact 包含哪些文件，`models.json` 与 `models.all.json` 有何不同？
- 本地 `hydrate:model-data`（schema v6）与线上 catalog wire protocol（schema v1）是不是同一个版本？
- `MINIMUM_PI_VERSION` 如何保护已发布客户端，当前值是多少？
- 发布前有哪些 schema、provider、shard、model type、model count 与兼容性防线？
- `nix/model-catalog.json` 与 `scripts/update-model-catalog-pin.mjs` 如何为 Nix 构建锁定可水合的 catalog revision？

## 为什么值得独立节点

这条管线横跨 `catalog/generate.ts` CLI、bundle contract、diff 工具、内容寻址存储、最低兼容版本索引（`model-catalog-minimum-version.mjs`）、Nix 构建 pin、CI artifact 传递与欧洲维也纳时间窗口门控，具有独立的故障模式和运维语义 [I]。

## 两套 schema，不要混

本地 generated model data（gitignored `src/providers/data/*.json` + `.manifest.json`）的 schema 是 `MODEL_DATA_SCHEMA_VERSION = 6`。manifest 的 `schemaVersion` 不等于 6 时 `validateModelDataDirectory` 报错并提示从仓库根运行 `npm run hydrate:model-data` [E: packages/ai/scripts/model-data.ts:5] [E: packages/ai/scripts/model-data.ts:225] [E: packages/ai/scripts/model-data.ts:227] [E: packages/ai/scripts/check-model-data.ts:14]。

根 scripts 暴露 `hydrate:model-data` → `packages/ai` 的 `hydrate-model-data`：`node catalog/generate.ts --strict --data-only`。`--data-only` 不能与 JSON catalog 输出组合 [E: package.json:30] [E: packages/ai/package.json:74] [E: packages/ai/catalog/generate.ts:85] [E: packages/ai/catalog/generate.ts:86]。旧脚本 `packages/ai/scripts/generate-models.ts` 已删除。

已发布 catalog 的 wire protocol schema 仍是 `MODEL_CATALOG_SCHEMA_VERSION = 1`，存储前缀 `models/v1`；artifact 分 `"legacy"`（chat-only `models.json`）与 `"typed"`（`.all.json`）[E: scripts/model-catalog-protocol.ts:28] [E: scripts/model-catalog-protocol.ts:29] [E: scripts/model-catalog-protocol.ts:41] [E: scripts/model-catalog-protocol.ts:43]。

## 生成物 contract

根 scripts 提供 `generate:model-catalog`、`diff:model-catalog`、`check:model-catalog`、`check:model-catalog-compat` 与 `update:model-catalog-pin` [E: package.json:32] [E: package.json:33] [E: package.json:34] [E: package.json:36] [E: package.json:37]。`packages/ai/package.json` 的生成命令固定使用 `node catalog/generate.ts --strict --json-only --json-output ../../.artifacts/model-catalog` [E: packages/ai/package.json:75]。

`catalog/generate.ts` 的 CLI 区分 `--strict`、`--data-only`、`--json-only`、`--json-output` 与 `--pretty`，并拒绝无目录的 `--json-only` [E: packages/ai/catalog/generate.ts:59] [E: packages/ai/catalog/generate.ts:64] [E: packages/ai/catalog/generate.ts:68] [E: packages/ai/catalog/generate.ts:72] [E: packages/ai/catalog/generate.ts:76] [E: packages/ai/catalog/generate.ts:85]。

JSON 输出目录重建后包含：聚合 `models.json`（legacy keyed chat catalog）、聚合 `models.all.json`（provider → array of every type）、排序的 `providers.json`、`providers/<id>.json` 与 `providers/<id>.all.json` [E: packages/ai/catalog/generate.ts:276] [E: packages/ai/catalog/generate.ts:277] [E: packages/ai/catalog/generate.ts:278] [E: packages/ai/catalog/generate.ts:280] [E: packages/ai/catalog/generate.ts:281]。

内存里每个 provider 拆为 `chat` / `image` / `classifier` 三个数组，chat 条目在 `buildCatalog()` 末补齐 `type: "chat"`；`jsonAllProviders[providerId]` 依次拼接三类值 [E: packages/ai/catalog/generate.ts:116] [E: packages/ai/catalog/generate.ts:117] [E: packages/ai/catalog/generate.ts:118] [E: packages/ai/catalog/generate.ts:119] [E: packages/ai/catalog/generate.ts:120]。validator 钉死允许类型为 `["chat", "image", "classifier"]` [E: scripts/publish-model-catalog.mjs:33] [E: scripts/publish-model-catalog.mjs:128]。

当前 `models.generated.ts` 含 **44** 个 provider bucket（含 `google-ai-ultra`、`qwen-token-plan-individual-cn` 与 `radius`）[E: packages/ai/src/models.generated.ts:49] [E: packages/ai/src/models.generated.ts:62] [E: packages/ai/src/models.generated.ts:82] [E: packages/ai/src/models.generated.ts:83]。

## 发布前验证

`validateBundle()` 读取 `models.json`、`models.all.json`、`providers.json` 与 shard 目录 [E: scripts/publish-model-catalog.mjs:84] [E: scripts/publish-model-catalog.mjs:86] [E: packages/ai/src/models.generated.ts:49]：

1. `models.json` 与 `models.all.json` 都必须是 object（后者 value 必须是 array）[E: scripts/publish-model-catalog.mjs:95] [E: scripts/publish-model-catalog.mjs:96]。
2. `providers.json` 必须等于 `models.all.json` keys 排序结果，并与 `models.json` keys 一致；至少含 `anthropic`、`openai`、`openrouter` [E: scripts/publish-model-catalog.mjs:31] [E: scripts/publish-model-catalog.mjs:101] [E: scripts/publish-model-catalog.mjs:105]。
3. 每个 provider 的 `.all.json` shard 必须 deep-equal `models.all.json[providerId]` [E: scripts/publish-model-catalog.mjs:117] [E: scripts/publish-model-catalog.mjs:118] [E: scripts/publish-model-catalog.mjs:120]。
4. 每个 entry 须满足 `model.provider === providerId`、`model.type` 属于 `chat|image|classifier`，且 `` `${type}:${id}` `` 在同一 provider 内唯一 [E: scripts/publish-model-catalog.mjs:125] [E: scripts/publish-model-catalog.mjs:128] [E: scripts/publish-model-catalog.mjs:131]。
5. legacy `models.json[providerId]` 与 `providers/<id>.json` 必须恰好是 chat projection [E: scripts/publish-model-catalog.mjs:80] [E: scripts/publish-model-catalog.mjs:140] [E: scripts/publish-model-catalog.mjs:144]。
6. shard 文件名必须恰好是每个 provider 的 `.json` + `.all.json`；chat model 数少于 `MINIMUM_MODEL_COUNT`（500）时拒绝发布 [E: scripts/publish-model-catalog.mjs:32] [E: scripts/publish-model-catalog.mjs:149] [E: scripts/publish-model-catalog.mjs:154]。

校验通过后，revision 是 **`models.all.json` 原始 bytes** 的 SHA-256，格式 `sha256-<digest>` [E: scripts/publish-model-catalog.mjs:160] [E: scripts/publish-model-catalog.mjs:173]。

## Versioned storage、MINIMUM_PI_VERSION 与 index

存储前缀为 `models/v1`；当前 `MINIMUM_PI_VERSION` 已抽离至 `scripts/model-catalog-minimum-version.mjs` 并设为 **`"1.7.1"`**（起因是 OpenRouter 图像模型拆分 `openrouter-chat-images` 与 `openrouter-images`，更早客户端仅实现旧 `openrouter-images`）[E: scripts/model-catalog-protocol.ts:29] [E: scripts/model-catalog-minimum-version.mjs:13] [E: scripts/publish-model-catalog.mjs:24]。

immutable revision objects 使用一年 `immutable` cache；mutable `models/v1/index.json` 使用 `no-store` [E: scripts/publish-model-catalog.mjs:29] [E: scripts/publish-model-catalog.mjs:30]。`buildIndex()` 按 `MINIMUM_PI_VERSION` 替换并按 semver 排序；上传完所有对象后才最后替换 mutable index，且已在 default 与当前 minimum 条目指向同一 revision 时幂等退出 [E: scripts/publish-model-catalog.mjs:237] [E: scripts/publish-model-catalog.mjs:297] [E: scripts/publish-model-catalog.mjs:299] [E: scripts/publish-model-catalog.mjs:319]。

## Nix catalog pin

`nix/model-catalog.json` 记录一个不可变 `revision`（当前为 `sha256-109c544c66d7ceeec93957d423b614d61b72d4973edd8f45ca67ebeb7c090fb3`），供 Nix 离线构建水合模型数据 [E: nix/model-catalog.json:2]。

`scripts/update-model-catalog-pin.mjs` 的 `updateModelCatalogPin(root, { ifStale })`：

1. 拉取 `https://pi.dev/api/models?types=chat,image,classifier`（**不**发送 `pi-version`，确保取到 `main` 对应的最新 catalog）并校验响应字节的 SHA-256 与 `x-pi-model-catalog-revision` 响应头一致 [E: scripts/update-model-catalog-pin.mjs:12] [E: scripts/update-model-catalog-pin.mjs:34] [E: scripts/update-model-catalog-pin.mjs:36] [E: scripts/update-model-catalog-pin.mjs:40]。
2. 从不可变 revision URL 拉取字节并用 `hydrateModelCatalogBytes(..., { validateOnly: true })` 预验证能否水合当前 checkout [E: scripts/update-model-catalog-pin.mjs:20] [E: scripts/update-model-catalog-pin.mjs:76] [E: scripts/update-model-catalog-pin.mjs:105]。
3. `--if-stale` 模式下，仅当现有 pin 可水合且 `provider/type/api` model group 集合与 live catalog 完全一致时保留旧 pin，否则更新 `nix/model-catalog.json` [E: scripts/update-model-catalog-pin.mjs:54] [E: scripts/update-model-catalog-pin.mjs:94] [E: scripts/update-model-catalog-pin.mjs:115] [E: scripts/update-model-catalog-pin.mjs:125]。

## CI、artifact handoff 与发布时间

workflow 的 `generate` job 用 `fetch-depth: 0` checkout，执行 `generate:model-catalog`、`check:model-catalog`（dry-run）以及 **`check:model-catalog-compat`**（对照最新 release git tag 检查兼容性），然后上传 14 天保留期的 `model-catalog-json` artifact [E: .github/workflows/publish-model-catalog.yml:47] [E: .github/workflows/publish-model-catalog.yml:53] [E: .github/workflows/publish-model-catalog.yml:65] [E: .github/workflows/publish-model-catalog.yml:68] [E: .github/workflows/publish-model-catalog.yml:73] [E: .github/workflows/publish-model-catalog.yml:75]。

`publish` job 依赖 `generate` artifact，运行在 `pi-model-upload` 环境并用 `publish-model-catalog-r2` concurrency group 串行化 [E: .github/workflows/publish-model-catalog.yml:83] [E: .github/workflows/publish-model-catalog.yml:85] [E: .github/workflows/publish-model-catalog.yml:87] [E: .github/workflows/publish-model-catalog.yml:88] [E: .github/workflows/publish-model-catalog.yml:89]。`schedule` 在工作日 UTC 8–13 点 `:17` 触发候选，真正上传受 `Europe/Vienna` 时间门控：工作日 10:00–15:00，scheduled 仅允许 `10:17`、`12:17`、`14:17`；`workflow_dispatch` 且 `publish: true` 可绕过窗口 [E: .github/workflows/publish-model-catalog.yml:22] [E: .github/workflows/publish-model-catalog.yml:134] [E: .github/workflows/publish-model-catalog.yml:137] [E: .github/workflows/publish-model-catalog.yml:138] [E: .github/workflows/publish-model-catalog.yml:152]。

## 本地 diff 工具

`scripts/diff-model-catalog.mjs` 建立 detached `HEAD` worktree，自动检测基线是否已迁至 `packages/ai/catalog/generate.ts`（兼容回退旧路径），分别以 `--strict --json-only` 生成基线与当前 worktree catalog 并比较差异 [E: scripts/diff-model-catalog.mjs:65] [E: scripts/diff-model-catalog.mjs:67] [E: scripts/diff-model-catalog.mjs:163]。

## Gotcha

- 本地 data schema 是 **v6**，published catalog protocol 是 **v1**，不要混淆 [E: packages/ai/scripts/model-data.ts:5] [E: scripts/model-catalog-protocol.ts:28]。
- dry-run 仍会在 `--input` 目录写入 `publication.json`，随后在上传前退出 [E: scripts/publish-model-catalog.mjs:281] [E: scripts/publish-model-catalog.mjs:284]。
- `MINIMUM_PI_VERSION` 设为 `"1.7.1"`，其注释记录了历次破坏性元数据变更节点（`1.2.1` kimi-coding、`1.5.3` Chat Completions `supportsDeveloperRole`、`1.7.1` OpenRouter 图像 API 拆分）[E: scripts/model-catalog-minimum-version.mjs:13]。
- `publish-model-catalog.yml` 对 `HEAD` 之外的 `models.all.json` 外部上游仍是运行时快照，`sourceCommit` 只绑定生成代码而非上游数据本身 [I]。

## 跨包边界

[ref.ai.model-catalog](../../reference/model-catalog.md) 记录静态结构 bucket；[subsys.ai.model-discovery](model-discovery.md) 描述 `catalog/` 构建规则与 runtime 查询/刷新；本节点停在 artifact 产生、兼容性门控、Nix pin 与 R2 发布边界。

## Sources

- packages/ai/catalog/generate.ts
- packages/ai/scripts/model-data.ts
- packages/ai/scripts/check-model-data.ts
- scripts/diff-model-catalog.mjs
- scripts/publish-model-catalog.mjs
- scripts/model-catalog-protocol.ts
- scripts/model-catalog-minimum-version.mjs
- scripts/update-model-catalog-pin.mjs
- nix/model-catalog.json
- .github/workflows/publish-model-catalog.yml
- package.json
- packages/ai/package.json
- packages/ai/src/models.generated.ts

## 相关

- [ref.ai.model-catalog](../../reference/model-catalog.md): 当前 commit 的逐 model structural catalog。
- [subsys.ai.model-discovery](model-discovery.md): `catalog/` 构建管线与 runtime provider catalog 查询/刷新。
