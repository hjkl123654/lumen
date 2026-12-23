import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Indexer } from '../src/indexer.js';
import { checkOpenAiCompat } from '../src/llm/openai.js';
import { checkLlm, normalizeLlmProvider } from '../src/llm/provider.js';
import { askMemory, askMemoryStream } from '../src/llm/qa.js';
import { Store } from '../src/store.js';
import { createFakeEmbedder, createTempDir, removeTempDir, startMockOpenAi } from './helpers.js';

test('normalizeLlmProvider defaults safely to ollama and accepts openai', () => {
  assert.equal(normalizeLlmProvider('openai'), 'openai');
  assert.equal(normalizeLlmProvider('OpenAI'), 'openai');
  assert.equal(normalizeLlmProvider('ollama'), 'ollama');
  assert.equal(normalizeLlmProvider('unknown'), 'ollama');
  assert.equal(normalizeLlmProvider(undefined), 'ollama');
});

test('checkOpenAiCompat handles ready, /v1 suffix, no-models, auth header, and offline states', async () => {
  const mock = await startMockOpenAi();
  try {
    const st = await checkOpenAiCompat({ baseUrl: mock.baseUrl, apiKey: 'sk-local-test' });
    assert.equal(st.ok, true);
    assert.equal(st.state, 'ready');
    assert.equal(st.provider, 'openai');
    assert.equal(st.defaultModel, 'qwen2.5-7b-instruct');
    assert.equal(st.models[0].isEmbedding, true);
    assert.equal(mock.headersSeen[0].authorization, 'Bearer sk-local-test');

    // Explicit /v1 suffix should not double into /v1/v1/models
    const stV1 = await checkLlm({ provider: 'openai', baseUrl: `${mock.baseUrl}/v1` });
    assert.equal(stV1.state, 'ready');
    assert.equal(stV1.defaultModel, 'qwen2.5-7b-instruct');
  } finally {
    await mock.close();
  }

  const embedOnly = await startMockOpenAi({
    models: [{ id: 'nomic-embed-text-v1.5', created: 1733011200 }],
  });
  try {
    const st = await checkOpenAiCompat({ baseUrl: embedOnly.baseUrl });
    assert.equal(st.ok, true);
    assert.equal(st.state, 'no-models');
    assert.equal(st.defaultModel, null);
  } finally {
    await embedOnly.close();
  }

  const offline = await checkOpenAiCompat({ baseUrl: embedOnly.baseUrl, timeoutMs: 800 });
  assert.equal(offline.ok, false);
  assert.equal(offline.state, 'offline');
});

test('askMemoryStream and askMemory work with OpenAI-compatible SSE streaming provider', async () => {
  const dir = createTempDir('openai-qa');
  const notesDir = path.join(dir, 'notes');
  await fs.mkdir(notesDir, { recursive: true });
  await fs.writeFile(path.join(notesDir, 'coffee.md'), '# Pour-Over Coffee\n\nBrew at 92C with 1:15.5 ratio.', 'utf8');

  const store = new Store(path.join(dir, 'lumen.db'));
  const embedder = createFakeEmbedder();
  const indexer = new Indexer({
    store,
    getEmbedder: () => embedder,
    getFolders: () => [notesDir],
  });
  await indexer.indexAll();

  const mock = await startMockOpenAi();
  try {
    const events = [];
    for await (const ev of askMemoryStream({
      store,
      embedder,
      query: 'coffee brew temperature',
      provider: 'openai',
      baseUrl: mock.baseUrl,
      apiKey: 'local-key-123',
      maxSources: 2,
      resolveSource: () => 'note',
    })) {
      events.push(ev);
    }

    assert.equal(events[0].type, 'sources');
    const tokens = events.filter((e) => e.type === 'token');
    assert.equal(tokens.length, 3);
    const done = events.at(-1);
    assert.equal(done.type, 'done');
    assert.equal(done.model, 'qwen2.5-7b-instruct');
    assert.equal(done.answer, 'Based on your note: 92°C [1].');
    assert.deepEqual(done.cited, [1]);

    assert.ok(mock.requests[0].messages[1].content.includes('92C'));
    assert.ok(mock.headersSeen.some((h) => h.url === '/v1/chat/completions' && h.authorization === 'Bearer local-key-123'));

    const res = await askMemory({
      store,
      embedder,
      query: 'coffee',
      mode: 'summarize',
      provider: 'openai',
      baseUrl: mock.baseUrl,
      maxSources: 2,
    });
    assert.equal(res.model, 'qwen2.5-7b-instruct');
    assert.ok(mock.requests[1].messages[0].content.includes('Summarize'));
  } finally {
    await mock.close();
    store.close();
    removeTempDir(dir);
  }
});
