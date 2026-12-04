// JD-Auction-Search/src/api/fetch-capture.js v1.6.22
// fetch 请求模板采集：兼容字符串 URL 与 Request 对象，异步补齐 body 后再用于分页重放
// 拦截器调用点见 ./interceptor.js；扩展主世界对应实现见 ../platform/bridge.js

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  /** URLSearchParams / FormData / 普通字符串 → 可重放的 body 文本 */
  function bodyToText(body) {
    if (body == null) return null;
    if (typeof body === 'string') return body;
    try {
      if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return body.toString();
      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        const parts = [];
        body.forEach((v, k) => { if (typeof v === 'string') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); });
        return parts.join('&');
      }
    } catch (e) { /* 不可序列化的 body（Blob/Stream）忽略 */ }
    return null;
  }

  /** Headers / 普通对象 → 可克隆的普通对象 */
  function headersToObject(headers) {
    const out = {};
    if (!headers) return out;
    try {
      if (typeof headers.forEach === 'function') {
        headers.forEach((v, k) => { if (typeof v === 'string') out[k] = v; });
      } else if (typeof headers === 'object') {
        Object.keys(headers).forEach((k) => { if (typeof headers[k] === 'string') out[k] = headers[k]; });
      }
    } catch (e) { /* 无法读取的 headers 忽略 */ }
    return out;
  }

  /**
   * 从 fetch(input, init) 构造请求模板
   * @param {*} input - fetch 第一个参数（字符串 / Request / 带 url 的对象）
   * @param {Object} [options] - fetch 第二个参数
   * @returns {{template:Object, bodyPromise:Promise<string>|null}} Request 自带 body 时异步读取
   */
  global.JDSApi._fetchTemplate = function _fetchTemplate(input, options) {
    const isRequest = typeof Request !== 'undefined' && input instanceof Request;
    const rawUrl = typeof input === 'string'
      ? input
      : (isRequest ? input.url : ((input && input.url) ? input.url : String(input || '')));
    let url = rawUrl;
    try { url = new URL(rawUrl, global.location.href).href; } catch (e) { /* 非法 URL 保留原值 */ }
    const init = options || {};
    let body = bodyToText(init.body);
    let bodyPromise = null;
    // Request 对象的 body 不在 init 中：clone 后异步读取，避免同步读流阻断原请求；
    // body 里的 page/pageSize 是分页重放的关键，丢了就只能拿到首页
    if (body == null && isRequest && input.body) {
      try { bodyPromise = input.clone().text(); } catch (e) { bodyPromise = null; }
    }
    return {
      template: {
        url,
        method: init.method || (isRequest ? input.method : 'GET'),
        body,
        headers: headersToObject(init.headers || (isRequest ? input.headers : null))
      },
      bodyPromise
    };
  };
})(window.__JDS__ || (window.__JDS__ = {}));
