---
id: tui.dialog-kit
title: Dialog 栈、Toast 与 UI 原语套件
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/ui/dialog.tsx
  - packages/tui/src/ui/dialog-select.tsx
  - packages/tui/src/ui/dialog-alert.tsx
  - packages/tui/src/ui/dialog-confirm.tsx
  - packages/tui/src/ui/dialog-prompt.tsx
  - packages/tui/src/ui/dialog-help.tsx
  - packages/tui/src/ui/toast.tsx
  - packages/tui/src/ui/layout.ts
  - packages/tui/src/ui/border.ts
  - script/ast-grep/dialog-size.yml
symbols: [Dialog, DialogHeader, DialogLayout, DialogButtons, DialogBleed, DialogFooter, DialogProvider, useDialog, dialogWidth, dialogTopGap, DialogSize, DialogSelect, DialogAlert, DialogConfirm, DialogPrompt, DialogHelp, Toast, ToastProvider, useToast, SESSION_SIDEBAR_WIDTH, SplitBorder, EmptyBorder]
related: [tui.architecture, tui.theming, tui.keybindings, tui.feature-plugins, ref.tui-dialogs, clients.ui]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> TUI 对话框与浮层原语集中在 `packages/tui/src/ui/`：以三档固定宽度预设（`medium: 60`、`large: 88`、`xlarge: 116`）与 `zIndex={3000}` 遮罩管理栈式对话框，并在 `zIndex={2600}`（媒体查看器之上、对话框之下）提供支持悬停暂停和动作按钮的排队 Toast；同时仓内以 `script/ast-grep/dialog-size.yml` 规则强制 Web UI (`packages/ui`) 对话框同样只使用尺寸预设 [E: packages/tui/src/ui/dialog.tsx:25] [E: packages/tui/src/ui/dialog.tsx:98] [E: packages/tui/src/ui/toast.tsx:51] [E: script/ast-grep/dialog-size.yml:1]。

## 能回答的问题

- `Dialog` 支持哪三档宽度预设，`fit` 与 `tight` 如何在矮终端下防止内容被截断？
- `DialogProvider` 如何渲染栈顶对话框并避免响应式信号变更时整窗重挂？
- `DialogSelect` 为何能同时支撑命令面板、模型选择器、会话列表和设置列表等 `26` 个业务对话框？
- `Toast` 的层级（`zIndex`）、队列、悬停暂停与终端光标避让是如何实现的？
- `script/ast-grep/dialog-size.yml` 规则约束什么代码，与 TUI 对话框预设有什么关系？

## 职责边界

- **所属层**：TUI 可复用 UI 基础原语层（`v: na`）。全量业务对话框清单见 [ref.tui-dialogs](../../reference/tui-dialogs.md)，Web 共享 UI 包见 [clients.ui](../clients/ui.md)。
- **三层分布**：
  - `packages/tui/src/ui/`：基础原语（`dialog.tsx`、`toast.tsx`、`layout.ts`、`border.ts`、`pane-resize*.tsx`、`animation.ts`、`spinner.ts`、`subcell.ts`、`link.tsx`、`file-path.tsx` 等），含 `7` 个基础对话框（`dialog-alert`、`dialog-confirm`、`dialog-export-options`、`dialog-export-result`、`dialog-help`、`dialog-prompt`、`dialog-select`）。
  - `packages/tui/src/component/`：`26` 个应用级 `dialog-*.tsx`（如 `dialog-model`、`dialog-session-list`、`dialog-open`、`dialog-config`、`dialog-mcp`、`dialog-theme-list`、`dialog-highlights` 等）。
  - `packages/tui/src/routes/session/`：`4` 个会话内专属对话框（`dialog-execute`、`dialog-fork`、`dialog-message`、`dialog-timeline`）。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/ui/dialog.tsx` | 623 行：`Dialog`、`DialogHeader`、`DialogLayout`、`DialogButtons`、`DialogBleed`、`DialogFooter`、`DialogProvider`、`useDialog()` [E: packages/tui/src/ui/dialog.tsx:25] |
| `packages/tui/src/ui/dialog-select.tsx` | 1,068 行通用模糊检索列表对话框（`fuzzysort` + `select-controller`）[E: packages/tui/src/ui/dialog-select.tsx:151] |
| `packages/tui/src/ui/dialog-alert.tsx` / `confirm.tsx` / `prompt.tsx` / `help.tsx` | 标准提示、确认、文本输入与快捷键帮助弹窗 [E: packages/tui/src/ui/dialog-alert.tsx:11] [E: packages/tui/src/ui/dialog-confirm.tsx:21] [E: packages/tui/src/ui/dialog-prompt.tsx:34] [E: packages/tui/src/ui/dialog-help.tsx:5] |
| `packages/tui/src/ui/toast.tsx` | 225 行：`Toast`、`ToastSurface`、`ToastProvider`、`useToast()`，排队显示与 `renderAfter` 隐藏被遮盖光标 [E: packages/tui/src/ui/toast.tsx:21] [E: packages/tui/src/ui/toast.tsx:214] |
| `packages/tui/src/ui/layout.ts` | 布局常量：`SESSION_SIDEBAR_WIDTH = 42`、`SESSION_SIDEBAR_MAX_WIDTH = 72`、`SESSION_TABS_COMPACT_WIDTH = 5` 及宽度钳制函数 [E: packages/tui/src/ui/layout.ts:1] |
| `packages/tui/src/ui/border.ts` | `EmptyBorder` 与 `SplitBorder` 自定义边框字符集 [E: packages/tui/src/ui/border.ts:1] |
| `script/ast-grep/dialog-size.yml` | 根 `lint` 脚本执行的 CSS ast-grep 规则，禁止外部覆盖 `[data-slot="dialog-container|content"]` 的宽高 [E: script/ast-grep/dialog-size.yml:1] [E: package.json:13] |

## 数据模型与尺寸预设

### TUI Z-Index 层级阶梯

| 组件 | `zIndex` | 来源 |
| --- | --- | --- |
| `Home` 内表单 / 媒体 PiP | `2000` | [E: packages/tui/src/routes/home.tsx:116] [E: packages/tui/src/context/media.tsx:23] |
| 全屏媒体查看器 `MEDIA_VIEWER_Z_INDEX` | `2500` | [E: packages/tui/src/context/media.tsx:24] |
| `ToastSurface` | `2600` | [E: packages/tui/src/ui/toast.tsx:51] |
| `DialogProvider` 遮罩与 `Dialog` | `3000` | [E: packages/tui/src/ui/dialog.tsx:98] [E: packages/tui/src/ui/dialog.tsx:582] |

### 对话框预设与留白常量

- `DialogSize`：`medium` → `60` 列、`large` → `88` 列、`xlarge` → `116` 列（并受 `maxWidth={dimensions().width - 2}` 限制）[E: packages/tui/src/ui/dialog.tsx:25] [E: packages/tui/src/ui/dialog.tsx:117]。
- `DIALOG_INSET = 3`，`DIALOG_LIST_INSET = DIALOG_INSET + 1`（预留 1 列给选中指示竖条 `▌` 或圆点 `●`）[E: packages/tui/src/ui/dialog.tsx:27]。
- `dialogTopGap(height, centered)`：非居中对话框默认顶部留白为终端高度的 `1/4` [E: packages/tui/src/ui/dialog.tsx:37]。

### `script/ast-grep/dialog-size.yml`

根 `bun run lint` 会运行 `ast-grep scan --rule script/ast-grep/dialog-size.yml packages` [E: package.json:13]。该规则作用域为 `language: css`（忽略 `packages/ui/src/overlays/dialog/dialog.css`），一旦检测到在 `[data-slot="dialog-container"]` 或 `[data-slot="dialog-content"]` 上直接声明 `(min-|max-)?(width|height|inline-size|block-size)` 即报错，强制调用方选择 Dialog 尺寸预设而非手写尺寸覆盖 [E: script/ast-grep/dialog-size.yml:1]。

## 控制流

### 1. `DialogProvider` 栈渲染与 `fit`/`tight` 测量

1. `DialogProvider` 只渲染 `value.stack.at(-1)`，且用 `<Show when={value.stack.at(-1)} keyed>{(item) => item.element()}</Show>` 包裹；注释指出若直接插入 `element()` 函数，组件根部读取的信号变化会重跑工厂函数并丢失对话框内部状态 [E: packages/tui/src/ui/dialog.tsx:607]。
2. `Dialog` 内部以 `<ThemeContextProvider context="dialog">` 切入对话框主题表面，并把 `DialogProvider` 自身的右键复制与松手复制逻辑独立挂载在 `zIndex={3000}` 容器上 [E: packages/tui/src/ui/dialog.tsx:81] [E: packages/tui/src/ui/dialog.tsx:582]。
3. 开启 `fit` 时，`measure()` 在尺寸变化后比较 `content.height` 与 `dimensions().height`：先压缩顶部 `topGap`，一旦连顶部留白归零仍溢出，就把 `dialog.setTight(true)` 打开以移除内部垂直 padding；该状态在下次终端 resize 前保持锁定，防止高度抖动来回翻转 [E: packages/tui/src/ui/dialog.tsx:70]。
4. `replace(input, onClose, { key, size })` 用于替换栈顶（支持传 `key` 防止同一快捷键重复叠开，如 `DialogOpenKey`）[E: packages/tui/src/ui/dialog.tsx:511] [E: packages/tui/src/app.tsx:887]。

### 2. `DialogSelect` 通用检索

`DialogSelect<T>` 支持：`fuzzysort` 本地模糊过滤或自定义 `search`、`actions` 绑定快捷键（如收藏/置顶/删除）、`sectionNavigation` 分组跳转、`searchInTitle` 将搜索框放入标题行（`new-designs` 实验特性下生效）、`clippedDescriptionDetail` 展开被截断描述与 `preserveSelection` [E: packages/tui/src/ui/dialog-select.tsx:29]。

### 3. `Toast` 队列与光标避让

`ToastProvider` 维护 `currentToast` 与 `queue` 数组：悬停时调用 `pause()` 记录剩余时间，离开后 `resume()` 恢复计时器；若带 `action` 字段，右端显示 `› <label>` 并可点击触发，否则显示 `x` 关闭 [E: packages/tui/src/ui/toast.tsx:35] [E: packages/tui/src/ui/toast.tsx:132]。`ToastSurface` 在 `renderAfter` 钩子里检查宿主终端硬件光标坐标——若落入 Toast 矩形内则显式隐藏光标，避免硬件光标穿透悬浮卡片 [E: packages/tui/src/ui/toast.tsx:60]。

## 设计动机与权衡

- **选区释放不误关遮罩**：`Dialog` 遮罩在 `onMouseDown` 时记录 `dismiss = !!renderer.getSelection()`，并在内层 `onMouseUp` 检测到选区文本存在时放行冒泡给 `DialogProvider` 执行 copy-on-select，而不是顺手关闭对话框 [E: packages/tui/src/ui/dialog.tsx:84]。
- **预设尺寸防碎片化**：TUI 用 `dialogWidth()` 枚举预设，Web 共享 UI 包用 `dialog-size.yml` 规则静态守卫，两端共同保持对话框规格一致性 [E: packages/tui/src/ui/dialog.tsx:31] [E: script/ast-grep/dialog-size.yml:1]。

## Gotcha

- `ToastSurface` 的边框色直接取自语义反馈令牌 `theme.text.feedback[props.toast.variant].base`，与 `info`/`success`/`warning`/`error` 一一对应 [E: packages/tui/src/ui/toast.tsx:57]。
- `Dialog.trailing()` 减去的是对话框最后一行底部 padding（`tight` 为 `0`，否则为 `1`），使矮终端优先让最后一行留白贴边，避免正文行提前被裁 [E: packages/tui/src/ui/dialog.tsx:59]。
- 并非所有对话框都放在 `packages/tui/src/ui/`：`dialog-model` 等 `26` 个业务弹窗在 `component/`，`dialog-timeline` 等 `4` 个在 `routes/session/`，查全量映射请看 [ref.tui-dialogs](../../reference/tui-dialogs.md)。

## Sources

- `packages/tui/src/ui/dialog.tsx`
- `packages/tui/src/ui/dialog-select.tsx`
- `packages/tui/src/ui/dialog-alert.tsx`
- `packages/tui/src/ui/dialog-confirm.tsx`
- `packages/tui/src/ui/dialog-prompt.tsx`
- `packages/tui/src/ui/dialog-help.tsx`
- `packages/tui/src/ui/toast.tsx`
- `packages/tui/src/ui/layout.ts`
- `packages/tui/src/ui/border.ts`
- `packages/tui/src/context/media.tsx`
- `packages/tui/src/routes/home.tsx`
- `packages/tui/src/app.tsx`
- `script/ast-grep/dialog-size.yml`
- `package.json`

## 相关

- [tui.architecture](./architecture.md)
- [tui.theming](./theming.md)
- [tui.keybindings](./keybindings.md)
- [tui.feature-plugins](./feature-plugins.md)
- [ref.tui-dialogs](../../reference/tui-dialogs.md)
- [clients.ui](../clients/ui.md)
