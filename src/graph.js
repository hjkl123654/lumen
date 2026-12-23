import path from 'node:path';
import { extractWikiLinks } from './tags.js';

const MAX_NODES_LIMIT = 200;
const MAX_TAG_GROUP_SIZE = 20;
const MAX_EDGES_PER_TAG = 6;
const MAX_SEMANTIC_NEIGHBORS = 2;

export function buildMemoryGraph({
  store,
  maxNodes = 80,
  minSim = 0.72,
  resolveSource = null,
}) {
  const limitRaw = Number(maxNodes);
  const effMaxNodes = Number.isInteger(limitRaw)
    ? Math.max(1, Math.min(MAX_NODES_LIMIT, limitRaw))
    : 80;

  const simRaw = Number(minSim);
  const effMinSim = Number.isFinite(simRaw)
    ? Math.max(0.1, Math.min(0.99, simRaw))
    : 0.72;

  const docs = store.db.prepare(`
    SELECT id, path, title, ext, mtime
    FROM documents
    ORDER BY mtime DESC
    LIMIT ?
  `).all(effMaxNodes);

  if (docs.length === 0) {
    return {
      nodes: [],
      edges: [],
      stats: { nodeCount: 0, edgeCount: 0, hasVectors: false },
    };
  }

  const docIds = docs.map((d) => d.id);
  const docIdSet = new Set(docIds);
  const tagsMap = typeof store.getTagsByDocIds === 'function'
    ? store.getTagsByDocIds(docIds)
    : new Map();

  const nodes = docs.map((d) => ({
    id: d.id,
    title: d.title || path.basename(d.path),
    path: d.path,
    ext: d.ext,
    source: resolveSource ? resolveSource(d.path, d.ext) : 'file',
    mtime: d.mtime,
    tags: tagsMap.get(d.id) || [],
  }));

  const edgeMap = new Map();
  const addEdge = (a, b, type, weight, label = undefined) => {
    if (a === b) return;
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    const key = `${low}:${high}:${type}`;
    const existing = edgeMap.get(key);
    if (!existing || weight > existing.weight) {
      const edge = { source: low, target: high, type, weight };
      if (label) edge.label = label;
      edgeMap.set(key, edge);
    }
  };

  // 1. Wikilink edges ([[Note Title]] or [[filename-stem]])
  const targetLookup = new Map();
  for (const node of nodes) {
    const titleKey = String(node.title || '').trim().toLowerCase();
    if (titleKey && !targetLookup.has(titleKey)) targetLookup.set(titleKey, node.id);
    const stem = path.basename(node.path, path.extname(node.path)).trim().toLowerCase();
    if (stem && !targetLookup.has(stem)) targetLookup.set(stem, node.id);
  }

  if (typeof store.getLinksByDocIds === 'function') {
    const linksMap = store.getLinksByDocIds(docIds);
    for (const [docId, targets] of linksMap.entries()) {
      for (const targetName of targets) {
        const targetId = targetLookup.get(String(targetName || '').trim().toLowerCase());
        if (targetId && targetId !== docId) {
          addEdge(docId, targetId, 'wikilink', 1, targetName);
        }
      }
    }
  } else {
    const placeholders = docIds.map(() => '?').join(',');
    const chunkRows = store.db.prepare(`
      SELECT doc_id AS docId, text
      FROM chunks
      WHERE doc_id IN (${placeholders}) AND ord < 4
      ORDER BY doc_id ASC, ord ASC
    `).all(...docIds);

    const textByDoc = new Map();
    for (const row of chunkRows) {
      if (!textByDoc.has(row.docId)) textByDoc.set(row.docId, []);
      textByDoc.get(row.docId).push(row.text);
    }

    for (const [docId, parts] of textByDoc.entries()) {
      const links = extractWikiLinks(parts.join('\n\n'));
      for (const targetName of links) {
        const targetId = targetLookup.get(targetName.toLowerCase());
        if (targetId && targetId !== docId) {
          addEdge(docId, targetId, 'wikilink', 1, targetName);
        }
      }
    }
  }

  // 2. Shared tag edges (skip overly common tags to avoid hairballs)
  const docsByTag = new Map();
  for (const node of nodes) {
    for (const t of node.tags) {
      if (!docsByTag.has(t)) docsByTag.set(t, []);
      docsByTag.get(t).push(node.id);
    }
  }

  for (const [tag, group] of docsByTag.entries()) {
    if (group.length < 2 || group.length > MAX_TAG_GROUP_SIZE) continue;
    let added = 0;
    const hub = group[0];
    for (let i = 1; i < group.length && added < MAX_EDGES_PER_TAG; i++) {
      addEdge(hub, group[i], 'tag', 0.65, `#${tag}`);
      added++;
    }
  }

  // 3. Semantic centroid edges
  const vecCache = store.getVectorCache();
  let hasVectors = false;
  if (vecCache && vecCache.dim > 0 && vecCache.docIds.length > 0) {
    const { docIds: vDocIds, matrix, dim } = vecCache;
    const sums = new Map();
    const counts = new Map();

    for (let i = 0; i < vDocIds.length; i++) {
      const dId = vDocIds[i];
      if (!docIdSet.has(dId)) continue;
      let sum = sums.get(dId);
      if (!sum) {
        sum = new Float64Array(dim);
        sums.set(dId, sum);
        counts.set(dId, 0);
      }
      const offset = i * dim;
      for (let j = 0; j < dim; j++) {
        sum[j] += matrix[offset + j];
      }
      counts.set(dId, counts.get(dId) + 1);
    }

    const centroids = [];
    for (const [dId, sum] of sums.entries()) {
      const cnt = counts.get(dId);
      if (!cnt) continue;
      let normSq = 0;
      for (let j = 0; j < dim; j++) {
        sum[j] /= cnt;
        normSq += sum[j] * sum[j];
      }
      const norm = Math.sqrt(normSq);
      if (norm > 0) {
        for (let j = 0; j < dim; j++) sum[j] /= norm;
        centroids.push({ docId: dId, vec: sum });
      }
    }

    hasVectors = centroids.length > 0;
    for (let i = 0; i < centroids.length; i++) {
      const a = centroids[i];
      const candidates = [];
      for (let j = 0; j < centroids.length; j++) {
        if (i === j) continue;
        const b = centroids[j];
        let dot = 0;
        for (let k = 0; k < dim; k++) {
          dot += a.vec[k] * b.vec[k];
        }
        candidates.push({ docId: b.docId, sim: dot });
      }
      if (candidates.length === 0) continue;
      candidates.sort((x, y) => y.sim - x.sim);
      const topSim = candidates[0].sim;
      let added = 0;
      for (const hit of candidates) {
        if (added >= MAX_SEMANTIC_NEIGHBORS) break;
        if (hit.sim < effMinSim) break;
        if (topSim > 0.7 && hit.sim < topSim - 0.12) break;
        addEdge(a.docId, hit.docId, 'semantic', Number(hit.sim.toFixed(4)));
        added++;
      }
    }
  }

  const maxEdges = effMaxNodes * 3;
  const edges = [...edgeMap.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxEdges);

  return {
    nodes,
    edges,
    stats: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      hasVectors,
    },
  };
}
