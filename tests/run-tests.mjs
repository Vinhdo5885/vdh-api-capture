import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const F = require(path.join(root, 'lib/format.js'));

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('PASS', name);
}
async function checkAsync(name, fn) {
  await fn();
  passed += 1;
  console.log('PASS', name);
}

/* ---- format helpers ---- */
const sample = [
  { id: 1, type: 'xhr', method: 'GET', path: '/api/admuser/search', origin: 'https://gw.example.vn', status: 200, time: '2026-12-28T11:00:00.000Z', url: 'https://gw.example.vn/api/admuser/search', query: {}, requestHeaders: {}, requestBody: null, responseHeaders: { 'content-type': 'application/json' }, responseBody: { total: 57 }, durationMs: 120 },
  { id: 2, type: 'marker', label: 'Bấm Lưu', time: '2026-12-28T11:01:00.000Z' },
  { id: 3, type: 'fetch', method: 'POST', path: '/api/admuser/save', origin: 'https://gw.example.vn', status: 500, time: '2026-12-28T11:01:02.000Z', url: 'https://gw.example.vn/api/admuser/save', query: {}, requestHeaders: {}, requestBody: { id: 1 }, responseHeaders: {}, responseBody: { message: 'lỗi' }, durationMs: 900 },
  { id: 4, type: 'fetch', method: 'GET', path: '/static/app.js', origin: 'https://example.vn', status: 200, time: '2026-12-28T11:02:00.000Z', url: 'https://example.vn/static/app.js', query: {}, requestHeaders: {}, requestBody: null, responseHeaders: {}, responseBody: null, durationMs: 30 },
];

check('filter hides static, keeps marker', () => {
  const out = F.filterCaptures(sample, { hideStatic: true });
  assert.deepEqual(out.map((c) => c.id), [1, 2, 3]);
});
check('filter by method + status', () => {
  assert.deepEqual(F.filterCaptures(sample, { method: 'POST', status: '5xx' }).map((c) => c.id), [3]);
});
check('filter by keyword', () => {
  assert.deepEqual(F.filterCaptures(sample, { keyword: 'admuser/save' }).map((c) => c.id), [3]);
});
check('markdown contains marker, method, body', () => {
  const md = F.formatMarkdown(sample.slice(0, 3), { maskPersonal: true });
  assert.match(md, /Mốc: Bấm Lưu/);
  assert.match(md, /POST \/api\/admuser\/save — HTTP 500/);
  assert.match(md, /"total": 57/);
});

check('type filter + stats + elapsed + curl', () => {
  const withWs = [...sample, { id: 9, type: 'websocket', method: 'WS', path: '/ws', status: null, statusText: 'MESSAGE', url: 'wss://example.vn/ws', responseBody: { event: 'ping' } }];
  assert.deepEqual(F.filterCaptures(withWs, { type: 'websocket' }).map((c) => c.id), [9]);
  const stats = F.computeStats(withWs);
  assert.equal(stats.total, 4);
  assert.equal(stats.successful, 2);
  assert.equal(stats.failed, 1);
  assert.ok(stats.avgMs > 0);
  assert.equal(F.formatElapsed(92000), '00:01:32');
  const curl = F.buildCurl({ ...sample[2], requestHeaders: { authorization: '********', 'content-type': 'application/json' } });
  assert.match(curl, /curl 'https:\/\/gw\.example\.vn\/api\/admuser\/save'/);
  assert.match(curl, /authorization: \(đã che/);
  assert.ok(!curl.includes('********\''));
});
check('buildHar produces HAR 1.2 with masked headers', () => {
  const har = F.buildHar([sample[2]], { exportedAt: '2026-12-28T00:00:00Z', pageUrl: 'https://app.example.com/' });
  assert.equal(har.log.version, '1.2');
  assert.equal(har.log.entries.length, 1);
  assert.equal(har.log.entries[0].request.method, 'POST');
  assert.ok(!JSON.stringify(har).includes('secret-token'));
});

/* ---- manifest + panel wiring ---- */
check('manifest valid, files exist, version_name 0.9-test', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version_name, '0.9-test');
  assert.equal(manifest.name, 'VDH API Capture — Bắt API');
  assert.equal(manifest.action.default_popup, undefined, 'no popup: icon click opens the side panel');
  assert.equal(manifest.side_panel.default_path, 'panel.html?mode=sidepanel');
  assert.deepEqual(manifest.permissions, ['storage', 'sidePanel', 'tabs', 'scripting']);
  const background = fs.readFileSync(path.join(root, 'background.js'), 'utf8');
  assert.equal((background.match(/openPanelOnActionClick: true/g) || []).length, 2, 'icon click opens side panel by default');
  assert.match(background, /needsReload/, 'background reports unattached tab');
  assert.match(background, /executeScript/, 'background auto-attaches without page reload');
  assert.ok(manifest.permissions.includes('scripting'), 'scripting permission for auto-attach');
  const inject = fs.readFileSync(path.join(root, 'inject.js'), 'utf8');
  assert.match(inject, /addEventListener\('submit'/, 'form login capture');
  assert.match(inject, /one-time-code/, 'OTP field masked');
  for (const rel of ['background.js', 'inject.js', 'bridge.js', 'panel.html', 'panel.css', 'panel.js', 'lib/format.js',
    'icons/icon16.png', 'icons/icon32.png', 'icons/icon48.png', 'icons/icon128.png', 'icons/logo.png', 'icons/vdh-footer.jpg']) {
    assert.ok(fs.existsSync(path.join(root, rel)), rel);
  }
});
check('panel matches Figma surface, tools kept in Settings, all JS ids exist in HTML', () => {
  const html = fs.readFileSync(path.join(root, 'panel.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'panel.js'), 'utf8');
  assert.match(html, /VDH \/ NETWORK TOOLS/);
  assert.match(html, /Bắt API/);
  assert.match(html, /Capture &amp; Inspect API Requests/);
  assert.match(html, /Capture paused/);
  assert.match(html, /Total requests/);
  assert.match(html, /Request log/);
  assert.match(html, /Search by URL, method or status/);
  assert.match(html, /REQUEST INSPECTOR/);
  assert.match(html, /Open panel/);
  assert.match(html, /btn-reload-warning/, 'reload warning button exists');
  assert.match(html, /Export JSON/);
  assert.match(js, /Export HAR/);
  assert.match(js, /SIDE PANEL/);
  assert.match(html, /id="btn-copy-all"/, 'copy-all kept in Settings');
  assert.match(html, /id="btn-refresh-new"/, 'refresh-new kept in Settings');
  for (const chip of ['ALL', 'fetch', 'xhr', 'websocket']) assert.ok(html.includes(`data-type="${chip}"`), chip);
  for (const tab of ['response', 'headers', 'payload', 'timing']) assert.ok(html.includes(`data-tab="${tab}"`), tab);
  const ids = [...js.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
  for (const id of new Set(ids)) assert.ok(html.includes(`id="${id}"`), 'missing #' + id);
  assert.match(js, /VDH_CLEAR/);
  assert.match(js, /startCapture\(true\)/);
  assert.ok(!html.includes('btn-clear-session'), 'duplicate clear button removed');
  assert.match(html, /settings-backdrop/);
  assert.match(html, /role="tabpanel"/);
  assert.match(html, /aria-pressed="true"/);
});

/* ---- inject hook simulation ---- */
const emitted = [];
let messageHandler = null;

class FakeXHR {
  constructor() { this.listeners = {}; this.status = 0; this.responseType = ''; this.responseText = ''; }
  open(method, url) { this.method = method; this.url = url; }
  setRequestHeader() {}
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  getAllResponseHeaders() { return 'content-type: application/json\r\n'; }
  send() {
    this.status = 500;
    this.statusText = 'Internal Server Error';
    this.responseText = JSON.stringify({ message: 'Đã có lỗi xảy ra', token: 'secret-token-value' });
    for (const fn of this.listeners.loadend || []) fn();
  }
}

class FakeWebSocket {
  constructor(url) { this.url = url; this.listeners = {}; }
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  dispatch(name, event) { for (const fn of this.listeners[name] || []) fn(event || {}); }
  send() {}
}

const sandbox = {
  console,
  URL,
  URLSearchParams,
  Headers,
  Request,
  FormData,
  Blob,
  performance,
  setTimeout,
  clearTimeout,
  location: {
    href: 'https://vi-du.vnpthis.vn/quan-ly-nguoi-dung',
    origin: 'https://vi-du.vnpthis.vn',
    pathname: '/quan-ly-nguoi-dung',
  },
  navigator: { sendBeacon: () => true },
  XMLHttpRequest: FakeXHR,
  WebSocket: FakeWebSocket,
  fetch: async (url) => {
    if (String(url).includes('/fail')) throw new Error('Failed to fetch');
    return new Response(JSON.stringify({ data: [{ hoTen: 'Nguyen Van A', soCccd: '012345678901' }], accessToken: 'abc123' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  },
  addEventListener: (name, fn) => { if (name === 'message') messageHandler = fn; },
  postMessage: (data) => { if (data.type === 'VDH_API_CAPTURE_EVENT') emitted.push(data.capture); },
};
sandbox.window = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'inject.js'), 'utf8'), sandbox);

const windowInside = vm.runInContext('window', sandbox);
function setState(enabled, maskPersonal = true) {
  messageHandler({ source: windowInside, data: { type: 'VDH_API_CAPTURE_STATE', enabled, maskPersonal } });
}
const tick = () => new Promise((r) => setTimeout(r, 20));

await checkAsync('disabled: fetch passes through, nothing captured', async () => {
  const res = await sandbox.fetch('https://gw.example.vn/api/list');
  assert.equal(res.status, 200);
  await tick();
  assert.equal(emitted.length, 0);
});

await checkAsync('enabled: fetch captured, token/password/CCCD masked', async () => {
  setState(true, true);
  const res = await sandbox.fetch('https://gw.example.vn/api/admuser/search?token=abc123&size=200', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer abc123' },
    body: JSON.stringify({ userName: 'admin', userPwd: 'matkhau-that', soDienThoai: '0900000000' }),
  });
  assert.equal(res.status, 200);
  await tick();
  assert.equal(emitted.length, 1);
  const c = emitted[0];
  assert.equal(c.method, 'POST');
  assert.equal(c.path, '/api/admuser/search');
  assert.equal(c.query.token, '********');
  assert.equal(c.query.size, '200');
  assert.equal(c.requestHeaders.authorization, '********');
  assert.equal(c.requestBody.userPwd, '********');
  assert.equal(c.requestBody.soDienThoai, '********');
  assert.equal(c.responseBody.accessToken, '********');
  assert.equal(c.responseBody.data[0].soCccd, '********');
  assert.equal(c.responseBody.data[0].hoTen, '********');
  assert.ok(!JSON.stringify(c).includes('abc123'));
  assert.ok(!JSON.stringify(c).includes('matkhau-that'));
  assert.ok(c.durationMs >= 0);
});

await checkAsync('fetch network error captured with status 0, error rethrown', async () => {
  await assert.rejects(() => sandbox.fetch('https://gw.example.vn/api/fail'), /Failed to fetch/);
  await tick();
  const c = emitted.at(-1);
  assert.equal(c.status, 0);
  assert.match(c.error, /Failed to fetch/);
});

await checkAsync('XHR captured with status, body, masked token', async () => {
  const xhr = new sandbox.XMLHttpRequest();
  xhr.open('POST', 'https://gw.example.vn/api/admuser/save');
  xhr.setRequestHeader('content-type', 'application/json');
  xhr.send(JSON.stringify({ id: 1, password: 'x' }));
  await tick();
  const c = emitted.at(-1);
  assert.equal(c.type, 'xhr');
  assert.equal(c.status, 500);
  assert.equal(c.requestBody.password, '********');
  assert.equal(c.responseBody.token, '********');
  assert.equal(c.responseBody.message, 'Đã có lỗi xảy ra');
});

await checkAsync('sendBeacon captured', async () => {
  sandbox.navigator.sendBeacon('https://gw.example.vn/api/track', JSON.stringify({ event: 'save' }));
  await tick();
  const c = emitted.at(-1);
  assert.equal(c.type, 'beacon');
  assert.equal(c.requestBody.event, 'save');
});

await checkAsync('maskPersonal off: name visible, token still masked', async () => {
  setState(true, false);
  await sandbox.fetch('https://gw.example.vn/api/list2', {
    method: 'POST',
    body: JSON.stringify({ hoTen: 'Nguyen Van A', token: 'abc123' }),
  });
  await tick();
  const c = emitted.at(-1);
  assert.equal(c.requestBody.hoTen, 'Nguyen Van A');
  assert.equal(c.requestBody.token, '********');
  setState(false);
});

await checkAsync('WebSocket open/message/send captured, secrets masked', async () => {
  setState(true, true);
  const before = emitted.length;
  const ws = new sandbox.WebSocket('wss://gw.example.vn/ws/notify?token=abc123');
  ws.dispatch('open');
  ws.dispatch('message', { data: JSON.stringify({ event: 'ping', token: 'abc123' }) });
  ws.send(JSON.stringify({ action: 'save', password: 'x' }));
  ws.dispatch('close', { code: 1000, reason: '', wasClean: true });
  await tick();
  const wsCaptures = emitted.slice(before);
  assert.deepEqual(wsCaptures.map((c) => c.statusText), ['OPEN', 'MESSAGE', 'SEND', 'CLOSE']);
  assert.equal(wsCaptures[0].type, 'websocket');
  assert.equal(wsCaptures[0].query.token, '********');
  assert.equal(wsCaptures[1].responseBody.token, '********');
  assert.equal(wsCaptures[2].requestBody.password, '********');
  assert.ok(!JSON.stringify(wsCaptures).includes('abc123'));
  setState(false);
});

console.log(`\n${passed} tests PASS`);
