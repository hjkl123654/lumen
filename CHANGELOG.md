# Changelog

All notable changes to **Lumen** are documented in this file.

## [1.1.0] - 2026-12-23

### Added
- **Advanced Search Syntax (`"exact phrase"`, `-exclude`, `-"excluded phrase"`)**: Quote-aware tokenizer in `src/search.js` and intact multi-word phrase handling in `Store.keywordSearch`, enforcing exact phrase and exclusion filters across both hybrid and filter-only recent modes.
- **Multi-Turn Local AI Follow-Up (`src/llm/qa.js`, `POST /api/ask`, Web UI)**: Compact follow-up input inside the AI Answer card carrying sanitized conversation history (last 6 turns) with context-aware short follow-up retrieval.
- **SQLite Vault Optimizer (`lumen optimize`, `Store.optimize()`)**: Runs FTS5 `'optimize'`, `WAL` checkpoint truncate, `PRAGMA optimize`, and `VACUUM`, reporting reclaimed bytes, orphan note count, and broken `[[wikilink]]` targets.
- **HTTP Security Headers, ETag Caching & Gzip Compression (`src/server.js`)**: Adds `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, strict HTML `Content-Security-Policy`, `ETag` + `304 Not Modified`, and on-the-fly gzip compression for static assets.
- **Recent Searches History & Locale Expansion**: Local-only recent search chips persisted in `localStorage` with one-click Clear, plus 4 new keys across all 10 UI locales (**119 keys each**, 100% parity).
- **Additional Source Extensions**: Added `.mdx`, `.xml`, `.graphql`, `.prisma`, and `.astro` to `TEXT_EXTS`.

### Improved / Fixed
- **Low-GC Top-K Vector Scan & Query Embedding LRU Cache**: Bounded top-K insertion scan in `src/search.js` avoids full-corpus sorting allocations, and a 64-entry LRU cache in `src/embedder.js` makes repeated semantic queries instant.
- **YAML Frontmatter Title Extraction**: `src/extract.js` now prefers explicit frontmatter `title:` and skips frontmatter `# comments` when scanning for body H1 headings.

## [1.0.0] - 2026-12-23

### Added
- **Universal Local AI Providers (`src/llm/openai.js`, `src/llm/provider.js`)**: First-class support for both **Ollama** (`127.0.0.1:11434`) and **OpenAI-compatible** local servers (**LM Studio**, **llama.cpp**, **vLLM**, **Jan**, default `127.0.0.1:1234`) with SSE streaming, optional `LUMEN_LLM_API_KEY`, loopback SSRF protection, provider/URL controls in the Web UI sidebar, and `lumen llm config --provider ollama|openai --url URL`.
- **Indexed Bidirectional Backlinks & Direct `[[wikilink]]` Navigation (`document_links`)**: Automatic SQLite `document_links` table with one-time legacy backfill, `GET /api/backlinks`, `GET /api/resolve-link`, `lumen backlinks <docId>`, MCP 10th tool `get_backlinks`, preview Backlinks panel, and direct in-app navigation when clicking `[[wikilinks]]` (falling back to search when unresolved).
- **Split-Pane Live Markdown Editor**: Editing any built-in Markdown note or web clip now opens a side-by-side live safe-DOM preview pane that updates as you type (zero `innerHTML`).
- **Formatted Safe AI Answers**: Local AI answer cards now safely render `**bold**` and `` `code` `` inline formatting alongside clickable `[1]`/`[2]` citations using pure DOM APIs.
- **SQLite & UI Performance Tuning**: Added WAL pragmas (`synchronous=NORMAL`, `temp_store=MEMORY`, `busy_timeout=5000`), composite indexes (`idx_chunks_doc_ord`, `idx_documents_pinned_mtime`), `AbortController` cancellation for stale search requests, and indexed `document_links` graph construction (capturing wikilinks in long documents beyond chunk 4).
- **Locale Expansion**: Added 5 new keys (`llmProviderOllama`, `llmProviderOpenAi`, `llmBaseUrlPlaceholder`, `backlinks`, `livePreview`) across all 10 UI locales (**115 keys each**, 100% parity).

### Fixed
- **Daylight Light Theme Knowledge Graph**: Node strokes, labels, and semantic edges now adapt cleanly when switching to the light theme.

## [0.9.0] - 2026-12-21

### Added
- **Daily Notes (`src/daily.js`, `POST /api/daily`, `lumen daily`)**: Idempotent `daily-YYYY-MM-DD.md` note template with `#daily` tag, sidebar **Today** button (`D` shortcut), auto-edit on creation, and MCP 9th tool `get_or_create_daily_note`.
- **Daylight Light Theme & Shortcuts Modal**: One-click Light/Dark theme toggle persisted in `localStorage`, global keyboard shortcuts (`G` Graph, `D` Daily Note, `?` Shortcuts modal), and drag-and-drop import for `.md`/`.txt` notes and Lumen `.json` backups.
- **Rich Safe Markdown Renderer**: Pure-DOM support for `[[wikilinks]]` (clickable in-app navigation), task checkboxes (`- [x]` / `- [ ]`), blockquotes (`>`), numbered lists (`1.`), and horizontal rules (`---`) with zero `innerHTML`.
- **Automated Release Packaging (`.github/workflows/release.yml`)**: Automatically builds and attaches `lumen-web-clipper-vX.Y.Z.zip`, `lumen-ai-X.Y.Z.tgz`, and `SHA256SUMS.txt` on every `v*` tag push using changelog-extracted notes.
- **Zero-Warning Node 24 CI & Version Parity Check**: Upgraded GitHub Actions to `actions/checkout@v6` and `actions/setup-node@v6`, added `concurrency` cancellation and `npm pack --dry-run` in `ci.yml`, and enforced version parity across `package.json`, `desktop/package.json`, and `extension/manifest.json` in `scripts/check-release.js`.
- **Locale Expansion**: Added 9 new keys across all 10 UI locales (**110 keys each**).

## [0.8.0] - 2026-12-21

### Added
- **Pinned Memories (`⭐`)**: Zero-downtime SQLite `pinned` column migration, `POST /api/pin` (loopback-only), `lumen pin` / `lumen unpin` CLI, MCP 8th tool `pin_memory`, `pinned:true` / `is:pinned` search syntax, `⭐ Pinned` filter pill, and preview pin toggle keeping key memories at the top.
- **Filter-Aware Local AI Q&A & Save as Note**: `POST /api/ask` and `askMemoryStream` now honor active `source`, `ext`, `tag`, `since`, and `pinned` filters; added **Save as note** inside the AI Answer card; citation pills (`[1]`) and source chips now open smooth in-app previews.
- **`lumen doctor` Diagnostics (`src/doctor.js`)**: Read-only health check covering Node.js, home directories, SQLite FTS5, semantic embeddings, OCR engine, Ollama LLM, plugins, and MV3 Web Clipper manifest.
- **2 New Zero-Dependency Community Plugins**: `examples/plugins/rss-feed.mjs` (RSS 2.0 & Atom feeds) and `examples/plugins/readwise-csv.mjs` (Readwise/Kindle/Notion RFC-4180 CSV highlights).
- **Rich Demo Graph & Tags Dataset**: Added authentic `#tags` and cross-note `[[wikilinks]]` to `examples/notes/` so `npm run demo` immediately lights up the Tag Cloud and 3-edge Knowledge Graph.
- **Tag Extraction Polish**: Support ASCII `:` and fullwidth `：` colons immediately before `#tag` in `src/tags.js`.
- **Locale Expansion**: Added 5 new keys (`pin`, `unpin`, `pinnedOnly`, `saveAsNote`, `savedAsNote`) across all 10 UI locales (101 keys each).

## [0.7.0] - 2026-12-21

### Added
- **Portable Backup Import & Restore (`src/import.js`, `lumen import`)**: Restore `lumen-export-v1` JSON backups into built-in `notes/`, `clips/`, and `clipboard/` directories with normalized SHA-256 content deduplication, original `mtime` preservation, `--dry-run` preview, `--source` filter, and automatic FTS5/tag/vector re-indexing. Ignores backup `path` fields to prevent path traversal.
- **Backup HTTP API & Web UI Controls (`GET /api/export`, `POST /api/import`)**: Download portable JSON backups and import/restore directly from the sidebar (`Export` / `Import` buttons) with loopback-only mutation enforcement (`403` for external and extension origins).
- **Locale Expansion**: Added 6 new backup/restore keys across all 10 UI locales (96 keys each).

## [0.6.0] - 2026-12-20

### Added
- **Interactive Knowledge Graph (`src/graph.js`, `GET /api/graph`)**: Force-directed HTML5 Canvas graph modal linking memories by `[[wikilink]]`, shared `#tag`, and semantic centroid similarity, with pan, zoom, drag, hover tooltips, and click-to-preview.
- **Automatic Tag Indexing & Filtering (`src/tags.js`, `document_tags`)**: Extracts YAML frontmatter and inline `#tags` (including CJK, skipping code blocks, headings, hex colors, and URL fragments), with SQLite backfill, `tag:` search syntax, homepage Tag Cloud, `GET /api/tags`, `lumen tags`, and MCP 7th tool `list_tags`.
- **In-App Markdown Editor (`PUT /api/doc`)**: Edit built-in Quick Notes and Web Clips directly inside the preview modal (`Ctrl/Cmd+S` save + automatic re-index & tag refresh); external files and extension origins are strictly rejected (`403`).
- **Native macOS Vision OCR (`scripts/ocr-worker.swift`)**: Built-in Apple `VNRecognizeTextRequest` worker using the same base64 JSON-lines protocol as Windows OCR (falls back gracefully to `tesseract` when `swift` is unavailable).
- **Portable Export (`src/export.js`, `lumen export`)**: Export built-in memories (or `--all` indexed files) to a clean `lumen-export-v1` JSON backup with full text and tags.
- **Locale Expansion**: Added 9 new keys across all 10 UI locales (90 keys each).

### Fixed
- Electron desktop shell (`desktop/main.js`) now uses crisp PNG icons (`extension/icons/icon-48.png` / `icon-128.png`) for system tray and window icon instead of SVG.

## [0.5.0] - 2026-12-20

### Added
- **Manifest V3 Browser Web Clipper Extension (`extension/`)**: Loopback-only Chrome/Edge/Brave/Arc extension with 3 clip modes (Article HTML→Markdown extraction, Highlighted Selection, Bookmark), tags & notes, right-click context menus, `Alt+Shift+L` shortcut, bilingual EN/中文 UI, pure-Node generated PNG icons (`scripts/generate-extension-icons.js`), and zero external dependencies.
- **Web Clip API & `clip` Memory Source (`src/clip.js`, `src/server.js`)**: New `POST /api/clip` and `GET /api/clip/ping` endpoints with scoped CORS strictly limited to `chrome-extension://` / `moz-extension://` origins (blocked on all other mutation routes), `~/.lumen/clips/` built-in folder, `lumen clip` CLI command, `🌐 clip` badge, and `source:clip` filter pill across Web UI, search, and MCP.
- **Locale & Release Check Upgrades**: Added `filterClips` across all 10 UI locales (81 keys each) and added MV3 manifest + icon + loopback `host_permissions` checks in `scripts/check-release.js`.

### Fixed
- Eliminated the Windows parallel test race on `.test-tmp` inside `test/helpers.js`.

## [0.4.0] - 2026-12-20

### Added
- **Standard stdio MCP Server (`lumen mcp`)**: Zero-dependency JSON-RPC 2.0 MCP server (`src/mcp.js`) exposing 6 tools (`search_memory`, `get_memory`, `related_memories`, `list_recent_memories`, `add_note`, `memory_status`) and `lumen://doc/<id>` resources, plus `lumen mcp config` to print a ready-to-paste client config snippet for Claude Desktop, Cursor, or Antigravity.
- **Related Memories (`src/related.js`)**: Semantic centroid similarity (with noise suppression) and automatic keyword fallback when embeddings are unavailable; exposed via `GET /api/related`, `lumen related <docId>`, and an interactive Related Memories section with Back navigation inside the Web UI preview modal.
- **Shared Document Reader (`src/doc-reader.js`)**: Unified raw UTF-8 + chunk fallback reader reused across `GET /api/doc` and MCP `get_memory` / `resources/read`.
- **Locale Expansion**: Added `relatedMemories`, `back`, and `similarityMatch` across all 10 UI locales (80 keys each).

## [0.3.0] - 2026-12-20

### Added
- **10-Language UI Locale Library (`web/locales/`)**: Standalone JSON translation packs for `en`, `zh-CN`, `zh-TW`, `ja`, `ko`, `es`, `fr`, `de`, `ru`, and `ar` (Arabic RTL support), automatic browser language detection, template interpolation, localized relative timestamps, and `src/i18n.js` parity validation wired into `npm run check` and CI.
- **Multi-Language OCR Configuration**: Configurable `ocrLang` (`auto` or any BCP-47 tag) across `config.json`, `scripts/ocr-worker.ps1`, `src/capture/ocr.js` (with BCP-47 → Tesseract mapping and Japanese hiragana/katakana spacing cleanup), Web UI selector, and CLI `--lang` flag on `lumen capture screenshots` / `lumen ocr`.
- **Multilingual RAG Prompt**: Generalized Ollama system prompt to answer in the exact language of the user's question.

## [0.2.0] - 2026-12-20

### Added
- **Search Syntax & Precision Upgrades**: Inline filters (`source:`, `ext:`, `since:` / `24h`, `7d`, `30d`), multi-term FTS5 `AND`-first ranking, filename/title matching, filter-only `recent` mode, and adaptive semantic tail-noise filtering for dense embedding models like `multilingual-e5-small`.
- **Recent Memories Timeline & CLI**: New `GET /api/recent` endpoint, homepage Recent Memories card grid with time-range selector, and `lumen recent` CLI command.
- **Safe In-App Markdown Preview & Note Deletion**: Reads original un-chunked UTF-8 text (no 120-char overlap), renders Markdown safely with pure DOM APIs (`Rendered` / `Raw` toggle + `Copy`), and adds confirmed `DELETE /api/doc` restricted strictly to built-in Quick Notes and clipboard logs.
- **Bilingual Web UI (EN / 中文)**: One-click language toggle in the sidebar persisted in `localStorage`.
- **Documentation**: Added comparison table (*Why Lumen?*) and updated search/CLI guides in both English and Chinese READMEs.

### Fixed
- Cross-version `node --test` discovery in `package.json` for Node 22/24 CI matrices.
- Lazy-initialized Windows OCR test skip guards on runners without OCR language packs.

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
