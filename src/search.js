import { normalizeTag } from './tags.js';

const RRF_K = 60;
const VALID_SOURCES = new Set(['file', 'note', 'clip', 'screenshot', 'clipboard', 'plugin']);

export function parseSince(raw, nowMs = Date.now()) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  const match = s.match(/^(\d+)([hd])$/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unitMs = match[2] === 'h' ? 3600 * 1000 : 24 * 3600 * 1000;
  return nowMs - value * unitMs;
}

export function tokenizeQuery(rawQuery) {
  const s = String(rawQuery || '');
  const tokens = [];
  let i = 0;
  const n = s.length;

  while (i < n) {
    while (i < n && /\s/.test(s[i])) i++;
    if (i >= n) break;

    let neg = false;
    if (s[i] === '-' && i + 1 < n && s[i + 1] === '"') {
      neg = true;
      i++;
    }

    if (s[i] === '"') {
      i++;
      const start = i;
      while (i < n && s[i] !== '"') i++;
      const val = s.slice(start, i).trim();
      if (i < n && s[i] === '"') i++;
      if (val) {
        tokens.push({ value: val, quoted: true, negated: neg });
      }
      continue;
    }

    const start = i;
    while (i < n && !/\s/.test(s[i])) i++;
    const raw = s.slice(start, i);
    if (raw) {
      if (raw.startsWith('-') && raw.length > 1) {
        tokens.push({ value: raw.slice(1), quoted: false, negated: true });
      } else {
        tokens.push({ value: raw, quoted: false, negated: false });
      }
    }
  }
  return tokens;
}

export function parseSearchQuery(rawQuery, nowMs = Date.now()) {
  const tokens = tokenizeQuery(rawQuery);
  const textParts = [];
  const terms = [];
  const phrases = [];
  const exclude = [];
  let source = null;
  let ext = null;
  let sinceMs = null;
  let sinceRaw = null;
  let tag = null;
  let pinned = false;

  for (const tok of tokens) {
    if (tok.negated) {
      const ex = tok.value.trim().toLowerCase();
      if (ex && !exclude.includes(ex)) exclude.push(ex);
      continue;
    }

    if (!tok.quoted) {
      const m = tok.value.match(/^([a-zA-Z]+):(.+)$/);
      if (m) {
        const key = m[1].toLowerCase();
        const val = m[2].trim();
        const valLower = val.toLowerCase();
        if ((key === 'pinned' && (valLower === 'true' || valLower === '1' || valLower === 'yes')) || (key === 'is' && valLower === 'pinned')) {
          pinned = true;
          continue;
        }
        if ((key === 'source' || key === 'type') && VALID_SOURCES.has(valLower)) {
          source = valLower;
          continue;
        }
        if (key === 'ext' && val) {
          const lower = valLower;
          ext = lower.startsWith('.') ? lower : `.${lower}`;
          continue;
        }
        if (key === 'tag' && val) {
          const normTag = normalizeTag(val);
          if (normTag) {
            tag = normTag;
            continue;
          }
        }
        if (key === 'since' || key === 'after') {
          const parsedMs = parseSince(val, nowMs);
          if (parsedMs !== null) {
            sinceMs = parsedMs;
            sinceRaw = valLower;
            continue;
          }
        }
      }
    }

    if (tok.quoted) {
      phrases.push(tok.value);
    }
    terms.push(tok.value);
    textParts.push(tok.value);
  }

  return {
    text: textParts.join(' '),
    terms,
    phrases,
    exclude,
    source,
    ext,
    sinceMs,
    sinceRaw,
    tag,
    pinned,
  };
}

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
  if (!queryVec || dim === 0 || queryVec.length !== dim || ids.length === 0 || limit <= 0) {
    return [];
  }

  const count = ids.length;
  const top = [];
  for (let i = 0; i < count; i++) {
    const offset = i * dim;
    let dot = 0;
    for (let j = 0; j < dim; j++) {
      dot += matrix[offset + j] * queryVec[j];
    }
    if (dot < 0.05) continue;
    if (top.length === limit && dot <= top[top.length - 1].sim) continue;

    // Insert keeping top sorted descending by sim
    let pos = top.length;
    while (pos > 0 && dot > top[pos - 1].sim) {
      pos--;
    }
    top.splice(pos, 0, { chunkId: ids[i], docId: docIds[i], sim: dot });
    if (top.length > limit) top.pop();
  }

  if (top.length === 0) return [];

  // Suppress low-relevance semantic tail noise (especially for dense models like e5-small in 0.72-0.89 range)
  const topSim = top[0].sim;
  return top.filter((hit) => !(topSim > 0.7 && hit.sim < topSim - 0.075));
}

export async function hybridSearch({
  store,
  embedder,
  query,
  limit = 20,
  includeText = false,
  ext = null,
  sinceMs = null,
  source = null,
  tag = null,
  pinned = false,
  resolveSource = null,
}) {
  const t0 = performance.now();
  const parsed = parseSearchQuery(query);
  const normExt = ext
    ? (String(ext).trim().toLowerCase().startsWith('.') ? String(ext).trim().toLowerCase() : `.${String(ext).trim().toLowerCase()}`)
    : parsed.ext;
  const effectiveSinceMs = Number.isFinite(sinceMs) ? sinceMs : parsed.sinceMs;
  const effectiveSinceRaw = parsed.sinceRaw || null;
  const normSource = source && VALID_SOURCES.has(String(source).trim().toLowerCase())
    ? String(source).trim().toLowerCase()
    : parsed.source;
  const normTag = normalizeTag(tag) || parsed.tag || null;
  const pinnedOnly = Boolean(pinned || parsed.pinned);
  const tagDocIds = normTag && typeof store.getDocIdsByTag === 'function'
    ? store.getDocIdsByTag(normTag)
    : null;

  const filters = {
    source: normSource,
    ext: normExt,
    since: effectiveSinceRaw,
    tag: normTag,
    pinned: pinnedOnly,
    phrases: parsed.phrases,
    exclude: parsed.exclude,
  };

  const vecCache = store.getVectorCache();
  const canSemantic = Boolean(
    embedder &&
    embedder.state === 'ready' &&
    typeof embedder.embed === 'function' &&
    vecCache.ids.length > 0
  );

  const hasFilters = Boolean(normSource || normExt || normTag || pinnedOnly || Number.isFinite(effectiveSinceMs));

  if (!parsed.text) {
    if (!hasFilters) {
      return {
        mode: canSemantic ? 'hybrid' : 'keyword',
        tookMs: Math.max(1, Math.round(performance.now() - t0)),
        filters,
        results: [],
      };
    }

    const fetchLimit = normTag
      ? Math.min(200, limit * 5)
      : (normSource && resolveSource ? Math.min(50, limit * 3) : limit);
    const recentRows = store.listRecent({
      limit: fetchLimit,
      sinceMs: effectiveSinceMs,
      ext: normExt,
      pinnedOnly,
    });
    let filteredRows = tagDocIds
      ? recentRows.filter((r) => tagDocIds.has(r.docId))
      : recentRows;
    if (parsed.exclude.length > 0) {
      filteredRows = filteredRows.filter((r) => {
        const hay = `${r.title || ''} ${r.text || ''}`.toLowerCase();
        return !parsed.exclude.some((ex) => hay.includes(ex));
      });
    }
    let mapped = filteredRows.map((row) => {
      const item = {
        docId: row.docId,
        path: row.path,
        title: row.title,
        ext: row.ext,
        mtime: row.mtime,
        pinned: Boolean(row.pinned),
        score: 1,
        matchedBy: ['recent'],
        snippet: makeSnippet(row.text, []),
        terms: [],
      };
      if (resolveSource) {
        item.source = resolveSource(row.path, row.ext);
      }
      if (includeText) {
        item.chunkId = row.chunkId;
        item.text = row.text;
      }
      return item;
    });
    if (normSource && resolveSource) {
      mapped = mapped.filter((r) => r.source === normSource).slice(0, limit);
    } else {
      mapped = mapped.slice(0, limit);
    }

    if (mapped.length > 0 && typeof store.getTagsByDocIds === 'function') {
      const tagsMap = store.getTagsByDocIds(mapped.map((r) => r.docId));
      for (const item of mapped) {
        item.tags = tagsMap.get(item.docId) || [];
      }
    }

    return {
      mode: 'recent',
      tookMs: Math.max(1, Math.round(performance.now() - t0)),
      filters,
      results: mapped,
    };
  }

  const terms = parsed.terms.length > 0 ? parsed.terms : parsed.text.split(/\s+/).filter(Boolean);
  const kwRows = store.keywordSearch(parsed.text, 50, { terms });

  let semHits = [];
  let usedSemantic = false;
  if (canSemantic) {
    try {
      const [qVec] = await embedder.embed([parsed.text], 'query');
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
      similarity: null,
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
        similarity: null,
      };
      entry.score += rrf;
      entry.matchedBy.add('semantic');
      entry.similarity = Number(hit.sim.toFixed(4));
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
      if (entry.similarity !== null && (prev.similarity === null || entry.similarity > prev.similarity)) {
        prev.similarity = entry.similarity;
      }
    }
  }

  let sorted = [...bestByDoc.values()].sort((a, b) => b.score - a.score);

  if (normExt) {
    sorted = sorted.filter(({ row }) => String(row.ext || '').toLowerCase() === normExt);
  }
  if (Number.isFinite(effectiveSinceMs)) {
    sorted = sorted.filter(({ row }) => Number(row.mtime || 0) >= effectiveSinceMs);
  }
  if (normSource && resolveSource) {
    sorted = sorted.filter(({ row }) => resolveSource(row.path, row.ext) === normSource);
  }
  if (tagDocIds) {
    sorted = sorted.filter(({ row }) => tagDocIds.has(row.docId));
  }
  if (pinnedOnly) {
    sorted = sorted.filter(({ row }) => Boolean(row.pinned));
  }
  if (parsed.phrases.length > 0 || parsed.exclude.length > 0) {
    const phraseLowers = parsed.phrases.map((p) => p.toLowerCase());
    sorted = sorted.filter(({ row }) => {
      const hay = `${row.title || ''} ${row.text || ''}`.toLowerCase();
      if (phraseLowers.some((ph) => !hay.includes(ph))) return false;
      if (parsed.exclude.some((ex) => hay.includes(ex))) return false;
      return true;
    });
  }

  sorted = sorted.slice(0, limit);
  const tagsMap = sorted.length > 0 && typeof store.getTagsByDocIds === 'function'
    ? store.getTagsByDocIds(sorted.map(({ row }) => row.docId))
    : new Map();

  const results = sorted.map(({ row, score, matchedBy, similarity }) => {
    const item = {
      docId: row.docId,
      path: row.path,
      title: row.title,
      ext: row.ext,
      mtime: row.mtime,
      pinned: Boolean(row.pinned),
      score: Number(score.toFixed(6)),
      matchedBy: [...matchedBy],
      snippet: makeSnippet(row.text, terms),
      terms,
      tags: tagsMap.get(row.docId) || [],
    };
    if (similarity !== null) {
      item.similarity = similarity;
    }
    if (resolveSource) {
      item.source = resolveSource(row.path, row.ext);
    }
    if (includeText) {
      item.chunkId = row.chunkId;
      item.text = row.text;
    }
    return item;
  });

  return {
    mode: usedSemantic ? 'hybrid' : 'keyword',
    tookMs: Math.max(1, Math.round(performance.now() - t0)),
    filters,
    results,
  };
}
