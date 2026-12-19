# Changelog

All notable changes to **Lumen** are documented in this file.

## [0.1.0] - 2026-12-20

### Added
- **Hybrid Search Engine**: Built-in `node:sqlite` FTS5 (`trigram` tokenizer for Chinese & English substrings, plus short-term `LIKE` fallback) fused with local 384-dim embeddings (`Xenova/multilingual-e5-small` q8) via RRF.
- **Multi-Format Extraction & Incremental Watching**: Markdown, plain text, source code, HTML, and optional PDF (`unpdf`) with paragraph/sentence chunking and debounced `fs.watch` updates.
- **Opt-in Screenshot OCR**: Windows WinRT `Windows.Media.Ocr` worker (with CJK spacing cleanup) and `tesseract` fallback, cached in SQLite with `/api/thumb` previews.
- **Opt-in Clipboard Memory**: Windows/macOS/Linux clipboard monitoring with OS password-manager exclusion flags, secret/password filtering, SHA-1 deduplication, and daily Markdown logs.
- **Local Ollama RAG Q&A & Summarization**: Streaming NDJSON-to-SSE Q&A and summarize mode with inline clickable `[1]`/`[2]` citations, loopback SSRF checks, model selector, and `lumen ask` / `lumen llm` CLI commands.
- **Plugin SDK & Examples**: Extractor and sync plugin loader (`~/.lumen/plugins/`) with `examples/plugins/obsidian-canvas.mjs` and `examples/plugins/bookmarks-html.mjs`.
- **Web UI Enhancements**: Source filter pills (`All` / `Files` / `Notes` / `Screenshots` / `Clipboard` / `Plugins`), in-app document/screenshot preview modal, Quick Note capture, and startup splash animation.
- **One-Command Demo & Optional Desktop Shell**: `npm run demo` launcher and isolated optional Electron wrapper in `desktop/` (system tray + `Ctrl/Cmd+Shift+Space` global shortcut).
- **Pure-Code Brand Assets**: Vector `icon.svg`, `mark.svg`, `wordmark.svg`, SMIL-animated `banner.svg`, offline PNG exporter, and standalone `splash/index.html`.
- **Open-Source Infrastructure**: GitHub Actions CI matrix (Linux/macOS/Windows × Node 22/24), issue/PR templates, bilingual READMEs, contributing guide, security policy, code of conduct, and release check script.
