---
id: surface.providers.llama-cpp
title: llama.cpp Router、Hugging Face 模型管理与分类器
kind: surface
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/docs/llama-cpp.md
  - packages/coding-agent/src/extensions/index.ts
  - packages/coding-agent/src/extensions/llama/index.ts
  - packages/coding-agent/src/extensions/llama/client.ts
  - packages/coding-agent/src/extensions/llama/huggingface.ts
  - packages/coding-agent/src/extensions/llama/model-kind.ts
  - packages/coding-agent/src/extensions/llama/provider.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/ai/src/api/llama-cpp-classify.ts
  - packages/ai/src/api/llama-cpp-classify.lazy.ts
  - packages/ai/src/types.ts
  - packages/coding-agent/test/llama-extension.test.ts
symbols:
  - llamaExtension
  - builtInExtensions
  - LlamaClient
  - HuggingFaceClient
  - createLlamaProvider
  - llamaCppClassifyApi
related:
  - surface.providers.auth
  - surface.slash-commands.overview
  - surface.extensions.contribution-points
  - subsys.coding-agent.model-registry
  - subsys.ai.classifiers
  - ref.ai.wire-protocol-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.providers.llama-cpp` 描述 coding-agent 内置的 `llama.cpp` 扩展：它注册动态 `llama.cpp` provider 和 `/llama` 命令，把 llama.cpp router 的模型目录、来源标签/排序、chat-template thinking levels、Hugging Face GGUF 管理以及两类 classifier（原生决策模型 `typesafe-system-one` 与 chat 合成 `llama-cpp-classify`）接入 Pi。

## 能回答的问题

- 为什么 `llama.cpp` 是内置 extension 而不是 `pi-ai` 静态 provider?
- 默认 router URL、环境变量与 Hugging Face token 查找顺序是什么?
- `/model` 何时展示 unloaded 模型，来源标签与 `rank` 如何排序?
- Pi 如何从 `/props` 读取 chat-template thinking levels（`reasoning_effort_levels` 与 `enable_thinking`）?
- 原生决策模型（`typesafe-system-one`）与 chat 合成的 `llama-cpp-classify` 有何区别?

## 装配与入口

`extensions/index.ts` 将 `llamaExtension` 登记为 `builtin: true` 的 `llama.cpp` 扩展，以 `builtin:llama.cpp` 资源加载并在 startup Extensions 列表隐藏 [E: packages/coding-agent/src/extensions/index.ts:7] [E: packages/coding-agent/src/extensions/index.ts:8] [E: packages/coding-agent/src/core/extensions/types.ts:2135]；可用 `pi config` 或 `"extensions": ["-builtin:llama.cpp"]` 禁用 [E: packages/coding-agent/docs/llama-cpp.md:151]。`main()` 在用户 factories 之前展开 `builtInExtensions` [E: packages/coding-agent/src/main.ts:69] [E: packages/coding-agent/src/main.ts:622]。

扩展启动时调用 `createLlamaProvider()` 注册 provider，并注册仅限 TUI 模式运行的 `/llama` 命令 [E: packages/coding-agent/src/extensions/llama/index.ts:39] [E: packages/coding-agent/src/extensions/llama/index.ts:41] [E: packages/coding-agent/src/extensions/llama/index.ts:180] [E: packages/coding-agent/src/extensions/llama/index.ts:183]。

## 配置、默认 URL 与 unloaded 模型

默认 router URL 为 `http://127.0.0.1:9931`（可通过 `/login llama.cpp` 或 `LLAMA_BASE_URL` 覆盖，可选 `LLAMA_API_KEY`）[E: packages/coding-agent/src/extensions/llama/provider.ts:33] [E: packages/coding-agent/docs/llama-cpp.md:71] [E: packages/coding-agent/docs/llama-cpp.md:78]。

`modelIsSelectable()` 接受 `loaded`、`sleeping`（请求时自动唤醒）以及 router 开启 `models_autoload` 时未失败的 **`unloaded`** 模型 [E: packages/coding-agent/src/extensions/llama/provider.ts:56] [E: packages/coding-agent/src/extensions/llama/provider.ts:57] [E: packages/coding-agent/src/extensions/llama/provider.ts:59] [E: packages/coding-agent/src/extensions/llama/provider.ts:60]。`routerAutoloadEnabled()` 仅在目录存在 `unloaded` 模型时请求 `/props` 读取 `models_autoload` [E: packages/coding-agent/src/extensions/llama/provider.ts:70] [E: packages/coding-agent/src/extensions/llama/provider.ts:75] [E: packages/coding-agent/src/extensions/llama/client.ts:228]。`/llama` 同步目录时显式传入 `allowNetwork: true`，避免 `PI_OFFLINE` 丢弃实时结果 [E: packages/coding-agent/src/extensions/llama/index.ts:54]。

`model-kind.ts` 为每条模型打上来源标签与跨 provider `rank`：`preset`、`models-dir`、`hf cache`、`hf cache · same repo as <preset>`、`hf cache · draft for <preset>`，使重复下载和 draft 模型排在末尾 [E: packages/coding-agent/src/extensions/llama/model-kind.ts:74] [E: packages/coding-agent/src/extensions/llama/model-kind.ts:90] [E: packages/coding-agent/src/extensions/llama/model-kind.ts:93] [E: packages/coding-agent/src/extensions/llama/model-kind.ts:95] [E: packages/coding-agent/src/extensions/llama/model-kind.ts:97] [E: packages/coding-agent/src/extensions/llama/model-kind.ts:99] [E: packages/coding-agent/src/extensions/llama/model-kind.ts:101]。

## Chat-template thinking levels

`thinkingFromProps()` 从 `/props` 读取模型的 thinking 能力 [E: packages/coding-agent/src/extensions/llama/provider.ts:187]：

- 若 `chat_template_caps.reasoning_effort_levels` 包含 Pi level（如 `low` / `medium` / `xhigh`），`/thinking` 精确暴露这些档位，并以 `thinkingFormat: "chat-template"` 与 `chatTemplateKwargs: { enable_thinking: { $var: "thinking.enabled" }, reasoning_effort: { $var: "thinking.effort" } }` 发送（模板含 `"none"` 时 `off` 映射到 `"none"`）[E: packages/coding-agent/src/extensions/llama/provider.ts:174] [E: packages/coding-agent/src/extensions/llama/provider.ts:188] [E: packages/coding-agent/src/extensions/llama/provider.ts:191] [E: packages/coding-agent/src/extensions/llama/provider.ts:194] [E: packages/coding-agent/docs/llama-cpp.md:114]。
- 若模板仅检查 `enable_thinking`（或旧版 server 不上报 `reasoning_effort_levels`），则使用 `thinkingFormat: "qwen-chat-template"` 提供 `off` 与 `medium` [E: packages/coding-agent/src/extensions/llama/provider.ts:199] [E: packages/coding-agent/src/extensions/llama/provider.ts:203]。
- `loaded` 与 `sleeping` 模型读取 `/props` 不会唤醒 sleeping 模型；`unloaded` 模型保留上次运行缓存的 thinking 字段（经 `storedThinking()` 恢复）[E: packages/coding-agent/src/extensions/llama/provider.ts:210] [E: packages/coding-agent/src/extensions/llama/provider.ts:370] [E: packages/coding-agent/docs/llama-cpp.md:117]。

## `/llama` 模型管理与 Hugging Face

`LlamaClient` 调用 `/models`、`/props`、`/models/load`、`/models/unload`、`/models/sse` 与下载用的 `POST /models` [E: packages/coding-agent/src/extensions/llama/client.ts:218] [E: packages/coding-agent/src/extensions/llama/client.ts:228] [E: packages/coding-agent/src/extensions/llama/client.ts:252] [E: packages/coding-agent/src/extensions/llama/client.ts:256] [E: packages/coding-agent/src/extensions/llama/client.ts:269] [E: packages/coding-agent/src/extensions/llama/client.ts:276]。已有其它 loaded/sleeping 模型时 UI 明确询问“Unload all and load”/“Keep loaded and load”/“Cancel”，取消或失败会尝试恢复 [E: packages/coding-agent/src/extensions/llama/index.ts:73] [E: packages/coding-agent/src/extensions/llama/index.ts:82] [E: packages/coding-agent/src/extensions/llama/index.ts:102]。

Hugging Face token 查找顺序：`HF_TOKEN` → `HF_TOKEN_PATH` → `HF_HOME/token` → `XDG_CACHE_HOME/huggingface/token` → `~/.cache/huggingface/token` [E: packages/coding-agent/src/extensions/llama/huggingface.ts:47] [E: packages/coding-agent/src/extensions/llama/huggingface.ts:51] [E: packages/coding-agent/src/extensions/llama/huggingface.ts:52] [E: packages/coding-agent/src/extensions/llama/huggingface.ts:53]。搜索固定过滤 `gguf`、按 downloads 排序取 20 条，quantization 排除 `mmproj` 并把 `Q4_K_M` 排首位 [E: packages/coding-agent/src/extensions/llama/huggingface.ts:103] [E: packages/coding-agent/src/extensions/llama/huggingface.ts:104] [E: packages/coding-agent/src/extensions/llama/huggingface.ts:106] [E: packages/coding-agent/src/extensions/llama/huggingface.ts:132] [E: packages/coding-agent/src/extensions/llama/huggingface.ts:145]。

## Classification：原生决策模型 vs `llama-cpp-classify`

Pi 为 llama.cpp 暴露两类 `type: "classifier"` 模型 [E: packages/coding-agent/src/extensions/llama/provider.ts:105] [E: packages/coding-agent/src/extensions/llama/provider.ts:112] [E: packages/coding-agent/src/extensions/llama/provider.ts:117] [E: packages/coding-agent/src/extensions/llama/provider.ts:127]：

- **原生决策模型（`typesafe-system-one`）**：llama.cpp 0.6.0+ 在 `GET /models` 的 `architecture.output_modalities` 中包含 `"decisions"`（无需加载即可识别）。此类模型直接走 `/v1/systemone`（`baseUrl` 为 `llamaInferenceUrl(serverUrl)`，即 `<serverUrl>/v1`）；纯决策模型**不**进入 `/model` chat 列表 [E: packages/coding-agent/src/extensions/llama/provider.ts:113] [E: packages/coding-agent/src/extensions/llama/provider.ts:118] [E: packages/coding-agent/src/extensions/llama/provider.ts:136] [E: packages/coding-agent/src/extensions/llama/provider.ts:138] [E: packages/coding-agent/docs/llama-cpp.md:124]。若输入含 `"image"`，自动设 `compat: { imageInput: "images", sendImageOptInHeader: false }` [E: packages/coding-agent/src/extensions/llama/provider.ts:146]。
- **Chat 模型合成（`llama-cpp-classify`）**：每个可选 chat 模型同时合成同 id classifier，`baseUrl` 为 server root（调 `/tokenize` / `/apply-template` / `/completion`），读取单 token 标签（`choice` 字母、`bool` `Yes`/`No`、`score` 数字）的 next-token log-prob 再 softmax [E: packages/coding-agent/src/extensions/llama/provider.ts:136] [E: packages/coding-agent/src/extensions/llama/provider.ts:138] [E: packages/ai/src/api/llama-cpp-classify.ts:42] [E: packages/ai/src/api/llama-cpp-classify.ts:427] [E: packages/ai/src/types.ts:89]。

`getModels()` 仅返回 chat，`getAllModels()` 返回 `[...models, ...classifiers]`；离线 restore 经 `isLlamaClassifierModel()` 同时恢复两类 classifier [E: packages/coding-agent/src/extensions/llama/provider.ts:150] [E: packages/coding-agent/src/extensions/llama/provider.ts:321] [E: packages/coding-agent/src/extensions/llama/provider.ts:322] [E: packages/coding-agent/test/llama-extension.test.ts:783] [E: packages/coding-agent/test/llama-extension.test.ts:839]。`provider.classify` 按 `model.api` 分派至 `typesafeSystemOneApi()` 或 `llamaCppClassifyApi()` [E: packages/coding-agent/src/extensions/llama/provider.ts:394]。

## Gotcha

- llama.cpp 不是 `packages/ai/src/providers/all.ts` 的静态 built-in provider；默认端口是 `9931` [E: packages/coding-agent/src/extensions/llama/provider.ts:33]。
- `/model` 现包含 `loaded`、`sleeping` 和（autoload 打开时）未失败的 `unloaded` 非纯决策模型 [E: packages/coding-agent/src/extensions/llama/provider.ts:56] [E: packages/coding-agent/src/extensions/llama/provider.ts:117]。
- 同一 id 的 chat 与 `llama-cpp-classify` 条目 `baseUrl` 不同（`/v1` vs server root）；原生决策模型则使用 `/v1` + `typesafe-system-one` [E: packages/coding-agent/src/extensions/llama/provider.ts:138] [E: packages/coding-agent/src/extensions/llama/client.ts:169]。
- `/llama` 下载由 router 进程执行，Pi 不直接写本地 GGUF cache，也没有静默删除逻辑 [E: packages/coding-agent/src/extensions/llama/index.ts:172] [I]。

## Sources

- packages/coding-agent/docs/llama-cpp.md
- packages/coding-agent/src/extensions/index.ts
- packages/coding-agent/src/extensions/llama/index.ts
- packages/coding-agent/src/extensions/llama/client.ts
- packages/coding-agent/src/extensions/llama/huggingface.ts
- packages/coding-agent/src/extensions/llama/model-kind.ts
- packages/coding-agent/src/extensions/llama/provider.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/ai/src/api/llama-cpp-classify.ts
- packages/ai/src/api/llama-cpp-classify.lazy.ts
- packages/ai/src/types.ts
- packages/coding-agent/test/llama-extension.test.ts

## 相关

- [surface.providers.auth](auth.md): `/login` 与 credential resolution。
- [surface.slash-commands.overview](../commands/overview.md): built-in、extension、prompt、skill 命令分发边界。
- [surface.extensions.contribution-points](../extensions/contribution-points.md): provider/command contribution points。
- [subsys.coding-agent.model-registry](../../subsystems/coding-agent/model-registry.md): 产品层 `ModelRuntime.classify()` 包装。
- [subsys.ai.classifiers](../../subsystems/ai/classifiers.md): `llama-cpp-classify` 与 `typesafe-system-one` 等五个 `KnownClassifierApi`。
- [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md): 11 chat + 3 image + 5 classifier API 目录。
