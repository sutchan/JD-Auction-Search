// JD-Auction-Search/src/ui/products.js v1.6.24
// 商品渲染：统一使用扩展自带的内联样式卡片（图片+标题+价格），彻底摆脱对京东原生 DOM/CSS 的依赖，
// 保证跨页搜索结果在任意京东页面都稳定可见。
// 价格区渲染见 ./price-render.js，面板生命周期见 ./results.js，骨架屏见 ./skeleton.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  // 无图占位 emoji（📦）
  const IMG_PLACEHOLDER = '\u{1F4E6}';

  /**
   * 渲染商品列表到结果面板
   * 始终使用扩展自带的内联样式卡片（_buildOwnCard），不依赖京东原生卡片克隆，
   * 避免京东页面 CSS 导致克隆卡片在结果面板中不可见（显示空白）。
   * @param {Array} products - 商品数组
   * @param {string} [keyword] - 当前关键词；换词后即使首项相同也必须整表重建，避免旧结果卡片残留
   */
  global.JDSUI.renderProducts = function renderProducts(products, keyword) {
    const panel = this.resultsRoot && this.resultsRoot.querySelector('.jds-results-panel');
    if (!panel) return;

    if (!products || products.length === 0) {
      this.clearCountdowns();
      this._resetPanelContent(panel);
      this.gridElement = null;
      this._renderedState = null;
      this.showEmptyState();
      return;
    }
    this.hideEmptyState();

    // 判定「同一列表只是变长」= 关键词、首项 id 不变 且商品数比上次多。
    // 后台深搜每 ~180ms 增量刷新一次：此时只 append 新卡片，保留已有 DOM、倒计时、
    // 图片解码与用户已展开的分页；换关键词/结果集时才清空重建。
    const firstId = products[0] ? String(global.JDSUtils.getProductId(products[0]) || '') : '';
    const renderedKeyword = keyword == null ? '' : String(keyword);
    const prev = this._renderedState;
    const sameGrowingList = !!prev && prev.keyword === renderedKeyword &&
      prev.firstId === firstId && products.length > prev.length;
    if (sameGrowingList && this.gridElement && this.gridElement.isConnected) {
      this._renderIncremental(this.gridElement, products, prev.length);
      this._renderedState = { firstId, length: products.length, page: this._renderPage, keyword: renderedKeyword };
      return;
    }

    // 重渲染前清理上一轮倒计时注册，避免过期 DOM 引用导致内存泄漏与误更新
    this.clearCountdowns();
    this._resetPanelContent(panel);
    this._renderPage = 1;
    const grid = this._createGrid(panel);
    this.gridElement = grid;
    this._appendPage(grid, products);
    this._renderedState = { firstId, length: products.length, page: this._renderPage, keyword: renderedKeyword };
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
    card.setAttribute('data-jds-role', 'product-card');
    // 语义化 id：优先用商品 id；无 id 时用稳定自增序号（避免用标题 encodeURIComponent 产生非法/重复 id）
    // 商品 id 可能含空格/点号等，id 属性要求合法标识符，统一规整为 [A-Za-z0-9_-]，原值保留在 data 属性便于排查
    const cardId = U.getProductId(p);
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
    bidBtn.setAttribute('data-jds-role', 'bid-button');
    bidBtn.id = 'jds-bid-' + rawId.replace(/[^A-Za-z0-9_-]/g, '_');
    bidBtn.textContent = getMessage('bidNow');
    body.appendChild(bidBtn);

    card.appendChild(body);
    return card;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
