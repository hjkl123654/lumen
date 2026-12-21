import fs from 'node:fs/promises';
import path from 'node:path';

const MAX_ITEMS_PER_FEED = 25;

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripTags(html) {
  return decodeXmlEntities(String(html || ''))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickTag(block, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function safeHttpLink(raw) {
  const cleaned = decodeXmlEntities(raw).trim();
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return '';
}

function slugify(str) {
  return String(str || 'feed-item')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'feed-item';
}

export function parseFeedXml(xml) {
  const raw = String(xml || '');
  const items = [];

  // RSS 2.0 <item>
  const rssRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = rssRe.exec(raw)) !== null && items.length < MAX_ITEMS_PER_FEED) {
    const block = match[1];
    const title = stripTags(pickTag(block, 'title')) || 'Untitled Entry';
    const link = safeHttpLink(pickTag(block, 'link'));
    const summary = stripTags(pickTag(block, 'description') || pickTag(block, 'content:encoded'));
    const date = stripTags(pickTag(block, 'pubDate'));
    items.push({ title, link, summary: summary.slice(0, 1200), date });
  }

  if (items.length > 0) return items;

  // Atom <entry>
  const atomRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  while ((match = atomRe.exec(raw)) !== null && items.length < MAX_ITEMS_PER_FEED) {
    const block = match[1];
    const title = stripTags(pickTag(block, 'title')) || 'Untitled Entry';
    const linkAttr = block.match(/<link\b[^>]*\bhref="([^"]+)"[^>]*>/i);
    const link = safeHttpLink(linkAttr ? linkAttr[1] : pickTag(block, 'link'));
    const summary = stripTags(pickTag(block, 'summary') || pickTag(block, 'content'));
    const date = stripTags(pickTag(block, 'updated') || pickTag(block, 'published'));
    items.push({ title, link, summary: summary.slice(0, 1200), date });
  }

  return items;
}

function formatEntryMarkdown(item) {
  const lines = [`# ${item.title}`, ''];
  if (item.link) lines.push(`- **Source**: [${item.link}](${item.link})`);
  if (item.date) lines.push(`- **Published**: ${item.date}`);
  lines.push('- **Tags**: #rss #reading');
  if (item.summary) {
    lines.push('', item.summary);
  }
  return lines.join('\n');
}

/**
 * Lumen example sync plugin for RSS 2.0 & Atom feeds.
 * Copy into ~/.lumen/plugins/, set LUMEN_RSS_FILES or LUMEN_RSS_URLS (comma-separated),
 * and run: lumen plugins sync
 */
export default {
  name: 'rss-feed',
  async sync({ writeNote }) {
    const localFiles = String(process.env.LUMEN_RSS_FILES || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const feedUrls = String(process.env.LUMEN_RSS_URLS || '')
      .split(',')
      .map((s) => s.trim())
      .filter((u) => /^https?:\/\//i.test(u));

    const sources = [];
    for (const file of localFiles) {
      const xml = await fs.readFile(path.resolve(file), 'utf8');
      sources.push({ label: path.basename(file, path.extname(file)), xml });
    }
    for (const url of feedUrls) {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const xml = await res.text();
      sources.push({ label: new URL(url).hostname, xml });
    }

    for (const src of sources) {
      const items = parseFeedXml(src.xml);
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const slug = `${slugify(src.label)}-${i + 1}-${slugify(item.title)}`;
        await writeNote(slug, item.title, formatEntryMarkdown(item));
      }
    }
  },
};
