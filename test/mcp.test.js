import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import test from 'node:test';
import { Indexer } from '../src/indexer.js';
import { createMcpHandler } from '../src/mcp.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir, REPO_ROOT } from './helpers.js';

test('MCP handler supports initialize, ping, 6 tools, resources, and error codes', async () => {
  const dir = createTempDir('mcp-unit');
  const notesDir = path.join(dir, 'notes');
  await fs.mkdir(notesDir, { recursive: true });
  await fs.writeFile(
    path.join(notesDir, 'privacy.md'),
    '# Local Privacy\n\nLumen keeps your private notes offline in SQLite.',
    'utf8'
  );
  await fs.writeFile(
    path.join(notesDir, 'sqlite.md'),
    '# SQLite Notes\n\nOffline SQLite FTS5 trigram keeps search instant.',
    'utf8'
  );

  const store = new Store(path.join(dir, 'lumen.db'));
  const embedderRef = { current: createFakeEmbedder() };
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedderRef.current,
    getFolders: () => [notesDir],
  });
  await indexer.indexAll();

  const handle = createMcpHandler({
    store,
    embedderRef,
    indexer,
    notesDir,
    config: { folders: [], model: 'fake' },
    pluginState: { plugins: [] },
    version: '0.4.0',
  });

  try {
    const init = await handle({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', clientInfo: { name: 'test', version: '1.0' } },
    });
    assert.equal(init.result.protocolVersion, '2025-03-26');
    assert.equal(init.result.serverInfo.name, 'lumen');
    assert.equal(init.result.serverInfo.version, '0.4.0');

    // Notification returns null
    const notif = await handle({ jsonrpc: '2.0', method: 'notifications/initialized' });
    assert.equal(notif, null);

    const ping = await handle({ jsonrpc: '2.0', id: 2, method: 'ping' });
    assert.deepEqual(ping.result, {});

    const toolList = await handle({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    const toolNames = toolList.result.tools.map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      'add_note',
      'get_backlinks',
      'get_memory',
      'get_or_create_daily_note',
      'list_recent_memories',
      'list_tags',
      'memory_status',
      'pin_memory',
      'related_memories',
      'search_memory',
    ]);

    // 1. memory_status
    const statusRes = await handle({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'memory_status', arguments: {} },
    });
    assert.equal(statusRes.result.isError, false);
    const statusData = JSON.parse(statusRes.result.content[0].text);
    assert.equal(statusData.stats.docs, 2);

    // 2. search_memory
    const searchRes = await handle({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'search_memory', arguments: { query: 'SQLite', limit: 5 } },
    });
    assert.equal(searchRes.result.isError, false);
    const searchData = JSON.parse(searchRes.result.content[0].text);
    assert.ok(searchData.results.length >= 1);
    const firstDocId = searchData.results[0].docId;

    // 3. get_memory
    const getRes = await handle({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'get_memory', arguments: { docId: firstDocId } },
    });
    assert.equal(getRes.result.isError, false);
    const getData = JSON.parse(getRes.result.content[0].text);
    assert.equal(getData.docId, firstDocId);
    assert.ok(getData.text.includes('SQLite'));

    // 4. related_memories
    const relRes = await handle({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name: 'related_memories', arguments: { docId: firstDocId, limit: 3 } },
    });
    assert.equal(relRes.result.isError, false);
    const relData = JSON.parse(relRes.result.content[0].text);
    assert.equal(relData.docId, firstDocId);
    assert.ok(!relData.results.some((r) => r.docId === firstDocId));

    // 5. list_recent_memories
    const recentRes = await handle({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: { name: 'list_recent_memories', arguments: { limit: 5, source: 'note' } },
    });
    assert.equal(recentRes.result.isError, false);
    const recentData = JSON.parse(recentRes.result.content[0].text);
    assert.equal(recentData.results.length, 2);

    // 6. add_note (with #mcptag)
    const addRes = await handle({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'add_note', arguments: { text: '# MCP Note\n\nSaved directly from MCP tool with #mcptag.' } },
    });
    assert.equal(addRes.result.isError, false);
    const addData = JSON.parse(addRes.result.content[0].text);
    assert.ok(addData.docId > 0);
    assert.equal(store.stats().docs, 3);

    // 7. list_tags
    const tagsRes = await handle({
      jsonrpc: '2.0',
      id: 95,
      method: 'tools/call',
      params: { name: 'list_tags', arguments: { limit: 10 } },
    });
    assert.equal(tagsRes.result.isError, false);
    const tagsData = JSON.parse(tagsRes.result.content[0].text);
    assert.equal(tagsData.tags.some((t) => t.tag === 'mcptag'), true);

    // 8. pin_memory + pinned filter
    const pinRes = await handle({
      jsonrpc: '2.0',
      id: 96,
      method: 'tools/call',
      params: { name: 'pin_memory', arguments: { docId: addData.docId, pinned: true } },
    });
    assert.equal(pinRes.result.isError, false);
    const pinData = JSON.parse(pinRes.result.content[0].text);
    assert.equal(pinData.pinned, true);

    const pinnedSearch = await handle({
      jsonrpc: '2.0',
      id: 97,
      method: 'tools/call',
      params: { name: 'search_memory', arguments: { query: 'MCP', pinned: true } },
    });
    assert.equal(pinnedSearch.result.isError, false);
    const pinnedSearchData = JSON.parse(pinnedSearch.result.content[0].text);
    assert.equal(pinnedSearchData.results.length, 1);
    assert.equal(pinnedSearchData.results[0].docId, addData.docId);

    // 9. get_or_create_daily_note (create then reopen idempotently)
    const daily1 = await handle({
      jsonrpc: '2.0',
      id: 98,
      method: 'tools/call',
      params: { name: 'get_or_create_daily_note', arguments: { date: '2026-12-21' } },
    });
    assert.equal(daily1.result.isError, false);
    const d1 = JSON.parse(daily1.result.content[0].text);
    assert.equal(d1.created, true);
    assert.ok(d1.text.includes('#daily'));

    const daily2 = await handle({
      jsonrpc: '2.0',
      id: 99,
      method: 'tools/call',
      params: { name: 'get_or_create_daily_note', arguments: { date: '2026-12-21' } },
    });
    assert.equal(daily2.result.isError, false);
    const d2 = JSON.parse(daily2.result.content[0].text);
    assert.equal(d2.created, false);
    assert.equal(d2.docId, d1.docId);

    // 10. get_backlinks
    const linkNote = await handle({
      jsonrpc: '2.0',
      id: 100,
      method: 'tools/call',
      params: { name: 'add_note', arguments: { text: '# Linking Note\n\nPoints to [[SQLite Notes]].' } },
    });
    const linkData = JSON.parse(linkNote.result.content[0].text);
    const backRes = await handle({
      jsonrpc: '2.0',
      id: 101,
      method: 'tools/call',
      params: { name: 'get_backlinks', arguments: { docId: firstDocId, limit: 10 } },
    });
    assert.equal(backRes.result.isError, false);
    const backData = JSON.parse(backRes.result.content[0].text);
    assert.ok(backData.backlinks.some((b) => b.docId === linkData.docId));

    // resources/list & resources/read
    const resList = await handle({ jsonrpc: '2.0', id: 10, method: 'resources/list' });
    assert.ok(resList.result.resources.length >= 3);
    const targetUri = resList.result.resources[0].uri;

    const resRead = await handle({
      jsonrpc: '2.0',
      id: 11,
      method: 'resources/read',
      params: { uri: targetUri },
    });
    assert.equal(resRead.result.contents[0].uri, targetUri);
    assert.ok(resRead.result.contents[0].text.length > 0);

    const badUri = await handle({
      jsonrpc: '2.0',
      id: 12,
      method: 'resources/read',
      params: { uri: 'file:///etc/passwd' },
    });
    assert.equal(badUri.error.code, -32602);

    const missingUri = await handle({
      jsonrpc: '2.0',
      id: 13,
      method: 'resources/read',
      params: { uri: 'lumen://doc/999999' },
    });
    assert.equal(missingUri.error.code, -32002);

    const unknownMethod = await handle({ jsonrpc: '2.0', id: 14, method: 'nope/unknown' });
    assert.equal(unknownMethod.error.code, -32601);
  } finally {
    store.close();
    removeTempDir(dir);
  }
});

test('lumen mcp stdio subprocess emits strictly valid JSON-RPC on stdout', async () => {
  const home = createTempDir('mcp-stdio');
  const binPath = path.join(REPO_ROOT, 'bin', 'lumen.js');

  const child = spawn(process.execPath, [binPath, 'mcp'], {
    env: { ...process.env, LUMEN_HOME: home },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const rawLines = [];
  const rl = readline.createInterface({ input: child.stdout });
  rl.on('line', (line) => {
    rawLines.push(line);
  });

  try {
    const reqs = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'memory_status', arguments: {} } },
    ];
    for (const r of reqs) {
      child.stdin.write(`${JSON.stringify(r)}\n`);
    }
    child.stdin.end();

    const code = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', resolve);
    });
    assert.equal(code, 0);
    assert.equal(rawLines.length, 3);

    const parsed = rawLines.map((line) => JSON.parse(line));
    assert.equal(parsed[0].id, 1);
    assert.equal(parsed[0].result.serverInfo.name, 'lumen');
    assert.equal(parsed[1].id, 2);
    assert.equal(parsed[1].result.tools.length, 10);
    assert.equal(parsed[2].id, 3);
    assert.equal(parsed[2].result.isError, false);
  } finally {
    rl.close();
    if (!child.killed) child.kill();
    removeTempDir(home);
  }
});
