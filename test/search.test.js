import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Indexer } from '../src/indexer.js';
import { hybridSearch, parseSearchQuery, parseSince } from '../src/search.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir } from './helpers.js';

test('Indexer and hybridSearch cover FTS trigram, short LIKE fallback, semantic mode, updates, and deletions', async () => {
  const dir = createTempDir('search');
  const docsDir = path.join(dir, 'docs');
  await fs.mkdir(docsDir, { recursive: true });

  const zhFile = path.join(docsDir, 'vector.md');
  const enFile = path.join(docsDir, 'privacy.md');
  await fs.writeFile(zhFile, '# 向量检索指南\n\n这里介绍如何保护个人隐私以及本地向量数据库的设计。', 'utf8');
  await fs.writeFile(enFile, '# Local First Architecture\n\nKeep all embeddings and notes stored locally on disk.', 'utf8');

  const store = new Store(path.join(dir, 'lumen.db'));
  let activeEmbedder = createFakeEmbedder();
  const indexer = new Indexer({
    store,
    getEmbedder: () => activeEmbedder,
    getFolders: () => [docsDir],
  });

  try {
    await indexer.indexAll();
    const st = store.stats();
    assert.equal(st.docs, 2);
    assert.ok(st.embedded >= 2);

    // 3+ char Chinese query -> FTS trigram
    const ftsRes = await hybridSearch({ store, embedder: activeEmbedder, query: '向量数据库' });
    assert.equal(ftsRes.mode, 'hybrid');
    assert.ok(ftsRes.results.length >= 1);
    assert.equal(ftsRes.results[0].path, path.resolve(zhFile));
    assert.ok(ftsRes.results[0].matchedBy.includes('keyword'));
    assert.ok(ftsRes.results[0].matchedBy.includes('semantic'));

    // 2 char Chinese query -> LIKE fallback
    const shortRes = await hybridSearch({ store, embedder: activeEmbedder, query: '隐私' });
    assert.ok(shortRes.results.some((r) => r.path === path.resolve(zhFile) && r.matchedBy.includes('keyword')));

    // Keyword-only fallback when embedder is null
    const kwOnly = await hybridSearch({ store, embedder: null, query: 'embeddings locally' });
    assert.equal(kwOnly.mode, 'keyword');
    assert.equal(kwOnly.results[0].path, path.resolve(enFile));

    // Modify file -> reindex updates content
    await fs.writeFile(enFile, '# Updated Title\n\nBrand new quantum search notes.', 'utf8');
    // Ensure mtime/size changes reliably
    const future = new Date(Date.now() + 2000);
    await fs.utimes(enFile, future, future);
    await indexer.indexAll();

    const updatedRes = await hybridSearch({ store, embedder: activeEmbedder, query: 'quantum search' });
    assert.equal(updatedRes.results[0].title, 'Updated Title');

    // Delete file -> reindex removes document
    await fs.unlink(zhFile);
    await indexer.indexAll();
    assert.equal(store.stats().docs, 1);
    const afterDel = await hybridSearch({ store, embedder: null, query: '向量数据库' });
    assert.equal(afterDel.results.length, 0);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});

test('parseSearchQuery, filename match, AND ranking, ext/since filters, and recent fallback', async () => {
  const now = Date.now();
  const parsed = parseSearchQuery('source:note ext:md since:7d 手冲 咖啡', now);
  assert.equal(parsed.text, '手冲 咖啡');
  assert.equal(parsed.source, 'note');
  assert.equal(parsed.ext, '.md');
  assert.equal(parsed.sinceRaw, '7d');
  assert.ok(parsed.sinceMs !== null && parsed.sinceMs < now);
  assert.equal(parseSince('invalid'), null);

  const dir = createTempDir('search-v2');
  const docsDir = path.join(dir, 'docs');
  await fs.mkdir(docsDir, { recursive: true });

  const fileA = path.join(docsDir, 'alpha-blueprint.md');
  const fileB = path.join(docsDir, 'beta.txt');
  const fileC = path.join(docsDir, 'old-note.md');
  await fs.writeFile(fileA, '# Alpha Note\n\nCovers vector ranking and local caching in detail.', 'utf8');
  await fs.writeFile(fileB, 'Mentions vector only without the second term.', 'utf8');
  await fs.writeFile(fileC, '# Old Note\n\nHistorical vector archive.', 'utf8');

  const oldDate = new Date(Date.now() - 40 * 24 * 3600 * 1000);
  await fs.utimes(fileC, oldDate, oldDate);

  const store = new Store(path.join(dir, 'lumen.db'));
  const indexer = new Indexer({
    store,
    getEmbedder: () => null,
    getFolders: () => [docsDir],
  });

  try {
    await indexer.indexAll();

    // Filename match even though body lacks "blueprint"
    const byName = await hybridSearch({ store, embedder: null, query: 'blueprint' });
    assert.equal(byName.results.length, 1);
    assert.equal(byName.results[0].path, path.resolve(fileA));

    // Multi-term AND ranks ahead of single-term OR
    const multi = await hybridSearch({ store, embedder: null, query: 'vector ranking' });
    assert.equal(multi.results[0].path, path.resolve(fileA));

    // Inline ext + since filter
    const filtered = await hybridSearch({ store, embedder: null, query: 'ext:md since:7d vector' });
    assert.equal(filtered.results.length, 1);
    assert.equal(filtered.results[0].path, path.resolve(fileA));

    // Filter-only empty text falls back to recent mode
    const recentMode = await hybridSearch({ store, embedder: null, query: 'ext:txt' });
    assert.equal(recentMode.mode, 'recent');
    assert.equal(recentMode.results.length, 1);
    assert.equal(recentMode.results[0].path, path.resolve(fileB));

    // Quoted exact phrase & exclusion syntax
    const phraseParsed = parseSearchQuery('"vector ranking" -historical -"old note"');
    assert.deepEqual(phraseParsed.phrases, ['vector ranking']);
    assert.deepEqual(phraseParsed.exclude, ['historical', 'old note']);

    const phraseHit = await hybridSearch({ store, embedder: null, query: '"vector ranking"' });
    assert.equal(phraseHit.results.length, 1);
    assert.equal(phraseHit.results[0].path, path.resolve(fileA));

    const excludedHit = await hybridSearch({ store, embedder: null, query: 'vector -archive -only' });
    assert.equal(excludedHit.results.length, 1);
    assert.equal(excludedHit.results[0].path, path.resolve(fileA));

    const recentExcluded = await hybridSearch({ store, embedder: null, query: 'ext:md -archive' });
    assert.equal(recentExcluded.mode, 'recent');
    assert.equal(recentExcluded.results.length, 1);
    assert.equal(recentExcluded.results[0].path, path.resolve(fileA));
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
