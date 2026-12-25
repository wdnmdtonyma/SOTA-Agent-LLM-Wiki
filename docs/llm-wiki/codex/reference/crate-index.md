---
id: ref.crate-index
title: codex-rs crate workspace 索引
kind: reference
tier: T3
source: [codex-rs/Cargo.toml]
symbols: [workspace.members, workspace.package, workspace.dependencies]
related: [spine.overview, ref.key-types, ref.feature-flags, ref.env-vars]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `codex-rs/Cargo.toml` 定义 Rust workspace：当前 `members` 数组含 **177** 个 workspace member path（第 3–179 行），resolver 为 `"2"`，并集中声明 workspace package version / edition / license 与 `[workspace.dependencies]`。[E: codex-rs/Cargo.toml:1][E: codex-rs/Cargo.toml:2][E: codex-rs/Cargo.toml:181]

## 能回答的问题

- 当前 `codex-rs` workspace 中有哪些 member paths?
- 某个 workspace member 在 `codex-rs/Cargo.toml` 的哪一行登记?
- workspace member count 当前是多少?
- workspace resolver、package version、edition、license 在哪里定义?
- `[workspace.dependencies]` 从哪里开始?

## Workspace 元数据

| Symbol | 当前值 | 说明 | 定义处 |
|---|---|---|---|
| `[workspace].members` | 177 entries | `members` 从第 2 行开始，member entries 覆盖第 3–179 行。 | [E: codex-rs/Cargo.toml:2][E: codex-rs/Cargo.toml:179] |
| `[workspace].resolver` | `"2"` | Cargo resolver setting for the workspace. | [E: codex-rs/Cargo.toml:181] |
| `[workspace.package].version` | `"0.0.0"` | Shared workspace package version. | [E: codex-rs/Cargo.toml:184] |
| `[workspace.package].edition` | `"2024"` | Shared workspace package edition. | [E: codex-rs/Cargo.toml:189] |
| `[workspace.package].license` | `"Apache-2.0"` | Shared workspace package license. | [E: codex-rs/Cargo.toml:190] |
| `[workspace.dependencies]` | starts at line 192 | Workspace dependency table。 | [E: codex-rs/Cargo.toml:192] |

相对 `1cc7e23612` 的 153 条，当前为 **177** 条。新增 31 条：`agent-message-board-host`、`cloud-client`、`app-server-remote-client`、`plugin-host`、`direct-tool-timing`、`http-headers-helper`、`environment-id`、`exec-server-cli`、`execpolicy-rules`、`ext/multi-env-copy-file`、`ext/guardian-v3`、`message-board`、`message-board-mcp`、`network-policy-types`、`protocol/tests/support`、`runtime-agent-instance`、`turn-milestones`、`user-input`、`tool-call-id`、`windows-sandbox-rs/tests/support`、`utils/cached-str`、`utils/critical-path`、`utils/head-tail-buffer`、`utils/json-equality`、`utils/process`、`utils/model-facing-id`、`statsig`、`thread-context-ids`、`thread-context-ids/tests/support`、`plugin-archive-verification`、`plugin-materialization`。[E: codex-rs/Cargo.toml:7][E: codex-rs/Cargo.toml:11][E: codex-rs/Cargo.toml:21][E: codex-rs/Cargo.toml:35][E: codex-rs/Cargo.toml:51][E: codex-rs/Cargo.toml:56][E: codex-rs/Cargo.toml:58][E: codex-rs/Cargo.toml:63][E: codex-rs/Cargo.toml:66][E: codex-rs/Cargo.toml:70][E: codex-rs/Cargo.toml:75][E: codex-rs/Cargo.toml:95][E: codex-rs/Cargo.toml:96][E: codex-rs/Cargo.toml:100][E: codex-rs/Cargo.toml:107][E: codex-rs/Cargo.toml:113][E: codex-rs/Cargo.toml:120][E: codex-rs/Cargo.toml:121][E: codex-rs/Cargo.toml:123][E: codex-rs/Cargo.toml:128][E: codex-rs/Cargo.toml:138][E: codex-rs/Cargo.toml:139][E: codex-rs/Cargo.toml:141][E: codex-rs/Cargo.toml:143][E: codex-rs/Cargo.toml:146][E: codex-rs/Cargo.toml:154][E: codex-rs/Cargo.toml:167][E: codex-rs/Cargo.toml:171][E: codex-rs/Cargo.toml:172][E: codex-rs/Cargo.toml:177][E: codex-rs/Cargo.toml:178]

移除的 member 包括 `cloud-tasks`、`cloud-tasks-client`、`cloud-tasks-mock-client`、`shell-escalation`、`stdio-to-uds`、`ext/agent`、`utils/readiness`。[I]

`mcp-server` crate 不在 workspace。MCP client crates `codex-mcp` 与 `rmcp-client` 是 members。[E: codex-rs/Cargo.toml:91][E: codex-rs/Cargo.toml:111]

`exec-server/tests/support` 是独立 workspace member。[E: codex-rs/Cargo.toml:64]

`ext/` crate **17**：`ext/agent-message-board`、`ext/connectors`、`ext/extension-api`、`ext/multi-env-copy-file`、`ext/goal`、`ext/git-attribution`、`ext/guardian-reviewer`、`ext/guardian-v2`、`ext/guardian-v3`、`ext/history-notes`、`ext/image-generation`、`ext/items`、`ext/memories`、`ext/mcp`、`ext/queue`、`ext/skills`、`ext/web-search`。[E: codex-rs/Cargo.toml:67][E: codex-rs/Cargo.toml:68][E: codex-rs/Cargo.toml:69][E: codex-rs/Cargo.toml:70][E: codex-rs/Cargo.toml:71][E: codex-rs/Cargo.toml:72][E: codex-rs/Cargo.toml:73][E: codex-rs/Cargo.toml:74][E: codex-rs/Cargo.toml:75][E: codex-rs/Cargo.toml:76][E: codex-rs/Cargo.toml:77][E: codex-rs/Cargo.toml:78][E: codex-rs/Cargo.toml:79][E: codex-rs/Cargo.toml:80][E: codex-rs/Cargo.toml:81][E: codex-rs/Cargo.toml:82][E: codex-rs/Cargo.toml:83]

WebSocket 入站鉴权 crate 是 `websocket-auth`。[E: codex-rs/Cargo.toml:126] `PluginId` 定义在 `core-plugin-common`。[E: codex-rs/core-plugin-common/src/plugin_id.rs:10]

## Workspace members 全量表

| # | Member path | Entry type | 定义处 |
|---:|---|---|---|
| 1 | `aws-auth` | Workspace member entry | [E: codex-rs/Cargo.toml:3] |
| 2 | `analytics` | Workspace member entry | [E: codex-rs/Cargo.toml:4] |
| 3 | `agent-graph-store` | Workspace member entry | [E: codex-rs/Cargo.toml:5] |
| 4 | `agent-message-board-client` | Workspace member entry | [E: codex-rs/Cargo.toml:6] |
| 5 | `agent-message-board-host` | Workspace member entry | [E: codex-rs/Cargo.toml:7] |
| 6 | `agent-identity` | Workspace member entry | [E: codex-rs/Cargo.toml:8] |
| 7 | `agent-roles` | Workspace member entry | [E: codex-rs/Cargo.toml:9] |
| 8 | `backend-client` | Workspace member entry | [E: codex-rs/Cargo.toml:10] |
| 9 | `cloud-client` | Workspace member entry | [E: codex-rs/Cargo.toml:11] |
| 10 | `bwrap` | Workspace member entry | [E: codex-rs/Cargo.toml:12] |
| 11 | `build-info` | Workspace member entry | [E: codex-rs/Cargo.toml:13] |
| 12 | `ansi-escape` | Workspace member entry | [E: codex-rs/Cargo.toml:14] |
| 13 | `attachment-store` | Workspace member entry | [E: codex-rs/Cargo.toml:15] |
| 14 | `async-utils` | Workspace member entry | [E: codex-rs/Cargo.toml:16] |
| 15 | `app-server` | Workspace member entry | [E: codex-rs/Cargo.toml:17] |
| 16 | `app-server-transport` | Workspace member entry | [E: codex-rs/Cargo.toml:18] |
| 17 | `app-server-daemon` | Workspace member entry | [E: codex-rs/Cargo.toml:19] |
| 18 | `app-server-client` | Workspace member entry | [E: codex-rs/Cargo.toml:20] |
| 19 | `app-server-remote-client` | Workspace member entry | [E: codex-rs/Cargo.toml:21] |
| 20 | `app-server-protocol` | Workspace member entry | [E: codex-rs/Cargo.toml:22] |
| 21 | `app-server-protocol-noop-macros` | Workspace member entry | [E: codex-rs/Cargo.toml:23] |
| 22 | `app-server-test-client` | Workspace member entry | [E: codex-rs/Cargo.toml:24] |
| 23 | `apply-patch` | Workspace member entry | [E: codex-rs/Cargo.toml:25] |
| 24 | `arg0` | Workspace member entry | [E: codex-rs/Cargo.toml:26] |
| 25 | `feedback` | Workspace member entry | [E: codex-rs/Cargo.toml:27] |
| 26 | `features` | Workspace member entry | [E: codex-rs/Cargo.toml:28] |
| 27 | `install-context` | Workspace member entry | [E: codex-rs/Cargo.toml:29] |
| 28 | `codex-backend-openapi-models` | Workspace member entry | [E: codex-rs/Cargo.toml:30] |
| 29 | `code-mode` | Workspace member entry | [E: codex-rs/Cargo.toml:31] |
| 30 | `code-mode-host` | Workspace member entry | [E: codex-rs/Cargo.toml:32] |
| 31 | `code-mode-protocol` | Workspace member entry | [E: codex-rs/Cargo.toml:33] |
| 32 | `code-mode-runtime` | Workspace member entry | [E: codex-rs/Cargo.toml:34] |
| 33 | `plugin-host` | Workspace member entry | [E: codex-rs/Cargo.toml:35] |
| 34 | `codex-home` | Workspace member entry | [E: codex-rs/Cargo.toml:36] |
| 35 | `cloud-config` | Workspace member entry | [E: codex-rs/Cargo.toml:37] |
| 36 | `cli` | Workspace member entry | [E: codex-rs/Cargo.toml:38] |
| 37 | `collaboration-mode-templates` | Workspace member entry | [E: codex-rs/Cargo.toml:39] |
| 38 | `connectors` | Workspace member entry | [E: codex-rs/Cargo.toml:40] |
| 39 | `config` | Workspace member entry | [E: codex-rs/Cargo.toml:41] |
| 40 | `config-schema` | Workspace member entry | [E: codex-rs/Cargo.toml:42] |
| 41 | `context-fragments` | Workspace member entry | [E: codex-rs/Cargo.toml:43] |
| 42 | `shell-command` | Workspace member entry | [E: codex-rs/Cargo.toml:44] |
| 43 | `skills` | Workspace member entry | [E: codex-rs/Cargo.toml:45] |
| 44 | `core` | Workspace member entry | [E: codex-rs/Cargo.toml:46] |
| 45 | `core-api` | Workspace member entry | [E: codex-rs/Cargo.toml:47] |
| 46 | `core-plugin-common` | Workspace member entry | [E: codex-rs/Cargo.toml:48] |
| 47 | `core-plugins` | Workspace member entry | [E: codex-rs/Cargo.toml:49] |
| 48 | `diagnostics` | Workspace member entry | [E: codex-rs/Cargo.toml:50] |
| 49 | `direct-tool-timing` | Workspace member entry | [E: codex-rs/Cargo.toml:51] |
| 50 | `guardian-context` | Workspace member entry | [E: codex-rs/Cargo.toml:52] |
| 51 | `hooks` | Workspace member entry | [E: codex-rs/Cargo.toml:53] |
| 52 | `history` | Workspace member entry | [E: codex-rs/Cargo.toml:54] |
| 53 | `http-client` | Workspace member entry | [E: codex-rs/Cargo.toml:55] |
| 54 | `http-headers-helper` | Workspace member entry | [E: codex-rs/Cargo.toml:56] |
| 55 | `secrets` | Workspace member entry | [E: codex-rs/Cargo.toml:57] |
| 56 | `environment-id` | Workspace member entry | [E: codex-rs/Cargo.toml:58] |
| 57 | `exec` | Workspace member entry | [E: codex-rs/Cargo.toml:59] |
| 58 | `file-system` | Workspace member entry | [E: codex-rs/Cargo.toml:60] |
| 59 | `exec-server-protocol` | Workspace member entry | [E: codex-rs/Cargo.toml:61] |
| 60 | `exec-server` | Workspace member entry | [E: codex-rs/Cargo.toml:62] |
| 61 | `exec-server-cli` | Workspace member entry | [E: codex-rs/Cargo.toml:63] |
| 62 | `exec-server/tests/support` | Workspace member entry | [E: codex-rs/Cargo.toml:64] |
| 63 | `execpolicy` | Workspace member entry | [E: codex-rs/Cargo.toml:65] |
| 64 | `execpolicy-rules` | Workspace member entry | [E: codex-rs/Cargo.toml:66] |
| 65 | `ext/agent-message-board` | Workspace member entry | [E: codex-rs/Cargo.toml:67] |
| 66 | `ext/connectors` | Workspace member entry | [E: codex-rs/Cargo.toml:68] |
| 67 | `ext/extension-api` | Workspace member entry | [E: codex-rs/Cargo.toml:69] |
| 68 | `ext/multi-env-copy-file` | Workspace member entry | [E: codex-rs/Cargo.toml:70] |
| 69 | `ext/goal` | Workspace member entry | [E: codex-rs/Cargo.toml:71] |
| 70 | `ext/git-attribution` | Workspace member entry | [E: codex-rs/Cargo.toml:72] |
| 71 | `ext/guardian-reviewer` | Workspace member entry | [E: codex-rs/Cargo.toml:73] |
| 72 | `ext/guardian-v2` | Workspace member entry | [E: codex-rs/Cargo.toml:74] |
| 73 | `ext/guardian-v3` | Workspace member entry | [E: codex-rs/Cargo.toml:75] |
| 74 | `ext/history-notes` | Workspace member entry | [E: codex-rs/Cargo.toml:76] |
| 75 | `ext/image-generation` | Workspace member entry | [E: codex-rs/Cargo.toml:77] |
| 76 | `ext/items` | Workspace member entry | [E: codex-rs/Cargo.toml:78] |
| 77 | `ext/memories` | Workspace member entry | [E: codex-rs/Cargo.toml:79] |
| 78 | `ext/mcp` | Workspace member entry | [E: codex-rs/Cargo.toml:80] |
| 79 | `ext/queue` | Workspace member entry | [E: codex-rs/Cargo.toml:81] |
| 80 | `ext/skills` | Workspace member entry | [E: codex-rs/Cargo.toml:82] |
| 81 | `ext/web-search` | Workspace member entry | [E: codex-rs/Cargo.toml:83] |
| 82 | `external-agent-migration` | Workspace member entry | [E: codex-rs/Cargo.toml:84] |
| 83 | `keyring-store` | Workspace member entry | [E: codex-rs/Cargo.toml:85] |
| 84 | `file-search` | Workspace member entry | [E: codex-rs/Cargo.toml:86] |
| 85 | `file-watcher` | Workspace member entry | [E: codex-rs/Cargo.toml:87] |
| 86 | `linux-sandbox` | Workspace member entry | [E: codex-rs/Cargo.toml:88] |
| 87 | `lmstudio` | Workspace member entry | [E: codex-rs/Cargo.toml:89] |
| 88 | `login` | Workspace member entry | [E: codex-rs/Cargo.toml:90] |
| 89 | `codex-mcp` | Workspace member entry | [E: codex-rs/Cargo.toml:91] |
| 90 | `memories/read` | Workspace member entry | [E: codex-rs/Cargo.toml:92] |
| 91 | `memories/write` | Workspace member entry | [E: codex-rs/Cargo.toml:93] |
| 92 | `mermaid` | Workspace member entry | [E: codex-rs/Cargo.toml:94] |
| 93 | `message-board` | Workspace member entry | [E: codex-rs/Cargo.toml:95] |
| 94 | `message-board-mcp` | Workspace member entry | [E: codex-rs/Cargo.toml:96] |
| 95 | `model-provider-info` | Workspace member entry | [E: codex-rs/Cargo.toml:97] |
| 96 | `mxc-sandbox` | Workspace member entry | [E: codex-rs/Cargo.toml:98] |
| 97 | `models-manager` | Workspace member entry | [E: codex-rs/Cargo.toml:99] |
| 98 | `network-policy-types` | Workspace member entry | [E: codex-rs/Cargo.toml:100] |
| 99 | `network-proxy` | Workspace member entry | [E: codex-rs/Cargo.toml:101] |
| 100 | `ollama` | Workspace member entry | [E: codex-rs/Cargo.toml:102] |
| 101 | `process-hardening` | Workspace member entry | [E: codex-rs/Cargo.toml:103] |
| 102 | `realtime-webrtc` | Workspace member entry | [E: codex-rs/Cargo.toml:104] |
| 103 | `voice-host` | Workspace member entry | [E: codex-rs/Cargo.toml:105] |
| 104 | `protocol` | Workspace member entry | [E: codex-rs/Cargo.toml:106] |
| 105 | `protocol/tests/support` | Workspace member entry | [E: codex-rs/Cargo.toml:107] |
| 106 | `prompts` | Workspace member entry | [E: codex-rs/Cargo.toml:108] |
| 107 | `rollout` | Workspace member entry | [E: codex-rs/Cargo.toml:109] |
| 108 | `rollout-trace` | Workspace member entry | [E: codex-rs/Cargo.toml:110] |
| 109 | `rmcp-client` | Workspace member entry | [E: codex-rs/Cargo.toml:111] |
| 110 | `responses-api-proxy` | Workspace member entry | [E: codex-rs/Cargo.toml:112] |
| 111 | `runtime-agent-instance` | Workspace member entry | [E: codex-rs/Cargo.toml:113] |
| 112 | `response-debug-context` | Workspace member entry | [E: codex-rs/Cargo.toml:114] |
| 113 | `sandboxing` | Workspace member entry | [E: codex-rs/Cargo.toml:115] |
| 114 | `otel` | Workspace member entry | [E: codex-rs/Cargo.toml:116] |
| 115 | `otel-trace-websocket` | Workspace member entry | [E: codex-rs/Cargo.toml:117] |
| 116 | `tcp-tunnel` | Workspace member entry | [E: codex-rs/Cargo.toml:118] |
| 117 | `tui` | Workspace member entry | [E: codex-rs/Cargo.toml:119] |
| 118 | `turn-milestones` | Workspace member entry | [E: codex-rs/Cargo.toml:120] |
| 119 | `user-input` | Workspace member entry | [E: codex-rs/Cargo.toml:121] |
| 120 | `user-verification` | Workspace member entry | [E: codex-rs/Cargo.toml:122] |
| 121 | `tool-call-id` | Workspace member entry | [E: codex-rs/Cargo.toml:123] |
| 122 | `tools` | Workspace member entry | [E: codex-rs/Cargo.toml:124] |
| 123 | `v8-poc` | Workspace member entry | [E: codex-rs/Cargo.toml:125] |
| 124 | `websocket-auth` | Workspace member entry | [E: codex-rs/Cargo.toml:126] |
| 125 | `websocket-client` | Workspace member entry | [E: codex-rs/Cargo.toml:127] |
| 126 | `windows-sandbox-rs/tests/support` | Workspace member entry | [E: codex-rs/Cargo.toml:128] |
| 127 | `windows-sandbox-service` | Workspace member entry | [E: codex-rs/Cargo.toml:129] |
| 128 | `worktree` | Workspace member entry | [E: codex-rs/Cargo.toml:130] |
| 129 | `workload-identity` | Workspace member entry | [E: codex-rs/Cargo.toml:131] |
| 130 | `utils/absolute-path` | Workspace member entry | [E: codex-rs/Cargo.toml:132] |
| 131 | `utils/audio` | Workspace member entry | [E: codex-rs/Cargo.toml:133] |
| 132 | `utils/path-uri` | Workspace member entry | [E: codex-rs/Cargo.toml:134] |
| 133 | `utils/cargo-bin` | Workspace member entry | [E: codex-rs/Cargo.toml:135] |
| 134 | `git-utils` | Workspace member entry | [E: codex-rs/Cargo.toml:136] |
| 135 | `utils/cache` | Workspace member entry | [E: codex-rs/Cargo.toml:137] |
| 136 | `utils/cached-str` | Workspace member entry | [E: codex-rs/Cargo.toml:138] |
| 137 | `utils/critical-path` | Workspace member entry | [E: codex-rs/Cargo.toml:139] |
| 138 | `utils/git-discovery` | Workspace member entry | [E: codex-rs/Cargo.toml:140] |
| 139 | `utils/head-tail-buffer` | Workspace member entry | [E: codex-rs/Cargo.toml:141] |
| 140 | `utils/image` | Workspace member entry | [E: codex-rs/Cargo.toml:142] |
| 141 | `utils/json-equality` | Workspace member entry | [E: codex-rs/Cargo.toml:143] |
| 142 | `utils/json-to-toml` | Workspace member entry | [E: codex-rs/Cargo.toml:144] |
| 143 | `utils/home-dir` | Workspace member entry | [E: codex-rs/Cargo.toml:145] |
| 144 | `utils/process` | Workspace member entry | [E: codex-rs/Cargo.toml:146] |
| 145 | `utils/pty` | Workspace member entry | [E: codex-rs/Cargo.toml:147] |
| 146 | `utils/redacted-string` | Workspace member entry | [E: codex-rs/Cargo.toml:148] |
| 147 | `utils/rustls-provider` | Workspace member entry | [E: codex-rs/Cargo.toml:149] |
| 148 | `utils/string` | Workspace member entry | [E: codex-rs/Cargo.toml:150] |
| 149 | `utils/cli` | Workspace member entry | [E: codex-rs/Cargo.toml:151] |
| 150 | `utils/elapsed` | Workspace member entry | [E: codex-rs/Cargo.toml:152] |
| 151 | `utils/sandbox-summary` | Workspace member entry | [E: codex-rs/Cargo.toml:153] |
| 152 | `utils/model-facing-id` | Workspace member entry | [E: codex-rs/Cargo.toml:154] |
| 153 | `utils/sleep-inhibitor` | Workspace member entry | [E: codex-rs/Cargo.toml:155] |
| 154 | `utils/approval-presets` | Workspace member entry | [E: codex-rs/Cargo.toml:156] |
| 155 | `utils/oss` | Workspace member entry | [E: codex-rs/Cargo.toml:157] |
| 156 | `utils/output-truncation` | Workspace member entry | [E: codex-rs/Cargo.toml:158] |
| 157 | `utils/path-utils` | Workspace member entry | [E: codex-rs/Cargo.toml:159] |
| 158 | `utils/plugins` | Workspace member entry | [E: codex-rs/Cargo.toml:160] |
| 159 | `utils/fuzzy-match` | Workspace member entry | [E: codex-rs/Cargo.toml:161] |
| 160 | `utils/stream-parser` | Workspace member entry | [E: codex-rs/Cargo.toml:162] |
| 161 | `utils/template` | Workspace member entry | [E: codex-rs/Cargo.toml:163] |
| 162 | `codex-client` | Workspace member entry | [E: codex-rs/Cargo.toml:164] |
| 163 | `codex-api` | Workspace member entry | [E: codex-rs/Cargo.toml:165] |
| 164 | `state` | Workspace member entry | [E: codex-rs/Cargo.toml:166] |
| 165 | `statsig` | Workspace member entry | [E: codex-rs/Cargo.toml:167] |
| 166 | `terminal-detection` | Workspace member entry | [E: codex-rs/Cargo.toml:168] |
| 167 | `test-binary-support` | Workspace member entry | [E: codex-rs/Cargo.toml:169] |
| 168 | `thread-manager-sample` | Workspace member entry | [E: codex-rs/Cargo.toml:170] |
| 169 | `thread-context-ids` | Workspace member entry | [E: codex-rs/Cargo.toml:171] |
| 170 | `thread-context-ids/tests/support` | Workspace member entry | [E: codex-rs/Cargo.toml:172] |
| 171 | `thread-store` | Workspace member entry | [E: codex-rs/Cargo.toml:173] |
| 172 | `uds` | Workspace member entry | [E: codex-rs/Cargo.toml:174] |
| 173 | `codex-experimental-api-macros` | Workspace member entry | [E: codex-rs/Cargo.toml:175] |
| 174 | `plugin` | Workspace member entry | [E: codex-rs/Cargo.toml:176] |
| 175 | `plugin-archive-verification` | Workspace member entry | [E: codex-rs/Cargo.toml:177] |
| 176 | `plugin-materialization` | Workspace member entry | [E: codex-rs/Cargo.toml:178] |
| 177 | `model-provider` | Workspace member entry | [E: codex-rs/Cargo.toml:179] |

## Sources

- `codex-rs/Cargo.toml`

## 相关

- [spine.overview](../spine/overview.md)
- [ref.key-types](key-types.md)
- [ref.feature-flags](feature-flags.md)
- [ref.env-vars](env-vars.md)
