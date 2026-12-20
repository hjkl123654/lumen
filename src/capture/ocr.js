import { execFile, spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'ocr-worker.ps1');
const MACOS_WORKER_SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'ocr-worker.swift');

export const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.gif', '.tif', '.tiff']);

export const OCR_TESSERACT_MAP = {
  auto: 'chi_sim+eng',
  en: 'eng',
  'zh-cn': 'chi_sim+eng',
  'zh-hans': 'chi_sim+eng',
  zh: 'chi_sim+eng',
  'zh-tw': 'chi_tra+eng',
  'zh-hant': 'chi_tra+eng',
  ja: 'jpn+eng',
  ko: 'kor+eng',
  de: 'deu+eng',
  fr: 'fra+eng',
  es: 'spa+eng',
  ru: 'rus+eng',
  ar: 'ara+eng',
};

export function mapBcp47ToTesseract(lang = 'auto') {
  const raw = String(lang || 'auto').trim().toLowerCase().replace(/_/g, '-');
  if (!raw || raw === 'auto') return OCR_TESSERACT_MAP.auto;
  if (OCR_TESSERACT_MAP[raw]) return OCR_TESSERACT_MAP[raw];
  if (raw.startsWith('zh-hant') || raw === 'zh-tw' || raw === 'zh-hk' || raw === 'zh-mo') {
    return OCR_TESSERACT_MAP['zh-tw'];
  }
  if (raw.startsWith('zh-hans') || raw === 'zh-cn' || raw === 'zh-sg' || raw === 'zh-my') {
    return OCR_TESSERACT_MAP['zh-cn'];
  }
  const primary = raw.split('-')[0];
  if (OCR_TESSERACT_MAP[primary]) return OCR_TESSERACT_MAP[primary];
  return 'eng';
}

export function isImage(filePath) {
  return IMAGE_EXTS.has(path.extname(filePath).toLowerCase());
}

export function normalizeOcrText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/(?<=[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef])[ \t]+(?=[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef])/g, '')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeMsg(line) {
  const raw = Buffer.from(line.trim(), 'base64').toString('utf8');
  return JSON.parse(raw);
}

function encodeMsg(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
}

class WindowsOcrClient {
  constructor(lang = 'auto') {
    this.engine = 'windows';
    this.lang = String(lang || 'auto').trim() || 'auto';
    this.activeLang = null;
    this.availableLanguages = [];
    this.reason = null;
    this.child = null;
    this.rl = null;
    this.readyPromise = null;
    this.idleTimer = null;
    this.nextId = 1;
    this.pending = new Map();
    this.queue = Promise.resolve();
    this.closed = false;
  }

  _resetIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this._killChild();
    }, 60000);
    this.idleTimer.unref();
  }

  _killChild() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.rl) {
      try { this.rl.close(); } catch { /* ignore */ }
      this.rl = null;
    }
    if (this.child) {
      try { this.child.kill(); } catch { /* ignore */ }
      this.child = null;
    }
    this.readyPromise = null;
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.resolve(null);
    }
    this.pending.clear();
  }

  _ensureWorker() {
    if (this.closed || this.engine === 'unsupported') {
      return Promise.resolve(false);
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve) => {
      let settled = false;
      const finish = (ok, errMsg) => {
        if (settled) return;
        settled = true;
        if (!ok) {
          this.engine = 'unsupported';
          this.reason = errMsg || 'OCR worker failed to initialize';
          this._killChild();
        }
        resolve(ok);
      };

      let child;
      try {
        const psArgs = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Sta', '-File', WORKER_SCRIPT];
        if (this.lang && this.lang !== 'auto') {
          psArgs.push('-Lang', this.lang);
        }
        child = spawn('powershell.exe', psArgs, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      } catch (err) {
        finish(false, err?.message || String(err));
        return;
      }

      this.child = child;
      const startupTimer = setTimeout(() => {
        finish(false, 'OCR worker startup timeout');
      }, 20000);
      startupTimer.unref();

      const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
      this.rl = rl;

      rl.on('line', (line) => {
        if (!line.trim()) return;
        let msg;
        try {
          msg = decodeMsg(line);
        } catch {
          return;
        }

        if (!settled && Object.prototype.hasOwnProperty.call(msg, 'ready')) {
          clearTimeout(startupTimer);
          if (Array.isArray(msg.available)) {
            this.availableLanguages = msg.available;
          }
          if (msg.ready) {
            this.activeLang = msg.lang || null;
            finish(true);
          } else {
            finish(false, msg.error || 'No OCR engine available');
          }
          return;
        }

        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          clearTimeout(entry.timer);
          entry.resolve(msg.ok ? normalizeOcrText(msg.text || '') : null);
        }
      });

      child.on('error', (err) => {
        clearTimeout(startupTimer);
        finish(false, err?.message || String(err));
      });

      child.on('exit', () => {
        clearTimeout(startupTimer);
        if (!settled) {
          finish(false, 'OCR worker exited unexpectedly');
        } else {
          this.child = null;
          this.rl = null;
          this.readyPromise = null;
          for (const entry of this.pending.values()) {
            clearTimeout(entry.timer);
            entry.resolve(null);
          }
          this.pending.clear();
        }
      });
    });

    return this.readyPromise;
  }

  recognize(imagePath) {
    const task = async () => {
      if (this.closed || this.engine === 'unsupported') return null;
      const ok = await this._ensureWorker();
      if (!ok || !this.child || !this.child.stdin.writable) return null;

      this._resetIdleTimer();
      const id = this.nextId++;
      const resolved = path.resolve(imagePath);

      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          this._killChild();
          resolve(null);
        }, 30000);
        timer.unref();

        this.pending.set(id, { resolve, timer });
        try {
          this.child.stdin.write(encodeMsg({ id, path: resolved }) + '\n');
        } catch {
          clearTimeout(timer);
          this.pending.delete(id);
          resolve(null);
        }
      });
    };

    const next = this.queue.then(task, task);
    this.queue = next.catch(() => null);
    return next;
  }

  async close() {
    this.closed = true;
    this._killChild();
  }
}

async function createTesseractOcr(lang = 'auto') {
  try {
    await execFileAsync('tesseract', ['--version'], { timeout: 5000 });
  } catch {
    return {
      engine: 'unsupported',
      lang,
      activeLang: null,
      availableLanguages: [],
      reason: 'tesseract binary not found in PATH',
      async recognize() { return null; },
      async close() {},
    };
  }

  const tessLang = mapBcp47ToTesseract(lang);
  return {
    engine: 'tesseract',
    lang,
    activeLang: tessLang,
    availableLanguages: [],
    reason: null,
    async recognize(imagePath) {
      const resolved = path.resolve(imagePath);
      try {
        const { stdout } = await execFileAsync(
          'tesseract',
          [resolved, 'stdout', '-l', tessLang],
          { timeout: 30000, maxBuffer: 4 * 1024 * 1024 }
        );
        return normalizeOcrText(stdout);
      } catch {
        try {
          const { stdout } = await execFileAsync(
            'tesseract',
            [resolved, 'stdout', '-l', 'eng'],
            { timeout: 30000, maxBuffer: 4 * 1024 * 1024 }
          );
          return normalizeOcrText(stdout);
        } catch {
          return null;
        }
      }
    },
    async close() {},
  };
}

class MacOsVisionOcrClient {
  constructor(lang = 'auto') {
    this.engine = 'vision';
    this.lang = String(lang || 'auto').trim() || 'auto';
    this.activeLang = null;
    this.availableLanguages = [];
    this.reason = null;
    this.child = null;
    this.rl = null;
    this.readyPromise = null;
    this.idleTimer = null;
    this.nextId = 1;
    this.pending = new Map();
    this.queue = Promise.resolve();
    this.closed = false;
    this.fallback = null;
  }

  _resetIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this._killChild();
    }, 60000);
    this.idleTimer.unref();
  }

  _killChild() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.rl) {
      try { this.rl.close(); } catch { /* ignore */ }
      this.rl = null;
    }
    if (this.child) {
      try { this.child.kill(); } catch { /* ignore */ }
      this.child = null;
    }
    this.readyPromise = null;
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.resolve(null);
    }
    this.pending.clear();
  }

  _ensureWorker() {
    if (this.closed || this.engine !== 'vision') {
      return Promise.resolve(false);
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve) => {
      let settled = false;
      const finish = (ok, errMsg) => {
        if (settled) return;
        settled = true;
        if (!ok) {
          this.reason = errMsg || 'Vision OCR worker failed to initialize';
          this._killChild();
        }
        resolve(ok);
      };

      let child;
      try {
        const args = [MACOS_WORKER_SCRIPT];
        if (this.lang && this.lang !== 'auto') {
          args.push('--lang', this.lang);
        }
        child = spawn('swift', args, { stdio: ['pipe', 'pipe', 'pipe'] });
      } catch (err) {
        finish(false, err?.message || String(err));
        return;
      }

      this.child = child;
      const startupTimer = setTimeout(() => {
        finish(false, 'Vision OCR worker startup timeout');
      }, 25000);
      startupTimer.unref();

      const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
      this.rl = rl;

      rl.on('line', (line) => {
        if (!line.trim()) return;
        let msg;
        try {
          msg = decodeMsg(line);
        } catch {
          return;
        }

        if (!settled && Object.prototype.hasOwnProperty.call(msg, 'ready')) {
          clearTimeout(startupTimer);
          if (Array.isArray(msg.available)) {
            this.availableLanguages = msg.available;
          }
          if (msg.ready) {
            this.activeLang = msg.lang || null;
            finish(true);
          } else {
            finish(false, msg.error || 'Vision OCR unavailable');
          }
          return;
        }

        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          clearTimeout(entry.timer);
          entry.resolve(msg.ok ? normalizeOcrText(msg.text || '') : null);
        }
      });

      child.on('error', (err) => {
        clearTimeout(startupTimer);
        finish(false, err?.message || String(err));
      });

      child.on('exit', () => {
        clearTimeout(startupTimer);
        if (!settled) {
          finish(false, 'Vision OCR worker exited unexpectedly');
        } else {
          this.child = null;
          this.rl = null;
          this.readyPromise = null;
          for (const entry of this.pending.values()) {
            clearTimeout(entry.timer);
            entry.resolve(null);
          }
          this.pending.clear();
        }
      });
    });

    return this.readyPromise;
  }

  recognize(imagePath) {
    const task = async () => {
      if (this.closed) return null;
      if (this.fallback) return this.fallback.recognize(imagePath);

      const ok = await this._ensureWorker();
      if (!ok || !this.child || !this.child.stdin.writable) {
        const tess = await createTesseractOcr(this.lang);
        this.fallback = tess;
        this.engine = tess.engine;
        this.activeLang = tess.activeLang;
        this.reason = this.reason || tess.reason;
        return tess.recognize(imagePath);
      }

      this._resetIdleTimer();
      const id = this.nextId++;
      const resolved = path.resolve(imagePath);

      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          this._killChild();
          resolve(null);
        }, 30000);
        timer.unref();

        this.pending.set(id, { resolve, timer });
        try {
          this.child.stdin.write(encodeMsg({ id, path: resolved }) + '\n');
        } catch {
          clearTimeout(timer);
          this.pending.delete(id);
          resolve(null);
        }
      });
    };

    const next = this.queue.then(task, task);
    this.queue = next.catch(() => null);
    return next;
  }

  async close() {
    this.closed = true;
    this._killChild();
    if (this.fallback) {
      await this.fallback.close();
    }
  }
}

export async function createOcr({ lang = 'auto' } = {}) {
  if (process.platform === 'win32') {
    return new WindowsOcrClient(lang);
  }
  if (process.platform === 'darwin') {
    try {
      await execFileAsync('swift', ['--version'], { timeout: 3000 });
      return new MacOsVisionOcrClient(lang);
    } catch {
      return createTesseractOcr(lang);
    }
  }
  return createTesseractOcr(lang);
}
