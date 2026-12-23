import fs from 'node:fs';
import path from 'node:path';
import { createOcr } from './capture/ocr.js';
import { ensureHome, loadConfig } from './config.js';
import { createEmbedder } from './embedder.js';
import { checkLlm } from './llm/provider.js';
import { loadPlugins } from './plugins.js';
import { Store } from './store.js';

function checkNodeVersion(versionStr = process.versions.node) {
  const [maj = 0, min = 0] = String(versionStr).split('.').map(Number);
  const ok = maj > 22 || (maj === 22 && min >= 13);
  return {
    name: 'node',
    status: ok ? 'pass' : 'fail',
    detail: ok ? `v${versionStr} (>= 22.13 required)` : `v${versionStr} is below minimum >= 22.13`,
  };
}

export async function runDoctor({ customHome, rootDir } = {}) {
  const checks = [];
  checks.push(checkNodeVersion());

  // 2. Home directories writable
  let paths;
  try {
    paths = ensureHome(customHome);
    for (const dir of [paths.notesDir, paths.clipsDir, paths.clipboardDir, paths.pluginsDir]) {
      fs.accessSync(dir, fs.constants.R_OK | fs.constants.W_OK);
    }
    checks.push({ name: 'home', status: 'pass', detail: paths.home });
  } catch (err) {
    checks.push({ name: 'home', status: 'fail', detail: err?.message || String(err) });
    return { ok: false, checks };
  }

  const config = loadConfig(customHome);

  // 3. SQLite + FTS5 trigram
  let store = null;
  try {
    store = new Store(paths.dbPath);
    const stats = store.stats();
    checks.push({
      name: 'sqlite',
      status: 'pass',
      detail: `FTS5 trigram OK · ${stats.docs} docs, ${stats.chunks} chunks, ${stats.embedded} vectors, ${stats.tags} tags, ${stats.pinned} pinned, ${stats.links} links`,
    });
  } catch (err) {
    checks.push({ name: 'sqlite', status: 'fail', detail: err?.message || String(err) });
  } finally {
    try { store?.close(); } catch { /* ignore */ }
  }

  // 4. Local semantic embedding model (optional)
  try {
    const emb = await createEmbedder({
      model: config.model,
      cacheDir: paths.modelsDir,
      hfEndpoint: config.hfEndpoint,
      allowDownload: false,
    });
    if (emb.state === 'ready') {
      checks.push({ name: 'semantic', status: 'pass', detail: `ready (${config.model}, dim=${emb.dim})` });
    } else {
      checks.push({ name: 'semantic', status: 'warn', detail: `${emb.state} — ${emb.message}` });
    }
  } catch (err) {
    checks.push({ name: 'semantic', status: 'warn', detail: err?.message || String(err) });
  }

  // 5. Screenshot OCR engine (optional)
  let ocr = null;
  try {
    ocr = await createOcr({ lang: config.capture?.screenshots?.ocrLang || 'auto' });
    const enabled = Boolean(config.capture?.screenshots?.enabled);
    if (ocr.engine === 'unsupported') {
      checks.push({ name: 'ocr', status: 'warn', detail: `unsupported (${ocr.reason || 'no engine'})` });
    } else {
      checks.push({ name: 'ocr', status: 'pass', detail: `${ocr.engine} (capture: ${enabled ? 'on' : 'off'})` });
    }
  } catch (err) {
    checks.push({ name: 'ocr', status: 'warn', detail: err?.message || String(err) });
  } finally {
    try { await ocr?.close(); } catch { /* ignore */ }
  }

  // 6. Local AI LLM (Ollama or OpenAI-compatible, optional)
  try {
    const llm = await checkLlm({
      provider: config.llm.provider,
      baseUrl: config.llm.baseUrl,
      apiKey: process.env.LUMEN_LLM_API_KEY || null,
      timeoutMs: 2000,
    });
    if (llm.state === 'ready') {
      checks.push({
        name: 'llm',
        status: 'pass',
        detail: `${llm.provider} ready at ${llm.baseUrl} (${llm.models.length} models, default: ${llm.defaultModel})`,
      });
    } else {
      checks.push({ name: 'llm', status: 'warn', detail: `${llm.provider} ${llm.state} at ${llm.baseUrl}` });
    }
  } catch (err) {
    checks.push({ name: 'llm', status: 'warn', detail: err?.message || String(err) });
  }

  // 7. Plugins
  try {
    const pluginState = await loadPlugins(paths.pluginsDir);
    if (pluginState.errors.length > 0) {
      checks.push({
        name: 'plugins',
        status: 'warn',
        detail: `${pluginState.plugins.length} loaded, ${pluginState.errors.length} error(s)`,
      });
    } else {
      checks.push({
        name: 'plugins',
        status: 'pass',
        detail: `${pluginState.plugins.length} loaded (${paths.pluginsDir})`,
      });
    }
  } catch (err) {
    checks.push({ name: 'plugins', status: 'warn', detail: err?.message || String(err) });
  }

  // 8. Browser Web Clipper extension manifest
  try {
    const manifestPath = path.join(rootDir || path.resolve('.'), 'extension', 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.manifest_version === 3) {
      checks.push({ name: 'extension', status: 'pass', detail: `MV3 v${manifest.version} ready` });
    } else {
      checks.push({ name: 'extension', status: 'warn', detail: `Unexpected manifest_version: ${manifest.manifest_version}` });
    }
  } catch (err) {
    checks.push({ name: 'extension', status: 'warn', detail: err?.message || String(err) });
  }

  const ok = checks.every((c) => c.status !== 'fail');
  return { ok, checks };
}
