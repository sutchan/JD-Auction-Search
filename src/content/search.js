// JD-Auction-Search/src/content/search.js v1.6.28
// 搜索编排：API 响应处理、过滤与跨页自动加载

(function (global) {
  'use strict';

  global.JDSContent = global.JDSContent || {};
  // 判空：enhancer.js 未加载时 global.JDSContent.AuctionSearchEnhancer 为 undefined，
  // 直接挂载方法会抛 TypeError；判空后本模块保持无害（后续 init 时由 content.js 兜底告警）
  const enhancer = global.JDSContent.AuctionSearchEnhancer;
  if (!enhancer) return;

  /**
   * 处理API响应
   * @private
   */
  enhancer._handleApiResponse = function (data) {
    const products = global.JDSUtils.extractProductsFromResponse(data);

    if (products.length > 0) {
      // 拦截器增量捕获到数据：清除先前的「加载失败」标记，恢复正常展示
      this.state._apiFailed = false;
      // 真实接口已返回商品：复位「全量重放失败次数」。旧实现把计数当全局状态累计，
      // 首屏模板晚到导致前 3 次空跑后，计数永久停在 3，后续即使模板就绪也再不会重放，
      // 搜索结果永远只有当前页（毒化）。
      this._loadRetries = 0;
      this.state.products = global.JDSUtils.deduplicateProducts([
        ...this.state.products,
        ...products
      ]);
      // 仅在搜索态（结果面板接管）时才即时刷新；浏览态由原生列表展示，避免每帧冗余重渲染
      if (this.state.searchMode) this._applyFilterAndUpdate();
    }
  };

  /**
   * 应用过滤器并更新
   * @private
   */
  enhancer._applyFilterAndUpdate = function () {
    // 手动/最终刷新优先：取消可能排队的增量刷新，避免同一状态渲染两次
    if (this._filterTimer) { clearTimeout(this._filterTimer); this._filterTimer = null; }
    // 兜底：搜索时若尚无商品数据，先尝试从当前 DOM 提取，确保有结果可搜
    // 商品详情页（/auction-detail）不做当前页 DOM 兜底，避免“只搜当前页”，
    // 详情页搜索统一基于全局聚合数据 state.products，保持与列表页一致的全局搜索
    if (this.state.products.length === 0 && !this._isDetailPage()) {
      const domProducts = global.JDSDom.extractProductsFromDOM();
      if (domProducts.length) {
        this.state.products = global.JDSUtils.deduplicateProducts(domProducts);
        // DOM 兜底成功拿到数据：清除先前的「加载失败」标记，恢复正常展示
        this.state._apiFailed = false;
      }
    }

    this._applyFilter();
    const filtered = this.state.filteredProducts;

    // 实时刷新工具栏匹配计数（浏览态归零）
    global.JDSUI.updateResultCount(filtered.length);

    // 是否处于筛选态（有非空关键词即进入搜索模式；纯空白视为未搜索）
    const hasFilter = String(this.state.keyword || '').trim().length > 0;

    if (hasFilter) {
      // 跨页搜索模式：基于聚合全部分页数据渲染结果面板
      // 注意：不再把原生列表 display:none（旧实现）。京东为虚拟列表/懒加载，
      // 整个列表容器被 display:none 期间会卸载卡片，恢复 display 后京东也常不自动重绘，
      // 导致「清除搜索后原生列表空白、商品不恢复」。改为仅用结果面板（fixed 白底覆盖层）
      // 遮挡原生列表，原生列表始终存活、京东持续维护，清除搜索后面板隐藏即天然恢复。
      this.state.searchMode = true;
      // 用户重新进入搜索态：解除「清空搜索时的后台续搜停止」标记，允许继续聚合后续页面
      this._resumeStopped = false;

      // 先立即用「当前已聚合的商品」渲染结果（首屏数据即可搜），
      // 避免卡在骨架屏等待全量分页加载完成才显示，导致接口慢/失败时结果长期不显示。
      // 全量加载完成后会重新进入本函数刷新为完整命中结果。
      if (this.state.products.length > 0) {
        global.JDSUI.showResults(filtered, this.state.keyword);
        // 只有真实处于加载中且未全量完成才显示提示；失败/停止后自动隐藏
        this._syncLoadingHint();
      } else {
        // 无商品数据可渲染：若此前接口已彻底失败（重试耗尽且无任何数据），
        // 展示失败空态而非一直挂骨架屏；否则展示骨架屏等待后续接口恢复。
        if (this.state._apiFailed) {
          global.JDSUI.showEmptyState();
        } else {
          global.JDSUI.showLoading();
        }
      }

      // 后台继续全量加载（单飞，避免多次搜索并发重入）：
      // 完成后会重新进入本函数渲染，避免搜索只命中已加载的首页数据而漏掉后续页。
      // 仅在「尚未成功全量聚合」( !_allLoaded ) 且「无进行中加载」时触发；
      // 不依赖「成败都置位」的标志，否则首次全量加载失败（模板未就绪/接口慢）后
      // 后续捕获到模板或首页数据也不会重试 → 只渲染残缺的 state.products → 结果不全。
      // _loadRetries 限制真实重放次数上限（最多 3 次），防止模板永久缺失时无限重放；
      // 计数只在「连续无任何新增数据」时累加（见 deep-search.js finally），一旦接口返回商品即清零。
      // 统一走 _loadSingle：与首屏预热、详情页重试共享同一个在途 Promise，避免并行跑多条重放链路。
      if (!this.state._allLoaded && !this._loadPromise && (this._loadRetries || 0) < 3) {
        this._loadSingle();
      }
    } else {
      // 浏览模式：退出搜索态、隐藏结果面板。
      // 原生列表始终存活（搜索态仅被结果面板覆盖层遮挡，从未 display:none），
      // 隐藏面板后即天然恢复显示，无需额外 showNativeProducts，彻底规避
      // 「清除搜索后原生列表空白/不恢复」的虚拟列表卸载问题。
      // 仅「从搜索态退出」才算清空搜索：浏览态自身的刷新（预热/后台续搜进度）不能停掉续搜链
      const wasSearching = this.state.searchMode === true;
      this.state.searchMode = false;
      global.JDSUI.hideResults();
      if (wasSearching && typeof this._cancelBackgroundResume === 'function') this._cancelBackgroundResume();
      // 退出搜索态：清空一次性状态，下次搜索可重新走详情页延时重试
      this._detailRetry = false;
    }
  };

  /**
   * 同步「继续加载」提示：仅在真实加载中且尚未全量完成时显示
   * 加载失败/重试耗尽后 state.isLoading 会置 false，提示随之隐藏，避免固定展示
   * @private
   */
  enhancer._syncLoadingHint = function () {
    // 无已聚合结果时由骨架屏表达加载中，不显示「已聚合 0 条」提示
    const active = !!this.state.isLoading && !this.state._allLoaded &&
      this.state.products.length > 0;
    global.JDSUI.setLoadingHint(active, this.state.products.length);
  };

  /**
   * 合并高频增量刷新（后台每翻一页都会产生新商品）
   * 直接把每页都 _applyFilterAndUpdate 会在几十页时反复重建结果网格，
   * 这里用尾随节流把连续翻页合并成一次渲染；最终状态由调用方显式刷新兜底
   * @private
   * @param {number} [ms] - 合并窗口（默认 180ms）
   */
  enhancer._scheduleFilterUpdate = function (ms) {
    const wait = typeof ms === 'number' ? ms : 180;
    if (this._filterTimer) return;
    this._filterTimer = setTimeout(() => {
      this._filterTimer = null;
      this._applyFilterAndUpdate();
    }, wait);
  };

  /**
   * 记录一轮全量聚合的结果，维护「连续失败」计数。
   * 有新数据即清零，只有连续 3 轮颗粒无收才判定接口失败；
   * 避免旧实现「无条件自增 + 全局共享」把后续可用链路一起毒化。
   * @private
   * @param {number} baselineCount - 本轮开始前的商品数
   */
  enhancer._noteLoadOutcome = function (baselineCount) {
    if (this.state.products.length > baselineCount) this._loadRetries = 0;
    else this._loadRetries = (this._loadRetries || 0) + 1;
  };

  /**
   * 过滤商品
   * @private
   */
  enhancer._applyFilter = function () {
    let filtered = [...this.state.products];

    if (this.state.keyword) {
      const kw = String(this.state.keyword).trim().toLowerCase();
      if (!kw) {
        // 纯空白关键词视为无筛选，仍需写回结果，避免沿用上一次的关键词过滤结果
        this.state.filteredProducts = filtered;
        return;
      }
      filtered = filtered.filter(p => {
        const name = global.JDSUtils.getProductName(p).toLowerCase();
        const id = String(global.JDSUtils.getProductId(p) || '');
        // 扩展匹配字段：名称/ID/分类名/店铺名/副标题/品牌/关键词标签，提升搜索召回
        // （旧实现只匹配前 5 个字段，品牌、SKU 名、标签里的关键词会被判为不命中 → 看着像「结果不全」）
        const category = String(p.categoryName || p.catName || p.category || '').toLowerCase();
        const shop = String(p.shopName || p.storeName || p.shop || '').toLowerCase();
        const subTitle = String(p.subTitle || p.skuName || p.skuTitle || '').toLowerCase();
        const brand = String(p.brandName || p.brand || p.brandTitle || '').toLowerCase();
        const tags = Array.isArray(p.tags) ? p.tags.join(' ') : String(p.tags || p.keywords || p.labels || '');
        return name.includes(kw) || id.includes(kw) ||
          category.includes(kw) || shop.includes(kw) || subTitle.includes(kw) ||
          brand.includes(kw) || tags.toLowerCase().includes(kw);
      });
    }

    this.state.filteredProducts = filtered;
  };

  // 深度后台搜索（合并/自动加载/边搜边显）见 ./deep-search.js
})(window.__JDS__ || (window.__JDS__ = {}));
