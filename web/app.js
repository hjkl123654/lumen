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
  const llmProviderSelect = document.getElementById('llmProviderSelect');
  const llmUrlForm = document.getElementById('llmUrlForm');
  const llmUrlInput = document.getElementById('llmUrlInput');
  const llmModelSelect = document.getElementById('llmModelSelect');
  const llmHint = document.getElementById('llmHint');
  const askAiBtn = document.getElementById('askAiBtn');
  const summarizeBtn = document.getElementById('summarizeBtn');
  const stopAiBtn = document.getElementById('stopAiBtn');
  const aiCard = document.getElementById('aiCard');
  const aiModelTag = document.getElementById('aiModelTag');
  const aiStatus = document.getElementById('aiStatus');
  const aiCopyBtn = document.getElementById('aiCopyBtn');
  const aiSaveNoteBtn = document.getElementById('aiSaveNoteBtn');
  const aiCloseBtn = document.getElementById('aiCloseBtn');
  const aiAnswer = document.getElementById('aiAnswer');
  const aiError = document.getElementById('aiError');
  const aiSources = document.getElementById('aiSources');
  const aiFollowupForm = document.getElementById('aiFollowupForm');
  const aiFollowupInput = document.getElementById('aiFollowupInput');
  const aiFollowupBtn = document.getElementById('aiFollowupBtn');
  const recentSearchesSection = document.getElementById('recentSearchesSection');
  const recentSearchesList = document.getElementById('recentSearchesList');
  const clearRecentSearchesBtn = document.getElementById('clearRecentSearchesBtn');
  const sourceFilters = document.getElementById('sourceFilters');
  const previewModal = document.getElementById('previewModal');
  const previewModalPanel = previewModal.querySelector('.modal-panel');
  const previewTitle = document.getElementById('previewTitle');
  const previewSourceBadge = document.getElementById('previewSourceBadge');
  const previewPath = document.getElementById('previewPath');
  const previewImage = document.getElementById('previewImage');
  const previewText = document.getElementById('previewText');
  const previewOpenBtn = document.getElementById('previewOpenBtn');
  const previewCloseBtn = document.getElementById('previewCloseBtn');
  const previewModeBtn = document.getElementById('previewModeBtn');
  const previewPinBtn = document.getElementById('previewPinBtn');
  const previewCopyBtn = document.getElementById('previewCopyBtn');
  const previewDeleteBtn = document.getElementById('previewDeleteBtn');
  const previewMarkdown = document.getElementById('previewMarkdown');
  const previewEditBtn = document.getElementById('previewEditBtn');
  const previewSaveEditBtn = document.getElementById('previewSaveEditBtn');
  const previewCancelEditBtn = document.getElementById('previewCancelEditBtn');
  const previewEditSplit = document.getElementById('previewEditSplit');
  const previewEditor = document.getElementById('previewEditor');
  const previewLivePane = document.getElementById('previewLivePane');
  const previewLiveMarkdown = document.getElementById('previewLiveMarkdown');
  const previewBackBtn = document.getElementById('previewBackBtn');
  const previewBacklinksSection = document.getElementById('previewBacklinksSection');
  const previewBacklinksList = document.getElementById('previewBacklinksList');
  const previewRelatedSection = document.getElementById('previewRelatedSection');
  const previewRelatedList = document.getElementById('previewRelatedList');
  const tagCloudSection = document.getElementById('tagCloudSection');
  const tagCloudList = document.getElementById('tagCloudList');
  const graphBtn = document.getElementById('graphBtn');
  const graphModal = document.getElementById('graphModal');
  const graphCloseBtn = document.getElementById('graphCloseBtn');
  const graphStatsBadge = document.getElementById('graphStatsBadge');
  const graphCanvas = document.getElementById('graphCanvas');
  const graphEmpty = document.getElementById('graphEmpty');
  const graphTooltip = document.getElementById('graphTooltip');
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importFileInput = document.getElementById('importFileInput');
  const backupStatus = document.getElementById('backupStatus');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const shortcutsBtn = document.getElementById('shortcutsBtn');
  const shortcutsModal = document.getElementById('shortcutsModal');
  const shortcutsCloseBtn = document.getElementById('shortcutsCloseBtn');
  const dailyNoteBtn = document.getElementById('dailyNoteBtn');
  const dropOverlay = document.getElementById('dropOverlay');
  const langSelect = document.getElementById('langSelect');
  const ocrLangSelect = document.getElementById('ocrLangSelect');
  const sinceSelect = document.getElementById('sinceSelect');
  const pinnedToggleBtn = document.getElementById('pinnedToggleBtn');
  const recentSection = document.getElementById('recentSection');
  const recentList = document.getElementById('recentList');

  const FALLBACK_EN = {
    folders: 'Indexed Folders',
    reindex: 'Reindex',
    add: 'Add',
    builtInNotesOnly: 'Built-in notes only',
    removeFolder: 'Remove folder',
    autoCapture: 'Auto Capture',
    screenshotOcr: 'Screenshot OCR',
    clipboardMemory: 'Clipboard Memory',
    clipboardNotice: 'Passwords & API keys are filtered automatically; data never leaves this device.',
    ocrLangLabel: 'OCR Language',
    ocrLangAuto: 'Auto-detect',
    localAi: 'Local AI',
    llmProviderOllama: 'Ollama',
    llmProviderOpenAi: 'OpenAI-compatible (LM Studio / llama.cpp)',
    llmBaseUrlPlaceholder: 'http://127.0.0.1:11434',
    autoChatModel: 'Auto (first chat model)',
    autoChatModelNamed: 'Auto ({model})',
    configuredSuffix: '{model} (configured)',
    quickNote: 'Quick Note',
    notePlaceholder: 'Capture a thought, snippet, or reminder locally...',
    save: 'Save',
    saving: 'Saving...',
    savedIndexed: 'Saved & indexed',
    memoryStatus: 'Memory Status',
    docs: 'Docs',
    chunks: 'Chunks',
    vectors: 'Vectors',
    downloadModel: 'Download model (~120MB)',
    downloadingModel: 'Downloading model...',
    embeddingVectors: 'Embedding vectors ({n} left)...',
    scanningFiles: 'Scanning files ({n} seen)...',
    searchPlaceholder: 'Ask your memory anything... (source:note ext:md since:7d)',
    askAi: '✨ Ask AI',
    summarize: 'Summarize',
    stop: 'Stop',
    filterAll: 'All',
    filterFiles: 'Files',
    filterNotes: 'Notes',
    filterClips: 'Web Clips',
    filterScreenshots: 'Screenshots',
    filterClipboard: 'Clipboard',
    filterPlugins: 'Plugins',
    sinceAny: 'Any time',
    since24h: '24h',
    since7d: '7d',
    since30d: '30d',
    modeHybrid: 'Hybrid',
    modeKeyword: 'Keyword',
    modeRecent: 'Recent',
    resultsCount: '{n} results · {ms}ms',
    aiAnswerTitle: '✨ Local AI Answer',
    aiSearching: 'Searching…',
    aiThinking: 'Thinking…',
    aiDone: 'Done · {ms}ms',
    aiStopped: 'Stopped',
    aiUnavailable: 'Unavailable',
    copy: 'Copy',
    copied: 'Copied',
    close: 'Close',
    emptyTitle: 'Search across your local second brain',
    emptyDesc: 'Try natural-language questions, keywords, or filters like source:note ext:md since:7d.',
    recentHeading: 'Recent Memories',
    noResults: 'No matching documents found. Try another query or add more folders.',
    preview: 'Preview',
    openFile: 'Open file',
    delete: 'Delete',
    confirmDelete: 'Confirm?',
    raw: 'Raw',
    rendered: 'Rendered',
    loading: 'Loading…',
    previewUnavailable: 'Preview unavailable',
    noExtractedText: '(No extracted text content)',
    untitled: 'Untitled',
    on: 'on',
    off: 'off',
    foldersCount: '{n} folders',
    savedCount: '{n} saved',
    timeJustNow: 'just now',
    timeMinsAgo: '{n}m ago',
    timeHoursAgo: '{n}h ago',
    timeDaysAgo: '{n}d ago',
    relatedMemories: 'Related Memories',
    back: 'Back',
    similarityMatch: '{pct}% match',
    graph: 'Graph',
    graphTitle: 'Memory Graph',
    graphEmpty: 'No memories to visualize yet.',
    graphHint: 'Drag nodes · Scroll to zoom · Click a node to preview',
    graphStats: '{nodes} nodes · {edges} links',
    tagsHeading: 'Tags',
    edit: 'Edit',
    cancel: 'Cancel',
    savedChanges: 'Saved',
    exportBackup: 'Export',
    importBackup: 'Import',
    exporting: 'Exporting…',
    importing: 'Importing…',
    importResult: 'Imported {imported} · {skipped} skipped',
    importFailed: 'Import failed: {msg}',
    pin: 'Pin',
    unpin: 'Pinned',
    pinnedOnly: '⭐ Pinned',
    saveAsNote: 'Save as note',
    savedAsNote: 'Saved to notes',
    dailyNote: 'Today',
    themeToggle: 'Toggle theme',
    shortcuts: 'Shortcuts',
    shortcutsTitle: 'Keyboard Shortcuts',
    dropHint: 'Drop .md / .txt notes or Lumen .json backup to import',
    droppedSaved: 'Imported {n} file(s)',
    shortcutSearch: 'Focus search',
    shortcutGraph: 'Open Knowledge Graph',
    shortcutDaily: 'Open Today\'s Daily Note',
    backlinks: 'Backlinks',
    livePreview: 'Live Preview',
    aiFollowupPlaceholder: 'Ask a follow-up question…',
    send: 'Send',
    recentSearches: 'Recent Searches',
    clear: 'Clear',
  };

  let localeManifest = [{ code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' }];
  const loadedDicts = new Map([['en', FALLBACK_EN]]);
  let currentLang = 'en';
  let currentResults = [];
  let selectedIndex = -1;
  let activeSource = '';
  let activeSince = '';
  let activePinned = false;
  let lastAiQuery = '';
  let previewDoc = null;
  let previewHistory = [];
  let previewRequestSeq = 0;
  let previewRenderMode = 'rendered';
  let previewEditing = false;
  let deleteArmed = false;
  let searchTimer = null;
  let lastStatusData = null;
  let lastLlmData = null;

  function resolveClientLocale(input, codes) {
    const fallback = codes.includes('en') ? 'en' : codes[0] || 'en';
    if (!input) return fallback;
    const lower = String(input).trim().replace(/_/g, '-').toLowerCase();
    const exact = codes.find((c) => c.toLowerCase() === lower);
    if (exact) return exact;
    if (lower === 'zh' || lower.startsWith('zh-hans') || lower === 'zh-sg' || lower === 'zh-my') {
      if (codes.includes('zh-CN')) return 'zh-CN';
    }
    if (lower.startsWith('zh-hant') || lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo') {
      if (codes.includes('zh-TW')) return 'zh-TW';
    }
    const primary = lower.split('-')[0];
    return codes.find((c) => c.toLowerCase() === primary || c.toLowerCase().split('-')[0] === primary) || fallback;
  }

  function t(key, vars = {}) {
    const active = loadedDicts.get(currentLang) || FALLBACK_EN;
    const base = loadedDicts.get('en') || FALLBACK_EN;
    const raw = active[key] || base[key] || key;
    return String(raw).replace(/\{([a-zA-Z0-9_]+)\}/g, (full, k) =>
      Object.prototype.hasOwnProperty.call(vars, k) && vars[k] !== undefined ? String(vars[k]) : full
    );
  }

  async function fetchLocaleDict(code) {
    if (loadedDicts.has(code) && !(code === 'en' && loadedDicts.get('en') === FALLBACK_EN)) {
      return loadedDicts.get(code);
    }
    try {
      const res = await fetch(`/locales/${encodeURIComponent(code)}.json`);
      if (!res.ok) return FALLBACK_EN;
      const dict = await res.json();
      loadedDicts.set(code, dict);
      return dict;
    } catch {
      return loadedDicts.get('en') || FALLBACK_EN;
    }
  }

  function populateLangSelect() {
    langSelect.replaceChildren();
    for (const loc of localeManifest) {
      const opt = document.createElement('option');
      opt.value = loc.code;
      opt.textContent = loc.nativeName || loc.name || loc.code;
      langSelect.appendChild(opt);
    }
    langSelect.value = currentLang;
  }

  function applyLanguage() {
    const meta = localeManifest.find((l) => l.code === currentLang) || { code: 'en', dir: 'ltr' };
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir === 'rtl' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
    langSelect.value = currentLang;
    updatePreviewModeButton();
    if (!deleteArmed) previewDeleteBtn.textContent = t('delete');
    if (lastStatusData) renderStatus(lastStatusData);
    if (lastLlmData) renderLlmStatus(lastLlmData);
  }

  async function switchLanguage(code) {
    const codes = localeManifest.map((l) => l.code);
    const resolved = resolveClientLocale(code, codes);
    await fetchLocaleDict('en');
    await fetchLocaleDict(resolved);
    currentLang = resolved;
    localStorage.setItem('lumen_lang', currentLang);
    applyLanguage();
    if (searchInput.value.trim()) runSearch();
    else loadRecentMemories();
  }

  async function initLocales() {
    try {
      const res = await fetch('/locales/manifest.json');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.locales) && data.locales.length > 0) {
          localeManifest = data.locales;
        }
      }
    } catch {
      // keep default en manifest
    }
    const codes = localeManifest.map((l) => l.code);
    const saved = localStorage.getItem('lumen_lang');
    const desired = saved || navigator.language || 'en';
    currentLang = resolveClientLocale(desired, codes);
    populateLangSelect();
    await fetchLocaleDict('en');
    if (currentLang !== 'en') {
      await fetchLocaleDict(currentLang);
    }
    applyLanguage();
  }
  let pollTimer = null;
  let aiAbort = null;
  let searchAbort = null;
  let lastAiAnswerText = '';
  let lastAiSources = [];
  let lastAiCited = [];
  let aiHistory = [];
  const RECENT_SEARCHES_KEY = 'lumen_recent_searches';

  function loadRecentSearches() {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string' && x.trim()).slice(0, 6) : [];
    } catch {
      return [];
    }
  }

  function renderRecentSearches() {
    const items = loadRecentSearches();
    recentSearchesList.replaceChildren();
    if (items.length === 0) {
      recentSearchesSection.classList.add('hidden');
      return;
    }
    recentSearchesSection.classList.remove('hidden');
    for (const q of items) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = q;
      chip.addEventListener('click', () => {
        searchInput.value = q;
        runSearch();
        searchInput.focus();
      });
      recentSearchesList.appendChild(chip);
    }
  }

  function recordRecentSearch(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q || q.length > 120) return;
    const prev = loadRecentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase());
    const next = [q, ...prev].slice(0, 6);
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    renderRecentSearches();
  }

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
    if (mins < 1) return t('timeJustNow');
    if (mins < 60) return t('timeMinsAgo', { n: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('timeHoursAgo', { n: hours });
    const days = Math.floor(hours / 24);
    return t('timeDaysAgo', { n: days });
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
      span.textContent = t('builtInNotesOnly');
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
      btn.title = t('removeFolder');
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
    lastStatusData = data;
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
    if (!searchInput.value.trim()) {
      modePill.textContent = state === 'ready' ? t('modeHybrid') : t('modeKeyword');
    }

    const cap = data.capture || {};
    const shots = cap.screenshots || {};
    const clip = cap.clipboard || {};
    toggleScreenshots.checked = Boolean(shots.enabled);
    toggleClipboard.checked = Boolean(clip.enabled);
    const folderCount = Array.isArray(shots.folders) ? shots.folders.length : 0;
    const shotStateTxt = shots.enabled ? t('on') : t('off');
    screenshotsSub.textContent = `${shotStateTxt} · ${shots.ocr || 'unsupported'} · ${t('foldersCount', { n: folderCount })}`;
    const clipStateTxt = clip.enabled ? (clip.state || t('on')) : t('off');
    clipboardSub.textContent = `${clipStateTxt} · ${t('savedCount', { n: clip.captured || 0 })}`;
    clipboardNotice.classList.toggle('hidden', !clip.enabled);

    const desiredOcrLang = shots.ocrLang || 'auto';
    if (Array.isArray(shots.availableOcrLangs)) {
      for (const tag of shots.availableOcrLangs) {
        if (![...ocrLangSelect.options].some((o) => o.value === tag)) {
          const opt = document.createElement('option');
          opt.value = tag;
          opt.textContent = tag;
          ocrLangSelect.appendChild(opt);
        }
      }
    }
    if (![...ocrLangSelect.options].some((o) => o.value === desiredOcrLang)) {
      const opt = document.createElement('option');
      opt.value = desiredOcrLang;
      opt.textContent = desiredOcrLang;
      ocrLangSelect.appendChild(opt);
    }
    ocrLangSelect.value = desiredOcrLang;

    const idx = data.indexer || {};
    const busy = Boolean(idx.running || state === 'downloading');
    progressWrap.classList.toggle('hidden', !busy);
    if (state === 'downloading') {
      progressLabel.textContent = t('downloadingModel');
    } else if (idx.phase === 'embedding') {
      progressLabel.textContent = t('embeddingVectors', { n: idx.chunksPending });
    } else if (idx.running) {
      progressLabel.textContent = t('scanningFiles', { n: idx.filesSeen });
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
    modePill.textContent = payload.mode === 'hybrid'
      ? t('modeHybrid')
      : payload.mode === 'recent'
        ? t('modeRecent')
        : t('modeKeyword');
    tookMs.textContent = searchInput.value.trim()
      ? t('resultsCount', { n: currentResults.length, ms: payload.tookMs })
      : '';

    resultsList.replaceChildren();
    if (!searchInput.value.trim()) {
      emptyState.classList.remove('hidden');
      renderRecentSearches();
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
      title.textContent = `${item.pinned ? '★ ' : ''}${item.title || 'Untitled'}`;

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
      } else if (item.source === 'clip') {
        const wb = document.createElement('span');
        wb.className = 'badge source';
        wb.textContent = '🌐 clip';
        badges.appendChild(wb);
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
      if (Array.isArray(item.tags) && item.tags.length > 0) {
        const tagRow = document.createElement('div');
        tagRow.className = 'result-tags';
        for (const tag of item.tags.slice(0, 6)) {
          const tb = document.createElement('button');
          tb.type = 'button';
          tb.className = 'mini-tag';
          tb.textContent = `#${tag}`;
          tb.addEventListener('click', (e) => {
            e.stopPropagation();
            searchInput.value = `tag:${tag}`;
            runSearch();
            searchInput.focus();
          });
          tagRow.appendChild(tb);
        }
        body.appendChild(tagRow);
      }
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
    if (searchInput.value.trim()) recordRecentSearch(searchInput.value.trim());
    await apiJson('/api/open', {
      method: 'POST',
      body: JSON.stringify({ docId: item.docId }),
    });
  }

  function appendInlineMarkdown(parent, text) {
    const re = /(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
    let last = 0;
    let match;
    while ((match = re.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      const token = match[0];
      if (token.startsWith('[[') && token.endsWith(']]')) {
        const inner = token.slice(2, -2);
        const [rawTarget, rawAlias] = inner.split('|');
        const target = (rawTarget || '').split('#')[0].trim();
        const label = (rawAlias || rawTarget || '').trim();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wikilink-btn';
        btn.textContent = label;
        btn.addEventListener('click', async () => {
          try {
            const res = await fetch(`/api/resolve-link?target=${encodeURIComponent(target)}`);
            if (res.ok) {
              const data = await res.json();
              if (data?.match?.docId) {
                openPreview(data.match.docId, { pushHistory: true });
                return;
              }
            }
          } catch {
            // fall through to search
          }
          closePreview();
          searchInput.value = target;
          runSearch();
          searchInput.focus();
        });
        parent.appendChild(btn);
      } else if (token.startsWith('**') && token.endsWith('**')) {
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
    let listTag = null;
    let quoteEl = null;

    const flushList = () => {
      if (listEl) {
        container.appendChild(listEl);
        listEl = null;
        listTag = null;
      }
    };
    const flushQuote = () => {
      if (quoteEl) {
        container.appendChild(quoteEl);
        quoteEl = null;
      }
    };

    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        flushList();
        flushQuote();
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
        flushQuote();
        continue;
      }

      if (/^(?:---+|\*\*\*+)$/.test(trimmed)) {
        flushList();
        flushQuote();
        container.appendChild(document.createElement('hr'));
        continue;
      }

      const hm = line.match(/^(#{1,3})\s+(.+)$/);
      if (hm) {
        flushList();
        flushQuote();
        const tag = `h${hm[1].length}`;
        const h = document.createElement(tag);
        appendInlineMarkdown(h, hm[2]);
        container.appendChild(h);
        continue;
      }

      const qm = line.match(/^\s*>\s?(.*)$/);
      if (qm) {
        flushList();
        if (!quoteEl) quoteEl = document.createElement('blockquote');
        const qp = document.createElement('p');
        appendInlineMarkdown(qp, qm[1]);
        quoteEl.appendChild(qp);
        continue;
      }

      const tm = line.match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/);
      if (tm) {
        flushQuote();
        if (listTag !== 'ul') {
          flushList();
          listEl = document.createElement('ul');
          listTag = 'ul';
        }
        const li = document.createElement('li');
        li.className = 'md-task';
        const cb = document.createElement('span');
        cb.className = 'md-checkbox';
        cb.textContent = tm[1].toLowerCase() === 'x' ? '☑' : '☐';
        const label = document.createElement('span');
        appendInlineMarkdown(label, tm[2]);
        li.append(cb, label);
        listEl.appendChild(li);
        continue;
      }

      const lm = line.match(/^\s*[-*]\s+(.+)$/);
      if (lm) {
        flushQuote();
        if (listTag !== 'ul') {
          flushList();
          listEl = document.createElement('ul');
          listTag = 'ul';
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, lm[1]);
        listEl.appendChild(li);
        continue;
      }

      const om = line.match(/^\s*\d+\.\s+(.+)$/);
      if (om) {
        flushQuote();
        if (listTag !== 'ol') {
          flushList();
          listEl = document.createElement('ol');
          listTag = 'ol';
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, om[1]);
        listEl.appendChild(li);
        continue;
      }

      flushList();
      flushQuote();
      const p = document.createElement('p');
      appendInlineMarkdown(p, line);
      container.appendChild(p);
    }

    flushList();
    flushQuote();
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

  function updatePinButton() {
    const isPinned = Boolean(previewDoc?.pinned);
    previewPinBtn.classList.toggle('pinned', isPinned);
    previewPinBtn.textContent = isPinned ? `★ ${t('unpin')}` : `☆ ${t('pin')}`;
  }

  function updatePreviewModeButton() {
    updatePinButton();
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

  function setPreviewEditing(active) {
    previewEditing = Boolean(active);
    const md = Boolean(previewDoc && isMarkdownDoc(previewDoc));
    previewEditSplit.classList.toggle('hidden', !previewEditing);
    previewLivePane.classList.toggle('hidden', !md);
    if (previewModalPanel) {
      previewModalPanel.classList.toggle('editing-split', previewEditing && md);
    }
    previewSaveEditBtn.classList.toggle('hidden', !previewEditing);
    previewCancelEditBtn.classList.toggle('hidden', !previewEditing);
    previewEditBtn.classList.toggle('hidden', previewEditing || !previewDoc?.canEdit);
    previewModeBtn.classList.toggle('hidden', previewEditing || !md);
    if (previewEditing) {
      previewEditor.value = previewDoc?.text || '';
      if (md) {
        renderMarkdownSafe(previewLiveMarkdown, previewEditor.value);
      }
      previewMarkdown.classList.add('hidden');
      previewText.classList.add('hidden');
      previewEditor.focus();
    } else {
      renderPreviewContent();
    }
  }

  function closePreview() {
    previewModal.classList.add('hidden');
    if (previewModalPanel) previewModalPanel.classList.remove('editing-split');
    previewDoc = null;
    previewHistory = [];
    previewRequestSeq++;
    previewEditing = false;
    previewEditSplit.classList.add('hidden');
    previewSaveEditBtn.classList.add('hidden');
    previewCancelEditBtn.classList.add('hidden');
    previewEditBtn.classList.add('hidden');
    previewBackBtn.classList.add('hidden');
    previewBacklinksSection.classList.add('hidden');
    previewBacklinksList.replaceChildren();
    previewRelatedSection.classList.add('hidden');
    previewRelatedList.replaceChildren();
    deleteArmed = false;
    previewDeleteBtn.classList.remove('confirming');
    previewDeleteBtn.textContent = t('delete');
  }

  function renderBacklinks(items) {
    previewBacklinksList.replaceChildren();
    if (!Array.isArray(items) || items.length === 0) {
      previewBacklinksSection.classList.add('hidden');
      return;
    }
    previewBacklinksSection.classList.remove('hidden');
    for (const item of items) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'related-card';

      const top = document.createElement('div');
      top.className = 'related-card-top';
      const title = document.createElement('span');
      title.className = 'related-card-title';
      title.textContent = `${item.pinned ? '★ ' : ''}${item.title || t('untitled')}`;
      const srcBadge = document.createElement('span');
      srcBadge.className = 'badge source';
      srcBadge.textContent = item.source || 'file';
      top.append(title, srcBadge);

      const meta = document.createElement('div');
      meta.className = 'related-card-meta';
      const extSpan = document.createElement('span');
      extSpan.textContent = item.ext || '';
      const timeSpan = document.createElement('span');
      timeSpan.textContent = formatRelativeTime(item.mtime);
      meta.append(extSpan, timeSpan);

      card.append(top, meta);
      card.addEventListener('click', () => openPreview(item.docId, { pushHistory: true }));
      previewBacklinksList.appendChild(card);
    }
  }

  function renderRelatedMemories(items) {
    previewRelatedList.replaceChildren();
    if (!Array.isArray(items) || items.length === 0) {
      previewRelatedSection.classList.add('hidden');
      return;
    }
    previewRelatedSection.classList.remove('hidden');
    for (const item of items) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'related-card';

      const top = document.createElement('div');
      top.className = 'related-card-top';
      const title = document.createElement('span');
      title.className = 'related-card-title';
      title.textContent = item.title || t('untitled');
      const srcBadge = document.createElement('span');
      srcBadge.className = 'badge source';
      srcBadge.textContent = item.source || 'file';
      top.append(title, srcBadge);

      const meta = document.createElement('div');
      meta.className = 'related-card-meta';
      const extSpan = document.createElement('span');
      extSpan.textContent = item.ext || '';
      meta.appendChild(extSpan);
      if (typeof item.similarity === 'number') {
        const simSpan = document.createElement('span');
        simSpan.className = 'related-card-sim';
        const pct = Math.max(0, Math.min(100, Math.round(item.similarity * 100)));
        simSpan.textContent = t('similarityMatch', { pct });
        meta.appendChild(simSpan);
      }

      card.append(top, meta);
      card.addEventListener('click', () => openPreview(item.docId, { pushHistory: true }));
      previewRelatedList.appendChild(card);
    }
  }

  async function openPreview(docId, { pushHistory = false, keepHistory = false } = {}) {
    if (!docId) return;
    if (pushHistory && previewDoc?.docId && previewDoc.docId !== docId) {
      previewHistory.push(previewDoc.docId);
    } else if (!pushHistory && !keepHistory) {
      previewHistory = [];
    }
    const reqSeq = ++previewRequestSeq;
    previewBackBtn.classList.toggle('hidden', previewHistory.length === 0);
    previewBacklinksSection.classList.add('hidden');
    previewBacklinksList.replaceChildren();
    previewRelatedSection.classList.add('hidden');
    previewRelatedList.replaceChildren();
    deleteArmed = false;
    previewDeleteBtn.classList.remove('confirming');
    previewDeleteBtn.classList.add('hidden');
    previewDeleteBtn.textContent = t('delete');
    previewEditing = false;
    if (previewModalPanel) previewModalPanel.classList.remove('editing-split');
    previewEditSplit.classList.add('hidden');
    previewSaveEditBtn.classList.add('hidden');
    previewCancelEditBtn.classList.add('hidden');
    previewEditBtn.classList.add('hidden');
    previewModeBtn.classList.add('hidden');
    previewMarkdown.classList.add('hidden');
    previewMarkdown.replaceChildren();
    previewTitle.textContent = t('loading');
    previewSourceBadge.textContent = '';
    previewPath.textContent = '';
    previewText.textContent = '';
    previewText.classList.remove('hidden');
    previewImage.classList.add('hidden');
    previewImage.removeAttribute('src');
    previewModal.classList.remove('hidden');

    const backlinksPromise = fetch(`/api/backlinks?docId=${encodeURIComponent(docId)}&limit=20`)
      .then((r) => (r.ok ? r.json() : { backlinks: [] }))
      .catch(() => ({ backlinks: [] }));

    const relatedPromise = fetch(`/api/related?docId=${encodeURIComponent(docId)}&limit=5`)
      .then((r) => (r.ok ? r.json() : { results: [] }))
      .catch(() => ({ results: [] }));

    try {
      const res = await fetch(`/api/doc?docId=${encodeURIComponent(docId)}`);
      if (!res.ok) throw new Error(`Failed to load document (${res.status})`);
      const doc = await res.json();
      if (reqSeq !== previewRequestSeq) return;
      previewDoc = doc;
      previewRenderMode = isMarkdownDoc(doc) ? 'rendered' : 'raw';
      previewTitle.textContent = doc.title || t('untitled');
      previewSourceBadge.textContent = doc.source || 'file';
      previewPath.textContent = doc.path || '';
      previewDeleteBtn.classList.toggle('hidden', !doc.canDelete);
      previewEditBtn.classList.toggle('hidden', !doc.canEdit);
      if (doc.isImage) {
        previewImage.src = `/api/thumb?docId=${encodeURIComponent(doc.docId)}`;
        previewImage.classList.remove('hidden');
      }
      renderPreviewContent();
      const [backlinksData, relatedData] = await Promise.all([backlinksPromise, relatedPromise]);
      if (reqSeq === previewRequestSeq) {
        renderBacklinks(backlinksData.backlinks || []);
        renderRelatedMemories(relatedData.results || []);
      }
    } catch (err) {
      if (reqSeq !== previewRequestSeq) return;
      previewTitle.textContent = t('previewUnavailable');
      previewText.textContent = err?.message || String(err);
    }
  }

  async function loadTagCloud() {
    try {
      const data = await fetch('/api/tags?limit=18').then((r) => r.json());
      const items = data.tags || [];
      tagCloudList.replaceChildren();
      if (items.length === 0) {
        tagCloudSection.classList.add('hidden');
        return;
      }
      tagCloudSection.classList.remove('hidden');
      for (const item of items) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'tag-chip';
        const label = document.createElement('span');
        label.textContent = `#${item.tag}`;
        const count = document.createElement('span');
        count.className = 'tag-chip-count';
        count.textContent = String(item.count);
        chip.append(label, count);
        chip.addEventListener('click', () => {
          searchInput.value = `tag:${item.tag}`;
          runSearch();
          searchInput.focus();
        });
        tagCloudList.appendChild(chip);
      }
    } catch {
      tagCloudSection.classList.add('hidden');
    }
  }

  // ---------------- Interactive Knowledge Graph ----------------
  const GRAPH_COLORS = {
    note: '#22D3EE',
    clip: '#F472B6',
    file: '#8B5CF6',
    screenshot: '#FBBF24',
    clipboard: '#4ADE80',
    plugin: '#FB923C',
  };

  let graphState = null;
  let graphRaf = null;

  function stopGraphLoop() {
    if (graphRaf) {
      cancelAnimationFrame(graphRaf);
      graphRaf = null;
    }
  }

  function closeGraph() {
    stopGraphLoop();
    graphModal.classList.add('hidden');
    graphTooltip.classList.add('hidden');
  }

  function resizeGraphCanvas() {
    const rect = graphCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    graphCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    graphCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    return { w: rect.width, h: rect.height, dpr };
  }

  function graphScreenToWorld(sx, sy) {
    return {
      x: (sx - graphState.panX) / graphState.zoom,
      y: (sy - graphState.panY) / graphState.zoom,
    };
  }

  function pickGraphNode(sx, sy) {
    if (!graphState) return null;
    const { x, y } = graphScreenToWorld(sx, sy);
    let best = null;
    let bestDist = 14 / graphState.zoom;
    for (const n of graphState.nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestDist + n.r) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  function stepGraphPhysics() {
    if (!graphState || graphState.nodes.length === 0) return;
    const nodes = graphState.nodes;
    const edges = graphState.edges;
    const nodeById = graphState.nodeById;
    const nLen = nodes.length;

    for (let i = 0; i < nLen; i++) {
      const a = nodes[i];
      a.vx += -a.x * 0.0025;
      a.vy += -a.y * 0.0025;
      for (let j = i + 1; j < nLen; j++) {
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 16;
        if (distSq > 90000) continue;
        const dist = Math.sqrt(distSq);
        const force = 520 / distSq;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.vx -= fx;
        a.vy -= fy;
        b.vx += fx;
        b.vy += fy;
      }
    }

    for (const e of edges) {
      const a = nodeById.get(e.source);
      const b = nodeById.get(e.target);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = e.type === 'wikilink' ? 88 : e.type === 'tag' ? 110 : 128;
      const k = e.type === 'wikilink' ? 0.025 : 0.014;
      const force = (dist - targetLen) * k;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    for (const n of nodes) {
      if (graphState.dragNode === n) {
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      n.vx *= 0.84;
      n.vy *= 0.84;
      n.x += Math.max(-8, Math.min(8, n.vx));
      n.y += Math.max(-8, Math.min(8, n.vy));
    }
  }

  function renderGraphFrame() {
    if (!graphState || graphModal.classList.contains('hidden')) return;
    stepGraphPhysics();

    const { w, h, dpr } = graphState.dims;
    const ctx = graphCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(graphState.panX, graphState.panY);
    ctx.scale(graphState.zoom, graphState.zoom);

    const hovered = graphState.hoverNode;
    const neighborIds = new Set();
    if (hovered) {
      neighborIds.add(hovered.id);
      for (const e of graphState.edges) {
        if (e.source === hovered.id) neighborIds.add(e.target);
        if (e.target === hovered.id) neighborIds.add(e.source);
      }
    }

    const isLight = document.documentElement.dataset.theme === 'light';
    const nodeStroke = isLight ? '#FFFFFF' : '#0B0B1A';
    const labelActive = isLight ? '#0F172A' : '#E2E8F0';
    const labelMuted = isLight ? '#94A3B8' : '#64748B';
    const semanticEdgeColor = isLight ? '#64748B' : '#94A3B8';

    for (const e of graphState.edges) {
      const a = graphState.nodeById.get(e.source);
      const b = graphState.nodeById.get(e.target);
      if (!a || !b) continue;
      const active = hovered && (e.source === hovered.id || e.target === hovered.id);
      ctx.globalAlpha = hovered ? (active ? 0.92 : 0.08) : (e.type === 'wikilink' ? 0.65 : e.type === 'tag' ? 0.45 : 0.28);
      ctx.strokeStyle = e.type === 'wikilink' ? '#22D3EE' : e.type === 'tag' ? '#F472B6' : semanticEdgeColor;
      ctx.lineWidth = (active ? 2 : 1.1) / graphState.zoom;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.font = `${Math.max(10, 11 / graphState.zoom)}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    for (const n of graphState.nodes) {
      const active = !hovered || neighborIds.has(n.id);
      ctx.globalAlpha = active ? 1 : 0.2;
      const col = GRAPH_COLORS[n.source] || '#8B5CF6';

      if (hovered === n) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 6, 0, Math.PI * 2);
        ctx.fillStyle = `${col}33`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = 1.5 / graphState.zoom;
      ctx.strokeStyle = nodeStroke;
      ctx.stroke();

      if (graphState.zoom >= 0.72 || hovered === n || (hovered && neighborIds.has(n.id))) {
        const label = n.title.length > 22 ? `${n.title.slice(0, 22)}…` : n.title;
        ctx.fillStyle = active ? labelActive : labelMuted;
        ctx.fillText(label, n.x + n.r + 5, n.y);
      }
    }

    ctx.restore();
    graphRaf = requestAnimationFrame(renderGraphFrame);
  }

  async function openGraph() {
    graphModal.classList.remove('hidden');
    graphEmpty.classList.add('hidden');
    graphTooltip.classList.add('hidden');
    graphStatsBadge.textContent = t('loading');

    const dims = resizeGraphCanvas();
    let payload = { nodes: [], edges: [], stats: { nodeCount: 0, edgeCount: 0 } };
    try {
      payload = await fetch('/api/graph?maxNodes=80').then((r) => r.json());
    } catch {
      payload = { nodes: [], edges: [], stats: { nodeCount: 0, edgeCount: 0 } };
    }

    const rawNodes = payload.nodes || [];
    const rawEdges = payload.edges || [];
    graphStatsBadge.textContent = t('graphStats', {
      nodes: rawNodes.length,
      edges: rawEdges.length,
    });

    if (rawNodes.length === 0) {
      graphEmpty.classList.remove('hidden');
      stopGraphLoop();
      const ctx = graphCanvas.getContext('2d');
      ctx.setTransform(dims.dpr, 0, 0, dims.dpr, 0, 0);
      ctx.clearRect(0, 0, dims.w, dims.h);
      return;
    }

    const degree = new Map();
    for (const e of rawEdges) {
      degree.set(e.source, (degree.get(e.source) || 0) + 1);
      degree.set(e.target, (degree.get(e.target) || 0) + 1);
    }

    const radius = Math.min(dims.w, dims.h) * 0.3;
    const nodes = rawNodes.map((n, idx) => {
      const angle = (idx / rawNodes.length) * Math.PI * 2;
      const deg = degree.get(n.id) || 0;
      return {
        ...n,
        x: Math.cos(angle) * radius * (0.65 + (idx % 3) * 0.16),
        y: Math.sin(angle) * radius * (0.65 + (idx % 3) * 0.16),
        vx: 0,
        vy: 0,
        r: Math.min(12, 5.5 + Math.sqrt(deg) * 1.4),
      };
    });

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    graphState = {
      nodes,
      edges: rawEdges,
      nodeById,
      dims,
      panX: dims.w / 2,
      panY: dims.h / 2,
      zoom: 1,
      hoverNode: null,
      dragNode: null,
      panning: false,
      moved: false,
      lastX: 0,
      lastY: 0,
    };

    stopGraphLoop();
    graphRaf = requestAnimationFrame(renderGraphFrame);
  }

  async function loadRecentMemories() {
    try {
      const params = new URLSearchParams({ limit: '12' });
      if (activeSource) params.set('source', activeSource);
      if (activeSince) params.set('since', activeSince);
      if (activePinned) params.set('pinned', '1');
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
        title.textContent = `${item.pinned ? '★ ' : ''}${item.title || 'Untitled'}`;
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

  // ---------------- Local AI (Ollama / OpenAI-compatible) ----------------
  function renderLlmStatus(data) {
    lastLlmData = data;
    const state = data.state || 'offline';
    llmBadge.className = `semantic-badge ${state}`;
    llmBadge.textContent = state;
    llmHint.textContent = data.message || '';
    if (llmProviderSelect) {
      llmProviderSelect.value = data.provider === 'openai' ? 'openai' : 'ollama';
    }
    if (llmUrlInput && document.activeElement !== llmUrlInput) {
      llmUrlInput.value = data.baseUrl || '';
    }

    const prevValue = data.configuredModel || 'auto';
    llmModelSelect.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = data.defaultModel
      ? t('autoChatModelNamed', { model: data.defaultModel })
      : t('autoChatModel');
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
      customOpt.textContent = t('configuredSuffix', { model: prevValue });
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
      btn.addEventListener('click', () => openPreview(s.docId));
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

      const re = /(\*\*[^*]+\*\*|`[^`]+`|\[(\d+(?:\s*,\s*\d+)*)\])/g;
      let last = 0;
      let match;
      while ((match = re.exec(line)) !== null) {
        if (match.index > last) {
          p.appendChild(document.createTextNode(line.slice(last, match.index)));
        }
        const token = match[0];
        if (token.startsWith('**') && token.endsWith('**')) {
          const strong = document.createElement('strong');
          strong.textContent = token.slice(2, -2);
          p.appendChild(strong);
        } else if (token.startsWith('`') && token.endsWith('`')) {
          const code = document.createElement('code');
          code.textContent = token.slice(1, -1);
          p.appendChild(code);
        } else if (match[2] !== undefined) {
          const nums = match[2]
            .split(',')
            .map((x) => Number(x.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxIdx);

          if (nums.length === 0) {
            p.appendChild(document.createTextNode(token));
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
                  openPreview(src.docId);
                });
              }
              p.appendChild(btn);
            }
          }
        } else {
          p.appendChild(document.createTextNode(token));
        }
        last = match.index + token.length;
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
    if (aiFollowupBtn) aiFollowupBtn.disabled = active;
    stopAiBtn.classList.toggle('hidden', !active);
  }

  async function runAskAi(mode = 'ask', { followupQuery = null } = {}) {
    const isFollowup = Boolean(followupQuery && followupQuery.trim());
    const query = isFollowup ? followupQuery.trim() : searchInput.value.trim();
    if (!query) {
      if (isFollowup) aiFollowupInput.focus();
      else searchInput.focus();
      return;
    }

    if (aiAbort) {
      aiAbort.abort();
      aiAbort = null;
    }

    if (!isFollowup) {
      aiHistory = [];
      recordRecentSearch(query);
      // Ensure regular search results below stay in sync
      runSearch().catch(() => {});
    }

    lastAiQuery = query;
    lastAiAnswerText = '';
    lastAiSources = [];
    lastAiCited = [];
    aiCard.classList.remove('hidden');
    aiError.classList.add('hidden');
    aiError.textContent = '';
    aiFollowupForm.classList.add('hidden');
    aiAnswer.replaceChildren();
    aiSources.replaceChildren();
    aiSources.classList.add('hidden');
    aiModelTag.textContent = llmModelSelect.value === 'auto' ? 'auto' : llmModelSelect.value;
    aiStatus.textContent = t('aiSearching');

    const ac = new AbortController();
    aiAbort = ac;
    setAiStreaming(true);

    try {
      const selectedModel = llmModelSelect.value === 'auto' ? null : llmModelSelect.value;
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          mode,
          history: aiHistory,
          model: selectedModel,
          source: activeSource || null,
          since: activeSince || null,
          pinned: activePinned,
          stream: true,
        }),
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
            aiStatus.textContent = lastAiSources.length > 0 ? t('aiThinking') : t('aiDone', { ms: payload.tookMs || 0 });
          } else if (evType === 'token') {
            lastAiAnswerText += payload.delta || '';
            renderAiAnswer(lastAiAnswerText, lastAiSources);
          } else if (evType === 'done') {
            lastAiAnswerText = payload.answer ?? lastAiAnswerText;
            lastAiCited = payload.cited || [];
            if (payload.model) aiModelTag.textContent = payload.model;
            renderAiAnswer(lastAiAnswerText, lastAiSources);
            renderAiSources(lastAiSources, lastAiCited);
            aiStatus.textContent = t('aiDone', { ms: payload.tookMs || 0 });
            if (lastAiAnswerText.trim()) {
              aiHistory.push({ role: 'user', content: query });
              aiHistory.push({ role: 'assistant', content: lastAiAnswerText.trim() });
              if (aiHistory.length > 6) aiHistory = aiHistory.slice(-6);
              aiFollowupForm.classList.remove('hidden');
            }
          } else if (evType === 'error') {
            throw new Error(payload.error || 'Local AI error');
          }
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        aiStatus.textContent = t('aiStopped');
      } else {
        aiStatus.textContent = t('aiUnavailable');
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
    if (searchAbort) {
      searchAbort.abort();
      searchAbort = null;
    }
    if (!q) {
      renderResults({ mode: modePill.textContent.toLowerCase(), tookMs: 0, results: [] });
      return;
    }
    const params = new URLSearchParams({ q, limit: '20' });
    if (activeSource) params.set('source', activeSource);
    if (activeSince) params.set('since', activeSince);
    if (activePinned) params.set('pinned', '1');
    const ac = new AbortController();
    searchAbort = ac;
    try {
      const res = await fetch(`/api/search?${params.toString()}`, { signal: ac.signal });
      if (!res.ok) return;
      const payload = await res.json();
      if (searchAbort === ac) {
        renderResults(payload);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.warn('Search failed:', err);
      }
    } finally {
      if (searchAbort === ac) searchAbort = null;
    }
  }

  // ---------------- Event Listeners ----------------
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 200);
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && previewEditing) {
      e.preventDefault();
      previewSaveEditBtn.click();
      return;
    }
    if (e.key === 'Escape') {
      if (!previewModal.classList.contains('hidden')) {
        e.preventDefault();
        closePreview();
        return;
      }
      if (!shortcutsModal.classList.contains('hidden')) {
        e.preventDefault();
        shortcutsModal.classList.add('hidden');
        return;
      }
      if (!graphModal.classList.contains('hidden')) {
        e.preventDefault();
        closeGraph();
        return;
      }
      if (document.activeElement === searchInput && searchInput.value) {
        e.preventDefault();
        searchInput.value = '';
        runSearch();
        return;
      }
    }
    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '?') {
        e.preventDefault();
        shortcutsModal.classList.toggle('hidden');
        return;
      }
      if (e.key.toLowerCase() === 'g') {
        e.preventDefault();
        openGraph();
        return;
      }
      if (e.key.toLowerCase() === 'd') {
        e.preventDefault();
        openDailyNote();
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
      loadTagCloud();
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

  llmProviderSelect.addEventListener('change', async () => {
    try {
      const data = await apiJson('/api/llm/config', {
        method: 'POST',
        body: JSON.stringify({ provider: llmProviderSelect.value }),
      });
      renderLlmStatus(data);
    } catch (err) {
      llmHint.textContent = err.message;
    }
  });

  llmUrlForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await apiJson('/api/llm/config', {
        method: 'POST',
        body: JSON.stringify({
          provider: llmProviderSelect.value,
          baseUrl: llmUrlInput.value.trim(),
        }),
      });
      llmUrlInput.blur();
      renderLlmStatus(data);
    } catch (err) {
      llmHint.textContent = err.message;
    }
  });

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
    aiHistory = [];
    aiFollowupForm.classList.add('hidden');
    aiFollowupInput.value = '';
    aiCard.classList.add('hidden');
  });
  aiFollowupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = aiFollowupInput.value.trim();
    if (!q) return;
    aiFollowupInput.value = '';
    runAskAi('ask', { followupQuery: q });
  });
  clearRecentSearchesBtn.addEventListener('click', () => {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore storage errors
    }
    renderRecentSearches();
  });
  aiCopyBtn.addEventListener('click', async () => {
    if (!lastAiAnswerText) return;
    try {
      await navigator.clipboard.writeText(lastAiAnswerText);
      aiCopyBtn.textContent = t('copied');
      setTimeout(() => { aiCopyBtn.textContent = t('copy'); }, 1500);
    } catch {
      aiCopyBtn.textContent = t('copy');
    }
  });
  aiSaveNoteBtn.addEventListener('click', async () => {
    if (!lastAiAnswerText.trim()) return;
    aiSaveNoteBtn.disabled = true;
    try {
      const srcLines = lastAiSources.map((s) => `- [${s.index}] ${s.title || 'Untitled'} (${s.path || ''})`);
      const parts = [`# ${lastAiQuery || 'AI Answer'}`, '', lastAiAnswerText.trim()];
      if (srcLines.length > 0) parts.push('', '## Sources', '', ...srcLines);
      await apiJson('/api/notes', {
        method: 'POST',
        body: JSON.stringify({ text: parts.join('\n') }),
      });
      aiSaveNoteBtn.textContent = t('savedAsNote');
      setTimeout(() => { aiSaveNoteBtn.textContent = t('saveAsNote'); }, 1800);
      await refreshStatus();
      loadTagCloud();
      if (searchInput.value.trim()) runSearch();
      else loadRecentMemories();
    } catch {
      aiSaveNoteBtn.textContent = t('saveAsNote');
    } finally {
      aiSaveNoteBtn.disabled = false;
    }
  });
  pinnedToggleBtn.addEventListener('click', () => {
    activePinned = !activePinned;
    pinnedToggleBtn.classList.toggle('active', activePinned);
    if (searchInput.value.trim()) runSearch();
    else loadRecentMemories();
  });
  previewPinBtn.addEventListener('click', async () => {
    if (!previewDoc?.docId) return;
    try {
      const res = await apiJson('/api/pin', {
        method: 'POST',
        body: JSON.stringify({ docId: previewDoc.docId, pinned: !previewDoc.pinned }),
      });
      previewDoc.pinned = Boolean(res.pinned);
      updatePinButton();
      if (searchInput.value.trim()) runSearch();
      else loadRecentMemories();
    } catch {
      // ignore pin failure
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

  langSelect.addEventListener('change', () => {
    switchLanguage(langSelect.value);
  });

  ocrLangSelect.addEventListener('change', async () => {
    await apiJson('/api/capture', {
      method: 'POST',
      body: JSON.stringify({ ocrLang: ocrLangSelect.value }),
    });
    await refreshStatus();
  });

  previewBackBtn.addEventListener('click', () => {
    const prevId = previewHistory.pop();
    if (prevId) {
      openPreview(prevId, { keepHistory: true });
    }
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
  previewEditBtn.addEventListener('click', () => setPreviewEditing(true));
  previewCancelEditBtn.addEventListener('click', () => setPreviewEditing(false));
  previewEditor.addEventListener('input', () => {
    if (previewEditing && previewDoc && isMarkdownDoc(previewDoc)) {
      renderMarkdownSafe(previewLiveMarkdown, previewEditor.value);
    }
  });
  previewSaveEditBtn.addEventListener('click', async () => {
    if (!previewDoc?.canEdit) return;
    const text = previewEditor.value;
    if (!text.trim()) return;
    previewSaveEditBtn.disabled = true;
    try {
      const updated = await apiJson(`/api/doc?docId=${encodeURIComponent(previewDoc.docId)}`, {
        method: 'PUT',
        body: JSON.stringify({ text }),
      });
      previewDoc = updated;
      previewTitle.textContent = updated.title || t('untitled');
      setPreviewEditing(false);
      previewEditBtn.textContent = t('savedChanges');
      setTimeout(() => { previewEditBtn.textContent = t('edit'); }, 1400);
      await refreshStatus();
      loadTagCloud();
      if (searchInput.value.trim()) runSearch();
      else loadRecentMemories();
    } catch (err) {
      previewTitle.textContent = err.message;
    } finally {
      previewSaveEditBtn.disabled = false;
    }
  });

  graphBtn.addEventListener('click', openGraph);
  graphCloseBtn.addEventListener('click', closeGraph);
  graphModal.addEventListener('click', (e) => {
    if (e.target === graphModal) closeGraph();
  });

  graphCanvas.addEventListener('mousedown', (e) => {
    if (!graphState) return;
    const rect = graphCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    graphState.moved = false;
    graphState.lastX = sx;
    graphState.lastY = sy;
    const hit = pickGraphNode(sx, sy);
    if (hit) {
      graphState.dragNode = hit;
    } else {
      graphState.panning = true;
    }
    graphCanvas.classList.add('dragging');
  });

  graphCanvas.addEventListener('mousemove', (e) => {
    if (!graphState) return;
    const rect = graphCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const dx = sx - graphState.lastX;
    const dy = sy - graphState.lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) graphState.moved = true;

    if (graphState.dragNode) {
      const world = graphScreenToWorld(sx, sy);
      graphState.dragNode.x = world.x;
      graphState.dragNode.y = world.y;
    } else if (graphState.panning) {
      graphState.panX += dx;
      graphState.panY += dy;
    } else {
      const hit = pickGraphNode(sx, sy);
      graphState.hoverNode = hit;
      if (hit) {
        const tagLine = hit.tags?.length ? `\n${hit.tags.slice(0, 5).map((x) => `#${x}`).join(' ')}` : '';
        graphTooltip.textContent = `${hit.title}\n[${hit.source}]${tagLine}`;
        graphTooltip.style.left = `${Math.min(rect.width - 230, sx + 14)}px`;
        graphTooltip.style.top = `${Math.max(8, sy - 10)}px`;
        graphTooltip.classList.remove('hidden');
        graphCanvas.style.cursor = 'pointer';
      } else {
        graphTooltip.classList.add('hidden');
        graphCanvas.style.cursor = 'grab';
      }
    }
    graphState.lastX = sx;
    graphState.lastY = sy;
  });

  const endGraphDrag = () => {
    if (!graphState) return;
    const clicked = graphState.dragNode;
    const wasMoved = graphState.moved;
    graphState.dragNode = null;
    graphState.panning = false;
    graphCanvas.classList.remove('dragging');
    if (clicked && !wasMoved) {
      closeGraph();
      openPreview(clicked.id);
    }
  };

  graphCanvas.addEventListener('mouseup', endGraphDrag);
  graphCanvas.addEventListener('mouseleave', () => {
    if (graphState) {
      graphState.dragNode = null;
      graphState.panning = false;
      graphState.hoverNode = null;
      graphTooltip.classList.add('hidden');
      graphCanvas.classList.remove('dragging');
    }
  });

  graphCanvas.addEventListener('wheel', (e) => {
    if (!graphState) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.max(0.35, Math.min(3, graphState.zoom * factor));
    const rect = graphCanvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    graphState.panX = sx - (sx - graphState.panX) * (nextZoom / graphState.zoom);
    graphState.panY = sy - (sy - graphState.panY) * (nextZoom / graphState.zoom);
    graphState.zoom = nextZoom;
  }, { passive: false });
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
      loadTagCloud();
      if (searchInput.value.trim()) runSearch();
      else loadRecentMemories();
    } catch (err) {
      previewTitle.textContent = err.message;
    }
  });

  function setBackupStatus(msg, isErr = false) {
    backupStatus.textContent = msg;
    backupStatus.classList.toggle('err', Boolean(isErr));
    backupStatus.classList.remove('hidden');
  }

  exportBtn.addEventListener('click', async () => {
    exportBtn.disabled = true;
    exportBtn.textContent = t('exporting');
    try {
      const res = await fetch('/api/export');
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const cd = res.headers.get('content-disposition') || '';
      const fnMatch = cd.match(/filename="([^"]+)"/);
      const pad = (n) => String(n).padStart(2, '0');
      const now = new Date();
      const fallbackName = `lumen-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.json`;
      const filename = fnMatch ? fnMatch[1] : fallbackName;
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      setBackupStatus(filename, false);
    } catch (err) {
      setBackupStatus(err?.message || String(err), true);
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = t('exportBackup');
    }
  });

  importBtn.addEventListener('click', () => {
    importFileInput.click();
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    importFileInput.value = '';
    if (!file) return;

    importBtn.disabled = true;
    importBtn.textContent = t('importing');
    try {
      const raw = await file.text();
      const payload = JSON.parse(raw);
      const data = await apiJson('/api/import', {
        method: 'POST',
        body: JSON.stringify({ payload, dryRun: false }),
      });
      setBackupStatus(
        t('importResult', { imported: data.imported ?? 0, skipped: data.skipped ?? 0 }),
        false
      );
      await refreshStatus();
      loadTagCloud();
      if (searchInput.value.trim()) runSearch();
      else loadRecentMemories();
    } catch (err) {
      setBackupStatus(t('importFailed', { msg: err?.message || String(err) }), true);
    } finally {
      importBtn.disabled = false;
      importBtn.textContent = t('importBackup');
    }
  });

  // ---------------- Theme Switcher, Daily Note, Shortcuts & Drag-Drop ----------------
  function applyTheme(theme) {
    const mode = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = mode;
    themeToggleBtn.textContent = mode === 'light' ? '🌙' : '☀️';
    localStorage.setItem('lumen_theme', mode);
  }
  applyTheme(localStorage.getItem('lumen_theme') || 'dark');
  themeToggleBtn.addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    applyTheme(cur === 'light' ? 'dark' : 'light');
  });

  shortcutsBtn.addEventListener('click', () => shortcutsModal.classList.remove('hidden'));
  shortcutsCloseBtn.addEventListener('click', () => shortcutsModal.classList.add('hidden'));
  shortcutsModal.addEventListener('click', (e) => {
    if (e.target === shortcutsModal) shortcutsModal.classList.add('hidden');
  });

  async function openDailyNote() {
    try {
      const res = await apiJson('/api/daily', { method: 'POST', body: '{}' });
      if (res?.docId) {
        await openPreview(res.docId);
        if (res.created && previewDoc?.canEdit) {
          setPreviewEditing(true);
        }
        await refreshStatus();
        loadTagCloud();
        if (searchInput.value.trim()) runSearch();
        else loadRecentMemories();
      }
    } catch (err) {
      setBackupStatus(err?.message || String(err), true);
    }
  }
  dailyNoteBtn.addEventListener('click', openDailyNote);

  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    dropOverlay.classList.remove('hidden');
  });
  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', (e) => {
    if (dragDepth > 0) dragDepth--;
    if (dragDepth === 0) dropOverlay.classList.add('hidden');
  });
  window.addEventListener('drop', async (e) => {
    dragDepth = 0;
    dropOverlay.classList.add('hidden');
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0) return;
    e.preventDefault();

    let count = 0;
    try {
      for (const file of files.slice(0, 10)) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.json')) {
          const payload = JSON.parse(await file.text());
          const data = await apiJson('/api/import', {
            method: 'POST',
            body: JSON.stringify({ payload, dryRun: false }),
          });
          count += data.imported ?? 0;
        } else if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) {
          if (file.size <= 100 * 1024) {
            const text = await file.text();
            if (text.trim()) {
              await apiJson('/api/notes', {
                method: 'POST',
                body: JSON.stringify({ text }),
              });
              count++;
            }
          }
        }
      }
      setBackupStatus(t('droppedSaved', { n: count }), false);
      await refreshStatus();
      loadTagCloud();
      if (searchInput.value.trim()) runSearch();
      else loadRecentMemories();
    } catch (err) {
      setBackupStatus(t('importFailed', { msg: err?.message || String(err) }), true);
    }
  });

  initLocales().finally(() => {
    runSplash();
    refreshStatus();
    refreshLlmStatus();
    renderRecentSearches();
    loadTagCloud();
    loadRecentMemories();
  });
})();
