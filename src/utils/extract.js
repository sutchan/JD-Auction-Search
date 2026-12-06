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
