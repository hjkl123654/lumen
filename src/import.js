import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { slugifyTitle } from './clip.js';

export const SUPPORTED_IMPORT_SCHEMA = 'lumen-export-v1';
export const MAX_IMPORT_DOCS = 2000;
export const MAX_IMPORT_DOC_BYTES = 512 * 1024;
export const MAX_IMPORT_FILE_BYTES = 25 * 1024 * 1024;
const MAX_HASH_FILE_BYTES = 1024 * 1024;
const HASH_EXTS = new Set(['.md', '.markdown', '.txt']);

function hashContent(text) {
  const normalized = String(text || '').replace(/\r\n?/g, '\n').trim();
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function formatStamp(mtime) {
  const num = Number(mtime);
  const dt = Number.isFinite(num) && num > 0 ? new Date(num) : new Date();
  const validDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const pad = (n) => String(n).padStart(2, '0');
  return `${validDt.getFullYear()}${pad(validDt.getMonth() + 1)}${pad(validDt.getDate())}-${pad(validDt.getHours())}${pad(validDt.getMinutes())}${pad(validDt.getSeconds())}`;
}

export function parseImportPayload(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      throw new Error('Import file is not valid JSON');
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('Import payload must be a JSON object');
  }
  if (obj.schema !== SUPPORTED_IMPORT_SCHEMA) {
    throw new Error(`Unsupported export schema: ${obj.schema || 'missing'} (expected ${SUPPORTED_IMPORT_SCHEMA})`);
  }
  if (!Array.isArray(obj.documents)) {
    throw new Error('Import payload must contain a documents array');
  }
  if (obj.documents.length > MAX_IMPORT_DOCS) {
    throw new Error(`Import exceeds maximum limit of ${MAX_IMPORT_DOCS} documents`);
  }

  return obj;
}

export async function readImportFile(inputPath) {
  const resolved = path.resolve(inputPath);
  const stat = await fs.stat(resolved);
  if (!stat.isFile()) {
    throw new Error(`Import path is not a file: ${resolved}`);
  }
  if (stat.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error(`Import file exceeds ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))}MB limit`);
  }
  const raw = await fs.readFile(resolved, 'utf8');
  return parseImportPayload(raw);
}

async function collectExistingHashes(dirs) {
  const hashes = new Set();
  const seenDirs = new Set();

  for (const dir of dirs) {
    if (!dir) continue;
    const resolved = path.resolve(dir);
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (seenDirs.has(key)) continue;
    seenDirs.add(key);

    let entries;
    try {
      entries = await fs.readdir(resolved, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!HASH_EXTS.has(ext)) continue;
      const full = path.join(resolved, entry.name);
      try {
        const stat = await fs.stat(full);
        if (stat.size > MAX_HASH_FILE_BYTES) continue;
        const text = await fs.readFile(full, 'utf8');
        if (text.trim()) {
          hashes.add(hashContent(text));
        }
      } catch {
        // ignore unreadable entries
      }
    }
  }

  return hashes;
}

export async function importMemories({
  payload,
  store = null,
  indexer = null,
  notesDir,
  clipsDir = null,
  clipboardDir = null,
  dryRun = false,
  source = null,
}) {
  if (!notesDir) {
    throw new Error('notesDir is not configured');
  }

  const parsed = parseImportPayload(payload);
  const existingHashes = await collectExistingHashes([notesDir, clipsDir, clipboardDir]);
  const sourceFilter = source ? String(source).trim().toLowerCase() : null;

  let imported = 0;
  let skipped = 0;
  let filtered = 0;
  let invalid = 0;
  const written = [];

  for (const item of parsed.documents) {
    if (!item || typeof item !== 'object' || typeof item.text !== 'string' || !item.text.trim()) {
      invalid++;
      continue;
    }
    if (Buffer.byteLength(item.text, 'utf8') > MAX_IMPORT_DOC_BYTES) {
      invalid++;
      continue;
    }

    const src = String(item.source || 'note').trim().toLowerCase();
    if (sourceFilter && src !== sourceFilter) {
      filtered++;
      continue;
    }

    const h = hashContent(item.text);
    if (existingHashes.has(h)) {
      skipped++;
      continue;
    }

    // Never trust item.path from backup files; always write strictly under built-in Lumen dirs
    let targetDir = notesDir;
    if (src === 'clip' && clipsDir) targetDir = clipsDir;
    else if (src === 'clipboard' && clipboardDir) targetDir = clipboardDir;

    existingHashes.add(h);
    if (dryRun) {
      imported++;
      continue;
    }

    await fs.mkdir(targetDir, { recursive: true });
    const stamp = formatStamp(item.mtime);
    const slug = slugifyTitle(item.title || 'imported-memory');
    let filename = `${stamp}-${slug}.md`;
    let filePath = path.join(targetDir, filename);
    let counter = 1;
    while (true) {
      try {
        await fs.access(filePath);
        filename = `${stamp}-${slug}-${counter++}.md`;
        filePath = path.join(targetDir, filename);
      } catch {
        break;
      }
    }

    const outText = item.text.replace(/\r\n?/g, '\n').replace(/\n*$/, '\n');
    await fs.writeFile(filePath, outText, 'utf8');

    const mtimeNum = Number(item.mtime);
    if (Number.isFinite(mtimeNum) && mtimeNum > 0) {
      const dt = new Date(mtimeNum);
      if (!Number.isNaN(dt.getTime())) {
        try {
          await fs.utimes(filePath, dt, dt);
        } catch {
          // ignore utimes errors on restricted filesystems
        }
      }
    }

    if (indexer) {
      await indexer.indexFile(filePath);
    }
    written.push(filePath);
    imported++;
  }

  if (!dryRun && indexer && written.length > 0) {
    await indexer.embedPending();
  }

  return {
    schema: SUPPORTED_IMPORT_SCHEMA,
    dryRun: Boolean(dryRun),
    total: parsed.documents.length,
    imported,
    skipped,
    filtered,
    invalid,
    written,
  };
}
