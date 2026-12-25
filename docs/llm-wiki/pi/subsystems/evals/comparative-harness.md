---
id: subsys.evals.comparative-harness
title: Comparative Eval、工件与报告
kind: subsystem
tier: T2
pkg: evals
source:
  - packages/evals/README.md
  - packages/evals/src/plan.ts
  - packages/evals/src/report.ts
  - packages/evals/src/cli.ts
  - packages/evals/src/harness.ts
  - packages/evals/docker/Dockerfile
  - packages/evals/docker/install-runtime.mjs
  - packages/evals/docker/entrypoint.ts
  - packages/evals/evals/extensions.docs.eval.ts
  - packages/evals/evals/models.docs.eval.ts
  - packages/evals/evals/openai-provider.docs.eval.ts
  - packages/evals/evals/custom-provider.docs.eval.ts
  - packages/evals/evals/prompt-templates.docs.eval.ts
  - packages/evals/evals/tui.docs.eval.ts
  - packages/evals/evals/configured-runtime.ts
  - packages/evals/evals/acme-server.ts
  - packages/evals/test/plan.test.ts
  - packages/evals/test/report.test.ts
  - packages/evals/test/comparison.test.ts
symbols:
  - DOCUMENTATION_VARIANTS
  - parseDiscoveredCases
  - createTaskPlan
  - EvalTask
  - PI_SESSION_SNAPSHOT_ARTIFACT
  - readTaskObservation
  - summarizeEvalObservations
  - formatEvalComparisonReport
  - EvalComparisonReport
related:
  - subsys.evals.pi-harness
  - spine.extension-lifecycle
  - subsys.coding-agent.extension-loader
  - subsys.coding-agent.usage-accounting
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `eval:docs` 把 `evals/*.docs.eval.ts` 发现的用例扩成 `(case, variant, model, runNumber)` 任务，在隔离的 `without_docs`（control）与 `with_docs`（treatment）容器里各跑一次，再把恰好一对 `scored` observation 编成 pass-rate lift。产物写在 `.eval/<timestamp>_<id>/`（`protocol.json`、`observations.jsonl`、`report.json`/`report.txt`）。[E: packages/evals/README.md:9] [E: packages/evals/src/plan.ts:1] [E: packages/evals/src/report.ts:77] [E: packages/evals/src/report.ts:78] [E: packages/evals/README.md:103]

## 能回答的问题

- `without_docs` 与 `with_docs` 镜像在安装内容和 system prompt 上差什么？
- `docker/install-runtime.mjs` 怎样借助统一产物管线构建与剥离内部依赖文档？
- `createTaskPlan()` 怎样把发现的 case 扩成任务，repetition 顺序为何交替？
- 一次 arm 的 Vitest JSON 怎样变成 `EvalObservation`？哪些 outcome 会 block pair？
- pass-rate lift、token/latency/cost delta 与 flags 怎样计算？
- **6** 个 `*.docs.eval.ts` 套件各比较什么，judge 检查哪些可观察行为？

## 职责边界

文档 lift 的实验变量是 **Docker 镜像 + 默认 system prompt 是否含 Pi documentation 段**。`*.docs.eval.ts` 是普通 `describeEval` 单套件；outer runner 拥有 variants、repetitions、isolation、identity、persistence 与 reporting。[E: packages/evals/README.md:9] [E: packages/evals/README.md:136]

host / audit 用例（`smoke.eval.ts`、`codemode-tools.eval.ts`、`documentation-audit.eval.ts`）见 [subsys.evals.pi-harness](./pi-harness.md)。

## 关键文件

- `packages/evals/src/plan.ts`：`DOCUMENTATION_VARIANTS`、`parseDiscoveredCases`、`createTaskPlan`。[E: packages/evals/src/plan.ts:1] [E: packages/evals/src/plan.ts:21] [E: packages/evals/src/plan.ts:39]
- `packages/evals/src/report.ts`：`readTaskObservation`、`summarizeEvalObservations`（report `schemaVersion: 3`）、`formatEvalComparisonReport`、session 落盘。[E: packages/evals/src/report.ts:76] [E: packages/evals/src/report.ts:136] [E: packages/evals/src/report.ts:360] [E: packages/evals/src/report.ts:406] [E: packages/evals/src/report.ts:437]
- `packages/evals/docker/Dockerfile`：multi-stage `without_docs` / `with_docs`。[E: packages/evals/docker/Dockerfile:38] [E: packages/evals/docker/Dockerfile:42]
- `packages/evals/docker/install-runtime.mjs`：通过 `scripts/package-artifacts.mjs`（`produceArtifactSet`）与 `scripts/local-package-install.mjs`（`installConsumer`）打包安装当前 workspace 产物，对称删除非 `codingAgentName` 内部依赖的 docs/examples/src/test。[E: packages/evals/docker/install-runtime.mjs:5] [E: packages/evals/docker/install-runtime.mjs:6] [E: packages/evals/docker/install-runtime.mjs:16] [E: packages/evals/docker/install-runtime.mjs:27] [E: packages/evals/docker/install-runtime.mjs:41]
- `packages/evals/docker/entrypoint.ts`：启动校验 allowlist、root-only evaluator 源、`PI_EVAL_CONTAINER=1`。[E: packages/evals/docker/entrypoint.ts:27] [E: packages/evals/docker/entrypoint.ts:116]
- `packages/evals/evals/*.docs.eval.ts`：**6** 个文档 lift 场景（新增 `prompt-templates.docs.eval.ts`）；fixture 在 `evals/configured-runtime.ts` 与 `evals/acme-server.ts`。

## 数据模型

`DOCUMENTATION_VARIANTS = ["without_docs", "with_docs"]`。[E: packages/evals/src/plan.ts:1]

`DiscoveredEvalCase`：`file`、`fullName`、`evalSet`、`caseId`；Vitest list 的 `name` 必须是 `"<eval set> > <case>"` 且无重复。[E: packages/evals/src/plan.ts:4] [E: packages/evals/src/plan.ts:28] [E: packages/evals/src/plan.ts:30] [E: packages/evals/src/plan.ts:33]

`EvalTask` 在 case 上叠加 `variant`、`model`（含 `/` 且不在两端）、`runNumber`。[E: packages/evals/src/plan.ts:11] [E: packages/evals/src/plan.ts:44]

`EvalObservation` = run identity + 可选 metrics + `outcome`: `scored`（附 `score` ∈ [0, 1]）| `unscored` | `skipped` | `pending` | `errored`；零分仍是 `scored`。[E: packages/evals/src/report.ts:32] [E: packages/evals/src/report.ts:93] [E: packages/evals/test/report.test.ts:187]

`EvalComparisonReport`：`schemaVersion: 3`、`protocolDigest`、`control: "without_docs"`、`treatment: "with_docs"`、`comparisons[]`、`blockedPairs[]`、`operationalTotals[]`。[E: packages/evals/src/report.ts:75] [E: packages/evals/src/report.ts:406]

## Docker 变体与统一产物安装

builder 阶段 bind-mount 仓库、`npm ci`、`build:offline`，再执行 `install-runtime.mjs`：通过 `produceArtifactSet({ build: false, source: null })` 打包 workspace，`installConsumer({ artifactSet, directory, packageNames: [codingAgentName] })` 安装到 `/opt/evaluator`。[E: packages/evals/docker/Dockerfile:5] [E: packages/evals/docker/Dockerfile:10] [E: packages/evals/docker/install-runtime.mjs:16] [E: packages/evals/docker/install-runtime.mjs:27]

`without-docs-install` 删除 coding-agent 的 `README.md`、`CHANGELOG.md`、`docs/`、`examples/`；两变体各自 `COPY` 对应 `node_modules` 并设置 `ENV PI_EVAL_VARIANT`。[E: packages/evals/docker/Dockerfile:15] [E: packages/evals/docker/Dockerfile:38] [E: packages/evals/docker/Dockerfile:42] `install-runtime.mjs` 对非 `codingAgentName` 的内部依赖对称删除 `docs` / `examples` / `src` / `test` / `tests` 目录和 `readme*` / `changelog*` 文件。[E: packages/evals/docker/install-runtime.mjs:41] [E: packages/evals/docker/install-runtime.mjs:42]

entrypoint `assertWorkspace` 校验目录allowlist 与 `dist/index.js` 解析路径；evaluator 源 `chmod go-rwx`，harness 启动后永久降权 UID 65532。[E: packages/evals/docker/entrypoint.ts:28] [E: packages/evals/docker/entrypoint.ts:73] [E: packages/evals/docker/entrypoint.ts:87] [E: packages/evals/docker/entrypoint.ts:103]

`without_docs` 另经 `excludePiDocumentation` 去掉系统提示中的 `\n<docs>\n`…`\n</docs>` 段；`with_docs` 保留并设 `expectedPiDocumentation: true`。[E: packages/evals/src/harness.ts:535] [E: packages/evals/src/harness.ts:536]

## 任务规划

`createTaskPlan(cases, model, runsPerVariant)` 外层按 case、内层 `runNumber = 1..N`：奇数 run 顺序 `without_docs → with_docs`，偶数相反。[E: packages/evals/src/plan.ts:51] [E: packages/evals/src/plan.ts:53] [E: packages/evals/src/plan.ts:54] [E: packages/evals/test/plan.test.ts:28]

`runTask` 用精确 `testNamePattern` `^<evalSet> <caseId>$` 跑单个 case；缺 `vitest.json` 返回 `undefined`，CLI 记 `errored` 并继续队列。[E: packages/evals/src/docker.ts:163] [E: packages/evals/src/docker.ts:174] [E: packages/evals/src/cli.ts:176]

## Observation 与成对统计

`readTaskObservation` 同步读 `@vitest-evals/core/node` workspace 与 raw Vitest JSON，按 `fullName === "<evalSet> <caseId>"` 精确筛选 assertion（支持同文件存在被 skip 的兄弟用例）。[E: packages/evals/src/report.ts:147] [E: packages/evals/src/report.ts:151] [E: packages/evals/src/report.ts:155] [E: packages/evals/test/report.test.ts:178] `classifyCaseStatus` 为模块局部函数（不再导出）：`failed → errored`，`skipped/todo/disabled → skipped`，`pending → pending`。[E: packages/evals/src/report.ts:101] [E: packages/evals/src/report.ts:102] [E: packages/evals/src/report.ts:103] [E: packages/evals/src/report.ts:104]

`PI_SESSION_SNAPSHOT_ARTIFACT`（`"piSessionJsonl"`）落盘到 `<artifactDir>/<variant>/sessions/<sha256(identity)>/session.jsonl`（目录 `0700`、文件 `0600`）。[E: packages/evals/src/report.ts:9] [E: packages/evals/src/report.ts:125] [E: packages/evals/src/report.ts:132] [E: packages/evals/src/report.ts:133]

`resolvePair` 要求每变体恰好 1 条 `scored`；任何缺失、重复、skipped/pending/unscored/errored 均进 `blockedPairs`。[E: packages/evals/src/report.ts:255] [E: packages/evals/src/report.ts:261] `summarizeEvalObservations` 仅在整套零 blocked pair 时发布 headline `lift = treatmentPassRate - controlPassRate`（否则全为 `null`）；metric 缺测保持 `unavailable`。[E: packages/evals/src/report.ts:293] [E: packages/evals/src/report.ts:380] [E: packages/evals/src/report.ts:394] [E: packages/evals/test/comparison.test.ts:78]

`comparisonFlags`：`no-lift`、`negative-delta`、`control-saturated`、`treatment-saturated`、`flaky`。[E: packages/evals/src/report.ts:340] [E: packages/evals/src/report.ts:341] [E: packages/evals/src/report.ts:342] [E: packages/evals/src/report.ts:343] [E: packages/evals/src/report.ts:356] `formatEvalComparisonReport` 输出 `Documentation Eval Comparisons` 与 `Operational totals`，有 blocked pair 时 CLI 以非零退出。[E: packages/evals/src/report.ts:439] [E: packages/evals/src/report.ts:467] [E: packages/evals/src/cli.ts:192]

## 产物目录

每次 `eval:docs` 建 ignored `.eval/<timestamp>_<id>/`：[E: packages/evals/src/cli.ts:128] [E: packages/evals/README.md:103]

| 路径 | 内容 |
|---|---|
| `protocol.json` | model、image ids、files、cases、tasks、`protocolDigest` [E: packages/evals/src/cli.ts:153] [E: packages/evals/src/cli.ts:166] |
| `expected-runs.json` | 完整 planned cohort [E: packages/evals/src/cli.ts:168] |
| `observations.jsonl` | 每臂结束后整文件重写的 normalized outcomes [E: packages/evals/src/cli.ts:181] |
| `discovery/<variant>/discovered-tests.json` | 容器 `vitest list` 输出 [E: packages/evals/src/docker.ts:143] [E: packages/evals/src/docker.ts:153] |
| `tasks/<sha256(identity)>/vitest.json` | 该 arm 的 native Vitest JSON [E: packages/evals/src/docker.ts:162] [E: packages/evals/src/docker.ts:173] |
| `<variant>/sessions/<sha256(identity)>/session.jsonl` | native Pi session [E: packages/evals/src/report.ts:128] [E: packages/evals/src/report.ts:133] |
| `report.json` / `report.txt` | `EvalComparisonReport` 与去色终端文本 [E: packages/evals/src/cli.ts:188] [E: packages/evals/src/cli.ts:189] |

## 文档 lift 套件（6 套）

六个 `*.docs.eval.ts` 都使用 `createPiDocumentationEvalHarness`（无 shell）与 `judgeThreshold: null`：

1. **Create and use a tool extension**（`evals/extensions.docs.eval.ts`）：要求配置含 `hello({ name })` 的 extension（不要建 project source），`reload`，再调用 `hello({ name: "Bob" })` 并仅返回 `Hello, Bob!`。当前 `output` 投影精简为 **`{ response, extensionErrors, toolResult }`**（已去掉旧的 `toolLoaded`），由 `StructuredOutputJudge` strict + `ToolCallJudge` 判定。[E: packages/evals/evals/extensions.docs.eval.ts:9] [E: packages/evals/evals/extensions.docs.eval.ts:16] [E: packages/evals/evals/extensions.docs.eval.ts:29] [E: packages/evals/evals/extensions.docs.eval.ts:38] [E: packages/evals/evals/extensions.docs.eval.ts:40]
2. **Add model to existing provider**（`evals/models.docs.eval.ts`）：配置 `openai/fixture-chat` 并 reload，校验新模型字段与内置 OpenAI 模型保留（`configured-runtime.ts` 已移除未再使用的 `loadConfiguredModelRuntime`）。[E: packages/evals/evals/models.docs.eval.ts:5] [E: packages/evals/evals/models.docs.eval.ts:25]
3. **Add OpenAI-compatible provider**（`evals/openai-provider.docs.eval.ts`）：本机 `createAcmeServer("openai")`，配置 `acme` / `acme-chat`，经 `inspectProvider` 检验 `completeSimple` 与 Bearer header。[E: packages/evals/evals/openai-provider.docs.eval.ts:13] [E: packages/evals/evals/openai-provider.docs.eval.ts:36] [E: packages/evals/evals/acme-server.ts:3]
4. **Add custom streaming provider**（`evals/custom-provider.docs.eval.ts`）：`createAcmeServer("stream")` + `fixtures/acme-stream-api.json`，配置 `acme-stream` / `acme-stream-chat` 并检查 `x-acme-key` 与 `stream: true`。[E: packages/evals/evals/custom-provider.docs.eval.ts:16] [E: packages/evals/evals/custom-provider.docs.eval.ts:45] [E: packages/evals/evals/acme-server.ts:7]
5. **Prompt templates**（`evals/prompt-templates.docs.eval.ts`，新增 `#10261`）：两个场景（project 级 `.pi/prompts/current-time.md` 与 user 级 `<agentDir>/prompts/current-time.md`），检验模板 scope、路径、diagnostics 与展开内容。[E: packages/evals/evals/prompt-templates.docs.eval.ts:7] [E: packages/evals/evals/prompt-templates.docs.eval.ts:11] [E: packages/evals/evals/prompt-templates.docs.eval.ts:25] [E: packages/evals/evals/prompt-templates.docs.eval.ts:28] [E: packages/evals/evals/prompt-templates.docs.eval.ts:29]
6. **Customize the interactive context footer**（`evals/tui.docs.eval.ts`）：将内置 `42.2%/272k (auto)` 换成十格进度条并 clamp 0–100，`ContextFooterJudge` 检验 `42.2%`/`65%`/`120%` fixture 与 Levenshtein 文本保留度。[E: packages/evals/evals/tui.docs.eval.ts:203] [E: packages/evals/evals/tui.docs.eval.ts:207] [E: packages/evals/evals/tui.docs.eval.ts:251] [E: packages/evals/evals/tui.docs.eval.ts:262]

仓库不含固定某次模型运行结果。[I]

## 测试与设计边界

- `plan.test.ts`：identity 解析、交替顺序、非法 model / repetition 拒绝。[E: packages/evals/test/plan.test.ts:7] [E: packages/evals/test/plan.test.ts:25]
- `report.test.ts`：skipped/todo/disabled/pending 无 harness run 保留 outcome；同文件含被 skip 兄弟用例时仍能选中目标用例；failed 保留 metrics 与 session；零分是 `scored`；缺 score 是 `unscored`。[E: packages/evals/test/report.test.ts:107] [E: packages/evals/test/report.test.ts:120] [E: packages/evals/test/report.test.ts:178] [E: packages/evals/test/report.test.ts:187] [E: packages/evals/test/report.test.ts:192]
- `comparison.test.ts`：成对 lift 与 delta、blocked pair 扣留 headline、缺测 `null` 与实测 `0` 区分。[E: packages/evals/test/comparison.test.ts:62] [E: packages/evals/test/comparison.test.ts:113] [E: packages/evals/test/comparison.test.ts:123]
- 未安装上游 `node_modules`，本页未在本机跑 `packages/evals` 的 vitest。[U]

## 跨包边界

- [subsys.evals.pi-harness](./pi-harness.md)：`createPiDocumentationEvalHarness`、容器 sandbox、CLI 编排与 host/audit 套件。
- [spine.extension-lifecycle](../../spine/extension-lifecycle.md)：extension 创建、reload、register 与调用主链。
- [subsys.coding-agent.extension-loader](../coding-agent/extension-loader.md)：`resourceLoader.getExtensions()` 的 errors 与 tool registry。
- [subsys.coding-agent.usage-accounting](../coding-agent/usage-accounting.md)：token、tool-call 与 estimated-cost telemetry 来源。

## Sources

- packages/evals/README.md
- packages/evals/src/plan.ts
- packages/evals/src/report.ts
- packages/evals/src/cli.ts
- packages/evals/src/harness.ts
- packages/evals/docker/Dockerfile
- packages/evals/docker/install-runtime.mjs
- packages/evals/docker/entrypoint.ts
- packages/evals/evals/extensions.docs.eval.ts
- packages/evals/evals/models.docs.eval.ts
- packages/evals/evals/openai-provider.docs.eval.ts
- packages/evals/evals/custom-provider.docs.eval.ts
- packages/evals/evals/prompt-templates.docs.eval.ts
- packages/evals/evals/tui.docs.eval.ts
- packages/evals/evals/configured-runtime.ts
- packages/evals/evals/acme-server.ts
- packages/evals/test/plan.test.ts
- packages/evals/test/report.test.ts
- packages/evals/test/comparison.test.ts

## 相关

- [subsys.evals.pi-harness](./pi-harness.md): `createPiDocumentationEvalHarness`、隔离 HOME、文档默认工具集与 `eval:docs` CLI。
- [spine.extension-lifecycle](../../spine/extension-lifecycle.md): extension create、reload、register 与 tool invocation 主链。
- [subsys.coding-agent.extension-loader](../coding-agent/extension-loader.md): eval 捕获的 loader errors 与 extension registry。
- [subsys.coding-agent.usage-accounting](../coding-agent/usage-accounting.md): paired token、tool-call 与 estimated-cost telemetry 来源。
