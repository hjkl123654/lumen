import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClipboardWatcher } from './capture/clipboard.js';
import { createOcr } from './capture/ocr.js';
import {
  detectScreenshotFolders,
  ensureHome,
  loadConfig,
  normalizePath,
  samePath,
  saveConfig,
} from './config.js';
import { createEmbedder } from './embedder.js';
import { Indexer } from './indexer.js';
import { loadPlugins } from './plugins.js';
import { createServer, openPathInOs } from './server.js';
import { Store } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

export function getPackageVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  return pkg.version;
}

export function getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir) {
  const list = [notesDir, clipsDir, clipboardDir, pluginsDataDir, ...(config.folders || [])].filter(Boolean);
  const deduped = [];
  for (const dir of list) {
    if (!deduped.some((existing) => samePath(existing, dir))) {
      deduped.push(normalizePath(dir));
    }
  }
  return deduped;
}

export function getScreenshotFolders(config) {
  if (!config.capture?.screenshots?.enabled) return [];
  return config.capture.screenshots.folders || [];
}

export async function startLumenServer({
  port,
  customHome,
  openBrowser = false,
  autoIndex = true,
  watch = true,
} = {}) {
  const version = getPackageVersion();
  const { home, notesDir, clipsDir, modelsDir, clipboardDir, pluginsDir, pluginsDataDir, dbPath } = ensureHome(customHome);
  const config = loadConfig(customHome);
  const listenPort = port !== undefined ? Number(port) : config.port;
  if (!Number.isInteger(listenPort) || listenPort < 0 || listenPort > 65535) {
    throw new Error(`Invalid port: ${port}`);
  }

  const store = new Store(dbPath);
  const embedderRef = {
    current: await createEmbedder({
      model: config.model,
      cacheDir: modelsDir,
      hfEndpoint: config.hfEndpoint,
      allowDownload: false,
    }),
  };

  let ocr = await createOcr({ lang: config.capture.screenshots.ocrLang });
  const ocrRef = { current: ocr };
  const pluginState = await loadPlugins(pluginsDir);

  const indexer = new Indexer({
    store,
    getEmbedder: () => embedderRef.current,
    getFolders: () => getAllFolders(config, notesDir, clipboardDir, pluginsDataDir, clipsDir),
    getScreenshotFolders: () => getScreenshotFolders(config),
    ocr,
    customExtractors: pluginState.extractorsByExt,
  });

  const clipboardWatcher = new ClipboardWatcher({ dir: clipboardDir });
  clipboardWatcher.on('capture', async (filePath) => {
    try {
      await indexer.indexFile(filePath);
      await indexer.embedPending();
    } catch (err) {
      console.warn('[lumen] Clipboard index error:', err?.message || err);
    }
  });

  if (config.capture.clipboard.enabled) {
    await clipboardWatcher.start();
  }

  const applyCapture = async (changes = {}) => {
    if (typeof changes.screenshotFolder === 'string' && changes.screenshotFolder.trim()) {
      const resolved = normalizePath(changes.screenshotFolder);
      if (!config.capture.screenshots.folders.some((f) => samePath(f, resolved))) {
        config.capture.screenshots.folders.push(resolved);
      }
    }

    if (typeof changes.screenshots === 'boolean') {
      config.capture.screenshots.enabled = changes.screenshots;
      if (changes.screenshots && config.capture.screenshots.folders.length === 0) {
        config.capture.screenshots.folders = detectScreenshotFolders();
      }
    }

    if (typeof changes.ocrLang === 'string' && changes.ocrLang.trim()) {
      const nextLang = changes.ocrLang.trim();
      if (nextLang !== config.capture.screenshots.ocrLang) {
        config.capture.screenshots.ocrLang = nextLang;
        await ocr.close();
        ocr = await createOcr({ lang: nextLang });
        ocrRef.current = ocr;
        indexer.ocr = ocr;
      }
    }

    if (typeof changes.clipboard === 'boolean') {
      config.capture.clipboard.enabled = changes.clipboard;
      if (changes.clipboard) {
        await clipboardWatcher.start();
      } else {
        clipboardWatcher.stop();
      }
    }

    saveConfig(config, customHome);
    if (watch) indexer.startWatching();
    if (autoIndex) {
      indexer.indexAll().catch((err) => {
        console.error('[lumen] Reindex error:', err?.message || err);
      });
    }
  };

  const reloadEmbedder = async ({ allowDownload }) =>
    createEmbedder({
      model: config.model,
      cacheDir: modelsDir,
      hfEndpoint: config.hfEndpoint,
      allowDownload,
    });

  const server = createServer({
    store,
    indexer,
    embedderRef,
    config,
    saveConfig: (c) => saveConfig(c, customHome),
    notesDir,
    clipsDir,
    clipboardDir,
    pluginsDataDir,
    pluginState,
    webDir: path.join(ROOT_DIR, 'web'),
    brandDir: path.join(ROOT_DIR, 'brand'),
    reloadEmbedder,
    ocrRef,
    clipboardWatcher,
    applyCapture,
    version,
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(listenPort, '127.0.0.1', resolve);
  });

  const actualPort = server.address().port;
  const url = `http://127.0.0.1:${actualPort}`;

  if (watch) indexer.startWatching();
  if (autoIndex) {
    indexer.indexAll().catch((err) => {
      console.error('[lumen] Initial index error:', err?.message || err);
    });
  }

  if (openBrowser) {
    try {
      openPathInOs(url);
    } catch {
      // ignore open failure in headless environments
    }
  }

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    clipboardWatcher.stop();
    indexer.stopWatching();
    await ocr.close();
    await new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(() => resolve());
    });
    store.close();
  }

  return {
    server,
    port: actualPort,
    url,
    home,
    version,
    config,
    embedderRef,
    store,
    indexer,
    ocr,
    clipboardWatcher,
    pluginState,
    close,
  };
}
