// JD-Auction-Search/src/api/paginator.js v1.6.27
// 分页重放编排：基于候选请求模板逐页重放，聚合全部分页商品（多页面搜索的数据基础）
// 辅助函数（URL 绝对化/分页参数识别/单页请求构建）见 ./paginator-rules.js

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  /**
   * 分页加载全部商品（多页面搜索）— 支持分片续搜
   * 优先用页面真实请求做分页重放；无模板时遍历候选模板回退，取聚合最多者；
   * 仍无则交由调用方降级（DOM 提取）
   * @param {Object} [opts] - 选项
   * @param {Function} [opts.onPage] - 每聚合完一页的进度回调 ({page, added, total, items})，
   *   用于「边搜边显」：后台每翻完一页就把新命中增量刷新到结果面板
   * @param {boolean} [opts.deep] - 是否开启排序维度深搜（默认 true），翻到底后尝试其它排序值聚合更多不同商品
   * @param {number} [opts.fromPage] - 起始页（分片续搜用，默认 1）；从该页开始向后翻 maxPages 页
   * @param {number} [maxPages] - 单片最大翻页次数（默认 30）
   * @returns {Promise<{items:Array|null, finished:boolean, page:number}>} finished=true 表示已到达末页（或接口失败）；
   *   调用方据此判断是否需继续下一片深搜
   */
  global.JDSApi.loadAllProducts = async function loadAllProducts(opts = {}, maxPages = 30) {
    const onPage = typeof opts === 'function' ? opts : (opts && opts.onPage);
    const deep = !(opts && opts.deep === false);
    const fromPage = (opts && opts.fromPage) || 1;

    // 每次聚合会话重置请求预算（跨排序轴、跨分片共享，防止无限翻页打爆接口）；
    // 分片续搜（fromPage > 1）不重置，否则每片都能重新领满 300 次预算
    if (fromPage <= 1) {
      this._reqCount = 0;
      this._budgetHit = false;
    } else if (this._reqCount == null) {
      this._reqCount = 0;
    }

    // 候选模板顺序：最优模板优先，其次拦截过程中缓存的候选（按分数降序）。
    // 最优模板无法分页重放（无分页参数/接口异常）时回退尝试候选，提升全量召回，
    // 避免「只有当前页」导致后续页大量符合关键字的商品搜不到。
    const candidates = [];
    if (this._requestTemplate) candidates.push(this._requestTemplate);
    if (this._candidateTemplates && this._candidateTemplates.length) {
      for (const t of this._candidateTemplates) {
        if (t !== this._requestTemplate) candidates.push(t);
      }
    }
    if (!candidates.length) return { items: null, finished: true, page: fromPage };

    let bestAll = [];
    let bestTpl = null;
    let bestFinished = false;
    let bestPaginated = false;
    let bestLastPage = fromPage - 1;
    for (const tpl of candidates) {
      // 每个候选模板独立去重：若跨候选共享 seen，后一个候选只能拿到「相对前一个候选的新增项」，
      // 既扭曲「取聚合最多者」的比较，也会在更优候选胜出时丢掉前一个候选独有的商品。
      const seen = new Set();
      // 请求预算已耗尽且已有结果：继续尝试只会空跑，直接收尾（保留已聚合数据）
      if (this._budgetHit && bestAll.length) break;
      let result;
      try {
        // 每个候选模板内部做「单维度翻页 + 排序维度深搜」，结果去重合并到 bestAll
        result = await this._replayTemplateDeep(tpl, maxPages, onPage, seen, deep, fromPage);
      } catch (e) {
        // 该候选模板分页失败：记录并继续尝试下一个候选，不中断整体聚合
        global.JDSUtils.log('候选模板分页重放失败: ' + tpl.url, e);
        continue;
      }
      if (!result || !result.items) continue;
      const paged = !!result.paginated;
      // 记录当前最优结果：优先「聚合到更多商品」，条数相同时优先可分页的模板。
      // finished 跟随最优模板的真实翻页状态，不能因为某个无分页参数候选返回首页就提前结束整轮聚合
      if (!bestTpl ||
          result.items.length > bestAll.length ||
          (result.items.length === bestAll.length && paged && !bestPaginated)) {
        bestAll = result.items;
        bestTpl = tpl;
        bestFinished = !!result.finished;
        bestPaginated = paged;
        bestLastPage = typeof result.lastFetchedPage === 'number' ? result.lastFetchedPage : bestLastPage;
      }
      // 快路径：只有「已证明可分页」的最优模板聚合到数据才提前返回；
      // 仅拿到首页的模板不短路，否则会跳过其它候选 → 结果不全
      if (tpl === this._requestTemplate && result.items.length > 0 && paged) {
        return { items: bestAll, finished: bestFinished, page: Math.max(fromPage - 1, bestLastPage) };
      }
    }

    // 锁定最终采用的最优模板，避免后续其它接口覆盖。
    // 仅锁定「真正可分页」的模板：无分页能力的模板被锁定后会一直只回首页数据，
    // 后续即使捕获到真正的列表接口也无法替换（结果不全的隐性来源）
    if (bestTpl && bestPaginated && !this._requestTemplateLocked) {
      this._requestTemplate = bestTpl;
      this._lockRequestTemplate();
    }
    // 是否已到末页：跟随最优模板的实际翻页结果；未翻满 maxPages 时 bestFinished=false，
    // 由调用方按 page 继续下一片续搜
    return { items: bestAll.length ? bestAll : null, finished: bestFinished, page: Math.max(fromPage - 1, bestLastPage) };
  };

  /**
   * 基于单个请求模板做分页重放，聚合全部商品
   * @private
   * @param {Object} tpl - 请求模板
   * @param {number} maxPages - 单片最大翻页次数
   * @param {Function} [onPage] - 每聚合完一页的进度回调 ({page, added, total, items})
   * @param {Set} [seen] - 外部去重集合（深搜共享，避免跨维度重复累加）
   * @param {number} [fromPage] - 起始页（分片续搜，默认 1）
   * @returns {Promise<{items:Array|null, finished:boolean}>} 无法分页时 items 为 null（交由调用方回退）
   */
  global.JDSApi._replayTemplate = async function _replayTemplate(tpl, maxPages, onPage, seen, fromPage) {
    const absUrl = this._absUrl(tpl.url);
    const pageParam = this._findPageParam(absUrl, tpl);
    // 无法识别分页参数：退化为已捕获的首页数据（无首页则无法分页，返回 null）
    if (!pageParam) {
      return this._firstPageProducts
        ? { items: [...this._firstPageProducts], finished: true, paginated: false, lastFetchedPage: (fromPage || 1) - 1 }
        : { items: null, finished: true, paginated: false, lastFetchedPage: (fromPage || 1) - 1 };
    }
    // injected=true 表示「服务端本无分页参数、试探注入 page」：默认不视为真分页；
    // 真正是否生效在聚合结束后按「是否翻出首页之外的新商品」判定（见 return 处）
    const injected = !!pageParam.injected;

    const all = [];
    const localSeen = seen || new Set();
    const start = fromPage || 1;
    let firstPageCount = 0; // 首页（本片起点页）的条数，用于判断「试探注入的 page 是否真的生效」
    // 分页重放须使用「未被拦截器包裹」的原始 fetch：否则分页请求会被自身拦截器二次捕获
    // （覆盖模板/误把分页响应当首页缓存），且拦截器 clone 响应可能拖慢/报错。
    // bind(window)：直接取出 window.fetch 引用后裸调用会丢失 this，Chrome 下抛 Illegal invocation
    const rawFetch = (this._origFetch || window.fetch).bind(window);
    let total = 0;
    let finished = false;
    // 实际抓到的最后一页：预算触顶/失败提前 break 时不能按 maxPages 虚报，
    // 否则续搜会从「未抓过的页」之后开始，中间商品永久丢失。
    let lastFetchedPage = start - 1;
    // 聚合代际快照：destroy/cancelRun 递增 _runId 后，本循环立即停止，不再发请求
    const runId = this._runId;
    for (let page = start; page < start + maxPages; page++) {
      if (this._runId !== runId) { finished = false; break; }
      // 请求预算：跨排序轴累计，用完即停；预算触顶不等于末页，finished=false
      // 让外层重置预算后续搜，避免在 ~100 页处把结果误标为「已全部加载」
      if (this._reqCount >= this.MAX_REQUESTS_PER_RUN) {
        this._budgetHit = true;
        finished = false;
        break;
      }
      // 请求节奏：除首个请求外每页间隔，避免高频串行请求被夺宝接口限流
      if (this._reqCount > 0 && this.REQUEST_INTERVAL_MS > 0) {
        await this._sleep(this.REQUEST_INTERVAL_MS);
        // 等待期间可能被销毁：醒来后再确认一次代际，避免多打一枪
        if (this._runId !== runId) { finished = false; break; }
      }
      this._reqCount++;
      const req = this._buildPageRequest(absUrl, tpl, pageParam, page);
      let data;
      try {
        const resp = await rawFetch(req.url, req.options);
        if (!resp.ok) {
          if (page === start) throw new Error(`API请求失败: ${resp.status}`);
          // 中途页网络/限流失败 ≠ 末页：标 unfinished 并回传最后成功页，
          // 外层从失败页重试，避免把剩余页当成已加载完而永久丢失
          finished = false;
          break;
        }
        data = await resp.json();
      } catch (e) {
        if (page === start) throw e;
        // 同上：中途页异常只结束本片，保留已完成页，由外层续搜重试失败页
        finished = false;
        break;
      }
      const items = global.JDSUtils.extractProductsFromResponse(data);
      if (!items.length) { finished = true; break; }
      lastFetchedPage = page;
      if (page === start) firstPageCount = items.length;
      let added = 0;
      for (const it of items) {
        const id = global.JDSUtils.getProductId(it);
        if (id && localSeen.has(id)) continue;
        if (id) localSeen.add(id);
        all.push(it);
        added++;
      }
      total += added;
      // 每聚合完一页即回调，供调用方「边搜边显」（当前结果持续显示、数量持续增长）
      if (onPage) {
        try { onPage({ page, added, total, items: all.slice(all.length - added) }); } catch (e) { /* 回调异常不影响聚合 */ }
      }
      // 整页都是重复项：真实末页（服务端忽略分页参数也会在此终止）
      if (added === 0) { finished = true; break; }
      // 说明：不再用「本页条数 < 首页页大小」提前判末页。接口在末页前也可能返回偏少
      // 的条数（下架/过滤导致），提前终止会吞掉后续页 → 结果不全。
      // 统一靠「空页」与「整页重复」两种确定信号终止，最多多花 1 次请求确认末页。
    }
    // 试探注入的 page 若确实翻出首页之外的新商品 → 视为分页生效
    const paginated = !injected || all.length > firstPageCount;
    return { items: all, finished, paginated, lastFetchedPage };
  };

  // 延时工具 _sleep 见 ./paginator-rules.js
})(window.__JDS__ || (window.__JDS__ = {}));
