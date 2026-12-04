// JD-Auction-Search/src/ui/results/host.js v1.6.22
// 结果面板宿主：覆盖层外壳、面板定位、显隐前置与网格容器
// 面板样式见 ./styles.js，商品渲染见 ../products.js，骨架屏见 ../skeleton.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  // 结果面板宿主（真实 DOM，非 Shadow）的覆盖层外壳样式（与组件样式同在 results/styles.js 组合注入）
  global.JDSUI._resultsHostCss = `
    #jds-results-host {
      position: fixed; left: 0; right: 0; top: 0; bottom: 0;
      z-index: 999990;
      /* 透明覆盖层不拦截指针事件：否则搜索激活时会盖住嵌入态工具栏（页面级 z-index 低于本层），
         导致清空/搜索按钮点击失效；清空后宿主仍在 DOM 中，亦会持续拦截整页点击 */
      pointer-events: none;
    }
    #jds-results-host .jds-results-panel {
      position: absolute; inset: 0; overflow-y: auto;
      background: #f4f4f4; padding: 0;
      display: none;
      pointer-events: auto;
      /* 水平居中：固定宽度 1230px，left:50% + translateX(-50%) 实现居中 */
      left: 50%; right: auto; transform: translateX(-50%);
      width: 1230px; max-width: 1230px;
    }
    #jds-results-host .jds-results-panel.is-visible { display: block; }
  `;

  // 结果面板固定宽度（px），保证每行 5 个结果的稳定布局
  const PANEL_WIDTH = 1230;

  /**
   * 初始化结果面板宿主 — 真实 DOM（非 Shadow）挂在 body
   * 面板以 fixed 定位在嵌入工具栏下方，覆盖内容区展示跨页搜索结果
   * @private
   */
  global.JDSUI._initResultsHost = function _initResultsHost() {
    if (this.resultsHost) return;
    const host = document.createElement('div');
    host.id = 'jds-results-host';
    document.body.appendChild(host);
    this.resultsHost = host;
    this.resultsRoot = host;

    // 浅 DOM 样式：外壳 + 令牌(#jds-results-host 作用域) + 组件样式（见 results/styles.js）
    if (!document.getElementById('jds-results-style')) {
      const style = document.createElement('style');
      style.id = 'jds-results-style';
      style.textContent = this._getResultsCss();
      document.head.appendChild(style);
    }

    const panel = document.createElement('div');
    panel.id = 'jds-results-panel';
    panel.className = 'jds-results-panel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', getMessage('a11yResultsPanel'));
    // 结果面板固定宽度并居中（由 CSS width/max-width + left:50%/translateX 控制），
    // 不随原生列表宽度变化，保证每行 5 个结果的稳定布局。宽度是常量，只在初始化时写一次，
    // 滚动帧内只更新 top，避免每帧写样式触发额外重排
    panel.style.maxWidth = PANEL_WIDTH + 'px';
    panel.style.width = PANEL_WIDTH + 'px';
    host.appendChild(panel);

    // 「继续加载」吸顶状态条：放在结果面板内部顶端，随面板滚动始终可见，
    // 不再挂在工具栏下方角落（原位置在窄屏/滚动后几乎看不到）
    const hint = document.createElement('div');
    hint.id = 'jds-loading-hint';
    hint.className = 'jds-loading-hint';
    hint.hidden = true;
    hint.setAttribute('role', 'status');
    hint.setAttribute('aria-live', 'polite');
    hint.innerHTML = '<span class="jds-loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="jds-loading-text"></span>';
    panel.appendChild(hint);

    this._positionResultsPanel();
    this._bindResultsPosition();
  };

  /**
   * 获取京东原生导航栏（缓存结果，元素失效后重查）
   * 面板定位在滚动帧内执行，不能每帧跑一次 document.querySelector
   * @private
   * @returns {HTMLElement|null}
   */
  global.JDSUI._getAuctionNav = function _getAuctionNav() {
    if (this._navEl && this._navEl.isConnected) return this._navEl;
    this._navEl = document.querySelector('#auction_nav, [class*="auction_nav" i], [class*="auction-nav" i]');
    return this._navEl;
  };

  /**
   * 根据嵌入工具栏底部位置定位结果面板顶部
   * @private
   */
  global.JDSUI._positionResultsPanel = function _positionResultsPanel() {
    if (!this.resultsRoot) return;
    const panel = this.resultsRoot.querySelector('#jds-results-panel');
    if (!panel) return;
    const wrapper = document.getElementById('jds-search-wrapper');
    let top = 0;
    if (wrapper) {
      const rect = wrapper.getBoundingClientRect();
      top = Math.max(0, Math.round(rect.bottom));
    }
    // 避免遮挡页面原生导航 auction_nav：若其位于工具栏之下，面板顶部下移到导航底部，
    // 保证导航始终可见可点击（否则 fixed 覆盖层会盖住整页导航）
    const navEl = this._getAuctionNav();
    if (navEl) {
      const navRect = navEl.getBoundingClientRect();
      if (navRect.bottom > top) top = Math.round(navRect.bottom);
    }
    panel.style.top = top + 'px';
  };

  /**
   * 绑定面板定位刷新（滚动/缩放时跟随嵌入工具栏）
   * 性能：scroll/resize 高频触发，用 requestAnimationFrame 合帧，
   * 避免每个滚动事件都执行 getBoundingClientRect 造成强制同步布局抖动
   * @private
   */
  global.JDSUI._bindResultsPosition = function _bindResultsPosition() {
    if (this._positionBound) return;
    this._positionBound = true;
    let rafId = 0;
    const update = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        this._positionResultsPanel();
      });
    };
    this._positionHandler = update;
    this._cancelPositionRaf = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
  };

  /**
   * 解绑面板定位监听（destroy 时调用，避免 window 监听泄漏）
   * @private
   */
  global.JDSUI._unbindResultsPosition = function _unbindResultsPosition() {
    if (!this._positionBound) return;
    const update = this._positionHandler;
    if (update) {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    }
    if (this._cancelPositionRaf) this._cancelPositionRaf();
    this._positionBound = false;
    this._positionHandler = null;
    this._cancelPositionRaf = null;
  };

  /**
   * 初始化结果面板宿主并使其可见（showResults/showLoading 的公共前置逻辑）
   * @private
   */
  global.JDSUI._revealPanel = function _revealPanel() {
    this._initResultsHost();
    const panel = this.resultsRoot && this.resultsRoot.querySelector('#jds-results-panel');
    if (!panel) return;
    panel.classList.add('is-visible');
    this._positionResultsPanel();
  };

  /**
   * 在结果面板内创建扩展自带的网格容器
   * products.js 与 skeleton.js 共用，避免网格样式重复定义
   * @private
   * @param {HTMLElement} panel - 结果面板容器
   * @returns {HTMLElement}
   */
  global.JDSUI._createGrid = function _createGrid(panel) {
    const grid = document.createElement('div');
    grid.id = 'jds-product-grid';
    grid.className = 'jds-product-grid';
    grid.setAttribute('aria-live', 'polite');
    // 列数/间距/内边距由 results/styles.js 的 .jds-product-grid 定义，不内联硬编码
    panel.appendChild(grid);
    return grid;
  };

  /**
   * 清空结果面板内容但保留吸顶加载提示（提示需跨结果集重建常驻）
   * @private
   * @param {HTMLElement} panel - 结果面板容器
   */
  global.JDSUI._resetPanelContent = function _resetPanelContent(panel) {
    const hint = panel.querySelector('#jds-loading-hint');
    panel.innerHTML = '';
    if (hint) panel.insertBefore(hint, panel.firstChild);
  };
})(window.__JDS__ || (window.__JDS__ = {}));
