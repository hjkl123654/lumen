import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { extractTagsFromText, normalizeTag } from './tags.js';

function escapeLike(term) {
  return term.replace(/[\\%_]/g, '\\$&');
}

function escapeFtsTerm(term) {
  return `"${term.replace(/"/g, '""')}"`;
}

function dirPrefixRange(dir) {
  const resolved = path.resolve(dir);
  const withSep = resolved.endsWith(path.sep) ? resolved : resolved + path.sep;
  return { resolved, withSep };
}

export class Store {
  constructor(dbPath) {
    this.db = new DatabaseSync(dbPath);
    this.version = 0;
    this.vectorCache = null;
    this.vectorCacheVersion = -1;
    this._initSchema();
  }

  _initSchema() {
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS documents(
        id INTEGER PRIMARY KEY,
        path TEXT UNIQUE NOT NULL,
        title TEXT,
        ext TEXT,
        size INTEGER,
        mtime INTEGER,
        indexed_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS chunks(
        id INTEGER PRIMARY KEY,
        doc_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        ord INTEGER,
        text TEXT NOT NULL,
        embedding BLOB
      );
      CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(doc_id);
      CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
        text,
        content='chunks',
        content_rowid='id',
        tokenize='trigram'
      );
      CREATE TRIGGER IF NOT EXISTS chunks_ai AFTER INSERT ON chunks BEGIN
        INSERT INTO chunks_fts(rowid, text) VALUES (new.id, new.text);
      END;
      CREATE TRIGGER IF NOT EXISTS chunks_ad AFTER DELETE ON chunks BEGIN
        INSERT INTO chunks_fts(chunks_fts, rowid, text) VALUES ('delete', old.id, old.text);
      END;
      CREATE TRIGGER IF NOT EXISTS chunks_au AFTER UPDATE OF text ON chunks BEGIN
        INSERT INTO chunks_fts(chunks_fts, rowid, text) VALUES ('delete', old.id, old.text);
        INSERT INTO chunks_fts(rowid, text) VALUES (new.id, new.text);
      END;
      CREATE TABLE IF NOT EXISTS document_tags(
        doc_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        tag TEXT NOT NULL,
        PRIMARY KEY (doc_id, tag)
      );
      CREATE INDEX IF NOT EXISTS idx_document_tags_tag ON document_tags(tag);
    `);
    this._ensurePinnedColumn();
    this._backfillTagsIfNeeded();
  }

  _ensurePinnedColumn() {
    const cols = this.db.prepare('PRAGMA table_info(documents)').all();
    if (!cols.some((c) => c.name === 'pinned')) {
      this.db.exec('ALTER TABLE documents ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
    }
  }

  _backfillTagsIfNeeded() {
    const done = this.db.prepare("SELECT value FROM meta WHERE key = 'tags_backfilled_v1'").get();
    if (done) return;

    const docs = this.db.prepare('SELECT id FROM documents').all();
    const getChunks = this.db.prepare('SELECT text FROM chunks WHERE doc_id = ? ORDER BY ord ASC');
    const insertTag = this.db.prepare('INSERT OR IGNORE INTO document_tags(doc_id, tag) VALUES (?, ?)');

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const d of docs) {
        const chunks = getChunks.all(d.id);
        if (chunks.length === 0) continue;
        const tags = extractTagsFromText(chunks.map((c) => c.text).join('\n\n'));
        for (const t of tags) {
          insertTag.run(d.id, t);
        }
      }
      this.db.prepare("INSERT OR REPLACE INTO meta(key, value) VALUES ('tags_backfilled_v1', '1')").run();
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  _bumpVersion() {
    this.version++;
  }

  close() {
    this.db.close();
  }

  getDoc(filePath) {
    const resolved = path.resolve(filePath);
    return this.db.prepare('SELECT * FROM documents WHERE path = ?').get(resolved) || null;
  }

  upsertDocument({ path: filePath, title, ext, size, mtime }, chunkTexts, explicitTags = undefined) {
    const resolved = path.resolve(filePath);
    const now = Date.now();
    const tags = Array.isArray(explicitTags)
      ? [...new Set(explicitTags.map(normalizeTag).filter(Boolean))]
      : extractTagsFromText(chunkTexts.join('\n\n'));

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.db.prepare('SELECT id FROM documents WHERE path = ?').get(resolved);
      let docId;
      if (existing) {
        docId = existing.id;
        this.db.prepare(
          'UPDATE documents SET title = ?, ext = ?, size = ?, mtime = ?, indexed_at = ? WHERE id = ?'
        ).run(title, ext, size, mtime, now, docId);
        this.db.prepare('DELETE FROM chunks WHERE doc_id = ?').run(docId);
        this.db.prepare('DELETE FROM document_tags WHERE doc_id = ?').run(docId);
      } else {
        const info = this.db.prepare(
          'INSERT INTO documents(path, title, ext, size, mtime, indexed_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(resolved, title, ext, size, mtime, now);
        docId = Number(info.lastInsertRowid);
      }

      const insertChunk = this.db.prepare(
        'INSERT INTO chunks(doc_id, ord, text, embedding) VALUES (?, ?, ?, NULL)'
      );
      for (let i = 0; i < chunkTexts.length; i++) {
        insertChunk.run(docId, i, chunkTexts[i]);
      }

      if (tags.length > 0) {
        const insertTag = this.db.prepare(
          'INSERT OR IGNORE INTO document_tags(doc_id, tag) VALUES (?, ?)'
        );
        for (const t of tags) {
          insertTag.run(docId, t);
        }
      }
      this.db.exec('COMMIT');
      this._bumpVersion();
      return docId;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  removeDocument(filePath) {
    const resolved = path.resolve(filePath);
    const res = this.db.prepare('DELETE FROM documents WHERE path = ?').run(resolved);
    if (res.changes > 0) this._bumpVersion();
    return res.changes;
  }

  removeUnderPrefix(dir) {
    const { resolved, withSep } = dirPrefixRange(dir);
    const rows = this.db.prepare('SELECT id, path FROM documents').all();
    const isWin = process.platform === 'win32';
    const targetExact = isWin ? resolved.toLowerCase() : resolved;
    const targetPrefix = isWin ? withSep.toLowerCase() : withSep;

    const toDelete = rows.filter((r) => {
      const p = isWin ? r.path.toLowerCase() : r.path;
      return p === targetExact || p.startsWith(targetPrefix);
    });

    if (toDelete.length === 0) return 0;
    const del = this.db.prepare('DELETE FROM documents WHERE id = ?');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const r of toDelete) del.run(r.id);
      this.db.exec('COMMIT');
      this._bumpVersion();
      return toDelete.length;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  listPathsUnder(dir) {
    const { resolved, withSep } = dirPrefixRange(dir);
    const rows = this.db.prepare('SELECT path FROM documents').all();
    const isWin = process.platform === 'win32';
    const targetExact = isWin ? resolved.toLowerCase() : resolved;
    const targetPrefix = isWin ? withSep.toLowerCase() : withSep;

    return rows
      .map((r) => r.path)
      .filter((p) => {
        const key = isWin ? p.toLowerCase() : p;
        return key === targetExact || key.startsWith(targetPrefix);
      });
  }

  listAllPaths() {
    return this.db.prepare('SELECT path FROM documents').all().map((r) => r.path);
  }

  stats() {
    const docs = this.db.prepare('SELECT COUNT(*) AS c FROM documents').get().c;
    const chunks = this.db.prepare('SELECT COUNT(*) AS c FROM chunks').get().c;
    const embedded = this.db.prepare('SELECT COUNT(*) AS c FROM chunks WHERE embedding IS NOT NULL').get().c;
    const tags = this.db.prepare('SELECT COUNT(DISTINCT tag) AS c FROM document_tags').get().c;
    const pinned = this.db.prepare('SELECT COUNT(*) AS c FROM documents WHERE pinned = 1').get().c;
    return { docs, chunks, embedded, tags, pinned };
  }

  setPinned(docId, pinned) {
    const res = this.db
      .prepare('UPDATE documents SET pinned = ? WHERE id = ?')
      .run(pinned ? 1 : 0, Number(docId));
    return res.changes > 0;
  }

  isPinned(docId) {
    const row = this.db
      .prepare('SELECT pinned FROM documents WHERE id = ?')
      .get(Number(docId));
    return Boolean(row?.pinned);
  }

  listTags({ limit = 50 } = {}) {
    const lim = Number.isInteger(Number(limit)) ? Math.max(1, Math.min(100, Number(limit))) : 50;
    return this.db.prepare(`
      SELECT tag, COUNT(*) AS count
      FROM document_tags
      GROUP BY tag
      ORDER BY count DESC, tag ASC
      LIMIT ?
    `).all(lim);
  }

  getDocTags(docId) {
    const rows = this.db
      .prepare('SELECT tag FROM document_tags WHERE doc_id = ? ORDER BY tag ASC')
      .all(Number(docId));
    return rows.map((r) => r.tag);
  }

  getTagsByDocIds(docIds) {
    const map = new Map();
    if (!docIds || docIds.length === 0) return map;
    const placeholders = docIds.map(() => '?').join(',');
    const rows = this.db.prepare(`
      SELECT doc_id AS docId, tag
      FROM document_tags
      WHERE doc_id IN (${placeholders})
      ORDER BY tag ASC
    `).all(...docIds);
    for (const r of rows) {
      if (!map.has(r.docId)) map.set(r.docId, []);
      map.get(r.docId).push(r.tag);
    }
    return map;
  }

  getDocIdsByTag(tag) {
    const norm = normalizeTag(tag);
    if (!norm) return new Set();
    const rows = this.db
      .prepare('SELECT doc_id AS docId FROM document_tags WHERE tag = ?')
      .all(norm);
    return new Set(rows.map((r) => r.docId));
  }

  chunksMissingEmbedding(limit = 64) {
    return this.db
      .prepare('SELECT id, doc_id AS docId, text FROM chunks WHERE embedding IS NULL LIMIT ?')
      .all(limit);
  }

  setEmbedding(chunkId, f32) {
    const buf = Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
    this.db.prepare('UPDATE chunks SET embedding = ? WHERE id = ?').run(buf, chunkId);
    this._bumpVersion();
  }

  ensureModel(modelName) {
    const row = this.db.prepare("SELECT value FROM meta WHERE key = 'embed_model'").get();
    if (!row) {
      this.db.prepare("INSERT INTO meta(key, value) VALUES ('embed_model', ?)").run(modelName);
      return false;
    }
    if (row.value !== modelName) {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        this.db.prepare('UPDATE chunks SET embedding = NULL').run();
        this.db.prepare("UPDATE meta SET value = ? WHERE key = 'embed_model'").run(modelName);
        this.db.exec('COMMIT');
        this._bumpVersion();
        return true;
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }
    return false;
  }

  keywordSearch(query, limit = 50) {
    const terms = String(query || '').trim().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return [];

    const ftsTerms = [];
    const shortTerms = [];
    for (const t of terms) {
      if ([...t].length >= 3) ftsTerms.push(t);
      else shortTerms.push(t);
    }

    const seen = new Set();
    const results = [];
    const addRows = (rows) => {
      for (const r of rows) {
        if (!seen.has(r.chunkId)) {
          seen.add(r.chunkId);
          results.push(r);
          if (results.length >= limit) break;
        }
      }
    };

    // 1. Multi-term FTS AND match first for higher precision
    if (ftsTerms.length > 1) {
      const andQuery = ftsTerms.map(escapeFtsTerm).join(' ');
      const andRows = this.db.prepare(`
        SELECT c.id AS chunkId, c.doc_id AS docId, c.text, d.path, d.title, d.ext, d.mtime, d.pinned
        FROM chunks_fts
        JOIN chunks c ON c.id = chunks_fts.rowid
        JOIN documents d ON d.id = c.doc_id
        WHERE chunks_fts MATCH ?
        ORDER BY bm25(chunks_fts)
        LIMIT ?
      `).all(andQuery, limit);
      addRows(andRows);
    }

    // 2. Title / filename match (finds files like rust-ownership.md or review.png)
    if (results.length < limit) {
      const titleClauses = terms.map(() => "(d.title LIKE ? ESCAPE '\\' OR d.path LIKE ? ESCAPE '\\')").join(' OR ');
      const titleParams = [];
      for (const t of terms) {
        const pat = `%${escapeLike(t)}%`;
        titleParams.push(pat, pat);
      }
      const titleRows = this.db.prepare(`
        SELECT c.id AS chunkId, c.doc_id AS docId, c.text, d.path, d.title, d.ext, d.mtime, d.pinned
        FROM documents d
        JOIN chunks c ON c.doc_id = d.id AND c.ord = 0
        WHERE ${titleClauses}
        ORDER BY d.pinned DESC, d.mtime DESC
        LIMIT ?
      `).all(...titleParams, limit);
      addRows(titleRows);
    }

    // 3. FTS OR match
    if (ftsTerms.length > 0 && results.length < limit) {
      const orQuery = ftsTerms.map(escapeFtsTerm).join(' OR ');
      const orRows = this.db.prepare(`
        SELECT c.id AS chunkId, c.doc_id AS docId, c.text, d.path, d.title, d.ext, d.mtime, d.pinned
        FROM chunks_fts
        JOIN chunks c ON c.id = chunks_fts.rowid
        JOIN documents d ON d.id = c.doc_id
        WHERE chunks_fts MATCH ?
        ORDER BY bm25(chunks_fts)
        LIMIT ?
      `).all(orQuery, limit);
      addRows(orRows);
    }

    // 4. Short-term (<3 chars, e.g. 2-char CJK) LIKE fallback
    if (shortTerms.length > 0 && results.length < limit) {
      const clauses = shortTerms.map(() => "c.text LIKE ? ESCAPE '\\'").join(' OR ');
      const params = shortTerms.map((t) => `%${escapeLike(t)}%`);
      const rows = this.db.prepare(`
        SELECT c.id AS chunkId, c.doc_id AS docId, c.text, d.path, d.title, d.ext, d.mtime, d.pinned
        FROM chunks c
        JOIN documents d ON d.id = c.doc_id
        WHERE ${clauses}
        ORDER BY d.pinned DESC, d.mtime DESC
        LIMIT ?
      `).all(...params, limit);
      addRows(rows);
    }

    return results.slice(0, limit);
  }

  listRecent({ limit = 20, sinceMs = null, ext = null, pinnedOnly = false } = {}) {
    const clauses = [];
    const params = [];

    if (pinnedOnly) {
      clauses.push('d.pinned = 1');
    }
    if (Number.isFinite(sinceMs)) {
      clauses.push('d.mtime >= ?');
      params.push(Math.trunc(sinceMs));
    }
    if (typeof ext === 'string' && ext.trim()) {
      const normExt = ext.trim().toLowerCase();
      clauses.push('LOWER(d.ext) = ?');
      params.push(normExt.startsWith('.') ? normExt : `.${normExt}`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db.prepare(`
      SELECT d.id AS docId, c.id AS chunkId, d.path, d.title, d.ext, d.size, d.mtime, d.pinned, COALESCE(c.text, '') AS text
      FROM documents d
      LEFT JOIN chunks c ON c.doc_id = d.id AND c.ord = 0
      ${where}
      ORDER BY d.pinned DESC, d.mtime DESC
      LIMIT ?
    `).all(...params, limit);

    return rows;
  }

  getChunksByIds(chunkIds) {
    if (!chunkIds || chunkIds.length === 0) return [];
    const placeholders = chunkIds.map(() => '?').join(',');
    return this.db.prepare(`
      SELECT c.id AS chunkId, c.doc_id AS docId, c.text, d.path, d.title, d.ext, d.mtime, d.pinned
      FROM chunks c
      JOIN documents d ON d.id = c.doc_id
      WHERE c.id IN (${placeholders})
    `).all(...chunkIds);
  }

  getVectorCache() {
    if (this.vectorCache && this.vectorCacheVersion === this.version) {
      return this.vectorCache;
    }

    const rows = this.db
      .prepare('SELECT id, doc_id AS docId, embedding FROM chunks WHERE embedding IS NOT NULL')
      .all();

    if (rows.length === 0) {
      this.vectorCache = { ids: new Int32Array(0), docIds: new Int32Array(0), matrix: new Float32Array(0), dim: 0 };
      this.vectorCacheVersion = this.version;
      return this.vectorCache;
    }

    const firstBytes = rows[0].embedding;
    const dim = Math.floor(firstBytes.byteLength / 4);
    const valid = rows.filter((r) => r.embedding && r.embedding.byteLength === dim * 4);
    const ids = new Int32Array(valid.length);
    const docIds = new Int32Array(valid.length);
    const matrix = new Float32Array(valid.length * dim);

    for (let i = 0; i < valid.length; i++) {
      ids[i] = valid[i].id;
      docIds[i] = valid[i].docId;
      const raw = valid[i].embedding;
      const copy = new Uint8Array(dim * 4);
      copy.set(raw);
      const vec = new Float32Array(copy.buffer);
      matrix.set(vec, i * dim);
    }

    this.vectorCache = { ids, docIds, matrix, dim };
    this.vectorCacheVersion = this.version;
    return this.vectorCache;
  }
}
