import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { exportMemories, writeExportFile } from '../src/export.js';
import { Store } from '../src/store.js';
import { createTempDir, removeTempDir } from './helpers.js';

test('exportMemories filters built-in sources by default and exports all with includeAll=true', async () => {
  const dir = createTempDir('export');
  const notesDir = path.join(dir, 'notes');
  const clipsDir = path.join(dir, 'clips');
  const extDir = path.join(dir, 'external');
  await fs.mkdir(notesDir, { recursive: true });
  await fs.mkdir(clipsDir, { recursive: true });
  await fs.mkdir(extDir, { recursive: true });

  const noteFile = path.join(notesDir, 'n.md');
  const clipFile = path.join(clipsDir, 'c.md');
  const extFile = path.join(extDir, 'e.md');
  await fs.writeFile(noteFile, '# Note\n\nHello #journal', 'utf8');
  await fs.writeFile(clipFile, '# Clip\n\nSaved web article #reading', 'utf8');
  await fs.writeFile(extFile, '# External\n\nLarge repo file', 'utf8');

  const store = new Store(path.join(dir, 'lumen.db'));
  try {
    store.upsertDocument({ path: noteFile, title: 'Note', ext: '.md', size: 22, mtime: 3000 }, ['# Note\n\nHello #journal']);
    store.upsertDocument({ path: clipFile, title: 'Clip', ext: '.md', size: 34, mtime: 2000 }, ['# Clip\n\nSaved web article #reading']);
    store.upsertDocument({ path: extFile, title: 'External', ext: '.md', size: 27, mtime: 1000 }, ['# External\n\nLarge repo file']);

    const resolveSource = (p) => {
      if (p.startsWith(notesDir)) return 'note';
      if (p.startsWith(clipsDir)) return 'clip';
      return 'file';
    };

    const builtin = await exportMemories({ store, resolveSource, version: '0.6.0' });
    assert.equal(builtin.schema, 'lumen-export-v1');
    assert.equal(builtin.count, 2);
    assert.ok(builtin.documents.every((d) => d.source === 'note' || d.source === 'clip'));
    assert.deepEqual(builtin.documents[0].tags, ['journal']);

    const all = await exportMemories({ store, resolveSource, includeAll: true, version: '0.6.0' });
    assert.equal(all.count, 3);

    const outPath = path.join(dir, 'backup', 'lumen-backup.json');
    await writeExportFile(outPath, builtin);
    const loaded = JSON.parse(await fs.readFile(outPath, 'utf8'));
    assert.equal(loaded.schema, 'lumen-export-v1');
    assert.equal(loaded.count, 2);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
