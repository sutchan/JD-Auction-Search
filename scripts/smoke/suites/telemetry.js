// JD-Auction-Search/scripts/smoke/suites/telemetry.js v1.6.28
// 4.14：遥测骨架断言——开关默认关闭、白名单裁剪、环形缓冲、零出站与失败重投
const H = require('../harness');
const { createEnv } = require('../dom-env');

module.exports = async function runTelemetrySuite() {
  const { window, NS } = createEnv();
  const { ok } = H;
  const T = NS.JDSTelemetry;
  // 抑制内容层的自动 init（它会按页面生命周期另发 inject 事件），保证本套件事件计数确定
  NS.JDSContent.AuctionSearchEnhancer._inited = true;

  console.log('\n[4.14] 遥测骨架');

  // --- 4.14.1 命名空间与版本口径 ---
  ok('遥测命名空间已挂载: ' + !!T);
  ok('运行时版本 v' + T.VERSION + ' 与 VERSION 一致: ' + (T.VERSION === H.VERSION));
  ok('默认零出站（端点为空）: ' + (T.ENDPOINT === ''));

  // --- 4.14.2 开关默认关闭，关闭时绝不采集 ---
  T.clear();
  ok('默认不采集: ' + (T.isEnabled() === false));
  ok('关闭状态 emit 直接丢弃: ' + (T.emit('inject', { ok: true }) === null));
  T.setEnabled(true);
  ok('显式开启后生效: ' + (T.isEnabled() === true));
  ok('开启后 emit 入队: ' + (T.emit('inject', { ok: true, page: 'list' }) !== null));

  // --- 4.14.3 白名单裁剪：未登记事件与字段一律丢弃 ---
  const ev = T.emit('inject', { ok: true, page: 'list', keyword: 'iPhone 15 Pro' });
  ok('白名单保留合法字段: ' + (ev && ev.page === 'list'));
  ok('未登记字段被丢弃: ' + !!(ev && !('keyword' in ev)));
  ok('未登记事件被拒绝: ' + (T.sanitize('track_all', { x: 1 }) === null));
  ok('原型链属性名不被当成事件: ' + (T.sanitize('constructor', { x: 1 }) === null && T.sanitize('toString', { x: 1 }) === null));
  const urlEv = T.emit('error', { code: 'E1', phase: 'https://evil.example.com/a?b=c' });
  ok('URL 形态字符串被丢弃: ' + !!(urlEv && !('phase' in urlEv)));
  const numEv = T.emit('aggregate', { pages: 12.7 });
  ok('数字取整入队: ' + !!(numEv && numEv.pages === 13));
  const bigEv = T.emit('aggregate', { pages: 1e9 });
  ok('越界数字被丢弃: ' + !!(bigEv && !('pages' in bigEv)));
  ok('事件体积不超 512B: ' + (JSON.stringify(T.emit('perf', { firstPaint: 800, bucket: 'p75' })).length <= 512));
  ok('哈希稳定且区分度足够: ' + (T.hash('boom') === T.hash('boom') && T.hash('boom') !== T.hash('bang')));

  // --- 4.14.3b 错误码表：五类前缀、编号唯一、未登记码拒绝 ---
  const codeValues = Object.keys(T.CODES).map((k) => T.CODES[k]);
  const codeSet = new Set(codeValues);
  ok('错误码表 ' + codeValues.length + ' 条且编号唯一: ' + (codeSet.size === codeValues.length));
  ok('错误码五类前缀齐备: ' + ['INJ', 'TPL', 'RPL', 'PAR', 'BRG']
    .every((p) => codeValues.some((c) => c.indexOf(p) === 0)));
  ok('未登记码被拒绝: ' + (T.isCode('INJ001') === true && T.isCode('XXX999') === false));
  ok('码值可反查语义名: ' + (T.codeName('BRG002') === 'BRG_TOKEN_MISMATCH'));
  ok('错误事件码字段可通过白名单: ' + (T.emit('error', { code: T.CODES.RPL_TIMEOUT }) !== null));

  // --- 4.14.4 环形缓冲：上限 100，坏数据自愈 ---
  T.clear();
  for (let i = 0; i < 105; i++) T.push({ t: 'perf', firstPaint: i });
  ok('队列封顶 100 条（实际 ' + T.bufferSize() + '）: ' + (T.bufferSize() === 100));
  ok('保新弃旧（首条为第 6 条）: ' + (JSON.parse(window.localStorage.getItem(T.QUEUE_KEY))[0].firstPaint === 5));
  T.clear();
  window.localStorage.setItem(T.QUEUE_KEY, '{坏数据');
  ok('损坏 JSON 自愈为空队列: ' + (T.bufferSize() === 0));

  // --- 4.14.5 零出站与批量上限 ---
  let calls = 0;
  const stubFetch = async () => { calls++; return { ok: true, status: 200 }; };
  T._fetch = stubFetch;
  T.clear();
  for (let i = 0; i < 25; i++) T.push({ t: 'perf', firstPaint: i });
  const sentWhenIdle = await T.sendNow();
  ok('端点为空时零请求: ' + (sentWhenIdle === 0 && calls === 0));
  T.ENDPOINT = 'https://collect.example.com/t';
  const sent = await T.sendNow();
  ok('单批最多 20 条（实际 ' + sent + '）: ' + (sent === 20));
  ok('剩余事件留在队列待补发: ' + (T.bufferSize() === 5));

  // --- 4.14.6 失败重投：不丢事件且置零重试计数 ---
  T.cancelFlush();
  T._fetch = async () => { throw new Error('offline'); };
  T.clear();
  T.push({ t: 'perf', firstPaint: 1 });
  const failed = await T.sendNow();
  ok('发送失败返回 0 条: ' + (failed === 0));
  ok('失败事件回到队列: ' + (T.bufferSize() === 1));
  T.cancelFlush();
  ok('重试计数已累加: ' + (T._retry === 1));

  // --- 4.14.7 关闭开关清空队列，不留残留 ---
  T.setEnabled(false);
  ok('关闭开关清空队列: ' + (T.bufferSize() === 0));
  ok('关闭后不再采集: ' + (T.emit('inject', { ok: true }) === null));
  T.ENDPOINT = '';
  T._fetch = null;

  // --- 4.14.8 内容层埋点接线：非目标页早退上报 / 注入成功带页面类型 / 会话开始 ---
  const env2 = createEnv({ url: 'https://1paipai.jd.com/search?keyword=1' });
  const T2 = env2.NS.JDSTelemetry;
  const enh2 = env2.NS.JDSContent.AuctionSearchEnhancer;
  const ins2 = env2.NS.JDSContent.Instrument;
  T2.setEnabled(true);
  T2.clear();
  // 非目标页：init 早退并把 INJ005 上报（自动 init 可能重复触发，故按「存在」判定）
  enh2.init();
  ins2.initOk('detail');
  ins2.session();
  const q2 = JSON.parse(env2.window.localStorage.getItem(T2.QUEUE_KEY) || '[]');
  ok('非目标页早退并上报 INJ005: ' + q2.some((e) => e.t === 'inject' && e.ok === false && e.reason === 'INJ005'));
  ok('注入成功事件带页面类型: ' + q2.some((e) => e.t === 'inject' && e.ok === true && e.page === 'detail'));
  ok('会话开始事件字段合法: ' + q2.some((e) => e.t === 'session_start' && e.browser === 'chromium' && e.lang === 'zh-CN'));
  ok('事件均带运行时版本与形态: ' + q2.every((e) => e.v === H.VERSION && e.k === 'userscript'));
  T2.setEnabled(false);
  ok('关闭开关后接线不再入队: ' + (T2.bufferSize() === 0 && ins2.initOk('list') === undefined && T2.bufferSize() === 0));

  // --- 4.14.9 运行期异常：只记码 + 首行哈希，不漏原文 ---
  T2.setEnabled(true);
  T2.clear();
  const boom = new Error('Access denied: https://item.jd.com/100012043978.html?token=abc');
  ins2.error('RUN001', 'global', boom);
  const q5 = JSON.parse(env2.window.localStorage.getItem(T2.QUEUE_KEY) || '[]');
  const errEv = q5[0] || {};
  ok('异常事件码通过白名单: ' + (errEv.t === 'error' && errEv.code === 'RUN001'));
  ok('异常只记首行哈希不记原文: ' + (!!errEv.hash && JSON.stringify(errEv).indexOf('jd.com') === -1));
  ok('全局异常钩子绑定幂等: ' + (ins2.bindGlobalErrors() === true && ins2.bindGlobalErrors() === false));
};
