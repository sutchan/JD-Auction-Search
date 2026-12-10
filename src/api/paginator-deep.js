// JD-Auction-Search/src/api/paginator-deep.js v1.6.28
// 深度分页重放：排序维度识别/应用与「单维度翻页 + 排序维度深搜」编排
// 基础分页重放见 ./paginator.js（loadAllProducts / _replayTemplate）

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  /**
   * 基于单个请求模板做「单维度翻页 + 排序维度深搜」，聚合全部商品
   * @private
   * @param {Object} tpl - 请求模板
   * @param {number} maxPages - 单维度最大翻页次数
   * @param {Function} [onPage] - 每页进度回调
   * @param {Set} seen - 跨维度去重集合（深搜各排序维度共享，避免重复累加）
   * @param {boolean} deep - 是否开启排序维度深搜
   * @param {number} [fromPage] - 起始页（分片续搜，默认 1）
   * @returns {Promise<{items:Array|null, finished:boolean}>} items 为聚合到的商品数组；无法分页时为 null
   */
  global.JDSApi._replayTemplateDeep = async function _replayTemplateDeep(tpl, maxPages, onPage, seen, deep, fromPage) {
    const all = [];
    let finished = true;
    let paginated = false;
    let lastFetchedPage = (fromPage || 1) - 1;
    // 排序维度：若模板含常见排序参数，则在翻完默认维度后，逐一尝试其它排序值，
    // 聚合「不同排序下暴露的不同商品」，进一步加深搜索深度（如价格升序才会展示的尾页商品）
    const sortAxes = deep ? this._collectSortAxes(tpl) : [null];
    for (const axis of sortAxes) {
      // 预算已耗尽：额外排序维度不再有意义，避免空转（把剩余预算留给默认维度的翻页）
      if (axis && this._reqCount >= this.MAX_REQUESTS_PER_RUN) break;
      const tplForAxis = axis ? this._applySortAxis(tpl, axis) : tpl;
      let pageResult;
      try {
        pageResult = await this._replayTemplate(tplForAxis, maxPages, onPage, seen, fromPage);
      } catch (e) {
        // 额外排序轴的首屏请求失败（限流/接口不认该排序值）只应放弃这一条轴，
        // 不能把整个模板（含已聚合的默认维度结果）抛给上层丢弃 —— 旧实现会整块 continue，
        // 表现为「默认排序明明翻到几十页，结果却只剩候选模板里的首页数据」。
        if (!axis) throw e; // 默认维度都拿不到数据：交由上层换候选模板
        finished = false;   // 额外维度失败 ≠ 已到末页，保留已聚合结果继续
        if (global.JDSUtils && global.JDSUtils.log) global.JDSUtils.log('排序维度重放失败: ' + axis.key + '=' + axis.value, e);
        continue;
      }
      if (!pageResult) continue;
      if (pageResult.paginated) paginated = true;
      if (typeof pageResult.lastFetchedPage === 'number') {
        lastFetchedPage = Math.max(lastFetchedPage, pageResult.lastFetchedPage);
      }
      // 注意：_replayTemplate 内部已用共享 seen 去重并 add，返回的 items 即为本维度「无重复的新增项」，
      // 此处直接累加即可，不能再用 seen 二次判断，否则本维度全部被误判为重复而丢空。
      if (pageResult.items && pageResult.items.length) {
        for (const it of pageResult.items) all.push(it);
      }
      // 任一排序维度触顶（未到末页）说明默认维度可能还有更多页，finished 取「所有维度均到末页」才为 true
      if (!pageResult.finished) finished = false;
    }
    return { items: all.length ? all : null, finished, paginated, lastFetchedPage };
  };

  /**
   * 识别模板 URL/body 中的排序参数，返回一组「候选排序维度」
   * 每个维度为 { key, value }，深搜时替换该排序参数值后重放，聚合不同排序下的商品
   * @private
   * @param {Object} tpl - 请求模板
   * @returns {Array<{key:string,value:string}>}
   */
  global.JDSApi._collectSortAxes = function _collectSortAxes(tpl) {
    const axes = [];
    const foundKeys = new Set();
    const keys = ['sort', 'sortType', 'sortBy', 'orderBy', 'order', 'rank', 'sortField'];
    const tryIn = (str) => {
      if (!str || typeof str !== 'string') return;
      for (const key of keys) {
        // URL 与 body 可能各带一个排序参数：全部收集后再由 MAX_SORT_AXES 截断，
        // 旧逻辑命中首个 key 就 return，会漏掉其它排序维度。
        const k = key.toLowerCase();
        if (foundKeys.has(k)) continue;
        const m = str.match(new RegExp('[?&]' + key + '=([^&]*)', 'i'));
        if (m) {
          foundKeys.add(k);
          // 已知该排序参数存在，则枚举若干常见排序值（升/降/热度/最新/价格），
          // 过滤掉与当前值相同者，避免重复重放
          // decodeURIComponent 对含非法 % 编码的参数值会抛 URIError，需保护以免中断整个排序轴收集
          let cur = m[1];
          try { cur = decodeURIComponent(cur); } catch (e) { /* 非法编码视为字面值 */ }
          for (const v of ['0', '1', '2', '3', '4', '5', 'desc', 'asc', 'price', 'new', 'hot', 'default']) {
            if (v !== cur) axes.push({ key, value: v });
          }
        }
      }
    };
    tryIn(tpl.url);
    if (tpl.body && typeof tpl.body === 'string') tryIn(tpl.body);
    // 无排序参数时返回 [null]（仅跑默认维度），避免 _replayTemplateDeep 空遍历丢失默认维度；
    // 有排序参数时必须把「默认维度(null)」放在最前，再追加其它排序值 ——
    // 否则默认排序下的商品永远不会被聚合（历史缺陷：只跑替换后的排序值，首屏维度丢失）。
    // 总数受 MAX_SORT_AXES 约束（含默认维度），避免「3 轴 + 默认」实际跑出 4 个维度、预算翻倍
    if (!axes.length) return [null];
    const maxAxes = Math.max(1, Number(this.MAX_SORT_AXES) || 3);
    return [null].concat(axes.slice(0, maxAxes - 1));
  };

  /**
   * 将排序维度应用到模板（替换对应排序参数值），生成新维度重放请求
   * @private
   * @param {Object} tpl - 原请求模板
   * @param {{key:string,value:string}} axis - 排序维度
   * @returns {Object} 新模板（不修改原模板）
   */
  global.JDSApi._applySortAxis = function _applySortAxis(tpl, axis) {
    const next = { ...tpl };
    const re = new RegExp('([?&])' + axis.key + '=[^&]*', 'i');
    if (re.test(tpl.url)) {
      next.url = tpl.url.replace(re, '$1' + axis.key + '=' + axis.value);
    }
    if (tpl.body && typeof tpl.body === 'string' && re.test(tpl.body)) {
      next.body = tpl.body.replace(re, '$1' + axis.key + '=' + axis.value);
    }
    return next;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
