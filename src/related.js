const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'our', 'their', 'its',
  'into', 'out', 'about', 'after', 'before', 'over', 'under', 'between',
  'through', 'during', 'using', 'used', 'use', 'can', 'will', 'would', 'should',
  'could', 'may', 'might', 'must', 'all', 'any', 'some', 'more', 'most', 'also',
  'than', 'then', 'when', 'where', 'which', 'what', 'who', 'whom', 'how', 'why',
  'been', 'being', 'both', 'each', 'few', 'other', 'such', 'only', 'own', 'same',
  'just', 'very', 'here', 'there', 'they', 'them', 'she', 'her', 'his', 'him',
  'note', 'notes', 'file', 'doc', 'docs', 'markdown', 'text',
]);

function makeSnippet(text, maxLen = 200) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

function extractKeywords(title, bodyText, maxTerms = 8) {
  const combined = `${title || ''} ${bodyText || ''}`;
  const seen = new Set();
  const terms = [];

  const add = (tok) => {
    const key = tok.toLowerCase();
    if (!key || seen.has(key) || STOPWORDS.has(key)) return;
    seen.add(key);
    terms.push(tok);
  };

  // CJK sequences (2+ chars; cap long runs into useful sub-tokens)
  const cjkRe = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]{2,}/g;
  // Latin / alphanumeric tokens (3+ chars)
  const wordRe = /[A-Za-z0-9][A-Za-z0-9_-]{2,}/g;

  const words = combined.match(wordRe) || [];
  const cjks = combined.match(cjkRe) || [];

  // Interleave title-first tokens cleanly
  for (const w of words) {
    if (terms.length >= maxTerms) break;
    add(w);
  }
  for (const c of cjks) {
    if (terms.length >= maxTerms) break;
    if (c.length <= 8) {
      add(c);
    } else {
      add(c.slice(0, 4));
    }
  }
  return terms.slice(0, maxTerms);
}

function loadDocMetaAndSnippets(store, docIds) {
  if (docIds.length === 0) return new Map();
  const placeholders = docIds.map(() => '?').join(',');
  const rows = store.db.prepare(`
    SELECT d.id AS docId, d.path, d.title, d.ext, d.mtime, COALESCE(c.text, '') AS text
    FROM documents d
    LEFT JOIN chunks c ON c.doc_id = d.id AND c.ord = 0
    WHERE d.id IN (${placeholders})
  `).all(...docIds);

  const map = new Map();
  for (const row of rows) {
    map.set(row.docId, row);
  }
  return map;
}

export function findRelatedDocuments({ store, docId, limit = 5, resolveSource = null }) {
  const id = Number(docId);
  if (!Number.isInteger(id) || id <= 0) return null;

  const target = store.db
    .prepare('SELECT id, path, title, ext, mtime FROM documents WHERE id = ?')
    .get(id);
  if (!target) return null;

  const effLimit = Number.isInteger(Number(limit))
    ? Math.max(1, Math.min(20, Number(limit)))
    : 5;

  const vecCache = store.getVectorCache();
  const { docIds, matrix, dim } = vecCache;

  // Primary: semantic centroid similarity
  if (dim > 0 && docIds.length > 0) {
    const centroid = new Float64Array(dim);
    let targetChunkCount = 0;

    for (let i = 0; i < docIds.length; i++) {
      if (docIds[i] === id) {
        const offset = i * dim;
        for (let j = 0; j < dim; j++) {
          centroid[j] += matrix[offset + j];
        }
        targetChunkCount++;
      }
    }

    if (targetChunkCount > 0) {
      let normSq = 0;
      for (let j = 0; j < dim; j++) {
        centroid[j] /= targetChunkCount;
        normSq += centroid[j] * centroid[j];
      }
      const norm = Math.sqrt(normSq);

      if (norm > 0) {
        for (let j = 0; j < dim; j++) {
          centroid[j] /= norm;
        }

        const bestByDoc = new Map();
        for (let i = 0; i < docIds.length; i++) {
          const otherId = docIds[i];
          if (otherId === id) continue;
          const offset = i * dim;
          let dot = 0;
          for (let j = 0; j < dim; j++) {
            dot += matrix[offset + j] * centroid[j];
          }
          const prev = bestByDoc.get(otherId);
          if (prev === undefined || dot > prev) {
            bestByDoc.set(otherId, dot);
          }
        }

        const ranked = [...bestByDoc.entries()]
          .map(([otherId, sim]) => ({ docId: otherId, sim }))
          .sort((a, b) => b.sim - a.sim);

        const topSim = ranked.length > 0 ? ranked[0].sim : 0;
        const filtered = ranked
          .filter((hit) => {
            if (hit.sim < 0.05) return false;
            if (topSim > 0.7 && hit.sim < topSim - 0.12) return false;
            return true;
          })
          .slice(0, effLimit);

        const metaMap = loadDocMetaAndSnippets(
          store,
          filtered.map((h) => h.docId)
        );

        const results = [];
        for (const hit of filtered) {
          const meta = metaMap.get(hit.docId);
          if (!meta) continue;
          results.push({
            docId: meta.docId,
            path: meta.path,
            title: meta.title,
            ext: meta.ext,
            mtime: meta.mtime,
            source: resolveSource ? resolveSource(meta.path, meta.ext) : 'file',
            similarity: Number(hit.sim.toFixed(4)),
            snippet: makeSnippet(meta.text),
          });
        }

        return { docId: id, mode: 'semantic', results };
      }
    }
  }

  // Fallback: keyword search using title + first chunk keywords
  const firstChunk = store.db
    .prepare('SELECT text FROM chunks WHERE doc_id = ? ORDER BY ord ASC LIMIT 1')
    .get(id);
  const keywords = extractKeywords(target.title, firstChunk?.text || '', 8);

  if (keywords.length === 0) {
    return { docId: id, mode: 'keyword', results: [] };
  }

  const hits = store.keywordSearch(keywords.join(' '), Math.max(effLimit * 4, 20));
  const seen = new Set([id]);
  const results = [];

  for (const row of hits) {
    if (seen.has(row.docId)) continue;
    seen.add(row.docId);
    results.push({
      docId: row.docId,
      path: row.path,
      title: row.title,
      ext: row.ext,
      mtime: row.mtime,
      source: resolveSource ? resolveSource(row.path, row.ext) : 'file',
      snippet: makeSnippet(row.text),
    });
    if (results.length >= effLimit) break;
  }

  return { docId: id, mode: 'keyword', results };
}
