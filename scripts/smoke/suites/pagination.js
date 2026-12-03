// JD-Auction-Search/scripts/smoke/suites/pagination.js v1.6.19
// 4.7.0–4.7.2：候选模板回退、深度后台搜索（边搜边显/排序维度）、分片续搜
const H = require('../harness');

module.exports = async function runPaginationSuite(env) {
  const { window, NS } = env;
  const { ok } = H;
  const JDSApi = NS.JDSApi;

  // 候选模板回退 + 深度后台搜索（边搜边显 / 排序维度深搜）串行执行，避免并发覆盖拦截状态
  // 分页重放使用 _origFetch（绕过拦截器），故桩需覆盖 _origFetch 而非 window.fetch
  const origOrigFetch = JDSApi._origFetch;
  {
    // --- 4.7 候选模板回退：无最优模板时，loadAllProducts 应回退遍历候选模板聚合 ---
    JDSApi._requestTemplate = null;
    JDSApi._requestTemplateLocked = false;
    JDSApi._candidateTemplates = [
      { url: 'https://api.jd.com/auction/list?page=1', method: 'GET', body: null, headers: null, _score: 10 },
      { url: 'https://wq.jd.com/auction/list?page=1', method: 'GET', body: null, headers: null, _score: 8 }
    ];
    JDSApi._origFetch = async (url) => {
      const u = String(url);
      const m = u.match(/page=(\d+)/);
      const page = m ? Number(m[1]) : 1;
      const list = page === 1
        ? [{ id: 1001, name: 'A' }, { id: 1002, name: 'B' }]
        : page === 2 ? [{ id: 1003, name: 'C' }] : [];
      return { ok: true, json: async () => ({ data: { list } }) };
    };
    const agg = await JDSApi.loadAllProducts();
    ok('候选模板回退聚合到全部页: ' + (agg && agg.items && agg.items.length === 3 && agg.finished === true));
    // 回归：当首个候选（无最优模板）只返回首页就 finished=true 时，不得短路后续可分页候选
    JDSApi._candidateTemplates = null;

    // --- 4.7.1 深度后台搜索：onPage 边搜边显 + 排序维度深搜 ---
    console.log('\n[4.7.1] 深度后台搜索（边搜边显/排序维度/分片续搜）');
    // 桩 fetch：不同排序维度暴露不同商品（模拟不同排序下才出现的商品），page1 即达末页
    // 当前模板 sort=default，_collectSortAxes 会枚举非 default 的排序值（受 MAX_SORT_AXES 限制），
    // 每个排序维度 page1 暴露 1 条该维度专属商品 → 聚合数 = MAX_SORT_AXES
    JDSApi._origFetch = async (url) => {
      const u = String(url);
      const pm = u.match(/page=(\d+)/);
      const page = pm ? Number(pm[1]) : 1;
      const sortM = u.match(/sort=(\w+)/);
      const sort = sortM ? sortM[1] : 'default';
      // 非默认排序维度：page1 暴露 1 条该排序专属商品（id 随排序值变化）；page2 为空(末页)
      const list = sort === 'default'
        ? (page === 1 ? [{ id: 1001, name: 'A' }, { id: 1002, name: 'B' }] : page === 2 ? [{ id: 1003, name: 'C' }] : [])
        : (page === 1 ? [{ id: 2000 + (sort.charCodeAt(0) % 10) + 1, name: 'S' + sort }] : []);
      return { ok: true, json: async () => ({ data: { list } }) };
    };
    JDSApi._requestTemplate = {
      url: 'https://api.jd.com/auction/list?page=1&sort=default',
      method: 'GET', body: null, headers: null, _score: 10
    };
    JDSApi._requestTemplateLocked = false;
    JDSApi._candidateTemplates = null;
    const pagesSeen = [];
    const agg2 = await JDSApi.loadAllProducts({
      deep: true,
      onPage: (p) => { pagesSeen.push(p.page); }
    });
    // 默认维度 3 条 + 每个排序维度 page1 各 1 条（MAX_SORT_AXES=3），跨维度去重后应多于默认维度
    ok('排序维度深搜聚合更多不同商品: ' + (agg2.items.length > 3) + ' (实际 ' + agg2.items.length + ')');
    ok('onPage 进度回调已触发(边搜边显): ' + (pagesSeen.length >= 2));

    // --- 4.7.2 分片续搜：从 fromPage 继续翻页，触顶返回 finished=false 供外层续搜 ---
    console.log('\n[4.7.2] 分片续搜（fromPage/finished）');
    JDSApi._origFetch = async (url) => {
      const u = String(url);
      const pm = u.match(/page=(\d+)/);
      const page = pm ? Number(pm[1]) : 1;
      // 仅首页返回 1 条；此后每页返回不同商品但永不达末页（模拟大量商品需续搜）
      const list = page === 1 ? [{ id: 3001, name: 'P1' }] : [{ id: 3000 + page, name: 'P' + page }];
      return { ok: true, json: async () => ({ data: { list } }) };
    };
    JDSApi._requestTemplate = {
      url: 'https://api.jd.com/auction/list?page=1',
      method: 'GET', body: null, headers: null, _score: 10
    };
    JDSApi._requestTemplateLocked = false;
    JDSApi._candidateTemplates = null;
    // 单片 2 页，触顶返回 finished=false
    const chunk1 = await JDSApi.loadAllProducts({ deep: false, fromPage: 1 }, 2);
    ok('单片翻满未到末页(finished=false): ' + (chunk1.finished === false));
    ok('单片返回该片聚合商品: ' + (chunk1.items && chunk1.items.length === 2));
    // 从第 3 页续搜一片 2 页，继续聚合新商品
    const chunk2 = await JDSApi.loadAllProducts({ deep: false, fromPage: chunk1.page + 1 }, 2);
    ok('续搜片从正确起始页聚合: ' + (chunk2.items && chunk2.items.length === 2 && chunk2.page === 4));

    // --- 4.7.3 多分片结果并集：末片 items 只含本片商品，不得覆盖前序分片（历史缺陷）---
    console.log('\n[4.7.3] 多分片结果并集（deep-search）');
    const enhancer = NS.JDSContent && NS.JDSContent.AuctionSearchEnhancer;
    if (enhancer) {
      const realLoadAll = JDSApi.loadAllProducts;
      const savedState = { products: enhancer.state.products, allLoaded: enhancer.state._allLoaded };
      enhancer.state.products = [];
      enhancer.state._allLoaded = false;
      enhancer.state.searchMode = false;
      enhancer._loadRetries = 0;
      enhancer._loadPromise = { sentinel: true }; // 占住单飞位，避免 _applyFilterAndUpdate 再入
      let chunkNo = 0;
      JDSApi.loadAllProducts = async (opts) => {
        chunkNo++;
        const items = chunkNo === 1
          ? [{ id: 4001, name: 'C1' }, { id: 4002, name: 'C2' }]
          : [{ id: 4003, name: 'C3' }, { id: 4004, name: 'C4' }];
        if (opts && typeof opts.onPage === 'function') opts.onPage({ page: chunkNo === 1 ? 1 : 21, items });
        return { items, finished: chunkNo === 2, page: chunkNo === 1 ? 21 : 22 };
      };
      await enhancer._autoLoadProducts();
      ok('多分片结果取并集(4 条而非末片 2 条): ' + (enhancer.state.products.length === 4) +
        ' (实际 ' + enhancer.state.products.length + ')');
      JDSApi.loadAllProducts = realLoadAll;
      enhancer.state.products = savedState.products;
      enhancer.state._allLoaded = savedState.allLoaded;
      enhancer._loadPromise = null;
    }

    // --- 4.7.4 结果不全回归：短页不提前终止 / 无分页参数注入 / 候选回退不被首页模板短路 ---
    console.log('\n[4.7.4] 结果完整性回归（短页/参数注入/候选回退）');
    // (1) 末页前出现「条数少于首页」的短页时，不得提前判末页（旧逻辑会吞掉后续页）
    JDSApi._origFetch = async (url) => {
      const page = Number((String(url).match(/page=(\d+)/) || [])[1] || 1);
      const map = {
        1: [{ id: 5001, name: 'A' }, { id: 5002, name: 'B' }],
        2: [{ id: 5003, name: 'C' }],
        3: [{ id: 5004, name: 'D' }],
        4: []
      };
      return { ok: true, json: async () => ({ data: { list: map[page] || [] } }) };
    };
    const shortPage = await JDSApi._replayTemplate(
      { url: 'https://api.jd.com/auction/list?page=1', method: 'GET', body: null, headers: null, _score: 6 },
      6, null, new Set(), 1
    );
    ok('短页不提前判末页(聚合 4 条): ' + (shortPage.items.length === 4 && shortPage.finished === true) +
      ' (实际 ' + shortPage.items.length + ')');

    // (2) 模板完全没有分页参数时，注入 page 试探重放（服务端忽略时重复页会自动终止）
    JDSApi._origFetch = async (url) => {
      const page = Number((String(url).match(/page=(\d+)/) || [])[1] || 1);
      const map = {
        1: [{ id: 6001, name: 'A' }, { id: 6002, name: 'B' }],
        2: [{ id: 6003, name: 'C' }],
        3: []
      };
      return { ok: true, json: async () => ({ data: { list: map[page] || [] } }) };
    };
    const injected = await JDSApi._replayTemplate(
      { url: 'https://api.jd.com/auction/list?sort=default', method: 'GET', body: null, headers: null, _score: 6 },
      5, null, new Set(), 1
    );
    ok('无分页参数时注入 page 仍可翻页: ' + (injected.items.length === 3));

    // (3) 最优模板无分页能力（只回首页）时，不得短路其它能分页的候选模板
    JDSApi._origFetch = async (url) => {
      const u = String(url);
      if (u.indexOf('/recommend') >= 0) {
        // 首页模板：忽略 page，永远返回同两条（第 2 页 added=0 自动终止）
        return { ok: true, json: async () => ({ data: { list: [{ id: 7001, name: 'R1' }, { id: 7002, name: 'R2' }] } }) };
      }
      const page = Number((u.match(/page=(\d+)/) || [])[1] || 1);
      const map = {
        1: [{ id: 7003, name: 'P1' }, { id: 7004, name: 'P2' }],
        2: [{ id: 7005, name: 'P3' }, { id: 7006, name: 'P4' }],
        3: []
      };
      return { ok: true, json: async () => ({ data: { list: map[page] || [] } }) };
    };
    JDSApi._requestTemplate = {
      url: 'https://api.jd.com/recommend?functionId=paipai.auction.list',
      method: 'GET', body: null, headers: null, _score: 20
    };
    JDSApi._requestTemplateLocked = false;
    JDSApi._candidateTemplates = [{
      url: 'https://api.jd.com/auction/list?page=1',
      method: 'GET', body: null, headers: null, _score: 6
    }];
    const candidateAgg = await JDSApi.loadAllProducts({ deep: false }, 5);
    ok('首页模板不短路可分页候选(聚合 4 条): ' + (candidateAgg.items && candidateAgg.items.length === 4) +
      ' (实际 ' + (candidateAgg.items ? candidateAgg.items.length : 0) + ')');

    // 还原全局状态
    window.fetch = env.ctx.origFetch;
    JDSApi._origFetch = origOrigFetch;
    JDSApi._requestTemplate = null;
    JDSApi._requestTemplateLocked = false;
    JDSApi._candidateTemplates = null;
  }

  // --- 4.7.5 后台持续续搜：首轮未达末页后，后台轮次从续搜起点继续翻后续页面并增量合并 ---
  console.log('\n[4.7.5] 后台持续续搜（未达末页继续翻后续页）');
  const enhancerRes = NS.JDSContent && NS.JDSContent.AuctionSearchEnhancer;
  if (enhancerRes) {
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
    enhancerRes._resumeTimer = null;
    JDSApi._requestTemplate = {
      url: 'https://api.jd.com/auction/list?page=1',
      method: 'GET', body: null, headers: null, _score: 10
    };
    let fromPages = [];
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
      // 第一轮单片翻满：page 置越界使内循环退出；finished 仍为 false（未到真正末页）
      const page = firstRound ? 121 : opts.fromPage;
      return { items, finished: !firstRound, page, paginated: true };
    };
    const keepGoing = await enhancerRes._resumeRound();
    ok('未到末页时返回继续排程(true): ' + (keepGoing === true));
    ok('续搜轮从记录起点(fromPage=21)继续翻: ' + (fromPages[0] === 21));
    ok('续搜轮已触发商品增量合并: ' + (enhancerRes.state.products.length >= 2));
    // 第二轮续搜：到达末页 → 停止并标记全量就绪
    const done = await enhancerRes._resumeRound();
    ok('到达末页后停止续搜(false): ' + (done === false));
    ok('末页后标记 _allLoaded: ' + (enhancerRes.state._allLoaded === true));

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
    JDSApi.loadAllProducts = async (opts) => {
      rounds++;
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
    await new Promise((r) => setTimeout(r, 100));
    ok('未达末页自动连续排程: ' + (rounds >= 2));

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
  }
};
