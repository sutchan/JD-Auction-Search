// JD-Auction-Search/scripts/check-userscript.js v1.6.20
// 交付物校验：把构建出的 releases/jd-auction-search.user.js 当成真实脚本在页面上下文执行，
// 断言「单文件可加载、命名空间收敛、拦截已挂钩、UI 正常挂载」——避免拼接漏模块/顺序错误只在上线后暴露。
// 用法：node build.js && node scripts/check-userscript.js
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const BUNDLE = path.join(ROOT, 'releases', 'jd-auction-search.user.js');

let pass = 0;
let fail = 0;
const ok = (m, cond) => {
  if (cond) { pass++; console.log(`  ✅ ${m}`); }
  else { fail++; console.error(`  ❌ ${m}`); }
};
const stripComments = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1 ');

if (!fs.existsSync(BUNDLE)) {
  console.error('❌ 缺少 releases/jd-auction-search.user.js，请先运行 node build.js');
  process.exit(1);
}
const code = fs.readFileSync(BUNDLE, 'utf8');
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

(async () => {
  console.log('🔍 校验油猴单文件交付物...');
  console.log('\n[1] 元数据与体积');
  ok('含 UserScript 元数据头', code.startsWith('// ==UserScript=='));
  ok('@version 与 package.json 一致', code.includes(`// @version      ${version}`));
  ok('限定 @match 夺宝岛域名', code.includes('// @match        *://1paipai.jd.com/*'));
  ok('document-start 提前挂钩', code.includes('// @run-at       document-start'));
  ok('@grant none（页面上下文）', code.includes('// @grant        none'));
  ok('@noframes（只跑顶层）', code.includes('// @noframes'));
  ok('@updateURL 指向 GitHub raw', code.includes('// @updateURL    https://raw.githubusercontent.com/'));
  const bare = stripComments(code);
  ok('无 chrome.storage / i18n / getURL 调用（可直接在油猴跑）',
    !/chrome\.(storage|i18n)\b/.test(bare) && !/chrome\.runtime\.(getURL|sendMessage)/.test(bare));
  ok('体积 < 250KB（单文件轻量）', fs.statSync(BUNDLE).size < 250 * 1024);

  console.log('\n[2] 页面上下文执行');
  const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>
    <div class="auction_head"><div class="auction_head_right"></div></div>
    <div class="auction-list">
      <div class="auction-item">
        <a href="https://1paipai.jd.com/auction-detail/123456"></a>
        <img class="p-img" src="https://img.jd.com/a.jpg" />
        <div class="p-name">iPhone 15 Pro 256G</div>
        <div class="p-price">¥1,288.00</div>
      </div>
    </div>
  </body></html>`, { url: 'https://1paipai.jd.com/auction-list', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  Object.defineProperty(window.navigator, 'language', { value: 'zh-CN', configurable: true });
  const stubFetch = () => Promise.resolve({ ok: true, json: async () => ({}) });
  window.fetch = stubFetch;

  let loadErr = null;
  try { window.eval(`${code}\n//# sourceURL=jd-auction-search.user.js`); } catch (e) { loadErr = e; }
  ok('单文件执行无异常', !loadErr);
  if (loadErr) console.error('   ', loadErr.message);

  // 页面可能仍在解析：等 document 就绪 + 一次宏任务（挂载是同步或带重试的）
  if (window.document.readyState !== 'complete') {
    await new Promise((r) => window.document.addEventListener('DOMContentLoaded', r, { once: true }));
  }
  await new Promise((r) => setTimeout(r, 50));

  const NS = window.__JDS__;
  ok('暴露单一命名空间 __JDS__', !!NS);
  ok('无遗留旧全局 JDSUtils', typeof window.JDSUtils === 'undefined');
  ok('各命名空间均就位', !!(NS && NS.JDSUtils && NS.JDSDom && NS.JDSUI && NS.JDSApi && NS.JDSContent && NS.JDSPlatform));
  ok('平台层识别为 userscript', !!(NS.JDSPlatform && NS.JDSPlatform.kind === 'userscript'));
  ok('接口拦截已挂钩', !!(NS.JDSApi && NS.JDSApi._intercepted === true));
  ok('页面 window.fetch 已被包裹', !!(NS.JDSApi && NS.JDSApi._origFetch === stubFetch && window.fetch !== stubFetch));
  ok('工具栏已挂载到页头', !!window.document.getElementById('jds-search-wrapper'));
  ok('中文文案生效', NS.JDSUtils.getMessage('searchButton') === '搜索');
  ok('DOM 兜底可提取商品', NS.JDSDom.extractProductsFromDOM().length >= 1);

  console.log(`\n通过 ${pass} / 失败 ${fail}`);
  if (fail === 0) { console.log('🎉 油猴交付物校验通过'); process.exit(0); }
  console.error('💥 油猴交付物校验失败');
  process.exit(1);
})();
