// JD-Auction-Search/src/ui/product-grid.js v1.6.27
// 结果网格分页：首屏 60 条 + 加载更多 + 增量追加（后台续搜只追加新卡片，不重建已有 DOM）
// 卡片构建见 ./products.js，网格容器见 ./results/host.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  const PAGE_SIZE = 60;
  const ANIM_STEP = 0.03;
  const ANIM_MAX = 0.4;

  /** 追加指定区间 [from, to) 的卡片，返回实际追加数量 */
  global.JDSUI._appendCards = function _appendCards(grid, products, from, to) {
    const frag = document.createDocumentFragment();
    let added = 0;
    for (let i = from; i < to && i < products.length; i++) {
      const card = this._buildOwnCard(products[i]);
      card.style.animationDelay = Math.min(added * ANIM_STEP, ANIM_MAX) + 's';
      frag.appendChild(card);
      added++;
    }
    if (added) grid.appendChild(frag);
    return added;
  };

  /** 刷新「加载更多」按钮：按当前展开页数计算已显示条数 */
  global.JDSUI._updateLoadMore = function _updateLoadMore(grid, products, rendered) {
    const oldBtn = grid.parentNode && grid.parentNode.querySelector('.jds-load-more');
    if (oldBtn) oldBtn.remove();
    if (rendered >= products.length) return;
    const btn = document.createElement('button');
    btn.id = 'jds-load-more';
    btn.className = 'jds-load-more';
    btn.type = 'button';
    btn.textContent = getMessage('loadMore') + getMessage('loadMoreProgress', [rendered, products.length]);
    btn.addEventListener('click', () => {
      this._renderPage++;
      this._appendPage(grid, products);
      // 同步分页快照：后续增量刷新按用户已展开的页码继续渲染，不会回缩
      if (this._renderedState) this._renderedState.page = this._renderPage;
    });
    grid.parentNode.appendChild(btn);
  };

  /** 追加当前页卡片（this._renderPage 指定的一页） */
  global.JDSUI._appendPage = function _appendPage(grid, products) {
    const start = (this._renderPage - 1) * PAGE_SIZE;
    const end = start + PAGE_SIZE;
    this._appendCards(grid, products, start, end);
    this._updateLoadMore(grid, products, Math.min(products.length, end));
  };

  /** 同一结果集变长：只追加新卡片，保留已有卡片/倒计时/图片解码与用户展开的页码 */
  global.JDSUI._renderIncremental = function _renderIncremental(grid, products, fromIndex) {
    // 只追加到当前已展开的分页边界；否则新卡片会提前越过「加载更多」边界，
    // 用户再点加载更多时同一 id 会被重复追加。
    const limit = Math.min(products.length, this._renderPage * PAGE_SIZE);
    if (fromIndex < limit) this._appendCards(grid, products, fromIndex, limit);
    this._updateLoadMore(grid, products, limit);
  };
})(window.__JDS__ || (window.__JDS__ = {}));
