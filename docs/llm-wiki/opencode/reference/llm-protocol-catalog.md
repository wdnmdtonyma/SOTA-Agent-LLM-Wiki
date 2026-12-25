---
id: ref.llm-protocol-catalog
title: "@opencode/ai 协议模块目录"
kind: catalog
tier: T3
v: v2
source:
  - packages/ai/src/protocols
  - packages/ai/src/protocols/utils
  - packages/ai/src/protocols/shared.ts
  - packages/ai/src/protocols/anthropic-messages.ts
  - packages/ai/src/protocols/openai-chat.ts
  - packages/ai/src/protocols/openai-responses.ts
  - packages/ai/src/protocols/open-responses.ts
  - packages/ai/src/protocols/gemini.ts
  - packages/ai/src/protocols/bedrock-converse.ts
symbols:
  - protocol
  - api
  - framing
  - Protocol.make
  - Protocol.extend
  - MediaProtocol
related:
  - model-layer.llm-protocols
  - model-layer.llm-protocol-engine
  - model-layer.ai-multimodal
  - ref.llm-provider-facade-catalog
  - ref.llm-event-catalog
  - ref.reasoning-variant-tables
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/ai/src/protocols/` 收录 OpenCode 2.x `@opencode/ai` 全部 **57** 个顶层协议与辅助 TypeScript 模块（18 个 language、9 个 image、6 个 video、6 个 speech、5 个 transcription、4 个 embedding、4 个 decision、5 个 shared/helper），另有 **23** 个 `protocols/utils/*.ts` 复用工具模块。

## 能回答的问题

- `packages/ai/src/protocols/` 一共有多少顶层 `.ts` 文件，按能力模态（language/image/video/speech/transcription/embedding/decision/shared）如何分布？
- 哪些语言协议通过 `Protocol.make` 原生实现，哪些通过 `Protocol.extend(...)` 派生？
- 媒体、Embedding 与 Decision 协议各自采用 `MediaProtocol.inline`、`MediaProtocol.queued` 还是 `MediaProtocol.stream`？
- `protocols/shared.ts`、`bedrock-event-stream.ts`、`open-responses-channel.ts`、`open-responses-continuation.ts`、`openai-freeform.ts` 5 个辅助模块各管什么？
- `protocols/utils/` 下的 23 个工具模块各自提供哪些底层能力？

## 总览统计

| 分类 | 数量 | 说明 |
|---|---:|---|
| `language` | 18 | 9 个 `Protocol.make` + 9 个 `Protocol.extend` / 扩展变体（含 `alibaba-*`、`meta-*`、`zai-*`、`xai-responses`、`venice-chat`） |
| `image` | 9 | 7 个 `inline`、1 个 `queued`（`google-interactions-images.ts`）、1 个 `stream`（`openai-images.ts` 工厂） |
| `video` | 6 | 全部为 `queued` 异步任务轮询协议 |
| `speech` | 6 | 全部为 `stream` 音频流协议 |
| `transcription` | 5 | 2 个 `inline`、2 个 `stream`、1 个 `queued`（`assemblyai-transcription.ts`） |
| `embedding` | 4 | 全部为 `inline` 向量协议 |
| `decision` | 4 | 全部为 `inline` / 自定义判定协议 |
| `shared/helper` | 5 | 帧解析、WS/HTTP 通道、续传驱动、自由文本工具与公共 helper |
| **顶层 `.ts` 合计** | **57** | 不含 `utils/` 子目录 |
| `protocols/utils/*.ts` | **23** | 签名、缓存断点、媒体编码、JSON Schema 投影、流状态机等复用模块 |

## 1. 语言协议（18 个）

| 文件 | 行数 | 构造方式 | `api` 名称 | 关键锚点 |
|---|---:|---|---|---|
| `alibaba-chat.ts` | 92 | `Protocol.extend(OpenAIChat)` | `chat-completions` | [E: packages/ai/src/protocols/alibaba-chat.ts:52] · [E: packages/ai/src/protocols/alibaba-chat.ts:82] |
| `alibaba-messages.ts` | 43 | `Protocol.extend(AnthropicMessages)` | `compatibleApi` 派生 | [E: packages/ai/src/protocols/alibaba-messages.ts:18] · [E: packages/ai/src/protocols/alibaba-messages.ts:41] |
| `alibaba-responses.ts` | 87 | `Protocol.extend(OpenResponses)` | `responses` | [E: packages/ai/src/protocols/alibaba-responses.ts:40] · [E: packages/ai/src/protocols/alibaba-responses.ts:79] |
| `anthropic-messages.ts` | 1686 | `Protocol.make` | `messages` | [E: packages/ai/src/protocols/anthropic-messages.ts:61] · [E: packages/ai/src/protocols/anthropic-messages.ts:1570] · [E: packages/ai/src/protocols/anthropic-messages.ts:1659] |
| `bedrock-converse.ts` | 979 | `Protocol.make` | `converse` | [E: packages/ai/src/protocols/bedrock-converse.ts:938] · [E: packages/ai/src/protocols/bedrock-converse.ts:970] |
| `cohere-chat.ts` | 346 | `Protocol.make` | `cohere-chat` | [E: packages/ai/src/protocols/cohere-chat.ts:325] · [E: packages/ai/src/protocols/cohere-chat.ts:338] |
| `gemini.ts` | 886 | `Protocol.make` | `generate-content` | [E: packages/ai/src/protocols/gemini.ts:855] · [E: packages/ai/src/protocols/gemini.ts:884] |
| `google-interactions.ts` | 991 | `Protocol.make` | `interactions` | [E: packages/ai/src/protocols/google-interactions.ts:957] · [E: packages/ai/src/protocols/google-interactions.ts:989] |
| `meta-messages.ts` | 52 | `Protocol.extend(AnthropicMessages)` | `compatibleApi` 派生 | [E: packages/ai/src/protocols/meta-messages.ts:44] · [E: packages/ai/src/protocols/meta-messages.ts:50] |
| `meta-responses.ts` | 230 | `Protocol.extend(OpenResponses)` | `responses` | [E: packages/ai/src/protocols/meta-responses.ts:208] · [E: packages/ai/src/protocols/meta-responses.ts:221] |
| `mistral-chat.ts` | 755 | `Protocol.make` | `mistral-chat` | [E: packages/ai/src/protocols/mistral-chat.ts:721] · [E: packages/ai/src/protocols/mistral-chat.ts:743] · [E: packages/ai/src/protocols/mistral-chat.ts:747] |
| `open-responses.ts` | 1732 | `Protocol.make` | `responses` | [E: packages/ai/src/protocols/open-responses.ts:1705] · [E: packages/ai/src/protocols/open-responses.ts:1724] |
| `openai-chat.ts` | 1543 | `Protocol.make` | `chat-completions` | [E: packages/ai/src/protocols/openai-chat.ts:1500] · [E: packages/ai/src/protocols/openai-chat.ts:1531] · [E: packages/ai/src/protocols/openai-chat.ts:1535] |
| `openai-responses.ts` | 546 | `Protocol.make` | `responses` | [E: packages/ai/src/protocols/openai-responses.ts:478] · [E: packages/ai/src/protocols/openai-responses.ts:537] |
| `venice-chat.ts` | 332 | `Protocol.make` | `chat-completions` | [E: packages/ai/src/protocols/venice-chat.ts:303] · [E: packages/ai/src/protocols/venice-chat.ts:323] |
| `xai-responses.ts` | 123 | `Protocol.extend(OpenResponses)` | `responses` | [E: packages/ai/src/protocols/xai-responses.ts:88] · [E: packages/ai/src/protocols/xai-responses.ts:114] |
| `zai-chat.ts` | 68 | `Protocol.extend(OpenAIChat)` | `OpenAIChat.api` 派生 | [E: packages/ai/src/protocols/zai-chat.ts:59] · [E: packages/ai/src/protocols/zai-chat.ts:66] |
| `zai-messages.ts` | 28 | `Protocol.extend(AnthropicMessages)` | `compatibleApi` 派生 | [E: packages/ai/src/protocols/zai-messages.ts:14] · [E: packages/ai/src/protocols/zai-messages.ts:26] |

## 2. 图像协议（9 个）

| 文件 | 行数 | 模式 | `api` 名称 | 关键锚点 |
|---|---:|---|---|---|
| `alibaba-images.ts` | 134 | `inline` | `alibaba-images` | [E: packages/ai/src/protocols/alibaba-images.ts:118] · [E: packages/ai/src/protocols/alibaba-images.ts:124] |
| `cloudflare-workers-ai-images.ts` | 126 | `inline` | `cloudflare-workers-ai-images` | [E: packages/ai/src/protocols/cloudflare-workers-ai-images.ts:110] · [E: packages/ai/src/protocols/cloudflare-workers-ai-images.ts:116] |
| `google-images.ts` | 267 | `inline` | `google-images` | [E: packages/ai/src/protocols/google-images.ts:251] · [E: packages/ai/src/protocols/google-images.ts:257] |
| `google-interactions-images.ts` | 235 | `queued` | `interactions-images` | [E: packages/ai/src/protocols/google-interactions-images.ts:212] · [E: packages/ai/src/protocols/google-interactions-images.ts:225] |
| `meta-images.ts` | 160 | `inline` | `meta-images` | [E: packages/ai/src/protocols/meta-images.ts:147] · [E: packages/ai/src/protocols/meta-images.ts:153] |
| `minimax-images.ts` | 228 | `inline` | `minimax-images` | [E: packages/ai/src/protocols/minimax-images.ts:212] · [E: packages/ai/src/protocols/minimax-images.ts:218] |
| `openai-images.ts` | 467 | `factory`（`stream`） | `openai-images` | [E: packages/ai/src/protocols/openai-images.ts:430] · [E: packages/ai/src/protocols/openai-images.ts:433] |
| `xai-images.ts` | 156 | `inline` | `xai-images` | [E: packages/ai/src/protocols/xai-images.ts:139] · [E: packages/ai/src/protocols/xai-images.ts:145] |
| `zai-images.ts` | 131 | `inline` | `zai-images` | [E: packages/ai/src/protocols/zai-images.ts:114] · [E: packages/ai/src/protocols/zai-images.ts:121] |

## 3. 视频协议（6 个）

| 文件 | 行数 | 模式 | `api` 名称 | 关键锚点 |
|---|---:|---|---|---|
| `google-interactions-video.ts` | 161 | `queued` | `google-interactions-video` | [E: packages/ai/src/protocols/google-interactions-video.ts:138] · [E: packages/ai/src/protocols/google-interactions-video.ts:151] |
| `meta-video.ts` | 246 | `queued` | `meta-video` | [E: packages/ai/src/protocols/meta-video.ts:223] · [E: packages/ai/src/protocols/meta-video.ts:236] |
| `minimax-video.ts` | 274 | `queued` | `minimax-video` | [E: packages/ai/src/protocols/minimax-video.ts:250] · [E: packages/ai/src/protocols/minimax-video.ts:264] |
| `openrouter-video.ts` | 224 | `queued` | `openrouter-video` | [E: packages/ai/src/protocols/openrouter-video.ts:201] · [E: packages/ai/src/protocols/openrouter-video.ts:214] |
| `seedance-video.ts` | 279 | `queued` | `seedance-video` | [E: packages/ai/src/protocols/seedance-video.ts:266] · [E: packages/ai/src/protocols/seedance-video.ts:274] |
| `xai-video.ts` | 286 | `queued` | `xai-video` | [E: packages/ai/src/protocols/xai-video.ts:261] · [E: packages/ai/src/protocols/xai-video.ts:276] |

## 4. 语音合成协议（6 个）

| 文件 | 行数 | 模式 | `api` 名称 | 关键锚点 |
|---|---:|---|---|---|
| `cartesia-speech.ts` | 180 | `stream` | `cartesia-speech` | [E: packages/ai/src/protocols/cartesia-speech.ts:159] · [E: packages/ai/src/protocols/cartesia-speech.ts:169] |
| `deepgram-speech.ts` | 146 | `stream` | `deepgram-speech` | [E: packages/ai/src/protocols/deepgram-speech.ts:126] · [E: packages/ai/src/protocols/deepgram-speech.ts:136] |
| `elevenlabs-speech.ts` | 209 | `stream` | `elevenlabs-speech` | [E: packages/ai/src/protocols/elevenlabs-speech.ts:186] · [E: packages/ai/src/protocols/elevenlabs-speech.ts:199] |
| `google-speech.ts` | 154 | `stream` | `google-speech` | [E: packages/ai/src/protocols/google-speech.ts:134] · [E: packages/ai/src/protocols/google-speech.ts:144] |
| `openai-speech.ts` | 170 | `stream` | `openai-speech` | [E: packages/ai/src/protocols/openai-speech.ts:150] · [E: packages/ai/src/protocols/openai-speech.ts:160] |
| `xai-speech.ts` | 159 | `stream` | `xai-speech` | [E: packages/ai/src/protocols/xai-speech.ts:139] · [E: packages/ai/src/protocols/xai-speech.ts:149] |

## 5. 转写协议（5 个）

| 文件 | 行数 | 模式 | `api` 名称 | 关键锚点 |
|---|---:|---|---|---|
| `assemblyai-transcription.ts` | 200 | `queued` | `assemblyai-transcription` | [E: packages/ai/src/protocols/assemblyai-transcription.ts:183] · [E: packages/ai/src/protocols/assemblyai-transcription.ts:190] |
| `deepgram-transcription.ts` | 184 | `inline` | `deepgram-transcription` | [E: packages/ai/src/protocols/deepgram-transcription.ts:167] · [E: packages/ai/src/protocols/deepgram-transcription.ts:174] |
| `elevenlabs-transcription.ts` | 213 | `inline` | `elevenlabs-transcription` | [E: packages/ai/src/protocols/elevenlabs-transcription.ts:196] · [E: packages/ai/src/protocols/elevenlabs-transcription.ts:203] |
| `google-transcription.ts` | 203 | `stream` | `google-transcription` | [E: packages/ai/src/protocols/google-transcription.ts:183] · [E: packages/ai/src/protocols/google-transcription.ts:193] |
| `openai-transcription.ts` | 301 | `stream` | `openai-transcription` | [E: packages/ai/src/protocols/openai-transcription.ts:278] · [E: packages/ai/src/protocols/openai-transcription.ts:291] |

## 6. Embedding 与 Decision 协议（4 + 4 = 8 个）

### Embedding（4 个）

| 文件 | 行数 | 模式 | `api` 名称 | 关键锚点 |
|---|---:|---|---|---|
| `google-embed-content.ts` | 84 | `inline` | `google-embed-content` | [E: packages/ai/src/protocols/google-embed-content.ts:44] · [E: packages/ai/src/protocols/google-embed-content.ts:73] |
| `google-vertex-embed-content.ts` | 71 | `inline` | `google-vertex-embed-content` | [E: packages/ai/src/protocols/google-vertex-embed-content.ts:29] · [E: packages/ai/src/protocols/google-vertex-embed-content.ts:63] |
| `google-vertex-predict-embeddings.ts` | 114 | `inline` | `google-vertex-predict-embeddings` | [E: packages/ai/src/protocols/google-vertex-predict-embeddings.ts:78] · [E: packages/ai/src/protocols/google-vertex-predict-embeddings.ts:102] |
| `openai-embeddings.ts` | 114 | `inline` | `openai-embeddings` | [E: packages/ai/src/protocols/openai-embeddings.ts:60] · [E: packages/ai/src/protocols/openai-embeddings.ts:104] |

### Decision（4 个）

| 文件 | 行数 | 模式 | `api` 名称 | 关键锚点 |
|---|---:|---|---|---|
| `cloudflare-run-decisions.ts` | 55 | 自定义 `Api.Decision["protocol"]` | `cloudflare-run-decisions` | [E: packages/ai/src/protocols/cloudflare-run-decisions.ts:22] · [E: packages/ai/src/protocols/cloudflare-run-decisions.ts:48] |
| `google-decisions.ts` | 183 | `inline` | `google-decisions` | [E: packages/ai/src/protocols/google-decisions.ts:141] · [E: packages/ai/src/protocols/google-decisions.ts:176] |
| `openai-decisions.ts` | 162 | `inline` | `openai-decisions` | [E: packages/ai/src/protocols/openai-decisions.ts:119] · [E: packages/ai/src/protocols/openai-decisions.ts:152] |
| `system-one.ts` | 335 | 自定义 `Api.Decision["protocol"]` | `system-one` | [E: packages/ai/src/protocols/system-one.ts:298] · [E: packages/ai/src/protocols/system-one.ts:319] |

## 7. 顶层共享/辅助模块（5 个）

| 文件 | 行数 | 核心导出 | 职责 |
|---|---:|---|---|
| `bedrock-event-stream.ts` | 181 | `Frame`, `framing` [E: packages/ai/src/protocols/bedrock-event-stream.ts:141] | AWS Bedrock 二进制 EventStream 帧解码器 |
| `open-responses-channel.ts` | 223 | `Options`, `Prepared`, `transport`, `OpenResponsesChannel` [E: packages/ai/src/protocols/open-responses-channel.ts:121] | Responses API WebSocket/HTTP 通道与续传传输层 |
| `open-responses-continuation.ts` | 271 | `Shape`, `DriverInput`, `driver` [E: packages/ai/src/protocols/open-responses-continuation.ts:201] | Responses 断流/多段响应续传状态机驱动 |
| `openai-freeform.ts` | 287 | `PREFIX`, `resolve`, `tools`, `grammar`, `description`, `toRaw`, `parse` [E: packages/ai/src/protocols/openai-freeform.ts:47] | OpenAI freeform/Lark 语法工具编码与解析 |
| `shared.ts` | 592 | `ToolAccumulator`, `totalTokens`, `subtractTokens`, `tokenFlow`, `modalityUsage`, `xaiUsage`, `fitThinkingBudget`, `flattenRequest`, `matchToolChoice`, `jsonPostEffect`, `compressBodyAsync` [E: packages/ai/src/protocols/shared.ts:142] | 跨协议用量计算、缓存键、请求扁平化、内容校验与 JSON POST 压缩 |

## 8. `protocols/utils/` 复用工具（23 个）

| 文件 | 行数 | 主要导出 | 用途 |
|---|---:|---|---|
| `bedrock-auth.ts` | 184 | `defaultChain`, `sigV4`, `region` | AWS 凭据链与 SigV4 请求签名 |
| `bedrock-cache.ts` | 50 | `BEDROCK_BREAKPOINT_CAP`, `breakpoints`, `cacheControl` | Bedrock Converse 缓存断点控制 |
| `bedrock-media.ts` | 188 | `ImageBlock`, `AudioBlock`, `VideoBlock`, `DocumentBlock` | Bedrock 媒体块格式转换 |
| `cache.ts` | 46 | `MAX_BREAKPOINTS`, `newBreakpoints`, `take`, `warnDropped`, `cacheControl` | 通用 Anthropic 风格提示词缓存断点预算管理 |
| `claude-model.ts` | 21 | `THINKING_BINDING_BETA`, `THINKING_TITLES_BETA`, `claudeVersion`, `claudeAtLeast`, `supportsThinkingBlockBinding` | Claude 版本解析与 beta header 判定 |
| `gateway-protocol.ts` | 86 | `gatewayProtocol` | 网关多协议路由包装 |
| `gemini-embed-content.ts` | 43 | `Values`, `UsageMetadata`, `content`, `config`, `usage` | Gemini/Vertex Embedding 请求与用量共用逻辑 |
| `gemini-generate-content.ts` | 225 | `SafetySetting`, `ModalityTokenCounts`, `chunk`, `Metadata`, `track`, `blocked` | Gemini `generateContent` 流解析与安全拦截 |
| `gemini-json-schema.ts` | 77 | `SCHEMA_MAPS`, `VALUES`, `mapValues`, `normalize` | Gemini JSON Schema 子集规范化 |
| `google-adc.ts` | 31 | `loadClient` | Google Application Default Credentials 客户端加载 |
| `image-sizing.ts` | 117 | `Size`, `Shape`, `Limits`, `isRequested`, `tier`, `fit` | 图像尺寸/分辨率/比例适配 |
| `interactions-job.ts` | 175 | `Content`, `NativeUsage`, `Interaction`, `STATUS`, `FAILURE`, `blocked` | Google Interactions 异步任务状态映射 |
| `lifecycle.ts` | 123 | `State`, `initial`, `refused`, `start`, `textStart`, `textDelta` | `step-start`/文本块生命周期状态机 |
| `media-input.ts` | 98 | `inlineBytes`, `blob`, `query`, `refID`, `decodedAsset`, `imageOutput` | 媒体资产字节/URL/引用解析 |
| `mistral-tool-id.ts` | 34 | `valid`, `hash`, `normalizer` | Mistral 工具调用 ID 规范化 |
| `open-responses-options.ts` | 81 | `TextVerbosity`, `ResponseIncludables`, `ServiceTiers` | Responses API 选项类型与枚举 |
| `responses-checkpoint.ts` | 107 | `make` | Responses 检查点压缩请求构造 |
| `responses-compaction.ts` | 210 | `make` | Responses 原生压缩请求构造 |
| `responses-hosted-tools.ts` | 104 | `common`, `isItem`, `stream`, `onDone` [E: packages/ai/src/protocols/utils/responses-hosted-tools.ts:30] | Responses 宿主托管工具（`web_search_call`、`file_search_call`、`code_interpreter_call`、`mcp_call`）流转换 |
| `speaker-turns.ts` | 12 | `group` | 转写结果按说话人轮次分组 |
| `speech-stream.ts` | 113 | `Audio`, `StepResult`, `delta`, `step`, `timestamps`, `voiceID` | 语音流分块与时间戳聚合 |
| `tool-schema.ts` | 118 | `ToolSchemaProjection` | 工具 JSON Schema 兼容投影 |
| `tool-stream.ts` | 237 | `PendingTool`, `State`, `AppendOutcome`, `empty`, `isError`, `start` | 流式工具参数拼装与错误校验状态机 |

## Sources

- `packages/ai/src/protocols/`（57 个顶层 `.ts` 模块）
- `packages/ai/src/protocols/utils/`（23 个工具 `.ts` 模块）
- `packages/ai/src/protocols/shared.ts`

## 相关

- [LLM 协议适配层](../subsystems/model-layer/llm-protocols.md)
- [LLM 协议引擎](../subsystems/model-layer/llm-protocol-engine.md)
- [`@opencode/ai` 多模态接口](../subsystems/model-layer/ai-multimodal.md)
- [Provider Facade 与生成包清单目录](./llm-provider-facade-catalog.md)
- [`@opencode/ai` 事件、Usage 与错误目录](./llm-event-catalog.md)
- [推理变体表与 Effort 更新机制](./reasoning-variant-tables.md)
