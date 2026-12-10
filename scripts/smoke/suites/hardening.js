// JD-Auction-Search/scripts/smoke/suites/hardening.js v1.6.28
// 4.13：并发单飞、重试计数、排序轴容错、业务错误识别、去重刷新、清空停止续搜
const H = require('../harness');
const { createEnv } = require('../dom-env');

module.exports = async function runHardeningSuite() {
  const { window, NS } = createEnv();
  const { ok } = H;
  const enhancer = NS.JDSContent.AuctionSearchEnhancer;
  const JDSApi = NS.JDSApi;
  const JDSUtils = NS.JDSUtils;
  enhancer._inited = true;

  console.log('\n[4.13] 并发与容错加固');

  // --- 4.13.1 预热/首搜/续搜统一单飞：并发触发只跑一条聚合链路 ---
  const realAutoLoad = enhancer._autoLoadProducts;
  enhancer._loadPromise = null;
  let loadCalls = 0;
  enhancer._autoLoadProducts = async () => { loadCalls++; return true; };
  const p1 = enhancer._loadSingle();
  const p2 = enhancer._loadSingle();
  ok('单飞入口复用同一在途 Promise: ' + (p1 === p2));
  await p1;
  ok('并发调用只执行一次聚合: ' + (loadCalls === 1) + ' (实际 ' + loadCalls + ')');
  ok('结束后释放单飞位: ' + (enhancer._loadPromise === null));
  enhancer._autoLoadProducts = realAutoLoad;
  // 单飞失败不得向调用方抛错（调用处无需再 catch）
  enhancer._autoLoadProducts = async () => { throw new Error('boom'); };
  let rejected = false;
  try { await enhancer._loadSingle(); } catch (e) { rejected = true; }
  ok('聚合异常被单飞层吞掉: ' + (rejected === false));
  enhancer._autoLoadProducts = realAutoLoad;

  // --- 4.13.2 重试计数不再毒化：有新增即清零，连续无新增才累加 ---
  enhancer.state.products = [{ id: 1 }];
  enhancer._loadRetries = 3;
  enhancer._noteLoadOutcome(1); // 本轮无新增
  ok('无新增时重试计数累加: ' + (enhancer._loadRetries === 4));
  enhancer.state.products = [{ id: 1 }, { id: 2 }];
  enhancer._noteLoadOutcome(1); // 本轮有新增
  ok('取得新数据后重试计数清零: ' + (enhancer._loadRetries === 0));

  // --- 4.13.3 排序轴异常只放弃该轴，默认维度结果保留 ---
  const realReplay = JDSApi._replayTemplate;
  const realMaxAxes = JDSApi.MAX_SORT_AXES;
  JDSApi.MAX_SORT_AXES = 2;
  JDSApi._replayTemplate = async (tpl) => {
    if (/sort=(?!default)/.test(tpl.url)) throw new Error('axis blocked');
    return { items: [{ id: 11 }, { id: 12 }], finished: true, paginated: true, lastFetchedPage: 2 };
  };
  const deep = await JDSApi._replayTemplateDeep(
    { url: 'https://api.jd.com/list?page=1&sort=default', method: 'GET', body: null, headers: null },
    5, null, new Set(), true, 1
  );
  ok('额外排序轴失败不丢默认维度结果: ' + (deep.items && deep.items.length === 2) +
    ' (实际 ' + (deep.items ? deep.items.length : 0) + ')');
  ok('排序轴失败标记未到末页以便续搜: ' + (deep.finished === false));
  JDSApi._replayTemplate = realReplay;
  JDSApi.MAX_SORT_AXES = realMaxAxes;

  // --- 4.13.4 HTTP 200 + 业务错误不当作末页 ---
  ok('识别业务错误载荷: ' + (JDSApi._isBusinessErrorPayload({ code: 403, message: 'limited' }) === true));
  ok('正常列表载荷不误判: ' + (JDSApi._isBusinessErrorPayload({ code: 0, data: { list: [] } }) === false));
  const realOrigFetch = JDSApi._origFetch;
  JDSApi._origFetch = async (url) => {
    const page = Number((String(url).match(/page=(\d+)/) || [])[1] || 1);
    if (page === 1) return { ok: true, json: async () => ({ data: { list: [{ id: 21 }] } }) };
    return { ok: true, json: async () => ({ code: 403, message: 'rate limited' }) };
  };
  const biz = await JDSApi._replayTemplate(
    { url: 'https://api.jd.com/list?page=1', method: 'GET', body: null, headers: null }, 5, null, new Set(), 1
  );
  ok('中途业务错误保留已聚合页且不判末页: ' + (biz.items.length === 1 && biz.finished === false));
  JDSApi._origFetch = async () => ({ ok: true, json: async () => ({ code: 403, message: 'blocked' }) });
  let startThrew = false;
  try {
    await JDSApi._replayTemplate(
      { url: 'https://api.jd.com/list?page=1', method: 'GET', body: null, headers: null }, 3, null, new Set(), 1
    );
  } catch (e) { startThrew = true; }
  ok('首屏业务错误交由上层换候选模板: ' + (startThrew === true));
  JDSApi._origFetch = realOrigFetch;

  // --- 4.13.5 同 ID 重复商品刷新易变字段（价格/出价人数），稳定字段保持 ---
  const merged = JDSUtils.deduplicateProducts([
    { id: 31, name: 'K1', price: 100, recordCount: 5, image: 'a.png' },
    { id: 31, name: 'K1', price: 130, recordCount: 9 }
  ]);
  ok('同 ID 去重后保留一条: ' + (merged.length === 1));
  ok('后到价格与出价人数刷新: ' + (merged[0].price === 130 && merged[0].recordCount === 9));
  ok('稳定字段不被空值覆盖: ' + (merged[0].image === 'a.png' && merged[0].name === 'K1'));

  // --- 4.13.6 倒计时按截止时间戳计算，不随 tick 累减漂移 ---
  const el = window.document.createElement('div');
  const inner = window.document.createElement('span');
  el.appendChild(inner);
  NS.JDSUI.Countdown.register(el, '距结束 00:01:40', 'is-ending');
  const drift = Math.abs(el.__jdsDeadline - (Date.now() + 100000));
  ok('注册时记录绝对截止时间: ' + (drift < 1500) + ' (偏差 ' + drift + 'ms)');

  // --- 4.13.7 清空搜索停止后台续搜 ---
  enhancer._resumeStopped = false;
  enhancer._resumeTimer = null;
  enhancer._scheduleBackgroundResume();
  const hadTimer = !!enhancer._resumeTimer;
  enhancer._cancelBackgroundResume();
  ok('排程后清空搜索取消定时器: ' + (hadTimer && enhancer._resumeTimer === null && enhancer._resumeStopped === true));
  const stoppedRound = await enhancer._resumeRound();
  ok('停止标记下续搜轮直接返回 false: ' + (stoppedRound === false));

  // --- 4.13.8 结果面板宽度自适应：CSS 收进视口，不再写死内联宽度 ---
  ok('面板样式含视口收窄规则: ' + /max-width:\s*100%/.test(NS.JDSUI._resultsHostCss));
  ok('面板网格窄屏降列: ' + /max-width:\s*640px/.test(NS.JDSUI._getResultsCss()));

  enhancer._inited = false;
};
