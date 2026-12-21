import fs from 'node:fs/promises';
import path from 'node:path';
import { readIndexedDocument } from './doc-reader.js';

const BUILT_IN_SOURCES = new Set(['note', 'clip', 'clipboard']);

export async function exportMemories({
  store,
  resolveSource = null,
  source = null,
  includeAll = false,
  version = '0.7.0',
}) {
  const normSource = source ? String(source).trim().toLowerCase() : null;
  const rows = store.db.prepare(`
    SELECT id, path, title, ext, size, mtime
    FROM documents
    ORDER BY mtime DESC
  `).all();

  const documents = [];
  for (const row of rows) {
    const src = resolveSource ? resolveSource(row.path, row.ext) : 'file';
    if (normSource) {
      if (src !== normSource) continue;
    } else if (!includeAll && !BUILT_IN_SOURCES.has(src)) {
      continue;
    }

    const doc = await readIndexedDocument({ store, docId: row.id, resolveSource });
    if (!doc) continue;
    const tags = typeof store.getDocTags === 'function' ? store.getDocTags(row.id) : [];
    documents.push({
      docId: doc.docId,
      title: doc.title,
      source: doc.source,
      ext: doc.ext,
      size: doc.size,
      mtime: doc.mtime,
      tags,
      path: doc.path,
      text: doc.text,
    });
  }

  return {
    schema: 'lumen-export-v1',
    version,
    exportedAt: new Date().toISOString(),
    count: documents.length,
    documents,
  };
}

export async function writeExportFile(outputPath, payload) {
  const resolved = path.resolve(outputPath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return resolved;
}
