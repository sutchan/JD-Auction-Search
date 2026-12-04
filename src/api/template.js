// JD-Auction-Search/src/api/template.js v1.6.24
// 列表请求模板管理：URL 打分选优、模板捕获/锁定、首页数据缓存与拍卖 URL 判定
// 网络拦截见 ./interceptor.js，分页重放见 ./paginator.js

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  // 判定为「列表接口」的最低分数：低于该分数的响应不做商品提取，
  // 避免路径恰含 auction 的非列表接口（订单/促销等）被误当商品响应解析
  global.JDSApi.LIST_SCORE_MIN = 6;
  // 候选模板上限：拦截过程中按分数缓存若干「像列表接口」的请求，
  // 当最优模板无法分页重放时，依次回退尝试，提升全量聚合召回
  global.JDSApi.MAX_CANDIDATE_TPL = 5;

  // 同分模板的优先级：带 body 且更完整（参数更多）的模板更能复现分页条件
  const bodyWeight = (tpl) => (tpl && tpl.body != null) ? String(tpl.body).length : 0;

  /**
   * 给请求 URL 打分，越像"列表接口"分数越高，用于挑出最佳模板
   * 对已知拍拍列表 functionId 加权，降低被其它拍卖相关接口误替的风险
   * @private
   * @param {string} url - 请求 URL
   * @returns {number} 分数，0 表示完全不像列表接口
   */
  global.JDSApi._listScore = function _listScore(url) {
    if (!url || typeof url !== 'string') return 0;
    const u = url.toLowerCase();
    let s = 0;
    if (/functionid=paipai\.auction\.list/i.test(u)) s += 20;
    if (u.includes('auction-list')) s += 10;
    if (u.includes('auctionlist')) s += 8;
    if (/\/list(\?|$)/.test(u)) s += 6;
    if (u.includes('auction') && u.includes('list')) s += 6;
    if (u.includes('auction')) s += 3;
    if (u.includes('paimai') || u.includes('paipai')) s += 2;
    return s;
  };

  /**
   * 判断该 URL 的响应是否应作为商品列表数据处理
   * @private
   * @param {string} url - 请求 URL
   * @returns {boolean}
   */
  global.JDSApi._isListResponse = function _isListResponse(url) {
    return this._listScore(url) >= this.LIST_SCORE_MIN;
  };

  /**
   * 记录页面真实发出的拍卖列表请求，作为后续分页重放的模板（避免硬编码端点猜测失败）
   * 按"像不像列表接口"打分，保留分数最高者
   * @private
   * @param {string} url - 请求 URL
   * @param {Object} [options] - 请求配置（method/body/headers）
   */
  global.JDSApi._captureRequestTemplate = function _captureRequestTemplate(url, options) {
    if (!url || typeof url !== 'string') return;
    const score = this._listScore(url);
    if (score === 0) return;
    const tpl = {
      url,
      method: (options && options.method) || 'GET',
      body: options ? options.body : null,
      headers: (options && options.headers) || null,
      _score: score
    };
    // 先无条件记入候选池（按分数保留若干）：即使它不是最优模板、或最优模板已锁定，
    // 后续最优模板无法分页时仍可回退到这些候选，避免「只抓到首页 → 结果不全」
    this._pushCandidateTemplate(tpl);
    // 模板锁定：首次用可成功分页的模板聚合后不再替换，避免后续其它接口（如相关推荐）覆盖正确模板
    if (this._requestTemplateLocked) return;
    const cur = this._requestTemplate;
    // 同分时优先 body 更完整的模板：先前捕获的无 body GET 不能挡住后续带分页参数的 POST
    if (cur && (score < cur._score || (score === cur._score && bodyWeight(tpl) <= bodyWeight(cur)))) return;
    this._requestTemplate = tpl;
  };

  /**
   * 将请求模板按分数插入候选列表（去重 + 上限裁剪），供回退重放使用
   * @private
   * @param {Object} tpl - 请求模板
   */
  global.JDSApi._pushCandidateTemplate = function _pushCandidateTemplate(tpl) {
    if (!this._candidateTemplates) this._candidateTemplates = [];
    const idx = this._candidateTemplates.findIndex(t => t.url === tpl.url && t._score === tpl._score);
    if (idx >= 0) {
      // 同 URL 同分候选只保留参数更完整的一份，避免无 body 版本占位
      if (bodyWeight(tpl) > bodyWeight(this._candidateTemplates[idx])) this._candidateTemplates[idx] = tpl;
      return;
    }
    this._candidateTemplates.push(tpl);
    this._candidateTemplates.sort((a, b) => b._score - a._score);
    if (this._candidateTemplates.length > this.MAX_CANDIDATE_TPL) {
      this._candidateTemplates.length = this.MAX_CANDIDATE_TPL;
    }
  };

  /**
   * 锁定当前列表模板（在 loadAllProducts 首次成功聚合后调用）
   * @private
   */
  global.JDSApi._lockRequestTemplate = function _lockRequestTemplate() {
    this._requestTemplateLocked = true;
  };

  /**
   * 缓存拦截到的首页商品，作为无法分页时的兜底
   * 仅采信"像列表接口"的响应，避免把推荐等其它接口误当首页数据
   * @private
   * @param {string} url - 请求 URL
   * @param {Object} data - 响应数据
   */
  global.JDSApi._captureFirstPage = function _captureFirstPage(url, data) {
    if (!data || !this._isListResponse(url)) return;
    const products = global.JDSUtils.extractProductsFromResponse(data);
    // 保留「条目最多」的首页缓存：先到达的可能是推荐/相关拍卖等小列表，
    // 以先到者为准会把真实首页覆盖掉，导致无法分页时兜底数据偏少（结果不全）
    if (!products.length) return;
    if (this._firstPageProducts && products.length <= this._firstPageProducts.length) return;
    this._firstPageProducts = products;
  };

  /**
   * 判断URL是否是拍卖相关API（放宽主机与路径，尽量捕获页面真实列表接口）
   * 主机白名单放宽到所有京东一级/二级域（*.jd.com），避免列表接口发往
   * auction.jd.com / wq.jd.com / api.jd.com / search.jd.com 等子域时漏捕获，
   * 否则 _requestTemplate 永远为空 → 全量分页失败 → 搜索只剩当前页 → 结果不全。
   * 仅放行京东域，防止拦截/解析第三方站点响应（隐私/安全风险）。
   * @private
   * @param {string} url - 请求 URL
   * @returns {boolean}
   */
  global.JDSApi._isAuctionUrl = function _isAuctionUrl(url) {
    if (!url || typeof url !== 'string') return false;
    // 用 URL 解析取真实 hostname，避免「字符串里出现 .jd.com」的伪造地址通过
    // （例如 https://evil.com/auction?u=.jd.com/ 这类查询串伪装）；相对地址按当前页解析
    let parsed;
    try {
      parsed = new URL(url, location.href);
    } catch (e) {
      return false; // 非法 URL
    }
    const host = parsed.hostname.toLowerCase();
    const hostOk = host === 'jd.com' || host.endsWith('.jd.com');
    const target = (parsed.pathname + parsed.search).toLowerCase();
    const pathOk = target.includes('auction') ||
                   target.includes('paimai') ||
                   target.includes('paipai');
    return hostOk && pathOk;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
