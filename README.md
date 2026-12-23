<p align="center">
  <img src="brand/banner.svg" alt="Lumen — Your local-first AI second brain" width="100%">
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
  <strong>Your local-first AI second brain — index local notes, code, HTML, PDFs, screenshots, and clipboard history for instant offline hybrid search &amp; cited local AI Q&amp;A.</strong>
</p>

---

## ✨ Features

- **⚡ Hybrid Keyword + Semantic Search** — Combines built-in SQLite FTS5 (`trigram` tokenizer for CJK & English substring matching) with local vector embeddings (`Xenova/multilingual-e5-small` q8) fused via Reciprocal Rank Fusion (RRF).
- **🤖 Universal Local AI Q&A & Summarization (Ollama + OpenAI-compatible)** — Streaming answers and summaries grounded in your top search chunks with clickable inline `[1]`/`[2]` citations and safe `**bold**`/`code` formatting. Supports **Ollama** (`127.0.0.1:11434`) as well as **LM Studio / llama.cpp / vLLM / Jan** (`127.0.0.1:1234`, loopback-guarded by default).
- **📸 Screenshot OCR** *(opt-in, off by default)* — Built-in Windows WinRT OCR (`Windows.Media.Ocr`, with CJK spacing cleanup) or `tesseract` on macOS/Linux, with live thumbnail previews.
- **📋 Clipboard Memory** *(opt-in, off by default)* — Logs copied text into daily Markdown files while filtering passwords, private keys, JWTs, and API tokens.
- **🔎 Search Filters, Phrases, Exclusions & Safe Preview** — Supports `"exact phrase"`, `-exclude`, and inline `source:`, `ext:`, `tag:`, `since:`, `is:pinned` filters, bounded top-K semantic scan + LRU query cache, homepage Recent Searches & Recent Memories, rendered/raw Markdown preview (pure DOM, zero `innerHTML`), and safe deletion for built-in notes/clipboard logs.
- **🌐 10-Language UI Library (`web/locales/`) & RTL Support** — Ships with standalone JSON packs for English, Simplified/Traditional Chinese, Japanese, Korean, Spanish, French, German, Russian, and Arabic (`rtl`), auto-detects browser language, and validates 100% key parity in CI.
- **📸 Multi-Language Screenshot OCR** *(opt-in)* — Configurable `ocrLang` via Windows WinRT (`Windows.Media.Ocr`) or `tesseract` with BCP-47 mapping and CJK + Japanese kana spacing cleanup.
- **🌐 Browser Web Clipper Extension (`extension/`, MV3)** — One-click save full articles (clean Markdown), highlighted selections, or bookmarks directly into `~/.lumen/clips/` via `POST /api/clip` (`Alt+Shift+L` or right-click menu, strictly loopback-only).
- **🔌 Standard stdio MCP Server (`lumen mcp`)** — Connect Claude Desktop, Cursor, or Antigravity directly to your local second brain over JSON-RPC 2.0 with 10 tools (`search_memory`, `get_memory`, `related_memories`, `get_backlinks`, `list_recent_memories`, `pin_memory`, `list_tags`, `get_or_create_daily_note`, `add_note`, `memory_status`) and `lumen://doc/<id>` resources.
- **🔗 Bidirectional Backlinks & Direct `[[wikilink]]` Navigation** — SQLite-indexed `document_links` table powering the preview Backlinks panel, direct `[[wikilink]]` click-to-open (`GET /api/resolve-link`), `GET /api/backlinks`, `lumen backlinks <docId>`, and full-document Knowledge Graph edges.
- **🕸️ Interactive Knowledge Graph & Related Memories** — Force-directed Canvas graph (`[[wikilinks]]`, shared `#tags`, and semantic centroid links) with light/dark theme adaptation, zoom/pan/drag/click-to-preview, plus `GET /api/related` & `lumen related <docId>`.
- **🏷️ Automatic Tag Indexing (`tag:`) & Split-Pane Live Editor** — Extracts YAML frontmatter & inline `#tags` (including CJK) with homepage Tag Cloud, `GET /api/tags`, `lumen tags`, MCP `list_tags`, and safe split-pane live Markdown editing (`PUT /api/doc`) for built-in notes & clips.
- **📦 Portable Backup & Restore (`lumen export` / `lumen import`)** — Export built-in memories (or `--all`) to a `lumen-export-v1` JSON backup and restore them with SHA-256 deduplication, `--dry-run` preview, `GET /api/export`, `POST /api/import`, and one-click Web UI buttons.
- **📸 Multi-Language Screenshot OCR** *(opt-in)* — Native Windows WinRT (`Windows.Media.Ocr`), native macOS Vision (`scripts/ocr-worker.swift`), and `tesseract` fallback with BCP-47 mapping and CJK + Japanese kana spacing cleanup.
- **📅 Daily Notes, Light/Dark Theme & Drag-Drop Import** — Open or create `daily-YYYY-MM-DD.md` (`Today` button, `D` shortcut, `lumen daily`, MCP `get_or_create_daily_note`), switch smoothly between cosmic dark & daylight light themes, drag-and-drop `.md`/`.txt` notes or `.json` backups, and browse rich safe Markdown (`[[wikilinks]]`, checkboxes, blockquotes, ordered lists).
- **🧩 Lightweight Plugin SDK** — Drop `.mjs`/`.js` extractor or sync plugins into `~/.lumen/plugins/` (includes Obsidian `.canvas`, browser bookmarks HTML, RSS 2.0/Atom feeds, and Readwise/Kindle CSV highlights examples).
- **🖥️ Zero-Dependency Core + Optional Electron Shell** — Runs as a fast local CLI/Web app with zero required runtime deps, plus an isolated optional [`desktop/`](desktop/README.md) wrapper (system tray + `Ctrl/Cmd+Shift+Space`).
- **🔒 100% Local & Private** — Loopback-only HTTP server (`127.0.0.1`), `Host`/`Origin` validation, strict HTML CSP, `ETag`/gzip static serving, `lumen optimize` SQLite maintenance, safe DOM rendering, and zero telemetry.

---

## 🧠 How It Works

```mermaid
flowchart LR
  A["Folders, Quick Notes & Plugins"] --> B["Extract & Chunk (MD / Code / HTML / PDF / OCR)"]
  B --> C["SQLite FTS5 (Trigram)"]
  B --> D["Local Embeddings (e5-small q8)"]
  C --> E["RRF Hybrid Fusion"]
  D --> E
  E --> F["Web UI (Ctrl+K, Preview, Filters) & CLI"]
  E --> G["Local Ollama Q&A (RAG + Citations)"]
  G --> F
```

---

## ⚖️ Why Lumen?

| Feature | **Lumen** | Cloud AI Notes | Heavyweight RAG Stacks |
| --- | :---: | :---: | :---: |
| **100% Local & Zero Upload** | ✅ | ❌ | ⚠️ Usually needs Docker + services |
| **Chinese & English Hybrid Search** | ✅ Built-in FTS5 + e5-small | ⚠️ Cloud-only | ⚠️ Extra setup |
| **Opt-in Screenshot OCR & Clipboard** | ✅ Native OS OCR + Secret Filter | ❌ | ❌ |
| **Cited Local AI Q&A (Ollama)** | ✅ Streaming `[1]` citations | ⚠️ Paid API | ✅ |
| **Setup Complexity** | **Single Node.js process** | Account + Subscription | Multi-container stack |

---

## 💻 Hardware Requirements

| Capability | Requirement | Notes |
| --- | --- | --- |
| **Keyword Search** | Any CPU, < 100MB RAM | Zero external dependencies, works immediately |
| **Semantic Hybrid Search** | Standard CPU, 4GB+ RAM | ~120MB q8 ONNX model (`Xenova/multilingual-e5-small`), no GPU required |
| **Local AI Q&A (Ollama)** | 8GB+ RAM (16GB for 7–8B) | Optional; e.g. `qwen2.5:3b` runs on CPU or GPU via local Ollama |

---

## 🚀 Quick Start

Requires **Node.js >= 22.13** (uses built-in `node:sqlite`).

```bash
# Try Lumen immediately with built-in bilingual demo notes
npm run demo

# Install optional local embedding & PDF dependencies
npm install

# Start Lumen (opens http://127.0.0.1:4242)
npm start
```

### Download the Local Embedding Model (First Time, ~120MB)

Without the model, Lumen runs in **Keyword** mode. To enable **Hybrid** semantic search:

```bash
node bin/lumen.js model download

# In China / restricted networks, you can use a mirror:
node bin/lumen.js model download --hf-endpoint https://hf-mirror.com
```

### CLI Examples

```bash
# Manage folders & build index
node bin/lumen.js add examples/notes
node bin/lumen.js index

# Hybrid search (Chinese & English) & inline filters
node bin/lumen.js search "怎么保护个人数据不被上传"
node bin/lumen.js search "ext:md since:7d 咖啡"
node bin/lumen.js search "react faster" --json
node bin/lumen.js recent --limit 10 --source note

# Opt-in auto capture (both default to OFF)
node bin/lumen.js capture screenshots on --lang ja-JP
node bin/lumen.js capture clipboard on
node bin/lumen.js ocr path/to/screenshot.png --lang ja-JP

# Local AI Q&A & summarization via Ollama (optional)
ollama pull qwen2.5:3b
node bin/lumen.js llm status
node bin/lumen.js ask "怎么保护个人数据不被上传？"
node bin/lumen.js ask "向量数据库" --summarize

# Web Clip / Bookmark via CLI (or use the MV3 extension in extension/)
node bin/lumen.js clip https://example.com/article --title "Great Read" --tags ai,local --note "Check later"

# MCP Server (for Claude Desktop / Cursor / Antigravity)
node bin/lumen.js mcp config
node bin/lumen.js mcp

# Tags & portable backup export
node bin/lumen.js tags
node bin/lumen.js search "tag:sqlite offline"
node bin/lumen.js export lumen-backup.json
node bin/lumen.js export lumen-all.json --all
node bin/lumen.js import lumen-backup.json --dry-run
node bin/lumen.js import lumen-backup.json

# Pin important memories, open Daily Note & run diagnostics
node bin/lumen.js pin 1
node bin/lumen.js search "is:pinned"
node bin/lumen.js daily
node bin/lumen.js doctor

# Related memories for a document
node bin/lumen.js related 1 --limit 5

# Plugin SDK (copy examples/plugins/*.mjs to ~/.lumen/plugins/)
node bin/lumen.js plugins
node bin/lumen.js plugins sync
```

---

## 🛡️ Privacy & Security

See [`SECURITY.md`](SECURITY.md) for the full threat model.

- **Loopback-only**: Server binds strictly to `127.0.0.1` with `Host` and `Origin` checks; Ollama URLs are restricted to loopback hosts unless explicitly overridden.
- **Opt-in Auto Capture**: Screenshot OCR and Clipboard Memory are **disabled by default**.
- **Secret Filtering**: Clipboard capture respects OS password-manager exclusion flags and drops private keys, JWTs, API tokens (`sk-…`, `ghp_…`, `AKIA…`), and password-like strings.

---

## 🗺️ Roadmap

- [x] Brand identity, vector icon system, animated README banner & launch splash screen
- [x] Hybrid search engine (SQLite FTS5 `trigram` + local vector embeddings + RRF)
- [x] Recursive folder indexing & live `fs.watch` incremental updates
- [x] Local on-device embeddings (`@huggingface/transformers` + `Xenova/multilingual-e5-small`)
- [x] `Ctrl+K` Web UI, source filters, in-app preview modal & Quick Note capture
- [x] Opt-in screenshot OCR (`Windows.Media.Ocr` / `tesseract`) & thumbnail previews
- [x] Opt-in clipboard memory with automatic password & API key filtering
- [x] Local Ollama RAG Q&A & summarization with streaming `[1]` citations
- [x] Lightweight Plugin SDK with Obsidian `.canvas` and browser bookmarks examples
- [x] One-command demo (`npm run demo`) & optional Electron desktop wrapper (`desktop/`)
- [x] v0.2: Search syntax (`source:`/`ext:`/`since:`), semantic tail-noise filtering, Recent Memories timeline, rendered Markdown preview & EN/中文 UI
- [x] v0.3: 10-language UI locale library (`web/locales/`, RTL Arabic), multi-language OCR config (`--lang`) & CI translation parity checks
- [x] v0.4: Standard stdio MCP server (`lumen mcp`, 6 tools + resources) & Related Memories with preview navigation
- [x] v0.5: Manifest V3 browser Web Clipper extension (`extension/`), `/api/clip` API, `lumen clip` CLI & `clip` memory source
- [x] v0.6: Interactive Knowledge Graph, automatic `#tag` indexing (`tag:`), in-app note/clip editor (`PUT /api/doc`), native macOS Vision OCR (`scripts/ocr-worker.swift`), portable JSON export (`lumen export`) & Electron PNG tray icon
- [x] v0.7: Portable backup restore (`lumen import`, SHA-256 dedupe, `--dry-run`), `GET /api/export`, `POST /api/import` & Web UI backup controls
- [x] v0.8: Pinned Memories (`⭐`), filter-aware AI Q&A + save-as-note, `lumen doctor`, RSS/Atom & Readwise CSV plugins, rich demo tags/graph
- [x] v0.9: Daily Notes (`lumen daily`), Light/Dark theme, drag-drop import, rich safe Markdown, Node 24 zero-warning CI & automated tag Release assets (`release.yml`)
- [ ] v1.0: Stable release, automated desktop binaries & Tauri v2 exploration

---

## 🎨 Brand & Visual Identity

All brand assets in [`brand/`](brand/README.md) and [`splash/`](splash/index.html) are **100% generated with pure code** (SVG, SMIL, HTML, CSS, Canvas) — no external images or binary design files required.

| App Icon (`1024×1024`) | Brand Mark (Transparent) | Wordmark |
| :---: | :---: | :---: |
| <img src="brand/icon.svg" width="96" alt="Lumen App Icon"> | <img src="brand/mark.svg" width="96" alt="Lumen Mark"> | <img src="brand/wordmark.svg" height="56" alt="Lumen Wordmark"> |

- Open [`brand/export.html`](brand/export.html) to export crisp PNG icons (`16px`–`1024px`) and `favicon-32x32.png`.
- Open [`splash/index.html`](splash/index.html) to preview the standalone 3.2s particle-convergence splash screen.

---

## 📈 Star History

<a href="https://star-history.com/#hjkl123654/lumen&Date">
  <img src="https://api.star-history.com/svg?repos=hjkl123654/lumen&type=Date&theme=dark" alt="Star History Chart" width="100%">
</a>

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) to get started.

## 🧰 More Local-First AI Tools

- **[Oscillo](https://github.com/hjkl123654/oscillo)** — Local-first Chrome DevTools for LLM APIs & AI agents: zero-code proxy, Prompt Cache X-Ray diffing, in-flight cache auto-stabilizer, Chaos Lab, and `$0` CI cassette replay ([Live Playground](https://hjkl123654.github.io/oscillo)).
- **[ToolCrate](https://github.com/hjkl123654/toolcrate)** — Trust score, token-cost audit, safe cross-client install, and rug-pull SHA-256 lockfile for MCP servers.

## 📄 License

Distributed under the [MIT License](LICENSE). Copyright © 2026 Lumen Contributors.
