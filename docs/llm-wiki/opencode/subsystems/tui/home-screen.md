---
id: tui.home-screen
title: TUI 首页（Home Screen）
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/routes/home.tsx
  - packages/tui/src/feature-plugins/home/footer.tsx
  - packages/tui/src/app.tsx
symbols: [Home, UpdateNotification]
related: [tui.architecture, tui.routing, tui.prompt, tui.feature-plugins, tui.dialog-kit, ref.tui-slots]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `Home` 是无活跃会话时的居中启动屏，仅负责渲染品牌 `Logo`、更新提示条 `UpdateNotification`、宽度受限（`maxWidth={75}`）的 `Prompt` 输入框、底部 `home.footer` 插件槽位以及全局 MCP elicitation 表单浮层 [E: packages/tui/src/routes/home.tsx:24] [E: packages/tui/src/routes/home.tsx:104]。

## 能回答的问题

- `Home` 页面由哪些视觉区块组成，如何适应窄终端（`< 44` 列）？
- 首页如何继承上一个会话或项目选择器传递的 `route.location` 而不覆盖用户手动执行的 `/cd`？
- `--prompt` 启动参数在首页如何等待模型与代理目录就绪后只自动提交一次？
- 无会话状态下到达的全局 MCP elicitation 表单（`sessionID: "global"`）如何在首页展示？

## 职责边界

- **所属层**：TUI 路由级页面组件（`v: na`）。状态栏内容（当前目录、分支、版本、连接指示等）不硬编码在 `home.tsx` 内，而是由内置插件 `opencode.home.footer` 通过 `home.footer` 槽位挂载 [E: packages/tui/src/routes/home.tsx:110] [E: packages/tui/src/feature-plugins/home/footer.tsx:107]。
- **交互委托**：输入、附件、历史、自动补全与新建会话提交逻辑全部委托给 `<Prompt />` 组件，详见 [tui.prompt](./prompt.md)。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/routes/home.tsx` | 179 行 `Home` 与 `UpdateNotification` 完整实现 [E: packages/tui/src/routes/home.tsx:24] [E: packages/tui/src/routes/home.tsx:128] |
| `packages/tui/src/feature-plugins/home/footer.tsx` | 内置 `opencode.home.footer` 插件，渲染首页底栏与 `home.footer.status` 子槽位 [E: packages/tui/src/feature-plugins/home/footer.tsx:107] |
| `packages/tui/src/routes/session/form.tsx` | 复用在首页底部的 `FormPrompt` 表单浮层 [E: packages/tui/src/routes/home.tsx:11] [E: packages/tui/src/routes/home.tsx:116] |

## 数据模型

- **Placeholder 词表**：内置三组普通提示占位文案（`"Fix a TODO in the codebase"`、`"What is the tech stack of this project?"`、`"Fix broken tests"`）和三组 Shell 模式占位文案（`"ls -la"`、`"git status"`、`"pwd"`）[E: packages/tui/src/routes/home.tsx:19]。
- **全局表单**：通过 `data.session.form.list("global", currentLocation())` 订阅挂在 `"global"` 哨兵上的 MCP 交互表单；有表单待处理时禁用 `<Prompt disabled={forms().length > 0} />` 并在底部 `zIndex={2000}` 弹出 `FormPrompt` [E: packages/tui/src/routes/home.tsx:38] [E: packages/tui/src/routes/home.tsx:102] [E: packages/tui/src/routes/home.tsx:116]。

## 控制流

1. **同步 Location**：`createEffect` 读取 `{ ...currentLocation() }`（优先 `route.location`，缺省 `data.location.default()`），并在 `untrack()` 内调用 `location.set(target)` [E: packages/tui/src/routes/home.tsx:37] [E: packages/tui/src/routes/home.tsx:45]。
2. **清理旧选区**：`onMount()` 时调用 `editor.clearSelection()` [E: packages/tui/src/routes/home.tsx:47]。
3. **绑定 Prompt 与消费启动词**：`bind()` 把 `PromptRef` 登记到全局 `PromptRefProvider`。若不存在 `route.prompt`，则调用 `args.takePrompt()` 取出一次性启动文本填入输入框并写入 `startup` 信号 [E: packages/tui/src/routes/home.tsx:51]。
4. **回填携带草稿**：当通过路由传入 `route.prompt`（如新建/清空会话或从它处回填）时，在 `untrack()` 中调用 `composer.set(prompt)` [E: packages/tui/src/routes/home.tsx:61]。
5. **自动提交 `--prompt`**：独立的 `createEffect` 等待 `local.model.ready`、`local.model.catalogReady`、`local.agent.current()`、`local.model.current()` 全部就绪且输入框文本未被用户改动（`r.current.text === text`），置位 `sent = true` 后仅执行一次 `r.submit()` [E: packages/tui/src/routes/home.tsx:72]。
6. **更新提示交互（`UpdateNotification`）**：宽度随 `Logo` 的 `onSizeChange` 同步。若来源为远端 `--server`，仅在 `state.type === "available"` 时显示 `"remote server update available"`，点击执行 `dismiss()`；本地已安装时显示 `"/exit restart to use v<version>"`，点击直接退出；本地可更新时显示 `"/update to install v<version>"`，点击调用 `update.open("notification")` [E: packages/tui/src/routes/home.tsx:128]。

## 设计动机与权衡

- **`untrack` + 浅拷贝防止 `/cd` 被回滚**：由于 `location.set()` 内部会读取其他信号，直接追踪它会让用户执行 `/cd` 后立刻被重新覆盖成 `route.location`；又因为 `route.navigate({ type: "home" })` 用 `reconcile()` 原地合并对象字段，所以必须拷贝 `{ ...currentLocation() }` 才能触发 effect [E: packages/tui/src/routes/home.tsx:38]。
- **弹性垂直居中**：`Prompt` 上下使用 `flexGrow={1}` 的空白 `<box>` 夹住，并在 `<Logo />` 顶部预留 `height={3} minHeight={0} flexShrink={1}`，终端矮小时优先压缩留白而不会裁掉输入框 [E: packages/tui/src/routes/home.tsx:88]。宽度小于 `44` 列时左右内边距由 `2` 缩至 `1` [E: packages/tui/src/routes/home.tsx:89]。

## Gotcha

- 若用户在 `--prompt` 等待模型目录加载期间编辑了输入框内容，`r.current.text !== text` 守卫会放弃自动提交，避免把半截改动发出去 [E: packages/tui/src/routes/home.tsx:76]。
- 仅在 `route.data.type === "home"`、无打开对话框、输入框为空且未设 `OPENCODE_DRIVE`/`OPENCODE_STORY`/`OPENCODE_ROUTE` 等变量时，`App()` 才会在启动时弹出一次版本更新亮点弹窗 `DialogHighlights` [E: packages/tui/src/app.tsx:792]。

## Sources

- `packages/tui/src/routes/home.tsx`
- `packages/tui/src/feature-plugins/home/footer.tsx`
- `packages/tui/src/app.tsx`

## 相关

- [tui.architecture](./architecture.md)
- [tui.routing](./routing.md)
- [tui.prompt](./prompt.md)
- [tui.feature-plugins](./feature-plugins.md)
- [tui.dialog-kit](./dialog-kit.md)
- [ref.tui-slots](../../reference/tui-slots.md)
