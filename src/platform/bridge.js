// JD-Auction-Search/src/platform/bridge.js v1.6.15
// MAIN world 桥接：在页面上下文包裹 fetch/XHR，捕获夺宝列表请求与响应，
// 通过 window.postMessage 回传给隔离世界里的 content script（扩展专用；
// 油猴 @grant none 本身就在页面上下文，无需桥接，见 src/platform/adapter.js）。
// 只做「旁路观测」：clone 后异步解析，绝不阻断或改写页面原本的请求与响应。

(function () {
  'use strict';

  if (window.__JDS_BRIDGE_INSTALLED__) return;
  window.__JDS_BRIDGE_INSTALLED__ = true;

  // 响应体上限：超过即视为非列表响应，避免把超大 JSON 跨 world 克隆
  const MAX_TEXT = 4 * 1024 * 1024;
  const ORIGIN = location.origin;

  function isJdHost(lower) {
    return /\.jd\.com(\/|$)/.test(lower) || /(^|\/\/)jd\.com(\/|$)/.test(lower);
  }

  // 与 content 侧 template.js 的 _listScore 对齐的粗筛：只要「像列表接口」
  // 才跨 world 传数据，避免整页请求都做结构化克隆
  function isListUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const lower = url.toLowerCase();
    if (!isJdHost(lower)) return false;
    return lower.indexOf('functionid=paipai.auction.list') >= 0 ||
      lower.indexOf('auction-list') >= 0 ||
      lower.indexOf('auctionlist') >= 0 ||
      /\/list(\?|$)/.test(lower);
  }

  function bodyToText(body) {
    if (body == null) return null;
    if (typeof body === 'string') return body;
    try {
      if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return body.toString();
      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        const parts = [];
        body.forEach((v, k) => {
          if (typeof v === 'string') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
        });
        return parts.join('&');
      }
    } catch (e) { /* 非可序列化 body（Blob/ReadableStream）忽略 */ }
    return null;
  }

  function headersToObject(headers) {
    const out = {};
    if (!headers) return out;
    try {
      if (typeof headers.forEach === 'function') {
        headers.forEach((v, k) => { if (typeof v === 'string') out[k] = v; });
      } else if (typeof headers === 'object') {
        Object.keys(headers).forEach((k) => { if (typeof headers[k] === 'string') out[k] = headers[k]; });
      }
    } catch (e) { /* 忽略无法读取的 headers */ }
    return out;
  }

  // 最近捕获缓冲：content 侧（隔离世界）可能晚于桥接脚本启动（两者都在 document_start，
  // 执行先后无保证），页面首屏的列表请求可能先被捕获而 content 还没挂监听。
  // 因此缓存最近几条捕获，content 就绪后发 request-snapshot 让桥接补发一次。
  const MAX_BUFFER = 3;
  const buffer = [];

  function postCapture(url, template, text) {
    if (!text || text.length > MAX_TEXT) return;
    let data;
    try { data = JSON.parse(text); } catch (e) { return; }
    if (!data) return;
    // 同 URL 去重后进缓冲（页面刷新/重试可能重复捕获同一接口）
    for (let i = buffer.length - 1; i >= 0; i--) {
      if (buffer[i].url === url) buffer.splice(i, 1);
    }
    buffer.push({ url, template, data });
    if (buffer.length > MAX_BUFFER) buffer.shift();
    window.postMessage({ __jdsBridge: 1, type: 'capture', url, template, data }, ORIGIN);
  }

  // content 侧就绪后请求补发（补上它挂监听之前漏掉的捕获）
  // 同样不比较 event.source：隔离世界的 window 与本世界的不是同一引用对象
  window.addEventListener('message', function (event) {
    if (event.origin && event.origin !== ORIGIN) return;
    const payload = event.data;
    if (!payload || payload.__jdsBridge !== 1 || payload.type !== 'request-snapshot') return;
    buffer.forEach(function (item) {
      window.postMessage({ __jdsBridge: 1, type: 'capture', url: item.url, template: item.template, data: item.data }, ORIGIN);
    });
  });

  // ---------- fetch 旁路观测 ----------
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      const isRequest = typeof Request !== 'undefined' && input instanceof Request;
      const url = typeof input === 'string' ? input : (isRequest ? input.url : (input && input.url) || '');
      const template = {
        url,
        method: (init && init.method) || (isRequest ? input.method : 'GET'),
        body: bodyToText(init && init.body),
        headers: headersToObject((init && init.headers) || (isRequest ? input.headers : null))
      };
      const result = origFetch.apply(this, arguments);
      try {
        if (isListUrl(url)) {
          result.then((res) => {
            if (!res) return;
            res.clone().text()
              .then((text) => postCapture(url, template, text))
              .catch(() => { /* 非文本/已消费响应忽略 */ });
          }).catch(() => { /* 请求失败忽略 */ });
        }
      } catch (e) { /* 不影响原请求返回 */ }
      return result;
    };
  }

  // ---------- XHR 旁路观测 ----------
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;

  XMLHttpRequest.prototype.open = function (method, url) {
    this._jdsMethod = method;
    this._jdsUrl = url;
    this._jdsHeaders = {};
    return origOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    try { this._jdsHeaders[name] = value; } catch (e) { /* 忽略 */ }
    return origSetHeader.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function (body) {
    if (isListUrl(this._jdsUrl)) {
      if (this._jdsHandler) this.removeEventListener('load', this._jdsHandler);
      const self = this;
      const template = {
        url: this._jdsUrl,
        method: this._jdsMethod || 'GET',
        body: bodyToText(body),
        headers: this._jdsHeaders || {}
      };
      const handler = function () {
        try {
          if (!self.responseText) return;
          postCapture(template.url, template, self.responseText);
        } catch (e) { /* 非文本响应忽略 */ }
      };
      this._jdsHandler = handler;
      this.addEventListener('load', handler);
    }
    return origSend.apply(this, arguments);
  };
})();
