export async function createEmbedder({ model, cacheDir, hfEndpoint = null, allowDownload = false }) {
  let transformers;
  try {
    transformers = await import('@huggingface/transformers');
  } catch {
    return {
      state: 'not-installed',
      model,
      message: 'Optional package @huggingface/transformers is not installed. Run "npm install" to enable semantic search.',
    };
  }

  const { pipeline, env } = transformers;
  env.cacheDir = cacheDir;
  env.allowLocalModels = true;
  env.allowRemoteModels = Boolean(allowDownload);

  if (hfEndpoint) {
    env.remoteHost = hfEndpoint.endsWith('/') ? hfEndpoint : `${hfEndpoint}/`;
  }

  let extractor;
  try {
    extractor = await pipeline('feature-extraction', model, { dtype: 'q8' });
  } catch (err) {
    return {
      state: allowDownload ? 'error' : 'missing',
      model,
      message: allowDownload
        ? `Model download/load failed: ${err?.message || String(err)}`
        : 'Embedding model is not downloaded yet. Click "Download model" or run "lumen model download".',
    };
  }

  const isE5 = model.toLowerCase().includes('e5');
  const queryCache = new Map();
  const QUERY_CACHE_MAX = 64;

  async function embed(texts, kind = 'passage') {
    if (!Array.isArray(texts) || texts.length === 0) return [];
    const isSingleQuery = kind === 'query' && texts.length === 1;
    if (isSingleQuery) {
      const key = String(texts[0]);
      if (queryCache.has(key)) {
        const cached = queryCache.get(key);
        queryCache.delete(key);
        queryCache.set(key, cached);
        return [cached];
      }
    }

    const prefix = isE5 ? (kind === 'query' ? 'query: ' : 'passage: ') : '';
    const out = [];

    for (let i = 0; i < texts.length; i += 16) {
      const batch = texts.slice(i, i + 16).map((t) => (prefix ? `${prefix}${t}` : t));
      const tensor = await extractor(batch, { pooling: 'mean', normalize: true });
      const lists = tensor.tolist();
      for (const vec of lists) {
        out.push(new Float32Array(vec));
      }
    }

    if (isSingleQuery && out[0]) {
      const key = String(texts[0]);
      if (queryCache.size >= QUERY_CACHE_MAX) {
        const oldestKey = queryCache.keys().next().value;
        queryCache.delete(oldestKey);
      }
      queryCache.set(key, out[0]);
    }
    return out;
  }

  let dim = 0;
  try {
    const probe = await embed(['lumen'], 'query');
    dim = probe[0]?.length || 0;
  } catch {
    dim = 0;
  }

  return {
    state: 'ready',
    model,
    dim,
    message: 'Semantic search ready',
    embed,
  };
}
