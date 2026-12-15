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
