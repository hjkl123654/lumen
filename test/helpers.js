import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..');
const TEST_TMP_ROOT = path.join(REPO_ROOT, '.test-tmp');

export function createTempDir(prefix = 'run') {
  fs.mkdirSync(TEST_TMP_ROOT, { recursive: true });
  const dir = path.join(TEST_TMP_ROOT, `${prefix}-${crypto.randomBytes(6).toString('hex')}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function removeTempDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  try {
    if (fs.existsSync(TEST_TMP_ROOT) && fs.readdirSync(TEST_TMP_ROOT).length === 0) {
      fs.rmdirSync(TEST_TMP_ROOT);
    }
  } catch {
    // ignore cleanup race
  }
}

export function createFakeEmbedder() {
  const dim = 64;

  function embedOne(text) {
    const vec = new Float32Array(dim);
    const s = String(text || '').toLowerCase();
    for (let i = 0; i < s.length - 1; i++) {
      const code = (s.charCodeAt(i) * 31 + s.charCodeAt(i + 1)) % dim;
      vec[Math.abs(code)] += 1;
    }
    let norm = 0;
    for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < dim; i++) vec[i] /= norm;
    return vec;
  }

  return {
    state: 'ready',
    model: 'fake',
    dim,
    async embed(texts) {
      return texts.map((t) => embedOne(t));
    },
  };
}

export async function startMockOllama({
  models = [
    { name: 'nomic-embed-text:latest', size: 274000000, modified_at: '2026-12-01T00:00:00Z' },
    { name: 'qwen2.5:3b', size: 1920000000, modified_at: '2026-12-01T00:00:00Z' },
  ],
  replyChunks = ['根据笔记，', '咖啡建议 ', '92°C 冲煮 [1]。'],
} = {}) {
  const requests = [];

  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/api/tags') {
      const body = JSON.stringify({ models });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(body);
      return;
    }

    if (req.method === 'POST' && req.url === '/api/chat') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      requests.push(parsed);

      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      for (const delta of replyChunks) {
        const line = JSON.stringify({ model: parsed.model, message: { role: 'assistant', content: delta }, done: false });
        const mid = Math.floor(line.length / 2);
        res.write(line.slice(0, mid));
        await new Promise((r) => setTimeout(r, 5));
        res.write(line.slice(mid) + '\n');
      }
      res.write(JSON.stringify({ model: parsed.model, message: { role: 'assistant', content: '' }, done: true, eval_count: 12 }) + '\n');
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(resolve);
    }),
  };
}
