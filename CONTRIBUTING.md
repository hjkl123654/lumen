# Contributing to Lumen

Thank you for your interest in contributing to **Lumen**!

## Development Requirements

- **Node.js >= 22.13** (for built-in `node:sqlite`)
- Zero required runtime dependencies — core search, server, CLI, and tests all run without installing optional packages.
- Optional packages (`@huggingface/transformers`, `unpdf`) enable local vector embeddings and PDF extraction.

## Project Layout

- `bin/lumen.js` — CLI entrypoint
- `src/app.js` — Shared server/lifecycle bootstrap (used by CLI and optional Electron wrapper)
- `src/store.js` — SQLite WAL + FTS5 (`trigram`) + vector cache storage
- `src/extract.js` & `src/chunk.js` — Document extraction and paragraph/sentence chunking
- `src/embedder.js` — Optional `@huggingface/transformers` embedding runner
- `src/search.js` — Keyword + semantic RRF hybrid search
- `src/indexer.js` — Incremental scanner and `fs.watch` watcher
- `src/capture/` — Opt-in screenshot OCR and clipboard watcher
- `src/llm/` — Optional local Ollama client and RAG Q&A engine
- `src/plugins.js` — Local plugin loader and sync runner
- `web/` — Zero-framework dark Web UI
- `desktop/` — Optional Electron desktop shell (isolated dependencies)
- `brand/` & `splash/` — Pure-code SVG brand assets and launch animation

## Running Checks & Tests

```bash
npm run check
npm test
```

## Writing a Plugin

Drop a `.mjs` or `.js` file into `~/.lumen/plugins/`:

- **Extractor plugin**: export `{ name, extensions: ['.ext'], async extract(filePath) { return { title, text }; } }`
- **Sync plugin**: export `{ name, async sync({ writeNote }) { await writeNote('slug', 'Title', markdown); } }`

See [`examples/plugins/`](examples/plugins) for working examples (`obsidian-canvas.mjs`, `bookmarks-html.mjs`).

## Adding a Translation (i18n)

Lumen stores UI strings in standalone JSON files under [`web/locales/`](web/locales/README.md). To add a language, copy `web/locales/en.json` to `<code>.json`, translate every value, register it in `web/locales/manifest.json`, and run `npm run check && npm test` to verify 100% key and placeholder parity.

## Good First Issues

- Add a native macOS Vision OCR worker (`scripts/ocr-worker.swift`)
- Add more sync plugins (Notion export, Git commit log, RSS feeds)
- Improve Markdown syntax rendering inside the in-app document preview modal
- Build a Tauri v2 desktop wrapper alternative
