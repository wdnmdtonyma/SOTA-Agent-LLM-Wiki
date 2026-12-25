---
id: infra.ci-workflows
title: GitHub Actions CI 工作流（28 个）
kind: subsystem
tier: T2
v: na
source:
  - .github/workflows/check.yml
  - .github/workflows/check-test.yml
  - .github/workflows/check-desktop.yml
  - .github/workflows/check-ai-rs.yml
  - .github/workflows/check-cli-rs.yml
  - .github/workflows/check-nix.yml
  - .github/workflows/check-process-daemon.yml
  - .github/workflows/check-docs.yml
  - .github/workflows/release.yml
  - .github/workflows/deploy.yml
  - .github/workflows/deploy-site.yml
  - .github/workflows/deploy-update.yml
  - .github/workflows/deploy-files.yml
  - .github/workflows/_build-desktop.yml
  - .github/workflows/_build-engines.yml
symbols:
  - check
  - check-test
  - check-desktop
  - release
  - deploy
  - _build-desktop
  - _build-engines
related:
  - infra.build-monorepo
  - infra.native-binary-release
  - infra.nix
  - clients.desktop
  - peripheral.service-site
  - peripheral.data-platform
  - peripheral.services-dist-legacy
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `.github/workflows/` 共包含 **28 个** YAML 工作流文件，划分为 6 类职责：可复用构建模板（2）、代码/文档/Nix 门禁检查（9）、服务部署（4）、发布流水线（4）、自动化维护机器人（2）与 PR/Issue 分流治理（7）。

## 能回答的问题

- `.github/workflows/` 共有多少个工作流文件，各自触发条件是什么？
- 主干验证、Rust 孪生（`ai-rs`、`cli-rs`、`process-daemon`）与 Rune 桌面端检查分别由哪些 workflow 承担？
- 5 个独立 Cloudflare 服务分别由哪几个 deploy workflow 部署？
- 哪些 workflow 使用 `pull_request_target` 做仓库治理与标准审查？

## 完整清单（28 个工作流）

### 1. 可复用构建模板（2 个）

| 文件 | 行数 | 触发 | 职责 |
| --- | --- | --- | --- |
| `_build-desktop.yml` | 271 | `workflow_call` | 供发布流程调用的三平台 Rune 桌面端构建模板 [E: .github/workflows/_build-desktop.yml:1] |
| `_build-engines.yml` | 275 | `workflow_call` | 供发布流程调用的 `browser-engine` 与 `office-engine` sidecar 构建模板 [E: .github/workflows/_build-engines.yml:1] |

### 2. 质量与构建门禁检查（9 个）

| 文件 | 行数 | 触发 | 职责 |
| --- | --- | --- | --- |
| `check.yml` | 43 | `push`, `pull_request`, `workflow_dispatch` | 根级快速静态检查入口 [E: .github/workflows/check.yml:1] |
| `check-test.yml` | 294 | `push`, `pull_request`, `workflow_dispatch`, `workflow_call` | Turbo 工作区测试与构建验证（参与 `turbo.json` 的 `globalDependencies`） [E: turbo.json:7] |
| `check-desktop.yml` | 44 | `push`, `pull_request`, `workflow_dispatch` | `packages/desktop` 桌面端检查（`guardrails` 等） [E: .github/workflows/check-desktop.yml:1] |
| `check-ai-rs.yml` | 110 | `push`, `pull_request`, `workflow_dispatch` | Rust `packages/ai-rs` 检查 [E: .github/workflows/check-ai-rs.yml:1] |
| `check-cli-rs.yml` | 102 | `push`, `pull_request`, `workflow_dispatch`, `workflow_call` | Rust `packages/cli-rs` 检查 [E: .github/workflows/check-cli-rs.yml:1] |
| `check-process-daemon.yml` | 253 | `push`, `pull_request`, `workflow_dispatch` | Rust `packages/process-daemon` 跨平台检查 [E: .github/workflows/check-process-daemon.yml:1] |
| `check-nix.yml` | 154 | `push`, `pull_request`, `workflow_dispatch` | Nix flake 与推导式验证 [E: .github/workflows/check-nix.yml:1] |
| `check-docs.yml` | 42 | `pull_request`, `workflow_dispatch` | 文档站点与链接校验 [E: .github/workflows/check-docs.yml:1] |
| `check-bot-scope.yml` | 63 | `pull_request`, `workflow_dispatch` | 校验 bot PR 改动范围边界 [E: .github/workflows/check-bot-scope.yml:1] |

### 3. 服务部署（4 个）

| 文件 | 行数 | 触发 | 部署目标 |
| --- | --- | --- | --- |
| `deploy.yml` | 211 | `push`, `workflow_dispatch` | `services/data`（/data、OG、sync）与 `services/legacy`（`cf`） [E: services/README.md:9] |
| `deploy-site.yml` | 110 | `push`, `workflow_dispatch` | `services/site`（`opencode.ai` 与 V2 docs，`cf`） [E: services/README.md:8] |
| `deploy-update.yml` | 112 | `push`, `workflow_dispatch` | `services/update`（更新元数据 Worker，Wrangler） [E: .github/workflows/deploy-update.yml:1] |
| `deploy-files.yml` | 117 | `push`, `workflow_dispatch` | `services/files`（`/files/*` 静态文件 Worker，Wrangler） [E: services/README.md:12] |

### 4. 发布流水线（4 个）

| 文件 | 行数 | 触发 | 职责 |
| --- | --- | --- | --- |
| `release.yml` | 1,630 | `schedule`, `workflow_dispatch` | 主发布流程：CLI、Node SEA、Rune 桌面端、sidecar 引擎、Docker、Homebrew、AUR 与 `opencode-update` 注册 [E: .github/workflows/release.yml:15] |
| `release-ai-rs.yml` | 111 | `pull_request`, `workflow_dispatch` | `packages/ai-rs` 独立发布 [E: .github/workflows/release-ai-rs.yml:1] |
| `release-cli-rs.yml` | 405 | `pull_request`, `workflow_dispatch` | `packages/cli-rs` 独立发布 [E: .github/workflows/release-cli-rs.yml:1] |
| `release-process-daemon.yml` | 393 | `push`, `pull_request`, `workflow_dispatch` | `@opencode/pty` 与 `opencode-pty` 独立发布 [E: .github/workflows/release-process-daemon.yml:1] |

### 5. 维护机器人（2 个）

| 文件 | 行数 | 触发 | 职责 |
| --- | --- | --- | --- |
| `bot-catalog-refresh.yml` | 120 | `schedule`, `workflow_dispatch` | 定时刷新模型目录数据 |
| `bot-nix-hashes.yml` | 329 | `workflow_dispatch`, `push` | 自动更新 `nix/hashes.json` 中的 FOD 哈希 |

### 6. Triage 分流治理（7 个）

| 文件 | 行数 | 触发 | 职责 |
| --- | --- | --- | --- |
| `triage-close-issues.yml` | 38 | `schedule`, `workflow_dispatch` | 定时清理关闭过期/待处理的 issue |
| `triage-close-linked.yml` | 397 | `pull_request_target`, `workflow_dispatch` | 关联 PR 合并/关闭后的联动关单 |
| `triage-close-prs.yml` | 50 | `schedule`, `workflow_dispatch` | 定时关闭过期/不合规 PR |
| `triage-compliance-close.yml` | 158 | `schedule`, `workflow_dispatch` | 定时合规性关单 |
| `triage-contributor.yml` | 25 | `pull_request_target` | 贡献者身份标注 |
| `triage-pr-standards.yml` | 384 | `pull_request_target` | PR 规范与标准检查 |
| `triage-slop.yml` | 90 | `pull_request_target` | 低质量 PR 识别与标记 |

## Gotcha

- **总计 28 个工作流**：`2 + 9 + 4 + 4 + 2 + 7 = 28`。
- `services/README.md` 仍将 `deploy-update.yml` 对应目录写作 `updates` 并指向 `release.yml`，实际仓内目录为 `services/update/` 且独立配有 `.github/workflows/deploy-update.yml` [E: services/README.md:11] [E: .github/workflows/deploy-update.yml:1]。
- `check-test.yml` 被列入 `turbo.json` 的 `globalDependencies`，改动该工作流会使 Turbo 全局测试缓存失效 [E: turbo.json:7]。

## Sources

- `.github/workflows/_build-desktop.yml`
- `.github/workflows/_build-engines.yml`
- `.github/workflows/check.yml`
- `.github/workflows/check-test.yml`
- `.github/workflows/check-desktop.yml`
- `.github/workflows/check-ai-rs.yml`
- `.github/workflows/check-cli-rs.yml`
- `.github/workflows/check-process-daemon.yml`
- `.github/workflows/check-nix.yml`
- `.github/workflows/check-docs.yml`
- `.github/workflows/check-bot-scope.yml`
- `.github/workflows/deploy.yml`
- `.github/workflows/deploy-site.yml`
- `.github/workflows/deploy-update.yml`
- `.github/workflows/deploy-files.yml`
- `.github/workflows/release.yml`
- `.github/workflows/release-ai-rs.yml`
- `.github/workflows/release-cli-rs.yml`
- `.github/workflows/release-process-daemon.yml`
- `turbo.json`
- `services/README.md`

## 相关

- [构建与 Monorepo](build-monorepo.md)
- [原生二进制与发布](native-binary-release.md)
- [Nix 构建](nix.md)
- [OpenCode (Rune) 桌面与 WebGPU 客户端](../clients/desktop.md)
- [官网与 V2 文档 Worker](../peripheral/service-site.md)
- [OpenCode Data 数据平台](../peripheral/data-platform.md)
- [分发与遗留服务](../peripheral/services-dist-legacy.md)
