import { DEFAULT_OLLAMA_URL, DEFAULT_OPENAI_URL } from '../config.js';
import { checkOllama, streamOllamaChat } from './ollama.js';
import { checkOpenAiCompat, streamOpenAiChat } from './openai.js';

export function normalizeLlmProvider(provider) {
  return String(provider || '').trim().toLowerCase() === 'openai' ? 'openai' : 'ollama';
}

export async function checkLlm({
  provider = 'ollama',
  baseUrl,
  apiKey = null,
  timeoutMs = 2500,
} = {}) {
  const effProvider = normalizeLlmProvider(provider);
  if (effProvider === 'openai') {
    return checkOpenAiCompat({
      baseUrl: baseUrl || DEFAULT_OPENAI_URL,
      apiKey,
      timeoutMs,
    });
  }
  const res = await checkOllama({
    baseUrl: baseUrl || DEFAULT_OLLAMA_URL,
    timeoutMs,
  });
  return { provider: 'ollama', ...res };
}

export async function* streamLlmChat({
  provider = 'ollama',
  baseUrl,
  apiKey = null,
  model,
  messages,
  signal = null,
  options = {},
}) {
  const effProvider = normalizeLlmProvider(provider);
  if (effProvider === 'openai') {
    yield* streamOpenAiChat({
      baseUrl: baseUrl || DEFAULT_OPENAI_URL,
      apiKey,
      model,
      messages,
      signal,
      options,
    });
    return;
  }
  yield* streamOllamaChat({
    baseUrl: baseUrl || DEFAULT_OLLAMA_URL,
    model,
    messages,
    signal,
    options,
  });
}
