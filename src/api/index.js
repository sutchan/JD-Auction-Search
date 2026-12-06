// JD-Auction-Search/src/api/index.js v1.6.28
// API 模块命名空间引导：聚合 interceptor（拦截器）与 paginator（分页重放）

(function(global) {
  'use strict';

  // 各子模块通过 `global.JDSApi = global.JDSApi || {}` 自挂载，
  // 此处初始化共享状态字段。
  global.JDSApi = global.JDSApi || {};
  global.JDSApi._requestTemplate = null;   // 页面真实列表请求模板: { url, method, body, headers, _score }
  global.JDSApi._firstPageProducts = null; // 拦截到的首页商品，作为无法分页时的兜底
  global.JDSApi.MAX_SORT_AXES = 3;         // 排序维度深搜最多尝试的排序值个数（控制请求量）
  // 分页请求节奏与预算：默认每页间隔 220ms、单次聚合最多 300 次请求。
  // 6 个排序轴 × 200 页的理论上限是 1200 次串行请求，无节流时极易触发接口限流/412，
  // 表现为「搜一半不动」，因此必须有节奏与总量双保险。
  global.JDSApi.REQUEST_INTERVAL_MS = 220;
  global.JDSApi.MAX_REQUESTS_PER_RUN = 300;
  // 后台持续续搜：一轮聚合未达真正末页时，下一轮之间的停顿间隔（避免连翻不空跑）；
  // 由 content/deep-search.js 的续搜循环读取。
  global.JDSApi.RESUME_INTERVAL_MS = 1500;

  /**
   * 开启新一轮聚合：重置跨排序轴/跨分片共享的请求计数与预算触顶标记。
   * 分页重放预算按「一轮聚合」计数；后台持续续搜每开一轮先重置预算，
   * 使后续页面商品仍有请求额度（而非首轮 300 次用尽后永久空跑）。
   * @private
   */
  global.JDSApi.beginRun = function beginRun() {
    this._reqCount = 0;
    this._budgetHit = false;
    // 聚合代际：destroy/cancelRun 递增后，在途分页循环据此立即停止发请求
    this._runId = (this._runId || 0) + 1;
    return this._runId;
  };

  /**
   * 取消当前及此前所有聚合代际（destroy 时调用）。
   * 在途 loadAllProducts 循环检测到代际变化后停止，避免销毁后继续请求。
   */
  global.JDSApi.cancelRun = function cancelRun() {
    this._runId = (this._runId || 0) + 1;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
