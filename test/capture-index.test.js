import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Indexer } from '../src/indexer.js';
import { hybridSearch } from '../src/search.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir } from './helpers.js';

test('Indexer handles screenshot OCR caching, empty OCR records, and cleanup when disabled', async () => {
  const dir = createTempDir('cap-idx');
  const docsDir = path.join(dir, 'docs');
  const shotsDir = path.join(dir, 'shots');
  await fs.mkdir(docsDir, { recursive: true });
  await fs.mkdir(shotsDir, { recursive: true });

  const shot1 = path.join(shotsDir, 'whiteboard.png');
  const shot2 = path.join(shotsDir, 'blank.png');
  await fs.writeFile(shot1, Buffer.from([137, 80, 78, 71]));
  await fs.writeFile(shot2, Buffer.from([137, 80, 78, 71]));

  let ocrCalls = 0;
  let activeShots = [shotsDir];

  const store = new Store(path.join(dir, 'lumen.db'));
  const embedder = createFakeEmbedder();
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedder,
    getFolders: () => [docsDir],
    getScreenshotFolders: () => activeShots,
    ocr: {
      async recognize(filePath) {
        ocrCalls++;
        if (filePath.endsWith('whiteboard.png')) {
          return '会议白板 截图 quarterly roadmap';
        }
        return '';
      },
    },
  });

  try {
    await indexer.indexAll();
    assert.equal(ocrCalls, 2);
    assert.equal(store.stats().docs, 2);

    const searchRes = await hybridSearch({ store, embedder, query: 'roadmap' });
    assert.equal(searchRes.results.length, 1);
    assert.equal(searchRes.results[0].path, path.resolve(shot1));

    // Re-running indexAll with unchanged mtime/size must NOT invoke OCR again
    await indexer.indexAll();
    assert.equal(ocrCalls, 2);

    // Disabling screenshot folders prunes screenshot documents on next indexAll
    activeShots = [];
    await indexer.indexAll();
    assert.equal(store.stats().docs, 0);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
