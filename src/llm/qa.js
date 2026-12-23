import { DEFAULT_LLM_MAX_SOURCES, DEFAULT_OLLAMA_URL, DEFAULT_OPENAI_URL } from '../config.js';
import { hybridSearch } from '../search.js';
import { checkLlm, normalizeLlmProvider, streamLlmChat } from './provider.js';

const MAX_SOURCE_CHARS = 1400;
const MAX_TOTAL_CONTEXT_CHARS = 6000;

export function extractCitationIndices(text, maxIndex) {
  if (!text || !Number.isInteger(maxIndex) || maxIndex < 1) return [];
  const found = new Set();
  const re = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
  let match;
  while ((match = re.exec(String(text))) !== null) {
    const parts = match[1].split(',');
    for (const part of parts) {
      const n = Number(part.trim());
      if (Number.isInteger(n) && n >= 1 && n <= maxIndex) {
        found.add(n);
      }
    }
  }
  return [...found].sort((a, b) => a - b);
}

export function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  const clean = [];
  for (const entry of history) {
    if (!entry || typeof entry !== 'object') continue;
    const role = entry.role === 'user' || entry.role === 'assistant' ? entry.role : null;
    const content = typeof entry.content === 'string' ? entry.content.trim() : '';
    if (!role || !content) continue;
    clean.push({
      role,
      content: content.length > 1200 ? content.slice(0, 1200) : content,
    });
  }
  return clean.slice(-6);
}

export function buildRagMessages({ query, sources, mode = 'ask', history = [] }) {
  const blocks = [];
  let totalChars = 0;

  for (const s of sources) {
    const remaining = MAX_TOTAL_CONTEXT_CHARS - totalChars;
    if (remaining <= 0) break;

    const rawText = String(s.text || s.snippet || '').trim();
    const budget = Math.min(MAX_SOURCE_CHARS, remaining);
    const content = rawText.length > budget ? `${rawText.slice(0, budget)}…` : rawText;
    totalChars += content.length;

    blocks.push(
      `[${s.index}] Title: ${s.title || 'Untitled'}\nPath: ${s.path}\nSource: ${s.source || 'file'}\nContent:\n${content}`
    );
  }

  const maxIdx = sources.length;
  const modeInstruction = mode === 'summarize'
    ? 'Summarize the retrieved local memory snippets clearly with concise bullet points and inline citations.'
    : 'Answer the user question directly and concisely using only the retrieved local memory snippets.';

  const systemPrompt = [
    'You are Lumen, a strictly local-first AI second brain assistant.',
    'Rules:',
    `1. Answer ONLY using facts explicitly stated in the provided local context snippets [1]..[${maxIdx}]. Do not invent facts.`,
    '2. Reply in the exact same language as the user question (e.g., Chinese, English, Japanese, Korean, Spanish, French, German, Russian, Arabic, etc.).',
    `3. Cite supporting snippets inline right after each claim using bracketed numbers like [1] or [2]. Never cite numbers outside 1..${maxIdx}.`,
    '4. If the provided snippets do not contain enough information, state that clearly.',
    `5. ${modeInstruction}`,
  ].join('\n');

  const userLabel = mode === 'summarize' ? 'Topic to summarize' : 'Question';
  const userContent = `Local context snippets:\n\n${blocks.join('\n\n---\n\n')}\n\n${userLabel}: ${query}`;

  return [
    { role: 'system', content: systemPrompt },
    ...sanitizeHistory(history),
    { role: 'user', content: userContent },
  ];
}

export async function* askMemoryStream({
  store,
  embedder,
  query,
  mode = 'ask',
  history = [],
  provider = 'ollama',
  model = null,
  baseUrl = null,
  apiKey = null,
  maxSources = DEFAULT_LLM_MAX_SOURCES,
  resolveSource = null,
  source = null,
  ext = null,
  tag = null,
  sinceMs = null,
  pinned = false,
  signal = null,
}) {
  const effProvider = normalizeLlmProvider(provider);
  const effBaseUrl = baseUrl || (effProvider === 'openai' ? DEFAULT_OPENAI_URL : DEFAULT_OLLAMA_URL);
  const effApiKey = apiKey !== null && apiKey !== undefined ? apiKey : (process.env.LUMEN_LLM_API_KEY || null);
  const cleanHistory = sanitizeHistory(history);
  let searchQuery = query;
  if (cleanHistory.length > 0 && String(query || '').length < 40) {
    for (let i = cleanHistory.length - 1; i >= 0; i--) {
      if (cleanHistory[i].role === 'user') {
        searchQuery = `${cleanHistory[i].content.slice(0, 120)} ${query}`;
        break;
      }
    }
  }
  const t0 = performance.now();
  const limit = Number.isInteger(maxSources) && maxSources >= 1 && maxSources <= 10
    ? maxSources
    : DEFAULT_LLM_MAX_SOURCES;

  const searchRes = await hybridSearch({
    store,
    embedder,
    query: searchQuery,
    limit,
    includeText: true,
    source,
    ext,
    tag,
    sinceMs,
    pinned,
    resolveSource,
  });

  const fullSources = searchRes.results.map((r, i) => ({
    ...r,
    index: i + 1,
    source: resolveSource ? resolveSource(r.path, r.ext) : (r.source || 'file'),
  }));

  const publicSources = fullSources.map(({ text, ...rest }) => rest);

  yield {
    type: 'sources',
    searchMode: searchRes.mode,
    tookMs: searchRes.tookMs,
    sources: publicSources,
  };

  if (fullSources.length === 0) {
    yield {
      type: 'done',
      model: null,
      answer: 'No relevant local notes were found for this query.',
      cited: [],
      tookMs: Math.max(1, Math.round(performance.now() - t0)),
    };
    return;
  }

  let chosenModel = typeof model === 'string' && model.trim() ? model.trim() : null;
  if (!chosenModel) {
    const status = await checkLlm({ provider: effProvider, baseUrl: effBaseUrl, apiKey: effApiKey });
    if (!status.ok || !status.defaultModel) {
      const err = new Error(status.message || 'Local AI server is unavailable.');
      err.state = status.state || 'offline';
      throw err;
    }
    chosenModel = status.defaultModel;
  }

  const messages = buildRagMessages({ query, sources: fullSources, mode, history: cleanHistory });
  let fullAnswer = '';

  for await (const chunk of streamLlmChat({
    provider: effProvider,
    baseUrl: effBaseUrl,
    apiKey: effApiKey,
    model: chosenModel,
    messages,
    signal,
  })) {
    if (chunk.delta) {
      fullAnswer += chunk.delta;
      yield { type: 'token', delta: chunk.delta };
    }
  }

  const cited = extractCitationIndices(fullAnswer, fullSources.length);
  yield {
    type: 'done',
    model: chosenModel,
    answer: fullAnswer,
    cited,
    tookMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

export async function askMemory(opts) {
  let searchMode = 'keyword';
  let model = opts.model || null;
  let answer = '';
  let sources = [];
  let cited = [];
  let tookMs = 0;

  for await (const ev of askMemoryStream(opts)) {
    if (ev.type === 'sources') {
      searchMode = ev.searchMode;
      sources = ev.sources;
      tookMs = ev.tookMs;
    } else if (ev.type === 'token') {
      answer += ev.delta;
    } else if (ev.type === 'done') {
      model = ev.model;
      answer = ev.answer;
      cited = ev.cited;
      tookMs = ev.tookMs;
    }
  }

  return { searchMode, model, answer, sources, cited, tookMs };
}
