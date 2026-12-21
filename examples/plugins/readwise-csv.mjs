import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * RFC-4180 quote-aware CSV parser (zero dependencies).
 */
export function parseCsv(raw) {
  const text = String(raw || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim())) rows.push(row);
  }

  return rows;
}

function findColumn(headers, candidates) {
  const lower = headers.map((h) => String(h || '').trim().toLowerCase());
  for (const name of candidates) {
    const idx = lower.indexOf(name);
    if (idx !== -1) return idx;
  }
  return -1;
}

function slugify(str) {
  return String(str || 'highlights')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'highlights';
}

/**
 * Lumen example sync plugin for Readwise / Kindle / Notion CSV highlight exports.
 * Copy into ~/.lumen/plugins/, set LUMEN_CSV_FILE=/path/to/highlights.csv,
 * and run: lumen plugins sync
 */
export default {
  name: 'readwise-csv',
  async sync({ writeNote }) {
    const csvFile = process.env.LUMEN_CSV_FILE;
    if (!csvFile) return;

    const raw = await fs.readFile(path.resolve(csvFile), 'utf8');
    const rows = parseCsv(raw);
    if (rows.length < 2) return;

    const headers = rows[0];
    const textCol = findColumn(headers, ['highlight', 'quote', 'text', 'content']);
    if (textCol === -1) return;

    const titleCol = findColumn(headers, ['book title', 'title', 'document', 'source']);
    const authorCol = findColumn(headers, ['author', 'book author']);
    const noteCol = findColumn(headers, ['note', 'notes', 'comment']);
    const tagsCol = findColumn(headers, ['tags', 'tag']);

    const groups = new Map();
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const highlight = String(r[textCol] || '').trim();
      if (!highlight) continue;
      const title = (titleCol !== -1 ? String(r[titleCol] || '').trim() : '') || 'Highlights';
      const author = authorCol !== -1 ? String(r[authorCol] || '').trim() : '';
      const note = noteCol !== -1 ? String(r[noteCol] || '').trim() : '';
      const tagsRaw = tagsCol !== -1 ? String(r[tagsCol] || '').trim() : '';

      if (!groups.has(title)) {
        groups.set(title, { title, author, items: [], tags: new Set(['highlight', 'reading']) });
      }
      const g = groups.get(title);
      if (author && !g.author) g.author = author;
      if (tagsRaw) {
        for (const t of tagsRaw.split(/[,，\s]+/)) {
          const clean = t.trim().replace(/^#+/, '').toLowerCase();
          if (clean) g.tags.add(clean);
        }
      }
      g.items.push({ highlight, note });
    }

    for (const g of groups.values()) {
      const lines = [`# ${g.title}`, ''];
      if (g.author) lines.push(`- **Author**: ${g.author}`);
      lines.push(`- **Tags**: ${[...g.tags].map((t) => `#${t}`).join(' ')}`, '');
      for (const item of g.items) {
        for (const line of item.highlight.split(/\r?\n/)) {
          lines.push(line.trim() ? `> ${line}` : '>');
        }
        if (item.note) {
          lines.push('', `Note: ${item.note}`);
        }
        lines.push('');
      }
      await writeNote(slugify(g.title), g.title, lines.join('\n').trim());
    }
  },
};
