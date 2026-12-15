// JD-Auction-Search/src/content/enhancer.js v1.6.28
// 主增强器：状态、初始化、生命周期与页面类型判断

(function (global) {
  'use strict';

  global.JDSContent = global.JDSContent || {};

  /**
   * 埋点接线（content/instrument.js）；未加载时返回 null，调用方据此跳过
   * @returns {Object|null}
   */
  function instrument() {
    return global.JDSContent && global.JDSContent.Instrument ? global.JDSContent.Instrument : null;
  }

  const AuctionSearchEnhancer = {
    state: {
      products: [],
      filteredProducts: [],
      keyword: '',
      isLoading: false,
      searchMode: false
    },

    /**
     * 接口挂钩（可在 DOM 就绪前调用，油猴 document-start 下越早越好）
     * 与 init 分离：挂钩只依赖 api 层，UI/观察器依赖 DOM
     */
    hook() {
      if (this._hooked) return;
      // 依赖 _handleApiResponse（由 content/search.js 注入），缺失时跳过，
      // 避免初始化 UI 时捕获到响应却无处理函数而崩溃
      if (typeof this._handleApiResponse !== 'function') return;
      this._hooked = true;
      global.JDSApi.interceptApi(this.state, (data) => this._handleApiResponse(data));
    },

    /**
     * 是否允许注入：仅夺宝岛/拍拍列表相关页面。
     * 普通京东搜索结果页（search.jd.com）及站点内 /search 路径不注入，
     * 避免脚本工具栏/覆盖层出现在非目标页面（旧版宽匹配安装也受此守卫保护）。
     * @private
     * @returns {boolean}
     */
    _isSupportedPage() {
      const loc = (typeof document !== 'undefined' && document.location) || {};
      const host = String(loc.hostname || '').toLowerCase();
      if (host !== '1paipai.jd.com') return false;
      const path = String(loc.pathname || '').toLowerCase();
      return !/^\/search(?:[./]|$)/.test(path);
    },

    /**
     * 初始化应用
     */
    init() {
      // 页面类型守卫：普通京东搜索页不注入 UI / 拦截器
      if (!this._isSupportedPage()) {
        const insSkip = instrument();
        if (insSkip) insSkip.initFail('other', 'INJ005');
        return;
      }
      // 幂等守卫：SPA 局部刷新或重复调用时避免重复挂载 UI / 重复包裹 fetch（否则拦截会嵌套两次）
      if (this._inited) return;
      // 依赖方法（由 content/search.js、content/deep-search.js 在加载时注入）运行时判空：
      // 若脚本因加载顺序错误/加载失败而缺失，直接挂载 UI/拦截器会在用户交互时崩溃。
      // 缺失时告警并安全退出，不注入，避免白屏/静默失效。
      if (typeof this._applyFilterAndUpdate !== 'function' ||
          typeof this._handleApiResponse !== 'function' ||
          typeof this._autoLoadProducts !== 'function') {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[JD-Auction-Search] 模块注入缺失，跳过初始化（检查 manifest 脚本加载顺序）');
        }
        const insFail = instrument(); if (insFail) insFail.initFail('list', 'INJ004');
        return;
      }
      this._inited = true;
      const insOk = instrument();
      if (insOk) insOk.initOk(this._isDetailPage() ? 'detail' : 'list');

      // 重置加载标志（destroy 后将 _inited 置 false，重新 init 时需复位，
      // 否则旧 _allLoaded=true 会阻止重新聚合分页数据）；已有 products 保留复用。
      // _allLoaded 标记「已成功全量聚合」（成功才置位）；_loadRetries 限制全量重放重试次数
      // （最多 3 次，防止模板永久缺失时无限重放）；_loadPromise 为进行中的加载单飞 Promise。
      this.state._allLoaded = false;
      this.state._loadingAll = false;
      this.state.isLoading = false;
      this._loadPromise = null;
      this._loadRetries = 0;
      this._detailRetry = false;
      this._resumeTimer = null;
      this._resumeRunning = false;
      this._resumeStopped = false;
      this._resumeFromPage = 1;
      this._resumeFailures = 0;

      // 注入 Toast 样式（内联，两环境通用；幂等）
      global.JDSUtils.injectToastStyles();

      // 渲染UI
      global.JDSUI.renderSearchUI(this.state, {
        onInput: () => this._applyFilterAndUpdate(),
        onSearch: () => this._applyFilterAndUpdate(),
        onClear: () => this._applyFilterAndUpdate()
      });

      // 接口挂钩（幂等；content.js 已在 document-start 调过一次）
      this.hook();

      // 观察DOM变化
      global.JDSDom.observeDOM(this.state, () => {
        // 搜索态：原生列表被结果面板遮挡，但京东仍会异步渲染卡片。
        // 接口长时间无数据时，持续用 DOM 兜底补齐，避免「接口挂了 → 面板永远空」；
        // 已有数据时不重复提取，防止每 150ms 全量扫描列表。
        if (this.state.searchMode) {
          if (this.state.products.length === 0 && !this._isDetailPage()) {
            const domProducts = global.JDSDom.extractProductsFromDOM();
            if (domProducts.length) {
              this.state.products = global.JDSUtils.deduplicateProducts(domProducts);
              this.state._apiFailed = false;
              if (typeof this._scheduleFilterUpdate === 'function') this._scheduleFilterUpdate(0);
            }
          }
          return;
        }
        // 原生列表变化（DOM 提取价格缓存基于页面结构）需失效缓存，下次渲染重新构建
        global.JDSDom._priceTextCache = null;
        global.JDSDom.updateProductDisplay(this.state);
      });

      // 标记全局加载中：加载完成前进入搜索态展示骨架屏（见 _autoLoadProducts）
      this.state.isLoading = true;

      // 首屏预热：仅有真实请求模板时才做后台聚合，否则空跑一遍 120 页预算纯属浪费，
      // 等首次搜索时由 _applyFilterAndUpdate 按需触发（用户不搜索就不发重放请求）
      this._autoLoadTimer = setTimeout(() => {
        if (!global.JDSApi._requestTemplate) {
          this.state.isLoading = false;
          return;
        }
        this._loadSingle();
      }, 2000);
    },

    /**
     * 全量聚合单飞入口：预热、首搜、详情页重试共用同一个在途 Promise。
     * 旧实现三处各自调用 _autoLoadProducts()，会在「预热未完成时用户已搜索」等时序下并行跑两条
     * 120 页重放链路，导致请求预算互相挤占、isLoading 反复复位、结果面板抖动。
     * @private
     * @returns {Promise<void>} 本次聚合结束（失败已吞掉，不向调用方抛错）
     */
    _loadSingle() {
      if (this._loadPromise) return this._loadPromise;
      const run = this._autoLoadProducts()
        .catch(() => {})
        .then(() => {
          if (this._loadPromise === run) this._loadPromise = null;
        });
      this._loadPromise = run;
      return run;
    },

    /**
     * 是否处于商品详情页（/auction-detail）
     * 详情页搜索须基于全局聚合数据，禁止回退“当前页 DOM”搜索
     * @private
     * @returns {boolean}
     */
    _isDetailPage() {
      return /auction-detail/i.test(location.pathname) || /auction-detail/i.test(location.href);
    },

    /**
     * 销毁应用
     */
    destroy() {
      this._inited = false;
      this._hooked = false;
      if (this._autoLoadTimer) { clearTimeout(this._autoLoadTimer); this._autoLoadTimer = null; }
      if (this._filterTimer) { clearTimeout(this._filterTimer); this._filterTimer = null; }
      if (this._detailRetryTimer) { clearTimeout(this._detailRetryTimer); this._detailRetryTimer = null; }
      if (this._resumeTimer) { clearTimeout(this._resumeTimer); this._resumeTimer = null; }
      this._loadPromise = null;
      this._resumeTimer = null;
      this._resumeRunning = false;
      this._resumeFromPage = 1;
      this._resumeFailures = 0;
      global.JDSDom.stopObservation();
      global.JDSUI.destroy();
      // 先取消在途聚合代际，再还原原生 API：避免销毁后继续发出分页请求
      global.JDSApi.cancelRun();
      global.JDSApi.restoreApi();
    }
  };

  global.JDSContent.AuctionSearchEnhancer = AuctionSearchEnhancer;
})(window.__JDS__ || (window.__JDS__ = {}));
