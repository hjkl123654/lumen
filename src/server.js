import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { isImage } from './capture/ocr.js';
import { saveWebClip } from './clip.js';
import { getOrCreateDailyNote } from './daily.js';
import {
  DEFAULT_LLM_MAX_SOURCES,
  DEFAULT_OLLAMA_URL,
  DEFAULT_OPENAI_URL,
  defaultConfig,
  isLoopbackUrl,
  normalizePath,
  pathKey,
  samePath,
} from './config.js';
import { readIndexedDocument } from './doc-reader.js';
import { exportMemories } from './export.js';
import { buildMemoryGraph } from './graph.js';
import { importMemories } from './import.js';
import { checkLlm, normalizeLlmProvider } from './llm/provider.js';
import { askMemory, askMemoryStream } from './llm/qa.js';
import { findRelatedDocuments } from './related.js';
import { hybridSearch, parseSince } from './search.js';
import { normalizeTag } from './tags.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.bmp': 'image/bmp',
  '.gif': 'image/gif',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.css', '.svg', '.json']);
const HTML_CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'";

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function isAllowedHost(hostHeader, serverPort) {
  if (!hostHeader) return false;
  const host = hostHeader.trim().toLowerCase();
  if (serverPort) {
    return (
      host === `127.0.0.1:${serverPort}` ||
      host === `localhost:${serverPort}` ||
      host === '127.0.0.1' ||
      host === 'localhost'
    );
  }
  return host.startsWith('127.0.0.1:') || host.startsWith('localhost:') || host === '127.0.0.1' || host === 'localhost';
}

function isAllowedOrigin(originHeader, serverPort) {
  if (!originHeader) return true;
  try {
    const u = new URL(originHeader);
    const hostnameOk = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    const portOk = !serverPort || !u.port || Number(u.port) === serverPort;
    return hostnameOk && portOk;
  } catch {
    return false;
  }
}

function isExtensionOrigin(originHeader) {
  if (typeof originHeader !== 'string' || !originHeader) return false;
  return /^(chrome-extension|moz-extension):\/\/[a-z0-9-]+$/i.test(originHeader.trim());
}

function isClipRoute(pathname) {
  return pathname === '/api/clip' || pathname === '/api/clip/ping';
}

function setClipCorsHeaders(res, originHeader) {
  if (isExtensionOrigin(originHeader)) {
    res.setHeader('Access-Control-Allow-Origin', originHeader.trim());
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Lumen-Clipper');
    res.setHeader('Vary', 'Origin');
  }
}

function isUnderDir(filePath, dir) {
  if (!dir) return false;
  const fileKey = pathKey(filePath);
  const dirResolved = pathKey(dir);
  const prefix = dirResolved.endsWith(path.sep) ? dirResolved : dirResolved + path.sep;
  return fileKey === dirResolved || fileKey.startsWith(prefix);
}

export function openPathInOs(targetPath) {
  let cmd;
  let args;
  if (process.platform === 'win32') {
    cmd = 'explorer.exe';
    args = [targetPath];
  } else if (process.platform === 'darwin') {
    cmd = 'open';
    args = [targetPath];
  } else {
    cmd = 'xdg-open';
    args = [targetPath];
  }

  const child = spawn(cmd, args, {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
}

function formatNoteFilename(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.md`;
}

async function serveStatic(req, res, baseDir, relPath) {
  const safeBase = path.resolve(baseDir);
  const target = path.resolve(safeBase, relPath.replace(/^\/+/, ''));
  if (target !== safeBase && !target.startsWith(safeBase + path.sep)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  try {
    const stat = await fs.stat(target);
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
      res.end();
      return;
    }
    const ext = path.extname(target).toLowerCase();
    const content = await fs.readFile(target);
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      ETag: etag,
      'Cache-Control': 'no-cache',
    };
    if (ext === '.html') {
      headers['Content-Security-Policy'] = HTML_CSP;
    }
    let payload = content;
    if (
      COMPRESSIBLE_EXTS.has(ext) &&
      content.length >= 1024 &&
      /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''))
    ) {
      payload = zlib.gzipSync(content, { level: 6 });
      headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
    }
    headers['Content-Length'] = payload.length;
    res.writeHead(200, headers);
    res.end(payload);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
}

export function createServer({
  store,
  indexer,
  embedderRef,
  config,
  saveConfig,
  notesDir,
  clipsDir = null,
  clipboardDir = null,
  pluginsDataDir = null,
  pluginState = null,
  webDir,
  brandDir,
  reloadEmbedder,
  ocrRef = null,
  clipboardWatcher = null,
  applyCapture = null,
  version = '0.1.0',
}) {
  const effectiveClipsDir = clipsDir || (notesDir ? path.join(path.dirname(notesDir), 'clips') : null);

  function resolveSource(docPath, ext) {
    if (isImage(docPath) || isImage(`x${ext || ''}`)) return 'screenshot';
    if (clipboardDir && isUnderDir(docPath, clipboardDir)) return 'clipboard';
    if (pluginsDataDir && isUnderDir(docPath, pluginsDataDir)) return 'plugin';
    if (effectiveClipsDir && isUnderDir(docPath, effectiveClipsDir)) return 'clip';
    if (notesDir && isUnderDir(docPath, notesDir)) return 'note';
    return 'file';
  }

  function getLlmConfig() {
    const fallback = defaultConfig().llm;
    const raw = config.llm && typeof config.llm === 'object' ? config.llm : {};
    const provider = normalizeLlmProvider(raw.provider);
    const defaultUrl = provider === 'openai' ? DEFAULT_OPENAI_URL : fallback.baseUrl;
    const baseUrl = typeof raw.baseUrl === 'string' && raw.baseUrl.trim()
      ? raw.baseUrl.trim().replace(/\/+$/, '')
      : defaultUrl;
    const model = typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : null;
    const maxRaw = Number(raw.maxSources);
    const maxSources = Number.isInteger(maxRaw) && maxRaw >= 1 && maxRaw <= 10
      ? maxRaw
      : DEFAULT_LLM_MAX_SOURCES;
    return { provider, baseUrl, model, maxSources };
  }

  function getCaptureStatus() {
    const shots = config.capture?.screenshots || { enabled: false, folders: [], ocrLang: 'auto' };
    const clip = config.capture?.clipboard || { enabled: false };
    const ocrInst = ocrRef?.current;
    return {
      screenshots: {
        enabled: Boolean(shots.enabled),
        folders: shots.folders || [],
        ocr: ocrInst?.engine || 'unsupported',
        ocrLang: shots.ocrLang || 'auto',
        activeOcrLang: ocrInst?.activeLang || null,
        availableOcrLangs: Array.isArray(ocrInst?.availableLanguages) ? ocrInst.availableLanguages : [],
      },
      clipboard: {
        enabled: Boolean(clip.enabled),
        state: clipboardWatcher?.state || 'stopped',
        captured: clipboardWatcher?.captured || 0,
      },
    };
  }

  const server = http.createServer(async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');

      const addr = server.address();
      const serverPort = typeof addr === 'object' && addr ? addr.port : null;

      if (!isAllowedHost(req.headers.host, serverPort)) {
        sendError(res, 403, 'Forbidden host');
        return;
      }

      const url = new URL(req.url || '/', `http://${req.headers.host}`);
      const pathname = decodeURIComponent(url.pathname);

      const originHeader = req.headers.origin;
      const extOrigin = isExtensionOrigin(originHeader);

      if (req.method === 'OPTIONS' && isClipRoute(pathname)) {
        if (originHeader && !isAllowedOrigin(originHeader, serverPort) && !extOrigin) {
          sendError(res, 403, 'Forbidden origin');
          return;
        }
        if (extOrigin) setClipCorsHeaders(res, originHeader);
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE') {
        const allowExtClip = req.method === 'POST' && pathname === '/api/clip' && extOrigin;
        if (!isAllowedOrigin(originHeader, serverPort) && !allowExtClip) {
          sendError(res, 403, 'Forbidden origin');
          return;
        }
        if (allowExtClip) {
          setClipCorsHeaders(res, originHeader);
        }
        const ct = String(req.headers['content-type'] || '').toLowerCase();
        if (!ct.startsWith('application/json')) {
          sendError(res, 415, 'Content-Type must be application/json');
          return;
        }
      }

      // Static routes
      if (req.method === 'GET') {
        if (pathname === '/') {
          await serveStatic(req, res, webDir, 'index.html');
          return;
        }
        if (pathname === '/app.js' || pathname === '/style.css') {
          await serveStatic(req, res, webDir, pathname.slice(1));
          return;
        }
        if (pathname.startsWith('/brand/')) {
          const sub = pathname.slice('/brand/'.length);
          if (!sub || sub.includes('..') || sub.includes('\\')) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }
          await serveStatic(req, res, brandDir, sub);
          return;
        }
        if (pathname.startsWith('/locales/')) {
          const sub = pathname.slice('/locales/'.length);
          if (!sub || sub.includes('..') || sub.includes('\\')) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }
          await serveStatic(req, res, path.join(webDir, 'locales'), sub);
          return;
        }
      }

      // API routes
      if (req.method === 'GET' && pathname === '/api/status') {
        const embedder = embedderRef.current;
        sendJson(res, 200, {
          version,
          stats: store.stats(),
          folders: config.folders,
          notesDir,
          semantic: {
            state: embedder?.state || 'not-installed',
            model: config.model,
            message: embedder?.message || '',
          },
          indexer: { ...indexer.status },
          capture: getCaptureStatus(),
          llm: getLlmConfig(),
          plugins: {
            count: pluginState?.plugins?.length || 0,
            names: (pluginState?.plugins || []).map((p) => p.name),
          },
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/llm/status') {
        const llmCfg = getLlmConfig();
        const status = await checkLlm({
          provider: llmCfg.provider,
          baseUrl: llmCfg.baseUrl,
          apiKey: process.env.LUMEN_LLM_API_KEY || null,
        });
        sendJson(res, 200, {
          ...status,
          provider: llmCfg.provider,
          configuredModel: llmCfg.model,
          activeModel: llmCfg.model || status.defaultModel,
          maxSources: llmCfg.maxSources,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/llm/config') {
        const body = await readJsonBody(req);
        const current = getLlmConfig();
        const prevProvider = current.provider;

        if (body.provider !== undefined) {
          const rawProvider = String(body.provider || '').trim().toLowerCase();
          if (rawProvider !== 'ollama' && rawProvider !== 'openai') {
            sendError(res, 400, 'provider must be "ollama" or "openai"');
            return;
          }
          current.provider = rawProvider;
          if (body.baseUrl === undefined && current.provider !== prevProvider) {
            const oldDefault = prevProvider === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL;
            const newDefault = current.provider === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL;
            if (current.baseUrl === oldDefault) {
              current.baseUrl = newDefault;
            }
          }
        }

        if (body.baseUrl !== undefined) {
          const rawUrl = String(body.baseUrl || '').trim().replace(/\/+$/, '');
          if (!rawUrl) {
            current.baseUrl = current.provider === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL;
          } else {
            let parsed;
            try {
              parsed = new URL(rawUrl);
            } catch {
              sendError(res, 400, 'Invalid LLM baseUrl');
              return;
            }
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
              sendError(res, 400, 'LLM baseUrl must use http:// or https://');
              return;
            }
            if (process.env.LUMEN_ALLOW_REMOTE_LLM !== '1' && !isLoopbackUrl(rawUrl)) {
              sendError(
                res,
                400,
                'Only loopback local AI URLs (127.0.0.1 / localhost / ::1) are allowed. Set LUMEN_ALLOW_REMOTE_LLM=1 to override.'
              );
              return;
            }
            current.baseUrl = rawUrl;
          }
        }

        if (body.model !== undefined) {
          const rawModel = body.model === null ? '' : String(body.model).trim();
          current.model = !rawModel || rawModel.toLowerCase() === 'auto' ? null : rawModel;
        }

        if (body.maxSources !== undefined) {
          const n = Number(body.maxSources);
          if (!Number.isInteger(n) || n < 1 || n > 10) {
            sendError(res, 400, 'maxSources must be an integer between 1 and 10');
            return;
          }
          current.maxSources = n;
        }

        config.llm = current;
        saveConfig(config);

        const status = await checkLlm({
          provider: current.provider,
          baseUrl: current.baseUrl,
          apiKey: process.env.LUMEN_LLM_API_KEY || null,
        });
        sendJson(res, 200, {
          ...status,
          provider: current.provider,
          configuredModel: current.model,
          activeModel: current.model || status.defaultModel,
          maxSources: current.maxSources,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/ask') {
        const body = await readJsonBody(req);
        const query = String(body.query || '').trim();
        if (!query) {
          sendError(res, 400, 'Query cannot be empty');
          return;
        }
        if (query.length > 2000) {
          sendError(res, 400, 'Query exceeds 2000 characters');
          return;
        }

        const mode = body.mode === undefined ? 'ask' : String(body.mode);
        if (mode !== 'ask' && mode !== 'summarize') {
          sendError(res, 400, 'mode must be "ask" or "summarize"');
          return;
        }

        const llmCfg = getLlmConfig();
        const model = body.model !== undefined && body.model !== null && String(body.model).trim()
          ? String(body.model).trim()
          : llmCfg.model;

        let maxSources = llmCfg.maxSources;
        if (body.maxSources !== undefined) {
          const n = Number(body.maxSources);
          if (!Number.isInteger(n) || n < 1 || n > 10) {
            sendError(res, 400, 'maxSources must be an integer between 1 and 10');
            return;
          }
          maxSources = n;
        }

        const stream = body.stream !== false;
        const filterSource = body.source ? String(body.source).trim().toLowerCase() : null;
        const filterExt = body.ext ? String(body.ext).trim().toLowerCase() : null;
        const filterTag = body.tag ? normalizeTag(String(body.tag)) || null : null;
        const filterSinceMs = body.since ? parseSince(String(body.since)) : null;
        const filterPinned = Boolean(body.pinned);

        const qaOpts = {
          store,
          embedder: embedderRef.current,
          query,
          mode,
          history: Array.isArray(body.history) ? body.history : [],
          provider: llmCfg.provider,
          model,
          baseUrl: llmCfg.baseUrl,
          apiKey: process.env.LUMEN_LLM_API_KEY || null,
          maxSources,
          source: filterSource,
          ext: filterExt,
          tag: filterTag,
          sinceMs: filterSinceMs,
          pinned: filterPinned,
          resolveSource,
        };

        if (!stream) {
          try {
            const result = await askMemory(qaOpts);
            sendJson(res, 200, result);
          } catch (err) {
            sendJson(res, 503, {
              error: err?.message || String(err),
              state: err?.state || 'error',
            });
          }
          return;
        }

        const ac = new AbortController();
        res.on('close', () => {
          if (!res.writableEnded) ac.abort();
        });

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        const sendEvent = (type, payload) => {
          if (!res.writableEnded) {
            res.write(`event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`);
          }
        };

        try {
          for await (const ev of askMemoryStream({ ...qaOpts, signal: ac.signal })) {
            if (ac.signal.aborted) break;
            sendEvent(ev.type, ev);
          }
        } catch (err) {
          if (err?.name !== 'AbortError' && !ac.signal.aborted) {
            sendEvent('error', {
              error: err?.message || String(err),
              state: err?.state || 'error',
            });
          }
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      if (req.method === 'GET' && pathname === '/api/search') {
        const q = url.searchParams.get('q') || '';
        const limitRaw = Number(url.searchParams.get('limit') || 20);
        const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 20;
        const sourceParam = String(url.searchParams.get('source') || '').trim().toLowerCase() || null;
        const extParam = String(url.searchParams.get('ext') || '').trim().toLowerCase() || null;
        const tagParam = normalizeTag(url.searchParams.get('tag') || '') || null;
        const sinceRaw = String(url.searchParams.get('since') || '').trim() || null;
        const sinceMs = sinceRaw ? parseSince(sinceRaw) : null;
        const pinnedRaw = String(url.searchParams.get('pinned') || '').trim().toLowerCase();
        const pinnedParam = pinnedRaw === '1' || pinnedRaw === 'true';

        const result = await hybridSearch({
          store,
          embedder: embedderRef.current,
          query: q,
          limit,
          source: sourceParam,
          ext: extParam,
          tag: tagParam,
          sinceMs,
          pinned: pinnedParam,
          resolveSource,
        });
        if (sinceRaw && !result.filters?.since) {
          result.filters = { ...(result.filters || {}), since: sinceRaw.toLowerCase() };
        }
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/clip/ping') {
        if (originHeader && !isAllowedOrigin(originHeader, serverPort) && !extOrigin) {
          sendError(res, 403, 'Forbidden origin');
          return;
        }
        if (extOrigin) setClipCorsHeaders(res, originHeader);
        sendJson(res, 200, {
          ok: true,
          version,
          stats: store.stats(),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/clip') {
        const body = await readJsonBody(req, 600 * 1024);
        try {
          const saved = await saveWebClip({
            clipsDir: effectiveClipsDir,
            store,
            indexer,
            title: body.title,
            url: body.url,
            content: body.content,
            selection: body.selection,
            tags: body.tags,
            note: body.note,
          });
          sendJson(res, 201, saved);
        } catch (err) {
          sendError(res, 400, err?.message || 'Invalid web clip payload');
        }
        return;
      }

      if (req.method === 'GET' && pathname === '/api/recent') {
        const limitRaw = Number(url.searchParams.get('limit') || 12);
        const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 12;
        const sourceParam = String(url.searchParams.get('source') || '').trim().toLowerCase();
        const validSources = new Set(['file', 'note', 'clip', 'screenshot', 'clipboard', 'plugin']);
        const extParam = String(url.searchParams.get('ext') || '').trim().toLowerCase() || null;
        const tagParam = normalizeTag(url.searchParams.get('tag') || '') || null;
        const sinceRaw = String(url.searchParams.get('since') || '').trim();
        const sinceMs = sinceRaw ? parseSince(sinceRaw) : null;
        const pinnedRaw = String(url.searchParams.get('pinned') || '').trim().toLowerCase();
        const pinnedOnly = pinnedRaw === '1' || pinnedRaw === 'true';

        const fetchLimit = tagParam
          ? Math.min(200, limit * 5)
          : (sourceParam && validSources.has(sourceParam) ? Math.min(50, limit * 3) : limit);
        const rows = store.listRecent({ limit: fetchLimit, sinceMs, ext: extParam, pinnedOnly });
        const tagDocIds = tagParam ? store.getDocIdsByTag(tagParam) : null;
        let filteredRows = tagDocIds ? rows.filter((r) => tagDocIds.has(r.docId)) : rows;
        let mapped = filteredRows.map((row) => {
          const clean = String(row.text || '').replace(/\s+/g, ' ').trim();
          return {
            docId: row.docId,
            path: row.path,
            title: row.title,
            ext: row.ext,
            size: row.size,
            mtime: row.mtime,
            pinned: Boolean(row.pinned),
            source: resolveSource(row.path, row.ext),
            snippet: clean.length > 220 ? `${clean.slice(0, 220)}…` : clean,
          };
        });
        if (sourceParam && validSources.has(sourceParam)) {
          mapped = mapped.filter((r) => r.source === sourceParam);
        }
        const finalResults = mapped.slice(0, limit);
        const tagsMap = store.getTagsByDocIds(finalResults.map((r) => r.docId));
        for (const item of finalResults) {
          item.tags = tagsMap.get(item.docId) || [];
        }
        sendJson(res, 200, { results: finalResults });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/daily') {
        const body = await readJsonBody(req);
        try {
          const result = await getOrCreateDailyNote({
            notesDir,
            store,
            indexer,
            date: body.date || new Date(),
          });
          sendJson(res, result.created ? 201 : 200, result);
        } catch (err) {
          sendError(res, 400, err?.message || 'Invalid date');
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/pin') {
        const body = await readJsonBody(req);
        const docId = Number(body.docId);
        if (!Number.isInteger(docId) || docId <= 0) {
          sendError(res, 400, 'Valid docId is required');
          return;
        }
        const doc = store.db.prepare('SELECT id, pinned FROM documents WHERE id = ?').get(docId);
        if (!doc) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const nextPinned = typeof body.pinned === 'boolean' ? body.pinned : !Boolean(doc.pinned);
        store.setPinned(docId, nextPinned);
        sendJson(res, 200, { docId, pinned: nextPinned });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/tags') {
        const limitRaw = Number(url.searchParams.get('limit') || 50);
        const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 50;
        sendJson(res, 200, { tags: store.listTags({ limit }) });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/graph') {
        const maxNodesRaw = Number(url.searchParams.get('maxNodes') || 80);
        const maxNodes = Number.isInteger(maxNodesRaw) && maxNodesRaw > 0 ? Math.min(maxNodesRaw, 200) : 80;
        const minSimRaw = Number(url.searchParams.get('minSim') || 0.72);
        const minSim = Number.isFinite(minSimRaw) ? Math.max(0.1, Math.min(0.99, minSimRaw)) : 0.72;
        sendJson(res, 200, buildMemoryGraph({ store, maxNodes, minSim, resolveSource }));
        return;
      }

      if (req.method === 'GET' && pathname === '/api/export') {
        const sourceParam = String(url.searchParams.get('source') || '').trim().toLowerCase() || null;
        const allRaw = String(url.searchParams.get('all') || '').trim().toLowerCase();
        const includeAll = allRaw === '1' || allRaw === 'true';
        const payload = await exportMemories({
          store,
          resolveSource,
          source: sourceParam,
          includeAll,
          version,
        });
        const pad = (n) => String(n).padStart(2, '0');
        const now = new Date();
        const filename = `lumen-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.json`;
        const body = JSON.stringify(payload, null, 2) + '\n';
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        });
        res.end(body);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/import') {
        const body = await readJsonBody(req, 10 * 1024 * 1024);
        const isRawBackup = body && typeof body === 'object' && body.schema === 'lumen-export-v1';
        const payload = isRawBackup ? body : body?.payload;
        const dryRun = isRawBackup ? false : Boolean(body?.dryRun);
        const sourceFilter = isRawBackup ? null : (body?.source || null);

        try {
          const result = await importMemories({
            payload,
            store,
            indexer,
            notesDir,
            clipsDir: effectiveClipsDir,
            clipboardDir,
            dryRun,
            source: sourceFilter,
          });
          sendJson(res, dryRun ? 200 : 201, {
            schema: result.schema,
            dryRun: result.dryRun,
            total: result.total,
            imported: result.imported,
            skipped: result.skipped,
            filtered: result.filtered,
            invalid: result.invalid,
          });
        } catch (err) {
          sendError(res, 400, err?.message || 'Invalid import payload');
        }
        return;
      }

      if (req.method === 'GET' && pathname === '/api/doc') {
        const docId = Number(url.searchParams.get('docId'));
        if (!Number.isInteger(docId) || docId <= 0) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const doc = await readIndexedDocument({ store, docId, resolveSource });
        if (!doc) {
          sendError(res, 404, 'Document not found');
          return;
        }
        sendJson(res, 200, {
          ...doc,
          canDelete: Boolean(doc.source === 'note' || doc.source === 'clipboard' || doc.source === 'clip'),
          canEdit: Boolean(doc.source === 'note' || doc.source === 'clip'),
          tags: store.getDocTags(doc.docId),
        });
        return;
      }

      if (req.method === 'PUT' && pathname === '/api/doc') {
        const docId = Number(url.searchParams.get('docId'));
        if (!Number.isInteger(docId) || docId <= 0) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const doc = store.db.prepare('SELECT id, path FROM documents WHERE id = ?').get(docId);
        if (!doc) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const inNotes = Boolean(notesDir && isUnderDir(doc.path, notesDir));
        const inClips = Boolean(effectiveClipsDir && isUnderDir(doc.path, effectiveClipsDir));
        if (!inNotes && !inClips) {
          sendError(res, 403, 'Only built-in Quick Notes and web clips can be edited');
          return;
        }

        const body = await readJsonBody(req, 600 * 1024);
        if (typeof body.text !== 'string') {
          sendError(res, 400, 'text field must be a string');
          return;
        }
        if (!body.text.trim()) {
          sendError(res, 400, 'Document text cannot be empty');
          return;
        }
        if (Buffer.byteLength(body.text, 'utf8') > 512 * 1024) {
          sendError(res, 400, 'Document exceeds 512KB limit');
          return;
        }

        await fs.writeFile(doc.path, body.text, 'utf8');
        await indexer.indexFile(doc.path);
        await indexer.embedPending();

        const updated = await readIndexedDocument({ store, docId, resolveSource });
        sendJson(res, 200, {
          ...updated,
          canDelete: true,
          canEdit: true,
          tags: store.getDocTags(docId),
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/related') {
        const docId = Number(url.searchParams.get('docId'));
        if (!Number.isInteger(docId) || docId <= 0) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const limitRaw = Number(url.searchParams.get('limit') || 5);
        const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 20) : 5;
        const related = findRelatedDocuments({ store, docId, limit, resolveSource });
        if (!related) {
          sendError(res, 404, 'Document not found');
          return;
        }
        sendJson(res, 200, related);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/backlinks') {
        const docId = Number(url.searchParams.get('docId'));
        if (!Number.isInteger(docId) || docId <= 0) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const limitRaw = Number(url.searchParams.get('limit') || 20);
        const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 20;
        const found = store.findBacklinks(docId, { limit });
        if (!found) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const backlinks = found.backlinks.map((r) => {
          const clean = String(r.text || '').replace(/\s+/g, ' ').trim();
          return {
            docId: r.docId,
            path: r.path,
            title: r.title,
            ext: r.ext,
            mtime: r.mtime,
            pinned: Boolean(r.pinned),
            source: resolveSource(r.path, r.ext),
            snippet: clean.length > 220 ? `${clean.slice(0, 220)}…` : clean,
          };
        });
        sendJson(res, 200, { docId: found.docId, backlinks });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/resolve-link') {
        const target = url.searchParams.get('target') || '';
        const hit = store.resolveWikiTarget(target);
        sendJson(res, 200, {
          target,
          match: hit ? { ...hit, source: resolveSource(hit.path, hit.ext) } : null,
        });
        return;
      }

      if (req.method === 'DELETE' && pathname === '/api/doc') {
        const docId = Number(url.searchParams.get('docId'));
        if (!Number.isInteger(docId) || docId <= 0) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const doc = store.db.prepare('SELECT id, path FROM documents WHERE id = ?').get(docId);
        if (!doc) {
          sendError(res, 404, 'Document not found');
          return;
        }
        const inNotes = Boolean(notesDir && isUnderDir(doc.path, notesDir));
        const inClips = Boolean(effectiveClipsDir && isUnderDir(doc.path, effectiveClipsDir));
        const inClipboard = Boolean(clipboardDir && isUnderDir(doc.path, clipboardDir));
        if (!inNotes && !inClips && !inClipboard) {
          sendError(res, 403, 'Only built-in Quick Notes, web clips, and clipboard logs can be deleted');
          return;
        }
        try {
          await fs.unlink(doc.path);
        } catch (err) {
          if (err?.code !== 'ENOENT') throw err;
        }
        store.removeDocument(doc.path);
        sendJson(res, 200, { deleted: true, docId: doc.id });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/thumb') {
        const docId = Number(url.searchParams.get('docId'));
        if (!Number.isInteger(docId) || docId <= 0) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        const doc = store.db.prepare('SELECT path, ext FROM documents WHERE id = ?').get(docId);
        if (!doc || !isImage(doc.path)) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        try {
          const data = await fs.readFile(doc.path);
          const ext = path.extname(doc.path).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Content-Length': data.length,
            'Cache-Control': 'private, max-age=300',
          });
          res.end(data);
        } catch {
          res.writeHead(404);
          res.end('Not Found');
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/capture') {
        const body = await readJsonBody(req);
        if (body.screenshotFolder !== undefined) {
          const raw = String(body.screenshotFolder || '').trim();
          if (!raw) {
            sendError(res, 400, 'screenshotFolder cannot be empty');
            return;
          }
          const resolved = normalizePath(raw);
          try {
            const stat = await fs.stat(resolved);
            if (!stat.isDirectory()) {
              sendError(res, 400, 'screenshotFolder is not a directory');
              return;
            }
          } catch {
            sendError(res, 400, 'screenshotFolder does not exist');
            return;
          }
        }

        if (applyCapture) {
          await applyCapture(body);
        }
        sendJson(res, 200, { capture: getCaptureStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/folders') {
        const body = await readJsonBody(req);
        const rawPath = String(body.path || '').trim();
        if (!rawPath) {
          sendError(res, 400, 'Folder path is required');
          return;
        }
        const resolved = normalizePath(rawPath);
        try {
          const stat = await fs.stat(resolved);
          if (!stat.isDirectory()) {
            sendError(res, 400, 'Path is not a directory');
            return;
          }
        } catch {
          sendError(res, 400, 'Directory does not exist');
          return;
        }

        if (!config.folders.some((f) => samePath(f, resolved))) {
          config.folders.push(resolved);
          saveConfig(config);
          indexer.startWatching();
          indexer.indexAll();
        }
        sendJson(res, 200, { folders: config.folders });
        return;
      }

      if (req.method === 'DELETE' && pathname === '/api/folders') {
        const body = await readJsonBody(req);
        const rawPath = String(body.path || '').trim();
        if (!rawPath) {
          sendError(res, 400, 'Folder path is required');
          return;
        }
        const resolved = normalizePath(rawPath);
        config.folders = config.folders.filter((f) => !samePath(f, resolved));
        saveConfig(config);
        if (
          !samePath(resolved, notesDir) &&
          (!effectiveClipsDir || !samePath(resolved, effectiveClipsDir)) &&
          (!clipboardDir || !samePath(resolved, clipboardDir))
        ) {
          store.removeUnderPrefix(resolved);
        }
        indexer.startWatching();
        sendJson(res, 200, { folders: config.folders });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/reindex') {
        await readJsonBody(req);
        indexer.indexAll();
        sendJson(res, 202, { started: true });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/notes') {
        const body = await readJsonBody(req, 128 * 1024);
        const text = String(body.text || '').trim();
        if (!text) {
          sendError(res, 400, 'Note text cannot be empty');
          return;
        }
        if (Buffer.byteLength(text, 'utf8') > 100 * 1024) {
          sendError(res, 400, 'Note exceeds 100KB limit');
          return;
        }

        await fs.mkdir(notesDir, { recursive: true });
        let filename = formatNoteFilename();
        let filePath = path.join(notesDir, filename);
        let counter = 1;
        while (true) {
          try {
            await fs.access(filePath);
            filename = formatNoteFilename().replace('.md', `-${counter++}.md`);
            filePath = path.join(notesDir, filename);
          } catch {
            break;
          }
        }

        const firstLine = text.split(/\r?\n/)[0].replace(/^#+\s*/, '').trim();
        const content = text.startsWith('#') ? text + '\n' : `# ${firstLine.slice(0, 60) || 'Quick Note'}\n\n${text}\n`;
        await fs.writeFile(filePath, content, 'utf8');
        await indexer.indexFile(filePath);
        await indexer.embedPending();

        const doc = store.getDoc(filePath);
        sendJson(res, 201, { path: filePath, docId: doc?.id || null });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/open') {
        const body = await readJsonBody(req);
        const docId = Number(body.docId);
        if (!Number.isInteger(docId) || docId <= 0) {
          sendError(res, 400, 'Valid docId is required');
          return;
        }
        const doc = store.db.prepare('SELECT path FROM documents WHERE id = ?').get(docId);
        if (!doc) {
          sendError(res, 404, 'Document not found');
          return;
        }
        openPathInOs(doc.path);
        sendJson(res, 200, { opened: true, path: doc.path });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/model/download') {
        await readJsonBody(req);
        if (embedderRef.current?.state === 'downloading') {
          sendJson(res, 202, { state: 'downloading' });
          return;
        }
        embedderRef.current = {
          state: 'downloading',
          model: config.model,
          message: 'Downloading local embedding model…',
        };
        (async () => {
          try {
            if (reloadEmbedder) {
              embedderRef.current = await reloadEmbedder({ allowDownload: true });
            }
            await indexer.embedPending();
          } catch (err) {
            embedderRef.current = {
              state: 'error',
              model: config.model,
              message: err?.message || String(err),
            };
          }
        })();
        sendJson(res, 202, { state: 'downloading' });
        return;
      }

      sendError(res, 404, 'Not found');
    } catch (err) {
      sendError(res, err?.status || 500, err?.message || 'Internal server error');
    }
  });

  return server;
}
