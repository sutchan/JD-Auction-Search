// JD-Auction-Search/src/ui/results/styles.js v1.6.28
// 结果面板样式：覆盖层外壳 CSS 与浅 DOM 组件 CSS（骨架屏/空状态/商品卡/网格）
// 面板宿主与定位逻辑见 ./host.js

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  // 浅 DOM 结果面板组件样式（仅作用域 #jds-results-host，不污染京东页面）。
  // 注意：*.jds-* 选择器均带作用域前缀，且无全局 * 重置，避免样式泄漏。
  // 令牌由 _getTokensCss('#jds-results-host') 提供。
  const RESULTS_COMPONENT_CSS = `
    /* 继续加载状态条：贴在结果面板顶部，滚动时吸顶常驻（原工具栏下方角落位置太隐蔽） */
    #jds-results-host .jds-loading-hint {
      position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 8px;
      padding: 10px 20px; background: #fff; border-bottom: 1px solid #ebebeb;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06); font: 500 13px/1.4 var(--font-sans); color: #333;
    }
    #jds-results-host .jds-loading-hint[hidden] { display: none; }
    #jds-results-host .jds-loading-dots { display: inline-flex; gap: 4px; align-items: center; }
    #jds-results-host .jds-loading-dots i {
      width: 6px; height: 6px; border-radius: 50%; background: #e1251b;
      animation: jds-loading-breathe 1.2s ease-in-out infinite;
    }
    #jds-results-host .jds-loading-dots i:nth-child(2) { animation-delay: 0.18s; }
    #jds-results-host .jds-loading-dots i:nth-child(3) { animation-delay: 0.36s; }
    #jds-results-host .jds-loading-text { color: #333; }
    @keyframes jds-loading-breathe { 0%, 100% { opacity: 0.3; transform: scale(0.8); } 50% { opacity: 1; transform: scale(1); } }

    /* Skeleton 骨架屏（对齐原型 shimmer 占位） */
    #jds-results-host .jds-skeleton-card {
      background: #fff; border: 1px solid transparent;
      border-radius: 2px; overflow: hidden;
    }
    #jds-results-host .jds-skel {
      background: linear-gradient(90deg, var(--secondary) 25%, var(--muted) 50%, var(--secondary) 75%);
      background-size: 200% 100%;
      animation: jds-shimmer 1.4s infinite;
    }
    @keyframes jds-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
    #jds-results-host .jds-skel-img { height: 140px; }
    #jds-results-host .jds-skel-line { height: 11px; margin: var(--space-3); border-radius: var(--radius-sm); }
    #jds-results-host .jds-skel-line:last-child { width: 50%; margin-bottom: 18px; }

    /* Empty 空状态（对齐原型：居中浮层） */
    #jds-results-host .jds-empty-overlay {
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      display: flex; flex-direction: column; align-items: center; gap: var(--space-3);
      color: var(--muted-foreground); text-align: center;
      background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-lg);
      padding: var(--space-12) var(--space-16); box-shadow: var(--shadow-md);
      animation: jds-fadeIn 0.3s var(--ease-out);
      pointer-events: auto;
    }
    @keyframes jds-fadeIn {
      from { opacity: 0; transform: translate(-50%, -50%) translateY(-8px); }
      to { opacity: 1; transform: translate(-50%, -50%) translateY(0); }
    }
    #jds-results-host .jds-empty-icon {
      width: 56px; height: 56px; border-radius: var(--radius-full);
      background: var(--secondary); display: grid; place-items: center;
      margin: 0 auto 16px; color: var(--subtle-foreground);
    }
    #jds-results-host .jds-empty-icon svg { width: 26px; height: 26px; }
    #jds-results-host .jds-empty-title { font-size: 20px; font-weight: 600; color: var(--foreground); margin-bottom: 8px; }
    #jds-results-host .jds-empty-desc { font-size: 14px; color: var(--muted-foreground); max-width: 32ch; line-height: 1.6; }
    #jds-results-host .jds-empty-action {
      margin-top: var(--space-2); padding: var(--space-2) var(--space-5); border: 1px solid var(--border);
      border-radius: var(--radius-md); background: var(--card); color: var(--primary);
      font-size: 14px; font-weight: 500; cursor: pointer; font-family: var(--font-sans);
      transition: border-color var(--dur-fast) var(--ease-out), background var(--dur-fast) var(--ease-out);
    }
    #jds-results-host .jds-empty-action:hover { border-color: var(--primary); background: var(--secondary); }

    /* Product Card 商品卡片 —— 对齐京东夺宝岛原生卡片：
       白底无外框、1:1 浅灰底主图、价格优先、标签行、两行标题、灰色时间行、红底「立即出价」按钮 */
    #jds-results-host .jds-product-card {
      display: flex; flex-direction: column; text-decoration: none; color: #333;
      background: #fff; border: 1px solid transparent; border-radius: 2px;
      overflow: hidden; cursor: pointer;
      font-family: var(--font-sans);
      transition: box-shadow var(--dur-base) var(--ease-out);
      animation: jds-cardIn 0.35s var(--ease-out) backwards;
    }
    #jds-results-host .jds-product-card:hover {
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
    }
    #jds-results-host .jds-product-card:focus-visible {
      outline: 2px solid var(--ring); outline-offset: 2px;
    }
    @keyframes jds-cardIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
    #jds-results-host .jds-product-img {
      /* 固定 1:1 正方形主图区：用 padding-top:100% 撑出正方形（兼容性好，不依赖 aspect-ratio）。
         内部 img 绝对定位填满该正方形；仅定高会导致容器为「宽>高」矩形（非1:1）。 */
      position: relative; width: 100%; padding-top: 100%;
      display: grid; place-items: center; font-size: 44px;
      background: #f7f7f7;
      color: var(--subtle-foreground); overflow: hidden;
    }
    /* 绝对定位填满正方形区域（1:1）；contain 让京东方图完整展示（与原生一致，不裁切主体） */
    #jds-results-host .jds-product-img-el { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; background: #f7f7f7; }
    #jds-results-host .jds-product-body {
      flex: 1 1 auto; padding: 8px 10px 12px;
      display: flex; flex-direction: column; gap: 6px;
    }
    /* 价格行：现价 + 划线原价靠左，出价人数靠右（原生布局） */
    #jds-results-host .jds-product-price-row {
      display: flex; align-items: baseline; gap: 4px;
    }
    #jds-results-host .p-price {
      display: inline-flex; align-items: baseline; gap: 1px;
      font-size: 14px; font-weight: 400; color: #e1251b;
      line-height: 1.1; font-variant-numeric: tabular-nums;
    }
    #jds-results-host .p-price .jds-price-label { margin-right: 4px; font-size: 12px; color: #999; font-weight: 400; align-self: center; }
    #jds-results-host .p-price .jds-price-yen { font-size: 14px; color: #e1251b; font-weight: 400; align-self: baseline; }
    #jds-results-host .p-price .jds-price-amount { font-variant-numeric: tabular-nums; }
    #jds-results-host .p-price .jds-price-int { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
    #jds-results-host .p-price .jds-price-dec-sep { font-variant-numeric: tabular-nums; }
    #jds-results-host .p-price .jds-price-dec { font-size: 12px; color: #e1251b; font-variant-numeric: tabular-nums; }
    #jds-results-host .origin-price { display: inline-flex; align-items: baseline; }
    #jds-results-host .origin-price .jds-product-orig { font-size: 12px; color: #999; text-decoration: line-through; }
    /* 仅显示划线原价（无主价行，主价与之重复）时去划线，作为唯一实际价格正常呈现 */
    #jds-results-host .origin-price .jds-product-orig-only { text-decoration: none; color: #333; }
    #jds-results-host .origin-price .jds-product-cap { font-size: 12px; color: #999; }
    #jds-results-host .note { display: inline-flex; align-items: center; margin-left: auto; white-space: nowrap; }
    #jds-results-host .jds-product-bid { color: #999; font-size: 12px; }
    /* 标签行（备件库自营 / 99成新）：首枚红描边，其余灰描边 */
    #jds-results-host .jds-product-tags { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    #jds-results-host .jds-product-tag {
      display: inline-flex; align-items: center; height: 18px; padding: 0 4px;
      border: 1px solid #e6e6e6; border-radius: 2px;
      font-size: 11px; line-height: 1; color: #666; background: #fff;
    }
    #jds-results-host .jds-product-tag.is-primary { border-color: #f5c6c3; color: #e1251b; }
    #jds-results-host .jds-product-name {
      font-size: 13px; font-weight: 400; color: #333; line-height: 1.4;
      min-height: 36px;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    /* 拍卖时间（对齐京东原生 .p-time）：灰色单行文案，不再使用胶囊底色 */
    #jds-results-host .p-time { display: flex; align-items: center; margin-top: 2px; }
    #jds-results-host .jds-product-time {
      display: inline-flex; align-items: center; gap: var(--space-1);
      font-size: 12px; color: #999; font-weight: 400; font-variant-numeric: tabular-nums;
    }
    /* 结束倒计时：原生为灰字，这里保持灰字（仅数字由接口/DOM 文案自带） */
    #jds-results-host .p-time.is-ending .jds-product-time { background: none; color: #999; }
    #jds-results-host .p-time.is-starting .jds-product-time { background: none; color: #d99a00; }
    /* 出价按钮：原生红底通栏按钮（整卡为链接，按钮本身只承担视觉与点击区域） */
    #jds-results-host .jds-bid-btn {
      display: flex; align-items: center; justify-content: center;
      height: 36px; margin-top: 4px; background: #e1251b; color: #fff;
      font-size: 14px; border-radius: 4px; letter-spacing: 0.5px;
      transition: background var(--dur-fast) var(--ease-out);
    }
    #jds-results-host .jds-product-card:hover .jds-bid-btn { background: #c81e15; }
    #jds-results-host .jds-load-more {
      grid-column: 1 / -1; justify-self: center; margin: var(--space-2) auto var(--space-6);
      padding: var(--space-2) var(--space-6); border: 1px solid var(--border); border-radius: var(--radius-md);
      background: var(--card); color: var(--foreground); font-size: 14px; cursor: pointer;
      font-family: var(--font-sans); transition: border-color var(--dur-fast) var(--ease-out);
    }
    #jds-results-host .jds-load-more:hover { border-color: var(--primary); color: var(--primary); }

    /* Grid 网格（桌面每行 5 个，间距对齐京东原生列表的紧凑节奏；窄屏逐级降列避免卡片挤压） */
    #jds-results-host .jds-product-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; padding: 16px 20px 24px; min-height: 420px; }
    @media (max-width: 1100px) { #jds-results-host .jds-product-grid { grid-template-columns: repeat(4, 1fr); } }
    @media (max-width: 860px) { #jds-results-host .jds-product-grid { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 640px) { #jds-results-host .jds-product-grid { grid-template-columns: repeat(2, 1fr); gap: 8px; padding: 12px 12px 20px; } }

    @media (prefers-reduced-motion: reduce) {
      #jds-results-host .jds-product-card,
      #jds-results-host .jds-skel,
      #jds-results-host .jds-empty-overlay {
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
      }
    }
  `;

  /**
   * 获取结果面板完整 CSS（外壳 + 设计令牌 + 组件样式）
   * 令牌与工具栏 Shadow 同源(_getTokensCss)，组件样式仅作用域 #jds-results-host，不泄漏到京东页面
   * @private
   * @returns {string}
   */
  global.JDSUI._getResultsCss = function _getResultsCss() {
    return this._resultsHostCss + '\n' +
      this._getTokensCss('#jds-results-host') + '\n' +
      RESULTS_COMPONENT_CSS;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
