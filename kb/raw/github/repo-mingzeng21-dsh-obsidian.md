---
source: https://github.com/mingzeng21/dsh-obsidian
sourceType: repo
dedup_key: github:mingzeng21/dsh-obsidian
title: dsh-obsidian
fetchedAt: 2026-11-26T16:30:00+08:00
meta:
  stars: "59"
  forks: "2"
  language: TypeScript
  license: MIT
  pushed_at: "2026-11-19"
  size_kb: "407"
  topics: ""
anchors:
  - "README · 它能帮你做什么"
  - "README · 特性"
  - "README · 工作原理"
  - "README · 安装"
---

## 它能帮你做什么

装上 `dsh-obsidian` 后，你的 `dsh` agent 就能直接读写本地 Obsidian vault。插件会在启动时自动
探测你的 vault（或读取你显式配置的路径），然后把 12 个 `obsidian_*` 工具挂载给 agent，覆盖搜索、
读取、写入、追加、移动、删除和反链查询等日常操作。

## 特性

- **零依赖服务器** —— 直接读写 vault 文件系统，无需 Local REST API 社区插件，也无需常驻 MCP server。
- **默认安全** —— 删除只把笔记移入 `.trash/`（可逆）、路径无法越出 vault 根目录、绝不触碰 `.obsidian/`。

## 工作原理

dsh agent 调用 obsidian_* 工具 → VaultAccess 接口 → FsAccess（node:fs + 自研 frontmatter/wikilink 解析，默认）

启动时插件按「显式 `vaultPath` 优先，否则从 `obsidian.json` 自动探测」解析 vault 根目录；
`useCli` 开启且检测到 CLI 时，`property:set`/`property:remove` 委托给 CLI，其余操作始终走 `FsAccess`，
任何 CLI 失败都会静默回退。

## 安装

```sh
dsh plugin --profile web add dsh-obsidian
```
