#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAllFolders, getScreenshotFolders, startLumenServer } from '../src/app.js';
import { createOcr, isImage } from '../src/capture/ocr.js';
import { saveWebClip } from '../src/clip.js';
import { getOrCreateDailyNote } from '../src/daily.js';
import {
  DEFAULT_OLLAMA_URL,
  DEFAULT_OPENAI_URL,
  detectScreenshotFolders,
  ensureHome,
  isLoopbackUrl,
  loadConfig,
  normalizePath,
  pathKey,
  samePath,
  saveConfig,
} from '../src/config.js';
import { runDoctor } from '../src/doctor.js';
import { createEmbedder } from '../src/embedder.js';
import { exportMemories, writeExportFile } from '../src/export.js';
import { importMemories, readImportFile } from '../src/import.js';
import { Indexer } from '../src/indexer.js';
import { checkLlm, normalizeLlmProvider } from '../src/llm/provider.js';
import { askMemory, askMemoryStream } from '../src/llm/qa.js';
import { loadPlugins } from '../src/plugins.js';
import { findRelatedDocuments } from '../src/related.js';
import { runMcpStdio } from '../src/mcp.js';
import { hybridSearch, parseSince } from '../src/search.js';
import { Store } from '../src/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));

function printHelp() {
  console.log(`Lumen v${PKG.version} — Local-first AI second brain

Usage:
  lumen [start] [--port N] [--no-open]   Start local web UI and file watcher
  lumen add <dir>                        Add a folder to index
  lumen remove <dir>                     Remove a folder from index
  lumen folders                          List indexed folders
  lumen index                            Index all folders (and enabled screenshots) and exit
  lumen search <query...> [--limit N] [--source S] [--ext EXT] [--tag TAG] [--since 7d] [--pinned] [--json]
                                         Search indexed files (also supports source:/ext:/tag:/since:/is:pinned inline)
  lumen recent [--limit N] [--source S] [--ext EXT] [--tag TAG] [--since 7d] [--pinned] [--json]
                                         List recently modified memories
  lumen pin <docId> [--json]             Pin an important memory to the top
  lumen unpin <docId> [--json]           Unpin a memory document
  lumen doctor [--json]                  Run environment, index, OCR, Ollama, and extension diagnostics
  lumen optimize [--json]                Optimize SQLite FTS5/WAL, reclaim space, and audit orphan/broken links
  lumen daily [--date YYYY-MM-DD] [--json]
                                         Open or create today's Daily Note
  lumen tags [--limit N] [--json]        List extracted tags across indexed memories
  lumen export <file.json> [--source S] [--all] [--json]
                                         Export portable JSON backup of built-in memories (or --all)
  lumen import <file.json> [--source S] [--dry-run] [--json]
                                         Restore memories from a JSON backup with SHA-256 deduplication
  lumen clip [url] [--title T] [--tags a,b] [--note N] [--file PATH] [--json]
                                         Save a web clip or bookmark locally and index it
  lumen related <docId> [--limit N] [--json]
                                         Find memories related to a document
  lumen backlinks <docId> [--limit N] [--json]
                                         List documents linking to a memory via [[wikilinks]]
  lumen mcp [config]                     Run stdio MCP server (or print client config snippet)
  lumen ask <question...> [--model NAME] [--max-sources N] [--summarize] [--json]
                                         Ask local AI (Ollama / OpenAI-compatible) with citations
  lumen llm [status]                     Check local AI connection & installed models
  lumen llm config [--provider ollama|openai] [--url URL] [--model NAME|auto] [--max-sources N] [--allow-remote]
                                         Configure local AI provider, endpoint, and defaults
  lumen plugins [sync]                   List loaded plugins or run sync plugins
  lumen status                           Show index, semantic model, and capture status
  lumen capture                          Show screenshot OCR & clipboard capture status
  lumen capture screenshots on|off [--folder DIR] [--lang CODE]
                                         Toggle screenshot OCR and optional language (opt-in)
  lumen capture clipboard on|off         Toggle clipboard memory (opt-in)
  lumen ocr <image> [--lang CODE]        Run OCR on an image file and print text
  lumen model download [--hf-endpoint URL]
                                         Download local embedding model (~120MB)
  lumen --help | --version               Show help or version`);
}

function parseFlags(args) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (
      a === '--no-open' ||
      a === '--json' ||
      a === '--help' ||
      a === '-h' ||
      a === '--version' ||
      a === '-v' ||
      a === '--summarize' ||
      a === '--allow-remote' ||
      a === '--all' ||
      a === '--dry-run' ||
      a === '--pinned'
    ) {
      flags[a.replace(/^-+/, '')] = true;
    } else if (
      a === '--port' ||
      a === '--limit' ||
      a === '--hf-endpoint' ||
      a === '--folder' ||
      a === '--model' ||
      a === '--provider' ||
      a === '--url' ||
      a === '--ollama-url' ||
      a === '--max-sources' ||
      a === '--source' ||
      a === '--ext' ||
      a === '--since' ||
      a === '--lang' ||
      a === '--title' ||
      a === '--tags' ||
      a === '--note' ||
      a === '--file' ||
      a === '--tag' ||
      a === '--date'
    ) {
      const val = args[++i];
      if (val === undefined) {
        throw new Error(`Missing value for ${a}`);
      }
      flags[a.slice(2)] = val;
    } else if (
      a.startsWith('--port=') ||
      a.startsWith('--limit=') ||
      a.startsWith('--hf-endpoint=') ||
      a.startsWith('--folder=') ||
      a.startsWith('--model=') ||
      a.startsWith('--provider=') ||
      a.startsWith('--url=') ||
      a.startsWith('--ollama-url=') ||
      a.startsWith('--max-sources=') ||
      a.startsWith('--source=') ||
      a.startsWith('--ext=') ||
      a.startsWith('--since=') ||
      a.startsWith('--lang=') ||
      a.startsWith('--title=') ||
      a.startsWith('--tags=') ||
      a.startsWith('--note=') ||
      a.startsWith('--file=') ||
      a.startsWith('--tag=') ||
      a.startsWith('--date=')
    ) {
      const eq = a.indexOf('=');
      flags[a.slice(2, eq)] = a.slice(eq + 1);
    } else if (a.startsWith('-')) {
      throw new Error(`Unknown flag: ${a}`);
    } else {
      positionals.push(a);
    }
  }
  return { positionals, flags };
}

async function cmdStart(flags) {
  const port = flags.port !== undefined ? Number(flags.port) : undefined;
  const app = await startLumenServer({
    port,
    openBrowser: !flags['no-open'],
  });

  console.log(`Lumen v${app.version} listening at ${app.url}`);
  console.log(`Home: ${app.home}`);
  console.log(`Semantic mode: ${app.embedderRef.current.state} (${app.config.model})`);
  console.log(
    `Screenshot OCR: ${app.config.capture.screenshots.enabled ? 'on' : 'off'} (${app.ocr.engine}) | Clipboard: ${app.config.capture.clipboard.enabled ? app.clipboardWatcher.state : 'off'} | Plugins: ${app.pluginState.plugins.length}`
  );

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

async function cmdAdd(dirArg) {
  if (!dirArg) throw new Error('Usage: lumen add <dir>');
  const resolved = normalizePath(dirArg);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Directory not found: ${resolved}`);
  }
  const config = loadConfig();
  if (config.folders.some((f) => samePath(f, resolved))) {
    console.log(`Already added: ${resolved}`);
    return;
  }
  config.folders.push(resolved);
  saveConfig(config);
  console.log(`Added folder: ${resolved}`);
}

async function cmdRemove(dirArg) {
  if (!dirArg) throw new Error('Usage: lumen remove <dir>');
  const resolved = normalizePath(dirArg);
  const { notesDir, clipsDir, clipboardDir, dbPath } = ensureHome();
  const config = loadConfig();
  const before = config.folders.length;
  config.folders = config.folders.filter((f) => !samePath(f, resolved));
  saveConfig(config);

  const store = new Store(dbPath);
  const protectedDir = samePath(resolved, notesDir) || samePath(resolved, clipsDir) || samePath(resolved, clipboardDir);
  const removedDocs = protectedDir ? 0 : store.removeUnderPrefix(resolved);
  store.close();

  if (config.folders.length === before && removedDocs === 0) {
    console.log(`Folder was not configured: ${resolved}`);
  } else {
    console.log(`Removed folder: ${resolved} (purged ${removedDocs} documents)`);
  }
}

async function cmdFolders() {
  const { notesDir, clipsDir, clipboardDir } = ensureHome();
  const config = loadConfig();
  console.log(`Built-in notes:     ${notesDir}`);
  console.log(`Built-in clips:     ${clipsDir}`);
  console.log(`Built-in clipboard: ${clipboardDir}`);
  if (config.folders.length === 0) {
    console.log('No extra folders configured. Use "lumen add <dir>" to add one.');
  } else {
    console.log('Indexed folders:');
    for (const f of config.folders) {
      console.log(`  - ${f}`);
    }
  }
  console.log(`Screenshot folders (${config.capture.screenshots.enabled ? 'enabled' : 'disabled'}):`);
  if (config.capture.screenshots.folders.length === 0) {
    console.log('  (none configured)');
  } else {
    for (const f of config.capture.screenshots.folders) {
      console.log(`  - ${f}`);
    }
  }
}

async function cmdIndex() {
  const { notesDir, clipsDir, modelsDir, clipboardDir, pluginsDir, pluginsDataDir, dbPath } = ensureHome();
  const config = loadConfig();
  const store = new Store(dbPath);
  const embedder = await createEmbedder({
    model: config.model,
    cacheDir: modelsDir,
    hfEndpoint: config.hfEndpoint,
    allowDownload: false,
  });
  const ocr = await createOcr({ lang: config.capture.screenshots.ocrLang });
  const pluginState = await loadPlugins(pluginsDir);

  const indexer = new Indexer({
    store,
    getEmbedder: () => embedder,
    getFolders: () => getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir),
    getScreenshotFolders: () => getScreenshotFolders(config),
    ocr,
    customExtractors: pluginState.extractorsByExt,
  });

  indexer.on('progress', (st) => {
    if (st.phase === 'scanning' && st.filesSeen % 20 === 0 && st.filesSeen > 0) {
      console.log(`Scanning... seen ${st.filesSeen}, updated ${st.filesIndexed}`);
    } else if (st.phase === 'embedding') {
      console.log(`Embedding... ${st.chunksPending} chunks remaining`);
    }
  });

  try {
    await indexer.indexAll();
    const stats = store.stats();
    console.log(
      `Done. Docs: ${stats.docs}, Chunks: ${stats.chunks}, Embedded: ${stats.embedded} (${embedder.state}), Images OCR'd: ${indexer.status.imagesOcred}`
    );
  } finally {
    await ocr.close();
    store.close();
  }
}

function makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir }) {
  const isUnder = (filePath, dir) => {
    if (!dir) return false;
    const fk = pathKey(filePath);
    const dk = pathKey(dir);
    const prefix = dk.endsWith(path.sep) ? dk : dk + path.sep;
    return fk === dk || fk.startsWith(prefix);
  };
  return (docPath, ext) => {
    if (isImage(docPath) || isImage(`x${ext || ''}`)) return 'screenshot';
    if (isUnder(docPath, clipboardDir)) return 'clipboard';
    if (isUnder(docPath, pluginsDataDir)) return 'plugin';
    if (isUnder(docPath, clipsDir)) return 'clip';
    if (isUnder(docPath, notesDir)) return 'note';
    return 'file';
  };
}

async function cmdSearch(queryParts, flags) {
  const query = queryParts.join(' ').trim();
  const hasFilters = Boolean(flags.source || flags.ext || flags.tag || flags.since || flags.pinned);
  if (!query && !hasFilters) {
    throw new Error('Usage: lumen search <query...> [--limit N] [--source S] [--ext EXT] [--tag TAG] [--since 7d] [--pinned] [--json]');
  }
  const limit = flags.limit !== undefined ? Number(flags.limit) : 10;
  if (!Number.isInteger(limit) || limit <= 0) throw new Error(`Invalid limit: ${flags.limit}`);

  const { notesDir, clipsDir, clipboardDir, pluginsDataDir, modelsDir, dbPath } = ensureHome();
  const config = loadConfig();
  const store = new Store(dbPath);
  const embedder = await createEmbedder({
    model: config.model,
    cacheDir: modelsDir,
    hfEndpoint: config.hfEndpoint,
    allowDownload: false,
  });

  const resolveSource = makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir });
  const sinceMs = flags.since ? parseSince(flags.since) : null;
  const res = await hybridSearch({
    store,
    embedder,
    query,
    limit,
    source: flags.source || null,
    ext: flags.ext || null,
    tag: flags.tag || null,
    sinceMs,
    pinned: Boolean(flags.pinned),
    resolveSource,
  });
  store.close();

  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  console.log(`Mode: ${res.mode} | ${res.results.length} results (${res.tookMs}ms)\n`);
  if (res.results.length === 0) {
    console.log('No matching documents found.');
    return;
  }
  for (let i = 0; i < res.results.length; i++) {
    const r = res.results[i];
    const simTag = r.similarity !== undefined ? ` sim=${r.similarity}` : '';
    console.log(`${i + 1}. ${r.title} [${r.source} · ${r.matchedBy.join('+')}] (score: ${r.score}${simTag})`);
    console.log(`   ${r.path}`);
    console.log(`   ${r.snippet}\n`);
  }
}

async function cmdRecent(flags) {
  const limit = flags.limit !== undefined ? Number(flags.limit) : 12;
  if (!Number.isInteger(limit) || limit <= 0) throw new Error(`Invalid limit: ${flags.limit}`);

  const { notesDir, clipsDir, clipboardDir, pluginsDataDir, dbPath } = ensureHome();
  const store = new Store(dbPath);
  const resolveSource = makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir });
  const sinceMs = flags.since ? parseSince(flags.since) : null;
  const sourceFilter = flags.source ? String(flags.source).trim().toLowerCase() : null;
  const tagFilter = flags.tag ? String(flags.tag).trim() : null;
  const fetchLimit = tagFilter ? Math.min(200, limit * 5) : (sourceFilter ? Math.min(50, limit * 3) : limit);
  const tagDocIds = tagFilter ? store.getDocIdsByTag(tagFilter) : null;

  const rawRows = store.listRecent({ limit: fetchLimit, sinceMs, ext: flags.ext || null, pinnedOnly: Boolean(flags.pinned) });
  let rows = (tagDocIds ? rawRows.filter((r) => tagDocIds.has(r.docId)) : rawRows).map((row) => {
    const clean = String(row.text || '').replace(/\s+/g, ' ').trim();
    return {
      docId: row.docId,
      title: row.title,
      path: row.path,
      ext: row.ext,
      mtime: row.mtime,
      source: resolveSource(row.path, row.ext),
      snippet: clean.length > 180 ? `${clean.slice(0, 180)}…` : clean,
    };
  });
  store.close();

  if (sourceFilter) {
    rows = rows.filter((r) => r.source === sourceFilter);
  }
  rows = rows.slice(0, limit);

  if (flags.json) {
    console.log(JSON.stringify({ results: rows }, null, 2));
    return;
  }

  console.log(`Recent memories: ${rows.length}\n`);
  if (rows.length === 0) {
    console.log('No documents found.');
    return;
  }
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const dateStr = r.mtime ? new Date(r.mtime).toISOString().slice(0, 16).replace('T', ' ') : '';
    console.log(`${i + 1}. ${r.title} [${r.source}] (${dateStr})`);
    console.log(`   ${r.path}`);
    if (r.snippet) console.log(`   ${r.snippet}`);
    console.log('');
  }
}

async function cmdPin(docIdArg, pinned, flags) {
  const docId = Number(docIdArg);
  if (!Number.isInteger(docId) || docId <= 0) {
    throw new Error(`Usage: lumen ${pinned ? 'pin' : 'unpin'} <docId> [--json]`);
  }
  const { dbPath } = ensureHome();
  const store = new Store(dbPath);
  const ok = store.setPinned(docId, pinned);
  store.close();
  if (!ok) throw new Error(`Document not found: ${docId}`);
  if (flags.json) {
    console.log(JSON.stringify({ docId, pinned }, null, 2));
  } else {
    console.log(`${pinned ? 'Pinned' : 'Unpinned'} doc #${docId}.`);
  }
}

async function cmdDaily(flags) {
  const { notesDir, clipsDir, clipboardDir, pluginsDir, pluginsDataDir, modelsDir, dbPath } = ensureHome();
  const config = loadConfig();
  const store = new Store(dbPath);
  const embedder = await createEmbedder({
    model: config.model,
    cacheDir: modelsDir,
    hfEndpoint: config.hfEndpoint,
    allowDownload: false,
  });
  const pluginState = await loadPlugins(pluginsDir);
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedder,
    getFolders: () => getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir),
    customExtractors: pluginState.extractorsByExt,
  });

  try {
    const res = await getOrCreateDailyNote({
      notesDir,
      store,
      indexer,
      date: flags.date || new Date(),
    });
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(`${res.created ? 'Created' : 'Opened'} Daily Note #${res.docId}: ${res.path}`);
    }
  } finally {
    store.close();
  }
}

async function cmdDoctor(flags) {
  const res = await runDoctor({ rootDir: ROOT_DIR });
  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`Lumen v${PKG.version} Doctor:\n`);
    for (const c of res.checks) {
      const icon = c.status === 'pass' ? '✔' : c.status === 'warn' ? '⚠' : '✖';
      console.log(`  ${icon} ${c.name.padEnd(10)} ${c.detail}`);
    }
    console.log(`\nOverall: ${res.ok ? 'healthy' : 'issues detected'}`);
  }
  if (!res.ok) process.exitCode = 1;
}

async function cmdOptimize(flags) {
  const { dbPath } = ensureHome();
  const beforeBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
  const store = new Store(dbPath);
  let result;
  try {
    result = store.optimize();
  } finally {
    store.close();
  }
  const afterBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
  const savedBytes = Math.max(0, beforeBytes - afterBytes);
  const payload = { dbPath, beforeBytes, afterBytes, savedBytes, ...result };

  if (flags.json) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`Optimized Lumen database: ${dbPath}`);
  console.log(`  Size:          ${kb(beforeBytes)} -> ${kb(afterBytes)} (saved ${kb(savedBytes)})`);
  console.log(`  Stats:         ${result.stats.docs} docs, ${result.stats.chunks} chunks, ${result.stats.tags} tags, ${result.stats.links} links`);
  console.log(`  Orphan notes:  ${result.orphanCount}`);
  console.log(`  Broken links:  ${result.brokenLinkCount}${result.brokenLinks.length > 0 ? ` (${result.brokenLinks.slice(0, 5).map((l) => `[[${l}]]`).join(', ')})` : ''}`);
}

async function cmdTags(flags) {
  const limit = flags.limit !== undefined ? Number(flags.limit) : 50;
  if (!Number.isInteger(limit) || limit <= 0) throw new Error(`Invalid limit: ${flags.limit}`);

  const { dbPath } = ensureHome();
  const store = new Store(dbPath);
  const tags = store.listTags({ limit });
  store.close();

  if (flags.json) {
    console.log(JSON.stringify({ tags }, null, 2));
    return;
  }

  console.log(`Tags (${tags.length}):\n`);
  if (tags.length === 0) {
    console.log('No tags found yet. Add #tags or YAML frontmatter tags in your Markdown notes.');
    return;
  }
  for (const t of tags) {
    console.log(`  #${t.tag}  (${t.count})`);
  }
}

async function cmdExport(outArg, flags) {
  if (!outArg) {
    throw new Error('Usage: lumen export <file.json> [--source S] [--all] [--json]');
  }
  const { notesDir, clipsDir, clipboardDir, pluginsDataDir, dbPath } = ensureHome();
  const store = new Store(dbPath);
  const resolveSource = makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir });

  try {
    const payload = await exportMemories({
      store,
      resolveSource,
      source: flags.source || null,
      includeAll: Boolean(flags.all),
      version: PKG.version,
    });
    const outPath = await writeExportFile(outArg, payload);
    if (flags.json) {
      console.log(JSON.stringify({ output: outPath, count: payload.count, schema: payload.schema }, null, 2));
    } else {
      console.log(`Exported ${payload.count} memories -> ${outPath}`);
    }
  } finally {
    store.close();
  }
}

async function cmdImport(fileArg, flags) {
  if (!fileArg) {
    throw new Error('Usage: lumen import <file.json> [--source S] [--dry-run] [--json]');
  }
  const payload = await readImportFile(fileArg);
  const dryRun = Boolean(flags['dry-run']);
  const { notesDir, clipsDir, clipboardDir, pluginsDir, pluginsDataDir, modelsDir, dbPath } = ensureHome();
  const config = loadConfig();
  const store = new Store(dbPath);
  let indexer = null;

  if (!dryRun) {
    const embedder = await createEmbedder({
      model: config.model,
      cacheDir: modelsDir,
      hfEndpoint: config.hfEndpoint,
      allowDownload: false,
    });
    const pluginState = await loadPlugins(pluginsDir);
    indexer = new Indexer({
      store,
      getEmbedder: () => embedder,
      getFolders: () => getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir),
      customExtractors: pluginState.extractorsByExt,
    });
  }

  try {
    const result = await importMemories({
      payload,
      store,
      indexer,
      notesDir,
      clipsDir,
      clipboardDir,
      dryRun,
      source: flags.source || null,
    });
    if (flags.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (dryRun) {
      console.log(
        `Dry run: would import ${result.imported}, skip ${result.skipped} duplicates (total ${result.total}${result.filtered ? `, filtered ${result.filtered}` : ''}${result.invalid ? `, invalid ${result.invalid}` : ''}).`
      );
    } else {
      console.log(
        `Imported ${result.imported} memories, skipped ${result.skipped} duplicates (total ${result.total}${result.filtered ? `, filtered ${result.filtered}` : ''}${result.invalid ? `, invalid ${result.invalid}` : ''}).`
      );
    }
  } finally {
    store.close();
  }
}

async function cmdClip(urlArg, flags) {
  let content = '';
  if (flags.file) {
    const filePath = normalizePath(flags.file);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      throw new Error(`File not found: ${filePath}`);
    }
    content = fs.readFileSync(filePath, 'utf8');
  }
  const url = urlArg ? String(urlArg).trim() : null;
  const note = flags.note ? String(flags.note).trim() : '';
  if (!url && !content.trim() && !note) {
    throw new Error('Usage: lumen clip [url] [--title T] [--tags a,b] [--note N] [--file PATH] [--json]');
  }

  const { notesDir, clipsDir, clipboardDir, pluginsDir, pluginsDataDir, modelsDir, dbPath } = ensureHome();
  const config = loadConfig();
  const store = new Store(dbPath);
  const embedder = await createEmbedder({
    model: config.model,
    cacheDir: modelsDir,
    hfEndpoint: config.hfEndpoint,
    allowDownload: false,
  });
  const pluginState = await loadPlugins(pluginsDir);
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedder,
    getFolders: () => getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir),
    customExtractors: pluginState.extractorsByExt,
  });

  try {
    const saved = await saveWebClip({
      clipsDir,
      store,
      indexer,
      title: flags.title || '',
      url,
      content,
      tags: flags.tags || '',
      note,
    });
    if (flags.json) {
      console.log(JSON.stringify(saved, null, 2));
    } else {
      console.log(`Clipped #${saved.docId}: ${saved.title} -> ${saved.path}`);
    }
  } finally {
    store.close();
  }
}

async function cmdRelated(docIdArg, flags) {
  const docId = Number(docIdArg);
  if (!Number.isInteger(docId) || docId <= 0) {
    throw new Error('Usage: lumen related <docId> [--limit N] [--json]');
  }
  const limit = flags.limit !== undefined ? Number(flags.limit) : 5;
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`Invalid limit: ${flags.limit}`);
  }

  const { notesDir, clipsDir, clipboardDir, pluginsDataDir, dbPath } = ensureHome();
  const store = new Store(dbPath);
  const resolveSource = makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir });
  const res = findRelatedDocuments({ store, docId, limit, resolveSource });
  store.close();

  if (!res) {
    throw new Error(`Document not found: ${docId}`);
  }

  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  console.log(`Related to doc #${res.docId} (mode: ${res.mode}, ${res.results.length} results)\n`);
  if (res.results.length === 0) {
    console.log('No related documents found.');
    return;
  }
  for (let i = 0; i < res.results.length; i++) {
    const r = res.results[i];
    const simTag = r.similarity !== undefined ? ` sim=${r.similarity}` : '';
    console.log(`${i + 1}. #${r.docId} ${r.title} [${r.source}]${simTag}`);
    console.log(`   ${r.path}`);
    if (r.snippet) console.log(`   ${r.snippet}`);
    console.log('');
  }
}

async function cmdBacklinks(docIdArg, flags) {
  const docId = Number(docIdArg);
  if (!Number.isInteger(docId) || docId <= 0) {
    throw new Error('Usage: lumen backlinks <docId> [--limit N] [--json]');
  }
  const limit = flags.limit !== undefined ? Number(flags.limit) : 20;
  if (!Number.isInteger(limit) || limit <= 0) throw new Error(`Invalid limit: ${flags.limit}`);

  const { notesDir, clipsDir, clipboardDir, pluginsDataDir, dbPath } = ensureHome();
  const store = new Store(dbPath);
  const resolveSource = makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir });
  const found = store.findBacklinks(docId, { limit });
  store.close();

  if (!found) {
    throw new Error(`Document not found: ${docId}`);
  }

  const backlinks = found.backlinks.map((r) => {
    const clean = String(r.text || '').replace(/\s+/g, ' ').trim();
    return {
      docId: r.docId,
      title: r.title,
      path: r.path,
      ext: r.ext,
      mtime: r.mtime,
      pinned: Boolean(r.pinned),
      source: resolveSource(r.path, r.ext),
      snippet: clean.length > 180 ? `${clean.slice(0, 180)}…` : clean,
    };
  });

  if (flags.json) {
    console.log(JSON.stringify({ docId: found.docId, backlinks }, null, 2));
    return;
  }

  console.log(`Backlinks to doc #${found.docId}: ${backlinks.length}\n`);
  if (backlinks.length === 0) {
    console.log('No backlinks found.');
    return;
  }
  for (let i = 0; i < backlinks.length; i++) {
    const r = backlinks[i];
    console.log(`${i + 1}. #${r.docId} ${r.title} [${r.source}]`);
    console.log(`   ${r.path}`);
    if (r.snippet) console.log(`   ${r.snippet}`);
    console.log('');
  }
}

async function cmdMcp(rest) {
  const sub = rest[0];
  if (sub === 'config') {
    const snippet = {
      mcpServers: {
        lumen: {
          command: process.execPath,
          args: [path.resolve(ROOT_DIR, 'bin', 'lumen.js'), 'mcp'],
        },
      },
    };
    console.log(JSON.stringify(snippet, null, 2));
    return;
  }
  if (sub !== undefined) {
    throw new Error('Usage: lumen mcp [config]');
  }

  const { notesDir, clipsDir, clipboardDir, pluginsDir, pluginsDataDir, modelsDir, dbPath } = ensureHome();
  const config = loadConfig();
  const store = new Store(dbPath);
  const embedderRef = {
    current: await createEmbedder({
      model: config.model,
      cacheDir: modelsDir,
      hfEndpoint: config.hfEndpoint,
      allowDownload: false,
    }),
  };
  const pluginState = await loadPlugins(pluginsDir);
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedderRef.current,
    getFolders: () => getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir),
    customExtractors: pluginState.extractorsByExt,
  });

  const cleanup = () => {
    try {
      store.close();
    } catch {
      // ignore double close
    }
  };
  const onSig = () => {
    cleanup();
    process.exit(0);
  };
  process.once('SIGINT', onSig);
  process.once('SIGTERM', onSig);

  try {
    await runMcpStdio({
      store,
      embedderRef,
      indexer,
      notesDir,
      clipsDir,
      clipboardDir,
      pluginsDataDir,
      config,
      pluginState,
      version: PKG.version,
    });
  } finally {
    process.removeListener('SIGINT', onSig);
    process.removeListener('SIGTERM', onSig);
    cleanup();
  }
}

async function cmdStatus() {
  const { home, notesDir, clipsDir, clipboardDir, dbPath } = ensureHome();
  const config = loadConfig();
  const store = new Store(dbPath);
  const stats = store.stats();
  const embedder = await createEmbedder({
    model: config.model,
    cacheDir: path.join(home, 'models'),
    hfEndpoint: config.hfEndpoint,
    allowDownload: false,
  });
  const ocr = await createOcr();
  await ocr.close();
  store.close();

  console.log(`Lumen Home:    ${home}`);
  console.log(`Notes Dir:     ${notesDir}`);
  console.log(`Clips Dir:     ${clipsDir}`);
  console.log(`Clipboard Dir: ${clipboardDir}`);
  console.log(`Folders:       ${config.folders.length}`);
  console.log(`Documents:     ${stats.docs}`);
  console.log(`Chunks:        ${stats.chunks} (${stats.embedded} embedded)`);
  console.log(`Model:         ${config.model}`);
  console.log(`Semantic:      ${embedder.state}${embedder.message ? ` — ${embedder.message}` : ''}`);
  console.log(`Screenshots:   ${config.capture.screenshots.enabled ? 'on' : 'off'} (OCR: ${ocr.engine}, folders: ${config.capture.screenshots.folders.length})`);
  console.log(`Clipboard:     ${config.capture.clipboard.enabled ? 'on' : 'off'}`);
  console.log(`Local AI:      ${config.llm.provider} @ ${config.llm.baseUrl} (model: ${config.llm.model || 'auto'}, maxSources: ${config.llm.maxSources})`);
  if (config.hfEndpoint) {
    console.log(`HF Endpoint:   ${config.hfEndpoint}`);
  }
}

async function cmdAsk(queryParts, flags) {
  const query = queryParts.join(' ').trim();
  if (!query) {
    throw new Error('Usage: lumen ask <question...> [--model NAME] [--max-sources N] [--summarize] [--json]');
  }

  const { modelsDir, dbPath } = ensureHome();
  const config = loadConfig();
  const mode = flags.summarize ? 'summarize' : 'ask';
  const model = flags.model ? String(flags.model).trim() : config.llm.model;
  const maxSources = flags['max-sources'] !== undefined ? Number(flags['max-sources']) : config.llm.maxSources;
  if (!Number.isInteger(maxSources) || maxSources < 1 || maxSources > 10) {
    throw new Error(`Invalid --max-sources value: ${flags['max-sources']} (must be 1-10)`);
  }

  const store = new Store(dbPath);
  const embedder = await createEmbedder({
    model: config.model,
    cacheDir: modelsDir,
    hfEndpoint: config.hfEndpoint,
    allowDownload: false,
  });

  const qaOpts = {
    store,
    embedder,
    query,
    mode,
    provider: config.llm.provider,
    model,
    baseUrl: config.llm.baseUrl,
    apiKey: process.env.LUMEN_LLM_API_KEY || null,
    maxSources,
  };

  try {
    if (flags.json) {
      const result = await askMemory(qaOpts);
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    let sources = [];
    let cited = [];
    let usedModel = model || 'auto';
    let tookMs = 0;

    for await (const ev of askMemoryStream(qaOpts)) {
      if (ev.type === 'sources') {
        sources = ev.sources;
      } else if (ev.type === 'token') {
        process.stdout.write(ev.delta);
      } else if (ev.type === 'done') {
        if (!ev.model && ev.answer) {
          process.stdout.write(ev.answer);
        }
        usedModel = ev.model || usedModel;
        cited = ev.cited || [];
        tookMs = ev.tookMs || 0;
      }
    }

    console.log(`\n\nSources (${usedModel}, ${tookMs}ms):`);
    if (sources.length === 0) {
      console.log('  (none)');
      return;
    }
    for (const s of sources) {
      const mark = cited.includes(s.index) ? ' [cited]' : '';
      console.log(`  [${s.index}] ${s.title}${mark} (${s.path})`);
    }
  } finally {
    store.close();
  }
}

async function cmdLlm(rest, flags) {
  const config = loadConfig();
  const sub = rest[0] || 'status';

  if (sub === 'status') {
    const status = await checkLlm({
      provider: config.llm.provider,
      baseUrl: config.llm.baseUrl,
      apiKey: process.env.LUMEN_LLM_API_KEY || null,
    });
    console.log(`Provider:     ${status.provider}`);
    console.log(`Endpoint URL: ${status.baseUrl}`);
    console.log(`State:        ${status.state}${status.message ? ` — ${status.message}` : ''}`);
    console.log(`Model config: ${config.llm.model || 'auto'} (active: ${config.llm.model || status.defaultModel || 'none'})`);
    console.log(`Max sources:  ${config.llm.maxSources}`);
    if (status.models.length > 0) {
      console.log('Installed models:');
      for (const m of status.models) {
        console.log(`  - ${m.name}${m.isEmbedding ? ' (embedding)' : ''}`);
      }
    }
    return;
  }

  if (sub === 'config') {
    const prevProvider = normalizeLlmProvider(config.llm.provider);
    if (flags.provider !== undefined) {
      const rawProv = String(flags.provider).trim().toLowerCase();
      if (rawProv !== 'ollama' && rawProv !== 'openai') {
        throw new Error('Invalid --provider value (must be "ollama" or "openai")');
      }
      config.llm.provider = rawProv;
      if (flags.url === undefined && flags['ollama-url'] === undefined && rawProv !== prevProvider) {
        const oldDefault = prevProvider === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL;
        const newDefault = rawProv === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL;
        if (config.llm.baseUrl === oldDefault) {
          config.llm.baseUrl = newDefault;
        }
      }
    }
    const urlFlag = flags.url !== undefined ? flags.url : flags['ollama-url'];
    if (urlFlag !== undefined) {
      const rawUrl = String(urlFlag).trim().replace(/\/+$/, '');
      const fallbackUrl = config.llm.provider === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL;
      const targetUrl = rawUrl || fallbackUrl;
      if (!flags['allow-remote'] && !isLoopbackUrl(targetUrl)) {
        throw new Error('Only loopback local AI URLs (127.0.0.1 / localhost / ::1) are allowed. Pass --allow-remote to override.');
      }
      config.llm.baseUrl = targetUrl;
    }
    if (flags.model !== undefined) {
      const rawModel = String(flags.model).trim();
      config.llm.model = !rawModel || rawModel.toLowerCase() === 'auto' ? null : rawModel;
    }
    if (flags['max-sources'] !== undefined) {
      const n = Number(flags['max-sources']);
      if (!Number.isInteger(n) || n < 1 || n > 10) {
        throw new Error(`Invalid --max-sources value: ${flags['max-sources']} (must be 1-10)`);
      }
      config.llm.maxSources = n;
    }
    saveConfig(config);
    console.log(`Saved LLM config: provider=${config.llm.provider}, url=${config.llm.baseUrl}, model=${config.llm.model || 'auto'}, maxSources=${config.llm.maxSources}`);
    return;
  }

  throw new Error('Usage: lumen llm [status | config [--provider ollama|openai] [--url URL] [--model NAME|auto] [--max-sources N] [--allow-remote]]');
}

async function cmdCapture(rest, flags) {
  const config = loadConfig();
  const sub = rest[0];

  if (!sub) {
    const ocr = await createOcr();
    await ocr.close();
    console.log(`Screenshots OCR: ${config.capture.screenshots.enabled ? 'on' : 'off'} (engine: ${ocr.engine})`);
    if (config.capture.screenshots.folders.length === 0) {
      const detected = detectScreenshotFolders();
      console.log(`  Configured folders: (none; auto-detects: ${detected.join(', ') || 'none'})`);
    } else {
      console.log(`  Folders: ${config.capture.screenshots.folders.join(', ')}`);
    }
    console.log(`Clipboard memory: ${config.capture.clipboard.enabled ? 'on' : 'off'}`);
    return;
  }

  if (sub === 'screenshots') {
    const toggle = rest[1];
    if (toggle !== 'on' && toggle !== 'off') {
      throw new Error('Usage: lumen capture screenshots on|off [--folder DIR]');
    }
    config.capture.screenshots.enabled = toggle === 'on';

    if (flags.lang) {
      config.capture.screenshots.ocrLang = String(flags.lang).trim() || 'auto';
    }

    if (flags.folder) {
      const resolved = normalizePath(flags.folder);
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
        throw new Error(`Directory not found: ${resolved}`);
      }
      if (!config.capture.screenshots.folders.some((f) => samePath(f, resolved))) {
        config.capture.screenshots.folders.push(resolved);
      }
    } else if (toggle === 'on' && config.capture.screenshots.folders.length === 0) {
      config.capture.screenshots.folders = detectScreenshotFolders();
    }

    saveConfig(config);
    console.log(
      `Screenshot OCR ${toggle}. Folders: ${config.capture.screenshots.folders.join(', ') || '(none)'}`
    );
    return;
  }

  if (sub === 'clipboard') {
    const toggle = rest[1];
    if (toggle !== 'on' && toggle !== 'off') {
      throw new Error('Usage: lumen capture clipboard on|off');
    }
    config.capture.clipboard.enabled = toggle === 'on';
    saveConfig(config);
    console.log(`Clipboard memory ${toggle}. (Passwords & API keys are filtered automatically.)`);
    return;
  }

  throw new Error('Usage: lumen capture [screenshots on|off [--folder DIR] | clipboard on|off]');
}

async function cmdOcr(imgArg, flags = {}) {
  if (!imgArg) throw new Error('Usage: lumen ocr <image> [--lang CODE]');
  const resolved = normalizePath(imgArg);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Image not found: ${resolved}`);
  }
  const config = loadConfig();
  const lang = flags.lang || config.capture.screenshots.ocrLang || 'auto';
  const ocr = await createOcr({ lang });
  try {
    if (ocr.engine === 'unsupported') {
      throw new Error(`OCR unsupported: ${ocr.reason || 'no engine available'}`);
    }
    const text = await ocr.recognize(resolved);
    if (!text) {
      console.log('(no text recognized)');
    } else {
      console.log(text);
    }
  } finally {
    await ocr.close();
  }
}

async function cmdPlugins(rest) {
  const { notesDir, clipsDir, modelsDir, clipboardDir, pluginsDir, pluginsDataDir, dbPath } = ensureHome();
  const sub = rest[0] || 'list';
  const pluginState = await loadPlugins(pluginsDir);

  if (sub === 'list') {
    console.log(`Plugins Dir: ${pluginsDir}`);
    if (pluginState.plugins.length === 0) {
      console.log('No plugins installed. Copy plugins from examples/plugins/ into the directory above.');
    } else {
      console.log(`Loaded ${pluginState.plugins.length} plugin(s):`);
      for (const p of pluginState.plugins) {
        const caps = [];
        if (p.hasExtract) caps.push(`extract(${p.extensions.join(', ')})`);
        if (p.hasSync) caps.push('sync');
        console.log(`  - ${p.name} [${caps.join(', ')}]`);
      }
    }
    if (pluginState.errors.length > 0) {
      console.log('Load errors:');
      for (const e of pluginState.errors) {
        console.log(`  ! ${e.file}: ${e.error}`);
      }
    }
    return;
  }

  if (sub === 'sync') {
    const res = await pluginState.runSync({ pluginsDataDir });
    console.log(`Plugin sync finished. Wrote ${res.written.length} file(s).`);
    for (const e of res.errors) {
      console.warn(`  ! [${e.plugin}] ${e.error}`);
    }
    if (res.written.length > 0) {
      const config = loadConfig();
      const store = new Store(dbPath);
      const embedder = await createEmbedder({
        model: config.model,
        cacheDir: modelsDir,
        hfEndpoint: config.hfEndpoint,
        allowDownload: false,
      });
      const indexer = new Indexer({
        store,
        getEmbedder: () => embedder,
        getFolders: () => getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir),
        customExtractors: pluginState.extractorsByExt,
      });
      try {
        for (const p of res.written) {
          await indexer.indexFile(p);
        }
        await indexer.embedPending();
      } finally {
        store.close();
      }
    }
    return;
  }

  throw new Error('Usage: lumen plugins [list | sync]');
}

async function cmdModelDownload(flags) {
  const { modelsDir } = ensureHome();
  const config = loadConfig();
  if (flags['hf-endpoint']) {
    config.hfEndpoint = flags['hf-endpoint'];
    saveConfig(config);
    console.log(`Saved HF endpoint: ${config.hfEndpoint}`);
  }

  console.log(`Downloading model "${config.model}" into ${modelsDir}...`);
  const res = await createEmbedder({
    model: config.model,
    cacheDir: modelsDir,
    hfEndpoint: config.hfEndpoint,
    allowDownload: true,
  });

  if (res.state !== 'ready') {
    throw new Error(res.message || `Download failed (state=${res.state})`);
  }
  console.log(`Model ready! Dimension: ${res.dim}`);
}

async function main() {
  const { positionals, flags } = parseFlags(process.argv.slice(2));

  if (flags.help || flags.h) {
    printHelp();
    return;
  }
  if (flags.version || flags.v) {
    console.log(PKG.version);
    return;
  }

  const cmd = positionals[0] || 'start';
  const rest = positionals.slice(1);

  if (cmd === 'start') {
    await cmdStart(flags);
  } else if (cmd === 'add') {
    await cmdAdd(rest[0]);
  } else if (cmd === 'remove') {
    await cmdRemove(rest[0]);
  } else if (cmd === 'folders') {
    await cmdFolders();
  } else if (cmd === 'index') {
    await cmdIndex();
  } else if (cmd === 'search') {
    await cmdSearch(rest, flags);
  } else if (cmd === 'recent') {
    await cmdRecent(flags);
  } else if (cmd === 'pin') {
    await cmdPin(rest[0], true, flags);
  } else if (cmd === 'unpin') {
    await cmdPin(rest[0], false, flags);
  } else if (cmd === 'doctor') {
    await cmdDoctor(flags);
  } else if (cmd === 'optimize') {
    await cmdOptimize(flags);
  } else if (cmd === 'daily') {
    await cmdDaily(flags);
  } else if (cmd === 'tags') {
    await cmdTags(flags);
  } else if (cmd === 'export') {
    await cmdExport(rest[0], flags);
  } else if (cmd === 'import') {
    await cmdImport(rest[0], flags);
  } else if (cmd === 'clip') {
    await cmdClip(rest[0], flags);
  } else if (cmd === 'related') {
    await cmdRelated(rest[0], flags);
  } else if (cmd === 'backlinks') {
    await cmdBacklinks(rest[0], flags);
  } else if (cmd === 'mcp') {
    await cmdMcp(rest);
  } else if (cmd === 'ask') {
    await cmdAsk(rest, flags);
  } else if (cmd === 'llm') {
    await cmdLlm(rest, flags);
  } else if (cmd === 'status') {
    await cmdStatus();
  } else if (cmd === 'capture') {
    await cmdCapture(rest, flags);
  } else if (cmd === 'ocr') {
    await cmdOcr(rest[0], flags);
  } else if (cmd === 'plugins') {
    await cmdPlugins(rest);
  } else if (cmd === 'model' && rest[0] === 'download') {
    await cmdModelDownload(flags);
  } else {
    throw new Error(`Unknown command: ${positionals.join(' ')}. Run "lumen --help" for usage.`);
  }
}

main().catch((err) => {
  console.error(`Error: ${err?.message || err}`);
  process.exit(1);
});
