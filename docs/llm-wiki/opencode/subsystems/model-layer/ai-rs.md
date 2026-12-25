---
id: model-layer.ai-rs
title: "opencode-ai Rust SDK 工作区（packages/ai-rs）"
kind: subsystem
tier: T2
v: na
source:
  - packages/ai-rs/AGENTS.md
  - packages/ai-rs/Cargo.toml
  - packages/ai-rs/crates/opencode-ai/Cargo.toml
  - packages/ai-rs/crates/opencode-ai/src/lib.rs
  - packages/ai-rs/crates/opencode-ai/src/error.rs
  - packages/ai-rs/crates/opencode-ai/src/transport/sse.rs
  - packages/ai-rs/crates/opencode-ai/src/transport/aws_eventstream.rs
  - packages/ai-rs/crates/opencode-ai/src/transport/reqwest_transport.rs
  - packages/ai-rs/crates/opencode-ai/src/property_tests.rs
  - packages/ai-rs/crates/opencode-ai-replay/Cargo.toml
  - packages/ai-rs/crates/opencode-ai-bench/Cargo.toml
  - packages/ai-rs/fuzz/Cargo.toml
  - packages/ai-rs/script/sync-catalog.ts
symbols: [opencode_ai, opencode_ai_replay, opencode_ai_bench, ReqwestTransport, SseDecoder, SseEvent, SseOptions, HttpContext, HttpRateLimitDetails, TransportType, TransportOperation, TimeoutScope, NetworkPhase, syncCatalogs]
related: [model-layer.llm-protocol-engine, model-layer.llm-schema, model-layer.llm-protocols, model-layer.llm-tools, model-layer.ai-multimodal, peripheral.http-recorder]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/ai-rs` 是 `@opencode/ai` 的原生 Rust 移植工作区（workspace `edition = "2024"`、`version = "0.1.1"`），由 `opencode-ai`、`opencode-ai-replay`、`opencode-ai-bench` 三个成员 crate 与独立的 15 目标 `fuzz` 包组成；它通过共享 cassette、同步生成目录与镜像示例与 TypeScript 端保持 wire 行为一致，同时采用 Rust 习惯的强类型公共 API。

## 能回答的问题

- `packages/ai-rs` 包含哪些 Cargo crate 与 fuzz 目标，各自承担什么职责？
- `opencode-ai` 与 `@opencode/ai` 如何保持同步（cassette、models.dev 目录、示例、changelog）？
- Rust 端相对 TypeScript 端有哪些**刻意登记的公共 API 差异**？
- `opencode-ai` 如何实现增量零拷贝 SSE / AWS event-stream 解码与复用 `reqwest::Client`？
- `tear-pbt` 属性测试与 `fuzz/` 覆盖了哪些协议与解码不变量？

## Workspace 与 crate 结构

`packages/ai-rs/Cargo.toml` 使用 Cargo resolver 3（`rust-version = "1.88"`，`edition = "2024"`），全局启用 `unsafe_code = "deny"`、`unused_must_use = "deny"`、`await_holding_lock = "deny"` 与 `await_holding_refcell_ref = "deny"` [E: packages/ai-rs/Cargo.toml:1]。

| 成员 / 包 | 路径 | 职责 |
|---|---|---|
| `opencode-ai` | `crates/opencode-ai/` | 核心 SDK，启用 `#![deny(missing_docs)]`；暴露 `api`/`apis`/`auth`/`client`/`error`/`loop_runner`/`media`/`provider`/`providers`/`schema`/`secret`/`tool`/`transport`，以及特性门控的 `experimental` 与 `testing` [E: packages/ai-rs/crates/opencode-ai/src/lib.rs:14] |
| `opencode-ai-replay` | `crates/opencode-ai-replay/` | 与 `@opencode/http-recorder` 对齐的 cassette 回放一致性 harness（`publish = false`） [E: packages/ai-rs/crates/opencode-ai-replay/Cargo.toml:3] |
| `opencode-ai-bench` | `crates/opencode-ai-bench/` | 基于 `divan` 的 `pipeline` 与 `responses` 基准测试（`publish = false`） [E: packages/ai-rs/crates/opencode-ai-bench/Cargo.toml:3] |
| `opencode-ai-fuzz` | `fuzz/`（被 workspace `exclude`） | 独立 `cargo-fuzz` + `libfuzzer-sys` 包，包含 **15** 个 fuzz target 与 `seed-corpus` 示例 [E: packages/ai-rs/fuzz/Cargo.toml:1] |

- **精简默认特性（Cargo `default`）**：默认仅启用 `rustls-ring`、`openai`、`anthropic`、`google`、`openai-compatible` 与 `catalog`；提供 `all-providers`、`all-media`（`decision`/`embedding`/`image`/`speech`/`transcription`/`video`）、`full` 与 opt-in `testing`（避免测试桩进入发行包）组合包 [E: packages/ai-rs/crates/opencode-ai/Cargo.toml:20]。
- **平铺示例目录**：`crates/opencode-ai/examples/` 下共 **55** 个 `.rs` 示例文件，采用 `<topic>_<name>.rs` 平铺命名以让 Cargo 自动发现而无需修改 `Cargo.toml`；每个示例自带 `#[cfg(test)]` cassette 测试（CI 运行 `cargo test --examples`）[E: packages/ai-rs/AGENTS.md:11]。

## 与 `@opencode/ai` 的同步契约

1. **能力与 Wire 行为同步发布**：能力、wire 格式、默认值、错误分类、provider 与模型改动必须同时落在 `packages/ai` 与 `packages/ai-rs`（同一 PR 或同步开启的关联 PR）[E: packages/ai-rs/AGENTS.md:7]。
2. **单一 Cassette 真相源**：recordings 仅存放在 `packages/ai/test/fixtures/recordings/`，两侧原地精确重放；禁止拷贝、单侧修改或为凑通过而放宽 matcher [E: packages/ai-rs/AGENTS.md:54]。
3. **自动同步内置 Catalog**：`crates/opencode-ai/catalog/` 与 `packages/ai/src/providers/catalog/` 均包含 `anthropic.json`、`openai.json`、`opencode.json` **3** 份生成文件。禁止手改 Rust 副本；统一通过 `bun run --cwd packages/ai catalog` 或 `script/sync-catalog.ts`（支持 `--check` 零漂移校验）生成与同步 [E: packages/ai-rs/script/sync-catalog.ts:24]。
4. **镜像 Changelog 与示例**：用户可见改动同步更新两侧 `CHANGELOG.md` [E: packages/ai-rs/AGENTS.md:9]；Rust 额外提供 14 个按 provider 展示强类型 handle 的示例，TS 保留 Effect 专属测试与教程示例 [E: packages/ai-rs/AGENTS.md:11]。
5. **发布流程**：`opencode-ai` 仅通过 `.github/workflows/release-ai-rs.yml` 的 crates.io trusted publishing（OIDC）在 `refs/heads/dev` 发布，禁止工作站直接 `cargo publish` [E: packages/ai-rs/AGENTS.md:72]。

## 与 `@opencode/ai` 的刻意 API 差异

`packages/ai-rs/AGENTS.md` 逐条登记了以下有意为之的 Rust 惯用法差异 [E: packages/ai-rs/AGENTS.md:15]：

- **`IntoFuture` 流式调用构建器**：`client.generate(req).websocket(ws).await?`、`client.agent_loop(req).until(stop).collect().await?`，替代 `*_with` 配对方法或尾随 options 参数；`Client` 实现 `Default` 并在 `close(self)` 消费自身 [E: packages/ai-rs/AGENTS.md:15]。
- **强类型 Per-Provider Handle**：内置 provider 暴露独立结构体（如 `OpenAi::from_env()`、`Anthropic::from_env()`、`ElevenLabs::from_env()`、`Azure::resource(...).build()?`），使不支持的模态在编译期失败；自定义动态 `Provider` 使用可失败的 `try_model` / `try_image`；`Model` 由 `Arc` 支撑实现 O(1) 克隆 [E: packages/ai-rs/AGENTS.md:16]。
- **统一 `ai::*` 模态子客户端**：`ai::image()` / `video()` / `speech()` / `transcription()` 返回子客户端，`extract` 直接挂在 `client.extract` / `ai::extract` [E: packages/ai-rs/AGENTS.md:17]。
- **封闭强类型 `ProviderOptions` 替代无类型 `native`**：通过 `.provider_options(...)` 与 `Request::reasoning_effort(...)` 做协议级校验（错配协议返回 `AiErrorReason::InvalidRequest`）；原始 wire JSON 覆盖统一走 `HttpOptions::body(serde_json::Value)` [E: packages/ai-rs/AGENTS.md:19]。
- **公开接口消除 `serde_json::Map` 与松散字符串**：使用 `serde_json::Value`、`ToolDefinition::hosted(...)`、`ModelCost` 结构体、`ServiceTier`/`AnthropicSpeed`/`AspectRatio`/`Resolution`/`SpeechFormat`/`ReasoningEffort` 枚举、`std::time::Duration` 及 `CompactionContent::{Encrypted(String), Summary(Option<String>)}`（使非法双态不可表示）[E: packages/ai-rs/AGENTS.md:20]。
- **HTTP 元数据上提到 `AiError`**：`message`、`http`、`body`、`code` 统一驻留在 `AiError` 上（搭配 `http()`/`status()`/`retry_after()`/`is_retryable()` 等方法），使 `AiErrorReason` 保持精简；`HttpContext` 的 `Debug` 实现自动通过 `RedactedUrl`/`RedactedHeaders` 脱敏 [E: packages/ai-rs/crates/opencode-ai/src/error.rs:22]。
- **零额外依赖流式消费**：所有 5 个 `*EventStream` 均提供固有 `.next().await` 同时实现 `futures_core::Stream`，`EventStream` 附加 `collect_text()` / `collect_response()` / `collect_loop()`，并移除冗余的 `Client::collect` [E: packages/ai-rs/AGENTS.md:23]。
- **统一 `Tool` builder 与 `ToolHandler` trait**：`Tool::typed::<I>(name, desc)` 合并原多个构造器；有状态工具实现 `ToolHandler` 并经 `Tool::from_handler` 接入 [E: packages/ai-rs/AGENTS.md:24]。
- **`#[non_exhaustive]`、极简 setter 与 `Secret` TLS**：开放枚举/配置标 `#[non_exhaustive]`，移除重复 `with_*` 前缀，低层 framing 保持 `pub(crate)`，`ClientTls` 以 `Secret` 保存 `key_pem` 与 `passphrase` [E: packages/ai-rs/AGENTS.md:25]。
- **`MediaAsset::from_*` 与异步文件 I/O**：`ai::file` 与 `MediaAsset::from_file` 默认异步（提供显式 `from_file_sync`），资产 I/O 挂在 `MediaAsset` 与 `client.media()` [E: packages/ai-rs/AGENTS.md:26]。

## 增量零拷贝流式与性能策略

- **字节切片增量解析**：
  - `transport/sse.rs` 实现增量 UTF-8 + SSE 状态机（`BomState`、`LineEnding`、`DataState`），容忍跨分片 UTF-8 码点与 CRLF 边界，并镜像 `framing.ts` 的 `[DONE]` 与事件名过滤策略 [E: packages/ai-rs/crates/opencode-ai/src/transport/sse.rs:31]。
  - `transport/aws_eventstream.rs` 手写 IEEE 802.3 CRC-32 查找表（反射多项式 `0xEDB8_8320`），校验 prelude 与消息校验和，解码全部 10 种 AWS event-stream header 类型并支持按需惰性 JSON 包装 [E: packages/ai-rs/crates/opencode-ai/src/transport/aws_eventstream.rs:24]。
- **复用 HTTP 客户端与定时器**：`ReqwestTransport` 通过 `LazyLock` 全局复用默认 `reqwest::Client` 与独立禁用重定向的 `MANUAL_REDIRECT_CLIENT`（供带凭据的媒体下载使用，防止重定向泄露凭证）[E: packages/ai-rs/crates/opencode-ai/src/transport/reqwest_transport.rs:36]。流式 chunk/total 超时复用单个惰性 `tokio::time::Sleep`，避免按分片分配 `timeout` [E: packages/ai-rs/AGENTS.md:49]。
- **热路径零多余分配**：直接向借用结构体（`Cow<'a, str>`）反序列化，原地追加累计文本 [E: packages/ai-rs/AGENTS.md:48]，并严格禁止热路径持锁跨 `.await` [E: packages/ai-rs/AGENTS.md:50]。

## `tear-pbt` 属性测试与 Fuzzing

- **属性测试（`tear-pbt`）**：`crates/opencode-ai/src/property_tests.rs` 与 `tests/protocol_properties.rs` 使用 `tear-pbt`（依赖固定 git rev）通过 `split_at_cuts` 对任意字节切分（含空分片）验证 SSE 解码器、AWS event-stream、各流式协议解码器、错误分类与 data URL 解析的分片不变性 [E: packages/ai-rs/crates/opencode-ai/src/property_tests.rs:24]。
- **15 个 Fuzz Target（`fuzz/Cargo.toml`）**：覆盖 `sse_decoder`、`aws_eventstream`、`websocket_frames`、`data_url` 以及 11 个协议目标（`protocol_openai_chat`、`protocol_openai_responses`、`protocol_open_responses`、`protocol_anthropic_messages`、`protocol_bedrock_converse`、`protocol_gemini`、`protocol_google_interactions`、`protocol_cohere_chat`、`protocol_mistral_chat`、`protocol_venice_chat`、`protocol_gateway`）[E: packages/ai-rs/fuzz/Cargo.toml:23]。

## 设计动机与常见 Gotcha

- **严禁测试外 `unwrap`/`expect`**：仅允许静态不变量保障的 `Provider::expect_model_for_kind` / `expect_default_language_model` 以及进程一次性初始化 `LazyLock`（如 `ReqwestTransport::default_client`、`Client::default_http`、内置 `catalog.rs` `include_str!`）[E: packages/ai-rs/AGENTS.md:43]。
- **`ReqwestTransport::new(custom_client)` 与 `RedirectMode::Manual`**：自定义 `reqwest::Client` 不会自动覆写 `manual_redirect_client`；若自定义客户端配了代理或根证书，需显式调用 `with_manual_redirect_client(...)` 传入同样禁用重定向的客户端 [E: packages/ai-rs/crates/opencode-ai/src/transport/reqwest_transport.rs:36]。

## Sources

- `packages/ai-rs/AGENTS.md`
- `packages/ai-rs/Cargo.toml`
- `packages/ai-rs/crates/opencode-ai/Cargo.toml`
- `packages/ai-rs/crates/opencode-ai/src/lib.rs`
- `packages/ai-rs/crates/opencode-ai/src/error.rs`
- `packages/ai-rs/crates/opencode-ai/src/transport/sse.rs`
- `packages/ai-rs/crates/opencode-ai/src/transport/aws_eventstream.rs`
- `packages/ai-rs/crates/opencode-ai/src/transport/reqwest_transport.rs`
- `packages/ai-rs/crates/opencode-ai/src/property_tests.rs`
- `packages/ai-rs/crates/opencode-ai-replay/Cargo.toml`
- `packages/ai-rs/crates/opencode-ai-bench/Cargo.toml`
- `packages/ai-rs/fuzz/Cargo.toml`
- `packages/ai-rs/script/sync-catalog.ts`

## 相关

- [llm-protocol-engine.md](./llm-protocol-engine.md)
- [llm-schema.md](./llm-schema.md)
- [llm-protocols.md](./llm-protocols.md)
- [llm-tools.md](./llm-tools.md)
- [ai-multimodal.md](./ai-multimodal.md)
- [http-recorder.md](../peripheral/http-recorder.md)
