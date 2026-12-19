(() => {
  const splash = document.getElementById('splash');
  const canvas = document.getElementById('particle-canvas');
  const searchInput = document.getElementById('searchInput');
  const modePill = document.getElementById('modePill');
  const tookMs = document.getElementById('tookMs');
  const emptyState = document.getElementById('emptyState');
  const resultsList = document.getElementById('resultsList');
  const folderList = document.getElementById('folderList');
  const addFolderForm = document.getElementById('addFolderForm');
  const folderInput = document.getElementById('folderInput');
  const folderError = document.getElementById('folderError');
  const noteForm = document.getElementById('noteForm');
  const noteInput = document.getElementById('noteInput');
  const noteStatus = document.getElementById('noteStatus');
  const reindexBtn = document.getElementById('reindexBtn');
  const semanticBadge = document.getElementById('semanticBadge');
  const semanticMsg = document.getElementById('semanticMsg');
  const downloadModelBtn = document.getElementById('downloadModelBtn');
  const docsCount = document.getElementById('docsCount');
  const chunksCount = document.getElementById('chunksCount');
  const embeddedCount = document.getElementById('embeddedCount');
  const progressWrap = document.getElementById('progressWrap');
  const progressLabel = document.getElementById('progressLabel');
  const toggleScreenshots = document.getElementById('toggleScreenshots');
  const toggleClipboard = document.getElementById('toggleClipboard');
  const screenshotsSub = document.getElementById('screenshotsSub');
  const clipboardSub = document.getElementById('clipboardSub');
  const clipboardNotice = document.getElementById('clipboardNotice');
  const llmBadge = document.getElementById('llmBadge');
  const refreshLlmBtn = document.getElementById('refreshLlmBtn');
  const llmModelSelect = document.getElementById('llmModelSelect');
  const llmHint = document.getElementById('llmHint');
  const askAiBtn = document.getElementById('askAiBtn');
  const summarizeBtn = document.getElementById('summarizeBtn');
  const stopAiBtn = document.getElementById('stopAiBtn');
  const aiCard = document.getElementById('aiCard');
  const aiModelTag = document.getElementById('aiModelTag');
  const aiStatus = document.getElementById('aiStatus');
  const aiCopyBtn = document.getElementById('aiCopyBtn');
  const aiCloseBtn = document.getElementById('aiCloseBtn');
  const aiAnswer = document.getElementById('aiAnswer');
  const aiError = document.getElementById('aiError');
  const aiSources = document.getElementById('aiSources');
  const sourceFilters = document.getElementById('sourceFilters');
  const previewModal = document.getElementById('previewModal');
  const previewTitle = document.getElementById('previewTitle');
  const previewSourceBadge = document.getElementById('previewSourceBadge');
  const previewPath = document.getElementById('previewPath');
  const previewImage = document.getElementById('previewImage');
  const previewText = document.getElementById('previewText');
  const previewOpenBtn = document.getElementById('previewOpenBtn');
  const previewCloseBtn = document.getElementById('previewCloseBtn');

  let currentResults = [];
  let selectedIndex = -1;
  let activeSource = '';
  let previewDoc = null;
  let searchTimer = null;
  let pollTimer = null;
  let aiAbort = null;
  let lastAiAnswerText = '';
  let lastAiSources = [];
  let lastAiCited = [];

  // ---------------- Startup Splash ----------------
  function runSplash() {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const skipParam = new URLSearchParams(window.location.search).has('nosplash');
    const seen = sessionStorage.getItem('lumen_splash_seen') === '1';

    if (prefersReduced || skipParam || seen) {
      splash.style.display = 'none';
      return;
    }
    sessionStorage.setItem('lumen_splash_seen', '1');

    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = w / 2;
    const cy = h / 2 - 34;
    const maxDist = Math.hypot(w, h) * 0.48;
    const colors = ['#22D3EE', '#8B5CF6', '#F472B6', '#A5F3FC'];
    const particles = Array.from({ length: 100 }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * (maxDist - 120);
      return {
        sx: cx + Math.cos(a) * dist,
        sy: cy + Math.sin(a) * dist,
        tx: cx + (Math.random() - 0.5) * 16,
        ty: cy + (Math.random() - 0.5) * 16,
        size: 1.2 + Math.random() * 2,
        color: colors[i % colors.length],
        delay: Math.random() * 110,
        dur: 420 + Math.random() * 200,
      };
    });

    const start = performance.now();
    splash.classList.add('playing');

    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      let active = false;
      for (const p of particles) {
        const local = elapsed - p.delay;
        if (local < 0) {
          active = true;
          continue;
        }
        const t = Math.min(local / p.dur, 1);
        if (t < 1) active = true;
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const x = p.sx + (p.tx - p.sx) * e;
        const y = p.sy + (p.ty - p.sy) * e;
        ctx.globalAlpha = t > 0.8 ? (1 - t) / 0.2 : 0.85;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (active && elapsed < 1000) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    }

    requestAnimationFrame(frame);
    setTimeout(() => splash.classList.add('exiting'), 1850);
    setTimeout(() => { splash.style.display = 'none'; }, 2250);
  }

  // ---------------- Helpers ----------------
  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function truncateMiddle(str, maxLen = 58) {
    if (!str || str.length <= maxLen) return str || '';
    const keep = Math.floor((maxLen - 1) / 2);
    return `${str.slice(0, keep)}…${str.slice(-keep)}`;
  }

  function formatRelativeTime(ms) {
    if (!ms) return '';
    const diff = Math.max(0, Date.now() - ms);
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  function appendHighlightedSnippet(parent, text, terms) {
    const cleanTerms = (terms || []).filter(Boolean);
    if (cleanTerms.length === 0) {
      parent.appendChild(document.createTextNode(text));
      return;
    }

    const escaped = cleanTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    let last = 0;
    let match;

    while ((match = re.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      const mark = document.createElement('mark');
      mark.textContent = match[0];
      parent.appendChild(mark);
      last = match.index + match[0].length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  // ---------------- Render Functions (Safe DOM only) ----------------
  function renderFolders(folders) {
    folderList.replaceChildren();
    if (!folders || folders.length === 0) {
      const li = document.createElement('li');
      li.className = 'folder-item';
      const span = document.createElement('span');
      span.className = 'folder-path';
      span.textContent = 'Built-in notes only';
      li.appendChild(span);
      folderList.appendChild(li);
      return;
    }

    for (const dir of folders) {
      const li = document.createElement('li');
      li.className = 'folder-item';

      const span = document.createElement('span');
      span.className = 'folder-path';
      span.title = dir;
      span.textContent = dir;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'folder-remove';
      btn.title = 'Remove folder';
      btn.textContent = '×';
      btn.addEventListener('click', async () => {
        await apiJson('/api/folders', {
          method: 'DELETE',
          body: JSON.stringify({ path: dir }),
        });
        await refreshStatus();
        if (searchInput.value.trim()) runSearch();
      });

      li.append(span, btn);
      folderList.appendChild(li);
    }
  }

  function renderStatus(data) {
    docsCount.textContent = String(data.stats?.docs ?? 0);
    chunksCount.textContent = String(data.stats?.chunks ?? 0);
    embeddedCount.textContent = String(data.stats?.embedded ?? 0);
    renderFolders(data.folders);

    const sem = data.semantic || {};
    const state = sem.state || 'not-installed';
    semanticBadge.className = `semantic-badge ${state}`;
    semanticBadge.textContent = state;
    semanticMsg.textContent = sem.message || '';

    downloadModelBtn.classList.toggle('hidden', state !== 'missing' && state !== 'error');
    if (state === 'ready') {
      modePill.textContent = 'Hybrid';
    } else {
      modePill.textContent = 'Keyword';
    }

    const cap = data.capture || {};
    const shots = cap.screenshots || {};
    const clip = cap.clipboard || {};
    toggleScreenshots.checked = Boolean(shots.enabled);
    toggleClipboard.checked = Boolean(clip.enabled);
    const folderCount = Array.isArray(shots.folders) ? shots.folders.length : 0;
    screenshotsSub.textContent = `${shots.enabled ? 'on' : 'off'} · ${shots.ocr || 'unsupported'} · ${folderCount} folder${folderCount === 1 ? '' : 's'}`;
    clipboardSub.textContent = `${clip.enabled ? (clip.state || 'running') : 'off'} · ${clip.captured || 0} saved`;
    clipboardNotice.classList.toggle('hidden', !clip.enabled);

    const idx = data.indexer || {};
    const busy = Boolean(idx.running || state === 'downloading');
    progressWrap.classList.toggle('hidden', !busy);
    if (state === 'downloading') {
      progressLabel.textContent = 'Downloading model...';
    } else if (idx.phase === 'embedding') {
      progressLabel.textContent = `Embedding vectors (${idx.chunksPending} left)...`;
    } else if (idx.running) {
      progressLabel.textContent = `Scanning files (${idx.filesSeen} seen)...`;
    }

    clearTimeout(pollTimer);
    pollTimer = setTimeout(refreshStatus, busy ? 1500 : 10000);
  }

  function updateSelection() {
    const cards = resultsList.querySelectorAll('.result-card');
    cards.forEach((card, i) => {
      card.classList.toggle('active', i === selectedIndex);
    });
  }

  function renderResults(payload) {
    currentResults = payload.results || [];
    selectedIndex = currentResults.length > 0 ? 0 : -1;
    modePill.textContent = payload.mode === 'hybrid' ? 'Hybrid' : 'Keyword';
    tookMs.textContent = searchInput.value.trim() ? `${currentResults.length} results · ${payload.tookMs}ms` : '';

    resultsList.replaceChildren();
    if (!searchInput.value.trim()) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    if (currentResults.length === 0) {
      const card = document.createElement('div');
      card.className = 'result-card';
      const msg = document.createElement('p');
      msg.className = 'result-snippet';
      msg.textContent = 'No matching documents found. Try another query or add more folders.';
      card.appendChild(msg);
      resultsList.appendChild(card);
      return;
    }

    currentResults.forEach((item, idx) => {
      const card = document.createElement('article');
      card.className = 'result-card' + (idx === 0 ? ' active' : '');

      if (item.source === 'screenshot' && item.docId) {
        const thumb = document.createElement('img');
        thumb.className = 'result-thumb';
        thumb.src = `/api/thumb?docId=${encodeURIComponent(item.docId)}`;
        thumb.alt = item.title || 'Screenshot thumbnail';
        thumb.loading = 'lazy';
        card.appendChild(thumb);
      }

      const body = document.createElement('div');
      body.className = 'result-body';

      const top = document.createElement('div');
      top.className = 'result-top';

      const title = document.createElement('div');
      title.className = 'result-title';
      title.textContent = item.title || 'Untitled';

      const badges = document.createElement('div');
      badges.className = 'result-badges';
      if (item.source === 'screenshot') {
        const sb = document.createElement('span');
        sb.className = 'badge source';
        sb.textContent = '📸 screenshot';
        badges.appendChild(sb);
      } else if (item.source === 'clipboard') {
        const cb = document.createElement('span');
        cb.className = 'badge source';
        cb.textContent = '📋 clipboard';
        badges.appendChild(cb);
      } else if (item.source === 'note') {
        const nb = document.createElement('span');
        nb.className = 'badge source';
        nb.textContent = '📝 note';
        badges.appendChild(nb);
      } else if (item.source === 'plugin') {
        const pb = document.createElement('span');
        pb.className = 'badge source';
        pb.textContent = '🧩 plugin';
        badges.appendChild(pb);
      }
      for (const m of item.matchedBy || []) {
        const b = document.createElement('span');
        b.className = `badge ${m}`;
        b.textContent = m;
        badges.appendChild(b);
      }
      if (item.ext) {
        const extBadge = document.createElement('span');
        extBadge.className = 'badge';
        extBadge.textContent = item.ext;
        badges.appendChild(extBadge);
      }
      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'btn-preview';
      previewBtn.textContent = 'Preview';
      previewBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openPreview(item.docId);
      });
      badges.appendChild(previewBtn);
      top.append(title, badges);

      const pathRow = document.createElement('div');
      pathRow.className = 'result-path';
      const pathSpan = document.createElement('span');
      pathSpan.textContent = truncateMiddle(item.path, 66);
      pathSpan.title = item.path;
      const timeSpan = document.createElement('span');
      timeSpan.textContent = formatRelativeTime(item.mtime);
      pathRow.append(pathSpan, timeSpan);

      const snippet = document.createElement('p');
      snippet.className = 'result-snippet';
      appendHighlightedSnippet(snippet, item.snippet || '', item.terms || []);

      body.append(top, pathRow, snippet);
      card.appendChild(body);
      card.addEventListener('click', () => openResult(item));
      card.addEventListener('mouseenter', () => {
        selectedIndex = idx;
        updateSelection();
      });

      resultsList.appendChild(card);
    });
  }

  async function openResult(item) {
    if (!item) return;
    await apiJson('/api/open', {
      method: 'POST',
      body: JSON.stringify({ docId: item.docId }),
    });
  }

  function closePreview() {
    previewModal.classList.add('hidden');
    previewDoc = null;
  }

  async function openPreview(docId) {
    if (!docId) return;
    previewTitle.textContent = 'Loading…';
    previewSourceBadge.textContent = '';
    previewPath.textContent = '';
    previewText.textContent = '';
    previewImage.classList.add('hidden');
    previewImage.removeAttribute('src');
    previewModal.classList.remove('hidden');

    try {
      const res = await fetch(`/api/doc?docId=${encodeURIComponent(docId)}`);
      if (!res.ok) throw new Error(`Failed to load document (${res.status})`);
      const doc = await res.json();
      previewDoc = doc;
      previewTitle.textContent = doc.title || 'Untitled';
      previewSourceBadge.textContent = doc.source || 'file';
      previewPath.textContent = doc.path || '';
      if (doc.isImage) {
        previewImage.src = `/api/thumb?docId=${encodeURIComponent(doc.docId)}`;
        previewImage.classList.remove('hidden');
      }
      previewText.textContent = doc.text || '(No extracted text content)';
    } catch (err) {
      previewTitle.textContent = 'Preview unavailable';
      previewText.textContent = err?.message || String(err);
    }
  }

  // ---------------- Local AI (Ollama) ----------------
  function renderLlmStatus(data) {
    const state = data.state || 'offline';
    llmBadge.className = `semantic-badge ${state}`;
    llmBadge.textContent = state;
    llmHint.textContent = data.message || '';

    const prevValue = data.configuredModel || 'auto';
    llmModelSelect.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = data.defaultModel
      ? `Auto (${data.defaultModel})`
      : 'Auto (first chat model)';
    llmModelSelect.appendChild(autoOpt);

    const chatModels = (data.models || []).filter((m) => !m.isEmbedding);
    for (const m of chatModels) {
      const opt = document.createElement('option');
      opt.value = m.name;
      opt.textContent = m.name;
      llmModelSelect.appendChild(opt);
    }

    if (prevValue !== 'auto' && !chatModels.some((m) => m.name === prevValue)) {
      const customOpt = document.createElement('option');
      customOpt.value = prevValue;
      customOpt.textContent = `${prevValue} (configured)`;
      llmModelSelect.appendChild(customOpt);
    }
    llmModelSelect.value = prevValue;
  }

  async function refreshLlmStatus() {
    try {
      const data = await fetch('/api/llm/status').then((r) => r.json());
      renderLlmStatus(data);
    } catch {
      llmBadge.className = 'semantic-badge offline';
      llmBadge.textContent = 'offline';
      llmHint.textContent = 'Unable to reach /api/llm/status';
    }
  }

  function renderAiSources(sources, cited) {
    const citedSet = new Set(cited || []);
    aiSources.replaceChildren();
    if (!sources || sources.length === 0) {
      aiSources.classList.add('hidden');
      return;
    }
    aiSources.classList.remove('hidden');

    for (const s of sources) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'source-pill' + (citedSet.has(s.index) ? ' cited' : '');
      btn.title = s.path || s.title || '';
      btn.textContent = `[${s.index}] ${s.title || 'Untitled'}`;
      btn.addEventListener('click', () => openResult(s));
      aiSources.appendChild(btn);
    }
  }

  function renderAiAnswer(text, sources) {
    aiAnswer.replaceChildren();
    const byIndex = new Map((sources || []).map((s) => [s.index, s]));
    const maxIdx = (sources || []).length;
    const lines = String(text || '').split(/\r?\n/);

    for (const line of lines) {
      const p = document.createElement('p');
      p.className = 'ai-para';
      if (!line) {
        p.appendChild(document.createTextNode('\u00A0'));
        aiAnswer.appendChild(p);
        continue;
      }

      const re = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
      let last = 0;
      let match;
      while ((match = re.exec(line)) !== null) {
        if (match.index > last) {
          p.appendChild(document.createTextNode(line.slice(last, match.index)));
        }
        const nums = match[1]
          .split(',')
          .map((x) => Number(x.trim()))
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxIdx);

        if (nums.length === 0) {
          p.appendChild(document.createTextNode(match[0]));
        } else {
          for (const n of nums) {
            const src = byIndex.get(n);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cite-pill';
            btn.textContent = `[${n}]`;
            if (src) {
              btn.title = `${src.title || 'Untitled'} — ${src.path || ''}`;
              btn.addEventListener('click', () => {
                const idxInResults = currentResults.findIndex((r) => r.docId === src.docId);
                if (idxInResults >= 0) {
                  selectedIndex = idxInResults;
                  updateSelection();
                }
                openResult(src);
              });
            }
            p.appendChild(btn);
          }
        }
        last = match.index + match[0].length;
      }
      if (last < line.length) {
        p.appendChild(document.createTextNode(line.slice(last)));
      }
      aiAnswer.appendChild(p);
    }
  }

  function setAiStreaming(active) {
    askAiBtn.disabled = active;
    summarizeBtn.disabled = active;
    stopAiBtn.classList.toggle('hidden', !active);
  }

  async function runAskAi(mode = 'ask') {
    const query = searchInput.value.trim();
    if (!query) {
      searchInput.focus();
      return;
    }

    if (aiAbort) {
      aiAbort.abort();
      aiAbort = null;
    }

    // Ensure regular search results below stay in sync
    runSearch().catch(() => {});

    lastAiAnswerText = '';
    lastAiSources = [];
    lastAiCited = [];
    aiCard.classList.remove('hidden');
    aiError.classList.add('hidden');
    aiError.textContent = '';
    aiAnswer.replaceChildren();
    aiSources.replaceChildren();
    aiSources.classList.add('hidden');
    aiModelTag.textContent = llmModelSelect.value === 'auto' ? 'auto' : llmModelSelect.value;
    aiStatus.textContent = 'Searching…';

    const ac = new AbortController();
    aiAbort = ac;
    setAiStreaming(true);

    try {
      const selectedModel = llmModelSelect.value === 'auto' ? null : llmModelSelect.value;
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, mode, model: selectedModel, stream: true }),
        signal: ac.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sepIdx;
        while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
          const frame = buffer.slice(0, sepIdx);
          buffer = buffer.slice(sepIdx + 2);
          if (!frame.trim()) continue;

          let evType = 'message';
          const dataLines = [];
          for (const rawLine of frame.split('\n')) {
            if (rawLine.startsWith('event:')) evType = rawLine.slice(6).trim();
            else if (rawLine.startsWith('data:')) dataLines.push(rawLine.slice(5).trim());
          }
          if (dataLines.length === 0) continue;

          let payload;
          try {
            payload = JSON.parse(dataLines.join('\n'));
          } catch {
            continue;
          }

          if (evType === 'sources') {
            lastAiSources = payload.sources || [];
            renderAiSources(lastAiSources, []);
            aiStatus.textContent = lastAiSources.length > 0 ? 'Thinking…' : 'Done';
          } else if (evType === 'token') {
            lastAiAnswerText += payload.delta || '';
            renderAiAnswer(lastAiAnswerText, lastAiSources);
          } else if (evType === 'done') {
            lastAiAnswerText = payload.answer ?? lastAiAnswerText;
            lastAiCited = payload.cited || [];
            if (payload.model) aiModelTag.textContent = payload.model;
            renderAiAnswer(lastAiAnswerText, lastAiSources);
            renderAiSources(lastAiSources, lastAiCited);
            aiStatus.textContent = `Done · ${payload.tookMs || 0}ms`;
          } else if (evType === 'error') {
            throw new Error(payload.error || 'Local AI error');
          }
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        aiStatus.textContent = 'Stopped';
      } else {
        aiStatus.textContent = 'Unavailable';
        aiError.textContent = err?.message || String(err);
        aiError.classList.remove('hidden');
      }
    } finally {
      if (aiAbort === ac) {
        aiAbort = null;
        setAiStreaming(false);
      }
    }
  }

  async function refreshStatus() {
    try {
      const data = await fetch('/api/status').then((r) => r.json());
      renderStatus(data);
    } catch {
      clearTimeout(pollTimer);
      pollTimer = setTimeout(refreshStatus, 10000);
    }
  }

  async function runSearch() {
    const q = searchInput.value.trim();
    if (!q) {
      renderResults({ mode: modePill.textContent.toLowerCase(), tookMs: 0, results: [] });
      return;
    }
    const sourceParam = activeSource ? `&source=${encodeURIComponent(activeSource)}` : '';
    const payload = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=20${sourceParam}`).then((r) => r.json());
    renderResults(payload);
  }

  // ---------------- Event Listeners ----------------
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 200);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !previewModal.classList.contains('hidden')) {
      e.preventDefault();
      closePreview();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
      return;
    }

    if (document.activeElement === searchInput) {
      if ((e.ctrlKey || e.metaKey || e.shiftKey) && e.key === 'Enter') {
        e.preventDefault();
        runAskAi('ask');
        return;
      }
      if (currentResults.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          selectedIndex = (selectedIndex + 1) % currentResults.length;
          updateSelection();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          selectedIndex = (selectedIndex - 1 + currentResults.length) % currentResults.length;
          updateSelection();
        } else if (e.key === 'Enter' && selectedIndex >= 0) {
          e.preventDefault();
          openResult(currentResults[selectedIndex]);
        }
      }
    }
  });

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      searchInput.value = chip.dataset.query || '';
      runSearch();
      searchInput.focus();
    });
  });

  addFolderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    folderError.textContent = '';
    const p = folderInput.value.trim();
    if (!p) return;
    try {
      await apiJson('/api/folders', {
        method: 'POST',
        body: JSON.stringify({ path: p }),
      });
      folderInput.value = '';
      await refreshStatus();
    } catch (err) {
      folderError.textContent = err.message;
    }
  });

  noteForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = noteInput.value.trim();
    if (!text) return;
    noteStatus.textContent = 'Saving...';
    try {
      await apiJson('/api/notes', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      noteInput.value = '';
      noteStatus.textContent = 'Saved & indexed';
      setTimeout(() => { noteStatus.textContent = ''; }, 2500);
      await refreshStatus();
      if (searchInput.value.trim()) runSearch();
    } catch (err) {
      noteStatus.textContent = err.message;
    }
  });

  reindexBtn.addEventListener('click', async () => {
    await apiJson('/api/reindex', { method: 'POST', body: '{}' });
    await refreshStatus();
  });

  downloadModelBtn.addEventListener('click', async () => {
    await apiJson('/api/model/download', { method: 'POST', body: '{}' });
    await refreshStatus();
  });

  toggleScreenshots.addEventListener('change', async () => {
    await apiJson('/api/capture', {
      method: 'POST',
      body: JSON.stringify({ screenshots: toggleScreenshots.checked }),
    });
    await refreshStatus();
  });

  toggleClipboard.addEventListener('change', async () => {
    await apiJson('/api/capture', {
      method: 'POST',
      body: JSON.stringify({ clipboard: toggleClipboard.checked }),
    });
    await refreshStatus();
  });

  refreshLlmBtn.addEventListener('click', refreshLlmStatus);

  llmModelSelect.addEventListener('change', async () => {
    const val = llmModelSelect.value;
    try {
      const data = await apiJson('/api/llm/config', {
        method: 'POST',
        body: JSON.stringify({ model: val === 'auto' ? null : val }),
      });
      renderLlmStatus(data);
    } catch (err) {
      llmHint.textContent = err.message;
    }
  });

  askAiBtn.addEventListener('click', () => runAskAi('ask'));
  summarizeBtn.addEventListener('click', () => runAskAi('summarize'));
  stopAiBtn.addEventListener('click', () => {
    if (aiAbort) aiAbort.abort();
  });
  aiCloseBtn.addEventListener('click', () => {
    if (aiAbort) aiAbort.abort();
    aiCard.classList.add('hidden');
  });
  aiCopyBtn.addEventListener('click', async () => {
    if (!lastAiAnswerText) return;
    try {
      await navigator.clipboard.writeText(lastAiAnswerText);
      aiCopyBtn.textContent = 'Copied';
      setTimeout(() => { aiCopyBtn.textContent = 'Copy'; }, 1500);
    } catch {
      aiCopyBtn.textContent = 'Copy';
    }
  });

  sourceFilters.querySelectorAll('.filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      activeSource = pill.dataset.source || '';
      sourceFilters.querySelectorAll('.filter-pill').forEach((p) => {
        p.classList.toggle('active', p === pill);
      });
      if (searchInput.value.trim()) runSearch();
    });
  });

  previewCloseBtn.addEventListener('click', closePreview);
  previewModal.addEventListener('click', (e) => {
    if (e.target === previewModal) closePreview();
  });
  previewOpenBtn.addEventListener('click', () => {
    if (previewDoc) openResult(previewDoc);
  });

  runSplash();
  refreshStatus();
  refreshLlmStatus();
})();
