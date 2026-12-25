---
id: model-layer.copilot
title: GitHub Copilot Provider 插件与动态模型发现
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/github-copilot/models.ts
  - packages/core/src/plugin/provider/github-copilot.ts
symbols: [CopilotModels, standardTiers, loadTiers, load, derive, auto, autoModel, routeFor, isChat, GithubCopilotPlugin, copilotEntitlementError, copilotBaseURL, utilityTitle]
related: [model-layer.auth, model-layer.credential-v2, model-layer.model-catalog-v2, provider.resolution, ref.copilot-tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> GitHub Copilot 集成在 OpenCode 2.x 中拆分为模型发现与路由映射（`packages/core/src/github-copilot/models.ts`）和内部 Provider 插件（`packages/core/src/plugin/provider/github-copilot.ts`），支持设备码 OAuth、GitHub Enterprise、实时 `/models` 与 `/meta` Auto tiers 发现、`auto` 会话路由、免费 `gpt-4o-mini` 标题生成以及按端点动态注入请求头。

## 能回答的问题

- GitHub Copilot 插件支持哪些登录方式与环境变量，为何移除了 `GITHUB_TOKEN` 与 API Key 登录？
- `CopilotModels` 如何将 `/models` 响应映射到 Messages / Responses / Chat / Images 四种端点？
- Copilot `auto` 模型与 `tiers` 如何按会话选择后端模型、管理 `Copilot-Session-Token` 与在 compaction 后重路由？
- `http.request` 钩子注入了哪些 Copilot 专属 Header，如何升级 `x-initiator` 与判定 `Copilot-Vision-Request`？
- 为何 Copilot 插件单独用 `utilityTitle` 直发 `gpt-4o-mini` `/chat/completions` 请求，而不改写 core 的 `session.title`？

## 职责边界

- **插件自托管全部 Copilot 特例**：`GithubCopilotPlugin`（id: `opencode.provider.github.copilot`）通过 `integration.transform`、`provider.transform`、`model.transform` 与 4 个 session hook 封装 Copilot 协议怪癖，避免污染通用 core 逻辑 [E: packages/core/src/plugin/provider/github-copilot.ts:166]。
- **鉴权依赖**：设备码凭据与账号切换通过 `IntegrationConnection` 与 [credential-v2.md](./credential-v2.md) 管理；模型解析总流程见 [model-catalog-v2.md](./model-catalog-v2.md)。

## 认证与端点解析

- **认证方法定制**：`integration.transform` 移除 `key`（手动 API Key）方式，并将环境变量改为专用的 `COPILOT_GITHUB_TOKEN`（避免误用 git/Actions 常见但无 Copilot 权限的 `GITHUB_TOKEN`）[E: packages/core/src/plugin/provider/github-copilot.ts:296]。
- **设备码 OAuth（`methodID: "device"`）**：
  - Client ID 固定为 `Ov23li8tweQw6odWQebz`，`apiVersion = "2026-08-01"`、`userApiVersion = "2025-04-01"` [E: packages/core/src/plugin/provider/github-copilot.ts:22]。
  - 表单支持 `github.com` 与 `enterprise`（填写 Enterprise 域名后路由到 `https://<domain>/login/device/code`、`https://api.<domain>/copilot_internal/user` 与 `https://copilot-api.<domain>`）[E: packages/core/src/plugin/provider/github-copilot.ts:539]。
  - 轮询包含 `pollingSafetyMargin = 3000ms`，处理 `authorization_pending` 与 `slow_down`（按服务端 `interval` 或 `+5000ms` 退避）[E: packages/core/src/plugin/provider/github-copilot.ts:149]。
  - **资格检查（Fail-Open）**：拉取 `/copilot_internal/user` 仅在明确 `chat_enabled === false` 时拒绝登录（并区分 Copilot Free 提示与企业席位提示）；网络或解析异常不阻断登录 [E: packages/core/src/plugin/provider/github-copilot.ts:126]。
  - **Token 保存字段**：OAuth 凭据把 GitHub token 写入 `refresh` 与 `access`（`expires: 0`），`copilotToken` 读取 `oauth.refresh` 或 `key.key` [E: packages/core/src/plugin/provider/github-copilot.ts:564]。
- **Endpoint 优先级**：`copilotBaseURL` 优先使用 `/copilot_internal/user` 返回的 `endpoints.api`（每次 `ProviderRefresh` 重新拉取以响应套餐变化），其次回退到登录时保存的 `enterpriseUrl` 或默认 `https://api.githubcopilot.com` [E: packages/core/src/plugin/provider/github-copilot.ts:569]。

## 模型发现、路由映射与 Auto 模型（`github-copilot/models.ts`）

- **实时发现与过滤**：`ProviderRefresh.start` 并行缓存拉取 `/models`（5s 超时）与 `/meta`（发现 Auto tiers）[E: packages/core/src/plugin/provider/github-copilot.ts:238]。`/models` 仅保留 `policy.state !== "disabled"` 且符合聊天模型（含 `max_output_tokens`、`max_prompt_tokens`、`supports.tool_calls`）或图像模型（`capabilities.type === "image"` 且支持 `/v1/images/generations`）的条目 [E: packages/core/src/github-copilot/models.ts:200]。
- **价格换算**：Copilot 以 AIC/batch 上报单价，OpenCode 按 `10_000 / batch_size` 换算为 USD/百万 token，并同时兼容 `2026-08-01` 重命名后的 `cache_read_price` 与旧 `cache_price` [E: packages/core/src/github-copilot/models.ts:226]。
- **四端点路由（`routeFor`）**：

| 端点 | 匹配优先级（`supported_endpoints`） | 目标包 | Base URL |
|---|---|---|---|
| `messages` | `/v1/messages` | `@opencode/ai/providers/anthropic` | `${root}/v1` [E: packages/core/src/github-copilot/models.ts:328] |
| `responses` | `/responses` | `@opencode/ai/providers/openai-compatible-responses` | `${root}` |
| `chat` | `/chat/completions` | `@opencode/ai/providers/openai-compatible` | `${root}` |
| `images` | 图像模型 `/v1/images/generations` | `@opencode/ai/providers/openai-compatible/images` | `${root}/v1` |

  缺失 `supported_endpoints` 时，`fallbackEndpoint` 将 GPT >=5（排除 `gpt-5-mini`）、`grok-*` 与 `mai-code-*` 路由到 `responses`，其余路由到 `chat` [E: packages/core/src/github-copilot/models.ts:346]。
- **PDF 能力限制与别名隐藏**：Copilot 的 `/chat/completions` 仅接受文本与 `image_url`，因此仅 `messages` 与 `responses` 路由开启 `pdf` 输入 [E: packages/core/src/github-copilot/models.ts:285]。`model.transform` 禁用 `gpt-5-chat-latest`，避免与 GPT-5 Responses 路由冲突 [E: packages/core/src/plugin/provider/github-copilot.ts:358]。
- **图像模型独立 Header**：因为图像生成在 session 之外运行、跳过 `http.request` hook，插件直接在图像模型对象上附加 `User-Agent` 与 `X-GitHub-Api-Version` [E: packages/core/src/plugin/provider/github-copilot.ts:313]。
- **`variants` 推理映射**：非 Messages 路由直接映射 `reasoning_effort`（`"disabled"` 映射为 `Variant.persistent()`），并注入 `reasoningSummary: "auto"` 与 `include: ["reasoning.encrypted_content"]`；Messages 路由按 `adaptive_thinking` 或 `max_thinking_budget` 生成 `max`/`high` 预算变体 [E: packages/core/src/github-copilot/models.ts:353]。
- **`auto` 路由模型**：`autoModel` 汇总 `auto === true` 或带 `billing.auto_discount` 的聊天模型池，以**最小窗口**（`Math.min`）展示 `limit`，并挂接 `/meta` 返回的 tiers（老部署 404/405 时回退 `standardTiers = ["efficiency", "balance", "intelligence"]`）[E: packages/core/src/github-copilot/models.ts:76]。

## Session Hooks 与请求改写

1. **`model.request`**：注入 `X-Interaction-Type`（`conversation-background` / `conversation-compaction` / `conversation-subagent` / `conversation-agent`）与 `X-Interaction-Id`（`SessionAffinity.get`）；非主代理交互预先置 `x-initiator: "agent"`；若当前会话命中 `routes` 缓存且模型一致，附加 `Copilot-Session-Token` [E: packages/core/src/plugin/provider/github-copilot.ts:367]。
2. **`experimental.model.resolve`**：拦截 `auto` 模型（跳过 `title` 请求），校验 tier 是否启用，复用未过期且未标记 `reroute` 的缓存路线（提前 5 分钟续期），否则 `POST ${baseURL}/auto`（5s 超时）获取 `selected_model` 与 `session_token` [E: packages/core/src/plugin/provider/github-copilot.ts:440]。失败时优先沿用尚有效的旧路线，否则无 tier 时回退 `is_chat_fallback` / `auto_discount` 模型 [E: packages/core/src/plugin/provider/github-copilot.ts:421]。
3. **`compaction`**：将当前会话缓存的 `route.reroute` 置为 `true`（本次 compaction 请求仍携带旧 token，下一请求再重新路由）[E: packages/core/src/plugin/provider/github-copilot.ts:465]。
4. **`title`（`utilityTitle`）**：若 `title` agent 未显式配置模型且账户具备 `gpt-4o-mini`，直接发送非流式 `/chat/completions` 请求（20s 超时，`X-Interaction-Type: agent-session-name-generation`，`x-initiator: agent`）生成免费标题；失败时留空回退常规计费路径 [E: packages/core/src/plugin/provider/github-copilot.ts:479]。
5. **`http.request`**：从 `x-api-key` 或 `authorization` 提取 token，统一规范化为 `Authorization: Bearer <token>`，设置 `User-Agent`、`Openai-Intent: conversation-edits`、`X-GitHub-Api-Version: 2026-08-01`；根据请求体最后一条消息判定是否升级 `x-initiator` 为 `"agent"`（**单向升级，永不从 `"agent"` 降回 `"user"`**），检测到图片时设置 `Copilot-Vision-Request: true` [E: packages/core/src/plugin/provider/github-copilot.ts:654]。

## 设计动机与常见 Gotcha

- **`utilityTitle` 为何绕过 core `http.request` hook**：`session.title` hook 暴露的 `model` 是只读的，且 `http.request` 执行时端点路径已经固定（如 GPT-5 的 `/responses`），而 `gpt-4o-mini` 仅在 `/chat/completions` 提供；代价是该免费标题调用不产生 session usage 记录且不经 `http.*` hook [E: packages/core/src/plugin/provider/github-copilot.ts:601]。
- **图像模型在 Copilot 侧 `model_picker_enabled: false`**：`CopilotModels.build` 强制将图像模型设为 `enabled: true`，依赖 `Model.Service` 按 `type` 隔离聊天与图像选择器 [E: packages/core/src/github-copilot/models.ts:273]。
- **`derive` 基于原始模板而非上次变换结果**：避免多次刷新重复叠加或丢失别名 [E: packages/core/src/github-copilot/models.ts:151]。

## Sources

- `packages/core/src/github-copilot/models.ts`
- `packages/core/src/plugin/provider/github-copilot.ts`

## 相关

- [auth.md](./auth.md)
- [credential-v2.md](./credential-v2.md)
- [model-catalog-v2.md](./model-catalog-v2.md)
- [resolution.md](../../surface/providers/resolution.md)
- [copilot-tool-catalog.md](../../reference/copilot-tool-catalog.md)
