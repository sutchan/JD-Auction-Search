// JD-Auction-Search/src/platform/bridge.js v1.6.27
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

  // 绝对化 URL（桥接捕获到的地址可能是相对路径，如 /auction/list?page=2）
  function toAbsUrl(url) {
    try {
      return new URL(url, location.href).href;
    } catch (e) {
      return String(url || '');
    }
  }

  // 严格按解析后的 hostname 判断京东域，避免「路径/查询串里出现 .jd.com」的伪地址通过
  function isJdHost(url) {
    let parsed;
    try {
      parsed = new URL(url, location.href);
    } catch (e) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return host === 'jd.com' || host.endsWith('.jd.com');
  }

  // 与 content 侧 template.js 的 _listScore 对齐的粗筛：只要「像列表接口」
  // 才跨 world 传数据，避免整页请求都做结构化克隆
  function isListUrl(url) {
    if (!url || typeof url !== 'string') return false;
    if (!isJdHost(url)) return false;
    const lower = toAbsUrl(url).toLowerCase();
    return lower.indexOf('functionid=paipai.auction.list') >= 0 ||
      lower.indexOf('auction-list') >= 0 ||
      lower.indexOf('auctionlist') >= 0 ||
      /\/list(\?|$)/.test(lower) ||
      // 与 content 侧 _listScore 的「auction && list」判定对齐：
      // 形如 /auction/getList 的真实列表接口此前在 MAIN world 被丢弃，扩展召回低于油猴
      (lower.indexOf('auction') >= 0 && lower.indexOf('list') >= 0);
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

  // 与 content script 共享的一次性令牌：content 挂监听时写入 DOM 属性，桥接回传时带上。
  // 无法比较 event.source（跨世界 window 引用不同），令牌用于拒绝同页脚本的盲目伪造。
  function bridgeToken() {
    try {
      return document.documentElement.getAttribute('data-jds-bridge-token') || null;
    } catch (e) {
      return null;
    }
  }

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
    window.postMessage({ __jdsBridge: 1, type: 'capture', token: bridgeToken(), url, template, data }, ORIGIN);
  }

  // content 侧就绪后请求补发（补上它挂监听之前漏掉的捕获）
  // 同样不比较 event.source：隔离世界的 window 与本世界的不是同一引用对象
  window.addEventListener('message', function (event) {
    if (!event || event.origin !== ORIGIN) return;
    const payload = event.data;
    if (!payload || payload.__jdsBridge !== 1 || payload.type !== 'request-snapshot') return;
    // 已发布令牌时要求快照请求携带同一令牌；令牌未发布（content 尚未就绪）时保留补发能力
    const token = bridgeToken();
    if (token && payload.token !== token) return;
    buffer.forEach(function (item) {
      window.postMessage({ __jdsBridge: 1, type: 'capture', token, url: item.url, template: item.template, data: item.data }, ORIGIN);
    });
  });

  // ---------- fetch 旁路观测 ----------
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      const isRequest = typeof Request !== 'undefined' && input instanceof Request;
      const rawUrl = typeof input === 'string' ? input : (isRequest ? input.url : (input && input.url) || '');
      // 统一绝对化：相对路径无法被后续重放（模板里必须是可直接请求的完整地址）
      const url = toAbsUrl(rawUrl);
      // Request 对象自带 body 时 init 里没有 body：异步 clone 读取，避免模板丢 body
      // （body 里的 page/pageSize 是分页重放的关键，丢了就只能拿到首页 → 结果不全）
      let bodyPromise = null;
      if (isRequest && !(init && init.body) && input.body) {
        try { bodyPromise = input.clone().text(); } catch (e) { bodyPromise = null; }
      }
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
              .then((text) => {
                // 响应到手时 request body 通常已读完：补齐后再回传，保证模板可重放
                if (template.body == null && bodyPromise) {
                  bodyPromise.then((b) => { template.body = b; postCapture(url, template, text); })
                    .catch(() => postCapture(url, template, text));
                } else {
                  postCapture(url, template, text);
                }
              })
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
      // 同一 XHR 实例复用会重复 send：先移除上次的监听，避免叠加回调
      if (this._jdsHandler) this.removeEventListener('load', this._jdsHandler);
      const self = this;
      const template = {
        url: toAbsUrl(this._jdsUrl),
        method: this._jdsMethod || 'GET',
        body: bodyToText(body),
        headers: this._jdsHeaders || {}
      };
      const handler = function () {
        try {
          // responseType='json' 时读取 responseText 会抛 InvalidStateError，序列化 response 兜底
          const text = self.responseType === 'json'
            ? (self.response ? JSON.stringify(self.response) : null)
            : self.responseText;
          if (!text) return;
          postCapture(template.url, template, text);
        } catch (e) { /* 非文本响应忽略 */ }
      };
      this._jdsHandler = handler;
      // {once:true}：响应结束后自动摘除，长期驻留页面不会累积监听器
      this.addEventListener('load', handler, { once: true });
    }
    return origSend.apply(this, arguments);
  };
})();
