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
  const previewModeBtn = document.getElementById('previewModeBtn');
  const previewCopyBtn = document.getElementById('previewCopyBtn');
  const previewDeleteBtn = document.getElementById('previewDeleteBtn');
  const previewMarkdown = document.getElementById('previewMarkdown');
  const langToggleBtn = document.getElementById('langToggleBtn');
  const sinceSelect = document.getElementById('sinceSelect');
  const recentSection = document.getElementById('recentSection');
  const recentList = document.getElementById('recentList');

  const I18N = {
    en: {
      folders: 'Indexed Folders',
      reindex: 'Reindex',
      add: 'Add',
      autoCapture: 'Auto Capture',
      screenshotOcr: 'Screenshot OCR',
      clipboardMemory: 'Clipboard Memory',
      clipboardNotice: 'Passwords & API keys are filtered automatically; data never leaves this device.',
      localAi: 'Local AI (Ollama)',
      quickNote: 'Quick Note',
      notePlaceholder: 'Capture a thought, snippet, or reminder locally...',
      save: 'Save',
      memoryStatus: 'Memory Status',
      docs: 'Docs',
      chunks: 'Chunks',
      vectors: 'Vectors',
      downloadModel: 'Download model (~120MB)',
      searchPlaceholder: 'Ask your memory anything... (source:note ext:md since:7d)',
      askAi: '✨ Ask AI',
      summarize: 'Summarize',
      stop: 'Stop',
      filterAll: 'All',
      filterFiles: 'Files',
      filterNotes: 'Notes',
      filterScreenshots: 'Screenshots',
      filterClipboard: 'Clipboard',
      filterPlugins: 'Plugins',
      sinceAny: 'Any time',
      since24h: '24h',
      since7d: '7d',
      since30d: '30d',
      emptyTitle: 'Search across your local second brain',
      emptyDesc: 'Try natural-language questions, keywords, or filters like source:note ext:md since:7d.',
      recentHeading: 'Recent Memories',
      copy: 'Copy',
      delete: 'Delete',
      confirmDelete: 'Confirm?',
      openFile: 'Open file',
      preview: 'Preview',
      langSwitch: '中文',
      noResults: 'No matching documents found. Try another query or add more folders.',
      raw: 'Raw',
      rendered: 'Rendered',
    },
    zh: {
      folders: '已索引文件夹',
      reindex: '重建索引',
      add: '添加',
      autoCapture: '自动记忆',
      screenshotOcr: '截图 OCR 识别',
      clipboardMemory: '剪贴板记忆',
      clipboardNotice: '已自动过滤密码与 API 密钥；所有数据仅保留在本机。',
      localAi: '本地 AI (Ollama)',
      quickNote: '随手记',
      notePlaceholder: '随时记录一条想法、片段或待办（仅存本地）…',
      save: '保存',
      memoryStatus: '记忆状态',
      docs: '文档',
      chunks: '分块',
      vectors: '向量',
      downloadModel: '下载本地模型 (~120MB)',
      searchPlaceholder: '向你的第二大脑提问…（支持 source:note ext:md since:7d）',
      askAi: '✨ 问 AI',
      summarize: '总结',
      stop: '停止',
      filterAll: '全部',
      filterFiles: '文件',
      filterNotes: '笔记',
      filterScreenshots: '截图',
      filterClipboard: '剪贴板',
      filterPlugins: '插件',
      sinceAny: '不限时间',
      since24h: '24 小时',
      since7d: '7 天',
      since30d: '30 天',
      emptyTitle: '搜索你的本地第二大脑',
      emptyDesc: '试试自然语言提问、关键词，或行内筛选 source:note ext:md since:7d。',
      recentHeading: '最近记忆',
      copy: '复制',
      delete: '删除',
      confirmDelete: '确认删除？',
      openFile: '打开文件',
      preview: '预览',
      langSwitch: 'EN',
      noResults: '未找到匹配文档，试试换个关键词或添加更多文件夹。',
      raw: '原文',
      rendered: '渲染',
    },
  };

  let currentLang = localStorage.getItem('lumen_lang') === 'zh' ? 'zh' : 'en';
  let currentResults = [];
  let selectedIndex = -1;
  let activeSource = '';
  let activeSince = '';
  let previewDoc = null;
  let previewRenderMode = 'rendered';
  let deleteArmed = false;
  let searchTimer = null;

  function t(key) {
    return (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
  }

  function applyLanguage() {
    document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
    langToggleBtn.textContent = t('langSwitch');
    updatePreviewModeButton();
    if (!deleteArmed) previewDeleteBtn.textContent = t('delete');
  }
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
      loadRecentMemories();
      return;
    }
    emptyState.classList.add('hidden');

    if (currentResults.length === 0) {
      const card = document.createElement('div');
      card.className = 'result-card';
      const msg = document.createElement('p');
      msg.className = 'result-snippet';
      msg.textContent = t('noResults');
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
      previewBtn.textContent = t('preview');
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

  function appendInlineMarkdown(parent, text) {
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
    let last = 0;
    let match;
    while ((match = re.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      } else {
        const lm = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
        if (lm) {
          const a = document.createElement('a');
          a.textContent = lm[1];
          a.href = lm[2];
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          parent.appendChild(a);
        } else {
          parent.appendChild(document.createTextNode(token));
        }
      }
      last = match.index + token.length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function renderMarkdownSafe(container, rawText) {
    container.replaceChildren();
    const lines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
    let inCode = false;
    let codeLines = [];
    let listEl = null;

    const flushList = () => {
      if (listEl) {
        container.appendChild(listEl);
        listEl = null;
      }
    };

    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        flushList();
        if (!inCode) {
          inCode = true;
          codeLines = [];
        } else {
          inCode = false;
          const pre = document.createElement('pre');
          const code = document.createElement('code');
          code.textContent = codeLines.join('\n');
          pre.appendChild(code);
          container.appendChild(pre);
        }
        continue;
      }

      if (inCode) {
        codeLines.push(line);
        continue;
      }

      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        continue;
      }

      const hm = line.match(/^(#{1,3})\s+(.+)$/);
      if (hm) {
        flushList();
        const tag = `h${hm[1].length}`;
        const h = document.createElement(tag);
        appendInlineMarkdown(h, hm[2]);
        container.appendChild(h);
        continue;
      }

      const lm = line.match(/^\s*[-*]\s+(.+)$/);
      if (lm) {
        if (!listEl) listEl = document.createElement('ul');
        const li = document.createElement('li');
        appendInlineMarkdown(li, lm[1]);
        listEl.appendChild(li);
        continue;
      }

      flushList();
      const p = document.createElement('p');
      appendInlineMarkdown(p, line);
      container.appendChild(p);
    }

    flushList();
    if (inCode && codeLines.length > 0) {
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = codeLines.join('\n');
      pre.appendChild(code);
      container.appendChild(pre);
    }
  }

  function isMarkdownDoc(doc) {
    const ext = String(doc?.ext || '').toLowerCase();
    return ext === '.md' || ext === '.markdown';
  }

  function updatePreviewModeButton() {
    if (!previewDoc || !isMarkdownDoc(previewDoc)) {
      previewModeBtn.classList.add('hidden');
      return;
    }
    previewModeBtn.classList.remove('hidden');
    previewModeBtn.textContent = previewRenderMode === 'rendered' ? t('raw') : t('rendered');
  }

  function renderPreviewContent() {
    if (!previewDoc) return;
    const raw = previewDoc.text || '(No extracted text content)';
    if (isMarkdownDoc(previewDoc) && previewRenderMode === 'rendered') {
      renderMarkdownSafe(previewMarkdown, raw);
      previewMarkdown.classList.remove('hidden');
      previewText.classList.add('hidden');
    } else {
      previewText.textContent = raw;
      previewText.classList.remove('hidden');
      previewMarkdown.classList.add('hidden');
    }
    updatePreviewModeButton();
  }

  function closePreview() {
    previewModal.classList.add('hidden');
    previewDoc = null;
    deleteArmed = false;
    previewDeleteBtn.classList.remove('confirming');
    previewDeleteBtn.textContent = t('delete');
  }

  async function openPreview(docId) {
    if (!docId) return;
    deleteArmed = false;
    previewDeleteBtn.classList.remove('confirming');
    previewDeleteBtn.classList.add('hidden');
    previewDeleteBtn.textContent = t('delete');
    previewModeBtn.classList.add('hidden');
    previewMarkdown.classList.add('hidden');
    previewMarkdown.replaceChildren();
    previewTitle.textContent = 'Loading…';
    previewSourceBadge.textContent = '';
    previewPath.textContent = '';
    previewText.textContent = '';
    previewText.classList.remove('hidden');
    previewImage.classList.add('hidden');
    previewImage.removeAttribute('src');
    previewModal.classList.remove('hidden');

    try {
      const res = await fetch(`/api/doc?docId=${encodeURIComponent(docId)}`);
      if (!res.ok) throw new Error(`Failed to load document (${res.status})`);
      const doc = await res.json();
      previewDoc = doc;
      previewRenderMode = isMarkdownDoc(doc) ? 'rendered' : 'raw';
      previewTitle.textContent = doc.title || 'Untitled';
      previewSourceBadge.textContent = doc.source || 'file';
      previewPath.textContent = doc.path || '';
      previewDeleteBtn.classList.toggle('hidden', !doc.canDelete);
      if (doc.isImage) {
        previewImage.src = `/api/thumb?docId=${encodeURIComponent(doc.docId)}`;
        previewImage.classList.remove('hidden');
      }
      renderPreviewContent();
    } catch (err) {
      previewTitle.textContent = 'Preview unavailable';
      previewText.textContent = err?.message || String(err);
    }
  }

  async function loadRecentMemories() {
    try {
      const params = new URLSearchParams({ limit: '12' });
      if (activeSource) params.set('source', activeSource);
      if (activeSince) params.set('since', activeSince);
      const data = await fetch(`/api/recent?${params.toString()}`).then((r) => r.json());
      const items = data.results || [];
      recentList.replaceChildren();
      if (items.length === 0) {
        recentSection.classList.add('hidden');
        return;
      }
      recentSection.classList.remove('hidden');
      for (const item of items) {
        const card = document.createElement('article');
        card.className = 'recent-card';

        const top = document.createElement('div');
        top.className = 'recent-card-top';
        const title = document.createElement('span');
        title.className = 'recent-card-title';
        title.textContent = item.title || 'Untitled';
        const srcBadge = document.createElement('span');
        srcBadge.className = 'badge source';
        srcBadge.textContent = item.source || 'file';
        top.append(title, srcBadge);

        const snip = document.createElement('p');
        snip.className = 'recent-card-snippet';
        snip.textContent = item.snippet || '';

        const meta = document.createElement('div');
        meta.className = 'recent-card-meta';
        const extSpan = document.createElement('span');
        extSpan.textContent = item.ext || '';
        const timeSpan = document.createElement('span');
        timeSpan.textContent = formatRelativeTime(item.mtime);
        meta.append(extSpan, timeSpan);

        card.append(top, snip, meta);
        card.addEventListener('click', () => openPreview(item.docId));
        recentList.appendChild(card);
      }
    } catch {
      recentSection.classList.add('hidden');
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
    const params = new URLSearchParams({ q, limit: '20' });
    if (activeSource) params.set('source', activeSource);
    if (activeSince) params.set('since', activeSince);
    const payload = await fetch(`/api/search?${params.toString()}`).then((r) => r.json());
    renderResults(payload);
  }

  // ---------------- Event Listeners ----------------
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 200);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!previewModal.classList.contains('hidden')) {
        e.preventDefault();
        closePreview();
        return;
      }
      if (document.activeElement === searchInput && searchInput.value) {
        e.preventDefault();
        searchInput.value = '';
        runSearch();
        return;
      }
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
      else loadRecentMemories();
    });
  });

  sinceSelect.addEventListener('change', () => {
    activeSince = sinceSelect.value || '';
    if (searchInput.value.trim()) runSearch();
    else loadRecentMemories();
  });

  langToggleBtn.addEventListener('click', () => {
    currentLang = currentLang === 'en' ? 'zh' : 'en';
    localStorage.setItem('lumen_lang', currentLang);
    applyLanguage();
    if (searchInput.value.trim()) runSearch();
  });

  previewCloseBtn.addEventListener('click', closePreview);
  previewModal.addEventListener('click', (e) => {
    if (e.target === previewModal) closePreview();
  });
  previewOpenBtn.addEventListener('click', () => {
    if (previewDoc) openResult(previewDoc);
  });
  previewModeBtn.addEventListener('click', () => {
    previewRenderMode = previewRenderMode === 'rendered' ? 'raw' : 'rendered';
    renderPreviewContent();
  });
  previewCopyBtn.addEventListener('click', async () => {
    if (!previewDoc?.text) return;
    try {
      await navigator.clipboard.writeText(previewDoc.text);
      previewCopyBtn.textContent = '✓';
      setTimeout(() => { previewCopyBtn.textContent = t('copy'); }, 1200);
    } catch {
      previewCopyBtn.textContent = t('copy');
    }
  });
  previewDeleteBtn.addEventListener('click', async () => {
    if (!previewDoc?.canDelete) return;
    if (!deleteArmed) {
      deleteArmed = true;
      previewDeleteBtn.classList.add('confirming');
      previewDeleteBtn.textContent = t('confirmDelete');
      return;
    }
    const id = previewDoc.docId;
    try {
      await apiJson(`/api/doc?docId=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: '{}',
      });
      closePreview();
      await refreshStatus();
      if (searchInput.value.trim()) runSearch();
      else loadRecentMemories();
    } catch (err) {
      previewTitle.textContent = err.message;
    }
  });

  applyLanguage();
  runSplash();
  refreshStatus();
  refreshLlmStatus();
  loadRecentMemories();
})();
