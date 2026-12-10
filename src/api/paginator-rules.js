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
