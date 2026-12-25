#!/usr/bin/env node
// Rebuild reference/model-catalog.md from committed structural model shards
// and the modular packages/ai/catalog/* generator definitions.
// Full model values live in generated, gitignored JSON; this catalog therefore
// records bucket membership plus the few id/api facts that catalog/providers/*.ts
// still hard-codes (Qwen Individual allowlist, DeepSeek V4 rows, CF prefix).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const WIKI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(WIKI, "../../../pi");
const PROVIDERS = path.join(SRC, "packages/ai/src/providers");
const OUTPUT = path.join(WIKI, "reference/model-catalog.md");
const SHA = execFileSync("git", ["-C", SRC, "rev-parse", "--short=10", "HEAD"], { encoding: "utf8" }).trim();

const aggregatorPath = "packages/ai/src/models.generated.ts";
const catalogPath = "packages/ai/src/model-catalog.ts";
const generatorPath = "packages/ai/catalog/generate.ts";
const qwenPlanPath = "packages/ai/catalog/providers/qwen-token-plan.ts";
const qwenIndividualPath = "packages/ai/catalog/providers/qwen-token-plan-individual.ts";
const qwenIndividualCnPath = "packages/ai/catalog/providers/qwen-token-plan-individual-cn.ts";
const deepseekPath = "packages/ai/catalog/providers/deepseek.ts";
const cfGatewayPath = "packages/ai/catalog/providers/cloudflare-ai-gateway.ts";
const typesPath = "packages/ai/src/types.ts";

const readLines = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8").split("\n");
const aggregatorLines = readLines(aggregatorPath);
const catalogLines = readLines(catalogPath);
const generatorLines = readLines(generatorPath);
const qwenPlanLines = readLines(qwenPlanPath);
const qwenIndividualLines = readLines(qwenIndividualPath);
const qwenIndividualCnLines = readLines(qwenIndividualCnPath);
const deepseekLines = readLines(deepseekPath);
const cfGatewayLines = readLines(cfGatewayPath);

function lineOf(lines, predicate, label, startAt = 1) {
	const index = lines.findIndex((line, i) => i >= startAt - 1 && predicate(line));
	if (index < 0) throw new Error(`Could not find ${label}`);
	return index + 1;
}

function parseQuotedSet(lines, constName) {
	const start = lines.findIndex((line) => line.includes(`const ${constName}`));
	if (start < 0) throw new Error(`Could not find ${constName}`);
	const ids = [];
	for (let i = start; i < lines.length; i++) {
		const match = lines[i].match(/"([^"]+)"/);
		if (match) ids.push({ id: match[1], line: i + 1 });
		if (lines[i].includes("]);")) break;
	}
	if (!ids.length) throw new Error(`Empty set ${constName}`);
	return ids;
}

const flattenChatLine = lineOf(catalogLines, (l) => l.startsWith("export function flattenChatModelCatalog"), "flattenChatModelCatalog");
const flattenImageLine = lineOf(catalogLines, (l) => l.startsWith("export function flattenImageModelCatalog"), "flattenImageModelCatalog");
const flattenClassifierLine = lineOf(catalogLines, (l) => l.startsWith("export function flattenClassifierModelCatalog"), "flattenClassifierModelCatalog");

const typeLine = lineOf(aggregatorLines, (l) => l.includes('"qwen-token-plan-individual": typeof QWEN_TOKEN_PLAN_INDIVIDUAL_MODELS'), "MODELS type individual");
const importLine = lineOf(aggregatorLines, (l) => l.includes("QWEN_TOKEN_PLAN_INDIVIDUAL_MODELS } from"), "individual import");
const ultraTypeLine = lineOf(aggregatorLines, (l) => l.includes('"google-ai-ultra": typeof GOOGLE_AI_ULTRA_MODELS'), "MODELS type google-ai-ultra");
const imageModelsExportLine = lineOf(aggregatorLines, (l) => l.startsWith("export const IMAGE_MODELS"), "IMAGE_MODELS export");
const classifierModelsExportLine = lineOf(aggregatorLines, (l) => l.startsWith("export const CLASSIFIER_MODELS"), "CLASSIFIER_MODELS export");

const shardImportLine = lineOf(generatorLines, (l) => l.includes('import values from "./data/${providerId}.json"'), "shard json import template");
const shardFlattenLine = lineOf(generatorLines, (l) => l.includes("flattenChatModelCatalog(${JSON.stringify(providerId)}, values)"), "shard flatten template");
const shardWriteLine = lineOf(generatorLines, (l) => l.includes("writeFileSync(join(providersDir, filename), output)"), "shard write");
const aggregatorWriteLine = lineOf(generatorLines, (l) => l.includes("writeFileSync(aggregatorPath, output)"), "aggregator write");

const qwenSkipDeprecatedLine = lineOf(qwenPlanLines, (l) => l.includes("skipDeprecated: true"), "qwen skipDeprecated");
const qwenApiLine = lineOf(qwenPlanLines, (l) => l.includes('api: "openai-completions"'), "qwen api");
const individualConstLine = lineOf(qwenIndividualLines, (l) => l.includes("export const INDIVIDUAL_MODEL_IDS"), "INDIVIDUAL_MODEL_IDS");
const individualIdLine = lineOf(qwenIndividualLines, (l) => l.includes('id: "qwen-token-plan-individual"'), "individual provider id");
const individualCallLine = lineOf(qwenIndividualLines, (l) => l.includes("qwenTokenPlanModels(ctx, \"alibaba-token-plan\""), "individual call");
const individualCnIdLine = lineOf(qwenIndividualCnLines, (l) => l.includes('id: "qwen-token-plan-individual-cn"'), "individual-cn provider id");
const individualCnCallLine = lineOf(qwenIndividualCnLines, (l) => l.includes("qwenTokenPlanModels(ctx, \"alibaba-token-plan-cn\""), "individual-cn call");
const individualIds = parseQuotedSet(qwenIndividualLines, "INDIVIDUAL_MODEL_IDS");

const deepseekFlashLine = lineOf(deepseekLines, (l) => l.includes('id: "deepseek-flash"'), "deepseek flash id");
const deepseekFlashNameLine = lineOf(deepseekLines, (l) => l.includes('name: "DeepSeek V4.1 Flash"'), "deepseek flash name", deepseekFlashLine);
const deepseekFlashApiLine = lineOf(deepseekLines, (l) => l.includes('api: "openai-completions"'), "deepseek flash api", deepseekFlashLine);
const deepseekFlashInputLine = lineOf(deepseekLines, (l) => l.includes('input: ["text", "image"]'), "deepseek flash input", deepseekFlashLine);
const deepseekProLine = lineOf(deepseekLines, (l) => l.includes('id: "deepseek-v4-pro"'), "deepseek pro id");
const deepseekProApiLine = lineOf(deepseekLines, (l) => l.includes('api: "openai-completions"'), "deepseek pro api", deepseekProLine);

const cfWorkersUpstreamLine = lineOf(cfGatewayLines, (l) => l.includes('upstream === "workers-ai"'), "cf workers-ai upstream");
const cfMirrorLine = lineOf(cfGatewayLines, (l) => l.includes('modelsDevModels(ctx, "cloudflare-workers-ai"'), "cf workers-ai mirror");
const cfMirrorApiLine = lineOf(cfGatewayLines, (l) => l.includes('api: "openai-completions"'), "cf workers-ai mirror api", cfMirrorLine);
const cfMirrorPrefixLine = lineOf(cfGatewayLines, (l) => l.includes("`workers-ai/${model.id}`"), "cf workers-ai prefix", cfMirrorLine);
const cfOpenAiRouteLine = lineOf(cfGatewayLines, (l) => l.includes('upstream === "openai"'), "cf openai upstream");
const cfAnthropicRouteLine = lineOf(cfGatewayLines, (l) => l.includes('upstream === "anthropic"'), "cf anthropic upstream");

const providerFiles = fs
	.readdirSync(PROVIDERS)
	.filter((name) => name.endsWith(".models.ts"))
	.sort();

const providers = [];
for (const file of providerFiles) {
	const sourcePath = `packages/ai/src/providers/${file}`;
	const lines = readLines(sourcePath);
	const importValuesLine = lineOf(lines, (l) => l.includes('from "./data/') && l.includes('.json"'), `${sourcePath} json import`);
	const flattenCallLine = lineOf(lines, (l) => l.includes("flattenChatModelCatalog("), `${sourcePath} flatten`);
	const providerMatch = lines[flattenCallLine - 1].match(/flattenChatModelCatalog\("([^"]+)",\s*values\)/);
	if (!providerMatch) throw new Error(`Unexpected flatten call in ${sourcePath}:${flattenCallLine}`);
	const provider = providerMatch[1];
	const valueLine = lineOf(aggregatorLines, (l) => l.startsWith(`\t${JSON.stringify(provider)}:`), `MODELS value ${provider}`);
	providers.push({ provider, sourcePath, importValuesLine, flattenCallLine, valueLine });
}
providers.sort((a, b) => a.valueLine - b.valueLine);

if (!providers.length) throw new Error("No flattenChatModelCatalog shards found");

const first = providers[0];
const individual = providers.find((item) => item.provider === "qwen-token-plan-individual");
const individualCn = providers.find((item) => item.provider === "qwen-token-plan-individual-cn");
if (!individual || !individualCn) throw new Error("Missing qwen-token-plan-individual(-cn) shard");

const sourcePaths = [
	aggregatorPath,
	catalogPath,
	...providers.map((item) => item.sourcePath),
	generatorPath,
	qwenPlanPath,
	qwenIndividualPath,
	qwenIndividualCnPath,
	deepseekPath,
	cfGatewayPath,
	typesPath,
];

const lines = [
	"---",
	"id: ref.ai.model-catalog",
	"title: 模型结构目录(generated)",
	"kind: catalog",
	"tier: T3",
	"pkg: ai",
	"source:",
	...sourcePaths.map((sourcePath) => `  - ${sourcePath}`),
	"symbols:",
	"  - MODELS",
	"  - IMAGE_MODELS",
	"  - CLASSIFIER_MODELS",
	"  - Model",
	"related:",
	"  - subsys.ai.model-discovery",
	"  - subsys.ai.model-catalog-publication",
	"evidence: explicit",
	"status: verified",
	`updated: ${SHA}`,
	"---",
	"",
	"> `ref.ai.model-catalog` 记录目标 commit 已提交的 generated model **结构**。完整模型值（name / cost / context / 逐 id 的 `Model.api`）位于 generated、gitignored 的 `src/providers/data/<provider>.json` [I]；本 catalog 只记录 bucket 成员与源码 `packages/ai/catalog/providers/*.ts` 中可直接证明的结构事实。",
	"",
	"## 能回答的问题",
	"",
	"- 当前提交的 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 有哪些 provider bucket?",
	"- 为什么本页不再逐行枚举上千个 model id?",
	"- `qwen-token-plan-individual` 与 `qwen-token-plan-individual-cn` 共用的 committed allowlist 有哪些 id?",
	"- `google-ai-ultra` 为什么在 44 个静态 bucket 里但不在 `builtinProviders()` 里?",
	"- model structure、gitignored JSON values 与远端发布 bundle 分别由哪一层负责?",
	"",
	"## 证据边界",
	"",
	`目标 commit 提交了 **${providers.length}** 个 provider structural shard（相对 \`b9ab918c62\` 新增 \`google-ai-ultra.models.ts\` 与 \`qwen-token-plan-individual-cn.models.ts\`）。每个 shard 导入 \`./data/<provider>.json\` 并分别调用 \`flattenChatModelCatalog\` / \`flattenImageModelCatalog\` / \`flattenClassifierModelCatalog\`；实际 id/api/cost 等值不在 git tree [E: ${individual.sourcePath}:${individual.importValuesLine}] [E: ${individual.sourcePath}:${individual.flattenCallLine}] [E: ${first.sourcePath}:${first.importValuesLine}] [E: ${first.sourcePath}:${first.flattenCallLine}] [E: ${catalogPath}:${flattenChatLine}] [E: ${catalogPath}:${flattenImageLine}] [E: ${catalogPath}:${flattenClassifierLine}]。`,
	"",
	`\`models.generated.ts\` 把这 ${providers.length} 个 shard 聚合为并行的 \`MODELS\` / \`IMAGE_MODELS\` / \`CLASSIFIER_MODELS\`，其中包含 \`qwen-token-plan-individual\`、\`qwen-token-plan-individual-cn\` 与 \`google-ai-ultra\` [E: ${aggregatorPath}:${importLine}] [E: ${aggregatorPath}:${typeLine}] [E: ${aggregatorPath}:${ultraTypeLine}] [E: ${aggregatorPath}:${individual.valueLine}] [E: ${aggregatorPath}:${imageModelsExportLine}] [E: ${aggregatorPath}:${classifierModelsExportLine}]。同一 upstream id 可按 chat/image/classifier 分行。`,
	"",
	`模型生成器已从旧 \`packages/ai/scripts/generate-models.ts\` 迁入模块化 \`packages/ai/catalog/\`：\`${generatorPath}\` 先在暂存目录写出并校验 gitignored \`src/providers/data/*.json\`，再写 structural \`.models.ts\` 与 \`models.generated.ts\`，最后原子替换 \`src/providers/data/\` [E: ${generatorPath}:${shardImportLine}] [E: ${generatorPath}:${shardFlattenLine}] [E: ${generatorPath}:${shardWriteLine}] [E: ${generatorPath}:${aggregatorWriteLine}]。因此 checkout 可复现的是 **${providers.length} 个 bucket 结构**，不是 flattened model 总数。`,
	"",
	"`tools/generate-model-catalog.mjs` 按 `flattenChatModelCatalog` shard + `packages/ai/catalog/providers/*.ts` 硬编码定义生成本页。[I]",
	"",
	"## Provider 覆盖摘要",
	"",
	"| provider | structural shard | MODELS value bucket | committed per-model ids |",
	"|---|---|---|---|",
];

for (const provider of providers) {
	let idsCell = "gitignored JSON only [I]";
	if (provider.provider === "qwen-token-plan-individual") {
		idsCell = `generator allowlist ${individualIds.length} ids（见下表） [E: ${qwenIndividualPath}:${individualConstLine}]`;
	} else if (provider.provider === "qwen-token-plan-individual-cn") {
		idsCell = `复用 \`INDIVIDUAL_MODEL_IDS\` ${individualIds.length} ids（见下表） [E: ${qwenIndividualCnPath}:${individualCnCallLine}]`;
	} else if (provider.provider === "google-ai-ultra") {
		idsCell = "gitignored JSON only（不在 `builtinProviders()` 内，见 `subsys.ai.google-interactions`）[I]";
	}
	lines.push(
		`| \`${provider.provider}\` | \`${provider.sourcePath}\` | [E: ${aggregatorPath}:${provider.valueLine}] | ${idsCell} |`,
	);
}

lines.push("", `共 ${providers.length} 个 structural provider bucket。`, "", "## 本轮可从源码证明的 model id", "");
lines.push(
	`\`qwen-token-plan-individual\`（国际）与 \`qwen-token-plan-individual-cn\`（中国）共用 \`INDIVIDUAL_MODEL_IDS\` allowlist（共 ${individualIds.length} 个 id），经 \`qwenTokenPlanModels()\` 固定 \`api: "openai-completions"\` 并启用 \`skipDeprecated: true\` 过滤已废弃条目 [E: ${qwenIndividualPath}:${individualIdLine}] [E: ${qwenIndividualPath}:${individualCallLine}] [E: ${qwenIndividualCnPath}:${individualCnIdLine}] [E: ${qwenIndividualCnPath}:${individualCnCallLine}] [E: ${qwenPlanPath}:${qwenApiLine}] [E: ${qwenPlanPath}:${qwenSkipDeprecatedLine}]。最终 JSON 是否包含这 ${individualIds.length} 个 id 仍取决于生成时的远端 catalog，因此下表是 **generator allowlist**，不是 gitignored JSON 的 membership 证明 [I]。`,
	"",
	"| id | provider | api/wire | committed evidence |",
	"|---|---|---|---|",
);
for (const item of individualIds) {
	lines.push(
		`| \`${item.id}\` | \`qwen-token-plan-individual\` / \`qwen-token-plan-individual-cn\` | \`openai-completions\` | [E: ${qwenIndividualPath}:${item.line}] [E: ${qwenIndividualPath}:${individualConstLine}] |`,
	);
}

lines.push(
	"",
	`DeepSeek 官方 bucket 在 \`${deepseekPath}\` 硬编码两条 V4 行，不依赖外部 catalog：\`deepseek-flash\`（DeepSeek V4.1 Flash，\`openai-completions\`，\`input: ["text", "image"]\`）与 \`deepseek-v4-pro\`（\`openai-completions\`） [E: ${deepseekPath}:${deepseekFlashLine}] [E: ${deepseekPath}:${deepseekFlashNameLine}] [E: ${deepseekPath}:${deepseekFlashApiLine}] [E: ${deepseekPath}:${deepseekFlashInputLine}] [E: ${deepseekPath}:${deepseekProLine}] [E: ${deepseekPath}:${deepseekProApiLine}]。`,
	"",
	`\`cloudflare-ai-gateway\` bucket 在 \`${cfGatewayPath}\` 将 \`openai/*\` 路由到 \`openai-responses\`、\`anthropic/*\` 路由到 \`anthropic-messages\`、\`workers-ai/*\` 保持 \`openai-completions\` 并补镜像 \`cloudflare-workers-ai\`（前缀 \`workers-ai/\${model.id}\`）以防上游偶发丢项；具体 id 仍在 gitignored JSON [E: ${cfGatewayPath}:${cfOpenAiRouteLine}] [E: ${cfGatewayPath}:${cfAnthropicRouteLine}] [E: ${cfGatewayPath}:${cfWorkersUpstreamLine}] [E: ${cfGatewayPath}:${cfMirrorLine}] [E: ${cfGatewayPath}:${cfMirrorApiLine}] [E: ${cfGatewayPath}:${cfMirrorPrefixLine}] [I]。`,
	"",
	"## 设计动机与 gotcha",
	"",
	"- `*.models.ts` 是 TypeScript structure/type surface，不是完整 metadata snapshot；把发布 bundle 的逐 id 表硬写进 wiki 会冒充当前 checkout 可核的 `[E]`。[I]",
	`- structural shard 的 bucket count（${providers.length}）是静态 checkout 可复现的数量，且大于 \`builtinProviders()\` 的 runtime factory 数（43），因为 \`google-ai-ultra\` 需要应用自行传入 OAuth client 才会注册。[I]`,
	"- `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 提供 typed built-in catalog aggregation；运行时 dynamic refresh 与远端 overlay 属于 `subsys.ai.model-discovery`，不由本引用页展开。[I]",
	"",
	"## Sources",
	"",
	...sourcePaths.map((sourcePath) => `- ${sourcePath}`),
	"",
	"## 相关",
	"",
	"- [subsys.ai.model-discovery](../subsystems/ai/model-discovery.md): provider catalog 装配、查询与动态刷新。",
	"- [subsys.ai.model-catalog-publication](../subsystems/ai/model-catalog-publication.md): JSON bundle 生成、校验、版本化发布与 CI 门控。",
);

fs.writeFileSync(OUTPUT, `${lines.join("\n")}\n`);
console.log(
	`generated ${path.relative(WIKI, OUTPUT)}: ${providers.length} buckets, ${individualIds.length} individual allowlist ids, ${sourcePaths.length} sources`,
);
