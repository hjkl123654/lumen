const MAX_TAG_LEN = 32;
const MAX_TAGS_PER_DOC = 30;
const HEX_COLOR_RE = /^[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;
const PURE_NUMBER_RE = /^\d+$/;

export function normalizeTag(raw) {
  if (raw === null || raw === undefined) return '';
  let s = String(raw).trim().replace(/^#+/, '').toLowerCase();
  if (!s) return '';
  s = s.replace(/[^\p{L}\p{N}_/-]/gu, '');
  s = s.replace(/^\/+|\/+$/g, '').slice(0, MAX_TAG_LEN).replace(/\/+$/g, '');
  if (!s) return '';
  if (PURE_NUMBER_RE.test(s) || HEX_COLOR_RE.test(s)) return '';
  return s;
}

function stripCodeBlocks(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\r\n]+`/g, ' ');
}

function parseFrontmatterTags(rawText) {
  const m = String(rawText || '').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return { tags: [], body: String(rawText || '') };

  const fm = m[1];
  const body = String(rawText).slice(m[0].length);
  const tags = [];
  const lines = fm.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const inlineMatch = line.match(/^\s*tags\s*:\s*(.*)$/i);
    if (!inlineMatch) continue;

    const rest = inlineMatch[1].trim();
    if (rest.startsWith('[') && rest.endsWith(']')) {
      const inner = rest.slice(1, -1);
      for (const item of inner.split(/[,，]/)) {
        tags.push(item.trim().replace(/^['"]|['"]$/g, ''));
      }
    } else if (rest) {
      for (const item of rest.split(/[,，\s]+/)) {
        tags.push(item.trim().replace(/^['"]|['"]$/g, ''));
      }
    } else {
      for (let j = i + 1; j < lines.length; j++) {
        const listItem = lines[j].match(/^\s*-\s+(.+)$/);
        if (!listItem) break;
        tags.push(listItem[1].trim().replace(/^['"]|['"]$/g, ''));
        i = j;
      }
    }
  }

  return { tags, body };
}

export function extractTagsFromText(text) {
  if (!text || typeof text !== 'string') return [];

  const { tags: fmTags, body } = parseFrontmatterTags(text);
  const seen = new Set();
  const out = [];

  const add = (candidate) => {
    const norm = normalizeTag(candidate);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    out.push(norm);
  };

  for (const t of fmTags) {
    if (out.length >= MAX_TAGS_PER_DOC) return out;
    add(t);
  }

  // Remove code blocks, inline code, and URLs so URL fragments (#section) & code hex colors are ignored
  const cleaned = stripCodeBlocks(body).replace(/https?:\/\/[^\s)>"']+/gi, ' ');
  const re = /(?:^|[\s([（【，,:：;；])#([\p{L}\p{N}_/-]{1,32})/gu;
  let match;
  while ((match = re.exec(cleaned)) !== null) {
    if (out.length >= MAX_TAGS_PER_DOC) break;
    add(match[1]);
  }

  return out;
}

export function extractWikiLinks(text) {
  if (!text || typeof text !== 'string') return [];
  const cleaned = stripCodeBlocks(text);
  const re = /\[\[([^\]|#\r\n]+)(?:#[^\]|\r\n]+)?(?:\|[^\]\r\n]+)?\]\]/g;
  const seen = new Set();
  const out = [];
  let match;

  while ((match = re.exec(cleaned)) !== null) {
    const target = match[1].trim();
    if (!target) continue;
    const key = target.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(target);
  }
  return out;
}
