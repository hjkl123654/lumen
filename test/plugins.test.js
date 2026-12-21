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

test('rss-feed and readwise-csv plugins parse XML/CSV and sync notes offline', async () => {
  const { default: rssPlugin, parseFeedXml } = await import('../examples/plugins/rss-feed.mjs');
  const { default: csvPlugin, parseCsv } = await import('../examples/plugins/readwise-csv.mjs');

  const rssXml = `<?xml version="1.0"?>
  <rss version="2.0"><channel><item>
    <title><![CDATA[Local AI Advances]]></title>
    <link>https://example.com/local-ai</link>
    <description><![CDATA[<p>Fast offline <b>embeddings</b> on CPU.</p>]]></description>
    <pubDate>Mon, 21 Dec 2026 08:00:00 GMT</pubDate>
  </item></channel></rss>`;
  const rssItems = parseFeedXml(rssXml);
  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].title, 'Local AI Advances');
  assert.equal(rssItems[0].link, 'https://example.com/local-ai');
  assert.ok(rssItems[0].summary.includes('embeddings'));

  const atomXml = `<feed xmlns="http://www.w3.org/2005/Atom">
    <entry>
      <title>SQLite 3.55</title>
      <link href="https://sqlite.org/news.html" />
      <summary>Faster trigram queries.</summary>
      <updated>2026-12-20T00:00:00Z</updated>
    </entry>
  </feed>`;
  const atomItems = parseFeedXml(atomXml);
  assert.equal(atomItems.length, 1);
  assert.equal(atomItems[0].title, 'SQLite 3.55');
  assert.equal(atomItems[0].link, 'https://sqlite.org/news.html');

  const csvRaw = 'Highlight,Book Title,Author,Note,Tags\n"Knowledge compounds\nover time.","Second Brain","Lin","Great quote","pkm, local"\n';
  const parsedRows = parseCsv(csvRaw);
  assert.equal(parsedRows.length, 2);
  assert.ok(parsedRows[1][0].includes('over time.'));

  const dir = createTempDir('plugins-new');
  const rssFile = path.join(dir, 'feed.xml');
  const csvFile = path.join(dir, 'highlights.csv');
  await fs.writeFile(rssFile, rssXml, 'utf8');
  await fs.writeFile(csvFile, csvRaw, 'utf8');

  const written = [];
  const ctx = {
    async writeNote(slug, title, md) {
      written.push({ slug, title, md });
      return `${slug}.md`;
    },
  };

  const prevRss = process.env.LUMEN_RSS_FILES;
  const prevCsv = process.env.LUMEN_CSV_FILE;
  process.env.LUMEN_RSS_FILES = rssFile;
  process.env.LUMEN_CSV_FILE = csvFile;

  try {
    await rssPlugin.sync(ctx);
    await csvPlugin.sync(ctx);
    assert.equal(written.length, 2);
    assert.ok(written[0].md.includes('#rss'));
    assert.ok(written[1].md.includes('#highlight'));
    assert.ok(written[1].md.includes('#pkm'));
    assert.ok(written[1].md.includes('Great quote'));
  } finally {
    if (prevRss === undefined) delete process.env.LUMEN_RSS_FILES;
    else process.env.LUMEN_RSS_FILES = prevRss;
    if (prevCsv === undefined) delete process.env.LUMEN_CSV_FILE;
    else process.env.LUMEN_CSV_FILE = prevCsv;
    removeTempDir(dir);
  }
});
