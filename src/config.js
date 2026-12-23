import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_MODEL = 'Xenova/multilingual-e5-small';
export const DEFAULT_PORT = 4242;
export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';
export const DEFAULT_OPENAI_URL = 'http://127.0.0.1:1234';
export const DEFAULT_LLM_MAX_SOURCES = 5;

export function isLoopbackUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function getHome() {
  return path.resolve(process.env.LUMEN_HOME || path.join(os.homedir(), '.lumen'));
}

export function normalizePath(p) {
  return path.resolve(p);
}

export function pathKey(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function samePath(a, b) {
  return pathKey(a) === pathKey(b);
}

function dedupeFolders(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const item of list) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const norm = normalizePath(item);
    if (!out.some((existing) => samePath(existing, norm))) {
      out.push(norm);
    }
  }
  return out;
}

export function detectScreenshotFolders() {
  const candidates = [];
  if (process.platform === 'win32') {
    const profile = process.env.USERPROFILE || os.homedir();
    candidates.push(path.join(profile, 'Pictures', 'Screenshots'));
    if (process.env.OneDrive) {
      candidates.push(path.join(process.env.OneDrive, 'Pictures', 'Screenshots'));
    }
  } else {
    candidates.push(path.join(os.homedir(), 'Pictures', 'Screenshots'));
  }

  const found = [];
  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        const norm = normalizePath(dir);
        if (!found.some((existing) => samePath(existing, norm))) {
          found.push(norm);
        }
      }
    } catch {
      // ignore inaccessible directories
    }
  }
  return found;
}

export function ensureHome(customHome) {
  const home = customHome ? path.resolve(customHome) : getHome();
  const notesDir = path.join(home, 'notes');
  const clipsDir = path.join(home, 'clips');
  const modelsDir = path.join(home, 'models');
  const clipboardDir = path.join(home, 'clipboard');
  const pluginsDir = path.join(home, 'plugins');
  const pluginsDataDir = path.join(home, 'plugins-data');
  const dbPath = path.join(home, 'lumen.db');
  const configPath = path.join(home, 'config.json');

  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(notesDir, { recursive: true });
  fs.mkdirSync(clipsDir, { recursive: true });
  fs.mkdirSync(modelsDir, { recursive: true });
  fs.mkdirSync(clipboardDir, { recursive: true });
  fs.mkdirSync(pluginsDir, { recursive: true });
  fs.mkdirSync(pluginsDataDir, { recursive: true });

  return { home, notesDir, clipsDir, modelsDir, clipboardDir, pluginsDir, pluginsDataDir, dbPath, configPath };
}

export function defaultConfig() {
  return {
    folders: [],
    port: DEFAULT_PORT,
    model: DEFAULT_MODEL,
    hfEndpoint: null,
    capture: {
      screenshots: {
        enabled: false,
        folders: [],
        ocrLang: 'auto',
      },
      clipboard: {
        enabled: false,
      },
    },
    llm: {
      provider: 'ollama',
      baseUrl: DEFAULT_OLLAMA_URL,
      model: null,
      maxSources: DEFAULT_LLM_MAX_SOURCES,
    },
  };
}

function normalizeLlm(rawLlm) {
  const raw = rawLlm && typeof rawLlm === 'object' ? rawLlm : {};
  const provider = String(raw.provider || '').trim().toLowerCase() === 'openai' ? 'openai' : 'ollama';
  const fallbackUrl = provider === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL;
  let baseUrl = fallbackUrl;
  if (typeof raw.baseUrl === 'string' && raw.baseUrl.trim()) {
    try {
      const trimmed = raw.baseUrl.trim().replace(/\/+$/, '');
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        baseUrl = trimmed;
      }
    } catch {
      baseUrl = fallbackUrl;
    }
  }
  const model = typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : null;
  const maxRaw = Number(raw.maxSources);
  const maxSources = Number.isInteger(maxRaw) && maxRaw >= 1 && maxRaw <= 10
    ? maxRaw
    : DEFAULT_LLM_MAX_SOURCES;
  return { provider, baseUrl, model, maxSources };
}

function normalizeCapture(rawCapture) {
  const raw = rawCapture && typeof rawCapture === 'object' ? rawCapture : {};
  const rawShots = raw.screenshots && typeof raw.screenshots === 'object' ? raw.screenshots : {};
  const rawClip = raw.clipboard && typeof raw.clipboard === 'object' ? raw.clipboard : {};
  const ocrLang = typeof rawShots.ocrLang === 'string' && rawShots.ocrLang.trim()
    ? rawShots.ocrLang.trim()
    : 'auto';
  return {
    screenshots: {
      enabled: Boolean(rawShots.enabled),
      folders: dedupeFolders(rawShots.folders),
      ocrLang,
    },
    clipboard: {
      enabled: Boolean(rawClip.enabled),
    },
  };
}

export function loadConfig(customHome) {
  const { configPath } = ensureHome(customHome);
  const base = defaultConfig();
  if (!fs.existsSync(configPath)) {
    return base;
  }
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      folders: dedupeFolders(parsed.folders),
      port: Number.isInteger(parsed.port) && parsed.port > 0 ? parsed.port : base.port,
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : base.model,
      hfEndpoint: typeof parsed.hfEndpoint === 'string' && parsed.hfEndpoint.trim() ? parsed.hfEndpoint.trim() : null,
      capture: normalizeCapture(parsed.capture),
      llm: normalizeLlm(parsed.llm),
    };
  } catch {
    return base;
  }
}

export function saveConfig(cfg, customHome) {
  const { configPath } = ensureHome(customHome);
  const clean = {
    folders: dedupeFolders(cfg.folders),
    port: Number.isInteger(cfg.port) && cfg.port > 0 ? cfg.port : DEFAULT_PORT,
    model: typeof cfg.model === 'string' && cfg.model.trim() ? cfg.model.trim() : DEFAULT_MODEL,
    hfEndpoint: typeof cfg.hfEndpoint === 'string' && cfg.hfEndpoint.trim() ? cfg.hfEndpoint.trim() : null,
    capture: normalizeCapture(cfg.capture),
    llm: normalizeLlm(cfg.llm),
  };
  fs.writeFileSync(configPath, JSON.stringify(clean, null, 2) + '\n', 'utf8');
  return clean;
}
