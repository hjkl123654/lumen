<p align="center">
  <img src="brand/banner.svg" alt="Lumen — 本地优先的 AI 第二大脑" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href=".github/workflows/ci.yml"><img src="https://github.com/hjkl123654/lumen/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-22D3EE.svg?style=flat-square" alt="Node.js >= 22.13"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-8B5CF6.svg?style=flat-square" alt="License: MIT"></a>
  <a href="#roadmap"><img src="https://img.shields.io/github/stars/hjkl123654/lumen?style=flat-square&color=F472B6" alt="GitHub Stars"></a>
</p>

<p align="center">
  <strong>本地优先的 AI 第二大脑 —— 离线索引你的笔记、代码、HTML、PDF、截图与剪贴板历史，支持混合语义搜索与带引用的本地 AI 问答。</strong>
</p>

---

## ✨ 核心特性

- **⚡ 关键词 + 语义混合检索**：内置 SQLite FTS5（`trigram` 分词支持中文子串匹配）与本地向量模型（`Xenova/multilingual-e5-small` q8），通过 RRF 算法稳定融合排序。
- **🤖 通用本地 AI 问答与总结（Ollama + OpenAI 兼容）**：支持 **Ollama**（`127.0.0.1:11434`）以及 **LM Studio / llama.cpp / vLLM / Jan**（`127.0.0.1:1234`），流式生成带 `[1]`、`[2]` 可点击引用与安全 `**加粗**` / `` `代码` `` 排版的回答或总结（默认仅允许本地回环地址）。
- **📸 截图 OCR（可选，默认关闭）**：Windows 直接调用系统内置 `Windows.Media.Ocr`（自动清理中文多余字间空格），macOS / Linux 自动调用 `tesseract`，结果自带缩略图预览。
- **📋 剪贴板记忆（可选，默认关闭）**：按天写入本地 Markdown 文件，尊重密码管理器排除标记，自动过滤私钥、JWT、API Token 与高复杂度密码。
- **🔎 高级搜索语法、最近搜索与安全预览**：支持 `"精确短语"`、`-排除词` 以及 `source:` / `ext:` / `tag:` / `since:` / `is:pinned` 行内筛选，采用有界 Top-K 向量扫描与 64 条查询向量 LRU 缓存，提供首页最近搜索记录、最近记忆流、纯 DOM 安全 Markdown 预览及内置笔记删除。
- **🌐 10 语种界面语言库（`web/locales/`，含 RTL）**：内置 `en`、`zh-CN`、`zh-TW`、`ja`、`ko`、`es`、`fr`、`de`、`ru`、`ar`（阿拉伯语从右向左排版）独立 JSON 语种包，自动匹配浏览器语言并在 CI 中校验 100% 键完整度。
- **📸 多语种 OCR 配置**：支持通过 Web UI 或 CLI `--lang` 参数指定截图识别语种（Windows WinRT OCR / Tesseract 自动映射，兼容日文假名字间空格清理）。
- **🌐 浏览器网页剪藏扩展（`extension/`，Manifest V3）**：支持 Chrome / Edge / Brave / Arc，一键将网页正文（自动转纯净 Markdown）、划词选区或书签保存到本地 `~/.lumen/clips/`（支持 `Alt+Shift+L` 快捷键与右键菜单，严格仅限本机回环地址）。
- **🔌 标准 stdio MCP Server（`lumen mcp`）**：零依赖 JSON-RPC 2.0 MCP 服务，可将 Claude Desktop、Cursor 或 Antigravity 直连你的本地第二大脑，提供 10 个工具（`search_memory`、`get_memory`、`related_memories`、`get_backlinks`、`list_recent_memories`、`pin_memory`、`list_tags`、`get_or_create_daily_note`、`add_note`、`memory_status`）和 `lumen://doc/<id>` 资源。
- **🔗 双向反链与 `[[双链]]` 直达导航**：基于 SQLite `document_links` 索引提供预览区反向链接面板、`[[wikilink]]` 点击直开目标笔记（`GET /api/resolve-link`）、`GET /api/backlinks`、`lumen backlinks <docId>`，并在长文档中完整捕获图谱连线。
- **🕸️ 交互式知识图谱与相关记忆**：基于 HTML5 Canvas 的力导向图谱（聚合 `[[双链]]`、共享 `#标签` 与语义质心相似度，已适配明暗双主题），支持拖拽/缩放/悬停高亮/点击预览；同时保留 `GET /api/related` 与 `lumen related <docId>`。
- **🏷️ 自动标签索引（`tag:`）与分屏实时编辑器**：自动提取 YAML frontmatter 与行内 `#tag`（支持中文，自动过滤代码块/标题/色号/URL 片段），提供首页标签云、`GET /api/tags`、`lumen tags`、MCP `list_tags` 以及内置笔记/剪藏的分屏实时预览编辑（`PUT /api/doc` + `Ctrl/Cmd+S`）。
- **📦 便携备份与还原（`lumen export` / `lumen import`）**：支持导出为标准 `lumen-export-v1` JSON 备份，并通过 SHA-256 内容去重还原（支持 `--dry-run` 预览、`GET /api/export`、`POST /api/import` 及侧边栏一键导出/导入）。
- **📸 原生多平台 OCR（可选）**：Windows WinRT (`Windows.Media.Ocr`)、macOS 原生 Vision (`scripts/ocr-worker.swift`) 与 `tesseract` 降级。
- **📅 今日笔记、明暗双主题与拖拽导入**：一键打开/创建 `daily-YYYY-MM-DD.md`（`D` 快捷键、`lumen daily`、MCP `get_or_create_daily_note`），支持暗黑宇宙 / 明亮日间主题切换、拖放 `.md`/`.txt` 或 `.json` 备份导入、快捷键面板（`?`），以及增强版纯 DOM Markdown 渲染（可点击 `[[双链]]`、复选框、引用块、有序列表与分割线）。
- **⭐ 记忆置顶、筛选感知 AI 问答与 `lumen doctor`**：置顶关键记忆（`POST /api/pin`、`is:pinned`、MCP `pin_memory`），支持将 AI 回答一键存为本地笔记，问答自动遵循当前筛选条件，引用胶囊直连应用内预览，并附带 `lumen doctor` 一键体检。
- **🧩 轻量插件 SDK**：把 `.mjs`/`.js` 插件放进 `~/.lumen/plugins/` 即可扩展格式解析或数据源同步（内置 Obsidian `.canvas`、浏览器书签 HTML、RSS/Atom 订阅源与 Readwise/Kindle CSV 高亮 4 个示例）。
- **🖥️ 零必选依赖核心 + 可选 Electron 桌面壳**：核心 CLI/Web 服务零必选依赖；[`desktop/`](desktop/README.md) 提供独立可选的桌面端包装（系统托盘 + `Ctrl/Cmd+Shift+Space` 全局呼出）。
- **🔒 100% 本地与隐私保护**：仅监听 `127.0.0.1`，严格校验 `Host`/`Origin`，提供 HTML CSP 安全头、`ETag` / gzip 静态资源加速、`lumen optimize` 数据库压缩与死链审计，前端全程安全 DOM 渲染，零遥测零上传。

---

## ⚖️ 为什么选择 Lumen？

| 对比项 | **Lumen** | 云端 AI 笔记 | 重型 RAG 栈 |
| --- | :---: | :---: | :---: |
| **100% 本地零上传** | ✅ | ❌ | ⚠️ 通常需 Docker 多服务 |
| **中英文混合检索** | ✅ 内置 FTS5 + e5-small | ⚠️ 依赖云端 | ⚠️ 需额外配置 |
| **截图 OCR 与剪贴板记忆** | ✅ 系统原生 OCR + 密文过滤 | ❌ | ❌ |
| **带引用的本地问答 (Ollama)** | ✅ 流式 `[1]` 引用 | ⚠️ 付费订阅 | ✅ |
| **上手门槛** | **单 Node.js 进程** | 注册登录 | 多容器部署 |

---

## 💻 硬件需求

| 能力 | 推荐配置 | 说明 |
| --- | --- | --- |
| **关键词检索** | 任意 CPU，< 100MB 内存 | 零外部依赖，开箱即用 |
| **语义混合检索** | 普通 CPU，4GB+ 内存 | 使用约 120MB q8 ONNX 模型（`Xenova/multilingual-e5-small`），无需显卡 |
| **本地 AI 问答（Ollama）** | 8GB+ 内存（7–8B 建议 16GB） | 可选；推荐 `qwen2.5:3b` 等轻量模型 |

---

## 🚀 快速开始

需要 **Node.js >= 22.13**（使用内置 `node:sqlite`）。

```bash
# 一键启动中英文示例笔记体验
npm run demo

# 安装可选依赖（本地向量检索 & PDF 解析）
npm install

# 启动 Web UI（默认 http://127.0.0.1:4242）
npm start
```

### 下载本地语义模型（首次约 120MB）

未下载模型时 Lumen 自动以**关键词模式**运行；下载后开启**混合语义检索**：

```bash
node bin/lumen.js model download

# 国内网络可使用镜像源加速：
node bin/lumen.js model download --hf-endpoint https://hf-mirror.com
```

### 常用 CLI 命令

```bash
# 添加文件夹并构建索引
node bin/lumen.js add examples/notes
node bin/lumen.js index

# 混合搜索（支持中英文自然语言与行内筛选）
node bin/lumen.js search "怎么保护个人数据不被上传"
node bin/lumen.js search "ext:md since:7d 咖啡"
node bin/lumen.js search "react faster" --json
node bin/lumen.js recent --limit 10 --source note

# 可选自动记忆（默认关闭，支持 --lang 指定 OCR 语种）
node bin/lumen.js capture screenshots on --lang ja-JP
node bin/lumen.js capture clipboard on
node bin/lumen.js ocr path/to/screenshot.png --lang ja-JP

# 可选 Ollama 本地问答与总结
ollama pull qwen2.5:3b
node bin/lumen.js llm status
node bin/lumen.js ask "怎么保护个人数据不被上传？"
node bin/lumen.js ask "向量数据库" --summarize

# 命令行剪藏网页/书签（也可加载 extension/ 浏览器扩展一键剪藏）
node bin/lumen.js clip https://example.com/article --title "好文收藏" --tags ai,local --note "回头细看"

# MCP Server（对接 Claude Desktop / Cursor / Antigravity）
node bin/lumen.js mcp config
node bin/lumen.js mcp

# 标签与便携备份导出
node bin/lumen.js tags
node bin/lumen.js search "tag:sqlite offline"
node bin/lumen.js export lumen-backup.json
node bin/lumen.js export lumen-all.json --all
node bin/lumen.js import lumen-backup.json --dry-run
node bin/lumen.js import lumen-backup.json

# 置顶关键记忆、打开今日笔记与环境体检
node bin/lumen.js pin 1
node bin/lumen.js search "is:pinned"
node bin/lumen.js daily
node bin/lumen.js doctor

# 查看指定文档的相关记忆
node bin/lumen.js related 1 --limit 5

# 插件系统（可将 examples/plugins/*.mjs 复制到 ~/.lumen/plugins/）
node bin/lumen.js plugins
node bin/lumen.js plugins sync
```

---

## 🛡️ 隐私与安全

完整安全模型见 [`SECURITY.md`](SECURITY.md)。所有服务仅监听本机回环地址 `127.0.0.1`，自动记忆功能默认关闭，剪贴板敏感信息自动过滤，无任何远程遥测。

---

## 🤝 参与贡献

欢迎提交 Issue 或 PR！请参阅 [`CONTRIBUTING.md`](CONTRIBUTING.md) 与 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。

## 🧰 更多本地优先 AI 开源工具

- **[Oscillo](https://github.com/hjkl123654/oscillo)** — 面向 LLM API 与 AI Agent 的本地「Chrome DevTools」：零代码代理、Prompt 缓存 X 光机、请求级自动稳缓存器、混沌实验室与 `$0` CI 录制回放（[在线演练场](https://hjkl123654.github.io/oscillo)）。
- **[ToolCrate](https://github.com/hjkl123654/toolcrate)** — 面向 MCP Server 的信任评分、Token 体检、跨客户端安全安装与防篡改锁文件工具。

## 📄 开源协议

基于 [MIT License](LICENSE) 开源。Copyright © 2026 Lumen Contributors.
