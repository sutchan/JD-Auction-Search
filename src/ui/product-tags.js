// JD-Auction-Search/src/ui/product-tags.js v1.6.26
// 商品标签（备件库自营 / 99成新 等）：多态字段归一 + 标题派生 + 标签行渲染
// 卡片整体构建见 ./products.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  /**
   * 归一化商品标签（接口多态字段 / DOM 提取 / 标题派生），最多 3 枚
   * @private
   * @param {Object} p - 商品对象
   * @returns {string[]}
   */
  global.JDSUI._getProductTags = function _getProductTags(p) {
    const out = [];
    const push = (v) => {
      if (v == null) return;
      if (typeof v === 'object') {
        push(v.name || v.text || v.tagName || v.label || v.title);
        return;
      }
      const t = String(v).trim();
      // 接口偶尔把多个标签拼成一个字符串（"备件库自营,99成新"），需拆开逐枚判断
      if (/[,，、|]/.test(t)) {
        t.split(/[,，、|]+/).forEach(push);
        return;
      }
      if (!t || t.length > 12 || out.indexOf(t) >= 0) return;
      out.push(t);
    };
    const raw = p && (p.tags || p.tagList || p.labels || p.serviceTags || p.businessTags || p.tagNames || p.tagText);
    if (Array.isArray(raw)) raw.forEach(push);
    else push(raw);
    if (!out.length && p) {
      // 标题派生：夺宝岛标题常以「【99成新】xx」开头，与原生卡片的成色标签一致；
      // 原生顺序：服务标签（备件库自营）在前，成色标签（99成新）在后
      const name = String(global.JDSUtils.getProductName(p) || '');
      if (name.indexOf('备件库') >= 0) push('备件库自营');
      const quality = name.match(/(全新|准新|未拆封|\d{1,2}成新)/);
      if (quality) push(quality[1]);
    }
    return out.slice(0, 3);
  };

  /**
   * 构建标签行（首枚红描边，其余灰描边，对齐原生商品卡）
   * @private
   * @param {string[]} tags - 标签文本
   * @returns {HTMLElement}
   */
  global.JDSUI._buildTagsRow = function _buildTagsRow(tags) {
    const row = document.createElement('div');
    row.className = 'jds-product-tags';
    row.setAttribute('data-jds-role', 'tags');
    tags.forEach((t, i) => {
      const el = document.createElement('span');
      el.className = 'jds-product-tag' + (i === 0 ? ' is-primary' : '');
      el.textContent = t;
      row.appendChild(el);
    });
    return row;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
