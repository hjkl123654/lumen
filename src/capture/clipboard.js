import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import EventEmitter from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_SCRIPT = path.resolve(__dirname, '..', '..', 'scripts', 'clipboard-worker.ps1');

const MAX_CLIPBOARD_BYTES = 20 * 1024;
const DEDUP_HISTORY_SIZE = 50;

export function shouldCapture(text) {
  if (typeof text !== 'string') return { ok: false, reason: 'not-string' };
  const trimmed = text.trim();
  if (trimmed.length < 4) return { ok: false, reason: 'too-short' };
  if (Buffer.byteLength(text, 'utf8') > MAX_CLIPBOARD_BYTES) {
    return { ok: false, reason: 'too-large' };
  }

  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(trimmed)) {
    return { ok: false, reason: 'private-key' };
  }
  if (
    /\bAKIA[0-9A-Z]{16}\b/.test(trimmed) ||
    /\bgh[pousr]_[A-Za-z0-9]{36,}\b/.test(trimmed) ||
    /\bsk-[A-Za-z0-9_-]{20,}\b/.test(trimmed) ||
    /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/.test(trimmed)
  ) {
    return { ok: false, reason: 'api-token' };
  }
  if (/\beyJ[\w-]+\.eyJ[\w-]+\.[\w-]+\b/.test(trimmed)) {
    return { ok: false, reason: 'jwt' };
  }

  // Password heuristic: single token without whitespace, 8-128 chars, mixed upper+lower+digit and (symbol or length>=16)
  if (!/\s/.test(trimmed) && trimmed.length >= 8 && trimmed.length <= 128) {
    const hasUpper = /[A-Z]/.test(trimmed);
    const hasLower = /[a-z]/.test(trimmed);
    const hasDigit = /\d/.test(trimmed);
    const hasSymbol = /[^A-Za-z0-9]/.test(trimmed);
    if (hasUpper && hasLower && hasDigit && (hasSymbol || trimmed.length >= 16)) {
      return { ok: false, reason: 'password-like' };
    }
  }

  return { ok: true, reason: null };
}

function formatDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatTime(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export class ClipboardWatcher extends EventEmitter {
  constructor({ dir, intervalMs = 1500, readText = null, now = () => new Date() }) {
    super();
    this.dir = path.resolve(dir);
    this.intervalMs = intervalMs;
    this.readText = readText;
    this.now = now;
    this.state = 'stopped';
    this.captured = 0;
    this.lastError = null;
    this._recentHashes = [];
    this._recentSet = new Set();
    this._timer = null;
    this._child = null;
    this._rl = null;
    this._lastPolledText = null;
  }

  _rememberHash(hash) {
    if (this._recentSet.has(hash)) return false;
    this._recentSet.add(hash);
    this._recentHashes.push(hash);
    if (this._recentHashes.length > DEDUP_HISTORY_SIZE) {
      const oldest = this._recentHashes.shift();
      this._recentSet.delete(oldest);
    }
    return true;
  }

  async handleText(text) {
    const check = shouldCapture(text);
    if (!check.ok) return null;

    const normalized = text.replace(/\r\n?/g, '\n').trim();
    const hash = crypto.createHash('sha1').update(normalized, 'utf8').digest('hex');
    if (!this._rememberHash(hash)) return null;

    const d = this.now();
    const dateStr = formatDate(d);
    const timeStr = formatTime(d);
    const filePath = path.join(this.dir, `${dateStr}.md`);

    await fs.mkdir(this.dir, { recursive: true });
    let exists = false;
    try {
      await fs.access(filePath);
      exists = true;
    } catch {
      exists = false;
    }

    const entry = `\n## ${timeStr}\n\n${normalized}\n`;
    if (!exists) {
      await fs.writeFile(filePath, `# Clipboard — ${dateStr}\n${entry}`, 'utf8');
    } else {
      await fs.appendFile(filePath, entry, 'utf8');
    }

    this.captured++;
    this.emit('capture', filePath);
    return filePath;
  }

  async _pollWith(readerFn) {
    this.state = 'running';
    this._timer = setInterval(async () => {
      try {
        const txt = await readerFn();
        if (typeof txt === 'string' && txt !== this._lastPolledText) {
          this._lastPolledText = txt;
          await this.handleText(txt);
        }
      } catch (err) {
        this.lastError = err?.message || String(err);
      }
    }, this.intervalMs);
    this._timer.unref();
  }

  async start() {
    this.stop();
    this.lastError = null;

    if (typeof this.readText === 'function') {
      await this._pollWith(this.readText);
      return;
    }

    if (process.platform === 'win32') {
      try {
        const child = spawn(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Sta', '-File', WORKER_SCRIPT],
          { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
        );
        this._child = child;
        this.state = 'running';

        const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
        this._rl = rl;

        rl.on('line', async (line) => {
          if (!line.trim()) return;
          try {
            const msg = JSON.parse(Buffer.from(line.trim(), 'base64').toString('utf8'));
            if (typeof msg.text === 'string') {
              await this.handleText(msg.text);
            }
          } catch {
            // ignore malformed lines
          }
        });

        child.stderr.on('data', (chunk) => {
          const text = chunk.toString('utf8').trim();
          if (text) this.lastError = text;
        });

        child.on('error', (err) => {
          this.state = 'error';
          this.lastError = err?.message || String(err);
        });

        child.on('exit', (code) => {
          if (this.state === 'running' && code !== 0) {
            this.state = 'error';
            this.lastError = this.lastError || `Clipboard worker exited with code ${code}`;
          }
        });
      } catch (err) {
        this.state = 'error';
        this.lastError = err?.message || String(err);
      }
      return;
    }

    if (process.platform === 'darwin') {
      try {
        await execFileAsync('pbpaste', [], { timeout: 2000 });
        await this._pollWith(async () => {
          const { stdout } = await execFileAsync('pbpaste', [], { timeout: 2000, maxBuffer: 64 * 1024 });
          return stdout;
        });
      } catch {
        this.state = 'unsupported';
      }
      return;
    }

    // Linux: try wl-paste then xclip
    for (const [cmd, args] of [
      ['wl-paste', ['--no-newline']],
      ['xclip', ['-selection', 'clipboard', '-o']],
    ]) {
      try {
        await execFileAsync(cmd, args, { timeout: 2000 });
        await this._pollWith(async () => {
          const { stdout } = await execFileAsync(cmd, args, { timeout: 2000, maxBuffer: 64 * 1024 });
          return stdout;
        });
        return;
      } catch {
        // try next
      }
    }

    this.state = 'unsupported';
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (this._rl) {
      try { this._rl.close(); } catch { /* ignore */ }
      this._rl = null;
    }
    if (this._child) {
      try { this._child.kill(); } catch { /* ignore */ }
      this._child = null;
    }
    this.state = 'stopped';
  }
}
