// JD-Auction-Search/scripts/smoke/dom-env.js v1.6.25
// jsdom 运行环境：模拟京东列表页结构与工具栏挂载点，按 manifest 顺序加载源码
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const H = require('./harness');

const PAGE_HTML = `<!DOCTYPE html><html><head></head><body>
  <div id="auction_head"><div class="auction_head_right"></div></div>
  <div class="auction-list">
    <div class="auction-item">
      <a href="https://1paipai.jd.com/auction-detail/123456"></a>
      <img class="p-img" src="https://img.jd.com/a.jpg" />
      <div class="p-name">iPhone 15 Pro 256G</div>
      <div class="p-price">¥1,288.00</div>
      <div class="origin-price">¥2,999.00</div>
      <div class="bid-count">12 人出价</div>
    </div>
    <div class="auction-item nav-item"><a href="https://1paipai.jd.com/other">导航项</a></div>
  </div>
</body></html>`;

/**
 * 创建并加载页面环境
 * @param {Object} [opts] - 可选配置
 * @param {string} [opts.url] - 页面 URL（默认夺宝岛列表页，用于验证页面类型守卫）
 * @returns {{dom:JSDOM, window:Window, document:Document, NS:Object, bad:Function, ok:Function}}
 */
function createEnv(opts = {}) {
  const dom = new JSDOM(PAGE_HTML, {
    url: opts.url || 'https://1paipai.jd.com/auction-list',
    pretendToBeVisual: true,
    runScripts: 'outside-only'
  });
  const { window } = dom;
  // 以油猴（@grant none，页面上下文）形态加载：与交付的 .user.js 运行环境一致。
  // 语言由 navigator.language 决定（不再依赖 chrome.i18n），这里固定为简体中文。
  Object.defineProperty(window.navigator, 'language', { value: 'zh-CN', configurable: true });
  for (const rel of H.pageScripts) {
    try { window.eval(`${fs.readFileSync(path.join(H.ROOT, rel), 'utf8')}\n//# sourceURL=${rel}`); }
    catch (e) { H.bad(`加载失败 ${rel}: ${e.message}`); }
  }
  const NS = window.__JDS__;
  return { dom, window, document: window.document, NS };
}

module.exports = { createEnv, PAGE_HTML };
