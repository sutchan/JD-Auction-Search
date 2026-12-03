// JD-Auction-Search/src/ui/components.js v1.6.19
// 组件样式：仅包含 Shadow DOM 工具栏所需的 SearchBar 与响应式
// 商品卡片 / 骨架屏 / 空状态 / 网格等组件样式已迁至 results/host.js 的 RESULTS_COMPONENT_CSS（注入浅 DOM 结果面板）
// 由 ui/styles.js 的 _getInlineStyles 组合注入 Shadow DOM（工具栏样式由 _getInlineStyles 动态拼入）

(function(global) {
  'use strict';

  global.JDSUI = global.JDSUI || {};

  /**
   * 获取组件样式 CSS（不含工具栏 .jds-toolbar，该部分由 _getInlineStyles 按嵌入/浮动态动态拼入）
   * @returns {string}
   */
  global.JDSUI._getComponentsCss = function _getComponentsCss() {
    return `
      /* Search bar */
      .jds-search {
        flex: 1; min-width: 220px; max-width: 440px;
        display: flex; align-items: center; gap: var(--space-2);
        padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
        background: var(--background);
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        transition: all var(--dur-base) var(--ease-out);
        position: relative;
      }
      .jds-search:focus-within { border-color: var(--primary); box-shadow: var(--shadow-ring); }
      .jds-search > svg { width: 18px; height: 18px; color: var(--muted-foreground); flex-shrink: 0; }
      .jds-search-input {
        flex: 1; min-width: 0; border: none; outline: none;
        background: transparent; font-family: var(--font-sans);
        font-size: 15px; color: var(--foreground); padding: var(--space-2) 0;
      }
      .jds-search-input::placeholder { color: var(--subtle-foreground); }
      .jds-clear {
        display: none; align-items: center; justify-content: center;
        width: 24px; height: 24px; border: none;
        border-radius: var(--radius-sm);
        background: var(--secondary); color: var(--muted-foreground);
        cursor: pointer; flex-shrink: 0;
        transition: all var(--dur-fast) var(--ease-out);
      }
      .jds-clear:hover { background: var(--secondary); color: var(--foreground); }
      .jds-clear.is-visible { display: flex; }
      .jds-clear svg { width: 14px; height: 14px; }
      .jds-search-btn {
        border: none; background: var(--primary); color: var(--primary-foreground);
        padding: var(--space-2) var(--space-5); border-radius: var(--radius-sm);
        font-family: var(--font-sans); font-size: 14px; font-weight: 600;
        cursor: pointer; flex-shrink: 0;
        transition: background var(--dur-fast) var(--ease-out);
      }
      .jds-search-btn:hover { background: var(--primary-hover); }
      /* 匹配数量提示（对齐原型 ext-count） */
      .jds-count {
        font-family: var(--font-sans); font-size: 13px; color: var(--muted-foreground);
        white-space: nowrap; font-variant-numeric: tabular-nums; margin-left: auto;
      }
      .jds-count strong { color: var(--primary); font-weight: 600; }

      /* ===== 搜索历史下拉 ===== */
      .jds-history {
        position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 50;
        background: var(--card); border: 1px solid var(--border);
        border-radius: var(--radius-md); box-shadow: var(--shadow-md);
        overflow: hidden; font-size: 14px; text-align: left;
        transform-origin: top center;
        opacity: 0; transform: translateY(-6px) scale(0.98);
        transition: opacity var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
        pointer-events: none;
      }
      .jds-history.jds-history-open { opacity: 1; transform: translateY(0) scale(1); pointer-events: auto; }
      .jds-history[hidden] { display: none; }
      .jds-history-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border);
      }
      .jds-history-title { color: var(--muted-foreground); font-size: 12px; }
      .jds-history-clear {
        border: none; background: transparent; color: var(--muted-foreground);
        font-size: 12px; cursor: pointer; padding: 2px var(--space-1); border-radius: var(--radius-sm);
        transition: all var(--dur-fast) var(--ease-out);
      }
      .jds-history-clear:hover { color: var(--primary); background: var(--secondary); }
      .jds-history-list { list-style: none; margin: 0; padding: var(--space-1); max-height: 280px; overflow-y: auto; }
      .jds-history-item {
        display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-2);
        border-radius: var(--radius-sm); cursor: pointer; color: var(--foreground);
        transition: background var(--dur-fast) var(--ease-out);
      }
      .jds-history-item:hover,
      .jds-history-item.is-active { background: var(--secondary); }
      .jds-history-item.is-active { box-shadow: inset 2px 0 0 var(--primary); }
      .jds-history-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .jds-history-del {
        flex-shrink: 0; border: none; background: transparent; color: var(--subtle-foreground);
        font-size: 16px; line-height: 1; cursor: pointer; padding: 0 4px; border-radius: var(--radius-sm);
        opacity: 0; transition: opacity var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
      }
      .jds-history-item:hover .jds-history-del,
      .jds-history-item.is-active .jds-history-del { opacity: 1; }
      .jds-history-del:hover { color: var(--destructive); }
      .jds-history-empty { padding: var(--space-3) var(--space-3); color: var(--muted-foreground); font-size: 13px; text-align: center; }
      .jds-history-empty[hidden] { display: none; }

      /* ===== 加载中悬浮提示（工具栏正下方居中胶囊，红底白字，醒目且不占工具栏布局） ===== */
      .jds-loading-hint {
        position: absolute; top: calc(100% + 10px); left: 50%; right: auto; z-index: 60;
        display: flex; align-items: center; gap: var(--space-2);
        padding: 8px 16px;
        background: var(--primary); color: var(--primary-foreground);
        border-radius: var(--radius-full); box-shadow: var(--shadow-lg);
        font-family: var(--font-sans); font-size: 13px; font-weight: 600;
        white-space: nowrap;
        opacity: 0;
        transform: translateX(-50%) translateY(-6px);
        transition: opacity var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
        pointer-events: none;
        animation: jds-hint-glow 1.6s ease-in-out infinite;
      }
      .jds-loading-hint:not([hidden]) {
        opacity: 1; transform: translateX(-50%) translateY(0);
      }
      .jds-loading-hint[hidden] { display: none; }
      .jds-loading-dots { display: inline-flex; gap: 3px; align-items: center; }
      .jds-loading-dots i {
        width: 5px; height: 5px; border-radius: 50%; background: #fff;
        animation: jds-loading-breathe 1.2s ease-in-out infinite;
      }
      .jds-loading-dots i:nth-child(2) { animation-delay: 0.18s; }
      .jds-loading-dots i:nth-child(3) { animation-delay: 0.36s; }
      @keyframes jds-loading-breathe {
        0%, 100% { opacity: 0.3; transform: scale(0.8); }
        50% { opacity: 1; transform: scale(1); }
      }
      @keyframes jds-hint-glow {
        0%, 100% { box-shadow: 0 8px 20px -6px rgb(225 37 27 / 0.45), 0 0 0 0 rgb(225 37 27 / 0.30); }
        50% { box-shadow: 0 10px 26px -4px rgb(225 37 27 / 0.60), 0 0 0 6px rgb(225 37 27 / 0.0); }
      }

      /* ===== RESPONSIVE (仅工具栏，Shadow 内) ===== */
      @media (max-width: 768px) {
        .jds-toolbar { padding: var(--space-2) var(--space-3); gap: var(--space-2); }
        .jds-search { order: 1; max-width: none; width: 100%; }
      }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
  };
})(window.__JDS__ || (window.__JDS__ = {}));
