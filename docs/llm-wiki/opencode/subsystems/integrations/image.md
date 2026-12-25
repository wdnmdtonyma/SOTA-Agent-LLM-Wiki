---
id: integrations.image
title: Image 归一化、PDF 加密探测与 MIME 检测
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/image.ts
  - packages/core/src/image/photon.ts
  - packages/core/src/image/photon-normalize.ts
  - packages/core/src/image/photon-worker.ts
  - packages/core/src/image/photon-wasm.bun.ts
  - packages/core/src/image/photon-wasm.node.ts
  - packages/core/src/image/photon-wasm.workerd.ts
  - packages/core/src/pdf.ts
  - packages/core/src/mime.ts
  - packages/cli/src/photon-worker.ts
symbols:
  - Image
  - Photon
  - PhotonNormalize
  - Pdf
  - Mime
  - ResizerUnavailableError
  - DecodeError
  - SizeError
  - WorkerUnavailableError
related:
  - tool.read
  - model-layer.ai-multimodal
  - execution.file-access-mutation
  - subsys.tools.output-bounding
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的媒体预处理由三部分组成：`Image`（`@opencode/Image`）负责图片尺寸/体积归一化（默认在隔离的 `worker_threads` Photon WASM 线程运行，并支持宿主机注入 `Resizer`），`Pdf.needsPassword()` 探测 PDF 是否需要打开密码，`Mime` 提供基于魔数、base64 前缀与 UTF-8 启发式的统一媒体类型识别。

## 能回答的问题

- `Image.Service` 的默认尺寸与字节上限是多少，宿主机自定义 `Resizer` 与内置 Photon WASM 两条路径如何分流？
- 为什么 Photon WASM 默认跑在独立 `worker_threads` 里，空闲 10 秒后终止以及失败立即销毁的动机是什么？
- `PhotonNormalize.normalize()` 如何决定 PNG 直通、透明像素检测、Lanczos3 降采样与 PNG/JPEG 编码优先级？
- `#photon-wasm` 条件导出在 Bun、Node 与 workerd 三种运行时的解析结果有何不同？
- `Pdf.needsPassword()` 如何区分“仅限制权限（空打开密码）”和真正加密需要密码的 PDF？
- `Mime.detect()` / `Mime.detectMedia()` 覆盖哪些魔数以及如何复用模型层容器探测器？

## 职责边界

- **`Image.Service`**（Location 级节点，可通过 `Image.configured(resizer)` 注入宿主缩放器）[E: packages/core/src/image.ts:188-190]：维护可变换的 `Limits`，暴露 `normalize(resource, content)` [E: packages/core/src/image.ts:74-81]。
- **`image/photon*.ts` 与 `packages/cli/src/photon-worker.ts`**：进程级单例 worker 封装（共享给所有 `Location`）[E: packages/core/src/image/photon.ts:156]、纯数据缩放核心 `PhotonNormalize`、线程入口 `photon-worker.ts` 及 Bun/Node/workerd 三个 WASM 路径适配器。
- **`Pdf`**（`packages/core/src/pdf.ts`）：无状态纯函数 `needsPassword(bytes)`，支持标准加密 Handler（R2–R6）与非 `/Standard` 公钥加密检测 [E: packages/core/src/pdf.ts:12-47]。
- **`Mime`**（`packages/core/src/mime.ts`）：无状态工具模块，提供 `detect`、`detectMedia`、`detectMediaFromBase64`、`isValidBase64`、`essence`、`isTextual` 与 `audioVideo` 白名单 [E: packages/core/src/mime.ts:5-89]。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/image.ts` | Location 服务、配置项、宿主 `Resizer` 路径与错误类 | `Service`, `configured`, `node`, `Limits`, `Resizer`, `ResizerUnavailableError`, `DecodeError`, `SizeError` |
| `packages/core/src/image/photon.ts` | 进程级单并发 `worker_threads` 管理与主线程降级 | `Photon.make`, `Photon.makeWith`, `spawnWorker`, `WorkerUnavailableError` |
| `packages/core/src/image/photon-normalize.ts` | WASM 加载、透明检测、缩放序列与编码策略 | `PhotonNormalize.available`, `PhotonNormalize.load`, `PhotonNormalize.normalize` |
| `packages/core/src/image/photon-worker.ts` | Worker 线程消息循环 | `Request`, `Reply` |
| `packages/core/src/image/photon-wasm.{bun,node,workerd}.ts` | `#photon-wasm` 运行时路径适配器 | 默认导出 wasm 路径字符串（workerd 为 `""`） |
| `packages/cli/src/photon-worker.ts` | CLI 可执行文件第二编译入口 | re-export `core/src/image/photon-worker` |
| `packages/core/src/pdf.ts` | PDF `/Encrypt` 解析与空密码验证 | `Pdf.needsPassword` |
| `packages/core/src/mime.ts` | 魔数、base64 与文本检测 | `Mime.detect`, `detectMedia`, `detectMediaFromBase64`, `isValidBase64`, `essence`, `isTextual`, `audioVideo` |

## 数据模型

- **默认限制 `Limits`**：`autoResize: true`、`maxWidth: 2_000`、`maxHeight: 2_000`、`maxBase64Bytes: 5 * 1024 * 1024`（5 MiB base64 长度）[E: packages/core/src/image.ts:89-93]。
- **宿主 `Resizer` 允许输出 MIME**：`image/png`、`image/jpeg`、`image/gif`、`image/webp` [E: packages/core/src/image.ts:113]。
- **错误类型**：`ResizerUnavailableError`（无缩放器/WASM 不可用/宿主回调失败且原图未超限）、`DecodeError`（base64 非法/空或 Photon 解码失败）、`SizeError`（禁用自动缩放或缩放后仍超出尺寸/字节限制）[E: packages/core/src/image.ts:9-34]。
- **归一化常量**（`photon-normalize.ts`）：`PNG_PASSTHROUGH_MAX_BASE64_BYTES = 384 * 1024`、`SMALL_PNG_MAX_PIXELS = 256 * 256`、`JPEG_QUALITIES = [80, 70, 55, 40]` [E: packages/core/src/image/photon-normalize.ts:35-37]。

## 控制流

### 1. `Image.normalize` 分流

1. 若注入了宿主 `resizer`（如无 WASM 的 `workerd`）[E: packages/core/src/image.ts:124]：`autoResize === false` 时直接比对 `maxBase64Bytes`；否则解码 base64 并调用 `resizer({ bytes, mime, limits })`。异常、返回空字节或非白名单 MIME 时记录 warning 并通过 `fallbackError()` 决定报 `SizeError`（原图超限）或 `ResizerUnavailableError`（未超限允许优雅回退）[E: packages/core/src/image.ts:116-163]。
2. 未注入宿主 `resizer` 时，`Effect.cached` 惰性动态加载 `./image/photon.js` 并调用 `adapter.make` [E: packages/core/src/image.ts:169-174]。

### 2. Photon Worker 生命周期与降级

1. 若 `!PhotonNormalize.available`（`#photon-wasm` 为 `""`），立即返回 `ResizerUnavailableError`，避免触碰未定义的 `import.meta.url` [E: packages/core/src/image/photon.ts:128] [E: packages/core/src/image/photon-normalize.ts:41]。
2. `makeWith()` 用 `Semaphore.makeUnsafe(1)` 严格串行化请求，确保同一时刻只有一个请求在 worker 中运行，不会有队列被 panic 连带拖垮或陈旧回复串包 [E: packages/core/src/image/photon.ts:72-73] [E: packages/core/src/image/photon.ts:113]。
3. `spawnWorker()` 创建 `new Worker(new URL("./photon-worker.js", import.meta.url))` 并等待 `Ready` 消息；若 worker 启动失败或抛出 `WorkerUnavailableError`，永久将 `useWorker = false` 并记录 warning，后续改用主线程 `inProcess()` [E: packages/core/src/image/photon.ts:22-43] [E: packages/core/src/image/photon.ts:128-136]。
4. Worker 运行时仅在请求挂起期间 `worker.ref()`，其余时间 `unref()`；请求失败或被中断立即 `discard(worker)`（防止 WASM heap 被 panic 污染）；成功则重设 `WORKER_IDLE_MILLIS = 10_000` 定时器，空闲 10 秒后终止以将数百 MB 的 WASM 堆内存归还操作系统 [E: packages/core/src/image/photon.ts:12] [E: packages/core/src/image/photon.ts:57-66] [E: packages/core/src/image/photon.ts:97-108]。
5. 三种 `#photon-wasm` 变体：Bun 通过 `with { type: "file" }` 内嵌 `.wasm` [E: packages/core/src/image/photon-wasm.bun.ts:2-4]；Node 优先读 `OPENCODE_PHOTON_WASM_PATH` 或 `createRequire.resolve` [E: packages/core/src/image/photon-wasm.node.ts:3-4]；workerd 导出空串 `""` [E: packages/core/src/image/photon-wasm.workerd.ts:4]。CLI 编译时把 `packages/cli/src/photon-worker.ts` 作为第二入口放到 `./photon-worker.js` [E: packages/cli/src/photon-worker.ts:3]。

### 3. `PhotonNormalize.normalize` 缩放与编码

1. 解码后判断是否满足 `fits`（宽高 ≤ 上限且 base64 长度 ≤ 上限）。若满足且非 PNG、或关闭 `autoResize`、或属于小 PNG（≤ 384 KiB base64 或 ≤ 256×256 像素），返回 `{ _tag: "Unchanged" }` 以跳过 `postMessage` 拷贝 [E: packages/core/src/image/photon-normalize.ts:21] [E: packages/core/src/image/photon-normalize.ts:90-91]。
2. 对已满足尺寸但超过阈值的大 PNG：按最多 64×64 采样网格检查 alpha `< 250` 像素占比是否 `> 5%`；不透明时试编 `JPEG(80)`，仅当体积更小时替换，否则保持原图 [E: packages/core/src/image/photon-normalize.ts:54-65] [E: packages/core/src/image/photon-normalize.ts:93-109]。
3. 超限图像按等比缩放至边界内作为起点，再生成最多 32 个逐级 ×0.75 的候选尺寸序列；每档尺寸使用 `Lanczos3` 缩放。透明图或小像素图（≤ 256×256）优先试 `[PNG, JPEG(80,70,55,40)]`，其余优先试 `[JPEG(80,70,55,40), PNG]`，首个满足 `maxBase64Bytes` 的结果立即返回，并在 `finally` 中 `free()` WASM 对象 [E: packages/core/src/image/photon-normalize.ts:111-154]。

### 4. `Pdf.needsPassword`

1. 无 `/Encrypt` 字节串直接返回 `false` [E: packages/core/src/pdf.ts:14]。
2. 以 `latin1` 解析最新 trailer 的 `/Encrypt` 字典（支持内联字典或间接引用 `ref gen obj`）；解析失败假设可打开并返回 `false` [E: packages/core/src/pdf.ts:16-17] [E: packages/core/src/pdf.ts:104-115]。
3. `/Filter` 非 `/Standard`（如公钥加密）直接返回 `true` [E: packages/core/src/pdf.ts:19-20]。
4. `R >= 5`（AES-256）：用 `hardened()`（R5 为 SHA-256，R6 实现 ISO 32000-2 算法 2.B 至少 64 轮迭代）对空密码与 `U[32..40]` 哈希并比对 `U[0..32]` [E: packages/core/src/pdf.ts:25] [E: packages/core/src/pdf.ts:69-88]。
5. `R <= 4`：按 ISO 32000-1 算法 2（MD5 + 50 轮迭代）推导空密码 file key，再以 RC4 校验 `U`（R2 全 32 字节，R3/R4 前 16 字节）[E: packages/core/src/pdf.ts:26-45]。

### 5. `Mime` 检测

1. `detectMedia(bytes)` 按魔数识别 PNG、JPEG、GIF87a/89a、BMP（校 DIB 头长度与像素偏移）、`%PDF-`、WebP；随后委托 `@opencode/ai/effect` 的 `Media.detectMediaType(bytes)` 识别音视频与 AVIF/HEIC，与模型层保持一致；最后允许前 1024 字节文本前导后跟二进制 `%PDF-` 标记的 PDF [E: packages/core/src/mime.ts:9-30]。
2. `detect(bytes)` 在 `detectMedia` 未命中时按 `isText()`（非空无 `\0`、严格 UTF-8 解码、控制字符 ≤ 30%）返回 `text/plain` 或 `application/octet-stream` [E: packages/core/src/mime.ts:5-6] [E: packages/core/src/mime.ts:96-105]。
3. `detectMediaFromBase64()` 仅采样头部最多 64 个 base64 字符（前 48 字节）做魔数检测，避免解码整张大图 [E: packages/core/src/mime.ts:51-54]。
4. `audioVideo` 集合限定为 Gemini 支持的 15 种音视频 MIME（避免存入 provider 拒绝的附件导致后续每轮请求失败）[E: packages/core/src/mime.ts:60-74]。

## 设计动机与权衡

- **Worker 隔离 + 10 秒空闲回收**：Photon WASM 堆在解码大图后会膨胀到数百 MB 且难以主动收缩，放入独立线程并在空闲后 `terminate()` 是向 OS 真正归还内存的最可靠手段 [E: packages/core/src/image/photon.ts:12]。
- **失败优雅回退**：`ResizerUnavailableError` 是带类型错误，调用方在原图未超限时可跳过缩放而不让瞬时环境故障打断整个 prompt [E: packages/core/src/image.ts:68]。
- **不引入重型 PDF 库**：仅用 ~228 行零依赖代码判定空打开密码，避免把整套 PDF 解析器塞进核心包。

## Gotchas

- `photon-worker.ts` 故意不捕获 resize 期异常（WASM panic），让 worker 直接崩溃退出以免在已损坏的堆上服务后续请求 [E: packages/core/src/image/photon-worker.ts:12]。
- `Image.Service` 的宿主 `Resizer` 路径校验的是估算 base64 长度 `Math.ceil(bytes.length / 3) * 4`，而 `PhotonNormalize` 使用 `Buffer.byteLength(content.content, "utf-8")` [E: packages/core/src/image.ts:159] [E: packages/core/src/image/photon-normalize.ts:79]。
- `Mime.detectMedia()` 不主动识别 SVG 等纯文本图像；文本检测中 `isText()` 使用 `{ stream: true }` 对采样字节尾部的多字节 UTF-8 截断保持宽容 [E: packages/core/src/mime.ts:100]。

## Sources

- `packages/core/src/image.ts`
- `packages/core/src/image/photon.ts`
- `packages/core/src/image/photon-normalize.ts`
- `packages/core/src/image/photon-worker.ts`
- `packages/core/src/image/photon-wasm.bun.ts`
- `packages/core/src/image/photon-wasm.node.ts`
- `packages/core/src/image/photon-wasm.workerd.ts`
- `packages/core/src/pdf.ts`
- `packages/core/src/mime.ts`
- `packages/cli/src/photon-worker.ts`

## 相关

- [Read 工具](../../surface/tools/read.md)
- [AI Multimodal](../model-layer/ai-multimodal.md)
- [File Access & Mutation](../execution/file-access-mutation.md)
- [Tool Output Bounding](../tools/output-bounding.md)
