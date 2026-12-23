import fs from 'node:fs/promises';
import path from 'node:path';

export const TEXT_EXTS = new Set([
  '.md', '.markdown', '.mdx', '.txt', '.rst', '.org', '.log', '.csv', '.json',
  '.xml', '.yaml', '.yml', '.toml', '.ini', '.js', '.mjs', '.cjs', '.ts', '.tsx',
  '.jsx', '.py', '.go', '.rs', '.java', '.kt', '.c', '.h', '.cpp', '.hpp',
  '.cs', '.rb', '.php', '.swift', '.sh', '.ps1', '.sql', '.graphql', '.prisma',
  '.css', '.scss', '.vue', '.svelte', '.astro',
]);

export const HTML_EXTS = new Set(['.html', '.htm']);
export const PDF_EXT = '.pdf';

export const IGNORE_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', 'dist', 'build', 'target',
  '.venv', 'venv', '__pycache__', '.next', '.cache',
]);

const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 30 * 1024 * 1024;

let warnedMissingPdf = false;

export function isIgnoredDir(dirName) {
  return dirName.startsWith('.') || IGNORE_DIRS.has(dirName);
}

export function isSupported(filePath, customExtractors = null) {
  const ext = path.extname(filePath).toLowerCase();
  if (customExtractors?.has(ext)) return true;
  return TEXT_EXTS.has(ext) || HTML_EXTS.has(ext) || ext === PDF_EXT;
}

function isBinaryBuffer(buf) {
  const len = Math.min(buf.length, 8192);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function extractHtml(raw, fallbackTitle) {
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() || fallbackTitle
    : fallbackTitle;

  const cleaned = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  const text = decodeHtmlEntities(cleaned).replace(/\s+/g, ' ').trim();
  return { title, text };
}

function extractMarkdownTitle(text, fallbackTitle) {
  let body = String(text || '');
  const fmMatch = body.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (fmMatch) {
    const titleMatch = fmMatch[1].match(/^\s*title\s*:\s*(.+)$/im);
    if (titleMatch && titleMatch[1]) {
      const cleaned = titleMatch[1].trim().replace(/^(["'])(.*)\1$/, '$2').trim();
      if (cleaned) return cleaned;
    }
    body = body.slice(fmMatch[0].length);
  }
  const lines = body.split(/\r?\n/, 30);
  for (const line of lines) {
    const m = line.match(/^\s*#\s+(.+?)\s*#*$/);
    if (m && m[1]) return m[1].trim();
  }
  return fallbackTitle;
}

export async function extractFile(filePath, { customExtractors = null } = {}) {
  const ext = path.extname(filePath).toLowerCase();
  if (!isSupported(filePath, customExtractors)) return null;

  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    return null;
  }
  if (!stat.isFile()) return null;

  const fallbackTitle = path.basename(filePath);

  if (customExtractors?.has(ext)) {
    if (stat.size > MAX_TEXT_BYTES) return null;
    try {
      const head = await fs.readFile(filePath);
      if (isBinaryBuffer(head)) return null;
      const plugin = customExtractors.get(ext);
      const result = await plugin.extract(filePath);
      if (!result || typeof result.text !== 'string' || !result.text.trim()) {
        return null;
      }
      return {
        title: typeof result.title === 'string' && result.title.trim() ? result.title.trim() : fallbackTitle,
        text: result.text.trim(),
      };
    } catch {
      return null;
    }
  }

  if (ext === PDF_EXT) {
    if (stat.size > MAX_PDF_BYTES) return null;
    try {
      const { extractText } = await import('unpdf');
      const buf = await fs.readFile(filePath);
      const res = await extractText(new Uint8Array(buf), { mergePages: true });
      const rawText = Array.isArray(res?.text) ? res.text.join('\n') : String(res?.text || '');
      const text = rawText.trim();
      return text ? { title: fallbackTitle, text } : null;
    } catch (err) {
      if (err?.code === 'ERR_MODULE_NOT_FOUND' || String(err?.message || '').includes('Cannot find package')) {
        if (!warnedMissingPdf) {
          warnedMissingPdf = true;
          console.warn('[lumen] Optional dependency "unpdf" not installed; skipping PDF extraction.');
        }
        return null;
      }
      return null;
    }
  }

  if (stat.size > MAX_TEXT_BYTES) return null;
  let buf;
  try {
    buf = await fs.readFile(filePath);
  } catch {
    return null;
  }
  if (isBinaryBuffer(buf)) return null;

  const raw = buf.toString('utf8');
  if (!raw.trim()) return null;

  if (HTML_EXTS.has(ext)) {
    const parsed = extractHtml(raw, fallbackTitle);
    return parsed.text ? parsed : null;
  }

  const title = ext === '.md' || ext === '.markdown'
    ? extractMarkdownTitle(raw, fallbackTitle)
    : fallbackTitle;

  return { title, text: raw };
}
