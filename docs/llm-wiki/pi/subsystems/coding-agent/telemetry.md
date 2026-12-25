---
id: subsys.coding-agent.telemetry
title: 遥测退役、客户端身份、诊断与实验性开关
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/experimental.ts
  - packages/coding-agent/src/core/timings.ts
  - packages/coding-agent/src/core/client-identity.ts
  - packages/coding-agent/src/core/crash-log.ts
  - packages/coding-agent/src/core/bug-report.ts
  - packages/coding-agent/src/core/bug-report-upload.ts
  - packages/coding-agent/src/core/diagnostics.ts
  - packages/coding-agent/src/core/settings-defaults.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/cli/startup-ui.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/modes/interactive/components/footer.ts
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/CHANGELOG.md
  - packages/telemetry/package.json
symbols:
  - areExperimentalFeaturesEnabled
  - printTimings
  - getClientIdentity
  - takeUnnotifiedCrash
  - BUG_REPORT_CUSTOM_ENTRY_TYPE
related:
  - ref.coding-agent.env-vars
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> **归因模块与安装遥测分两步退役**：`core/provider-attribution.ts` 已在 **v1.4.0** 移除并迁入 `pi-ai` 客户端身份；原 `core/telemetry.ts`、`/api/report-install` 安装/更新上报、`enableInstallTelemetry` 设置项以及 `PI_TELEMETRY` 环境变量已在 **v1.7.0** 移除；本节点现记录 `pi-coding-agent` 保留的客户端身份、实验性开关、启动耗时打点、本地崩溃日志、可选 Bug 报告与资源诊断类型。

## 能回答的问题

- 旧的安装遥测（`enableInstallTelemetry` / `PI_TELEMETRY` / `provider-attribution`）在哪个版本被删除？
- 请求身份标识现在如何注入到 provider 请求？
- `PI_EXPERIMENTAL=1` 当前 gate 了哪些 coding-agent UI 行为，与 `enableAnalytics` 是什么关系？
- `PI_TIMING=1` 如何收集并打印 startup timing？
- `crash-log.ts`、`bug-report.ts` 与 `diagnostics.ts` 各自负责什么本地记录或诊断？
- `@earendil-works/pi-telemetry` 与 `pi-coding-agent` 的边界在哪里？

## 安装遥测退役说明

- `core/provider-attribution.ts` 已在 **v1.4.0**（`adc5fa9f80`）移除，provider 归因 header 改由 `pi-ai` 的 `ClientIdentity` 提供（coding-agent 侧通过 `core/client-identity.ts` 接入）。[E: packages/coding-agent/CHANGELOG.md:669] [E: packages/coding-agent/CHANGELOG.md:689]
- `core/telemetry.ts`、安装/更新遥测上报（`/api/report-install`）、`enableInstallTelemetry` 设置项（及 `SettingsManager.getEnableInstallTelemetry()` / `setEnableInstallTelemetry()`）与 `PI_TELEMETRY` 环境变量已在 **v1.7.0**（`484da3a869`）移除；源码内不再存在 `reportInstallTelemetry` 或 `PI_TELEMETRY` 引用。[E: packages/coding-agent/CHANGELOG.md:233] [E: packages/coding-agent/CHANGELOG.md:243]

## 现存相关模块与职责边界

当前 `packages/coding-agent/src/core/` 中与实验性开关、身份归因、耗时和故障诊断相关的模块各自独立，不构成后台遥测管线：[I]

- `experimental.ts`：导出 `areExperimentalFeaturesEnabled()`，仅在 `process.env.PI_EXPERIMENTAL === "1"` 时返回 `true`。[E: packages/coding-agent/src/core/experimental.ts:1] [E: packages/coding-agent/src/core/experimental.ts:2]
- `timings.ts`：启动阶段本地耗时 profiling。模块加载时把 `PI_TIMING === "1"` 固定为 `ENABLED`，支持 `"main"` 与 `"extensions"` 两个 `TimingLabel`。[E: packages/coding-agent/src/core/timings.ts:6] [E: packages/coding-agent/src/core/timings.ts:12]
- `client-identity.ts`：取代已删除的归因模块，导出 `getClientIdentity()` 返回 `{ userAgent: "detailed", version: VERSION, client: "pi-coding-agent", attribution: PI_ATTRIBUTION }`，并导出公开的桌面 OAuth 客户端常量 `PI_GOOGLE_AI_ULTRA_CLIENT`。[E: packages/coding-agent/src/core/client-identity.ts:12] [E: packages/coding-agent/src/core/client-identity.ts:21] [E: packages/coding-agent/src/core/client-identity.ts:22]
- `crash-log.ts`：本地崩溃记录环形缓冲（`crashes.json`，上限 `MAX_CRASH_RECORDS = 5`、保留 `7` 天），记录 `uncaught_exception`、`fatal_error` 与 `terminal_lost`，供下次启动提示。[E: packages/coding-agent/src/core/crash-log.ts:7] [E: packages/coding-agent/src/core/crash-log.ts:11] [E: packages/coding-agent/src/core/crash-log.ts:19] [E: packages/coding-agent/src/core/crash-log.ts:20] [E: packages/coding-agent/src/core/crash-log.ts:22]
- `bug-report.ts` 与 `bug-report-upload.ts`：用户主动发起的 Bug 报告打包与脱敏（`redactUrl`、`redactJsonValue`、`collectBugReportMetadata`、`collectBugReportDiagnostics`、`bugReportFiles`、`writeBugReportArchive`、`BUG_REPORT_CUSTOM_ENTRY_TYPE = "pi.bug-report"`），以及通过 `uploadBugReport()` 向 `/v1/bug-reports` 发送 multipart 表单（可选 Radius Bearer token 或匿名）。[E: packages/coding-agent/src/core/bug-report.ts:17] [E: packages/coding-agent/src/core/bug-report.ts:27] [E: packages/coding-agent/src/core/bug-report.ts:51] [E: packages/coding-agent/src/core/bug-report.ts:154] [E: packages/coding-agent/src/core/bug-report.ts:183] [E: packages/coding-agent/src/core/bug-report-upload.ts:12] [E: packages/coding-agent/src/core/bug-report-upload.ts:20]
- `diagnostics.ts`：纯类型文件，只定义资源加载阶段的 `ResourceCollision` 与 `ResourceDiagnostic`，与远程上报无关。[E: packages/coding-agent/src/core/diagnostics.ts:1] [E: packages/coding-agent/src/core/diagnostics.ts:10]

## 控制流与开关

### 实验性开关与 `enableAnalytics`

`PI_EXPERIMENTAL` 当前 gate 两个交互式 UI 入口：首次运行向导 `shouldRunFirstTimeSetup()` 要求官方发行版、`areExperimentalFeaturesEnabled()` 为真、未设置自定义 agent dir 环境变量且 `settings.json` 不存在；interactive footer 在实验性特性开启时追加 `"xp"` 标记。[E: packages/coding-agent/src/cli/startup-ui.ts:151] [E: packages/coding-agent/src/cli/startup-ui.ts:161] [E: packages/coding-agent/src/cli/startup-ui.ts:164] [E: packages/coding-agent/src/cli/startup-ui.ts:167] [E: packages/coding-agent/src/modes/interactive/components/footer.ts:209] [E: packages/coding-agent/src/modes/interactive/components/footer.ts:210]

`enableAnalytics` 设置项默认 `false`，通过 `SettingsManager.getEnableAnalytics()` / `setEnableAnalytics()` 读写；文档明确说明当前仅由实验性首次运行向导使用。[E: packages/coding-agent/src/core/settings-defaults.ts:31] [E: packages/coding-agent/src/core/settings-manager.ts:1077] [E: packages/coding-agent/src/core/settings-manager.ts:1087] [E: packages/coding-agent/src/cli/startup-ui.ts:212] [E: packages/coding-agent/docs/settings.md:175]

### 请求身份注入

`createAgentSession()` 的 `buildRequestOptions()` 直接把 `identity: getClientIdentity()` 传入 `modelRuntime.streamSimple()` 的选项对象，取代了旧的 `mergeProviderAttributionHeaders()`；若扩展注册了 `before_provider_headers`，再由 `transformHeaders` 回调叠加修改。[E: packages/coding-agent/src/core/sdk.ts:331] [E: packages/coding-agent/src/core/sdk.ts:343] [E: packages/coding-agent/src/core/sdk.ts:344] [E: packages/coding-agent/src/core/sdk.ts:345]

### 启动耗时与崩溃提示

1. `main()` 在入口调用 `resetTimings()`，随后在 `parseArgs`、`runMigrations`、`firstTimeSetup`、`createSessionManager`、`createRuntime`、`createAgentSessionRuntime`、`readPipedStdin`、`prepareInitialMessage`、`initTheme`、`resolveModelScope`、`createAgentSession` 与 `interactiveMode.init` 步骤调用 `time()`，并在进入不同模式前调用 `printTimings()` 输出到 stderr（过滤负耗时）。[E: packages/coding-agent/src/main.ts:607] [E: packages/coding-agent/src/main.ts:688] [E: packages/coding-agent/src/main.ts:725] [E: packages/coding-agent/src/main.ts:734] [E: packages/coding-agent/src/main.ts:785] [E: packages/coding-agent/src/main.ts:974] [E: packages/coding-agent/src/main.ts:980] [E: packages/coding-agent/src/main.ts:999] [E: packages/coding-agent/src/main.ts:1002] [E: packages/coding-agent/src/main.ts:1004] [E: packages/coding-agent/src/main.ts:1011] [E: packages/coding-agent/src/main.ts:1021] [E: packages/coding-agent/src/main.ts:1045] [E: packages/coding-agent/src/main.ts:1066] [E: packages/coding-agent/src/main.ts:1073] [E: packages/coding-agent/src/main.ts:1083] [E: packages/coding-agent/src/main.ts:1086] [E: packages/coding-agent/src/core/timings.ts:35] [E: packages/coding-agent/src/core/timings.ts:37]
2. 扩展加载使用 `"extensions"` 命名空间：`resource-loader.ts` 重置该命名空间，`extensions/loader.ts` 分别记录模块 import 与 factory 执行耗时。[E: packages/coding-agent/src/core/resource-loader.ts:556] [E: packages/coding-agent/src/core/extensions/loader.ts:690] [E: packages/coding-agent/src/core/extensions/loader.ts:705]
3. `InteractiveMode.run()` 通过 `takeUnnotifiedCrash()` 读取最近未提示的崩溃记录，并按 `terminal_lost` 或其他崩溃类型向用户输出警告。[E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1383] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1387]

## Gotcha

- `PI_TIMING` 在模块加载时求值一次为常量 `ENABLED`；运行中修改环境变量不会动态开启或关闭打点。[E: packages/coding-agent/src/core/timings.ts:6] [I]
- `PI_EXPERIMENTAL` 严格比较 `"1"`，不像旧 `PI_TELEMETRY` 那样接受 `"true"` / `"yes"`。[E: packages/coding-agent/src/core/experimental.ts:2]
- `enableAnalytics` 默认值为 `false`（opt-in），与已移除的 `enableInstallTelemetry` 默认 `true`（opt-out）相反。[E: packages/coding-agent/src/core/settings-defaults.ts:31] [E: packages/coding-agent/CHANGELOG.md:243]
- `crash-log.ts` 的 `terminal_lost` 表示终端断开导致退出，不是 Pi bug，但仍会写入 `crashes.json` 以便下次启动提示使用 `/resume`。[E: packages/coding-agent/src/core/crash-log.ts:11] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1387]

## 跨包边界

vendor-neutral 的 telemetry 契约与类型化 schema 工具在独立包 `@earendil-works/pi-telemetry`（`packages/telemetry/`，导出 `.`、`./render`、`./testing`）；`pi-coding-agent` 在运行时不再保留旧的安装遥测发送逻辑，而是将请求身份契约 `ClientIdentity` 与 `PI_ATTRIBUTION` 交由 `@earendil-works/pi-ai` 定义并经 `core/client-identity.ts` 传入。[E: packages/telemetry/package.json:2] [E: packages/telemetry/package.json:8] [E: packages/coding-agent/src/core/client-identity.ts:1] [E: packages/coding-agent/src/core/sdk.ts:343]

[ref.coding-agent.env-vars](../../reference/env-vars.md) 是环境变量目录，汇总 `PI_EXPERIMENTAL`、`PI_TIMING`、`PI_OFFLINE` 等运行时开关。

## Sources

- packages/coding-agent/src/core/experimental.ts
- packages/coding-agent/src/core/timings.ts
- packages/coding-agent/src/core/client-identity.ts
- packages/coding-agent/src/core/crash-log.ts
- packages/coding-agent/src/core/bug-report.ts
- packages/coding-agent/src/core/bug-report-upload.ts
- packages/coding-agent/src/core/diagnostics.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/resource-loader.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/cli/startup-ui.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/modes/interactive/components/footer.ts
- packages/coding-agent/docs/settings.md
- packages/coding-agent/CHANGELOG.md
- packages/telemetry/package.json

## 相关

- [ref.coding-agent.env-vars](../../reference/env-vars.md): environment variable catalog for `PI_*` runtime/config flags and provider credential variables.
