// JD-Auction-Search/src/platform/adapter.js v1.6.23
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
  JDSPlatform.onBridgeMessage = function onBridgeMessage(handler) {
    if (typeof handler !== 'function') return function noop() {};
    const listener = (event) => {
      // 只校验 origin 与协议标记，不比较 event.source：
      // content script 在隔离世界，event.source（页面 window 代理）与本世界的 window
      // 不是同一对象引用，比较会恒不等导致桥接消息全部被丢弃；载荷本身还会被
      // interceptor 按京东域名 + 列表响应结构二次校验，伪造消息无法污染聚合结果。
      if (event.origin && event.origin !== location.origin) return;
      const payload = event.data;
      if (!payload || payload.__jdsBridge !== 1 || payload.type !== 'capture') return;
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
      window.postMessage({ __jdsBridge: 1, type: 'request-snapshot' }, location.origin);
    } catch (e) { /* 桥接未安装时静默忽略 */ }
  };
})(window.__JDS__ || (window.__JDS__ = {}));
