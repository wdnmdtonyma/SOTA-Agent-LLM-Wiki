---
id: subsys.platform.network-proxy
title: Network proxy
kind: subsystem
tier: T2
source: [codex-rs/network-proxy/src/lib.rs, codex-rs/network-policy-types/src/lib.rs, codex-rs/network-proxy/src/domain_matcher.rs, codex-rs/network-proxy/src/connect_policy.rs, codex-rs/network-proxy/src/aws_sigv4.rs, codex-rs/network-proxy/src/config/standalone.rs, codex-rs/network-proxy/src/config.rs, codex-rs/network-proxy/src/remote_config.rs, codex-rs/network-proxy/src/attribution.rs, codex-rs/network-proxy/src/runtime.rs, codex-rs/network-proxy/src/policy.rs, codex-rs/network-proxy/src/state.rs, codex-rs/network-proxy/src/proxy.rs, codex-rs/network-proxy/src/proxy/execution_scope.rs, codex-rs/network-proxy/src/network_policy.rs, codex-rs/network-proxy/src/mitm_hook.rs, codex-rs/network-proxy/src/http_proxy.rs, codex-rs/network-proxy/src/socks5.rs, codex-rs/core/src/tools/network_approval.rs]
symbols: [NetworkProxyConfig, RemoteNetworkProxyConfig, RemoteNetworkProxyLaunchConfig, NetworkProxyState, NetworkProxy, NetworkMode, NetworkDomainPermission, MitmHookConfig, StaticNetworkProxyConfig, NetworkPolicyDecider, remote_launch_config, remote_policy_decider, PROXY_ATTRIBUTION_TOKEN_ENV_KEY, write_attribution_frame]
related: [subsys.exec-sandbox.sandbox-linux, subsys.exec-sandbox.sandbox-seatbelt, config.approval-sandbox]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex_network_proxy` 是 Codex 的 managed network control crate：除本地代理的 config/runtime/builder 与 policy decider 外，还提供安全裁剪后的 remote-executor 配置，以及把一次 execution 绑定到代理连接的 attribution token 协议。[E: codex-rs/network-proxy/src/lib.rs:26][E: codex-rs/network-proxy/src/lib.rs:45][E: codex-rs/network-proxy/src/lib.rs:59][E: codex-rs/network-proxy/src/lib.rs:99][E: codex-rs/network-proxy/src/lib.rs:120][E: codex-rs/network-proxy/src/lib.rs:136][E: codex-rs/network-proxy/src/lib.rs:150]

## 能回答的问题

- network proxy config 的 allow/deny/default mode 怎样表达？
- host block decision 的顺序是什么？
- runtime config 怎样被 constraints 校验？
- MITM hooks 怎样配置、编译和参与 HTTPS enforcement？
- proxy builder 怎样选择 listen address 并注入 HTTP_PROXY/HTTPS_PROXY/NO_PROXY？
- remote executor 可接收哪些代理配置，哪些本地敏感能力会被拒绝？
- execution attribution token 怎样注册、传输并在环境不匹配时拒绝连接？
- remote exec-server 怎样把 controller policy decider 回调接回当前 execution，并在 execution 结束后取消 pending decision？
- sandbox network policy 怎样通过 public decider types 与 crate-private evaluator 协作？

## Config 与 policy model

`NetworkProxyConfig` 本身就是扁平的运行配置：包含 enabled、HTTP/SOCKS 地址与 upstream/non-loopback/Unix-socket flags、`transparent_tcp`、mode、domain/`review_domains`/Unix-socket policy、local binding、MITM 与 `mitm_ca`、credential broker 与 `credential_providers`、plaintext injection override 和 hooks；audit metadata 不在这个 config 中。其中 `dangerously_allow_all_unix_sockets` 与 `allow_local_binding` 现在是 `Option<bool>`（省略表示由 sandbox/attachment 决定，普通执行默认 false）。[E: codex-rs/network-proxy/src/config.rs:39][E: codex-rs/network-proxy/src/config.rs:47][E: codex-rs/network-proxy/src/config.rs:56][E: codex-rs/network-proxy/src/config.rs:64][E: codex-rs/network-proxy/src/config.rs:69][E: codex-rs/network-proxy/src/config.rs:73][E: codex-rs/network-proxy/src/config.rs:75][E: codex-rs/network-proxy/src/config.rs:80][E: codex-rs/network-proxy/src/config.rs:90][E: codex-rs/network-proxy/src/config.rs:124] `transparent_tcp` 要求 enabled 且启用 SOCKS5。[E: codex-rs/network-proxy/src/state.rs:79] `StaticNetworkProxyConfig` 是带 constraints 的独立 resolved-policy 文档形式，`from_slice_strict` 要求显式 constraints 并拒绝未知字段。[E: codex-rs/network-proxy/src/config/standalone.rs:19][E: codex-rs/network-proxy/src/config/standalone.rs:75]

`MitmHookConfig` 配置字段是 host、matcher 和 actions；matcher 支持 methods、path_prefixes、query、headers 和预留 body，actions 支持 strip_request_headers、inject_request_headers（secret 可来自 env var 或 file 并加 prefix）以及 `aws_sigv4`（在可信代理进程内重签 AWS 请求，凭据不进入 workload）。[E: codex-rs/network-proxy/src/mitm_hook.rs:40][E: codex-rs/network-proxy/src/mitm_hook.rs:50][E: codex-rs/network-proxy/src/mitm_hook.rs:53][E: codex-rs/network-proxy/src/mitm_hook.rs:62][E: codex-rs/network-proxy/src/mitm_hook.rs:65][E: codex-rs/network-proxy/src/mitm_hook.rs:66][E: codex-rs/network-proxy/src/mitm_hook.rs:64][E: codex-rs/network-proxy/src/mitm_hook.rs:71][E: codex-rs/network-proxy/src/aws_sigv4.rs:78]

`NetworkDomainPermission`（现定义在 `codex-network-policy-types` crate，由本 crate re-export）的 variant order 是 `None < Allow < Deny`；`effective_entries()` 在相同 pattern 冲突时保留更高 permission，因此 deny 覆盖 allow。[E: codex-rs/network-policy-types/src/lib.rs:41][E: codex-rs/network-policy-types/src/lib.rs:89][E: codex-rs/network-policy-types/src/lib.rs:101][E: codex-rs/network-proxy/src/config.rs:3] `NetworkMode::Full` 允许所有 method，`NetworkMode::Limited` 只允许 GET/HEAD/OPTIONS。[E: codex-rs/network-proxy/src/config.rs:328][E: codex-rs/network-proxy/src/config.rs:340][E: codex-rs/network-proxy/src/config.rs:342][E: codex-rs/network-proxy/src/config.rs:343]

domain pattern code 会 normalize host、识别 loopback/non-public IP，把 allowlist/denylist 编译成 `DomainPatternSet`（保持历史 globset 通配语义），并在 denylist 中拒绝 global wildcard。[E: codex-rs/network-proxy/src/policy.rs:52][E: codex-rs/network-proxy/src/policy.rs:93][E: codex-rs/network-proxy/src/policy.rs:164][E: codex-rs/network-proxy/src/policy.rs:168][E: codex-rs/network-proxy/src/domain_matcher.rs:22][E: codex-rs/network-proxy/src/domain_matcher.rs:143][E: codex-rs/network-proxy/src/domain_matcher.rs:184]

## Runtime state 与 blocking

`NetworkProxyState` 保存 config state、config reloader、blocked request observer、credential broker 和 audit metadata；audit metadata 是 runtime state 的一部分，而不是 config settings 字段。[E: codex-rs/network-proxy/src/runtime.rs:352][E: codex-rs/network-proxy/src/runtime.rs:359][E: codex-rs/network-proxy/src/runtime.rs:367]

`host_blocked` 的 decision order 是：explicit deny 优先；local/private networking 需 opt-in；managed `review_domains` 选择器先于普通 allow 规则（走审批流）；最后要求 allowlist 命中或审批。[E: codex-rs/network-proxy/src/runtime.rs:1082][E: codex-rs/network-proxy/src/runtime.rs:1169][E: codex-rs/network-proxy/src/runtime.rs:1169][E: codex-rs/network-proxy/src/runtime.rs:1175][E: codex-rs/network-proxy/src/runtime.rs:1195] 当 `allow_local_binding` 为 false 时，对已授权的非 local literal 主机做 DNS + IP 分类检查，解析到 local/private IP 即使在 allowlist 中也返回 `NotAllowedLocal`。[E: codex-rs/network-proxy/src/runtime.rs:1189][E: codex-rs/network-proxy/src/runtime.rs:1645] 实际直连时 `connect_policy` 还会在 dial 阶段对解析出的地址应用限制。[E: codex-rs/network-proxy/src/connect_policy.rs:56]

blocked request 会先带上当前 execution attribution，再 push 到 capped ring buffer、递增 `blocked_total`、保持最多 200 条并通知 observer。[E: codex-rs/network-proxy/src/runtime.rs:53][E: codex-rs/network-proxy/src/runtime.rs:1202][E: codex-rs/network-proxy/src/runtime.rs:1204][E: codex-rs/network-proxy/src/runtime.rs:1216][E: codex-rs/network-proxy/src/runtime.rs:1217][E: codex-rs/network-proxy/src/runtime.rs:1219]

core 安装的 blocked observer 会先把 blocked request 记录为规范化 network sandbox violation tracing，再交给 `NetworkApprovalService` 维护调用归属和审批状态；这不是新增 protocol event。[E: codex-rs/core/src/tools/network_approval.rs:1169][E: codex-rs/core/src/tools/network_approval.rs:1178][E: codex-rs/core/src/tools/network_approval.rs:1179]

Unix socket allowance 只支持 macOS（`unix_socket_permissions_supported`）；runtime 要求 request path 是 absolute，canonicalization 是 best-effort，用于 symlink 比较。[E: codex-rs/network-proxy/src/runtime.rs:1256][E: codex-rs/network-proxy/src/runtime.rs:1258][E: codex-rs/network-proxy/src/runtime.rs:1265][E: codex-rs/network-proxy/src/runtime.rs:1641]

## State validation 与 proxy process

crate-private `build_policy_state` 在 credential brokering 需要时补开代理（并在无任何 allowlist 时默认 `*`），校验 transparent TCP、Unix socket allowlist paths、credential broker/MITM 与 `mitm_ca`/MITM 组合，拒绝 denied global wildcard，编译 deny/allow/review 三组 domain set 与 MITM hooks（MITM state 随后由 runtime 按 `config.mitm` 构造）。[E: codex-rs/network-proxy/src/state.rs:59][E: codex-rs/network-proxy/src/runtime.rs:218][E: codex-rs/network-proxy/src/runtime.rs:219][E: codex-rs/network-proxy/src/state.rs:67][E: codex-rs/network-proxy/src/state.rs:75][E: codex-rs/network-proxy/src/state.rs:81][E: codex-rs/network-proxy/src/state.rs:84][E: codex-rs/network-proxy/src/state.rs:88][E: codex-rs/network-proxy/src/state.rs:94][E: codex-rs/network-proxy/src/state.rs:95][E: codex-rs/network-proxy/src/state.rs:96][E: codex-rs/network-proxy/src/state.rs:97] `validate_policy_against_constraints` 校验各 runtime 设置不超过 managed constraints。[E: codex-rs/network-proxy/src/state.rs:113]

MITM hook validation 要求 hooks 只能在 `mitm = true` 时使用，且 methods/path_prefixes 不能为空，body matcher 当前保留未支持；编译结果按 normalized host 存入 `MitmHooksByHost`，runtime 提供 `evaluate_mitm_hook_request` 和 `host_mitm_requirement`（结果为 `None` / `Credential` / `Always`）。[E: codex-rs/network-proxy/src/mitm_hook.rs:323][E: codex-rs/network-proxy/src/mitm_hook.rs:329][E: codex-rs/network-proxy/src/mitm_hook.rs:345][E: codex-rs/network-proxy/src/mitm_hook.rs:354][E: codex-rs/network-proxy/src/mitm_hook.rs:478][E: codex-rs/network-proxy/src/runtime.rs:376][E: codex-rs/network-proxy/src/runtime.rs:1397][E: codex-rs/network-proxy/src/runtime.rs:1470]

`NetworkProxyBuilder::build` 要求 state 存在并设置 blocked observer；`managed_by_codex` 时，非 Windows 保留 loopback ephemeral listeners，Windows 优先尝试 managed loopback ports，端口占用时 fallback 到 ephemeral loopback ports。[E: codex-rs/network-proxy/src/proxy.rs:299][E: codex-rs/network-proxy/src/proxy.rs:302][E: codex-rs/network-proxy/src/proxy.rs:317][E: codex-rs/network-proxy/src/proxy.rs:321][E: codex-rs/network-proxy/src/proxy.rs:344][E: codex-rs/network-proxy/src/proxy.rs:499][E: codex-rs/network-proxy/src/proxy.rs:518]

`apply_proxy_env_overrides` 写入 proxy active/local-binding env、HTTP/HTTPS/websocket proxy vars、NO_PROXY、ALL_PROXY/FTP proxy；`GIT_SSH_COMMAND` injection 是 macOS-only branch [I]，该 branch 在 socks enabled 时会设置 Codex fallback command，但保留非 Codex 已有 SSH wrapper。[E: codex-rs/network-proxy/src/proxy.rs:989]

`NetworkProxy` public methods 包括 builder、addresses、current config、remote launch/decider、domain mutation、runtime accessors、env application、config replacement 和 run；`run` skips listeners when `network.enabled` is false and otherwise spawns HTTP and optional SOCKS tasks.[E: codex-rs/network-proxy/src/proxy.rs:1107][E: codex-rs/network-proxy/src/proxy.rs:1108][E: codex-rs/network-proxy/src/proxy.rs:787][E: codex-rs/network-proxy/src/proxy.rs:791][E: codex-rs/network-proxy/src/proxy.rs:1197][E: codex-rs/network-proxy/src/proxy.rs:1298][E: codex-rs/network-proxy/src/proxy.rs:1924][E: codex-rs/network-proxy/src/proxy.rs:1942][E: codex-rs/network-proxy/src/proxy.rs:1950]

HTTP/SOCKS CONNECT enforcement 会把 `host_mitm_requirement` 纳入是否必须 MITM 的判断：limited mode 强制 MITM，credential-only host 可进入 TLS-detect MITM，hooked host 需要 MITM；若无法 MITM 或 hooked host 不是 HTTPS target 则阻断并记录 reason。[E: codex-rs/network-proxy/src/http_proxy.rs:291][E: codex-rs/network-proxy/src/http_proxy.rs:303][E: codex-rs/network-proxy/src/http_proxy.rs:308][E: codex-rs/network-proxy/src/http_proxy.rs:312][E: codex-rs/network-proxy/src/http_proxy.rs:350][E: codex-rs/network-proxy/src/socks5.rs:389][E: codex-rs/network-proxy/src/socks5.rs:392][E: codex-rs/network-proxy/src/socks5.rs:395][E: codex-rs/network-proxy/src/socks5.rs:432]

## Remote executor 与 execution attribution

`RemoteNetworkProxyConfig` 运输 enabled、SOCKS/upstream、domain/Unix-socket policy 与 local-binding 等 effective policy 字段。[E: codex-rs/network-proxy/src/remote_config.rs:196][E: codex-rs/network-proxy/src/remote_config.rs:197][E: codex-rs/network-proxy/src/remote_config.rs:203][E: codex-rs/network-proxy/src/remote_config.rs:207][E: codex-rs/network-proxy/src/remote_config.rs:208][E: codex-rs/network-proxy/src/remote_config.rs:209][E: codex-rs/network-proxy/src/remote_config.rs:210][E: codex-rs/network-proxy/src/remote_config.rs:211][E: codex-rs/network-proxy/src/remote_config.rs:215][E: codex-rs/network-proxy/src/remote_config.rs:216] listener 地址、MITM 与 hooks 不在该 wire struct 的字段集合中。[I] 该 struct 另有 opt-in 的 `credential_masking`（`enable_credential_masking` 可带自定义 provider 规则），executor 侧转换时据此开启 credential brokering。[E: codex-rs/network-proxy/src/remote_config.rs:249][E: codex-rs/network-proxy/src/remote_config.rs:260][E: codex-rs/network-proxy/src/remote_config.rs:280][E: codex-rs/network-proxy/src/remote_config.rs:281] `from_effective_config` 总是拒绝外部 `mitm_ca`，并在代理启用时拒绝 MITM、credential broker、plaintext credential injection 或 hooks，反向转换则从运输字段构造 `NetworkProxyConfig` 并用默认值补齐其余字段。[E: codex-rs/network-proxy/src/remote_config.rs:220][E: codex-rs/network-proxy/src/remote_config.rs:221][E: codex-rs/network-proxy/src/remote_config.rs:222][E: codex-rs/network-proxy/src/remote_config.rs:224][E: codex-rs/network-proxy/src/remote_config.rs:225][E: codex-rs/network-proxy/src/remote_config.rs:226][E: codex-rs/network-proxy/src/remote_config.rs:226][E: codex-rs/network-proxy/src/remote_config.rs:227][E: codex-rs/network-proxy/src/remote_config.rs:264][E: codex-rs/network-proxy/src/remote_config.rs:50] `RemoteNetworkProxyLaunchConfig` 再把这份 policy 与 audit metadata、environment/execution id 和 optional controller decision timeout 组合成一次 process start 的输入。[E: codex-rs/network-proxy/src/remote_config.rs:152][E: codex-rs/network-proxy/src/remote_config.rs:153][E: codex-rs/network-proxy/src/remote_config.rs:155][E: codex-rs/network-proxy/src/remote_config.rs:157][E: codex-rs/network-proxy/src/remote_config.rs:159][E: codex-rs/network-proxy/src/remote_config.rs:162]

`NetworkProxy::for_execution` 注册 attribution token 并克隆出 execution-scoped proxy；scope drop 时 token 会注销，scope 唯一持有的 lifetime sender 也随之关闭，取消仍等待中的 remote reviews。[E: codex-rs/network-proxy/src/proxy/execution_scope.rs:3][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:9][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:13][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:15][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:32][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:44][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:47][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:54] `CODEX_NETWORK_PROXY_ATTRIBUTION` 是 attribution token 的环境变量键，`write_attribution_frame` 会在代理连接前写入 magic、长度和 token bytes。[E: codex-rs/network-proxy/src/attribution.rs:14][E: codex-rs/network-proxy/src/attribution.rs:16][E: codex-rs/network-proxy/src/attribution.rs:125][E: codex-rs/network-proxy/src/attribution.rs:126][E: codex-rs/network-proxy/src/attribution.rs:138][E: codex-rs/network-proxy/src/attribution.rs:139][E: codex-rs/network-proxy/src/attribution.rs:140] shared ingress 解析 frame、查找 execution state，并在 environment id 不一致时以 permission denied 拒绝。[E: codex-rs/network-proxy/src/attribution.rs:48][E: codex-rs/network-proxy/src/attribution.rs:49][E: codex-rs/network-proxy/src/attribution.rs:50][E: codex-rs/network-proxy/src/attribution.rs:60][E: codex-rs/network-proxy/src/attribution.rs:63][E: codex-rs/network-proxy/src/attribution.rs:65][E: codex-rs/network-proxy/src/attribution.rs:66][E: codex-rs/network-proxy/src/attribution.rs:67][E: codex-rs/network-proxy/src/attribution.rs:76][E: codex-rs/network-proxy/src/attribution.rs:86][E: codex-rs/network-proxy/src/attribution.rs:88][E: codex-rs/network-proxy/src/attribution.rs:96][E: codex-rs/network-proxy/src/attribution.rs:104]

`remote_policy_decider` 只在 scope token 仍有效且本地已有 decider 时构造 callback；它恢复 trusted environment/execution attribution，并以 execution lifetime 为优先取消分支。callback 会重新读取 controller 的 live baseline policy：已允许直接 allow，只有 `NotAllowed` 才委托底层 `NetworkPolicyDecider`/approval service，显式 block reason 与 policy 计算错误都 fail closed。[E: codex-rs/network-proxy/src/proxy.rs:1197][E: codex-rs/network-proxy/src/proxy.rs:1298][E: codex-rs/network-proxy/src/proxy.rs:1303][E: codex-rs/network-proxy/src/proxy.rs:1304][E: codex-rs/network-proxy/src/proxy.rs:1314][E: codex-rs/network-proxy/src/proxy.rs:1319][E: codex-rs/network-proxy/src/proxy.rs:1329][E: codex-rs/network-proxy/src/proxy.rs:1333][E: codex-rs/network-proxy/src/proxy.rs:1348][E: codex-rs/network-proxy/src/proxy.rs:1354]

## Sandbox policy evaluator

`network_policy.rs` 的 public types 包括 protocol、policy decision、decision source、request args/request、decision result 和 `NetworkPolicyDecider` trait。[E: codex-rs/network-proxy/src/network_policy.rs:29][E: codex-rs/network-proxy/src/network_policy.rs:69][E: codex-rs/network-proxy/src/network_policy.rs:85][E: codex-rs/network-proxy/src/network_policy.rs:125][E: codex-rs/network-proxy/src/network_policy.rs:308] 其中 policy decision 与 decision source 枚举定义在 `codex-network-policy-types`。[E: codex-rs/network-policy-types/src/lib.rs:138][E: codex-rs/network-policy-types/src/lib.rs:154] `evaluate_host_policy` 本身是 `pub(crate)`，不是 crate root re-export 的 public API；crate root 只 re-export 上述 public types。[E: codex-rs/network-proxy/src/network_policy.rs:356][E: codex-rs/network-proxy/src/lib.rs:95][E: codex-rs/network-proxy/src/lib.rs:99][E: codex-rs/network-proxy/src/lib.rs:101][E: codex-rs/network-proxy/src/lib.rs:104]

crate-private `evaluate_host_policy` 经 `evaluate_for_transaction` 先调用 `host_blocked`；只有 `HostBlockReason::NotAllowed` 且 decider 存在时会调用 optional decider，其它 baseline blocked reasons 直接 deny；最后记录 domain policy audit event。[E: codex-rs/network-proxy/src/network_policy.rs:356][E: codex-rs/network-proxy/src/network_policy.rs:376][E: codex-rs/network-proxy/src/network_policy.rs:387][E: codex-rs/network-proxy/src/network_policy.rs:390][E: codex-rs/network-proxy/src/network_policy.rs:437]

## 设计动机与权衡

Network proxy 同时暴露 config validation、MITM hook/runtime evaluation、remote-safe policy、execution attribution、dynamic updates、proxy env injection 和 network policy decider，说明它既是本地/远端代理进程配置层，也是 sandbox/network enforcement 的共享决策层。[I] 该设计由 remote config、execution scope、attribution ingress、`NetworkProxyState`、`NetworkProxy` 和 `NetworkPolicyDecider` 共同体现。[E: codex-rs/network-proxy/src/remote_config.rs:196][E: codex-rs/network-proxy/src/proxy/execution_scope.rs:3][E: codex-rs/network-proxy/src/attribution.rs:40][E: codex-rs/network-proxy/src/runtime.rs:352][E: codex-rs/network-proxy/src/proxy.rs:1107][E: codex-rs/network-proxy/src/network_policy.rs:271]

deny permission rank 高于 allow，能让 managed denylist 在同一 domain 同时出现在 allow/deny 时保持保守。[I] 该结论由 `NetworkDomainPermission` ordering 和 `effective_entries` 更新逻辑共同支撑。[E: codex-rs/network-policy-types/src/lib.rs:41][E: codex-rs/network-policy-types/src/lib.rs:89][E: codex-rs/network-policy-types/src/lib.rs:101]

## Gotchas

- global wildcard deny pattern 会被 pattern compiler/constraint validation 拒绝，避免 denylist 变成不可恢复的全局 deny。[E: codex-rs/network-proxy/src/domain_matcher.rs:143][E: codex-rs/network-proxy/src/state.rs:92]
- loopback/private host 默认受 opt-in 逻辑影响；显式本地 allowlist 不接受 wildcard。[E: codex-rs/network-proxy/src/runtime.rs:1175][E: codex-rs/network-proxy/src/runtime.rs:1739][E: codex-rs/network-proxy/src/runtime.rs:1744]
- MITM hooks 要求 `mitm = true`；body matcher 当前是 reserved path，会被 validation 拒绝。[E: codex-rs/network-proxy/src/mitm_hook.rs:329][E: codex-rs/network-proxy/src/mitm_hook.rs:359][E: codex-rs/network-proxy/src/mitm_hook.rs:365]
- remote exec-server config 在代理启用时不接受 MITM、credential broker、plaintext credential injection 或 hooks；`from_effective_config` 会让转换失败。[E: codex-rs/network-proxy/src/remote_config.rs:220][E: codex-rs/network-proxy/src/remote_config.rs:221][E: codex-rs/network-proxy/src/remote_config.rs:222][E: codex-rs/network-proxy/src/remote_config.rs:224][E: codex-rs/network-proxy/src/remote_config.rs:225][E: codex-rs/network-proxy/src/remote_config.rs:226][E: codex-rs/network-proxy/src/remote_config.rs:226][E: codex-rs/network-proxy/src/remote_config.rs:227]
- environment injection 的 `GIT_SSH_COMMAND` branch 是 macOS-only [I]；在 socks enabled 时才注入 Codex fallback command，并会保留非 Codex 已有命令。[E: codex-rs/network-proxy/src/proxy.rs:1064][E: codex-rs/network-proxy/src/proxy.rs:1065][E: codex-rs/network-proxy/src/proxy.rs:1069][E: codex-rs/network-proxy/src/proxy.rs:1070][E: codex-rs/network-proxy/src/proxy.rs:1074]

## Sources

- `codex-rs/network-proxy/src/lib.rs`
- `codex-rs/network-policy-types/src/lib.rs`
- `codex-rs/network-proxy/src/domain_matcher.rs`
- `codex-rs/network-proxy/src/connect_policy.rs`
- `codex-rs/network-proxy/src/aws_sigv4.rs`
- `codex-rs/network-proxy/src/config/standalone.rs`
- `codex-rs/network-proxy/src/config.rs`
- `codex-rs/network-proxy/src/remote_config.rs`
- `codex-rs/network-proxy/src/attribution.rs`
- `codex-rs/network-proxy/src/runtime.rs`
- `codex-rs/network-proxy/src/policy.rs`
- `codex-rs/network-proxy/src/state.rs`
- `codex-rs/network-proxy/src/proxy.rs`
- `codex-rs/network-proxy/src/proxy/execution_scope.rs`
- `codex-rs/network-proxy/src/network_policy.rs`
- `codex-rs/network-proxy/src/mitm_hook.rs`
- `codex-rs/network-proxy/src/http_proxy.rs`
- `codex-rs/network-proxy/src/socks5.rs`
- `codex-rs/core/src/tools/network_approval.rs`

## 相关

- `subsys.exec-sandbox.sandbox-linux`: Linux sandbox managed network route integration。
- `subsys.exec-sandbox.sandbox-seatbelt`: macOS Seatbelt network policy integration。
- `config.approval-sandbox`: network proxy 与 sandbox/approval policy 的配置关系。
