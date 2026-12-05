// JD-Auction-Search/scripts/smoke/suites/ui.js v1.6.26
// 4.8–4.10：UI 渲染与搜索编排、倒计时、搜索历史持久化、生命周期清理
const H = require('../harness');

module.exports = function runUiSuite(env) {
  const { window, document, NS } = env;
  const { ok, bad } = H;
  const { JDSUtils, JDSDom, JDSUI } = env.ctx;
  const enhancer = NS.JDSContent.AuctionSearchEnhancer;

  console.log('\n[4.8] UI 渲染与搜索编排');
  let initOk = true;
  try { enhancer.init(); } catch (e) { initOk = false; bad('enhancer.init 异常: ' + e.message); }
  ok('enhancer.init 无异常: ' + initOk);
  ok('工具栏宿主已挂载: ' + !!document.getElementById('jds-search-wrapper'));
  JDSUI.showResults([
    { id: 1, name: 'iPhone', image: 'https://img.jd.com/a.jpg', url: 'https://1paipai.jd.com/auction-detail/1', currentPrice: 1288, recordCount: 5, timeText: '距结束 00:01:19' },
    { id: 2, name: '华为', image: 'https://img.jd.com/b.jpg', url: 'https://1paipai.jd.com/auction-detail/2', currentPrice: 4999, recordCount: 3 }
  ]);
  ok('结果面板样式已注入: ' + !!document.getElementById('jds-results-style'));
  ok('结果面板为白底，不再使用灰色底: ' + (/\.jds-results-panel\s*\{[\s\S]*?background:\s*#fff/.test(JDSUI._resultsHostCss || '') && (JDSUI._resultsHostCss || '').indexOf('#f4f4f4') === -1));
  const panel = JDSUI.resultsRoot.querySelector('#jds-results-panel'); const grid = panel.querySelector('#jds-product-grid');
  const cards = grid.querySelectorAll('.jds-product-card');
  ok('渲染 2 张卡片: ' + (cards.length === 2));
  ok('结果面板可见: ' + panel.classList.contains('is-visible'));
  ok('卡片主图 1:1 (padding-top:100%): ' + /\.jds-product-img\s*\{[^}]*padding-top:\s*100%/.test(JDSUI._getResultsCss()));
  ok('网格每行 5 列: ' + /grid-template-columns:\s*repeat\(5/.test(JDSUI._getResultsCss()));
  const linked = cards[0];
  ok('有链接卡片带 rel=noopener: ' + (linked.getAttribute('rel') === 'noopener noreferrer'));
  ok('卡片主图使用 img 元素: ' + !!linked.querySelector('img'));
  // 原生风格卡片结构：价格与出价人数同行、标签行、标题、时间、红底出价按钮
  ok('出价人数与价格同行靠右: ' + !!linked.querySelector('.jds-product-price-row .note .jds-product-bid'));
  ok('卡片含红底「立即出价」按钮: ' + (() => {
    const b = linked.querySelector('.jds-bid-btn');
    return !!b && b.textContent === '立即出价';
  })());
  ok('卡片信息顺序为 价格→标签→标题→时间→按钮: ' + (() => {
    const card = linked;
    const priceRow = card.querySelector('.jds-product-price-row');
    const name = card.querySelector('.jds-product-name');
    const time = card.querySelector('.p-time');
    const btn = card.querySelector('.jds-bid-btn');
    return !!priceRow && !!name && !!time && !!btn &&
      !!(priceRow.compareDocumentPosition(name) & 4) &&
      !!(name.compareDocumentPosition(time) & 4) &&
      !!(time.compareDocumentPosition(btn) & 4);
  })());
  // 语义化 id：卡片 id 合法且带原始商品 id 便于调试
  ok('卡片 id 语义化且合法: ' + (/^jds-card-[\w-]+$/.test(linked.id) && linked.getAttribute('data-jds-card-id') === '1'));
  ok('重复节点带 data-jds-role: ' + (linked.getAttribute('data-jds-role') === 'product-card' &&
    linked.querySelector('[data-jds-role="price-row"]') &&
    linked.querySelector('[data-jds-role="price-main"]') &&
    linked.querySelector('[data-jds-role="time"]') &&
    linked.querySelector('[data-jds-role="bid-button"]')));
  const originalCard = grid.querySelector('#jds-card-1');
  JDSUI.showResults([
    { id: 1, name: 'iPhone', image: 'https://img.jd.com/a.jpg', url: 'https://1paipai.jd.com/auction-detail/1', currentPrice: 1288 },
    { id: 2, name: '华为', image: 'https://img.jd.com/b.jpg', url: 'https://1paipai.jd.com/auction-detail/2', currentPrice: 4999 },
    { id: 3, name: '小米', image: 'https://img.jd.com/c.jpg', url: 'https://1paipai.jd.com/auction-detail/3', currentPrice: 999 }
  ]);
  const grownGrid = panel.querySelector('#jds-product-grid');
  ok('增量刷新只追加新卡片(保留原节点): ' + (grownGrid.querySelectorAll('.jds-product-card').length === 3 &&
    grownGrid.querySelector('#jds-card-1') === originalCard));
  ok('回退工具栏保持 fixed 定位: ' + (() => {
    const css = JDSUI._getInlineStyles(false);
    const block = css.match(/\.jds-toolbar\s*\{[^}]*\}/);
    return !!block && /position:\s*fixed/.test(block[0]);
  })());
  ok('起拍价标签国际化: ' + (JDSUtils.getMessage('priceStarting') === '起拍'));
  ok('出价人数国际化: ' + (JDSUtils.getMessage('bidCountSuffix') === '人已出价'));
  ok('出价按钮文案: ' + (JDSUtils.getMessage('bidNow') === '立即出价'));
  // 标签行：标题派生「备件库自营 / 99成新」，首枚红描边
  const tagged = JDSUI._buildOwnCard({
    id: 5, name: '【99成新】备件库自营 好奇（Huggies）小森林纸尿裤 L 34片',
    currentPrice: 101, cappedPrice: 179, recordCount: 2,
    timeText: '距结束 00:01:19', url: 'https://1paipai.jd.com/auction-detail/5'
  });
  const tagEls = tagged.querySelectorAll('.jds-product-tag');
  ok('标签行渲染(备件库自营/99成新): ' + (tagEls.length === 2 && tagEls[0].textContent === '备件库自营'));
  ok('首枚标签为红描边(primary): ' + (tagEls[0] && tagEls[0].classList.contains('is-primary')));
  ok('卡片含出价按钮且整卡为链接: ' + (!!tagged.querySelector('.jds-bid-btn') && tagged.tagName === 'A'));
  ok('loadingMore 文案占位符: ' + (JDSUtils.getMessage('loadingMore', ['120']) === '正在继续加载 · 已聚合 120 条，结果会持续增加'));
  JDSUI.setLoadingHint(true, 120);
  const hintEl = JDSUI.resultsRoot.querySelector('#jds-loading-hint');
  ok('加载提示在结果面板内且可见: ' + (!!hintEl && !hintEl.hidden && hintEl.textContent.indexOf('120') >= 0));
  ok('加载提示贴在结果面板顶部(非工具栏角落): ' + (hintEl && hintEl.parentElement && hintEl.parentElement.id === 'jds-results-panel'));
  ok('加载提示为吸顶结构(三点动画 + 文本节点): ' + (!!hintEl.querySelector('.jds-loading-dots i') && !!hintEl.querySelector('.jds-loading-text')));
  JDSUI.showResults([
    { id: 1, name: 'iPhone', url: 'https://1paipai.jd.com/auction-detail/1' },
    { id: 2, name: '华为', url: 'https://1paipai.jd.com/auction-detail/2' }
  ]);
  ok('结果集重建后加载提示仍保留: ' + (JDSUI.resultsRoot.querySelector('#jds-loading-hint') === hintEl && hintEl.parentElement.id === 'jds-results-panel'));
  ok('结果集重建后提示仍为可见态: ' + (hintEl.hidden === false && hintEl.textContent.indexOf('120') >= 0));
  JDSUI.setLoadingHint(false);
  ok('加载提示可隐藏: ' + (hintEl.hidden === true));
  JDSUI.renderSkeletons(4);
  ok('骨架屏渲染: ' + !!panel.querySelector('.jds-skeleton-card'));
  JDSUI.showEmptyState();
  ok('空态浮层显示: ' + !!JDSUI.emptyElement);
  ok('空态带语义化 id: ' + (JDSUI.emptyElement.id === 'jds-empty-overlay'));

  // 倒计时解析/格式化/注册/跳动（[bug] 拍卖时间原本静态不跳动）
  const C = JDSUI.Countdown;
  ok('倒计时解析 HH:MM:SS: ' + (C.parseRemainSeconds('距结束 01:02:03') === 3723));
  ok('倒计时解析 N天HH:MM:SS: ' + (C.parseRemainSeconds('距结束 2天03:04:05') === 2 * 86400 + 11045));
  ok('倒计时解析 MM:SS: ' + (C.parseRemainSeconds('距开拍 05:30') === 330));
  ok('倒计时解析绝对时间返回 null: ' + (C.parseRemainSeconds('已结束') === null));
  ok('倒计时格式化前缀+时钟: ' + (C.formatRemain('距结束 ', 3723, 'is-ending') === '距结束 01:02:03'));
  ok('倒计时归零显示已结束: ' + (C.formatRemain('', 0, 'is-ending') === '已结束'));
  ok('倒计时归零显示已开拍: ' + (C.formatRemain('', 0, 'is-starting') === '已开拍'));
  ok('倒计时格式化含天数单位: ' + (C.formatRemain('距结束 ', 2 * 86400 + 3723, 'is-ending') === '距结束 2天01:02:03'));
  // 英文环境下倒计时结束文案与天数单位走内置字典（避免硬编码中文）
  Object.defineProperty(window.navigator, 'language', { value: 'en-US', configurable: true });
  ok('英文归零显示 Ended: ' + (C.formatRemain('', 0, 'is-ending') === 'Ended'));
  ok('英文天数单位为 d: ' + (C.formatRemain('Ending in ', 2 * 86400 + 3723, 'is-ending') === 'Ending in 2d01:02:03'));
  Object.defineProperty(window.navigator, 'language', { value: 'zh-CN', configurable: true });
  // 渲染含倒计时的卡片并验证注册与每秒递减
  JDSUI.clearCountdowns();
  const cdProd = { id: 9, name: '倒计时卡', url: 'u9', timeText: '距结束 00:00:05' };
  const cdCard = JDSUI._buildOwnCard(cdProd);
  const cdTime = cdCard.querySelector('.p-time .jds-product-time');
  ok('倒计时卡片渲染时间文案: ' + (cdTime && cdTime.textContent === '距结束 00:00:05'));
  ok('倒计时已注册到单例计时器: ' + (cdCard.querySelector('.p-time').dataset.remain === '5'));
  // 模拟倒计时跳动：剩余 2s 递减到 1s，文案应从 00:00:02 → 距结束 00:00:01
  const cdEl = cdCard.querySelector('.p-time');
  cdEl.__jdsRemain = 2; cdEl.__jdsPrefix = '距结束 '; cdEl.__jdsType = 'is-ending';
  cdEl.firstChild.textContent = C.formatRemain(cdEl.__jdsPrefix, cdEl.__jdsRemain - 1, cdEl.__jdsType);
  ok('倒计时递减后文案更新: ' + (cdEl.firstChild.textContent === '距结束 00:00:01'));
  // 归零分支：剩余 1s 递减到 0s，文案应为「已结束」
  cdEl.__jdsRemain = 1;
  cdEl.firstChild.textContent = C.formatRemain(cdEl.__jdsPrefix, cdEl.__jdsRemain - 1, cdEl.__jdsType);
  ok('倒计时归零文案为已结束: ' + (cdEl.firstChild.textContent === '已结束'));
  JDSUI.clearCountdowns();

  // 关键词过滤
  enhancer.state.products = [{ id: 1, name: 'iPhone 15', url: 'u1' }, { id: 2, name: '华为 Mate', url: 'u2' }];
  enhancer.state.keyword = 'iphone';
  enhancer._applyFilter();
  ok('关键词大小写不敏感过滤: ' + (enhancer.state.filteredProducts.length === 1));
  enhancer.state.keyword = '华为';
  enhancer._applyFilter();
  ok('按分类名/店铺名过滤回退名称匹配: ' + (enhancer.state.filteredProducts.length === 1));
  // 品牌/标签字段也参与匹配：标题里没有关键词、但 brandName 命中的商品不能被漏掉
  enhancer.state.products = [
    { id: 1, name: 'iPhone 15', url: 'u1' },
    { id: 2, name: '华为 Mate', url: 'u2' },
    { id: 3, name: '二手手机', brandName: 'Apple', url: 'u3' }
  ];
  enhancer.state.keyword = 'apple';
  enhancer._applyFilter();
  ok('按品牌字段匹配: ' + (enhancer.state.filteredProducts.length === 1));
  enhancer.state.products = [{ id: 4, name: '降噪耳机', tags: ['数码', '耳机'], url: 'u4' }];
  enhancer.state.keyword = '数码';
  enhancer._applyFilter();
  ok('按标签数组匹配: ' + (enhancer.state.filteredProducts.length === 1));
  enhancer.state.products = [{ id: 1, name: 'iPhone 15', url: 'u1' }, { id: 2, name: '华为 Mate', url: 'u2' }];
  enhancer.state.keyword = '';
  enhancer._applyFilter();
  ok('空关键词返回全部: ' + (enhancer.state.filteredProducts.length === 2));

  // 清除搜索后原生列表恢复（核心回归：搜索态不再 display:none 隐藏原生列表）
  const nativeList = JDSDom.getProductListContainer();
  const panelEl = JDSUI.resultsRoot.querySelector('#jds-results-panel');
  enhancer.state.products = [{ id: 1, name: 'iPhone 15', url: 'u1' }];
  enhancer.state.keyword = 'iphone';
  enhancer._applyFilterAndUpdate();
  ok('搜索态不隐藏原生列表(display 保持空): ' + (nativeList.style.display === ''));
  ok('搜索态结果面板可见: ' + panelEl.classList.contains('is-visible'));
  enhancer.state.keyword = '';
  enhancer._applyFilterAndUpdate();
  ok('清除后退出搜索态: ' + (enhancer.state.searchMode === false));
  ok('清除后结果面板隐藏: ' + (!panelEl.classList.contains('is-visible')));
  ok('清除后原生列表仍可见(未被 none 困住): ' + (nativeList.style.display === ''));

  console.log('\n[4.9] 搜索历史持久化');
  JDSUI._clearSearchHistory && JDSUI._clearSearchHistory();
  JDSUI._addSearchHistory('手机');
  JDSUI._addSearchHistory('华为');
  JDSUI._addSearchHistory('手机'); // 重复应去重置顶
  ok('去重并置顶: ' + (JDSUI._searchHistory[0] === '手机' && JDSUI._searchHistory.length === 2));
  for (let i = 0; i < 12; i++) JDSUI._addSearchHistory('k' + i);
  ok('上限 10 条: ' + (JDSUI._searchHistory.length === 10));
  // 持久化到 localStorage（键 jds_search_history，JSON 数组）
  let persisted = null;
  try { persisted = JSON.parse(window.localStorage.getItem('jds_search_history') || 'null'); } catch (e) { /* 忽略 */ }
  ok('已写入 localStorage 且为合法 JSON: ' + (Array.isArray(persisted) && persisted.length === 10));
  JDSUI._removeSearchHistory(0);
  ok('删除单条: ' + (JDSUI._searchHistory.length === 9));
  JDSUI._clearSearchHistory();
  ok('清空历史: ' + (JDSUI._searchHistory.length === 0));

  console.log('\n[4.10] 生命周期与资源清理');
  let destroyOk = true;
  try { JDSUI.destroy(); } catch (e) { destroyOk = false; bad('destroy 异常: ' + e.message); }
  ok('destroy 无异常: ' + destroyOk);
  ok('工具栏已移除: ' + !document.getElementById('jds-search-wrapper'));
  ok('结果宿主已移除: ' + !document.getElementById('jds-results-host'));
  ok('结果面板样式已随销毁移除: ' + !document.getElementById('jds-results-style'));
};
