import { execFile, spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'ocr-worker.ps1');

export const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.gif', '.tif', '.tiff']);

export function isImage(filePath) {
  return IMAGE_EXTS.has(path.extname(filePath).toLowerCase());
}

export function normalizeOcrText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/(?<=[\u3000-\u303f\u3400-\u9fff\uff00-\uffef])[ \t]+(?=[\u3000-\u303f\u3400-\u9fff\uff00-\uffef])/g, '')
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
  constructor() {
    this.engine = 'windows';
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
        child = spawn(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Sta', '-File', WORKER_SCRIPT],
          { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
        );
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
          if (msg.ready) {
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

async function createTesseractOcr() {
  try {
    await execFileAsync('tesseract', ['--version'], { timeout: 5000 });
  } catch {
    return {
      engine: 'unsupported',
      reason: 'tesseract binary not found in PATH',
      async recognize() { return null; },
      async close() {},
    };
  }

  return {
    engine: 'tesseract',
    reason: null,
    async recognize(imagePath) {
      const resolved = path.resolve(imagePath);
      try {
        const { stdout } = await execFileAsync(
          'tesseract',
          [resolved, 'stdout', '-l', 'chi_sim+eng'],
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

export async function createOcr() {
  if (process.platform === 'win32') {
    const client = new WindowsOcrClient();
    return client;
  }
  return createTesseractOcr();
}
