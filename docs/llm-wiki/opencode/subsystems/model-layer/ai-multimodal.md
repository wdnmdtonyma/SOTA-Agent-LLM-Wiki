---
id: model-layer.ai-multimodal
title: "@opencode/ai 多模态与实验性客户端（图像/视频/语音/转写/嵌入/决策）"
kind: subsystem
tier: T2
v: v2
source:
  - packages/ai/src/image.ts
  - packages/ai/src/video.ts
  - packages/ai/src/speech.ts
  - packages/ai/src/transcription.ts
  - packages/ai/src/embedding.ts
  - packages/ai/src/embedding-client.ts
  - packages/ai/src/decision.ts
  - packages/ai/src/decision-client.ts
  - packages/ai/src/media.ts
  - packages/ai/src/media-client.ts
  - packages/ai/src/media-io.ts
  - packages/ai/src/media-model.ts
  - packages/ai/src/media-state.ts
  - packages/ai/src/generation.ts
  - packages/ai/src/route/media.ts
  - packages/ai/src/route/media-protocol.ts
  - packages/ai/src/experimental.ts
  - packages/ai/src/experimental/extraction.ts
  - packages/ai/src/experimental/cloudflare-run-extraction.ts
  - packages/ai/src/experimental/realtime.ts
symbols: [Image, Video, Speech, Transcription, Embedding, EmbeddingClient, Decision, DecisionClient, Media, MediaClient, MediaIO, MediaProtocol, MediaRoute, Asset, routeOf, inlineRouteOf, requestParser, polling, Extraction, ExtractionResponse, cloudflareWorkersAIExtractionModel, Realtime, engines]
related: [model-layer.llm-protocol-engine, model-layer.llm-schema, model-layer.llm-protocols, model-layer.ai-rs, integrations.image, tool.media-generate, tool.classify]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/ai/src/` 将 `image`、`video`、`speech`、`transcription` 四类生成式媒体模态与 `embedding`、`decision` 两类内联模态，以及实验性 `Extraction` 与 `Realtime` 会话协商，统一建立在 `Media.Asset`、`MediaIO`、`MediaClient`、`MediaRoute`/`MediaProtocol` 与 `generation.ts` 轮询抽象之上。

## 能回答的问题

- `@opencode/ai` 支持哪 6 个正式非语言模态（外加 2 个实验性能力），它们各自的路由模式（`inline`/`stream`/`queued`）是什么？
- `Media.Asset` 如何保持纯数据可序列化，同时通过 `WeakMap` 缓存下载状态与编码视图？
- `MediaIO.download` 如何在重定向时保护源站专属 header/middleware 不泄露到第三方域名？
- `MediaClient.operations` 如何统一分派 `generate`/`stream`/`start`/`status`/`result`/`cancel`？
- `EmbeddingClient` 如何自动按 `maxValues` 分片并发请求并聚合向量与用量？
- `DecisionClient` 如何执行媒体内联化与严格问答契约校验？

## 正式模态与实验性能力总览

| 模态 / 能力 | 模块文件 | 支持操作 | 关键特性 |
|---|---|---|---|
| `image` | `image.ts` | `request` / `generate` / `stream` / `start` / `status` / `result` / `cancel` [E: packages/ai/src/image.ts:192] | 支持编辑/参考图 `images`、`n`、`aspect`、`resolution`（`1K`/`2K`/`4K`）、`image-partial` 预览事件与 `warnings` [E: packages/ai/src/image.ts:39] |
| `video` | `video.ts` | `request` / `generate` / `stream` / `start` / `status` / `result` / `cancel` [E: packages/ai/src/video.ts:177] | `start`/`end` 关键帧、`references`、`duration`、`aspect`（含 `"auto"`）、`resolution`（`480p`/`720p`/`1080p`/`4k`）、`sound`；**始终排队**，不支持直接流式 `collect` [E: packages/ai/src/ai.ts:43] |
| `speech` | `speech.ts` | `request` / `generate` / `stream` [E: packages/ai/src/speech.ts:159] | `voice`（字符串或 `{ id }`）、`format`（`mp3`/`wav`/`pcm`/`opus`/`aac`/`flac`）、`speed`、`language`、`instructions`、`timestamps`；流式 `finish` 携带完整音频拼接 [E: packages/ai/src/speech.ts:96] |
| `transcription` | `transcription.ts` | `request` / `generate` / `stream` / `start` / `status` / `result` / `cancel` [E: packages/ai/src/transcription.ts:219] | `timestamps`（`"none" | "segment" | "word"`）、`diarize`、`speakers`；输出 `segments`/`words`/`language`/`durationSeconds` [E: packages/ai/src/transcription.ts:40] |
| `embedding` | `embedding.ts`、`embedding-client.ts` | `request` / `generate` [E: packages/ai/src/embedding.ts:105] | 输入支持 `string | Media.Asset`、`dimensions`、`inputType`（`"query" | "document"`）；按 `maxValues` 自动分片并发 [E: packages/ai/src/embedding-client.ts:43] |
| `decision` | `decision.ts`、`decision-client.ts` | `request` / `generate` [E: packages/ai/src/decision.ts:265] | 输入支持 `text`/`json`/`media`；三类强类型题型 `predicate`/`choice`/`score` 与严格回答校验 [E: packages/ai/src/decision.ts:75] |
| `Extraction`（实验） | `experimental.ts`、`experimental/extraction.ts`、`experimental/cloudflare-run-extraction.ts` | 导出 `Extraction`、`ExtractionResponse`、`cloudflareWorkersAIExtractionModel` [E: packages/ai/src/experimental.ts:1] | 结构化字段抽取，覆盖 `text`/`number`/`date`/`time`/`datetime`/`duration`/`list`/`estimate`/`forecast` 并解码 `p_null`/`p_below` 等 wire 键 [E: packages/ai/src/experimental/extraction.ts:58] |
| `Realtime`（实验） | `experimental.ts`、`experimental/realtime.ts` | `Realtime.connect`、`engines` [E: packages/ai/src/experimental/realtime.ts:53] | 会话协商（WebRTC SDP 或 WebSocket 临时令牌）：内置 `openai-live`、`openai-realtime`、`xai-realtime`、`gemini-live` 四引擎 [E: packages/ai/src/experimental/realtime.ts:45] |

## 资产模型与 I/O（`media.ts`、`media-state.ts`、`media-io.ts`）

- **4 种 `Media.Source`**：`bytes`（`Uint8Array`）、`base64`、`url`（含可选 `expiresAt`）与 `ref`（提供商句柄，如 OpenAI `file_id`、Gemini URI、`gs://`）[E: packages/ai/src/media.ts:20]。
- **纯数据 `Media.Asset`**：构造时按“显式声明 → magic bytes 嗅探 → `application/octet-stream`”推导 `mediaType`，并提供 `kind`（`image`/`video`/`audio`/`document`/`other`）与无副作用的 `inline()` 同步视图 [E: packages/ai/src/media.ts:106]。
- **包外状态隔离（`media-state.ts`）**：`url` 下载用的 `headers`/`middleware` 及缓存后的 `bytes`/`base64` 保存在模块级 `WeakMap`（`assetState`）中，确保 `Asset` 本身始终可安全序列化 [E: packages/ai/src/media-state.ts:13]。
- **安全流式 I/O（`media-io.ts`）**：
  - `bytes` / `base64` / `dataUrl` 会复用 `assetState` 缓存；`ref` 源不可本地物化并报错 `InvalidRequest` [E: packages/ai/src/media-io.ts:21]。
  - `chunks` 对未缓存的 `url` 直接透传网络字节流而不缓冲整份文件 [E: packages/ai/src/media-io.ts:46]。
  - `write` 先写入同目录 `${path}.${uuid}.tmp` 临时文件，完成后原子 `rename`，失败时清理临时文件 [E: packages/ai/src/media-io.ts:79]。
  - `download` 在携带源站专属 `headers`/`middleware` 时强制 `withoutRedirects` 手动跟随重定向（上限 `MAX_DOWNLOAD_REDIRECTS = 10`）；一旦跳转到非同源 URL，立即剥离这些 header/middleware 并切回普通下载，防止凭据泄露 [E: packages/ai/src/media-io.ts:96]。

## 媒体协议与路由分派（`media-model.ts`、`media-client.ts`、`route/media*.ts`、`generation.ts`）

- **按调用实时组合路由（`media-model.ts`）**：`routeOf` 与 `inlineRouteOf` 不把路由状态缓存在 `Model` 对象上，而是在每次调用时读取 `model.api`、`auth` 与请求级 `apiKey` 动态构造 `MediaRoute`（`inline` / `stream` / `queued`）[E: packages/ai/src/media-model.ts:17]。`requestParser` 把同步 Schema 校验失败统一转为 `AIError.InvalidRequest` [E: packages/ai/src/media-model.ts:58]。
- **三类 `MediaProtocol.Body`**：`json`（含可选 `query`）、`multipart`（`FormData`）与 `binary`（原始 `Uint8Array` + `contentType`）[E: packages/ai/src/route/media-protocol.ts:19]。协议同时支持 `Prepare` 预上传钩子（如先传文件再发请求）[E: packages/ai/src/route/media-protocol.ts:45]。
- **统一的 `MediaClient.operations`**：
  - `generate`：内联/流式路由直接执行；排队路由先 `start` 再通过 `generation.wait` 轮询至终态 [E: packages/ai/src/media-client.ts:71]。
  - `stream`：`stream` 路由直接吐事件；`queued` 路由吐 `generation-progress` 观测后展开终态响应；`inline` 路由将单次响应包装为事件数组 [E: packages/ai/src/media-client.ts:78]。
  - `start` / `status` / `result` / `cancel`：在非排队路由上直接返回 `AIError.Unsupported`；缺少取消接口的排队路由同样返回 `Unsupported` [E: packages/ai/src/media-client.ts:62]。
- **轮询默认参数（`generation.ts`）**：默认 `interval = 5s`、`timeout = 10m`、`CANCEL_TIMEOUT = 5s`；`Status` 覆盖 `running`（含 `progress`、`window`/`totalWindows`、`etaSeconds`、`queuePosition`、`previewUrls`）、`completed`、`failed`、`cancelled` 与 `expired` [E: packages/ai/src/generation.ts:14]。

## 专用内联客户端：`EmbeddingClient` 与 `DecisionClient`

### EmbeddingClient（`embedding-client.ts`）

- 读取 `Api.maxValues(api.maxValues, request.model.id)`；若 `values.length > maxValues`，则切分成多批并以 `CONCURRENCY = 4` 并发发送 [E: packages/ai/src/embedding-client.ts:35]。
- 合并结果时按原序拼接向量，仅在**所有**分片均报告 `usage` 时用 `addUsage` 求和；各分片 `native` 元数据按序收进 `native[key].responses` 数组 [E: packages/ai/src/embedding-client.ts:55]。
- 最终校验返回向量总数等于 `request.values.length`，不一致则报 `AIError.InvalidOutput` [E: packages/ai/src/embedding-client.ts:24]。

### DecisionClient（`decision-client.ts`）

- 支持 `DecisionModelCompatibility.mediaInput` 描述宿主的媒体位置（`assets`、`state` 或顶层 `root`）[E: packages/ai/src/decision.ts:184]。
- 当 `api.protocol.inlineMedia` 为真时，调用前通过 `MediaIO.materialize` 将所有 `url` 媒体拉取为内联字节（并透传解析后的请求超时）[E: packages/ai/src/decision-client.ts:44]。
- **`answersMatch` 严格契约校验**：逐题校验返回数组长度、题名顺序、题型一致（允许 `error` 变体）、`choice` 选中值及概率分布集合完全匹配、`score` 落在 `[0, levels.length - 1]` 且层级完整；任何违反均直接报 `AIError.InvalidOutput` [E: packages/ai/src/decision-client.ts:74]。

## 实验性 Realtime 引擎

`experimental/realtime.ts` 的 `engines` 数组内置 4 套实时语音协商引擎，默认鉴权模式为 `"ephemeral"`（铸造临时令牌），也支持 `"none"` 与 `"direct"` [E: packages/ai/src/experimental/realtime.ts:37]：

- `openai-live`（provider `openai`、`api: "live"`、仅 `webrtc`）
- `openai-realtime`（provider `openai`、`api: "realtime"`、`webrtc` & `websocket`）
- `xai-realtime`（provider `xai`、`api: "realtime"`、仅 `websocket`）
- `gemini-live`（provider `google`、`api: "bidi-generate-content"`、仅 `websocket`）

## 设计动机与常见 Gotcha

- **`url` 资产下载不使用调用方 `withMiddleware`**：`MediaIO.download` 明确清除了 `CurrentMiddleware`，仅使用资产自身绑定的 `state.middleware`（且仅在同源跳转时保留），避免把鉴权钩子误用到任意第三方 CDN；但客户端级 `AI.layerMiddleware` 仍包裹所有下载 [E: packages/ai/src/media-io.ts:109]。
- **`SpeechFinishEvent` 持有完整音频**：流式语音 `finish.audio` 会拼接全部 `audio-delta` 分片，因此长音频在流式过程中会在内存驻留完整剪辑 [E: packages/ai/src/speech.ts:96]。
- **Video 无流式收集**：`ai.ts` 为 `video` 注册的 `collect` 固定失败为 `Unsupported("Video APIs do not stream")` [E: packages/ai/src/ai.ts:42]。

## Sources

- `packages/ai/src/ai.ts`
- `packages/ai/src/image.ts`
- `packages/ai/src/video.ts`
- `packages/ai/src/speech.ts`
- `packages/ai/src/transcription.ts`
- `packages/ai/src/embedding.ts`
- `packages/ai/src/embedding-client.ts`
- `packages/ai/src/decision.ts`
- `packages/ai/src/decision-client.ts`
- `packages/ai/src/media.ts`
- `packages/ai/src/media-client.ts`
- `packages/ai/src/media-io.ts`
- `packages/ai/src/media-model.ts`
- `packages/ai/src/media-state.ts`
- `packages/ai/src/generation.ts`
- `packages/ai/src/route/media.ts`
- `packages/ai/src/route/media-protocol.ts`
- `packages/ai/src/experimental.ts`
- `packages/ai/src/experimental/extraction.ts`
- `packages/ai/src/experimental/cloudflare-run-extraction.ts`
- `packages/ai/src/experimental/realtime.ts`

## 相关

- [llm-protocol-engine.md](./llm-protocol-engine.md)
- [llm-schema.md](./llm-schema.md)
- [llm-protocols.md](./llm-protocols.md)
- [ai-rs.md](./ai-rs.md)
- [image.md](../integrations/image.md)
- [media-generate.md](../../surface/tools/media-generate.md)
- [classify.md](../../surface/tools/classify.md)
