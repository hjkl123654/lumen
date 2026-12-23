import {
  DEFAULT_SERVER_URL,
  buildClipPayload,
  normalizeLocalServerUrl,
  parseTagInput,
} from './lib/clipper.js';

const CLIPPER_VERSION = '1.1.0';
const IS_ZH = /^zh\b/i.test(navigator.language || '');

const TEXT = IS_ZH
  ? {
      sub: '本地优先网页记忆',
      checking: '检测中…',
      connected: (n) => `已连接 · ${n} 篇`,
      offline: '未连接',
      serverUrlLabel: '本地 Lumen 地址',
      saveShort: '保存',
      tabArticle: '正文',
      tabSelection: '选区',
      tabBookmark: '书签',
      titleLabel: '标题',
      tagsLabel: '标签',
      tagsPlaceholder: 'ai, 阅读, 参考',
      noteLabel: '批注（可选）',
      notePlaceholder: '为什么保存这一页？',
      previewTitle: '预览 Markdown',
      chars: (n) => `${n} 字符`,
      openLumen: '打开 Lumen',
      saveBtn: '保存到 Lumen',
      saving: '正在保存…',
      saved: (title) => `已保存并建立索引：${title}`,
      restrictedPage: '此页面受浏览器限制，仅支持保存为书签。',
      offlineHint: '请先运行 npm start 启动本地 Lumen 服务。',
      emptySelection: '当前页面未选中文本。',
      serverSaved: '已更新本地服务地址。',
    }
  : {
      sub: 'Local-first Web Memory',
      checking: 'Checking…',
      connected: (n) => `Connected · ${n} docs`,
      offline: 'Offline',
      serverUrlLabel: 'Local Lumen URL',
      saveShort: 'Save',
      tabArticle: 'Article',
      tabSelection: 'Selection',
      tabBookmark: 'Bookmark',
      titleLabel: 'Title',
      tagsLabel: 'Tags',
      tagsPlaceholder: 'ai, reading, reference',
      noteLabel: 'Note (optional)',
      notePlaceholder: 'Why are you saving this?',
      previewTitle: 'Preview Markdown',
      chars: (n) => `${n} chars`,
      openLumen: 'Open Lumen',
      saveBtn: 'Save to Lumen',
      saving: 'Saving…',
      saved: (title) => `Saved & indexed: ${title}`,
      restrictedPage: 'Browser restricts scripting on this page; saved as Bookmark only.',
      offlineHint: 'Start your local Lumen server (npm start) to save clips.',
      emptySelection: 'No text is currently selected on this page.',
      serverSaved: 'Server URL saved.',
    };

const els = {
  brandSub: document.getElementById('brandSub'),
  statusPill: document.getElementById('statusPill'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsPanel: document.getElementById('settingsPanel'),
  serverUrlLabel: document.getElementById('serverUrlLabel'),
  serverUrlInput: document.getElementById('serverUrlInput'),
  saveServerBtn: document.getElementById('saveServerBtn'),
  serverError: document.getElementById('serverError'),
  tabArticle: document.getElementById('tabArticle'),
  tabSelection: document.getElementById('tabSelection'),
  tabBookmark: document.getElementById('tabBookmark'),
  pageNotice: document.getElementById('pageNotice'),
  titleLabel: document.getElementById('titleLabel'),
  titleInput: document.getElementById('titleInput'),
  urlDisplay: document.getElementById('urlDisplay'),
  tagsLabel: document.getElementById('tagsLabel'),
  tagsInput: document.getElementById('tagsInput'),
  noteLabel: document.getElementById('noteLabel'),
  noteInput: document.getElementById('noteInput'),
  previewTitle: document.getElementById('previewTitle'),
  previewCount: document.getElementById('previewCount'),
  previewText: document.getElementById('previewText'),
  feedback: document.getElementById('feedback'),
  openLumenBtn: document.getElementById('openLumenBtn'),
  saveBtn: document.getElementById('saveBtn'),
};

const state = {
  serverUrl: DEFAULT_SERVER_URL,
  mode: 'article',
  pageUrl: '',
  markdown: '',
  selection: '',
  restricted: false,
  online: false,
};

function applyLabels() {
  els.brandSub.textContent = TEXT.sub;
  els.statusPill.textContent = TEXT.checking;
  els.serverUrlLabel.textContent = TEXT.serverUrlLabel;
  els.saveServerBtn.textContent = TEXT.saveShort;
  els.tabArticle.textContent = TEXT.tabArticle;
  els.tabSelection.textContent = TEXT.tabSelection;
  els.tabBookmark.textContent = TEXT.tabBookmark;
  els.titleLabel.textContent = TEXT.titleLabel;
  els.tagsLabel.textContent = TEXT.tagsLabel;
  els.tagsInput.placeholder = TEXT.tagsPlaceholder;
  els.noteLabel.textContent = TEXT.noteLabel;
  els.noteInput.placeholder = TEXT.notePlaceholder;
  els.previewTitle.textContent = TEXT.previewTitle;
  els.openLumenBtn.textContent = TEXT.openLumen;
  els.saveBtn.textContent = TEXT.saveBtn;
}

function showFeedback(message, kind = 'ok') {
  els.feedback.textContent = message;
  els.feedback.className = `feedback ${kind}`;
}

function hideFeedback() {
  els.feedback.className = 'feedback hidden';
  els.feedback.textContent = '';
}

function updatePreview() {
  let content = '';
  if (state.mode === 'article') content = state.markdown;
  else if (state.mode === 'selection') content = state.selection;
  else content = state.pageUrl;
  els.previewText.textContent = content || (state.mode === 'selection' ? TEXT.emptySelection : '');
  els.previewCount.textContent = TEXT.chars(content.length);
}

function setMode(mode) {
  state.mode = mode;
  for (const [m, btn] of [
    ['article', els.tabArticle],
    ['selection', els.tabSelection],
    ['bookmark', els.tabBookmark],
  ]) {
    btn.classList.toggle('active', m === mode);
  }
  updatePreview();
}

async function pingServer() {
  try {
    const res = await fetch(`${state.serverUrl}/api/clip/ping`, {
      method: 'GET',
      headers: { 'X-Lumen-Clipper': CLIPPER_VERSION },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.online = true;
    els.statusPill.className = 'status-pill online';
    els.statusPill.textContent = TEXT.connected(data?.stats?.docs ?? 0);
  } catch {
    state.online = false;
    els.statusPill.className = 'status-pill offline';
    els.statusPill.textContent = TEXT.offline;
  }
}

async function loadActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  state.pageUrl = tab.url || '';
  els.titleInput.value = tab.title || '';
  els.urlDisplay.textContent = state.pageUrl || '(no URL)';
  els.urlDisplay.title = state.pageUrl;

  const isHttp = /^https?:\/\//i.test(state.pageUrl);
  if (!isHttp || !tab.id) {
    state.restricted = true;
    els.tabArticle.disabled = true;
    els.tabSelection.disabled = true;
    els.pageNotice.textContent = TEXT.restrictedPage;
    els.pageNotice.classList.remove('hidden');
    setMode('bookmark');
    return;
  }

  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content-extract.js'],
    });
    if (result) {
      els.titleInput.value = result.title || tab.title || '';
      state.pageUrl = result.url || state.pageUrl;
      els.urlDisplay.textContent = state.pageUrl;
      els.urlDisplay.title = state.pageUrl;
      state.markdown = result.markdown || '';
      state.selection = result.selection || '';
    }
  } catch {
    state.restricted = true;
    els.tabArticle.disabled = true;
    els.tabSelection.disabled = true;
    els.pageNotice.textContent = TEXT.restrictedPage;
    els.pageNotice.classList.remove('hidden');
    setMode('bookmark');
    return;
  }

  if (state.selection) {
    setMode('selection');
  } else if (state.markdown) {
    setMode('article');
  } else {
    setMode('bookmark');
  }
  els.tabSelection.disabled = !state.selection;
}

async function saveClip() {
  hideFeedback();
  if (!state.online) {
    await pingServer();
    if (!state.online) {
      showFeedback(TEXT.offlineHint, 'err');
      return;
    }
  }

  const payload = buildClipPayload({
    title: els.titleInput.value,
    url: state.pageUrl,
    mode: state.mode,
    markdown: state.markdown,
    selection: state.selection,
    tags: parseTagInput(els.tagsInput.value),
    note: els.noteInput.value,
  });

  if (state.mode === 'selection' && !payload.selection) {
    showFeedback(TEXT.emptySelection, 'err');
    return;
  }

  els.saveBtn.disabled = true;
  els.saveBtn.textContent = TEXT.saving;
  try {
    const res = await fetch(`${state.serverUrl}/api/clip`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Lumen-Clipper': CLIPPER_VERSION,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    showFeedback(TEXT.saved(data.title || payload.title || 'Web Clip'), 'ok');
    await pingServer();
  } catch (err) {
    showFeedback(err?.message || TEXT.offlineHint, 'err');
  } finally {
    els.saveBtn.disabled = false;
    els.saveBtn.textContent = TEXT.saveBtn;
  }
}

async function init() {
  applyLabels();

  const stored = await chrome.storage.local.get({ serverUrl: DEFAULT_SERVER_URL });
  try {
    state.serverUrl = normalizeLocalServerUrl(stored.serverUrl);
  } catch {
    state.serverUrl = DEFAULT_SERVER_URL;
  }
  els.serverUrlInput.value = state.serverUrl;

  els.tabArticle.addEventListener('click', () => setMode('article'));
  els.tabSelection.addEventListener('click', () => setMode('selection'));
  els.tabBookmark.addEventListener('click', () => setMode('bookmark'));

  els.settingsBtn.addEventListener('click', () => {
    els.settingsPanel.classList.toggle('hidden');
    els.serverError.textContent = '';
  });

  els.saveServerBtn.addEventListener('click', async () => {
    els.serverError.textContent = '';
    try {
      const clean = normalizeLocalServerUrl(els.serverUrlInput.value);
      state.serverUrl = clean;
      els.serverUrlInput.value = clean;
      await chrome.storage.local.set({ serverUrl: clean });
      showFeedback(TEXT.serverSaved, 'ok');
      await pingServer();
    } catch (err) {
      els.serverError.textContent = err?.message || String(err);
    }
  });

  els.openLumenBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: state.serverUrl });
  });

  els.saveBtn.addEventListener('click', saveClip);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      saveClip();
    }
  });

  await Promise.all([pingServer(), loadActiveTab()]);
}

init();
