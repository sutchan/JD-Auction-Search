// JD-Auction-Search/scripts/smoke/suites/resume.js v1.6.28
// 4.7.5：后台持续续搜（跨轮页码、自动排程链、销毁停止）
const H = require('../harness');

module.exports = async function runResumeSuite(env) {
  const { NS } = env;
  const { ok } = H;
  const JDSApi = NS.JDSApi;

  // --- 4.7.5 后台持续续搜：首轮未达末页后，后台轮次从续搜起点继续翻后续页面并增量合并 ---
  console.log('\n[4.7.5] 后台持续续搜（未达末页继续翻后续页）');
  const enhancerRes = NS.JDSContent && NS.JDSContent.AuctionSearchEnhancer;
  if (!enhancerRes) return;
  // 取消首轮预热/详情重试定时器，避免后台旧轮次与本用例桩并发覆盖续搜起点
  if (enhancerRes._autoLoadTimer) { clearTimeout(enhancerRes._autoLoadTimer); enhancerRes._autoLoadTimer = null; }
  if (enhancerRes._detailRetryTimer) { clearTimeout(enhancerRes._detailRetryTimer); enhancerRes._detailRetryTimer = null; }
  enhancerRes._loadPromise = null;
  JDSApi._requestTemplateLocked = false;
  JDSApi._candidateTemplates = null;
  JDSApi._reqCount = 0;
  JDSApi._budgetHit = false;
  const realLoadAllRes = JDSApi.loadAllProducts;
  const savedStateRes = { products: enhancerRes.state.products, allLoaded: enhancerRes.state._allLoaded };
  enhancerRes.state.products = [];
  enhancerRes.state._allLoaded = false;
  enhancerRes.state.searchMode = false;
  enhancerRes._inited = true;
  enhancerRes._resumeFromPage = 21;
  enhancerRes._resumeRunning = false;
  enhancerRes._resumeStopped = false;
  enhancerRes._resumeTimer = null;
  JDSApi._requestTemplate = {
    url: 'https://api.jd.com/auction/list?page=1',
    method: 'GET', body: null, headers: null, _score: 10
  };
  const fromPages = [];
  let resumeCallNo = 0;
  // 第一轮续搜：返回第 21 页之后的新商品，未到末页；第二轮：到达末页。
  // 桩模拟单片翻满即止：第一轮单片返回后退出内循环（page 置越界），finished=false；
  // 第二轮桩返回 finished=true，验证到达末页后停止并标记全量就绪。
  JDSApi.loadAllProducts = async (opts) => {
    resumeCallNo++;
    fromPages.push(opts.fromPage);
    const firstRound = resumeCallNo === 1;
    const items = firstRound
      ? [{ id: 8001, name: 'R1' }, { id: 8002, name: 'R2' }]
      : [{ id: 8003, name: 'R3' }];
    if (typeof opts.onPage === 'function') opts.onPage({ page: opts.fromPage, items });
    const page = firstRound ? 121 : opts.fromPage;
    return { items, finished: !firstRound, page, paginated: true };
  };
  const keepGoing = await enhancerRes._resumeRound();
  ok('未到末页时返回继续排程(true): ' + (keepGoing === true));
  ok('续搜轮从记录起点(fromPage=21)继续翻: ' + (fromPages[0] === 21));
  ok('单轮只翻一个分片(不阻塞页面): ' + (fromPages.length === 1));
  ok('续搜轮已触发商品增量合并: ' + (enhancerRes.state.products.length >= 2));
  // 第二轮续搜：到达末页 → 停止并标记全量就绪
  const done = await enhancerRes._resumeRound();
  ok('到达末页后停止续搜(false): ' + (done === false));
  ok('末页后标记 _allLoaded: ' + (enhancerRes.state._allLoaded === true));
  // 跨轮硬刹车必须大于单片全局上限 120：否则首轮翻到 121 后续搜直接停摆
  ok('跨过 120 页后第二轮仍实际发起请求: ' + (fromPages.length >= 2 && fromPages[1] === 122));

  // 无模板守卫：模板为空时续搜直接停止，不发起重放
  JDSApi._requestTemplate = null;
  const stoppedNoTpl = await enhancerRes._resumeRound();
  ok('无模板时后台续搜停止: ' + (stoppedNoTpl === false));

  // 排程链回归：未达末页时一轮结束后必须自动排下一轮（历史缺陷：只跑一轮就停）
  JDSApi._requestTemplate = {
    url: 'https://api.jd.com/auction/list?page=1',
    method: 'GET', body: null, headers: null, _score: 10
  };
  const savedInterval = JDSApi.RESUME_INTERVAL_MS;
  const savedInited = enhancerRes._inited;
  JDSApi.RESUME_INTERVAL_MS = 20;
  let rounds = 0;
  const resumePages = [];
  JDSApi.loadAllProducts = async (opts) => {
    rounds++;
    resumePages.push(opts.fromPage);
    const items = [{ id: 9000 + rounds, name: 'Sched' + rounds }];
    if (typeof opts.onPage === 'function') opts.onPage({ page: opts.fromPage, items });
    // 模拟单片翻满 20 页且请求预算触顶（本轮提前收尾，下一轮重置预算后继续）
    JDSApi._budgetHit = true;
    return { items, finished: false, page: opts.fromPage + 19, paginated: true };
  };
  enhancerRes._resumeFromPage = 21;
  enhancerRes._resumeRunning = false;
  enhancerRes._inited = true;
  enhancerRes._scheduleBackgroundResume();
  // 条件轮询而非固定 100ms：CI 高负载下定时器会延迟，固定等待曾导致偶发失败
  const deadline = Date.now() + 2000;
  while (rounds < 2 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 10));
  }
  ok('未达末页自动连续排程: ' + (rounds >= 2));
  ok('续搜轮次从递增页码继续: ' + (resumePages.length >= 2 && resumePages[1] > resumePages[0]));

  // 销毁后：已排程的轮次不得再发起请求
  enhancerRes._inited = false;
  await new Promise((r) => setTimeout(r, 60));
  const roundsAtDestroy = rounds;
  await new Promise((r) => setTimeout(r, 60));
  ok('销毁后停止续搜: ' + (rounds === roundsAtDestroy));

  JDSApi.RESUME_INTERVAL_MS = savedInterval;
  JDSApi._budgetHit = false;
  JDSApi._reqCount = 0;
  enhancerRes._inited = savedInited;
  JDSApi.loadAllProducts = realLoadAllRes;
  enhancerRes.state.products = savedStateRes.products;
  enhancerRes.state._allLoaded = savedStateRes.allLoaded;
  enhancerRes._resumeFromPage = 1;
  enhancerRes._resumeRunning = false;
  if (enhancerRes._resumeTimer) { clearTimeout(enhancerRes._resumeTimer); enhancerRes._resumeTimer = null; }
};
