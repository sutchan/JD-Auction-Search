// JD-Auction-Search/src/content/deep-search.js v1.6.26
// 深度后台搜索：合并新商品、自动加载（分页重放 + 排序维度深搜 + 边搜边显）
// 搜索编排（过滤/渲染/状态切换）见 ./search.js

(function (global) {
  'use strict';

  global.JDSContent = global.JDSContent || {};
  const enhancer = global.JDSContent.AuctionSearchEnhancer;
  if (!enhancer) return;

  /**
   * 合并新商品到 state.products（去重），供后台增量刷新复用
   * @private
   * @param {Array} products - 新增商品数组
   */
  enhancer._mergeProducts = function (products) {
    if (!products || !products.length) return;
    this.state.products = global.JDSUtils.deduplicateProducts([
      ...this.state.products,
      ...products
    ]);
  };

  /**
   * 自动加载商品（后台深度搜索，分片续搜 + 持续后台翻页）
   * 优先用页面真实请求做分页重放，并开启「排序维度深搜」聚合更多不同商品；
   * 每翻完一页即通过 onPage 回调把新命中增量合并并刷新结果面板（边搜边显）；
   * 若一片翻满仍未到末页，则后台继续下一片续搜；一轮结束后若仍未到真正末页，
   * 由 `_scheduleBackgroundResume` 在后台持续翻后续页面商品（显示当前结果的同时继续搜索）。
   * @private
   */
  enhancer._autoLoadProducts = async function () {
    const isDetail = this._isDetailPage();
    // 标记全局加载中；终点分支负责复位，详情页重试期间保持 true 以展示骨架屏
    this.state.isLoading = true; this.state._loadingAll = true;
    if (this.state.searchMode && typeof this._syncLoadingHint === 'function') this._syncLoadingHint();
    let keepLoading = false;
    const pageProgress = (prog) => {
      // 轮内被销毁（清空/离开页面）：忽略迟到回调，不再触碰已卸掉的 UI
      if (!this._inited) return;
      // 本页新商品增量合并到全局数据，并按节流合并刷新（几十页连翻时避免每页重建整张网格）
      if (prog.items && prog.items.length) this._mergeProducts(prog.items);
      if (this.state.searchMode) {
        this._scheduleFilterUpdate();
      } else {
        // 浏览态：只更新工具栏计数，无需重渲染结果面板
        global.JDSUI.updateResultCount(this.state.products.length);
      }
    };
    try {
      // 分片续搜：每片最多 CHUNK 页；一片翻满未到末页则继续下一片，直到末页或全局上限
      const CHUNK = 20;        // 单片最大翻页次数（减少单次循环占用）
      // 全局续搜上限（防止接口无末页标记时无限续搜）；实际还受 api/index.js 的
      // MAX_REQUESTS_PER_RUN（跨排序轴累计 300 次）约束，二者取先到者
      const GLOBAL_MAX = 120;
      let fromPage = 1;
      let finished = false;
      let items = null;
      while (!finished && fromPage <= GLOBAL_MAX) {
        // 销毁后立即中止后续分片请求：destroy 后不再发重放，也不再操作已销毁的 UI
        if (!this._inited) return false;
        // 优先用页面真实请求做分页重放（多页面搜索的数据基础）
        const res = await global.JDSApi.loadAllProducts({ deep: true, fromPage, onPage: pageProgress }, CHUNK);
        if (!this._inited) return;
        items = res.items;
        finished = res.finished;
        fromPage = res.page + 1;
        // 记录下次后台续搜起点（下一轮从本片尾页之后继续翻）
        this._resumeFromPage = fromPage;
        // 请求预算已打满：继续续片只会空跑（每片都会立即触顶），先收尾已聚合结果
        if (global.JDSApi._budgetHit) break;
        // 无模板/无法分页（items 为 null）：立即结束，交由下方降级
        if (items === null) break;
        // 本片未聚合到任何商品（应已到末页）：终止续搜
        if (!items.length) { finished = true; break; }
      }
      if (items && items.length > 0) {
        // 接口成功聚合到数据：清除先前的「加载失败」标记，恢复正常展示
        this.state._apiFailed = false;
        // 注意：items 只是「本分片」的聚合结果（多分片续搜时每片 ≤ CHUNK 页），
        // 之前的页面已由 onPage(pageProgress) 增量合并进 state.products；
        // 这里必须做并集合并，直接覆盖会把前序分片/拦截器增量全部丢弃（结果不全）
        this._mergeProducts(items);
        if (finished) {
          // 真正到达末页：标记全量就绪，停止后台搜索
          this.state._allLoaded = true;
          this.state.isLoading = false;
          global.JDSUI.setLoadingHint(false);
        } else {
          // 未到真正末页（全局上限/预算耗尽或接口尚未返回末页）：复位重试计数，
          // 由后台续搜循环在停顿后继续翻后续页面商品（显示当前结果的同时持续搜索）
          this._loadRetries = 0;
          this._scheduleBackgroundResume();
        }
        this._applyFilterAndUpdate();
        return;
      }
      // 已有全局数据（拦截器增量捕获），直接刷新展示
      if (this.state.products.length > 0) {
        this.state.isLoading = false;
        // 预算在分片边界耗尽时 items 可能为空，但尚未到末页：继续排程续搜，勿误判完成
        if (global.JDSApi._budgetHit && !finished) { this._loadRetries = 0; this._scheduleBackgroundResume(); }
        this._applyFilterAndUpdate();
        return;
      }

      if (isDetail) {
        // 详情页：保持全局一致，严禁回退“搜索当前页”。
        // 相关拍卖等列表接口可能较晚到达，延时重试一次以拿到全局数据；
        // 仍无则展示空态（与全局搜索一致的空态），不弹错误也不抓当前页 DOM。
        if (!this._detailRetry) {
          this._detailRetry = true;
          // 延时重试期间保持骨架屏：finally 不得把 isLoading 提前复位
          keepLoading = true;
          // 详情页相关拍卖列表接口可能较晚到达：延时 1500ms 重试一次以拿到全局数据
          // 定时器句柄保存下来，destroy 时清理，避免销毁后回调仍执行
          this._detailRetryTimer = setTimeout(() => {
            this._detailRetryTimer = null;
            if (!this._inited) return;
            this._autoLoadProducts();
          }, 1500);
          // 重试进行中：保持 isLoading=true（搜索态将看到骨架屏），先刷新一次展示
          this._applyFilterAndUpdate();
          return;
        }
        // 重试后仍无全局数据：标记接口失败并展示空态，避免骨架屏一直挂着
        this.state._apiFailed = true;
        this.state.isLoading = false;
        this._applyFilterAndUpdate();
        return;
      }

      // 列表页降级：API 全量分页失败后的兜底。
      // 关键：京东夺宝岛列表由 AJAX 渲染，API 失败时「页面 DOM 往往也为空」，
      // 故绝不能把「依赖页面内容」当作唯一退路并就此放弃重试。
      // - 优先保留拦截器已增量捕获到的任何商品（state.products 已有则不覆盖）；
      // - DOM 提取结果作为「补充合并」而非「覆盖替换」；
      // - DOM 也为空且尚无任何数据时：只要未达重试上限，保持加载态等待后续接口恢复
      //   （_handleApiResponse 会在模板/首页数据抵达时重新触发全量重放），而非永久白屏。
      const domProducts = global.JDSDom.extractProductsFromDOM();
      if (domProducts.length > 0) {
        // 合并 DOM 提取结果（含拦截器已捕获数据），去重避免重复计数
        this.state.products = global.JDSUtils.deduplicateProducts([
          ...this.state.products,
          ...domProducts
        ]);
      }

      if (this.state.products.length > 0) {
        // 已有可展示数据（接口增量或 DOM 兜底命中其一）：复位加载态并渲染
        this.state.isLoading = false;
        this._applyFilterAndUpdate();
        return;
      }

      // 接口与 DOM 双双无数据：勿过早放弃。若仍可能拿到接口数据（未耗尽重试），
      // 保持 isLoading=true 让面板显示骨架/加载态，等待后续 _handleApiResponse 恢复；
      // 仅当重试已耗尽且仍无数据时，明确告知用户接口加载失败，由 _applyFilterAndUpdate
      // 在搜索态展示空态（而非白屏）。无论哪种，都不在这里强行结束重试链路。
      if ((this._loadRetries || 0) >= 3) {
        // 重试已耗尽且仍无任何数据：明确标记接口加载失败（不再期待恢复），
        // 由 _applyFilterAndUpdate 在搜索态展示失败空态，而非一直挂骨架屏白等。
        global.JDSUtils.showToast('toastApiFailed');
        this.state._apiFailed = true;
        this.state.isLoading = false;
      }
      // 未达上限：保持 isLoading=true，交给 finally 的 _loadRetries++ 与后续接口恢复
      this._applyFilterAndUpdate();
    } catch (e) {
      if (!this._inited) return; // 销毁后不触碰已移除的面板
      this.state.isLoading = false; // 复位并刷新（降级由上方 DOM 兜底）
      this._applyFilterAndUpdate();
    } finally {
      // 结束本次加载过程（_loadingAll 复位，单飞 Promise 由调用处 .then 清空）
      this.state._loadingAll = false;
      // 销毁后不再刷新已移除的面板，也不标记失败态
      if (this._inited) {
        // 仅当「真正全量成功聚合」时标记完成（_allLoaded=true），此后不再触发整页重放；
        // 失败/未拿到数据时【不】置完成标志，允许拦截器后续捕获到模板或首页数据后
        // 由 _handleApiResponse → _applyFilterAndUpdate 再次触发全量重放（受 _loadRetries<3 限制），
        // 避免首轮因模板未就绪/接口慢而失败 → 永久用残缺数据渲染（搜索结果不全）。
        if (!this.state._allLoaded) {
          this._loadRetries = (this._loadRetries || 0) + 1; // 已排程下一轮续搜时保持 isLoading
          if (!keepLoading && !this._resumeTimer) this.state.isLoading = false;
          // 重试耗尽且依然没有任何数据：必须显式落到「接口失败」空态。
          // 触发条件（search.js 中 <3 才发起加载）在计数自增前判断，若只在上面的
          // 分支里检查 >=3，则第 3 次结束后计数恰好=3、又不会再有第 4 次调用，
          // 空态永远不会置位（面板停在骨架屏）。故在此处收口。
          if (this._loadRetries >= 3 && !this.state.products.length && !this.state._apiFailed) {
            this.state._apiFailed = true;
            global.JDSUtils.showToast('toastApiFailed');
            this._applyFilterAndUpdate();
          }
        }
      }
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));
