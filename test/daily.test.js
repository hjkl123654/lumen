import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { formatDateKey, getOrCreateDailyNote } from '../src/daily.js';
import { Indexer } from '../src/indexer.js';
import { Store } from '../src/store.js';
import { createTempDir, removeTempDir } from './helpers.js';

test('formatDateKey validates YYYY-MM-DD and getOrCreateDailyNote is idempotent', async () => {
  assert.equal(formatDateKey('2026-12-21'), '2026-12-21');
  assert.throws(() => formatDateKey('2026-02-31'));
  assert.throws(() => formatDateKey('not-a-date'));

  const dir = createTempDir('daily');
  const notesDir = path.join(dir, 'notes');
  const store = new Store(path.join(dir, 'lumen.db'));
  const indexer = new Indexer({
    store,
    getEmbedder: () => null,
    getFolders: () => [notesDir],
  });

  try {
    const first = await getOrCreateDailyNote({ notesDir, store, indexer, date: '2026-12-21' });
    assert.equal(first.created, true);
    assert.equal(first.date, '2026-12-21');
    assert.equal(first.source, 'note');
    assert.ok(first.docId > 0);
    assert.ok(store.getDocTags(first.docId).includes('daily'));

    // Modify content and verify re-opening does NOT overwrite it
    await fs.writeFile(first.path, '# Daily Note — 2026-12-21\n\nTags: #daily\n\nMy custom entry.\n', 'utf8');
    const second = await getOrCreateDailyNote({ notesDir, store, indexer, date: '2026-12-21' });
    assert.equal(second.created, false);
    assert.equal(second.docId, first.docId);
    const saved = await fs.readFile(second.path, 'utf8');
    assert.ok(saved.includes('My custom entry.'));
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
