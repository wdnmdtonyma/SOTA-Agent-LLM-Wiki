---
id: peripheral.http-recorder
title: HTTP 与 WebSocket Cassette 录制回放（`packages/http-recorder`）
kind: subsystem
tier: T2
v: na
source:
  - packages/http-recorder/package.json
  - packages/http-recorder/src/index.ts
symbols:
  - "@opencode/http-recorder"
  - HttpRecorder
  - HttpRecorder.layer
  - HttpRecorder.layerFetch
  - HttpRecorder.layerSocket
  - HttpRecorder.layerWebSocketConstructor
  - HttpRecorder.hasCassetteSync
  - HttpRecorder.removeCassetteSync
related:
  - model-layer.ai-multimodal
  - model-layer.ai-rs
  - peripheral.simulation
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/http-recorder/`（`@opencode/http-recorder` `2.6.7`）是面向 Effect `HttpClient` 与 `Socket`/`WebSocketConstructor` 的确定性 cassette 录制/回放库，支持脱敏、请求匹配与回放比对，供 `@opencode/ai` 与 Rust `opencode-ai` 共享测试磁带。

## 能回答的问题

- `HttpRecorder` 导出了哪 6 个运行期函数与 7 个类型？
- `layer` / `layerFetch` 与 `layerSocket` / `layerWebSocketConstructor` 的依赖差异是什么？
- `packages/http-recorder/src/` 如何拆分 cassette 存储、HTTP/WS 录制、敏感信息脱敏与回放状态？

## 公共 API（`HttpRecorder`）

`@opencode/http-recorder` 是公开 npm 包（`sideEffects: false`，`node >= 22`，peer 依赖 `effect` `4.1.0` catalog） [E: packages/http-recorder/package.json:2] [E: packages/http-recorder/package.json:24] [E: packages/http-recorder/package.json:41] [E: packages/http-recorder/package.json:58]：

| 方法 | 签名定位 | 职责 |
| --- | --- | --- |
| `HttpRecorder.layer` | `(name, options?) -> Layer<HttpClient, never, HttpClient>` | 包装既有 Effect `HttpClient` 进行录制或回放 [E: packages/http-recorder/src/index.ts:11] |
| `HttpRecorder.layerFetch` | `(name, options?) -> Layer<HttpClient>` | 无上游依赖，直接构造基于 fetch 的录制/回放 `HttpClient` [E: packages/http-recorder/src/index.ts:15] |
| `HttpRecorder.layerSocket` | `(name, options?) -> Layer<Socket, never, Socket>` | 包装既有 Effect `Socket` 进行 WebSocket 录制/回放 [E: packages/http-recorder/src/index.ts:16] |
| `HttpRecorder.layerWebSocketConstructor` | `(name, options?) -> Layer<WebSocketConstructor, never, WebSocketConstructor>` | 包装 `Socket.WebSocketConstructor` [E: packages/http-recorder/src/index.ts:20] |
| `HttpRecorder.hasCassetteSync` | `(name, options?) -> boolean` | 同步检查指定 cassette 是否存在 [E: packages/http-recorder/src/index.ts:24] |
| `HttpRecorder.removeCassetteSync` | `(name, options?) -> void` | 同步删除指定 cassette [E: packages/http-recorder/src/index.ts:25] |

同时在 `HttpRecorder` namespace 下导出 `JsonValue`、`CassetteMetadata`、`RecorderOptions`、`RedactOptions`、`RequestMatcher`、`RequestSnapshot`、`SocketRecorderOptions` [E: packages/http-recorder/src/index.ts:30] [E: packages/http-recorder/src/index.ts:34] [E: packages/http-recorder/src/index.ts:42]。

## 内部模块划分

- `src/cassette/{model,store}.ts`：cassette 数据结构与磁盘读写（同步检查/删除）。
- `src/http/{matching,model,recorder}.ts`：HTTP 请求归一化快照、匹配策略与录制/回放拦截器。
- `src/websocket/{model,recorder}.ts`：WebSocket 帧模型与录制/回放层。
- `src/redaction/{redactor,secrets}.ts`：增量式敏感头/secret 脱敏与保留策略（对应 `RedactOptions`）。
- `src/replay/{comparison,state}.ts`：回放游标状态与请求差异比对。

## Gotcha

- 包构建脚本除了 `typecheck` / `build` 外，还提供 `verify:package`（`script/verify-package.ts`）验证发布产物完整性 [E: packages/http-recorder/package.json:34]。
- 该包已由 `packages/llm` 时代配套能力演进至 `effect` `4.1.0` 原生 `effect/http` 与 `effect/socket` 模块导入 [E: packages/http-recorder/src/index.ts:2] [E: packages/http-recorder/src/index.ts:3]。

## Sources

- `packages/http-recorder/package.json`
- `packages/http-recorder/src/index.ts`

## 相关

- [多模态 `@opencode/ai`](../model-layer/ai-multimodal.md)
- [Rust `opencode-ai`（`ai-rs`）](../model-layer/ai-rs.md)
- [OpenCode Drive 仿真测试框架](simulation.md)
