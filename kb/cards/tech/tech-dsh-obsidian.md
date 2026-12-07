---
id: tech-dsh-obsidian
domain: tech
level: L2
type: capability
title: dsh-obsidian：把 Obsidian vault 直接当知识库，不要 MCP
confidence: 0.8
status: active
relations: {"related_to": ["tech-plugin-boundary"]}
evidence: ["README · 特性", "README · 工作原理", "https://github.com/mingzeng21/dsh-obsidian"]
constraints: {"platform": ["desktop"], "requires": ["obsidian-vault"], "transport": "fs"}
review_due: 2027-05-26
updated: 2026-11-26
source: https://github.com/mingzeng21/dsh-obsidian
---

## 何时命中

想让 agent 读写本地 Obsidian 笔记；不想跑 MCP server 或 Local REST API；需要按标题/别名/反链检索笔记；
担心插件把笔记删掉或改出 vault 之外；**误删了笔记能不能恢复、删除是永久还是可逆**

## 内容

59★ / TypeScript / MIT / 2026-11-19 更新。直接读写 vault 文件系统，挂 12 个 `obsidian_*` 工具
（搜索、读取、写入、追加、移动、删除、反链），**不需要 Local REST API，也不需要常驻 MCP server**。

安全默认值得抄：删除只移入 `.trash/`（可逆）、路径不可越出 vault 根、绝不触碰 `.obsidian/`。

解析顺序：显式 `vaultPath` 优先，否则从 `obsidian.json` 自动探测；`useCli` 开启且检测到 CLI 时，
只有 `property:set`/`property:remove` 走 CLI，其余始终走 `FsAccess`，CLI 失败静默回退。

**边界**：只管读写文件，不做入库提炼、不做重叠检测、不做中文检索优化——那是 kb 层的事，
所以两者是互补而非竞争（见 tech-plugin-boundary）。
