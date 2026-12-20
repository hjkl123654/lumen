import fs from 'node:fs/promises';
import path from 'node:path';

export const MAX_CLIP_BYTES = 512 * 1024;
const MAX_TAGS = 12;
const MAX_TAG_LEN = 32;
const MAX_SLUG_LEN = 48;

export function validateClipUrl(rawUrl) {
  if (rawUrl === null || rawUrl === undefined) return null;
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Clip URL must use http:// or https://');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Clip URL must use http:// or https://');
  }
  return parsed.href;
}

export function normalizeTags(rawTags) {
  let parts = [];
  if (Array.isArray(rawTags)) {
    parts = rawTags.flatMap((item) => String(item ?? '').split(/[,，\s]+/));
  } else if (typeof rawTags === 'string') {
    parts = rawTags.split(/[,，\s]+/);
  }

  const seen = new Set();
  const tags = [];
  for (const raw of parts) {
    const cleaned = raw
      .trim()
      .replace(/^#+/, '')
      .replace(/[^\p{L}\p{N}_-]/gu, '')
      .slice(0, MAX_TAG_LEN);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(cleaned);
    if (tags.length >= MAX_TAGS) break;
  }
  return tags;
}

export function slugifyTitle(title) {
  const cleaned = String(title || '')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LEN)
    .replace(/-+$/g, '');
  return cleaned || 'web-clip';
}

function formatTimestampPrefix(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function deriveCleanTitle(title, validUrl) {
  const singleLine = String(title || '')
    .replace(/\r?\n/g, ' ')
    .replace(/^#+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (singleLine) return singleLine.slice(0, 200);
  if (validUrl) {
    try {
      return new URL(validUrl).hostname || 'Web Clip';
    } catch {
      return 'Web Clip';
    }
  }
  return 'Web Clip';
}

export function formatClipMarkdown({
  title,
  url = null,
  content = '',
  selection = '',
  tags = [],
  note = '',
  clippedAt = new Date(),
}) {
  const validUrl = validateClipUrl(url);
  const cleanTitle = deriveCleanTitle(title, validUrl);
  const normTags = normalizeTags(tags);
  const cleanContent = String(content || '').replace(/\r\n?/g, '\n').trim();
  const cleanSelection = String(selection || '').replace(/\r\n?/g, '\n').trim();
  const cleanNote = String(note || '').replace(/\r\n?/g, '\n').trim();
  const iso = clippedAt instanceof Date ? clippedAt.toISOString() : new Date(clippedAt).toISOString();

  const lines = [`# ${cleanTitle}`, ''];
  if (validUrl) {
    lines.push(`- **Source**: [${validUrl}](${validUrl})`);
  }
  lines.push(`- **Clipped**: ${iso}`);
  if (normTags.length > 0) {
    lines.push(`- **Tags**: ${normTags.map((t) => `#${t}`).join(' ')}`);
  }

  if (cleanNote) {
    lines.push('');
    for (const noteLine of cleanNote.split('\n')) {
      lines.push(noteLine ? `> ${noteLine}` : '>');
    }
  }

  if (cleanSelection && cleanContent) {
    lines.push('', '## Highlight', '', cleanSelection, '', '---', '', cleanContent);
  } else if (cleanContent || cleanSelection) {
    lines.push('', '---', '', cleanContent || cleanSelection);
  }

  return `${lines.join('\n')}\n`;
}

export async function saveWebClip({
  clipsDir,
  store,
  indexer = null,
  title = '',
  url = null,
  content = '',
  selection = '',
  tags = [],
  note = '',
  clippedAt = new Date(),
}) {
  if (!clipsDir) {
    throw new Error('clipsDir is not configured');
  }

  const validUrl = validateClipUrl(url);
  const cleanContent = String(content || '').trim();
  const cleanSelection = String(selection || '').trim();
  const cleanNote = String(note || '').trim();

  if (!cleanContent && !cleanSelection && !cleanNote && !validUrl) {
    throw new Error('Clip must include content, selection, note, or a valid URL');
  }

  const cleanTitle = deriveCleanTitle(title, validUrl);
  const markdown = formatClipMarkdown({
    title: cleanTitle,
    url: validUrl,
    content: cleanContent,
    selection: cleanSelection,
    tags,
    note: cleanNote,
    clippedAt,
  });

  if (Buffer.byteLength(markdown, 'utf8') > MAX_CLIP_BYTES) {
    throw new Error('Clip exceeds 512KB limit');
  }

  await fs.mkdir(clipsDir, { recursive: true });
  const stamp = formatTimestampPrefix(clippedAt instanceof Date ? clippedAt : new Date(clippedAt));
  const slug = slugifyTitle(cleanTitle);
  let filename = `${stamp}-${slug}.md`;
  let filePath = path.join(clipsDir, filename);
  let counter = 1;

  while (true) {
    try {
      await fs.access(filePath);
      filename = `${stamp}-${slug}-${counter++}.md`;
      filePath = path.join(clipsDir, filename);
    } catch {
      break;
    }
  }

  await fs.writeFile(filePath, markdown, 'utf8');
  if (indexer) {
    await indexer.indexFile(filePath);
    await indexer.embedPending();
  }

  const doc = store?.getDoc ? store.getDoc(filePath) : null;
  return {
    docId: doc?.id || null,
    path: filePath,
    title: doc?.title || cleanTitle,
    url: validUrl,
    source: 'clip',
  };
}
