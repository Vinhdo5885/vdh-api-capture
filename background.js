/* VDH API Capture — background service worker.
 * Captures live only in chrome.storage.session (cleared when Chrome closes).
 * Nothing is sent anywhere. */
'use strict';

const MAX_PER_TAB = 500;
const MAX_TOTAL = 1000;

let enabledTabs = {}; // tabId -> { maskPersonal, startedAt }
const bridgeTabs = new Set(); // tabs whose content-script bridge answered
let captures = []; // each with id + tabId
let droppedByTab = {}; // tabId -> count dropped by cap
let sessionsByTab = {}; // tabId -> { startedAt, stoppedAt, durationMs }
let persistByTab = {}; // tabId -> bool (false = keep captures in memory only)
let seq = 0;
let loaded = null;

function load() {
  if (!loaded) {
    loaded = chrome.storage.session
      .get(['enabledTabs', 'captures', 'droppedByTab', 'seq', 'sessionsByTab', 'persistByTab'])
      .then((data) => {
        enabledTabs = data.enabledTabs || {};
        captures = Array.isArray(data.captures) ? data.captures : [];
        droppedByTab = data.droppedByTab || {};
        sessionsByTab = data.sessionsByTab || {};
        persistByTab = data.persistByTab || {};
        seq = data.seq || captures.length;
      })
      .catch(() => {});
  }
  return loaded;
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    chrome.storage.session
      .set({
        enabledTabs,
        captures: captures.filter((c) => persistByTab[c.tabId] !== false),
        droppedByTab,
        seq,
        sessionsByTab,
        persistByTab,
      })
      .catch(() => {});
  }, 250);
}

function capturesForTab(tabId) {
  return captures.filter((c) => c.tabId === tabId);
}

async function updateBadge(tabId) {
  try {
    const enabled = Boolean(enabledTabs[tabId]);
    const count = capturesForTab(tabId).filter((c) => c.type !== 'marker').length;
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#398BFF' });
    await chrome.action.setBadgeText({ tabId, text: enabled && count ? String(count) : '' });
  } catch (_) {}
}

async function pushStateToTab(tabId) {
  const entry = enabledTabs[tabId];
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'VDH_STATE',
      enabled: Boolean(entry),
      maskPersonal: !entry || entry.maskPersonal !== false,
    });
    bridgeTabs.add(tabId);
    return true;
  } catch (_) {
    /* Page has no bridge: tab opened before install/reload, or system page. */
    bridgeTabs.delete(tabId);
    return false;
  }
}

/* Attach capture to an already-open tab without reloading the page, so the
 * user can start capturing mid-flow (e.g. right when an error appears). */
async function attachToTab(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      world: 'MAIN',
      files: ['inject.js'],
    });
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['bridge.js'],
    });
    return true;
  } catch (_) {
    return false;
  }
}

function broadcastChanged(tabId) {
  chrome.runtime
    .sendMessage({ type: 'VDH_CAPTURES_CHANGED', tabId })
    .catch(() => {});
}

function panelState(tabId) {
  const entry = enabledTabs[tabId];
  return {
    enabled: Boolean(entry),
    needsReload: Boolean(entry) && !bridgeTabs.has(tabId),
    maskPersonal: !entry || entry.maskPersonal !== false,
    startedAt: entry ? entry.startedAt : null,
    captures: capturesForTab(tabId),
    dropped: droppedByTab[tabId] || 0,
    persist: persistByTab[tabId] !== false,
    durationMs: entry
      ? Date.now() - new Date(entry.startedAt).getTime()
      : (sessionsByTab[tabId] && sessionsByTab[tabId].durationMs) || 0,
  };
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {});
});
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  await load();
  if (enabledTabs[tabId]) {
    delete enabledTabs[tabId];
    save();
  }
  /* Captures are kept so the user can still export after closing the tab. */
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status === 'loading') bridgeTabs.delete(tabId);
  if (changeInfo.status !== 'complete') return;
  await load();
  if (enabledTabs[tabId]) pushStateToTab(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    await load();
    const senderTabId = sender.tab && sender.tab.id;

    switch (message && message.type) {
      case 'VDH_GET_STATE': {
        if (senderTabId != null) { bridgeTabs.add(senderTabId); broadcastChanged(senderTabId); }
        const entry = senderTabId != null ? enabledTabs[senderTabId] : null;
        sendResponse({
          enabled: Boolean(entry),
          maskPersonal: !entry || entry.maskPersonal !== false,
        });
        break;
      }

      case 'VDH_CAPTURE': {
        if (senderTabId == null || !enabledTabs[senderTabId]) {
          sendResponse({ ok: false, reason: 'not-capturing' });
          break;
        }
        seq += 1;
        captures.push({ id: seq, tabId: senderTabId, ...message.capture });
        const mine = capturesForTab(senderTabId);
        if (mine.length > MAX_PER_TAB) {
          const dropIds = new Set(mine.slice(0, mine.length - MAX_PER_TAB).map((c) => c.id));
          captures = captures.filter((c) => !dropIds.has(c.id));
          droppedByTab[senderTabId] = (droppedByTab[senderTabId] || 0) + dropIds.size;
        }
        if (captures.length > MAX_TOTAL) captures = captures.slice(captures.length - MAX_TOTAL);
        save();
        updateBadge(senderTabId);
        broadcastChanged(senderTabId);
        sendResponse({ ok: true });
        break;
      }

      case 'VDH_PANEL_GET': {
        sendResponse(panelState(message.tabId));
        break;
      }

      case 'VDH_START': {
        enabledTabs[message.tabId] = {
          maskPersonal: message.maskPersonal !== false,
          startedAt: new Date().toISOString(),
        };
        persistByTab[message.tabId] = message.persist !== false;
        sessionsByTab[message.tabId] = { startedAt: enabledTabs[message.tabId].startedAt };
        save();
        const attached = await pushStateToTab(message.tabId);
        if (!attached && !message.reload) {
          /* Tab opened before install/reload: inject now, no page reload. */
          if (await attachToTab(message.tabId)) await pushStateToTab(message.tabId);
        }
        if (message.reload) {
          try {
            await chrome.tabs.reload(message.tabId);
          } catch (_) {}
        }
        updateBadge(message.tabId);
        broadcastChanged(message.tabId);
        sendResponse(panelState(message.tabId));
        break;
      }

      case 'VDH_STOP': {
        const stopping = enabledTabs[message.tabId];
        if (stopping) {
          sessionsByTab[message.tabId] = {
            startedAt: stopping.startedAt,
            stoppedAt: new Date().toISOString(),
            durationMs: Date.now() - new Date(stopping.startedAt).getTime(),
          };
        }
        delete enabledTabs[message.tabId];
        save();
        await pushStateToTab(message.tabId);
        updateBadge(message.tabId);
        broadcastChanged(message.tabId);
        sendResponse(panelState(message.tabId));
        break;
      }

      case 'VDH_SET_MASK': {
        const entry = enabledTabs[message.tabId];
        if (entry) {
          entry.maskPersonal = message.maskPersonal !== false;
          save();
          await pushStateToTab(message.tabId);
        }
        sendResponse(panelState(message.tabId));
        break;
      }

      case 'VDH_SET_OPTIONS': {
        const entry = enabledTabs[message.tabId];
        if (entry && typeof message.maskPersonal === 'boolean') {
          entry.maskPersonal = message.maskPersonal;
          await pushStateToTab(message.tabId);
        }
        if (typeof message.persist === 'boolean') {
          persistByTab[message.tabId] = message.persist;
        }
        save();
        sendResponse(panelState(message.tabId));
        break;
      }

      case 'VDH_MARKER': {
        seq += 1;
        captures.push({
          id: seq,
          tabId: message.tabId,
          type: 'marker',
          label: String(message.label || 'Đánh dấu').slice(0, 120),
          time: new Date().toISOString(),
        });
        save();
        broadcastChanged(message.tabId);
        sendResponse(panelState(message.tabId));
        break;
      }

      case 'VDH_CLEAR': {
        captures = captures.filter((c) => c.tabId !== message.tabId);
        droppedByTab[message.tabId] = 0;
        delete sessionsByTab[message.tabId];
        save();
        updateBadge(message.tabId);
        broadcastChanged(message.tabId);
        sendResponse(panelState(message.tabId));
        break;
      }

      default:
        sendResponse({ ok: false, reason: 'unknown-message' });
    }
  })();
  return true; // async sendResponse
});
