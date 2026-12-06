// JD-Auction-Search/src/utils/ui-shared.js v1.6.27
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
