// JD-Auction-Search/src/ui/products.js v1.6.19
// 商品渲染：统一使用扩展自带的内联样式卡片（图片+标题+价格），彻底摆脱对京东原生 DOM/CSS 的依赖，
// 保证跨页搜索结果在任意京东页面都稳定可见。
// 价格区渲染见 ./price-render.js，面板生命周期见 ./results.js，骨架屏见 ./skeleton.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  // 首屏渲染条数：超出部分由「加载更多」按需追加，
  // 避免全局命中上千条时一次性生成大量卡片导致页面卡死
  const PAGE_SIZE = 60;
  // 入场动画错位步长与封顶（秒），避免大列表等待过久
  const ANIM_STEP = 0.03;
  const ANIM_MAX = 0.4;
  // 无图占位 emoji（📦）
  const IMG_PLACEHOLDER = '\u{1F4E6}';

  /**
   * 渲染商品列表到结果面板
   * 始终使用扩展自带的内联样式卡片（_buildOwnCard），不依赖京东原生卡片克隆，
   * 避免京东页面 CSS 导致克隆卡片在结果面板中不可见（显示空白）。
   * @param {Array} products - 商品数组
   */
  global.JDSUI.renderProducts = function renderProducts(products) {
    const panel = this.resultsRoot && this.resultsRoot.querySelector('.jds-results-panel');
    if (!panel) return;
    this.gridElement = null;
    // 重渲染前清理上一轮倒计时注册，避免过期 DOM 引用导致内存泄漏与误更新
    this.clearCountdowns();
    panel.innerHTML = '';

    if (!products || products.length === 0) {
      this._renderedState = null;
      this.showEmptyState();
      return;
    }
    this.hideEmptyState();

    // 保留用户已展开的分页：后台深搜/翻页会持续增量刷新结果（每 ~180ms 一次），
    // 若每次都从第 1 页重建，用户点开的「加载更多」页数会被重置回 60 条（视觉上列表回缩）。
    // 判定「同一列表只是变长」= 首项 id 不变 且 商品数比上次多；否则（换关键词/换结果集）回到第 1 页。
    const firstId = products[0] ? String(global.JDSUtils.getProductId(products[0]) || '') : '';
    const prev = this._renderedState;
    const sameGrowingList = !!prev && prev.firstId === firstId && products.length > prev.length;
    const targetPage = sameGrowingList ? Math.max(1, prev.page) : 1;

    this._renderPage = 1;
    const grid = this._createGrid(panel);
    this.gridElement = grid;
    this._appendPage(grid, products);
    // 逐页补渲染到上次展开的页码（商品总量已增加，原页数据仍在，无需重新请求）
    while (this._renderPage < targetPage) {
      this._renderPage++;
      this._appendPage(grid, products);
    }
    this._renderedState = { firstId, length: products.length, page: this._renderPage };
  };

  /**
   * 追加一页商品卡片到网格（分页渲染核心）
   * @private
   * @param {HTMLElement} grid - 网格容器
   * @param {Array} products - 完整商品数组
   */
  global.JDSUI._appendPage = function _appendPage(grid, products) {
    const start = (this._renderPage - 1) * PAGE_SIZE;
    const slice = products.slice(start, start + PAGE_SIZE);

    const total = products.length;
    const rendered = start + slice.length;

    // 批量插入减少重排
    const frag = document.createDocumentFragment();
    slice.forEach((p, i) => {
      const card = this._buildOwnCard(p);
      card.style.animationDelay = Math.min(i * ANIM_STEP, ANIM_MAX) + 's';
      frag.appendChild(card);
    });
    grid.appendChild(frag);

    const oldBtn = grid.parentNode && grid.parentNode.querySelector('.jds-load-more');
    if (oldBtn) oldBtn.remove();
    if (rendered < total) {
      const btn = document.createElement('button');
      btn.id = 'jds-load-more';
      btn.className = 'jds-load-more';
      btn.type = 'button';
      btn.textContent = getMessage('loadMore') + getMessage('loadMoreProgress', [rendered, total]);
      btn.addEventListener('click', () => {
        this._renderPage++;
        this._appendPage(grid, products);
        // 同步分页快照：后续增量刷新按用户已展开的页码继续渲染，不会回缩
        if (this._renderedState) this._renderedState.page = this._renderPage;
      });
      grid.parentNode.appendChild(btn);
    }
  };

  /**
   * 构建卡片图片区：有图用 <img>（referrerPolicy 规避防盗链），无图回退 emoji 占位
   * @private
   * @param {string|null} image - 主图 URL
   * @param {string} name - 商品名称（作为 alt）
   * @returns {HTMLElement}
   */
  global.JDSUI._buildCardImage = function _buildCardImage(image, name) {
    const imgWrap = document.createElement('div');
    imgWrap.className = 'jds-product-img';
    if (!image) {
      imgWrap.textContent = IMG_PLACEHOLDER;
      return imgWrap;
    }
    const img = document.createElement('img');
    img.className = 'jds-product-img-el';
    img.src = image;
    img.alt = name;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    // 属性方式绑定错误回退，规避 MV3 CSP 对 on* 属性的拦截
    img.onerror = () => { imgWrap.textContent = IMG_PLACEHOLDER; };
    imgWrap.appendChild(img);
    return imgWrap;
  };

  /**
   * 构建扩展自带商品卡片（类化标记，样式由浅 DOM 的 results/styles.js 驱动，
   * 对齐 prototype 的 .product-card 结构与设计令牌，保证跨页一致且不被京东 CSS 覆盖）
   * @private
   * @param {Object} p - 商品对象
   * @returns {HTMLElement}
   */
  global.JDSUI._buildOwnCard = function _buildOwnCard(p) {
    const U = global.JDSUtils;
    // 注：标题经 textContent 赋值（不会被解析为 HTML，本身防 XSS），无需 escapeHtml，
    // 否则已转义的 &amp;/&lt; 会被原样显示成乱码
    const name = U.getProductName(p) || '';
    const image = U.getProductImage(p);
    const url = U.getProductUrl(p);

    const card = document.createElement('a');
    card.className = 'jds-product-card';
    // 语义化 id：优先用商品 id；无 id 时用稳定自增序号（避免用标题 encodeURIComponent 产生非法/重复 id）
    // 商品 id 可能含空格/点号等，id 属性要求合法标识符，统一规整为 [A-Za-z0-9_-]，原值保留在 data 属性便于排查
    const cardId = (p && (p.id != null ? p.id : p.productId));
    const rawId = cardId != null
      ? String(cardId)
      : 'n' + (global.JDSUI._cardSeq = (global.JDSUI._cardSeq || 0) + 1);
    card.id = 'jds-card-' + rawId.replace(/[^A-Za-z0-9_-]/g, '_');
    card.setAttribute('data-jds-card-id', rawId);

    // 安全：仅在有合法 http(s) 链接时设置 href；无链接时不写 javascript: 伪协议
    // （MV3 CSP 与安全审计均不建议），改为可聚焦的 button 语义
    if (url) {
      card.href = url;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
    } else {
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
    }

    card.appendChild(this._buildCardImage(image, name));

    const body = document.createElement('div');
    body.className = 'jds-product-body';

    // 价格区（现价 + 划线原价 + 右侧出价人数，见 price-render.js）
    this._renderPriceSection(body, p, name);

    // 标签行（如「备件库自营」「99成新」），与原生卡片一致；无标签时不占位
    const tags = this._getProductTags(p);
    if (tags.length) body.appendChild(this._buildTagsRow(tags));

    const titleEl = document.createElement('div');
    titleEl.className = 'jds-product-name';
    titleEl.textContent = name;
    body.appendChild(titleEl);

    // 拍卖时间（原生位于标题之后、按钮之前）
    this._renderTimeSection(body, p);

    // 原生同款红底「立即出价」按钮（整卡本就是链接，此处只承担视觉）
    const bidBtn = document.createElement('span');
    bidBtn.className = 'jds-bid-btn';
    bidBtn.id = 'jds-bid-' + rawId.replace(/[^A-Za-z0-9_-]/g, '_');
    bidBtn.textContent = getMessage('bidNow');
    body.appendChild(bidBtn);

    card.appendChild(body);
    return card;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
