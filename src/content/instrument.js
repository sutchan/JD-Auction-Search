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
