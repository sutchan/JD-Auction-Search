// JD-Auction-Search/src/ui/toolbar/history.js v1.6.26
// 搜索历史：localStorage 持久化（两环境通用）、增删改查与下拉列表渲染/显隐
// 工具栏外壳与事件绑定见 ../toolbar.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  // 搜索历史持久化键（localStorage，油猴/扩展通用）
  global.JDSUI._STORAGE_KEY = 'jds_search_history';
  // 历史条数上限
  const HISTORY_MAX = 10;
  // 下拉收起动画时长（ms），与 styles 中的过渡保持一致
  const HIDE_DELAY_MS = 160;

  /**
   * 从持久化存储读取搜索历史（localStorage，刷新后保留；不可用时回退内存）
   * @private
   */
  global.JDSUI._loadSearchHistory = function _loadSearchHistory() {
    const platform = global.JDSPlatform;
    let saved = null;
    try {
      const raw = platform && platform.storage ? platform.storage.get(this._STORAGE_KEY) : null;
      if (raw) saved = JSON.parse(raw);
    } catch (e) { /* 解析失败/存储禁用：保持内存模式 */ }
    if (Array.isArray(saved)) {
      // 本地存储可能被手工改写/旧版本写入非字符串：过滤后再使用，
      // 否则渲染/过滤阶段对对象调用 toLowerCase 会抛错
      this._searchHistory = saved
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => x.trim())
        .slice(0, HISTORY_MAX);
    }
    // 若下拉正打开则刷新展示
    const el = this.shadowRoot && this.shadowRoot.querySelector('#jds-history');
    if (el && !el.hidden) {
      const listEl = this.shadowRoot.querySelector('#jds-history-list');
      const emptyEl = this.shadowRoot.querySelector('#jds-history-empty');
      const input = this.shadowRoot.querySelector('#jds-search-input');
      this._renderHistory(listEl, emptyEl, input);
    }
  };

  /**
   * 持久化搜索历史到 localStorage
   * @private
   */
  global.JDSUI._persistHistory = function _persistHistory() {
    const platform = global.JDSPlatform;
    try {
      if (platform && platform.storage) {
        platform.storage.set(this._STORAGE_KEY, JSON.stringify((this._searchHistory || []).slice(0, HISTORY_MAX)));
      }
    } catch (e) { /* 忽略存储异常，保持内存模式 */ }
  };

  /**
   * 添加搜索历史（去重、置顶、上限 10 条，并持久化）
   * @param {string} keyword - 搜索关键词
   */
  global.JDSUI._addSearchHistory = function _addSearchHistory(keyword) {
    // 输入框理论上始终给字符串，但接口/外部调用可能传数字，先统一字符串化再 trim
    const kw = String(keyword == null ? '' : keyword).trim();
    if (!kw) return;
    const hist = this._searchHistory || (this._searchHistory = []);
    const idx = hist.indexOf(kw);
    if (idx >= 0) hist.splice(idx, 1);
    hist.unshift(kw);
    if (hist.length > HISTORY_MAX) hist.length = HISTORY_MAX;
    this._persistHistory();
  };

  /**
   * 删除单条历史
   * @param {number} index - 历史项下标
   */
  global.JDSUI._removeSearchHistory = function _removeSearchHistory(index) {
    const hist = this._searchHistory || (this._searchHistory = []);
    if (index >= 0 && index < hist.length) hist.splice(index, 1);
    this._persistHistory();
  };

  /**
   * 清空全部历史
   */
  global.JDSUI._clearSearchHistory = function _clearSearchHistory() {
    this._searchHistory = [];
    this._persistHistory();
  };

  // 历史单条项构建（_buildHistoryItem）见 ./history-item.js

  /**
   * 渲染历史下拉列表
   * @private
   */
  global.JDSUI._renderHistory = function _renderHistory(listEl, emptyEl, input) {
    if (!listEl) return;
    const hist = this._searchHistory || (this._searchHistory = []);
    listEl.innerHTML = '';
    if (hist.length === 0) {
      if (emptyEl) emptyEl.hidden = false;
      this._showHistory();
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    // 批量插入减少重排
    const frag = document.createDocumentFragment();
    hist.forEach((kw, i) => {
      frag.appendChild(this._buildHistoryItem(kw, i, listEl, emptyEl, input));
    });
    listEl.appendChild(frag);
    this._showHistory();
  };

  /**
   * 显示历史下拉
   * @private
   */
  global.JDSUI._showHistory = function _showHistory() {
    const el = this.shadowRoot && this.shadowRoot.querySelector('#jds-history');
    if (!el) return;
    if (this._hideTimer) { clearTimeout(this._hideTimer); this._hideTimer = null; }
    el.hidden = false;
    // 触发入场过渡动画（保存 rafId 供 destroy 取消，避免销毁后仍加 class）
    if (this._historyRaf) cancelAnimationFrame(this._historyRaf);
    this._historyRaf = requestAnimationFrame(() => {
      el.classList.add('jds-history-open');
      this._historyRaf = null;
    });
  };

  /**
   * 隐藏历史下拉（延迟到收起动画结束）
   * @private
   */
  global.JDSUI._hideHistory = function _hideHistory() {
    const el = this.shadowRoot && this.shadowRoot.querySelector('#jds-history');
    if (!el) return;
    el.classList.remove('jds-history-open');
    if (this._hideTimer) clearTimeout(this._hideTimer);
    this._hideTimer = setTimeout(() => {
      if (el && !el.classList.contains('jds-history-open')) el.hidden = true;
      this._hideTimer = null;
    }, HIDE_DELAY_MS);
  };
})(window.__JDS__ || (window.__JDS__ = {}));
