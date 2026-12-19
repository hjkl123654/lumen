import { DEFAULT_OLLAMA_URL } from '../config.js';

const EMBED_MODEL_RE = /(embed|bge-|e5-|minilm|nomic-embed|mxbai-embed|snowflake-arctic-embed)/i;

export function isLikelyEmbeddingModel(name) {
  return EMBED_MODEL_RE.test(String(name || ''));
}

function cleanBaseUrl(baseUrl) {
  return String(baseUrl || DEFAULT_OLLAMA_URL).trim().replace(/\/+$/, '');
}

export async function checkOllama({ baseUrl = DEFAULT_OLLAMA_URL, timeoutMs = 2500 } = {}) {
  const url = cleanBaseUrl(baseUrl);
  let res;
  try {
    res = await fetch(`${url}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return {
      ok: false,
      state: 'offline',
      baseUrl: url,
      models: [],
      defaultModel: null,
      message: `Ollama is not running at ${url}. Start Ollama (ollama serve) to enable local AI Q&A.`,
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      state: 'error',
      baseUrl: url,
      models: [],
      defaultModel: null,
      message: `Ollama returned HTTP ${res.status}`,
    };
  }

  let data;
  try {
    data = await res.json();
  } catch {
    return {
      ok: false,
      state: 'error',
      baseUrl: url,
      models: [],
      defaultModel: null,
      message: 'Ollama returned invalid JSON from /api/tags',
    };
  }

  const models = Array.isArray(data?.models)
    ? data.models
        .filter((m) => m && typeof m.name === 'string' && m.name.trim())
        .map((m) => ({
          name: m.name.trim(),
          size: typeof m.size === 'number' ? m.size : null,
          modifiedAt: m.modified_at || null,
          isEmbedding: isLikelyEmbeddingModel(m.name),
        }))
    : [];

  const chatModel = models.find((m) => !m.isEmbedding) || null;
  if (!chatModel) {
    return {
      ok: true,
      state: 'no-models',
      baseUrl: url,
      models,
      defaultModel: null,
      message: 'Ollama is running, but no chat model is installed. Run e.g. "ollama pull qwen2.5:3b".',
    };
  }

  return {
    ok: true,
    state: 'ready',
    baseUrl: url,
    models,
    defaultModel: chatModel.name,
    message: 'Ollama ready',
  };
}

export async function* streamOllamaChat({
  baseUrl = DEFAULT_OLLAMA_URL,
  model,
  messages,
  signal = null,
  options = {},
}) {
  const url = cleanBaseUrl(baseUrl);
  const fetchOpts = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      options: { temperature: 0.2, ...options },
    }),
  };
  if (signal) fetchOpts.signal = signal;

  let res;
  try {
    res = await fetch(`${url}/api/chat`, fetchOpts);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    const e = new Error(`Could not connect to Ollama at ${url}. Start Ollama with "ollama serve".`);
    e.state = 'offline';
    throw e;
  }

  if (!res.ok) {
    let errMsg = `Ollama returned HTTP ${res.status}`;
    try {
      const parsed = await res.json();
      if (parsed?.error) errMsg = String(parsed.error);
    } catch {
      // ignore non-JSON error bodies
    }
    const e = new Error(errMsg);
    e.state = 'error';
    throw e;
  }

  if (!res.body) {
    throw new Error('Ollama response body is empty');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let nlIdx;
      while ((nlIdx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nlIdx).trim();
        buffer = buffer.slice(nlIdx + 1);
        if (!line) continue;
        const obj = JSON.parse(line);
        yield {
          delta: obj?.message?.content || '',
          done: Boolean(obj?.done),
          model: obj?.model || model,
          evalCount: obj?.eval_count ?? null,
          totalDuration: obj?.total_duration ?? null,
        };
      }
    }

    buffer += decoder.decode();
    const tail = buffer.trim();
    if (tail) {
      const obj = JSON.parse(tail);
      yield {
        delta: obj?.message?.content || '',
        done: Boolean(obj?.done),
        model: obj?.model || model,
        evalCount: obj?.eval_count ?? null,
        totalDuration: obj?.total_duration ?? null,
      };
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore release errors
    }
  }
}
