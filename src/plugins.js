import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function sanitizeSegment(raw, fallback = 'item') {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

function normalizeExt(ext) {
  const s = String(ext || '').trim().toLowerCase();
  if (!s) return null;
  return s.startsWith('.') ? s : `.${s}`;
}

export async function loadPlugins(pluginsDir) {
  const plugins = [];
  const errors = [];
  const extractorsByExt = new Map();

  if (!pluginsDir) {
    return {
      plugins,
      errors,
      extractorsByExt,
      async runSync() {
        return { written: [], errors: [] };
      },
    };
  }

  let entries;
  try {
    entries = await fs.readdir(pluginsDir, { withFileTypes: true });
  } catch {
    return {
      plugins,
      errors,
      extractorsByExt,
      async runSync() {
        return { written: [], errors: [] };
      },
    };
  }

  const files = entries
    .filter((e) => e.isFile() && (e.name.endsWith('.mjs') || e.name.endsWith('.js')))
    .map((e) => e.name)
    .sort();

  for (const name of files) {
    const filePath = path.join(pluginsDir, name);
    try {
      const mod = await import(pathToFileURL(filePath).href);
      const plugin = mod?.default || mod;

      if (!plugin || typeof plugin.name !== 'string' || !plugin.name.trim()) {
        throw new Error('Plugin must export a non-empty string "name"');
      }

      const hasExtract = typeof plugin.extract === 'function' && Array.isArray(plugin.extensions) && plugin.extensions.length > 0;
      const hasSync = typeof plugin.sync === 'function';

      if (!hasExtract && !hasSync) {
        throw new Error('Plugin must provide either (extensions + extract) or sync');
      }

      const normalizedExts = [];
      if (hasExtract) {
        for (const ext of plugin.extensions) {
          if (typeof ext !== 'string') continue;
          const norm = normalizeExt(ext);
          if (!norm) continue;
          normalizedExts.push(norm);
          extractorsByExt.set(norm, plugin);
        }
      }

      plugins.push({
        name: plugin.name.trim(),
        file: filePath,
        extensions: normalizedExts,
        hasExtract,
        hasSync,
        instance: plugin,
      });
    } catch (err) {
      errors.push({
        file: filePath,
        error: err?.message || String(err),
      });
    }
  }

  async function runSync({ pluginsDataDir }) {
    const written = [];
    const syncErrors = [];
    const baseDir = path.resolve(pluginsDataDir);
    await fs.mkdir(baseDir, { recursive: true });

    for (const entry of plugins) {
      if (!entry.hasSync) continue;
      const safePluginDir = sanitizeSegment(entry.name, 'plugin');
      const targetDir = path.resolve(baseDir, safePluginDir);
      if (targetDir !== baseDir && !targetDir.startsWith(baseDir + path.sep)) {
        syncErrors.push({ plugin: entry.name, error: 'Unsafe plugin directory name' });
        continue;
      }

      const ctx = {
        pluginDir: targetDir,
        async writeNote(slug, title, markdown) {
          const safeSlug = sanitizeSegment(slug, 'note');
          const outPath = path.resolve(targetDir, `${safeSlug}.md`);
          if (!outPath.startsWith(targetDir + path.sep)) {
            throw new Error('Invalid note slug');
          }
          await fs.mkdir(targetDir, { recursive: true });
          const cleanTitle = String(title || safeSlug).trim();
          const body = String(markdown || '').trim();
          const content = body.startsWith('#') ? `${body}\n` : `# ${cleanTitle}\n\n${body}\n`;
          await fs.writeFile(outPath, content, 'utf8');
          written.push(outPath);
          return outPath;
        },
      };

      try {
        await entry.instance.sync(ctx);
      } catch (err) {
        syncErrors.push({ plugin: entry.name, error: err?.message || String(err) });
      }
    }

    return { written, errors: syncErrors };
  }

  return { plugins, errors, extractorsByExt, runSync };
}
