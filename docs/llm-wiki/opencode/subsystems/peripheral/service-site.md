---
id: peripheral.service-site
title: 官网与 V2 文档 Cloudflare Worker（`services/site`）
kind: subsystem
tier: T2
v: na
source:
  - services/site/package.json
  - services/site/cloudflare.config.ts
  - services/site/src/docs/config.ts
  - services/README.md
symbols:
  - "@opencode/site"
  - DocsSet
  - latestDocs
  - v1Docs
  - productionOwnsRoot
related:
  - clients.ui
  - infra.ci-workflows
  - peripheral.data-platform
  - peripheral.services-dist-legacy
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `services/site/`（`@opencode/site`）是 `opencode.ai` 官网与 V2 文档站点的 SolidStart + Nitro Cloudflare Worker，作为主域名的兜底（catch-all）Worker 统一服务营销页、`/docs`（V2 文档）、`/v1/docs`（V1 Starlight MDX 文档）、多语言路由以及静态生成的 OpenAPI/CLI/Theme schema。

## 能回答的问题

- `services/site` 如何与 `/data`、`/update`、`/files/*` 等更具体路由共存于 `opencode.ai` 主域名？
- 为什么 `cloudflare.config.ts` 对 `/docs` 与多语言文档开启 `runWorkerFirst`？
- `latestDocs` 与 `v1Docs` 两套文档集合分别位于何处、各自有哪些静态资产例外？
- `bun run generate` 会从哪些上游包同步 OpenAPI、配置、CLI 与主题 schema？

## Worker 配置与路由优先级

`services/site/cloudflare.config.ts` 部署为 `opencode-site-dev`（`dev.opencode.ai`）与 `opencode-site-production`（`opencode.ai`），当前 `productionOwnsRoot = true`，直接接管根域与通配路由 `host` / `host/*` 以及历史文档域名 `docs.<host>`（将其重定向到 `/docs`） [E: services/site/cloudflare.config.ts:12] [E: services/site/cloudflare.config.ts:21] [E: services/site/cloudflare.config.ts:48] [E: services/site/cloudflare.config.ts:55]。

由于 Cloudflare 按路由特异性匹配，更具体的服务（`/data*`、`/update*`、`/files/*` 等）优先级高于该 catch-all Worker。Worker 开启 `nodejs_compat`、`htmlHandling: "drop-trailing-slash"` 与 `observability`，并禁用 `workersDev` 和 `previewUrls` [E: services/site/cloudflare.config.ts:24] [E: services/site/cloudflare.config.ts:26] [E: services/site/cloudflare.config.ts:56] [E: services/site/cloudflare.config.ts:57]。

### `runWorkerFirst` 文档协商规则

因为同一个 `/docs` URL 需要按请求头返回 HTML 或 Markdown，且缺失的 V2 页面需要回退或转导，配置通过 `runWorkerFirst` 强制 `/docs`、`/v1/docs` 及非英文 `/<locale>/docs` 路由先经过 Worker，同时排除 `_build`、`assets`、`pagefind`、`favicon.svg`、`llms.txt`、`sitemap.xml`、`openapi.json` 等纯静态文件直接走 CDN 资产层 [E: services/site/cloudflare.config.ts:31] [E: services/site/cloudflare.config.ts:37] [E: services/site/src/docs/config.ts:28] [E: services/site/src/docs/config.ts:36]。

## 双文档集合（`DocsSet`）

`services/site/src/docs/config.ts` 声明两套并行的文档集：

| ID | 挂载基路径 | 内容目录 | 静态保留文件 |
| --- | --- | --- | --- |
| `latest` | `/docs/` | `services/site/src/docs/content` | `_build`、`assets`、`pagefind`、`favicon.svg`、`llms.txt`、`sitemap.xml`、`openapi.json` [E: services/site/src/docs/config.ts:24] [E: services/site/src/docs/config.ts:28] |
| `v1` | `/v1/docs/` | `services/site/src/docs/v1/content` | `assets`、`pagefind`、`llms.txt`、`theme.json`（含多语言目录与 `noindex` 控制） [E: services/site/src/docs/config.ts:32] [E: services/site/src/docs/config.ts:36] |

## 依赖栈与 Schema 生成

- **技术栈**：SolidStart + SolidJS + Nitro `3.0.260903-beta` + Vite `8.2.4` + Pagefind `1.5.2` + MDX（`@mdx-js/mdx`）+ Shiki + Satori/Sharp + Three.js + `@textjs/{app,core,opencode,react}`；并复用 `@opencode/ui`、`@opencode/locale`、`@opencode/nav-menus` [E: services/site/package.json:24] [E: services/site/package.json:25] [E: services/site/package.json:26] [E: services/site/package.json:36]。
- **资源生成脚本（`bun run generate`）**：在 `dev` 与构建前拷贝/生成 6 份公共 schema 到 `services/site/public/` [E: services/site/package.json:17]：
  - `packages/protocol/openapi.json` → `public/openapi.json` 与 `public/docs/openapi.json`
  - `packages/schema/script/config-schema.ts` → `public/config.json`
  - `packages/cli/script/schema.ts` → `public/v2/cli.json`
  - `packages/theme/script/schema.ts` → `public/theme.json`
  - `packages/ui/src/theme/desktop-theme.schema.json` → `public/desktop-theme.json`
- **路由目录**：`services/site/src/routes/` 包含官网产品页（`ai.tsx`、`desktop.tsx`、`devices.tsx`、`mini.tsx`、`mobile.tsx`、`sdk.tsx`、`terminal.tsx`、`changelog`、`download`、`extensions`、`legal`、`brand`、`press`、`video-editor`）以及 `llms.txt.ts`、`llms-full.txt.ts`、`changelog.{json,xml}.ts`、`sitemap*.xml.ts`、`status.json.ts` 等端点与通配 404 处理文件 `[I]`。
- **部署**：由 `.github/workflows/deploy-site.yml` 调用 `cf deploy --prebuilt --mode <stage>` 发布 [E: services/site/package.json:15] [E: services/site/package.json:16] [E: services/README.md:8]。

## Gotcha

- `services/site/package.json` 的 Vite 版本为 `8.2.4`（配合 Nitro 3 beta 与 root `patches/vite@8.2.4.patch`），与根 catalog 的 `vite: 7.3.7` 不同 [E: services/site/package.json:41] [E: package.json:99]。
- `services/site/package.json` 同时包含 `react`/`react-dom`（供 `@textjs/react` 等子系统）与 `solid-js` [E: services/site/package.json:37] [E: services/site/package.json:39]。

## Sources

- `services/site/package.json`
- `services/site/cloudflare.config.ts`
- `services/site/src/docs/config.ts`
- `services/README.md`
- `package.json`

## 相关

- [共享 UI、主题、本地化与导航菜单包](../clients/ui.md)
- [CI 工作流](../infra/ci-workflows.md)
- [OpenCode Data 数据平台](data-platform.md)
- [分发与遗留服务](services-dist-legacy.md)
