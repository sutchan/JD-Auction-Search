// JD-Auction-Search/scripts/smoke/suites/core.js v1.6.28
// 4.1–4.6：命名空间、i18n、价格、安全、DOM 提取、响应解析与去重
const fs = require('fs');
const H = require('../harness');
const { createEnv } = require('../dom-env');

module.exports = function runCoreSuite(env) {
  const { window, NS } = env;
  const { ok, bad, srcFiles, readJson } = H;
  const JDSUtils = NS.JDSUtils, JDSDom = NS.JDSDom, JDSUI = NS.JDSUI, JDSApi = NS.JDSApi;
  const locale = readJson('_locales/zh_CN/messages.json');
  const localeEn = readJson('_locales/en/messages.json');

  console.log('\n[4.1] 命名空间与 API 完整性');
  if (JDSUtils && JDSDom && JDSUI && JDSApi) ok('JDSUtils/JDSDom/JDSUI/JDSApi 已定义');
  else bad('命名空间未全部定义');
  [['JDSUtils.getMessage', JDSUtils.getMessage], ['JDSUtils.getProductPrice', JDSUtils.getProductPrice],
   ['JDSUtils.parsePrice', JDSUtils.parsePrice], ['JDSUtils.extractProductsFromResponse', JDSUtils.extractProductsFromResponse],
   ['JDSUtils.deduplicateProducts', JDSUtils.deduplicateProducts], ['JDSUtils.escapeHtml', JDSUtils.escapeHtml],
   ['JDSDom.extractProductsFromDOM', JDSDom.extractProductsFromDOM], ['JDSDom.hideNativeProducts', JDSDom.hideNativeProducts],
   ['JDSUI.renderProducts', JDSUI.renderProducts], ['JDSUI.showResults', JDSUI.showResults],
   ['JDSUI.renderSearchUI', JDSUI.renderSearchUI], ['JDSContent', NS.JDSContent]
  ].forEach(([name, fn]) => { if (typeof fn === 'function' || name === 'JDSContent') ok(`${name} 存在`); else bad(`${name} 缺失`); });
  // 全局收敛：源码只允许暴露 window.__JDS__ 一个命名空间
  ok('全局仅暴露 __JDS__（无旧 JDSUtils 全局）: ' + (typeof window.JDSUtils === 'undefined'));
  ok('平台适配层已识别运行形态: ' + (NS.JDSPlatform && (NS.JDSPlatform.kind === 'userscript' || NS.JDSPlatform.kind === 'extension')));
  ok('平台存储可用: ' + (typeof NS.JDSPlatform.storage.get === 'function'));
  NS.JDSPlatform.storage.set('jds_smoke_storage', 'ok');
  ok('存储写入后可读回: ' + (NS.JDSPlatform.storage.get('jds_smoke_storage') === 'ok'));
  NS.JDSPlatform.storage.remove('jds_smoke_storage');

  console.log('\n[4.2] i18n 覆盖与多语言');
  ok('中文文案（navigator.language=zh-CN）: ' + (JDSUtils.getMessage('searchButton') === '搜索'));
  ok('占位符替换: ' + (JDSUtils.getMessage('loadMoreProgress', ['60', '128']) === '（已显示 60 / 128）'));
  // 切换浏览器语言为英文：内置字典应即时切换（不再依赖 chrome.i18n / _locales）
  Object.defineProperty(window.navigator, 'language', { value: 'en-US', configurable: true });
  ok('英文文案（navigator.language=en-US）: ' + (JDSUtils.getMessage('searchButton') === 'Search'));
  Object.defineProperty(window.navigator, 'language', { value: 'zh-CN', configurable: true });
  ok('未知键回退键名: ' + (JDSUtils.getMessage('noSuchKey') === 'noSuchKey'));
  const zhKeys = Object.keys(locale), enKeys = Object.keys(localeEn);
  ok('zh_CN 与 en 键一致: ' + (zhKeys.length === enKeys.length && zhKeys.every(k => enKeys.includes(k))));
  ok('所有 zh_CN 文案非空: ' + Object.values(locale).every(e => e && e.message));

  console.log('\n[4.3] 价格解析与字段提取');
  ok('parsePrice 千分位: ' + (JDSUtils.parsePrice('¥1,288.00') === 1288));
  ok('parsePrice 分单位归一: ' + (JDSUtils.parsePrice(128800) === 1288));
  ok('parsePrice 非法输入: ' + (JDSUtils.parsePrice('abc') === 0));
  ok('parsePrice 多小数点: ' + (JDSUtils.parsePrice('1.288.00') === 1288));
  const prod = { currentPrice: 1288, cappedPrice: 2999, recordCount: 12, startPrice: 500 };
  ok('getProductPrice currentPrice 优先: ' + (JDSUtils.getProductPrice(prod) === 1288));
  ok('currentPrice 优先于参考价 price: ' + (JDSUtils.getProductPrice({ price: 999, currentPrice: 1288 }) === 1288));
  ok('嵌套价格分单位归一: ' + (JDSUtils.getProductPrice({ priceInfo: { currentPrice: 128800 } }) === 1288));
  ok('数值型商品名不抛错: ' + (JDSUtils.getProductName({ name: 12345 }) === '12345'));
  ok('空商品对象取 id 安全: ' + (JDSUtils.getProductId(null) === null));
  ok('getProductOriginalPrice: ' + (JDSUtils.getProductOriginalPrice(prod) === 2999));
  ok('getProductBidCount recordCount: ' + (JDSUtils.getProductBidCount(prod) === 12));

  console.log('\n[4.4] 安全防护');
  const imgBad = JDSUtils.getProductImage ? JDSUtils.getProductImage({ image: 'javascript:alert(1)' }) : null;
  ok('拒绝 javascript: 图片: ' + (imgBad === '' || imgBad == null));
  const imgData = JDSUtils.getProductImage ? JDSUtils.getProductImage({ image: 'data:text/html,x' }) : null;
  ok('拒绝 data: 图片: ' + (imgData === '' || imgData == null));
  const urlBad = JDSUtils.getProductUrl ? JDSUtils.getProductUrl({ url: 'javascript:void(0)' }) : null;
  ok('拒绝 javascript: 链接: ' + (urlBad === '' || urlBad == null));
  // 详情链接主机白名单：接口返回 //evil.com 之类的协议相对地址不得跳站
  const urlEvil = JDSUtils.getProductUrl ? JDSUtils.getProductUrl({ url: '//evil.com/auction-detail/1' }) : 'x';
  ok('拒绝站外详情链接: ' + (urlEvil === '' || urlEvil == null));
  ok('escapeHtml 转义: ' + (JDSUtils.escapeHtml('<b>&') === '&lt;b&gt;&amp;'));
  let srcHasPseudo = false, srcHasInner = false;
  for (const f of srcFiles) {
    const c = fs.readFileSync(f, 'utf8');
    if (/javascript:\s*void|javascript:alert/i.test(c)) srcHasPseudo = true;
    if (/innerHTML\s*(\+=|=).*(interpolate|product|name|value)/i.test(c)) srcHasInner = true;
  }
  ok('源码无 javascript: 伪协议: ' + !srcHasPseudo);
  ok('源码无 innerHTML 拼接用户数据: ' + !srcHasInner);
  const protoHtml = fs.readFileSync(require('path').join(H.ROOT, 'prototype/index.html'), 'utf8');
  const protoApp = fs.readFileSync(require('path').join(H.ROOT, 'prototype/js/app.js'), 'utf8');
  ok('原型无内联事件: ' + !/\sonclick\s*=/.test(protoHtml));
  ok('原型 toast 文案用 textContent: ' + /label\.textContent = String\(message\)/.test(protoApp));
  ok('主题偏好有枚举校验: ' + /saved === 'dark' \|\| saved === 'light'/.test(protoHtml));

  console.log('\n[4.5] DOM 兜底提取');
  const domProducts = JDSDom.extractProductsFromDOM();
  ok('提取到商品: ' + (domProducts.length >= 1));
  const first = domProducts[0];
  if (first) {
    ok('名称正确: ' + (first.name === 'iPhone 15 Pro 256G'));
    ok('id 来自链接数字: ' + (first.id === '123456'));
    ok('现价解析: ' + (first.currentPrice === 1288));
    ok('划线原价映射 cappedPrice: ' + (first.cappedPrice === 2999));
    ok('出价人数映射 recordCount: ' + (first.recordCount === 12));
    ok('主图提取: ' + (first.image === 'https://img.jd.com/a.jpg'));
  }
  ok('非商品项被过滤: ' + (domProducts.length === 1));

  console.log('\n[4.6] 响应解析与去重');
  const nested = JDSUtils.extractProductsFromResponse({ data: { list: [{ id: 1, name: 'A', currentPrice: 10 }] } });
  ok('嵌套 data.list 提取: ' + (nested.length === 1 && nested[0].id === 1));
  const deep = JDSUtils.extractProductsFromResponse({ result: { data: { goodsList: [{ id: 2, name: 'B' }] } } });
  ok('深层递归提取: ' + (deep.length === 1));
  const dedup = JDSUtils.deduplicateProducts([{ id: 1, name: 'A' }, { id: 1, name: 'A' }, { id: 2, name: 'B' }]);
  ok('id 去重: ' + (dedup.length === 2));
  const noId = JDSUtils.deduplicateProducts([{ name: 'X', price: 1, image: 'i' }, { name: 'X', price: 1, image: 'i' }]);
  ok('无 id 按内容指纹去重不丢弃: ' + (noId.length === 1));

  // 供后续 UI 用例复用的引用
  env.ctx = { JDSUtils, JDSDom, JDSUI, JDSApi, document: env.document };

  console.log('\n[4.11] 页面类型守卫（搜索页不注入）');
  const enhancer = NS.JDSContent.AuctionSearchEnhancer;
  ok('夺宝岛列表页允许注入: ' + (enhancer._isSupportedPage() === true));
  const searchEnv = createEnv({ url: 'https://search.jd.com/Search?keyword=手机' });
  searchEnv.NS.JDSContent.AuctionSearchEnhancer.init();
  ok('京东普通搜索页不注入工具栏: ' + (!searchEnv.document.getElementById('jds-search-wrapper')));
  const siteSearchEnv = createEnv({ url: 'https://1paipai.jd.com/search?keyword=手机' });
  siteSearchEnv.NS.JDSContent.AuctionSearchEnhancer.init();
  ok('夺宝岛站内搜索路径不注入: ' + (!siteSearchEnv.document.getElementById('jds-search-wrapper')));
};
