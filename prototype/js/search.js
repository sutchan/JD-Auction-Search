/* ============================================================
   检索层：多字段召回 + 命中字段 + 关键词高亮
   对齐 src/content/search.js 的匹配字段（名称 / 编号 / 分类 / 店铺 / 品牌 / 标签）
   ============================================================ */
(function (w) {
  'use strict';

  function normalize(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/[\s\u3000]+/g, ' ').trim();
  }

  function fieldPairs(p) {
    return [
      ['名称', p.name],
      ['编号', String(p.id)],
      ['分类', p.category],
      ['品牌', p.brand],
      ['店铺', p.shop],
      ['标签', p.keywords.join(' ')]
    ];
  }

  function searchProducts(keyword) {
    var q = normalize(keyword);
    var items = w.JDS.DATA.PRODUCTS;

    if (!q) {
      return items.map(function (p) { return { p: p, hits: [] }; });
    }

    var out = [];
    items.forEach(function (p) {
      var hits = [];
      fieldPairs(p).forEach(function (pair) {
        if (normalize(pair[1]).indexOf(q) !== -1) hits.push(pair[0]);
      });
      if (hits.length) out.push({ p: p, hits: hits });
    });
    return out;
  }

  /* 把 text 中命中的片段包成 <mark>，全程使用 DOM API，不拼接 HTML */
  function appendHighlighted(parent, text, keyword) {
    var q = String(keyword || '').trim();
    if (!q) {
      parent.textContent = text;
      return;
    }
    var source = String(text);
    var lower = source.toLowerCase();
    var needle = q.toLowerCase();
    var from = 0;
    var idx = -1;
    var matched = false;

    while ((idx = lower.indexOf(needle, from)) !== -1) {
      matched = true;
      if (idx > from) parent.appendChild(document.createTextNode(source.slice(from, idx)));
      var mark = document.createElement('mark');
      mark.textContent = source.slice(idx, idx + needle.length);
      parent.appendChild(mark);
      from = idx + needle.length;
    }

    if (!matched) {
      parent.textContent = source;
      return;
    }
    if (from < source.length) parent.appendChild(document.createTextNode(source.slice(from)));
  }

  function debounce(fn, ms) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      w.clearTimeout(timer);
      timer = w.setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  w.JDS.SEARCH = {
    normalize: normalize,
    searchProducts: searchProducts,
    appendHighlighted: appendHighlighted,
    debounce: debounce
  };
})(window);
