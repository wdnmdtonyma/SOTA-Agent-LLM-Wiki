---
id: subsys.tui.keybinding-matching
title: 键位匹配
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/keys.ts
  - packages/tui/src/keybindings.ts
symbols:
  - matchesKey
  - KeybindingsManager
  - TUI_KEYBINDINGS
related:
  - subsys.tui.key-parsing
  - ref.tui.keybinding-actions
  - subsys.coding-agent.keybindings
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 键位匹配(keybinding matching)把 terminal raw input data 与 typed `KeyId` chord、再与 namespaced action id 连接起来: `matchesKey(data, keyId)` 判断一个具体 key 是否命中, `KeybindingsManager.matches(data, action)` 判断一个动作的 resolved keys 是否任一命中。

## 能回答的问题

- `ctrl+c`、`shift+enter`、`alt+left` 这类 `KeyId` 字符串怎样被解析成 modifier mask 和 base key?
- `matchesKey()` 如何同时兼容 Kitty keyboard protocol、xterm modifyOtherKeys 和 legacy terminal escape/control sequences?
- `KeybindingsManager` 如何把 `TUI_KEYBINDINGS` defaults 与 user bindings 合成 effective bindings?
- TUI 默认 action id 有哪些 namespace, 它们和 raw key matching 的边界在哪里?
- keybinding conflicts 是怎样记录的, 为什么默认键位重复不一定在 TUI manager 里算冲突?
- coding-agent 的 product-level keybindings 如何复用 TUI 层的 matching semantics?

## 职责边界

`packages/tui/src/keys.ts` 负责 key identifier grammar、terminal sequence parsing 和 raw input matching;它导出 `KeyId`、`Key` helper、`matchesKey()`、`parseKey()`、Kitty protocol 状态函数等键盘基础 API [E: packages/tui/src/keys.ts:31] [E: packages/tui/src/keys.ts:38] [E: packages/tui/src/keys.ts:152] [E: packages/tui/src/keys.ts:163] [E: packages/tui/src/keys.ts:909] [E: packages/tui/src/keys.ts:1344]。`packages/tui/src/keybindings.ts` 负责 action registry、默认 TUI action definitions、user binding resolution、conflict reporting 和全局 manager singleton [E: packages/tui/src/keybindings.ts:7] [E: packages/tui/src/keybindings.ts:71] [E: packages/tui/src/keybindings.ts:231] [E: packages/tui/src/keybindings.ts:309]。

本节点讲 "raw data 是否命中某个 key/action";不展开 `parseKey()` 的完整 CSI-u parser 细节, 该细节属于 [subsys.tui.key-parsing](key-parsing.md) [I]。本节点也不逐项解释每个 TUI action 的用户含义, 逐项目录属于 [ref.tui.keybinding-actions](../../reference/keybinding-actions.md) [I]。

## 关键文件

- `packages/tui/src/keys.ts`: 定义 `KeyId`、modifier bit mask、legacy sequence tables、Kitty / modifyOtherKeys matching helpers、`matchesKey()` 和 `parseKey()` [E: packages/tui/src/keys.ts:141] [E: packages/tui/src/keys.ts:297] [E: packages/tui/src/keys.ts:298] [E: packages/tui/src/keys.ts:299] [E: packages/tui/src/keys.ts:300] [E: packages/tui/src/keys.ts:400] [E: packages/tui/src/keys.ts:426] [E: packages/tui/src/keys.ts:440] [E: packages/tui/src/keys.ts:718] [E: packages/tui/src/keys.ts:785] [E: packages/tui/src/keys.ts:909] [E: packages/tui/src/keys.ts:1344]。
- `packages/tui/src/keybindings.ts`: 定义 `Keybindings` interface、`TUI_KEYBINDINGS`、`normalizeKeys()`、`KeybindingsManager` 和 global `getKeybindings()` / `setKeybindings()` [E: packages/tui/src/keybindings.ts:7] [E: packages/tui/src/keybindings.ts:71] [E: packages/tui/src/keybindings.ts:217] [E: packages/tui/src/keybindings.ts:231] [E: packages/tui/src/keybindings.ts:311] [E: packages/tui/src/keybindings.ts:315]。

## 数据模型

`KeyId` 是 base key 或带 modifier prefix 的 template literal union;base key 包括 letter、digit、symbol 和 special key, modifier name 限定为 `ctrl`、`shift`、`alt`、`super` [E: packages/tui/src/keys.ts:46] [E: packages/tui/src/keys.ts:74] [E: packages/tui/src/keys.ts:76] [E: packages/tui/src/keys.ts:109] [E: packages/tui/src/keys.ts:141] [E: packages/tui/src/keys.ts:142] [E: packages/tui/src/keys.ts:144] [E: packages/tui/src/keys.ts:152]。`Key` helper 用常量和函数生成 typed `KeyId`, 例如 `Key.escape`、`Key.ctrl("c")`、`Key.ctrlShift("p")` [E: packages/tui/src/keys.ts:163] [E: packages/tui/src/keys.ts:165] [E: packages/tui/src/keys.ts:230] [E: packages/tui/src/keys.ts:236]。

`matchesKey()` 先用 `parseKeyId()` 把 key id lower-case 后按 `MODIFIER_NAMES`（`shift`/`alt`/`ctrl`/`super`）逐个消费前缀，拒绝重复 modifier 与非裸 `"+"` 的多余 `+`，剩余部分作为 base key [E: packages/tui/src/keys.ts:294] [E: packages/tui/src/keys.ts:870] [E: packages/tui/src/keys.ts:873] [E: packages/tui/src/keys.ts:875] [E: packages/tui/src/keys.ts:878] [E: packages/tui/src/keys.ts:882]。随后 `matchesKey()` 把这些 flags 叠成 bit mask: `shift=1`、`alt=2`、`ctrl=4`、`super=8` [E: packages/tui/src/keys.ts:297] [E: packages/tui/src/keys.ts:298] [E: packages/tui/src/keys.ts:299] [E: packages/tui/src/keys.ts:300] [E: packages/tui/src/keys.ts:914] [E: packages/tui/src/keys.ts:915] [E: packages/tui/src/keys.ts:916] [E: packages/tui/src/keys.ts:917] [E: packages/tui/src/keys.ts:918]。

`Keybindings` 是可 declaration merging 的 global keybinding registry, TUI 基础动作使用 `tui.editor.*`、`tui.input.*`、`tui.select.*` 与 `tui.altScreen.*` namespace [E: packages/tui/src/keybindings.ts:7] [E: packages/tui/src/keybindings.ts:9] [E: packages/tui/src/keybindings.ts:33] [E: packages/tui/src/keybindings.ts:38] [E: packages/tui/src/keybindings.ts:45] [E: packages/tui/src/keybindings.ts:58]。`KeybindingDefinition.defaultKeys` 支持单个 `KeyId` 或 `KeyId[]`, user config 也支持 action id 到 `KeyId | KeyId[] | undefined` 的映射 [E: packages/tui/src/keybindings.ts:63] [E: packages/tui/src/keybindings.ts:64] [E: packages/tui/src/keybindings.ts:69]。

`TUI_KEYBINDINGS` 是 TUI 层默认 action definitions, 当前源码有 47 个 `tui.*` action（23 editor + 4 input + 6 select + 14 altScreen），其中 `tui.editor.deleteCharBackward` 默认包含 `["backspace", "shift+backspace"]`，`tui.editor.deleteCharForward` 默认包含 `["delete", "shift+delete", "ctrl+d"]` [E: packages/tui/src/keybindings.ts:71] [E: packages/tui/src/keybindings.ts:72] [E: packages/tui/src/keybindings.ts:117] [E: packages/tui/src/keybindings.ts:121] [E: packages/tui/src/keybindings.ts:143] [E: packages/tui/src/keybindings.ts:147] [E: packages/tui/src/keybindings.ts:160] [E: packages/tui/src/keybindings.ts:209]。该文件另导出 `getSelectPageIndex()`，供列表组件按 `tui.select.pageUp`/`pageDown` 计算钳位后的目标下标 [E: packages/tui/src/keybindings.ts:327]。`tui.altScreen.previousPrompt` / `nextPrompt` 的 defaultKeys 现为 `ctrl+shift+up`+`ctrl+up` 与 `ctrl+shift+down`+`ctrl+down` [E: packages/tui/src/keybindings.ts:185] [E: packages/tui/src/keybindings.ts:189]。`tui.editor.cursorLineStart` / `cursorLineEnd` 的 defaultKeys 是 `home`+`ctrl+a` 与 `end`+`ctrl+e`。`tui.altScreen.top` / `bottom` 的 defaultKeys 是 `ctrl+home` / `ctrl+end`，fullscreen 滚到 viewport 顶/底用这两项；裸 `home` / `end` 是 editor 行首/行尾。[E: packages/tui/src/keybindings.ts:99] [E: packages/tui/src/keybindings.ts:103] [E: packages/tui/src/keybindings.ts:208] [E: packages/tui/src/keybindings.ts:209] `matchesKey()` 对 base key `home` / `end` 仍走 legacy sequence 与 Kitty functional codepoint，modifier 非 0 时再比 modifier sequence；动作绑哪一个 key id 由 `defaultKeys` 决定。[E: packages/tui/src/keys.ts:1085] [E: packages/tui/src/keys.ts:1086] [E: packages/tui/src/keys.ts:1092] [E: packages/tui/src/keys.ts:1097] 该对象用 `as const satisfies KeybindingDefinitions` 约束每项 shape [E: packages/tui/src/keybindings.ts:210]。

## 控制流

1. 调用方通过 `getKeybindings()` 获取全局 manager;如果还没有设置过 global manager, TUI 会用 `new KeybindingsManager(TUI_KEYBINDINGS)` 创建默认 manager [E: packages/tui/src/keybindings.ts:315] [E: packages/tui/src/keybindings.ts:316] [E: packages/tui/src/keybindings.ts:317]。由于 manager 暴露的是 `matches(data, action)` 布尔查询, 具体 UI context 可以自行决定要查询哪些 action [E: packages/tui/src/keybindings.ts:270] [I]。
2. `KeybindingsManager` constructor 保存 definitions 与 user bindings, 然后调用 `rebuild()` 生成 `keysById` 和 `conflicts` [E: packages/tui/src/keybindings.ts:237] [E: packages/tui/src/keybindings.ts:238] [E: packages/tui/src/keybindings.ts:239] [E: packages/tui/src/keybindings.ts:240]。
3. `rebuild()` 先扫描 `userBindings`;未知 action id 会被跳过, 已知 action 的 user keys 会经过 `normalizeKeys()` 去重后进入 `userClaims` [E: packages/tui/src/keybindings.ts:247] [E: packages/tui/src/keybindings.ts:248] [E: packages/tui/src/keybindings.ts:249] [E: packages/tui/src/keybindings.ts:250] [E: packages/tui/src/keybindings.ts:223] [E: packages/tui/src/keybindings.ts:225]。
4. `rebuild()` 只把同一个 user-provided key 被多个 action claim 的情况加入 `conflicts`;默认键位之间的重复不会进入 `userClaims`, 因而不会由这里记录为 conflict [E: packages/tui/src/keybindings.ts:247] [E: packages/tui/src/keybindings.ts:257] [E: packages/tui/src/keybindings.ts:258] [E: packages/tui/src/keybindings.ts:259] [I]。
5. 对每个 definition, `rebuild()` 若没有 user override 就使用 `definition.defaultKeys`, 若有 override 就使用 user keys;最终写入 `keysById` [E: packages/tui/src/keybindings.ts:263] [E: packages/tui/src/keybindings.ts:264] [E: packages/tui/src/keybindings.ts:265] [E: packages/tui/src/keybindings.ts:266]。
6. `KeybindingsManager.matches(data, action)` 取出 action 的 resolved keys, 逐个调用 `matchesKey(data, key)`, 任一 key 命中即返回 true [E: packages/tui/src/keybindings.ts:270] [E: packages/tui/src/keybindings.ts:271] [E: packages/tui/src/keybindings.ts:272] [E: packages/tui/src/keybindings.ts:273] [E: packages/tui/src/keybindings.ts:275]。
7. `matchesKey(data, keyId)` 在 special key switch 中优先处理 escape、space、tab、enter、backspace、functional keys、arrows 和 function keys;这些分支混合 raw bytes、legacy sequence tables、Kitty CSI-u 和 modifyOtherKeys matching helper [E: packages/tui/src/keys.ts:920] [E: packages/tui/src/keys.ts:925] [E: packages/tui/src/keys.ts:927] [E: packages/tui/src/keys.ts:942] [E: packages/tui/src/keys.ts:954] [E: packages/tui/src/keys.ts:972] [E: packages/tui/src/keys.ts:1029] [E: packages/tui/src/keys.ts:1070] [E: packages/tui/src/keys.ts:1139] [E: packages/tui/src/keys.ts:1217]。
8. 如果 base key 是单个 letter、digit 或 known symbol, `matchesKey()` 用 codepoint 与 raw control-character rules 处理 printable keys;plain key 可直接匹配 raw char, modified key 主要走 Kitty 或 modifyOtherKeys, legacy `alt+letter/digit` 和 `ctrl+alt+key` 仅在 Kitty protocol inactive 时使用 ESC-prefixed forms [E: packages/tui/src/keys.ts:1238] [E: packages/tui/src/keys.ts:1244] [E: packages/tui/src/keys.ts:1251] [E: packages/tui/src/keys.ts:1256] [E: packages/tui/src/keys.ts:1272] [E: packages/tui/src/keys.ts:1281] [E: packages/tui/src/keys.ts:1200]。

## 匹配语义

Kitty matching 由 `matchesKittySequence()` 完成:它先 `parseKittySequence(data)`, 再把 actual modifier 与 expected modifier 去掉 lock mask 后比较;除了物理码点与全部 modifier 精确一致外,还支持逻辑 shifted symbol 匹配（如 Kitty 以 `Shift` + `=` 报告 `+` 时经 `getLogicalShiftedSymbolCandidate()` 消费隐式 `Shift` 匹配 `+`,同时保留 `ctrl`/`alt`/`super` 并维持 `shift+=` 物理写法有效）[E: packages/tui/src/keys.ts:389] [E: packages/tui/src/keys.ts:718] [E: packages/tui/src/keys.ts:719] [E: packages/tui/src/keys.ts:721] [E: packages/tui/src/keys.ts:722] [E: packages/tui/src/keys.ts:734] [E: packages/tui/src/keys.ts:740] [E: packages/tui/src/keys.ts:748]。codepoint 比较会先 normalize keypad/functional equivalents 和 shifted letter identity, 因而例如带 shift 的大写 letter identity 会回落到小写 codepoint 参与比较 [E: packages/tui/src/keys.ts:347] [E: packages/tui/src/keys.ts:377] [E: packages/tui/src/keys.ts:381] [E: packages/tui/src/keys.ts:724] [E: packages/tui/src/keys.ts:728]。

Kitty alternate/base layout key 只在 parsed codepoint 不是 Latin letter、known symbol 时作为 fallback;源码注释解释这是为了让非 Latin layout 的 `Ctrl+<physical c>` 能匹配 `ctrl+c`, 同时避免 Dvorak/Colemak/xremap 这类 remapped layout 把已识别的 letter/symbol 错配到物理 QWERTY 位置 [E: packages/tui/src/keys.ts:762] [E: packages/tui/src/keys.ts:762] [E: packages/tui/src/keys.ts:762] [E: packages/tui/src/keys.ts:762] [E: packages/tui/src/keys.ts:764] [E: packages/tui/src/keys.ts:765] [E: packages/tui/src/keys.ts:766] [I]。

xterm modifyOtherKeys matching 使用 `CSI 27 ; modifiers ; keycode ~` 形式, `parseModifyOtherKeysSequence()` 解析出 codepoint 和 `modifier = modValue - 1`, `matchesModifyOtherKeys()` 要求 codepoint 与 modifier 完全相等 [E: packages/tui/src/keys.ts:772] [E: packages/tui/src/keys.ts:773] [E: packages/tui/src/keys.ts:775] [E: packages/tui/src/keys.ts:776] [E: packages/tui/src/keys.ts:777] [E: packages/tui/src/keys.ts:785] [E: packages/tui/src/keys.ts:788]。printable modifyOtherKeys 通过 `matchesPrintableModifyOtherKeys()` 比较 shifted letter identity 和逻辑 `SHIFTED_SYMBOL_KEYS`, 并已不再拒绝 `expectedModifier === 0`, plain printable 分支亦会调用它 [E: packages/tui/src/keys.ts:292] [E: packages/tui/src/keys.ts:842] [E: packages/tui/src/keys.ts:847] [E: packages/tui/src/keys.ts:850] [E: packages/tui/src/keys.ts:1290]。

Legacy matching 是显式序列表和 raw byte rules 的组合: arrows、home/end、insert/delete、page up/down、function keys 等有 `LEGACY_KEY_SEQUENCES`;shift/ctrl variants 有独立表;ctrl+letter/symbol 使用 `rawCtrlChar()` 的 `code & 0x1f` 规则 [E: packages/tui/src/keys.ts:400] [E: packages/tui/src/keys.ts:426] [E: packages/tui/src/keys.ts:440] [E: packages/tui/src/keys.ts:517] [E: packages/tui/src/keys.ts:519] [E: packages/tui/src/keys.ts:825] [E: packages/tui/src/keys.ts:828] [E: packages/tui/src/keys.ts:829]。

Backspace 有一个 terminal-specific heuristic: raw `0x7f` 只匹配 plain backspace;raw `0x08` 在 Windows Terminal local session 中匹配 `ctrl+backspace`, 在其他环境中匹配 plain backspace [E: packages/tui/src/keys.ts:791] [E: packages/tui/src/keys.ts:793] [E: packages/tui/src/keys.ts:806] [E: packages/tui/src/keys.ts:807] [E: packages/tui/src/keys.ts:808] [E: packages/tui/src/keys.ts:809]。

## 设计动机与权衡

匹配层 deliberately accepts multiple terminal encodings for the same semantic key: `enter` can be raw carriage return, legacy numpad enter, Kitty enter, or Kitty keypad enter;`shift+enter` and `alt+enter` also distinguish Kitty-active custom mappings from legacy ESC-prefixed forms [E: packages/tui/src/keys.ts:969] [E: packages/tui/src/keys.ts:972] [E: packages/tui/src/keys.ts:984] [E: packages/tui/src/keys.ts:989] [E: packages/tui/src/keys.ts:1003] [E: packages/tui/src/keys.ts:1008] [E: packages/tui/src/keys.ts:1010] [E: packages/tui/src/keys.ts:1012] [E: packages/tui/src/keys.ts:1013] [E: packages/tui/src/keys.ts:1014] [I]。这让同一个 `KeyId` 可以跨 terminal protocol 命中, 代价是部分 legacy byte sequence 的语义依赖 `_kittyProtocolActive` 与平台环境 [I]。

`KeybindingsManager` 的 conflict model 聚焦 user overrides, 而不是全局动作语义冲突;manager 只提供 per-action `matches(data, action)` 查询, 不在这里做跨 context dispatch [E: packages/tui/src/keybindings.ts:257] [E: packages/tui/src/keybindings.ts:270] [E: packages/tui/src/keybindings.ts:273] [I]。

## Gotcha

- `parseKeyId()` lower-case 整个 key id, 所以 `pageUp` 在 matching switch 中实际以 `pageup` case 处理;`TUI_KEYBINDINGS` 中使用的 `pageUp` / `pageDown` 仍可命中 [E: packages/tui/src/keys.ts:870] [E: packages/tui/src/keys.ts:1109] [E: packages/tui/src/keys.ts:1121] [E: packages/tui/src/keybindings.ts:96] [E: packages/tui/src/keybindings.ts:149] [E: packages/tui/src/keybindings.ts:150]。
- `getResolvedBindings()` 把一个 action 的 resolved keys 序列化回 config shape: 单键返回 string, 多键返回 array, 零键也返回空 array [E: packages/tui/src/keybindings.ts:299] [E: packages/tui/src/keybindings.ts:301] [E: packages/tui/src/keybindings.ts:302] [E: packages/tui/src/keybindings.ts:303]。
- `setUserBindings()` 会替换整份 user binding object 并 rebuild;它不是增量 patch [E: packages/tui/src/keybindings.ts:290] [E: packages/tui/src/keybindings.ts:291] [E: packages/tui/src/keybindings.ts:292]。
- `matchesKey()` 对 `f1` 到 `f12` 现已支持带 modifier 的 Kitty 序列: `modifier === 0` 时先检查 `LEGACY_KEY_SEQUENCES`, 未命中或带 modifier 时统一回落到 `matchesKittySequence(data, FUNCTIONAL_CODEPOINTS[functionKey], modifier)` [E: packages/tui/src/keys.ts:328] [E: packages/tui/src/keys.ts:339] [E: packages/tui/src/keys.ts:1217] [E: packages/tui/src/keys.ts:1229] [E: packages/tui/src/keys.ts:1230] [E: packages/tui/src/keys.ts:1233]。

## 跨包边界

[subsys.coding-agent.keybindings](../coding-agent/keybindings.md) 是 pi-coding-agent 的 product-level layer;本节点 source 只能证实 TUI 层提供可复用的 `KeybindingsManager`, coding-agent 层如何展开 `TUI_KEYBINDINGS`、添加 `app.*` actions、读取/迁移 `keybindings.json` 需在对应节点 source 中核验 [E: packages/tui/src/keybindings.ts:231] [U]。

[subsys.tui.key-parsing](key-parsing.md) 应覆盖 `parseKey()`、`parseKittySequence()`、`parseModifyOtherKeysSequence()` 怎样把 raw data 转成 key id;本节点只在 matching 需要时描述 parser 输出如何参与比较 [E: packages/tui/src/keys.ts:625] [E: packages/tui/src/keys.ts:772] [E: packages/tui/src/keys.ts:1344] [I]。

[ref.tui.keybinding-actions](../../reference/keybinding-actions.md) 应逐项列出 `TUI_KEYBINDINGS` 的 action id、default keys 和 description;本节点只解释这些 definitions 如何被 manager resolve 与 match [E: packages/tui/src/keybindings.ts:71] [E: packages/tui/src/keybindings.ts:263] [E: packages/tui/src/keybindings.ts:270]。

## Sources

- packages/tui/src/keys.ts
- packages/tui/src/keybindings.ts

## 相关

- [subsys.tui.key-parsing](key-parsing.md): TUI raw keyboard sequence 到 canonical key id 的解析子系统。
- [ref.tui.keybinding-actions](../../reference/keybinding-actions.md): `TUI_KEYBINDINGS` 默认 action catalog。
- [subsys.coding-agent.keybindings](../coding-agent/keybindings.md): coding-agent 层 keybinding 行为的对应节点。
