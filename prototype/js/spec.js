/* ============================================================
   JD-Auction-Search 原型常量（唯一来源）
   - 与 src/ 实现对齐的数字集中在这里，避免多处手抄漂移
   ============================================================ */
(function (w) {
  'use strict';
  w.JDS = w.JDS || {};
  w.JDS.SPEC = {
    /* 线上实现口径（只读，不参与演示逻辑） */
    PAGE_SIZE: 60,           // src/content：首屏 60 条
    MAX_REQUESTS: 300,       // src/api：单轮聚合请求预算
    SEARCH_FIELDS: 6,        // 名称 / 编号 / 分类 / 品牌 / 店铺 / 标签

    /* 演示专用参数（影响观感，不影响检索结果） */
    DEMO_PAGE: 12,           // 演示批大小：避免 60 张卡把面板撑到几千像素
    RESUME_INTERVAL: 1500,   // 与 src/api 的 RESUME_INTERVAL_MS 一致
    SKELETON_MS: 420,
    FIRST_PAGE_MS: 420,

    HISTORY_KEY: 'jds-prototype-history',
    HISTORY_MAX: 10,
    HISTORY_SEED: ['iPhone', '降噪', '显卡', '折叠屏'],

    THEME_KEY: 'jd-theme',
    THEME_SOURCE_KEY: 'jd-theme-source',

    STATUS_LABELS: { ongoing: '进行中', upcoming: '即将开始', ending: '即将结束' },

    COPY: {
      emptyTitle: '没有找到相关商品',
      emptyDesc: function (kw) { return kw ? '没有匹配「' + kw + '」的商品，换个词或清空筛选再试。' : '当前筛选下没有商品，清空筛选可恢复全部结果。'; },
      emptyAction: '清除搜索',
      emptyAll: '查看全部',
      loading: function (n) { return '正在继续加载 · 已聚合 ' + n + ' 条，结果会持续增加'; },
      stopped: function (n) { return '已停止聚合 · 当前 ' + n + ' 条'; },
      hintStop: '停止',
      hintResume: '继续',
      degraded: '页面提取',
      apiErrorTitle: '接口加载失败',
      apiErrorDesc: '已降级为页面内容提取，结果可能少于完整聚合。'
    }
  };
})(window);
