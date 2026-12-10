// JD-Auction-Search/src/content/resume-search.js v1.6.28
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
    if (this._resumeTimer || this._resumeRunning || this._resumeStopped) return;
    const delay = global.JDSApi.RESUME_INTERVAL_MS || 1500;
    this._resumeTimer = setTimeout(() => {
      this._resumeTimer = null;
      if (!this._inited || this._resumeStopped) return; // 排程后被销毁/被清空搜索：不再发起请求
      // 全量聚合仍在途（预热/首搜/详情页重试）：让位给单飞链路，稍后再排，避免两条链路并行
      if (this._loadPromise || this.state._loadingAll) {
        this._scheduleBackgroundResume();
        return;
      }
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
   * 停止后台续搜：清空定时器并置停止标记，使在途一轮结束后不再排下一轮。
   * 由「清空搜索」触发——面板已隐藏时继续每 1.5 秒翻页只耗流量，用户看不到结果。
   * @private
   */
  enhancer._cancelBackgroundResume = function () {
    this._resumeStopped = true;
    if (this._resumeTimer) { clearTimeout(this._resumeTimer); this._resumeTimer = null; }
  };

  /**
   * 执行一轮后台续搜：从上次续搜起点继续翻页，返回是否需要继续下一轮。
   * @private
   * @returns {Promise<boolean>} true 表示仍未到末页，应继续排程下一轮
   */
  enhancer._resumeRound = async function () {
    // 销毁守卫：destroy 后不再发起任何重放请求
    if (!this._inited) return false;
    // 停止标记（清空搜索）：在途一轮结束后不得再触发后续翻页
    if (this._resumeStopped) return false;
    // 无真实列表模板：后台续搜无数据基础，停止（交由拦截器后续捕获到模板后再触发）
    if (!global.JDSApi._requestTemplate) { this.state.isLoading = false; global.JDSUI.setLoadingHint(false); return false; }
    // 跨轮总页数刹车：接口始终不返空页时兜底终止，避免后台无限续翻
    if ((this._resumeFromPage || 1) > GLOBAL_HARD_MAX) { this.state.isLoading = false; global.JDSUI.setLoadingHint(false); return false; }

    const CHUNK = 20;
    // 本轮真实开始：标记加载中并同步提示（上一轮结束到本轮启动的间隔期也保持提示）
    this.state.isLoading = true;
    if (this.state.searchMode) this._syncLoadingHint();
    // 每开一轮重置请求预算：首轮 300 次用尽后，后续页面仍有额度继续聚合
    global.JDSApi.beginRun();

    // 每轮只翻一个分片（CHUNK 页）：一轮结束即返回，由排程器间隔下一轮，
    // 避免单轮把剩余全部页翻完（页面失去「边搜边显」的节奏，且长时间占用主线程）
    const fromPage = this._resumeFromPage || 1;
    let res;
    try {
      res = await global.JDSApi.loadAllProducts(
        { deep: true, fromPage, onPage: this._resumePageProgress.bind(this) },
        CHUNK
      );
    } catch (e) {
      // 单轮异常：有限重试，避免接口持续 403/断网时每 1.5s 永久重试打爆接口
      if (!this._inited) return false;
      this._resumeFailures = (this._resumeFailures || 0) + 1;
      // 达到上限才真正停止并隐藏提示；未到上限保持加载中，等待下一轮
      if (this._resumeFailures >= 3) {
        this.state.isLoading = false;
        global.JDSUI.setLoadingHint(false);
        this._applyFilterAndUpdate();
        return false;
      }
      this.state.isLoading = true;
      this._applyFilterAndUpdate();
      return true;
    }

    // 响应返回时若已销毁（用户清空/切页）：丢弃本轮结果，不再触碰已移除的面板
    if (!this._inited) return false;
    this._resumeFailures = 0;

    const items = res.items;
    let finished = !!res.finished;
    // 记录下次续搜起点（下一轮从本片尾页之后继续）
    this._resumeFromPage = res.page + 1;

    if (items && items.length) this._mergeProducts(items);
    // 无商品且无分页基础（items=null）：不能分页，继续排程只会每轮空跑，按收尾处理
    if (items === null) finished = true;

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
    if (!this._inited) return;
    if (prog.items && prog.items.length) this._mergeProducts(prog.items);
    if (this.state.searchMode) {
      this._scheduleFilterUpdate();
    } else {
      global.JDSUI.updateResultCount(this.state.products.length);
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));
