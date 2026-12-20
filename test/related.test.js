import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Indexer } from '../src/indexer.js';
import { findRelatedDocuments } from '../src/related.js';
import { Store } from '../src/store.js';
import { createTempDir, removeTempDir } from './helpers.js';

function norm(vec) {
  let sum = 0;
  for (const v of vec) sum += v * v;
  const n = Math.sqrt(sum) || 1;
  return new Float32Array(vec.map((v) => v / n));
}

test('findRelatedDocuments returns semantic neighbors excluding self and handles missing docId', async () => {
  const dir = createTempDir('related-vec');
  const store = new Store(path.join(dir, 'lumen.db'));

  try {
    const idCoffee1 = store.upsertDocument(
      { path: path.join(dir, 'coffee1.md'), title: 'Pour-Over Guide', ext: '.md', size: 40, mtime: 1000 },
      ['Pour-over coffee brewing at 92C with V60 dripper.']
    );
    const idCoffee2 = store.upsertDocument(
      { path: path.join(dir, 'coffee2.md'), title: 'Espresso Dial-In', ext: '.md', size: 40, mtime: 2000 },
      ['Espresso extraction ratio and burr grinder settings.']
    );
    const idRust = store.upsertDocument(
      { path: path.join(dir, 'rust.md'), title: 'Rust Ownership', ext: '.md', size: 40, mtime: 3000 },
      ['Borrow checker enforces memory safety without garbage collection.']
    );

    const c1 = store.db.prepare('SELECT id FROM chunks WHERE doc_id = ?').get(idCoffee1).id;
    const c2 = store.db.prepare('SELECT id FROM chunks WHERE doc_id = ?').get(idCoffee2).id;
    const c3 = store.db.prepare('SELECT id FROM chunks WHERE doc_id = ?').get(idRust).id;

    store.setEmbedding(c1, norm([1.0, 0.0, 0.0, 0.0]));
    store.setEmbedding(c2, norm([0.92, 0.39, 0.0, 0.0]));
    store.setEmbedding(c3, norm([0.0, 0.0, 1.0, 0.0]));

    const res = findRelatedDocuments({ store, docId: idCoffee1, limit: 5 });
    assert.ok(res);
    assert.equal(res.docId, idCoffee1);
    assert.equal(res.mode, 'semantic');
    assert.equal(res.results.length, 1);
    assert.equal(res.results[0].docId, idCoffee2);
    assert.ok(res.results[0].similarity > 0.9);
    assert.ok(!res.results.some((r) => r.docId === idCoffee1));

    const missing = findRelatedDocuments({ store, docId: 999999 });
    assert.equal(missing, null);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});

test('findRelatedDocuments falls back to keyword matching when embeddings are absent', async () => {
  const dir = createTempDir('related-kw');
  const notesDir = path.join(dir, 'notes');
  await fs.mkdir(notesDir, { recursive: true });
  const f1 = path.join(notesDir, 'sqlite-fts.md');
  const f2 = path.join(notesDir, 'sqlite-wal.md');
  const f3 = path.join(notesDir, 'baking.md');
  await fs.writeFile(f1, '# SQLite FTS5 Search\n\nUsing sqlite trigram tokenizer for fast offline search.', 'utf8');
  await fs.writeFile(f2, '# SQLite WAL Mode\n\nTuning sqlite concurrency and fast offline reads.', 'utf8');
  await fs.writeFile(f3, '# Sourdough Bread\n\nHydration ratios, proofing baskets, and dutch ovens.', 'utf8');

  const store = new Store(path.join(dir, 'lumen.db'));
  const indexer = new Indexer({
    store,
    getEmbedder: () => null,
    getFolders: () => [notesDir],
  });

  try {
    await indexer.indexAll();
    const doc1 = store.getDoc(f1);
    const doc2 = store.getDoc(f2);

    const res = findRelatedDocuments({
      store,
      docId: doc1.id,
      limit: 5,
      resolveSource: () => 'note',
    });
    assert.ok(res);
    assert.equal(res.mode, 'keyword');
    assert.ok(res.results.length >= 1);
    assert.equal(res.results[0].docId, doc2.id);
    assert.equal(res.results[0].source, 'note');
    assert.ok(!res.results.some((r) => r.docId === doc1.id));
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
