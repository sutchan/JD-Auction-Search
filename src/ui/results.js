// JD-Auction-Search/src/ui/results.js v1.6.24
// 结果面板公开 API：展示/隐藏、骨架屏、空状态、销毁
// 面板宿主逻辑见 results/host.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  /**
   * 展示跨页搜索结果（渲染到结果面板）
   * @param {Array} products - 过滤后的商品
   * @param {string} [keyword] - 当前关键词，用于区分「同一结果集变长」与「换词后重渲染」
   */
  global.JDSUI.showResults = function showResults(products, keyword) {
    this._revealPanel();
    this.renderProducts(products, keyword);
  };

  /**
   * 隐藏结果面板
   */
  global.JDSUI.hideResults = function hideResults() {
    if (!this.resultsRoot) return;
    const panel = this.resultsRoot.querySelector('#jds-results-panel');
    if (panel) panel.classList.remove('is-visible');
    this.hideEmptyState();
  };

  /**
   * 展示加载态骨架屏 — 全局商品仍在加载（如详情页延时抓取）时，
   * 进入搜索态先给出骨架占位而非立即空态，改善感知性能
   */
  global.JDSUI.showLoading = function showLoading() {
    this._revealPanel();
    this._renderedState = null;
    this.hideEmptyState();
    this.renderSkeletons(8);
  };

  /**
   * 显示空状态浮层 — 对齐原型空状态设计（图标 + 标题 + 描述）
   * 浮层渲染在结果面板宿主内，样式由 host.js 的 RESULTS_HOST_CSS 提供
   */
  global.JDSUI.showEmptyState = function showEmptyState() {
    const root = this.resultsRoot || this.shadowRoot;
    if (!root) return;
    // 空态出现时骨架屏/旧分页按钮不应残留（如接口失败从加载态直接切空态）
    if (this.gridElement) this.gridElement.innerHTML = '';
    const panel = root.querySelector('.jds-results-panel');
    const moreBtn = panel && panel.querySelector('.jds-load-more');
    if (moreBtn) moreBtn.remove();
    if (!this.emptyElement) {
      this.emptyElement = document.createElement('div');
      this.emptyElement.id = 'jds-empty-overlay';
      this.emptyElement.className = 'jds-empty-overlay';
      this.emptyElement.setAttribute('role', 'status');
      this.emptyElement.innerHTML = `
        <div class="jds-empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.5">
          <circle cx="11" cy="11" r="8"/>
          <path d="m21 21-4.3-4.3"/>
        </svg>
        </div>
        <div id="jds-empty-title" class="jds-empty-title">${getMessage('emptyTitle')}</div>
        <div id="jds-empty-desc" class="jds-empty-desc">${getMessage('emptyDesc')}</div>
        <button type="button" id="jds-empty-action" class="jds-empty-action">${getMessage('emptyAction')}</button>`;
      // 清除搜索：复用工具栏已验证的清空逻辑（清空输入 + 退出搜索态 + 恢复原生列表），
      // 通过 global.JDSUI.clearSearch() 跨 Shadow 调用，避免 document.querySelector 穿透
      // closed Shadow DOM 找不到内部 .jds-clear 而失效（仅 hideEmptyState 不真正清空）
      const actionBtn = this.emptyElement.querySelector('#jds-empty-action');
      if (actionBtn) {
        actionBtn.addEventListener('click', () => {
          if (typeof global.JDSUI.clearSearch === 'function') global.JDSUI.clearSearch();
          else this.hideEmptyState();
        });
      }
      root.appendChild(this.emptyElement);
    }
    this.emptyElement.style.display = '';
  };

  /**
   * 隐藏空状态
   */
  global.JDSUI.hideEmptyState = function hideEmptyState() {
    if (this.emptyElement) {
      this.emptyElement.style.display = 'none';
    }
  };

  /**
   * 销毁UI
   */
  global.JDSUI.destroy = function destroy() {
    // 清理定时器与监听，避免 destroy 后回调仍执行导致内存泄漏 / 空引用
    if (this._mountTimer) { clearTimeout(this._mountTimer); this._mountTimer = null; }
    if (this._hideTimer) { clearTimeout(this._hideTimer); this._hideTimer = null; }
    if (this._historyRaf) { cancelAnimationFrame(this._historyRaf); this._historyRaf = null; }
    if (typeof this._clearDebounce === 'function') this._clearDebounce();
    this._clearDebounce = null;
    if (this.shadowRoot && this._onFocusOut) {
      this.shadowRoot.removeEventListener('focusout', this._onFocusOut);
    }
    this._onFocusOut = null;
    this._historyCtx = null;
    this.clearSearch = null;
    // 释放倒计时单例计时器，避免 destroy 后 interval 仍持有 DOM 引用
    if (typeof this.clearCountdowns === 'function') this.clearCountdowns();

    const wrapper = document.getElementById('jds-search-wrapper');
    if (wrapper) wrapper.remove();
    if (this.resultsHost) this.resultsHost.remove();
    // 浅 DOM 样式随宿主一起清理，避免重复 init 时残留在 head
    const styleEl = document.getElementById('jds-results-style');
    if (styleEl) styleEl.remove();
    this._unbindResultsPosition();
    this._navEl = null;
    // toast 栈可能在 Shadow DOM 内，需在清空 shadowRoot 引用之前查找
    const toast = (this.shadowRoot && this.shadowRoot.querySelector('.jds-toast-stack')) ||
      document.querySelector('.jds-toast-stack');
    if (toast) toast.remove();
    this.shadowRoot = null;
    this.resultsRoot = null;
    this.resultsHost = null;
    this.gridElement = null;
    this._renderPage = 0;
    this._renderedState = null;
    if (this.emptyElement) {
      this.emptyElement.remove();
      this.emptyElement = null;
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));
