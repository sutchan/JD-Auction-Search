// JD-Auction-Search/src/api/interceptor.js v1.6.27
// API 拦截器：包裹 fetch / XHR 捕获页面真实列表请求与响应
// 模板打分与首页缓存见 ./template.js，分页重放见 ./paginator.js

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  /**
   * 初始化API拦截器
   * @param {Object} state - 应用状态
   * @param {Function} handleResponse - 处理API响应的回调
   */
  global.JDSApi.interceptApi = function interceptApi(state, handleResponse) {
    // 幂等：已注入过则不重复包裹 fetch/XHR，避免 SPA 重渲染导致拦截逻辑嵌套执行两次
    if (this._intercepted) return;
    this._intercepted = true;

    // 扩展 content script 运行在 isolated world，改写本世界的 window.fetch
    // 看不到页面自身发出的列表请求；改由 MAIN world 桥接脚本（src/platform/bridge.js）
    // 通过 postMessage 回传模板与响应，这里只负责接收。
    const platform = global.JDSPlatform;
    if (platform && platform.kind === 'extension' && typeof platform.onBridgeMessage === 'function') {
      this._bridgeOff = platform.onBridgeMessage((payload) => {
        this._handleBridgeCapture(payload, handleResponse);
      });
      // 补发：桥接与 content 同处 document_start，先后无保证；主动索取一次可拿到
      // content 挂监听之前就已捕获的首屏列表请求，避免「模板为空」的旧问题重现
      if (typeof platform.requestBridgeSnapshot === 'function') platform.requestBridgeSnapshot();
      return;
    }

    this._interceptFetch(state, handleResponse);
    this._interceptXHR(state, handleResponse);
  };

  /**
   * 处理 MAIN world 桥接回传的捕获数据（扩展专用）
   * 桥接脚本已按「像列表接口」粗筛，这里再做一次评分与商品提取校验
   * @private
   * @param {Object} payload - { url, template, data }
   * @param {Function} handleResponse - 响应回调
   */
  global.JDSApi._handleBridgeCapture = function _handleBridgeCapture(payload, handleResponse) {
    if (!payload || typeof payload.url !== 'string') return;
    const url = payload.url;
    if (!this._isAuctionUrl(url)) return;
    // 结构白名单：模板必须是对象、商品数据必须是对象，拒绝畸形/超大注入
    if (payload.template != null && typeof payload.template !== 'object') return;
    if (!payload.data || typeof payload.data !== 'object') return;
    this._captureRequestTemplate(url, payload.template);
    // 非列表响应不当作商品数据解析，避免把推荐/广告接口误判成列表
    if (!this._isListResponse(url)) return;
    this._captureFirstPage(url, payload.data);
    if (typeof handleResponse === 'function') handleResponse(payload.data, url);
  };

  /**
   * 安全读取 XHR 响应体：responseType='json' 时读 responseText 会抛 InvalidStateError，
   * 统一在此归一为对象，避免整个响应被 catch 吞掉导致漏捕。
   * @private
   * @param {XMLHttpRequest} xhr - 已完成的 XHR 实例
   * @returns {Object|null}
   */
  global.JDSApi._readXhrPayload = function _readXhrPayload(xhr) {
    if (!xhr) return null;
    try {
      if (xhr.responseType === 'json') return xhr.response || null;
      if (xhr.responseType && xhr.responseType !== 'text') return null;
      const text = xhr.responseText;
      return text ? JSON.parse(text) : null;
    } catch (e) {
      return null;
    }
  };

  /**
   * 还原原生 fetch / XHR，解除扩展注入（destroy 时调用，避免 content script 卸载/重渲染后
   * 仍残留被包裹的全局方法，造成重复捕获或与其他扩展冲突）
   */
  global.JDSApi.restoreApi = function restoreApi() {
    if (this._bridgeOff) { this._bridgeOff(); this._bridgeOff = null; }
    if (this._origFetch) window.fetch = this._origFetch;
    if (this._origXHROpen) XMLHttpRequest.prototype.open = this._origXHROpen;
    if (this._origXHRSend) XMLHttpRequest.prototype.send = this._origXHRSend;
    if (this._origXHRSetHeader) XMLHttpRequest.prototype.setRequestHeader = this._origXHRSetHeader;
    this._origFetch = this._origXHROpen = this._origXHRSend = this._origXHRSetHeader = null;
    this._intercepted = false;
  };

  /**
   * 拦截fetch请求
   * @private
   * @param {Object} state - 应用状态
   * @param {Function} handleResponse - 响应回调
   */
  global.JDSApi._interceptFetch = function _interceptFetch(state, handleResponse) {
    this._origFetch = window.fetch;
    const origFetch = this._origFetch;
    const self = this;

    window.fetch = async function(...args) {
      // Request 对象 / 字符串 URL 统一在这里还原模板；Request 自带 body 异步补齐后再捕获，
      // 与扩展桥接路径（bridge.js）保持一致，避免油猴产物丢分页参数
      const captured = self._fetchTemplate(args[0], args[1]);
      const urlStr = captured.template.url;
      const res = await origFetch.apply(this, args);

      if (self._isAuctionUrl(urlStr)) {
        const capture = (data) => {
          const finish = () => {
            self._captureRequestTemplate(urlStr, captured.template);
            if (data == null) return;
            self._captureFirstPage(urlStr, data);
            handleResponse(data, urlStr);
          };
          if (captured.bodyPromise) {
            captured.bodyPromise
              .then((body) => { if (captured.template.body == null) captured.template.body = body; finish(); })
              .catch(finish);
          } else {
            finish();
          }
        };
        // 仅对「像列表接口」的响应做商品提取，避免非列表接口被误当商品响应解析
        if (self._isListResponse(urlStr)) {
          // clone 后异步解析，绝不阻断原响应返回给页面
          res.clone().json()
            .then(capture)
            .catch(err => {
              // 解析失败不应阻断响应返回；仅记录便于排查接口形态变化
              if (global.JDSUtils && global.JDSUtils.log) {
                global.JDSUtils.log('fetch json 解析失败: ' + urlStr, err);
              }
            });
        } else {
          capture(null);
        }
      }

      return res;
    };
  };

  /**
   * 拦截XMLHttpRequest请求
   * @private
   * @param {Object} state - 应用状态
   * @param {Function} handleResponse - 响应回调
   */
  global.JDSApi._interceptXHR = function _interceptXHR(state, handleResponse) {
    this._origXHROpen = XMLHttpRequest.prototype.open;
    this._origXHRSend = XMLHttpRequest.prototype.send;
    this._origXHRSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    const origXHROpen = this._origXHROpen;
    const origXHRSend = this._origXHRSend;
    const origXHRSetHeader = this._origXHRSetHeader;
    const self = this;

    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
      this._jdsMethod = method;
      this._jdsUrl = url;
      this._jdsHeaders = {};
      return origXHROpen.apply(this, [method, url, ...rest]);
    };

    XMLHttpRequest.prototype.setRequestHeader = function(name, value) {
      this._jdsHeaders = this._jdsHeaders || {};
      this._jdsHeaders[name] = value;
      return origXHRSetHeader.apply(this, [name, value]);
    };

    XMLHttpRequest.prototype.send = function(...args) {
      const body = args.length ? args[0] : null;
      // 先移除上次绑定的 load 监听，再绑定新的：同一 XHR 对象若被复用重复 send（重试场景），
      // 避免监听器累加导致 handleResponse 被重复触发（模板/首页被重复捕获、重复解析）。
      if (this._jdsLoadHandler) {
        this.removeEventListener('load', this._jdsLoadHandler);
      }
      const handler = function() {
        // 先做 URL 过滤再解析 JSON，避免对无关响应做无谓的 JSON.parse（性能）
        if (!self._isAuctionUrl(self._jdsUrl) || !self._isListResponse(self._jdsUrl)) return;
        try {
          // responseType='json' 时读取 responseText 会抛 InvalidStateError；统一走安全读取
          const data = self._readXhrPayload(this);
          if (!data) return;
          self._captureRequestTemplate(self._jdsUrl, {
            method: self._jdsMethod,
            body,
            headers: self._jdsHeaders
          });
          self._captureFirstPage(self._jdsUrl, data);
          handleResponse(data, self._jdsUrl);
        } catch (e) {
          // 非 JSON 响应属正常情况，静默忽略
        }
      };
      this._jdsLoadHandler = handler;
      this.addEventListener('load', handler);
      return origXHRSend.apply(this, args);
    };
  };
})(window.__JDS__ || (window.__JDS__ = {}));
