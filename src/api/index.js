// JD-Auction-Search/src/api/index.js v1.6.17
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
})(window.__JDS__ || (window.__JDS__ = {}));
