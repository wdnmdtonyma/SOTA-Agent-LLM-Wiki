---
id: ref.tui-dialogs
title: TUI Dialog Catalog
kind: catalog
tier: T3
v: na
source:
  - packages/tui/src/component/
  - packages/tui/src/routes/session/
  - packages/tui/src/ui/
symbols:
  - Dialog
  - DialogProvider
  - useDialog
  - DialogSelect
  - DialogPrompt
  - DialogConfirm
  - DialogAlert
  - DialogUsage
  - DialogUsageModel
related:
  - tui.dialog-kit
  - ref.tui-api
  - ref.keybinds
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode TUI 的弹窗体系由 `packages/tui/src/ui/dialog.tsx` 基座（`DialogProvider` / `useDialog` / `DialogLayout`）承载，包含 **26 个** `component/dialog-*.tsx`、**4 个** `routes/session/dialog-*.tsx`、**7 个** `ui/dialog-*.tsx` 通用原语，外加 `component/usage.tsx` 中的 **2 个**导出弹窗（`DialogUsage`、`DialogUsageModel`），合计 **39** 个弹窗组件（不含 `dialog.tsx` 基座自身）。

## 能回答的问题

- TUI 所有弹窗组件分布在哪 3 个目录，各自导出的函数与默认宽度规格是什么？
- `ui/dialog.tsx` 提供哪些布局原语与尺寸档位？
- 哪些弹窗不在 `dialog-*.tsx` 文件命名规则内（如 `DialogUsage` / `DialogUsageModel`）？

## 弹窗基座（`packages/tui/src/ui/dialog.tsx`）

- 核心导出：`dialogWidth`、`dialogTopGap`、`Dialog`、`DialogHeader`、`DialogLayout`、`DialogButtons`、`DialogBleed`、`DialogFooter`、`DialogProvider`、`useDialog` [E: packages/tui/src/ui/dialog.tsx:31]。
- 尺寸档位 `DialogSize` 为 `"medium" | "large" | "xlarge"` [E: packages/plugin/src/tui/context.ts:332]。

## 通用原语（`packages/tui/src/ui/dialog-*.tsx`，7 个）

| # | 文件 | 导出组件 / 函数 | 行数 | 用途 |
|---|---|---|---|---|
| 1 | `packages/tui/src/ui/dialog-alert.tsx` | `DialogAlert` | 51 | 单按钮信息提示框（含插件 API `dialog.alert()` 复用）[E: packages/tui/src/ui/dialog-alert.tsx:11] |
| 2 | `packages/tui/src/ui/dialog-confirm.tsx` | `DialogConfirm` | 62 | 确认/取消对话框（含 `dialog.confirm()` 复用）[E: packages/tui/src/ui/dialog-confirm.tsx:21] |
| 3 | `packages/tui/src/ui/dialog-export-options.tsx` | `DialogExportOptions` | 316 | 会话导出格式与目标选项弹窗 [E: packages/tui/src/ui/dialog-export-options.tsx:27] |
| 4 | `packages/tui/src/ui/dialog-export-result.tsx` | `DialogExportResult` | 84 | 会话导出结果与路径复制弹窗 [E: packages/tui/src/ui/dialog-export-result.tsx:9] |
| 5 | `packages/tui/src/ui/dialog-help.tsx` | `DialogHelp` | 40 | 帮助说明弹窗 [E: packages/tui/src/ui/dialog-help.tsx:5] |
| 6 | `packages/tui/src/ui/dialog-prompt.tsx` | `DialogPrompt` | 180 | 单行文本输入弹窗（含 `dialog.prompt()` 复用）[E: packages/tui/src/ui/dialog-prompt.tsx:34] |
| 7 | `packages/tui/src/ui/dialog-select.tsx` | `DialogSelect`, `DialogSelectChoice`, `dialogSelectContentWidth` | 1068 | 通用可搜索分组选择器（含 `dialog.select()` 复用）[E: packages/tui/src/ui/dialog-select.tsx:151] |

## 全局功能弹窗（`packages/tui/src/component/dialog-*.tsx`，26 个）

| # | 文件 | 主导出符号 | 显式 `setSize` | 行数 | 用途 / 关键标题 |
|---|---|---|---|---|---|
| 1 | `packages/tui/src/component/dialog-agent.tsx` | `DialogAgent` | 默认 | 33 | `Select agent` 切换 Agent [E: packages/tui/src/component/dialog-agent.tsx:6] |
| 2 | `packages/tui/src/component/dialog-config.tsx` | `DialogConfig`, `settingID` | 默认 | 509 | TUI 设置面板（动画、色彩模式、复制行为等）[E: packages/tui/src/component/dialog-config.tsx:403] |
| 3 | `packages/tui/src/component/dialog-debug.tsx` | `DialogDebug` | `large` | 90 | `Debug` 调试信息与一键复制 [E: packages/tui/src/component/dialog-debug.tsx:13] |
| 4 | `packages/tui/src/component/dialog-error-details.tsx` | `DialogErrorDetails` | 默认 | 131 | 错误详情查看、复制与 `Investigate error` [E: packages/tui/src/component/dialog-error-details.tsx:18] |
| 5 | `packages/tui/src/component/dialog-experiments.tsx` | `DialogExperiments` | 默认 | 138 | `Experiments` 实验特性开关 [E: packages/tui/src/component/dialog-experiments.tsx:62] |
| 6 | `packages/tui/src/component/dialog-go-upsell.tsx` | `DialogGoUpsell`, `waitForGoUpsellConnect` | 默认 | 450 | OpenCode Go 引导与授权流程 [E: packages/tui/src/component/dialog-go-upsell.tsx:40] |
| 7 | `packages/tui/src/component/dialog-highlights.tsx` | `DialogHighlights` | 默认 | 88 | 版本更新亮点（`TuiHighlight` 分页）[E: packages/tui/src/component/dialog-highlights.tsx:11] |
| 8 | `packages/tui/src/component/dialog-image-preview.tsx` | `DialogImagePreview` | `xlarge` | 85 | 图片附件预览与前后切换 [E: packages/tui/src/component/dialog-image-preview.tsx:13] |
| 9 | `packages/tui/src/component/dialog-integration.tsx` | `DialogIntegration` | `large` | 1469 | `Connect an integration` 集成连接、多账户重命名/删除与授权 [E: packages/tui/src/component/dialog-integration.tsx:126] |
| 10 | `packages/tui/src/component/dialog-mcp.tsx` | `DialogMcp` | `medium` | 184 | `MCP servers` 状态列表与错误详情 [E: packages/tui/src/component/dialog-mcp.tsx:36] |
| 11 | `packages/tui/src/component/dialog-model-free.tsx` | `DialogFreeModels` | 默认 | 77 | `Free models` 免费模型推荐与连接入口 [E: packages/tui/src/component/dialog-model-free.tsx:11] |
| 12 | `packages/tui/src/component/dialog-model.tsx` | `DialogModel`, `openAfterSignIn` | 默认 | 279 | 模型选择、收藏与按集成过滤 [E: packages/tui/src/component/dialog-model.tsx:38] |
| 13 | `packages/tui/src/component/dialog-open.tsx` | `DialogOpen`, `DialogOpenKey`, `moveOpenSession` | `large` | 507 | 打开最近会话/项目及新建 worktree [E: packages/tui/src/component/dialog-open.tsx:39] |
| 14 | `packages/tui/src/component/dialog-pair.tsx` | `DialogPair` | `large` | 123 | `Pair` 设备配对弹窗 [E: packages/tui/src/component/dialog-pair.tsx:11] |
| 15 | `packages/tui/src/component/dialog-session-list.tsx` | `DialogSessionList`, `sessionStatusGutter` | `large` | 370 | `Sessions` 会话列表（置顶/重命名/删除）[E: packages/tui/src/component/dialog-session-list.tsx:28] |
| 16 | `packages/tui/src/component/dialog-session-rename.tsx` | `DialogSessionRename` | 默认 | 37 | `Rename session` 会话重命名 [E: packages/tui/src/component/dialog-session-rename.tsx:7] |
| 17 | `packages/tui/src/component/dialog-shell-output.tsx` | `DialogShellOutput` | `xlarge` | 197 | 后台 shell 输出跟踪与复制 [E: packages/tui/src/component/dialog-shell-output.tsx:19] |
| 18 | `packages/tui/src/component/dialog-skill.tsx` | `DialogSkill` | `large` | 94 | `Skills` 技能选择弹窗 [E: packages/tui/src/component/dialog-skill.tsx:15] |
| 19 | `packages/tui/src/component/dialog-stash.tsx` | `DialogStash` | 默认 | 88 | `Stash` 暂存 prompt 列表与删除 [E: packages/tui/src/component/dialog-stash.tsx:30] |
| 20 | `packages/tui/src/component/dialog-status.tsx` | `DialogStatus` | 默认 | 50 | `Status` 运行状态概览 [E: packages/tui/src/component/dialog-status.tsx:6] |
| 21 | `packages/tui/src/component/dialog-theme-list.tsx` | `DialogThemeList` | 默认 | 55 | `Themes` 主题切换预览 [E: packages/tui/src/component/dialog-theme-list.tsx:7] |
| 22 | `packages/tui/src/component/dialog-update.tsx` | `DialogUpdate` | 默认 | 144 | 版本更新提示与操作确认 [E: packages/tui/src/component/dialog-update.tsx:9] |
| 23 | `packages/tui/src/component/dialog-variant.tsx` | `DialogVariant` | 默认 | 43 | 模型变体（reasoning/variant）选择 [E: packages/tui/src/component/dialog-variant.tsx:7] |
| 24 | `packages/tui/src/component/dialog-workspace-file-changes.tsx` | `DialogWorkspaceFileChanges`, `statusLabel` | 默认 | 188 | 工作区变更文件确认弹窗 [E: packages/tui/src/component/dialog-workspace-file-changes.tsx:35] |
| 25 | `packages/tui/src/component/dialog-workspaces.tsx` | `DialogWorkspaces` | `xlarge` | 413 | `Worktrees` 工作树管理、迁移与删除 [E: packages/tui/src/component/dialog-workspaces.tsx:39] |
| 26 | `packages/tui/src/component/dialog-worktree-name.tsx` | `DialogWorktreeName` | 默认 | 40 | `Name worktree` 工作树命名输入 [E: packages/tui/src/component/dialog-worktree-name.tsx:6] |

## 会话路由专属弹窗（`packages/tui/src/routes/session/dialog-*.tsx`，4 个）

| # | 文件 | 导出符号 | 显式 `setSize` | 行数 | 用途 |
|---|---|---|---|---|---|
| 1 | `packages/tui/src/routes/session/dialog-execute.tsx` | `DialogExecute` | `xlarge` | 276 | CodeMode `execute` 工具代码与输出分页查看 [E: packages/tui/src/routes/session/dialog-execute.tsx:26] |
| 2 | `packages/tui/src/routes/session/dialog-fork.tsx` | `DialogFork` | `large` | 94 | `Fork session` 全量或按消息分叉会话 [E: packages/tui/src/routes/session/dialog-fork.tsx:13] |
| 3 | `packages/tui/src/routes/session/dialog-message.tsx` | `DialogMessage` | 默认 | 89 | `Message Actions` 消息复制、分叉与跳转 [E: packages/tui/src/routes/session/dialog-message.tsx:13] |
| 4 | `packages/tui/src/routes/session/dialog-timeline.tsx` | `DialogTimeline` | `large` | 87 | `Timeline` 会话时间线跳转 [E: packages/tui/src/routes/session/dialog-timeline.tsx:10] |

## 其他模块导出的弹窗（2 个）

| # | 文件 | 导出符号 | 用途 |
|---|---|---|---|
| 1 | `packages/tui/src/component/usage.tsx` | `DialogUsage` | 用量限额总览弹窗（`/usage` 与 `usage.show`）[E: packages/tui/src/component/usage.tsx:79] |
| 2 | `packages/tui/src/component/usage.tsx` | `DialogUsageModel` | 单模型用量详情弹窗 [E: packages/tui/src/component/usage.tsx:167] |

- 注：`packages/tui/src/feature-plugins/prompt/goal.tsx` 中亦定义有 `GoalDialog`，但未装配到 `builtins.ts`。

## Sources

- `packages/tui/src/ui/dialog.tsx`
- `packages/tui/src/ui/`
- `packages/tui/src/component/`
- `packages/tui/src/component/usage.tsx`
- `packages/tui/src/routes/session/`
- `packages/plugin/src/tui/context.ts`

## 相关

- [tui.dialog-kit](../subsystems/tui/dialog-kit.md) — 弹窗栈管理、焦点与键盘协议
- [ref.tui-api](tui-api.md) — 插件侧 `ui.dialog` 接口契约
- [ref.keybinds](keybinds.md) — `dialog.*` 默认快捷键
