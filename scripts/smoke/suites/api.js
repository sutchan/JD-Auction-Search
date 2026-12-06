// JD-Auction-Search/scripts/smoke/suites/api.js v1.6.27
// 4.7：接口拦截评分、主机白名单、请求预算、桥接载荷与桥接脚本本身
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const H = require('../harness');

module.exports = async function runApiSuite(env) {
  const { window, NS } = env;
  const { ok, ROOT } = H;
  const JDSApi = NS.JDSApi;

  console.log('\n[4.7] API 拦截器');
  ok('functionId 列表接口高分: ' + (JDSApi._listScore('https://api.m.jd.com?functionId=paipai.auction.list') >= 20));
  ok('非列表接口低分: ' + (JDSApi._listScore('https://1paipai.jd.com/other') < JDSApi.LIST_SCORE_MIN));
  ok('_isAuctionUrl 命中: ' + (JDSApi._isAuctionUrl('https://api.m.jd.com/auction/list') === true));
  // 主机白名单放宽：列表请求常发往这些子域，拦截器必须能捕获，否则全量分页失败→结果不全
  ok('_isAuctionUrl 命中 auction.jd.com: ' + (JDSApi._isAuctionUrl('https://auction.jd.com/auction/list') === true));
  ok('_isAuctionUrl 命中 wq.jd.com: ' + (JDSApi._isAuctionUrl('https://wq.jd.com/auction/list') === true));
  ok('_isAuctionUrl 命中 api.jd.com: ' + (JDSApi._isAuctionUrl('https://api.jd.com/auction/list') === true));
  ok('_isAuctionUrl 命中 search.jd.com: ' + (JDSApi._isAuctionUrl('https://search.jd.com/paipai/list') === true));
  ok('_isAuctionUrl 拒绝外站: ' + (JDSApi._isAuctionUrl('https://evil.com/auction') === false));
  // 安全回归：只在查询串/路径里伪造 ".jd.com" 的外站地址必须被拒（旧实现用字符串正则会误放行）
  ok('_isAuctionUrl 拒绝路径伪造 jd 域: ' + (JDSApi._isAuctionUrl('https://evil.com/auction?x=.jd.com/') === false));
  ok('_isAuctionUrl 拒绝子域后接伪路径: ' + (JDSApi._isAuctionUrl('https://evil.com/.jd.com/auction') === false));
  // 相对地址（桥接/XHR 常见）按当前页解析，扩展模式下不应漏捕获
  ok('_isAuctionUrl 接受相对列表地址: ' + (JDSApi._isAuctionUrl('/auction/list?page=2') === true));

  // fetch 模板采集：字符串参数与 Request 对象必须等价，否则油猴路径丢 body → 只能拿首页
  const tplFromOptions = JDSApi._fetchTemplate('https://api.jd.com/auction/list?page=1', {
    method: 'POST', body: 'page=2', headers: { 'x-test': '1' }
  }).template;
  ok('fetch 模板读取字符串参数: ' + (tplFromOptions.method === 'POST' && tplFromOptions.body === 'page=2'));
  if (typeof window.Request === 'function') {
    const req = new window.Request('https://api.jd.com/auction/list?page=1', { method: 'POST', body: 'page=3' });
    const tplFromRequest = JDSApi._fetchTemplate(req, {}).template;
    ok('fetch 模板读取 Request.method: ' + (tplFromRequest.method === 'POST'));
    ok('fetch 模板读取 Request.url: ' + (String(tplFromRequest.url).includes('auction/list')));
  }

  // 预算中途触顶时必须回传「实际抓到的最后一页」，否则续搜会跳过未抓页面
  {
    const savedOrigFetch = JDSApi._origFetch;
    const savedReqCount = JDSApi._reqCount;
    JDSApi._origFetch = async () => ({
      ok: true,
      json: async () => ({ data: { list: [{ id: 7101, name: 'Budget' }] } })
    });
    JDSApi._reqCount = JDSApi.MAX_REQUESTS_PER_RUN - 1;
    JDSApi._budgetHit = false;
    const partial = await JDSApi._replayTemplate(
      { url: 'https://api.jd.com/auction/list?page=1', method: 'GET', body: null, headers: null, _score: 6 },
      5, null, new Set(), 1
    );
    ok('预算触顶回传真实最后页: ' + (partial.lastFetchedPage === 1 && JDSApi._budgetHit === true &&
      partial.items.length === 1));
    JDSApi._origFetch = savedOrigFetch;
    JDSApi._reqCount = savedReqCount;
    JDSApi._budgetHit = false;
  }

  // 响应解析稳健性：顶层非商品数组（banner/推荐位）不得遮挡真正的商品列表；
  // 深层嵌套（>4 层）的列表也必须能被找到，否则整页商品被丢弃 → 结果不全
  const JDSUtils = NS.JDSUtils;
  ok('顶层非商品数组不遮挡真实列表: ' + (JDSUtils.extractProductsFromResponse({
    data: [{ title: 'banner' }],
    result: { list: [{ id: 1, price: 10 }, { id: 2, price: 20 }] }
  }).length === 2));
  ok('深层嵌套列表可提取(5 层): ' + (JDSUtils.extractProductsFromResponse({
    data: { result: { page: { list: [{ id: 3, name: 'Deep' }] } } }
  }).length === 1));

  // 分页节奏与预算（P1）：默认必须有间隔与总量上限，避免 6 轴 × 200 页打爆接口
  ok('默认分页请求间隔 > 0: ' + (JDSApi.REQUEST_INTERVAL_MS > 0));
  ok('单次聚合请求预算上限存在: ' + (JDSApi.MAX_REQUESTS_PER_RUN === 300));
  ok('排序维度已收敛到 3: ' + (JDSApi.MAX_SORT_AXES === 3));
  JDSApi.REQUEST_INTERVAL_MS = 0; // 测试桩无真实网络，关闭节流加速

  // 桥接链路（扩展 MAIN world 回传）：直接喂 payload，验证模板/首页捕获与搜索层回调
  let bridgeResp = null;
  let bridgeIgnored = null;
  JDSApi._requestTemplate = null;
  JDSApi._requestTemplateLocked = false;
  JDSApi._firstPageProducts = null;
  JDSApi._handleBridgeCapture({
    url: 'https://api.m.jd.com/?functionId=paipai.auction.list&page=1',
    template: { url: 'https://api.m.jd.com/?functionId=paipai.auction.list&page=1', method: 'GET', body: null, headers: {} },
    data: { data: { list: [{ id: 9001, name: 'Bridge A' }] } }
  }, (data) => { bridgeResp = data; });
  ok('桥接载荷写入请求模板: ' + (!!JDSApi._requestTemplate && JDSApi._requestTemplate._score >= 20));
  ok('桥接载荷回调给搜索层: ' + (!!bridgeResp));
  ok('桥接首页缓存写入: ' + (!!JDSApi._firstPageProducts && JDSApi._firstPageProducts.length === 1));
  // 非京东域 / 非列表载荷应被静默丢弃，不污染模板
  JDSApi._candidateTemplates = null;
  JDSApi._handleBridgeCapture({ url: 'https://evil.com/auction/list', template: {}, data: {} }, (d) => { bridgeIgnored = d; });
  ok('桥接拒绝外站载荷: ' + (bridgeIgnored === null));
  JDSApi._requestTemplate = null;
  JDSApi._requestTemplateLocked = false;
  JDSApi._firstPageProducts = null;
  // 结构白名单：商品数据非对象时丢弃，避免畸形注入污染首页缓存
  let malformedHandled = null;
  JDSApi._handleBridgeCapture({
    url: 'https://api.m.jd.com/?functionId=paipai.auction.list', template: {}, data: null
  }, (d) => { malformedHandled = d; });
  ok('桥接拒绝非对象商品数据: ' + (malformedHandled === null));

  // 桥接脚本独立行为（扩展 MAIN world）：观测页面 fetch + 缓冲重放
  // 背景：桥接与 content script 同在 document_start，执行先后无保证，
  // 首屏列表请求可能先被桥接捕获而 content 尚未挂监听 → 必须支持 request-snapshot 补发。
  {
    const bdom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
      url: 'https://1paipai.jd.com/auction-list', runScripts: 'outside-only'
    });
    const bw = bdom.window;
    const captured = [];
    bw.addEventListener('message', (ev) => {
      const d = ev.data;
      if (d && d.__jdsBridge === 1 && d.type === 'capture') captured.push(d.url);
    });
    bw.fetch = async () => ({ clone: () => ({ text: async () => JSON.stringify({ data: { list: [{ id: 1 }] } }) }) });
    bw.eval(`${fs.readFileSync(path.join(ROOT, 'src/platform/bridge.js'), 'utf8')}\n//# sourceURL=src/platform/bridge.js`);
    await bw.fetch('https://api.m.jd.com/?functionId=paipai.auction.list&page=1');
    await new Promise((r) => setTimeout(r, 30));
    ok('桥接观测页面 fetch 并回传捕获: ' + (captured.length >= 1));
    // 回归：相对路径列表请求也必须捕获，且模板地址要是可重放的绝对地址
    await bw.fetch('/auction-list?page=2');
    await new Promise((r) => setTimeout(r, 30));
    ok('桥接捕获相对路径请求: ' + (captured.some((u) => String(u).indexOf('/auction-list?page=2') >= 0 && String(u).startsWith('http'))));
    // 与 content 侧 _listScore 对齐：auction + list 组合接口不得在 MAIN world 被丢弃
    await bw.fetch('https://api.jd.com/auction/getList?page=1');
    await new Promise((r) => setTimeout(r, 30));
    ok('桥接捕获 auction/getList 列表接口: ' + (captured.some((u) => String(u).indexOf('auction/getList') >= 0)));
    const before = captured.length;
    bw.postMessage({ __jdsBridge: 1, type: 'request-snapshot' }, bw.location.origin);
    await new Promise((r) => setTimeout(r, 30));
    ok('桥接快照补发可重放缓冲捕获: ' + (captured.length > before));
    ok('桥接回传的是京东列表接口: ' + (captured[0].indexOf('paipai.auction.list') >= 0));
    bdom.window.close();
  }

  // XHR 响应安全读取：responseType='json' 时 responseText 会抛错，必须走 response
  const jsonXhr = { responseType: 'json', response: { data: { list: [{ id: 7 }] } } };
  const jsonPayload = JDSApi._readXhrPayload(jsonXhr);
  ok('XHR json 响应可安全读取: ' + (!!jsonPayload && Array.isArray(jsonPayload.data.list)));
  const textXhr = { responseType: '', responseText: '{"data":{"list":[{"id":8}]}}' };
  ok('XHR text 响应正常解析: ' + (!!JDSApi._readXhrPayload(textXhr)));

  // 取消代际：destroy/cancelRun 后分页循环必须立即停止，不再发请求
  const savedTpl = JDSApi._requestTemplate;
  const savedOrigFetch = JDSApi._origFetch;
  const savedInterval = JDSApi.REQUEST_INTERVAL_MS;
  JDSApi.REQUEST_INTERVAL_MS = 0;
  JDSApi._requestTemplate = {
    url: 'https://api.m.jd.com/?functionId=paipai.auction.list&page=1',
    method: 'GET', body: null, headers: {}, _score: 20
  };
  JDSApi._candidateTemplates = null;
  JDSApi._requestTemplateLocked = false;
  JDSApi.beginRun();
  let reqs = 0;
  JDSApi._origFetch = async () => {
    reqs++;
    JDSApi.cancelRun();
    return { ok: true, json: async () => ({ data: { list: [{ id: 100 + reqs, name: 'cancel' }] } }) };
  };
  const cancelRes = await JDSApi.loadAllProducts({ deep: false }, 5);
  ok('取消代际后分页立即停止: ' + (reqs === 1 && cancelRes.finished === false));
  JDSApi._origFetch = savedOrigFetch;
  JDSApi._requestTemplate = savedTpl;
  JDSApi.REQUEST_INTERVAL_MS = savedInterval;
  JDSApi._candidateTemplates = null;

  // 还原拦截器状态，交给分页用例
  env.ctx.origFetch = window.fetch;
  JDSApi._candidateTemplates = null;
};
