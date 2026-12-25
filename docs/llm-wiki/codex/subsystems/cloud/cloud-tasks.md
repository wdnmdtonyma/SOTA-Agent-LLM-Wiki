---
id: subsys.cloud.cloud-tasks
title: Cloud tasks(已移除)
kind: subsystem
tier: T2
source: [codex-rs/cli/src/config_override_args.rs, codex-rs/cli/src/config_override_args_tests.rs, codex-rs/cli/src/main.rs]
symbols: [config_override_args::try_parse_from]
related: [subsys.cloud.cloud-task-api, subsys.cloud.cloud-config, subsys.platform.git-utils]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `codex cloud`(别名 `cloud-tasks`)与 `codex apply`(别名 `a`)已从 Codex CLI 移除。原 `cloud-tasks`、`cloud-tasks-client`、`cloud-tasks-mock-client` 三个 crate 及其 TUI 不再存在;当前剩下的行为是把这些退役命令名当作无法识别的子命令拒绝。[E: codex-rs/cli/src/config_override_args.rs:19][E: codex-rs/cli/src/config_override_args.rs:25]

## 能回答的问题

- `codex cloud` / `codex apply` 还能用吗?
- 为什么 `codex apply` 报 `unrecognized subcommand`,而不是把 `apply` 当 prompt?
- 怎样把 `cloud` 或 `apply` 作为 prompt 传给 Codex?
- Cloud tasks 的 `exec/status/list/diff` 实现在哪里?

## 退役命令的解析规则

`config_override_args::try_parse_from` 是 `codex` 入口的参数解析函数。[E: codex-rs/cli/src/config_override_args.rs:12][E: codex-rs/cli/src/main.rs:1134] 移除子命令后,`codex cloud exec work` 之类的旧调用本可能被解释成交互式 prompt,所以解析器显式拦截:对 `--` 之前的每个参数,若它是 `cloud`、`cloud-tasks`、`apply` 或 `a`,且按 clap 解析会落到根 `prompt` 位置(没有匹配到任何子命令),就返回 `InvalidSubcommand` 错误 `unrecognized subcommand '<name>'`。[E: codex-rs/cli/src/config_override_args.rs:19][E: codex-rs/cli/src/config_override_args.rs:25][E: codex-rs/cli/src/config_override_args.rs:27][E: codex-rs/cli/src/config_override_args.rs:30][E: codex-rs/cli/src/config_override_args.rs:33]

作为选项值或子命令参数出现的同名字符串不受影响;要把退役命令名当 prompt,需写在 `--` 之后,例如 `codex -- apply`。[E: codex-rs/cli/src/config_override_args.rs:23][E: codex-rs/cli/src/config_override_args_tests.rs:12][E: codex-rs/cli/src/config_override_args_tests.rs:26]

## 与现存 "Cloud" 代码的区别

当前源码中的 `codex-cloud-client` crate 是 Codex Cloud **threads** 的原生客户端(gRPC 与语音信令),不是被删掉的 Cloud tasks 客户端。[I] 本节点只记录 Cloud tasks 的移除,不覆盖 Cloud threads。

## Sources

- `codex-rs/cli/src/config_override_args.rs`
- `codex-rs/cli/src/config_override_args_tests.rs`
- `codex-rs/cli/src/main.rs`

## 相关

- `subsys.cloud.cloud-task-api`: 原 Cloud tasks backend 节点,对应 crate 同样已移除。
- `subsys.cloud.cloud-config`: enterprise cloud config bundle 的 fetch/cache/refresh。
- `subsys.platform.git-utils`: git 支撑。
