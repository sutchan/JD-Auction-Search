// ==UserScript==
// @name         京东夺宝岛搜索增强
// @name:en      JD Auction Search
// @namespace    https://github.com/sutchan/JD-Auction-Search
// @version      1.6.28
// @description  京东夺宝岛（拍拍）列表页商品搜索增强：关键词实时过滤、跨页聚合、分类筛选，接口失效自动兜底。让夺宝岛商品一搜即得。
// @description:en Search enhancement for JD auction (paipai) list pages: keyword filter, cross-page aggregation and API fallback.
// @author       Developer
// @license      MIT
// @match        *://1paipai.jd.com/*
// @exclude      *://1paipai.jd.com/search*
// @run-at       document-start
// @noframes
// @grant        none
// @homepageURL  https://github.com/sutchan/JD-Auction-Search
// @supportURL   https://github.com/sutchan/JD-Auction-Search/issues
// @updateURL    https://raw.githubusercontent.com/sutchan/JD-Auction-Search/main/releases/jd-auction-search.user.js
// @downloadURL  https://raw.githubusercontent.com/sutchan/JD-Auction-Search/main/releases/jd-auction-search.user.js
// ==/UserScript==

/* eslint-disable */
(function () {
'use strict';
// 单一命名空间，避免在页面上下文散落多个全局变量
var __JDS__ = window.__JDS__ = window.__JDS__ || {};

// ---- 1/50 src/platform/adapter.js ----
// JD-Auction-Search/src/platform/adapter.js v1.6.28
// 平台适配层：运行环境识别、存储、样式注入、扩展桥接
// 油猴（@grant none）直接运行在页面上下文，可改写页面 fetch/XHR；
// 扩展 content script 在隔离世界，页面请求由 src/platform/bridge.js（MAIN world）回传。

(function (global) {
  'use strict';

  const JDSPlatform = global.JDSPlatform = global.JDSPlatform || {};

  // 环境识别：扩展 content script 有 chrome.runtime.id；油猴没有 chrome 扩展上下文
  JDSPlatform.kind = (function () {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) return 'extension';
    } catch (e) { /* 非扩展环境，忽略 */ }
    return 'userscript';
  })();

  // 存储：统一 localStorage（两环境通用、免 storage 权限、同步）
  // 隐私模式/被禁用/测试桩缺失时回退内存，保证历史功能降级但可用
  const memoryStore = {};
  JDSPlatform.storage = {
    get(key) {
      // 本次会话的内存值优先：localStorage 可读但不可写（配额/隐私模式）时，
      // 先读 localStorage 会拿到旧值，导致刚写入的历史在刷新前读不回来
      if (Object.prototype.hasOwnProperty.call(memoryStore, key)) return memoryStore[key];
      try {
        const v = window.localStorage.getItem(key);
        if (v != null) return v;
      } catch (e) { /* 回退内存 */ }
      return null;
    },
    set(key, value) {
      memoryStore[key] = value;
      try { window.localStorage.setItem(key, value); } catch (e) { /* 回退内存 */ }
    },
    remove(key) {
      delete memoryStore[key];
      try { window.localStorage.removeItem(key); } catch (e) { /* 忽略 */ }
    }
  };

  /**
   * 注入内联样式表（替代 chrome.runtime.getURL + <link>，油猴/扩展通用）
   * @param {string} id - style 元素 id（幂等键）
   * @param {string} cssText - CSS 文本
   */
  JDSPlatform.injectCss = function injectCss(id, cssText) {
    if (!cssText || !document) return;
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = cssText;
    (document.head || document.documentElement).appendChild(style);
  };

  /**
   * 监听 MAIN world 桥接消息（仅扩展环境需要）
   * 桥接脚本回传 { __jdsBridge: 1, type: 'capture', url, template, data }
   * @param {Function} handler - 收到捕获数据后的处理函数
   */
  // 桥接令牌：content 生成并写入 DOM 属性，桥接回传消息时携带。
  // 跨世界无法比较 event.source，令牌用于拒绝同页脚本的盲目伪造。
  const BRIDGE_TOKEN_ATTR = 'data-jds-bridge-token';
  function makeBridgeToken() {
    try {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const buf = new Uint32Array(2);
        crypto.getRandomValues(buf);
        return buf[0].toString(36) + buf[1].toString(36);
      }
    } catch (e) { /* 回退 */ }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function ensureBridgeToken() {
    if (!JDSPlatform._bridgeToken) JDSPlatform._bridgeToken = makeBridgeToken();
    try { document.documentElement.setAttribute(BRIDGE_TOKEN_ATTR, JDSPlatform._bridgeToken); } catch (e) { /* DOM 不可用时降级 */ }
    return JDSPlatform._bridgeToken;
  }

  JDSPlatform.onBridgeMessage = function onBridgeMessage(handler) {
    if (typeof handler !== 'function') return function noop() {};
    const token = ensureBridgeToken();
    const listener = (event) => {
      // 严格同源：空 origin（sandbox / 非标准来源）一律拒绝
      if (!event || event.origin !== location.origin) return;
      const payload = event.data;
      if (!payload || payload.__jdsBridge !== 1 || payload.type !== 'capture') return;
      // 必须携带当前令牌，拒绝同页脚本伪造的 capture
      if (payload.token !== token) return;
      try { handler(payload); } catch (e) { /* 桥接异常不影响页面 */ }
    };
    window.addEventListener('message', listener);
    // 返回解绑函数：destroy 后可重新 init，避免监听器累加
    return function off() { window.removeEventListener('message', listener); };
  };

  /**
   * 请求桥接补发最近的捕获（仅扩展使用）
   * 桥接脚本与 content script 同在 document_start，执行先后无保证：
   * content 挂上监听后调本方法，桥接会把挂监听之前缓存的捕获补发一遍，避免漏掉首屏列表请求。
   */
  JDSPlatform.requestBridgeSnapshot = function requestBridgeSnapshot() {
    if (JDSPlatform.kind !== 'extension') return;
    try {
      window.postMessage({ __jdsBridge: 1, type: 'request-snapshot', token: ensureBridgeToken() }, location.origin);
    } catch (e) { /* 桥接未安装时静默忽略 */ }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 2/50 src/utils/index.js ----
// JD-Auction-Search/src/utils/index.js v1.6.28
// 工具模块命名空间引导：聚合下方子模块（i18n/extract/format/transform/ui-shared）

(function(global) {
  'use strict';

  // 各子模块均通过 `global.JDSUtils = global.JDSUtils || {}` 自挂载，
  // 此处仅确保命名空间存在，子模块加载顺序无关。
  global.JDSUtils = global.JDSUtils || {};
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 3/50 src/utils/i18n.js ----
// JD-Auction-Search/src/utils/i18n.js v1.6.28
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

// ---- 4/50 src/utils/extract.js ----
// JD-Auction-Search/src/utils/extract.js v1.6.28
// 商品基础字段提取：从多态 API 对象中兼容取 id / name / 主图 / 详情链接
// 价格与出价人数相关提取见 ./price.js

(function(global) {
  'use strict';

  global.JDSUtils = global.JDSUtils || {};

  /**
   * 轻量日志：仅在扩展开发/调试态(JDS_DEBUG 或 ?jdsDebug=1)输出，生产环境静默，避免噪音
   * @param {string} msg - 日志消息
   * @param {...*} args - 附加参数
   */
  global.JDSUtils.log = function log(msg, ...args) {
    if (global.JDS_DEBUG || /[?&]jdsDebug=1/.test((window.location && window.location.search) || '')) {
      // eslint-disable-next-line no-console
      console.log('[JD-Auction-Search] ' + msg, ...args);
    }
  };

  // 京东拍拍/夺宝岛 auction.list 接口商品图主域（primaryPic 为 "jfs/..." 相对路径，需拼此前缀）
  // 用 s400x400_ 提升清晰度，避免原 220px 小图被 cover 放大裁切导致主体显示不完整
  const JD_IMG_CDN = 'https://m.360buyimg.com/n1/s400x400_';

  // 安全 URL 白名单：仅 http/https/协议相对/绝对路径，阻断 javascript:/data: 等危险 scheme
  const SAFE_URL_RE = /^(https?:|\/\/|\/)/i;
  // 商品图主机白名单：京东主站与图片 CDN，防止接口数据把图片指向第三方追踪域
  const IMG_HOST_RE = /(^|\.)(jd\.com|360buyimg\.com)$/i;

  /**
   * 校验字符串是否为安全 URL
   * @private
   * @param {*} v - 待校验值
   * @returns {boolean}
   */
  function isSafeUrl(v) {
    return typeof v === 'string' && SAFE_URL_RE.test(v.trim());
  }

  /**
   * 校验商品图 URL：协议安全且主机属于京东主站/图片 CDN
   * 仅校验协议的旧实现会让 //evil.com/track.png 触发第三方请求。
   * @private
   * @param {*} v - 待校验值
   * @returns {boolean}
   */
  function isSafeImageUrl(v) {
    if (!isSafeUrl(v)) return false;
    try {
      const base = (typeof location !== 'undefined' && location.origin) || 'https://1paipai.jd.com';
      const u = new URL(v.trim(), base);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      return IMG_HOST_RE.test(u.hostname);
    } catch (e) {
      return false;
    }
  }

  /**
   * 校验是否为可信商品详情链接：协议 http(s)，且主机属于 jd.com 或当前站点
   * 说明：接口返回的 url 可能被污染为 //evil.com 之类的协议相对跳转，
   * SAFE_URL_RE 单独放行 '//'，对「点击即跳转」的详情链接还需收紧主机范围
   * @private
   * @param {*} v - 待校验值
   * @returns {boolean}
   */
  function isSafeDetailUrl(v) {
    if (!isSafeUrl(v)) return false;
    try {
      const u = new URL(v.trim(), (typeof location !== 'undefined' && location.origin) || 'https://1paipai.jd.com');
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      if (/^([\w-]+\.)*jd\.com$/i.test(u.hostname)) return true;
      return typeof location !== 'undefined' && u.origin === location.origin;
    } catch (e) {
      return false;
    }
  }

  /**
   * 从多个可能的字段中获取商品ID
   * @param {Object} product - 商品对象
   * @returns {string|number|null} 商品ID
   */
  global.JDSUtils.getProductId = function getProductId(product) {
    if (!product || typeof product !== 'object') return null;
    // 只接受非空字符串 / 有效数字：对象 id 会让卡片 id 变成 [object Object]，
    // 也使过滤集合与原生卡片 id 永远无法命中
    for (const key of ['id', 'skuId', 'productId', 'auctionId']) {
      const v = product[key];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
    }
    return null;
  };

  /**
   * 从多个可能的字段中获取商品名称
   * @param {Object} product - 商品对象
   * @returns {string} 商品名称
   */
  global.JDSUtils.getProductName = function getProductName(product) {
    if (!product || typeof product !== 'object') return '';
    // 接口偶尔返回数值型 name：统一转字符串，避免下游 .toLowerCase() 抛错中断过滤
    const name = product.name || product.title || product.productName || '';
    return name == null ? '' : String(name);
  };

  /**
   * 从多个可能字段中获取商品主图 URL
   * 兼容京东拍卖常见字段；仅允许安全 scheme，防止注入 javascript:/data: 等
   * @param {Object} product - 商品对象
   * @returns {string|null}
   */
  global.JDSUtils.getProductImage = function getProductImage(product) {
    if (!product || typeof product !== 'object') return null;
    const candidates = [
      product.imageUrl, product.imgUrl, product.picUrl, product.image,
      product.img, product.picture, product.pic, product.skuImg,
      product.coverUrl, product.thumbUrl, product.photo, product.imagePath,
      product.primaryPic
    ];
    // "jfs/..." 为京东图片相对路径，需拼 CDN 前缀
    const toCdn = (v) => (typeof v === 'string' && /^jfs\//i.test(v.trim()))
      ? JD_IMG_CDN + v.trim() : null;
    for (const c of candidates) {
      if (isSafeImageUrl(c)) return c.trim();
      if (Array.isArray(c) && c.length && isSafeImageUrl(c[0])) return c[0].trim();
      const cdn = toCdn(c);
      if (cdn) return cdn;
    }
    if (product.image && typeof product.image === 'object' && isSafeImageUrl(product.image.url)) {
      return product.image.url.trim();
    }
    return null;
  };

  /**
   * 从多个可能字段中获取商品详情链接，并做协议白名单校验
   * 无显式链接时按京东拍卖惯例回退为 {origin}/auction-detail/{id}
   * @param {Object} product - 商品对象
   * @returns {string|null}
   */
  global.JDSUtils.getProductUrl = function getProductUrl(product) {
    if (!product || typeof product !== 'object') return null;
    const candidates = [
      product.url, product.link, product.detailUrl, product.href,
      product.productUrl, product.itemUrl, product.jumpUrl
    ];
    for (const c of candidates) {
      // 详情链接会直接作为卡片 href：除协议白名单外还需主机白名单（仅 jd.com / 当前站点）
      if (isSafeDetailUrl(c)) return c.trim();
    }
    const id = this.getProductId(product);
    if (id) {
      // 回退详情链接基于当前站点 host 拼接，避免硬编码 1paipai 在 paipai/paimai 等子域下 404
      const origin = (typeof location !== 'undefined' && location.origin) ? location.origin : 'https://1paipai.jd.com';
      return `${origin}/auction-detail/${encodeURIComponent(String(id))}`;
    }
    return null;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 5/50 src/utils/price.js ----
// JD-Auction-Search/src/utils/price.js v1.6.28
// 价格解析与提取：现价/原价/出价人数的多态字段兼容、分单位归一与文本解析
// 商品基础字段（id/name/image/url）提取见 ./extract.js

(function(global) {
  'use strict';

  global.JDSUtils = global.JDSUtils || {};

  // 疑似「分」单位阈值：无小数且大于该值的整数视为分，÷100 还原为元
  const CENT_THRESHOLD = 100000;

  /**
   * 宽松数值转换：数字直接采用，字符串剥离非数字字符后 parseFloat
   * @private
   * @param {*} v - 原始值
   * @returns {number|null} 无法解析返回 null
   */
  function toNum(v) {
    if (typeof v === 'number' && isFinite(v)) return v;
    if (typeof v === 'string') {
      const n = parseFloat(v.replace(/[^\d.]/g, ''));
      return isFinite(n) ? n : null;
    }
    return null;
  }

  /**
   * 整数转换（用于人数等计数字段）
   * @private
   * @param {*} v - 原始值
   * @returns {number|null}
   */
  function toInt(v) {
    if (typeof v === 'number' && isFinite(v)) return Math.round(v);
    if (typeof v === 'string') {
      const n = parseInt(v.replace(/[^\d]/g, ''), 10);
      return isFinite(n) ? n : null;
    }
    return null;
  }

  /**
   * 单位归一：京东部分接口 price 以「分」为单位（如 128800 表示 1288.00 元），
   * 数值过大（>100000 且为整数）疑似分，÷100 还原为元，避免显示成十几万
   * @private
   * @param {*} v - 原始值
   * @returns {number|null}
   */
  function normalize(v) {
    const n = toNum(v);
    if (n === null || n <= 0) return n;
    return (Number.isInteger(n) && n > CENT_THRESHOLD) ? n / 100 : n;
  }

  /**
   * 从多个可能字段中获取商品价格，统一归一为数值（单位：元）
   * 现价优先 currentPrice；未开拍（currentPrice 为 null）时回退起拍价 startPrice。
   * 注意：maxPrice/cappedPrice 为封顶/参考价，不可作为现价。
   * @param {Object} product - 商品对象
   * @returns {number}
   */
  global.JDSUtils.getProductPrice = function getProductPrice(product) {
    if (!product || typeof product !== 'object') return 0;
    // currentPrice 必须与注释一致保持最高优先级：price 在部分接口里是参考价，
    // 放在前面会把参考价当成现价展示
    const flat = [
      product.currentPrice, product.price, product.startPrice,
      product.auctionPrice, product.realPrice, product.salePrice,
      product.nowPrice, product.finalPrice, product.minPrice
    ];
    for (const f of flat) {
      const n = normalize(f);
      if (n !== null && n >= 0) return n;
    }
    if (product.price && typeof product.price === 'object') {
      const n = normalize(product.price.currentPrice ?? product.price.price ?? product.price.value);
      if (n !== null && n >= 0) return n;
    }
    if (product.priceInfo) {
      // 嵌套字段同样可能是「分」单位，统一走 normalize 而非 toNum
      const n = normalize(product.priceInfo.currentPrice ?? product.priceInfo.price);
      if (n !== null && n >= 0) return n;
    }
    // 最后兜底：常规价格字段全缺失时，谨慎回退封顶/参考价(cappedPrice/maxPrice)，
    // 避免出现「¥0」空价卡片；调用方(products.js)会据 currentPrice 是否存在区分
    // 「起拍」与「封顶」语义，此处仅保证有值可显示。
    const fallback = normalize(product.cappedPrice) ?? normalize(product.maxPrice);
    if (fallback !== null && fallback >= 0) return fallback;
    return 0;
  };

  /**
   * 从多个可能字段中获取商品原价（市场价/参考价/封顶价），统一归一为数值（单位：元）
   * 仅作兼容提取；是否展示由渲染层判断（高于现价才划线展示，避免与现价重复）
   * @param {Object} product - 商品对象
   * @returns {number}
   */
  global.JDSUtils.getProductOriginalPrice = function getProductOriginalPrice(product) {
    if (!product || typeof product !== 'object') return 0;
    // 原价(划线参考价)：京东拍拍接口对应 cappedPrice(页面 class=origin-price)；
    // 其次 maxPrice、以及常见多态字段作为兼容兜底。startPrice 起拍价不作原价。
    const flat = [
      product.cappedPrice, product.maxPrice,
      product.marketPrice, product.originalPrice, product.originPrice,
      product.refPrice, product.referencePrice, product.listPrice,
      product.highPrice
    ];
    for (const f of flat) {
      const n = normalize(f);
      if (n !== null && n >= 0) return n;
    }
    if (product.priceInfo) {
      const n = normalize(product.priceInfo.marketPrice ??
        product.priceInfo.originalPrice ?? product.priceInfo.refPrice ??
        product.priceInfo.cappedPrice);
      if (n !== null && n >= 0) return n;
    }
    return 0;
  };

  /**
   * 从多个可能字段中获取商品出价人数（报名/参拍人数），统一归一为整数
   * @param {Object} product - 商品对象
   * @returns {number}
   */
  global.JDSUtils.getProductBidCount = function getProductBidCount(product) {
    if (!product || typeof product !== 'object') return 0;
    // 出价人数：京东拍拍接口对应 recordCount(出价记录数)；其余为兼容多态兜底
    const flat = [
      product.recordCount,
      product.bidCount, product.bidNum, product.bidderCount, product.bidUserCount,
      product.offerCount, product.applyNum, product.applyCount,
      product.joinCount, product.personCount, product.signUpCount
    ];
    for (const f of flat) {
      const n = toInt(f);
      if (n !== null && n >= 0) return n;
    }
    return 0;
  };

  /**
   * 从价格/金额文本解析为数值（单位：元），统一处理千分位、多小数点与分单位
   * 兼容 "¥1,288.00" / "1,288.00" / "128800"(分) / "1288.00" 等形态；
   * 去除所有非数字/小数点字符后，按最右小数点拆分整数与小数，再归一疑似「分」的大整数。
   * @param {string|number} raw - 原始价格文本或数值
   * @returns {number} 解析后的元单位数值，无法解析返回 0
   */
  global.JDSUtils.parsePrice = function parsePrice(raw) {
    if (typeof raw === 'number') {
      if (!isFinite(raw) || raw <= 0) return 0;
      return (Number.isInteger(raw) && raw > CENT_THRESHOLD) ? raw / 100 : raw;
    }
    if (typeof raw !== 'string') return 0;
    // 去掉千分位逗号与所有非数字/小数点字符
    const cleaned = raw.replace(/,/g, '').replace(/[^\d.]/g, '');
    if (!cleaned) return 0;
    // 多小数点（如 "1.288.00"）仅保留最后一个作为小数分隔符
    const dotIdx = cleaned.lastIndexOf('.');
    let intPart = dotIdx < 0 ? cleaned : cleaned.slice(0, dotIdx);
    let decPart = dotIdx < 0 ? '' : cleaned.slice(dotIdx + 1);
    if (decPart.includes('.')) decPart = decPart.replace(/\./g, '');
    intPart = intPart.replace(/\D/g, '');
    if (!intPart) return 0;
    const n = Number(decPart ? `${intPart}.${decPart}` : intPart);
    if (!isFinite(n) || n <= 0) return 0;
    // 疑似分单位：无小数且 >100000 的整数视为「分」→ 还原为元
    return (decPart === '' && Number.isInteger(n) && n > CENT_THRESHOLD) ? n / 100 : n;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 6/50 src/utils/format.js ----
// JD-Auction-Search/src/utils/format.js v1.6.28
// 文本格式化工具：HTML 转义与价格格式化

(function(global) {
  'use strict';

  global.JDSUtils = global.JDSUtils || {};

  /**
   * HTML 转义，防止商品字段注入破坏卡片布局或造成 XSS
   * @param {string} str
   * @returns {string}
   */
  global.JDSUtils.escapeHtml = function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  /**
   * 格式化价格：整数不带小数，小数保留两位
   * @param {number} n
   * @returns {string}
   */
  global.JDSUtils.formatPrice = function formatPrice(n) {
    const num = Number(n);
    // 非有限数（NaN/Infinity/undefined）兜底为 0，避免卡片显示 "NaN"
    if (!isFinite(num)) return '0';
    return num.toLocaleString('zh-CN', {
      minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
      maximumFractionDigits: 2
    });
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 7/50 src/utils/transform.js ----
// JD-Auction-Search/src/utils/transform.js v1.6.28
// 响应转换：从多态 API 响应中提取商品数组并去重

(function(global) {
  'use strict';

  global.JDSUtils = global.JDSUtils || {};

  /**
   * 从API响应中提取商品列表
   * @param {Object} data - API响应数据
   * @returns {Array} - 商品数组
   */
  global.JDSUtils.extractProductsFromResponse = function extractProductsFromResponse(data) {
    if (!data) return [];

    if (Array.isArray(data)) {
      return data;
    }

    if (typeof data !== 'object') return [];

    // 先尝试已知顶层键：取「最像商品列表」的那个数组，而不是第一个数组。
    // 旧实现遇到 data 键是数组但不是商品（如 banner/推荐位）会直接返回，导致整页商品丢失
    const possibleKeys = ['data', 'result', 'list', 'products', 'items', 'auctions', 'goodsList'];
    let best = null;
    let bestScore = -1;
    for (const key of possibleKeys) {
      const val = data[key];
      if (Array.isArray(val) && val.length && this._isProductLike(val[0])) {
        const score = this._productsArrayScore(val);
        if (score > bestScore) { best = val; bestScore = score; }
      }
    }
    if (best) return best;

    // 兜底：有界递归查找“商品对象数组”，兼容 {data:{list}} / {result:{list}} / {data:{data:{goodsList}}} 等嵌套结构。
    // 深度放宽到 6：京东部分接口把列表包在 data.result.page.list 之类的多层结构中，4 层会漏掉 → 结果不全
    const found = this._findProductsArray(data, 6);
    return found || [];
  };

  /**
   * 有界递归查找最大的“商品对象数组”
   * 取元素最多者，避免 breadcrumbs/categories 等含 name 的数组排在商品列表前时误匹配；
   * 仅接受元素为含名称/id 字段的对象的数组，避免误匹配字符串/数字数组
   * @private
   * @param {Object} node - 当前遍历节点
   * @param {number} depth - 剩余递归深度（防止超大响应栈溢出）
   * @returns {Array|null}
   */
  global.JDSUtils._findProductsArray = function _findProductsArray(node, depth) {
    if (depth <= 0 || !node || typeof node !== 'object') return null;
    let best = null;
    let bestScore = -1;
    for (const key of Object.keys(node)) {
      const val = node[key];
      if (Array.isArray(val) && val.length && this._isProductLike(val[0])) {
        // 评分：电商字段越丰富（含价格/出价/图片）越像商品列表，优先于仅含 name 的推荐/分类数组；
        // 元素数量作为次要权重（商品列表通常远大于面包屑/分类）
        const score = this._productsArrayScore(val);
        if (score > bestScore) { best = val; bestScore = score; }
      } else if (val && typeof val === 'object') {
        const r = this._findProductsArray(val, depth - 1);
        if (r && r !== best) {
          const score = this._productsArrayScore(r);
          if (score > bestScore) { best = r; bestScore = score; }
        }
      }
    }
    return best;
  };

  /**
   * 给候选商品数组打分：电商字段越全、命中比例越高分数越高（区分商品列表与推荐/分类数组）
   * @private
   */
  global.JDSUtils._productsArrayScore = function _productsArrayScore(arr) {
    const sample = arr.slice(0, 10);
    let score = 0;
    const commerceKeys = ['price', 'currentPrice', 'startPrice', 'image', 'imageUrl',
      'imgUrl', 'picUrl', 'url', 'link', 'bidCount', 'recordCount', 'bidNum'];
    let hit = 0;
    for (const item of sample) {
      if (!item || typeof item !== 'object') continue;
      let itemScore = 0;
      if (item.id || item.skuId || item.productId || item.auctionId) itemScore += 3;
      if (item.name || item.title || item.productName) itemScore += 1;
      for (const k of commerceKeys) {
        if (item[k] !== undefined && item[k] !== null && item[k] !== '') { itemScore += 2; break; }
      }
      if (itemScore > 0) hit++;
    }
    const ratio = sample.length ? hit / sample.length : 0;
    // 命中比例为主（0~1 → 0~100），元素数量为次（对数，避免推荐数组偶发偏多误选）
    score = Math.round(ratio * 100) + Math.log10(arr.length + 1) * 2;
    return score;
  };

  /**
   * 判断是否为“商品对象”
   * 优先要求含 id 类字段；否则要求同时含名称与电商字段（价格/主图/链接），
   * 以区分面包屑（仅 name）、分类（仅 name）等非商品对象
   * @private
   * @param {*} item
   * @returns {boolean}
   */
  global.JDSUtils._isProductLike = function _isProductLike(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const hasId = item.id || item.skuId || item.productId || item.auctionId;
    if (hasId) return true;
    const hasName = item.name || item.title || item.productName;
    const hasCommerce = item.price || item.image || item.imageUrl ||
      item.imgUrl || item.picUrl || item.url || item.link;
    return !!(hasName && hasCommerce);
  };

  /**
   * 同 ID 商品的易变字段清单：后到的捕获（翻页/刷新/竞价推送）应覆盖先到的快照
   * 名称、图片、链接等稳定字段不在此列，避免接口偶发空值把正确信息冲掉
   */
  const FRESH_FIELDS = [
    'currentPrice', 'price', 'startPrice', 'cappedPrice', 'priceInfo',
    'recordCount', 'bidCount', 'bidNum', 'bidderCount', 'bidUserCount',
    'offerCount', 'applyNum', 'applyCount', 'joinCount', 'personCount', 'signUpCount',
    'status', 'statusText', 'auctionStatus', 'timeText', 'timeLeft', 'remainTime', 'endTime'
  ];

  /**
   * 用后到的同 ID 商品刷新易变字段（价格、出价人数、倒计时、状态）
   * @private
   * @param {Object} prev - 已收录商品
   * @param {Object} next - 新捕获的同 ID 商品
   * @returns {Object} 刷新后的商品（无变化时返回原对象，避免无谓复制）
   */
  global.JDSUtils._mergeFreshFields = function _mergeFreshFields(prev, next) {
    let merged = null;
    for (const key of FRESH_FIELDS) {
      const v = next[key];
      if (v === undefined || v === null || v === '') continue;
      if (prev[key] === v) continue;
      if (!merged) merged = { ...prev };
      merged[key] = v;
    }
    return merged || prev;
  };

  /**
   * 去重商品列表
   * 同 ID 重复项保留首次出现的位置，但用后到数据的易变字段刷新价格/出价人数/倒计时——
   * 旧实现「首条即定稿」，拍卖价格与出价人数在翻页、竞价推送后永不更新。
   * @param {Array} products - 商品数组
   * @returns {Array} - 去重（并刷新易变字段）后的数组
   */
  global.JDSUtils.deduplicateProducts = function deduplicateProducts(products) {
    const indexByKey = new Map();
    const out = [];
    for (const product of products) {
      if (!product || typeof product !== 'object') continue;
      const id = this.getProductId(product);
      // 有 id 用 id 去重（精确）；无 id 的商品（接口部分对象不带 id 字段）不能用「无 id 即丢弃」，
      // 否则会被整条静默丢失 → 搜索结果不全。改用内容指纹（名称+价格+主图）兜底去重，
      // 既避免重复渲染，又不误杀真实无 id 商品。
      const key = id != null
        ? 'id:' + id
        : 'fp:' + [
            this.getProductName(product) || '',
            this.getProductPrice(product) || '',
            this.getProductImage(product) || ''
          ].join('|');
      if (!indexByKey.has(key)) {
        indexByKey.set(key, out.length);
        out.push(product);
        continue;
      }
      const idx = indexByKey.get(key);
      out[idx] = this._mergeFreshFields(out[idx], product);
    }
    return out;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 8/50 src/utils/ui-shared.js ----
// JD-Auction-Search/src/utils/ui-shared.js v1.6.28
// UI 共享能力：Toast 反馈、样式注入、Shadow DOM 查询

(function(global) {
  'use strict';

  global.JDSUtils = global.JDSUtils || {};

  /**
   * 显示提示消息 — sonner 风格 Toast（图标 + 消息 + 自动堆叠）
   * @param {string} key - 翻译键或直接消息内容
   * @param {string} [type='info'] - toast 类型: success | error | info
   */
  global.JDSUtils.showToast = function showToast(key, type = 'info') {
    const translationKeys = ['toastApiFailed', 'toastNetworkError', 'toastRequestError', 'toastDomExtractFailed'];
    const message = translationKeys.includes(key) ? global.JDSUtils.getMessage(key) : key;

    // success/error/info 对应的 SVG 图标
    const icons = {
      success: '<svg class="jds-toast-icon" viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg>',
      error: '<svg class="jds-toast-icon" viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/>' +
        '<path d="M15 9l-6 6M9 9l6 6"/></svg>',
      info: '<svg class="jds-toast-icon" viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/>' +
        '<path d="M12 16v-4M12 8h.01"/></svg>'
    };

    if (key === 'toastApiFailed') type = 'error';

    let stack = document.querySelector('.jds-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'jds-toast-stack';
      stack.className = 'jds-toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
      // Toast 窗口对齐左侧结果栏：左缘与结果面板同列，无面板时回退为居中
      global.JDSUtils.positionToastStack(stack);
    }
    // 面板可能在上一条 Toast 之后打开/关闭/改变宽度：每次显示前重新对齐
    global.JDSUtils.positionToastStack(stack);

    const toast = document.createElement('div');
    toast.className = `jds-toast jds-toast-${type}`;
    // 文案转义后注入，防御潜在 HTML 注入（纵深防御）
    const safeMessage = global.JDSUtils.escapeHtml(message);
    toast.innerHTML = `${icons[type] || icons.info}<span>${safeMessage}</span>`;
    stack.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('is-show'));
    setTimeout(() => {
      toast.classList.remove('is-show');
      setTimeout(() => toast.remove(), 300);
    }, 2500);
  };

  /**
   * 定位 Toast 堆叠容器 — 左缘对齐可见的左侧结果面板列，否则居中
   * 结果面板由 host.js 对齐原生列表宽度（left/width），此处复用同一 left 值，
   * 使日志窗口与左侧商品列视觉对齐；无可见面板时回退为屏幕居中。
   * @param {HTMLElement} stack - .jds-toast-stack 容器
   */
  global.JDSUtils.positionToastStack = function positionToastStack(stack) {
    if (!stack) return;
    const panel = document.querySelector('#jds-results-host .jds-results-panel.is-visible');
    if (panel) {
      const rect = panel.getBoundingClientRect();
      stack.style.left = Math.round(rect.left) + 'px';
      stack.style.right = 'auto';
      stack.style.transform = 'none';
    } else {
      stack.style.left = '50%';
      stack.style.right = 'auto';
      stack.style.transform = 'translateX(-50%)';
    }
  };

  // Toast 组件样式（内联注入，两环境通用；不依赖 web_accessible_resources）
  // 维护约定：:root 令牌须与 src/ui/tokens.js 的 _getTokensCss 保持一致
  const TOAST_CSS = `
:root {
  --jds-foreground: #18181b;
  --jds-background: #ffffff;
  --jds-primary: #e1251b;
  --jds-success: #16a34a;
  --jds-destructive: #dc2626;
  --jds-info: #2563eb;
  --jds-shadow-lg: 0 10px 24px -4px rgb(24 24 27 / 0.10), 0 4px 8px -4px rgb(24 24 27 / 0.06);
  --jds-radius-full: 9999px;
  --jds-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --jds-dur-base: 0.2s;
}
.jds-toast-stack {
  position: fixed;
  bottom: 32px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1000001;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.jds-toast {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 22px;
  background: var(--jds-foreground);
  color: var(--jds-background);
  border-radius: var(--jds-radius-full);
  font-size: 14px;
  font-weight: 500;
  box-shadow: var(--jds-shadow-lg);
  transform: translateY(20px);
  opacity: 0;
  pointer-events: auto;
  transition: all var(--jds-dur-base) var(--jds-ease-spring);
  max-width: 90vw;
}
.jds-toast.is-show { transform: translateY(0); opacity: 1; }
.jds-toast-icon { width: 16px; height: 16px; flex-shrink: 0; }
.jds-toast-success .jds-toast-icon { color: #4ade80; }
.jds-toast-error .jds-toast-icon { color: #f87171; }
.jds-toast-info .jds-toast-icon { color: #60a5fa; }
@media (max-width: 768px) {
  .jds-toast-stack { bottom: 16px; }
  .jds-toast { font-size: 12px; padding: 10px 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .jds-toast { transition-duration: 0.01ms; }
}
`;

  /**
   * 注入 Toast 样式（幂等）— 用内联 <style> 替代 chrome.runtime.getURL，
   * 油猴与扩展两种运行形态共用同一实现
   */
  global.JDSUtils.injectToastStyles = function injectToastStyles() {
    if (global.JDSPlatform && typeof global.JDSPlatform.injectCss === 'function') {
      global.JDSPlatform.injectCss('jds-toast-style', TOAST_CSS);
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 9/50 src/telemetry/index.js ----
// JD-Auction-Search/src/telemetry/index.js v1.6.28
// 匿名遥测命名空间：挂在唯一全局 window.__JDS__ 下的 JDSTelemetry（不额外暴露第二个全局）
// 开关、运行时版本与 emit 入口；事件白名单见 ./schema.js，环形缓冲见 ./buffer.js，出站见 ./transport.js

(function (global) {
  'use strict';

  const T = global.JDSTelemetry = global.JDSTelemetry || {};

  // 运行时版本：唯一源为根 VERSION；本字面量是文本派生物，由 scripts/version.js 同步与校验
  T.VERSION = '1.6.28';
  // 上报端点：留空即「零出站」。本阶段（T-PROD-001~004）只接通链路，端点随 T-PROD-019 配置
  T.ENDPOINT = '';
  // 开关存 localStorage，默认关闭：先有设置面板（011）与隐私政策（301），再默认开启
  T.STORAGE_KEY = 'jds_telemetry';
  T.QUEUE_KEY = 'jds_telemetry_q';
  T.BATCH_SIZE = 20;
  T.FLUSH_MS = 5000;
  T.MAX_BYTES = 512;

  /**
   * 是否允许采集：默认关闭，仅在用户显式开启后为真。
   * 存储不可用（隐私模式/配额满）时按关闭处理，宁可少采不误采。
   * @returns {boolean}
   */
  T.isEnabled = function isEnabled() {
    try {
      const storage = global.JDSPlatform && global.JDSPlatform.storage;
      return !!storage && storage.get(T.STORAGE_KEY) === '1';
    } catch (e) {
      return false;
    }
  };

  /**
   * 切换采集开关；关闭时立即清空待发队列，避免残留事件随后续会话发出。
   * @param {boolean} on
   */
  T.setEnabled = function setEnabled(on) {
    try {
      const storage = global.JDSPlatform && global.JDSPlatform.storage;
      if (storage) storage.set(T.STORAGE_KEY, on ? '1' : '0');
    } catch (e) { /* 存储不可用：保持关闭，不抛错影响搜索主流程 */ }
    if (!on) {
      if (typeof T.clear === 'function') T.clear();
      if (typeof T.cancelFlush === 'function') T.cancelFlush();
    }
  };

  /**
   * 采集一个事件：白名单过滤 → 体积裁剪 → 入队 → 排程发送。
   * 任何异常都在此吞掉——埋点绝不能影响搜索主链路。
   * @param {string} type - 事件名（必须已在 schema 登记）
   * @param {Object} [fields] - 原始字段，未登记字段会被丢弃
   * @returns {Object|null} 实际入队的事件；未开启或非法时为 null
   */
  T.emit = function emit(type, fields) {
    try {
      if (!T.isEnabled()) return null;
      if (typeof T.sanitize !== 'function' || typeof T.push !== 'function') return null;
      const ev = T.sanitize(type, fields);
      if (!ev) return null;
      ev.v = T.VERSION;
      ev.k = (global.JDSPlatform && global.JDSPlatform.kind) || 'userscript';
      // 兜底裁剪：白名单字段本身很短，正常不会触顶；仍超限则先丢可选元信息
      if (JSON.stringify(ev).length > T.MAX_BYTES) delete ev.k;
      if (JSON.stringify(ev).length > T.MAX_BYTES) return null;
      T.push(ev);
      if (typeof T.scheduleFlush === 'function') T.scheduleFlush();
      return ev;
    } catch (e) {
      return null;
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 10/50 src/telemetry/schema.js ----
// JD-Auction-Search/src/telemetry/schema.js v1.6.28
// 事件 schema：白名单登记 + 值域收敛 + 自由文本哈希，确保任何字段都不携带可识别信息

(function (global) {
  'use strict';

  const T = global.JDSTelemetry = global.JDSTelemetry || {};

  // 允许上报的事件及其字段：只收「枚举 / 计数 / 布尔 / 短标识」。
  // 未登记的事件名直接丢弃——禁止随手新增带自由文本的事件。
  T.EVENTS = {
    // 会话开始：kind=extension|userscript，browser 为粗粒度枚举，lang 为语言码
    session_start: ['kind', 'browser', 'lang'],
    // 注入结果：ok 是否成功挂载，page=列表页类型，reason=失败原因码
    inject: ['ok', 'page', 'reason'],
    // 聚合指标：pages 页面数、outcome=ok|empty|partial|abort、axis 排序轴
    aggregate: ['pages', 'outcome', 'axis'],
    // 性能点位：firstPaint 毫秒桶、bucket 分位标记
    perf: ['firstPaint', 'bucket'],
    // 异常：code 错误码、phase 阶段、hash 原始信息哈希（不可逆）
    error: ['code', 'phase', 'hash']
  };

  // 值域规则：只接受纯标识符（无空格、斜杠、冒号），因此 URL/关键词/商品名一律进不来
  const ID_RE = /^[A-Za-z0-9_.+-]{1,24}$/;
  const MAX_NUMBER = 1000000;

  /**
   * 收敛单个值：非法类型或越界一律返回 undefined（调用方据此丢弃该字段）。
   * @param {*} value
   * @returns {string|number|boolean|undefined}
   */
  function safeValue(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!isFinite(value)) return undefined;
      const n = Math.round(value);
      return Math.abs(n) <= MAX_NUMBER ? n : undefined;
    }
    if (typeof value === 'string') return ID_RE.test(value) ? value : undefined;
    return undefined;
  }

  /**
   * 按白名单清洗一个事件；事件名未登记时返回 null。
   * @param {string} type
   * @param {Object} [fields]
   * @returns {Object|null}
   */
  T.sanitize = function sanitize(type, fields) {
    // 必须走自有属性判断：否则 'constructor'/'toString' 等原型链属性会被当成合法事件
    if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(T.EVENTS, type)) return null;
    const keys = T.EVENTS[type];
    const src = fields || {};
    const out = { t: type };
    for (let i = 0; i < keys.length; i++) {
      const v = safeValue(src[keys[i]]);
      if (v !== undefined) out[keys[i]] = v;
    }
    return out;
  };

  /**
   * FNV-1a 32 位哈希（base36）：用于把错误信息压成不可逆短标识。
   * 截断 200 字符以限制输入规模，避免超长消息拖慢主流程。
   * @param {*} text
   * @returns {string}
   */
  T.hash = function hash(text) {
    const s = String(text == null ? '' : text).slice(0, 200);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 11/50 src/telemetry/codes.js ----
// JD-Auction-Search/src/telemetry/codes.js v1.6.28
// 稳定错误码表：五类前缀 + 三位序号，编号一经发布不再复用，便于日志侧聚合与检索

(function (global) {
  'use strict';

  const T = global.JDSTelemetry = global.JDSTelemetry || {};

  // 前缀含义：INJ 注入 / TPL 模板 / RPL 重放 / PAR 解析 / BRG 桥接 / RUN 运行期
  // 约定：编号只增不改；废弃码保留并标注 legacy，避免历史日志失去可读性
  T.CODES = {
    INJ_MOUNT_MISSING: 'INJ001', // 注入：页面缺工具栏挂载点
    INJ_HEAD_MISSING: 'INJ002', // 注入：页头容器缺失
    INJ_STYLE_FAIL: 'INJ003', // 注入：样式注入失败
    INJ_MODULE_MISSING: 'INJ004', // 注入：依赖模块未加载（脚本顺序错误）
    INJ_PAGE_SKIP: 'INJ005', // 注入：非目标页，主动跳过

    TPL_NO_CANDIDATE: 'TPL001', // 模板：无可用请求模板
    TPL_REPLAY_FAIL: 'TPL002', // 模板：默认轴重放失败
    TPL_BIZ_ERROR: 'TPL003', // 模板：接口返回业务错误

    RPL_HTTP_ERROR: 'RPL001', // 重放：HTTP 非 200
    RPL_TIMEOUT: 'RPL002', // 重放：请求超时 / 中断
    RPL_BUDGET_EXCEEDED: 'RPL003', // 重放：请求预算触顶
    RPL_PARSE_EMPTY: 'RPL004', // 重放：响应解析为空
    RPL_SHORT_PAGE: 'RPL005', // 重放：短页但非末页

    PAR_NO_LIST: 'PAR001', // 解析：响应中找不到商品数组
    PAR_ITEM_INVALID: 'PAR002', // 解析：单条商品字段非法
    PAR_DOM_EMPTY: 'PAR003', // 解析：DOM 兜底同样为空

    BRG_TOKEN_MISSING: 'BRG001', // 桥接：回传缺令牌
    BRG_TOKEN_MISMATCH: 'BRG002', // 桥接：令牌不匹配
    BRG_ORIGIN_MISMATCH: 'BRG003', // 桥接：来源非同源
    BRG_PAYLOAD_INVALID: 'BRG004', // 桥接：载荷结构非法

    RUN_UNCAUGHT: 'RUN001', // 运行期：未捕获异常
    RUN_REJECTION: 'RUN002' // 运行期：未处理的 Promise 拒绝
  };

  const CODE_RE = /^(INJ|TPL|RPL|PAR|BRG|RUN)\d{3}$/;

  /**
   * 是否为已登记的合法错误码（值须在表内，防止随手拼字符串）。
   * @param {*} code
   * @returns {boolean}
   */
  T.isCode = function isCode(code) {
    if (typeof code !== 'string' || !CODE_RE.test(code)) return false;
    const values = Object.keys(T.CODES).map(function (k) { return T.CODES[k]; });
    return values.indexOf(code) !== -1;
  };

  /**
   * 由码值反查语义名（诊断面板与日志用）；未登记返回 'UNKNOWN'。
   * @param {string} code
   * @returns {string}
   */
  T.codeName = function codeName(code) {
    const keys = Object.keys(T.CODES);
    for (let i = 0; i < keys.length; i++) {
      if (T.CODES[keys[i]] === code) return keys[i];
    }
    return 'UNKNOWN';
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 12/50 src/telemetry/buffer.js ----
// JD-Auction-Search/src/telemetry/buffer.js v1.6.28
// 环形缓冲：localStorage 持久化最近 100 条事件，断网/关页后可续传；损坏数据自愈

(function (global) {
  'use strict';

  const T = global.JDSTelemetry = global.JDSTelemetry || {};

  T.MAX_QUEUE = 100;

  /** 取存储对象；不可用时返回 null（此后全部操作降级为内存态） */
  function storage() {
    const s = global.JDSPlatform && global.JDSPlatform.storage;
    return s && typeof s.get === 'function' ? s : null;
  }

  /**
   * 读取队列：任何解析异常都视为空队列并就地重置，避免坏数据永久阻塞上报。
   * @returns {Array<Object>}
   */
  function read() {
    const s = storage();
    if (!s) return [];
    try {
      const raw = s.get(T.QUEUE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      try { s.remove(T.QUEUE_KEY); } catch (e2) { /* 忽略 */ }
      return [];
    }
  }

  /** 写回队列；超配额时静默丢弃（丢埋点不报错） */
  function write(arr) {
    const s = storage();
    if (!s) return;
    try { s.set(T.QUEUE_KEY, JSON.stringify(arr)); } catch (e) { /* 配额满：放弃本次写入 */ }
  }

  /** 当前队列长度（含坏数据自愈后的真实值） */
  T.bufferSize = function bufferSize() {
    return read().length;
  };

  /**
   * 入队：超过 MAX_QUEUE 时丢弃最旧事件（保新弃旧，保证近期行为可观测）。
   * @param {Object} ev
   */
  T.push = function push(ev) {
    if (!ev) return;
    const arr = read();
    arr.push(ev);
    if (arr.length > T.MAX_QUEUE) arr.splice(0, arr.length - T.MAX_QUEUE);
    write(arr);
  };

  /**
   * 取出最多 n 条并从队列移除（用于发送批次）。
   * @param {number} n
   * @returns {Array<Object>}
   */
  T.take = function take(n) {
    const arr = read();
    const batch = arr.splice(0, Math.max(0, n | 0));
    if (batch.length) write(arr);
    return batch;
  };

  /**
   * 发送失败时把批次放回队首，保证恢复后按原序补发；超上限则丢最旧。
   * @param {Array<Object>} batch
   */
  T.requeue = function requeue(batch) {
    if (!batch || !batch.length) return;
    const arr = batch.concat(read());
    if (arr.length > T.MAX_QUEUE) arr.length = T.MAX_QUEUE;
    write(arr);
  };

  /** 清空队列（用户关闭开关或调试重置时调用） */
  T.clear = function clear() {
    const s = storage();
    if (s) { try { s.remove(T.QUEUE_KEY); } catch (e) { /* 忽略 */ } }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 13/50 src/telemetry/transport.js ----
// JD-Auction-Search/src/telemetry/transport.js v1.6.28
// 出站通道：5s 合并、单批 20 条、失败指数退避重试；端点为空的构建始终零出站

(function (global) {
  'use strict';

  const T = global.JDSTelemetry = global.JDSTelemetry || {};

  // 载入时抓取原生 fetch 快照：避免被本项目注册的 fetch 拦截器二次包裹，
  // 也避免上报请求混入页面请求链路。jsdom 等无 fetch 环境保持 null（即不发）。
  T._fetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  T.MAX_RETRY = 3;
  T._retry = 0;
  T._timer = null;

  /** 一次 HTTP 投递；成功返回 true。任何异常按失败处理，不向上抛。 */
  async function post(events) {
    const f = T._fetch;
    if (typeof f !== 'function') return false;
    try {
      const res = await f(T.ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(events),
        credentials: 'omit',
        keepalive: true
      });
      return !!(res && (res.ok === true || res.status === 204));
    } catch (e) {
      return false;
    }
  }

  /** 取消已排程的发送（开关关闭、页面卸载时调用） */
  T.cancelFlush = function cancelFlush() {
    if (T._timer) {
      clearTimeout(T._timer);
      T._timer = null;
    }
  };

  /** 排程一次合并发送：已有排程时不重复计时 */
  T.scheduleFlush = function scheduleFlush() {
    if (!T.ENDPOINT || T._timer) return;
    T._timer = setTimeout(function onTimer() {
      T._timer = null;
      T.sendNow();
    }, T.FLUSH_MS);
  };

  /**
   * 立即发送一批：成功则继续排程排空，失败则放回队首并按 1s/2s/4s 退避重试。
   * @returns {Promise<number>} 本次成功发送条数（0 表示未发送或失败）
   */
  T.sendNow = async function sendNow() {
    if (!T.ENDPOINT || typeof T.take !== 'function') return 0;
    const batch = T.take(T.BATCH_SIZE);
    if (!batch.length) return 0;
    if (await post(batch)) {
      T._retry = 0;
      if (T.bufferSize() > 0) T.scheduleFlush();
      return batch.length;
    }
    T.requeue(batch);
    T._retry++;
    if (T._retry < T.MAX_RETRY) {
      // 抖动 ±20%，避免多标签页同一时刻重试造成尖峰
      const delay = 1000 * Math.pow(2, T._retry - 1) * (0.8 + Math.random() * 0.4);
      T._timer = setTimeout(function onRetry() {
        T._timer = null;
        T.sendNow();
      }, delay);
    } else {
      T._retry = 0; // 放弃本轮重试，事件留在队列等下次会话补发
    }
    return 0;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 14/50 src/api/index.js ----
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

// ---- 15/50 src/api/template.js ----
// JD-Auction-Search/src/api/template.js v1.6.28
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

// ---- 16/50 src/api/fetch-capture.js ----
// JD-Auction-Search/src/api/fetch-capture.js v1.6.28
// fetch 请求模板采集：兼容字符串 URL 与 Request 对象，异步补齐 body 后再用于分页重放
// 拦截器调用点见 ./interceptor.js；扩展主世界对应实现见 ../platform/bridge.js

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  /** URLSearchParams / FormData / 普通字符串 → 可重放的 body 文本 */
  function bodyToText(body) {
    if (body == null) return null;
    if (typeof body === 'string') return body;
    try {
      if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return body.toString();
      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        const parts = [];
        body.forEach((v, k) => { if (typeof v === 'string') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); });
        return parts.join('&');
      }
    } catch (e) { /* 不可序列化的 body（Blob/Stream）忽略 */ }
    return null;
  }

  /** Headers / 普通对象 → 可克隆的普通对象 */
  function headersToObject(headers) {
    const out = {};
    if (!headers) return out;
    try {
      if (typeof headers.forEach === 'function') {
        headers.forEach((v, k) => { if (typeof v === 'string') out[k] = v; });
      } else if (typeof headers === 'object') {
        Object.keys(headers).forEach((k) => { if (typeof headers[k] === 'string') out[k] = headers[k]; });
      }
    } catch (e) { /* 无法读取的 headers 忽略 */ }
    return out;
  }

  /**
   * 从 fetch(input, init) 构造请求模板
   * @param {*} input - fetch 第一个参数（字符串 / Request / 带 url 的对象）
   * @param {Object} [options] - fetch 第二个参数
   * @returns {{template:Object, bodyPromise:Promise<string>|null}} Request 自带 body 时异步读取
   */
  global.JDSApi._fetchTemplate = function _fetchTemplate(input, options) {
    const isRequest = typeof Request !== 'undefined' && input instanceof Request;
    const rawUrl = typeof input === 'string'
      ? input
      : (isRequest ? input.url : ((input && input.url) ? input.url : String(input || '')));
    let url = rawUrl;
    try { url = new URL(rawUrl, window.location.href).href; } catch (e) { /* 非法 URL 保留原值 */ }
    const init = options || {};
    let body = bodyToText(init.body);
    let bodyPromise = null;
    // Request 对象的 body 不在 init 中：clone 后异步读取，避免同步读流阻断原请求；
    // body 里的 page/pageSize 是分页重放的关键，丢了就只能拿到首页
    if (body == null && isRequest && input.body) {
      try { bodyPromise = input.clone().text(); } catch (e) { bodyPromise = null; }
    }
    return {
      template: {
        url,
        method: init.method || (isRequest ? input.method : 'GET'),
        body,
        headers: headersToObject(init.headers || (isRequest ? input.headers : null))
      },
      bodyPromise
    };
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 17/50 src/api/interceptor.js ----
// JD-Auction-Search/src/api/interceptor.js v1.6.28
// API 拦截器：包裹 fetch / XHR 捕获页面真实列表请求与响应
// 模板打分与首页缓存见 ./template.js，分页重放见 ./paginator.js

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  /**
   * 初始化API拦截器
   * @param {Object} state - 应用状态
   * @param {Function} handleResponse - 处理API响应的回调
   */
  global.JDSApi.interceptApi = function interceptApi(state, handleResponse) {
    // 幂等：已注入过则不重复包裹 fetch/XHR，避免 SPA 重渲染导致拦截逻辑嵌套执行两次
    if (this._intercepted) return;
    this._intercepted = true;

    // 扩展 content script 运行在 isolated world，改写本世界的 window.fetch
    // 看不到页面自身发出的列表请求；改由 MAIN world 桥接脚本（src/platform/bridge.js）
    // 通过 postMessage 回传模板与响应，这里只负责接收。
    const platform = global.JDSPlatform;
    if (platform && platform.kind === 'extension' && typeof platform.onBridgeMessage === 'function') {
      this._bridgeOff = platform.onBridgeMessage((payload) => {
        this._handleBridgeCapture(payload, handleResponse);
      });
      // 补发：桥接与 content 同处 document_start，先后无保证；主动索取一次可拿到
      // content 挂监听之前就已捕获的首屏列表请求，避免「模板为空」的旧问题重现
      if (typeof platform.requestBridgeSnapshot === 'function') platform.requestBridgeSnapshot();
      return;
    }

    this._interceptFetch(state, handleResponse);
    this._interceptXHR(state, handleResponse);
  };

  /**
   * 处理 MAIN world 桥接回传的捕获数据（扩展专用）
   * 桥接脚本已按「像列表接口」粗筛，这里再做一次评分与商品提取校验
   * @private
   * @param {Object} payload - { url, template, data }
   * @param {Function} handleResponse - 响应回调
   */
  global.JDSApi._handleBridgeCapture = function _handleBridgeCapture(payload, handleResponse) {
    if (!payload || typeof payload.url !== 'string') return;
    const url = payload.url;
    if (!this._isAuctionUrl(url)) return;
    // 结构白名单：模板必须是对象、商品数据必须是对象，拒绝畸形/超大注入
    if (payload.template != null && typeof payload.template !== 'object') return;
    if (!payload.data || typeof payload.data !== 'object') return;
    this._captureRequestTemplate(url, payload.template);
    // 非列表响应不当作商品数据解析，避免把推荐/广告接口误判成列表
    if (!this._isListResponse(url)) return;
    this._captureFirstPage(url, payload.data);
    if (typeof handleResponse === 'function') handleResponse(payload.data, url);
  };

  // 安全读取 XHR 响应体：json 模式读 responseText 会抛错，统一归一为对象避免漏捕
  global.JDSApi._readXhrPayload = function _readXhrPayload(xhr) {
    if (!xhr) return null;
    try {
      if (xhr.responseType === 'json') return xhr.response || null;
      if (xhr.responseType && xhr.responseType !== 'text') return null;
      return xhr.responseText ? JSON.parse(xhr.responseText) : null;
    } catch (e) { return null; }
  };

  /**
   * 还原原生 fetch / XHR，解除扩展注入（destroy 时调用，避免 content script 卸载/重渲染后
   * 仍残留被包裹的全局方法，造成重复捕获或与其他扩展冲突）
   */
  global.JDSApi.restoreApi = function restoreApi() {
    if (this._bridgeOff) { this._bridgeOff(); this._bridgeOff = null; }
    if (this._origFetch) window.fetch = this._origFetch;
    if (this._origXHROpen) XMLHttpRequest.prototype.open = this._origXHROpen;
    if (this._origXHRSend) XMLHttpRequest.prototype.send = this._origXHRSend;
    if (this._origXHRSetHeader) XMLHttpRequest.prototype.setRequestHeader = this._origXHRSetHeader;
    this._origFetch = this._origXHROpen = this._origXHRSend = this._origXHRSetHeader = null;
    this._intercepted = false;
  };

  /**
   * 拦截fetch请求
   * @private
   * @param {Object} state - 应用状态
   * @param {Function} handleResponse - 响应回调
   */
  global.JDSApi._interceptFetch = function _interceptFetch(state, handleResponse) {
    this._origFetch = window.fetch;
    const origFetch = this._origFetch;
    const self = this;

    window.fetch = async function(...args) {
      // Request 对象 / 字符串 URL 统一在这里还原模板；Request 自带 body 异步补齐后再捕获，
      // 与扩展桥接路径（bridge.js）保持一致，避免油猴产物丢分页参数
      const captured = self._fetchTemplate(args[0], args[1]);
      const urlStr = captured.template.url;
      const res = await origFetch.apply(this, args);

      if (self._isAuctionUrl(urlStr)) {
        const capture = (data) => {
          const finish = () => {
            self._captureRequestTemplate(urlStr, captured.template);
            if (data == null) return;
            self._captureFirstPage(urlStr, data);
            handleResponse(data, urlStr);
          };
          if (captured.bodyPromise) {
            captured.bodyPromise
              .then((body) => { if (captured.template.body == null) captured.template.body = body; finish(); })
              .catch(finish);
          } else {
            finish();
          }
        };
        // 仅对「像列表接口」的响应做商品提取，避免非列表接口被误当商品响应解析
        if (self._isListResponse(urlStr)) {
          // clone 后异步解析，绝不阻断原响应返回给页面
          res.clone().json()
            .then(capture)
            .catch(err => {
              // 解析失败不应阻断响应返回；仅记录便于排查接口形态变化
              if (global.JDSUtils && global.JDSUtils.log) {
                global.JDSUtils.log('fetch json 解析失败: ' + urlStr, err);
              }
            });
        } else {
          capture(null);
        }
      }

      return res;
    };
  };

  /**
   * 拦截XMLHttpRequest请求
   * @private
   * @param {Object} state - 应用状态
   * @param {Function} handleResponse - 响应回调
   */
  global.JDSApi._interceptXHR = function _interceptXHR(state, handleResponse) {
    this._origXHROpen = XMLHttpRequest.prototype.open;
    this._origXHRSend = XMLHttpRequest.prototype.send;
    this._origXHRSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    const origXHROpen = this._origXHROpen;
    const origXHRSend = this._origXHRSend;
    const origXHRSetHeader = this._origXHRSetHeader;
    const self = this;

    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
      this._jdsMethod = method;
      this._jdsUrl = url;
      this._jdsHeaders = {};
      return origXHROpen.apply(this, [method, url, ...rest]);
    };

    XMLHttpRequest.prototype.setRequestHeader = function(name, value) {
      this._jdsHeaders = this._jdsHeaders || {};
      this._jdsHeaders[name] = value;
      return origXHRSetHeader.apply(this, [name, value]);
    };

    XMLHttpRequest.prototype.send = function(...args) {
      const body = args.length ? args[0] : null;
      // 先移除上次绑定的 load 监听，再绑定新的：同一 XHR 对象若被复用重复 send（重试场景），
      // 避免监听器累加导致 handleResponse 被重复触发（模板/首页被重复捕获、重复解析）。
      if (this._jdsLoadHandler) {
        this.removeEventListener('load', this._jdsLoadHandler);
      }
      const handler = function() {
        // 先做 URL 过滤再解析 JSON，避免对无关响应做无谓的 JSON.parse（性能）
        if (!self._isAuctionUrl(self._jdsUrl) || !self._isListResponse(self._jdsUrl)) return;
        try {
          // responseType='json' 时读取 responseText 会抛 InvalidStateError；统一走安全读取
          const data = self._readXhrPayload(this);
          if (!data) return;
          self._captureRequestTemplate(self._jdsUrl, {
            method: self._jdsMethod,
            body,
            headers: self._jdsHeaders
          });
          self._captureFirstPage(self._jdsUrl, data);
          handleResponse(data, self._jdsUrl);
        } catch (e) {
          // 非 JSON 响应属正常情况，静默忽略
        }
      };
      this._jdsLoadHandler = handler;
      this.addEventListener('load', handler);
      return origXHRSend.apply(this, args);
    };
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 18/50 src/api/paginator-rules.js ----
// JD-Auction-Search/src/api/paginator-rules.js v1.6.28
// 分页重放规则：URL 绝对化、分页参数识别、单页请求构建
// 主编排见 ./paginator.js（loadAllProducts / _replayTemplate）

(function(global) {
  'use strict';

  global.JDSApi = global.JDSApi || {};

  /**
   * 将相对 URL 解析为绝对 URL
   * @private
   */
  global.JDSApi._absUrl = function _absUrl(url) {
    try {
      return new URL(url, location.href).toString();
    } catch (e) {
      return url;
    }
  };

  /**
   * 在 URL 与 body 中寻找分页参数名
   * 支持「页码型」（page/pageNo…）与「偏移型」（offset/start + limit/pageSize），
   * 两者都识别不出来时注入 `page` 参数做试探性重放（服务端忽略时首页重复会自动终止）。
   * @private
   */
  global.JDSApi._findPageParam = function _findPageParam(absUrl, tpl) {
    const pageKeys = /^(page|pageno|pagenum|pageindex|pagenumber|currentpage|curpage)$/i;
    const offsetKeys = /^(offset|start|begin|from|skip)$/i;
    const limitKeys = /^(limit|pagesize|size|rows|count)$/i;
    try {
      const u = new URL(absUrl);
      let offsetKey = null;
      let limitKey = null;
      let limitVal = 0;
      for (const key of u.searchParams.keys()) {
        if (pageKeys.test(key)) return { where: 'url', key };
        if (offsetKeys.test(key)) offsetKey = key;
        if (limitKeys.test(key)) {
          limitKey = key;
          limitVal = Number(u.searchParams.get(key));
        }
      }
      // 偏移型分页：offset = (page - 1) * limit；limit 缺失时按 40 条估算
      if (offsetKey) {
        return {
          where: 'url',
          key: offsetKey,
          mode: 'offset',
          limitKey,
          limit: limitVal > 0 ? limitVal : 40
        };
      }
    } catch (e) {}

    let bodyObj = null;
    let isJson = false;
    if (tpl.body) {
      if (typeof tpl.body === 'object') {
        bodyObj = tpl.body;
      } else if (typeof tpl.body === 'string') {
        try {
          bodyObj = JSON.parse(tpl.body);
          isJson = true;
        } catch (e) {
          const m = tpl.body.match(/([?&]?)(page|pageno|pagenum|pageindex|pagenumber|currentpage|curpage)=([^&]*)/i);
          if (m) return { where: 'body', key: m[2], raw: tpl.body };
        }
      }
    }
    if (bodyObj) {
      for (const key of Object.keys(bodyObj)) {
        if (pageKeys.test(key)) {
          return { where: 'body', key, obj: bodyObj, isJson };
        }
      }
    }
    // 兜底：未识别到任何分页参数时，向 URL 注入 page 做试探重放。
    // 若服务端忽略该参数，第 2 页会返回与首页相同的商品 → added=0 自动判末页，不会死循环。
    return { where: 'url', key: 'page', injected: true };
  };

  /**
   * 构建第 page 页的重放请求（替换分页参数）
   * @private
   */
  global.JDSApi._buildPageRequest = function _buildPageRequest(absUrl, tpl, pageParam, page) {
    let url = absUrl;
    let body = tpl.body;
    const headers = {};
    if (tpl.headers) {
      if (typeof tpl.headers.forEach === 'function') {
        tpl.headers.forEach((v, k) => { headers[k] = v; });
      } else if (typeof tpl.headers === 'object') {
        Object.assign(headers, tpl.headers);
      }
    }
    // 京东拍拍列表接口常校验 Referer，缺失会返回 403/空导致翻页失败；
    // 模板 headers 未含 Referer 时，用当前页面地址兜底（同源重放必带）
    // Headers 遍历给出的键可能是小写 referer：忽略大小写判断是否已存在，
    // 避免同时带上 referer 与 Referer 两个头（部分服务端会拒绝重复头）。
    const hasReferer = Object.keys(headers).some((k) => k.toLowerCase() === 'referer');
    if (!hasReferer && typeof location !== 'undefined') {
      headers.Referer = location.href;
    }
    const options = {
      method: tpl.method || 'GET',
      credentials: 'include',
      headers
    };

    if (pageParam.where === 'url') {
      try {
        const u = new URL(url);
        // 偏移型分页（offset/start + limit）：按页大小换算起始偏移
        const value = pageParam.mode === 'offset'
          ? (page - 1) * (pageParam.limit || 40)
          : page;
        u.searchParams.set(pageParam.key, String(value));
        url = u.toString();
      } catch (e) {}
    } else {
      if (pageParam.obj) {
        const obj = { ...pageParam.obj, [pageParam.key]: page };
        body = pageParam.isJson ? JSON.stringify(obj) : obj;
      } else if (pageParam.raw) {
        let raw = pageParam.raw.replace(
          new RegExp(`(^|&|\\?)${pageParam.key}=[^&]*`),
          `$1${pageParam.key}=${page}`
        );
        if (!new RegExp(`${pageParam.key}=`).test(raw)) {
          raw += (raw.includes('?') ? '&' : '?') + `${pageParam.key}=${page}`;
        }
        body = raw;
      }
      options.body = body;
    }
    return { url, options };
  };

  /**
   * 延时工具（分页请求节奏控制）
   * @private
   * @param {number} ms - 毫秒
   * @returns {Promise<void>}
   */
  global.JDSApi._sleep = function _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  };

  /**
   * 判断响应体是否为「HTTP 200 但业务失败」的报错载荷。
   * 京东接口限流/风控常用 200 + { code: 403, message: '...' } 回包，
   * 旧实现把这种回包当作「本页 0 条 = 末页」，直接停止聚合并标记全量完成，结果被截断。
   * 只认显式失败信号（success=false 或非成功 code），没有 code 字段的正常列表不受影响。
   * @private
   * @param {*} data - 响应 JSON
   * @returns {boolean}
   */
  global.JDSApi._isBusinessErrorPayload = function _isBusinessErrorPayload(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (data.success === false || data.ok === false) return true;
    const code = data.code != null ? data.code
      : (data.status != null ? data.status
        : (data.errCode != null ? data.errCode : null));
    if (code == null) return false;
    const s = String(code).trim().toLowerCase();
    return !['0', '200', 'ok', 'success', 'true'].includes(s);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 19/50 src/api/paginator.js ----
// JD-Auction-Search/src/api/paginator.js v1.6.28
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

    // 候选模板顺序：最优模板优先，其次按分数降序的候选（最优模板无法分页时回退，避免只有当前页）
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
    // 仅锁定「真正可分页」的模板：无分页能力的模板被锁定后会一直只回首页数据（结果不全的隐性来源）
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
    // （覆盖模板/误把分页响应当首页缓存）；bind(window) 避免 Chrome 下 Illegal invocation
    const rawFetch = (this._origFetch || window.fetch).bind(window);
    let total = 0;
    let finished = false;
    // 实际抓到的最后一页：预算触顶/失败提前 break 时不能按 maxPages 虚报，否则中间页丢失
    let lastFetchedPage = start - 1;
    const runId = this._runId; // 聚合代际：destroy/cancelRun 后本循环立即停止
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
        if (this._runId !== runId) { finished = false; break; } // 等待期间可能被销毁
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
      // HTTP 200 + 业务错误（限流/风控/参数失效）：不是末页，不能按「0 条」收尾
      if (this._isBusinessErrorPayload && this._isBusinessErrorPayload(data)) {
        if (page === start) throw new Error('API业务错误: ' + (data.code != null ? data.code : 'unknown'));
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
      // 说明：不按「本页条数 < 首页页大小」提前判末页（末页前可能因下架返回短页），统一靠空页/整页重复信号终止
    }
    // 试探注入的 page 若确实翻出首页之外的新商品 → 视为分页生效
    const paginated = !injected || all.length > firstPageCount;
    return { items: all, finished, paginated, lastFetchedPage };
  };

  // 延时工具 _sleep 见 ./paginator-rules.js
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 20/50 src/api/paginator-deep.js ----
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

// ---- 21/50 src/ui/index.js ----
// JD-Auction-Search/src/ui/index.js v1.6.28
// UI 模块命名空间引导：聚合 styles（内联样式）/ toolbar（工具栏）/ results（结果面板）

(function(global) {
  'use strict';

  // 子模块（styles/toolbar/results）通过 `global.JDSUI = global.JDSUI || {}` 自挂载，
  // 此处初始化共享状态字段。getMessage 在各子模块内直接取自 JDSUtils（utils 已先加载）。
  global.JDSUI = global.JDSUI || {};
  global.JDSUI.shadowRoot = null;
  global.JDSUI.emptyElement = null;
  global.JDSUI.gridElement = null;
  global.JDSUI.resultsRoot = null;
  global.JDSUI.resultsHost = null;
  global.JDSUI._positionBound = false;
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 22/50 src/ui/tokens.js ----
// JD-Auction-Search/src/ui/tokens.js v1.6.28
// 设计令牌：shadcn 语义令牌（zinc 中性灰阶 + 京东红强调）
// 与 prototype/index.html 设计系统（浅色令牌）保持一致；支持按 scope 注入：
//   - Shadow DOM 工具栏：_getTokensCss(':host')
//   - 浅 DOM 结果面板：_getTokensCss('#jds-results-host')

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  /**
   * 获取设计令牌 CSS — 全部声明在给定作用域内，确保样式隔离且不泄漏到页面
   * @param {string} [scope=':host'] - 令牌声明作用域选择器
   * @returns {string}
   */
  global.JDSUI._getTokensCss = function _getTokensCss(scope = ':host') {
    return `
      ${scope} {
        /* ===== DESIGN TOKENS (shadcn-inspired, zinc + JD red) — 对齐 prototype 浅色令牌 ===== */
        --background: #ffffff;
        --foreground: #18181b;
        --card: #ffffff;
        --popover: #ffffff;
        --primary: #e1251b;
        --primary-hover: #c1170f;
        --primary-foreground: #ffffff;
        --primary-subtle: #fef2f2;
        --primary-muted: #fee2e2;
        --secondary: #f4f4f5;
        --secondary-foreground: #18181b;
        --muted: #fafafa;
        --muted-foreground: #71717a;
        --subtle-foreground: #a1a1aa;
        --accent: #f4f4f5;
        --accent-foreground: #18181b;
        --border: #e4e4e7;
        --border-strong: #d4d4d8;
        --ring: #e1251b;
        --success: #16a34a;
        --success-subtle: #f0fdf4;
        --warning: #d97706;
        --warning-subtle: #fffbeb;
        --destructive: #dc2626;
        --destructive-subtle: #fef2f2;
        --info: #2563eb;
        --info-subtle: #eff6ff;
        --radius-sm: 6px;
        --radius-md: 8px;
        --radius-lg: 10px;
        --radius-xl: 16px;
        --radius-2xl: 22px;
        --radius-full: 9999px;
        --shadow-xs: 0 1px 2px 0 rgb(0 0 0 / 0.04);
        --shadow-sm: 0 1px 3px 0 rgb(24 24 27 / 0.06), 0 1px 2px -1px rgb(24 24 27 / 0.05);
        --shadow-md: 0 4px 6px -1px rgb(24 24 27 / 0.07), 0 2px 4px -2px rgb(24 24 27 / 0.05);
        --shadow-lg: 0 10px 24px -4px rgb(24 24 27 / 0.10), 0 4px 8px -4px rgb(24 24 27 / 0.06);
        --shadow-ring: 0 0 0 3px rgb(225 37 27 / 0.12);
        --font-sans: 'Hanken Grotesk', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
        --font-mono: 'JetBrains Mono', 'SF Mono', ui-monospace, 'Cascadia Code', monospace;
        --font-display: 'Instrument Serif', 'Noto Serif SC', Georgia, 'Times New Roman', serif;

        /* Spacing scale (4px base) — 对齐 prototype/index.html 设计系统 */
        --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
        --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px;
        --space-12: 48px; --space-16: 64px; --space-20: 80px; --space-24: 96px;
        --dur-fast: 0.18s;
        --dur-base: 0.3s;
        --dur-slow: 0.6s;
        --ease-out: cubic-bezier(0.25, 1, 0.5, 1);
        --ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
        --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
      }
    `;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 23/50 src/ui/components.js ----
// JD-Auction-Search/src/ui/components.js v1.6.28
// 组件样式：仅包含 Shadow DOM 工具栏所需的 SearchBar 与响应式
// 商品卡片 / 骨架屏 / 空状态 / 网格等组件样式已迁至 results/host.js 的 RESULTS_COMPONENT_CSS（注入浅 DOM 结果面板）
// 由 ui/styles.js 的 _getInlineStyles 组合注入 Shadow DOM（工具栏样式由 _getInlineStyles 动态拼入）

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  /**
   * 获取组件样式 CSS（不含工具栏 .jds-toolbar，该部分由 _getInlineStyles 按嵌入/浮动态动态拼入）
   * @returns {string}
   */
  global.JDSUI._getComponentsCss = function _getComponentsCss() {
    return `
      /* Search bar */
      .jds-search {
        flex: 1; min-width: 220px; max-width: 440px;
        display: flex; align-items: center; gap: var(--space-2);
        padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
        background: var(--background);
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        transition: all var(--dur-base) var(--ease-out);
        position: relative;
      }
      .jds-search:focus-within { border-color: var(--primary); box-shadow: var(--shadow-ring); }
      .jds-search > svg { width: 18px; height: 18px; color: var(--muted-foreground); flex-shrink: 0; }
      .jds-search-input {
        flex: 1; min-width: 0; border: none; outline: none;
        background: transparent; font-family: var(--font-sans);
        font-size: 15px; color: var(--foreground); padding: var(--space-2) 0;
      }
      .jds-search-input::placeholder { color: var(--subtle-foreground); }
      .jds-clear {
        display: none; align-items: center; justify-content: center;
        width: 24px; height: 24px; border: none;
        border-radius: var(--radius-sm);
        background: var(--secondary); color: var(--muted-foreground);
        cursor: pointer; flex-shrink: 0;
        transition: all var(--dur-fast) var(--ease-out);
      }
      .jds-clear:hover { background: var(--secondary); color: var(--foreground); }
      .jds-clear.is-visible { display: flex; }
      .jds-clear svg { width: 14px; height: 14px; }
      .jds-search-btn {
        border: none; background: var(--primary); color: var(--primary-foreground);
        padding: var(--space-2) var(--space-5); border-radius: var(--radius-sm);
        font-family: var(--font-sans); font-size: 14px; font-weight: 600;
        cursor: pointer; flex-shrink: 0;
        transition: background var(--dur-fast) var(--ease-out);
      }
      .jds-search-btn:hover { background: var(--primary-hover); }
      /* 匹配数量提示（对齐原型 ext-count） */
      .jds-count {
        font-family: var(--font-sans); font-size: 13px; color: var(--muted-foreground);
        white-space: nowrap; font-variant-numeric: tabular-nums; margin-left: auto;
      }
      .jds-count strong { color: var(--primary); font-weight: 600; }

      /* ===== 搜索历史下拉 ===== */
      .jds-history {
        position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 50;
        background: var(--card); border: 1px solid var(--border);
        border-radius: var(--radius-md); box-shadow: var(--shadow-md);
        overflow: hidden; font-size: 14px; text-align: left;
        transform-origin: top center;
        opacity: 0; transform: translateY(-6px) scale(0.98);
        transition: opacity var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
        pointer-events: none;
      }
      .jds-history.jds-history-open { opacity: 1; transform: translateY(0) scale(1); pointer-events: auto; }
      .jds-history[hidden] { display: none; }
      .jds-history-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border);
      }
      .jds-history-title { color: var(--muted-foreground); font-size: 12px; }
      .jds-history-clear {
        border: none; background: transparent; color: var(--muted-foreground);
        font-size: 12px; cursor: pointer; padding: 2px var(--space-1); border-radius: var(--radius-sm);
        transition: all var(--dur-fast) var(--ease-out);
      }
      .jds-history-clear:hover { color: var(--primary); background: var(--secondary); }
      .jds-history-list { list-style: none; margin: 0; padding: var(--space-1); max-height: 280px; overflow-y: auto; }
      .jds-history-item {
        display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-2);
        border-radius: var(--radius-sm); cursor: pointer; color: var(--foreground);
        transition: background var(--dur-fast) var(--ease-out);
      }
      .jds-history-item:hover,
      .jds-history-item.is-active { background: var(--secondary); }
      .jds-history-item.is-active { box-shadow: inset 2px 0 0 var(--primary); }
      .jds-history-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .jds-history-del {
        flex-shrink: 0; border: none; background: transparent; color: var(--subtle-foreground);
        font-size: 16px; line-height: 1; cursor: pointer; padding: 0 4px; border-radius: var(--radius-sm);
        opacity: 0; transition: opacity var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
      }
      .jds-history-item:hover .jds-history-del,
      .jds-history-item.is-active .jds-history-del { opacity: 1; }
      .jds-history-del:hover { color: var(--destructive); }
      .jds-history-empty { padding: var(--space-3) var(--space-3); color: var(--muted-foreground); font-size: 13px; text-align: center; }
      .jds-history-empty[hidden] { display: none; }

      /* ===== RESPONSIVE (仅工具栏，Shadow 内) ===== */
      @media (max-width: 768px) {
        .jds-toolbar { padding: var(--space-2) var(--space-3); gap: var(--space-2); }
        .jds-search { order: 1; max-width: none; width: 100%; }
      }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 24/50 src/ui/styles.js ----
// JD-Auction-Search/src/ui/styles.js v1.6.28
// 内联样式聚合：组合 设计令牌(_getTokensCss) + 工具栏(动态) + 组件样式(_getComponentsCss)
// 全部注入 Shadow DOM（:host）确保样式隔离

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  /**
   * 获取内联样式 — shadcn 语义令牌 + 组件样式，全部注入 Shadow DOM
   * 设计令牌与组件样式分别由 tokens.js / components.js 提供，此处仅负责组合。
   * @private
   * @param {boolean} embedded - 是否嵌入 auction_head（false 时回退为浮动条）
   * @param {boolean} inline - 是否内联在 auction_head_right 左侧（true 时不占满整行）
   * @returns {string}
   */
  global.JDSUI._getInlineStyles = function _getInlineStyles(embedded, inline = false) {
    // 工具栏布局：嵌入 auction_head 时为静态内联卡片（去浮动/去底栏/去重影）；
    // 回退浮动条时恢复 fixed + 底部分隔 + 阴影，保持与原行为一致
    const toolbarCss = embedded ? `
      .jds-toolbar {
        position: static;
        ${inline ? 'width: auto; flex: 0 1 auto; align-self: center;' : 'width: 100%;'}
        display: flex;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
        padding: var(--space-3) var(--space-4);
        background: var(--card);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-xs);
        transition: opacity var(--dur-base) var(--ease-out), filter var(--dur-base) var(--ease-out);
      }
    ` : `
      .jds-toolbar {
        position: fixed;
        top: 0; left: 0; right: 0;
        z-index: 999999;
        display: flex;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
        padding: var(--space-3) var(--space-6);
        background: var(--card);
        box-shadow: var(--shadow-sm);
        transition: opacity var(--dur-base) var(--ease-out), filter var(--dur-base) var(--ease-out);
      }
    `;

    return this._getTokensCss() +
      '\n      /* ===== BASE (shadow only, 不泄漏到页面) ===== */\n      ' +
      '* { box-sizing: border-box; margin: 0; padding: 0; }\n' +
      ':host(.jds-inline) { display: inline-flex; flex: 0 1 auto; align-self: center; margin-right: 12px; width: auto; max-width: 100%; }\n' +
      '.jds-root { position: relative; font-family: var(--font-sans); color: var(--foreground); -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }\n' +
      '\n      /* ===== TOOLBAR ===== */\n      ' +
      toolbarCss + '\n' +
      this._getComponentsCss();
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 25/50 src/ui/toolbar/history.js ----
// JD-Auction-Search/src/ui/toolbar/history.js v1.6.28
// 搜索历史：localStorage 持久化（两环境通用）、增删改查与下拉列表渲染/显隐
// 工具栏外壳与事件绑定见 ../toolbar.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  // 搜索历史持久化键（localStorage，油猴/扩展通用）
  global.JDSUI._STORAGE_KEY = 'jds_search_history';
  // 历史条数上限
  const HISTORY_MAX = 10;
  // 下拉收起动画时长（ms），与 styles 中的过渡保持一致
  const HIDE_DELAY_MS = 160;

  /**
   * 从持久化存储读取搜索历史（localStorage，刷新后保留；不可用时回退内存）
   * @private
   */
  global.JDSUI._loadSearchHistory = function _loadSearchHistory() {
    const platform = global.JDSPlatform;
    let saved = null;
    try {
      const raw = platform && platform.storage ? platform.storage.get(this._STORAGE_KEY) : null;
      if (raw) saved = JSON.parse(raw);
    } catch (e) { /* 解析失败/存储禁用：保持内存模式 */ }
    if (Array.isArray(saved)) {
      // 本地存储可能被手工改写/旧版本写入非字符串：过滤后再使用，
      // 否则渲染/过滤阶段对对象调用 toLowerCase 会抛错
      this._searchHistory = saved
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => x.trim())
        .slice(0, HISTORY_MAX);
    }
    // 若下拉正打开则刷新展示
    const el = this.shadowRoot && this.shadowRoot.querySelector('#jds-history');
    if (el && !el.hidden) {
      const listEl = this.shadowRoot.querySelector('#jds-history-list');
      const emptyEl = this.shadowRoot.querySelector('#jds-history-empty');
      const input = this.shadowRoot.querySelector('#jds-search-input');
      this._renderHistory(listEl, emptyEl, input);
    }
  };

  /**
   * 持久化搜索历史到 localStorage
   * @private
   */
  global.JDSUI._persistHistory = function _persistHistory() {
    const platform = global.JDSPlatform;
    try {
      if (platform && platform.storage) {
        platform.storage.set(this._STORAGE_KEY, JSON.stringify((this._searchHistory || []).slice(0, HISTORY_MAX)));
      }
    } catch (e) { /* 忽略存储异常，保持内存模式 */ }
  };

  /**
   * 添加搜索历史（去重、置顶、上限 10 条，并持久化）
   * @param {string} keyword - 搜索关键词
   */
  global.JDSUI._addSearchHistory = function _addSearchHistory(keyword) {
    // 输入框理论上始终给字符串，但接口/外部调用可能传数字，先统一字符串化再 trim
    const kw = String(keyword == null ? '' : keyword).trim();
    if (!kw) return;
    const hist = this._searchHistory || (this._searchHistory = []);
    const idx = hist.indexOf(kw);
    if (idx >= 0) hist.splice(idx, 1);
    hist.unshift(kw);
    if (hist.length > HISTORY_MAX) hist.length = HISTORY_MAX;
    this._persistHistory();
  };

  /**
   * 删除单条历史
   * @param {number} index - 历史项下标
   */
  global.JDSUI._removeSearchHistory = function _removeSearchHistory(index) {
    const hist = this._searchHistory || (this._searchHistory = []);
    if (index >= 0 && index < hist.length) hist.splice(index, 1);
    this._persistHistory();
  };

  /**
   * 清空全部历史
   */
  global.JDSUI._clearSearchHistory = function _clearSearchHistory() {
    this._searchHistory = [];
    this._persistHistory();
  };

  // 历史单条项构建（_buildHistoryItem）见 ./history-item.js

  /**
   * 渲染历史下拉列表
   * @private
   */
  global.JDSUI._renderHistory = function _renderHistory(listEl, emptyEl, input) {
    if (!listEl) return;
    const hist = this._searchHistory || (this._searchHistory = []);
    listEl.innerHTML = '';
    if (hist.length === 0) {
      if (emptyEl) emptyEl.hidden = false;
      this._showHistory();
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    // 批量插入减少重排
    const frag = document.createDocumentFragment();
    hist.forEach((kw, i) => {
      frag.appendChild(this._buildHistoryItem(kw, i, listEl, emptyEl, input));
    });
    listEl.appendChild(frag);
    this._showHistory();
  };

  /**
   * 显示历史下拉
   * @private
   */
  global.JDSUI._showHistory = function _showHistory() {
    const el = this.shadowRoot && this.shadowRoot.querySelector('#jds-history');
    if (!el) return;
    if (this._hideTimer) { clearTimeout(this._hideTimer); this._hideTimer = null; }
    el.hidden = false;
    // 触发入场过渡动画（保存 rafId 供 destroy 取消，避免销毁后仍加 class）
    if (this._historyRaf) cancelAnimationFrame(this._historyRaf);
    this._historyRaf = requestAnimationFrame(() => {
      el.classList.add('jds-history-open');
      this._historyRaf = null;
    });
  };

  /**
   * 隐藏历史下拉（延迟到收起动画结束）
   * @private
   */
  global.JDSUI._hideHistory = function _hideHistory() {
    const el = this.shadowRoot && this.shadowRoot.querySelector('#jds-history');
    if (!el) return;
    el.classList.remove('jds-history-open');
    if (this._hideTimer) clearTimeout(this._hideTimer);
    this._hideTimer = setTimeout(() => {
      if (el && !el.classList.contains('jds-history-open')) el.hidden = true;
      this._hideTimer = null;
    }, HIDE_DELAY_MS);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 26/50 src/ui/toolbar/history-item.js ----
// JD-Auction-Search/src/ui/toolbar/history-item.js v1.6.28
// 搜索历史单条项构建：文本 + 删除按钮 + 交互事件
// 历史列表渲染/显隐与持久化见 ./history.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  /**
   * 构建单条历史项 <li>（文本 + 删除按钮 + 交互）
   * @private
   * @returns {HTMLElement}
   */
  global.JDSUI._buildHistoryItem = function _buildHistoryItem(kw, i, listEl, emptyEl, input) {
    const li = document.createElement('li');
    li.className = 'jds-history-item';
    li.setAttribute('role', 'option');

    const text = document.createElement('span');
    text.className = 'jds-history-text';
    text.textContent = kw;   // textContent 防 XSS
    li.appendChild(text);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'jds-history-del';
    del.setAttribute('aria-label', getMessage('a11yHistoryDelete'));
    del.textContent = '\u00D7';
    // mousedown 阻止默认：避免点击按钮令 input 失焦触发 focusout 误关下拉
    del.addEventListener('mousedown', (e) => e.preventDefault());
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      this._removeSearchHistory(i);
      this._renderHistory(listEl, emptyEl, input);
    });
    li.appendChild(del);

    // mousedown 阻止默认：点击 li（非可聚焦）会令 input 失焦触发 focusout，
    // 进而关闭下拉使 pointer-events:none 吞掉后续 click；preventDefault 保焦点、保下拉、保 click
    li.addEventListener('mousedown', (e) => e.preventDefault());

    // 点击历史项：填入并搜索
    li.addEventListener('click', () => {
      const ctx = this._historyCtx || {};
      input.value = kw;
      if (ctx.clearBtn) ctx.clearBtn.classList.add('is-visible');
      if (ctx.state) ctx.state.keyword = kw;
      this._hideHistory();
      // 触发外层搜索（已在历史中，无需重复记录）；只调 onSearch，
      // 不再叠加 onInput —— 二者都会走 _applyFilterAndUpdate，重复调用属无谓重渲染
      if (ctx.handlers && ctx.handlers.onSearch) ctx.handlers.onSearch();
      else if (ctx.handlers && ctx.handlers.onInput) ctx.handlers.onInput();
    });
    return li;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 27/50 src/ui/toolbar/events.js ----
// JD-Auction-Search/src/ui/toolbar/events.js v1.6.28
// 工具栏事件绑定：输入防抖、回车提交、历史键盘导航、清除与失焦收起
// 工具栏外壳见 ../toolbar.js，历史逻辑见 ./history.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  // 输入防抖 120ms：避免连续键击触发全量重过滤+重渲染（结果量多时卡顿）
  const DEBOUNCE_MS = 120;

  /**
   * 绑定历史下拉的键盘上下导航
   * @private
   * @param {KeyboardEvent} e - 键盘事件
   * @param {HTMLElement} historyList - 历史列表容器
   */
  global.JDSUI._navigateHistory = function _navigateHistory(e, historyList) {
    const items = Array.from(historyList.querySelectorAll('.jds-history-item'));
    if (items.length === 0) return;
    e.preventDefault();
    const active = historyList.querySelector('.jds-history-item.is-active');
    let next = 0;
    if (active) {
      const curIdx = items.indexOf(active);
      active.classList.remove('is-active');
      next = e.key === 'ArrowDown'
        ? (curIdx + 1) % items.length
        : (curIdx - 1 + items.length) % items.length;
    }
    items[next].classList.add('is-active');
    items[next].scrollIntoView({ block: 'nearest' });
  };

  /**
   * 绑定UI事件
   * @private
   * @param {HTMLElement} container - UI容器
   * @param {Object} state - 应用状态
   * @param {Object} handlers - 事件处理函数（onInput/onSearch/onClear）
   */
  global.JDSUI._bindEvents = function _bindEvents(container, state, handlers) {
    const input = container.querySelector('#jds-search-input');
    const clearBtn = container.querySelector('#jds-search-clear');
    const searchBtn = container.querySelector('#jds-search-btn');
    const historyList = container.querySelector('#jds-history-list');
    const historyEmpty = container.querySelector('#jds-history-empty');
    const historyClear = container.querySelector('#jds-history-clear');

    // 保存上下文供历史项点击复用（填充+搜索+同步状态）
    this._historyCtx = { handlers, state, input, clearBtn };

    // 统一提交搜索：记录历史 → 隐藏下拉 → 触发外层 handler
    const submit = () => {
      const kw = input.value.trim();
      if (kw) this._addSearchHistory(kw);
      this._hideHistory();
      handlers.onSearch();
    };

    // 搜索框输入 — 实时过滤（防抖）+ 清除按钮显隐
    // 中文输入法组字期间（isComposing）不触发过滤，等 compositionend 再执行一次，
    // 否则拼音每个字母都会进防抖队列，组字结束后重复全量重渲染
    let debounceTimer = null;
    const scheduleFilter = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => handlers.onInput(), DEBOUNCE_MS);
    };
    input.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      state.keyword = val;
      clearBtn.classList.toggle('is-visible', val.length > 0);
      // 有输入时不展示历史下拉（避免与实时搜索结果混淆）
      if (val.length > 0) this._hideHistory();
      if (e.isComposing) return;
      scheduleFilter();
    });
    // 组字结束：补一次最终过滤（部分浏览器 compositionend 与最后一次 input 顺序不定）
    input.addEventListener('compositionend', () => {
      state.keyword = input.value.trim();
      clearBtn.classList.toggle('is-visible', input.value.trim().length > 0);
      scheduleFilter();
    });
    this._clearDebounce = () => { if (debounceTimer) clearTimeout(debounceTimer); };

    // 聚焦且为空：展示历史下拉
    input.addEventListener('focus', () => {
      if (input.value.trim().length === 0) this._renderHistory(historyList, historyEmpty, input);
    });

    // 搜索框键盘：回车提交 / 上下导航历史 / Esc 收起
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        // 输入法组字中按 Enter 是确认候选词，不应直接提交搜索
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        // 若有键盘选中的历史项，则以其作为关键词
        const active = historyList.querySelector('.jds-history-item.is-active .jds-history-text');
        if (active) {
          input.value = active.textContent;
          const ctx = this._historyCtx || {};
          if (ctx.clearBtn) ctx.clearBtn.classList.add('is-visible');
          if (ctx.state) ctx.state.keyword = active.textContent;
        }
        submit();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        this._navigateHistory(e, historyList);
      } else if (e.key === 'Escape') {
        this._hideHistory();
        input.blur();
      }
    });

    // 失焦关闭下拉：聚焦移出工具栏 Shadow 时收起。
    // 用 focusout（blur 的冒泡版）而非 document click/pointerdown，
    // 彻底规避 closed Shadow DOM 下 composedPath/retarget 不可靠导致的误关/吞点击。
    // 点击历史项（li 不可聚焦）不会令 input 失焦，下拉保持、click 正常生效。
    const onFocusOut = (e) => {
      const next = e.relatedTarget;
      if (!next || !this.shadowRoot.contains(next)) this._hideHistory();
    };
    this.shadowRoot.addEventListener('focusout', onFocusOut);
    this._onFocusOut = onFocusOut;

    // 清除搜索：清空输入+退出搜索态+恢复原生列表，单一行为来源
    // 暴露为 global.JDSUI.clearSearch 供跨 Shadow 调用（如空状态清除按钮）
    this.clearSearch = () => {
      input.value = '';
      state.keyword = '';
      clearBtn.classList.remove('is-visible');
      input.focus();
      handlers.onClear();
      this._renderHistory(historyList, historyEmpty, input);
    };
    clearBtn.addEventListener('click', () => this.clearSearch());

    searchBtn.addEventListener('click', submit);

    // 清空历史
    if (historyClear) {
      // mousedown 阻止默认：避免点击令 input 失焦触发 focusout 误关下拉
      historyClear.addEventListener('mousedown', (e) => e.preventDefault());
      historyClear.addEventListener('click', (e) => {
        e.stopPropagation();
        this._clearSearchHistory();
        this._renderHistory(historyList, historyEmpty, input);
      });
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 28/50 src/ui/toolbar.js ----
// JD-Auction-Search/src/ui/toolbar.js v1.6.28
// 工具栏外壳：Shadow DOM 注入、嵌入页头（auction_head_right 左侧）与挂载重试
// 事件绑定见 toolbar/events.js，搜索历史见 toolbar/history.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  // 挂载重试：京东 header 有时渲染较慢，最多 20×200ms(~4s) 后回退浮动条
  const MOUNT_RETRY_MAX = 20;
  const MOUNT_RETRY_MS = 200;

  /**
   * 渲染搜索UI — 注入 Shadow DOM 并渲染工具栏
   * @param {Object} state - 应用状态
   * @param {Object} handlers - 事件处理函数
   * @returns {HTMLElement} 工具栏根容器
   */
  global.JDSUI.renderSearchUI = function renderSearchUI(state, handlers) {
    const wrapper = document.createElement('div');
    wrapper.id = 'jds-search-wrapper';

    this.shadowRoot = wrapper.attachShadow({ mode: 'closed' });

    // 设计令牌 + 组件样式全部内联到 Shadow DOM，确保样式隔离且可生效
    const style = document.createElement('style');
    // 默认按浮动条生成，挂载到 auction_head 后再切换为嵌入态样式（避免页面延迟渲染 header 时样式错位）
    style.textContent = this._getInlineStyles(false);
    this.shadowRoot.appendChild(style);

    // 工具栏容器
    const container = document.createElement('div');
    container.id = 'jds-toolbar-root';
    container.className = 'jds-root';
    container.innerHTML = this._getUIMarkup();
    this.shadowRoot.appendChild(container);

    this._bindEvents(container, state, handlers);

    // 挂载：优先嵌入夺宝岛页面的 auction_head 容器，页面 header 可能延迟渲染则重试，最终回退为浮动条
    this._mountWithRetry(wrapper, style, 0);

    // 加载持久化搜索历史（刷新后保留），无 storage 时回退内存
    this._loadSearchHistory();

    return container;
  };

  /**
   * 获取工具栏挂载容器 — 优先夺宝岛页面的 auction_head 容器
   * @private
   * @returns {HTMLElement|null}
   */
  global.JDSUI._getMountContainer = function _getMountContainer() {
    // 选择器集中维护在 src/dom/selectors.js（global.JDSDom.SELECTORS.MOUNT）
    return global.JDSDom.queryFirst(global.JDSDom.SELECTORS.MOUNT);
  };

  /**
   * 带重试的挂载逻辑 — 先尝试嵌入 auction_head，超时则回退为 body 浮动条
   * @private
   * @param {HTMLElement} wrapper - Shadow DOM 宿主
   * @param {HTMLStyleElement} styleEl - 内联样式节点（用于切换嵌入/浮动样式）
   * @param {number} attempt - 当前尝试次数
   */
  global.JDSUI._mountWithRetry = function _mountWithRetry(wrapper, styleEl, attempt) {
    const target = this._getMountContainer();
    if (target) {
      // 找到页头右侧区（auction_head_right），将工具栏插入到它的左侧（内联），更贴合页面布局。
      // 注意：insertBefore 要求参照节点是 target 的「直接子节点」，京东页面结构可能多层嵌套，
      // 直接传深层后代会抛 NotFoundError 导致整个 init 中断（工具栏完全不渲染）。
      // 故取 rightEl 在 target 下的直系祖先作为参照，取不到则退化为 appendChild。
      const rightEl = global.JDSDom.queryFirst(global.JDSDom.SELECTORS.MOUNT_RIGHT);
      let anchor = null;
      for (let n = rightEl; n && n !== target; n = n.parentNode) {
        if (n.parentNode === target) { anchor = n; break; }
      }
      if (anchor) {
        wrapper.classList.add('jds-embedded', 'jds-inline');
        target.insertBefore(wrapper, anchor);
        styleEl.textContent = this._getInlineStyles(true, true);
      } else {
        wrapper.classList.add('jds-embedded');
        target.appendChild(wrapper);
        styleEl.textContent = this._getInlineStyles(true, !!rightEl);
      }
      return;
    }
    if (attempt < MOUNT_RETRY_MAX) {
      this._mountTimer = setTimeout(
        () => this._mountWithRetry(wrapper, styleEl, attempt + 1),
        MOUNT_RETRY_MS
      );
      return;
    }
    // 回退：浮动条挂载到 body
    wrapper.classList.add('jds-floating');
    document.body.appendChild(wrapper);
  };

  /**
   * 获取UI HTML — 对齐原型的 ext-toolbar 组件结构
   * 真实扩展只注入工具栏；商品由扩展自带内联卡片渲染（见 products.js），不再依赖京东原生 DOM
   * 所有可见文案与 aria 标签均走 getMessage，保证多语言全覆盖
   * @private
   * @returns {string}
   */
  global.JDSUI._getUIMarkup = function _getUIMarkup() {
    return `
      <div id="jds-toolbar" class="jds-toolbar" role="region" aria-label="${getMessage('a11yToolbar')}">
        <div id="jds-search-box" class="jds-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/>
            <line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input type="text" id="jds-search-input" class="jds-search-input"
            placeholder="${getMessage('searchPlaceholder')}" aria-label="${getMessage('a11ySearchInput')}" />
          <button id="jds-search-clear" class="jds-clear" aria-label="${getMessage('a11yClearSearch')}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="2.5" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
          <button id="jds-search-btn" class="jds-search-btn">${getMessage('searchButton')}</button>
          <div id="jds-history" class="jds-history" role="listbox" aria-label="${getMessage('historyTitle')}" hidden>
            <div id="jds-history-head" class="jds-history-head">
              <span id="jds-history-title" class="jds-history-title">${getMessage('historyTitle')}</span>
              <button type="button" id="jds-history-clear" class="jds-history-clear"
                aria-label="${getMessage('a11yHistoryClear')}">${getMessage('historyClear')}</button>
            </div>
            <ul id="jds-history-list" class="jds-history-list"></ul>
            <div id="jds-history-empty" class="jds-history-empty" hidden>${getMessage('historyEmpty')}</div>
          </div>
        </div>
        <span id="jds-count" class="jds-count" aria-live="polite">${getMessage('countPrefix')}<strong class="jds-count-num">0</strong>${getMessage('countSuffix')}</span>
      </div>
    `;
  };

  /**
   * 更新工具栏匹配计数 — 搜索态实时刷新命中件数
   * @param {number} n - 匹配商品数量
   */
  global.JDSUI.updateResultCount = function updateResultCount(n) {
    const num = this.shadowRoot && this.shadowRoot.querySelector('.jds-count-num');
    if (num) num.textContent = String(n);
  };

  /**
   * 设置「继续加载」提示 — 结果面板顶部的吸顶状态条（随面板滚动始终可见）：
   * 当前展示的是已聚合部分结果，后续页仍在后台加载
   * @param {boolean} visible - 是否显示加载提示
   * @param {number} [loaded] - 已聚合商品总数（提示文案用）
   */
  global.JDSUI.setLoadingHint = function setLoadingHint(visible, loaded) {
    const hint = this.resultsRoot && this.resultsRoot.querySelector('#jds-loading-hint');
    if (!hint) return;
    if (!visible) { hint.hidden = true; return; }
    hint.hidden = false;
    const text = hint.querySelector('.jds-loading-text');
    if (text) text.textContent = getMessage('loadingMore', [String(loaded || 0)]);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 29/50 src/ui/results/styles.js ----
// JD-Auction-Search/src/ui/results/styles.js v1.6.28
// 结果面板样式：覆盖层外壳 CSS 与浅 DOM 组件 CSS（骨架屏/空状态/商品卡/网格）
// 面板宿主与定位逻辑见 ./host.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  // 浅 DOM 结果面板组件样式（仅作用域 #jds-results-host，不污染京东页面）。
  // 注意：*.jds-* 选择器均带作用域前缀，且无全局 * 重置，避免样式泄漏。
  // 令牌由 _getTokensCss('#jds-results-host') 提供。
  const RESULTS_COMPONENT_CSS = `
    /* 继续加载状态条：贴在结果面板顶部，滚动时吸顶常驻（原工具栏下方角落位置太隐蔽） */
    #jds-results-host .jds-loading-hint {
      position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 8px;
      padding: 10px 20px; background: #fff; border-bottom: 1px solid #ebebeb;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06); font: 500 13px/1.4 var(--font-sans); color: #333;
    }
    #jds-results-host .jds-loading-hint[hidden] { display: none; }
    #jds-results-host .jds-loading-dots { display: inline-flex; gap: 4px; align-items: center; }
    #jds-results-host .jds-loading-dots i {
      width: 6px; height: 6px; border-radius: 50%; background: #e1251b;
      animation: jds-loading-breathe 1.2s ease-in-out infinite;
    }
    #jds-results-host .jds-loading-dots i:nth-child(2) { animation-delay: 0.18s; }
    #jds-results-host .jds-loading-dots i:nth-child(3) { animation-delay: 0.36s; }
    #jds-results-host .jds-loading-text { color: #333; }
    @keyframes jds-loading-breathe { 0%, 100% { opacity: 0.3; transform: scale(0.8); } 50% { opacity: 1; transform: scale(1); } }

    /* Skeleton 骨架屏（对齐原型 shimmer 占位） */
    #jds-results-host .jds-skeleton-card {
      background: #fff; border: 1px solid transparent;
      border-radius: 2px; overflow: hidden;
    }
    #jds-results-host .jds-skel {
      background: linear-gradient(90deg, var(--secondary) 25%, var(--muted) 50%, var(--secondary) 75%);
      background-size: 200% 100%;
      animation: jds-shimmer 1.4s infinite;
    }
    @keyframes jds-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
    #jds-results-host .jds-skel-img { height: 140px; }
    #jds-results-host .jds-skel-line { height: 11px; margin: var(--space-3); border-radius: var(--radius-sm); }
    #jds-results-host .jds-skel-line:last-child { width: 50%; margin-bottom: 18px; }

    /* Empty 空状态（对齐原型：居中浮层） */
    #jds-results-host .jds-empty-overlay {
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      display: flex; flex-direction: column; align-items: center; gap: var(--space-3);
      color: var(--muted-foreground); text-align: center;
      background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-lg);
      padding: var(--space-12) var(--space-16); box-shadow: var(--shadow-md);
      animation: jds-fadeIn 0.3s var(--ease-out);
      pointer-events: auto;
    }
    @keyframes jds-fadeIn {
      from { opacity: 0; transform: translate(-50%, -50%) translateY(-8px); }
      to { opacity: 1; transform: translate(-50%, -50%) translateY(0); }
    }
    #jds-results-host .jds-empty-icon {
      width: 56px; height: 56px; border-radius: var(--radius-full);
      background: var(--secondary); display: grid; place-items: center;
      margin: 0 auto 16px; color: var(--subtle-foreground);
    }
    #jds-results-host .jds-empty-icon svg { width: 26px; height: 26px; }
    #jds-results-host .jds-empty-title { font-size: 20px; font-weight: 600; color: var(--foreground); margin-bottom: 8px; }
    #jds-results-host .jds-empty-desc { font-size: 14px; color: var(--muted-foreground); max-width: 32ch; line-height: 1.6; }
    #jds-results-host .jds-empty-action {
      margin-top: var(--space-2); padding: var(--space-2) var(--space-5); border: 1px solid var(--border);
      border-radius: var(--radius-md); background: var(--card); color: var(--primary);
      font-size: 14px; font-weight: 500; cursor: pointer; font-family: var(--font-sans);
      transition: border-color var(--dur-fast) var(--ease-out), background var(--dur-fast) var(--ease-out);
    }
    #jds-results-host .jds-empty-action:hover { border-color: var(--primary); background: var(--secondary); }

    /* Product Card 商品卡片 —— 对齐京东夺宝岛原生卡片：
       白底无外框、1:1 浅灰底主图、价格优先、标签行、两行标题、灰色时间行、红底「立即出价」按钮 */
    #jds-results-host .jds-product-card {
      display: flex; flex-direction: column; text-decoration: none; color: #333;
      background: #fff; border: 1px solid transparent; border-radius: 2px;
      overflow: hidden; cursor: pointer;
      font-family: var(--font-sans);
      transition: box-shadow var(--dur-base) var(--ease-out);
      animation: jds-cardIn 0.35s var(--ease-out) backwards;
    }
    #jds-results-host .jds-product-card:hover {
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
    }
    #jds-results-host .jds-product-card:focus-visible {
      outline: 2px solid var(--ring); outline-offset: 2px;
    }
    @keyframes jds-cardIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
    #jds-results-host .jds-product-img {
      /* 固定 1:1 正方形主图区：用 padding-top:100% 撑出正方形（兼容性好，不依赖 aspect-ratio）。
         内部 img 绝对定位填满该正方形；仅定高会导致容器为「宽>高」矩形（非1:1）。 */
      position: relative; width: 100%; padding-top: 100%;
      display: grid; place-items: center; font-size: 44px;
      background: #f7f7f7;
      color: var(--subtle-foreground); overflow: hidden;
    }
    /* 绝对定位填满正方形区域（1:1）；contain 让京东方图完整展示（与原生一致，不裁切主体） */
    #jds-results-host .jds-product-img-el { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; background: #f7f7f7; }
    #jds-results-host .jds-product-body {
      flex: 1 1 auto; padding: 8px 10px 12px;
      display: flex; flex-direction: column; gap: 6px;
    }
    /* 价格行：现价 + 划线原价靠左，出价人数靠右（原生布局） */
    #jds-results-host .jds-product-price-row {
      display: flex; align-items: baseline; gap: 4px;
    }
    #jds-results-host .p-price {
      display: inline-flex; align-items: baseline; gap: 1px;
      font-size: 14px; font-weight: 400; color: #e1251b;
      line-height: 1.1; font-variant-numeric: tabular-nums;
    }
    #jds-results-host .p-price .jds-price-label { margin-right: 4px; font-size: 12px; color: #999; font-weight: 400; align-self: center; }
    #jds-results-host .p-price .jds-price-yen { font-size: 14px; color: #e1251b; font-weight: 400; align-self: baseline; }
    #jds-results-host .p-price .jds-price-amount { font-variant-numeric: tabular-nums; }
    #jds-results-host .p-price .jds-price-int { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
    #jds-results-host .p-price .jds-price-dec-sep { font-variant-numeric: tabular-nums; }
    #jds-results-host .p-price .jds-price-dec { font-size: 12px; color: #e1251b; font-variant-numeric: tabular-nums; }
    #jds-results-host .origin-price { display: inline-flex; align-items: baseline; }
    #jds-results-host .origin-price .jds-product-orig { font-size: 12px; color: #999; text-decoration: line-through; }
    /* 仅显示划线原价（无主价行，主价与之重复）时去划线，作为唯一实际价格正常呈现 */
    #jds-results-host .origin-price .jds-product-orig-only { text-decoration: none; color: #333; }
    #jds-results-host .origin-price .jds-product-cap { font-size: 12px; color: #999; }
    #jds-results-host .note { display: inline-flex; align-items: center; margin-left: auto; white-space: nowrap; }
    #jds-results-host .jds-product-bid { color: #999; font-size: 12px; }
    /* 标签行（备件库自营 / 99成新）：首枚红描边，其余灰描边 */
    #jds-results-host .jds-product-tags { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    #jds-results-host .jds-product-tag {
      display: inline-flex; align-items: center; height: 18px; padding: 0 4px;
      border: 1px solid #e6e6e6; border-radius: 2px;
      font-size: 11px; line-height: 1; color: #666; background: #fff;
    }
    #jds-results-host .jds-product-tag.is-primary { border-color: #f5c6c3; color: #e1251b; }
    #jds-results-host .jds-product-name {
      font-size: 13px; font-weight: 400; color: #333; line-height: 1.4;
      min-height: 36px;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    /* 拍卖时间（对齐京东原生 .p-time）：灰色单行文案，不再使用胶囊底色 */
    #jds-results-host .p-time { display: flex; align-items: center; margin-top: 2px; }
    #jds-results-host .jds-product-time {
      display: inline-flex; align-items: center; gap: var(--space-1);
      font-size: 12px; color: #999; font-weight: 400; font-variant-numeric: tabular-nums;
    }
    /* 结束倒计时：原生为灰字，这里保持灰字（仅数字由接口/DOM 文案自带） */
    #jds-results-host .p-time.is-ending .jds-product-time { background: none; color: #999; }
    #jds-results-host .p-time.is-starting .jds-product-time { background: none; color: #d99a00; }
    /* 出价按钮：原生红底通栏按钮（整卡为链接，按钮本身只承担视觉与点击区域） */
    #jds-results-host .jds-bid-btn {
      display: flex; align-items: center; justify-content: center;
      height: 36px; margin-top: 4px; background: #e1251b; color: #fff;
      font-size: 14px; border-radius: 4px; letter-spacing: 0.5px;
      transition: background var(--dur-fast) var(--ease-out);
    }
    #jds-results-host .jds-product-card:hover .jds-bid-btn { background: #c81e15; }
    #jds-results-host .jds-load-more {
      grid-column: 1 / -1; justify-self: center; margin: var(--space-2) auto var(--space-6);
      padding: var(--space-2) var(--space-6); border: 1px solid var(--border); border-radius: var(--radius-md);
      background: var(--card); color: var(--foreground); font-size: 14px; cursor: pointer;
      font-family: var(--font-sans); transition: border-color var(--dur-fast) var(--ease-out);
    }
    #jds-results-host .jds-load-more:hover { border-color: var(--primary); color: var(--primary); }

    /* Grid 网格（桌面每行 5 个，间距对齐京东原生列表的紧凑节奏；窄屏逐级降列避免卡片挤压） */
    #jds-results-host .jds-product-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; padding: 16px 20px 24px; min-height: 420px; }
    @media (max-width: 1100px) { #jds-results-host .jds-product-grid { grid-template-columns: repeat(4, 1fr); } }
    @media (max-width: 860px) { #jds-results-host .jds-product-grid { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 640px) { #jds-results-host .jds-product-grid { grid-template-columns: repeat(2, 1fr); gap: 8px; padding: 12px 12px 20px; } }

    @media (prefers-reduced-motion: reduce) {
      #jds-results-host .jds-product-card,
      #jds-results-host .jds-skel,
      #jds-results-host .jds-empty-overlay {
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
      }
    }
  `;

  /**
   * 获取结果面板完整 CSS（外壳 + 设计令牌 + 组件样式）
   * 令牌与工具栏 Shadow 同源(_getTokensCss)，组件样式仅作用域 #jds-results-host，不泄漏到京东页面
   * @private
   * @returns {string}
   */
  global.JDSUI._getResultsCss = function _getResultsCss() {
    return this._resultsHostCss + '\n' +
      this._getTokensCss('#jds-results-host') + '\n' +
      RESULTS_COMPONENT_CSS;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 30/50 src/ui/results/host.js ----
// JD-Auction-Search/src/ui/results/host.js v1.6.28
// 结果面板宿主：覆盖层外壳、面板定位、显隐前置与网格容器
// 面板样式见 ./styles.js，商品渲染见 ../products.js，骨架屏见 ../skeleton.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  // 结果面板宿主（真实 DOM，非 Shadow）的覆盖层外壳样式（与组件样式同在 results/styles.js 组合注入）
  global.JDSUI._resultsHostCss = `
    #jds-results-host {
      position: fixed; left: 0; right: 0; top: 0; bottom: 0;
      z-index: 999990;
      /* 透明覆盖层不拦截指针事件：否则搜索激活时会盖住嵌入态工具栏（页面级 z-index 低于本层），
         导致清空/搜索按钮点击失效；清空后宿主仍在 DOM 中，亦会持续拦截整页点击 */
      pointer-events: none;
    }
    #jds-results-host .jds-results-panel {
      position: absolute; inset: 0; overflow-y: auto;
      background: #fff; padding: 0;
      display: none;
      pointer-events: auto;
      /* 水平居中：桌面 1230px（每行 5 个），窄屏由 max-width 收进视口，不再横向溢出 */
      left: 50%; right: auto; transform: translateX(-50%);
      width: 1230px; max-width: 100%;
    }
    #jds-results-host .jds-results-panel.is-visible { display: block; }
  `;

  /**
   * 初始化结果面板宿主 — 真实 DOM（非 Shadow）挂在 body
   * 面板以 fixed 定位在嵌入工具栏下方，覆盖内容区展示跨页搜索结果
   * @private
   */
  global.JDSUI._initResultsHost = function _initResultsHost() {
    if (this.resultsHost) return;
    const host = document.createElement('div');
    host.id = 'jds-results-host';
    document.body.appendChild(host);
    this.resultsHost = host;
    this.resultsRoot = host;

    // 浅 DOM 样式：外壳 + 令牌(#jds-results-host 作用域) + 组件样式（见 results/styles.js）
    if (!document.getElementById('jds-results-style')) {
      const style = document.createElement('style');
      style.id = 'jds-results-style';
      style.textContent = this._getResultsCss();
      document.head.appendChild(style);
    }

    const panel = document.createElement('div');
    panel.id = 'jds-results-panel';
    panel.className = 'jds-results-panel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', getMessage('a11yResultsPanel'));
    // 宽度全部交给 CSS（1230px + max-width:100%）：
    // 旧实现同时写死内联 width/max-width，窄屏无法收缩，面板右侧内容被裁掉；
    // 且滚动帧内不再有样式写入，避免额外重排。
    host.appendChild(panel);

    // 「继续加载」吸顶状态条：放在结果面板内部顶端，随面板滚动始终可见，
    // 不再挂在工具栏下方角落（原位置在窄屏/滚动后几乎看不到）
    const hint = document.createElement('div');
    hint.id = 'jds-loading-hint';
    hint.className = 'jds-loading-hint';
    hint.hidden = true;
    hint.setAttribute('role', 'status');
    hint.setAttribute('aria-live', 'polite');
    hint.innerHTML = '<span class="jds-loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="jds-loading-text"></span>';
    panel.appendChild(hint);

    this._positionResultsPanel();
    this._bindResultsPosition();
  };

  /**
   * 获取京东原生导航栏（缓存结果，元素失效后重查）
   * 面板定位在滚动帧内执行，不能每帧跑一次 document.querySelector
   * @private
   * @returns {HTMLElement|null}
   */
  global.JDSUI._getAuctionNav = function _getAuctionNav() {
    if (this._navEl && this._navEl.isConnected) return this._navEl;
    this._navEl = document.querySelector('#auction_nav, [class*="auction_nav" i], [class*="auction-nav" i]');
    return this._navEl;
  };

  /**
   * 根据嵌入工具栏底部位置定位结果面板顶部
   * @private
   */
  global.JDSUI._positionResultsPanel = function _positionResultsPanel() {
    if (!this.resultsRoot) return;
    const panel = this.resultsRoot.querySelector('#jds-results-panel');
    if (!panel) return;
    const wrapper = document.getElementById('jds-search-wrapper');
    let top = 0;
    if (wrapper) {
      const rect = wrapper.getBoundingClientRect();
      top = Math.max(0, Math.round(rect.bottom));
    }
    // 避免遮挡页面原生导航 auction_nav：若其位于工具栏之下，面板顶部下移到导航底部，
    // 保证导航始终可见可点击（否则 fixed 覆盖层会盖住整页导航）
    const navEl = this._getAuctionNav();
    if (navEl) {
      const navRect = navEl.getBoundingClientRect();
      if (navRect.bottom > top) top = Math.round(navRect.bottom);
    }
    panel.style.top = top + 'px';
  };

  /**
   * 绑定面板定位刷新（滚动/缩放时跟随嵌入工具栏）
   * 性能：scroll/resize 高频触发，用 requestAnimationFrame 合帧，
   * 避免每个滚动事件都执行 getBoundingClientRect 造成强制同步布局抖动
   * @private
   */
  global.JDSUI._bindResultsPosition = function _bindResultsPosition() {
    if (this._positionBound) return;
    this._positionBound = true;
    let rafId = 0;
    const update = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        this._positionResultsPanel();
      });
    };
    this._positionHandler = update;
    this._cancelPositionRaf = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
  };

  /**
   * 解绑面板定位监听（destroy 时调用，避免 window 监听泄漏）
   * @private
   */
  global.JDSUI._unbindResultsPosition = function _unbindResultsPosition() {
    if (!this._positionBound) return;
    const update = this._positionHandler;
    if (update) {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    }
    if (this._cancelPositionRaf) this._cancelPositionRaf();
    this._positionBound = false;
    this._positionHandler = null;
    this._cancelPositionRaf = null;
  };

  /**
   * 初始化结果面板宿主并使其可见（showResults/showLoading 的公共前置逻辑）
   * @private
   */
  global.JDSUI._revealPanel = function _revealPanel() {
    this._initResultsHost();
    const panel = this.resultsRoot && this.resultsRoot.querySelector('#jds-results-panel');
    if (!panel) return;
    panel.classList.add('is-visible');
    this._positionResultsPanel();
  };

  /**
   * 在结果面板内创建扩展自带的网格容器
   * products.js 与 skeleton.js 共用，避免网格样式重复定义
   * @private
   * @param {HTMLElement} panel - 结果面板容器
   * @returns {HTMLElement}
   */
  global.JDSUI._createGrid = function _createGrid(panel) {
    const grid = document.createElement('div');
    grid.id = 'jds-product-grid';
    grid.className = 'jds-product-grid';
    grid.setAttribute('aria-live', 'polite');
    // 列数/间距/内边距由 results/styles.js 的 .jds-product-grid 定义，不内联硬编码
    panel.appendChild(grid);
    return grid;
  };

  /**
   * 清空结果面板内容但保留吸顶加载提示（提示需跨结果集重建常驻）
   * @private
   * @param {HTMLElement} panel - 结果面板容器
   */
  global.JDSUI._resetPanelContent = function _resetPanelContent(panel) {
    const hint = panel.querySelector('#jds-loading-hint');
    panel.innerHTML = '';
    if (hint) panel.insertBefore(hint, panel.firstChild);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 31/50 src/ui/results.js ----
// JD-Auction-Search/src/ui/results.js v1.6.28
// 结果面板公开 API：展示/隐藏、骨架屏、空状态、销毁
// 面板宿主逻辑见 results/host.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  /**
   * 展示跨页搜索结果（渲染到结果面板）
   * @param {Array} products - 过滤后的商品
   * @param {string} [keyword] - 当前关键词，用于区分「同一结果集变长」与「换词后重渲染」
   */
  global.JDSUI.showResults = function showResults(products, keyword) {
    this._revealPanel();
    this.renderProducts(products, keyword);
  };

  /**
   * 隐藏结果面板
   */
  global.JDSUI.hideResults = function hideResults() {
    if (!this.resultsRoot) return;
    const panel = this.resultsRoot.querySelector('#jds-results-panel');
    if (panel) panel.classList.remove('is-visible');
    this.hideEmptyState();
  };

  /**
   * 展示加载态骨架屏 — 全局商品仍在加载（如详情页延时抓取）时，
   * 进入搜索态先给出骨架占位而非立即空态，改善感知性能
   */
  global.JDSUI.showLoading = function showLoading() {
    this._revealPanel();
    this._renderedState = null;
    this.hideEmptyState();
    this.renderSkeletons(8);
  };

  /**
   * 显示空状态浮层 — 对齐原型空状态设计（图标 + 标题 + 描述）
   * 浮层渲染在结果面板宿主内，样式由 host.js 的 RESULTS_HOST_CSS 提供
   */
  global.JDSUI.showEmptyState = function showEmptyState() {
    const root = this.resultsRoot || this.shadowRoot;
    if (!root) return;
    // 空态出现时骨架屏/旧分页按钮不应残留（如接口失败从加载态直接切空态）
    if (this.gridElement) this.gridElement.innerHTML = '';
    const panel = root.querySelector('.jds-results-panel');
    const moreBtn = panel && panel.querySelector('.jds-load-more');
    if (moreBtn) moreBtn.remove();
    if (!this.emptyElement) {
      this.emptyElement = document.createElement('div');
      this.emptyElement.id = 'jds-empty-overlay';
      this.emptyElement.className = 'jds-empty-overlay';
      this.emptyElement.setAttribute('role', 'status');
      this.emptyElement.innerHTML = `
        <div class="jds-empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.5">
          <circle cx="11" cy="11" r="8"/>
          <path d="m21 21-4.3-4.3"/>
        </svg>
        </div>
        <div id="jds-empty-title" class="jds-empty-title">${getMessage('emptyTitle')}</div>
        <div id="jds-empty-desc" class="jds-empty-desc">${getMessage('emptyDesc')}</div>
        <button type="button" id="jds-empty-action" class="jds-empty-action">${getMessage('emptyAction')}</button>`;
      // 清除搜索：复用工具栏已验证的清空逻辑（清空输入 + 退出搜索态 + 恢复原生列表），
      // 通过 global.JDSUI.clearSearch() 跨 Shadow 调用，避免 document.querySelector 穿透
      // closed Shadow DOM 找不到内部 .jds-clear 而失效（仅 hideEmptyState 不真正清空）
      const actionBtn = this.emptyElement.querySelector('#jds-empty-action');
      if (actionBtn) {
        actionBtn.addEventListener('click', () => {
          if (typeof global.JDSUI.clearSearch === 'function') global.JDSUI.clearSearch();
          else this.hideEmptyState();
        });
      }
      root.appendChild(this.emptyElement);
    }
    this.emptyElement.style.display = '';
  };

  /**
   * 隐藏空状态
   */
  global.JDSUI.hideEmptyState = function hideEmptyState() {
    if (this.emptyElement) {
      this.emptyElement.style.display = 'none';
    }
  };

  /**
   * 销毁UI
   */
  global.JDSUI.destroy = function destroy() {
    // 清理定时器与监听，避免 destroy 后回调仍执行导致内存泄漏 / 空引用
    if (this._mountTimer) { clearTimeout(this._mountTimer); this._mountTimer = null; }
    if (this._hideTimer) { clearTimeout(this._hideTimer); this._hideTimer = null; }
    if (this._historyRaf) { cancelAnimationFrame(this._historyRaf); this._historyRaf = null; }
    if (typeof this._clearDebounce === 'function') this._clearDebounce();
    this._clearDebounce = null;
    if (this.shadowRoot && this._onFocusOut) {
      this.shadowRoot.removeEventListener('focusout', this._onFocusOut);
    }
    this._onFocusOut = null;
    this._historyCtx = null;
    this.clearSearch = null;
    // 释放倒计时单例计时器，避免 destroy 后 interval 仍持有 DOM 引用
    if (typeof this.clearCountdowns === 'function') this.clearCountdowns();

    const wrapper = document.getElementById('jds-search-wrapper');
    if (wrapper) wrapper.remove();
    if (this.resultsHost) this.resultsHost.remove();
    // 浅 DOM 样式随宿主一起清理，避免重复 init 时残留在 head
    const styleEl = document.getElementById('jds-results-style');
    if (styleEl) styleEl.remove();
    this._unbindResultsPosition();
    this._navEl = null;
    // toast 栈可能在 Shadow DOM 内，需在清空 shadowRoot 引用之前查找
    const toast = (this.shadowRoot && this.shadowRoot.querySelector('.jds-toast-stack')) ||
      document.querySelector('.jds-toast-stack');
    if (toast) toast.remove();
    this.shadowRoot = null;
    this.resultsRoot = null;
    this.resultsHost = null;
    this.gridElement = null;
    this._renderPage = 0;
    this._renderedState = null;
    if (this.emptyElement) {
      this.emptyElement.remove();
      this.emptyElement = null;
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 32/50 src/ui/countdown.js ----
// JD-Auction-Search/src/ui/countdown.js v1.6.28
// 客户端拍卖倒计时：解析京东时间文案（距结束 HH:MM:SS / N天HH:MM:SS），
// 以单例 setInterval 每秒驱动所有结果面板内已注册的倒计时元素递减，实现「跳动」。
// 时间行渲染见 ./price-render.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  // 活跃倒计时元素集合与单例计时器：批量驱动，避免每卡各自 setInterval 造成大量定时器
  let _els = [];
  let _timer = null;
  // 倒计时元素自增序号：为每个 .p-time 生成唯一语义化 id（jds-countdown-N），避免重复 id 冲突
  let _seq = 0;
  global.JDSUI._countdownSeq = function _countdownSeq() {
    return ++_seq;
  };

  /**
   * 从京东时间文案中解析剩余秒数（支持 距结束 HH:MM:SS / N天HH:MM:SS / MM:SS）
   * 无法解析（绝对时间如「已结束」）返回 null
   * @param {string} text
   * @returns {number|null}
   */
  global.JDSUI.Countdown = {
    parseRemainSeconds: function parseRemainSeconds(text) {
      if (!text) return null;
      // 绝对日期时间（如「2026-12-04 20:00:00」）里的 20:00:00 不是剩余时长；
      // 直接判为不可倒计时，避免把「结束于 20 点」误算成还剩 20 小时。
      if (/(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}月\d{1,2}日)/.test(text)) return null;
      const dayM = /(\d+)\s*天/.exec(text);
      const hmsM = /(\d{1,3}):(\d{1,2}):(\d{1,2})/.exec(text);
      const msM = /(\d{1,3}):(\d{1,2})(?::\d{1,2})?\s*$/.exec(text);
      let total = 0;
      let matched = false;
      if (hmsM) {
        total += Number(hmsM[1]) * 3600 + Number(hmsM[2]) * 60 + Number(hmsM[3]);
        matched = true;
      } else if (msM && !/:\d{1,2}:\d{1,2}/.test(text)) {
        // 仅 MM:SS（无第三组时间）按 分:秒 处理
        total += Number(msM[1]) * 60 + Number(msM[2]);
        matched = true;
      }
      if (dayM) { total += Number(dayM[1]) * 86400; matched = true; }
      return matched ? total : null;
    },

    /**
     * 将剩余秒数格式化为京东风格文案：前缀 + （N天）HH:MM:SS
     * @param {string} prefix - 文案前缀（如「距结束 」）
     * @param {number} remain - 剩余秒数
     * @param {string} type - 'is-ending' | 'is-starting'
     * @returns {string}
     */
    formatRemain: function formatRemain(prefix, remain, type) {
      if (remain <= 0) {
        return global.JDSUtils.getMessage(type === 'is-starting' ? 'countdownStarted' : 'countdownEnded');
      }
      const days = Math.floor(remain / 86400);
      let s = remain % 86400;
      const hh = Math.floor(s / 3600); s %= 3600;
      const mm = Math.floor(s / 60);
      const ss = s % 60;
      const pad = (n) => String(n).padStart(2, '0');
      const clock = pad(hh) + ':' + pad(mm) + ':' + pad(ss);
      const dayStr = days > 0 ? days + global.JDSUtils.getMessage('countdownDayUnit') : '';
      return prefix + dayStr + clock;
    },

    /**
     * 注册一个倒计时元素到单例计时器
     * @param {HTMLElement} el - .p-time 容器（首个子节点为显示文案的 span）
     * @param {string} timeText - 原始京东时间文案
     * @param {string} typeCls - 'is-ending' | 'is-starting'
     */
    register: function register(el, timeText, typeCls) {
      const remain = this.parseRemainSeconds(timeText);
      if (remain == null) return;
      // 前缀：剥离已解析出的剩余时间片段，保留「距结束/距开拍」等文案
      const prefix = timeText.replace(/[\d]+\s*天/g, '')
        .replace(/\d{1,3}:\d{1,2}(?::\d{1,2})?/g, '').replace(/\s+/g, ' ').trim();
      el.__jdsRemain = remain;
      // 截止时间戳：每 tick 用「截止时间 - 当前时间」重算剩余秒数，
      // 避免 setInterval 被主线程长任务延迟后逐秒累减造成的累计漂移（几十秒后比真实倒计时慢）
      el.__jdsDeadline = Date.now() + remain * 1000;
      el.__jdsPrefix = prefix ? prefix + ' ' : '';
      el.__jdsType = typeCls;
      el.dataset.remain = String(remain);
      _els.push(el);
      this._ensureTimer();
    },

    /**
     * 启动单例计时器：每秒递减所有注册元素并刷新文案，集合为空时自动停止
     * @private
     */
    _ensureTimer: function _ensureTimer() {
      if (_timer) return;
      _timer = setInterval(() => {
        if (!_els.length) {
          clearInterval(_timer);
          _timer = null;
          return;
        }
        for (let i = _els.length - 1; i >= 0; i--) {
          const el = _els[i];
          const inner = el && el.firstChild;
          // 元素已从 DOM 移除则剔除，避免过期引用与内存泄漏
          if (!el || !inner || !el.isConnected) {
            _els.splice(i, 1);
            continue;
          }
          // 按截止时间戳重算：主线程卡顿/后台标签页节流后仍与真实剩余时间对齐
          el.__jdsRemain = el.__jdsDeadline
            ? Math.max(0, Math.round((el.__jdsDeadline - Date.now()) / 1000))
            : Math.max(0, (el.__jdsRemain || 0) - 1);
          inner.textContent = this.formatRemain(el.__jdsPrefix || '', el.__jdsRemain, el.__jdsType || 'is-ending');
        }
      }, 1000);
    },

    /**
     * 清理所有活跃倒计时注册（重渲染/卸载前调用，释放定时器与 DOM 引用）
     */
    clear: function clear() {
      _els = [];
      if (_timer) {
        clearInterval(_timer);
        _timer = null;
      }
    }
  };

  // 兼容既有调用点（renderProducts / destroy 中 this.clearCountdowns()）
  global.JDSUI.clearCountdowns = function clearCountdowns() {
    global.JDSUI.Countdown.clear();
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 33/50 src/ui/price-render.js ----
// JD-Auction-Search/src/ui/price-render.js v1.6.28
// 商品卡价格区渲染：主价格行（起拍标签/货币符号/整数.小数）与划线原价行
// 卡片整体构建见 ./products.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  /**
   * 计算价格展示模型
   * - hasCurrent: 接口/提取给出 currentPrice（含 0，流拍亦算有效现价）
   * - priceText: 页面原生 .p-price 文本，代表当前价（优先展示，避免单位/千分位误差）
   * - isStarting: 既无 currentPrice 也无 priceText，仅有 startPrice → 未开拍「起拍价」
   * @private
   * @param {Object} p - 商品对象
   * @param {string} name - 商品名称（用于回查页面原生价格文本）
   * @returns {{isStarting:boolean, current:number|null, priceText:string|null,
   *   origPrice:number|null, hasCurrent:boolean, rawCurrent:number|null, priceEqualsOrig:boolean}}
   */
  global.JDSUI._resolvePriceModel = function _resolvePriceModel(p, name) {
    const U = global.JDSUtils;
    const rawCurrent = (p && p.currentPrice != null && p.currentPrice !== '')
      ? U.parsePrice(p.currentPrice) : null;
    const hasCurrent = rawCurrent != null;
    const startPrice = (p && p.startPrice != null && p.startPrice !== '')
      ? U.parsePrice(p.startPrice) : null;

    // 优先用 p-price 原文（DOM 提取存的值 / 实时回查页面原生卡片）
    const priceText = (p && p.priceText) ||
      (global.JDSDom && global.JDSDom.getProductPriceText
        ? global.JDSDom.getProductPriceText(name) : null);
    const hasPriceText = !!priceText;

    // 仅当没有任何当前价可显示时，才用起拍价并标注「起拍」
    const isStarting = !hasCurrent && !hasPriceText && startPrice != null && startPrice > 0;
    const current = isStarting ? startPrice
      : (hasCurrent ? rawCurrent : (hasPriceText ? null : U.getProductPrice(p)));

    // 划线原价（封顶/参考价）：京东拍拍接口对应 cappedPrice（页面 class=origin-price）
    const origPrice = U.getProductOriginalPrice(p) || null;
    // 主价若与划线原价相同（说明主价是从 cappedPrice 封顶价回退而来），两者属同一价格，
    // 仅保留划线原价行，不再渲染主价格行以避免重复显示
    const priceEqualsOrig = origPrice != null && origPrice > 0 &&
      (hasPriceText ? U.parsePrice(priceText) : current) === origPrice;

    return { isStarting, current, priceText, origPrice, hasCurrent, rawCurrent, priceEqualsOrig };
  };

  /**
   * 构建主价格行元素：标签(起拍) → 货币符号 → 金额(整数.小数)
   * 拆成独立 span 便于各自样式化（小数字号更小）
   * @private
   * @param {Object} model - _resolvePriceModel 的返回值
   * @returns {HTMLElement}
   */
  global.JDSUI._buildPriceRow = function _buildPriceRow(model) {
    const U = global.JDSUtils;
    const priceEl = document.createElement('div');
    // 起拍价/现价：对齐京东原生语义 class .p-price（作用域隔离在 #jds-results-host 内，不污染页面）
    priceEl.className = 'p-price';
    // 重复节点统一带语义角色，便于调试面板与自动化定位（避免依赖样式类）
    priceEl.setAttribute('data-jds-role', 'price-main');

    const labelEl = document.createElement('span');
    labelEl.className = 'jds-price-label';
    // 标签容器：仅未开拍（无当前价）时显示「起拍」
    if (model.isStarting) labelEl.textContent = getMessage('priceStarting');

    const yenEl = document.createElement('span');
    yenEl.className = 'jds-price-yen';
    yenEl.textContent = '\u00A5';

    const amountEl = document.createElement('span');
    amountEl.className = 'jds-price-amount';

    // p-price 原文可能含 ¥/￥，剥离货币符号只留数值
    const amountStr = model.priceText
      ? model.priceText.replace(/^[\u00A5\uFFE5\s]+/, '').trim()
      : U.formatPrice(model.current);
    // 金额拆成三部分：整数 / 小数点 / 小数
    const m = /^(\d[\d,]*)([.,]?)(\d*)$/.exec(amountStr);
    const parts = [
      ['jds-price-int', m ? m[1] : amountStr],
      ['jds-price-dec-sep', m ? m[2] : ''],
      ['jds-price-dec', m ? m[3] : '']
    ];
    for (const [cls, text] of parts) {
      const el = document.createElement('span');
      el.className = cls;
      el.textContent = text;
      amountEl.appendChild(el);
    }

    priceEl.appendChild(labelEl);
    priceEl.appendChild(yenEl);
    priceEl.appendChild(amountEl);
    return priceEl;
  };

  /**
   * 构建划线原价行（灰色、划线、较小字号），与现价明显区分
   * @private
   * @param {Object} model - _resolvePriceModel 的返回值
   * @returns {HTMLElement}
   */
  global.JDSUI._buildOrigPriceRow = function _buildOrigPriceRow(model) {
    const U = global.JDSUtils;
    const sub = document.createElement('div');
    // 原价（封顶/参考价）：对齐京东原生语义 class .origin-price
    sub.className = 'origin-price';
    sub.setAttribute('data-jds-role', 'price-origin');
    const origEl = document.createElement('span');
    // 仅显示 orig（无主价行）时去划线，作为唯一实际价格正常呈现；否则保留划线对比样式
    origEl.className = 'jds-product-orig' + (model.priceEqualsOrig ? ' jds-product-orig-only' : '');
    origEl.textContent = '\u00A5' + U.formatPrice(model.origPrice);
    sub.appendChild(origEl);
    return sub;
  };

  /**
   * 渲染拍卖时间行（.p-time 倒计时/结束时间），置于价格区顶部
   * 若文案含可解析的剩余时间，注册到全局倒计时计时器实现「跳动」（见 ./countdown.js）
   * @private
   * @param {HTMLElement} body - 卡片正文容器
   * @param {Object} p - 商品对象
   */
  global.JDSUI._renderTimeSection = function _renderTimeSection(body, p) {
    const timeText = (p.timeText != null && String(p.timeText).trim()) ? String(p.timeText).trim()
      : (p.endTime != null ? String(p.endTime) : '');
    if (!timeText) return;
    // 判断倒计时类型：结束倒计时（红）/ 开始倒计时（黄）
    const t = timeText.toLowerCase();
    let typeCls = 'is-ending'; // 默认按结束倒计时（红）呈现
    if (/(开始|开拍|距开|start)/.test(t)) typeCls = 'is-starting';
    else if (/(结束|截标|距结|end|close)/.test(t)) typeCls = 'is-ending';

    const timeEl = document.createElement('div');
    // 拍卖时间：对齐京东原生语义 class .p-time
    timeEl.className = 'p-time ' + typeCls;
    timeEl.setAttribute('data-jds-role', 'time');
    timeEl.id = 'jds-countdown-' + global.JDSUI._countdownSeq();
    const inner = document.createElement('span');
    inner.className = 'jds-product-time';
    inner.textContent = timeText;
    timeEl.appendChild(inner);

    // 客户端倒计时：解析剩余秒数并注册到单例计时器，实现每秒跳动
    if (global.JDSUI.Countdown) {
      global.JDSUI.Countdown.register(timeEl, timeText, typeCls);
    }
    body.appendChild(timeEl);
  };

  /**
   * 渲染商品卡的价格区（现价行 + 划线原价 + 右侧出价人数）到卡片正文
   * 时间行由卡片构建方在标题之后单独渲染（见 ./products.js），保持原生信息顺序
   * @private
   * @param {HTMLElement} body - 卡片正文容器
   * @param {Object} p - 商品对象
   * @param {string} name - 商品名称
   */
  global.JDSUI._renderPriceSection = function _renderPriceSection(body, p, name) {
    const U = global.JDSUtils;
    const model = this._resolvePriceModel(p, name);

    // 现价行容器：将 .p-price（现价/起拍价）与 .origin-price（划线原价）放在同一行。
    // 不依赖 priceEqualsOrig——夺宝岛商品当前价常等于封顶价，若跳过会导致扩展卡片不显示 .p-price。
    const priceRow = document.createElement('div');
    priceRow.className = 'jds-product-price-row';
    priceRow.setAttribute('data-jds-role', 'price-row');
    const row = this._buildPriceRow(model);
    priceRow.appendChild(row);

    // 有封顶/原价且「不等于现价」时才额外展示划线原价 .origin-price（与主价同行），
    // priceEqualsOrig（原价==现价）时不再重复渲染，避免原价与主价冗余。
    if (model.origPrice != null && isFinite(model.origPrice) && model.origPrice > 0 &&
        !model.priceEqualsOrig && (!model.hasCurrent || model.origPrice > model.rawCurrent)) {
      priceRow.appendChild(this._buildOrigPriceRow(model));
    }

    // 出价人数：与价格同行、靠右（对齐原生「2人已出价」的位置），
    // 不再单独占一行，避免卡片比原生多一行导致高度/节奏不一致
    const bidCount = U.getProductBidCount(p);
    if (bidCount > 0) {
      const meta = document.createElement('div');
      // 出价人数：对齐京东原生语义 class .note
      meta.className = 'note';
      const bidEl = document.createElement('span');
      bidEl.className = 'jds-product-bid';
      bidEl.textContent = bidCount + getMessage('bidCountSuffix');
      meta.appendChild(bidEl);
      priceRow.appendChild(meta);
    }
    body.appendChild(priceRow);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 34/50 src/ui/product-tags.js ----
// JD-Auction-Search/src/ui/product-tags.js v1.6.28
// 商品标签（备件库自营 / 99成新 等）：多态字段归一 + 标题派生 + 标签行渲染
// 卡片整体构建见 ./products.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  /**
   * 归一化商品标签（接口多态字段 / DOM 提取 / 标题派生），最多 3 枚
   * @private
   * @param {Object} p - 商品对象
   * @returns {string[]}
   */
  global.JDSUI._getProductTags = function _getProductTags(p) {
    const out = [];
    const push = (v) => {
      if (v == null) return;
      if (typeof v === 'object') {
        push(v.name || v.text || v.tagName || v.label || v.title);
        return;
      }
      const t = String(v).trim();
      // 接口偶尔把多个标签拼成一个字符串（"备件库自营,99成新"），需拆开逐枚判断
      if (/[,，、|]/.test(t)) {
        t.split(/[,，、|]+/).forEach(push);
        return;
      }
      if (!t || t.length > 12 || out.indexOf(t) >= 0) return;
      out.push(t);
    };
    const raw = p && (p.tags || p.tagList || p.labels || p.serviceTags || p.businessTags || p.tagNames || p.tagText);
    if (Array.isArray(raw)) raw.forEach(push);
    else push(raw);
    if (!out.length && p) {
      // 标题派生：夺宝岛标题常以「【99成新】xx」开头，与原生卡片的成色标签一致；
      // 原生顺序：服务标签（备件库自营）在前，成色标签（99成新）在后
      const name = String(global.JDSUtils.getProductName(p) || '');
      if (name.indexOf('备件库') >= 0) push('备件库自营');
      const quality = name.match(/(全新|准新|未拆封|\d{1,2}成新)/);
      if (quality) push(quality[1]);
    }
    return out.slice(0, 3);
  };

  /**
   * 构建标签行（首枚红描边，其余灰描边，对齐原生商品卡）
   * @private
   * @param {string[]} tags - 标签文本
   * @returns {HTMLElement}
   */
  global.JDSUI._buildTagsRow = function _buildTagsRow(tags) {
    const row = document.createElement('div');
    row.className = 'jds-product-tags';
    row.setAttribute('data-jds-role', 'tags');
    tags.forEach((t, i) => {
      const el = document.createElement('span');
      el.className = 'jds-product-tag' + (i === 0 ? ' is-primary' : '');
      el.textContent = t;
      row.appendChild(el);
    });
    return row;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 35/50 src/ui/product-grid.js ----
// JD-Auction-Search/src/ui/product-grid.js v1.6.28
// 结果网格分页：首屏 60 条 + 加载更多 + 增量追加（后台续搜只追加新卡片，不重建已有 DOM）
// 卡片构建见 ./products.js，网格容器见 ./results/host.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  const PAGE_SIZE = 60;
  const ANIM_STEP = 0.03;
  const ANIM_MAX = 0.4;

  /** 追加指定区间 [from, to) 的卡片，返回实际追加数量 */
  global.JDSUI._appendCards = function _appendCards(grid, products, from, to) {
    const frag = document.createDocumentFragment();
    let added = 0;
    for (let i = from; i < to && i < products.length; i++) {
      const card = this._buildOwnCard(products[i]);
      card.style.animationDelay = Math.min(added * ANIM_STEP, ANIM_MAX) + 's';
      frag.appendChild(card);
      added++;
    }
    if (added) grid.appendChild(frag);
    return added;
  };

  /** 刷新「加载更多」按钮：按当前展开页数计算已显示条数 */
  global.JDSUI._updateLoadMore = function _updateLoadMore(grid, products, rendered) {
    const oldBtn = grid.parentNode && grid.parentNode.querySelector('.jds-load-more');
    if (oldBtn) oldBtn.remove();
    if (rendered >= products.length) return;
    const btn = document.createElement('button');
    btn.id = 'jds-load-more';
    btn.className = 'jds-load-more';
    btn.type = 'button';
    btn.textContent = getMessage('loadMore') + getMessage('loadMoreProgress', [rendered, products.length]);
    btn.addEventListener('click', () => {
      this._renderPage++;
      this._appendPage(grid, products);
      // 同步分页快照：后续增量刷新按用户已展开的页码继续渲染，不会回缩
      if (this._renderedState) this._renderedState.page = this._renderPage;
    });
    grid.parentNode.appendChild(btn);
  };

  /** 追加当前页卡片（this._renderPage 指定的一页） */
  global.JDSUI._appendPage = function _appendPage(grid, products) {
    const start = (this._renderPage - 1) * PAGE_SIZE;
    const end = start + PAGE_SIZE;
    this._appendCards(grid, products, start, end);
    this._updateLoadMore(grid, products, Math.min(products.length, end));
  };

  /** 同一结果集变长：只追加新卡片，保留已有卡片/倒计时/图片解码与用户展开的页码 */
  global.JDSUI._renderIncremental = function _renderIncremental(grid, products, fromIndex) {
    // 只追加到当前已展开的分页边界；否则新卡片会提前越过「加载更多」边界，
    // 用户再点加载更多时同一 id 会被重复追加。
    const limit = Math.min(products.length, this._renderPage * PAGE_SIZE);
    if (fromIndex < limit) this._appendCards(grid, products, fromIndex, limit);
    this._updateLoadMore(grid, products, limit);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 36/50 src/ui/products.js ----
// JD-Auction-Search/src/ui/products.js v1.6.28
// 商品渲染：统一使用扩展自带的内联样式卡片（图片+标题+价格），彻底摆脱对京东原生 DOM/CSS 的依赖，
// 保证跨页搜索结果在任意京东页面都稳定可见。
// 价格区渲染见 ./price-render.js，面板生命周期见 ./results.js，骨架屏见 ./skeleton.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};
  const getMessage = global.JDSUtils.getMessage;

  // 无图占位 emoji（📦）
  const IMG_PLACEHOLDER = '\u{1F4E6}';

  /**
   * 渲染商品列表到结果面板
   * 始终使用扩展自带的内联样式卡片（_buildOwnCard），不依赖京东原生卡片克隆，
   * 避免京东页面 CSS 导致克隆卡片在结果面板中不可见（显示空白）。
   * @param {Array} products - 商品数组
   * @param {string} [keyword] - 当前关键词；换词后即使首项相同也必须整表重建，避免旧结果卡片残留
   */
  global.JDSUI.renderProducts = function renderProducts(products, keyword) {
    const panel = this.resultsRoot && this.resultsRoot.querySelector('.jds-results-panel');
    if (!panel) return;

    if (!products || products.length === 0) {
      this.clearCountdowns();
      this._resetPanelContent(panel);
      this.gridElement = null;
      this._renderedState = null;
      this.showEmptyState();
      return;
    }
    this.hideEmptyState();

    // 判定「同一列表只是变长」= 关键词、首项 id 不变 且商品数比上次多。
    // 后台深搜每 ~180ms 增量刷新一次：此时只 append 新卡片，保留已有 DOM、倒计时、
    // 图片解码与用户已展开的分页；换关键词/结果集时才清空重建。
    const firstId = products[0] ? String(global.JDSUtils.getProductId(products[0]) || '') : '';
    const renderedKeyword = keyword == null ? '' : String(keyword);
    const prev = this._renderedState;
    const sameGrowingList = !!prev && prev.keyword === renderedKeyword &&
      prev.firstId === firstId && products.length > prev.length;
    if (sameGrowingList && this.gridElement && this.gridElement.isConnected) {
      this._renderIncremental(this.gridElement, products, prev.length);
      this._renderedState = { firstId, length: products.length, page: this._renderPage, keyword: renderedKeyword };
      return;
    }

    // 重渲染前清理上一轮倒计时注册，避免过期 DOM 引用导致内存泄漏与误更新
    this.clearCountdowns();
    this._resetPanelContent(panel);
    this._renderPage = 1;
    const grid = this._createGrid(panel);
    this.gridElement = grid;
    this._appendPage(grid, products);
    this._renderedState = { firstId, length: products.length, page: this._renderPage, keyword: renderedKeyword };
  };

  /**
   * 构建卡片图片区：有图用 <img>（referrerPolicy 规避防盗链），无图回退 emoji 占位
   * @private
   * @param {string|null} image - 主图 URL
   * @param {string} name - 商品名称（作为 alt）
   * @returns {HTMLElement}
   */
  global.JDSUI._buildCardImage = function _buildCardImage(image, name) {
    const imgWrap = document.createElement('div');
    imgWrap.className = 'jds-product-img';
    if (!image) {
      imgWrap.textContent = IMG_PLACEHOLDER;
      return imgWrap;
    }
    const img = document.createElement('img');
    img.className = 'jds-product-img-el';
    img.src = image;
    img.alt = name;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    // 属性方式绑定错误回退，规避 MV3 CSP 对 on* 属性的拦截
    img.onerror = () => { imgWrap.textContent = IMG_PLACEHOLDER; };
    imgWrap.appendChild(img);
    return imgWrap;
  };

  /**
   * 构建扩展自带商品卡片（类化标记，样式由浅 DOM 的 results/styles.js 驱动，
   * 对齐 prototype 的 .product-card 结构与设计令牌，保证跨页一致且不被京东 CSS 覆盖）
   * @private
   * @param {Object} p - 商品对象
   * @returns {HTMLElement}
   */
  global.JDSUI._buildOwnCard = function _buildOwnCard(p) {
    const U = global.JDSUtils;
    // 注：标题经 textContent 赋值（不会被解析为 HTML，本身防 XSS），无需 escapeHtml，
    // 否则已转义的 &amp;/&lt; 会被原样显示成乱码
    const name = U.getProductName(p) || '';
    const image = U.getProductImage(p);
    const url = U.getProductUrl(p);

    const card = document.createElement('a');
    card.className = 'jds-product-card';
    card.setAttribute('data-jds-role', 'product-card');
    // 语义化 id：优先用商品 id；无 id 时用稳定自增序号（避免用标题 encodeURIComponent 产生非法/重复 id）
    // 商品 id 可能含空格/点号等，id 属性要求合法标识符，统一规整为 [A-Za-z0-9_-]，原值保留在 data 属性便于排查
    const cardId = U.getProductId(p);
    const rawId = cardId != null
      ? String(cardId)
      : 'n' + (global.JDSUI._cardSeq = (global.JDSUI._cardSeq || 0) + 1);
    card.id = 'jds-card-' + rawId.replace(/[^A-Za-z0-9_-]/g, '_');
    card.setAttribute('data-jds-card-id', rawId);

    // 安全：仅在有合法 http(s) 链接时设置 href；无链接时不写 javascript: 伪协议
    // （MV3 CSP 与安全审计均不建议），改为可聚焦的 button 语义
    if (url) {
      card.href = url;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
    } else {
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
    }

    card.appendChild(this._buildCardImage(image, name));

    const body = document.createElement('div');
    body.className = 'jds-product-body';

    // 价格区（现价 + 划线原价 + 右侧出价人数，见 price-render.js）
    this._renderPriceSection(body, p, name);

    // 标签行（如「备件库自营」「99成新」），与原生卡片一致；无标签时不占位
    const tags = this._getProductTags(p);
    if (tags.length) body.appendChild(this._buildTagsRow(tags));

    const titleEl = document.createElement('div');
    titleEl.className = 'jds-product-name';
    titleEl.textContent = name;
    body.appendChild(titleEl);

    // 拍卖时间（原生位于标题之后、按钮之前）
    this._renderTimeSection(body, p);

    // 原生同款红底「立即出价」按钮（整卡本就是链接，此处只承担视觉）
    const bidBtn = document.createElement('span');
    bidBtn.className = 'jds-bid-btn';
    bidBtn.setAttribute('data-jds-role', 'bid-button');
    bidBtn.id = 'jds-bid-' + rawId.replace(/[^A-Za-z0-9_-]/g, '_');
    bidBtn.textContent = getMessage('bidNow');
    body.appendChild(bidBtn);

    card.appendChild(body);
    return card;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 37/50 src/ui/skeleton.js ----
// JD-Auction-Search/src/ui/skeleton.js v1.6.28
// 骨架屏：结果面板 fallback 网格容器创建与 shimmer 占位渲染
// 商品渲染见 products.js，面板生命周期见 results.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  /**
   * 确保结果面板内存在一个 fallback 网格容器（供骨架屏 / 回退卡片使用）
   * @private
   */
  global.JDSUI._ensureGrid = function _ensureGrid() {
    if (this.gridElement && this.gridElement.isConnected) return;
    this.gridElement = null;
    this._initResultsHost();
    const panel = this.resultsRoot && this.resultsRoot.querySelector('.jds-results-panel');
    if (!panel) return;
    let grid = panel.querySelector('.jds-product-grid');
    if (!grid) {
      grid = this._createGrid(panel);
    }
    this.gridElement = grid;
  };

  /**
   * 渲染骨架屏加载占位
   * @param {number} count - 骨架卡片数量
   */
  global.JDSUI.renderSkeletons = function renderSkeletons(count = 8) {
    this._ensureGrid();
    if (!this.gridElement) return;
    // 旧结果的分页按钮在网格外（panel 内），换骨架屏时必须一并移除，
    // 否则按钮仍可点击，向已清空的网格追加旧商品。
    const oldMore = this.gridElement.parentElement &&
      this.gridElement.parentElement.querySelector('.jds-load-more');
    if (oldMore) oldMore.remove();
    this.gridElement.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const card = document.createElement('div');
      card.className = 'jds-skeleton-card';
      card.innerHTML = '<div class="jds-skel jds-skel-img"></div>' +
        '<div class="jds-skel jds-skel-line"></div>' +
        '<div class="jds-skel jds-skel-line"></div>';
      this.gridElement.appendChild(card);
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 38/50 src/dom/index.js ----
// JD-Auction-Search/src/dom/index.js v1.6.28
// DOM 模块命名空间引导：聚合 observer（观察器）/ extract（提取）/ filter（过滤）

(function(global) {
  'use strict';

  // 各子模块通过 `global.JDSDom = global.JDSDom || {}` 自挂载，
  // 此处初始化共享状态字段。
  global.JDSDom = global.JDSDom || {};
  global.JDSDom.observer = null;
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 39/50 src/dom/selectors.js ----
// JD-Auction-Search/src/dom/selectors.js v1.6.28
// 京东页面 DOM 选择器集中配置：所有依赖京东结构的class匹配都在此维护，
// 改版时只需在此一处调整，避免散落在 toolbar/filter/observer/extract 多处。

(function (global) {
  'use strict';

  global.JDSDom = global.JDSDom || {};

  // 工具栏挂载容器（优先夺宝岛页头 auction_head）
  global.JDSDom.SELECTORS = {
    MOUNT: [
      'div.auction_head',
      '[class*="auction_head" i]',
      '#auction_head',
      '[id*="auction_head" i]',
      '[class*="auction-head" i]',
      '[class*="auctionHead" i]',
      '[data-module="auction_head"]'
    ],
    MOUNT_RIGHT: [
      '[class*="auction_head_right" i]',
      '[id*="auction_head_right" i]'
    ],
    // 商品列表外层容器（用于宽度对齐与卡片查找）
    LIST_CONTAINER: [
      '[class*="goods-list" i]', '[class*="auction-list" i]', '[class*="product-list" i]',
      '[class*="list" i]', '[class*="grid" i]', '[class*="goods" i]'
    ],
    // 精确商品卡片类
    CARD: [
      '[class*="auction-item" i]', '[class*="product-item" i]', '[class*="goods-item" i]',
      '[class*="auction-card" i]', '[class*="product-card" i]', '[class*="goods-card" i]'
    ],
    // MutationObserver 观察的根容器（取第一个命中的）
    OBSERVE: [
      '[class*="auction" i]', '[class*="product" i]', '[class*="goods" i]',
      '.jd-paipai', '#app', 'main'
    ],
    // 卡片名称元素：精确类优先，再回退模糊 class（排除 username/nickname 等）
    NAME: [
      '[class*="product-name" i]', '[class*="goods-name" i]', '[class*="item-name" i]',
      '[class*="auction-name" i]', '.name', '.title', 'h3', 'h4',
      '[class*="title" i]'
    ].concat([
      // 模糊回退：仅当精确类未命中时使用，且排除明显非商品名
      '[class*="name" i]:not([class*="user" i]):not([class*="nick" i]):not([class*="account" i]):not([class*="shop" i])'
    ]),
    // 价格元素：优先京东精确现价类 .p-price（与页面实际显示现价一致），
    // 其次宽泛 [class*="price"]（仍排除划线原价）；用户要求价格只取 p-price 现价
    PRICE: '.p-price, [class*="p-price" i], [class*="price-current" i], [class*="current-price" i], [class*="price" i]',
    // 原价选择器需带 price 语境：旧版 [class*="old"] / [class*="ref"] 会误命中
    // fold / gold / refresh / prefer 等无关节点，把无关数字当划线价
    ORIGIN: '[class~="old-price" i], [class~="oldPrice" i], [class*="origin-price" i], ' +
      '[class*="original-price" i], [class*="market-price" i], [class*="reference-price" i]',
    BID: '[class*="bid" i], [class*="apply" i], [class*="join" i], [class*="count" i], [class*="报名" i], [class*="出价" i]',
    // 拍卖时间元素：京东原生卡片用 .p-time 展示倒计时/结束时间（如「距结束 02:13:45」）
    TIME: '[class*="p-time" i], [class*="time" i]:not([class*="timeline" i]):not([class*="timeout" i]), [class*="countdown" i], [class*="remain" i], [class*="deadline" i]',
    IMG: 'img'
  };

  // 全局回退卡片选择器（列表容器未命中时），排除明显非商品项
  global.JDSDom.FALLBACK_CARD = '[class*="item" i]' +
    ':not([class*="nav" i]):not([class*="menu" i]):not([class*="page" i])' +
    ':not([class*="breadcrumb" i]):not([class*="tab" i]):not([class*="step" i])' +
    ':not([class*="option" i]):not([class*="cart" i]):not([class*="order" i])';

  /**
   * 按选择器数组顺序查找第一个命中的元素
   * @param {string[]} sels
   * @returns {Element|null}
   */
  global.JDSDom.queryFirst = function queryFirst(sels) {
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  };

  /**
   * 按选择器数组顺序收集所有命中的卡片（首个命中的容器内的卡片）
   * @param {string[]} containerSels
   * @param {string[]} cardSels
   * @returns {Element[]}
   */
  global.JDSDom.queryCards = function queryCards(containerSels, cardSels) {
    for (const sel of containerSels) {
      const container = document.querySelector(sel);
      if (container) {
        for (const cardSel of cardSels) {
          const found = container.querySelectorAll(cardSel);
          if (found.length) return Array.from(found);
        }
      }
    }
    return [];
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 40/50 src/dom/observer.js ----
// JD-Auction-Search/src/dom/observer.js v1.6.28
// DOM 观察器：监听页面商品列表变化（搜索态下由面板接管，跳过原生更新）

(function(global) {
  'use strict';

  global.JDSDom = global.JDSDom || {};

  /**
   * 初始化DOM观察器
   * @param {Object} state - 应用状态
   * @param {Function} onChange - 变化回调
   */
  global.JDSDom.observeDOM = function observeDOM(state, onChange) {
    // 重复 init / SPA 热重载时先停掉旧实例：否则旧 observer 继续回调、旧 timer 也无人清理
    this.stopObservation();
    const container = this._getObservedContainer();

    // 节流：京东列表频繁切换 class/style（hover、懒加载 img 的 data-src→src 等）
    // 会瞬时触发大量回调；debounce 150ms 合并抖动，避免浏览态高频冗余重渲染
    let scheduled = false;
    let timer = null;
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      timer = setTimeout(() => {
        scheduled = false;
        onChange();
      }, 150);
    };

    this.observer = new MutationObserver((mutations) => {
      let shouldUpdate = false;
      for (const mutation of mutations) {
        // 新增/移除节点（如分页加载、列表重渲染）
        if (mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0) {
          shouldUpdate = true;
          break;
        }
        // 已有商品卡的价格/状态等文本或属性实时变化（无新增节点，如竞价刷新）
        if ((mutation.type === 'characterData' || mutation.type === 'attributes') &&
            mutation.target && mutation.target.nodeType === Node.ELEMENT_NODE) {
          shouldUpdate = true;
          break;
        }
      }
      if (shouldUpdate) {
        schedule();
      }
    });

    this.observer._jdsCancel = () => { if (timer) clearTimeout(timer); scheduled = false; };

    this.observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      // attributeFilter 只接受精确属性名，不支持 'data-*' 通配
      // （历史缺陷：写 'data-*' 无效，懒加载 img 的 data-src→src 切换反而漏观察）
      attributeFilter: ['class', 'style', 'src', 'href']
    });
  };

  /**
   * 获取需要观察的容器
   * @private
   * @returns {HTMLElement}
   */
  global.JDSDom._getObservedContainer = function _getObservedContainer() {
    // 兜底 document.documentElement 而非 document.body：脚本在 body 创建前执行时
    // document.body 为 null，MutationObserver.observe(null) 会抛异常导致 init 中断
    return this.queryFirst(this.SELECTORS.OBSERVE) || document.body || document.documentElement;
  };

  /**
   * 停止观察
   */
  global.JDSDom.stopObservation = function stopObservation() {
    if (this.observer) {
      if (this.observer._jdsCancel) this.observer._jdsCancel();
      this.observer.disconnect();
      this.observer = null;
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 41/50 src/dom/extract.js ----
// JD-Auction-Search/src/dom/extract.js v1.6.28
// DOM 提取：从真实商品卡片提取完整字段（id/name/price/image/url）
// 价格文本回查见 ./price-text.js，原生列表显隐见 ./native-list.js

(function(global) {
  'use strict';

  global.JDSDom = global.JDSDom || {};

  // 名称长度合理区间（过短为图标/标签，过长为整卡文本污染）
  const NAME_MIN = 2;
  const NAME_MAX = 200;
  // 安全链接/图片：仅 http(s) 与协议相对
  const SAFE_URL_RE = /^https?:|^\/\//i;

  /**
   * 从卡片中提取商品名称：精确类优先，再回退 <a title>
   * @private
   * @param {HTMLElement} card - 商品卡片
   * @returns {string} 未通过长度校验时返回空串
   */
  global.JDSDom._extractName = function _extractName(card) {
    let nameRaw = '';
    for (const sel of this.SELECTORS.NAME) {
      const el = card.querySelector(sel);
      const t = el ? (el.textContent || '').trim() : '';
      if (t && t.length >= NAME_MIN && t.length <= NAME_MAX) { nameRaw = t; break; }
    }
    if (!nameRaw) {
      // 避免匹配到包裹整张卡片的 <a>（其 textContent 为整卡文本，会污染名称）
      const aEl = card.querySelector('a[title]');
      nameRaw = aEl ? (aEl.getAttribute('title') || '').trim() : '';
    }
    if (!nameRaw || nameRaw.length < NAME_MIN || nameRaw.length > NAME_MAX) return '';
    return nameRaw;
  };

  /**
   * 从卡片中提取现价 / 原价 / 出价人数
   * @private
   * @param {HTMLElement} card - 商品卡片
   * @returns {{price:number, priceText:string, originalPrice:number, bidCount:number}}
   */
  global.JDSDom._extractPrices = function _extractPrices(card) {
    // 现价：优先京东精确现价元素 .p-price（页面实际显示现价），
    // 其次取其它 class 含 price 且非 origin(划线原价) 的元素，保证价格等于 span.p-price
    const pPriceEl = card.querySelector('.p-price, [class*="p-price" i]');
    const priceEls = card.querySelectorAll(this.SELECTORS.PRICE);
    const priceEl = (pPriceEl && !/origin/i.test(pPriceEl.className) ? pPriceEl
      : Array.from(priceEls).find(e => !/origin/i.test(e.className)))
      || priceEls[0] || null;
    // 现价金额实际在 .p-price 内的 <i> 标签（如 <div class="p-price"><i>¥1,288.00</i></div>），
    // 直接取 .p-price 全文会混入「起拍/封顶」等杂文；故金额优先取 .p-price i 文本，
    // 无 <i> 时回退 .p-price 全文。保留原始文本供渲染层直接显示，避免单位/千分位误差。
    const priceAmountEl = (pPriceEl && pPriceEl.querySelector('i')) || null;
    const priceText = priceAmountEl
      ? priceAmountEl.textContent.replace(/\s+/g, ' ').trim()
      : (priceEl ? priceEl.textContent.replace(/\s+/g, ' ').trim() : '');
    const price = priceAmountEl
      ? global.JDSUtils.parsePrice(priceAmountEl.textContent)
      : (priceEl ? global.JDSUtils.parsePrice(priceEl.textContent) : 0);

    // 原价：优先取 class 含 old/original/origin/market/ref 的划线价片段（避免与现价同元素）
    let originalPrice = 0;
    const origEl = card.querySelector(this.SELECTORS.ORIGIN);
    if (origEl && origEl !== priceEl) {
      const o = global.JDSUtils.parsePrice(origEl.textContent);
      if (o > 0) originalPrice = o;
    }

    // 出价人数：取 class 含 bid/apply/join/count/报名/出价 的数字片段
    let bidCount = 0;
    const bidEl = card.querySelector(this.SELECTORS.BID);
    if (bidEl) {
      const bRaw = bidEl.textContent.replace(/[^\d]/g, '');
      if (bRaw) bidCount = Number(bRaw);
    }

    // 拍卖时间：京东原生卡片用 .p-time 展示倒计时/结束时间（如「距结束 02:13:45」）
    let timeText = '';
    const timeEl = card.querySelector(this.SELECTORS.TIME);
    if (timeEl) timeText = timeEl.textContent.replace(/\s+/g, ' ').trim();
    return { price, priceText, originalPrice, bidCount, timeText };
  };

  /**
   * 从单张卡片构建商品对象（含接口规范字段映射）
   * @private
   * @param {HTMLElement} card - 商品卡片
   * @returns {Object|null} 非商品项返回 null
   */
  global.JDSDom._buildProductFromCard = function _buildProductFromCard(card) {
    const nameRaw = this._extractName(card);
    if (!nameRaw) return null;

    const { price, priceText, originalPrice, bidCount, timeText } = this._extractPrices(card);

    const imgEl = card.querySelector(this.SELECTORS.IMG);
    const img = imgEl
      ? (imgEl.getAttribute('src') ||
        imgEl.getAttribute('data-src') ||
        imgEl.getAttribute('data-original') || '')
      : '';

    const aEl = card.closest('a') || card.querySelector('a');
    const url = aEl ? (aEl.href || '') : '';

    let id = '';
    const urlMatch = url.match(/\/auction-detail\/(\d+)/i) || url.match(/(\d{6,})/);
    if (urlMatch) id = urlMatch[1];
    if (!id) id = this._cardIdFallback(card, nameRaw);
    // 详情链接白名单校验：仅 jd.com/当前站点；非详情路径不伪造链接
    const safeDetailUrl = (url && /\/auction-detail\//i.test(url))
      ? global.JDSUtils.getProductUrl({ url })
      : null;
    const hasDetail = !!safeDetailUrl;
    const hasImg = SAFE_URL_RE.test(img);
    // 商品性校验：分类导航/标签/文字项等虽有名称但无详情链接也无主图，不应当作商品混入结果。
    // 必须有「详情链接」或「主图」其一才算商品卡（价格非硬要求，避免误杀暂未显示价的起拍卡）
    if (!hasDetail && !hasImg) return null;

    const product = {
      id,
      name: nameRaw,
      title: nameRaw,
      price,
      priceText,
      originalPrice,
      bidCount,
      image: hasImg ? img : '',
      url: safeDetailUrl || '',
      timeText: timeText || ''
    };
    // 原生卡片上的服务/成色标签（备件库自营 / 99成新）：DOM 兜底时一并带上，
    // 让结果面板卡片的信息结构与原生完全一致（接口数据缺失这些字段时尤其重要）
    const tagText = String(card.textContent || '').replace(/\s+/g, ' ');
    const tags = [];
    if (tagText.indexOf('备件库自营') >= 0) tags.push('备件库自营');
    else if (tagText.indexOf('京东自营') >= 0) tags.push('京东自营');
    const q = tagText.match(/(全新|准新|未拆封|\d{1,2}成新)/);
    if (q) tags.push(q[1]);
    if (tags.length) product.tags = tags;
    // 映射到接口路径的规范字段，使统一渲染层（utils/price.js / ui/products.js）正确识别：
    // - 有出价(bidCount>0) → 现价 currentPrice；无出价 → 起拍价 startPrice（currentPrice 留空）
    // - 划线原价 originalPrice → cappedPrice；出价人数 bidCount → recordCount
    if (bidCount > 0) {
      product.currentPrice = price;
      product.recordCount = bidCount;
    } else {
      product.startPrice = price;
    }
    if (originalPrice > 0) product.cappedPrice = originalPrice;
    return product;
  };

  /**
   * 从DOM中提取商品 — 仅从真实商品卡片提取完整字段（id/name/price/image/url）
   * 使 API 拦截失败时的搜索兜底也能渲染真实主图/价格/链接，而非仅文本
   * @returns {Array} 商品数组
   */
  global.JDSDom.extractProductsFromDOM = function extractProductsFromDOM() {
    const containers = this._getProductContainers();
    const products = [];

    // 全部选择器未命中（京东改版/页面结构变化）：显式告警，避免静默返回空结果
    if (!containers.length) {
      global.JDSUtils.showToast('toastDomExtractFailed');
      return products;
    }

    containers.forEach(card => {
      const product = this._buildProductFromCard(card);
      if (product) products.push(product);
    });

    return products;
  };

  /**
   * 为 DOM 提取的商品生成稳定去重 id（优先 data-* 属性，其次 name+class 哈希）
   * @private
   * @param {HTMLElement} card - 商品卡片
   * @param {string} name - 商品名称
   * @returns {string}
   */
  global.JDSDom._cardIdFallback = function _cardIdFallback(card, name) {
    const ds = card.getAttribute && (
      card.getAttribute('data-id') ||
      card.getAttribute('data-sku') ||
      card.getAttribute('data-productid') ||
      card.getAttribute('data-pid')
    );
    if (ds) return ds;
    let h = 0;
    const s = String(name || ''); // 只哈希名称：className 随 hover/选中态变化会导致同商品 id 漂移
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return 'dom-' + (h >>> 0);
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 42/50 src/dom/price-text.js ----
// JD-Auction-Search/src/dom/price-text.js v1.6.28
// 原生卡片价格文本回查：按商品名从页面 .p-price 取实际显示价（带缓存）
// 商品字段提取见 ./extract.js

(function(global) {
  'use strict';

  global.JDSDom = global.JDSDom || {};

  /**
   * 从单张原生卡片提取商品名（按 SELECTORS.NAME 优先级）
   * @private
   * @param {HTMLElement} card - 原生商品卡片
   * @returns {string}
   */
  global.JDSDom._cardName = function _cardName(card) {
    for (const sel of this.SELECTORS.NAME) {
      const el = card.querySelector(sel);
      const t = el ? (el.textContent || '').trim() : '';
      if (t) return t;
    }
    return '';
  };

  /**
   * 从单张原生卡片提取现价文本（排除划线原价元素）
   * @private
   * @param {HTMLElement} card - 原生商品卡片
   * @returns {string} 如 "¥1,288.00"，无则空串
   */
  global.JDSDom._cardPriceText = function _cardPriceText(card) {
    const pEl = card.querySelector('.p-price, [class*="p-price" i]');
    const priceEl = pEl || (Array.from(card.querySelectorAll(this.SELECTORS.PRICE))
      .find(e => !/origin/i.test(e.className))) || null;
    if (!priceEl) return '';
    // 现价金额实际在 .p-price 内的 <i> 标签；直接取全文会混入「起拍/封顶」等杂文，
    // 故优先取 .p-price i 文本，无 <i> 时回退元素全文。
    const amountEl = (pEl && pEl.querySelector('i')) || null;
    const src = amountEl || priceEl;
    return src.textContent.replace(/\s+/g, ' ').trim();
  };

  /**
   * 按商品名称从页面原生卡片取 .p-price 实际价格文本
   * 渲染结果卡片时用于以页面真实显示价为准，避免接口字段名/单位（分/元）猜测导致的价格不准。
   * 原生列表隐藏(display:none)时 textContent 仍可读取，故搜索态仍可命中。
   * @param {string} name - 商品名称
   * @returns {string|null} 如 "¥1,288.00"，无匹配返回 null
   */
  global.JDSDom.getProductPriceText = function getProductPriceText(name) {
    if (!name || typeof name !== 'string') return null;
    const target = name.trim();
    if (target.length < 2) return null;
    let cards;
    try {
      cards = this._getProductContainers();
    } catch (e) {
      // 非浏览器/测试环境下容器查询不可用时安全回退
      return null;
    }
    if (!cards || typeof cards.forEach !== 'function') return null;

    // 性能：首次调用构建 name→priceText 缓存（页面商品名基本唯一），
    // 避免每张结果卡渲染都全量遍历所有原生卡片导致 O(N²) 卡顿
    if (!this._priceTextCache) {
      this._priceTextCache = new Map();
      for (const card of cards) {
        const cardName = this._cardName(card);
        if (!cardName || cardName.length < 2) continue;
        const txt = this._cardPriceText(card);
        if (txt) this._priceTextCache.set(cardName, txt);
      }
    }
    if (this._priceTextCache.has(target)) return this._priceTextCache.get(target);

    // 缓存未命中时仅接受完全同名：旧实现的前缀/后缀包含会把
    // 「iPhone 13」误配到「iPhone 13 Pro」，进而显示相邻商品的价格。
    // 宁可不回查（回退接口价），也不串卡取错价。
    for (const card of cards) {
      const cardName = this._cardName(card);
      if (cardName !== target) continue;
      const txt = this._cardPriceText(card);
      if (txt) return txt;
    }
    return null;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 43/50 src/dom/native-list.js ----
// JD-Auction-Search/src/dom/native-list.js v1.6.28
// 原生列表显隐：搜索态隐藏京东原生商品列表，退出搜索态恢复
// 商品提取见 ./extract.js

(function(global) {
  'use strict';

  global.JDSDom = global.JDSDom || {};

  /**
   * 隐藏原生商品列表 — 多页面搜索模式下，结果由扩展结果面板渲染
   * 优先隐藏整个列表容器（而非逐张卡片）：京东为虚拟列表/懒加载，
   * 仅隐藏卡片时京东可能不再维护这些卡片的可见性，导致清空搜索后即便恢复
   * 卡片 display 原生列表仍空白；隐藏整个容器后，容器重新可见时京东会自行重渲染
   */
  global.JDSDom.hideNativeProducts = function hideNativeProducts() {
    this._toggleNativeProducts('none');
  };

  /**
   * 恢复原生商品列表显示
   */
  global.JDSDom.showNativeProducts = function showNativeProducts() {
    this._toggleNativeProducts('');
  };

  /**
   * 切换原生列表 display（隐藏/恢复共用实现）
   * @private
   * @param {string} display - CSS display 值（'none' 隐藏，'' 恢复）
   */
  global.JDSDom._toggleNativeProducts = function _toggleNativeProducts(display) {
    const container = this.getProductListContainer();
    if (container) {
      container.style.display = display;
    } else {
      this._getProductContainers().forEach(el => { el.style.display = display; });
    }
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 44/50 src/dom/filter.js ----
// JD-Auction-Search/src/dom/filter.js v1.6.28
// 原生列表过滤：根据关键词更新页面商品显隐（浏览态）；产品容器精确定位

(function(global) {
  'use strict';

  global.JDSDom = global.JDSDom || {};

  /**
   * 更新页面上的商品展示
   * @param {Object} state - 应用状态
   */
  global.JDSDom.updateProductDisplay = function updateProductDisplay(state) {
    const productContainers = this._getProductContainers();

    // 纯空白关键词等同于未搜索：不能把整页商品全部隐藏
    const kw = String(state.keyword || '').trim().toLowerCase();
    if (!kw) {
      // 没有搜索，恢复所有
      productContainers.forEach(el => el.style.display = '');
      return;
    }

    // 先显示所有商品，然后隐藏不匹配的
    productContainers.forEach(el => el.style.display = '');

    // 精确匹配：优先用 filteredProducts 的 id 集合，从卡片链接中提取 auction-detail/{id}
    // 比对，避免「全文 includes」在商品名互含/描述含关键词时误显或漏显
    const matchedIds = new Set(
      state.filteredProducts
        .map(p => String(global.JDSUtils.getProductId(p) || ''))
        .filter(Boolean)
    );

    productContainers.forEach(container => {
      let shouldShow = false;
      let hasId = false;

      if (matchedIds.size) {
        const anchor = container.querySelector('a[href]');
        const href = anchor ? anchor.getAttribute('href') : '';
        const m = /\/auction-detail\/(\d+)/i.exec(href || '');
        if (m) {
          hasId = true;
          if (matchedIds.has(m[1])) shouldShow = true;
        }
      }

      // 仅对「确实没有详情 id」的卡片回退关键词全文匹配；
      // 有 id 但不匹配时不得再靠描述文字误显（例如描述里提到关键词的相邻商品）
      if (!shouldShow && !hasId) {
        shouldShow = container.textContent.toLowerCase().includes(kw);
      }

      container.style.display = shouldShow ? '' : 'none';
    });
  };

  /**
   * 获取商品容器（卡片）
   * 优先在已知列表容器内查找精确的商品卡片类，避免 [class*="item"] 过宽
   * 误匹配 nav-item / page-item / breadcrumb-item 等非商品元素（审查高优 #1）
   * @private
   * @returns {Array<HTMLElement>}
   */
  global.JDSDom._getProductContainers = function _getProductContainers() {
    let cards = this.queryCards(this.SELECTORS.LIST_CONTAINER, this.SELECTORS.CARD);

    // 列表容器未命中时，全局回退（仍排除明显非商品项，缓解过宽匹配）
    if (!cards.length) {
      cards = Array.from(document.querySelectorAll(this.FALLBACK_CARD));
    }

    return cards;
  };

  /**
   * 获取商品列表容器（列表外层包裹元素），用于让结果面板宽度与原始列表对齐
   * 逻辑与 _getProductContainers 一致，但返回容器本身而非卡片
   * @returns {HTMLElement|null}
   */
  global.JDSDom.getProductListContainer = function getProductListContainer() {
    let container = null;
    for (const sel of this.SELECTORS.LIST_CONTAINER) {
      const el = document.querySelector(sel);
      if (el && el.querySelectorAll(this.SELECTORS.CARD.join(',')).length) {
        container = el;
        break;
      }
    }

    // 回退：取首个商品卡片的父容器
    if (!container) {
      const firstCard = document.querySelector(this.SELECTORS.CARD.join(','));
      container = firstCard ? firstCard.parentElement : null;
    }

    return container;
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 45/50 src/content/instrument.js ----
// JD-Auction-Search/src/content/instrument.js v1.6.28
// 埋点接线：把内容层关键节点转成遥测事件，事件名/字段白名单由 telemetry/schema.js 把关
// 设计约束：所有方法在没有遥测模块、未开启开关或端点为空时静默返回，调用方无需判空

(function (global) {
  'use strict';

  global.JDSContent = global.JDSContent || {};
  const Instrument = global.JDSContent.Instrument = {};

  /** 取遥测命名空间（window.__JDS__.JDSTelemetry）；缺失或不可用返回 null */
  function telemetry() {
    const T = global.JDSTelemetry;
    return T && typeof T.emit === 'function' ? T : null;
  }

  /**
   * 注入成功
   * @param {string} page - 'list' | 'detail'
   */
  Instrument.initOk = function initOk(page) {
    const T = telemetry();
    if (T) T.emit('inject', { ok: true, page: page || 'list' });
  };

  /**
   * 注入失败或主动跳过
   * @param {string} page - 'list' | 'detail' | 'other'
   * @param {string} code - 错误码（telemetry/codes.js）
   */
  Instrument.initFail = function initFail(page, code) {
    const T = telemetry();
    if (T) T.emit('inject', { ok: false, page: page || 'other', reason: code });
  };

  /**
   * 运行期异常：只上报稳定码 + 首行哈希，绝不外发原始 message 或堆栈
   * @param {string} code - telemetry/codes.js 中的 RUN* 码
   * @param {string} phase - 发生阶段（短标识）
   * @param {*} err - Error 或任意抛出值
   */
  Instrument.error = function error(code, phase, err) {
    const T = telemetry();
    if (!T || typeof T.hash !== 'function') return;
    const msg = err && err.message ? err.message : String(err == null ? '' : err);
    const firstLine = msg.split('\n')[0];
    T.emit('error', { code: code, phase: phase, hash: T.hash(firstLine) });
  };

  /**
   * 绑定全局异常钩子（幂等）；仅目标页绑定，避免在其它页面产生噪音
   * @returns {boolean} 是否已绑定
   */
  Instrument.bindGlobalErrors = function bindGlobalErrors() {
    if (Instrument._bound) return false;
    if (typeof window.addEventListener !== 'function') return false;
    Instrument._bound = true;
    window.addEventListener('error', function onError(e) {
      const target = e && (e.error || e.message);
      Instrument.error('RUN001', 'global', target);
    });
    window.addEventListener('unhandledrejection', function onRejection(e) {
      Instrument.error('RUN002', 'promise', e && e.reason);
    });
    return true;
  };

  /** 会话开始：形态 / 语言，粗粒度环境信息，不含任何页面内容 */
  Instrument.session = function session() {
    const T = telemetry();
    if (!T) return;
    const nav = window.navigator || {};
    const ua = nav.userAgent || '';
    T.emit('session_start', {
      kind: (global.JDSPlatform && global.JDSPlatform.kind) || 'userscript',
      browser: /Edg\//.test(ua) ? 'edge' : (/Firefox\//.test(ua) ? 'firefox' : 'chromium'),
      lang: nav.language || 'unknown'
    });
  };
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 46/50 src/content/enhancer.js ----
// JD-Auction-Search/src/content/enhancer.js v1.6.28
// 主增强器：状态、初始化、生命周期与页面类型判断

(function (global) {
  'use strict';

  global.JDSContent = global.JDSContent || {};

  /**
   * 埋点接线（content/instrument.js）；未加载时返回 null，调用方据此跳过
   * @returns {Object|null}
   */
  function instrument() {
    return global.JDSContent && global.JDSContent.Instrument ? global.JDSContent.Instrument : null;
  }

  const AuctionSearchEnhancer = {
    state: {
      products: [],
      filteredProducts: [],
      keyword: '',
      isLoading: false,
      searchMode: false
    },

    /**
     * 接口挂钩（可在 DOM 就绪前调用，油猴 document-start 下越早越好）
     * 与 init 分离：挂钩只依赖 api 层，UI/观察器依赖 DOM
     */
    hook() {
      if (this._hooked) return;
      // 依赖 _handleApiResponse（由 content/search.js 注入），缺失时跳过，
      // 避免初始化 UI 时捕获到响应却无处理函数而崩溃
      if (typeof this._handleApiResponse !== 'function') return;
      this._hooked = true;
      global.JDSApi.interceptApi(this.state, (data) => this._handleApiResponse(data));
    },

    /**
     * 是否允许注入：仅夺宝岛/拍拍列表相关页面。
     * 普通京东搜索结果页（search.jd.com）及站点内 /search 路径不注入，
     * 避免脚本工具栏/覆盖层出现在非目标页面（旧版宽匹配安装也受此守卫保护）。
     * @private
     * @returns {boolean}
     */
    _isSupportedPage() {
      const loc = (typeof document !== 'undefined' && document.location) || {};
      const host = String(loc.hostname || '').toLowerCase();
      if (host !== '1paipai.jd.com') return false;
      const path = String(loc.pathname || '').toLowerCase();
      return !/^\/search(?:[./]|$)/.test(path);
    },

    /**
     * 初始化应用
     */
    init() {
      // 页面类型守卫：普通京东搜索页不注入 UI / 拦截器
      if (!this._isSupportedPage()) {
        const insSkip = instrument();
        if (insSkip) insSkip.initFail('other', 'INJ005');
        return;
      }
      // 幂等守卫：SPA 局部刷新或重复调用时避免重复挂载 UI / 重复包裹 fetch（否则拦截会嵌套两次）
      if (this._inited) return;
      // 依赖方法（由 content/search.js、content/deep-search.js 在加载时注入）运行时判空：
      // 若脚本因加载顺序错误/加载失败而缺失，直接挂载 UI/拦截器会在用户交互时崩溃。
      // 缺失时告警并安全退出，不注入，避免白屏/静默失效。
      if (typeof this._applyFilterAndUpdate !== 'function' ||
          typeof this._handleApiResponse !== 'function' ||
          typeof this._autoLoadProducts !== 'function') {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[JD-Auction-Search] 模块注入缺失，跳过初始化（检查 manifest 脚本加载顺序）');
        }
        const insFail = instrument(); if (insFail) insFail.initFail('list', 'INJ004');
        return;
      }
      this._inited = true;
      const insOk = instrument();
      if (insOk) insOk.initOk(this._isDetailPage() ? 'detail' : 'list');

      // 重置加载标志（destroy 后将 _inited 置 false，重新 init 时需复位，
      // 否则旧 _allLoaded=true 会阻止重新聚合分页数据）；已有 products 保留复用。
      // _allLoaded 标记「已成功全量聚合」（成功才置位）；_loadRetries 限制全量重放重试次数
      // （最多 3 次，防止模板永久缺失时无限重放）；_loadPromise 为进行中的加载单飞 Promise。
      this.state._allLoaded = false;
      this.state._loadingAll = false;
      this.state.isLoading = false;
      this._loadPromise = null;
      this._loadRetries = 0;
      this._detailRetry = false;
      this._resumeTimer = null;
      this._resumeRunning = false;
      this._resumeStopped = false;
      this._resumeFromPage = 1;
      this._resumeFailures = 0;

      // 注入 Toast 样式（内联，两环境通用；幂等）
      global.JDSUtils.injectToastStyles();

      // 渲染UI
      global.JDSUI.renderSearchUI(this.state, {
        onInput: () => this._applyFilterAndUpdate(),
        onSearch: () => this._applyFilterAndUpdate(),
        onClear: () => this._applyFilterAndUpdate()
      });

      // 接口挂钩（幂等；content.js 已在 document-start 调过一次）
      this.hook();

      // 观察DOM变化
      global.JDSDom.observeDOM(this.state, () => {
        // 搜索态：原生列表被结果面板遮挡，但京东仍会异步渲染卡片。
        // 接口长时间无数据时，持续用 DOM 兜底补齐，避免「接口挂了 → 面板永远空」；
        // 已有数据时不重复提取，防止每 150ms 全量扫描列表。
        if (this.state.searchMode) {
          if (this.state.products.length === 0 && !this._isDetailPage()) {
            const domProducts = global.JDSDom.extractProductsFromDOM();
            if (domProducts.length) {
              this.state.products = global.JDSUtils.deduplicateProducts(domProducts);
              this.state._apiFailed = false;
              if (typeof this._scheduleFilterUpdate === 'function') this._scheduleFilterUpdate(0);
            }
          }
          return;
        }
        // 原生列表变化（DOM 提取价格缓存基于页面结构）需失效缓存，下次渲染重新构建
        global.JDSDom._priceTextCache = null;
        global.JDSDom.updateProductDisplay(this.state);
      });

      // 标记全局加载中：加载完成前进入搜索态展示骨架屏（见 _autoLoadProducts）
      this.state.isLoading = true;

      // 首屏预热：仅有真实请求模板时才做后台聚合，否则空跑一遍 120 页预算纯属浪费，
      // 等首次搜索时由 _applyFilterAndUpdate 按需触发（用户不搜索就不发重放请求）
      this._autoLoadTimer = setTimeout(() => {
        if (!global.JDSApi._requestTemplate) {
          this.state.isLoading = false;
          return;
        }
        this._loadSingle();
      }, 2000);
    },

    /**
     * 全量聚合单飞入口：预热、首搜、详情页重试共用同一个在途 Promise。
     * 旧实现三处各自调用 _autoLoadProducts()，会在「预热未完成时用户已搜索」等时序下并行跑两条
     * 120 页重放链路，导致请求预算互相挤占、isLoading 反复复位、结果面板抖动。
     * @private
     * @returns {Promise<void>} 本次聚合结束（失败已吞掉，不向调用方抛错）
     */
    _loadSingle() {
      if (this._loadPromise) return this._loadPromise;
      const run = this._autoLoadProducts()
        .catch(() => {})
        .then(() => {
          if (this._loadPromise === run) this._loadPromise = null;
        });
      this._loadPromise = run;
      return run;
    },

    /**
     * 是否处于商品详情页（/auction-detail）
     * 详情页搜索须基于全局聚合数据，禁止回退“当前页 DOM”搜索
     * @private
     * @returns {boolean}
     */
    _isDetailPage() {
      return /auction-detail/i.test(location.pathname) || /auction-detail/i.test(location.href);
    },

    /**
     * 销毁应用
     */
    destroy() {
      this._inited = false;
      this._hooked = false;
      if (this._autoLoadTimer) { clearTimeout(this._autoLoadTimer); this._autoLoadTimer = null; }
      if (this._filterTimer) { clearTimeout(this._filterTimer); this._filterTimer = null; }
      if (this._detailRetryTimer) { clearTimeout(this._detailRetryTimer); this._detailRetryTimer = null; }
      if (this._resumeTimer) { clearTimeout(this._resumeTimer); this._resumeTimer = null; }
      this._loadPromise = null;
      this._resumeTimer = null;
      this._resumeRunning = false;
      this._resumeFromPage = 1;
      this._resumeFailures = 0;
      global.JDSDom.stopObservation();
      global.JDSUI.destroy();
      // 先取消在途聚合代际，再还原原生 API：避免销毁后继续发出分页请求
      global.JDSApi.cancelRun();
      global.JDSApi.restoreApi();
    }
  };

  global.JDSContent.AuctionSearchEnhancer = AuctionSearchEnhancer;
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 47/50 src/content/search.js ----
// JD-Auction-Search/src/content/search.js v1.6.28
// 搜索编排：API 响应处理、过滤与跨页自动加载

(function (global) {
  'use strict';

  global.JDSContent = global.JDSContent || {};
  // 判空：enhancer.js 未加载时 global.JDSContent.AuctionSearchEnhancer 为 undefined，
  // 直接挂载方法会抛 TypeError；判空后本模块保持无害（后续 init 时由 content.js 兜底告警）
  const enhancer = global.JDSContent.AuctionSearchEnhancer;
  if (!enhancer) return;

  /**
   * 处理API响应
   * @private
   */
  enhancer._handleApiResponse = function (data) {
    const products = global.JDSUtils.extractProductsFromResponse(data);

    if (products.length > 0) {
      // 拦截器增量捕获到数据：清除先前的「加载失败」标记，恢复正常展示
      this.state._apiFailed = false;
      // 真实接口已返回商品：复位「全量重放失败次数」。旧实现把计数当全局状态累计，
      // 首屏模板晚到导致前 3 次空跑后，计数永久停在 3，后续即使模板就绪也再不会重放，
      // 搜索结果永远只有当前页（毒化）。
      this._loadRetries = 0;
      this.state.products = global.JDSUtils.deduplicateProducts([
        ...this.state.products,
        ...products
      ]);
      // 仅在搜索态（结果面板接管）时才即时刷新；浏览态由原生列表展示，避免每帧冗余重渲染
      if (this.state.searchMode) this._applyFilterAndUpdate();
    }
  };

  /**
   * 应用过滤器并更新
   * @private
   */
  enhancer._applyFilterAndUpdate = function () {
    // 手动/最终刷新优先：取消可能排队的增量刷新，避免同一状态渲染两次
    if (this._filterTimer) { clearTimeout(this._filterTimer); this._filterTimer = null; }
    // 兜底：搜索时若尚无商品数据，先尝试从当前 DOM 提取，确保有结果可搜
    // 商品详情页（/auction-detail）不做当前页 DOM 兜底，避免“只搜当前页”，
    // 详情页搜索统一基于全局聚合数据 state.products，保持与列表页一致的全局搜索
    if (this.state.products.length === 0 && !this._isDetailPage()) {
      const domProducts = global.JDSDom.extractProductsFromDOM();
      if (domProducts.length) {
        this.state.products = global.JDSUtils.deduplicateProducts(domProducts);
        // DOM 兜底成功拿到数据：清除先前的「加载失败」标记，恢复正常展示
        this.state._apiFailed = false;
      }
    }

    this._applyFilter();
    const filtered = this.state.filteredProducts;

    // 实时刷新工具栏匹配计数（浏览态归零）
    global.JDSUI.updateResultCount(filtered.length);

    // 是否处于筛选态（有非空关键词即进入搜索模式；纯空白视为未搜索）
    const hasFilter = String(this.state.keyword || '').trim().length > 0;

    if (hasFilter) {
      // 跨页搜索模式：基于聚合全部分页数据渲染结果面板
      // 注意：不再把原生列表 display:none（旧实现）。京东为虚拟列表/懒加载，
      // 整个列表容器被 display:none 期间会卸载卡片，恢复 display 后京东也常不自动重绘，
      // 导致「清除搜索后原生列表空白、商品不恢复」。改为仅用结果面板（fixed 白底覆盖层）
      // 遮挡原生列表，原生列表始终存活、京东持续维护，清除搜索后面板隐藏即天然恢复。
      this.state.searchMode = true;
      // 用户重新进入搜索态：解除「清空搜索时的后台续搜停止」标记，允许继续聚合后续页面
      this._resumeStopped = false;

      // 先立即用「当前已聚合的商品」渲染结果（首屏数据即可搜），
      // 避免卡在骨架屏等待全量分页加载完成才显示，导致接口慢/失败时结果长期不显示。
      // 全量加载完成后会重新进入本函数刷新为完整命中结果。
      if (this.state.products.length > 0) {
        global.JDSUI.showResults(filtered, this.state.keyword);
        // 只有真实处于加载中且未全量完成才显示提示；失败/停止后自动隐藏
        this._syncLoadingHint();
      } else {
        // 无商品数据可渲染：若此前接口已彻底失败（重试耗尽且无任何数据），
        // 展示失败空态而非一直挂骨架屏；否则展示骨架屏等待后续接口恢复。
        if (this.state._apiFailed) {
          global.JDSUI.showEmptyState();
        } else {
          global.JDSUI.showLoading();
        }
      }

      // 后台继续全量加载（单飞，避免多次搜索并发重入）：
      // 完成后会重新进入本函数渲染，避免搜索只命中已加载的首页数据而漏掉后续页。
      // 仅在「尚未成功全量聚合」( !_allLoaded ) 且「无进行中加载」时触发；
      // 不依赖「成败都置位」的标志，否则首次全量加载失败（模板未就绪/接口慢）后
      // 后续捕获到模板或首页数据也不会重试 → 只渲染残缺的 state.products → 结果不全。
      // _loadRetries 限制真实重放次数上限（最多 3 次），防止模板永久缺失时无限重放；
      // 计数只在「连续无任何新增数据」时累加（见 deep-search.js finally），一旦接口返回商品即清零。
      // 统一走 _loadSingle：与首屏预热、详情页重试共享同一个在途 Promise，避免并行跑多条重放链路。
      if (!this.state._allLoaded && !this._loadPromise && (this._loadRetries || 0) < 3) {
        this._loadSingle();
      }
    } else {
      // 浏览模式：退出搜索态、隐藏结果面板。
      // 原生列表始终存活（搜索态仅被结果面板覆盖层遮挡，从未 display:none），
      // 隐藏面板后即天然恢复显示，无需额外 showNativeProducts，彻底规避
      // 「清除搜索后原生列表空白/不恢复」的虚拟列表卸载问题。
      // 仅「从搜索态退出」才算清空搜索：浏览态自身的刷新（预热/后台续搜进度）不能停掉续搜链
      const wasSearching = this.state.searchMode === true;
      this.state.searchMode = false;
      global.JDSUI.hideResults();
      if (wasSearching && typeof this._cancelBackgroundResume === 'function') this._cancelBackgroundResume();
      // 退出搜索态：清空一次性状态，下次搜索可重新走详情页延时重试
      this._detailRetry = false;
    }
  };

  /**
   * 同步「继续加载」提示：仅在真实加载中且尚未全量完成时显示
   * 加载失败/重试耗尽后 state.isLoading 会置 false，提示随之隐藏，避免固定展示
   * @private
   */
  enhancer._syncLoadingHint = function () {
    // 无已聚合结果时由骨架屏表达加载中，不显示「已聚合 0 条」提示
    const active = !!this.state.isLoading && !this.state._allLoaded &&
      this.state.products.length > 0;
    global.JDSUI.setLoadingHint(active, this.state.products.length);
  };

  /**
   * 合并高频增量刷新（后台每翻一页都会产生新商品）
   * 直接把每页都 _applyFilterAndUpdate 会在几十页时反复重建结果网格，
   * 这里用尾随节流把连续翻页合并成一次渲染；最终状态由调用方显式刷新兜底
   * @private
   * @param {number} [ms] - 合并窗口（默认 180ms）
   */
  enhancer._scheduleFilterUpdate = function (ms) {
    const wait = typeof ms === 'number' ? ms : 180;
    if (this._filterTimer) return;
    this._filterTimer = setTimeout(() => {
      this._filterTimer = null;
      this._applyFilterAndUpdate();
    }, wait);
  };

  /**
   * 记录一轮全量聚合的结果，维护「连续失败」计数。
   * 有新数据即清零，只有连续 3 轮颗粒无收才判定接口失败；
   * 避免旧实现「无条件自增 + 全局共享」把后续可用链路一起毒化。
   * @private
   * @param {number} baselineCount - 本轮开始前的商品数
   */
  enhancer._noteLoadOutcome = function (baselineCount) {
    if (this.state.products.length > baselineCount) this._loadRetries = 0;
    else this._loadRetries = (this._loadRetries || 0) + 1;
  };

  /**
   * 过滤商品
   * @private
   */
  enhancer._applyFilter = function () {
    let filtered = [...this.state.products];

    if (this.state.keyword) {
      const kw = String(this.state.keyword).trim().toLowerCase();
      if (!kw) {
        // 纯空白关键词视为无筛选，仍需写回结果，避免沿用上一次的关键词过滤结果
        this.state.filteredProducts = filtered;
        return;
      }
      filtered = filtered.filter(p => {
        const name = global.JDSUtils.getProductName(p).toLowerCase();
        const id = String(global.JDSUtils.getProductId(p) || '');
        // 扩展匹配字段：名称/ID/分类名/店铺名/副标题/品牌/关键词标签，提升搜索召回
        // （旧实现只匹配前 5 个字段，品牌、SKU 名、标签里的关键词会被判为不命中 → 看着像「结果不全」）
        const category = String(p.categoryName || p.catName || p.category || '').toLowerCase();
        const shop = String(p.shopName || p.storeName || p.shop || '').toLowerCase();
        const subTitle = String(p.subTitle || p.skuName || p.skuTitle || '').toLowerCase();
        const brand = String(p.brandName || p.brand || p.brandTitle || '').toLowerCase();
        const tags = Array.isArray(p.tags) ? p.tags.join(' ') : String(p.tags || p.keywords || p.labels || '');
        return name.includes(kw) || id.includes(kw) ||
          category.includes(kw) || shop.includes(kw) || subTitle.includes(kw) ||
          brand.includes(kw) || tags.toLowerCase().includes(kw);
      });
    }

    this.state.filteredProducts = filtered;
  };

  // 深度后台搜索（合并/自动加载/边搜边显）见 ./deep-search.js
})(window.__JDS__ || (window.__JDS__ = {}));

// ---- 48/50 src/content/deep-search.js ----
// JD-Auction-Search/src/content/deep-search.js v1.6.28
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
    // 本轮起点商品数：用于判断「本次是否真的拿到新数据」，决定重试计数是清零还是累加
    const baselineCount = this.state.products.length;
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
            this._loadSingle();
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
      // 京东列表由 AJAX 渲染，API 失败时页面 DOM 往往也为空，故不能把 DOM 当唯一退路；
      // DOM 结果只做「补充合并」，且未达重试上限时保持加载态等待接口恢复。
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

      // 接口与 DOM 双双无数据：未达重试上限时保持加载态，等待后续接口恢复
      if ((this._loadRetries || 0) >= 3) {
        // 重试耗尽仍无任何数据：明确标记接口加载失败，由面板展示失败空态而非白屏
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
          // 有新数据即清零，连续无新增才累加（旧实现无条件自增会把可用链路一起毒化）
          this._noteLoadOutcome(baselineCount);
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

// ---- 49/50 src/content/resume-search.js ----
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

// ---- 50/50 src/content.js ----
// JD-Auction-Search/src/content.js v1.6.28
// 主模块入口：尽早挂钩接口拦截，DOM 就绪后再初始化 UI

(function (global) {
  'use strict';

  const enhancer = global.JDSContent && global.JDSContent.AuctionSearchEnhancer;

  // 任一前置模块（enhancer.js 等）因 CSP / 解析错误 / 京东覆写 window 未加载时，
  // 直接访问会抛 TypeError 且静默失效、用户无任何反馈；判空后安全退出并告警
  if (!enhancer) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[JD-Auction-Search] 模块加载失败：global.JDSContent.AuctionSearchEnhancer 不可用');
    }
    return;
  }

  // 非目标页面（普通京东搜索结果页等）直接退出：不挂钩接口、不注入 UI
  if (typeof enhancer._isSupportedPage === 'function' && !enhancer._isSupportedPage()) {
    return;
  }

  // 先挂钩：油猴 @run-at document-start 下，此处早于页面首屏列表请求，
  // 能拿到真实请求模板（扩展模式由 MAIN world 桥接完成，见 platform/bridge.js）
  if (typeof enhancer.hook === 'function') {
    try {
      enhancer.hook();
    } catch (e) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[JD-Auction-Search] 接口挂钩失败', e);
      }
    }
  }

  function bootstrap() {
    enhancer.init();
  }

  // 全局异常钩子：仅上报稳定码 + 首行哈希（遥测默认关闭时零成本），
  // 绑定在 document-start，可捕获首屏脚本与首搜阶段的未处理异常
  if (global.JDSContent && global.JDSContent.Instrument) {
    global.JDSContent.Instrument.bindGlobalErrors();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }

  // 调试句柄（唯一暴露到页面的入口）
  global.public = enhancer;
})(window.__JDS__ || (window.__JDS__ = {}));

})();