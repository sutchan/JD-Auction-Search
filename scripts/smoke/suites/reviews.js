// JD-Auction-Search/scripts/smoke/suites/reviews.js v1.6.28
// 4.11：代码审查回归（价格串卡/增量渲染/倒计时/请求预算/模板优选）
const H = require('../harness');
const { createEnv } = require('../dom-env');

module.exports = async function runReviewSuite() {
  const { document, NS } = createEnv();
  const { ok } = H;
  const enhancer = NS.JDSContent.AuctionSearchEnhancer;
  const JDSUI = NS.JDSUI;
  const JDSDom = NS.JDSDom;
  const JDSApi = NS.JDSApi;
  enhancer.init();

  console.log('\n[4.11] 审查回归');

  // 价格字符串（含千分位）曾用 Number() 解析成 NaN，卡片显示 ¥0
  const priced = JDSUI._buildOwnCard({
    id: 901, name: '审查价格商品', currentPrice: '1,288.00', cappedPrice: '2,999.00',
    url: 'https://1paipai.jd.com/auction-detail/901'
  });
  const intEl = priced.querySelector('.jds-price-int');
  const origEl = priced.querySelector('.jds-product-orig');
  ok('千分位价格字符串正确归一: ' + (intEl && intEl.textContent === '1,288' &&
    origEl && origEl.textContent === '¥2,999'));

  // 无 currentPrice、仅页面价文本且等于封顶价时，不应再叠一行划线原价
  const dup = JDSUI._buildOwnCard({
    id: 902, name: '审查重复价格商品', cappedPrice: 2999, priceText: '¥2,999.00',
    url: 'https://1paipai.jd.com/auction-detail/902'
  });
  ok('页面价等于封顶价不重复渲染原价: ' + (!dup.querySelector('.jds-product-orig')));

  const mk = (n) => ({ id: n, name: '审查商品' + n, url: 'https://1paipai.jd.com/auction-detail/' + n });
  const first60 = Array.from({ length: 60 }, (_, i) => mk(i + 1));
  JDSUI.showResults(first60, '审查词');
  let grid = JDSUI.resultsRoot.querySelector('#jds-product-grid');
  const cardCount = () => grid.querySelectorAll('.jds-product-card').length;
  ok('首屏只渲染一页(60): ' + (cardCount() === 60));

  JDSUI.showResults([...first60, mk(61)], '审查词');
  grid = JDSUI.resultsRoot.querySelector('#jds-product-grid');
  ok('增量刷新不越过分页边界: ' + (cardCount() === 60));
  const moreBtn = grid.parentElement.querySelector('.jds-load-more');
  moreBtn.click();
  const ids = Array.from(grid.querySelectorAll('.jds-product-card')).map(c => c.id);
  ok('加载更多后无重复且为 61: ' + (ids.length === 61 && new Set(ids).size === 61));

  const oldFirst = grid.querySelector('#jds-card-1');
  JDSUI.showResults([...first60, mk(61), mk(62)], '换词');
  grid = JDSUI.resultsRoot.querySelector('#jds-product-grid');
  ok('换词后整表重建而非增量拼接: ' + (JDSUI._renderedState.keyword === '换词' &&
    cardCount() === 60 && grid.querySelector('#jds-card-1') !== oldFirst));

  JDSUI.showLoading();
  const panelEl = JDSUI.resultsRoot.querySelector('#jds-results-panel');
  ok('骨架屏移除旧分页按钮: ' + (!panelEl.querySelector('.jds-load-more') &&
    !!panelEl.querySelector('.jds-skeleton-card')));
  JDSUI.showEmptyState();
  ok('空状态清除骨架屏残留: ' + !panelEl.querySelector('.jds-skeleton-card'));
  JDSUI.showLoading();
  ok('加载态隐藏旧空状态: ' + (JDSUI.emptyElement.style.display === 'none'));
  enhancer.state.searchMode = true;
  const blankProducts = [...first60, mk(61), mk(62)];
  enhancer.state.products = blankProducts;
  enhancer.state.keyword = '   ';
  enhancer._applyFilter();
  ok('纯空白关键词不误过滤: ' + (enhancer.state.filteredProducts.length === blankProducts.length));
  enhancer.state._allLoaded = true;
  enhancer._applyFilterAndUpdate();
  const hiddenPanel = JDSUI.resultsRoot.querySelector('#jds-results-panel');
  ok('纯空白关键词不进入搜索态: ' + (enhancer.state.searchMode === false &&
    !hiddenPanel.classList.contains('is-visible')));

  // 本地存储被改写为非字符串时，历史读取应过滤而不是让过滤逻辑抛错
  JDSUI._searchHistory = [];
  JDSUI._addSearchHistory(123);
  ok('数字关键词写入历史不抛错: ' + (JDSUI._searchHistory[0] === '123'));
  NS.JDSPlatform.storage.set('jds_search_history', JSON.stringify(['正常词', { bad: 1 }, null]));
  JDSUI._loadSearchHistory();
  ok('损坏的搜索历史被过滤: ' + (JDSUI._searchHistory.length === 1 && JDSUI._searchHistory[0] === '正常词'));

  // 绝对日期里的 20:00:00 不是剩余时长
  const C = JDSUI.Countdown;
  ok('绝对日期不误判为倒计时: ' + (C.parseRemainSeconds('2026-12-04 20:00:00') === null &&
    C.parseRemainSeconds('距结束 2026-12-04 20:00:00') === null));

  // 价格回查曾用前缀包含，把「iPhone 15」误配到「iPhone 15 Pro」的价格
  JDSDom._priceTextCache = null;
  ok('价格回查不串同前缀商品: ' + (JDSDom.getProductPriceText('iPhone 15') === null));
  ok('价格回查精确命中: ' + (JDSDom.getProductPriceText('iPhone 15 Pro 256G') === '¥1,288.00'));

  // 相对请求 URL 应解析为绝对地址（曾误用命名空间 global.location，解析失败保留相对值）
  const relTpl = JDSApi._fetchTemplate('/auction/list?page=1', {});
  ok('相对请求 URL 解析为绝对: ' + (relTpl.template.url === 'https://1paipai.jd.com/auction/list?page=1'));

  // 原生列表过滤：有详情 id 但不匹配时，不能被描述文字里的关键词误显
  const origContainers = JDSDom._getProductContainers;
  const mkCard = (id) => {
    const el = document.createElement('div');
    el.innerHTML = '<a href="https://1paipai.jd.com/auction-detail/' + id + '"></a><span>目标词</span>';
    return el;
  };
  const c1 = mkCard(999);
  const c2 = mkCard(1000);
  const c3 = document.createElement('div');
  c3.textContent = '目标词';
  JDSDom._getProductContainers = () => [c1, c2, c3];
  JDSDom.updateProductDisplay({ keyword: '目标词', filteredProducts: [{ id: 999 }] });
  ok('有id不匹配不被关键词误显: ' + (c1.style.display === '' && c2.style.display === 'none'));
  ok('无id卡片仍回退关键词匹配: ' + (c3.style.display === ''));
  const evilCard = document.createElement('div');
  evilCard.innerHTML = '<a href="//evil.com/auction-detail/999"></a>' +
    '<span class="product-name">恶意链接商品</span><img src="//img.jd.com/a.jpg">';
  const evilProduct = JDSDom._buildProductFromCard(evilCard);
  ok('DOM兜底拒绝非白名单详情主机: ' + (!evilProduct || evilProduct.url === ''));
  const goodCard = document.createElement('div');
  goodCard.innerHTML = '<a href="https://1paipai.jd.com/auction-detail/12345?track=999999"></a>' +
    '<span class="product-name">短ID商品</span><img src="//img.jd.com/a.jpg">';
  const goodProduct = JDSDom._buildProductFromCard(goodCard);
  ok('详情路径短ID优先于查询串: ' + (goodProduct && goodProduct.id === '12345'));
  JDSDom.updateProductDisplay({ keyword: '   ', filteredProducts: [] });
  ok('纯空白关键词恢复全部原生卡片: ' + (c1.style.display === '' && c2.style.display === ''));
  JDSDom._getProductContainers = origContainers;

  // 销毁后后台续搜回调不得再合并商品/刷新面板
  const before = enhancer.state.products.length;
  enhancer._inited = false;
  enhancer._resumePageProgress({ items: [{ id: 'late', name: '销毁后到达' }] });
  ok('销毁后忽略续搜进度: ' + (enhancer.state.products.length === before));
  enhancer._inited = true;

  // 请求预算触顶不是末页：必须 finished=false，让后台换一轮预算继续
  const savedFetch = JDSApi._origFetch;
  const savedCount = JDSApi._reqCount;
  JDSApi._origFetch = async () => ({
    ok: true, json: async () => ({ data: { list: [{ id: 7101, name: 'Budget' }] } })
  });
  JDSApi._reqCount = JDSApi.MAX_REQUESTS_PER_RUN - 1;
  JDSApi._budgetHit = false;
  const partial = await JDSApi._replayTemplate(
    { url: 'https://api.jd.com/auction/list?page=1', method: 'GET', body: null, headers: null, _score: 6 },
    5, null, new Set(), 1
  );
  ok('预算触顶不误判末页: ' + (partial.finished === false && partial.lastFetchedPage === 1 &&
    partial.items.length === 1 && JDSApi._budgetHit === true));
  JDSApi._origFetch = savedFetch;
  JDSApi._reqCount = savedCount;
  JDSApi._budgetHit = false;

  // 中途页 403/网络异常不能当作末页，否则剩余页会被永久跳过
  const savedInterval = JDSApi.REQUEST_INTERVAL_MS;
  JDSApi.REQUEST_INTERVAL_MS = 0;
  JDSApi._reqCount = 0;
  let failCalls = 0;
  JDSApi._origFetch = async () => {
    failCalls++;
    if (failCalls === 1) {
      return { ok: true, json: async () => ({ data: { list: [{ id: 7201, name: 'P1' }, { id: 7202, name: 'P2' }] } }) };
    }
    return { ok: false, status: 403 };
  };
  const midway = await JDSApi._replayTemplate(
    { url: 'https://api.jd.com/auction/list?page=1', method: 'GET', body: null, headers: null, _score: 6 },
    5, null, new Set(), 1
  );
  ok('中途页失败不误判末页: ' + (midway.finished === false && midway.lastFetchedPage === 1 &&
    midway.items.length === 2));
  JDSApi._origFetch = savedFetch;
  JDSApi.REQUEST_INTERVAL_MS = savedInterval;
  JDSApi._reqCount = 0;

  // 后台续搜连续失败必须有上限，不能每 1.5s 永久重试
  const savedLoadAll = JDSApi.loadAllProducts;
  const savedTemplate = JDSApi._requestTemplate;
  JDSApi._requestTemplate = { url: 'https://api.jd.com/auction/list?page=1', method: 'GET' };
  JDSApi.loadAllProducts = async () => { throw new Error('403'); };
  enhancer._resumeFailures = 2;
  enhancer._resumeStopped = false; // 前序 UI 用例清空搜索会置停止标记，此处显式复位
  const resumeStop = await enhancer._resumeRound();
  ok('后台续搜连续失败三次停止: ' + (resumeStop === false && enhancer._resumeFailures === 3 &&
    enhancer.state.isLoading === false));
  JDSApi.loadAllProducts = savedLoadAll;
  JDSApi._requestTemplate = savedTemplate;
  enhancer._resumeFailures = 0;

  // 同 URL 同分模板：带 body 的分页参数不能输给先到的无 body GET
  JDSApi._requestTemplate = null;
  JDSApi._candidateTemplates = [];
  JDSApi._requestTemplateLocked = false;
  const u = 'https://api.jd.com/auction/list?page=1';
  JDSApi._captureRequestTemplate(u, { method: 'GET' });
  JDSApi._captureRequestTemplate(u, { method: 'POST', body: 'page=1&limit=40' });
  ok('同分模板优选带 body: ' + (JDSApi._requestTemplate.method === 'POST' &&
    JDSApi._requestTemplate.body === 'page=1&limit=40'));

  enhancer.destroy();
};
