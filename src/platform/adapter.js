// JD-Auction-Search/src/platform/adapter.js v1.6.28
// 平台适配层：运行环境识别、存储、样式注入、扩展桥接
// 油猴（@grant none）直接运行在页面上下文，可改写页面 fetch/XHR；
// 扩展 content script 在隔离世界，页面请求由 src/platform/bridge.js（MAIN world）回传。

(function (global) {
  'use strict';

  const JDSPlatform = global.JDSPlatform = global.JDSPlatform || {};

  // 环境识别：扩展 content script 有 chrome.runtime.id；油猴没有 chrome 扩展上下文
  JDSPlatform.kind = (function () {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) return 'extension';
    } catch (e) { /* 非扩展环境，忽略 */ }
    return 'userscript';
  })();

  // 存储：统一 localStorage（两环境通用、免 storage 权限、同步）
  // 隐私模式/被禁用/测试桩缺失时回退内存，保证历史功能降级但可用
  const memoryStore = {};
  JDSPlatform.storage = {
    get(key) {
      // 本次会话的内存值优先：localStorage 可读但不可写（配额/隐私模式）时，
      // 先读 localStorage 会拿到旧值，导致刚写入的历史在刷新前读不回来
      if (Object.prototype.hasOwnProperty.call(memoryStore, key)) return memoryStore[key];
      try {
        const v = window.localStorage.getItem(key);
        if (v != null) return v;
      } catch (e) { /* 回退内存 */ }
      return null;
    },
    set(key, value) {
      memoryStore[key] = value;
      try { window.localStorage.setItem(key, value); } catch (e) { /* 回退内存 */ }
    },
    remove(key) {
      delete memoryStore[key];
      try { window.localStorage.removeItem(key); } catch (e) { /* 忽略 */ }
    }
  };

  /**
   * 注入内联样式表（替代 chrome.runtime.getURL + <link>，油猴/扩展通用）
   * @param {string} id - style 元素 id（幂等键）
   * @param {string} cssText - CSS 文本
   */
  JDSPlatform.injectCss = function injectCss(id, cssText) {
    if (!cssText || !document) return;
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = cssText;
    (document.head || document.documentElement).appendChild(style);
  };

  /**
   * 监听 MAIN world 桥接消息（仅扩展环境需要）
   * 桥接脚本回传 { __jdsBridge: 1, type: 'capture', url, template, data }
   * @param {Function} handler - 收到捕获数据后的处理函数
   */
  // 桥接令牌：content 生成并写入 DOM 属性，桥接回传消息时携带。
  // 跨世界无法比较 event.source，令牌用于拒绝同页脚本的盲目伪造。
  const BRIDGE_TOKEN_ATTR = 'data-jds-bridge-token';
  function makeBridgeToken() {
    try {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const buf = new Uint32Array(2);
        crypto.getRandomValues(buf);
        return buf[0].toString(36) + buf[1].toString(36);
      }
    } catch (e) { /* 回退 */ }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function ensureBridgeToken() {
    if (!JDSPlatform._bridgeToken) JDSPlatform._bridgeToken = makeBridgeToken();
    try { document.documentElement.setAttribute(BRIDGE_TOKEN_ATTR, JDSPlatform._bridgeToken); } catch (e) { /* DOM 不可用时降级 */ }
    return JDSPlatform._bridgeToken;
  }

  JDSPlatform.onBridgeMessage = function onBridgeMessage(handler) {
    if (typeof handler !== 'function') return function noop() {};
    const token = ensureBridgeToken();
    const listener = (event) => {
      // 严格同源：空 origin（sandbox / 非标准来源）一律拒绝
      if (!event || event.origin !== location.origin) return;
      const payload = event.data;
      if (!payload || payload.__jdsBridge !== 1 || payload.type !== 'capture') return;
      // 必须携带当前令牌，拒绝同页脚本伪造的 capture
      if (payload.token !== token) return;
      try { handler(payload); } catch (e) { /* 桥接异常不影响页面 */ }
    };
    window.addEventListener('message', listener);
    // 返回解绑函数：destroy 后可重新 init，避免监听器累加
    return function off() { window.removeEventListener('message', listener); };
  };

  /**
   * 请求桥接补发最近的捕获（仅扩展使用）
   * 桥接脚本与 content script 同在 document_start，执行先后无保证：
   * content 挂上监听后调本方法，桥接会把挂监听之前缓存的捕获补发一遍，避免漏掉首屏列表请求。
   */
  JDSPlatform.requestBridgeSnapshot = function requestBridgeSnapshot() {
    if (JDSPlatform.kind !== 'extension') return;
    try {
      window.postMessage({ __jdsBridge: 1, type: 'request-snapshot', token: ensureBridgeToken() }, location.origin);
    } catch (e) { /* 桥接未安装时静默忽略 */ }
  };
})(window.__JDS__ || (window.__JDS__ = {}));
