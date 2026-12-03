// JD-Auction-Search/src/content/resume-search.js v1.6.19
// 后台持续续搜：一轮聚合未达真正末页时，按间隔在后台继续翻后续页面商品（边搜边显）
// 首轮分片续搜见 ./deep-search.js，搜索编排（过滤/渲染/状态切换）见 ./search.js

(function (global) {
  'use strict';

  global.JDSContent = global.JDSContent || {};
  const enhancer = global.JDSContent.AuctionSearchEnhancer;
  if (!enhancer) return;

  // 跨轮总页数刹车：接口始终不返空页时的兜底终止上限，防止无限续翻打爆接口
  const GLOBAL_HARD_MAX = 200;

  /**
   * 排程一轮后台续搜：单飞守卫，停顿后执行；每轮先重置请求预算，
   * 使后续页面仍有额度；翻到新商品即增量合并并刷新结果面板（边搜边显）。
   * 末页 / 预算触顶 / 无模板 / 销毁时停止。
   * @private
   */
  enhancer._scheduleBackgroundResume = function () {
    if (this._resumeTimer || this._resumeRunning) return;
    const delay = global.JDSApi.RESUME_INTERVAL_MS || 1500;
    this._resumeTimer = setTimeout(() => {
      this._resumeTimer = null;
      if (!this._inited) return; // 排程后被销毁：不再发起请求
      this._resumeRunning = true;
      this._resumeRound()
        // 未达末页则自动排下一轮（此前只跑一轮就停，后台续搜链在此断开）
        .then((more) => {
          this._resumeRunning = false;
          if (more && this._inited) this._scheduleBackgroundResume();
        })
        .catch((e) => {
          this._resumeRunning = false;
          if (global.console && global.console.warn) global.console.warn('[JDS] 后台续搜轮失败：', e && e.message);
        });
    }, delay);
  };

  /**
   * 执行一轮后台续搜：从上次续搜起点继续翻页，返回是否需要继续下一轮。
   * @private
   * @returns {Promise<boolean>} true 表示仍未到末页，应继续排程下一轮
   */
  enhancer._resumeRound = async function () {
    // 销毁守卫：destroy 后不再发起任何重放请求
    if (!this._inited) return false;
    // 无真实列表模板：后台续搜无数据基础，停止（交由拦截器后续捕获到模板后再触发）
    if (!global.JDSApi._requestTemplate) return false;
    // 跨轮总页数刹车：接口始终不返空页时兜底终止，避免后台无限续翻
    if ((this._resumeFromPage || 1) > GLOBAL_HARD_MAX) return false;

    const CHUNK = 20;
    // 每开一轮重置请求预算：首轮 300 次用尽后，后续页面仍有额度继续聚合
    global.JDSApi.beginRun();

    let finished = false;
    let items = null;
    let madeRequest = false;
    let fromPage = this._resumeFromPage || 1;
    // 后台续搜的轮内上界必须与跨轮硬刹车一致：首轮已翻至 120 页时，
    // 后续轮仍应从 121 页继续，直到 GLOBAL_HARD_MAX；旧值 120 会让续搜链直接停摆。
    while (!finished && fromPage <= GLOBAL_HARD_MAX) {
      // 轮内被销毁（用户清空/切页）：立刻收手，不再发起后续分片请求
      if (!this._inited) return false;
      const res = await global.JDSApi.loadAllProducts(
        { deep: true, fromPage, onPage: this._resumePageProgress.bind(this) },
        CHUNK
      );
      madeRequest = true;
      items = res.items;
      finished = res.finished;
      fromPage = res.page + 1;
      // 记录下次续搜起点（下一轮从本片尾页之后继续）
      this._resumeFromPage = fromPage;
      if (global.JDSApi._budgetHit) break;
      if (items === null) break;
      if (!items.length) { finished = true; break; }
    }

    if (items && items.length) this._mergeProducts(items);
    // 无商品且无分页基础（items=null）：不能分页，继续排程只会每轮空跑，按收尾处理
    if (items === null) finished = true;

    // 未发起任何请求（续搜起点已越过单片全局上限）：视为收尾，停止后台续搜
    if (!madeRequest) {
      this.state._allLoaded = true;
      this.state.isLoading = false;
      global.JDSUI.setLoadingHint(false);
      this._applyFilterAndUpdate();
      return false;
    }

    // 真正到达末页 / 跨轮刹车触顶：标记全量就绪，停止后台续搜
    if (finished || (this._resumeFromPage || 1) > GLOBAL_HARD_MAX) {
      this.state._allLoaded = true;
      this.state.isLoading = false;
      global.JDSUI.setLoadingHint(false);
      this._applyFilterAndUpdate();
      return false;
    }

    // 未到末页：刷新当前已聚合结果（边搜边显），继续排程下一轮后台续搜
    this._applyFilterAndUpdate();
    return true;
  };

  /**
   * 续搜轮内逐页进度回调：新商品增量合并，按节流刷新（浏览态只更新计数）
   * @private
   * @param {Object} prog - 分页进度 { items }
   */
  enhancer._resumePageProgress = function (prog) {
    if (prog.items && prog.items.length) this._mergeProducts(prog.items);
    if (this.state.searchMode) {
      this._scheduleFilterUpdate();
    } else {
      global.JDSUI.updateResultCount(this.state.products.length);
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));
