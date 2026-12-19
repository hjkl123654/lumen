import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Lumen example extractor plugin for Obsidian Canvas (.canvas) files.
 * Copy this file into ~/.lumen/plugins/ to enable it.
 */
export default {
  name: 'obsidian-canvas',
  extensions: ['.canvas'],
  async extract(filePath) {
    const raw = await fs.readFile(filePath, 'utf8');
    const data = JSON.parse(raw);
    const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
    const lines = [];

    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      if (typeof node.text === 'string' && node.text.trim()) {
        lines.push(node.text.trim());
      }
      if (typeof node.file === 'string' && node.file.trim()) {
        lines.push(`[Linked file] ${node.file.trim()}`);
      }
    }

    const text = lines.join('\n\n').trim();
    if (!text) return null;

    return {
      title: path.basename(filePath, path.extname(filePath)),
      text,
    };
  },
};
