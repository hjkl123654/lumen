import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { hybridSearch, parseSearchQuery } from '../src/search.js';
import { Store } from '../src/store.js';
import { extractTagsFromText, extractWikiLinks, normalizeTag } from '../src/tags.js';
import { createTempDir, removeTempDir } from './helpers.js';

test('normalizeTag, extractTagsFromText, and extractWikiLinks parse tags and links cleanly', () => {
  assert.equal(normalizeTag('#AI'), 'ai');
  assert.equal(normalizeTag('#中文标签'), '中文标签');
  assert.equal(normalizeTag('#22d3ee'), '');
  assert.equal(normalizeTag('#fff'), '');
  assert.equal(normalizeTag('#12345'), '');
  assert.equal(normalizeTag('#dev/sqlite/'), 'dev/sqlite');

  const md = `---
title: Test
tags:
  - Knowledge
  - "local-first"
---

# Markdown Heading Not A Tag

This note covers #SQLite, #中文, and color #22D3EE plus https://example.com/page#section.

\`\`\`js
const codeTag = "#shouldIgnore";
const link = "[[IgnoredLink]]";
\`\`\`

Inline code \`#alsoIgnore\` and \`[[AlsoIgnored]]\`.

See [[Rust Ownership]] and [[Vector Notes#FTS5|Hybrid Search]].
`;

  const tags = extractTagsFromText(md);
  assert.deepEqual(tags, ['knowledge', 'local-first', 'sqlite', '中文']);

  const links = extractWikiLinks(md);
  assert.deepEqual(links, ['Rust Ownership', 'Vector Notes']);
});

test('Store indexes document_tags, filters hybridSearch by tag:, and cascades deletes', async () => {
  const dir = createTempDir('tags-store');
  const store = new Store(path.join(dir, 'lumen.db'));

  try {
    const p1 = path.join(dir, 'a.md');
    const p2 = path.join(dir, 'b.md');
    const id1 = store.upsertDocument(
      { path: p1, title: 'SQLite Guide', ext: '.md', size: 100, mtime: 1000 },
      ['Notes about #sqlite and #offline search.']
    );
    const id2 = store.upsertDocument(
      { path: p2, title: 'Coffee Guide', ext: '.md', size: 100, mtime: 2000 },
      ['Pour-over recipe with #coffee and #offline notes.']
    );

    const allTags = store.listTags({ limit: 10 });
    assert.equal(allTags[0].tag, 'offline');
    assert.equal(allTags[0].count, 2);
    assert.deepEqual(store.getDocTags(id1), ['offline', 'sqlite']);
    assert.deepEqual([...store.getDocIdsByTag('sqlite')], [id1]);

    const parsed = parseSearchQuery('tag:#SQLite recipe');
    assert.equal(parsed.tag, 'sqlite');
    assert.equal(parsed.text, 'recipe');

    const res = await hybridSearch({ store, embedder: null, query: 'tag:sqlite' });
    assert.equal(res.mode, 'recent');
    assert.equal(res.results.length, 1);
    assert.equal(res.results[0].docId, id1);
    assert.deepEqual(res.results[0].tags, ['offline', 'sqlite']);

    const combo = await hybridSearch({ store, embedder: null, query: 'notes tag:coffee' });
    assert.equal(combo.results.length, 1);
    assert.equal(combo.results[0].docId, id2);

    store.removeDocument(p1);
    assert.equal(store.getDocIdsByTag('sqlite').size, 0);
    assert.equal(store.listTags().find((t) => t.tag === 'offline').count, 1);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
