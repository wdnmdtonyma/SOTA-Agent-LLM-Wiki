---
id: subsys.exec-sandbox.execpolicy-dsl
title: execpolicy DSL
kind: subsystem
tier: T2
source: [codex-rs/execpolicy-rules/src/policy.rs, codex-rs/execpolicy/src/parser.rs, codex-rs/execpolicy-rules/src/decision.rs, codex-rs/execpolicy-rules/src/rule.rs, codex-rs/execpolicy/src/lib.rs, docs/execpolicy.md]
symbols: [PolicyParser, Policy, PrefixRule, NetworkRule, Decision, Evaluation, MatchOptions]
related: [subsys.core.approval-policy, subsys.exec-sandbox.shell-parsing]
evidence: explicit
status: verified
updated: c38deaad74
---

> execpolicy DSL 是 Codex 用 Starlark 文件描述 command prefix rules、network rules 和 host executable allowlists 的 policy layer；一次 evaluation 取所有命中规则里最严格的 `Decision`。[E: codex-rs/execpolicy/src/parser.rs:55][E: codex-rs/execpolicy-rules/src/policy.rs:586]

## 能回答的问题

- `prefix_rule`、`network_rule`、`host_executable` 的语法字段是什么？
- `Decision` 有哪些值、怎样解析和排序？`prompt-user` 从哪里来？
- rule matching 如何处理 command prefix、alternatives、`canonical_matching`、host executable resolution？
- unmatched command fallback 与 heuristics match 在 `Evaluation` 中怎样体现？

## 职责边界

本节点覆盖 DSL parser（`codex-rs/execpolicy`）与 rule 数据模型/evaluator（`codex-rs/execpolicy-rules`）。`codex_execpolicy` 通过 `pub use` 再导出 `codex_execpolicy_rules` 的 `Decision`、`Evaluation`、`Policy`、`PrefixRule` 等类型。[E: codex-rs/execpolicy/src/lib.rs:10][E: codex-rs/execpolicy/src/lib.rs:17] 本节点不覆盖 approval prompt UI。[I]

`Decision` 有四个值，按严格度从低到高是 `Allow`、`Prompt`、`PromptUser`、`Forbidden`。[E: codex-rs/execpolicy-rules/src/decision.rs:11][E: codex-rs/execpolicy-rules/src/decision.rs:13][E: codex-rs/execpolicy-rules/src/decision.rs:16][E: codex-rs/execpolicy-rules/src/decision.rs:18] `Prompt` 把审批交给配置的 reviewer；`PromptUser` 序列化名为 `prompt-user`，要求一次新的人工决定，与 reviewer 配置无关。[E: codex-rs/execpolicy-rules/src/decision.rs:13][E: codex-rs/execpolicy-rules/src/decision.rs:16][E: codex-rs/execpolicy-rules/src/decision.rs:15] `Decision::parse` 只接受 `"allow"`、`"prompt"`、`"forbidden"`，所以 DSL 文件写不出 `PromptUser`；它由 requirements 配置的 `RequirementsExecPolicyDecisionToml::PromptUser` 转换而来。[E: codex-rs/execpolicy-rules/src/decision.rs:24][E: codex-rs/execpolicy-rules/src/decision.rs:25][E: codex-rs/execpolicy-rules/src/decision.rs:26][E: codex-rs/config/src/requirements_exec_policy.rs:56] network rule 的 parser 另外接受 `"deny"` 作为 `Forbidden` 别名。[E: codex-rs/execpolicy/src/parser.rs:255][E: codex-rs/execpolicy/src/parser.rs:257]

## 关键 crate/文件

- `codex-rs/execpolicy/src/parser.rs`: Starlark Extended dialect（开启 f-strings）parser、builtins、example validation 和 `PolicyBuilder`。[E: codex-rs/execpolicy/src/parser.rs:55][E: codex-rs/execpolicy/src/parser.rs:62][E: codex-rs/execpolicy/src/parser.rs:89][E: codex-rs/execpolicy/src/parser.rs:135]
- `codex-rs/execpolicy-rules/src/policy.rs`: `Policy` 存储、overlay merge、network domain compilation、command evaluation、`RequirementsExecPolicy`。[E: codex-rs/execpolicy-rules/src/policy.rs:30][E: codex-rs/execpolicy-rules/src/policy.rs:39][E: codex-rs/execpolicy-rules/src/policy.rs:270][E: codex-rs/execpolicy-rules/src/policy.rs:296]
- `codex-rs/execpolicy-rules/src/rule.rs`: prefix pattern、network protocol/host normalization、rule match 形状和 examples validation。[E: codex-rs/execpolicy-rules/src/rule.rs:40][E: codex-rs/execpolicy-rules/src/rule.rs:170][E: codex-rs/execpolicy-rules/src/rule.rs:260][E: codex-rs/execpolicy-rules/src/rule.rs:296]

## DSL 语法

`PolicyParser::parse` 用开启 f-string 的 `Dialect::Extended` 解析 policy 文本，并向 Starlark globals 注入 `policy_builtins`。[E: codex-rs/execpolicy/src/parser.rs:55][E: codex-rs/execpolicy/src/parser.rs:61][E: codex-rs/execpolicy/src/parser.rs:62][E: codex-rs/execpolicy/src/parser.rs:69] 执行完成后只校验本次 parse 新增的 pending examples：`match` 样例必须命中，`not_match` 样例必须不命中。[E: codex-rs/execpolicy/src/parser.rs:60][E: codex-rs/execpolicy/src/parser.rs:77][E: codex-rs/execpolicy/src/parser.rs:135]

- `prefix_rule(pattern, decision=None, match=None, not_match=None, justification=None, canonical_matching=None)`: `pattern` 是 token 列表，元素可以是 alternatives 列表；`decision` 为空默认 `Allow`；空白 `justification` 报错；首 token 有 alternatives 时展开成多个 `PrefixRule`。[E: codex-rs/execpolicy/src/parser.rs:334][E: codex-rs/execpolicy/src/parser.rs:340][E: codex-rs/execpolicy/src/parser.rs:345][E: codex-rs/execpolicy/src/parser.rs:349][E: codex-rs/execpolicy/src/parser.rs:377]
- `network_rule(host, protocol, decision, justification=None)`: `protocol` 解析为 `NetworkRuleProtocol`，`decision` 走含 `deny` 别名的解析，`host` 归一化后存入。[E: codex-rs/execpolicy/src/parser.rs:398][E: codex-rs/execpolicy/src/parser.rs:405][E: codex-rs/execpolicy/src/parser.rs:406][E: codex-rs/execpolicy/src/parser.rs:417]
- `host_executable(name, paths)`: `name` 必须是 bare executable name；`paths` 是 literal absolute path 且 basename 匹配 `name`；重复 path 被去重，按 lookup key 保存。[E: codex-rs/execpolicy/src/parser.rs:425][E: codex-rs/execpolicy/src/parser.rs:430][E: codex-rs/execpolicy/src/parser.rs:440][E: codex-rs/execpolicy/src/parser.rs:447][E: codex-rs/execpolicy/src/parser.rs:453][E: codex-rs/execpolicy/src/parser.rs:458]

`canonical_matching=True` 让该规则用 Unicode canonical caseless key（NFD、full case folding、再 NFD）比较每个 token，默认是区分大小写的字符串相等。[E: codex-rs/execpolicy-rules/src/rule.rs:17][E: codex-rs/execpolicy-rules/src/rule.rs:23][E: codex-rs/execpolicy-rules/src/rule.rs:47][E: codex-rs/execpolicy-rules/src/rule.rs:48][E: codex-rs/execpolicy/src/parser.rs:383]

## 数据模型

- `Policy`: `insensitive_rules`（按 canonical key 索引的大小写不敏感规则）、`rules_by_program`、`network_rules`、`host_executables_by_name`。[E: codex-rs/execpolicy-rules/src/policy.rs:31][E: codex-rs/execpolicy-rules/src/policy.rs:32][E: codex-rs/execpolicy-rules/src/policy.rs:33][E: codex-rs/execpolicy-rules/src/policy.rs:34]
- `PrefixPattern`: `canonical_matching`、`first`、`rest`；`matches_prefix` 要求 command 长度足够且逐 token 匹配。[E: codex-rs/execpolicy-rules/src/rule.rs:40][E: codex-rs/execpolicy-rules/src/rule.rs:41][E: codex-rs/execpolicy-rules/src/rule.rs:55][E: codex-rs/execpolicy-rules/src/rule.rs:57]
- `PatternToken`: `Single(String)` 或 `Alts(Vec<String>)`。[E: codex-rs/execpolicy-rules/src/rule.rs:23][E: codex-rs/execpolicy-rules/src/rule.rs:24][E: codex-rs/execpolicy-rules/src/rule.rs:25]
- `RuleMatch`: `PrefixRuleMatch`（matched prefix、decision、resolved program、justification）与 `HeuristicsRuleMatch`（fallback command 与 decision）。[E: codex-rs/execpolicy-rules/src/rule.rs:77][E: codex-rs/execpolicy-rules/src/rule.rs:80][E: codex-rs/execpolicy-rules/src/rule.rs:83][E: codex-rs/execpolicy-rules/src/rule.rs:89][E: codex-rs/execpolicy-rules/src/rule.rs:91]
- `Evaluation`: 最终 `decision` 与 `matched_rules`。[E: codex-rs/execpolicy-rules/src/policy.rs:571]

## 控制流

1. `Policy::add_prefix_rule` 以首 token 为 key 插入 `rules_by_program`，运行时追加的规则固定 `canonical_matching: false`；`add_network_rule` 归一化 host 并拒绝空白 justification。[E: codex-rs/execpolicy-rules/src/policy.rs:145][E: codex-rs/execpolicy-rules/src/policy.rs:152][E: codex-rs/execpolicy-rules/src/policy.rs:164][E: codex-rs/execpolicy-rules/src/policy.rs:168]
2. `Policy::merge_overlay` 追加 overlay 的 prefix/network rules，并覆盖同名 host executable paths，再经 `from_parts` 重建 `insensitive_rules` 索引。[E: codex-rs/execpolicy-rules/src/policy.rs:270][E: codex-rs/execpolicy-rules/src/policy.rs:79]
3. `check_multiple_with_options` 对候选 command 逐个匹配，收集所有 matches 交给 `Evaluation::from_matches`。[E: codex-rs/execpolicy-rules/src/policy.rs:357][E: codex-rs/execpolicy-rules/src/policy.rs:379]
4. `matches_for_command_with_options` 先做 exact-program 匹配，未命中时按 `MatchOptions::resolve_host_executables` 尝试 host executable 匹配，仍无匹配且提供了 fallback 时生成 `HeuristicsRuleMatch`。[E: codex-rs/execpolicy-rules/src/policy.rs:397][E: codex-rs/execpolicy-rules/src/policy.rs:406][E: codex-rs/execpolicy-rules/src/policy.rs:419]
5. `candidates(program)` 合并同名规则与 canonical key 相同但拼写不同的大小写不敏感规则。[E: codex-rs/execpolicy-rules/src/policy.rs:436]
6. host executable 匹配要求 argv[0] 是 absolute path，按 basename 查规则；该 basename 声明了 allowlist 时要求 exact path 命中；跨名字命中的 canonical 规则还受它自己名字的 allowlist 限制。[E: codex-rs/execpolicy-rules/src/policy.rs:455][E: codex-rs/execpolicy-rules/src/policy.rs:459][E: codex-rs/execpolicy-rules/src/policy.rs:466][E: codex-rs/execpolicy-rules/src/policy.rs:479]
7. `from_matches` 取最大的 `Decision`，因此 `Forbidden` 优先级最高。[E: codex-rs/execpolicy-rules/src/policy.rs:585][E: codex-rs/execpolicy-rules/src/policy.rs:586][E: codex-rs/execpolicy-rules/src/decision.rs:18]
8. `compiled_network_domains` 中 `Allow` 写入 allowed 并从 denied 移除，`Forbidden` 反之，`Prompt`/`PromptUser` 忽略。[E: codex-rs/execpolicy-rules/src/policy.rs:296][E: codex-rs/execpolicy-rules/src/policy.rs:302][E: codex-rs/execpolicy-rules/src/policy.rs:306][E: codex-rs/execpolicy-rules/src/policy.rs:310]

## 设计动机与权衡

- prefix rules 而非完整 shell AST，使 direct argv 与 host executable 匹配复用同一套 `Vec<String>` matching。[I]
- 用 enum 顺序决定优先级，省去额外 resolver；代价是所有 rule source 共享同一个 `Allow < Prompt < PromptUser < Forbidden` lattice。[E: codex-rs/execpolicy-rules/src/decision.rs:11][E: codex-rs/execpolicy-rules/src/decision.rs:18]
- 大小写不敏感匹配是逐规则 opt-in，适配大小写不敏感文件系统上的命令名，同时保持默认语义不变。[I]

## gotcha

- `Evaluation::is_match` 对只有 `HeuristicsRuleMatch` 的结果返回 false。[E: codex-rs/execpolicy-rules/src/policy.rs:578]
- network rule host normalization 拒绝 scheme/path/query/fragment、wildcard 和 whitespace，去掉 bracket/port/trailing dot 后转小写。[E: codex-rs/execpolicy-rules/src/rule.rs:170]
- `prefix_rule` 的默认 decision 是 `Allow`，不是 `Prompt`。[E: codex-rs/execpolicy/src/parser.rs:345]
- `prompt-user` 只支持 managed command rules；写回 network rule 的 amend 路径会拒绝它。[E: codex-rs/execpolicy/src/amend.rs:109]
- `core` 启动 session 时会对用户默认 policy 文件做一次性 `prefix_rule_migration`，删除旧版写入、现已不再提供的 allow 前缀（marker `.sandbox_migration`）。[E: codex-rs/core/src/session/mod.rs:1005][E: codex-rs/execpolicy/src/sandbox_migration.rs:10][E: codex-rs/execpolicy/src/sandbox_migration.rs:16]

## Sources

- `codex-rs/execpolicy/src/parser.rs`
- `codex-rs/execpolicy-rules/src/policy.rs`
- `codex-rs/execpolicy-rules/src/decision.rs`
- `codex-rs/execpolicy-rules/src/rule.rs`
- `codex-rs/execpolicy/src/lib.rs`
- `docs/execpolicy.md`

## 相关

- `subsys.core.approval-policy`
- `subsys.exec-sandbox.shell-parsing`
