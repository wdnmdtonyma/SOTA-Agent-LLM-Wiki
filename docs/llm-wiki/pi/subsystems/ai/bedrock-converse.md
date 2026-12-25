---
id: subsys.ai.bedrock-converse
title: AWS Bedrock Converse 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/bedrock-converse-stream.ts
  - packages/ai/src/api/strict-tool-rejections.ts
  - packages/ai/src/bedrock-provider.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/streaming-json.ts
symbols:
  - stream
  - streamSimple
  - BedrockOptions
  - BedrockThinkingDisplay
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.env-api-keys
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.bedrock-converse` 描述 `pi-ai` 的 AWS Bedrock Converse Stream wire 入口:将统一 `TranscriptContext` 转成 AWS `ConverseStreamCommand`,配置 AWS SDK 鉴权、代理、身份与严格工具降级,再将事件流归一为 `AssistantMessageEventStream`。

## 能回答的问题

- `bedrock-converse-stream` 的 `stream` 如何配置 AWS region、profile、bearer token、static credentials 与 HTTP 代理?
- `OpenBlock` Map、`ToolCallArgumentsStream` 与 `flushRedactedContent` 如何防止流式 scratch 状态进入 partial?
- Bedrock 上 Claude 5.x(含 Haiku 5)与 `strict-tool-rejections.ts`、`splitErrorToolResultImages` 如何配合?
- `supportsReasoningReplay` 与非 Claude / 非 GPT 模型的 `reasoning_effort` 如何映射?
- `options.onResponse`、`bedrock_response_failure`、`bedrock_strict_tools_fallback` 与 `cacheWrite1h` 如何工作?

## 职责边界

`packages/ai/src/bedrock-provider.ts` 是薄 shim,将 `stream` 与 `streamSimple` 导出为 `bedrockProviderModule`。[E: packages/ai/src/bedrock-provider.ts:1] [E: packages/ai/src/bedrock-provider.ts:3] [E: packages/ai/src/bedrock-provider.ts:4] [E: packages/ai/src/bedrock-provider.ts:5]

`packages/ai/src/api/bedrock-converse-stream.ts` 导出 `BedrockOptions`、`BedrockThinkingDisplay`、`stream` 与 `streamSimple`。`BedrockOptions` 扩展 `StreamOptions`,增加 `region`、`profile`、`toolChoice`、Claude reasoning/thinking 选项、`requestMetadata` 与 `bearerToken`。[E: packages/ai/src/api/bedrock-converse-stream.ts:89] [E: packages/ai/src/api/bedrock-converse-stream.ts:143] [E: packages/ai/src/api/bedrock-converse-stream.ts:596]

本适配器在开头调用 `collapseSystemMessages(context)`,将后续 system 消息折回 leading prompt。[E: packages/ai/src/api/bedrock-converse-stream.ts:150]

## AWS Client、鉴权、代理与 User-Agent

`options.profile` 或 `options.env?.AWS_PROFILE` 显式存在时优先于环境 access-key 凭证;仅在 `!skipAuth && credentials && !optionsProfile` 时写入静态 `config.credentials`。`config.customUserAgent` 由 `bedrockUserAgent(options.identity)` 生成(使用 `identity.ts` 的 `getClientVersion`)。[E: packages/ai/src/api/bedrock-converse-stream.ts:178] [E: packages/ai/src/api/bedrock-converse-stream.ts:180] [E: packages/ai/src/api/bedrock-converse-stream.ts:181] [E: packages/ai/src/api/bedrock-converse-stream.ts:232] [E: packages/ai/src/api/bedrock-converse-stream.ts:532]

region 优先级(Node/Bun):ARN 内嵌 region → 显式 `options.region` / `AWS_REGION` / `AWS_DEFAULT_REGION` → 标准 endpoint region(仅无配置 region 且无环境 `AWS_PROFILE` 时)→ 无环境 profile 时回落 `us-east-1`。bearer 路径接受 `options.bearerToken` / `options.apiKey` / `AWS_BEARER_TOKEN_BEDROCK` 并切 `httpBearerAuth`。[E: packages/ai/src/api/bedrock-converse-stream.ts:196] [E: packages/ai/src/api/bedrock-converse-stream.ts:201] [E: packages/ai/src/api/bedrock-converse-stream.ts:213] [E: packages/ai/src/api/bedrock-converse-stream.ts:219] [E: packages/ai/src/api/bedrock-converse-stream.ts:265]

当 `resolveHttpProxyUrlForTarget` 返回代理 URL 时,适配器改用 `NodeHttpHandler` + `HttpProxyAgent`/`HttpsProxyAgent`,同时设置 `config.credentialDefaultProvider` 将同一 `requestHandler` 传给 SSO / SSO OIDC 凭证链(`#12353`)。无代理但 `AWS_BEDROCK_FORCE_HTTP1=1` 时也使用 `NodeHttpHandler`。AWS SDK 不支持任意 `fetch`,非 `globalThis.fetch` 会直接抛错。[E: packages/ai/src/api/bedrock-converse-stream.ts:237] [E: packages/ai/src/api/bedrock-converse-stream.ts:243] [E: packages/ai/src/api/bedrock-converse-stream.ts:252] [E: packages/ai/src/api/bedrock-converse-stream.ts:254] [E: packages/ai/src/api/bedrock-converse-stream.ts:276]

自定义请求头经 Smithy `build` 中间件注入,但忽略 `authorization`、`host` 与 `x-amz-*` 以保护 SigV4/Bearer 签名。`addResponseHeadersMiddleware` 在 Smithy `deserialize` 步捕获 raw HTTP `status`/`headers`;未捕获到时回落 `$metadata.httpStatusCode` 与 `x-amzn-requestid`。[E: packages/ai/src/api/bedrock-converse-stream.ts:282] [E: packages/ai/src/api/bedrock-converse-stream.ts:346] [E: packages/ai/src/api/bedrock-converse-stream.ts:521] [E: packages/ai/src/api/bedrock-converse-stream.ts:523] [E: packages/ai/src/api/bedrock-converse-stream.ts:545] [E: packages/ai/src/api/bedrock-converse-stream.ts:578]

## ConverseStream Payload 与 Strict Tools 降级

`stream` 在 `for (;;)` 循环内构造 `ConverseStreamCommand` 输入(含 `modelId`、`messages`、`system`、`inferenceConfig`、`toolConfig`、`additionalModelRequestFields`、`requestMetadata`),允许 `options.onPayload` 替换。若 `ValidationException` 命中 `strictToolRejectionReason`(超出 strict 工具数量/union 参数限制或 Claude 5.6+ 拒收非 JSON Schema 关键字)且存在 `strict: "prefer"` 工具,则调 `markStrictToolsRejected(options.sessionId)`、追加 `bedrock_strict_tools_fallback` diagnostic 并立刻以非 strict 重发。[E: packages/ai/src/api/bedrock-converse-stream.ts:294] [E: packages/ai/src/api/bedrock-converse-stream.ts:304] [E: packages/ai/src/api/bedrock-converse-stream.ts:320] [E: packages/ai/src/api/bedrock-converse-stream.ts:328] [E: packages/ai/src/api/bedrock-converse-stream.ts:334] [E: packages/ai/src/api/bedrock-converse-stream.ts:339] [E: packages/ai/src/api/bedrock-converse-stream.ts:1206]

`convertMessages` 规则:
- tool call id 仅保留 `[A-Za-z0-9_-]` 并截断 64 字符;空 user content 写入 `<empty>` 占位。[E: packages/ai/src/api/bedrock-converse-stream.ts:992] [E: packages/ai/src/api/bedrock-converse-stream.ts:1034] [E: packages/ai/src/api/bedrock-converse-stream.ts:1066]
- 当 `model.compat?.supportsReasoningReplay === false`(如 Kimi K3)时跳过回放历史 thinking block;否则 `c.redacted` 经 `decodeRedactedContent` 解码回 `redactedContent`,非 redacted 的 Claude 路径保留 `thinkingSignature`(缺失时降级为 text),非 Claude 模型省略 signature。[E: packages/ai/src/api/bedrock-converse-stream.ts:1097] [E: packages/ai/src/api/bedrock-converse-stream.ts:1100] [E: packages/ai/src/api/bedrock-converse-stream.ts:1117] [E: packages/ai/src/api/bedrock-converse-stream.ts:1129]
- 连续 `toolResult` 合并进单个 user 消息;对 Anthropic Claude 模型,因 Claude 拒绝包含非文本的错误工具结果,`splitErrorToolResultImages` 将错误结果里的图片拆到所有 `toolResult` block 之后(`#10794`)。[E: packages/ai/src/api/bedrock-converse-stream.ts:1152] [E: packages/ai/src/api/bedrock-converse-stream.ts:1162] [E: packages/ai/src/api/bedrock-converse-stream.ts:1170] [E: packages/ai/src/api/bedrock-converse-stream.ts:1182]

`supportsPromptCaching` 现已覆盖 Claude 5 系列(`fable-5`、`opus-5`、`sonnet-5`、`haiku-5`)、4.x、3.7 Sonnet 与 3.5 Haiku,可通过 `AWS_BEDROCK_FORCE_CACHE=1` 强制开启;在 `system` 与最后一条 `user` 消息尾部插入 `cachePoint`,retention 为 `"long"` 时附 `ttl: CacheTTL.ONE_HOUR`。[E: packages/ai/src/api/bedrock-converse-stream.ts:895] [E: packages/ai/src/api/bedrock-converse-stream.ts:934] [E: packages/ai/src/api/bedrock-converse-stream.ts:946] [E: packages/ai/src/api/bedrock-converse-stream.ts:983] [E: packages/ai/src/api/bedrock-converse-stream.ts:1194]

`buildAdditionalModelRequestFields` 分四支:非 Claude 非 GPT 家族(如 Kimi K3、GLM 5.3)按 `model.thinkingLevelMap?.[options.reasoning ?? "off"]` 发送扁平 `reasoning_effort`;Claude 启用 `supportsAdaptiveThinking`(含 `haiku-5`)时发送 `thinking: { type: "adaptive" }` + `output_config.effort`,非 GovCloud 且匹配 `supportsThinkingBlockBinding`(含 `haiku-5`)时附 `block_binding: { prefix_mismatch_behavior: "drop_block" }` 与 `thinking-binding-controls-2026-08-01` beta;GPT-oss 发送扁平 `reasoning_effort`(`low`/`medium`/`high`);其余 GPT-5.x/6 发送嵌套 `reasoning.effort`。[E: packages/ai/src/api/bedrock-converse-stream.ts:824] [E: packages/ai/src/api/bedrock-converse-stream.ts:839] [E: packages/ai/src/api/bedrock-converse-stream.ts:856] [E: packages/ai/src/api/bedrock-converse-stream.ts:1326] [E: packages/ai/src/api/bedrock-converse-stream.ts:1338] [E: packages/ai/src/api/bedrock-converse-stream.ts:1345] [E: packages/ai/src/api/bedrock-converse-stream.ts:1362] [E: packages/ai/src/api/bedrock-converse-stream.ts:1402] [E: packages/ai/src/api/bedrock-converse-stream.ts:1406]

## Stream Event、Usage 与诊断

开放 content block 的流状态(`contentIndex`、`ToolCallArgumentsStream`、`redactedChunks`)存放在局部 `openBlocks: OpenBlocks` Map 中,不挂在 `output.content` 块上。`flushRedactedContent` 在 block 结束或 stream 收尾(`flushOpenBlocks`)时把 `Uint8Array[]` base64 编码写入 `thinkingSignature`,避免把原始字节暴露到 partial。[E: packages/ai/src/api/bedrock-converse-stream.ts:127] [E: packages/ai/src/api/bedrock-converse-stream.ts:171] [E: packages/ai/src/api/bedrock-converse-stream.ts:647] [E: packages/ai/src/api/bedrock-converse-stream.ts:668] [E: packages/ai/src/api/bedrock-converse-stream.ts:752] [E: packages/ai/src/api/bedrock-converse-stream.ts:760] [E: packages/ai/src/api/bedrock-converse-stream.ts:784]

`handleMetadata` 将 `inputTokens`/`outputTokens`/`cacheReadInputTokens`/`cacheWriteInputTokens` 与 `cacheDetails` 中 `CacheTTL.ONE_HOUR` 汇总写入 `output.usage.cacheWrite1h`,再调 `calculateCost`。[E: packages/ai/src/api/bedrock-converse-stream.ts:765] [E: packages/ai/src/api/bedrock-converse-stream.ts:771] [E: packages/ai/src/api/bedrock-converse-stream.ts:775] [E: packages/ai/src/api/bedrock-converse-stream.ts:780]

`mapStopReason` 映射 `END_TURN`/`STOP_SEQUENCE` → `stop`、`MAX_TOKENS`/`MODEL_CONTEXT_WINDOW_EXCEEDED` → `length`、`TOOL_USE` → `toolUse`,其余 → `error`。[E: packages/ai/src/api/bedrock-converse-stream.ts:1249] [E: packages/ai/src/api/bedrock-converse-stream.ts:1251] [E: packages/ai/src/api/bedrock-converse-stream.ts:1254] [E: packages/ai/src/api/bedrock-converse-stream.ts:1257]

异常路径通过 `formatBedrockError` 保留人类可读前缀(若 core 含 `data retention mode` 则追加 AWS 文档链接);非 abort 错误另追加脱敏 `bedrock_response_failure` diagnostic(HTTP status、error code、request id)。[E: packages/ai/src/api/bedrock-converse-stream.ts:407] [E: packages/ai/src/api/bedrock-converse-stream.ts:412] [E: packages/ai/src/api/bedrock-converse-stream.ts:448] [E: packages/ai/src/api/bedrock-converse-stream.ts:457] [E: packages/ai/src/api/bedrock-converse-stream.ts:512]

图片仅支持 `image/jpeg`、`image/jpg`、`image/png`、`image/gif`、`image/webp`,其余 MIME 类型在发送前抛错。[E: packages/ai/src/api/bedrock-converse-stream.ts:1435] [E: packages/ai/src/api/bedrock-converse-stream.ts:1438] [E: packages/ai/src/api/bedrock-converse-stream.ts:1451]

`streamSimple` 对 Claude 非 adaptive 模型经 `adjustMaxTokensForThinking` 与 `clampMaxTokensToContext` 调整 `maxTokens` 并钳位 `thinkingBudgets`。[E: packages/ai/src/api/bedrock-converse-stream.ts:596] [E: packages/ai/src/api/bedrock-converse-stream.ts:610] [E: packages/ai/src/api/bedrock-converse-stream.ts:620] [E: packages/ai/src/api/bedrock-converse-stream.ts:627] [E: packages/ai/src/api/bedrock-converse-stream.ts:635]

## 跨包边界

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api === "bedrock-converse-stream"` 的分派边界。
- [subsys.ai.env-api-keys](env-api-keys.md) - AWS 环境变量发现与凭证解析。

## Sources

- packages/ai/src/api/bedrock-converse-stream.ts
- packages/ai/src/api/strict-tool-rejections.ts
- packages/ai/src/bedrock-provider.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/streaming-json.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api` 到 provider wire 实现的分派边界。
- [subsys.ai.env-api-keys](env-api-keys.md) - provider 环境变量与凭证发现说明。
