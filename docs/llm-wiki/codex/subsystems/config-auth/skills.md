---
id: subsys.config-auth.skills
title: Skills 系统
kind: subsystem
tier: T2
source: [codex-rs/ext/skills/src/loader/mod.rs, codex-rs/ext/skills/src/loader/discovery.rs, codex-rs/ext/skills/src/loader/namespace.rs, codex-rs/ext/skills/src/loader/host.rs, codex-rs/ext/skills/src/loader/host_merge.rs, codex-rs/ext/skills/src/host_roots.rs, codex-rs/ext/skills/src/host_outcome.rs, codex-rs/ext/skills/src/host_prompt.rs, codex-rs/ext/skills/src/catalog_prompt.rs, codex-rs/ext/skills/src/extension.rs, codex-rs/ext/skills/src/render.rs, codex-rs/ext/skills/src/render_observability.rs, codex-rs/ext/skills/src/state.rs, codex-rs/ext/skills/src/telemetry.rs, codex-rs/ext/skills/src/world_state.rs, codex-rs/ext/skills/src/tools/list.rs, codex-rs/ext/skills/src/tools/read.rs, codex-rs/ext/skills/src/provider/executor.rs, codex-rs/ext/skills/src/catalog.rs, codex-rs/ext/skills/src/tools/mod.rs, codex-rs/skills/src/parser.rs, codex-rs/core/src/context/world_state/mod.rs, codex-rs/plugin-materialization/src/manifest.rs, codex-rs/plugin-materialization/src/agent_plugin_manifest.rs, codex-rs/utils/plugins/src/plugin_namespace.rs, codex-rs/skills/src/lib.rs, codex-rs/skills/src/model.rs, codex-rs/skills/src/selection.rs, docs/skills.md]
symbols: [SkillMetadata, HostSkillRoot, SkillLoadOutcome, SkillDiscovery, SkillNamespaceResolver, discover_skills, collect_explicit_skill_mentions, HostSkillsCatalogInWorldState, SkillsExtension, skill_metadata_budget, render_available_skills, render_combined_available_skills, CatalogSurface, ListTool, ReadTool, ExecutorSkillProvider, install_system_skills, ext.skills::SkillInstructions]
related: [spine.extension-system, subsys.config-auth.plugins, subsys.config-auth.config-loading, subsys.core.instruction-assembly, config.skills-plugins-features]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Codex skills 系统的 ownership 已拆开：`core-skills` crate 已删除。`codex-rs/skills` 持有 metadata model、frontmatter 解析、explicit mention selection、implicit invocation 与 embedded system-skills 安装；`ext/skills` 持有 host root discovery、loader/namespace、provider catalog、model-visible rendering、WorldState/turn-input 投影、resource tools 与预算观测。[E: codex-rs/skills/src/model.rs:8][E: codex-rs/skills/src/selection.rs:44][E: codex-rs/ext/skills/src/host_roots.rs:61][E: codex-rs/ext/skills/src/extension.rs:193][E: codex-rs/ext/skills/src/extension.rs:262][E: codex-rs/ext/skills/src/render.rs:650][E: codex-rs/ext/skills/src/world_state.rs:14]

## 能回答的问题

- skills 会从哪些 roots 发现？
- plugin skills 如何 namespace 化？
- `SKILL.md` frontmatter、optional metadata 和 product restrictions 如何解析？
- available-skills prompt 如何控制预算和排序？
- 显式 skill injection 和隐式 skill listing 有什么区别？
- embedded system skills 如何安装到 `$CODEX_HOME/skills/.system`？

## 职责边界

skills 节点覆盖 root discovery、metadata parsing、prompt rendering、explicit injection 和 embedded system skills 安装。`docs/skills.md` 只是链接到 OpenAI developer docs，不是源码级 schema。[E: docs/skills.md:3]

Plugin manifest 的 skills root 声明由 `subsys.config-auth.plugins` 覆盖；本节点只解释 plugin roots 进入 skill loader 后如何 namespace 和发现。

## 数据模型

`SkillMetadata` 位于 `codex-rs/skills`，包含 name、description、short_description、interface、dependencies、policy、path_to_skills_md、scope、plugin_id 和 remote_plugin_id；没有独立 `model` field。`allows_implicit_invocation()` 在 policy field 缺失时默认允许隐式调用。[E: codex-rs/skills/src/model.rs:8][E: codex-rs/skills/src/model.rs:9][E: codex-rs/skills/src/model.rs:10][E: codex-rs/skills/src/model.rs:11][E: codex-rs/skills/src/model.rs:12][E: codex-rs/skills/src/model.rs:13][E: codex-rs/skills/src/model.rs:14][E: codex-rs/skills/src/model.rs:16][E: codex-rs/skills/src/model.rs:17][E: codex-rs/skills/src/model.rs:18][E: codex-rs/skills/src/model.rs:19][E: codex-rs/skills/src/model.rs:23]

`SkillPolicy` 支持 `allow_implicit_invocation` 和 product restrictions。host merge 会按当前 product 过滤 skills；`SkillPolicy` 上仍有 TODO，说明 selection/injection 路径不应只依赖 parse-and-store。[E: codex-rs/skills/src/model.rs:64][E: codex-rs/skills/src/model.rs:65][E: codex-rs/skills/src/model.rs:66][E: codex-rs/ext/skills/src/loader/host_merge.rs:208]

`SkillLoadOutcome` 在 `ext/skills`：保存 loaded skills、parse errors、disabled paths、skill roots、path-to-root map、skill-specific file systems 和 implicit lookup indexes；helper 会按 disabled path 判断 skill 是否可用。[E: codex-rs/ext/skills/src/host_outcome.rs:25][E: codex-rs/ext/skills/src/host_outcome.rs:28][E: codex-rs/ext/skills/src/host_outcome.rs:62][E: codex-rs/ext/skills/src/host_outcome.rs:63]

## Root discovery

`resolve_skill_roots` 从 config layer stack、plugin skill roots、extra skill roots 和 repo `.agents/skills` 组合 root list,最后按 path 去重。[E: codex-rs/ext/skills/src/host_roots.rs:61][E: codex-rs/ext/skills/src/host_roots.rs:103][E: codex-rs/ext/skills/src/host_roots.rs:105][E: codex-rs/ext/skills/src/host_roots.rs:110][E: codex-rs/ext/skills/src/host_roots.rs:115][E: codex-rs/ext/skills/src/host_roots.rs:124]

Config layer roots 中,Project layer 贡献 repo-scoped `.codex/skills`;User layer 贡献 `$CODEX_HOME/skills`、`$HOME/.agents/skills` 和 embedded system cache root;System layer 贡献 admin-scoped skills 目录。[E: codex-rs/ext/skills/src/host_roots.rs:142][E: codex-rs/ext/skills/src/host_roots.rs:146][E: codex-rs/ext/skills/src/host_roots.rs:151][E: codex-rs/ext/skills/src/host_roots.rs:155][E: codex-rs/ext/skills/src/host_roots.rs:162][E: codex-rs/ext/skills/src/host_roots.rs:170][E: codex-rs/ext/skills/src/host_roots.rs:174][E: codex-rs/ext/skills/src/host_roots.rs:177]

Repo `.agents/skills` discovery 会基于 project root markers 找到 project root 到 cwd 之间的 dirs，并以最多 8 个并发 metadata probes 检查这些 roots；project-root marker 的 ancestor probes 也使用同一并发上限。[E: codex-rs/ext/skills/src/host_roots.rs:30][E: codex-rs/ext/skills/src/host_roots.rs:193][E: codex-rs/ext/skills/src/host_roots.rs:357][E: codex-rs/ext/skills/src/host_roots.rs:418]

Plugin roots 会带 `plugin_id`、`plugin_namespace` 和 `plugin_root`，进入 loader 后以 User scope 参与发现；`SkillNamespaceResolver` 每轮 scan 一次性解析相关 manifest，precedence 是显式 namespace > 最深 nested-plugin/symlink root > scan root inherited namespace，避免为 sibling skills 重复 ancestor probes。[E: codex-rs/ext/skills/src/loader/host.rs:67][E: codex-rs/ext/skills/src/loader/host.rs:86][E: codex-rs/ext/skills/src/loader/namespace.rs:35][E: codex-rs/ext/skills/src/loader/namespace.rs:151]

本地主机 plugin discovery 现在先检查 root `plugin.json`：带 Agent Plugins schema 的文件优先于 legacy nested manifests；parser 的 compatibility projection 默认把 skills root 设为 `./skills`，并可叠加 `.codex-plugin/plugin.json` overlay。没有 Agent Plugins schema 的 root file 不会遮蔽 legacy paths。[E: codex-rs/utils/plugins/src/plugin_namespace.rs:38][E: codex-rs/utils/plugins/src/plugin_namespace.rs:48][E: codex-rs/utils/plugins/src/plugin_namespace.rs:58][E: codex-rs/plugin-materialization/src/agent_plugin_manifest.rs:169]

## File discovery 与 parsing

`discover_skills` 通过 executor filesystem 的 `walk` 做一次 inventory，限制 depth 6、directory 2000、entry 20000；walk error/truncation 会变成 warning。user/admin/repo roots 跟随 directory symlink，system root 忽略，hidden directories 默认 prune；发现 `SKILL.md`、`agents/openai.yaml` 与嵌套 plugin roots 后再进入 parse。[E: codex-rs/ext/skills/src/loader/discovery.rs:21][E: codex-rs/ext/skills/src/loader/discovery.rs:85][E: codex-rs/ext/skills/src/loader/discovery.rs:94][E: codex-rs/ext/skills/src/loader/discovery.rs:95][E: codex-rs/ext/skills/src/loader/discovery.rs:96][E: codex-rs/ext/skills/src/loader/mod.rs:27][E: codex-rs/ext/skills/src/loader/host.rs:168][E: codex-rs/ext/skills/src/loader/host.rs:178]

`parse_skill_file` 并行读取 `SKILL.md` 与 optional metadata；同一 root 最多并发 64 个 skill load，namespace resolution 与全部 skill parse 也并行 join。frontmatter 要求 YAML delimiters，缺少 name 时用父目录名。[E: codex-rs/ext/skills/src/loader/discovery.rs:22][E: codex-rs/ext/skills/src/loader/host.rs:262][E: codex-rs/ext/skills/src/loader/host.rs:323][E: codex-rs/ext/skills/src/loader/host.rs:325][E: codex-rs/ext/skills/src/loader/host.rs:359][E: codex-rs/ext/skills/src/loader/host.rs:378][E: codex-rs/skills/src/parser.rs:33][E: codex-rs/skills/src/parser.rs:44][E: codex-rs/skills/src/parser.rs:48]

多个 roots 的扫描共享 semaphore，并在单次 load 内最多 `MAX_CONCURRENT_ROOT_SCANS=8` 个 unordered scan；完成后按原 root index 排序再 merge，因此并发不会改变 root precedence。plugin load 可复用 `PluginSkillSnapshots`，避免同一 plugin skill root 再扫一次。[E: codex-rs/ext/skills/src/loader/mod.rs:20][E: codex-rs/ext/skills/src/loader/host_merge.rs:198][E: codex-rs/ext/skills/src/loader/host_merge.rs:201]

Loaded metadata 会经过 length validation，最终 `SkillMetadata` 保存 resolved canonical skill path、scope、plugin_id 和 remote_plugin_id。[E: codex-rs/ext/skills/src/loader/host.rs:359][E: codex-rs/ext/skills/src/loader/host.rs:403]

## Prompt rendering 与 injection

available-skills rendering 在 `ext/skills`。`render_available_skills` 只取 model-visible entries，支持 core-compatible/extension-compatible description 与排序策略；发生预算压力时会比较 absolute path 与 aliased root 两种布局并选择信息保留更好的版本。[E: codex-rs/ext/skills/src/render.rs:38][E: codex-rs/ext/skills/src/render.rs:107][E: codex-rs/ext/skills/src/render.rs:650][E: codex-rs/ext/skills/src/render.rs:685]

显式 injection 不再走已删除的 `core-skills::build_skill_injections`。`collect_explicit_skill_mentions` 先处理 structured `UserInput::Skill`，再扫描文本里的 `$skill-name`，显式 links 按 path 解析，plain names 只有不歧义时才采用。[E: codex-rs/skills/src/selection.rs:44][E: codex-rs/skills/src/selection.rs:63][E: codex-rs/skills/src/selection.rs:97]

host 路径由 `HostSkillsSnapshot::load_skill_prompts` 读取 `SKILL.md` 并输出 user-role `SkillInstructions` fragment；读取失败只产生 warning，不阻断整个 turn。extension turn-input 路径则通过 `read_main_prompt` 注入同一 fragment 类型。[E: codex-rs/ext/skills/src/host_prompt.rs:70][E: codex-rs/ext/skills/src/host_prompt.rs:95][E: codex-rs/ext/skills/src/host_prompt.rs:104][E: codex-rs/ext/skills/src/extension.rs:549]

当 skills extension 已把 host catalog 投影进 WorldState 时，`HostSkillsCatalogInWorldState` marker 用来抑制 legacy thread-start catalog，避免同一 catalog 重复注入；显式 host prompt 还有单独的 `InjectedHostSkillPrompts` path set 去重。[E: codex-rs/ext/skills/src/extension.rs:279][E: codex-rs/ext/skills/src/extension.rs:369][E: codex-rs/ext/skills/src/host_prompt.rs:17]

## Ext skills catalog、resource tools 与预算

`skill_metadata_budget` 优先使用 caller 提供的 `max_context_tokens`，并 cap 到 10,000 tokens；否则取 context window 的 2%；未知 context window 时回退到 8,000 characters。超预算时先保留每行的 name/locator，再 round-robin 分配 description 空间；连最小行都放不下才省略条目，并生成 truncation/omission report。[E: codex-rs/ext/skills/src/render.rs:23][E: codex-rs/ext/skills/src/render.rs:24][E: codex-rs/ext/skills/src/render.rs:26][E: codex-rs/ext/skills/src/render.rs:200][E: codex-rs/ext/skills/src/render.rs:204][E: codex-rs/ext/skills/src/render.rs:208][E: codex-rs/ext/skills/src/render.rs:218][E: codex-rs/ext/skills/src/render.rs:223]

catalog 的来源分为 `Host`、`Executor`、`Cloud` 和扩展私有的 `Custom`;原先的 orchestrator authority 现在是 Cloud。[E: codex-rs/ext/skills/src/catalog.rs:11][E: codex-rs/ext/skills/src/catalog.rs:14][E: codex-rs/ext/skills/src/catalog.rs:16][E: codex-rs/ext/skills/src/catalog.rs:18][E: codex-rs/ext/skills/src/catalog.rs:21] 多个 catalog 同时可见时,`render_combined_available_skills` 用同一个 metadata budget 联合分配 executor、cloud 和 host 三类条目,并比较多种 root alias 布局。[E: codex-rs/ext/skills/src/render.rs:685][E: codex-rs/ext/skills/src/render.rs:686][E: codex-rs/ext/skills/src/render.rs:687][E: codex-rs/ext/skills/src/render.rs:692][E: codex-rs/ext/skills/src/render.rs:713] 结果投影到 `skills`、`cloud_skills`、`host_skills` 三个 WorldState sections;core 把 `host_skills` 插到 permissions section 之前。[E: codex-rs/ext/skills/src/world_state.rs:14][E: codex-rs/ext/skills/src/world_state.rs:15][E: codex-rs/ext/skills/src/world_state.rs:16][E: codex-rs/core/src/context/world_state/mod.rs:940][E: codex-rs/core/src/context/world_state/mod.rs:943]

每次 render 按 `ThreadContext`、`ExecutorWorldState`、`CloudWorldState`、`HostWorldState`、`TurnInput` 标记 catalog surface,记录 total/omitted/description truncation;预算 warning 通过 extension event sink 发出。[E: codex-rs/ext/skills/src/render_observability.rs:15][E: codex-rs/ext/skills/src/render_observability.rs:17][E: codex-rs/ext/skills/src/render_observability.rs:18][E: codex-rs/ext/skills/src/render_observability.rs:19][E: codex-rs/ext/skills/src/render_observability.rs:20][E: codex-rs/ext/skills/src/render_observability.rs:21][E: codex-rs/ext/skills/src/render_observability.rs:50][E: codex-rs/ext/skills/src/render_observability.rs:52][E: codex-rs/ext/skills/src/render_observability.rs:53][E: codex-rs/ext/skills/src/extension.rs:600]

`skills.list` 按 authority 列出 model-visible entries,每页最多 20 项、response 最多 512 KiB;provider warnings 只在第一页返回;单项 metadata 过大时省略并附 warning。[E: codex-rs/ext/skills/src/tools/list.rs:35][E: codex-rs/ext/skills/src/tools/list.rs:37][E: codex-rs/ext/skills/src/tools/list.rs:198][E: codex-rs/ext/skills/src/tools/list.rs:207][E: codex-rs/ext/skills/src/tools/list.rs:239][E: codex-rs/ext/skills/src/tools/mod.rs:62]

`skills.read` 校验 package/resource handles,确认 package 可用后读取资源,按 cursor 分页,续页时可复用缓存的 snapshot。工具 JSON 字节数计算改用 `codex_utils_string::serialized_json_bytes`；`page_response` 仅在需要分页时调用一次 `cursor_fingerprint()`（包裹 `value_fingerprint`）。为使 code-mode 回调仍归属发起 turn，`SkillsExtension` 在 step prepare 时把 `Arc<SkillTurnMetrics>` 从 `turn_store` 拷贝到 `step_store`，`SkillAnalytics::from_stores(session_store, thread_store, invocation_store)` 从 `invocation_store` 读取 `SkillTurnMetrics`（其余字段仍取自 `session_store`/`thread_store`；旧 `ActiveSkillTurnMetrics` weak 指针已从 `ext/skills/src/telemetry.rs` 移除）。[E: codex-rs/ext/skills/src/tools/read.rs:167][E: codex-rs/ext/skills/src/tools/read.rs:170][E: codex-rs/ext/skills/src/tools/read.rs:209][E: codex-rs/ext/skills/src/tools/read.rs:308][E: codex-rs/ext/skills/src/tools/read.rs:326][E: codex-rs/ext/skills/src/tools/mod.rs:34][E: codex-rs/ext/skills/src/tools/mod.rs:525][E: codex-rs/ext/skills/src/tools/read.rs:449][E: codex-rs/ext/skills/src/tools/read.rs:593][E: codex-rs/ext/skills/src/extension.rs:315][E: codex-rs/ext/skills/src/extension.rs:316][E: codex-rs/ext/skills/src/tools/mod.rs:139][E: codex-rs/ext/skills/src/tools/mod.rs:153] 另有 `skills.installations` 工具列出同一 package 的全部安装位置。[E: codex-rs/ext/skills/src/tools/read.rs:130][E: codex-rs/ext/skills/src/tools/read.rs:139]

`ExecutorSkillProvider` 的 `list_from_discovery` 从 executor capability discovery snapshot 构造 `Executor` authority 的 catalog;它的 `search()` 返回空结果。[E: codex-rs/ext/skills/src/provider/executor.rs:37][E: codex-rs/ext/skills/src/provider/executor.rs:170][E: codex-rs/ext/skills/src/provider/executor.rs:171][E: codex-rs/ext/skills/src/provider/executor.rs:176][E: codex-rs/ext/skills/src/provider/executor.rs:199]

## Embedded system skills

Bundled system skills 用 `include_dir!` 嵌入，安装目标是 `CODEX_HOME/skills/.system`；安装时写 marker fingerprint，marker 匹配则跳过，否则清理旧目录并写入 embedded dir。[E: codex-rs/skills/src/lib.rs:62][E: codex-rs/skills/src/lib.rs:70][E: codex-rs/skills/src/lib.rs:84][E: codex-rs/skills/src/lib.rs:92][E: codex-rs/skills/src/lib.rs:94][E: codex-rs/skills/src/lib.rs:100]

## Gotchas

- 可发现 metadata 与显式正文注入是两条路径：`ext/skills` catalog renderer 不读取每个 `SKILL.md` 全文；host explicit injection 在 `load_skill_prompts` 中读取正文，extension provider path 则通过 `read_main_prompt` 读取 selected entry。[E: codex-rs/ext/skills/src/render.rs:650][E: codex-rs/ext/skills/src/host_prompt.rs:70][E: codex-rs/ext/skills/src/extension.rs:451]
- Product restriction 过滤不是安装失败；host merge 会从当前 product 的 outcome 中删除不匹配 skills。[E: codex-rs/ext/skills/src/loader/host_merge.rs:203][E: codex-rs/ext/skills/src/loader/host_merge.rs:208][E: codex-rs/skills/src/model.rs:30]
- Embedded system skills cache root 是 `$CODEX_HOME/skills/.system`，不等同于 project `.codex/skills` root。[E: codex-rs/skills/src/lib.rs:70]
- 早期的 `shadow_selection_experiment` 模块已删除;不要再把 dynamic skill selector 描述为现有功能。[I]

## Sources

- `codex-rs/ext/skills/src/loader/mod.rs`
- `codex-rs/ext/skills/src/loader/discovery.rs`
- `codex-rs/ext/skills/src/loader/namespace.rs`
- `codex-rs/ext/skills/src/loader/host.rs`
- `codex-rs/ext/skills/src/loader/host_merge.rs`
- `codex-rs/ext/skills/src/host_roots.rs`
- `codex-rs/ext/skills/src/host_outcome.rs`
- `codex-rs/ext/skills/src/host_prompt.rs`
- `codex-rs/ext/skills/src/catalog_prompt.rs`
- `codex-rs/ext/skills/src/extension.rs`
- `codex-rs/ext/skills/src/render.rs`
- `codex-rs/ext/skills/src/render_observability.rs`
- `codex-rs/ext/skills/src/state.rs`
- `codex-rs/ext/skills/src/telemetry.rs`
- `codex-rs/ext/skills/src/world_state.rs`
- `codex-rs/ext/skills/src/tools/list.rs`
- `codex-rs/ext/skills/src/tools/read.rs`
- `codex-rs/ext/skills/src/provider/executor.rs`
- `codex-rs/ext/skills/src/catalog.rs`
- `codex-rs/ext/skills/src/tools/mod.rs`
- `codex-rs/skills/src/parser.rs`
- `codex-rs/core/src/context/world_state/mod.rs`
- `codex-rs/plugin-materialization/src/manifest.rs`
- `codex-rs/plugin-materialization/src/agent_plugin_manifest.rs`
- `codex-rs/utils/plugins/src/plugin_namespace.rs`
- `codex-rs/skills/src/lib.rs`
- `codex-rs/skills/src/model.rs`
- `codex-rs/skills/src/selection.rs`
- `docs/skills.md`

## 相关

- `subsys.config-auth.plugins`: plugin manifest 如何声明 skill roots。
- `subsys.config-auth.config-loading`: config layers 如何提供 skill root folders。
- `subsys.core.instruction-assembly`: rendered skills 如何进入 model-facing prompt。
- [Ext 扩展插件系统](../../spine/extension-system.md): skills extension 如何注册 discovery/catalog/provider 工具面。
