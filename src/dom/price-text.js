// JD-Auction-Search/src/dom/price-text.js v1.6.25
// 原生卡片价格文本回查：按商品名从页面 .p-price 取实际显示价（带缓存）
// 商品字段提取见 ./extract.js

(function(global) {
  'use strict';

  global.JDSDom = global.JDSDom || {};

  /**
   * 从单张原生卡片提取商品名（按 SELECTORS.NAME 优先级）
   * @private
   * @param {HTMLElement} card - 原生商品卡片
   * @returns {string}
   */
  global.JDSDom._cardName = function _cardName(card) {
    for (const sel of this.SELECTORS.NAME) {
      const el = card.querySelector(sel);
      const t = el ? (el.textContent || '').trim() : '';
      if (t) return t;
    }
    return '';
  };

  /**
   * 从单张原生卡片提取现价文本（排除划线原价元素）
   * @private
   * @param {HTMLElement} card - 原生商品卡片
   * @returns {string} 如 "¥1,288.00"，无则空串
   */
  global.JDSDom._cardPriceText = function _cardPriceText(card) {
    const pEl = card.querySelector('.p-price, [class*="p-price" i]');
    const priceEl = pEl || (Array.from(card.querySelectorAll(this.SELECTORS.PRICE))
      .find(e => !/origin/i.test(e.className))) || null;
    if (!priceEl) return '';
    // 现价金额实际在 .p-price 内的 <i> 标签；直接取全文会混入「起拍/封顶」等杂文，
    // 故优先取 .p-price i 文本，无 <i> 时回退元素全文。
    const amountEl = (pEl && pEl.querySelector('i')) || null;
    const src = amountEl || priceEl;
    return src.textContent.replace(/\s+/g, ' ').trim();
  };

  /**
   * 按商品名称从页面原生卡片取 .p-price 实际价格文本
   * 渲染结果卡片时用于以页面真实显示价为准，避免接口字段名/单位（分/元）猜测导致的价格不准。
   * 原生列表隐藏(display:none)时 textContent 仍可读取，故搜索态仍可命中。
   * @param {string} name - 商品名称
   * @returns {string|null} 如 "¥1,288.00"，无匹配返回 null
   */
  global.JDSDom.getProductPriceText = function getProductPriceText(name) {
    if (!name || typeof name !== 'string') return null;
    const target = name.trim();
    if (target.length < 2) return null;
    let cards;
    try {
      cards = this._getProductContainers();
    } catch (e) {
      // 非浏览器/测试环境下容器查询不可用时安全回退
      return null;
    }
    if (!cards || typeof cards.forEach !== 'function') return null;

    // 性能：首次调用构建 name→priceText 缓存（页面商品名基本唯一），
    // 避免每张结果卡渲染都全量遍历所有原生卡片导致 O(N²) 卡顿
    if (!this._priceTextCache) {
      this._priceTextCache = new Map();
      for (const card of cards) {
        const cardName = this._cardName(card);
        if (!cardName || cardName.length < 2) continue;
        const txt = this._cardPriceText(card);
        if (txt) this._priceTextCache.set(cardName, txt);
      }
    }
    if (this._priceTextCache.has(target)) return this._priceTextCache.get(target);

    // 缓存未命中时仅接受完全同名：旧实现的前缀/后缀包含会把
    // 「iPhone 13」误配到「iPhone 13 Pro」，进而显示相邻商品的价格。
    // 宁可不回查（回退接口价），也不串卡取错价。
    for (const card of cards) {
      const cardName = this._cardName(card);
      if (cardName !== target) continue;
      const txt = this._cardPriceText(card);
      if (txt) return txt;
    }
    return null;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
