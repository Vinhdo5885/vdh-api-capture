/* VDH API Capture — shared formatting/filter helpers (panel + Node tests). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VDHFormat = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const STATIC_EXT = /\.(?:js|mjs|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|map)(?:\?|$)/i;

  function isStaticCapture(capture) {
    if (!capture || capture.type === 'marker') return false;
    if (STATIC_EXT.test(capture.path || '')) return true;
    const ct = String(
      (capture.responseHeaders &&
        (capture.responseHeaders['content-type'] || capture.responseHeaders['Content-Type'])) ||
        ''
    );
    return /^(?:text\/css|application\/javascript|text\/javascript|image\/|font\/)/i.test(ct);
  }

  function statusGroup(capture) {
    if (!capture || capture.type === 'marker') return 'marker';
    if (capture.type === 'websocket') return capture.error ? 'error' : 'ws';
    if (capture.error || !capture.status) return 'error';
    if (capture.status >= 500) return '5xx';
    if (capture.status >= 400) return '4xx';
    if (capture.status >= 300) return '3xx';
    if (capture.status >= 200) return '2xx';
    return 'other';
  }

  function filterCaptures(captures, filters) {
    const f = filters || {};
    const keyword = String(f.keyword || '').trim().toLowerCase();
    return (captures || []).filter((capture) => {
      if (f.hideStatic && isStaticCapture(capture)) return false;
      if (capture.type === 'marker') {
        if ((f.method && f.method !== 'ALL') || (f.status && f.status !== 'ALL') ||
            (f.type && f.type !== 'ALL')) return false;
        return !keyword || String(capture.label || '').toLowerCase().includes(keyword);
      }
      if (f.type && f.type !== 'ALL' && capture.type !== f.type) return false;
      if (f.method && f.method !== 'ALL' && capture.method !== f.method) return false;
      if (f.status && f.status !== 'ALL' && statusGroup(capture) !== f.status) return false;
      if (keyword) {
        const haystack = [
          capture.method,
          capture.origin,
          capture.path,
          capture.status,
          capture.type,
          capture.error,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }

  function pretty(value) {
    if (value === null || value === undefined) return '(trống)';
    if (typeof value === 'string') return value;
    try {
      return JSON.stringify(value, null, 2);
    } catch (_) {
      return String(value);
    }
  }

  function timeText(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso || '');
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  }

  function durationText(ms) {
    if (ms === null || ms === undefined) return '';
    if (ms < 1000) return Math.round(ms) + ' ms';
    return (ms / 1000).toFixed(2).replace('.', ',') + ' s';
  }

  function fence(value) {
    const text = pretty(value);
    return '```json\n' + text + '\n```';
  }

  function formatOne(capture, index) {
    if (capture.type === 'marker') {
      return '---\n\n### Mốc: ' + (capture.label || 'Đánh dấu') + ' — ' + timeText(capture.time) + '\n';
    }
    const lines = [];
    lines.push(
      '### ' +
        (index ? index + '. ' : '') +
        capture.method +
        ' ' +
        capture.path +
        ' — ' +
        (capture.error
          ? 'LỖI: ' + capture.error
          : capture.type === 'websocket'
            ? 'WebSocket ' + (capture.statusText || '')
            : 'HTTP ' + (capture.status || '?')) +
        (capture.durationMs != null ? ' (' + durationText(capture.durationMs) + ')' : '')
    );
    lines.push('');
    lines.push('- Thời gian: ' + capture.time);
    lines.push('- Loại: ' + capture.type);
    lines.push('- URL: ' + capture.url);
    if (capture.pageUrl) lines.push('- Trang: ' + capture.pageUrl);
    if (capture.query && Object.keys(capture.query).length) {
      lines.push('- Query:');
      lines.push(fence(capture.query));
    }
    if (capture.requestHeaders && Object.keys(capture.requestHeaders).length) {
      lines.push('- Request headers (token/cookie đã che):');
      lines.push(fence(capture.requestHeaders));
    }
    if (capture.requestBody !== null && capture.requestBody !== undefined) {
      lines.push('- Request body:');
      lines.push(fence(capture.requestBody));
    }
    if (capture.responseHeaders && Object.keys(capture.responseHeaders).length) {
      lines.push('- Response headers:');
      lines.push(fence(capture.responseHeaders));
    }
    if (capture.responseBody !== null && capture.responseBody !== undefined) {
      lines.push('- Response body:');
      lines.push(fence(capture.responseBody));
    }
    lines.push('');
    return lines.join('\n');
  }

  function formatMarkdown(captures, meta) {
    const m = meta || {};
    const apiCount = (captures || []).filter((c) => c.type !== 'marker').length;
    const lines = [
      '# VDH API Capture — ' + apiCount + ' API',
      '',
      '- Xuất lúc: ' + (m.exportedAt || new Date().toISOString()),
      m.pageUrl ? '- Trang: ' + m.pageUrl : null,
      '- Token/mật khẩu/cookie luôn được che. Dữ liệu cá nhân: ' +
        (m.maskPersonal === false ? 'không che (người dùng tắt)' : 'đã che'),
      '',
    ].filter(Boolean);
    let index = 0;
    for (const capture of captures || []) {
      if (capture.type !== 'marker') index += 1;
      lines.push(formatOne(capture, capture.type === 'marker' ? 0 : index));
    }
    return lines.join('\n');
  }

  function computeStats(captures) {
    const api = (captures || []).filter((c) => c.type !== 'marker');
    const http = api.filter((c) => c.type !== 'websocket');
    const successful = http.filter((c) => c.status >= 200 && c.status < 400).length;
    const failed = http.filter((c) => c.error || !c.status || c.status >= 400).length;
    const timed = http.filter((c) => typeof c.durationMs === 'number');
    const avgMs = timed.length
      ? timed.reduce((sum, c) => sum + c.durationMs, 0) / timed.length
      : null;
    return { total: api.length, successful, failed, avgMs };
  }

  function formatElapsed(ms) {
    const totalSeconds = Math.max(0, Math.floor((ms || 0) / 1000));
    const pad = (n) => String(n).padStart(2, '0');
    return (
      pad(Math.floor(totalSeconds / 3600)) + ':' +
      pad(Math.floor((totalSeconds % 3600) / 60)) + ':' +
      pad(totalSeconds % 60)
    );
  }

  function shellQuote(text) {
    return "'" + String(text).replace(/'/g, "'\\''") + "'";
  }

  /* cURL for manual inspection only. Masked headers are omitted, never replayed. */
  function buildCurl(capture) {
    if (!capture || capture.type === 'marker') return '';
    if (capture.type === 'websocket') {
      return '# WebSocket: ' + capture.url + '\n# Sự kiện: ' + (capture.statusText || '') +
        '\n# Dữ liệu:\n# ' + pretty(capture.responseBody ?? capture.requestBody).replace(/\n/g, '\n# ');
    }
    const lines = ['curl ' + shellQuote(capture.url) + ' \\', '  -X ' + capture.method + ' \\'];
    for (const [name, value] of Object.entries(capture.requestHeaders || {})) {
      if (value === '********') {
        lines.push('  # ' + name + ': (đã che — tự điền nếu cần) \\');
      } else {
        lines.push('  -H ' + shellQuote(name + ': ' + value) + ' \\');
      }
    }
    if (capture.requestBody !== null && capture.requestBody !== undefined) {
      const body = typeof capture.requestBody === 'string'
        ? capture.requestBody
        : JSON.stringify(capture.requestBody);
      lines.push('  --data-raw ' + shellQuote(body));
    } else {
      lines[lines.length - 1] = lines[lines.length - 1].replace(/ \\$/, '');
    }
    return lines.join('\n');
  }

  function headerList(headers) {
    return Object.entries(headers || {}).map(([name, value]) => ({ name, value: String(value) }));
  }

  function buildHar(captures, meta) {
    const entries = (captures || [])
      .filter((c) => c.type !== 'marker')
      .map((c) => ({
        startedDateTime: c.time,
        time: c.durationMs != null ? c.durationMs : 0,
        request: {
          method: c.method,
          url: c.url,
          httpVersion: 'HTTP/1.1',
          headers: headerList(c.requestHeaders),
          queryString: Object.entries(c.query || {}).map(([name, value]) => ({ name, value: String(value) })),
          cookies: [],
          headersSize: -1,
          bodySize: -1,
          ...(c.requestBody != null
            ? { postData: { mimeType: 'application/json', text: typeof c.requestBody === 'string' ? c.requestBody : JSON.stringify(c.requestBody) } }
            : {}),
        },
        response: {
          status: c.status || 0,
          statusText: c.statusText || c.error || '',
          httpVersion: 'HTTP/1.1',
          headers: headerList(c.responseHeaders),
          cookies: [],
          content: {
            size: c.responseBody != null ? JSON.stringify(c.responseBody).length : 0,
            mimeType: 'application/json',
            text: c.responseBody != null ? (typeof c.responseBody === 'string' ? c.responseBody : JSON.stringify(c.responseBody)) : '',
          },
          redirectURL: '',
          headersSize: -1,
          bodySize: -1,
        },
        cache: {},
        timings: { send: 0, wait: c.durationMs != null ? c.durationMs : 0, receive: 0 },
        _resourceType: c.type,
      }));
    return {
      log: {
        version: '1.2',
        creator: { name: 'VDH API Capture', version: (meta && meta.version) || '0.4-test' },
        pages: [{
          startedDateTime: (meta && meta.exportedAt) || new Date().toISOString(),
          id: 'page_1',
          title: (meta && meta.pageUrl) || '',
          pageTimings: {},
        }],
        entries,
      },
    };
  }

  return {
    isStaticCapture,
    statusGroup,
    filterCaptures,
    pretty,
    timeText,
    durationText,
    formatOne,
    formatMarkdown,
    computeStats,
    formatElapsed,
    buildCurl,
    buildHar,
  };
});
