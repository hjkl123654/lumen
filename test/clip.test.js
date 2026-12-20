import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  buildClipPayload,
  normalizeLocalServerUrl,
  parseTagInput,
} from '../extension/lib/clipper.js';
import {
  MAX_CLIP_BYTES,
  formatClipMarkdown,
  normalizeTags,
  saveWebClip,
  slugifyTitle,
  validateClipUrl,
} from '../src/clip.js';
import { Indexer } from '../src/indexer.js';
import { hybridSearch } from '../src/search.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir } from './helpers.js';

test('validateClipUrl, normalizeTags, slugifyTitle, and formatClipMarkdown work accurately', () => {
  assert.equal(validateClipUrl('https://example.com/article?a=1'), 'https://example.com/article?a=1');
  assert.equal(validateClipUrl('http://127.0.0.1:4242/'), 'http://127.0.0.1:4242/');
  assert.equal(validateClipUrl(''), null);
  assert.equal(validateClipUrl(null), null);
  assert.throws(() => validateClipUrl('javascript:alert(1)'));
  assert.throws(() => validateClipUrl('file:///etc/passwd'));
  assert.throws(() => validateClipUrl('data:text/html,<h1>hi</h1>'));

  assert.deepEqual(normalizeTags('#AI, reading,  AI, 中文标签, #rust-lang'), ['AI', 'reading', '中文标签', 'rust-lang']);
  assert.equal(slugifyTitle('Hello: World / Test? 中文'), 'Hello-World-Test-中文');
  assert.equal(slugifyTitle('***'), 'web-clip');

  const md = formatClipMarkdown({
    title: 'Local-First Notes',
    url: 'https://example.com/local-first',
    content: 'Full article body here.',
    selection: 'Important highlighted quote.',
    tags: ['ai', 'privacy'],
    note: 'Read again\nCheck citations',
    clippedAt: new Date('2026-12-20T10:00:00.000Z'),
  });
  assert.ok(md.startsWith('# Local-First Notes\n'));
  assert.ok(md.includes('- **Source**: [https://example.com/local-first](https://example.com/local-first)'));
  assert.ok(md.includes('- **Clipped**: 2026-12-20T10:00:00.000Z'));
  assert.ok(md.includes('- **Tags**: #ai #privacy'));
  assert.ok(md.includes('> Read again\n> Check citations'));
  assert.ok(md.includes('## Highlight\n\nImportant highlighted quote.'));
  assert.ok(md.includes('---\n\nFull article body here.'));
});

test('saveWebClip writes markdown, handles collisions, enforces size limit, and indexes with source=clip', async () => {
  const dir = createTempDir('clip-save');
  const clipsDir = path.join(dir, 'clips');
  const store = new Store(path.join(dir, 'lumen.db'));
  const embedder = createFakeEmbedder();
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedder,
    getFolders: () => [clipsDir],
  });

  try {
    const fixedTime = new Date('2026-12-20T12:30:00.000Z');
    const saved1 = await saveWebClip({
      clipsDir,
      store,
      indexer,
      title: 'SQLite FTS5 Tips',
      url: 'https://example.com/sqlite-fts5',
      content: 'Use trigram tokenizer for fast CJK substring search.',
      tags: ['sqlite', 'search'],
      clippedAt: fixedTime,
    });
    const saved2 = await saveWebClip({
      clipsDir,
      store,
      indexer,
      title: 'SQLite FTS5 Tips',
      url: 'https://example.com/sqlite-fts5',
      content: 'Duplicate timestamp collision test content.',
      clippedAt: fixedTime,
    });

    assert.equal(saved1.source, 'clip');
    assert.ok(saved1.docId > 0);
    assert.notEqual(saved1.path, saved2.path);

    const disk = await fs.readFile(saved1.path, 'utf8');
    assert.ok(disk.includes('# SQLite FTS5 Tips'));

    const search = await hybridSearch({
      store,
      embedder,
      query: 'trigram',
      source: 'clip',
      resolveSource: () => 'clip',
    });
    assert.ok(search.results.length >= 1);
    assert.equal(search.results[0].source, 'clip');

    await assert.rejects(() =>
      saveWebClip({
        clipsDir,
        store,
        indexer,
        title: 'Huge',
        content: 'x'.repeat(MAX_CLIP_BYTES + 1024),
      })
    );
  } finally {
    store.close();
    removeTempDir(dir);
  }
});

test('extension clipper helpers enforce loopback URLs and build mode-specific payloads', () => {
  assert.equal(normalizeLocalServerUrl('http://127.0.0.1:4242/'), 'http://127.0.0.1:4242');
  assert.equal(normalizeLocalServerUrl('http://localhost:5000'), 'http://localhost:5000');
  assert.equal(normalizeLocalServerUrl(''), 'http://127.0.0.1:4242');
  assert.throws(() => normalizeLocalServerUrl('https://evil.example.com'));
  assert.throws(() => normalizeLocalServerUrl('http://192.168.1.10:4242'));
  assert.throws(() => normalizeLocalServerUrl('javascript:alert(1)'));

  assert.deepEqual(parseTagInput('#alpha，beta  gamma alpha'), ['alpha', 'beta', 'gamma']);

  const sel = buildClipPayload({
    title: 'T',
    url: 'https://example.com',
    mode: 'selection',
    markdown: 'FULL',
    selection: 'PICKED',
    tags: 'a, b',
    note: 'N',
  });
  assert.equal(sel.content, '');
  assert.equal(sel.selection, 'PICKED');
  assert.deepEqual(sel.tags, ['a', 'b']);

  const bm = buildClipPayload({
    title: 'T',
    url: 'https://example.com',
    mode: 'bookmark',
    markdown: 'FULL',
    selection: 'PICKED',
    note: 'Later',
  });
  assert.equal(bm.content, '');
  assert.equal(bm.selection, '');
  assert.equal(bm.note, 'Later');

  const art = buildClipPayload({
    title: 'T',
    url: 'https://example.com',
    mode: 'article',
    markdown: 'FULL',
    selection: 'PICKED',
  });
  assert.equal(art.content, 'FULL');
  assert.equal(art.selection, 'PICKED');
});
