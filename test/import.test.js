import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { exportMemories } from '../src/export.js';
import { importMemories, parseImportPayload, readImportFile } from '../src/import.js';
import { Indexer } from '../src/indexer.js';
import { hybridSearch } from '../src/search.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir } from './helpers.js';

test('exportMemories -> importMemories round-trips sources, mtime, tags, and deduplicates', async () => {
  const srcDir = createTempDir('import-src');
  const dstDir = createTempDir('import-dst');
  const srcNotes = path.join(srcDir, 'notes');
  const srcClips = path.join(srcDir, 'clips');
  const srcClipb = path.join(srcDir, 'clipboard');
  const dstNotes = path.join(dstDir, 'notes');
  const dstClips = path.join(dstDir, 'clips');
  const dstClipb = path.join(dstDir, 'clipboard');

  await Promise.all([
    fs.mkdir(srcNotes, { recursive: true }),
    fs.mkdir(srcClips, { recursive: true }),
    fs.mkdir(srcClipb, { recursive: true }),
  ]);

  const noteTime = 1797000000000;
  const noteFile = path.join(srcNotes, 'n.md');
  const clipFile = path.join(srcClips, 'c.md');
  const clipbFile = path.join(srcClipb, 'b.md');
  await fs.writeFile(noteFile, '# Backup Note\n\nRestored content with #backup #迁移.', 'utf8');
  await fs.utimes(noteFile, new Date(noteTime), new Date(noteTime));
  await fs.writeFile(clipFile, '# Backup Clip\n\n- **Source**: [https://example.com](https://example.com)\n\n---\n\nSaved web article.', 'utf8');
  await fs.writeFile(clipbFile, '# Clipboard Log\n\nSnippet copied locally.', 'utf8');

  const srcStore = new Store(path.join(srcDir, 'lumen.db'));
  const dstStore = new Store(path.join(dstDir, 'lumen.db'));
  const embedder = createFakeEmbedder();
  const dstIndexer = new Indexer({
    store: dstStore,
    getEmbedder: () => embedder,
    getFolders: () => [dstNotes, dstClips, dstClipb],
  });

  try {
    srcStore.upsertDocument({ path: noteFile, title: 'Backup Note', ext: '.md', size: 50, mtime: noteTime }, ['# Backup Note\n\nRestored content with #backup #迁移.']);
    srcStore.upsertDocument({ path: clipFile, title: 'Backup Clip', ext: '.md', size: 90, mtime: 1797000001000 }, ['# Backup Clip\n\nSaved web article.']);
    srcStore.upsertDocument({ path: clipbFile, title: 'Clipboard Log', ext: '.md', size: 40, mtime: 1797000002000 }, ['# Clipboard Log\n\nSnippet copied locally.']);

    const resolveSrc = (p) => {
      if (p.startsWith(srcClips)) return 'clip';
      if (p.startsWith(srcClipb)) return 'clipboard';
      return 'note';
    };

    const backup = await exportMemories({ store: srcStore, resolveSource: resolveSrc, version: '0.7.0' });
    assert.equal(backup.count, 3);

    // Dry run writes nothing
    const dry = await importMemories({
      payload: backup,
      store: dstStore,
      indexer: dstIndexer,
      notesDir: dstNotes,
      clipsDir: dstClips,
      clipboardDir: dstClipb,
      dryRun: true,
    });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.imported, 3);
    assert.equal(dry.skipped, 0);
    assert.equal(dstStore.stats().docs, 0);

    // Real import restores all 3 into proper built-in folders and indexes them
    const first = await importMemories({
      payload: backup,
      store: dstStore,
      indexer: dstIndexer,
      notesDir: dstNotes,
      clipsDir: dstClips,
      clipboardDir: dstClipb,
    });
    assert.equal(first.imported, 3);
    assert.equal(first.skipped, 0);
    assert.equal(dstStore.stats().docs, 3);
    assert.ok(first.written.some((p) => p.startsWith(dstNotes)));
    assert.ok(first.written.some((p) => p.startsWith(dstClips)));
    assert.ok(first.written.some((p) => p.startsWith(dstClipb)));

    const restoredSearch = await hybridSearch({ store: dstStore, embedder, query: 'tag:backup' });
    assert.equal(restoredSearch.results.length, 1);
    assert.equal(restoredSearch.results[0].title, 'Backup Note');
    assert.ok(Math.abs(restoredSearch.results[0].mtime - noteTime) < 2000);

    // Second import deduplicates 100%
    const second = await importMemories({
      payload: backup,
      store: dstStore,
      indexer: dstIndexer,
      notesDir: dstNotes,
      clipsDir: dstClips,
      clipboardDir: dstClipb,
    });
    assert.equal(second.imported, 0);
    assert.equal(second.skipped, 3);
    assert.equal(dstStore.stats().docs, 3);
  } finally {
    srcStore.close();
    dstStore.close();
    removeTempDir(srcDir);
    removeTempDir(dstDir);
  }
});

test('importMemories prevents path traversal, deduplicates intra-payload items, and rejects bad schemas', async () => {
  const dir = createTempDir('import-sec');
  const notesDir = path.join(dir, 'notes');
  const backupFile = path.join(dir, 'backup.json');

  try {
    assert.throws(() => parseImportPayload({ schema: 'wrong-v9', documents: [] }));
    assert.throws(() => parseImportPayload({ schema: 'lumen-export-v1', documents: 'not-an-array' }));

    const evilPayload = {
      schema: 'lumen-export-v1',
      version: '0.7.0',
      exportedAt: new Date().toISOString(),
      count: 3,
      documents: [
        { title: 'Escape Attempt', source: 'note', path: '../../../etc/passwd', text: '# Safe\n\nNever trust path.' },
        { title: 'Duplicate Entry', source: 'note', text: '# Safe\n\nNever trust path.' },
        { title: 'Blank', source: 'note', text: '   ' },
      ],
    };
    await fs.writeFile(backupFile, JSON.stringify(evilPayload), 'utf8');
    const loaded = await readImportFile(backupFile);

    const res = await importMemories({ payload: loaded, notesDir });
    assert.equal(res.imported, 1);
    assert.equal(res.skipped, 1);
    assert.equal(res.invalid, 1);
    assert.ok(path.resolve(res.written[0]).startsWith(path.resolve(notesDir)));
  } finally {
    removeTempDir(dir);
  }
});
