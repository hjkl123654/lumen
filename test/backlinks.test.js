import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { buildMemoryGraph } from '../src/graph.js';
import { Store } from '../src/store.js';
import { createTempDir, removeTempDir } from './helpers.js';

test('document_links extracts links across many chunks, finds backlinks, and resolves wikilink targets', () => {
  const dir = createTempDir('backlinks');
  const store = new Store(path.join(dir, 'lumen.db'));

  try {
    const idTarget = store.upsertDocument(
      { path: path.join(dir, 'target-note.md'), title: 'Target Note', ext: '.md', size: 80, mtime: 1000 },
      ['# Target Note\n\nCentral destination document.']
    );
    const idRefByTitle = store.upsertDocument(
      { path: path.join(dir, 'ref-one.md'), title: 'Ref One', ext: '.md', size: 80, mtime: 2000 },
      [
        'Chunk 0 intro',
        'Chunk 1 body',
        'Chunk 2 body',
        'Chunk 3 body',
        'Chunk 4 body',
        'Chunk 5 body',
        'Chunk 6 late link to [[Target Note|Custom Alias]] and [[target-note#Section]].',
      ]
    );
    const idRefByStem = store.upsertDocument(
      { path: path.join(dir, 'ref-two.md'), title: 'Ref Two', ext: '.md', size: 80, mtime: 3000 },
      ['Mentions [[target-note]] and self [[Ref Two]].']
    );
    store.setPinned(idRefByTitle, true);

    assert.equal(store.stats().links >= 3, true);
    assert.deepEqual(store.getOutgoingLinks(idRefByTitle), ['target note', 'target-note']);

    const bl = store.findBacklinks(idTarget);
    assert.equal(bl.docId, idTarget);
    // Pinned doc comes first even though its mtime is older
    assert.deepEqual(
      bl.backlinks.map((r) => r.docId),
      [idRefByTitle, idRefByStem]
    );

    // Self-links never appear in backlinks
    const selfBl = store.findBacklinks(idRefByStem);
    assert.equal(selfBl.backlinks.length, 0);

    // resolveWikiTarget supports title, filename stem, alias, and heading fragment
    assert.equal(store.resolveWikiTarget('Target Note')?.docId, idTarget);
    assert.equal(store.resolveWikiTarget('Target Note|Alias')?.docId, idTarget);
    assert.equal(store.resolveWikiTarget('target-note#Heading')?.docId, idTarget);
    assert.equal(store.resolveWikiTarget('nonexistent-note'), null);

    // Graph uses document_links index and picks up the link in chunk 6!
    const graph = buildMemoryGraph({ store, maxNodes: 20, resolveSource: () => 'note' });
    const wikiEdges = graph.edges.filter((e) => e.type === 'wikilink');
    assert.equal(wikiEdges.length, 2);
    assert.ok(wikiEdges.some((e) => e.source === Math.min(idTarget, idRefByTitle) && e.target === Math.max(idTarget, idRefByTitle)));
  } finally {
    store.close();
    removeTempDir(dir);
  }
});

test('Store backfills document_links on legacy databases without links_backfilled_v1 meta flag', () => {
  const dir = createTempDir('backlinks-legacy');
  const dbPath = path.join(dir, 'legacy.db');
  const legacy = new DatabaseSync(dbPath);
  legacy.exec(`
    CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE documents(
      id INTEGER PRIMARY KEY,
      path TEXT UNIQUE NOT NULL,
      title TEXT,
      ext TEXT,
      size INTEGER,
      mtime INTEGER,
      indexed_at INTEGER
    );
    CREATE TABLE chunks(
      id INTEGER PRIMARY KEY,
      doc_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      ord INTEGER,
      text TEXT NOT NULL,
      embedding BLOB
    );
  `);
  legacy.prepare('INSERT INTO documents(id, path, title, ext, size, mtime, indexed_at) VALUES (1, ?, ?, ?, 10, 1000, 1000)')
    .run(path.join(dir, 'alpha.md'), 'Alpha', '.md');
  legacy.prepare('INSERT INTO documents(id, path, title, ext, size, mtime, indexed_at) VALUES (2, ?, ?, ?, 10, 2000, 2000)')
    .run(path.join(dir, 'beta.md'), 'Beta', '.md');
  legacy.prepare('INSERT INTO chunks(doc_id, ord, text) VALUES (1, 0, ?)')
    .run('Alpha body');
  legacy.prepare('INSERT INTO chunks(doc_id, ord, text) VALUES (2, 0, ?)')
    .run('Beta references [[Alpha]]');
  legacy.close();

  const store = new Store(dbPath);
  try {
    const bl = store.findBacklinks(1);
    assert.equal(bl.backlinks.length, 1);
    assert.equal(bl.backlinks[0].docId, 2);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});

test('store.optimize runs FTS5/WAL/VACUUM maintenance and reports orphans and broken wikilinks', () => {
  const dir = createTempDir('optimize');
  const store = new Store(path.join(dir, 'lumen.db'));
  try {
    store.upsertDocument(
      { path: path.join(dir, 'hub.md'), title: 'Hub Note', ext: '.md', size: 40, mtime: 1000 },
      ['Links to [[Missing Target]].']
    );
    store.upsertDocument(
      { path: path.join(dir, 'orphan.md'), title: 'Orphan Note', ext: '.md', size: 40, mtime: 2000 },
      ['Completely isolated plain note without tags or links.']
    );

    const opt = store.optimize();
    assert.equal(opt.stats.docs, 2);
    assert.equal(opt.orphanCount, 1);
    assert.equal(opt.brokenLinkCount, 1);
    assert.deepEqual(opt.brokenLinks, ['missing target']);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
