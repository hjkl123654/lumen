import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Indexer } from '../src/indexer.js';
import { hybridSearch } from '../src/search.js';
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
