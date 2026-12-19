const RRF_K = 60;

function makeSnippet(text, terms) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const lower = clean.toLowerCase();
  let matchIdx = -1;
  let matchLen = 0;

  for (const term of terms) {
    const idx = lower.indexOf(term.toLowerCase());
    if (idx !== -1 && (matchIdx === -1 || idx < matchIdx)) {
      matchIdx = idx;
      matchLen = term.length;
    }
  }

  if (matchIdx === -1) {
    return clean.length > 240 ? `${clean.slice(0, 240)}…` : clean;
  }

  const start = Math.max(0, matchIdx - 120);
  const end = Math.min(clean.length, matchIdx + matchLen + 120);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

function topSemanticChunks(vecCache, queryVec, limit = 50) {
  const { ids, docIds, matrix, dim } = vecCache;
  if (!queryVec || dim === 0 || queryVec.length !== dim || ids.length === 0) {
    return [];
  }

  const count = ids.length;
  const scored = new Array(count);
  for (let i = 0; i < count; i++) {
    const offset = i * dim;
    let dot = 0;
    for (let j = 0; j < dim; j++) {
      dot += matrix[offset + j] * queryVec[j];
    }
    scored[i] = { chunkId: ids[i], docId: docIds[i], sim: dot };
  }

  scored.sort((a, b) => b.sim - a.sim);
  return scored.slice(0, limit);
}

export async function hybridSearch({ store, embedder, query, limit = 20, includeText = false }) {
  const t0 = performance.now();
  const trimmed = String(query || '').trim();
  const vecCache = store.getVectorCache();
  const canSemantic = Boolean(
    embedder &&
    embedder.state === 'ready' &&
    typeof embedder.embed === 'function' &&
    vecCache.ids.length > 0
  );

  if (!trimmed) {
    return {
      mode: canSemantic ? 'hybrid' : 'keyword',
      tookMs: Math.round(performance.now() - t0),
      results: [],
    };
  }

  const terms = trimmed.split(/\s+/).filter(Boolean);
  const kwRows = store.keywordSearch(trimmed, 50);

  let semHits = [];
  let usedSemantic = false;
  if (canSemantic) {
    try {
      const [qVec] = await embedder.embed([trimmed], 'query');
      semHits = topSemanticChunks(vecCache, qVec, 50);
      usedSemantic = semHits.length > 0;
    } catch {
      semHits = [];
      usedSemantic = false;
    }
  }

  const fused = new Map();

  kwRows.forEach((row, idx) => {
    const rrf = 1 / (RRF_K + idx + 1);
    const entry = fused.get(row.chunkId) || {
      row,
      score: 0,
      matchedBy: new Set(),
    };
    entry.score += rrf;
    entry.matchedBy.add('keyword');
    fused.set(row.chunkId, entry);
  });

  if (semHits.length > 0) {
    const missingIds = semHits
      .map((h) => h.chunkId)
      .filter((id) => !fused.has(id));
    const fetched = missingIds.length > 0 ? store.getChunksByIds(missingIds) : [];
    const byId = new Map(fetched.map((r) => [r.chunkId, r]));

    semHits.forEach((hit, idx) => {
      const row = fused.get(hit.chunkId)?.row || byId.get(hit.chunkId);
      if (!row) return;
      const rrf = 1 / (RRF_K + idx + 1);
      const entry = fused.get(hit.chunkId) || {
        row,
        score: 0,
        matchedBy: new Set(),
      };
      entry.score += rrf;
      entry.matchedBy.add('semantic');
      fused.set(hit.chunkId, entry);
    });
  }

  // Keep highest-scoring chunk per document
  const bestByDoc = new Map();
  for (const entry of fused.values()) {
    const docId = entry.row.docId;
    const prev = bestByDoc.get(docId);
    if (!prev || entry.score > prev.score) {
      bestByDoc.set(docId, entry);
    } else if (prev) {
      for (const m of entry.matchedBy) prev.matchedBy.add(m);
    }
  }

  const sorted = [...bestByDoc.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const results = sorted.map(({ row, score, matchedBy }) => {
    const item = {
      docId: row.docId,
      path: row.path,
      title: row.title,
      ext: row.ext,
      mtime: row.mtime,
      score: Number(score.toFixed(6)),
      matchedBy: [...matchedBy],
      snippet: makeSnippet(row.text, terms),
      terms,
    };
    if (includeText) {
      item.chunkId = row.chunkId;
      item.text = row.text;
    }
    return item;
  });

  return {
    mode: usedSemantic ? 'hybrid' : 'keyword',
    tookMs: Math.max(1, Math.round(performance.now() - t0)),
    results,
  };
}
