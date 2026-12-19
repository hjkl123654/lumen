import EventEmitter from 'node:events';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { isImage } from './capture/ocr.js';
import { chunkText } from './chunk.js';
import { extractFile, isIgnoredDir, isSupported } from './extract.js';

function yieldLoop() {
  return new Promise((resolve) => setImmediate(resolve));
}

export class Indexer extends EventEmitter {
  constructor({ store, getEmbedder, getFolders, getScreenshotFolders = () => [], ocr = null, customExtractors = null }) {
    super();
    this.store = store;
    this.getEmbedder = getEmbedder;
    this.getFolders = getFolders;
    this.getScreenshotFolders = getScreenshotFolders;
    this.ocr = ocr;
    this.customExtractors = customExtractors;
    this.watchers = new Map();
    this.debounceTimers = new Map();
    this._rerun = false;
    this._activePromise = null;
    this.status = {
      running: false,
      phase: 'idle',
      filesSeen: 0,
      filesIndexed: 0,
      imagesOcred: 0,
      chunksPending: 0,
      lastError: null,
    };
  }

  _emitProgress() {
    this.emit('progress', { ...this.status });
  }

  async _recognizeImage(filePath) {
    if (!this.ocr) return null;
    if (typeof this.ocr === 'function') {
      return this.ocr(filePath);
    }
    if (typeof this.ocr.recognize === 'function') {
      return this.ocr.recognize(filePath);
    }
    return null;
  }

  async _walkDir(dir, matchFn, onFile) {
    let dirHandle;
    try {
      dirHandle = await fsp.opendir(dir);
    } catch {
      return;
    }

    for await (const dirent of dirHandle) {
      const fullPath = path.join(dir, dirent.name);
      if (dirent.isDirectory()) {
        if (!isIgnoredDir(dirent.name)) {
          await this._walkDir(fullPath, matchFn, onFile);
        }
      } else if (dirent.isFile() && matchFn(fullPath)) {
        await onFile(fullPath);
      }
    }
  }

  async _processFile(filePath, seenPaths) {
    const resolved = path.resolve(filePath);
    if (seenPaths) seenPaths.add(process.platform === 'win32' ? resolved.toLowerCase() : resolved);

    this.status.filesSeen++;
    let stat;
    try {
      stat = await fsp.stat(resolved);
    } catch {
      this.store.removeDocument(resolved);
      return;
    }
    if (!stat.isFile()) return;

    const mtime = Math.trunc(stat.mtimeMs);
    const size = stat.size;
    const existing = this.store.getDoc(resolved);
    if (existing && existing.mtime === mtime && existing.size === size) {
      return;
    }

    const extracted = await extractFile(resolved, { customExtractors: this.customExtractors });
    if (!extracted) {
      if (existing) this.store.removeDocument(resolved);
      return;
    }

    const chunks = chunkText(extracted.text);
    if (chunks.length === 0) {
      if (existing) this.store.removeDocument(resolved);
      return;
    }

    this.store.upsertDocument(
      {
        path: resolved,
        title: extracted.title,
        ext: path.extname(resolved).toLowerCase(),
        size,
        mtime,
      },
      chunks
    );
    this.status.filesIndexed++;
  }

  async _processImage(filePath, seenPaths) {
    const resolved = path.resolve(filePath);
    if (seenPaths) seenPaths.add(process.platform === 'win32' ? resolved.toLowerCase() : resolved);

    this.status.filesSeen++;
    if (!this.ocr) return;

    let stat;
    try {
      stat = await fsp.stat(resolved);
    } catch {
      this.store.removeDocument(resolved);
      return;
    }
    if (!stat.isFile()) return;

    const mtime = Math.trunc(stat.mtimeMs);
    const size = stat.size;
    const existing = this.store.getDoc(resolved);
    if (existing && existing.mtime === mtime && existing.size === size) {
      return;
    }

    let text = null;
    try {
      text = await this._recognizeImage(resolved);
    } catch {
      text = null;
    }

    const trimmed = typeof text === 'string' ? text.trim() : '';
    const chunks = trimmed.length >= 2 ? chunkText(trimmed) : [];

    // Store empty chunks on empty/failed OCR so unchanged images are not re-OCR'd every scan
    this.store.upsertDocument(
      {
        path: resolved,
        title: path.basename(resolved),
        ext: path.extname(resolved).toLowerCase(),
        size,
        mtime,
      },
      chunks
    );
    this.status.imagesOcred++;
    this.status.filesIndexed++;
  }

  async indexAll() {
    if (this.status.running && this._activePromise) {
      this._rerun = true;
      return this._activePromise;
    }

    this._activePromise = (async () => {
      do {
        this._rerun = false;
        this.status = {
          running: true,
          phase: 'scanning',
          filesSeen: 0,
          filesIndexed: 0,
          imagesOcred: 0,
          chunksPending: 0,
          lastError: null,
        };
        this._emitProgress();

        try {
          const folders = this.getFolders().map((f) => path.resolve(f));
          const screenshotFolders = (this.getScreenshotFolders?.() || []).map((f) => path.resolve(f));
          const seenPaths = new Set();

          for (const folder of folders) {
            await this._walkDir(folder, (p) => isSupported(p, this.customExtractors), async (filePath) => {
              await this._processFile(filePath, seenPaths);
              this._emitProgress();
              await yieldLoop();
            });
          }

          for (const folder of screenshotFolders) {
            await this._walkDir(folder, isImage, async (filePath) => {
              await this._processImage(filePath, seenPaths);
              this._emitProgress();
              await yieldLoop();
            });
          }

          // Prune deleted files or files outside active folders (including disabled screenshot folders)
          const isWin = process.platform === 'win32';
          for (const indexedPath of this.store.listAllPaths()) {
            const key = isWin ? indexedPath.toLowerCase() : indexedPath;
            if (!seenPaths.has(key)) {
              this.store.removeDocument(indexedPath);
            }
          }

          await this.embedPending();
        } catch (err) {
          this.status.lastError = err?.message || String(err);
        } finally {
          const st = this.store.stats();
          this.status.running = false;
          this.status.phase = 'idle';
          this.status.chunksPending = Math.max(0, st.chunks - st.embedded);
          this._emitProgress();
        }
      } while (this._rerun);
    })();

    return this._activePromise;
  }

  async indexFile(filePath) {
    const resolved = path.resolve(filePath);
    const img = isImage(resolved);
    if (!img && !isSupported(resolved, this.customExtractors)) return;

    try {
      await fsp.access(resolved);
    } catch {
      this.store.removeDocument(resolved);
      return;
    }

    if (img) {
      await this._processImage(resolved, null);
    } else {
      await this._processFile(resolved, null);
    }
  }

  async embedPending() {
    const embedder = this.getEmbedder?.();
    const st = this.store.stats();
    this.status.chunksPending = Math.max(0, st.chunks - st.embedded);

    if (!embedder || embedder.state !== 'ready' || typeof embedder.embed !== 'function') {
      this._emitProgress();
      return;
    }

    this.store.ensureModel(embedder.model);
    const updatedStats = this.store.stats();
    this.status.chunksPending = Math.max(0, updatedStats.chunks - updatedStats.embedded);
    if (this.status.chunksPending === 0) {
      this._emitProgress();
      return;
    }

    this.status.phase = 'embedding';
    this._emitProgress();

    while (true) {
      const batch = this.store.chunksMissingEmbedding(64);
      if (batch.length === 0) break;

      const vectors = await embedder.embed(
        batch.map((b) => b.text),
        'passage'
      );

      for (let i = 0; i < batch.length; i++) {
        if (vectors[i]) {
          this.store.setEmbedding(batch[i].id, vectors[i]);
        }
      }

      const cur = this.store.stats();
      this.status.chunksPending = Math.max(0, cur.chunks - cur.embedded);
      this._emitProgress();
      await yieldLoop();
    }

    if (!this.status.running) {
      this.status.phase = 'idle';
      this._emitProgress();
    }
  }

  _hasIgnoredSegment(relPath) {
    const parts = relPath.split(path.sep).filter(Boolean);
    for (let i = 0; i < parts.length - 1; i++) {
      if (isIgnoredDir(parts[i])) return true;
    }
    return false;
  }

  _watchFolder(dir, matchFn, keyPrefix) {
    try {
      const watcher = fs.watch(dir, { recursive: true }, (_eventType, filename) => {
        if (!filename) return;
        const rel = String(filename);
        if (this._hasIgnoredSegment(rel)) return;
        const full = path.resolve(dir, rel);
        if (!matchFn(full)) return;

        const key = process.platform === 'win32' ? full.toLowerCase() : full;
        if (this.debounceTimers.has(key)) {
          clearTimeout(this.debounceTimers.get(key));
        }
        const timer = setTimeout(async () => {
          this.debounceTimers.delete(key);
          try {
            await this.indexFile(full);
            await this.embedPending();
          } catch (err) {
            console.warn('[lumen] Watch update failed:', err?.message || err);
          }
        }, 800);
        this.debounceTimers.set(key, timer);
      });

      watcher.on('error', (err) => {
        console.warn('[lumen] Watcher error on', dir, err?.message || err);
      });
      this.watchers.set(`${keyPrefix}:${dir}`, watcher);
    } catch (err) {
      console.warn('[lumen] Could not watch', dir, err?.message || err);
    }
  }

  startWatching() {
    this.stopWatching();
    const folders = this.getFolders().map((f) => path.resolve(f));
    const screenshotFolders = (this.getScreenshotFolders?.() || []).map((f) => path.resolve(f));

    for (const dir of folders) {
      this._watchFolder(dir, (p) => isSupported(p, this.customExtractors), 'docs');
    }
    for (const dir of screenshotFolders) {
      this._watchFolder(dir, isImage, 'shots');
    }
  }

  stopWatching() {
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
    for (const watcher of this.watchers.values()) {
      try {
        watcher.close();
      } catch {
        // ignore close errors
      }
    }
    this.watchers.clear();
  }
}
