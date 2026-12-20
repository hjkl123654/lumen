export const DEFAULT_SERVER_URL = 'http://127.0.0.1:4242';

export function normalizeLocalServerUrl(raw) {
  const value = String(raw || '').trim() || DEFAULT_SERVER_URL;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Invalid local Lumen server URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Server URL must use http:// or https://');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1' && host !== '[::1]') {
    throw new Error('Only loopback Lumen URLs (127.0.0.1 / localhost / ::1) are allowed');
  }
  return value.replace(/\/+$/, '');
}

export function parseTagInput(raw) {
  const parts = String(raw || '').split(/[,，\s]+/);
  const seen = new Set();
  const out = [];
  for (const part of parts) {
    const clean = part.trim().replace(/^#+/, '');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function buildClipPayload({
  title = '',
  url = '',
  mode = 'article',
  markdown = '',
  selection = '',
  tags = [],
  note = '',
}) {
  const normTags = Array.isArray(tags) ? tags : parseTagInput(tags);
  const cleanTitle = String(title || '').trim();
  const cleanUrl = String(url || '').trim();
  const cleanNote = String(note || '').trim();
  const cleanSelection = String(selection || '').trim();
  const cleanMarkdown = String(markdown || '').trim();

  if (mode === 'selection') {
    return {
      title: cleanTitle,
      url: cleanUrl,
      content: '',
      selection: cleanSelection,
      tags: normTags,
      note: cleanNote,
    };
  }

  if (mode === 'bookmark') {
    return {
      title: cleanTitle,
      url: cleanUrl,
      content: '',
      selection: '',
      tags: normTags,
      note: cleanNote,
    };
  }

  return {
    title: cleanTitle,
    url: cleanUrl,
    content: cleanMarkdown,
    selection: cleanSelection,
    tags: normTags,
    note: cleanNote,
  };
}
