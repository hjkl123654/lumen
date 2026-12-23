import { DEFAULT_OPENAI_URL } from '../config.js';
import { isLikelyEmbeddingModel } from './ollama.js';

function cleanBaseUrl(baseUrl) {
  return String(baseUrl || DEFAULT_OPENAI_URL).trim().replace(/\/+$/, '');
}

function toV1Base(baseUrl) {
  const url = cleanBaseUrl(baseUrl);
  return /\/v1$/i.test(url) ? url : `${url}/v1`;
}

function authHeaders(apiKey, extra = {}) {
  const headers = { ...extra };
  if (typeof apiKey === 'string' && apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  return headers;
}

export async function checkOpenAiCompat({
  baseUrl = DEFAULT_OPENAI_URL,
  apiKey = null,
  timeoutMs = 2500,
} = {}) {
  const url = cleanBaseUrl(baseUrl);
  const v1Base = toV1Base(url);
  let res;
  try {
    res = await fetch(`${v1Base}/models`, {
      method: 'GET',
      headers: authHeaders(apiKey),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return {
      ok: false,
      state: 'offline',
      provider: 'openai',
      baseUrl: url,
      models: [],
      defaultModel: null,
      message: `OpenAI-compatible server is not running at ${url}. Start LM Studio / llama.cpp to enable local AI Q&A.`,
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      state: 'error',
      provider: 'openai',
      baseUrl: url,
      models: [],
      defaultModel: null,
      message: `OpenAI-compatible server returned HTTP ${res.status}`,
    };
  }

  let data;
  try {
    data = await res.json();
  } catch {
    return {
      ok: false,
      state: 'error',
      provider: 'openai',
      baseUrl: url,
      models: [],
      defaultModel: null,
      message: 'OpenAI-compatible server returned invalid JSON from /v1/models',
    };
  }

  const models = Array.isArray(data?.data)
    ? data.data
        .filter((m) => m && typeof m.id === 'string' && m.id.trim())
        .map((m) => ({
          name: m.id.trim(),
          size: null,
          modifiedAt: typeof m.created === 'number' ? new Date(m.created * 1000).toISOString() : null,
          isEmbedding: isLikelyEmbeddingModel(m.id),
        }))
    : [];

  const chatModel = models.find((m) => !m.isEmbedding) || null;
  if (!chatModel) {
    return {
      ok: true,
      state: 'no-models',
      provider: 'openai',
      baseUrl: url,
      models,
      defaultModel: null,
      message: 'OpenAI-compatible server is running, but no chat model is loaded.',
    };
  }

  return {
    ok: true,
    state: 'ready',
    provider: 'openai',
    baseUrl: url,
    models,
    defaultModel: chatModel.name,
    message: 'OpenAI-compatible server ready',
  };
}

export async function* streamOpenAiChat({
  baseUrl = DEFAULT_OPENAI_URL,
  apiKey = null,
  model,
  messages,
  signal = null,
  options = {},
}) {
  const url = cleanBaseUrl(baseUrl);
  const v1Base = toV1Base(url);
  const fetchOpts = {
    method: 'POST',
    headers: authHeaders(apiKey, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      temperature: 0.2,
      ...options,
    }),
  };
  if (signal) fetchOpts.signal = signal;

  let res;
  try {
    res = await fetch(`${v1Base}/chat/completions`, fetchOpts);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    const e = new Error(`Could not connect to OpenAI-compatible server at ${url}.`);
    e.state = 'offline';
    throw e;
  }

  if (!res.ok) {
    let errMsg = `OpenAI-compatible server returned HTTP ${res.status}`;
    try {
      const parsed = await res.json();
      const msg = parsed?.error?.message || parsed?.error;
      if (msg) errMsg = String(msg);
    } catch {
      // ignore non-JSON error bodies
    }
    const e = new Error(errMsg);
    e.state = 'error';
    throw e;
  }

  if (!res.body) {
    throw new Error('OpenAI-compatible response body is empty');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const processLine = (rawLine) => {
    const line = rawLine.trim();
    if (!line || line.startsWith(':')) return null;
    if (!line.startsWith('data:')) return null;
    const payload = line.slice(5).trim();
    if (!payload) return null;
    if (payload === '[DONE]') return { stop: true };
    const obj = JSON.parse(payload);
    const choice = obj?.choices?.[0];
    return {
      stop: false,
      chunk: {
        delta: choice?.delta?.content || '',
        done: Boolean(choice?.finish_reason),
        model: obj?.model || model,
      },
    };
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const resLine = processLine(rawLine);
        if (!resLine) continue;
        if (resLine.stop) return;
        yield resLine.chunk;
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      const resLine = processLine(buffer);
      if (resLine && !resLine.stop) {
        yield resLine.chunk;
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore release errors
    }
  }
}
