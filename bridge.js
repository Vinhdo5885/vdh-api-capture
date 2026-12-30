/* VDH API Capture — isolated-world bridge between page hook and background. */
(() => {
  'use strict';
  if (window.__VDH_API_CAPTURE_BRIDGE__ === '0.9-test') return;
  window.__VDH_API_CAPTURE_BRIDGE__ = '0.9-test';

  function postState(state) {
    try {
      window.postMessage(
        {
          type: 'VDH_API_CAPTURE_STATE',
          enabled: Boolean(state && state.enabled),
          maskPersonal: !state || state.maskPersonal !== false,
        },
        location.origin === 'null' ? '*' : location.origin
      );
    } catch (_) {}
  }

  // Ask background whether this tab is capturing (covers navigation/reload).
  try {
    chrome.runtime.sendMessage({ type: 'VDH_GET_STATE' }, (response) => {
      if (chrome.runtime.lastError) return;
      postState(response);
    });
  } catch (_) {}

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === 'VDH_STATE') postState(message);
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.type !== 'VDH_API_CAPTURE_EVENT' || !data.capture) return;
    try {
      chrome.runtime.sendMessage({ type: 'VDH_CAPTURE', capture: data.capture }, () => {
        void chrome.runtime.lastError;
      });
    } catch (_) {}
  });
})();
