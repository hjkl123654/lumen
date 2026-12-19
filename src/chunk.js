const MAX_CHUNKS = 2000;

function splitOversizedParagraph(para, size) {
  const pieces = [];
  // Match sentence-like segments keeping punctuation attached
  const sentences = para.match(/[^。！？.!?\n]+[。！？.!?\n]*/g) || [para];
  let cur = '';

  for (const seg of sentences) {
    if (seg.length > size) {
      if (cur.trim()) {
        pieces.push(cur.trim());
        cur = '';
      }
      for (let i = 0; i < seg.length; i += size) {
        const slice = seg.slice(i, i + size);
        if (slice.trim()) pieces.push(slice.trim());
      }
      continue;
    }

    if (cur.length + seg.length > size && cur.trim()) {
      pieces.push(cur.trim());
      cur = seg;
    } else {
      cur += seg;
    }
  }
  if (cur.trim()) pieces.push(cur.trim());
  return pieces;
}

export function chunkText(text, { size = 800, overlap = 120 } = {}) {
  if (!text || typeof text !== 'string') return [];
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const rawBlocks = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (para.length > size) {
      if (buffer.trim()) {
        rawBlocks.push(buffer.trim());
        buffer = '';
      }
      rawBlocks.push(...splitOversizedParagraph(para, size));
      continue;
    }

    const candidate = buffer ? `${buffer}\n\n${para}` : para;
    if (candidate.length > size && buffer.trim()) {
      rawBlocks.push(buffer.trim());
      buffer = para;
    } else {
      buffer = candidate;
    }
  }
  if (buffer.trim()) rawBlocks.push(buffer.trim());

  const chunks = [];
  for (let i = 0; i < rawBlocks.length && chunks.length < MAX_CHUNKS; i++) {
    const body = rawBlocks[i];
    if (i === 0 || overlap <= 0) {
      chunks.push(body);
    } else {
      const prev = rawBlocks[i - 1];
      const prefix = prev.slice(-overlap);
      chunks.push(`${prefix}\n${body}`.slice(0, size + overlap));
    }
  }

  return chunks.filter((c) => c.trim().length > 0);
}
