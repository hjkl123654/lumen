import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { isImage } from './capture/ocr.js';
import { pathKey } from './config.js';
import { getOrCreateDailyNote } from './daily.js';
import { readIndexedDocument } from './doc-reader.js';
import { findRelatedDocuments } from './related.js';
import { hybridSearch, parseSince } from './search.js';
import { normalizeTag } from './tags.js';

const DEFAULT_PROTOCOL_VERSION = '2025-03-26';
const VALID_SOURCES = new Set(['file', 'note', 'clip', 'screenshot', 'clipboard', 'plugin']);
const MAX_NOTE_BYTES = 100 * 1024;

function isUnderDir(filePath, dir) {
  if (!dir) return false;
  const fk = pathKey(filePath);
  const dk = pathKey(dir);
  const prefix = dk.endsWith(path.sep) ? dk : dk + path.sep;
  return fk === dk || fk.startsWith(prefix);
}

function makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir }) {
  return (docPath, ext) => {
    if (isImage(docPath) || isImage(`x${ext || ''}`)) return 'screenshot';
    if (isUnderDir(docPath, clipboardDir)) return 'clipboard';
    if (isUnderDir(docPath, pluginsDataDir)) return 'plugin';
    if (isUnderDir(docPath, clipsDir)) return 'clip';
    if (isUnderDir(docPath, notesDir)) return 'note';
    return 'file';
  };
}

function formatNoteFilename(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.md`;
}

function mimeTypeForExt(ext) {
  const lower = String(ext || '').toLowerCase();
  if (lower === '.md' || lower === '.markdown') return 'text/markdown';
  if (lower === '.json') return 'application/json';
  if (lower === '.html' || lower === '.htm') return 'text/html';
  return 'text/plain';
}

const TOOL_DEFINITIONS = [
  {
    name: 'search_memory',
    description: 'Search indexed local notes, documents, screenshots (OCR), clipboard logs, and plugin data using hybrid keyword + semantic search.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (supports inline source:, ext:, since: filters).' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum number of results (default 10).' },
        source: { type: 'string', enum: ['file', 'note', 'clip', 'screenshot', 'clipboard', 'plugin'], description: 'Filter by memory source.' },
        ext: { type: 'string', description: 'Filter by file extension (e.g. ".md" or "md").' },
        tag: { type: 'string', description: 'Filter by extracted tag (e.g. "ai" or "#privacy").' },
        pinned: { type: 'boolean', description: 'If true, restrict results to pinned memories.' },
        since: { type: 'string', description: 'Filter by recency (e.g. "24h", "7d", "30d").' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_memory',
    description: 'Retrieve the full text and metadata of an indexed memory document by its docId.',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'integer', minimum: 1, description: 'Indexed document ID.' },
      },
      required: ['docId'],
      additionalProperties: false,
    },
  },
  {
    name: 'related_memories',
    description: 'Find memories related to a given document using semantic centroid similarity (or keyword fallback when embeddings are unavailable).',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'integer', minimum: 1, description: 'Source document ID.' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Maximum number of related documents (default 5).' },
      },
      required: ['docId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_backlinks',
    description: 'List indexed documents that link to a given memory via [[wikilinks]].',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'integer', minimum: 1, description: 'Target document ID.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum number of backlinks (default 20).' },
      },
      required: ['docId'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_recent_memories',
    description: 'List the most recently modified memories with optional source, extension, and time filters.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum number of memories (default 12).' },
        source: { type: 'string', enum: ['file', 'note', 'clip', 'screenshot', 'clipboard', 'plugin'], description: 'Filter by memory source.' },
        ext: { type: 'string', description: 'Filter by file extension (e.g. ".md" or "md").' },
        tag: { type: 'string', description: 'Filter by extracted tag (e.g. "ai" or "#privacy").' },
        pinned: { type: 'boolean', description: 'If true, return only pinned memories.' },
        since: { type: 'string', description: 'Filter by recency (e.g. "24h", "7d", "30d").' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'pin_memory',
    description: 'Pin or unpin a memory document by docId so important memories stay at the top.',
    inputSchema: {
      type: 'object',
      properties: {
        docId: { type: 'integer', minimum: 1, description: 'Indexed document ID.' },
        pinned: { type: 'boolean', description: 'Set true to pin (default) or false to unpin.' },
      },
      required: ['docId'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_tags',
    description: 'List extracted tags across indexed memories ordered by document frequency.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Maximum number of tags (default 50).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_or_create_daily_note',
    description: 'Open or create today\'s (or a specified YYYY-MM-DD date\'s) Daily Note in Lumen and return its content.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Optional date in YYYY-MM-DD format (defaults to today).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'add_note',
    description: 'Save a new Quick Note locally as Markdown inside Lumen notes directory and immediately index it.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Markdown or plain text note content (max 100KB).' },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'memory_status',
    description: 'Inspect Lumen index statistics, configured folder count, semantic embedding readiness, and loaded plugins.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
];

function jsonRpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function jsonRpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id, error };
}

function toolOk(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    isError: false,
  };
}

function toolErr(message) {
  return {
    content: [{ type: 'text', text: String(message) }],
    isError: true,
  };
}

export function createMcpHandler({
  store,
  embedderRef,
  indexer,
  notesDir,
  clipsDir = null,
  clipboardDir = null,
  pluginsDataDir = null,
  config = {},
  pluginState = null,
  version = '1.1.0',
}) {
  const resolveSource = makeSourceResolver({ notesDir, clipsDir, clipboardDir, pluginsDataDir });

  async function callTool(name, args = {}) {
    if (name === 'search_memory') {
      const query = String(args.query ?? '').trim();
      if (!query) throw new Error('query must be a non-empty string');
      const limitRaw = args.limit === undefined ? 10 : Number(args.limit);
      const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(50, limitRaw)) : 10;
      const source = args.source ? String(args.source).trim().toLowerCase() : null;
      const ext = args.ext ? String(args.ext).trim().toLowerCase() : null;
      const tag = args.tag ? normalizeTag(String(args.tag)) || null : null;
      const pinned = Boolean(args.pinned);
      const sinceMs = args.since ? parseSince(String(args.since)) : null;

      return hybridSearch({
        store,
        embedder: embedderRef?.current || null,
        query,
        limit,
        source,
        ext,
        tag,
        pinned,
        sinceMs,
        resolveSource,
      });
    }

    if (name === 'get_memory') {
      const docId = Number(args.docId);
      if (!Number.isInteger(docId) || docId <= 0) {
        throw new Error('docId must be a positive integer');
      }
      const doc = await readIndexedDocument({ store, docId, resolveSource });
      if (!doc) throw new Error(`Document not found: ${docId}`);
      return doc;
    }

    if (name === 'related_memories') {
      const docId = Number(args.docId);
      if (!Number.isInteger(docId) || docId <= 0) {
        throw new Error('docId must be a positive integer');
      }
      const limitRaw = args.limit === undefined ? 5 : Number(args.limit);
      const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(20, limitRaw)) : 5;
      const res = findRelatedDocuments({ store, docId, limit, resolveSource });
      if (!res) throw new Error(`Document not found: ${docId}`);
      return res;
    }

    if (name === 'get_backlinks') {
      const docId = Number(args.docId);
      if (!Number.isInteger(docId) || docId <= 0) {
        throw new Error('docId must be a positive integer');
      }
      const limitRaw = args.limit === undefined ? 20 : Number(args.limit);
      const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(50, limitRaw)) : 20;
      const found = store.findBacklinks(docId, { limit });
      if (!found) throw new Error(`Document not found: ${docId}`);
      const backlinks = found.backlinks.map((row) => {
        const clean = String(row.text || '').replace(/\s+/g, ' ').trim();
        return {
          docId: row.docId,
          path: row.path,
          title: row.title,
          ext: row.ext,
          mtime: row.mtime,
          pinned: Boolean(row.pinned),
          source: resolveSource(row.path, row.ext),
          snippet: clean.length > 220 ? `${clean.slice(0, 220)}…` : clean,
        };
      });
      return { docId: found.docId, backlinks };
    }

    if (name === 'list_recent_memories') {
      const limitRaw = args.limit === undefined ? 12 : Number(args.limit);
      const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(50, limitRaw)) : 12;
      const sourceParam = args.source ? String(args.source).trim().toLowerCase() : '';
      const extParam = args.ext ? String(args.ext).trim().toLowerCase() : null;
      const tagParam = args.tag ? normalizeTag(String(args.tag)) || null : null;
      const pinnedOnly = Boolean(args.pinned);
      const sinceMs = args.since ? parseSince(String(args.since)) : null;

      const fetchLimit = tagParam
        ? Math.min(200, limit * 5)
        : (sourceParam && VALID_SOURCES.has(sourceParam) ? Math.min(50, limit * 3) : limit);
      const rawRows = store.listRecent({ limit: fetchLimit, sinceMs, ext: extParam, pinnedOnly });
      const tagDocIds = tagParam ? store.getDocIdsByTag(tagParam) : null;
      let rows = (tagDocIds ? rawRows.filter((r) => tagDocIds.has(r.docId)) : rawRows).map((row) => {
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
      if (sourceParam && VALID_SOURCES.has(sourceParam)) {
        rows = rows.filter((r) => r.source === sourceParam);
      }
      const sliced = rows.slice(0, limit);
      const tagsMap = store.getTagsByDocIds(sliced.map((r) => r.docId));
      for (const item of sliced) item.tags = tagsMap.get(item.docId) || [];
      return { results: sliced };
    }

    if (name === 'pin_memory') {
      const docId = Number(args.docId);
      if (!Number.isInteger(docId) || docId <= 0) {
        throw new Error('docId must be a positive integer');
      }
      const pinned = args.pinned === undefined ? true : Boolean(args.pinned);
      const updated = store.setPinned(docId, pinned);
      if (!updated) throw new Error(`Document not found: ${docId}`);
      return { docId, pinned };
    }

    if (name === 'list_tags') {
      const limitRaw = args.limit === undefined ? 50 : Number(args.limit);
      const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(100, limitRaw)) : 50;
      return { tags: store.listTags({ limit }) };
    }

    if (name === 'get_or_create_daily_note') {
      const res = await getOrCreateDailyNote({
        notesDir,
        store,
        indexer,
        date: args.date || new Date(),
      });
      if (res.docId) {
        const doc = await readIndexedDocument({ store, docId: res.docId, resolveSource });
        if (doc) res.text = doc.text;
      }
      return res;
    }

    if (name === 'add_note') {
      if (!notesDir) throw new Error('notesDir is not configured');
      const text = String(args.text ?? '').trim();
      if (!text) throw new Error('Note text cannot be empty');
      if (Buffer.byteLength(text, 'utf8') > MAX_NOTE_BYTES) {
        throw new Error('Note exceeds 100KB limit');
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
      const title = firstLine.slice(0, 60) || 'Quick Note';
      const content = text.startsWith('#') ? `${text}\n` : `# ${title}\n\n${text}\n`;
      await fs.writeFile(filePath, content, 'utf8');

      if (indexer) {
        await indexer.indexFile(filePath);
        await indexer.embedPending();
      }

      const doc = store.getDoc(filePath);
      return { docId: doc?.id || null, path: filePath, title: doc?.title || title };
    }

    if (name === 'memory_status') {
      const embedder = embedderRef?.current || null;
      return {
        version,
        stats: store.stats(),
        folders: {
          count: Array.isArray(config.folders) ? config.folders.length : 0,
        },
        semantic: {
          state: embedder?.state || 'not-installed',
          model: config.model || null,
        },
        plugins: {
          count: pluginState?.plugins?.length || 0,
          names: (pluginState?.plugins || []).map((p) => p.name),
        },
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  }

  return async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      return jsonRpcError(null, -32600, 'Invalid Request');
    }

    const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
    const id = hasId ? msg.id : null;
    const method = typeof msg.method === 'string' ? msg.method : '';
    const params = msg.params && typeof msg.params === 'object' ? msg.params : {};

    // Notifications carry no id and receive no response
    if (!hasId || method.startsWith('notifications/')) {
      return null;
    }

    if (method === 'initialize') {
      const protocolVersion =
        typeof params.protocolVersion === 'string' && params.protocolVersion.trim()
          ? params.protocolVersion.trim()
          : DEFAULT_PROTOCOL_VERSION;
      return jsonRpcResult(id, {
        protocolVersion,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: {
          name: 'lumen',
          version,
        },
      });
    }

    if (method === 'ping') {
      return jsonRpcResult(id, {});
    }

    if (method === 'tools/list') {
      return jsonRpcResult(id, { tools: TOOL_DEFINITIONS });
    }

    if (method === 'tools/call') {
      const name = typeof params.name === 'string' ? params.name : '';
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      try {
        const result = await callTool(name, args);
        return jsonRpcResult(id, toolOk(result));
      } catch (err) {
        return jsonRpcResult(id, toolErr(err?.message || String(err)));
      }
    }

    if (method === 'resources/list') {
      const rows = store.listRecent({ limit: 25 });
      const resources = rows.map((row) => ({
        uri: `lumen://doc/${row.docId}`,
        name: row.title || path.basename(row.path),
        description: `${resolveSource(row.path, row.ext)} · ${row.path}`,
        mimeType: mimeTypeForExt(row.ext),
      }));
      return jsonRpcResult(id, { resources });
    }

    if (method === 'resources/read') {
      const uri = typeof params.uri === 'string' ? params.uri.trim() : '';
      const match = uri.match(/^lumen:\/\/doc\/(\d+)$/);
      if (!match) {
        return jsonRpcError(id, -32602, `Invalid resource URI: ${uri}`);
      }
      const docId = Number(match[1]);
      if (!Number.isInteger(docId) || docId <= 0) {
        return jsonRpcError(id, -32602, `Invalid resource URI: ${uri}`);
      }
      const doc = await readIndexedDocument({ store, docId, resolveSource });
      if (!doc) {
        return jsonRpcError(id, -32002, `Resource not found: ${uri}`);
      }
      return jsonRpcResult(id, {
        contents: [
          {
            uri,
            mimeType: mimeTypeForExt(doc.ext),
            text: doc.text || '',
          },
        ],
      });
    }

    return jsonRpcError(id, -32601, `Method not found: ${method}`);
  };
}

export async function runMcpStdio({
  input = process.stdin,
  output = process.stdout,
  ...deps
}) {
  const handleMessage = createMcpHandler(deps);
  const rl = readline.createInterface({
    input,
    crlfDelay: Infinity,
  });

  const writeResponse = (res) => {
    if (res !== null && res !== undefined) {
      output.write(`${JSON.stringify(res)}\n`);
    }
  };

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      writeResponse(jsonRpcError(null, -32700, 'Parse error'));
      continue;
    }

    try {
      const res = await handleMessage(parsed);
      writeResponse(res);
    } catch (err) {
      const reqId = parsed && typeof parsed === 'object' && 'id' in parsed ? parsed.id : null;
      writeResponse(jsonRpcError(reqId, -32603, err?.message || 'Internal error'));
    }
  }
}
