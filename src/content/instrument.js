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
