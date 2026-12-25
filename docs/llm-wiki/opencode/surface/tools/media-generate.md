---
id: tool.media-generate
title: 媒体生成工具（generate_image / generate_video）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/image-generate.ts
  - packages/core/src/tool/plugin/video-generate.ts
  - packages/core/src/tool/plugin/media-model.ts
symbols: [ImageGenerateTool, VideoGenerateTool, MediaModel, track, defaultModel, resolveModel, observeAvailability]
related: [subsys.tools.v2, model-layer.ai-multimodal, model-layer.model-catalog-v2, execution.background, execution.file-access-mutation, execution.permissions-v2, ref.permission-actions, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `generate_image` 与 `generate_video` 是两个共享 `MediaModel` 模型解析与可用性观测逻辑的后台媒体生成工具，仅在当前模型目录中存在对应类型（`image` / `video`）模型且未被配置关闭时注册，立即返回后台 job ID 并在完成时投递 `<background-result kind="image|video">` 通知。

## 能回答的问题

- `generate_image` 与 `generate_video` 的门控条件、模型选择优先级（含回退提示）和 `pinned` 设置是什么？
- 两个工具在输入媒体大小限制（20 MiB vs 100 MiB）、URL 下载/直传方式与分块读取策略上有什么差异？
- 落盘路径如何处理真实格式后缀替换、多产出 `-1`/`-2` 编号以及后台完成前的二次 `edit` / `external_directory` 校验？
- 进程重启后视频生成任务如何通过 `track` 的 `recovery` 记录继续等待并落盘？

## 1. Identity

| 属性 | `generate_image` | `generate_video` |
|---|---|---|
| Wire name | `generate_image` [E: packages/core/src/tool/plugin/image-generate.ts:29] | `generate_video` [E: packages/core/src/tool/plugin/video-generate.ts:25] |
| Namespace | 无（顶层） | 无（顶层） |
| Code Mode | `{ pinned: true }` [E: packages/core/src/tool/plugin/image-generate.ts:223] | `{ pinned: true }` [E: packages/core/src/tool/plugin/video-generate.ts:314] |
| 插件 ID | `opencode.tool.image-generate` [E: packages/core/src/tool/plugin/image-generate.ts:96] | `opencode.tool.video-generate` [E: packages/core/src/tool/plugin/video-generate.ts:227] |
| 门控条件 | 目录存在 ≥1 个 `image` 模型（由 `MediaModel.observeAvailability` 订阅 `model.updated` 动态 reload）[E: packages/core/src/tool/plugin/image-generate.ts:216]、[E: packages/core/src/tool/plugin/media-model.ts:111]、[E: packages/core/src/tool/plugin/media-model.ts:120]；且 `experimental.image_generate !== false` [E: packages/core/src/tool/plugin/image-generate.ts:411]、[E: packages/core/src/tool/plugin/image-generate.ts:412] | 目录存在 ≥1 个 `video` 模型 [E: packages/core/src/tool/plugin/video-generate.ts:307]；且 `experimental.video_generate !== false` [E: packages/core/src/tool/plugin/video-generate.ts:487]、[E: packages/core/src/tool/plugin/video-generate.ts:488] |

默认均为开启状态；旧配置里的 `experimental.image_generate: false` / `experimental.video_generate: false` 仍兼容，推荐通过权限规则禁用。

## 2. 用途定位

- **`generate_image`**：根据文本生成新图像或编辑/参考最多 16 张已有图像（PNG/JPEG/WebP/GIF），每次调用请求 `n: 1` 并在后台执行。
- **`generate_video`**：根据文本及可选首帧（`start`）、尾帧（`end`）和参考素材（`references`：图/视频/音频）异步生成视频。

## 3. 输入 Schema

### 3.1 `generate_image` [E: packages/core/src/tool/plugin/image-generate.ts:66]

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| `prompt` | `string` | 是 | `minLength(1)` | 主题、风格、构图与文字描述 |
| `images` | `string[]` | 否 | `1..16` 项，单图 ≤ 20 MiB | 待编辑或参考的本地路径 / `http(s)` URL |
| `aspect` | `string` | 否 | `ImageAspect`（如 `"16:9"`） | 宽高比 |
| `resolution` | `string` | 否 | — | 如 `"1K"`、`"2K"`、`"4K"` |
| `model` | `string` | 否 | `providerID/modelID(#variant)` | 仅在用户显式指定时传递 |
| `path` | `string` | 否 | 默认 `<tmp>/images/<sessionID>/image_<id>` | 输出路径；扩展名会被替换为真实格式 |

### 3.2 `generate_video` [E: packages/core/src/tool/plugin/video-generate.ts:48]

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| `prompt` | `string` | 是 | `minLength(1)` | 画面、运镜、风格与声音描述 |
| `start` / `end` | `string` | 否 | 本地文件 ≤ 100 MiB 或 URL | 精确首帧/尾帧图像 |
| `references` | `string[]` | 否 | `minLength(1)`，单文件 ≤ 100 MiB | 参考图、视频或音频（本地路径或 URL） |
| `duration` | `int` | 否 | `> 0` | 视频秒数（未传时仅在匹配配置模型时取 `experimental.video_generate.duration`） |
| `aspect` | `string` | 否 | `VideoAspectRatio`（如 `"16:9"` 或 `"auto"`） | 宽高比 |
| `resolution` | `string` | 否 | — | 如 `"480p"`、`"720p"`、`"1080p"`、`"4k"` |
| `sound` | `boolean` | 否 | — | 是否生成音频 |
| `model` | `string` | 否 | `providerID/modelID(#variant)` | 仅用户显式指定时传递 |
| `path` | `string` | 否 | 默认 `<tmp>/videos/<sessionID>/<id>.mp4` | 保存路径 |

## 4. 输出 & 大小/截断限制

- 两者 `Output` 均为 `Schema.String` [E: packages/core/src/tool/plugin/image-generate.ts:93]、[E: packages/core/src/tool/plugin/video-generate.ts:86]，返回后台启动回执文本及 `metadata: { path, model: ref, jobID: id }`。
- 完成通知统一通过 `MediaModel.notice` 渲染为 `<background-result kind="image|video" id="..." state="...">` [E: packages/core/src/tool/plugin/media-model.ts:128]。
- **大小与超时限制**：
  - `generate_image`：输入 `MAX_INPUT_BYTES = 20 * 1024 * 1024`（20 MiB）[E: packages/core/src/tool/plugin/image-generate.ts:30]；仅允许 `INPUT_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"]` [E: packages/core/src/tool/plugin/image-generate.ts:38]；下载超时 `30s` [E: packages/core/src/tool/plugin/image-generate.ts:31]，生成超时 `30m` [E: packages/core/src/tool/plugin/image-generate.ts:32]。
  - `generate_video`：输入 `MAX_INPUT_BYTES = 100 * 1024 * 1024`（100 MiB）[E: packages/core/src/tool/plugin/video-generate.ts:26]；远端分块预读在途上限 `READ_IN_FLIGHT = 4 * 1024 * 1024`（4 MiB，适配 workerd 限制）[E: packages/core/src/tool/plugin/video-generate.ts:28]；输出从 `BlobStore` 流式拷贝写入。

## 5. 权限

两个工具都把需要用户确认的步骤全部前置到启动后台任务之前：

| 阶段 | `action` | `resources` | 说明 |
|---|---|---|---|
| 调用生成 | `"generate_image"` / `"generate_video"` [E: packages/core/src/tool/plugin/image-generate.ts:253]、[E: packages/core/src/tool/plugin/video-generate.ts:342] | `[ref]` | `metadata: { ...input, model: ref }`，`save: ["*"]` |
| 指定 `path` 写盘前 | `"external_directory"` + `"edit"` [E: packages/core/src/tool/plugin/image-generate.ts:263]、[E: packages/core/src/tool/plugin/video-generate.ts:352] | `[target, stemProbe/sibling]` | 提前覆盖可能替换的文件 |
| 读取本地输入素材 | `access.authorizeRead` | 素材路径 | — |
| 引用 `http(s)` 素材 URL | `"webfetch"` [E: packages/core/src/tool/plugin/image-generate.ts:136]、[E: packages/core/src/tool/plugin/video-generate.ts:266] | `[url]` | `save: Permission.site(url)`（视频虽由 provider 拉取仍校验 `webfetch`） |
| 后台写盘复查 | `"external_directory"` + `"edit"` [E: packages/core/src/tool/plugin/image-generate.ts:320]、[E: packages/core/src/tool/plugin/image-generate.ts:332]、[E: packages/core/src/tool/plugin/video-generate.ts:138]、[E: packages/core/src/tool/plugin/video-generate.ts:151] | 实际输出路径 | 图片后缀变更或第 2+ 个文件已存在时弹 `assert`，其余走 `assertNotDenied` |

## 6. `execute()` 走读

### 6.1 模型解析（`MediaModel.resolveModel`）[E: packages/core/src/tool/plugin/media-model.ts:25]

1. 未传 `model` 时优先取配置项默认模型（`configuredModel`）[E: packages/core/src/tool/plugin/media-model.ts:107]；不可用、缺 variant 或（图片编辑时）不支持输入图时，调用 `defaultModel` 选同 provider 最新模型或任意首个可用模型 [E: packages/core/src/tool/plugin/media-model.ts:99]（图片工具会通过 `fallbackNote: true` 在回执中说明回退原因）。
2. 显式传 `model` 时严格校验模型存在性、variant 可用性及图片输入能力。

### 6.2 `generate_image` 执行流

1. 解析模型 → 校验 `aspect` → 计算去掉扩展名的 `stem` → 执行生成/路径/素材权限检查。
2. 下载（30s 超时）或读取本地图片并调用 `Mime.detectMedia` 校验格式，编码为 base64。
3. 启动 `jobs.start({ id: "image_...", recovery: { kind: "image", ... }, background: true, run })` [E: packages/core/src/tool/plugin/image-generate.ts:379]，`run` 调用 `generate.image(...)`（30m 超时），根据探测到的真实 MIME 替换扩展名并按 `-1`/`-2` 编号写入；首张失败导致任务失败，后续张数失败会保留已保存部分。
4. `notifyWhenDone` 监听 `jobs.wait` 结束后投递 `sessions.synthetic` 并调用 `jobs.completeBackground`。

### 6.3 `generate_video` 执行流

1. 解析模型 → 校验 `aspect` → 确定 `duration`（仅在命中配置模型时套用配置默认值）→ 权限与素材校验（URL 保留原样交 provider；本地文件由 `readMediaBytes` 经 `Environment.readAhead` 以 4 MiB 在途窗口流式读入）。
2. 前台调用 `videos.start(...)` 提交任务（使参数或配额错误立即失败当前工具调用）[E: packages/core/src/tool/plugin/video-generate.ts:369]。
3. 调用导出的 `VideoGenerateTool.track` 启动后台 job 与恢复记录（含 `target.base`/`cwd`/`authorizedExternal`），任务完成后从 `BlobStore` 流式分块写入文件并投递通知 [E: packages/core/src/tool/plugin/video-generate.ts:105]。

## 7. 设计动机、边缘情况与陷阱

- **前台提交 vs 后台等待**：`generate_video` 在前台调用 `videos.start` 而不是全部塞进后台，这样无效请求会立即报错；而付费的长时间渲染等待放入后台 job。
- **真实格式覆盖扩展名**：`generate_image` 按产出字节嗅探真实格式替换扩展名，并在后台写盘时重新检查 `external_directory` deny 与是否覆盖不同已有文件，避免绕过权限。
- **视频 `default` 时长绑定模型**：`configuredDuration` 仅当选中模型就是配置里指定的那款时才应用默认 `duration`，防止回退模型或用户指定模型因不支持该时长被拒绝。
- **图片回执展示策略**：`generate_video` 在模型由用户显式传入时不再重复说明 `with <ref>`，未传时才注明自动选择的模型。

## Sources

- `packages/core/src/tool/plugin/image-generate.ts`
- `packages/core/src/tool/plugin/video-generate.ts`
- `packages/core/src/tool/plugin/media-model.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [多模态 AI 子系统](../../subsystems/model-layer/ai-multimodal.md)
- [模型目录 V2](../../subsystems/model-layer/model-catalog-v2.md)
- [后台任务执行](../../subsystems/execution/background.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [权限动作参考](../../reference/permission-actions.md)
- [工具目录](../../reference/tool-catalog.md)
