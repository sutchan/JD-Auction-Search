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
