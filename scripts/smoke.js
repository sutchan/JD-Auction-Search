// JD-Auction-Search/scripts/smoke.js v1.6.28
// 全链路测试入口：静态门禁 → jsdom 环境 → 核心/接口/分页/UI 用例
// 用法：node scripts/smoke.js
// 用例拆分见 ./smoke/{harness,static-checks,dom-env,suites/*}.js，单文件均 < 200 行
const H = require('./smoke/harness');
const runStaticChecks = require('./smoke/static-checks');
const { createEnv } = require('./smoke/dom-env');
const runCoreSuite = require('./smoke/suites/core');
const runApiSuite = require('./smoke/suites/api');
const runPaginationSuite = require('./smoke/suites/pagination');
const runResumeSuite = require('./smoke/suites/resume');
const runUiSuite = require('./smoke/suites/ui');
const runReviewSuite = require('./smoke/suites/reviews');
const runHintSuite = require('./smoke/suites/hint');
const runHardeningSuite = require('./smoke/suites/hardening');
const runTelemetrySuite = require('./smoke/suites/telemetry');

console.log('🔍 开始校验...\n');

runStaticChecks();

(async () => {
  console.log('\n[4] 功能流程（jsdom 全链路）');
  const env = createEnv();
  runCoreSuite(env);
  await runApiSuite(env);
  await runPaginationSuite(env);
  await runResumeSuite(env);
  runUiSuite(env);
  await runReviewSuite();
  await runHintSuite();
  await runHardeningSuite();
  await runTelemetrySuite();

  // ---------- 汇总 ----------
  console.log('\n========================================');
  console.log(`通过 ${H.counters.pass} / 失败 ${H.counters.fail}`);
  console.log('========================================');
  if (H.counters.fail === 0) {
    console.log(`🎉 全部通过（${H.srcFiles.length} 文件，版本 ${H.VERSION}）`);
    process.exit(0);
  } else {
    console.error(`💥 失败：${H.counters.fail} 项`);
    process.exit(1);
  }
})().catch((e) => { console.error('main 异常: ' + e); process.exit(1); });
