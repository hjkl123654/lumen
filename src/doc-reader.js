import fs from 'node:fs/promises';
import { isImage } from './capture/ocr.js';

const MAX_RAW_PREVIEW_BYTES = 256 * 1024;
const BINARY_SAMPLE_BYTES = 8192;

export async function readIndexedDocument({ store, docId, resolveSource = null }) {
  const id = Number(docId);
  if (!Number.isInteger(id) || id <= 0) return null;

  const doc = store.db
    .prepare('SELECT id, path, title, ext, size, mtime, pinned FROM documents WHERE id = ?')
    .get(id);
  if (!doc) return null;

  const source = resolveSource ? resolveSource(doc.path, doc.ext) : 'file';
  const img = isImage(doc.path);
  let text = null;

  // Read original raw UTF-8 text when safe so multi-chunk docs don't show 120-char overlaps
  if (!img && String(doc.ext || '').toLowerCase() !== '.pdf') {
    try {
      const stat = await fs.stat(doc.path);
      if (stat.isFile() && stat.size <= MAX_RAW_PREVIEW_BYTES) {
        const buf = await fs.readFile(doc.path);
        const sampleLen = Math.min(buf.length, BINARY_SAMPLE_BYTES);
        let isBin = false;
        for (let i = 0; i < sampleLen; i++) {
          if (buf[i] === 0) {
            isBin = true;
            break;
          }
        }
        if (!isBin) {
          text = buf.toString('utf8');
        }
      }
    } catch {
      text = null;
    }
  }

  if (text === null) {
    const chunks = store.db
      .prepare('SELECT text FROM chunks WHERE doc_id = ? ORDER BY ord ASC')
      .all(id);
    text = chunks.map((c) => c.text).join('\n\n');
  }

  return {
    docId: doc.id,
    title: doc.title,
    path: doc.path,
    ext: doc.ext,
    size: doc.size,
    mtime: doc.mtime,
    pinned: Boolean(doc.pinned),
    source,
    isImage: img,
    text,
  };
}
