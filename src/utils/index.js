// JD-Auction-Search/src/utils/index.js v1.6.19
// 工具模块命名空间引导：聚合下方子模块（i18n/extract/format/transform/ui-shared）

(function(global) {
  'use strict';

  // 各子模块均通过 `global.JDSUtils = global.JDSUtils || {}` 自挂载，
  // 此处仅确保命名空间存在，子模块加载顺序无关。
  global.JDSUtils = global.JDSUtils || {};
})(window.__JDS__ || (window.__JDS__ = {}));
