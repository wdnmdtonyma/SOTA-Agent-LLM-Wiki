# Codex wiki 增量刷新令（1cc7e23612 → c38deaad74）

规范以 `../conventions.md` 为准。源码在仓库 `codex/`（相对本 wiki `../../../codex/`），已 checkout 到 target
`c38deaad741577294d6fc4769532ec6c3d07dc79`；base 是 `1cc7e2361237ce7244430ee1d581c77f95c57ac8`（4198 commits，不要通读全 diff）。

## 现状
机械 rebase 已跑过：逐字匹配到的 `[E: path:line]` 已移到 target 行号。匹配不到的约 3000 条**仍是 base 行号**，
需要你处理。找出本批里这些陈旧锚点（拿 base 与 target 对应行比对）：它们正是代码变过、正文可能已经过时的地方。
注意逐字匹配对短行（`}`、空行、常见字段名）可能配错，load-bearing 锚点要看一眼。

## 每页做法（一页做完再做下一页）
1. 读节点，用 `git -C codex diff 1cc7e23612 c38deaad74 -- <source 路径>` 或直接 grep/分段读源码，查论断是否仍成立。
2. 修掉假话、删掉已移除的东西、补上本页范围内的重要新增；修正行号；失效的 source 路径改到新位置。不整页重写无关内容。
3. catalog 页逐实例重数。
4. 页内锚点全部指向真实且相关的行、正文已核对后，才把 `updated:` 改为 `c38deaad74`。没做完的页保留旧值。
5. 核不清的降为 `[I]/[U]`，不要猜。

## 纪律
- 只改你这批的节点文件。不改 index.json、llms.txt、README.md、reference/uncertainty.md、tools/、别批节点、源码。
- 不新建节点、不起 subagent、不 commit。发现值得单独成页的新子系统，在最终回复里报一行。
- 省额度：分段读大文件，用脚本批量算行号，不要把整个 diff 打到输出里。
- `node tools/lint.mjs` 只看自己页面的报错；“updated ≠ index 顶层 updated” 这一类忽略（主会话最后统一）。
- 未跑 Rust 测试，不要宣称通过。
- 最终回复 ≤ 15 行：完成页数、未完成页、重大架构变化（每条一行）、建议新节点、[U] 项。
