import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Indexer } from '../src/indexer.js';
import { loadPlugins } from '../src/plugins.js';
import { hybridSearch } from '../src/search.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir, REPO_ROOT } from './helpers.js';

test('loadPlugins loads example plugins, tolerates broken plugins, syncs bookmarks, and indexes .canvas files', async () => {
  const dir = createTempDir('plugins');
  const pluginsDir = path.join(dir, 'plugins');
  const dataDir = path.join(dir, 'plugins-data');
  const docsDir = path.join(dir, 'docs');
  await fs.mkdir(pluginsDir, { recursive: true });
  await fs.mkdir(dataDir, { recursive: true });
  await fs.mkdir(docsDir, { recursive: true });

  // Copy example plugins into temporary pluginsDir
  await fs.copyFile(
    path.join(REPO_ROOT, 'examples', 'plugins', 'obsidian-canvas.mjs'),
    path.join(pluginsDir, 'obsidian-canvas.mjs')
  );
  await fs.copyFile(
    path.join(REPO_ROOT, 'examples', 'plugins', 'bookmarks-html.mjs'),
    path.join(pluginsDir, 'bookmarks-html.mjs')
  );

  // Add a deliberately broken plugin to verify fault tolerance
  await fs.writeFile(path.join(pluginsDir, 'broken.mjs'), 'export default { bad: true };', 'utf8');

  // Create a sample Obsidian .canvas file
  const canvasPath = path.join(docsDir, 'architecture.canvas');
  await fs.writeFile(
    canvasPath,
    JSON.stringify({
      nodes: [
        { id: '1', type: 'text', text: 'Local Knowledge Graph Blueprint' },
        { id: '2', type: 'file', file: 'notes/rag-design.md' },
      ],
    }),
    'utf8'
  );

  // Create a Netscape HTML bookmarks export
  const bookmarksPath = path.join(dir, 'bookmarks.html');
  await fs.writeFile(
    bookmarksPath,
    '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><A HREF="https://sqlite.org/fts5.html">SQLite FTS5 Docs</A></DL>',
    'utf8'
  );

  const prevEnv = process.env.LUMEN_BOOKMARKS_FILE;
  process.env.LUMEN_BOOKMARKS_FILE = bookmarksPath;

  const store = new Store(path.join(dir, 'lumen.db'));
  try {
    const state = await loadPlugins(pluginsDir);
    assert.equal(state.plugins.length, 2);
    assert.equal(state.errors.length, 1);
    assert.ok(state.extractorsByExt.has('.canvas'));

    const syncRes = await state.runSync({ pluginsDataDir: dataDir });
    assert.equal(syncRes.errors.length, 0);
    assert.equal(syncRes.written.length, 1);
    const writtenContent = await fs.readFile(syncRes.written[0], 'utf8');
    assert.ok(writtenContent.includes('SQLite FTS5 Docs'));
    assert.ok(writtenContent.includes('https://sqlite.org/fts5.html'));

    const embedder = createFakeEmbedder();
    const indexer = new Indexer({
      store,
      getEmbedder: () => embedder,
      getFolders: () => [docsDir, dataDir],
      customExtractors: state.extractorsByExt,
    });
    await indexer.indexAll();

    const canvasHit = await hybridSearch({ store, embedder, query: 'Blueprint' });
    assert.ok(canvasHit.results.some((r) => r.path === path.resolve(canvasPath)));

    const bmHit = await hybridSearch({ store, embedder, query: 'FTS5 Docs' });
    assert.ok(bmHit.results.some((r) => r.path === path.resolve(syncRes.written[0])));
  } finally {
    if (prevEnv === undefined) delete process.env.LUMEN_BOOKMARKS_FILE;
    else process.env.LUMEN_BOOKMARKS_FILE = prevEnv;
    store.close();
    removeTempDir(dir);
  }
});
