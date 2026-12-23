import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { isLoopbackUrl } from '../src/config.js';
import { Indexer } from '../src/indexer.js';
import { checkOllama } from '../src/llm/ollama.js';
import { askMemory, askMemoryStream, buildRagMessages, extractCitationIndices, sanitizeHistory } from '../src/llm/qa.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir, startMockOllama } from './helpers.js';

test('isLoopbackUrl allows only local HTTP(S) hosts', () => {
  assert.equal(isLoopbackUrl('http://127.0.0.1:11434'), true);
  assert.equal(isLoopbackUrl('http://localhost:11434/'), true);
  assert.equal(isLoopbackUrl('http://[::1]:11434'), true);
  assert.equal(isLoopbackUrl('https://127.0.0.1:8443'), true);

  assert.equal(isLoopbackUrl('http://evil.example:11434'), false);
  assert.equal(isLoopbackUrl('http://192.168.1.5:11434'), false);
  assert.equal(isLoopbackUrl('file:///etc/passwd'), false);
  assert.equal(isLoopbackUrl('not-a-url'), false);
});

test('extractCitationIndices parses, deduplicates, sorts, and bounds citation numbers', () => {
  assert.deepEqual(extractCitationIndices('参见 [2] 和 [1, 3]，以及重复的 [1] 和越界 [9]', 3), [1, 2, 3]);
  assert.deepEqual(extractCitationIndices('没有引用', 5), []);
  assert.deepEqual(extractCitationIndices('[0] [1]', 0), []);
});

test('checkOllama handles ready, no-models, and offline states', async () => {
  const readyMock = await startMockOllama();
  try {
    const st = await checkOllama({ baseUrl: readyMock.baseUrl });
    assert.equal(st.ok, true);
    assert.equal(st.state, 'ready');
    assert.equal(st.defaultModel, 'qwen2.5:3b');
    assert.equal(st.models[0].isEmbedding, true);
  } finally {
    await readyMock.close();
  }

  const embedOnlyMock = await startMockOllama({
    models: [{ name: 'nomic-embed-text:latest', size: 100 }],
  });
  try {
    const st = await checkOllama({ baseUrl: embedOnlyMock.baseUrl });
    assert.equal(st.ok, true);
    assert.equal(st.state, 'no-models');
    assert.equal(st.defaultModel, null);
  } finally {
    await embedOnlyMock.close();
  }

  // Re-use closed mock URL for offline check
  const offline = await checkOllama({ baseUrl: embedOnlyMock.baseUrl, timeoutMs: 800 });
  assert.equal(offline.ok, false);
  assert.equal(offline.state, 'offline');
});

test('askMemoryStream and askMemory integrate RAG context, streaming tokens, citations, and empty fallback', async () => {
  const dir = createTempDir('ollama-qa');
  const notesDir = path.join(dir, 'notes');
  await fs.mkdir(notesDir, { recursive: true });
  await fs.writeFile(path.join(notesDir, 'coffee.md'), '# 手冲咖啡\n\n使用 92°C 水温和 1:15.5 粉水比冲煮耶加雪菲。', 'utf8');
  await fs.writeFile(path.join(notesDir, 'rust.md'), '# Rust Ownership\n\nEach value has a single owner variable.', 'utf8');

  const store = new Store(path.join(dir, 'lumen.db'));
  const embedder = createFakeEmbedder();
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedder,
    getFolders: () => [notesDir],
  });
  await indexer.indexAll();

  const mock = await startMockOllama();
  try {
    const events = [];
    for await (const ev of askMemoryStream({
      store,
      embedder,
      query: '咖啡水温多少',
      baseUrl: mock.baseUrl,
      maxSources: 2,
      resolveSource: () => 'note',
    })) {
      events.push(ev);
    }

    assert.equal(events[0].type, 'sources');
    assert.ok(events[0].sources.length >= 1);
    const tokens = events.filter((e) => e.type === 'token');
    assert.equal(tokens.length, 3);
    const done = events.at(-1);
    assert.equal(done.type, 'done');
    assert.equal(done.model, 'qwen2.5:3b');
    assert.equal(done.answer, '根据笔记，咖啡建议 92°C 冲煮 [1]。');
    assert.deepEqual(done.cited, [1]);

    // Prompt sent to Ollama includes retrieved context
    const sentMessages = mock.requests[0].messages;
    assert.ok(sentMessages[1].content.includes('92°C'));

    // Summarize mode sets summarize instruction
    const sumRes = await askMemory({
      store,
      embedder,
      query: '咖啡',
      mode: 'summarize',
      baseUrl: mock.baseUrl,
      maxSources: 2,
    });
    assert.equal(sumRes.model, 'qwen2.5:3b');
    assert.ok(mock.requests[1].messages[0].content.includes('Summarize'));

    // Multi-turn follow-up passes prior conversation history cleanly
    const followHistory = sanitizeHistory([
      { role: 'user', content: '咖啡水温多少' },
      { role: 'assistant', content: '建议 92°C [1]。' },
      { role: 'system', content: 'should be stripped' },
    ]);
    assert.equal(followHistory.length, 2);
    const msgsWithHistory = buildRagMessages({
      query: '那粉水比呢',
      sources: [{ index: 1, title: '手冲咖啡', path: 'coffee.md', source: 'note', text: '1:15.5' }],
      history: followHistory,
    });
    assert.equal(msgsWithHistory.length, 4);
    assert.equal(msgsWithHistory[1].role, 'user');
    assert.equal(msgsWithHistory[2].role, 'assistant');

    const followRes = await askMemory({
      store,
      embedder,
      query: '粉水比',
      history: followHistory,
      baseUrl: mock.baseUrl,
      maxSources: 2,
    });
    assert.equal(followRes.model, 'qwen2.5:3b');
    assert.ok(mock.requests[2].messages.some((m) => m.role === 'assistant' && m.content.includes('92°C')));

    // No hits without semantic vectors should skip calling Ollama
    const emptyStore = new Store(path.join(dir, 'empty.db'));
    try {
      const callsBefore = mock.requests.length;
      const emptyRes = await askMemory({
        store: emptyStore,
        embedder: null,
        query: '不存在的关键词xyz',
        baseUrl: mock.baseUrl,
      });
      assert.equal(emptyRes.model, null);
      assert.equal(emptyRes.sources.length, 0);
      assert.equal(mock.requests.length, callsBefore);
    } finally {
      emptyStore.close();
    }
  } finally {
    await mock.close();
    store.close();
    removeTempDir(dir);
  }
});
