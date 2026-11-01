# Pi wiki 增量事实（4c6fb7cfe8 → b9ab918c62）

给 filler 读。规范仍以 `../conventions.md` 与 `../RUN.md` 为准。**先读源码再写 `[E]`，不要把本文件的行号当证据抄进去。**

- base: `4c6fb7cfe8c538a668726f6f8b3554098c39faee`
- target: `b9ab918c626ad3dd5edb58de037540f9467def88`（短 SHA **`b9ab918c62`**）
- 产品版本 **1.0.3**（changelog 含 1.0.2、1.0.3 与 `[Unreleased]` 的 multiline syntax-highlight fix）
- 源码根: `pi/`（相对 wiki `../../../pi/`）
- 节点 `updated:` 写成 `b9ab918c62`，`status: draft`（lead 随后做独立 L2）
- 未安装 `node_modules`，不要宣称 runtime tests 通过
- 禁止 cite 已删除路径：
  - `packages/ai/src/providers/azure-openai-responses.ts`
  - `packages/ai/src/providers/azure-openai-responses.models.ts`
- provider **id** 现为 `azure`（`azureProvider()` / `AZURE_MODELS` / `providers/azure.ts` + `azure.models.ts`）
- wire api id **`azure-openai-responses` 仍在**；Azure 另外派发 `openai-completions`
- `AZURE_OPENAI_*` 环境变量名不变
- 精确 `[E:]` rebase 已做过。本轮你负责的页若仍指向旧行，必须按**当前**源码重落，不要沿用 contextual 猜测

## 必须覆盖的行为（读源核实）

1. Azure provider 改名 `azure`。`azureProvider()` 同时注册 `azure-openai-responses` 与 `openai-completions`。endpoint / deployment 在 `azure-openai-config.ts`（`resolveAzureBaseUrl`、`resolveDeploymentName`）。deployment 名经 `withDeploymentName` 的 `onPayload` 注入，缺 endpoint 走 `lazyStream` 而不是甩出 `stream()`。内置 catalog 含 Foundry Chat Completions，起点 `azure/deepseek-v4-pro`。runtime provider 数仍是 42（改名不是新增函数）。
2. `Model.samplingParamsByThinkingLevel`。`resolveSamplingParams()` 合并顺序：`model.samplingParams`，再 thinking-level map，再 request `samplingParams`。`openai-completions` / `openai-responses` / `azure-openai-responses` 的 payload merge 仍在 builder 末尾。Codex body **不要**写成会 merge，除非源码现在这么做。coding-agent `models.json` schema 与 `provider-composer` 会 merge 这个字段。
3. OAuth：`refreshStoredOAuthCredential` 里 `signal` 只取消等锁；refresh 一开始就忽略 signal，用 timeout 包住，并持久化轮换后的 refresh token。
4. Codemode `image()` 把图片写到 temp 文件并在结果里给出路径。输出文件（截断全文、二进制 MCP resource、codemode 图片）经 `utils/output-files.ts`，mode `0o600`，flag `wx`。安装被更新/删除后，interactive mode 有 restart hint（约 `interactive-mode.ts` 的 install-missing 检测，issue #10439）。
5. `Home`/`End` 是 editor `cursorLineStart` / `cursorLineEnd`。fullscreen transcript top/bottom 是 `tui.altScreen.top` / `bottom`，默认 `ctrl+home` / `ctrl+end`。
6. 死终端：`DEAD_TERMINAL_ERROR_CODES` 含 EIO / EPIPE / ENOTCONN / ENOTTY。stdin `read` / `setRawMode` 的 EIO 不当成 crash，也不引导 `/bug`。
7. durable `FileSystem` 新增 `openBinaryReader`、`openDirReader`、`watch`。`BinaryReader.scanLines`。`Shell.exec` 接受 argv，`onOutput` 第三参标明 stdout/stderr。`settings.progress` 的 `partialIntervalMs` / `outputIntervalMs` 默认仍 100ms。shell output window / skipped。read tool 不再整文件读入，结果形状不变。每段 conversation 持久化独立 provider session UUID（`harness/provider.ts`）。Windows 上 `NodeExecutionEnv` watch 走 polling。
8. 公开包版本与 coding-agent workspace dependency range 均为 **1.0.3** / `^1.0.3`。历史 changelog 里的 1.0.1 标题不要改成 1.0.3。
