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
