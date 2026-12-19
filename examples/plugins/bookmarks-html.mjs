import fs from 'node:fs/promises';

function decodeEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

/**
 * Lumen example sync plugin for Netscape HTML bookmark exports (Chrome / Edge / Firefox).
 * Copy this file into ~/.lumen/plugins/, set LUMEN_BOOKMARKS_FILE=/path/to/bookmarks.html,
 * and run: lumen plugins sync
 */
export default {
  name: 'bookmarks-html',
  async sync({ writeNote }) {
    const filePath = process.env.LUMEN_BOOKMARKS_FILE;
    if (!filePath) return;

    const html = await fs.readFile(filePath, 'utf8');
    const re = /<A\b[^>]*\bHREF="([^"]+)"[^>]*>([\s\S]*?)<\/A>/gi;
    const items = [];
    let match;

    while ((match = re.exec(html)) !== null) {
      const href = decodeEntities(match[1]).trim();
      if (!/^https?:\/\//i.test(href)) continue;
      const label = decodeEntities(match[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() || href;
      items.push(`- [${label}](${href})`);
    }

    if (items.length === 0) return;

    await writeNote('browser-bookmarks', 'Browser Bookmarks', items.join('\n'));
  },
};
