/* VDH API Capture — MAIN-world hook. Runs at document_start on every page but
 * records nothing until the user presses "Bắt đầu bắt" for that tab.
 * Token/password/cookie values are always masked before leaving the page. */
(() => {
  'use strict';
  if (window.__VDH_API_CAPTURE_INSTALLED__) return;
  window.__VDH_API_CAPTURE_INSTALLED__ = '0.5-test';

  const state = { enabled: false, maskPersonal: true };

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.type !== 'VDH_API_CAPTURE_STATE') return;
    state.enabled = Boolean(data.enabled);
    if (typeof data.maskPersonal === 'boolean') state.maskPersonal = data.maskPersonal;
  });

  const ALWAYS_SENSITIVE =
    /(password|passwd|pwd|matkhau|token|authorization|cookie|secret|credential|apikey|accesskey|privatekey|otp|^auth$)/i;
  const PERSONAL =
    /(cccd|cmnd|identity|passport|phone|mobile|dienthoai|sdt|email|username|userid|account|tendangnhap|taikhoan|dob|ngaysinh|dateofbirth|bank|salary|hoten|fullname|patientname|tenbenhnhan|diachi|address|bhxh|sothebhyt|masobhyt)/i;

  function isSensitiveKey(key) {
    const normalized = String(key).replace(/[_-]/g, '');
    if (ALWAYS_SENSITIVE.test(normalized)) return true;
    if (state.maskPersonal && PERSONAL.test(normalized)) return true;
    return false;
  }

  function sanitize(value, depth) {
    depth = depth || 0;
    if (depth > 6) return '[…]';
    if (Array.isArray(value)) {
      const kept = value.slice(0, 50).map((item) => sanitize(item, depth + 1));
      if (value.length > 50) kept.push('[+ ' + (value.length - 50) + ' mục nữa]');
      return kept;
    }
    if (value && typeof value === 'object') {
      const result = {};
      const entries = Object.entries(value);
      for (const [key, item] of entries.slice(0, 120)) {
        result[key] = isSensitiveKey(key) ? '********' : sanitize(item, depth + 1);
      }
      if (entries.length > 120) result['…'] = '[+ ' + (entries.length - 120) + ' trường nữa]';
      return result;
    }
    if (typeof value === 'string') {
      const masked = value
        .replace(/(mật khẩu[^:\n]{0,80}:)\s*\S+/gi, '$1 ********')
        .replace(/(password[^:\n]{0,50}:)\s*\S+/gi, '$1 ********')
        .replace(/(Bearer)\s+[A-Za-z0-9._~+/=-]+/g, '$1 ********');
      return masked.length > 4000 ? masked.slice(0, 4000) + '\n[… cắt bớt]' : masked;
    }
    return value;
  }

  function parseBodyText(text) {
    if (!text) return null;
    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return sanitize(JSON.parse(trimmed));
      } catch (_) {
        /* fall through */
      }
    }
    if (/^[^=&\s]+=[^&]*(&[^=&\s]+=[^&]*)+$/.test(trimmed)) {
      try {
        return sanitize(Object.fromEntries(new URLSearchParams(trimmed).entries()));
      } catch (_) {
        /* fall through */
      }
    }
    return sanitize(text);
  }

  function parseBody(body) {
    if (body === null || body === undefined) return null;
    if (typeof body === 'string') return parseBodyText(body);
    if (body instanceof URLSearchParams) return sanitize(Object.fromEntries(body.entries()));
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      const result = {};
      for (const [key, value] of body.entries()) {
        if (isSensitiveKey(key)) result[key] = '********';
        else if (typeof File !== 'undefined' && value instanceof File)
          result[key] = '[File: ' + value.name + ', ' + value.size + ' byte, ' + (value.type || '?') + ']';
        else result[key] = sanitize(String(value));
      }
      return result;
    }
    if (typeof Blob !== 'undefined' && body instanceof Blob)
      return '[Blob: ' + body.size + ' byte, ' + (body.type || '?') + ']';
    if (body instanceof ArrayBuffer) return '[ArrayBuffer: ' + body.byteLength + ' byte]';
    if (ArrayBuffer.isView && ArrayBuffer.isView(body))
      return '[' + body.constructor.name + ': ' + body.byteLength + ' byte]';
    return '[' + ((body && body.constructor && body.constructor.name) || typeof body) + ']';
  }

  function normalizeHeaders(headers) {
    const result = {};
    if (!headers) return result;
    try {
      if (typeof Headers !== 'undefined' && headers instanceof Headers) {
        headers.forEach((value, name) => {
          result[name] = isSensitiveKey(name) ? '********' : String(value).slice(0, 500);
        });
      } else if (Array.isArray(headers)) {
        for (const pair of headers) {
          if (pair && pair.length >= 2)
            result[pair[0]] = isSensitiveKey(pair[0]) ? '********' : String(pair[1]).slice(0, 500);
        }
      } else if (typeof headers === 'object') {
        for (const [name, value] of Object.entries(headers)) {
          result[name] = isSensitiveKey(name) ? '********' : String(value).slice(0, 500);
        }
      }
    } catch (_) {}
    return result;
  }

  function emit(capture) {
    try {
      const url = new URL(capture.url, location.href);
      const query = {};
      for (const [key, value] of url.searchParams.entries()) {
        query[key] = isSensitiveKey(key) ? '********' : value.slice(0, 500);
      }
      const safeUrl = new URL(url.origin + url.pathname);
      for (const [key, value] of Object.entries(query)) safeUrl.searchParams.set(key, value);
      window.postMessage(
        {
          type: 'VDH_API_CAPTURE_EVENT',
          capture: {
            type: capture.type,
            time: capture.time,
            method: String(capture.method || 'GET').toUpperCase(),
            url: safeUrl.toString(),
            origin: url.origin,
            path: url.pathname,
            query,
            pageUrl: location.origin + location.pathname,
            requestHeaders: capture.requestHeaders || {},
            requestBody: capture.requestBody ?? null,
            status: capture.status ?? null,
            statusText: capture.statusText || '',
            responseHeaders: capture.responseHeaders || {},
            responseBody: capture.responseBody ?? null,
            durationMs: capture.durationMs ?? null,
            error: capture.error || '',
          },
        },
        location.origin === 'null' ? '*' : location.origin
      );
    } catch (_) {}
  }

  const BINARY_CONTENT =
    /^(?:image\/|audio\/|video\/|font\/|application\/(?:pdf|zip|octet-stream|wasm|x-))/i;

  /* ---- form submit (đăng nhập CAS/OTP thường gửi form rồi chuyển trang) ---- */
  if (typeof document !== 'undefined') document.addEventListener('submit', (event) => {
    if (!state.enabled) return;
    try {
      const form = event.target;
      if (!form || form.tagName !== 'FORM') return;
      const body = {};
      for (const el of form.elements || []) {
        const name = el.name || el.id;
        if (!name || el.disabled) continue;
        const type = String(el.type || '').toLowerCase();
        if (['submit', 'button', 'image', 'reset', 'file'].includes(type)) {
          if (type === 'file') body[name] = '[File]';
          continue;
        }
        if ((type === 'checkbox' || type === 'radio') && !el.checked) continue;
        body[name] = (type === 'password' || el.autocomplete === 'one-time-code' || isSensitiveKey(name))
          ? '********'
          : sanitize(String(el.value ?? ''));
      }
      emit({
        type: 'form',
        time: new Date().toISOString(),
        method: String(form.method || 'GET').toUpperCase(),
        url: form.action || location.href,
        requestHeaders: { 'Content-Type': form.enctype || 'application/x-www-form-urlencoded' },
        requestBody: body,
        status: null,
        responseBody: '[Form submit — trình duyệt chuyển trang, không đọc được response]',
      });
    } catch (_) {}
  }, true);

  /* ---- fetch ---- */
  const originalFetch = window.fetch;
  if (typeof originalFetch === 'function') {
    window.fetch = function (...args) {
      const enabledAtStart = state.enabled;
      if (!enabledAtStart) return originalFetch.apply(this, args);
      const startedAt = performance.now();
      const time = new Date().toISOString();
      const [input, init] = args;
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
      const method = (init && init.method) || (input && input.method) || 'GET';
      const requestHeaders = {
        ...normalizeHeaders(input && input.headers),
        ...normalizeHeaders(init && init.headers),
      };
      let requestBody = init && 'body' in init ? parseBody(init.body) : null;
      let bodyTextPromise = null;
      if (requestBody === null && typeof Request !== 'undefined' && input instanceof Request) {
        try {
          bodyTextPromise = input
            .clone()
            .text()
            .then((text) => parseBodyText(text))
            .catch(() => null);
        } catch (_) {}
      }

      let responsePromise;
      try {
        responsePromise = originalFetch.apply(this, args);
      } catch (error) {
        emit({
          type: 'fetch', time, method, url, requestHeaders, requestBody,
          status: 0, durationMs: performance.now() - startedAt,
          error: String((error && error.message) || error),
        });
        throw error;
      }

      Promise.resolve(responsePromise)
        .then(async (response) => {
          if (bodyTextPromise) requestBody = await bodyTextPromise;
          const responseHeaders = normalizeHeaders(response.headers);
          const contentType = response.headers.get('content-type') || '';
          const contentLength = Number(response.headers.get('content-length') || 0);
          let responseBody = null;
          if (BINARY_CONTENT.test(contentType)) {
            responseBody = '[Nội dung nhị phân: ' + contentType + (contentLength ? ', ' + contentLength + ' byte' : '') + ']';
          } else if (contentLength > 2 * 1024 * 1024) {
            responseBody = '[Response quá lớn: ' + contentLength + ' byte — không đọc body]';
          } else {
            try {
              responseBody = parseBodyText(await response.clone().text());
            } catch (_) {
              responseBody = '[Không đọc được response body]';
            }
          }
          emit({
            type: 'fetch', time, method, url, requestHeaders, requestBody,
            status: response.status, statusText: response.statusText,
            responseHeaders, responseBody,
            durationMs: performance.now() - startedAt,
          });
        })
        .catch(async (error) => {
          if (bodyTextPromise) requestBody = await bodyTextPromise;
          emit({
            type: 'fetch', time, method, url, requestHeaders, requestBody,
            status: 0, durationMs: performance.now() - startedAt,
            error: String((error && error.message) || error),
          });
        });

      return responsePromise;
    };
  }

  /* ---- XMLHttpRequest ---- */
  const XHR = window.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    const originalOpen = XHR.prototype.open;
    const originalSend = XHR.prototype.send;
    const originalSetRequestHeader = XHR.prototype.setRequestHeader;

    XHR.prototype.open = function (method, url, ...rest) {
      this.__vdhMethod = method;
      this.__vdhUrl = url;
      this.__vdhHeaders = {};
      return originalOpen.call(this, method, url, ...rest);
    };

    XHR.prototype.setRequestHeader = function (name, value) {
      try {
        if (!this.__vdhHeaders) this.__vdhHeaders = {};
        this.__vdhHeaders[name] = value;
      } catch (_) {}
      return originalSetRequestHeader.call(this, name, value);
    };

    XHR.prototype.send = function (body) {
      if (state.enabled) {
        const startedAt = performance.now();
        const time = new Date().toISOString();
        const requestBody = parseBody(body);
        const requestHeaders = normalizeHeaders(this.__vdhHeaders || {});
        const method = this.__vdhMethod || 'GET';
        const url = this.__vdhUrl;
        let errorText = '';
        this.addEventListener('error', () => { errorText = 'Lỗi mạng (XHR error)'; });
        this.addEventListener('timeout', () => { errorText = 'Hết thời gian chờ (XHR timeout)'; });
        this.addEventListener('abort', () => { errorText = 'Đã hủy (XHR abort)'; });
        this.addEventListener('loadend', () => {
          try {
            const responseHeaders = {};
            const rawHeaders = this.getAllResponseHeaders ? this.getAllResponseHeaders() : '';
            for (const line of String(rawHeaders).trim().split(/[\r\n]+/)) {
              const idx = line.indexOf(':');
              if (idx > 0) {
                const name = line.slice(0, idx).trim();
                responseHeaders[name] = isSensitiveKey(name)
                  ? '********'
                  : line.slice(idx + 1).trim().slice(0, 500);
              }
            }
            let responseBody = null;
            const responseType = this.responseType || '';
            if (responseType === '' || responseType === 'text') {
              responseBody = parseBodyText(this.responseText || '');
            } else if (responseType === 'json') {
              responseBody = sanitize(this.response);
            } else if (responseType === 'blob' && this.response) {
              responseBody = '[Blob: ' + this.response.size + ' byte, ' + (this.response.type || '?') + ']';
            } else if (responseType === 'arraybuffer' && this.response) {
              responseBody = '[ArrayBuffer: ' + this.response.byteLength + ' byte]';
            } else if (responseType === 'document') {
              responseBody = '[Document]';
            }
            emit({
              type: 'xhr', time, method, url, requestHeaders, requestBody,
              status: this.status || 0, statusText: this.statusText || '',
              responseHeaders, responseBody,
              durationMs: performance.now() - startedAt,
              error: errorText,
            });
          } catch (_) {}
        });
      }
      return originalSend.call(this, body);
    };
  }

  /* ---- sendBeacon (no response available) ---- */
  if (navigator && typeof navigator.sendBeacon === 'function') {
    const originalBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      const result = originalBeacon(url, data);
      if (state.enabled) {
        emit({
          type: 'beacon', time: new Date().toISOString(), method: 'POST', url: String(url),
          requestHeaders: {}, requestBody: parseBody(data),
          status: null, responseBody: '[sendBeacon — không có response]',
          durationMs: null, error: result ? '' : 'sendBeacon bị trình duyệt từ chối',
        });
      }
      return result;
    };
  }

  /* ---- WebSocket (open / message / send / close / error) ---- */
  const OriginalWebSocket = window.WebSocket;
  if (typeof OriginalWebSocket === 'function') {
    function wsData(data) {
      if (typeof data === 'string') return parseBodyText(data);
      if (typeof Blob !== 'undefined' && data instanceof Blob)
        return '[Blob: ' + data.size + ' byte, ' + (data.type || '?') + ']';
      if (data instanceof ArrayBuffer) return '[ArrayBuffer: ' + data.byteLength + ' byte]';
      if (ArrayBuffer.isView && ArrayBuffer.isView(data))
        return '[' + data.constructor.name + ': ' + data.byteLength + ' byte]';
      return parseBody(data);
    }

    class VDHWebSocket extends OriginalWebSocket {
      constructor(...args) {
        super(...args);
        const url = String(args[0]);
        const emitWs = (eventName, extra) => {
          if (!state.enabled) return;
          emit({
            type: 'websocket',
            time: new Date().toISOString(),
            method: 'WS',
            url,
            requestHeaders: {},
            requestBody: null,
            status: null,
            statusText: eventName,
            responseHeaders: {},
            responseBody: null,
            durationMs: null,
            error: '',
            ...(extra || {}),
          });
        };
        this.__vdhEmitWs = emitWs;
        this.addEventListener('open', () => emitWs('OPEN'));
        this.addEventListener('message', (event) =>
          emitWs('MESSAGE', { responseBody: wsData(event.data) })
        );
        this.addEventListener('close', (event) =>
          emitWs('CLOSE', {
            responseBody: { code: event.code, reason: event.reason || '', wasClean: event.wasClean },
          })
        );
        this.addEventListener('error', () => emitWs('ERROR', { error: 'WebSocket error' }));
      }

      send(data) {
        if (state.enabled && this.__vdhEmitWs) {
          this.__vdhEmitWs('SEND', { requestBody: wsData(data) });
        }
        return super.send(data);
      }
    }
    try {
      window.WebSocket = VDHWebSocket;
    } catch (_) {}
  }
})();
