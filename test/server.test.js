import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { startLumenServer } from '../src/app.js';
import { Indexer } from '../src/indexer.js';
import { createServer } from '../src/server.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir, REPO_ROOT, startMockOllama, startMockOpenAi } from './helpers.js';

function rawHttpRequest({ port, method = 'GET', reqPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path: reqPath, headers },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') });
        });
      }
    );
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

test('HTTP server security, status, search, and quick note creation', async () => {
  const dir = createTempDir('server');
  const notesDir = path.join(dir, 'notes');
  await fs.mkdir(notesDir, { recursive: true });
  await fs.writeFile(path.join(notesDir, 'hello.md'), '# Hello Lumen\n\nCoffee brewing recipe at 92C.', 'utf8');

  const store = new Store(path.join(dir, 'lumen.db'));
  const embedderRef = { current: createFakeEmbedder() };
  const config = { folders: [], port: 0, model: 'fake', hfEndpoint: null };
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedderRef.current,
    getFolders: () => [notesDir, ...config.folders],
  });
  await indexer.indexAll();

  const server = createServer({
    store,
    indexer,
    embedderRef,
    config,
    saveConfig: () => {},
    notesDir,
    webDir: path.join(REPO_ROOT, 'web'),
    brandDir: path.join(REPO_ROOT, 'brand'),
    reloadEmbedder: async () => embedderRef.current,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const statusRes = await fetch(`${baseUrl}/api/status`);
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(statusRes.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(statusRes.headers.get('referrer-policy'), 'no-referrer');
    const statusJson = await statusRes.json();
    assert.equal(statusJson.stats.docs, 1);

    // HTML CSP + ETag 304 + gzip compression on static assets
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok(String(htmlRes.headers.get('content-security-policy') || '').includes("script-src 'self'"));
    const etag = htmlRes.headers.get('etag');
    assert.ok(etag);
    const notModRes = await fetch(`${baseUrl}/`, { headers: { 'If-None-Match': etag } });
    assert.equal(notModRes.status, 304);

    const jsGzip = await rawHttpRequest({
      port,
      reqPath: '/app.js',
      headers: { Host: `127.0.0.1:${port}`, 'Accept-Encoding': 'gzip' },
    });
    assert.equal(jsGzip.status, 200);

    const searchRes = await fetch(`${baseUrl}/api/search?q=coffee`);
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.ok(searchJson.results.length >= 1);
    assert.equal(searchJson.results[0].title, 'Hello Lumen');
    assert.equal(searchJson.results[0].source, 'note');

    // Non-image docId on /api/thumb returns 404
    const thumbNonImg = await fetch(`${baseUrl}/api/thumb?docId=${searchJson.results[0].docId}`);
    assert.equal(thumbNonImg.status, 404);

    // Host header validation (DNS rebinding guard)
    const evilHost = await rawHttpRequest({ port, headers: { Host: 'evil.com' } });
    assert.equal(evilHost.status, 403);

    // Path traversal blocked
    const traversal = await rawHttpRequest({ port, reqPath: '/../package.json', headers: { Host: `127.0.0.1:${port}` } });
    assert.equal(traversal.status, 404);

    // Locale library static serving and path traversal guard
    const manifestRes = await fetch(`${baseUrl}/locales/manifest.json`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.ok(Array.isArray(manifest.locales) && manifest.locales.length >= 10);
    const jaRes = await fetch(`${baseUrl}/locales/ja.json`);
    assert.equal(jaRes.status, 200);
    const localeTraversal = await rawHttpRequest({
      port,
      reqPath: '/locales/../package.json',
      headers: { Host: `127.0.0.1:${port}` },
    });
    assert.equal(localeTraversal.status, 404);

    // Non-JSON POST rejected
    const badCt = await rawHttpRequest({
      port,
      method: 'POST',
      reqPath: '/api/notes',
      headers: { Host: `127.0.0.1:${port}`, 'Content-Type': 'text/plain' },
      body: 'hello',
    });
    assert.equal(badCt.status, 415);

    // Create quick note and search for it
    const noteRes = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Remember obsidian vault sync check' }),
    });
    assert.equal(noteRes.status, 201);

    const noteSearch = await fetch(`${baseUrl}/api/search?q=obsidian`).then((r) => r.json());
    assert.ok(noteSearch.results.some((r) => r.snippet.includes('obsidian')));

    // Source filtering
    const noteOnly = await fetch(`${baseUrl}/api/search?q=coffee&source=note`).then((r) => r.json());
    assert.ok(noteOnly.results.length >= 1);
    assert.ok(noteOnly.results.every((r) => r.source === 'note'));
    const shotOnly = await fetch(`${baseUrl}/api/search?q=coffee&source=screenshot`).then((r) => r.json());
    assert.equal(shotOnly.results.length, 0);

    // In-app document preview API
    const docId = searchJson.results[0].docId;
    const docRes = await fetch(`${baseUrl}/api/doc?docId=${docId}`);
    assert.equal(docRes.status, 200);
    const docJson = await docRes.json();
    assert.equal(docJson.docId, docId);
    assert.equal(docJson.source, 'note');
    assert.equal(docJson.canDelete, true);
    assert.ok(docJson.text.includes('Coffee brewing recipe at 92C'));

    const missingDoc = await fetch(`${baseUrl}/api/doc?docId=999999`);
    assert.equal(missingDoc.status, 404);

    // Related memories endpoint
    const relRes = await fetch(`${baseUrl}/api/related?docId=${docId}&limit=5`);
    assert.equal(relRes.status, 200);
    const relJson = await relRes.json();
    assert.equal(relJson.docId, docId);
    assert.ok(Array.isArray(relJson.results));
    assert.ok(!relJson.results.some((r) => r.docId === docId));
    const missingRel = await fetch(`${baseUrl}/api/related?docId=999999`);
    assert.equal(missingRel.status, 404);

    // Recent memories endpoint
    const recentRes = await fetch(`${baseUrl}/api/recent?limit=5&source=note`);
    assert.equal(recentRes.status, 200);
    const recentJson = await recentRes.json();
    assert.ok(recentJson.results.length >= 2);
    assert.ok(recentJson.results.every((r) => r.source === 'note'));

    // External indexed file cannot be deleted via DELETE /api/doc
    const extDir = path.join(dir, 'external');
    await fs.mkdir(extDir, { recursive: true });
    const extFile = path.join(extDir, 'readonly.md');
    await fs.writeFile(extFile, '# External\n\nProtected user file outside notesDir.', 'utf8');
    config.folders.push(extDir);
    await indexer.indexAll();
    const extDoc = store.getDoc(extFile);
    const extDocMeta = await fetch(`${baseUrl}/api/doc?docId=${extDoc.id}`).then((r) => r.json());
    assert.equal(extDocMeta.canDelete, false);
    const denyDel = await fetch(`${baseUrl}/api/doc?docId=${extDoc.id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(denyDel.status, 403);

    // Quick Note inside notesDir can be deleted cleanly
    const createdNote = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Disposable temporary quick note' }),
    }).then((r) => r.json());
    const delOk = await fetch(`${baseUrl}/api/doc?docId=${createdNote.docId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(delOk.status, 200);
    const goneRes = await fetch(`${baseUrl}/api/doc?docId=${createdNote.docId}`);
    assert.equal(goneRes.status, 404);

    // Web Clipper extension API & strict CORS/Origin boundary
    const extOrigin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
    const preflightOk = await rawHttpRequest({
      port,
      method: 'OPTIONS',
      reqPath: '/api/clip',
      headers: { Host: `127.0.0.1:${port}`, Origin: extOrigin },
    });
    assert.equal(preflightOk.status, 204);

    const preflightEvil = await rawHttpRequest({
      port,
      method: 'OPTIONS',
      reqPath: '/api/clip',
      headers: { Host: `127.0.0.1:${port}`, Origin: 'https://evil.example.com' },
    });
    assert.equal(preflightEvil.status, 403);

    const pingExt = await fetch(`${baseUrl}/api/clip/ping`, {
      headers: { Origin: extOrigin },
    });
    assert.equal(pingExt.status, 200);
    assert.equal(pingExt.headers.get('access-control-allow-origin'), extOrigin);
    const pingJson = await pingExt.json();
    assert.equal(pingJson.ok, true);

    const clipOk = await fetch(`${baseUrl}/api/clip`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: extOrigin,
        'X-Lumen-Clipper': '1.1.0',
      },
      body: JSON.stringify({
        title: 'Clipped Article',
        url: 'https://example.com/clipped',
        content: 'Web clipper article body saved locally.',
        tags: ['clip', 'local'],
      }),
    });
    assert.equal(clipOk.status, 201);
    assert.equal(clipOk.headers.get('access-control-allow-origin'), extOrigin);
    const clipJson = await clipOk.json();
    assert.equal(clipJson.source, 'clip');
    assert.ok(clipJson.docId > 0);

    const clipSearch = await fetch(`${baseUrl}/api/search?q=clipper&source=clip`).then((r) => r.json());
    assert.ok(clipSearch.results.some((r) => r.docId === clipJson.docId && r.source === 'clip'));

    const clipDoc = await fetch(`${baseUrl}/api/doc?docId=${clipJson.docId}`).then((r) => r.json());
    assert.equal(clipDoc.source, 'clip');
    assert.equal(clipDoc.canDelete, true);

    // Reject evil web origin on /api/clip
    const clipEvil = await fetch(`${baseUrl}/api/clip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example.com' },
      body: JSON.stringify({ title: 'Bad', url: 'https://evil.example.com', content: 'nope' }),
    });
    assert.equal(clipEvil.status, 403);

    // Reject dangerous URL scheme
    const clipBadUrl = await fetch(`${baseUrl}/api/clip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: extOrigin },
      body: JSON.stringify({ title: 'Bad URL', url: 'javascript:alert(1)', content: 'nope' }),
    });
    assert.equal(clipBadUrl.status, 400);

    // Extension origins MUST be blocked on non-clip mutation routes
    const extDelDenied = await fetch(`${baseUrl}/api/doc?docId=${clipJson.docId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Origin: extOrigin },
      body: '{}',
    });
    assert.equal(extDelDenied.status, 403);

    const extFolderDenied = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: extOrigin },
      body: JSON.stringify({ path: dir }),
    });
    assert.equal(extFolderDenied.status, 403);

    // Tags and Knowledge Graph endpoints
    const tagsRes = await fetch(`${baseUrl}/api/tags?limit=10`);
    assert.equal(tagsRes.status, 200);
    const tagsJson = await tagsRes.json();
    assert.ok(Array.isArray(tagsJson.tags));
    assert.ok(tagsJson.tags.some((t) => t.tag === 'clip' || t.tag === 'local'));

    const graphRes = await fetch(`${baseUrl}/api/graph?maxNodes=20`);
    assert.equal(graphRes.status, 200);
    const graphJson = await graphRes.json();
    assert.ok(Array.isArray(graphJson.nodes) && graphJson.nodes.length >= 2);
    assert.ok(Array.isArray(graphJson.edges));

    // In-app editor PUT /api/doc (allowed for built-in note/clip, blocked for external & extension origin)
    const editOk = await fetch(`${baseUrl}/api/doc?docId=${clipJson.docId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '# Clipped Updated\n\nEdited inline with #updatedtag.' }),
    });
    assert.equal(editOk.status, 200);
    const editJson = await editOk.json();
    assert.equal(editJson.canEdit, true);
    assert.equal(editJson.title, 'Clipped Updated');
    assert.ok(editJson.tags.includes('updatedtag'));

    const editExtFileDenied = await fetch(`${baseUrl}/api/doc?docId=${extDoc.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '# Hacked' }),
    });
    assert.equal(editExtFileDenied.status, 403);

    const editFromExtensionDenied = await fetch(`${baseUrl}/api/doc?docId=${clipJson.docId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Origin: extOrigin },
      body: JSON.stringify({ text: '# From Extension' }),
    });
    assert.equal(editFromExtensionDenied.status, 403);

    // Export & Import endpoints + security checks
    const exportRes = await fetch(`${baseUrl}/api/export`);
    assert.equal(exportRes.status, 200);
    assert.ok(String(exportRes.headers.get('content-disposition') || '').includes('attachment;'));
    const exportJson = await exportRes.json();
    assert.equal(exportJson.schema, 'lumen-export-v1');
    assert.ok(exportJson.count >= 2);

    const dryImport = await fetch(`${baseUrl}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dryRun: true,
        payload: {
          schema: 'lumen-export-v1',
          documents: [
            ...exportJson.documents,
            { title: 'Brand New Restored Note', source: 'note', text: '# Brand New\n\nRestored via API.' },
          ],
        },
      }),
    });
    assert.equal(dryImport.status, 200);
    const dryJson = await dryImport.json();
    assert.equal(dryJson.dryRun, true);
    assert.equal(dryJson.imported, 1);
    assert.equal(dryJson.skipped, exportJson.documents.length);

    const realImport = await fetch(`${baseUrl}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        payload: {
          schema: 'lumen-export-v1',
          documents: [
            { title: 'Brand New Restored Note', source: 'note', text: '# Brand New\n\nRestored via API.' },
          ],
        },
      }),
    });
    assert.equal(realImport.status, 201);
    const realImportJson = await realImport.json();
    assert.equal(realImportJson.imported, 1);

    const badImport = await fetch(`${baseUrl}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload: { schema: 'nope', documents: [] } }),
    });
    assert.equal(badImport.status, 400);

    const extImportDenied = await fetch(`${baseUrl}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: extOrigin },
      body: JSON.stringify({ payload: exportJson }),
    });
    assert.equal(extImportDenied.status, 403);

    // Pinned memories API & security guard
    const pinOk = await fetch(`${baseUrl}/api/pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docId, pinned: true }),
    });
    assert.equal(pinOk.status, 200);
    const pinJson = await pinOk.json();
    assert.equal(pinJson.pinned, true);

    const pinnedDoc = await fetch(`${baseUrl}/api/doc?docId=${docId}`).then((r) => r.json());
    assert.equal(pinnedDoc.pinned, true);

    const pinnedRecent = await fetch(`${baseUrl}/api/recent?pinned=1`).then((r) => r.json());
    assert.ok(pinnedRecent.results.length >= 1);
    assert.equal(pinnedRecent.results[0].docId, docId);
    assert.equal(pinnedRecent.results[0].pinned, true);

    const pinnedSearch = await fetch(`${baseUrl}/api/search?q=pinned:true`).then((r) => r.json());
    assert.ok(pinnedSearch.results.some((r) => r.docId === docId));

    const extPinDenied = await fetch(`${baseUrl}/api/pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: extOrigin },
      body: JSON.stringify({ docId, pinned: false }),
    });
    assert.equal(extPinDenied.status, 403);

    // Daily Note API & security guard
    const daily1 = await fetch(`${baseUrl}/api/daily`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-21' }),
    });
    assert.equal(daily1.status, 201);
    const daily1Json = await daily1.json();
    assert.equal(daily1Json.created, true);
    assert.equal(daily1Json.date, '2026-12-21');

    const daily2 = await fetch(`${baseUrl}/api/daily`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-21' }),
    });
    assert.equal(daily2.status, 200);
    const daily2Json = await daily2.json();
    assert.equal(daily2Json.created, false);
    assert.equal(daily2Json.docId, daily1Json.docId);

    const extDailyDenied = await fetch(`${baseUrl}/api/daily`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: extOrigin },
      body: JSON.stringify({ date: '2026-12-21' }),
    });
    assert.equal(extDailyDenied.status, 403);

    // Backlinks & direct wikilink resolution endpoints
    const targetDoc = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '# Target Hub\n\nDestination note for links.' }),
    }).then((r) => r.json());
    const sourceDoc = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '# Source Note\n\nLinks directly to [[Target Hub]].' }),
    }).then((r) => r.json());

    const blRes = await fetch(`${baseUrl}/api/backlinks?docId=${targetDoc.docId}`);
    assert.equal(blRes.status, 200);
    const blJson = await blRes.json();
    assert.ok(blJson.backlinks.some((b) => b.docId === sourceDoc.docId));

    const resolveHit = await fetch(`${baseUrl}/api/resolve-link?target=${encodeURIComponent('Target Hub')}`).then((r) => r.json());
    assert.equal(resolveHit.match?.docId, targetDoc.docId);

    const resolveMiss = await fetch(`${baseUrl}/api/resolve-link?target=missing-note-xyz`).then((r) => r.json());
    assert.equal(resolveMiss.match, null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.close();
    removeTempDir(dir);
  }
});

test('startLumenServer boots cleanly, exposes plugins in /api/status, and shuts down', async () => {
  const home = createTempDir('app-boot');
  const app = await startLumenServer({
    port: 0,
    customHome: home,
    openBrowser: false,
    autoIndex: false,
    watch: false,
  });
  try {
    const status = await fetch(`${app.url}/api/status`).then((r) => r.json());
    assert.equal(status.plugins.count, 0);
    assert.deepEqual(status.plugins.names, []);
  } finally {
    await app.close();
    removeTempDir(home);
  }
});

test('HTTP server LLM status, SSRF guard, JSON ask, and SSE streaming ask', async () => {
  const dir = createTempDir('server-llm');
  const notesDir = path.join(dir, 'notes');
  await fs.mkdir(notesDir, { recursive: true });
  await fs.writeFile(path.join(notesDir, 'coffee.md'), '# Coffee Notes\n\nPour-over water temperature is 92C.', 'utf8');

  const mock = await startMockOllama();
  const store = new Store(path.join(dir, 'lumen.db'));
  const embedderRef = { current: createFakeEmbedder() };
  const config = {
    folders: [],
    port: 0,
    model: 'fake',
    hfEndpoint: null,
    llm: { baseUrl: mock.baseUrl, model: null, maxSources: 4 },
  };
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedderRef.current,
    getFolders: () => [notesDir],
  });
  await indexer.indexAll();

  const server = createServer({
    store,
    indexer,
    embedderRef,
    config,
    saveConfig: () => {},
    notesDir,
    webDir: path.join(REPO_ROOT, 'web'),
    brandDir: path.join(REPO_ROOT, 'brand'),
    reloadEmbedder: async () => embedderRef.current,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const llmStatus = await fetch(`${baseUrl}/api/llm/status`).then((r) => r.json());
    assert.equal(llmStatus.state, 'ready');
    assert.equal(llmStatus.activeModel, 'qwen2.5:3b');

    // Remote non-loopback Ollama URL rejected by default
    const badUrlRes = await fetch(`${baseUrl}/api/llm/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl: 'http://evil.example:11434' }),
    });
    assert.equal(badUrlRes.status, 400);

    // Non-streaming JSON ask with multi-turn history forwarding
    const jsonAskRes = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'coffee temperature',
        history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }],
        stream: false,
      }),
    });
    assert.equal(jsonAskRes.status, 200);
    const jsonAsk = await jsonAskRes.json();
    assert.equal(jsonAsk.model, 'qwen2.5:3b');
    assert.ok(jsonAsk.answer.includes('92°C'));
    assert.ok(jsonAsk.sources.length >= 1);
    assert.deepEqual(jsonAsk.cited, [1]);
    assert.ok(mock.requests[0].messages.some((m) => m.role === 'assistant' && m.content === 'hello'));

    // Streaming SSE ask
    const sseRes = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'coffee', stream: true }),
    });
    assert.equal(sseRes.status, 200);
    assert.ok(String(sseRes.headers.get('content-type')).includes('text/event-stream'));
    const sseText = await sseRes.text();
    assert.ok(sseText.includes('event: sources'));
    assert.ok(sseText.includes('event: token'));
    assert.ok(sseText.includes('event: done'));

    // Filter-aware RAG returns empty sources when filter matches nothing
    const filteredAsk = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'coffee', source: 'screenshot', stream: false }),
    }).then((r) => r.json());
    assert.equal(filteredAsk.sources.length, 0);

    // Switch to OpenAI-compatible provider (LM Studio / llama.cpp) and stream SSE
    const openAiMock = await startMockOpenAi();
    try {
      const badProvider = await fetch(`${baseUrl}/api/llm/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'cloud-xyz' }),
      });
      assert.equal(badProvider.status, 400);

      const switchRes = await fetch(`${baseUrl}/api/llm/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openai', baseUrl: openAiMock.baseUrl }),
      });
      assert.equal(switchRes.status, 200);
      const switchJson = await switchRes.json();
      assert.equal(switchJson.provider, 'openai');
      assert.equal(switchJson.state, 'ready');
      assert.equal(switchJson.activeModel, 'qwen2.5-7b-instruct');

      const oaiAskRes = await fetch(`${baseUrl}/api/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'coffee temperature', stream: false }),
      });
      assert.equal(oaiAskRes.status, 200);
      const oaiAsk = await oaiAskRes.json();
      assert.equal(oaiAsk.model, 'qwen2.5-7b-instruct');
      assert.ok(oaiAsk.answer.includes('92°C'));
    } finally {
      await openAiMock.close();
    }
  } finally {
    await new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(resolve);
    });
    await mock.close();
    store.close();
    removeTempDir(dir);
  }
});
