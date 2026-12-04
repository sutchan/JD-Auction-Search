// JD-Auction-Search/src/utils/i18n.js v1.6.24
// 国际化：内置 zh-CN/en 字典（单一来源，按浏览器语言选择）

(function(global) {
  'use strict';

  global.JDSUtils = global.JDSUtils || {};

  // 内置双语兜底字典（简体中文 + 英文）
  const translations = {
    'zh-CN': {
      'searchPlaceholder': '输入商品关键词搜索...',
      'searchButton': '搜索',
      'emptyTitle': '没有找到相关商品',
      'emptyDesc': '换个关键词试试，或清除当前搜索查看全部商品',
      'emptyAction': '清除搜索',
      'historyTitle': '搜索历史',
      'historyClear': '清空',
      'historyEmpty': '暂无搜索历史',
      'countPrefix': '共 ',
      'countSuffix': ' 件',
      'loadingMore': '正在继续加载 · 已聚合 $1 条，结果会持续增加',
      'priceStarting': '起拍',
      'bidCountSuffix': '人已出价',
      'bidNow': '立即出价',
      'countdownEnded': '已结束',
      'countdownStarted': '已开拍',
      'countdownDayUnit': '天',
      'loadMore': '加载更多',
      'loadMoreProgress': '（已显示 $1 / $2）',
      'a11yToolbar': '夺宝搜索工具栏',
      'a11ySearchInput': '搜索商品',
      'a11yClearSearch': '清除搜索',
      'a11yHistoryClear': '清空搜索历史',
      'a11yHistoryDelete': '删除该历史',
      'a11yResultsPanel': '搜索结果',
      'toastApiFailed': 'API加载失败，将依赖页面内容',
      'toastNetworkError': '网络异常，请检查网络连接',
      'toastRequestError': '请求失败，请稍后重试',
      'toastDomExtractFailed': '未能从页面识别商品，可能页面已改版'
    },
    'en': {
      'searchPlaceholder': 'Search products by keyword...',
      'searchButton': 'Search',
      'emptyTitle': 'No matching products',
      'emptyDesc': 'Try another keyword, or clear search to view all products',
      'emptyAction': 'Clear search',
      'historyTitle': 'Search history',
      'historyClear': 'Clear',
      'historyEmpty': 'No search history',
      'countPrefix': '',
      'countSuffix': ' results',
      'loadingMore': 'Loading more · $1 items so far, results keep growing',
      'priceStarting': 'Start',
      'bidCountSuffix': ' bids',
      'bidNow': 'Place bid',
      'countdownEnded': 'Ended',
      'countdownStarted': 'Started',
      'countdownDayUnit': 'd',
      'loadMore': 'Load more',
      'loadMoreProgress': ' ($1 / $2 shown)',
      'a11yToolbar': 'Auction search toolbar',
      'a11ySearchInput': 'Search products',
      'a11yClearSearch': 'Clear search',
      'a11yHistoryClear': 'Clear search history',
      'a11yHistoryDelete': 'Remove this history item',
      'a11yResultsPanel': 'Search results',
      'toastApiFailed': 'API failed to load, falling back to page content',
      'toastNetworkError': 'Network error, please check your connection',
      'toastRequestError': 'Request failed, please try again later',
      'toastDomExtractFailed': 'Failed to recognize products from page, it may have changed'
    }
  };

  // 解析浏览器当前语言 -> 字典键（en / zh-CN）
  function detectLang() {
    let lang = '';
    try {
      if (typeof navigator !== 'undefined') {
        lang = navigator.language || navigator.userLanguage || '';
      }
    } catch (e) { /* 忽略 */ }
    lang = (lang || '').toLowerCase();
    if (lang.indexOf('zh') === 0) return 'zh-CN';
    return 'en';
  }

  /**
   * 占位符替换：把 $1/$2… 依次替换为 substitutions 中的值
   * @private
   * @param {string} text - 含占位符的文案
   * @param {Array<string|number>} subs - 替换值
   * @returns {string}
   */
  function applySubs(text, subs) {
    if (!subs || !subs.length) return text;
    return text.replace(/\$(\d+)/g, (m, i) => {
      const v = subs[Number(i) - 1];
      return v == null ? m : String(v);
    });
  }

  /**
   * 获取文案：内置双语字典（单一来源，按浏览器语言选择 zh-CN / en）
   * 说明：不走 chrome.i18n —— 油猴无该 API；扩展下 default_locale 为 zh_CN，
   * 英文浏览器会被回落成中文，反而不如字典可靠
   * @param {string} key - 文案键
   * @param {Array<string|number>} [substitutions] - 占位符替换值（对应 $1/$2…）
   * @returns {string}
   */
  global.JDSUtils.getMessage = function getMessage(key, substitutions) {
    const subs = Array.isArray(substitutions) ? substitutions
      : (substitutions == null ? [] : [substitutions]);

    const lang = detectLang();
    const dict = translations[lang] || translations['en'];
    if (dict && dict[key] != null) return applySubs(dict[key], subs);

    // 未知键兜底为键名（避免空串）
    return key;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
