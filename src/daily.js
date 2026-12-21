import fs from 'node:fs/promises';
import path from 'node:path';

export function formatDateKey(date = new Date()) {
  if (typeof date === 'string') {
    const trimmed = date.trim();
    const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) {
      throw new Error('Date must be in YYYY-MM-DD format');
    }
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const probe = new Date(y, mo - 1, d);
    if (probe.getFullYear() !== y || probe.getMonth() !== mo - 1 || probe.getDate() !== d) {
      throw new Error(`Invalid calendar date: ${trimmed}`);
    }
    return trimmed;
  }

  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) {
    throw new Error('Invalid date');
  }
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function buildDailyNoteTemplate(dateKey) {
  return [
    `# Daily Note — ${dateKey}`,
    '',
    'Tags: #daily',
    '',
    '## Focus',
    '- [ ] ',
    '',
    '## Notes',
    '',
  ].join('\n');
}

export async function getOrCreateDailyNote({
  notesDir,
  store = null,
  indexer = null,
  date = new Date(),
}) {
  if (!notesDir) {
    throw new Error('notesDir is not configured');
  }

  const dateKey = formatDateKey(date);
  const filePath = path.join(notesDir, `daily-${dateKey}.md`);
  let created = false;

  try {
    await fs.access(filePath);
  } catch {
    await fs.mkdir(notesDir, { recursive: true });
    await fs.writeFile(filePath, buildDailyNoteTemplate(dateKey), 'utf8');
    created = true;
  }

  if (indexer) {
    await indexer.indexFile(filePath);
    if (created) {
      await indexer.embedPending();
    }
  }

  const doc = store?.getDoc ? store.getDoc(filePath) : null;
  return {
    docId: doc?.id || null,
    path: filePath,
    date: dateKey,
    title: doc?.title || `Daily Note — ${dateKey}`,
    created,
    source: 'note',
  };
}
