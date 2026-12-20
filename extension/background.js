import {
  DEFAULT_SERVER_URL,
  buildClipPayload,
  normalizeLocalServerUrl,
} from './lib/clipper.js';

const CLIPPER_VERSION = '0.6.0';

async function getServerUrl() {
  const stored = await chrome.storage.local.get({ serverUrl: DEFAULT_SERVER_URL });
  try {
    return normalizeLocalServerUrl(stored.serverUrl);
  } catch {
    return DEFAULT_SERVER_URL;
  }
}

async function flashBadge(text, color) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
    setTimeout(() => {
      chrome.action.setBadgeText({ text: '' }).catch(() => {});
    }, 2500);
  } catch {
    // ignore badge errors in restricted states
  }
}

async function sendClipToLumen(payload) {
  const serverUrl = await getServerUrl();
  const res = await fetch(`${serverUrl}/api/clip`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Lumen-Clipper': CLIPPER_VERSION,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'lumen-clip-page',
      title: 'Clip page to Lumen',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'lumen-clip-selection',
      title: 'Clip selection to Lumen',
      contexts: ['selection'],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  try {
    if (info.menuItemId === 'lumen-clip-selection') {
      const selection = String(info.selectionText || '').trim();
      if (!selection) {
        await flashBadge('!', '#FB7185');
        return;
      }
      const payload = buildClipPayload({
        title: tab.title || '',
        url: tab.url || info.pageUrl || '',
        mode: 'selection',
        selection,
      });
      await sendClipToLumen(payload);
      await flashBadge('✓', '#22D3EE');
      return;
    }

    if (info.menuItemId === 'lumen-clip-page') {
      let extracted = null;
      try {
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content-extract.js'],
        });
        extracted = result;
      } catch {
        extracted = null;
      }

      const payload = buildClipPayload({
        title: extracted?.title || tab.title || '',
        url: extracted?.url || tab.url || '',
        mode: extracted?.markdown ? 'article' : 'bookmark',
        markdown: extracted?.markdown || '',
        selection: extracted?.selection || '',
      });
      await sendClipToLumen(payload);
      await flashBadge('✓', '#22D3EE');
    }
  } catch {
    await flashBadge('!', '#FB7185');
  }
});
