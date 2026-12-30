/* Bắt API — VDH API Capture panel (Figma: compact popup / expanded side panel). */
(() => {
  'use strict';

  const F = window.VDHFormat;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const mode = params.get('mode') || 'sidepanel';
  const fixedTabId = params.get('tabId') ? Number(params.get('tabId')) : null;
  document.body.classList.add('mode-' + mode);

  const els = {
    version: $('version'),
    btnSettings: $('btn-settings'),
    btnExpand: $('btn-expand'),
    captureToggle: $('capture-toggle'),
    captureStatus: $('capture-status'),
    liveBadge: $('live-badge'),
    tabDomain: $('tab-domain'),
    tabWarning: $('tab-warning'),
    reloadWarning: $('reload-warning'),
    btnReloadWarning: $('btn-reload-warning'),
    captureElapsed: $('capture-elapsed'),
    btnReload: $('btn-reload'),
    statTotal: $('stat-total'),
    statSuccess: $('stat-success'),
    statFailed: $('stat-failed'),
    statAvg: $('stat-avg'),
    settingsCard: $('settings-card'),
    settingsBackdrop: $('settings-backdrop'),
    btnCloseSettings: $('btn-close-settings'),
    optMask: $('opt-mask'),
    optHideStatic: $('opt-hide-static'),
    optPersist: $('opt-persist'),
    filterKeyword: $('filter-keyword'),
    filterMethod: $('filter-method'),
    filterStatus: $('filter-status'),
    markerLabel: $('marker-label'),
    btnMarker: $('btn-marker'),
    btnCopyAll: $('btn-copy-all'),
    btnRefreshNew: $('btn-refresh-new'),
    btnExportMd: $('btn-export-md'),
    btnClear: $('btn-clear'),
    countLine: $('count-line'),
    emptyState: $('empty-state'),
    list: $('capture-list'),
    detailCard: $('detail-card'),
    detailIndex: $('detail-index'),
    detailMethod: $('detail-method'),
    detailPath: $('detail-path'),
    detailStatus: $('detail-status'),
    detailUrl: $('detail-url'),
    detailBody: $('detail-body'),
    detailPanel: $('detail-panel'),
    btnCloseDetail: $('btn-close-detail'),
    btnCopyJson: $('btn-copy-json'),
    btnCopyCurl: $('btn-copy-curl'),
    footerModeLabel: $('footer-mode-label'),
    btnFooterPrimary: $('btn-footer-primary'),
    footerPrimaryLabel: $('footer-primary-label'),
    btnFooterExport: $('btn-footer-export'),
    footerExportLabel: $('footer-export-label'),
    toast: $('toast'),
  };
  const chipButtons = [...document.querySelectorAll('.chip[data-type]')];
  const tabButtons = [...document.querySelectorAll('.tab-btn[data-tab]')];

  const isExtension =
    typeof chrome !== 'undefined' && chrome.tabs && chrome.runtime && chrome.runtime.id;

  let activeTab = null;
  let state = { enabled: false, maskPersonal: true, captures: [], dropped: 0, durationMs: 0, startedAt: null };
  let selectedId = null;
  let typeFilter = 'ALL';
  let inspectorTab = 'response';
  let toastTimer = null;

  const ICON_FLAG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/></svg>';
  const ICON_CHEVRON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

  function toast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, 2600);
  }

  function send(message) {
    return chrome.runtime.sendMessage(message);
  }

  function isCapturable(tab) {
    return Boolean(tab && tab.url && /^(https?|file):/i.test(tab.url));
  }

  function domainOf(tab) {
    if (!tab || !tab.url) return 'No tab';
    try { return new URL(tab.url).host || tab.url; } catch (_) { return tab.url; }
  }

  function currentFilters() {
    return {
      keyword: els.filterKeyword.value,
      method: els.filterMethod.value,
      status: els.filterStatus.value,
      type: typeFilter,
      hideStatic: els.optHideStatic.checked,
    };
  }

  function filteredCaptures() {
    return F.filterCaptures(state.captures, currentFilters());
  }

  function apiCount(captures) {
    return captures.filter((c) => c.type !== 'marker').length;
  }

  function selectedCapture() {
    return state.captures.find((c) => c.id === selectedId && c.type !== 'marker') || null;
  }

  async function copyText(text, button, successMessage) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    if (button && button.classList.contains('icon-btn')) {
      button.classList.add('is-copied');
      setTimeout(() => button.classList.remove('is-copied'), 1400);
    }
    toast(successMessage);
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function stamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
      '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }

  function saveSettings() {
    if (!isExtension) return;
    chrome.storage.local.set({
      vdhSettings: {
        mask: els.optMask.checked,
        hideStatic: els.optHideStatic.checked,
        persist: els.optPersist.checked,
      },
    }).catch(() => {});
  }

  async function loadSettings() {
    if (!isExtension) return;
    try {
      const data = await chrome.storage.local.get('vdhSettings');
      const s = data.vdhSettings;
      if (s) {
        els.optMask.checked = s.mask !== false;
        els.optHideStatic.checked = s.hideStatic !== false;
        els.optPersist.checked = s.persist !== false;
      }
    } catch (_) {}
  }

  function updateElapsed() {
    let ms = state.durationMs || 0;
    if (state.enabled && state.startedAt) ms = Date.now() - new Date(state.startedAt).getTime();
    els.captureElapsed.textContent = F.formatElapsed(ms);
  }
  setInterval(updateElapsed, 500);

  /* ---- JSON viewer ---- */

  function highlighted(text, search) {
    const fragment = document.createDocumentFragment();
    if (!search) {
      fragment.appendChild(document.createTextNode(text));
      return fragment;
    }
    const lower = text.toLowerCase();
    const needle = search.toLowerCase();
    let index = 0;
    while (true) {
      const found = lower.indexOf(needle, index);
      if (found === -1) break;
      if (found > index) fragment.appendChild(document.createTextNode(text.slice(index, found)));
      const mark = document.createElement('mark');
      mark.textContent = text.slice(found, found + needle.length);
      fragment.appendChild(mark);
      index = found + needle.length;
    }
    if (index < text.length) fragment.appendChild(document.createTextNode(text.slice(index)));
    return fragment;
  }

  function jsonNode(value, search, depth) {
    depth = depth || 0;
    if (value === null) {
      const span = document.createElement('span');
      span.className = 'json-null';
      span.appendChild(highlighted('null', search));
      return span;
    }
    if (Array.isArray(value) || (value && typeof value === 'object')) {
      const isArray = Array.isArray(value);
      const entries = isArray ? value.map((v, i) => [String(i), v]) : Object.entries(value);
      const details = document.createElement('details');
      details.open = depth < 2 || Boolean(search);
      const summary = document.createElement('summary');
      const punct = document.createElement('span');
      punct.className = 'json-punct';
      punct.textContent = isArray
        ? '[ ' + entries.length + ' mục ]'
        : '{ ' + entries.length + ' trường }';
      summary.appendChild(punct);
      details.appendChild(summary);
      for (const [key, item] of entries) {
        const row = document.createElement('div');
        if (!isArray) {
          const keySpan = document.createElement('span');
          keySpan.className = 'json-key';
          keySpan.appendChild(highlighted(JSON.stringify(key), search));
          row.append(keySpan, document.createTextNode(': '));
        }
        row.appendChild(jsonNode(item, search, depth + 1));
        details.appendChild(row);
      }
      return details;
    }
    const span = document.createElement('span');
    if (typeof value === 'string') {
      span.className = 'json-string';
      span.appendChild(highlighted(JSON.stringify(value), search));
    } else if (typeof value === 'number') {
      span.className = 'json-number';
      span.appendChild(highlighted(String(value), search));
    } else {
      span.className = 'json-bool';
      span.appendChild(highlighted(String(value), search));
    }
    return span;
  }

  function codeBlock(value) {
    const pre = document.createElement('pre');
    pre.className = 'code-block';
    pre.textContent = F.pretty(value);
    return pre;
  }

  function section(title, value, open) {
    if (value === null || value === undefined) return null;
    if (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0) return null;
    const details = document.createElement('details');
    details.className = 'detail-section';
    details.open = open !== false;
    const summary = document.createElement('summary');
    summary.textContent = title;
    details.append(summary, codeBlock(value));
    return details;
  }

  function kvTable(rows) {
    const dl = document.createElement('dl');
    dl.className = 'kv-table';
    for (const [key, value] of rows) {
      if (value === null || value === undefined || value === '') continue;
      const row = document.createElement('div');
      row.className = 'kv-row';
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');
      dd.textContent = String(value);
      row.append(dt, dd);
      dl.appendChild(row);
    }
    return dl;
  }

  function captureForExport(capture) {
    const { id, tabId, ...rest } = capture;
    return rest;
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function statusLabel(capture) {
    if (capture.error) return 'Error';
    if (capture.type === 'websocket') return capture.statusText || 'WS';
    return String(capture.status || '—');
  }

  function statusClass(capture) {
    const group = F.statusGroup(capture);
    return group === '2xx' ? 'sub-ok' : group === '4xx' ? 'sub-warn'
      : group === '5xx' || group === 'error' ? 'sub-bad' : 'sub-cyan';
  }

  function typeLabel(capture) {
    if (capture.type === 'websocket') return 'WS';
    if (capture.type === 'xhr') return 'XHR';
    if (capture.type === 'beacon') return 'Beacon';
    return 'Fetch';
  }

  function syntaxLine(line) {
    const span = document.createElement('span');
    const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
    let index = 0;
    let match;
    while ((match = pattern.exec(line)) !== null) {
      if (match.index > index) span.appendChild(document.createTextNode(line.slice(index, match.index)));
      const token = document.createElement('span');
      if (match[1] !== undefined) {
        token.className = match[2] ? 'json-key' : 'json-string';
        token.textContent = match[1];
        span.appendChild(token);
        if (match[2]) span.appendChild(document.createTextNode(match[2]));
      } else if (match[3] !== undefined) {
        token.className = match[3] === 'null' ? 'json-null' : 'json-bool';
        token.textContent = match[3];
        span.appendChild(token);
      } else {
        token.className = 'json-number';
        token.textContent = match[0];
        span.appendChild(token);
      }
      index = match.index + match[0].length;
    }
    if (index < line.length) span.appendChild(document.createTextNode(line.slice(index)));
    return span;
  }

  function jsonCodeCard(label, value, copyValue) {
    const card = document.createElement('div');
    card.className = 'code-card';
    const head = document.createElement('div');
    head.className = 'code-head';
    const labelEl = document.createElement('span');
    labelEl.className = 'code-label';
    labelEl.textContent = label;
    head.appendChild(labelEl);
    if (copyValue !== undefined) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg><span>Copy</span>';
      btn.addEventListener('click', () => copyText(copyValue, null, 'Copied.'));
      head.appendChild(btn);
    }
    card.appendChild(head);
    const text = value === null || value === undefined
      ? '(empty)'
      : typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    const pre = document.createElement('pre');
    pre.className = 'code-lines';
    text.split('\n').forEach((line, i) => {
      const row = document.createElement('span');
      row.className = 'code-line';
      const no = document.createElement('span');
      no.className = 'line-no';
      no.textContent = pad2(i + 1);
      row.append(no, syntaxLine(line));
      pre.appendChild(row);
    });
    card.appendChild(pre);
    return card;
  }

  function miniCard(label, value) {
    const card = document.createElement('div');
    card.className = 'mini-card';
    const labelEl = document.createElement('div');
    labelEl.className = 'mini-label';
    labelEl.textContent = label;
    const valueEl = document.createElement('div');
    valueEl.className = 'mini-value';
    valueEl.textContent = value;
    valueEl.title = value;
    card.append(labelEl, valueEl);
    return card;
  }

  function timingBlock(capture) {
    const wrap = document.createElement('div');
    const head = document.createElement('div');
    head.className = 'timing-head';
    const label = document.createElement('span');
    label.className = 'code-label';
    label.textContent = 'TIMING BREAKDOWN';
    const total = document.createElement('span');
    total.className = 'timing-total';
    total.textContent = capture.durationMs != null ? F.durationText(capture.durationMs) + ' total' : 'not measured';
    head.append(label, total);
    const bar = document.createElement('div');
    bar.className = 'timing-bar';
    const legend = document.createElement('div');
    legend.className = 'timing-legend';
    legend.textContent = capture.durationMs != null
      ? 'Started ' + F.timeText(capture.time) + ' · total ' + F.durationText(capture.durationMs) + ' · phase breakdown is not measured'
      : 'Started ' + F.timeText(capture.time) + ' · duration is not measured for WebSocket/beacon';
    wrap.append(head, bar, legend);
    return wrap;
  }

  function renderDetail() {
    const capture = selectedCapture();
    if (!capture || mode === 'popup') {
      els.detailCard.hidden = true;
      return;
    }
    els.detailCard.hidden = false;
    const apiList = filteredCaptures().filter((c) => c.type !== 'marker');
    const index = Math.max(0, apiList.findIndex((c) => c.id === capture.id));
    els.detailIndex.textContent = pad2(index + 1) + ' / ' + pad2(Math.max(1, apiList.length));
    els.detailMethod.textContent = capture.method;
    els.detailMethod.className = 'method-badge method-' + capture.method;
    els.detailPath.textContent = capture.path;
    els.detailPath.title = capture.url;
    const group = F.statusGroup(capture);
    els.detailStatus.textContent = capture.error
      ? 'Error'
      : capture.type === 'websocket'
        ? (capture.statusText || 'WS')
        : (capture.status || '—') + (capture.statusText ? ' ' + capture.statusText : '');
    els.detailStatus.className = 'detail-status' +
      (group === '4xx' ? ' status-warn' : group === '5xx' || group === 'error' ? ' status-bad'
        : group === '2xx' ? '' : ' status-cyan');
    els.detailUrl.textContent = capture.url;

    for (const btn of tabButtons) {
      const active = btn.dataset.tab === inspectorTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    els.detailPanel.setAttribute('aria-labelledby', 'tab-' + inspectorTab);

    els.detailBody.replaceChildren();
    const add = (node) => { if (node) els.detailBody.appendChild(node); };

    if (inspectorTab === 'response') {
      add(jsonCodeCard(
        'JSON RESPONSE',
        capture.error ? { error: capture.error } : capture.responseBody,
        JSON.stringify(capture.error ? { error: capture.error } : capture.responseBody, null, 2)
      ));
      const grid = document.createElement('div');
      grid.className = 'mini-grid';
      const contentType = (capture.responseHeaders &&
        (capture.responseHeaders['content-type'] || capture.responseHeaders['Content-Type'])) || '—';
      grid.append(
        miniCard('Response headers', contentType),
        miniCard('Request payload', capture.requestBody != null ? 'JSON body' : 'No request body')
      );
      add(grid);
      add(timingBlock(capture));
    } else if (inspectorTab === 'headers') {
      add(jsonCodeCard('REQUEST HEADERS', capture.requestHeaders || {}));
      add(jsonCodeCard('RESPONSE HEADERS', capture.responseHeaders || {}));
    } else if (inspectorTab === 'payload') {
      if (capture.query && Object.keys(capture.query).length) {
        add(jsonCodeCard('QUERY', capture.query));
      }
      add(jsonCodeCard(
        'REQUEST PAYLOAD',
        capture.requestBody != null ? capture.requestBody : 'No request body',
        capture.requestBody != null ? JSON.stringify(capture.requestBody, null, 2) : undefined
      ));
    } else if (inspectorTab === 'timing') {
      add(timingBlock(capture));
      add(kvTable([
        ['Started', capture.time],
        ['Time', F.timeText(capture.time)],
        ['Duration', capture.durationMs != null ? F.durationText(capture.durationMs) : 'Not measured'],
        ['Type', typeLabel(capture)],
        ['Result', capture.error || capture.statusText || capture.status],
        ['Page', capture.pageUrl],
      ]));
    }
  }

  function render() {
    const capturable = isCapturable(activeTab);
    els.tabDomain.textContent = domainOf(activeTab);
    els.tabWarning.hidden = capturable || !activeTab;
    els.reloadWarning.hidden = !(state.enabled && state.needsReload);

    els.captureStatus.textContent = state.enabled ? 'Capture active' : 'Capture paused';
    els.liveBadge.textContent = state.enabled ? '● LIVE' : '● IDLE';
    els.liveBadge.classList.toggle('is-off', !state.enabled);
    els.captureToggle.checked = state.enabled;
    els.captureToggle.disabled = !capturable && !state.enabled;
    els.btnReload.disabled = !capturable;
    els.btnMarker.disabled = !activeTab;
    els.btnRefreshNew.disabled = !capturable;
    if (state.enabled) els.optMask.checked = state.maskPersonal !== false;
    updateElapsed();

    const stats = F.computeStats(state.captures);
    els.statTotal.textContent = pad2(stats.total);
    els.statSuccess.textContent = pad2(stats.successful);
    els.statFailed.textContent = pad2(stats.failed);
    els.statAvg.textContent = stats.avgMs == null ? '—' : F.durationText(stats.avgMs);

    const counts = { ALL: 0, fetch: 0, xhr: 0, websocket: 0 };
    for (const c of state.captures) {
      if (c.type === 'marker') continue;
      counts.ALL += 1;
      if (counts[c.type] !== undefined) counts[c.type] += 1;
    }
    for (const el of document.querySelectorAll('[data-count]')) {
      el.textContent = String(counts[el.dataset.count] || 0);
    }

    const filtered = filteredCaptures();
    const totalApi = apiCount(state.captures);
    const shownApi = apiCount(filtered);
    els.countLine.textContent = pad2(shownApi) + ' / ' + pad2(totalApi) + ' REQUESTS' +
      (state.dropped ? ' · ' + state.dropped + ' DROPPED' : '');

    els.emptyState.hidden = state.captures.length > 0;
    els.btnCopyAll.disabled = shownApi === 0;
    els.btnExportMd.disabled = shownApi === 0;
    els.btnClear.disabled = state.captures.length === 0;
    els.btnFooterExport.disabled = shownApi === 0;
    els.btnCopyCurl.disabled = !selectedCapture();
    els.btnCopyJson.disabled = !selectedCapture();

    if (mode !== 'popup' && !selectedCapture()) {
      const first = filtered.find((c) => c.type !== 'marker');
      if (first) selectedId = first.id;
    }

    const list = els.list;
    list.replaceChildren();

    for (const capture of filtered) {
      const li = document.createElement('li');
      if (capture.type === 'marker') {
        const row = document.createElement('div');
        row.className = 'capture-row is-marker';
        const flag = document.createElement('span');
        flag.innerHTML = ICON_FLAG;
        const label = document.createElement('span');
        label.className = 'capture-path';
        label.textContent = capture.label || 'Marker';
        const time = document.createElement('span');
        time.className = 'capture-time';
        time.textContent = F.timeText(capture.time);
        row.append(flag, label, document.createElement('span'), document.createElement('span'), time, document.createElement('span'));
        li.appendChild(row);
      } else {
        const group = F.statusGroup(capture);
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'capture-row' + (capture.id === selectedId ? ' is-selected' : '');
        row.setAttribute('aria-label',
          capture.method + ' ' + capture.path + ', ' +
          (capture.error ? 'error ' + capture.error : capture.type === 'websocket' ? capture.statusText : 'HTTP ' + capture.status));

        const badge = document.createElement('span');
        badge.className = 'method-badge method-' + capture.method;
        badge.textContent = capture.method;

        const path = document.createElement('span');
        path.className = 'capture-path';
        path.textContent = capture.path;
        path.title = capture.url;

        const type = document.createElement('span');
        type.className = 'capture-type';
        type.textContent = typeLabel(capture);

        const statusCell = document.createElement('span');
        statusCell.className = 'capture-status-cell ' + statusClass(capture);
        const dot = document.createElement('span');
        dot.className = 'status-dot dot-' + group;
        dot.setAttribute('aria-hidden', 'true');
        statusCell.append(dot, document.createTextNode(statusLabel(capture)));

        const time = document.createElement('span');
        time.className = 'capture-time';
        time.textContent = capture.durationMs != null ? F.durationText(capture.durationMs) : F.timeText(capture.time);

        const chevron = document.createElement('span');
        chevron.className = 'capture-chevron';
        chevron.innerHTML = ICON_CHEVRON;

        row.append(badge, path, type, statusCell, time, chevron);
        row.addEventListener('click', () => {
          selectedId = capture.id;
          inspectorTab = 'response';
          render();
          if (mode !== 'popup') {
            els.detailCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        });
        li.appendChild(row);
      }
      list.appendChild(li);
    }

    renderDetail();
  }

  async function refreshState() {
    if (!activeTab) return;
    state = await send({ type: 'VDH_PANEL_GET', tabId: activeTab.id });
    render();
  }

  async function refreshTab() {
    let tab = null;
    if (fixedTabId != null) {
      try { tab = await chrome.tabs.get(fixedTabId); } catch (_) { tab = null; }
    } else {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      tab = tabs[0] || null;
    }
    if (!tab || !activeTab || tab.id !== activeTab.id) selectedId = null;
    activeTab = tab;
    await refreshState();
  }

  async function startCapture(reload) {
    state = await send({
      type: 'VDH_START',
      tabId: activeTab.id,
      maskPersonal: els.optMask.checked,
      persist: els.optPersist.checked,
      reload: Boolean(reload),
    });
    render();
  }

  async function toggleCapture() {
    if (!activeTab) return;
    if (state.enabled) {
      state = await send({ type: 'VDH_STOP', tabId: activeTab.id });
      toast('Capture stopped.');
      render();
    } else {
      await startCapture(false);
      toast(state.needsReload ? 'Tab not attached yet. Reload the tab to start capturing.' : 'Capture active. Use the page normally.');
    }
  }

  function toggleSettings(forceOpen) {
    const open = typeof forceOpen === 'boolean' ? forceOpen : els.settingsCard.hidden;
    els.settingsCard.hidden = !open;
    els.settingsBackdrop.hidden = !open;
    els.btnSettings.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) els.btnCloseSettings.focus();
  }

  function openInspector(tab) {
    if (!selectedCapture()) {
      const last = [...state.captures].reverse().find((c) => c.type !== 'marker');
      if (!last) { toast('No requests captured yet.'); return; }
      selectedId = last.id;
    }
    inspectorTab = tab;
    render();
  }

  function exportJson() {
    const filtered = filteredCaptures();
    if (apiCount(filtered) === 0) return;
    download(
      'vdh-api-capture-' + stamp() + '.json',
      JSON.stringify({
        exportedAt: new Date().toISOString(),
        pageUrl: activeTab ? activeTab.url : '',
        maskPersonal: els.optMask.checked,
        captures: filtered.map(captureForExport),
      }, null, 2),
      'application/json'
    );
    toast('Exported JSON with ' + apiCount(filtered) + ' requests.');
  }

  async function clearLog() {
    if (!activeTab || state.captures.length === 0) return;
    if (!window.confirm('Clear all captured requests for this tab?')) return;
    selectedId = null;
    state = await send({ type: 'VDH_CLEAR', tabId: activeTab.id });
    toast('Cleared this tab\'s log.');
    render();
  }

  /* ---- actions ---- */

  els.captureToggle.addEventListener('change', () => toggleCapture().catch(() => {}));
  els.btnReloadWarning.addEventListener('click', async () => {
    await startCapture(true);
    toast('Reloading tab and capturing from page load.');
  });

  els.btnReload.addEventListener('click', async () => {
    if (!activeTab) return;
    await startCapture(true);
    toast('Reloading tab and capturing from page load.');
  });

  els.btnRefreshNew.addEventListener('click', async () => {
    if (!activeTab) return;
    const count = apiCount(state.captures);
    if (count > 0 && !window.confirm(
      'This clears ' + count + ' captured requests, reloads the tab and captures from the start.\n\nContinue?'
    )) return;
    selectedId = null;
    await send({ type: 'VDH_CLEAR', tabId: activeTab.id });
    await startCapture(true);
    toast('Cleared old requests. Reloading and capturing new.');
  });

  els.btnSettings.addEventListener('click', () => toggleSettings());
  els.btnCloseSettings.addEventListener('click', () => toggleSettings(false));
  els.settingsBackdrop.addEventListener('click', () => toggleSettings(false));

  els.btnExpand.addEventListener('click', async () => {
    if (!isExtension || !activeTab) return;
    try {
      if (mode === 'popup' && chrome.sidePanel && chrome.sidePanel.open) {
        await chrome.sidePanel.open({ tabId: activeTab.id });
        window.close();
      } else if (mode === 'expanded') {
        toast('Already in the expanded panel.');
      } else {
        await chrome.windows.create({
          url: chrome.runtime.getURL('panel.html?mode=expanded&tabId=' + activeTab.id),
          type: 'popup',
          width: 580,
          height: 920,
        });
      }
    } catch (_) {
      toast('Could not open the panel right now. Click the page and try again.');
    }
  });

  els.optMask.addEventListener('change', async () => {
    saveSettings();
    if (state.enabled && activeTab) {
      state = await send({ type: 'VDH_SET_OPTIONS', tabId: activeTab.id, maskPersonal: els.optMask.checked });
      render();
    }
    toast(els.optMask.checked
      ? 'Personal data will be masked.'
      : 'Personal-data masking off. Tokens and passwords stay masked.');
  });
  els.optHideStatic.addEventListener('change', () => { saveSettings(); render(); });
  els.optPersist.addEventListener('change', async () => {
    saveSettings();
    if (activeTab) {
      state = await send({ type: 'VDH_SET_OPTIONS', tabId: activeTab.id, persist: els.optPersist.checked });
      render();
    }
    toast(els.optPersist.checked
      ? 'Log kept in this Chrome session.'
      : 'Log kept in memory only.');
  });

  els.btnMarker.addEventListener('click', async () => {
    if (!activeTab) return;
    const label = els.markerLabel.value.trim() || 'Marker ' + F.timeText(new Date().toISOString());
    state = await send({ type: 'VDH_MARKER', tabId: activeTab.id, label });
    els.markerLabel.value = '';
    toast('Marker added: ' + label);
    render();
  });
  els.markerLabel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') els.btnMarker.click();
  });

  for (const chip of chipButtons) {
    chip.addEventListener('click', () => {
      typeFilter = chip.dataset.type;
      for (const other of chipButtons) { other.classList.toggle('is-active', other === chip); other.setAttribute('aria-pressed', other === chip ? 'true' : 'false'); }
      render();
    });
  }

  els.btnCopyAll.addEventListener('click', async () => {
    const filtered = filteredCaptures();
    if (apiCount(filtered) === 0) return;
    await copyText(
      F.formatMarkdown(filtered, {
        exportedAt: new Date().toISOString(),
        pageUrl: activeTab ? activeTab.url : '',
        maskPersonal: els.optMask.checked,
      }),
      els.btnCopyAll,
      'Copied ' + apiCount(filtered) + ' requests as Markdown.'
    );
  });

  els.btnCopyJson.addEventListener('click', async () => {
    const capture = selectedCapture();
    if (capture) await copyText(JSON.stringify(captureForExport(capture), null, 2), null, 'Copied request JSON.');
  });
  els.btnCopyCurl.addEventListener('click', async () => {
    const capture = selectedCapture();
    if (capture) await copyText(F.buildCurl(capture), null, 'Copied cURL. Masked headers are omitted; nothing was replayed.');
  });
  els.btnCloseDetail.addEventListener('click', () => {
    selectedId = null;
    render();
  });

  tabButtons.forEach((btn, index) => {
    btn.addEventListener('click', () => {
      inspectorTab = btn.dataset.tab;
      renderDetail();
    });
    btn.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const next = tabButtons[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabButtons.length) % tabButtons.length];
      inspectorTab = next.dataset.tab;
      renderDetail();
      next.focus();
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!els.settingsCard.hidden) toggleSettings(false);
    else if (!els.detailCard.hidden) { selectedId = null; render(); }
  });

  els.btnExportMd.addEventListener('click', () => {
    const filtered = filteredCaptures();
    download(
      'vdh-api-capture-' + stamp() + '.md',
      F.formatMarkdown(filtered, {
        exportedAt: new Date().toISOString(),
        pageUrl: activeTab ? activeTab.url : '',
        maskPersonal: els.optMask.checked,
      }),
      'text/markdown'
    );
    toast('Exported Markdown with ' + apiCount(filtered) + ' requests.');
  });
  els.btnClear.addEventListener('click', () => clearLog().catch(() => {}));



  function exportHar() {
    const filtered = filteredCaptures();
    if (apiCount(filtered) === 0) return;
    download(
      'vdh-api-capture-' + stamp() + '.har',
      JSON.stringify(F.buildHar(filtered, {
        exportedAt: new Date().toISOString(),
        pageUrl: activeTab ? activeTab.url : '',
        version: els.version.textContent,
      }), null, 2),
      'application/json'
    );
    toast('Exported HAR with ' + apiCount(filtered) + ' requests.');
  }

  async function openSidePanel() {
    if (!isExtension || !activeTab) return;
    try {
      if (chrome.sidePanel && chrome.sidePanel.open) {
        await chrome.sidePanel.open({ tabId: activeTab.id });
        if (mode === 'popup') window.close();
      }
    } catch (_) {
      toast('Could not open the side panel right now. Click the page and try again.');
    }
  }

  if (mode === 'popup') {
    els.footerModeLabel.textContent = 'POPUP';
    els.footerPrimaryLabel.textContent = 'Open panel';
    els.footerExportLabel.textContent = 'Export JSON';
  } else {
    els.footerModeLabel.textContent = 'SIDE PANEL';
    els.footerPrimaryLabel.textContent = 'Copy URL';
    els.footerExportLabel.textContent = 'Export HAR';
  }
  els.btnFooterPrimary.addEventListener('click', async () => {
    if (mode === 'popup') { await openSidePanel(); return; }
    const capture = selectedCapture();
    if (capture) await copyText(capture.url, null, 'Copied URL.');
    else toast('No request selected.');
  });
  els.btnFooterExport.addEventListener('click', () => {
    if (mode === 'popup') exportJson(); else exportHar();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      event.preventDefault();
      els.filterKeyword.focus();
    }
  });

  for (const input of [els.filterKeyword, els.filterMethod, els.filterStatus]) {
    input.addEventListener('input', render);
    input.addEventListener('change', render);
  }

  /* ---- init ---- */

  if (!isExtension) {
    activeTab = { id: 0, url: 'https://app.example.com/' };
    const now = Date.now();
    const mk = (id, type, method, path, status, durationMs, responseBody, requestBody) => ({
      id, type, method, path, status, durationMs,
      time: new Date(now - (8 - id) * 9000).toISOString(),
      url: 'https://app.example.com' + path,
      origin: 'https://app.example.com', query: {},
      requestHeaders: { authorization: '********' },
      requestBody: requestBody || null,
      statusText: status === 200 ? 'OK' : status === 201 ? 'Created' : status === 101 ? 'Switching Protocols' : status === 429 ? 'Too Many Requests' : 'Internal Server Error',
      responseHeaders: { 'content-type': 'application/json' },
      responseBody, pageUrl: 'https://app.example.com/',
    });
    state = {
      enabled: true, maskPersonal: true, dropped: 0,
      startedAt: new Date(now - 161000).toISOString(), durationMs: 161000,
      captures: [
        mk(1, 'fetch', 'GET', '/v1/projects', 200, 128, { projects: [{ id: 'prj_204', name: 'Atlas' }], total: 1 }),
        mk(2, 'fetch', 'POST', '/v1/events', 201, 82, { ok: true }, { event: 'page_view' }),
        mk(3, 'xhr', 'GET', '/v1/billing', 500, 341, { message: 'Internal error' }),
        mk(4, 'xhr', 'GET', '/v1/profile', 200, 64, { id: 'usr_1', name: '********' }),
        mk(5, 'websocket', 'WS', '/live/updates', 101, 96, { event: 'ping' }),
        mk(6, 'fetch', 'POST', '/v1/search', 429, 175, { message: 'Slow down' }, { q: 'atlas' }),
        mk(7, 'fetch', 'GET', '/v1/flags', 200, 54, { beta: true }),
      ],
    };
    selectedId = 1;
    render();
    return;
  }

  try {
    els.version.textContent = chrome.runtime.getManifest().version_name || chrome.runtime.getManifest().version;
  } catch (_) {}

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === 'VDH_CAPTURES_CHANGED' && activeTab && message.tabId === activeTab.id) {
      refreshState().catch(() => {});
    }
  });
  if (fixedTabId == null) {
    chrome.tabs.onActivated.addListener(() => refreshTab().catch(() => {}));
  }
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (activeTab && tabId === activeTab.id && (changeInfo.url || changeInfo.status === 'complete')) {
      refreshTab().catch(() => {});
    }
  });
  window.addEventListener('focus', () => refreshTab().catch(() => {}));

  loadSettings()
    .then(() => refreshTab())
    .catch(() => {
      els.tabDomain.textContent = 'Could not read the current tab';
      
    });
})();
