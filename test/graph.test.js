import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { buildMemoryGraph } from '../src/graph.js';
import { Store } from '../src/store.js';
import { createTempDir, removeTempDir } from './helpers.js';

function norm(vec) {
  let sum = 0;
  for (const v of vec) sum += v * v;
  const n = Math.sqrt(sum) || 1;
  return new Float32Array(vec.map((v) => v / n));
}

test('buildMemoryGraph creates wikilink, tag, and semantic edges without duplicates', () => {
  const dir = createTempDir('graph');
  const store = new Store(path.join(dir, 'lumen.db'));

  try {
    const id1 = store.upsertDocument(
      { path: path.join(dir, 'alpha.md'), title: 'Alpha Note', ext: '.md', size: 80, mtime: 3000 },
      ['Links to [[Beta Note]] and shares #sharedtag.']
    );
    const id2 = store.upsertDocument(
      { path: path.join(dir, 'beta.md'), title: 'Beta Note', ext: '.md', size: 80, mtime: 2000 },
      ['Backlink to [[alpha]] with #sharedtag.']
    );
    const id3 = store.upsertDocument(
      { path: path.join(dir, 'gamma.md'), title: 'Gamma Note', ext: '.md', size: 80, mtime: 1000 },
      ['Completely unrelated topic about baking.']
    );

    const c1 = store.db.prepare('SELECT id FROM chunks WHERE doc_id = ?').get(id1).id;
    const c2 = store.db.prepare('SELECT id FROM chunks WHERE doc_id = ?').get(id2).id;
    const c3 = store.db.prepare('SELECT id FROM chunks WHERE doc_id = ?').get(id3).id;

    store.setEmbedding(c1, norm([1.0, 0.0, 0.0, 0.0]));
    store.setEmbedding(c2, norm([0.95, 0.31, 0.0, 0.0]));
    store.setEmbedding(c3, norm([0.0, 0.0, 1.0, 0.0]));

    const graph = buildMemoryGraph({
      store,
      maxNodes: 20,
      minSim: 0.72,
      resolveSource: () => 'note',
    });

    assert.equal(graph.stats.nodeCount, 3);
    assert.equal(graph.stats.hasVectors, true);

    const edgeTypes = new Set(graph.edges.map((e) => e.type));
    assert.ok(edgeTypes.has('wikilink'));
    assert.ok(edgeTypes.has('tag'));
    assert.ok(edgeTypes.has('semantic'));

    const wikiEdges = graph.edges.filter((e) => e.type === 'wikilink');
    assert.equal(wikiEdges.length, 1); // deduplicated bidirectional link
  } finally {
    store.close();
    removeTempDir(dir);
  }
});
