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
