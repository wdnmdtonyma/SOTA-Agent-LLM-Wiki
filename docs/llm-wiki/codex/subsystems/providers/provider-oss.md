---
id: subsys.providers.provider-oss
title: OSS providers
kind: subsystem
tier: T2
source: [codex-rs/model-provider-info/src/lib.rs, codex-rs/ollama/src/client.rs, codex-rs/ollama/src/lib.rs, codex-rs/ollama/src/url.rs, codex-rs/ollama/src/parser.rs, codex-rs/ollama/src/pull.rs, codex-rs/lmstudio/src/client.rs, codex-rs/utils/oss/src/lib.rs]
symbols: [create_oss_provider, OLLAMA_OSS_PROVIDER_ID, LMSTUDIO_OSS_PROVIDER_ID, OllamaClient, LMStudioClient, ensure_oss_provider_ready, ensure_oss_ready, ensure_responses_supported, base_url_to_host_root, PullEvent]
related: [subsys.providers.overview, subsys.providers.responses-api, subsys.providers.model-catalog, subsys.providers.http-client]
evidence: explicit
status: verified
updated: f8cc658d46
---

> OSS providers 是本地 OpenAI-compatible provider defaults：Ollama 默认 `http://localhost:11434/v1`，LM Studio 默认 `http://localhost:1234/v1`，auth 为空、wire API 为 Responses、websocket 不支持；Ollama model management 使用 native `/api/*` endpoints，LM Studio probe/fetch/load 使用 OpenAI-compatible paths，download 走 `lms get` CLI。[E: codex-rs/model-provider-info/src/lib.rs:771][E: codex-rs/model-provider-info/src/lib.rs:772][E: codex-rs/model-provider-info/src/lib.rs:774][E: codex-rs/model-provider-info/src/lib.rs:775][E: codex-rs/model-provider-info/src/lib.rs:930][E: codex-rs/model-provider-info/src/lib.rs:942][E: codex-rs/model-provider-info/src/lib.rs:949][E: codex-rs/model-provider-info/src/lib.rs:969][E: codex-rs/model-provider-info/src/lib.rs:970][E: codex-rs/ollama/src/client.rs:58][E: codex-rs/ollama/src/client.rs:91][E: codex-rs/ollama/src/client.rs:147][E: codex-rs/lmstudio/src/client.rs:39][E: codex-rs/lmstudio/src/client.rs:88][E: codex-rs/lmstudio/src/client.rs:58][E: codex-rs/lmstudio/src/client.rs:164]

## 能回答的问题

- Ollama/LM Studio built-in provider 的默认 base URL 如何生成？
- `CODEX_OSS_PORT` 和 `CODEX_OSS_BASE_URL` 如何覆盖 OSS base URL？
- 推理 API 与本地模型管理 API 为什么不是同一组路径？
- Ollama pull stream 怎样解码进度和错误？
- LM Studio client 如何找到 `lms` CLI 并下载模型？

## 职责边界

`model-provider-info` 定义 OSS provider 的 OpenAI-compatible Responses endpoint;`ollama` / `lmstudio` crates 是本地 server/model 管理 helper,负责 probe、列模型、pull/download/load,不是 Responses request runtime。[E: codex-rs/model-provider-info/src/lib.rs:930][E: codex-rs/model-provider-info/src/lib.rs:949][E: codex-rs/ollama/src/client.rs:34][E: codex-rs/lmstudio/src/client.rs:19][I]

## 关键 crate/文件

- `codex-rs/model-provider-info/src/lib.rs`: OSS provider id、default ports、base URL env overrides、provider info shape。[E: codex-rs/model-provider-info/src/lib.rs:771][E: codex-rs/model-provider-info/src/lib.rs:772][E: codex-rs/model-provider-info/src/lib.rs:774][E: codex-rs/model-provider-info/src/lib.rs:775][E: codex-rs/model-provider-info/src/lib.rs:930][E: codex-rs/model-provider-info/src/lib.rs:949][E: codex-rs/model-provider-info/src/lib.rs:970]
- `codex-rs/ollama/src/client.rs`: Ollama probe、model list、version、pull stream。[E: codex-rs/ollama/src/client.rs:34][E: codex-rs/ollama/src/client.rs:56][E: codex-rs/ollama/src/client.rs:90][E: codex-rs/ollama/src/client.rs:116][E: codex-rs/ollama/src/client.rs:143]
- `codex-rs/ollama/src/url.rs`: OpenAI-compatible `/v1` URL detection 和 host root conversion。[E: codex-rs/ollama/src/url.rs:2][E: codex-rs/ollama/src/url.rs:8]
- `codex-rs/lmstudio/src/client.rs`: LM Studio probe/fetch/load/download model 和 `lms` lookup。[E: codex-rs/lmstudio/src/client.rs:19][E: codex-rs/lmstudio/src/client.rs:38][E: codex-rs/lmstudio/src/client.rs:57][E: codex-rs/lmstudio/src/client.rs:87][E: codex-rs/lmstudio/src/client.rs:88][E: codex-rs/lmstudio/src/client.rs:100][E: codex-rs/lmstudio/src/client.rs:119][E: codex-rs/lmstudio/src/client.rs:160][E: codex-rs/lmstudio/src/client.rs:164]

## 数据模型

- `OLLAMA_OSS_PROVIDER_ID` 是 `ollama`，`LMSTUDIO_OSS_PROVIDER_ID` 是 `lmstudio`；default ports 分别是 11434 和 1234。[E: codex-rs/model-provider-info/src/lib.rs:771][E: codex-rs/model-provider-info/src/lib.rs:772][E: codex-rs/model-provider-info/src/lib.rs:774][E: codex-rs/model-provider-info/src/lib.rs:775]
- `create_oss_provider_with_base_url` 创建 name `gpt-oss`、base_url、无 env_key/auth/aws/query/header/retry override、`requires_openai_auth = false`、`supports_websockets = false`。[E: codex-rs/model-provider-info/src/lib.rs:949][E: codex-rs/model-provider-info/src/lib.rs:951][E: codex-rs/model-provider-info/src/lib.rs:952][E: codex-rs/model-provider-info/src/lib.rs:963][E: codex-rs/model-provider-info/src/lib.rs:969][E: codex-rs/model-provider-info/src/lib.rs:970]
- `OllamaClient` 保存 `RouteAwareClientPool`、host_root、uses_openai_compat;`connect(base_url, factory)` 用调用方的 `HttpClientFactory` 构造 `ClientRouteClass::Other`、5 秒 connect timeout 的 pool,并保留 legacy custom-CA fallback。[E: codex-rs/ollama/src/client.rs:26][E: codex-rs/ollama/src/client.rs:29][E: codex-rs/ollama/src/client.rs:40][E: codex-rs/ollama/src/client.rs:42][E: codex-rs/ollama/src/client.rs:45]
- `PullEvent` 包含 Status、ChunkProgress、Success、Error，表示 Ollama pull stream 的事件语义。[E: codex-rs/ollama/src/pull.rs:7][E: codex-rs/ollama/src/pull.rs:9][E: codex-rs/ollama/src/pull.rs:11][E: codex-rs/ollama/src/pull.rs:17][E: codex-rs/ollama/src/pull.rs:20]
- `LMStudioClient` 同样保存 route-aware pool 与 base_url;`connect` 构造 `ClientRouteClass::Other`、5 秒 connect timeout 的 pool 并先 `check_server`。连接错误文案提示安装 LM Studio 并运行 `lms server start`。[E: codex-rs/lmstudio/src/client.rs:14][E: codex-rs/lmstudio/src/client.rs:19][E: codex-rs/lmstudio/src/client.rs:26][E: codex-rs/lmstudio/src/client.rs:33]

## 控制流

1. built-in registry 插入 `ollama` 和 `lmstudio` provider，二者都通过 `create_oss_provider(default_port, WireApi::Responses)` 构造。[E: codex-rs/model-provider-info/src/lib.rs:789][E: codex-rs/model-provider-info/src/lib.rs:810][E: codex-rs/model-provider-info/src/lib.rs:811][E: codex-rs/model-provider-info/src/lib.rs:814][E: codex-rs/model-provider-info/src/lib.rs:815]
2. `create_oss_provider` 默认 URL 是 `http://localhost:{CODEX_OSS_PORT 或 default_port}/v1`，非空 `CODEX_OSS_BASE_URL` 会覆盖整个 base URL。[E: codex-rs/model-provider-info/src/lib.rs:930][E: codex-rs/model-provider-info/src/lib.rs:933][E: codex-rs/model-provider-info/src/lib.rs:935][E: codex-rs/model-provider-info/src/lib.rs:942][E: codex-rs/model-provider-info/src/lib.rs:946][E: codex-rs/model-provider-info/src/lib.rs:949]
3. TUI/exec 共用的 `ensure_oss_provider_ready(provider_id, provider, model, factory)` 从传入的 `ModelProviderInfo` 取 `base_url`(缺 provider 或 base_url 时报错)，按 id 分派到 LM Studio 或 Ollama。[E: codex-rs/utils/oss/src/lib.rs:19][E: codex-rs/utils/oss/src/lib.rs:35][E: codex-rs/utils/oss/src/lib.rs:41][E: codex-rs/utils/oss/src/lib.rs:49]
4. Ollama probe 对 OpenAI-compatible base URL 请求 `/v1/models`，否则请求 `/api/tags`；非 success 或连接失败返回安装/启动提示错误。[E: codex-rs/ollama/src/client.rs:58][E: codex-rs/ollama/src/client.rs:60][E: codex-rs/ollama/src/client.rs:45][E: codex-rs/ollama/src/client.rs:74][E: codex-rs/ollama/src/client.rs:77][E: codex-rs/ollama/src/client.rs:85]
5. `OllamaClient::fetch_models` 请求 native `/api/tags` 并从 JSON `models[].name` 提取 model names。[E: codex-rs/ollama/src/client.rs:91][E: codex-rs/ollama/src/client.rs:101][E: codex-rs/ollama/src/client.rs:103][E: codex-rs/ollama/src/client.rs:104][E: codex-rs/ollama/src/client.rs:107][E: codex-rs/ollama/src/client.rs:108]
6. Ollama 分支 `connect` 一次，先 `ensure_responses_supported` 再 `ensure_oss_ready`(列模型，缺失则 pull)；默认模型是 `gpt-oss:20b`，version 缺失时放行，低于最低版本报错。[E: codex-rs/utils/oss/src/lib.rs:52][E: codex-rs/utils/oss/src/lib.rs:53][E: codex-rs/utils/oss/src/lib.rs:54][E: codex-rs/ollama/src/lib.rs:15][E: codex-rs/ollama/src/lib.rs:21][E: codex-rs/ollama/src/lib.rs:29][E: codex-rs/ollama/src/lib.rs:52]
7. `pull_model_stream` POST `/api/pull`，body 为 `{model, stream:true}`，逐行解析 JSON，发现 `error` yield Error，发现 status `success` yield Success 并结束。[E: codex-rs/ollama/src/client.rs:147][E: codex-rs/ollama/src/client.rs:150][E: codex-rs/ollama/src/client.rs:151][E: codex-rs/ollama/src/client.rs:177][E: codex-rs/ollama/src/client.rs:180]
8. `pull_events_from_value` 把 JSON `status` 转成 Status，status `success` 额外产生 Success；`total`/`completed` 产生 ChunkProgress。[E: codex-rs/ollama/src/parser.rs:8][E: codex-rs/ollama/src/parser.rs:9][E: codex-rs/ollama/src/parser.rs:10][E: codex-rs/ollama/src/parser.rs:11][E: codex-rs/ollama/src/parser.rs:19][E: codex-rs/ollama/src/parser.rs:20][E: codex-rs/ollama/src/parser.rs:22]
9. LM Studio client 用传入的 base_url probe `GET {base_url}/models`，fetch models 取 `data[].id`，HTTP 调用经过 route-aware pool。[E: codex-rs/lmstudio/src/client.rs:19][E: codex-rs/lmstudio/src/client.rs:38][E: codex-rs/lmstudio/src/client.rs:87]
10. LM Studio `load_model` POST `{base_url}/responses`，发送 model、empty input、`max_output_tokens: 1` 以触发模型加载。[E: codex-rs/lmstudio/src/client.rs:58][E: codex-rs/lmstudio/src/client.rs:60][E: codex-rs/lmstudio/src/client.rs:63][E: codex-rs/lmstudio/src/client.rs:66]
11. LM Studio `download_model` 先找 `lms`，再执行 `lms get --yes <model>`，非零退出码返回 error。[E: codex-rs/lmstudio/src/client.rs:161][E: codex-rs/lmstudio/src/client.rs:164][E: codex-rs/lmstudio/src/client.rs:165][E: codex-rs/lmstudio/src/client.rs:173]

## 设计动机与权衡

- OSS provider 使用 OpenAI-compatible `/v1` 作为推理 base URL；Ollama 本地管理会把 `http://localhost:11434/v1` 转成 host root 后请求 `/api/tags` 和 `/api/pull`，LM Studio 下载模型依赖本机 `lms` CLI。[E: codex-rs/ollama/src/url.rs:8][E: codex-rs/ollama/src/url.rs:8][E: codex-rs/ollama/src/url.rs:12][E: codex-rs/ollama/src/client.rs:91][E: codex-rs/ollama/src/client.rs:147][E: codex-rs/lmstudio/src/client.rs:161][E: codex-rs/lmstudio/src/client.rs:164][I]
- `pull_with_reporter` 不能只看 HTTP status，因为 Ollama 可能在 200 OK stream 中返回 error event；源码在 Error event 上返回 `Pull failed`。[E: codex-rs/ollama/src/client.rs:213][E: codex-rs/ollama/src/client.rs:221][E: codex-rs/ollama/src/client.rs:221]
- LM Studio CLI fallback 查找 `lms`、`~/.lmstudio/bin/lms` 或 Windows `lms.exe`，说明下载模型依赖本机 LM Studio CLI 而不是 HTTP server endpoint。[E: codex-rs/lmstudio/src/client.rs:125][E: codex-rs/lmstudio/src/client.rs:145][E: codex-rs/lmstudio/src/client.rs:148][E: codex-rs/lmstudio/src/client.rs:161][E: codex-rs/lmstudio/src/client.rs:164][E: codex-rs/lmstudio/src/client.rs:165]

## gotcha

- `CODEX_OSS_BASE_URL` 是全局 env override；同一进程里会影响 built-in Ollama 和 LM Studio 的 `create_oss_provider` 调用。[E: codex-rs/model-provider-info/src/lib.rs:810][E: codex-rs/model-provider-info/src/lib.rs:814][E: codex-rs/model-provider-info/src/lib.rs:942][E: codex-rs/model-provider-info/src/lib.rs:946][E: codex-rs/model-provider-info/src/lib.rs:949][I]
- Ollama `fetch_models` 即使 probe 用 `/v1/models`，fetch list 仍请求 native `/api/tags`。[E: codex-rs/ollama/src/client.rs:58][E: codex-rs/ollama/src/client.rs:91]
- LM Studio fetch models 要求 response 有 `data` array；缺失时返回 invalid data error，而不是 empty list。[E: codex-rs/lmstudio/src/client.rs:100][E: codex-rs/lmstudio/src/client.rs:101][E: codex-rs/lmstudio/src/client.rs:103]

## Sources

- codex-rs/model-provider-info/src/lib.rs
- codex-rs/ollama/src/client.rs
- codex-rs/ollama/src/lib.rs
- codex-rs/ollama/src/url.rs
- codex-rs/ollama/src/parser.rs
- codex-rs/ollama/src/pull.rs
- codex-rs/lmstudio/src/client.rs
- codex-rs/utils/oss/src/lib.rs

## 相关

- `subsys.providers.overview`
- `subsys.providers.responses-api`
- `subsys.providers.model-catalog`
