---
id: plugin-api.official-plugins
title: 官方插件包（Artifacts、Figma 与 Browser）
kind: surface
tier: T1
v: v2
source:
  - packages/plugins/cloudflare-artifacts/package.json
  - packages/plugins/cloudflare-artifacts/index.ts
  - packages/plugins/figma/package.json
  - packages/plugins/figma/index.ts
  - packages/plugins/figma/skills-source.json
  - packages/plugins/s3-artifacts/package.json
  - packages/plugins/s3-artifacts/index.ts
  - packages/plugins/vercel-artifacts/package.json
  - packages/plugins/vercel-artifacts/index.ts
  - packages/plugin-browser/package.json
  - packages/plugin-browser/src/index.ts
  - packages/plugin-browser/src/tools.ts
  - packages/plugin-browser/src/egress-policy.ts
  - packages/plugin-browser/src/rpc.ts
symbols:
  - provider
  - BrowserTools
  - EgressPolicy
  - Browser
related:
  - plugin-api.v2-hooks
  - tool.browser
  - tool.artifact
  - integrations.artifacts-automations
  - server-api.v2-routes-ext
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# 官方插件包（Artifacts、Figma 与 Browser）

> OpenCode 2.x 仓库维护 5 个官方插件包：位于 `packages/plugins/` 的 4 个可选扩展包（`@opencode/plugin-cloudflare-artifacts`、`@opencode/plugin-vercel-artifacts`、`@opencode/plugin-s3-artifacts`、`@opencode/plugin-figma`，均基于 Promise Plugin API），以及位于 `packages/plugin-browser/` 的内置桌面浏览器桥接包（`@opencode/plugin-browser`，基于 Effect Plugin API，向 Core 注入 `browser.*` 44 个操作与出站安全策略）。

## 能回答的问题

- 5 个官方插件包各自的包名、插件 ID、API 轨道与触发/启用条件是什么？
- 三家 Artifact 发布插件（Cloudflare Workers、Vercel、S3）在能力（静态/SPA/服务端/绑定/Cron/删除语义）与认证方式上有何差异？
- `@opencode/plugin-figma` 注册了什么远程 MCP 服务以及多少个内置 Skill？
- `@opencode/plugin-browser` 如何通过 `Browser.Operations` 与 `EgressPolicy` 保障桌面浏览器工具安全？

## 1. 官方插件总览

| 目录 | npm 包名 | Plugin ID | API 轨道 | 导出入口 | 核心作用 |
|---|---|---|---|---|---|
| `packages/plugins/cloudflare-artifacts/` | `@opencode/plugin-cloudflare-artifacts` | `opencode.cloudflare-artifacts` | Promise | `.`, `./server` | 将 Artifact 发布到 Cloudflare Workers（D1/KV/R2/Cron） [E: packages/plugins/cloudflare-artifacts/index.ts:37] |
| `packages/plugins/vercel-artifacts/` | `@opencode/plugin-vercel-artifacts` | `opencode.vercel-artifacts` | Promise | `.`, `./server` | 将 Artifact 发布到 Vercel Build Output API v3（Node.js 22 函数/私有 Blob/Cron） [E: packages/plugins/vercel-artifacts/index.ts:33] |
| `packages/plugins/s3-artifacts/` | `@opencode/plugin-s3-artifacts` | `opencode.s3-artifacts` | Promise | `.`, `./server` | 通过 AWS SigV4 将静态/Markdown Artifact 上传至 S3 兼容桶 [E: packages/plugins/s3-artifacts/index.ts:10] |
| `packages/plugins/figma/` | `@opencode/plugin-figma` | `opencode.figma` | Promise | `.`, `./server` | 注册远程 Figma MCP 与 14 个官方 Figma Skills [E: packages/plugins/figma/index.ts:8] |
| `packages/plugin-browser/` | `@opencode/plugin-browser` | `opencode.browser` | Effect | `.`, `./rpc`, `./workspace`, `./preview-path`, `./proxy`, `./experimental/stream`, `./experimental/tunnel-host` | 内置挂载到 Core `post` 阶段，暴露桌面浏览器工具集与隧道宿主 [E: packages/plugin-browser/src/index.ts:7] |

## 2. 三家 Artifact 发布插件对比

三个插件均在 `setup(ctx)` 中检查必备配置缺失时静默 return，否则通过 `ctx.experimental.artifact.transform` 注册 provider：

| 维度 | `cloudflare-artifacts` | `vercel-artifacts` | `s3-artifacts` |
|---|---|---|---|
| 必填配置 / 环境变量 | `accountId`/`CLOUDFLARE_ACCOUNT_ID` + `apiToken`/`CLOUDFLARE_API_TOKEN` [E: packages/plugins/cloudflare-artifacts/index.ts:39] | `token`/`VERCEL_TOKEN`（多团队需 `teamId`/`VERCEL_TEAM_ID`） [E: packages/plugins/vercel-artifacts/index.ts:35] | `bucket` + `publicBaseUrl`（凭证按 options → `AWS_*` → `~/.aws/credentials` profile） [E: packages/plugins/s3-artifacts/index.ts:79] |
| 受众 (`audiences`) | 公开（`workers.dev`） | 公开（`<project>.vercel.app`） | 公开（`publicBaseUrl`） |
| 静态资源 & SPA | 哈希增量分批上传（单批上限 `BATCH_BYTES = 15 MiB`）；支持 `spa` | Build Output API v3 `static/`；无 server 时支持 `spa` 路由回退 | Path-style PUT + 清理旧 `keys`；可选 `spaRewrite`；`.md` 自动用 `marked` 渲染为 HTML |
| 服务端运行时 | `workerd`（`nodejs_compat`，`COMPATIBILITY_DATE = "2026-11-01"`） [E: packages/plugins/cloudflare-artifacts/index.ts:19] | Node.js 22 serverless function（`__server.func`） | 无（纯静态） |
| 持久化绑定 | `sqlite`（D1 + 原子 `d1_migrations`）、`kv`、`blob`（R2） | 仅 `blob`（私有 Vercel Blob Store + OIDC 连接，`skipReadWriteToken: true`） | 无 |
| Cron 安全机制 | 生成 `crypto.randomUUID()` 作为 `x-opencode-cron` 密钥并包裹入口 Worker，外网直打 cron 路径返回 `404` [E: packages/plugins/cloudflare-artifacts/index.ts:298] | 注入 `CRON_SECRET` 环境变量，入口 `launcher` 校验 `Authorization: Bearer <secret>` 否则返回 `401` [E: packages/plugins/vercel-artifacts/index.ts:281] | 无 |
| 删除语义 | 仅删除 Worker，保留 D1/KV/R2 | 删除 Vercel 项目，保留 Blob Store | 删除上次 `receipt.keys` 下的全部对象 |

- **S3 权限防通配**：`prefix` 若包含 `*` 或 `?` 会直接抛错，避免 destination 进入权限匹配时被解读为通配符 [E: packages/plugins/s3-artifacts/index.ts:84]。
- **Vercel 幂等恢复**：更新时若发现上次绑定建库后未写入 receipt，会从项目环境变量 `contentHint.storeId` 复用已有 Blob Store，避免解密密文或重复创建 [E: packages/plugins/vercel-artifacts/index.ts:82]。

## 3. `@opencode/plugin-figma`

- **MCP 注册**：在 `ctx.mcp.transform` 中，若用户尚未配置 `"figma"`，自动添加远程服务 `{ type: "remote", url: "https://mcp.figma.com/mcp" }` [E: packages/plugins/figma/index.ts:10]。
- **Skill 同步与加载**：读取 `skills-source.json`（固定来源 `figma/mcp-server-guide` 提交 `f0493295acf5f7cbdebcbcc483c06de814420cb1`）中列出的 **14** 个 Skill（`figma-code-connect`、`figma-create-new-file`、`figma-design-to-code`、`figma-generate-design`、`figma-generate-diagram`、`figma-generate-library`、`figma-generative-plugins`、`figma-implement-motion`、`figma-shaders`、`figma-swiftui`、`figma-use`、`figma-use-figjam`、`figma-use-motion`、`figma-use-slides`），用 `gray-matter` 解析 frontmatter 后注册进 `ctx.skill`（不覆盖同名自定义 Skill） [E: packages/plugins/figma/skills-source.json:4] [E: packages/plugins/figma/index.ts:21]。

## 4. `@opencode/plugin-browser`

内置挂载在 Core 的 `post` 插件列表中（依赖 `BrowserTunnelGateway.Service` 与 `browser_stream_tunnel` feature flag） [E: packages/core/src/plugin/internal.ts:313]。

- **44 个浏览器操作**：`Browser.Operations` 定义在 `packages/plugin-browser/src/rpc.ts`，在 `browser` 命名空间下按点号拆分注册子命名空间（均挂 `permission: "browser"` 与 `codemode: true`） [E: packages/plugin-browser/src/tools.ts:199]：
  `tabs.{list,open,focus,close}`、`navigate`、`back`、`forward`、`reload`、`stop`、`frames`、`snapshot`、`find`、`evaluate`、`click`、`hover`、`drag`、`fill`、`fill_form`、`select`、`check`、`press`、`scroll`、`wait`、`screenshot`、`dialog`、`files.{upload,drop,list,get}`、`console`、`network.{list,get}`、`trace.{start,stop,analyze}`、`cpu.{start,stop,analyze}`、`heap.{snapshot,summary,query,object,compare}`、`lighthouse`。
- **安全与权限前置**：
  - 每次执行先调用 `connection.refuse(tool, [input.type])`，被配置/策略拒绝时在读取标签页或本地文件前即终止 [E: packages/plugin-browser/src/tools.ts:169]。
  - 拒绝扩展来源 URL（`chrome-/moz-/safari-web-/ms-browser-extension:` 及 `extension:`，含 `blob:` 嵌套），防止代理获得浏览器扩展特权 [E: packages/plugin-browser/src/rpc.ts:29]。
  - 本地文件上传与导出均先经 `BrowserFiles.authorize` 检查 `read` / `edit` 权限（含解析符号链接后的物理路径二次校验） [E: packages/plugin-browser/src/tools.ts:174]。
  - `evaluate` 在顶层含 `return`/`await` 且经典脚本编译失败时自动包裹为 `(async () => ...)()` 执行 [E: packages/plugin-browser/src/tools.ts:547]。
- **出站访问控制 `EgressPolicy`**：为隧道代理提供基于地址分类（`public`/`loopback`/`private`/`metadata`/`reserved`）的防 DNS Rebinding 粘性主机固定表（`DEFAULT_MAX_PUBLIC_PINS = 65_536`、`DEFAULT_MAX_LOCAL_PINS = 4_096`，表满 fail-closed），并封禁回环/私网上的管理端口 `BLOCKED_MANAGEMENT_PORTS`（`22, 23, 25, 111, 135, 137, 138, 139, 445, 2375, 2376, 6443, 10250`） [E: packages/plugin-browser/src/egress-policy.ts:14] [E: packages/plugin-browser/src/egress-policy.ts:63]。

## Sources

- `packages/plugins/cloudflare-artifacts/package.json`
- `packages/plugins/cloudflare-artifacts/index.ts`
- `packages/plugins/vercel-artifacts/package.json`
- `packages/plugins/vercel-artifacts/index.ts`
- `packages/plugins/s3-artifacts/package.json`
- `packages/plugins/s3-artifacts/index.ts`
- `packages/plugins/figma/package.json`
- `packages/plugins/figma/index.ts`
- `packages/plugins/figma/skills-source.json`
- `packages/plugin-browser/package.json`
- `packages/plugin-browser/src/index.ts`
- `packages/plugin-browser/src/tools.ts`
- `packages/plugin-browser/src/egress-policy.ts`
- `packages/plugin-browser/src/rpc.ts`
- `packages/core/src/plugin/internal.ts`

## 相关

- [Plugin API V2 Hooks](v2-hooks.md) (`plugin-api.v2-hooks`)
- [Browser 工具](../tools/browser.md) (`tool.browser`)
- [Artifact 工具](../tools/artifact.md) (`tool.artifact`)
- [Artifacts 与 Automations](../../subsystems/integrations/artifacts-automations.md) (`integrations.artifacts-automations`)
- [V2 路由目录 Part 2](../server-api/v2-routes-ext.md) (`server-api.v2-routes-ext`)
